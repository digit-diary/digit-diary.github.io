/**
 * Diario Collaboratori · Casino Lugano SA
 * © 2026 Suisse Prestige Sagl, Via Rinaldo Simen 18, 6900 Lugano, Svizzera. Tutti i diritti riservati.
 * Uso consentito solo con licenza (vedi il file LICENZA).
 * File: api.js
 */

// ================================================================
// SEZIONE 5: API E CARICAMENTO DATI
// secGet, secPost, secPatch, secDel, loadAll
// ================================================================
// DATA LOADING
// DIARIO A FINESTRA: all avvio si leggono gli ultimi 24 mesi (tutti i settori),
// piu SEMPRE l intera storia di ammonimenti verbali e differenze di cassa, perche
// gli avvisi disciplinari e di cassa contano su tutta la storia. Il resto
// dell archivio entra in memoria quando serve: scheda del collaboratore (tutta
// la sua storia), statistiche (tutto), filtro "dal" piu vecchio, ricerca, e il
// pulsante "Mostra registrazioni piu vecchie" in fondo al Diario. Niente sparisce.
const DIARIO_FINESTRA_MESI = 24;
let diarioFinestraDa = null; // 'YYYY-MM-DD': in memoria tutto da qui in poi (null = archivio completo)
function _diarioInizioFinestra() {
  const d = new Date();
  d.setMonth(d.getMonth() - DIARIO_FINESTRA_MESI);
  return dataLocaleISO(d);
}
async function _diarioLeggiIniziale() {
  const da = _diarioInizioFinestra();
  window._diarioArchFatto = {}; // dopo un ricaricamento (es. Annulla) l archivio si rilegge
  if (typeof _rgArchivioFatto !== 'undefined') Object.keys(_rgArchivioFatto).forEach((k) => delete _rgArchivioFatto[k]);
  const sempre = [nomeCorrente('Ammonimento Verbale'), nomeCorrente('Errore')];
  // per i numeri della barra del Diario (Totale, Collaboratori, ...): delle
  // registrazioni prima della finestra servono solo nome e tipo, cosi i numeri
  // sono quelli dell intero archivio e non cambiano dopo una ricerca
  const [recenti, storiaDisc, leggere] = await Promise.all([
    secGet('registrazioni?data=gte.' + da + '&order=data.desc'),
    secGet(
      'registrazioni?data=lt.' +
        da +
        '&tipo=in.(' +
        sempre.map((t) => encodeURIComponent(t)).join(',') +
        ')&order=data.desc',
    ),
    secGet('registrazioni?data=lt.' + da + '&select=id,nome,tipo,reparto_dip,eliminato'),
  ]);
  window._diarioArchivioLeggero = (leggere || []).filter((r) => !r.eliminato);
  diarioFinestraDa = da;
  return (recenti || []).concat(storiaDisc || []);
}
// una registrazione eliminata esce anche dai numeri dell archivio
function _diarioTogliArchivioLeggero(ids) {
  const via = new Set([].concat(ids));
  window._diarioArchivioLeggero = (window._diarioArchivioLeggero || []).filter((r) => !via.has(r.id));
}
function _diarioUnisci(righe) {
  const ids = new Set(datiCache.map((e) => e.id));
  let n = 0;
  (righe || []).forEach((r) => {
    if (r.eliminato || ids.has(r.id)) return;
    datiCache.push(r);
    ids.add(r.id);
    n++;
  });
  if (n) datiCache.sort((a, b) => String(b.data).localeCompare(String(a.data)));
  return n;
}
// porta in memoria le registrazioni dal giorno indicato fino all inizio della finestra
async function diarioCaricaDal(dataISO) {
  if (!diarioFinestraDa || !dataISO || dataISO >= diarioFinestraDa) return 0;
  const righe = await secGet('registrazioni?data=gte.' + dataISO + '&data=lt.' + diarioFinestraDa + '&order=data.desc');
  const n = _diarioUnisci(righe);
  diarioFinestraDa = dataISO;
  return n;
}
async function diarioCaricaTutto() {
  if (!diarioFinestraDa) return 0;
  const righe = await secGet('registrazioni?data=lt.' + diarioFinestraDa + '&order=data.desc');
  const n = _diarioUnisci(righe);
  diarioFinestraDa = null;
  return n;
}
// tutta la storia di una persona (scheda del collaboratore)
async function diarioCaricaPersona(nome) {
  if (!diarioFinestraDa || !nome) return 0;
  return _diarioUnisci(
    await secGet('registrazioni?nome=eq.' + encodeURIComponent(nome) + '&data=lt.' + diarioFinestraDa),
  );
}
// ricerca nell archivio (nome o testo) prima della finestra
async function diarioCercaArchivio(q) {
  if (!diarioFinestraDa || !q || q.length < 3) return 0;
  // jolly * (il canale sicuro lo traduce in % di SQL)
  const pat = encodeURIComponent('*' + q.replace(/[*%_,()\\]/g, ' ').trim() + '*');
  const [a, b] = await Promise.all([
    secGet('registrazioni?nome=ilike.' + pat + '&data=lt.' + diarioFinestraDa + '&limit=200'),
    secGet('registrazioni?testo=ilike.' + pat + '&data=lt.' + diarioFinestraDa + '&limit=200'),
  ]);
  return _diarioUnisci((a || []).concat(b || []));
}
// DATI DEI COLLEGHI TORNANDO SULLA FINESTRA (22/12/2026). Diario, Maison, Inventario e Consegne si
// leggevano solo all accesso: con due PC accesi le giacenze e gli elenchi restavano vecchi per ore.
// Tornando sulla finestra (al massimo una volta al minuto) si rileggono quelli della pagina aperta;
// gli altri quando si apre la loro pagina. Mai mentre si scrive in una casella, con una finestra
// aperta o con un salvataggio in corso: si riprova appena si esce dalla casella.
// Si rileggono gli ultimi DATI_RILETTI_GIORNI giorni; il resto dell archivio in memoria resta.
const DATI_RILETTI_GIORNI = 92;
const DATI_RILETTI_OGNI = 60000;
const _DATI_PAGINA = {
  dashboard: ['diario', 'consegna'],
  diario: ['diario'],
  maison: ['maison'],
  inventario: ['maison', 'inventario'],
  consegna: ['consegna'],
};
let _datiVecchi = {};
let _datiLetti = 0;
let _datiInCorso = false;
// righe in memoria con quelle rilette al posto di quelle dal giorno «da» in poi
function _datiFondi(vecchie, nuove, campo, da) {
  const ids = new Set(nuove.map((r) => r.id));
  return nuove
    .concat((vecchie || []).filter((r) => String(r[campo] || '').substring(0, 10) < da && !ids.has(r.id)))
    .sort((a, b) => String(b[campo] || '').localeCompare(String(a[campo] || '')));
}
const _datiDiversi = (a, b) => JSON.stringify(a) !== JSON.stringify(b);
// ogni lettura ritorna la funzione che mette i dati in memoria (true = qualcosa e cambiato)
const _DATI_LEGGI = {
  async diario(da) {
    const r = await secGet('registrazioni?data=gte.' + da + '&order=data.desc');
    return () => {
      const prima = datiCache;
      datiCache = _datiFondi(
        prima,
        r.filter((e) => !e.eliminato),
        'data',
        da,
      );
      return _datiDiversi(prima, datiCache);
    };
  },
  async maison(da) {
    const [costi, spese, schede, regali, note] = await Promise.all([
      secGet('costi_maison?data_giornata=gte.' + da + '&order=data_giornata.desc'),
      secGet('spese_extra?data_spesa=gte.' + da + '&order=data_spesa.desc'),
      secGet('maison_budget?order=nome.asc'),
      secGet('regali_maison?order=created_at.desc'),
      secGet('note_clienti?order=created_at.desc'),
    ]);
    return () => {
      const foto = () => [
        maisonCache,
        maisonAnonCache,
        speseExtraCache,
        speseExtraAnonCache,
        maisonBudgetCache,
        regaliCache,
        noteClientiCache,
      ];
      const prima = foto();
      _maisonImpostaCache(_datiFondi(maisonCache.concat(maisonAnonCache), costi, 'data_giornata', da));
      _speseImpostaCache(_datiFondi(speseExtraCache.concat(speseExtraAnonCache), spese, 'data_spesa', da));
      maisonBudgetCache = schede.filter((b) => !b.eliminato);
      regaliCache = regali;
      noteClientiCache = note;
      return _datiDiversi(prima, foto());
    };
  },
  async inventario() {
    const r = await secGet('inventario?order=data_movimento.desc');
    return () => {
      const prima = inventarioCache;
      inventarioCache = r;
      return _datiDiversi(prima, r);
    };
  },
  async consegna() {
    const r = await secGet('consegne_turno?order=id.desc&limit=' + CONSEGNE_RECENTI);
    return () => {
      const prima = consegneCache;
      consegneImpostaRecenti(r);
      return _datiDiversi(prima, consegneCache);
    };
  },
};
function _datiRidisegna(pg) {
  const y = window.scrollY;
  if (pg === 'dashboard') renderDashboard();
  else if (pg === 'diario') {
    aggiornaNomi();
    render();
    updateStats();
    renderCassaAlerts();
    renderRischioAlerts();
    renderAmmonimentiAlerts();
  } else if (pg === 'maison') {
    renderMaisonDashboard();
    renderMaisonBudgetUI();
    renderMaisonBudgetAlerts();
    renderSpeseExtra();
    renderRegali();
  } else if (pg === 'inventario') renderInventario();
  else if (pg === 'consegna') renderConsegne();
  aggiornaConsegnaBadge();
  if (window.scrollY !== y) window.scrollTo(0, y);
}
// si sta scrivendo, c e una finestra aperta o un salvataggio in corso: non si tocca niente
function _datiOccupato(pg) {
  const el = document.activeElement;
  if (
    el &&
    el.matches &&
    el.matches(
      'textarea, select, [contenteditable="true"], input:not([type=checkbox]):not([type=radio]):not([type=button])',
    )
  )
    return true;
  if (_scrittureInCorso > 0 || (typeof _salvataggiInCorso !== 'undefined' && _salvataggiInCorso.size)) return true;
  if (
    document.querySelector(
      '#pwd-modal:not(.hidden), #modal-overlay:not(.hidden), #profilo-modal:not(.hidden), #note-modal:not(.hidden), .finestra-velo:not([hidden])',
    )
  )
    return true;
  // l inventario ridisegna anche i suoi moduli: se c e un dato scritto e non salvato si aspetta
  return (
    pg === 'inventario' &&
    [...document.querySelectorAll('#page-inventario input, #page-inventario textarea')].some(
      (x) =>
        x.offsetParent &&
        !x._flatpickr &&
        !x.readOnly &&
        !/filt/.test(x.id) &&
        x.type !== 'checkbox' &&
        x.value !== x.defaultValue,
    )
  );
}
async function datiRileggiSeServe() {
  if (_datiInCorso || !window._loadAllDone || !getOpToken() || document.visibilityState !== 'visible') return;
  const pg = localStorage.getItem('pagina_corrente') || 'dashboard';
  const gruppi = (_DATI_PAGINA[pg] || []).filter((g) => _datiVecchi[g]);
  if (!gruppi.length || _datiOccupato(pg)) return;
  _datiInCorso = true;
  const scritture = _scrittureFatte;
  const d = new Date();
  d.setDate(d.getDate() - DATI_RILETTI_GIORNI);
  try {
    const pronte = await Promise.all(gruppi.map((g) => _DATI_LEGGI[g](dataLocaleISO(d))));
    // mentre si leggeva si e scritto qualcosa (o si e cambiata pagina): si rifa al prossimo giro
    if (scritture !== _scrittureFatte || _datiOccupato(pg)) return;
    const cambiato = pronte.map((f) => f()).some(Boolean);
    gruppi.forEach((g) => delete _datiVecchi[g]);
    if (cambiato && pg === (localStorage.getItem('pagina_corrente') || 'dashboard')) _datiRidisegna(pg);
  } catch (e) {
    /* rete assente: restano i dati che ci sono, si riprova al prossimo ritorno */
  } finally {
    _datiInCorso = false;
  }
}
function _datiTornatoSullaFinestra() {
  if (document.visibilityState !== 'visible' || !window._loadAllDone) return;
  if (Date.now() - _datiLetti >= DATI_RILETTI_OGNI) {
    _datiLetti = Date.now();
    Object.keys(_DATI_LEGGI).forEach((g) => (_datiVecchi[g] = true));
  }
  datiRileggiSeServe();
}
if (typeof document !== 'undefined' && document.addEventListener && typeof window.addEventListener === 'function') {
  document.addEventListener('visibilitychange', _datiTornatoSullaFinestra);
  // due finestre affiancate: la pagina e sempre visibile, conta il clic sulla finestra
  window.addEventListener('focus', _datiTornatoSullaFinestra);
  document.addEventListener('focusout', () => setTimeout(datiRileggiSeServe, 800));
}
async function loadAll() {
  // Caricamento parallelo: impostazioni + dati + tabelle.
  // secGet ora lancia se il database rifiuta: se la lettura fallisce si avvisa
  // e si esce lasciando in memoria le impostazioni e le cache gia' presenti,
  // invece di ripartire con tutto azzerato come se non ci fossero dati
  let impostazioni;
  try {
    impostazioni = await getImpMolte([
      'tipi_personalizzati',
      'colori_override',
      'operatori_lista',
      'campi_rapporto_extra',
      'tipi_nascosti',
      'campi_nascosti',
      'tipi_ordine',
      'campi_ordine',
      'campi_label_override',
      'tipi_rinominati',
      'visibilita',
      'profili_operatori',
      'moduli_responsabili',
      'competenze_config',
      'formazione_livelli_nomi',
      'punti_config',
      'maison_auto_delete_giorni',
      'maison_conserva_totali',
      'inventario_categorie_extra',
      'soglie_alert',
      'soglie_disciplinari',
      'buono_valori',
      'equita_mesi',
      'reparti_config',
      'reparti_pagine',
      'reparti_nomi_documenti',
      'giubileo_config',
      'giubileo_preavviso',
      'conservazione_anni',
      'conservazione_giorni_grazia',
      'piano_turni_bloccati_nuovi',
      'identita',
      'reparti_colori_base',
      'reparti_base',
    ]);
  } catch (e) {
    toastErrore('Caricamento dati non riuscito: ' + e.message);
    return;
  }
  const [
    tp,
    co,
    ops,
    cr,
    tn,
    cn,
    to,
    cmo,
    clo,
    tr,
    vis,
    profOp,
    modResp,
    compCfg,
    livNomi,
    pntCfg,
    maisonAd,
    maisonCt,
    invCatExtra,
    soglieAl,
    soglieDis,
    buonoVal,
    eqMesi,
    repCfg,
    repPag,
    repNomiDoc,
    giubCfg,
    giubPre,
    consAnni,
    consGrazia,
    bloccatiNuovi,
    identitaImp,
    repColoriBase,
    repBase,
  ] = impostazioni;
  // identita del programma (nome, azienda, logo, colori): anche in localStorage per la schermata di accesso
  if (typeof identitaDaImpostazione === 'function') identitaDaImpostazione(identitaImp);
  // turni bloccati di partenza dei collaboratori nuovi (Piano > Impostazioni > Preferenze)
  window._pianoBloccatiNuovi = null;
  if (bloccatiNuovi)
    try {
      window._pianoBloccatiNuovi = JSON.parse(bloccatiNuovi);
    } catch (e) {}
  if (tp)
    try {
      tipiPersonalizzati = JSON.parse(tp);
    } catch (e) {}
  if (co)
    try {
      coloriOverride = JSON.parse(co);
    } catch (e) {}
  if (ops)
    try {
      operatoriSalvati = JSON.parse(ops);
    } catch (e) {}
  if (cr)
    try {
      campiRapportoExtra = JSON.parse(cr);
    } catch (e) {}
  if (tn)
    try {
      tipiNascosti = JSON.parse(tn);
    } catch (e) {}
  if (cn)
    try {
      campiNascosti = JSON.parse(cn);
    } catch (e) {}
  if (to)
    try {
      tipiOrdine = JSON.parse(to);
    } catch (e) {}
  if (cmo)
    try {
      campiOrdine = JSON.parse(cmo);
    } catch (e) {}
  if (clo)
    try {
      campiLabelOverride = JSON.parse(clo);
    } catch (e) {}
  if (tr)
    try {
      tipiRinominati = JSON.parse(tr);
    } catch (e) {}
  if (vis)
    try {
      visibilitaConfig = JSON.parse(vis);
    } catch (e) {}
  if (profOp)
    try {
      profiliOperatori = JSON.parse(profOp);
    } catch (e) {}
  if (modResp)
    try {
      moduliRespCfg = JSON.parse(modResp);
    } catch (e) {}
  if (livNomi)
    try {
      window._livelliNomiCfg = JSON.parse(livNomi);
    } catch (e) {}
  if (compCfg)
    try {
      competenzeConfig = JSON.parse(compCfg);
    } catch (e) {}
  if (pntCfg)
    try {
      puntiConfig = JSON.parse(pntCfg);
    } catch (e) {}
  // incentivi spenti: anche i testi fissi (menu Formazione) senza punti
  if (typeof incentiviAggiornaTesti === 'function') incentiviAggiornaTesti();
  maisonAutoDeleteGiorni = parseInt(maisonAd) || 0;
  // predefinito acceso (come dalla v469): solo '0' lo spegne
  maisonConservaTotali = String(maisonCt == null ? '' : maisonCt).trim() !== '0';
  if (invCatExtra)
    try {
      inventarioCategorieExtra = JSON.parse(invCatExtra) || [];
    } catch (e) {}
  if (soglieAl)
    try {
      soglieAlertCfg = JSON.parse(soglieAl);
    } catch (e) {}
  if (soglieDis)
    try {
      soglieDisciplinariCfg = JSON.parse(soglieDis);
    } catch (e) {}
  if (buonoVal)
    try {
      const bv = JSON.parse(buonoVal);
      if (bv && typeof _buoniDaImpostazione === 'function') _buoniDaImpostazione(bv);
    } catch (e) {}
  if (typeof buoniRiempiSelect === 'function') buoniRiempiSelect();
  if (eqMesi && parseInt(eqMesi) > 0) equitaMesi = parseInt(eqMesi);
  if (repCfg)
    try {
      const rc = JSON.parse(repCfg);
      if (Array.isArray(rc)) repartiConfig = rc;
    } catch (e) {}
  settoriBaseImposta(repBase);
  if (repColoriBase)
    try {
      const col = JSON.parse(repColoriBase) || {};
      REPARTI_BASE.forEach((r) => {
        if (/^#[0-9a-f]{6}$/i.test(col[r.key] || '')) r.colore = col[r.key];
      });
    } catch (e) {}
  if (repPag)
    try {
      repartiPagineCfg = JSON.parse(repPag);
    } catch (e) {}
  try {
    repartiNomiDocumenti = (repNomiDoc && JSON.parse(repNomiDoc)) || {};
  } catch (e) {
    repartiNomiDocumenti = {};
  }
  if (giubCfg)
    try {
      const gc = JSON.parse(giubCfg);
      if (Array.isArray(gc)) giubileoConfig = gc;
    } catch (e) {}
  if (giubPre != null && giubPre !== '' && !isNaN(parseInt(giubPre))) giubileoPreavviso = parseInt(giubPre);
  if (consAnni != null && consAnni !== '' && !isNaN(parseInt(consAnni))) conservazioneAnniCfg = parseInt(consAnni);
  if (consGrazia != null && consGrazia !== '' && !isNaN(parseInt(consGrazia)))
    conservazioneGraziaCfg = parseInt(consGrazia);
  try {
    const cmr = await getImp('campi_rapporto_reparti');
    if (cmr) campiReparti = JSON.parse(cmr);
  } catch (e) {}
  if (typeof _salvaCacheReparti === 'function') _salvaCacheReparti();
  if (typeof popolaLoginSettore === 'function') popolaLoginSettore();
  // La mappa operatori/reparto si considera "letta" solo se arriva dal server:
  // da cache locale non va mai riscritta (una copia vecchia sovrascriveva quella vera)
  let opRep = null,
    opRepDalServer = false;
  try {
    opRep = await getImp('operatori_reparto');
    opRepDalServer = true;
  } catch (e) {}
  try {
    const accExtra = await getImp('operatori_accessi_extra');
    if (accExtra) {
      window._operatoriAccessiExtra = JSON.parse(accExtra);
      localStorage.setItem('_cache_operatori_accessi_extra', accExtra);
    } else {
      const cachedAE = localStorage.getItem('_cache_operatori_accessi_extra');
      if (cachedAE) window._operatoriAccessiExtra = JSON.parse(cachedAE);
    }
  } catch (e) {
    try {
      const cachedAE = localStorage.getItem('_cache_operatori_accessi_extra');
      if (cachedAE) window._operatoriAccessiExtra = JSON.parse(cachedAE);
    } catch (e2) {}
  }
  if (opRep) {
    try {
      operatoriRepartoMap = JSON.parse(opRep);
      localStorage.setItem('_cache_operatori_reparto', opRep);
    } catch (e) {}
  } else {
    try {
      const cached = localStorage.getItem('_cache_operatori_reparto');
      if (cached) operatoriRepartoMap = JSON.parse(cached);
    } catch (e) {}
  }
  const [
    dati,
    pins,
    chatMsgs,
    chatGrps,
    chatGrpMembers,
    chatLetti,
    chatHidden,
    opAuth,
    collabs,
    moduli,
    logs,
    maisonD,
    maisonB,
    promemoriaD,
    consegneD,
    speseD,
    regaliD,
    noteClD,
    inventarioD,
    valutazioniD,
    puntiD,
    hrEv,
  ] = await Promise.all([
    // niente ripiego silenzioso: se una tabella non si legge, l'errore ferma
    // il caricamento (catch qui sotto) e le cache precedenti restano intatte
    _diarioLeggiIniziale(),
    secGet('note_fissate?select=registrazione_id'),
    // ENTERPRISE CHAT: carica le 5 nuove tabelle invece di note_colleghi
    secGet('chat_messages?order=created_at.desc'),
    secGet('chat_groups?order=id.asc'),
    secGet('chat_group_members?order=group_id.asc'),
    secGet('chat_message_letti?order=letta_at.desc'),
    secGet('chat_message_hidden?order=hidden_at.desc'),
    sbRpc('list_operators'),
    secGet('collaboratori?attivo=eq.true&order=nome.asc'),
    secGet('moduli?order=created_at.desc'),
    secGet('log_attivita?order=created_at.desc&limit=500'),
    secGet('costi_maison?order=data_giornata.desc'),
    secGet('maison_budget?order=nome.asc'),
    secGet('promemoria?order=data_scadenza.asc'),
    secGet('consegne_turno?order=id.desc&limit=' + CONSEGNE_RECENTI),
    secGet('spese_extra?order=data_spesa.desc'),
    secGet('regali_maison?order=created_at.desc'),
    secGet('note_clienti?order=created_at.desc'),
    secGet('inventario?order=data_movimento.desc'),
    secGet('valutazioni?order=anno.desc'),
    secGet('punti_eventi?order=data_evento.desc'),
    secGet('hr_eventi?order=data_evento.desc'),
  ]).catch((e) => {
    toastErrore('Caricamento dati non riuscito: ' + e.message);
    return [];
  });
  // lettura fallita: si esce senza toccare le cache (dati resta undefined)
  if (!dati) return;
  datiCache = (dati || []).filter((e) => !e.eliminato);
  pinnedIds = new Set(pins.map((p) => p.registrazione_id));
  // le vecchie "scadenze" del Diario non si caricano piu: i follow-up sono Promemoria
  scadenzeCache = [];
  // ENTERPRISE CHAT: popola caches enterprise
  chatMessagesCache = chatMsgs || [];
  chatGroupsCache = chatGrps || [];
  chatGroupMembersCache = chatGrpMembers || [];
  chatLettiCache = chatLetti || [];
  chatHiddenCache = chatHidden || [];
  operatoriAuthCache = opAuth && opAuth.length ? opAuth : [];
  // Cache operatori in localStorage per fallback login
  if (operatoriAuthCache.length) localStorage.setItem('_cache_operatori_auth', JSON.stringify(operatoriAuthCache));
  else {
    try {
      const cached = localStorage.getItem('_cache_operatori_auth');
      if (cached) operatoriAuthCache = JSON.parse(cached);
    } catch (e) {}
  }
  // Sync: gli operatori senza reparto valgono 'entrambi' per questa sessione.
  // L'impostazione globale la scrive SOLO l'admin e SOLO se la mappa e' stata
  // letta dal server: prima qualsiasi operatore, anche partendo dalla cache
  // locale vecchia, riscriveva la mappa di tutti
  let _mapChanged = false;
  operatoriAuthCache.forEach((o) => {
    if (!operatoriRepartoMap[o.nome]) {
      operatoriRepartoMap[o.nome] = 'entrambi';
      _mapChanged = true;
    }
  });
  if (
    _mapChanged &&
    opRepDalServer &&
    isAdmin() &&
    (await salvaImp('operatori_reparto', JSON.stringify(operatoriRepartoMap)))
  ) {
    localStorage.setItem('_cache_operatori_reparto', JSON.stringify(operatoriRepartoMap));
  }
  collaboratoriCache = collabs;
  // funzione e percentuale da una data (migrazione 20260938_a): prima dei conti del Piano
  if (typeof pianoImpiegoCarica === 'function') await pianoImpiegoCarica();
  moduliCache = (moduli || []).filter((m) => !m.eliminato);
  logCache = logs;
  _maisonImpostaCache(maisonD);
  // i clienti tolti (nel Cestino) non sono nella scheda ne fra i nomi della Maison
  maisonBudgetCache = (maisonB || []).filter((b) => !b.eliminato);
  promemoriaCache = promemoriaD || [];
  consegneImpostaRecenti(consegneD);
  _speseImpostaCache(speseD);
  regaliCache = regaliD || [];
  noteClientiCache = noteClD || [];
  inventarioCache = inventarioD || [];
  // valutazioni nel Cestino (eliminato = true, 23/10/2026) fuori da schede, statistiche e report
  valutazioniCache = (valutazioniD || []).filter((v) => !v.eliminato);
  puntiEventiCache = puntiD || [];
  hrEventiCache = hrEv || [];
  // proposte di punti da approvare (solo per chi approva: avviso e Formazione)
  if (typeof puntiProposteCarica === 'function') puntiProposteCarica().catch(() => {});
  // ENTERPRISE CHAT: decifra chat_messages e sintetizza noteColleghiCache
  await decryptChatMessagesCache();
  _chatBuildNoteCache();
  await loadGroqKey();
  _loadLogo();
  // testi dei modelli dei documenti (migrazione 20260915): in sottofondo, senza attendere
  if (typeof modelliCarica === 'function') modelliCarica().catch(() => {});
  // storico delle scelte del piano (migrazione 20260923): in sottofondo, per Controlla le regole
  if (typeof pianoScelteCarica === 'function') pianoScelteCarica().catch(() => {});
  // Pulizia automatica: sessioni scadute, Registro e storico del piano oltre gli anni di
  // conservazione (Impostazioni > Conservazione, 5 anni). Solo l amministratore (dalla
  // 20260928 il database la rifiuta agli operatori), una volta al giorno per questo browser
  if (typeof isAdmin === 'function' && isAdmin() && _unaVoltaAlGiorno('pulizia_db'))
    sbRpc('cleanup_old_data', { p_token: getOpToken() || getAdminToken() }).catch(() => {});
  // Maison: auto-cancellazione GD precedenti se configurata (privacy)
  if (typeof _maisonAutoCleanup === 'function') _maisonAutoCleanup().catch(() => {});
  // Giubilei in arrivo: notifica una tantum agli operatori HR (se configurato il preavviso)
  if (typeof _checkGiubileiNotifiche === 'function') _checkGiubileiNotifiche().catch(() => {});
  // Health check silenzioso (solo se loggato)
  if (getOpToken()) _healthCheck();
  _datiVecchi = {};
  _datiLetti = Date.now();
  // dati pronti: se l'utente ha già aperto il Piano (era vuoto in attesa
  // dei dati), lo ridisegniamo ora che collaboratori e cache ci sono
  window._loadAllDone = true;
  if (typeof _personaPaginaAnnota === 'function') _personaPaginaAnnota(); // chi usa questa pagina (rientro)
  if (typeof preparaLibrerie === 'function') preparaLibrerie();
  // backup automatico: parte da solo (solo admin) senza intralciare il login
  if (typeof _backupAutoCheck === 'function') setTimeout(() => _backupAutoCheck(), 6000);
  // generazione automatica del piano: controllo all avvio e ogni mezz ora
  if (typeof pianoAutoAvvia === 'function') pianoAutoAvvia();
  try {
    if ((localStorage.getItem('pagina_corrente') || '') === 'piano' && typeof renderPiano === 'function') renderPiano();
  } catch (e) {}
}

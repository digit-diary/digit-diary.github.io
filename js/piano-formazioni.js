/**
 * Diario Collaboratori · Casino Lugano SA
 * © 2026 Suisse Prestige Sagl, Via Rinaldo Simen 18, 6900 Lugano, Svizzera. Tutti i diritti riservati.
 * Uso consentito solo con licenza (vedi il file LICENZA).
 * File: piano-formazioni.js
 *
 * SCHEDA FORMAZIONI del Piano: si sceglie l allievo, la competenza (dalla
 * configurazione della scheda Formazione: reparti, competenze e livelli sono gli
 * stessi), uno o piu formatori (anche diversi per diurni e notti: per ogni giorno il
 * primo libero nell ordine scelto), quanti giorni e in che periodo (in qualsiasi mese,
 * anche a cavallo di due: ogni proposta sta dentro un mese). Il programma:
 *  - prende la sequenza dei turni dal MODELLO del reparto (dai piani veri: cassa
 *    C0, C4, C23 poi C15, C5; rec R22 x2 poi R23 x3; sala S22 x2 poi S7 x3),
 *    prima i diurni poi le notti, le notti se possibile nel fine settimana;
 *  - cerca i giorni migliori nel periodo e, se il piano e gia fatto, le PROPOSTE DI
 *    CAMBI con lo stesso motore della bozza (piano-ricerca.js) e le stesse regole di
 *    Valida regole, toccando meno celle possibile. L allievo e IN PIU rispetto al
 *    fabbisogno: il posto lo copre il formatore.
 *  - ogni proposta si stampa PRIMA di confermare; Annulla = non cambia niente;
 *  - applicata: celle con il commento "FORMAZIONE CASSA con ..." (al formatore il nome
 *    dell allievo, all allievo il nome del formatore), Annulla del piano;
 *  - finita: formazione svolta nella scheda Formazione (storico HR), competenza
 *    certificata (il livello si aggiorna da solo), punti a formatore e allievo se gli
 *    incentivi sono attivi.
 *  - v483: presti e notti a scelta, formatori anche con altri turni (il loro turno passa a chi
 *    lo puo fare), solo proposte corrette dalla piu semplice, alternative con altre date o altri
 *    formatori quando si cambiano meno turni.
 * Le formazioni si salvano nella tabella moduli (tipo formazione_piano), come i fogli
 * dei cambi turno: resta lo storico di ognuno.
 */
const FORM_TIPO = 'formazione_piano';
// modelli predefiniti, dai piani di luglio-ottobre 2026; modificabili nella scheda
const FORM_MODELLI_BASE = {
  CASSA: { diurni: ['C0', 'C4', 'C23'], notti: ['C15', 'C5'] },
  REC: { diurni: ['R22', 'R22'], notti: ['R23', 'R23', 'R23'] },
  SALA: { diurni: ['S22', 'S22'], notti: ['S7', 'S7', 'S7'] },
};
// giorno utilizzabile per la formazione: cella vuota, un turno (si sposta) o un riposo. Ogni
// altro codice (vacanze, malattie, permessi, corsi...) e un assenza. Prima c era una lista
// fissa di assenze e MA, MI, PC, MT, NS, P non ne facevano parte: la formazione si metteva
// sopra (controllo affiancamenti 11/12/2026)
const FORM_RIPOSI = ['C', 'WD'];
function _formCodiceLibero(cod) {
  const c = String(cod || '').toUpperCase();
  return !c || FORM_RIPOSI.includes(c) || !!_pianoTurnoInfo(c);
}
// la cella e di una formazione (allievo o formatore): nota FORMAZIONE ...
function _formCellaDiFormazione(c) {
  return !!c && /^FORMAZIONE /.test(String(c.commento || ''));
}
// commento atteso sulla cella di una formazione salvata (per Annulla: solo le celle sue)
function _formCommentoAtteso(d, nome, g) {
  return 'FORMAZIONE ' + d.reparto + ' con ' + (nome === d.allievo ? g.formatore : d.allievo);
}

function puoPianificareFormazioni() {
  return typeof puoAzioniAutoPiano === 'function' && puoAzioniAutoPiano('formazioni');
}

// ---------------------------------------------------------------- competenze e gruppi
// la competenza (scheda Formazione) e il gruppo dei turni del settore. In ordine:
// 1) l abbinamento scelto nella scheda Formazioni (impostazione piano_formazione_modelli,
//    settore._gruppi); 2) quello automatico dal nome (Slots: cassa, reception, sala...);
// 3) se il settore ha un solo gruppo di turni (Tavoli, Valet, Cleaning), quello (v371).
function _formGruppiSettore() {
  return [...new Set(_pianoTurniReparto().map((t) => String(t.gruppo || '').toUpperCase()))].filter(Boolean);
}
function _formCfgSettore() {
  return (window._formModelli || {})[_pianoReparto()] || {};
}
function _formGruppoDi(comp) {
  const gruppi = _formGruppiSettore();
  const scelto = String((_formCfgSettore()._gruppi || {})[comp.key] || '').toUpperCase();
  if (scelto && gruppi.includes(scelto)) return scelto;
  const auto = _formGruppoAuto(comp, gruppi);
  if (auto) return auto;
  return gruppi.length === 1 ? gruppi[0] : null;
}
function _formGruppoAuto(comp, gruppi) {
  const k = String(comp.key || '') + ' ' + String(comp.label || '');
  const prova = [
    [/cass/i, 'CASSA'],
    [/(recep|ricez|\brec\b)/i, 'REC'],
    [/(sala|slot)/i, 'SALA'],
    [/accogl/i, 'ACCOGLIENZA'],
    [/(\bbo\b|back)/i, 'BO'],
    [/(\bsup\b|superv)/i, 'SUP'],
  ];
  for (const [re, g] of prova) if (re.test(k) && gruppi.includes(g)) return g;
  const diretto = String(comp.key || '').toUpperCase();
  return gruppi.includes(diretto) ? diretto : null;
}
// competenze della scheda Formazione per il settore APERTO NEL PIANO (non quello
// dell app: dal Piano si puo guardare un altro settore)
function _formCompetenzeSettore(rep) {
  const all = typeof getCompetenzeConfigAll === 'function' ? getCompetenzeConfigAll() : {};
  const l = all[rep || _pianoReparto()] || [];
  return typeof _compOrdinate === 'function' ? _compOrdinate(l) : l;
}
function _formCompetenze() {
  const comps = _formCompetenzeSettore();
  return comps.map((c) => Object.assign({}, c, { gruppo: _formGruppoDi(c) })).filter((c) => c.gruppo);
}
// modello della competenza: quello salvato per la competenza (settore._comp), poi
// quello salvato per il gruppo (come finora in Slots), poi i predefiniti, poi i turni
// del gruppo (un diurno e una notte). Accetta anche il solo nome del gruppo.
function _formModello(comp) {
  const cfg = _formCfgSettore();
  const gruppo = typeof comp === 'string' ? comp : comp.gruppo;
  const perComp = typeof comp === 'string' ? null : (cfg._comp || {})[comp.key];
  if (perComp && ((perComp.diurni || []).length || (perComp.notti || []).length)) return perComp;
  if (cfg[gruppo] && (cfg[gruppo].diurni || []).length) return cfg[gruppo];
  if (FORM_MODELLI_BASE[gruppo]) return FORM_MODELLI_BASE[gruppo];
  const turni = _pianoTurniReparto().filter(
    (t) => String(t.gruppo || '').toUpperCase() === gruppo && t.attivo !== false,
  );
  const d = turni.find((t) => t.tipo !== 'NOTTURNO');
  const n = turni.find((t) => t.tipo === 'NOTTURNO');
  return { diurni: d ? [d.codice, d.codice] : [], notti: n ? [n.codice, n.codice, n.codice] : [] };
}
// sequenza dei turni per n giorni: prima i diurni poi le notti, nella proporzione del modello
function _formSequenza(comp, n) {
  const m = _formModello(comp);
  const lD = (m.diurni || []).length;
  const lN = (m.notti || []).length;
  if (!lD && !lN) return [];
  let nd = lN ? Math.round((n * lD) / (lD + lN)) : n;
  if (lD && lN && n >= 2) nd = Math.min(n - 1, Math.max(1, nd));
  if (!lD) nd = 0;
  const out = [];
  for (let i = 0; i < nd; i++) out.push({ codice: m.diurni[i % lD], fase: 'D' });
  for (let i = 0; i < n - nd; i++) out.push({ codice: m.notti[i % lN], fase: 'N' });
  return out;
}
// sequenza con i PRESTI e le NOTTI scelti (es. 2 e 3)
function _formSequenzaDN(comp, nd, nn) {
  const m = _formModello(comp);
  const d = m.diurni || [];
  const no = m.notti || [];
  const out = [];
  for (let i = 0; i < nd && d.length; i++) out.push({ codice: d[i % d.length], fase: 'D' });
  for (let i = 0; i < nn && no.length; i++) out.push({ codice: no[i % no.length], fase: 'N' });
  return out;
}
// ULTIMI GIORNI CON IL SUPERVISOR (titolare 25/12/2026): gli ultimi k giorni li fa un supervisor,
// sullo stesso turno dell allievo (C23, C0...); il suo turno Z lo prende un altro. come: 'dentro'
// il totale, oppure in piu di presto ('piuD') o di notte ('piuN')
function _formSequenzaSup(comp, nd, nn, k, come) {
  const base = _formSequenzaDN(comp, nd, nn);
  if (!k) return base;
  if (come === 'piuD' || come === 'piuN') {
    const fase = come === 'piuD' ? 'D' : 'N';
    const gia = base.filter((x) => x.fase === fase).length;
    const tutti = _formSequenzaDN(comp, fase === 'D' ? gia + k : 0, fase === 'N' ? gia + k : 0);
    return base.concat(tutti.slice(gia).map((x) => Object.assign(x, { sup: true })));
  }
  return base.map((x, i) => (i >= base.length - k ? Object.assign(x, { sup: true }) : x));
}
// supervisor che possono seguire quella competenza: funzione SUP e turni del modello possibili A
// MANO (la bozza non mette i SUP in cassa o al rec: qui lo chiede chi pianifica)
function _formSupervisori(comp) {
  const m = _formModello(comp);
  const cod = (m.diurni || []).concat(m.notti || [])[0];
  const t = _pianoTurniReparto().find((x) => x.codice === cod);
  return collaboratoriCache
    .filter(
      (c) =>
        c.attivo !== false &&
        _pianoAppartieneAlReparto(c) &&
        String((_pianoCollabInfo(c.nome) || c).funzione || '').toUpperCase() === 'SUP' &&
        (!t || _pianoIdoneoAMano(c.nome, t)),
    )
    .map((c) => c.nome)
    .sort((a, b) => a.localeCompare(b));
}
// presti e notti proposti per la competenza scelta (secondo il modello dei turni)
function formazioneProponiGiorni(pre) {
  const sel = document.getElementById('fz-comp');
  const comp = sel && _formCompetenze().find((c) => c.key === sel.value);
  if (!comp) return;
  const m = _formModello(comp);
  const seq = _formSequenza(comp, (pre && pre.n) || 5);
  [
    ['fz-nd', 'D', m.diurni, pre && pre.nd],
    ['fz-nn', 'N', m.notti, pre && pre.nn],
  ].forEach(([id, fase, turni, dato]) => {
    const el = document.getElementById(id);
    if (!el) return;
    const ha = !!(turni || []).length;
    el.disabled = !ha;
    el.value = !ha ? 0 : dato != null ? dato : seq.filter((x) => x.fase === fase).length;
    el.title = ha ? 'Turni del modello: ' + turni.join(', ') : 'Nessun turno di questo tipo nel modello';
  });
}
// formatori di una competenza: spunta fmt_<chiave> nelle competenze del collaboratore
function _formFormatori(compKey) {
  return collaboratoriCache
    .filter((c) => c.attivo !== false && (c.competenze || {})['fmt_' + compKey] === true)
    .map((c) => c.nome);
}
function _formNomeReparto(comp) {
  return String((comp && comp.label) || '').toUpperCase();
}
function _formMeseDopo(ym) {
  const p = ym.split('-');
  const d = new Date(parseInt(p[0]), parseInt(p[1]), 15);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}
function _formMeseNome(ym) {
  const p = String(ym).split('-');
  return ((typeof MESI_FULL !== 'undefined' && MESI_FULL[parseInt(p[1]) - 1]) || ym) + ' ' + p[0];
}

// gruppi di turni fatti da ognuno nel mese aperto e nelle settimane a cavallo: come
// la bozza, chi non ha settori assegnati e abilitato ai gruppi che fa davvero
function _formIdoneitaStoria() {
  const out = {};
  (typeof _pianoRigheSettimane === 'function' ? _pianoRigheSettimane() : _pianoRighe || []).forEach((r) => {
    const t = _pianoTurnoInfo(r.codice);
    if (t) (out[r.collaboratore] = out[r.collaboratore] || new Set()).add(t.gruppo);
  });
  return out;
}

// ---------------------------------------------------------------- allievo nuovo
// NUOVO ALLIEVO dalla Nuova formazione: entra come gli altri jolly del settore
// (funzione e percentuale piu frequenti fra i jolly attivi; HOST 80% se non ce ne
// sono). Finche non si applica una proposta resta solo in memoria (provvisorio):
// chiudendo senza applicare non resta niente; applicando si salva nel database e
// riceve i turni bloccati di partenza come ogni collaboratore nuovo.
function _formJollyBase() {
  const jolly = collaboratoriCache.filter(
    (c) => c.attivo !== false && c.is_jolly && !c._provvisorio && (c.reparto_dip || 'slots') === _pianoReparto(),
  );
  const piuFrequente = (f, base) => {
    const conta = {};
    jolly.forEach((c) => {
      const k = c[f];
      if (k != null && k !== '') conta[k] = (conta[k] || 0) + 1;
    });
    const k = Object.keys(conta).sort((a, b) => conta[b] - conta[a])[0];
    return k == null ? base : k;
  };
  return {
    funzione: String(piuFrequente('funzione', 'HOST')),
    percentuale: parseFloat(piuFrequente('percentuale', 0.8)) || 0.8,
    is_jolly: true,
  };
}
function _formTogliAllievoProvvisorio() {
  if (typeof collaboratoriCache === 'undefined') return;
  for (let i = collaboratoriCache.length - 1; i >= 0; i--)
    if (collaboratoriCache[i] && collaboratoriCache[i]._provvisorio) collaboratoriCache.splice(i, 1);
}
// salva l allievo provvisorio (al momento di Applica); false se non riesce
async function _formSalvaAllievoNuovo(nome) {
  const prov = collaboratoriCache.find((c) => c._provvisorio && c.nome === nome);
  if (!prov) return true;
  try {
    const dati = {
      nome: prov.nome,
      attivo: true,
      reparto_dip: prov.reparto_dip,
      funzione: prov.funzione,
      percentuale: prov.percentuale,
      is_jolly: true,
    };
    const cr = await secPost('collaboratori', dati);
    const nuovo = cr && cr[0];
    if (!nuovo) throw new Error('il database non ha restituito il collaboratore');
    Object.keys(prov).forEach((k) => delete prov[k]);
    Object.assign(prov, nuovo);
    logAzione('Collaboratore creato da formazione', nuovo.nome + ' (jolly ' + (nuovo.funzione || '') + ')');
    // collegato dappertutto come con "Aggiungi collaboratore": stessa lista per piano,
    // Gestione collaboratori, Organico, schede e menu dei nomi
    collaboratoriCache.sort((a, b) => a.nome.localeCompare(b.nome));
    if (typeof aggiornaNomi === 'function') aggiornaNomi();
    if (typeof renderCollaboratoriUI === 'function') renderCollaboratoriUI();
    return true;
  } catch (e) {
    toastErrore('Nuovo allievo non salvato: ' + (e.message || e) + '. La formazione non è stata applicata');
    return false;
  }
}

// ---------------------------------------------------------------- scelta persone
// LISTA CON RICERCA E SPUNTE: si scrive per filtrare, si spuntano una o piu persone;
// le scelte restano in alto come etichette numerate (l ordine e la preferenza: il
// primo formatore e quello proposto per primo) e si tolgono con la x.
// gruppi: [{ titolo, nomi, chiuso }]; chiuso = testo del pulsante che lo apre (la ricerca li trova
// comunque)
window._selPers = window._selPers || {};
function _selPersHtml(id, gruppi, scelti, opz) {
  opz = opz || {};
  const tutti = [];
  gruppi.forEach((g) => g.nomi.forEach((n) => tutti.includes(n) || tutti.push(n)));
  window._selPers[id] = {
    gruppi: gruppi,
    tutti: tutti,
    scelti: (scelti || []).filter((n) => tutti.includes(n)),
    numeri: !!opz.numeri,
    dettagli: opz.dettagli || {},
  };
  return (
    '<div class="selpers" id="' +
    id +
    '"><div class="selpers-scelti" id="' +
    id +
    '-scelti"></div><input type="search" class="selpers-cerca" id="' +
    id +
    '-cerca" placeholder="' +
    escP(opz.segnaposto || 'Cerca per nome...') +
    '" oninput="selPersDisegna(\'' +
    id +
    '\')" autocomplete="off"><div class="selpers-lista" id="' +
    id +
    '-lista"></div></div>'
  );
}
function selPersDisegna(id) {
  const st = window._selPers[id];
  if (!st) return;
  const elS = document.getElementById(id + '-scelti');
  const elL = document.getElementById(id + '-lista');
  if (!elS || !elL) return;
  elS.innerHTML = st.scelti
    .map(
      (n, k) =>
        '<span class="selpers-chip">' +
        (st.numeri && st.scelti.length > 1 ? '<b>' + (k + 1) + '.</b> ' : '') +
        escP(n) +
        '<button type="button" title="Togli" aria-label="Togli ' +
        escP(n) +
        '" onclick="selPersCambia(\'' +
        id +
        "'," +
        st.tutti.indexOf(n) +
        ',false)">&times;</button></span>',
    )
    .join('');
  const q = String((document.getElementById(id + '-cerca') || {}).value || '')
    .trim()
    .toLowerCase();
  let h = '';
  st.gruppi.forEach((g) => {
    const righe = g.nomi.filter((n) => !q || n.toLowerCase().includes(q));
    if (!righe.length) return;
    if (g.chiuso && !q && !st.aperto) {
      h +=
        '<button type="button" class="btn-act" style="margin:8px" onclick="selPersApri(\'' +
        id +
        '\')">' +
        escP(g.chiuso) +
        ' (' +
        righe.length +
        ')</button>';
      return;
    }
    if (st.gruppi.length > 1) h += '<div class="selpers-gruppo">' + escP(g.titolo) + '</div>';
    righe.forEach((n) => {
      h +=
        '<label class="selpers-riga"><input type="checkbox"' +
        (st.scelti.includes(n) ? ' checked' : '') +
        ' onchange="selPersCambia(\'' +
        id +
        "'," +
        st.tutti.indexOf(n) +
        ',this.checked)"> ' +
        escP(n) +
        (st.dettagli[n]
          ? ' <span style="color:var(--muted);font-size:var(--fs-sm,.8125rem)">· ' + escP(st.dettagli[n]) + '</span>'
          : '') +
        '</label>';
    });
  });
  elL.innerHTML = h || '<div class="selpers-vuota">Nessun nome trovato</div>';
}
function selPersApri(id) {
  if (!window._selPers[id]) return;
  window._selPers[id].aperto = true;
  selPersDisegna(id);
}
function selPersCambia(id, i, on) {
  const st = window._selPers[id];
  const n = st && st.tutti[i];
  if (!n) return;
  st.scelti = st.scelti.filter((x) => x !== n);
  if (on) st.scelti.push(n);
  selPersDisegna(id);
}
function selPersValori(id) {
  return ((window._selPers[id] || {}).scelti || []).slice();
}

// ---------------------------------------------------------------- archivio
function _formTutte() {
  return (typeof moduliCache !== 'undefined' ? moduliCache : []).filter(
    (m) => m.tipo === FORM_TIPO && !m.eliminato && (m.reparto_dip || 'slots') === _pianoReparto(),
  );
}
const _formGg = (d) => String(d || '').slice(8, 10) + '.' + String(d || '').slice(5, 7);
function _formPeriodo(f) {
  const g = (f.dati || {}).giorni || [];
  return g.length ? _formGg(g[0].data) + (g.length > 1 ? '-' + _formGg(g[g.length - 1].data) : '') : '';
}

// ---------------------------------------------------------------- vista
async function _renderPianoFormazioniTab() {
  await _formCaricaConfig();
  await _formCompletaFinite();
  const puo = puoPianificareFormazioni();
  const tutte = _formTutte().sort((a, b) => String(b.data_modulo).localeCompare(String(a.data_modulo)));
  const oggi = oggiLocale();
  let h =
    '<div class="main-card" style="margin-bottom:14px"><div class="card-header" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">Affiancamenti' +
    (puo
      ? ' <button class="btn-add-tipo" style="font-size:var(--fs-sm,.8125rem);padding:3px 12px" onclick="formazioneNuova()">Nuovo affiancamento</button>'
      : '') +
    '</div><div style="padding:12px 14px">';
  h +=
    '<p style="font-size:var(--fs-md,.875rem);color:var(--muted);margin:0 0 10px;max-width:950px">Scegli allievo, competenza, formatore, quanti giorni e il periodo: il programma mette i turni del modello del reparto (prima i diurni, poi le notti, se possibile nel fine settimana). Se il piano è già fatto propone i cambi necessari rispettando tutte le regole, con meno cambi possibile: ogni proposta si stampa prima di confermare. L\'allievo è in più rispetto al fabbisogno: non copre un posto e non resta mai da solo. A formazione finita la competenza viene certificata e il livello si aggiorna nella scheda Formazione.</p>';
  // in corso e pianificate
  const attive = tutte.filter((f) => (f.dati || {}).stato === 'pianificata');
  const svolte = tutte.filter((f) => (f.dati || {}).stato === 'svolta');
  const annullate = tutte.filter((f) => (f.dati || {}).stato === 'annullata');
  // celle ancora nel piano? (dopo un Annulla del piano o un cambio a mano la riga lo dice)
  const verifiche = {};
  await Promise.all(
    attive.map((f) =>
      _formVerificaCelle(f.dati || {})
        .then((v) => (verifiche[f.id] = v))
        .catch(() => {}),
    ),
  );
  const puoCert = isAdmin() || (typeof puoModificare === 'function' && puoModificare('gestione_competenze'));
  const riga = (f) => {
    const d = f.dati || {};
    const fmt = [...new Set((d.giorni || []).map((g) => g.formatore))].join(' / ');
    const fine = ((d.giorni || []).slice(-1)[0] || {}).data || '';
    const ver = verifiche[f.id];
    const stato =
      d.stato === 'annullata'
        ? '<span style="color:var(--muted)">annullata' +
          (d.annullata ? ' il ' + _formGg(String(d.annullata).substring(0, 10)) : '') +
          (d.annullataDa ? ' (' + escP(d.annullataDa) + ')' : '') +
          '</span>'
        : d.stato === 'svolta'
          ? '<span style="color:var(--c-verde,#2c6e49)">svolta' +
            (d.svolta && d.svolta.certificata ? ', certificata' : ', da certificare') +
            '</span>'
          : ver && !ver.presenti
            ? '<span style="color:var(--c-rosso,#b3261e)" title="Annullata dal piano o cambiata a mano: annullala qui">celle non più nel piano</span>'
            : ver && ver.mancanti.length
              ? '<span style="color:var(--c-oro,#b8860b)" title="' +
                escP(ver.mancanti.join('\n')) +
                '">' +
                ver.mancanti.length +
                (ver.mancanti.length === 1 ? ' cella cambiata' : ' celle cambiate') +
                '</span>'
              : fine < oggi
                ? '<span style="color:var(--c-oro,#b8860b)">finita, da certificare</span>'
                : (d.giorni || []).some((g) => g.data <= oggi)
                  ? 'in corso'
                  : 'pianificata';
    return (
      '<tr><td style="text-align:left"><b>' +
      escP(d.allievo || f.collaboratore) +
      '</b></td><td style="text-align:left">' +
      escP((d.comp || {}).label || '') +
      '</td><td style="text-align:left">' +
      escP(fmt) +
      '</td><td title="' +
      escP((d.giorni || []).map((g) => _formGg(g.data) + ' ' + g.codice + ' con ' + g.formatore).join('\n')) +
      '">' +
      _formPeriodo(f) +
      ' · ' +
      escP((d.giorni || []).map((g) => g.codice).join(', ')) +
      '</td><td>' +
      stato +
      '</td><td style="white-space:nowrap"><button class="btn-act" onclick="formazioneStampa(' +
      Number(f.id) +
      ')">Stampa</button>' +
      (puo && d.stato === 'pianificata' && fine < oggi
        ? ' <button class="btn-act" onclick="formazioneSegnaSvolta(' + Number(f.id) + ')">Segna svolta</button>'
        : '') +
      (puo && d.stato === 'pianificata' && fine >= oggi
        ? ' <button class="btn-act" onclick="formazioneModifica(' + Number(f.id) + ')">Modifica</button>'
        : '') +
      (puo && d.stato === 'pianificata'
        ? ' <button class="btn-act del" onclick="formazioneAnnulla(' + Number(f.id) + ')">Annulla</button>'
        : '') +
      (puoCert && d.stato === 'svolta' && !(d.svolta && d.svolta.certificata)
        ? ' <button class="btn-act" onclick="formazioneCertifica(' + Number(f.id) + ')">Certifica</button>'
        : '') +
      '</td></tr>'
    );
  };
  const tabella = (lista, vuoto) =>
    lista.length
      ? '<div style="overflow:auto"><table class="piano-table" style="font-size:var(--fs-sm,.8125rem);min-width:820px"><thead><tr><th style="text-align:left">Allievo</th><th style="text-align:left">Competenza</th><th style="text-align:left">Formatore</th><th>Giorni e turni</th><th>Stato</th><th></th></tr></thead><tbody>' +
        lista.map(riga).join('') +
        '</tbody></table></div>'
      : '<p style="color:var(--muted)">' + vuoto + '</p>';
  h += '<h4 style="margin:6px 0 8px">Pianificate e in corso</h4>' + tabella(attive, 'Nessuna formazione pianificata.');
  h += '<h4 style="margin:14px 0 8px">Svolte</h4>' + tabella(svolte.slice(0, 30), 'Nessuna formazione svolta.');
  // ANNULLATE: prima non comparivano da nessuna parte
  if (annullate.length)
    h +=
      '<details style="margin-top:14px"><summary style="cursor:pointer;font-weight:600">Annullate (' +
      annullate.length +
      ')</summary>' +
      tabella(annullate.slice(0, 30), '') +
      '</details>';
  h += _formStoricoHtml(tutte);
  // configurazione (rara) richiusa: sopra restano le formazioni
  const conf = _formFormatoriHtml(puo) + _formModelliHtml(puo);
  if (conf)
    h +=
      '<details class="sez-come fz-conf"' +
      (window._formConfAperta ? ' open' : '') +
      ' ontoggle="window._formConfAperta=this.open"><summary>Configurazione: formatori e modelli dei turni</summary>' +
      conf +
      '</details>';
  h += '</div></div>';
  return h;
}
// STORICO di ognuno: quante formazioni da formatore e da allievo; col mouse con chi e quando
function _formStoricoHtml(tutte) {
  const per = {};
  const voce = (n) => (per[n] = per[n] || { fmt: [], all: [] });
  tutte
    .filter((f) => (f.dati || {}).stato !== 'annullata')
    .forEach((f) => {
      const d = f.dati || {};
      const comp = (d.comp || {}).label || '';
      voce(d.allievo).all.push(
        comp + ' ' + _formPeriodo(f) + ' con ' + [...new Set((d.giorni || []).map((g) => g.formatore))].join(' / '),
      );
      [...new Set((d.giorni || []).map((g) => g.formatore))].forEach((fm) => {
        const giorni = (d.giorni || []).filter((g) => g.formatore === fm).map((g) => _formGg(g.data));
        voce(fm).fmt.push(comp + ' con ' + d.allievo + ': ' + giorni.join(', '));
      });
    });
  const nomi = Object.keys(per)
    .filter(Boolean)
    .sort(
      (a, b) => per[b].fmt.length + per[b].all.length - (per[a].fmt.length + per[a].all.length) || a.localeCompare(b),
    );
  if (!nomi.length) return '';
  let h =
    '<h4 style="margin:14px 0 8px">Storico di ognuno</h4><p style="font-size:var(--fs-sm,.8125rem);color:var(--muted);margin:0 0 6px">Passa il mouse sul numero per vedere con chi e in quali giorni.</p><div style="overflow:auto"><table class="piano-table" style="font-size:var(--fs-sm,.8125rem)"><thead><tr><th style="text-align:left">Collaboratore</th><th>Da formatore</th><th>Da allievo</th></tr></thead><tbody>';
  nomi.forEach((n) => {
    const p = per[n];
    h +=
      '<tr><td style="text-align:left">' +
      escP(n) +
      '</td><td title="' +
      escP(p.fmt.join('\n')) +
      '" style="cursor:help">' +
      (p.fmt.length || '') +
      '</td><td title="' +
      escP(p.all.join('\n')) +
      '" style="cursor:help">' +
      (p.all.length || '') +
      '</td></tr>';
  });
  return h + '</tbody></table></div>';
}
// FORMATORI ABILITATI per competenza (spunta nella scheda del collaboratore)
function _formFormatoriHtml(puo) {
  const comps = _formCompetenze();
  if (!comps.length) return '';
  let h =
    '<h4 style="margin:14px 0 8px">Formatori</h4><p style="font-size:var(--fs-sm,.8125rem);color:var(--muted);margin:0 0 6px">Chi può formare per ogni competenza: vengono proposti per primi, ma come formatore si può scegliere chiunque sia abilitato a quel reparto.</p>';
  comps.forEach((c) => {
    const fm = _formFormatori(c.key);
    h +=
      '<div style="margin:6px 0;font-size:var(--fs-md,.875rem)"><b style="display:inline-block;min-width:170px">' +
      escP(c.label) +
      '</b> ' +
      (fm.length ? escP(fm.join(', ')) : '<span style="color:var(--muted)">nessuno</span>') +
      (puo
        ? ' <button class="btn-act" style="margin-left:6px" onclick="formazioneScegliFormatori(\'' +
          escP(c.key) +
          '\')">Modifica</button>'
        : '') +
      '</div>';
  });
  return h;
}
// MODELLI per competenza: gruppo dei turni e turni dei diurni e delle notti
function _formModelliHtml(puo) {
  const comps = _formCompetenze();
  const tutte = _formCompetenzeSettore();
  if (!tutte.length) return '';
  const gruppi = _formGruppiSettore();
  const dis = puo ? '' : ' disabled';
  let h =
    '<h4 style="margin:14px 0 8px">Modelli dei turni</h4><p style="font-size:var(--fs-sm,.8125rem);color:var(--muted);margin:0 0 6px">Per ogni competenza: il gruppo di turni dove si fa la formazione e i turni, nell\'ordine (prima i diurni, poi le notti). Con un numero di giorni diverso si tiene la stessa proporzione. Le sigle devono essere turni del gruppo scelto.</p>';
  tutte.forEach((c0) => {
    const c = comps.find((x) => x.key === c0.key) || Object.assign({}, c0, { gruppo: null });
    const m = c.gruppo ? _formModello(c) : { diurni: [], notti: [] };
    const id = escP(c.key);
    h +=
      '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:6px 0;font-size:var(--fs-md,.875rem)"><b style="min-width:150px">' +
      escP(c.label) +
      '</b><select id="fm-g-' +
      id +
      '"' +
      dis +
      ' style="padding:4px 6px"><option value="">gruppo...</option>' +
      gruppi.map((g) => '<option' + (g === c.gruppo ? ' selected' : '') + '>' + escP(g) + '</option>').join('') +
      '</select> diurni <input id="fm-d-' +
      id +
      '" value="' +
      escP((m.diurni || []).join(', ')) +
      '"' +
      dis +
      ' style="width:150px;padding:4px 6px"> notti <input id="fm-n-' +
      id +
      '" value="' +
      escP((m.notti || []).join(', ')) +
      '"' +
      dis +
      ' style="width:150px;padding:4px 6px">' +
      (c.gruppo
        ? ''
        : '<span style="color:var(--c-oro,#b8860b);font-size:var(--fs-sm,.8125rem)">scegli il gruppo</span>') +
      '</div>';
  });
  if (puo)
    h += '<button class="btn-export" style="margin-top:6px" onclick="formazioneSalvaModelli()">Salva modelli</button>';
  return h;
}

// ---------------------------------------------------------------- configurazione
async function _formCaricaConfig() {
  if (window._formModelli !== undefined) return;
  try {
    window._formModelli = JSON.parse((await getImp('piano_formazione_modelli')) || '{}') || {};
  } catch (e) {
    window._formModelli = {};
  }
}
async function formazioneSalvaModelli() {
  if (!_pianoAzioneAutoConsentita('formazioni')) return;
  const rep = _pianoReparto();
  const cfg = Object.assign({}, window._formModelli || {});
  cfg[rep] = Object.assign({}, cfg[rep] || {});
  const gruppoDi = {};
  _pianoTurniReparto().forEach(
    (t) => (gruppoDi[String(t.codice).toUpperCase()] = String(t.gruppo || '').toUpperCase()),
  );
  const lista = (id) =>
    String((document.getElementById(id) || {}).value || '')
      .split(/[,\s]+/)
      .map((x) => x.trim().toUpperCase())
      .filter(Boolean);
  const errori = [];
  const gruppiScelti = Object.assign({}, cfg[rep]._gruppi || {});
  const modelli = Object.assign({}, cfg[rep]._comp || {});
  _formCompetenzeSettore().forEach((c) => {
    const sel = document.getElementById('fm-g-' + c.key);
    if (!sel) return;
    const g = String(sel.value || '').toUpperCase();
    const d = lista('fm-d-' + c.key);
    const n = lista('fm-n-' + c.key);
    if (!g) {
      if (d.length || n.length) errori.push(c.label + ': scegli il gruppo dei turni');
      delete gruppiScelti[c.key];
      delete modelli[c.key];
      return;
    }
    const fuori = d.concat(n).filter((x) => gruppoDi[x] !== g);
    if (fuori.length)
      errori.push(
        c.label +
          ': ' +
          fuori.join(', ') +
          (fuori.some((x) => !gruppoDi[x])
            ? ' (non sono turni di questo settore)'
            : ' (non sono turni del gruppo ' + g + ')'),
      );
    gruppiScelti[c.key] = g;
    modelli[c.key] = { diurni: d, notti: n };
  });
  if (errori.length) {
    toastErrore('Modelli non salvati. ' + errori.join(' · '));
    return;
  }
  cfg[rep]._gruppi = gruppiScelti;
  cfg[rep]._comp = modelli;
  if (!(await salvaImp('piano_formazione_modelli', JSON.stringify(cfg)))) return;
  window._formModelli = cfg;
  logAzione('Formazioni: modelli dei turni', rep);
  toast('Modelli salvati');
  renderPiano();
}
async function formazioneScegliFormatori(compKey) {
  if (!_pianoAzioneAutoConsentita('formazioni')) return;
  const comp = _formCompetenze().find((c) => c.key === compKey);
  if (!comp) return;
  const membri = collaboratoriCache
    .filter((c) => c.attivo !== false && _pianoAppartieneAlReparto(c))
    .sort((a, b) => a.nome.localeCompare(b.nome));
  // prima chi e gia abilitato al reparto dei turni (gruppo), poi gli altri del settore
  const t = _pianoTurniReparto().find((x) => String(x.gruppo || '').toUpperCase() === comp.gruppo);
  const storia = _formIdoneitaStoria();
  const abil = membri.filter((c) => !t || _pianoIdoneoStatico(c.nome, t, null, storia)).map((c) => c.nome);
  const altri = membri.map((c) => c.nome).filter((n) => !abil.includes(n));
  const prima = _formFormatori(compKey);
  const velo = document.createElement('div');
  velo.className = 'finestra-velo';
  velo.innerHTML =
    '<div class="finestra-box" role="dialog" aria-modal="true" style="width:min(520px,100%)"><h3>Formatori · ' +
    escP(comp.label) +
    '</h3><p style="font-size:var(--fs-sm,.8125rem);color:var(--muted);margin:0 0 10px">Spunta chi può formare per questa competenza: nelle nuove formazioni viene proposto per primo. Cerca scrivendo una parte del nome.</p>' +
    _selPersHtml(
      'fzf-sel',
      [
        { titolo: 'Abilitati a ' + comp.gruppo, nomi: abil },
        { titolo: 'Altri del settore, non abilitati', nomi: altri, chiuso: 'Mostra anche chi non è abilitato' },
      ],
      prima,
    ) +
    '<div class="finestra-pulsanti"><button type="button" class="finestra-no" id="fzf-no">Annulla</button><button type="button" class="finestra-ok" id="fzf-ok">Salva</button></div></div>';
  document.body.appendChild(velo);
  selPersDisegna('fzf-sel');
  const scelti = await new Promise((fine) => {
    document.getElementById('fzf-no').onclick = () => fine(null);
    document.getElementById('fzf-ok').onclick = () => fine(selPersValori('fzf-sel'));
  });
  velo.remove();
  if (!scelti) return;
  const chiave = 'fmt_' + compKey;
  try {
    for (const c of membri) {
      const ha = (c.competenze || {})[chiave] === true;
      const deve = scelti.includes(c.nome);
      if (ha === deve) continue;
      const nuove = Object.assign({}, c.competenze || {});
      if (deve) nuove[chiave] = true;
      else delete nuove[chiave];
      await secPatch('collaboratori', 'id=eq.' + c.id, { competenze: nuove });
      c.competenze = nuove;
    }
  } catch (e) {
    toastErrore('Formatori non salvati: ' + (e.message || e));
    return;
  }
  logAzione('Formazioni: formatori', comp.label + ': ' + (scelti.join(', ') || 'nessuno'));
  toast('Formatori salvati: ' + (scelti.length ? scelti.join(', ') : 'nessuno'));
  renderPiano();
}

// ---------------------------------------------------------------- nuova formazione
async function formazioneNuova(pre) {
  if (!_pianoAzioneAutoConsentita('formazioni')) return;
  await _formCaricaConfig();
  pre = pre || {};
  const comps = _formCompetenze();
  if (!comps.length) {
    toastErrore('Nessuna competenza di questo settore corrisponde a un reparto dei turni');
    return;
  }
  const membri = collaboratoriCache
    .filter((c) => c.attivo !== false && _pianoAppartieneAlReparto(c))
    .map((c) => c.nome)
    .sort((a, b) => a.localeCompare(b));
  // PERIODO IN QUALSIASI MESE: si parte dal mese aperto nel piano (da oggi se e il
  // mese in corso); le date si possono spostare anche nei mesi dopo
  const ym = _pianoMeseSel;
  const oggi = oggiLocale();
  const ultimo = ym + '-' + String(_pianoUltimoGiorno(ym)).padStart(2, '0');
  let dal = pre.dal || (oggi > ym + '-01' && oggi.startsWith(ym) ? oggi : ym + '-01');
  if (dal < oggi) dal = oggi;
  const al = pre.al || (ultimo >= dal ? ultimo : _formPiu(dal, 27));
  const compPre = pre.compKey ? comps.find((c) => c.key === pre.compKey) : comps.find((c) => c.gruppo === pre.gruppo);
  const riga = (et, campo, nota) =>
    '<div style="display:grid;grid-template-columns:140px 1fr;gap:10px;align-items:start;margin:10px 0">' +
    '<label style="padding-top:6px;font-weight:600">' +
    et +
    '</label><div>' +
    campo +
    (nota ? '<div style="font-size:var(--fs-xs,.75rem);color:var(--muted);margin-top:3px">' + nota + '</div>' : '') +
    '</div></div>';
  const velo = document.createElement('div');
  velo.className = 'finestra-velo';
  velo.innerHTML =
    '<div class="finestra-box" role="dialog" aria-modal="true" style="width:min(680px,100%)"><h3>Nuovo affiancamento</h3>' +
    '<div style="font-size:var(--fs-md,.875rem)">' +
    riga(
      'Allievo',
      '<label style="display:inline-flex;gap:6px;align-items:center;margin-bottom:6px;font-size:var(--fs-sm,.8125rem)"><input type="checkbox" id="fz-nuovo" onchange="document.getElementById(\'fz-box-nuovo\').hidden=!this.checked;document.getElementById(\'fz-box-esistente\').hidden=this.checked"> Nuovo allievo, non ancora nel programma</label>' +
        '<div id="fz-box-esistente"><input id="fz-allievo" list="fz-nomi" value="' +
        escP(pre.allievo || '') +
        '" placeholder="Cerca collaboratore..." autocomplete="off" onchange="formazioneAggiornaFormatori()" style="width:100%;padding:6px 8px"><datalist id="fz-nomi">' +
        membri.map((n) => '<option value="' + escP(n) + '">').join('') +
        '</datalist></div>' +
        '<div id="fz-box-nuovo" hidden><div style="display:flex;gap:8px;flex-wrap:wrap"><input id="fz-cognome" placeholder="Cognome" autocomplete="off" style="flex:1;min-width:140px;padding:6px 8px"><input id="fz-nome" placeholder="Nome" autocomplete="off" style="flex:1;min-width:140px;padding:6px 8px"></div>' +
        '<div style="font-size:var(--fs-xs,.75rem);color:var(--muted);margin-top:3px">Entra nel piano come gli altri jolly (' +
        escP(_formJollyBase().funzione) +
        ', ' +
        Math.round(_formJollyBase().percentuale * 100) +
        '%) quando applichi la proposta; si completa poi in Gestione collaboratori.</div></div>',
    ) +
    riga(
      'Competenza',
      '<select id="fz-comp" onchange="formazioneAggiornaFormatori();formazioneProponiGiorni()" style="width:100%;padding:6px 8px">' +
        comps
          .map(
            (c) =>
              '<option value="' +
              escP(c.key) +
              '"' +
              (compPre && compPre.key === c.key ? ' selected' : '') +
              '>' +
              escP(c.label) +
              // il gruppo tra parentesi solo se l etichetta non lo dice gia («Back Office
              // (BO)» restava «Back Office (BO) (BO)», controllo 23/10 D22)
              (String(c.label || '').includes('(' + c.gruppo + ')') ? '' : ' (' + escP(c.gruppo) + ')') +
              '</option>',
          )
          .join('') +
        '</select>',
    ) +
    riga(
      'Formatori diurni',
      '<div id="fz-box-d"></div>',
      'Uno o più, in ordine di preferenza. Vanno bene anche se in quei giorni hanno sala, reception, notti o riposo.',
    ) +
    riga(
      'Formatori notti',
      '<label style="display:inline-flex;gap:6px;align-items:center;margin-bottom:6px"><input type="checkbox" id="fz-stessi" checked onchange="document.getElementById(\'fz-box-n\').hidden=this.checked"> gli stessi dei diurni</label><div id="fz-box-n" hidden></div>',
    ) +
    riga(
      'Giorni',
      '<label>Presti <input id="fz-nd" type="number" min="0" max="10" style="width:64px;padding:6px 8px"></label> &nbsp; <label>Notti <input id="fz-nn" type="number" min="0" max="10" style="width:64px;padding:6px 8px"></label>' +
        '<div style="margin-top:6px"><select id="fz-modo" style="width:100%;padding:6px 8px">' +
        [
          ['pausa', 'Di fila, al massimo un giorno libero in mezzo'],
          ['fila', 'Sempre di fila'],
          ['sparsi', 'Anche sparsi nel periodo (segue i turni che i formatori hanno già)'],
        ]
          .map(
            (o) =>
              '<option value="' + o[0] + '"' + (pre.modo === o[0] ? ' selected' : '') + '>' + escP(o[1]) + '</option>',
          )
          .join('') +
        '</select></div>',
      'Prima i presti, poi le notti, con i turni del modello del reparto.',
    ) +
    riga(
      'Supervisor',
      '<label style="display:inline-flex;gap:6px;align-items:center"><input type="checkbox" id="fz-sup"' +
        (pre.supN ? ' checked' : '') +
        ' onchange="document.getElementById(\'fz-box-sup\').hidden=!this.checked"> Ultimi giorni con il supervisor</label>' +
        '<div id="fz-box-sup"' +
        (pre.supN ? '' : ' hidden') +
        ' style="margin-top:6px"><div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:6px"><select id="fz-sup-n" aria-label="Quanti giorni con il supervisor" style="padding:6px 8px">' +
        [1, 2, 3]
          .map(
            (k) =>
              '<option value="' +
              k +
              '"' +
              (pre.supN === k ? ' selected' : '') +
              '>' +
              (k === 1 ? 'L’ultimo giorno' : 'Gli ultimi ' + k + ' giorni') +
              '</option>',
          )
          .join('') +
        '</select><select id="fz-sup-come" aria-label="Come contare i giorni con il supervisor" style="padding:6px 8px;flex:1;min-width:180px">' +
        [
          ['dentro', 'Dentro i giorni scritti sopra'],
          ['piuD', 'In più, di presto'],
          ['piuN', 'In più, di notte'],
        ]
          .map(
            (o) =>
              '<option value="' +
              o[0] +
              '"' +
              (pre.supCome === o[0] ? ' selected' : '') +
              '>' +
              escP(o[1]) +
              '</option>',
          )
          .join('') +
        '</select></div><div id="fz-box-sup-nomi"></div><div style="font-size:var(--fs-xs,.75rem);color:var(--muted);margin-top:3px">Nessuno spuntato = il programma sceglie fra tutti. Quel giorno il supervisor fa lo stesso turno dell’allievo e il suo turno passa a un altro supervisor.</div></div>',
    ) +
    riga(
      'Periodo',
      '<input id="fz-dal" type="date" value="' +
        dal +
        '" min="' +
        oggi +
        '"> al <input id="fz-al" type="date" value="' +
        al +
        '" min="' +
        oggi +
        '">',
      'Le date esatte (es. dal 10 al 15) o un periodo più lungo, al massimo 3 mesi. Se nel periodo i formatori hanno altri turni, il programma li dà a chi li può fare. I giorni di una proposta stanno dentro lo stesso mese.',
    ) +
    riga(
      'Preferenze',
      '<label style="display:inline-flex;gap:6px;align-items:center"><input type="checkbox" id="fz-weekend"' +
        (pre.weekend === false ? '' : ' checked') +
        '> notti nel fine settimana se possibile</label>',
    ) +
    riga(
      'Tempo di ricerca',
      '<select id="fz-tempo" style="padding:6px 8px"><option value="20">circa 20 secondi</option><option value="45" selected>circa 45 secondi</option><option value="90">circa 90 secondi</option></select>',
      'Tempo totale della ricerca. Nella proposta vedi le celle che cambiano; puoi stamparla prima di confermare.',
    ) +
    '</div><div class="finestra-pulsanti"><button type="button" class="finestra-no" id="fz-no">Annulla</button><button type="button" class="finestra-ok" id="fz-ok">Cerca proposte</button></div></div>';
  document.body.appendChild(velo);
  // scelte di una finestra precedente: si riparte da capo
  delete window._selPers['fz-fmt-d'];
  delete window._selPers['fz-fmt-n'];
  delete window._selPers['fz-sup-nomi'];
  formazioneAggiornaFormatori(pre.formatoriD || pre.formatore, pre.formatoriN, pre.supervisori);
  formazioneProponiGiorni(pre);
  if (pre.formatoriN && String(pre.formatoriN) !== String(pre.formatoriD)) {
    document.getElementById('fz-stessi').checked = false;
    document.getElementById('fz-box-n').hidden = false;
  }
  await new Promise((fine) => {
    document.getElementById('fz-no').onclick = () => {
      _formTogliAllievoProvvisorio();
      velo.remove();
      fine();
    };
    document.getElementById('fz-ok').onclick = async () => {
      _formTogliAllievoProvvisorio();
      const v = (id) => (document.getElementById(id) || {}).value;
      const nuovoAllievo = !!(document.getElementById('fz-nuovo') || {}).checked;
      let trovato = null;
      if (nuovoAllievo) {
        const cognome = String(v('fz-cognome') || '').trim();
        const nome = String(v('fz-nome') || '').trim();
        if (!cognome || !nome) {
          toastErrore('Scrivi cognome e nome del nuovo allievo');
          return;
        }
        const completo = capitalizzaNome(cognome + ' ' + nome);
        // esiste gia (anche disattivato, anche scritto nome e cognome)?
        const gia =
          (typeof _xlsTrovaCollab === 'function' ? _xlsTrovaCollab(completo, collaboratoriCache) : null) ||
          collaboratoriCache.find((c) => c.nome.toLowerCase() === completo.toLowerCase());
        if (gia) {
          toastErrore(
            'Esiste già: ' +
              gia.nome +
              (gia.attivo === false ? ' (disattivato: riattivalo in Gestione collaboratori)' : '') +
              '. Togli la spunta Nuovo allievo e sceglilo dalla lista',
          );
          return;
        }
        _formTogliAllievoProvvisorio();
        trovato = Object.assign(
          { nome: completo, attivo: true, reparto_dip: _pianoReparto(), competenze: {} },
          _formJollyBase(),
          {
            _provvisorio: true,
          },
        );
        // turni bloccati di partenza come ogni collaboratore nuovo (es. S1, S3)
        if (typeof pianoBloccatiDiPartenza === 'function')
          trovato.turni_bloccati = pianoBloccatiDiPartenza(_pianoReparto()) || null;
        collaboratoriCache.push(trovato);
      } else {
        const allievoIn = String(v('fz-allievo') || '').trim();
        trovato =
          typeof _xlsTrovaCollab === 'function'
            ? _xlsTrovaCollab(
                allievoIn,
                collaboratoriCache.filter((c) => c.attivo !== false && _pianoAppartieneAlReparto(c)),
              )
            : null;
        if (!trovato) {
          toastErrore('Allievo non trovato nel settore (per uno nuovo spunta "Nuovo allievo")');
          return;
        }
      }
      const formatoriD = selPersValori('fz-fmt-d');
      const stessi = !!(document.getElementById('fz-stessi') || {}).checked;
      const formatoriN = stessi ? formatoriD.slice() : selPersValori('fz-fmt-n');
      const richiesta = {
        allievo: trovato.nome,
        nuovoAllievo: nuovoAllievo,
        comp: comps.find((c) => c.key === v('fz-comp')),
        formatoriD: formatoriD,
        formatoriN: formatoriN.length ? formatoriN : formatoriD.slice(),
        stessi: stessi,
        nd: Math.max(0, Math.min(10, parseInt(v('fz-nd')) || 0)),
        nn: Math.max(0, Math.min(10, parseInt(v('fz-nn')) || 0)),
        modo: v('fz-modo') || 'pausa',
        dal: v('fz-dal'),
        al: v('fz-al'),
        weekend: !!(document.getElementById('fz-weekend') || {}).checked,
        secondi: parseInt(v('fz-tempo')) || 45,
      };
      richiesta.n = richiesta.nd + richiesta.nn;
      if ((document.getElementById('fz-sup') || {}).checked) {
        richiesta.supN = parseInt(v('fz-sup-n')) || 1;
        richiesta.supCome = v('fz-sup-come') || 'dentro';
        richiesta.supScelti = selPersValori('fz-sup-nomi');
        richiesta.supervisori = (
          richiesta.supScelti.length ? richiesta.supScelti : _formSupervisori(richiesta.comp)
        ).filter((n) => n !== richiesta.allievo);
        if (!richiesta.supervisori.length) {
          toastErrore('Nessun supervisor può fare i turni di ' + richiesta.comp.label);
          return;
        }
        if (richiesta.supCome === 'dentro' && richiesta.supN > richiesta.n) {
          toastErrore('I giorni con il supervisor sono più dei giorni della formazione');
          return;
        }
      }
      if (!richiesta.n) {
        toastErrore('Scrivi quanti presti e quante notti');
        return;
      }
      if (!richiesta.formatoriD.length && !richiesta.formatoriN.length) {
        toastErrore('Scegli almeno un formatore');
        return;
      }
      if (richiesta.formatoriD.concat(richiesta.formatoriN).includes(richiesta.allievo)) {
        toastErrore("L'allievo non può essere anche formatore");
        return;
      }
      if (!richiesta.dal || !richiesta.al || richiesta.al < richiesta.dal) {
        toastErrore('Periodo non valido: la data di fine viene prima di quella di inizio');
        return;
      }
      if (richiesta.dal < oggi) {
        toastErrore('Il periodo non può cominciare nel passato');
        return;
      }
      if (_formPiu(richiesta.dal, 92) < richiesta.al) {
        toastErrore('Periodo troppo lungo: al massimo 3 mesi');
        return;
      }
      // numero di giorni: si conferma prima di generare
      const seq = _formSequenzaSup(richiesta.comp, richiesta.nd, richiesta.nn, richiesta.supN || 0, richiesta.supCome);
      if (richiesta.supN && seq.filter((x) => x.sup).length !== richiesta.supN) {
        toastErrore(
          'Il modello di ' +
            richiesta.comp.label +
            ' non ha turni di ' +
            (richiesta.supCome === 'piuD' ? 'presto' : 'notte') +
            ' per i giorni in più',
        );
        return;
      }
      richiesta.n = seq.length;
      if (!seq.length) {
        toastErrore('Nessun modello di turni per ' + richiesta.comp.gruppo);
        return;
      }
      const elenco = (l) => l.join(', ');
      // stessa competenza gia pianificata per l allievo (prima nessun avviso: due formazioni uguali)
      const gia = _formTutte().find(
        (f) =>
          (f.dati || {}).stato === 'pianificata' &&
          (f.dati || {}).allievo === richiesta.allievo &&
          ((f.dati || {}).comp || {}).key === (richiesta.comp || {}).key,
      );
      const ok = await chiediConferma(
        (gia
          ? '\u26a0 ' +
            richiesta.allievo +
            ' ha già una formazione ' +
            richiesta.comp.label +
            ' pianificata (' +
            _formPeriodo(gia) +
            "). Ne cerchi davvero un'altra?\n\n"
          : '') +
          richiesta.allievo +
          ' · ' +
          richiesta.comp.label +
          ': ' +
          richiesta.n +
          (richiesta.n === 1 ? ' giorno' : ' giorni') +
          ' (presti ' +
          seq.filter((x) => x.fase === 'D').length +
          ', notti ' +
          seq.filter((x) => x.fase === 'N').length +
          '), di regola ' +
          seq.map((x) => x.codice).join(', ') +
          '\nFormatori: ' +
          elenco(richiesta.formatoriD) +
          (elenco(richiesta.formatoriN) !== elenco(richiesta.formatoriD)
            ? ' (diurni), ' + elenco(richiesta.formatoriN) + ' (notti)'
            : '') +
          (richiesta.supN
            ? '\n' +
              (richiesta.supN === 1 ? 'Ultimo giorno' : 'Ultimi ' + richiesta.supN + ' giorni') +
              ' (' +
              seq
                .filter((x) => x.sup)
                .map((x) => x.codice)
                .join(', ') +
              ') con il supervisor: ' +
              (richiesta.supScelti.length ? elenco(richiesta.supScelti) : 'lo sceglie il programma')
            : '') +
          '\nPeriodo: dal ' +
          _formGg(richiesta.dal) +
          ' al ' +
          _formGg(richiesta.al) +
          (nuovoAllievo
            ? '\n\n' + richiesta.allievo + ' è nuovo: viene aggiunto come jolly solo se applichi una proposta.'
            : '') +
          '\n\nCerco le proposte?',
        { titolo: 'Nuovo affiancamento', ok: 'Cerca le proposte' },
      );
      if (!ok) {
        _formTogliAllievoProvvisorio();
        return;
      }
      velo.remove();
      fine();
      await _formCercaProposte(richiesta, seq);
    };
  });
}
// formatori proposti per la competenza scelta: prima i formatori, poi gli abilitati.
// Le scelte gia fatte restano se la persona e ancora nella lista.
function formazioneAggiornaFormatori(preferito, preferitoN, preferitoSup) {
  const sel = document.getElementById('fz-comp');
  if (!sel) return;
  const comp = _formCompetenze().find((c) => c.key === sel.value);
  if (!comp) return;
  // l allievo non e mai fra i suoi formatori (prima compariva e si poteva spuntare: lo
  // fermava solo il controllo alla conferma, controllo 23/10 D22)
  const allEl = document.getElementById('fz-allievo');
  const nuovoEl = document.getElementById('fz-nuovo');
  const allievo =
    allEl && !(nuovoEl && nuovoEl.checked)
      ? String(allEl.value || '')
          .trim()
          .toLowerCase()
      : '';
  const nonAllievo = (n) => !allievo || String(n).toLowerCase() !== allievo;
  const fm = _formFormatori(comp.key).filter(nonAllievo);
  const t = _pianoTurniReparto().find((x) => String(x.gruppo || '').toUpperCase() === comp.gruppo);
  const storia = _formIdoneitaStoria();
  const membri = collaboratoriCache
    .filter((c) => c.attivo !== false && _pianoAppartieneAlReparto(c) && !fm.includes(c.nome) && nonAllievo(c.nome))
    .sort((a, b) => a.nome.localeCompare(b.nome));
  const abil = membri.filter((c) => !t || _pianoIdoneoStatico(c.nome, t, null, storia)).map((c) => c.nome);
  // anche chi non risulta abilitato si puo scegliere, ma dietro un pulsante (titolare 25/12/2026:
  // per la cassa si vedono solo i cassieri)
  const altri = membri.map((c) => c.nome).filter((n) => !abil.includes(n));
  const gruppi = [
    { titolo: 'Formatori di ' + comp.label, nomi: fm.slice().sort((a, b) => a.localeCompare(b)) },
    { titolo: 'Altri abilitati a ' + comp.gruppo, nomi: abil },
    { titolo: 'Altri del settore, non abilitati', nomi: altri, chiuso: 'Mostra anche chi non è abilitato' },
  ].filter((g) => g.nomi.length);
  [
    ['fz-box-d', 'fz-fmt-d'],
    ['fz-box-n', 'fz-fmt-n'],
  ].forEach(([box, id]) => {
    const el = document.getElementById(box);
    if (!el) return;
    const prima = selPersValori(id).filter(nonAllievo);
    // di partenza: il formatore indicato (da Organico) o tutti i formatori della competenza
    const pref = [].concat((id === 'fz-fmt-n' && preferitoN) || preferito || []);
    const scelti = prima.length ? prima : pref.length ? pref : fm.slice();
    el.innerHTML = _selPersHtml(id, gruppi, scelti, { numeri: true, segnaposto: 'Cerca formatore...' });
    selPersDisegna(id);
  });
  const elS = document.getElementById('fz-box-sup-nomi');
  if (!elS) return;
  const prima = selPersValori('fz-sup-nomi').filter(nonAllievo);
  elS.innerHTML = _selPersHtml(
    'fz-sup-nomi',
    [{ titolo: 'Supervisor', nomi: _formSupervisori(comp).filter(nonAllievo) }],
    prima.length ? prima : preferitoSup || [],
    { numeri: true, segnaposto: 'Cerca supervisor...' },
  );
  selPersDisegna('fz-sup-nomi');
}

// ---------------------------------------------------------------- proposte
// GIORNI POSSIBILI nel mese ym (24/12/2026): presti e poi notti dentro il periodo, di fila, con un
// giorno libero in mezzo o sparsi. Per ogni giorno si prova OGNI formatore scelto, anche se ha un
// turno di un altro reparto o e di riposo: il suo turno lo prende un altro (lo cerca il motore).
// costo = quanto lavoro chiede al piano: 0 se il formatore ha gia quel turno. I piu bassi si
// provano per primi. Prima il formatore era il primo libero nell ordine scelto, e basta.
function _formCandidati(r, seq, ym, righe, vacanze, fabb) {
  const malattie = Object.assign({}, _pianoMalattieMese(ym), _pianoCnpMese(ym), _pianoFineMese(ym), _pianoNdMese(ym));
  const celle = {};
  righe.forEach((x) => {
    const k = x.collaboratore + '|' + String(x.data).substring(0, 10);
    if (!celle[k]) celle[k] = x;
  });
  const piu = _formPiu;
  const oggi = oggiLocale();
  // libero: niente assenze nel Diario, vacanze confermate (anche non ancora scritte come V),
  // codici di assenza, celle bloccate, riservate o di un altro settore, e nessun altra formazione
  // quel giorno (prima lo stesso formatore poteva avere due allievi negli stessi giorni)
  const libero = (n, d) => {
    if (malattie[n + '|' + d] || (vacanze && vacanze[n + '|' + d])) return false;
    const c = celle[n + '|' + d];
    return !(
      c &&
      (_pianoCellaRiservata(c) || !_formCodiceLibero(c.codice) || !_pianoCopreQui(c) || _formCellaDiFormazione(c))
    );
  };
  const turno = (n, d) => {
    const c = celle[n + '|' + d];
    return c && _pianoTurnoInfo(c.codice) ? c.codice : '';
  };
  const riposoAMano = (n, d) => {
    const c = celle[n + '|' + d];
    return !!(c && c.protetto && FORM_RIPOSI.includes(String(c.codice).toUpperCase()));
  };
  const modello = _formModello(r.comp);
  const turniFase = { D: [...new Set(modello.diurni || [])], N: [...new Set(modello.notti || [])] };
  const fine = r.al.startsWith(ym) ? r.al : ym + '-' + String(_pianoUltimoGiorno(ym)).padStart(2, '0');
  const inizio = r.dal > ym + '-01' ? r.dal : ym + '-01';
  const memo = {};
  const scelteDi = (d, fase, sup) => {
    const k = d + fase + (sup ? 'S' : '');
    if (memo[k]) return memo[k];
    const out = (memo[k] = []);
    // si cambia solo da domani: i colleghi di oggi non si possono piu spostare
    if (d <= oggi || (_pianoGiornoBloccato(d) && !_pianoGiornoSbloccato(d)) || !libero(r.allievo, d)) return out;
    const dow = new Date(d + 'T12:00:00').getDay();
    const weekend = fase === 'N' && (dow === 5 || dow === 6 || dow === 0);
    const suo = turno(r.allievo, d);
    (sup ? r.supervisori || [] : fase === 'N' ? r.formatoriN : r.formatoriD).forEach((n, k2) => {
      if (n === r.allievo || !libero(n, d)) return;
      const ha = turno(n, d);
      const t = ha && _pianoTurnoInfo(ha);
      const codici = turniFase[fase].slice();
      // un altro turno dello stesso reparto che il formatore ha gia (es. C8): va bene cosi com e
      if (
        t &&
        String(t.gruppo || '').toUpperCase() === r.comp.gruppo &&
        (t.tipo === 'NOTTURNO' ? 'N' : 'D') === fase &&
        !codici.includes(ha)
      )
        codici.push(ha);
      codici.forEach((cod) => {
        // senza un supervisor indicato valgono tutti uguale (non il primo in ordine alfabetico)
        const pari = sup ? !(r.supScelti || []).length : r.tuttiUguali;
        let costo = (pari ? 0 : k2 * 0.15) + (weekend && r.weekend && !sup ? -0.5 : 0);
        if (ha !== cod) {
          costo += ha ? 2 : 2.5;
          // nessuno fa quel turno quel giorno: non c e uno scambio semplice
          if (!((fabb[d] || {})[cod] > 0)) costo += 1.5;
          if (riposoAMano(n, d)) costo += 2;
        }
        if (suo !== cod) costo += suo ? 1 : 0.5;
        if (riposoAMano(r.allievo, d)) costo += 2;
        out.push({
          data: d,
          fase: fase,
          codice: cod,
          formatore: n,
          costo: costo,
          weekend: weekend ? 1 : 0,
          ha: ha,
          sup: !!sup,
        });
      });
    });
    return out;
  };
  const pauseMax = r.modo === 'fila' ? 0 : r.modo === 'sparsi' ? 31 : 1;
  const costoPausa = r.modo === 'sparsi' ? 0.05 : 0.6;
  const out = [];
  for (let s = inizio; s <= fine; s = piu(s, 1)) {
    let fascio = [{ giorni: [], costo: 0, pause: 0 }];
    for (let i = 0; i < seq.length && fascio.length; i++) {
      const nuovi = [];
      fascio.forEach((b) => {
        const prec = b.giorni[i - 1];
        const base = prec ? piu(prec.data, 1) : s;
        for (let p = 0; p <= (prec ? pauseMax - b.pause : 0); p++) {
          const d = piu(base, p);
          if (d > fine) break;
          scelteDi(d, seq[i].fase, seq[i].sup).forEach((x) => {
            // alternative: al massimo due formatori, l allievo non cambia insegnante ogni giorno
            if (
              r.tuttiUguali &&
              !x.sup &&
              new Set(
                b.giorni
                  .filter((g) => !g.sup)
                  .map((g) => g.formatore)
                  .concat(x.formatore),
              ).size > 2
            )
              return;
            const fatto = b.giorni.some((g) => g.codice === x.codice);
            const varia = turniFase[x.fase].some((c) => !b.giorni.some((g) => g.codice === c));
            nuovi.push({
              giorni: b.giorni.concat([x]),
              pause: b.pause + p,
              costo:
                b.costo +
                x.costo +
                p * costoPausa +
                (prec && prec.sup === x.sup && prec.formatore !== x.formatore ? (r.tuttiUguali ? 1 : 0.3) : 0) +
                (x.codice === seq[i].codice ? 0 : 0.2) +
                (fatto && varia ? 0.2 : 0),
            });
          });
        }
      });
      fascio = nuovi.sort((a, b) => a.costo - b.costo).slice(0, 14);
    }
    fascio.slice(0, 5).forEach((b) => {
      if (b.giorni.length !== seq.length) return;
      out.push({
        inizio: s,
        ym: ym,
        giorni: b.giorni.map((g) => ({
          data: g.data,
          fase: g.fase,
          codice: g.codice,
          formatore: g.formatore,
          ha: g.ha,
          sup: g.sup,
        })),
        costo: b.costo,
        weekend: b.giorni.reduce((t, g) => t + g.weekend, 0),
      });
    });
  }
  return out;
}
// i candidati da provare: dal piu semplice, diversi fra loro in almeno due giorni
function _formScegliCandidati(lista, quanti) {
  const ord = lista.slice().sort((a, b) => a.costo - b.costo || a.inizio.localeCompare(b.inizio));
  const firma = (c) => c.giorni.map((g) => g.data + g.codice + g.formatore);
  const scelti = [];
  [2, 1].forEach((minimo) =>
    ord.forEach((c) => {
      if (scelti.length >= quanti || scelti.includes(c)) return;
      const f = firma(c);
      if (scelti.every((x) => f.filter((y) => !firma(x).includes(y)).length >= Math.min(minimo, f.length)))
        scelti.push(c);
    }),
  );
  return scelti;
}
// ALTRI FORMATORI per le alternative: quelli della competenza (Formatori) oppure, se non ce ne
// sono altri, chi ha la competenza ed e abilitato ai turni; mai chi fa tutti i turni (RESP, SUP)
function _formAltriFormatori(r) {
  const usati = new Set((r.formatoriD || []).concat(r.formatoriN || [], r.supervisori || [], [r.allievo]));
  const fm = _formFormatori(r.comp.key).filter((n) => !usati.has(n));
  if (fm.length) return fm;
  const t = _pianoTurniReparto().find((x) => String(x.gruppo || '').toUpperCase() === r.comp.gruppo);
  const storia = _formIdoneitaStoria();
  return collaboratoriCache
    .filter(
      (c) =>
        c.attivo !== false &&
        !usati.has(c.nome) &&
        !c.turni_solo_a_mano &&
        _pianoAppartieneAlReparto(c) &&
        (c.competenze || {})[r.comp.key] === true &&
        !/^(RESP|SOSTRESP|SUP)$/i.test(String((_pianoCollabInfo(c.nome) || c).funzione || '')) &&
        (!t || _pianoIdoneoStatico(c.nome, t, null, storia)),
    )
    .map((c) => c.nome);
}
// perche con le date e i formatori scelti non si puo: chi manca e quando
function _formMotivi(r, righePerMese, vacanze) {
  const out = [];
  [...new Set([r.allievo].concat(r.formatoriD, r.formatoriN, r.supScelti || []))].forEach((n) => {
    const giorni = [];
    for (let d = r.dal; d <= r.al && giorni.length < 8; d = _formPiu(d, 1)) {
      const ym = d.substring(0, 7);
      const c = (righePerMese[ym] || []).find((x) => x.collaboratore === n && String(x.data).startsWith(d));
      const assente = Object.assign(
        {},
        _pianoMalattieMese(ym),
        _pianoCnpMese(ym),
        _pianoFineMese(ym),
        _pianoNdMese(ym),
      )[n + '|' + d];
      if (c && !_formCodiceLibero(c.codice)) giorni.push(_formGg(d) + ' ' + c.codice);
      else if (c && _formCellaDiFormazione(c)) giorni.push(_formGg(d) + ' altra formazione');
      else if (c && _pianoCellaRiservata(c)) giorni.push(_formGg(d) + ' giorno riservato');
      else if (assente || vacanze[n + '|' + d]) giorni.push(_formGg(d) + ' assente');
    }
    if (giorni.length) out.push(n + (n === r.allievo ? ' (allievo)' : '') + ': ' + giorni.join(', '));
  });
  return out;
}
// persone in piu rispetto al fabbisogno (doppioni), senza l allievo
function _formDoppioni(righe, fabb, form) {
  const giorni = new Set(form.giorni.map((g) => g.data));
  const cnt = {};
  righe.forEach((x) => {
    const d = String(x.data).substring(0, 10);
    if (!_pianoCopreFabbisogno(x) || !_pianoTurnoInfo(x.codice)) return;
    if (x.collaboratore === form.allievo && giorni.has(d)) return;
    cnt[d + '|' + x.codice] = (cnt[d + '|' + x.codice] || 0) + 1;
  });
  return Object.keys(cnt).reduce((t, k) => {
    const [d, c] = k.split('|');
    return t + Math.max(0, cnt[k] - ((fabb[d] || {})[c] || 0));
  }, 0);
}
// violazioni che ci sono dopo e non prima: stesso tipo per la stessa persona e lo stesso giorno =
// non e nuova (le ore del mese cambiano di qualche decimale ma non sono una violazione nuova)
function _formViolNuove(prima, dopo) {
  const chiave = (x) => x.replace(/: .*$/, '') + ': ' + x.replace(/^[^:]*: /, '').replace(/[0-9]+([.,][0-9]+)?/g, '#');
  const resto = (prima || []).map(chiave);
  return (dopo || []).filter((x) => {
    const k = resto.indexOf(chiave(x));
    if (k >= 0) resto.splice(k, 1);
    return k < 0;
  });
}
// MENO CAMBI POSSIBILE: ogni cambio trovato si prova a togliere (tutti quelli di una persona, uno
// solo, due dello stesso giorno); resta tolto se il piano non peggiora: stessi posti coperti,
// nessun doppione e nessuna regola in piu
async function _formSemplifica(prep, stato, fissi, fabb, form, prima) {
  const persone = prep.problema.persone;
  const st = {};
  persone.forEach((n) => (st[n] = Object.assign({}, stato[n])));
  const partenza = prep.problema.stato;
  const lista = () => {
    const l = [];
    persone.forEach((n) =>
      Object.keys(st[n]).forEach((d) => {
        if (fissi[n] && fissi[n][d] != null) return;
        if ((st[n][d] || '') !== ((partenza[n] || {})[d] || '')) l.push([n, d]);
      }),
    );
    return l;
  };
  const conta = () => {
    const righe = _ricercaRigheDa(prep, st);
    const eAll = (x) => x.collaboratore === form.allievo && form.giorni.some((g) => String(x.data).startsWith(g.data));
    return {
      righe: righe,
      scoperti: _ricercaScoperti(
        righe.filter((x) => !eAll(x)),
        fabb,
      ),
      doppi: _formDoppioni(righe, fabb, form),
    };
  };
  let ora = conta();
  let nuove = _formViolNuove(prima.voci, _formMisura(ora.righe, fabb, form).voci).length;
  const prova = (gruppo) => {
    const salva = gruppo.map(([n, d]) => st[n][d]);
    gruppo.forEach(([n, d]) => (st[n][d] = (partenza[n] || {})[d] || ''));
    const c = conta();
    if (c.scoperti <= ora.scoperti && c.doppi <= ora.doppi) {
      const v = _formViolNuove(prima.voci, _formMisura(c.righe, fabb, form).voci).length;
      if (v <= nuove) {
        ora = c;
        nuove = v;
        return true;
      }
    }
    gruppo.forEach(([n, d], i) => (st[n][d] = salva[i]));
    return false;
  };
  for (let giro = 0; giro < 3; giro++) {
    let tolto = false;
    const l = lista();
    const perPersona = {};
    l.forEach((x) => (perPersona[x[0]] = perPersona[x[0]] || []).push(x));
    const gruppi = Object.values(perPersona)
      .filter((g) => g.length > 1)
      .concat(l.map((x) => [x]));
    l.forEach((a, i) => l.slice(i + 1).forEach((b) => a[1] === b[1] && gruppi.push([a, b])));
    const diverso = ([n, d]) => (st[n][d] || '') !== ((partenza[n] || {})[d] || '');
    for (const g of gruppi) {
      if (!g.every(diverso)) continue;
      if (prova(g)) tolto = true;
      await pianoCedi();
    }
    if (!tolto) break;
  }
  return st;
}
async function _formCercaProposte(r, seq) {
  const reparto = _formNomeReparto(r.comp);
  const velo = document.createElement('div');
  velo.className = 'finestra-velo';
  velo.innerHTML =
    '<div class="finestra-box" role="dialog" aria-modal="true" style="max-width:480px"><h3>Cerco le proposte</h3><div class="finestra-testo" id="fz-prog">Preparo il mese...</div><div style="height:8px;background:var(--line,#ddd);border-radius:4px;overflow:hidden;margin:10px 0"><div id="fz-barra" style="height:100%;width:0;background:var(--accent2,#1a4a7a)"></div></div>' +
    '<div class="finestra-pulsanti"><button type="button" id="fz-ferma" class="btn-act">Ferma</button></div></div>';
  document.body.appendChild(velo);
  // FERMA (come Prepara più mesi, controllo 23/10 D6): la ricerca finisce la proposta in
  // corso e mostra quelle gia trovate; senza proposte si chiude senza scrivere niente
  let fermato = false;
  const bFerma = velo.querySelector('#fz-ferma');
  if (bFerma)
    bFerma.onclick = () => {
      fermato = true;
      bFerma.disabled = true;
      bFerma.textContent = 'Mi fermo…';
    };
  const prog = (t, f) => {
    const a = document.getElementById('fz-prog');
    const b = document.getElementById('fz-barra');
    if (a) a.textContent = t;
    if (b) b.style.width = Math.round(f * 100) + '%';
  };
  const proposte = [];
  let motivi = [];
  const meseAperto = _pianoMeseSel;
  // il mese aperto nel calendario torna com era (prima restavano in memoria le righe
  // dell ultimo mese cercato: dopo una ricerca su gennaio, dicembre mostrava dati di gennaio)
  const righeAperte = _pianoRighe;
  const bordoAperto = window._pianoRigheBordo;
  const tornaAlMeseAperto = () => {
    _pianoMeseSel = meseAperto;
    _pianoRighe = righeAperte;
    window._pianoRigheBordo = bordoAperto;
  };
  // tempo scelto = tempo TOTALE (prima era solo la ricerca, e la preparazione di ogni
  // proposta si aggiungeva: 10 secondi scelti, quasi un minuto reale)
  const scadenza = Date.now() + r.secondi * 1000;
  // vacanze confermate di allievo e formatori (anche non ancora scritte come V nel piano)
  const vacanze = {};
  try {
    const persone = new Set(
      [r.allievo].concat(r.formatoriD || [], r.formatoriN || [], r.supervisori || [], _formAltriFormatori(r)),
    );
    const anni = [...new Set([r.dal.substring(0, 4), r.al.substring(0, 4)])].map((a) => parseInt(a));
    const vac =
      (await secGet(
        'piano_vacanze?anno=in.(' + anni.map((a) => a - 1 + ',' + a + ',' + (a + 1)).join(',') + ')&limit=6000',
      )) || [];
    vac.forEach((v) => {
      if (!v.confermata || !persone.has(v.collaboratore) || typeof _vacGiorni !== 'function') return;
      anni.forEach((a) => _vacGiorni(v, a).forEach((d) => (vacanze[v.collaboratore + '|' + d] = true)));
    });
  } catch (e) {
    console.warn('vacanze non lette', e);
  }
  // dati di ogni mese del periodo: celle, fabbisogno e misura di partenza
  const mesi = {};
  const righeMesi = () => Object.keys(mesi).reduce((o, k) => Object.assign(o, { [k]: mesi[k].righe }), {});
  const caricaMese = async (ym) => {
    _pianoMeseSel = ym;
    if (!mesi[ym]) {
      const righe = await _pianoCaricaMeseSettore(
        ym + '-01',
        ym + '-' + String(_pianoUltimoGiorno(ym)).padStart(2, '0'),
        _pianoReparto(),
      );
      mesi[ym] = { righe: righe };
    }
    _pianoRighe = mesi[ym].righe;
    return mesi[ym];
  };
  try {
    // il periodo puo toccare piu mesi: si cercano i giorni in ognuno
    let tutti = [];
    // ALTERNATIVE (24/12/2026): stessi formatori in date vicine (due settimane prima e dopo) e
    // stesse date con altri formatori abilitati. Si mostrano a parte, solo se convengono
    const rDate = Object.assign({}, r, { dal: _formPiu(r.dal, -14), al: _formPiu(r.al, 14) });
    if (rDate.dal <= oggiLocale()) rDate.dal = _formPiu(oggiLocale(), 1);
    const altriForm = _formAltriFormatori(r);
    const rForm = Object.assign({}, r, { formatoriD: altriForm, formatoriN: altriForm, tuttiUguali: true });
    let altDate = [];
    let altForm = [];
    for (let ym = rDate.dal.substring(0, 7); ym <= rDate.al.substring(0, 7) && !fermato; ym = _formMeseDopo(ym)) {
      prog('Cerco i giorni possibili in ' + _formMeseNome(ym) + '...', 0);
      const m = await caricaMese(ym);
      m.fabb = await _formFabbisogno();
      // un mese vicino ancora senza piano non serve per le alternative
      const nelPeriodo = ym >= r.dal.substring(0, 7) && ym <= r.al.substring(0, 7);
      if (nelPeriodo) {
        tutti = tutti.concat(_formCandidati(r, seq, ym, m.righe, vacanze, m.fabb));
        if (altriForm.length) altForm = altForm.concat(_formCandidati(rForm, seq, ym, m.righe, vacanze, m.fabb));
      }
      if (m.righe.length)
        altDate = altDate.concat(
          _formCandidati(rDate, seq, ym, m.righe, vacanze, m.fabb).filter((c) =>
            c.giorni.some((g) => g.data < r.dal || g.data > r.al),
          ),
        );
    }
    const quanti = r.secondi >= 90 ? [9, 3] : r.secondi >= 45 ? [6, 2] : [4, 1];
    const richiesti = fermato ? [] : _formScegliCandidati(tutti, quanti[0]);
    const cand = richiesti.concat(
      fermato ? [] : _formScegliCandidati(altDate, quanti[1]).map((c) => Object.assign(c, { alt: 'date' })),
      fermato ? [] : _formScegliCandidati(altForm, quanti[1]).map((c) => Object.assign(c, { alt: 'formatori' })),
    );
    if (!fermato && !richiesti.length) motivi = _formMotivi(r, righeMesi(), vacanze);
    if (fermato) {
      tornaAlMeseAperto();
      _formTogliAllievoProvvisorio();
      velo.remove();
      toast('Ricerca fermata: niente è stato scritto');
      return;
    }
    if (!cand.length) {
      tornaAlMeseAperto();
      _formTogliAllievoProvvisorio();
      velo.remove();
      // il motivo giusto: i giorni di una proposta stanno in un solo mese (prima diceva sempre
      // "assenti", anche quando il periodo era troppo corto o a cavallo di due mesi)
      let stanno = false;
      for (let d = r.dal; d <= r.al && !stanno; d = _formPiu(d, 1)) {
        const f = _formPiu(d, r.n - 1);
        if (f <= r.al && f.substring(0, 7) === d.substring(0, 7)) stanno = true;
      }
      await mostraAvviso(
        stanno
          ? "Nessun periodo possibile: in tutti i giorni scelti allievo o formatori sono assenti (vacanze, malattie, permessi, ND), hanno già un'altra formazione, oppure i giorni sono chiusi." +
              (motivi.length ? '\n\n' + motivi.map((x) => '• ' + x).join('\n') : '') +
              '\n\nProva con un periodo più lungo o con altri formatori.'
          : 'Nessun periodo possibile: i ' +
              r.n +
              ' giorni di fila devono stare nello stesso mese, e dal ' +
              _formGg(r.dal) +
              ' al ' +
              _formGg(r.al) +
              ' non ci stanno.\n\nAllarga il periodo (per esempio fino a metà del mese dopo) oppure scegli meno giorni.',
        { titolo: 'Nuovo affiancamento' },
      );
      return;
    }
    // TEMPO DI LAVORO CHE RESTA per le proposte (controllo 17/12/2026): si scala il tempo di
    // lavoro usato da ciascuna (orologio di lavoro), non l ora reale. Prima, a pagina
    // nascosta, la prima proposta consumava in ore reali quasi tutto il tempo scelto e le altre
    // avevano solo un secondo ciascuna
    let restoLavoro = scadenza - Date.now();
    for (let i = 0; i < cand.length && !(fermato && proposte.length); i++) {
      const c = cand[i];
      const inizioPrep = Date.now();
      const m = await caricaMese(c.ym);
      if (!m.prima) m.prima = _formMisura(m.righe.slice(), m.fabb, null);
      const fabb = m.fabb;
      const primaUff = m.prima;
      prog('Proposta ' + (i + 1) + ' di ' + cand.length + ': dal ' + _formGg(c.inizio), i / cand.length);
      const fissi = {};
      c.giorni.forEach((g) => {
        (fissi[g.formatore] = fissi[g.formatore] || {})[g.data] = g.codice;
        (fissi[r.allievo] = fissi[r.allievo] || {})[g.data] = '~' + g.codice;
      });
      // si cambia solo attorno alla formazione: i suoi giorni e quello prima e dopo
      const finestra = new Set();
      c.giorni.forEach((g) => [-1, 0, 1].forEach((k) => finestra.add(_formPiu(g.data, k))));
      // formatore e allievo: anche la settimana prima e dopo (giorni di fila, ore della
      // settimana, riposo attorno alla domenica guardano piu lontano)
      const settimane = new Set();
      c.giorni.forEach((g) => {
        for (let k = -7; k <= 7; k++) settimane.add(_formPiu(g.data, k));
      });
      const giorniPersona = {};
      Object.keys(fissi).forEach((n) => (giorniPersona[n] = settimane));
      const prep = await _ricercaPrepara({
        estesa: true,
        fissi: fissi,
        giorni: finestra,
        giorniPersona: giorniPersona,
        soloNuoviBuchi: true,
        soloPeggioramenti: true,
      });
      // un buco lasciato dalla formazione si copre (1000) anche se serve un cambio (400);
      // una regola violata pesa sempre di piu
      const motore = PianoRicerca.crea(prep.problema, { pesoScoperto: 1000, pesoCambio: 400, seme: 7 + i });
      // la preparazione conta come tempo di lavoro quando la pagina e visibile
      if (!pianoPaginaNascosta()) restoLavoro -= Date.now() - inizioPrep;
      // il tempo che resta, diviso fra le proposte che mancano (almeno un secondo ciascuna)
      const ms = Math.max(1000, restoLavoro / (cand.length - i));
      // durata sull orologio di lavoro (utils.js): a pagina nascosta stesso lavoro, solo piu lento
      const orologio = pianoOrologio();
      let trascorso = 0;
      while (trascorso < ms && !fermato) {
        motore.passo(40, trascorso / ms);
        trascorso = orologio.passo(40);
        prog(
          'Proposta ' + (i + 1) + ' di ' + cand.length + ': dal ' + _formGg(c.inizio),
          (i + Math.min(1, trascorso / ms)) / cand.length,
        );
        await pianoCedi();
      }
      restoLavoro -= trascorso;
      const ris = await motore.risultatoAsync(() => pianoCedi());
      const form = { allievo: r.allievo, giorni: c.giorni };
      const inizioSempl = Date.now();
      const statoFinale = await _formSemplifica(prep, ris.stato, fissi, fabb, form, primaUff);
      if (!pianoPaginaNascosta()) restoLavoro -= Date.now() - inizioSempl;
      const righeDopo = _ricercaRigheDa(prep, statoFinale);
      const dopoUff = _formMisura(righeDopo, fabb, form);
      const altri = [];
      prep.problema.persone.forEach((n) =>
        Object.keys(statoFinale[n] || {}).forEach((d) => {
          const p0 = ((prep.problema.stato[n] || {})[d] || '').replace(/^~/, '');
          const p1 = (statoFinale[n][d] || '').replace(/^~/, '');
          if (p0 !== p1 && !(fissi[n] && fissi[n][d] != null)) altri.push({ nome: n, data: d, prima: p0, dopo: p1 });
        }),
      );
      const violNuove = _formViolNuove(primaUff.voci, dopoUff.voci);
      const sotto = (x) => / SOTTO il minimo /.test(x);
      proposte.push({
        ym: c.ym,
        candidato: c,
        prep: prep,
        altri: altri,
        persone: [...new Set(altri.map((x) => x.nome))],
        prima: primaUff,
        dopo: dopoUff,
        violNuove: violNuove,
        nuoveLegge: violNuove.filter((x) => _ricercaRegolaDiLegge(x)).length,
        nuoveRegole: violNuove.filter((x) => !_ricercaRegolaDiLegge(x) && !sotto(x)).length,
        nuoveOre: violNuove.filter(sotto).length,
        scopertiNuovi: Math.max(0, dopoUff.scoperti - primaUff.scoperti),
      });
    }
  } catch (e) {
    tornaAlMeseAperto();
    _formTogliAllievoProvvisorio();
    velo.remove();
    console.error(e);
    toastErrore('Ricerca non riuscita: ' + (e.message || e));
    return;
  }
  // il piano resta sul mese che era aperto; applicando si va al mese della proposta
  tornaAlMeseAperto();
  velo.remove();
  // SOLO LE PROPOSTE CORRETTE (nessuna regola nuova violata, nessun posto scoperto in piu), dalla
  // piu semplice: meno turni cambiati, poi meno persone da avvisare. Se non ce n e nessuna si
  // mostrano le meno peggio, dette per quello che sono
  const problemi = (p) => p.nuoveLegge * 3 + p.nuoveRegole + p.scopertiNuovi * 2;
  proposte.forEach((p) => (p.corretta = !problemi(p)));
  proposte.sort(
    (a, b) =>
      problemi(a) - problemi(b) ||
      a.altri.length - b.altri.length ||
      a.persone.length - b.persone.length ||
      a.candidato.costo - b.candidato.costo,
  );
  const chieste = proposte.filter((p) => !p.candidato.alt);
  const corrette = chieste.filter((p) => p.corretta);
  // le alternative si mostrano solo se corrette e con meno turni cambiati della migliore chiesta
  const alternative = proposte.filter(
    (p) => p.candidato.alt && p.corretta && (!corrette.length || p.altri.length < corrette[0].altri.length),
  );
  const prime = corrette.length ? corrette.slice(0, 5) : chieste.slice(0, alternative.length ? 1 : 3);
  window._formProposte = {
    richiesta: r,
    reparto: reparto,
    provate: proposte.length,
    corrette: corrette.length,
    motivi: motivi,
    lista: prime.concat(alternative.slice(0, 3)),
  };
  _formMostraProposte();
}
async function _formFabbisogno() {
  const ym = _pianoMeseSel;
  const fr =
    (await secGet(
      'piano_fabbisogni?data=gte.' +
        ym +
        '-01&data=lte.' +
        ym +
        '-' +
        String(_pianoUltimoGiorno(ym)).padStart(2, '0') +
        '&reparto_dip=eq.' +
        _pianoReparto() +
        '&limit=3000',
    )) || [];
  const f = {};
  fr.forEach((x) => {
    const q = parseInt(x.quantita) || 0;
    if (q) (f[String(x.data).substring(0, 10)] = f[String(x.data).substring(0, 10)] || {})[x.turno_codice] = q;
  });
  return f;
}
function _formPiu(d, k) {
  const x = new Date(d + 'T12:00:00');
  x.setDate(x.getDate() + k);
  return dataLocaleISO(x);
}
// conteggio ufficiale: Valida regole + posti scoperti (l allievo non copre un posto)
function _formMisura(righe, fabb, form) {
  const giorniForm = form ? new Set(form.giorni.map((g) => g.data)) : null;
  const eAllievo = (x) => form && x.collaboratore === form.allievo && giorniForm.has(String(x.data).substring(0, 10));
  const perCopertura = form ? righe.filter((x) => !eAllievo(x)) : righe;
  // le celle dell allievo come saranno scritte (nota FORMAZIONE): Valida non le segna "non
  // formato" (prima ogni proposta aveva 5 regole violate per l allievo e mai "nessuna regola")
  const conNota = form
    ? righe.map((x) => (eAllievo(x) ? Object.assign({}, x, { commento: 'FORMAZIONE ' + form.allievo }) : x))
    : righe;
  const chiavi = form ? [...giorniForm].map((d) => form.allievo + '|' + d) : [];
  chiavi.forEach((k) => _pianoAllieviExtra.add(k));
  try {
    const m = _ricercaMisuraUfficiale(conNota, fabb);
    m.scoperti = _ricercaScoperti(perCopertura, fabb);
    return m;
  } finally {
    chiavi.forEach((k) => _pianoAllieviExtra.delete(k));
  }
}
function _formMostraProposte() {
  const P = window._formProposte;
  if (!P) return;
  const r = P.richiesta;
  const velo = document.createElement('div');
  velo.className = 'finestra-velo';
  velo.id = 'fz-proposte';
  const gg3 = (d) => GIORNI[new Date(d + 'T12:00:00').getDay()].slice(0, 3);
  const cella = (c) => (c ? escP(c) : '<span style="color:var(--muted)">riposo</span>');
  let h =
    '<div class="finestra-box" role="dialog" aria-modal="true" style="width:min(820px,100%);max-height:90vh"><h3>Proposte di affiancamento</h3>' +
    '<div style="font-size:var(--fs-md,.875rem);line-height:1.6"><b>' +
    escP(r.allievo) +
    '</b> · ' +
    escP(r.comp.label) +
    ' · ' +
    r.n +
    (r.n === 1 ? ' giorno' : ' giorni') +
    ' · dal ' +
    _formGg(r.dal) +
    ' al ' +
    _formGg(r.al) +
    '</div><p style="font-size:var(--fs-sm,.8125rem);color:var(--muted);margin:4px 0 0">' +
    (P.corrette
      ? 'Dalla più semplice alla più impegnativa. Nessuna viola regole nuove o lascia posti scoperti in più' +
        ' (soluzioni provate: ' +
        P.provate +
        ')' +
        '. '
      : '') +
    'Niente cambia finché non premi Applica; Stampa per farla vedere prima.</p>';
  const haAlt = P.lista.some((p) => p.candidato.alt);
  if (!P.corrette)
    h +=
      '<div class="fzp-avvisi fzp-errore"><b>Nessuna soluzione corretta con questi formatori e queste date.</b>' +
      ((P.motivi || []).length ? '<br>' + P.motivi.map((x) => escP(x)).join('<br>') : '') +
      '<br>' +
      (haAlt
        ? 'Più sotto trovi le alternative corrette.'
        : 'Prova con altri formatori, con un periodo più lungo o con «Anche sparsi nel periodo».') +
      '</div>';
  let titoloAlt = false;
  if (!P.lista.length) h += '<p style="margin-top:12px">Nessuna proposta trovata.</p>';
  P.lista.forEach((p, i) => {
    const c = p.candidato;
    const ok = p.corretta;
    const nViol = p.nuoveLegge + p.nuoveRegole;
    const livello = p.altri.length <= 5 ? 'Semplice' : p.altri.length <= 10 ? 'Media' : 'Impegnativa';
    if (c.alt && !titoloAlt) {
      titoloAlt = true;
      h +=
        '<h4 style="margin:18px 0 0">Alternative</h4><p style="font-size:var(--fs-sm,.8125rem);color:var(--muted);margin:2px 0 0">Diverse da quello che hai chiesto' +
        (P.corrette ? ', ma con meno turni da cambiare' : '') +
        '.</p>';
    }
    h +=
      '<div class="fzp-card' +
      (ok ? ' ok' : '') +
      '"><div class="fzp-testa"><b>Proposta ' +
      (i + 1) +
      ' · ' +
      _formGg(c.giorni[0].data) +
      ' - ' +
      _formGg(c.giorni[c.giorni.length - 1].data) +
      ' ' +
      escP(_formMeseNome(p.ym || c.giorni[0].data.substring(0, 7))) +
      '</b><span class="fzp-stato">' +
      (ok
        ? livello
        : [
            nViol
              ? nViol +
                (nViol === 1 ? ' regola nuova violata' : ' regole nuove violate') +
                (p.nuoveLegge ? ', ' + p.nuoveLegge + ' di legge' : '')
              : '',
            p.scopertiNuovi
              ? p.scopertiNuovi + (p.scopertiNuovi === 1 ? ' posto scoperto in più' : ' posti scoperti in più')
              : '',
          ]
            .filter(Boolean)
            .join(' · ')) +
      '</span></div>' +
      (c.alt
        ? '<div style="font-size:var(--fs-sm,.8125rem);font-weight:600;margin-top:4px">' +
          (c.alt === 'date'
            ? 'Altre date, stessi formatori'
            : 'Stesso periodo, altri formatori: ' +
              escP([...new Set(c.giorni.filter((g) => !g.sup).map((g) => g.formatore))].join(', '))) +
          '</div>'
        : '') +
      '<div class="fzp-numeri"><span>Altre celle che cambiano: <b>' +
      p.altri.length +
      '</b></span><span>Persone da avvisare: <b>' +
      new Set(
        p.persone.concat(
          [r.allievo],
          c.giorni.filter((g) => g.ha !== g.codice).map((g) => g.formatore),
        ),
      ).size +
      '</b></span><span' +
      (p.scopertiNuovi ? ' class="fzp-rosso"' : '') +
      '>Posti scoperti: <b>' +
      p.prima.scoperti +
      ' → ' +
      p.dopo.scoperti +
      '</b></span>' +
      (c.weekend ? '<span>Notti nel fine settimana: <b>' + c.weekend + '</b></span>' : '') +
      '</div><div class="fzp-sotto">Giorni della formazione</div><div style="overflow-x:auto"><table class="fzp-tab"><thead><tr><th>Giorno</th><th>Turno</th><th>Formatore</th><th>Prima: allievo</th><th>Prima: formatore</th></tr></thead><tbody>' +
      c.giorni
        .map((g) => {
          // cosa facevano prima allievo e formatore (prima non si vedeva: solo il turno nuovo)
          const primaDi = (n) => ((p.prep.righeDi[n + '|' + g.data] || [])[0] || {}).codice || '';
          return (
            '<tr><td>' +
            gg3(g.data) +
            ' ' +
            _formGg(g.data) +
            '</td><td><b>' +
            escP(g.codice) +
            '</b></td><td>' +
            escP(g.formatore) +
            (g.sup ? ' <b>(supervisor)</b>' : '') +
            '</td><td>' +
            cella(primaDi(r.allievo)) +
            '</td><td>' +
            (primaDi(g.formatore) === g.codice ? 'già suo' : cella(primaDi(g.formatore))) +
            '</td></tr>'
          );
        })
        .join('') +
      '</tbody></table></div>';
    if (p.altri.length) {
      const ord = p.altri.slice().sort((a, b) => a.nome.localeCompare(b.nome) || a.data.localeCompare(b.data));
      h +=
        '<div class="fzp-sotto">Altri turni che cambiano</div><div class="fzp-scorri"><table class="fzp-tab"><thead><tr><th>Collaboratore</th><th>Giorno</th><th>Prima</th><th>Dopo</th></tr></thead><tbody>' +
        ord
          .map(
            (x) =>
              '<tr' +
              (typeof _attrCella === 'function' ? _attrCella(x.nome, x.data) : '') +
              '><td>' +
              escP(x.nome) +
              '</td><td>' +
              gg3(x.data) +
              ' ' +
              _formGg(x.data) +
              '</td><td>' +
              cella(x.prima) +
              '</td><td class="fzp-dopo">' +
              cella(x.dopo) +
              '</td></tr>',
          )
          .join('') +
        '</tbody></table></div>';
    } else h += '<div class="fzp-sotto">Nessun altro collega cambia turno</div>';
    if ((p.violNuove || []).length)
      h += '<div class="fzp-avvisi"><b>Da sapere:</b><br>' + p.violNuove.map((x) => escP(x)).join('<br>') + '</div>';
    h +=
      '<div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn-export" onclick="formazioneStampaProposta(' +
      i +
      ')">Stampa</button><button class="btn-export" onclick="formazioneApplicaProposta(' +
      i +
      ')">Applica questa proposta</button></div></div>';
  });
  h +=
    '<div class="finestra-pulsanti"><button type="button" class="finestra-no" onclick="document.getElementById(\'fz-proposte\').remove();window._formProposte=null;_formTogliAllievoProvvisorio();toast(\'Nessuna modifica: proposte chiuse\');renderPiano()">Chiudi senza cambiare niente</button></div></div>';
  velo.innerHTML = h;
  document.body.appendChild(velo);
}
// elenco di chi avvisare, per persona e giorno (stampe)
function _formRigheAvvisi(altri) {
  return altri
    .slice()
    .sort((a, b) => a.nome.localeCompare(b.nome) || a.data.localeCompare(b.data))
    .map((x) => [
      x.nome,
      new Date(x.data + 'T12:00:00').toLocaleDateString('it-IT', {
        weekday: 'short',
        day: '2-digit',
        month: '2-digit',
      }),
      x.prima || 'riposo',
      x.dopo || 'riposo',
    ]);
}
// stampa della proposta, prima di confermare
async function formazioneStampaProposta(i) {
  const P = window._formProposte;
  const p = P && P.lista[i];
  if (!p) return;
  if (!(await assicuraLibreria('jspdf'))) return;
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const r = P.richiesta;
  doc.setFontSize(15);
  doc.text('Proposta di formazione', 14, 16);
  doc.setFontSize(10);
  doc.text(
    'Allievo: ' +
      r.allievo +
      '   Competenza: ' +
      r.comp.label +
      '   Settore: ' +
      (typeof repartoLabel === 'function' ? repartoLabel(_pianoReparto()) : _pianoReparto()),
    14,
    24,
  );
  doc.text(
    'Stampata il ' + new Date().toLocaleDateString('it-IT') + ' da ' + (getOperatore() || '') + ' · da confermare',
    14,
    30,
  );
  doc.autoTable({
    startY: 35,
    theme: 'grid',
    head: [['Giorno', 'Turno', 'Formatore', 'Commento nel piano']],
    body: p.candidato.giorni.map((g) => [
      new Date(g.data + 'T12:00:00').toLocaleDateString('it-IT', {
        weekday: 'short',
        day: '2-digit',
        month: '2-digit',
      }),
      g.codice,
      g.formatore + (g.sup ? ' (supervisor)' : ''),
      'FORMAZIONE ' + P.reparto + ' con ' + g.formatore + ' / con ' + r.allievo,
    ]),
    headStyles: { fillColor: [26, 74, 122] },
    styles: { fontSize: 9 },
  });
  let y = doc.lastAutoTable.finalY + 6;
  doc.setFontSize(11);
  doc.text(
    p.altri.length
      ? 'Altri turni che cambiano, da avvisare (' + p.altri.length + ')'
      : 'Nessun altro cambio necessario',
    14,
    y,
  );
  if (p.altri.length) {
    doc.autoTable({
      startY: y + 3,
      theme: 'grid',
      head: [['Collaboratore', 'Giorno', 'Prima', 'Dopo']],
      body: _formRigheAvvisi(p.altri),
      headStyles: { fillColor: [139, 105, 20] },
      styles: { fontSize: 9 },
    });
    y = doc.lastAutoTable.finalY + 6;
  } else y += 6;
  doc.setFontSize(10);
  doc.text(
    'Controlla le regole: violazioni ' +
      p.prima.violazioni +
      ' -> ' +
      p.dopo.violazioni +
      ' · regole di legge ' +
      p.prima.legge +
      ' -> ' +
      p.dopo.legge +
      ' · posti scoperti ' +
      p.prima.scoperti +
      ' -> ' +
      p.dopo.scoperti,
    14,
    y,
  );
  if ((p.violNuove || []).length) {
    y += 6;
    doc.setFontSize(11);
    doc.text('Violazioni nuove con questa proposta (' + p.violNuove.length + ')', 14, y);
    doc.setFontSize(9);
    p.violNuove.forEach((v) => {
      y += 5;
      doc.text(doc.splitTextToSize('- ' + v, 180)[0], 14, y);
    });
  }
  // l anteprima si apre SOTTO le finestre del programma: prima non si vedeva. La finestra delle
  // proposte si nasconde finche l anteprima e aperta, poi torna com era
  const box = document.getElementById('fz-proposte');
  const anteprima = document.getElementById('pdf-preview-modal');
  if (box && anteprima) {
    box.style.display = 'none';
    const oss = new MutationObserver(() => {
      if (anteprima.classList.contains('hidden')) {
        box.style.display = '';
        oss.disconnect();
      }
    });
    oss.observe(anteprima, { attributes: true, attributeFilter: ['class'] });
  }
  try {
    await mostraPdfPreview(
      doc,
      'proposta_formazione_' + r.allievo.replace(/\s+/g, '_') + '.pdf',
      'Proposta di affiancamento ' + r.allievo,
    );
  } catch (e) {
    if (box) box.style.display = '';
    throw e;
  }
}
// APPLICA: celle della formazione con il commento, altri cambi, fotografia per Annulla
async function formazioneApplicaProposta(i) {
  const P = window._formProposte;
  const p = P && P.lista[i];
  if (!p || !_pianoAzioneAutoConsentita('formazioni')) return;
  const r = P.richiesta;
  const prep = p.prep;
  // allievo nuovo: si salva adesso, prima delle celle
  if (r.nuovoAllievo && !(await _formSalvaAllievoNuovo(r.allievo))) return;
  const box = document.getElementById('fz-proposte');
  if (box) box.remove();
  // la proposta puo essere di un altro mese: si apre quel mese (Annulla del piano
  // fotografa il mese giusto)
  if (p.ym && p.ym !== _pianoMeseSel) {
    _pianoMeseSel = p.ym;
    _pianoViolCelle = {};
    _pianoViolLista = null;
  }
  _pianoRighe = await _pianoCaricaMeseSettore(
    _pianoMeseSel + '-01',
    _pianoMeseSel + '-' + String(_pianoUltimoGiorno(_pianoMeseSel)).padStart(2, '0'),
    _pianoReparto(),
  );
  const passo = _pianoUndoSnap('formazione ' + r.allievo);
  const op = getOperatore();
  const ora = new Date().toISOString();
  const ripristino = [];
  // TUTTE LE CELLE IN UNA SCRITTURA (tutto o niente) e solo se sono ancora quelle lette quando
  // e nata la proposta (controllo 22/12/2026). Prima si scrivevano una alla volta e senza
  // controllo: una V protetta messa intanto da un collega diventava un turno, senza avviso
  const ops = [];
  const metti = (nome, data, esist, dati) =>
    ops.push({ collaboratore: nome, data: data, atteso: _pianoAttesoDi(esist || null), dati: dati });
  let scritto = false;
  try {
    const giorniForm = new Set(p.candidato.giorni.map((g) => g.data));
    // celle della formazione (formatore e allievo)
    for (const g of p.candidato.giorni) {
      for (const [nome, commento] of [
        [g.formatore, 'FORMAZIONE ' + P.reparto + ' con ' + r.allievo],
        [r.allievo, 'FORMAZIONE ' + P.reparto + ' con ' + g.formatore],
      ]) {
        const esist = (prep.righeDi[nome + '|' + g.data] || [])[0];
        // la cella com era, anche protezione e origine (prima Annulla rimetteva i riposi
        // generati come riposi scritti a mano, che Migliora e la bozza non spostavano piu)
        ripristino.push({
          nome: nome,
          data: g.data,
          codice: esist ? esist.codice : '',
          commento: esist ? esist.commento || '' : '',
          protetto: esist ? !!esist.protetto : null,
          generato: esist ? !!esist.generato : null,
        });
        const campi = {
          codice: g.codice,
          commento: commento,
          protetto: true,
          generato: false,
          operatore: op,
          updated_at: ora,
        };
        metti(nome, g.data, esist, esist ? campi : Object.assign({ reparto_dip: _pianoReparto() }, campi));
      }
    }
    // altri cambi proposti (stessa scrittura della bozza migliorata)
    for (const c of p.altri) {
      if (
        giorniForm.has(c.data) &&
        (c.nome === r.allievo || p.candidato.giorni.some((g) => g.formatore === c.nome && g.data === c.data))
      )
        continue;
      const esist = (prep.righeDi[c.nome + '|' + c.data] || [])[0];
      const cod = c.dopo || (prep.conRiempimento ? 'C' : '');
      if (esist) {
        if (!cod) metti(c.nome, c.data, esist, null);
        else if (cod !== esist.codice) metti(c.nome, c.data, esist, { codice: cod, operatore: op, updated_at: ora });
      } else if (cod)
        metti(c.nome, c.data, null, {
          codice: cod,
          protetto: false,
          generato: true,
          reparto_dip: _pianoReparto(),
          operatore: op,
        });
    }
    const es = await _pianoScriviCelle(ops);
    if (!es.ok) {
      _pianoUndoScarta(passo);
      window._formProposte = null;
      _pianoViolCelle = {};
      _pianoViolLista = null;
      await _pianoAvvisaConflitti(es.conflitti, 'Formazione NON messa nel piano: cerca di nuovo le proposte');
      return;
    }
    scritto = true;
    _pianoMemoriaDopo(es.ops, es.righe);
    const dati = {
      allievo: r.allievo,
      comp: { key: r.comp.key, label: r.comp.label },
      gruppo: r.comp.gruppo,
      reparto: P.reparto,
      giorni: p.candidato.giorni.map((g) =>
        Object.assign(
          { data: g.data, codice: g.codice, formatore: g.formatore, fase: g.fase },
          g.sup ? { sup: true } : {},
        ),
      ),
      stato: 'pianificata',
      altriCambi: p.altri.map((x) => {
        // la cella com era (anche un riposo C della bozza): prima Annulla la lasciava vuota
        const e = (prep.righeDi[x.nome + '|' + x.data] || [])[0];
        return {
          nome: x.nome,
          data: x.data,
          prima: x.prima,
          dopo: x.dopo,
          era: e
            ? { codice: e.codice, commento: e.commento || '', protetto: !!e.protetto, generato: !!e.generato }
            : null,
        };
      }),
      richiesta: {
        nd: r.nd,
        nn: r.nn,
        modo: r.modo,
        weekend: r.weekend,
        formatoriD: r.formatoriD,
        formatoriN: r.formatoriN,
        supN: r.supN || 0,
        supCome: r.supCome || '',
        supervisori: r.supScelti || [],
      },
      ripristino: ripristino,
      applicata: ora,
    };
    const salvato = await secPost('moduli', {
      tipo: FORM_TIPO,
      collaboratore: r.allievo,
      data_modulo: p.candidato.giorni[0].data,
      dati: dati,
      operatore: op,
      reparto_dip: _pianoReparto(),
    });
    if (salvato && salvato[0] && typeof moduliCache !== 'undefined') moduliCache.unshift(salvato[0]);
    _pianoAllieviIndiceReset();
    logAzione(
      'Formazione pianificata',
      r.allievo +
        ' · ' +
        r.comp.label +
        ' · ' +
        _formGg(p.candidato.giorni[0].data) +
        '-' +
        _formGg(p.candidato.giorni.slice(-1)[0].data) +
        ' · altri cambi ' +
        p.altri.length,
    );
    toast('Formazione messa nel piano');
  } catch (e) {
    console.error(e);
    if (!scritto) _pianoUndoScarta(passo);
    toastErrore(
      scritto
        ? 'Celle scritte, ma la formazione non è stata registrata: ' +
            (e.message || e) +
            '. Con Annulla del piano si torna a prima.'
        : 'Formazione NON messa nel piano, niente è cambiato: ' + (e.message || e),
      9000,
    );
  }
  window._formProposte = null;
  _pianoViolCelle = {};
  _pianoViolLista = null;
  renderPiano();
}

// ---------------------------------------------------------------- stampa, annulla, svolta
async function formazioneStampa(id) {
  const f = _formTutte().find((x) => x.id === id) || (moduliCache || []).find((x) => x.id === id);
  if (!f) return;
  if (!(await assicuraLibreria('jspdf'))) return;
  const d = f.dati || {};
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  doc.setFontSize(15);
  doc.text('Formazione ' + ((d.comp || {}).label || ''), 14, 16);
  doc.setFontSize(10);
  doc.text('Allievo: ' + (d.allievo || '') + '   Stato: ' + (d.stato || ''), 14, 24);
  doc.autoTable({
    startY: 30,
    theme: 'grid',
    head: [['Giorno', 'Turno', 'Formatore']],
    body: (d.giorni || []).map((g) => [
      new Date(g.data + 'T12:00:00').toLocaleDateString('it-IT', {
        weekday: 'short',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      }),
      g.codice,
      (g.formatore || '') + (g.sup ? ' (supervisor)' : ''),
    ]),
    headStyles: { fillColor: [26, 74, 122] },
  });
  // anche a formazione applicata: chi va avvisato del turno cambiato
  if (d.stato === 'pianificata' && (d.altriCambi || []).length) {
    const y = doc.lastAutoTable.finalY + 8;
    doc.setFontSize(11);
    doc.text('Turni cambiati per farle posto, da avvisare (' + d.altriCambi.length + ')', 14, y);
    doc.autoTable({
      startY: y + 3,
      theme: 'grid',
      head: [['Collaboratore', 'Giorno', 'Prima', 'Dopo']],
      body: _formRigheAvvisi(d.altriCambi),
      headStyles: { fillColor: [139, 105, 20] },
      styles: { fontSize: 9 },
    });
  }
  mostraPdfPreview(
    doc,
    'formazione_' + String(d.allievo || '').replace(/\s+/g, '_') + '.pdf',
    'Formazione ' + (d.allievo || ''),
  );
}
// celle di persone e giorni della formazione, come sono ora nel database
async function _formLeggiCelle(nomi, date) {
  nomi = [...new Set(nomi)];
  date = [...new Set(date.map((x) => String(x).substring(0, 10)))];
  if (!nomi.length || !date.length) return [];
  return (
    (await secGet(
      'piano?collaboratore=in.(' +
        nomi.map((n) => encodeURIComponent(n)).join(',') +
        ')&data=in.(' +
        date.join(',') +
        ')&limit=5000',
    )) || []
  );
}
// le celle della formazione sono ancora nel piano? (Annulla del piano, malattia, cambio a mano)
// Ritorna { presenti, mancanti: ['Nome gg.mm', ...] } contando allievo e formatore di ogni giorno
async function _formVerificaCelle(d, attuali) {
  const giorni = d.giorni || [];
  if (!attuali)
    attuali = await _formLeggiCelle(
      [d.allievo].concat(giorni.map((g) => g.formatore)),
      giorni.map((g) => g.data),
    );
  const out = { presenti: 0, mancanti: [], giorniOk: 0 };
  giorni.forEach((g) => {
    let okG = true;
    [d.allievo, g.formatore].forEach((n) => {
      const c = attuali.find((y) => y.collaboratore === n && String(y.data).substring(0, 10) === g.data);
      if (c && c.codice === g.codice && String(c.commento || '') === _formCommentoAtteso(d, n, g)) out.presenti++;
      else {
        okG = false;
        out.mancanti.push(n + ' ' + _formGg(g.data));
      }
    });
    if (okG) out.giorniOk++;
  });
  return out;
}
async function formazioneAnnulla(id, opz) {
  opz = opz || {};
  if (!_pianoAzioneAutoConsentita('formazioni')) return false;
  const f = _formTutte().find((x) => x.id === id);
  if (!f) return false;
  const d = f.dati || {};
  const altri = (d.altriCambi || []).filter(
    (a) =>
      !(
        (d.giorni || []).some((g) => g.data === a.data) &&
        (a.nome === d.allievo || (d.giorni || []).some((g) => g.formatore === a.nome && g.data === a.data))
      ),
  );
  // ANCHE GLI ALTRI CAMBI (controllo affiancamenti 11/12/2026): prima restavano sempre, e
  // dopo l annullamento c erano turni doppi (due C8, due S5). Ora si sceglie.
  let anche = false;
  const testo =
    (opz.modifica
      ? 'Per modificare, la formazione attuale si annulla e si apre di nuovo la finestra già compilata.\n\n'
      : '') +
    'Annullare la formazione di ' +
    d.allievo +
    ' (' +
    _formPeriodo(f) +
    ')?\n\nLe celle di allievo e formatore tornano come erano prima, se nel frattempo non sono state cambiate a mano.';
  if (altri.length) {
    const sc = await chiediScelta(
      testo +
        '\n\nPer farle posto erano stati cambiati anche ' +
        altri.length +
        (altri.length === 1 ? ' turno di altri colleghi' : ' turni di altri colleghi') +
        ':\n' +
        altri
          .slice(0, 12)
          .map(
            (a) => '• ' + a.nome + ' ' + _formGg(a.data) + ': ' + (a.prima || 'riposo') + ' → ' + (a.dopo || 'riposo'),
          )
          .join('\n') +
        (altri.length > 12 ? '\n• ...' : ''),
      [
        { valore: 'tutto', etichetta: 'Annulla la formazione e rimetti anche i turni dei colleghi' },
        { valore: 'solo', etichetta: 'Annulla solo la formazione (i turni dei colleghi restano)' },
      ],
      { titolo: 'Annulla formazione', annulla: 'Non annullare' },
    );
    if (!sc) return false;
    anche = sc === 'tutto';
  } else if (
    !(await chiediConferma(testo, {
      titolo: 'Annulla formazione',
      ok: 'Sì, annulla la formazione',
      annulla: 'No, lasciala',
    }))
  )
    return false;
  // IN UNA SCRITTURA SOLA e solo se le celle sono ancora QUELLE DI QUESTA formazione: stesso
  // turno e stessa nota (prima bastava una nota FORMAZIONE qualsiasi: annullando una formazione
  // si cancellava il formatore di un altra negli stessi giorni, e un turno cambiato a mano con
  // la nota rimasta tornava come prima). I giorni chiusi non si toccano e si elencano.
  const avvisoRete = !!window._sessioneScadutaAvvisata;
  const rip = d.ripristino || [];
  let attuali = [];
  try {
    attuali = await _formLeggiCelle(
      rip.map((x) => x.nome).concat(anche ? altri.map((a) => a.nome) : []),
      rip.map((x) => x.data).concat(anche ? altri.map((a) => a.data) : []),
    );
  } catch (e) {
    _pianoErroreScrittura('Formazione NON annullata: ', e, avvisoRete);
    return false;
  }
  const ops = [];
  const chiusi = [];
  const cambiate = [];
  const gg = (x) => String(x).substring(8, 10) + '.' + String(x).substring(5, 7);
  const cellaDi = (n, dx) => attuali.find((y) => y.collaboratore === n && String(y.data).substring(0, 10) === dx);
  const chiuso = (dx) => _pianoGiornoBloccato(dx) && !_pianoGiornoSbloccato(dx);
  const ora = new Date().toISOString();
  for (const x of rip) {
    const dx = String(x.data).substring(0, 10);
    const g = (d.giorni || []).find((y) => y.data === dx) || {};
    const cella = cellaDi(x.nome, dx);
    if (!cella || cella.codice !== g.codice || String(cella.commento || '') !== _formCommentoAtteso(d, x.nome, g)) {
      cambiate.push(x.nome + ' ' + gg(dx));
      continue;
    }
    if (chiuso(dx)) {
      chiusi.push(x.nome + ' ' + gg(dx));
      continue;
    }
    const dati = x.codice
      ? { codice: x.codice, commento: x.commento || null, operatore: getOperatore(), updated_at: ora }
      : null;
    if (dati && x.protetto != null) dati.protetto = !!x.protetto;
    if (dati && x.generato != null) dati.generato = !!x.generato;
    ops.push({ collaboratore: x.nome, data: dx, atteso: _pianoAttesoDi(cella), dati: dati });
  }
  let altriRimessi = 0;
  if (anche)
    for (const a of altri) {
      const dx = String(a.data).substring(0, 10);
      const cella = cellaDi(a.nome, dx);
      const ora2 = cella ? String(cella.codice || '') : '';
      // ancora come l aveva lasciata la formazione? (un riposo scritto come C conta come vuoto)
      const come = ora2 === String(a.dopo || '') || (!a.dopo && ora2 === 'C');
      if (!come) {
        cambiate.push(a.nome + ' ' + gg(dx));
        continue;
      }
      if (chiuso(dx)) {
        chiusi.push(a.nome + ' ' + gg(dx));
        continue;
      }
      if (!a.prima && !a.era && !cella) continue;
      ops.push({
        collaboratore: a.nome,
        data: dx,
        atteso: _pianoAttesoDi(cella || null),
        dati: a.era
          ? {
              codice: a.era.codice,
              commento: a.era.commento || null,
              protetto: a.era.protetto,
              generato: a.era.generato,
              operatore: getOperatore(),
              updated_at: ora,
            }
          : a.prima
            ? { codice: a.prima, operatore: getOperatore(), updated_at: ora }
            : null,
      });
      altriRimessi++;
    }
  const passo = _pianoUndoSnap('annulla formazione ' + _cognomeDi(d.allievo));
  let es = { ok: true, ops: [], righe: [] };
  if (ops.length) {
    try {
      es = await _pianoScriviCelle(ops);
    } catch (e) {
      _pianoUndoScarta(passo);
      _pianoErroreScrittura('Formazione NON annullata: ', e, avvisoRete);
      return false;
    }
    if (!es.ok) {
      _pianoUndoScarta(passo);
      await _pianoAvvisaConflitti(es.conflitti, 'Formazione non annullata');
      return false;
    }
    _pianoMemoriaDopo(es.ops, es.righe);
  } else _pianoUndoScarta(passo);
  const tornate = ops.length - altriRimessi;
  const nuovi = Object.assign({}, d, {
    stato: 'annullata',
    annullata: new Date().toISOString(),
    annullataDa: getOperatore(),
  });
  await secPatch('moduli', 'id=eq.' + id, { dati: nuovi });
  f.dati = nuovi;
  _pianoAllieviIndiceReset();
  logAzione(
    'Formazione annullata',
    d.allievo +
      ' · ' +
      _formPeriodo(f) +
      ' · celle rimesse ' +
      tornate +
      (anche ? ' · turni dei colleghi rimessi ' + altriRimessi : ''),
  );
  toast(
    'Formazione annullata: ' +
      tornate +
      (tornate === 1 ? ' cella rimessa' : ' celle rimesse') +
      (anche ? ', ' + altriRimessi + ' turni dei colleghi rimessi' : ''),
  );
  if (chiusi.length || cambiate.length)
    await mostraAvviso(
      (chiusi.length
        ? 'Giorni chiusi, non toccati (per rimetterli: sblocca il giorno e correggi a mano):\n' +
          chiusi.map((x) => '• ' + x).join('\n') +
          '\n\n'
        : '') +
        (cambiate.length
          ? 'Celle cambiate dopo la formazione (a mano, malattia o altro), lasciate come sono:\n' +
            cambiate.map((x) => '• ' + x).join('\n')
          : ''),
      { titolo: 'Formazione annullata' },
    );
  if (!opz.modifica) renderPiano();
  return true;
}
// MODIFICA: annulla e riapre la finestra con gli stessi dati (allievo, competenza, formatore,
// giorni e periodo). Prima per cambiare una formazione bisognava annullarla e rifarla a mano.
async function formazioneModifica(id) {
  const f = _formTutte().find((x) => x.id === id);
  if (!f) return;
  const d = f.dati || {};
  const giorni = d.giorni || [];
  if (!(await formazioneAnnulla(id, { modifica: true }))) return;
  const oggi = oggiLocale();
  const primo = (giorni[0] || {}).data || oggi;
  const dal = primo < oggi ? oggi : primo;
  const ric = d.richiesta || {};
  // i giorni in piu con il supervisor non sono fra i presti e le notti scritti nella finestra
  const contati = /^piu/.test(ric.supCome || '') ? giorni.filter((g) => !g.sup) : giorni;
  await formazioneNuova({
    allievo: d.allievo,
    compKey: (d.comp || {}).key,
    formatoriD: (d.richiesta || {}).formatoriD || [...new Set(giorni.filter((g) => !g.sup).map((g) => g.formatore))],
    formatoriN: (d.richiesta || {}).formatoriN,
    nd: contati.filter((g) => g.fase !== 'N').length,
    nn: contati.filter((g) => g.fase === 'N').length,
    supN: ric.supN || 0,
    supCome: ric.supCome,
    supervisori: ric.supervisori,
    modo: (d.richiesta || {}).modo,
    weekend: (d.richiesta || {}).weekend,
    dal: dal,
    al: _formPiu(dal, 27),
  });
}
// FINE FORMAZIONE: svolta nello storico HR, competenza certificata (livelli inferiori
// compresi, il livello si aggiorna da solo), punti se gli incentivi sono attivi
async function formazioneSegnaSvolta(id, automatica) {
  const f = (moduliCache || []).find((x) => x.id === id);
  if (!f) return false;
  const d = f.dati || {};
  if (d.stato !== 'pianificata') return false;
  // LE CELLE SONO ANCORA NEL PIANO? (controllo affiancamenti 11/12/2026) Prima, dopo un Annulla
  // del piano o una malattia, la formazione restava "pianificata" e a fine periodo diventava
  // svolta con la competenza certificata anche se non era mai avvenuta.
  let ver = null;
  try {
    ver = await _formVerificaCelle(d);
  } catch (e) {
    if (automatica) return false; // senza rete non si decide niente da soli
  }
  if (ver && automatica) {
    if (!ver.presenti) {
      // nessuna cella della formazione nel piano: non e mai avvenuta
      const nuovi = Object.assign({}, d, {
        stato: 'annullata',
        annullata: new Date().toISOString(),
        annullataDa: 'programma: celle non più nel piano',
      });
      await secPatch('moduli', 'id=eq.' + id, { dati: nuovi });
      f.dati = nuovi;
      _pianoAllieviIndiceReset();
      logAzione('Formazione annullata', d.allievo + ' · ' + _formPeriodo(f) + ' · le celle non erano più nel piano');
      return false;
    }
    // qualche giorno mancante (malattia, cambio): decide chi gestisce, niente certificazione da sola
    if (ver.mancanti.length) return false;
  }
  if (ver && !automatica && ver.mancanti.length) {
    const ok = await chiediConferma(
      '\u26a0 Nel piano mancano ' +
        ver.mancanti.length +
        ' celle della formazione (cambiate o tolte dopo):\n' +
        ver.mancanti.map((x) => '\u2022 ' + x).join('\n') +
        '\n\nGiorni completi: ' +
        ver.giorniOk +
        ' su ' +
        (d.giorni || []).length +
        '. Segnarla comunque come svolta e certificare la competenza?',
      { titolo: 'Segna svolta', ok: 'Sì, segna svolta', annulla: 'No' },
    );
    if (!ok) return false;
  }
  const puoCert = isAdmin() || (typeof puoModificare === 'function' && puoModificare('gestione_competenze'));
  const puoPunti = isAdmin() || (typeof puoModificare === 'function' && puoModificare('gestione_punti'));
  // la domanda viene prima di ogni scrittura: Annulla lascia la formazione com era
  const conSotto = puoCert && !automatica ? await _formChiediLivelliSotto(f) : 'no';
  if (!conSotto) return false;
  const formatori = [...new Set((d.giorni || []).map((g) => g.formatore))];
  const periodo = _formPeriodo(f);
  const testo = 'Formazione ' + ((d.comp || {}).label || '') + ' ' + periodo + ' · formatore: ' + formatori.join(', ');
  try {
    if (typeof _insertHrEvento === 'function')
      await _insertHrEvento(d.allievo, 'formazione', testo, ((d.giorni || []).slice(-1)[0] || {}).data);
    const certificata = puoCert ? await _formCertificaCompetenza(f, periodo, conSotto) : false;
    if (puoPunti && typeof incentiviAttivi === 'function' && typeof _insertPuntiEvento === 'function') {
      const cfgP = getPuntiConfig();
      const ultimo = ((d.giorni || []).slice(-1)[0] || {}).data;
      const azF = cfgP.azioni.find((a) => a.key === 'formatore');
      if (incentiviAttivi('formatore') && azF && azF.punti)
        for (const fm of formatori)
          await _insertPuntiEvento(fm, azF.punti, 'formatore', 'Formatore: ' + testo + ' a ' + d.allievo, {
            dataEvento: ultimo,
          });
      const azA = cfgP.azioni.find((a) => a.key === 'sessione_formativa');
      if (incentiviAttivi('sessione_formativa') && azA && azA.punti)
        await _insertPuntiEvento(d.allievo, azA.punti, 'sessione_formativa', testo, { dataEvento: ultimo });
    }
    const nuovi = Object.assign({}, d, {
      stato: 'svolta',
      svolta: { data: oggiLocale(), certificata: certificata, da: getOperatore(), automatica: !!automatica },
    });
    await secPatch('moduli', 'id=eq.' + id, { dati: nuovi });
    f.dati = nuovi;
    logAzione(
      'Formazione svolta',
      d.allievo + ' · ' + testo + (certificata ? ' · competenza certificata' : ' · da certificare'),
    );
    if (!automatica) {
      toast('Formazione segnata come svolta' + (certificata ? ': competenza certificata' : ''));
      renderPiano();
    }
    return true;
  } catch (e) {
    console.error(e);
    if (!automatica) toastErrore('Non riuscito: ' + (e.message || e));
    return false;
  }
}
// livelli sotto quello della formazione che l allievo non ha ancora (competenze del settore della
// formazione, non quello aperto nell app)
function _formLivelliSotto(f) {
  const d = f.dati || {};
  const c = collaboratoriCache.find((x) => x.nome === d.allievo);
  if (!c || !d.comp || !d.comp.key) return [];
  const comps = _formCompetenzeSettore(f.reparto_dip || 'slots');
  const lv = parseInt((comps.find((k) => k.key === d.comp.key) || {}).livello) || 0;
  return comps.filter((k) => {
    const l = parseInt(k.livello) || 0;
    return l > 0 && l < lv && (c.competenze || {})[k.key] !== true;
  });
}
// la stessa domanda della tabella di Formazione: 'si' | 'no' | null (annullato)
async function _formChiediLivelliSotto(f) {
  const sotto = _formLivelliSotto(f);
  if (!sotto.length) return 'no';
  return _fzChiediGradiniSotto(
    f.dati.allievo,
    f.dati.comp.label,
    sotto.map((k) => k.label),
  );
}
// competenza della formazione certificata nella scheda dell allievo; conSotto = 'si' anche i livelli
// sotto. Quando la formazione si chiude da sola non c e nessuno a cui chiedere: solo quella fatta
async function _formCertificaCompetenza(f, periodo, conSotto) {
  const d = f.dati || {};
  const c = collaboratoriCache.find((x) => x.nome === d.allievo);
  if (!c || !d.comp || !d.comp.key) return false;
  const nuove = Object.assign({}, c.competenze || {});
  if (conSotto === 'si') _formLivelliSotto(f).forEach((k) => (nuove[k.key] = true));
  nuove[d.comp.key] = true;
  await secPatch('collaboratori', 'id=eq.' + c.id, { competenze: nuove });
  c.competenze = nuove;
  logAzione('Competenza certificata', d.allievo + ' · ' + d.comp.label + ' (formazione ' + periodo + ')');
  return true;
}
// CERTIFICA DOPO: formazione svolta senza certificazione (chi l ha chiusa non aveva il permesso
// delle competenze). Prima da qui non si poteva piu certificare.
async function formazioneCertifica(id) {
  const f = (moduliCache || []).find((x) => x.id === id);
  if (!f) return;
  const d = f.dati || {};
  if (!(isAdmin() || (typeof puoModificare === 'function' && puoModificare('gestione_competenze')))) {
    toastErrore('Serve il permesso di gestire le competenze');
    return;
  }
  if (
    !(await chiediConferma(
      'Certificare ' + ((d.comp || {}).label || '') + ' a ' + d.allievo + ' (formazione ' + _formPeriodo(f) + ')?',
      { titolo: 'Certifica competenza', ok: 'Sì, certifica', annulla: 'No' },
    ))
  )
    return;
  try {
    const conSotto = await _formChiediLivelliSotto(f);
    if (!conSotto) return;
    if (!(await _formCertificaCompetenza(f, _formPeriodo(f), conSotto))) {
      toastErrore('Allievo o competenza non trovati');
      return;
    }
    const nuovi = Object.assign({}, d, {
      svolta: Object.assign({}, d.svolta || {}, { certificata: true, certificataDa: getOperatore() }),
    });
    await secPatch('moduli', 'id=eq.' + id, { dati: nuovi });
    f.dati = nuovi;
    toast('Competenza certificata');
    renderPiano();
  } catch (e) {
    toastErrore('Non riuscito: ' + (e.message || e));
  }
}
// all apertura della scheda: le formazioni finite (ultimo giorno passato) diventano
// svolte da sole, se chi apre ha il permesso
async function _formCompletaFinite() {
  if (!puoPianificareFormazioni()) return;
  const oggi = oggiLocale();
  const finite = _formTutte().filter(
    (f) => (f.dati || {}).stato === 'pianificata' && (((f.dati || {}).giorni || []).slice(-1)[0] || {}).data < oggi,
  );
  let n = 0;
  for (const f of finite) if (await formazioneSegnaSvolta(f.id, true)) n++;
  if (n)
    toast(
      n + (n === 1 ? ' formazione finita registrata' : ' formazioni finite registrate') + ' nella scheda Formazione',
    );
}
// dall Organico: "Pianifica formazione" per un gruppo scoperto
function formazioniApriDaOrganico(gruppo, allievo) {
  pianoCambiaTab('formazioni');
  setTimeout(() => formazioneNuova({ gruppo: gruppo, allievo: allievo || '' }), 600);
}

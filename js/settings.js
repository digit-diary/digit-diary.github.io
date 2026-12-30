/**
 * Diario Collaboratori · Casino Lugano SA
 * © 2026 Suisse Prestige Sagl, Via Rinaldo Simen 18, 6900 Lugano, Svizzera. Tutti i diritti riservati.
 * Uso consentito solo con licenza (vedi il file LICENZA).
 * File: settings.js
 * Impostazioni: visibilità, operatori, temi, campi
 */

function isAdmin() {
  return sessionStorage.getItem('is_admin') === '1';
}
// VISIBILITA - 'tutti' | 'admin' | 'nascosto' | {tipo:'selezionati',operatori:['Nome1']}
const VIS_ITEMS = {
  pagine: {
    rapporto: 'Rapporto',
    note_collega: 'Note Colleghi',
    statistiche: 'Statistiche',
    moduli: 'Moduli',
    formazione: 'Formazione',
    piano: 'Piano di lavoro',
    assistente: 'Assistente',
    consegna: 'Consegna Turno',
    promemoria: 'Promemoria',
    maison: 'Costi Maison',
    inventario: 'Inventario',
    registro: 'Registro attività',
  },
  funzioni: {
    ricerca_globale: 'Ricerca globale',
    alert_cassa: 'Avvisi cassa',
    alert_rischio: 'Avvisi di rischio',
    alert_compleanni: 'Compleanni maison',
    template_rapidi: 'Testi pronti',
    firma_digitale: 'Firma digitale',
    qr_code: 'Codice QR sui PDF',
    ai_moduli: 'Intelligenza artificiale nei moduli (scrive e migliora il testo)',
  },
  // Permessi di MODIFICA: chi non è abilitato vede comunque i dati in sola lettura.
  // Default: solo admin. "Operatori selezionati" = es. l'operatore HR.
  permessi: {
    gestione_punti: 'Punti e premi · assegnare/registrare incentivi',
    gestione_impiego: 'Impiego · assegnare Jolly / Fisso ai collaboratori (es. supervisor)',
    aggiungi_collaboratori:
      'Collaboratori · AGGIUNGERE persone nuove, solo nei settori dell’operatore (Impostazioni › Gestione collaboratori)',
    gestione_categorie: 'Categorie · assegnare la categoria professionale 5ª–1ª (es. HR)',
    vista_categorie: 'Categorie · vedere la categoria dei collaboratori (badge in scheda, matrice e PDF)',
    gestione_competenze: 'Competenze · certificare le spunte in matrice',
    gestione_valutazioni: 'Valutazioni · inserire e importare schede',
    gestione_formazioni: 'Formazioni · registrare sessioni formative svolte (es. supervisor)',
    gestione_piano: 'Piano di lavoro · modificare la griglia turni del mese (es. supervisor)',
    piano_auto_genera:
      'Piano · PREPARARE IL MESE (BOZZA): prepara il mese, migliora la bozza, prepara con il motore avanzato, copri i buchi con altri settori, sistema le ore, controlla le regole, svuota il mese (celle non protette)',
    piano_auto_vacanze:
      'Piano · VACANZE E CGF AUTOMATICI: importa il file vacanze, applica le vacanze del mese al piano, assegna i CGF del mese (la V di una persona dagli Avvisi resta libera)',
    piano_auto_import:
      'Piano · Importare da file: importa il piano da Excel, il fabbisogno da Excel e il file della timbratrice (copiare, incollare ed esportare restano liberi)',
    piano_formazioni:
      'Piano · PIANIFICARE FORMAZIONI: nuova formazione, proposte di cambi e applica, annulla, segna svolta (con certificazione della competenza), formatori e modelli',
    piano_fabbisogno:
      'Piano · MODIFICARE IL FABBISOGNO: le celle del fabbisogno (persone necessarie per turno), incolla, copia dal mese precedente, import e svuota (il fabbisogno lo vedono tutti)',
    piano_auto_cancella:
      'Piano · CANCELLAZIONI DI MASSA: cancella il piano intero (anche le celle protette), elimina tutte le vacanze, svuota il fabbisogno del mese, togli i mesi dei disattivati',
    gestione_regole:
      'Regole del piano · vedere e modificare le regole (riposo minimo, giorni consecutivi, RAP, vacanze)',
    gestione_festivi: 'Festivi e CGF · gestire il calendario dei giorni festivi e i recuperi',
    sblocco_piano_chiuso:
      'Giorni chiusi · sbloccare un giorno passato del piano per correggerlo (con motivo obbligatorio, tracciato nel registro)',
    piano_ripristino_versioni:
      'Piano · Ripristinare una versione del mese: riportare il mese a com’era un altro giorno o un’altra ora (Piano > Storico > Versioni del mese) e annullarne o ripristinarne il ripristino; i giorni passati servono anche "Giorni chiusi"',
    vista_malattie_pct:
      'Andamento delle malattie · percentuali per giorno della settimana, avviso Lunedì/Venerdì e confronto con la media del team nella scheda collaboratore (analisi riservata, richiesta HR)',
    gestione_corsi: 'Corsi · pianificare corsi nel piano: data, orario e partecipanti (es. supervisor)',
    gestione_briefing:
      'Briefing · compilare e modificare il foglio del giorno e le pause (senza toccare la griglia turni)',
    storico_hr:
      'Storico HR · VEDERE: contratto, anzianità, giubilei, congedi, allegati, malattie e percorso disciplinare nella scheda (sezione riservata)',
    storico_hr_modifica:
      'Storico HR · MODIFICARE: inizio e fine contratto, data di nascita, giubilei, congedi non pagati (es. HR)',
    vista_valutazioni: 'Valutazioni · VEDERE le valutazioni annuali (chi le gestisce le vede comunque)',
    gestione_istruzioni:
      'Istruzioni del settore · MODIFICARE le istruzioni interne dei propri settori, in cima alla Guida (le leggono tutti quelli del settore)',
    gestione_modelli:
      'Modelli dei documenti · MODIFICARE i testi fissi dei moduli e dei formulari stampati (allineamento, apprezzamento, RDI, 1187, 827, cambio turno e vacanza): vale per tutti i settori',
  },
  // Schede del PIANO: chi le VEDE. Default 'tutti'; 'nascosto' le toglie dal
  // menu, 'operatori selezionati' le mostra solo a quei nomi. L'admin vede
  // sempre tutto. La separazione per settore resta quella dei dati: ogni
  // operatore lavora comunque solo sui collaboratori del suo settore.
  piano_schede: {
    ptab_calendario: 'Piano · Calendario',
    ptab_briefing: 'Piano · Briefing',
    ptab_avvisi: 'Piano · Avvisi (ore settimanali oltre il massimo, regole del mese)',
    ptab_crediti: 'Piano · Riepilogo saldi (vacanze, CGF, saldo, recupero)',
    ptab_congedi: 'Piano · Congedi non pagati (chi, quando, quanti giorni, effetti)',
    ptab_vacanze: 'Piano · Vacanze',
    ptab_saldo: 'Piano · Saldo',
    ptab_recupero: 'Piano · Recupero ore',
    ptab_timbrature: 'Piano · Timbrature',
    ptab_statistiche: 'Piano · Statistiche',
    ptab_organico:
      'Piano · Personale necessario (analisi del personale necessario, suggerimenti, rapporto per la Direzione)',
    ptab_formazioni: 'Piano · Formazioni (pianificate, svolte, storico di ognuno)',
    ptab_benessere: 'Piano · Benessere',
    ptab_storico: 'Piano · Storico',
    ptab_cambi: 'Piano · Cambi turno (fogli archiviati)',
    ptab_formulari: 'Piano · Moduli da stampare',
    ptab_turni: 'Piano · Turni',
    ptab_regole: 'Piano · Regole',
    ptab_festivi: 'Piano · Festivi',
    ptab_impostazioni: 'Piano · Impostazioni',
    ptab_guida: 'Piano · Guida',
  },
  // Schede del PIANO: chi le puo' MODIFICARE, in aggiunta ai permessi che gia'
  // esistono (gestione piano, regole, festivi...). Default 'tutti' = nessuna
  // restrizione in piu'; restringendo, la scheda per gli altri resta in sola
  // lettura. Solo le schede dove si modifica qualcosa.
  piano_modifica: {
    ptabmod_calendario: 'Piano · Calendario (modifica turni)',
    ptabmod_briefing: 'Piano · Briefing (compilazione)',
    ptabmod_vacanze: 'Piano · Vacanze (import e applica)',
    ptabmod_saldo: 'Piano · Saldo (ore reali del mese)',
    ptabmod_recupero: 'Piano · Recupero ore (scostamenti)',
    ptabmod_timbrature: 'Piano · Timbrature (inserimento)',
    ptabmod_turni: 'Piano · Turni (durate e orari)',
    ptabmod_regole: 'Piano · Regole (valori)',
    ptabmod_festivi: 'Piano · Festivi (calendario e festività)',
    ptabmod_impostazioni: 'Piano · Impostazioni (preferenze e mappature)',
  },
};
// Visione categorie: admin, chi le gestisce, chi ha lo Storico HR, o chi è abilitato apposta
function puoVedereCategorie() {
  return (
    isAdmin() || puoModificare('vista_categorie') || puoModificare('gestione_categorie') || puoModificare('storico_hr')
  );
}
// Permesso di modifica: default solo admin (a differenza delle pagine, default 'tutti')
// ---- Accessi extra: un operatore può accedere a sezioni scelte di ALTRI
// reparti (es. tavoli vede il Piano di slots), in sola lettura o anche in
// modifica. imp 'operatori_accessi_extra' =
//   { operatore: { reparto: { pagine: ['piano'] | 'tutte', modifica: false } } }
function _accessiExtraDi(op) {
  const cfg = window._operatoriAccessiExtra || {};
  return cfg[op] || null;
}
function _inRepartoExtra() {
  if (isAdmin()) return false;
  const op = getOperatore();
  const proprio = operatoriRepartoMap[op] || 'entrambi';
  if (proprio === 'entrambi' || proprio === currentReparto) return false;
  const extra = _accessiExtraDi(op);
  return !!(extra && extra[currentReparto]);
}
function _pagineExtraCorrenti() {
  // pagine visibili nel reparto extra corrente ('tutte' | lista), null se non in extra
  if (!_inRepartoExtra()) return null;
  const v = _accessiExtraDi(getOperatore())[currentReparto];
  if (v === 'tutte' || (v && v.pagine === 'tutte')) return 'tutte';
  if (Array.isArray(v)) return v; // retrocompatibilità col formato lista
  return v && Array.isArray(v.pagine) ? v.pagine : [];
}
function _extraPuoModificare() {
  const v = _accessiExtraDi(getOperatore())[currentReparto];
  return !!(v && v.modifica === true);
}
// v356: le azioni automatiche del piano divise in quattro permessi. Finche una
// voce nuova non e salvata in Visibilita vale il permesso unico di prima
// (piano_azioni_auto: Responsabile e Sostituto). Stessa regola nel database
// (migrazione 20260891).
const PIANO_AUTO_EREDITATI = [
  'piano_auto_genera',
  'piano_auto_vacanze',
  'piano_auto_import',
  'piano_auto_cancella',
  'piano_fabbisogno',
  'piano_formazioni',
];
function _visEreditata(key, nome) {
  const v = visibilitaConfig.piano_azioni_auto || 'admin';
  let ha = false;
  if (v === 'tutti') ha = true;
  else if (typeof v === 'object' && v.tipo === 'selezionati') ha = !!(v.operatori && v.operatori.includes(nome));
  return ha;
}
function puoModificare(key) {
  if (isAdmin()) return true;
  if (_inRepartoExtra() && !_extraPuoModificare()) return false; // extra in sola lettura
  if (visibilitaConfig[key] == null && PIANO_AUTO_EREDITATI.includes(key)) return _visEreditata(key, getOperatore());
  const v = visibilitaConfig[key] || 'admin';
  if (v === 'admin' || v === 'nascosto') return false;
  if (typeof v === 'object' && v.tipo === 'selezionati') {
    const op = getOperatore();
    return !!(v.operatori && v.operatori.includes(op));
  }
  return true;
}
function visGet(key) {
  return visibilitaConfig[key] || 'tutti';
}
// Pagine che possono essere abilitate/disabilitate per singolo settore (Impostazioni → Settori)
const PAGINE_REPARTO = {
  rapporto: 'Rapporto',
  note_collega: 'Note Colleghi',
  statistiche: 'Statistiche',
  moduli: 'Moduli',
  formazione: 'Formazione',
  piano: 'Piano di lavoro',
  assistente: 'Assistente',
  consegna: 'Consegna',
  promemoria: 'Promemoria',
  maison: 'Maison',
  inventario: 'Inventario',
  registro: 'Registro',
};
function paginaAbilitataReparto(key, repKey) {
  if (!(key in PAGINE_REPARTO)) return true;
  const cfg = (typeof repartiPagineCfg !== 'undefined' && repartiPagineCfg) || {};
  const rc = cfg[repKey || currentReparto];
  if (!rc) return true;
  return rc[key] !== false;
}
function isVis(key) {
  if (!paginaAbilitataReparto(key)) return false;
  const extraPagine = typeof _pagineExtraCorrenti === 'function' ? _pagineExtraCorrenti() : null;
  if (extraPagine && extraPagine !== 'tutte' && !extraPagine.includes(key)) return false;
  // pagina concessa esplicitamente come accesso extra: la concessione vince
  // sulle regole di default (ma non su un "nascosto" esplicito)
  if (extraPagine && extraPagine !== 'tutte' && extraPagine.includes(key)) return visGet(key) !== 'nascosto';
  const v = visGet(key);
  // Piano di lavoro: sezione nuova, di default visibile solo ad admin
  // finché non viene configurata esplicitamente in Visibilità
  if (key === 'piano' && visibilitaConfig[key] == null) return isAdmin();
  if (v === 'nascosto') return false;
  if (v === 'admin') return isAdmin();
  if (typeof v === 'object' && v.tipo === 'selezionati') {
    if (isAdmin()) return true;
    const op = getOperatore();
    return v.operatori && v.operatori.includes(op);
  }
  return true;
}
function applicaVisibilita() {
  // Pagine (incluse inventario e registro, che non hanno visibilità classica ma possono
  // essere disattivate per settore)
  Object.keys(VIS_ITEMS.pagine)
    .concat(['inventario', 'registro'])
    .forEach((k) => {
      const pageName = k.replace('_', '-');
      const tab = document.querySelector('.nav-tab[data-page="' + pageName + '"]');
      if (tab) tab.style.display = isVis(k) ? '' : 'none';
    });
  // Ricerca globale
  const rg = document.querySelector('.ricerca-globale-wrap');
  if (rg) rg.style.display = isVis('ricerca_globale') ? '' : 'none';
  // Alert cassa
  const ca = document.getElementById('cassa-alerts-container');
  if (ca) ca.style.display = isVis('alert_cassa') ? '' : 'none';
  // Alert rischio
  const ra = document.getElementById('rischio-alerts-container');
  if (ra) ra.style.display = isVis('alert_rischio') ? '' : 'none';
  // piu segnalazioni: resta la riga compatta (qui sopra i riquadri si riaprivano da soli e
  // spingevano la pagina in basso di oltre 100 px)
  if (typeof renderAlertCompatti === 'function') renderAlertCompatti();
  // scorciatoie della Home verso pagine non permesse: il clic non faceva niente
  document.querySelectorAll('[data-vis]').forEach((el) => (el.style.display = isVis(el.dataset.vis) ? '' : 'none'));
  // Template rapidi
  document.querySelectorAll('.template-rapidi-wrap').forEach((el) => {
    const par = el.parentElement;
    if (par) par.style.display = isVis('template_rapidi') ? '' : 'none';
  });
  // AI moduli
  document.querySelectorAll('.ai-gen-box,.btn-ai-wrap,.btn-ai').forEach((el) => {
    el.style.display = isVis('ai_moduli') ? '' : 'none';
  });
  // Firma digitale
  document.querySelectorAll('input[name="firma-tipo"][value="digitale"]').forEach((el) => {
    const lbl = el.closest('label');
    if (lbl) lbl.style.display = isVis('firma_digitale') ? '' : 'none';
  });
  applicaRepartoVisibilita();
}
// UNA RIGA DELLA TABELLA DEI PERMESSI (v484): voce, chi (menu) e una colonna per operatore. Le
// spunte si cambiano solo con "Operatori selezionati"; negli altri casi la colonna dice che cosa
// succede (tutti = si, solo admin e nascosto = no). Prima i nomi si ripetevano sotto ogni voce.
const _VIS_SCELTE = [
  ['tutti', 'Tutti'],
  ['admin', 'Solo admin'],
  ['selezionati', 'Selezionati'],
  ['nascosto', 'Nascosto'],
];
function _visRigaHtml(k, label, v, opList) {
  const curTipo = typeof v === 'object' ? 'selezionati' : v || 'tutti';
  const selOps = typeof v === 'object' && v.operatori ? v.operatori : [];
  let html =
    '<tr class="vis-riga" id="vis-ops-' +
    k +
    '" data-vis-tipo="' +
    curTipo +
    '" data-parole="' +
    escP(cercaNorma(label)) +
    '"><th scope="row" class="vis-nome">' +
    label +
    '</th><td class="vis-chi"><select onchange="cambiaVisibilita(\'' +
    k +
    '\',this.value)" aria-label="Chi: ' +
    escP(String(label).replace(/<[^>]*>/g, '')) +
    '">' +
    _VIS_SCELTE
      .map(([opt, lb]) => '<option value="' + opt + '"' + (curTipo === opt ? ' selected' : '') + '>' + lb + '</option>')
      .join('') +
    '</select></td>';
  opList.forEach((nome) => {
    html +=
      '<td class="vis-op"><input type="checkbox" value="' +
      escP(nome) +
      '" aria-label="' +
      escP(nome) +
      '"' +
      (selOps.includes(nome) ? ' checked' : '') +
      ' onchange="aggiornaVisOps(\'' +
      k +
      '\')"><span class="vis-segno"></span></td>';
  });
  return html + '</tr>';
}
function _visRigaTipo(key, tipo) {
  const riga = document.getElementById('vis-ops-' + key);
  if (!riga) return;
  riga.dataset.visTipo = tipo;
  const sel = riga.querySelector('select');
  if (sel && sel.value !== tipo) sel.value = tipo;
}
function _visFiltra() {
  const q = cercaNorma((document.getElementById('vis-cerca') || {}).value).trim();
  let viste = 0;
  document.querySelectorAll('#vis-tabella tbody').forEach((tb) => {
    let n = 0;
    tb.querySelectorAll('.vis-riga').forEach((r) => {
      const ok = !q || r.dataset.parole.includes(q) || cercaNorma(tb.dataset.gruppo).includes(q);
      r.hidden = !ok;
      if (ok) n++;
    });
    tb.hidden = !n;
    viste += n;
    tb.classList.toggle('cercando', !!q);
  });
  const vuoto = document.getElementById('vis-nessuna');
  if (vuoto) vuoto.hidden = viste > 0;
}
function _visGruppoApri(btn) {
  const tb = btn.closest('tbody');
  const chiuso = tb.classList.toggle('chiuso');
  btn.setAttribute('aria-expanded', String(!chiuso));
  window._visChiusi = window._visChiusi || {};
  window._visChiusi[tb.dataset.gruppo] = chiuso;
}
// ---------------------------------------------------------------------------
// PROFILI · le cinque figure del documento "Profili e permessi"
// Ogni voce dice cosa fa quel profilo: 'M' modifica, 'V' vede in sola lettura,
// '-' non la vede. Assegnando un profilo a un operatore e premendo "Applica i
// profili" tutte le righe qui sotto (Visibilita e permessi) vengono riscritte
// da sole: e' la stessa tabella firmata su carta, tradotta nel programma.
// L'admin vede sempre tutto e non e' toccato da questa tabella.
// ---------------------------------------------------------------------------
const PROFILI = {
  direzione: 'Direzione',
  resp: 'Responsabile FoBoSlot',
  sost: 'Sostituto Responsabile',
  sup: 'Supervisor',
  hr: 'HR',
};
const PROFILI_ORDINE = ['direzione', 'resp', 'sost', 'sup', 'hr'];
// chiave voce -> [Direzione, Resp, Sost, SUP, HR]
const MATRICE_PROFILI = {
  // 1 - Pagine del Diario
  rapporto: ['V', 'M', 'M', 'M', '-'],
  note_collega: ['V', 'V', 'M', 'M', '-'],
  statistiche: ['V', 'M', 'M', 'M', 'V'],
  moduli: ['V', 'M', 'M', 'M', 'V'],
  formazione: ['V', 'M', 'M', 'V', 'V'],
  piano: ['V', 'M', 'M', 'M', 'M'],
  assistente: ['M', 'M', 'M', 'M', 'M'],
  consegna: ['-', 'M', 'M', 'M', '-'],
  promemoria: ['V', 'M', 'M', 'M', 'V'],
  maison: ['V', 'M', 'M', 'M', '-'],
  inventario: ['V', 'M', 'M', 'M', 'M'],
  registro: ['-', '-', '-', '-', '-'],
  // 2 - Funzioni
  ricerca_globale: ['M', 'M', 'M', 'M', 'M'],
  alert_cassa: ['-', 'M', 'M', 'M', '-'],
  alert_rischio: ['-', 'M', 'M', 'M', '-'],
  alert_compleanni: ['V', 'M', 'M', 'M', 'V'],
  template_rapidi: ['-', 'M', 'M', 'M', '-'],
  firma_digitale: ['-', 'M', 'M', 'M', '-'],
  qr_code: ['V', 'M', 'M', 'V', 'V'],
  ai_moduli: ['-', 'M', 'M', 'M', '-'],
  // 3 - Piano di lavoro: le quindici schede (chi la vede)
  ptab_calendario: ['V', 'M', 'M', 'M', 'V'],
  ptab_briefing: ['V', 'M', 'M', 'M', '-'],
  ptab_avvisi: ['V', 'M', 'M', 'V', 'M'],
  ptab_crediti: ['V', 'M', 'M', 'V', 'M'],
  ptab_congedi: ['V', 'M', 'M', 'V', 'M'],
  ptab_vacanze: ['V', 'M', 'M', 'V', 'V'],
  ptab_saldo: ['V', 'M', 'M', 'V', 'M'],
  ptab_recupero: ['-', 'M', 'M', 'V', '-'],
  ptab_timbrature: ['V', 'M', 'M', 'M', 'M'],
  ptab_statistiche: ['V', 'M', 'M', 'V', 'V'],
  ptab_formazioni: ['V', 'M', 'M', 'V', 'V'],
  ptab_organico: ['V', 'V', 'V', '-', 'V'],
  ptab_benessere: ['V', 'M', 'M', 'V', 'V'],
  ptab_storico: ['-', 'M', 'M', 'V', '-'],
  ptab_formulari: ['V', 'M', 'M', 'V', 'V'],
  ptab_turni: ['V', 'M', 'M', 'V', 'M'],
  ptab_regole: ['V', 'M', 'M', 'V', 'M'],
  ptab_festivi: ['V', 'M', 'M', 'V', 'M'],
  ptab_impostazioni: ['-', 'M', 'M', 'V', 'M'],
  ptab_guida: ['V', 'V', 'V', 'V', 'V'],
  // 3 - le stesse schede, ma chi le puo' MODIFICARE (solo le M qui sopra)
  ptabmod_calendario: ['V', 'M', 'M', 'M', 'V'],
  ptabmod_briefing: ['V', 'M', 'M', 'M', '-'],
  ptabmod_vacanze: ['V', 'M', 'M', 'V', 'V'],
  ptabmod_saldo: ['V', 'M', 'M', 'V', 'M'],
  ptabmod_recupero: ['-', 'M', 'M', 'V', '-'],
  ptabmod_timbrature: ['V', 'M', 'M', 'M', 'M'],
  ptabmod_turni: ['V', 'M', 'M', 'V', 'M'],
  ptabmod_regole: ['V', 'M', 'M', 'V', 'M'],
  ptabmod_festivi: ['V', 'M', 'M', 'V', 'M'],
  ptabmod_impostazioni: ['-', 'M', 'M', 'V', 'M'],
  // 4 - Permessi delegabili
  gestione_punti: ['V', 'M', 'M', 'V', 'M'],
  gestione_impiego: ['V', 'M', 'M', 'V', 'M'],
  gestione_categorie: ['V', 'M', 'M', '-', '-'],
  vista_categorie: ['V', 'V', 'V', '-', '-'],
  gestione_competenze: ['V', 'M', 'M', 'V', 'V'],
  gestione_valutazioni: ['V', 'M', 'M', 'V', 'V'],
  gestione_formazioni: ['V', 'M', 'M', 'V', 'V'],
  gestione_piano: ['V', 'M', 'M', 'M', 'V'],
  piano_auto_genera: ['-', 'M', 'M', '-', '-'],
  piano_auto_vacanze: ['-', 'M', 'M', '-', '-'],
  piano_auto_import: ['-', 'M', 'M', '-', '-'],
  piano_auto_cancella: ['-', 'M', 'M', '-', '-'],
  piano_fabbisogno: ['-', 'M', 'M', '-', '-'],
  piano_formazioni: ['-', 'M', 'M', '-', '-'],
  gestione_corsi: ['V', 'M', 'M', 'M', 'M'],
  gestione_briefing: ['-', 'M', 'M', 'M', '-'],
  storico_hr: ['V', 'V', 'V', 'V', 'M'],
  storico_hr_modifica: ['-', '-', '-', '-', 'M'],
  vista_valutazioni: ['V', 'V', 'V', '-', 'V'],
  gestione_regole: ['-', 'M', 'M', '-', 'M'],
  gestione_festivi: ['V', 'M', 'M', 'V', 'M'],
  sblocco_piano_chiuso: ['V', 'M', 'M', 'V', 'M'],
  piano_ripristino_versioni: ['-', 'M', 'M', '-', '-'],
  vista_malattie_pct: ['V', 'V', 'V', '-', 'V'],
};
// Le voci dove basta la V per essere abilitati: sono viste riservate, non
// azioni di modifica. Tutte le altre "gestione_*" richiedono la M.
const PROFILI_VOCI_DI_SOLA_VISTA = ['vista_categorie', 'vista_malattie_pct', 'storico_hr', 'vista_valutazioni'];

// Un profilo concede la voce? Le pagine, le funzioni e le schede del Piano si
// aprono sia con V sia con M; i permessi di modifica solo con M, tranne le
// viste riservate qui sopra.
// ---------------------------------------------------------------------------
// PROFILI PERSONALIZZATI · figure in piu (es. Compliance, Segretariato) create
// dall admin in Visibilita e permessi, impostazione profili_custom:
//   { id: { nome, voci: { chiave: 'M' | 'V' | '-' } } }
// I cinque profili del documento restano fissi; un profilo personalizzato si
// usa esattamente come loro (assegnazione, Applica i profili, scheda stampata).
// ---------------------------------------------------------------------------
// voci che i cinque profili del documento non decidono (si accendono operatore per operatore), ma
// un profilo personalizzato puo dare o togliere
const PROFILI_VOCI_FUORI = ['aggiungi_collaboratori', 'ptab_cambi', 'gestione_istruzioni', 'gestione_modelli'];
function _profiliChiavi() {
  return Object.keys(MATRICE_PROFILI).concat(PROFILI_VOCI_FUORI);
}
function _profiliCustom() {
  return window._profiliCustom || {};
}
async function _caricaProfiliCustom() {
  if (window._profiliCustom != null) return;
  window._profiliCustom = {};
  try {
    const v = await getImp('profili_custom');
    if (v) window._profiliCustom = JSON.parse(v) || {};
  } catch (e) {}
}
function _profiloNome(p) {
  return PROFILI[p] || (_profiliCustom()[p] || {}).nome || '';
}
function _profiliTuttiIds() {
  return PROFILI_ORDINE.concat(
    Object.keys(_profiliCustom()).sort((a, b) => _profiloNome(a).localeCompare(_profiloNome(b))),
  );
}
// valore 'M' | 'V' | '-' della voce per un profilo (fisso o personalizzato)
function _profiloVoce(key, prof) {
  if (PROFILI[prof]) {
    const riga = MATRICE_PROFILI[key];
    if (!riga) return null;
    return riga[PROFILI_ORDINE.indexOf(prof)];
  }
  const c = _profiliCustom()[prof];
  if (!c) return null;
  // voce fuori dalla matrice e non ancora scelta nel profilo: non tocca quello che l operatore ha
  if (PROFILI_VOCI_FUORI.includes(key)) return (c.voci || {})[key] || null;
  return (c.voci || {})[key] || '-';
}
function _profiloConcede(key, prof) {
  const val = _profiloVoce(key, prof);
  if (val == null) return null;
  if (val === '-') return false;
  if (val === 'M') return true;
  const soloModifica =
    (VIS_ITEMS.piano_modifica && VIS_ITEMS.piano_modifica[key]) ||
    (VIS_ITEMS.permessi && VIS_ITEMS.permessi[key] && PROFILI_VOCI_DI_SOLA_VISTA.indexOf(key) < 0);
  return !soloModifica;
}
// Con la configurazione di oggi, questo operatore ha accesso alla voce?
// Serve per non toccare chi non ha un profilo assegnato.
function _visHaAccessoOggi(key, nome) {
  if (visibilitaConfig[key] == null && PIANO_AUTO_EREDITATI.includes(key)) return _visEreditata(key, nome);
  const permesso = !!(VIS_ITEMS.permessi && VIS_ITEMS.permessi[key]);
  const v = visibilitaConfig[key] != null ? visibilitaConfig[key] : permesso ? 'admin' : 'tutti';
  if (v === 'tutti') return true;
  if (v === 'admin' || v === 'nascosto') return false;
  if (typeof v === 'object' && v.tipo === 'selezionati') return !!(v.operatori && v.operatori.indexOf(nome) >= 0);
  return true;
}
function _profiloDi(nome) {
  const p = profiliOperatori && profiliOperatori[nome];
  return _profiloNome(p) ? p : '';
}
async function cambiaProfiloOperatore(nome, prof) {
  if (prof && !_profiloNome(prof)) return;
  if (prof) profiliOperatori[nome] = prof;
  else delete profiliOperatori[nome];
  if (!(await salvaImp('profili_operatori', JSON.stringify(profiliOperatori)))) return;
  logAzione('Profilo operatore', nome + ': ' + (prof ? _profiloNome(prof) : 'nessuno'));
  renderVisibilitaUI();
}
// Nucleo: riscrive ogni voce di Visibilita applicando il profilo SOLO agli
// operatori indicati; tutti gli altri conservano l accesso che hanno oggi.
async function _applicaProfiliA(nomi) {
  const tutti = operatoriAuthCache.map((o) => o.nome);
  const daProfilo = (nomi || []).filter((n) => _profiloDi(n));
  const altri = tutti.filter((n) => daProfilo.indexOf(n) < 0);
  _profiliChiavi().forEach((key) => {
    const lista = [];
    altri.forEach((n) => {
      if (_visHaAccessoOggi(key, n)) lista.push(n);
    });
    daProfilo.forEach((n) => {
      const da = _profiloConcede(key, _profiloDi(n));
      if (da == null ? _visHaAccessoOggi(key, n) : da) lista.push(n);
    });
    // «Nascosto» lo decide l amministratore per tutti: i profili non lo riaprono
    if (visibilitaConfig[key] === 'nascosto') return;
    // un permesso di modifica resta un elenco di nomi anche se oggi ce l hanno tutti: con «tutti» lo
    // avrebbe avuto da solo anche chi si aggiunge dopo
    if (!lista.length) visibilitaConfig[key] = 'admin';
    else if (lista.length === tutti.length && !(VIS_ITEMS.permessi && VIS_ITEMS.permessi[key]))
      visibilitaConfig[key] = 'tutti';
    else visibilitaConfig[key] = { tipo: 'selezionati', operatori: lista.slice().sort() };
  });
  if (!(await salvaImp('visibilita', JSON.stringify(visibilitaConfig)))) return false;
  applicaVisibilita();
  return true;
}
// Riscrive Visibilita e permessi partendo dai profili assegnati. Chi non ha un
// profilo resta esattamente com'e' adesso: si tocca solo chi e' stato deciso.
async function applicaProfili() {
  const tutti = operatoriAuthCache.map((o) => o.nome);
  const conProfilo = tutti.filter((n) => _profiloDi(n));
  if (!conProfilo.length) {
    toast('Assegna prima un profilo ad almeno un operatore');
    return;
  }
  const senzaProfilo = tutti.filter((n) => !_profiloDi(n));
  const elenco = conProfilo.map((n) => n + ' = ' + _profiloNome(_profiloDi(n))).join('\n');
  const ok = await chiediConferma(
    'Applicare i profili?\n\n' +
      elenco +
      '\n\nVengono riscritte tutte le righe di Visibilità e permessi per questi ' +
      conProfilo.length +
      ' operatori.' +
      (senzaProfilo.length ? ' Gli altri ' + senzaProfilo.length + ' restano come sono adesso.' : ''),
  );
  if (!ok) return;
  if (!(await _applicaProfiliA(conProfilo))) return;
  renderVisibilitaUI();
  toast('Profili applicati a ' + conProfilo.length + (conProfilo.length === 1 ? ' operatore' : ' operatori'));
  if (typeof logAzione === 'function') logAzione('Profili permessi applicati', elenco.replace(/\n/g, '; '));
}
function renderProfiliUI(opList) {
  let html = '<div class="vis-gruppo">Profili</div>';
  html +=
    '<p class="sez-desc" style="margin-bottom:10px">Assegna a ogni operatore la sua figura, poi premi "Applica i profili": tutte le righe qui sotto vengono impostate da sole come nel documento firmato. Chi resta senza profilo non viene toccato. Dopo, si può sempre correggere la singola riga a mano.</p>';
  html += '<div class="prof-elenco">';
  opList.forEach((nome) => {
    html +=
      '<div class="prof-riga"><span class="vis-nome">' +
      escP(nome) +
      '</span><select onchange="cambiaProfiloOperatore(\'' +
      _jsArg(nome) +
      '\', this.value)"><option value="">Nessun profilo</option>';
    _profiliTuttiIds().forEach((p) => {
      html +=
        '<option value="' +
        p +
        '"' +
        (_profiloDi(nome) === p ? ' selected' : '') +
        '>' +
        escP(_profiloNome(p)) +
        (PROFILI[p] ? '' : ' (personalizzato)') +
        '</option>';
    });
    html += '</select></div>';
  });
  if (!opList.length)
    html += '<span style="color:var(--muted);font-size:var(--fs-sm,.8125rem)">Nessun operatore creato</span>';
  html += '</div>';
  html +=
    '<button class="btn-add-tipo" onclick="applicaProfili()" style="margin-bottom:8px">Applica i profili</button>';
  html += _profiliCustomHtml();
  return html;
}
// ---- profili personalizzati: elenco, creazione, tabella voce per voce ----
const _PROF_VAL_LBL = { '': 'Non cambia', M: 'Modifica', V: 'Vede', '-': 'No' };
function _profCustomOpzioni(gruppo, key) {
  // voci che i profili fissi non decidono: finche non si sceglie, ognuno tiene quello che ha
  if (PROFILI_VOCI_FUORI.includes(key)) return gruppo === 'piano_schede' ? ['', 'M', 'V', '-'] : ['', 'M', '-'];
  // dove la V ha un senso: pagine, funzioni, schede del Piano e le viste riservate
  if (gruppo === 'pagine' || gruppo === 'funzioni' || gruppo === 'piano_schede') return ['M', 'V', '-'];
  if (gruppo === 'permessi' && PROFILI_VOCI_DI_SOLA_VISTA.indexOf(key) >= 0) return ['M', 'V', '-'];
  return ['M', '-'];
}
function _profiliCustomHtml() {
  const cust = _profiliCustom();
  const ids = Object.keys(cust).sort((a, b) => _profiloNome(a).localeCompare(_profiloNome(b)));
  let h =
    '<details class="sez-come prof-custom"' +
    (window._profCustomEdit ? ' open' : '') +
    '><summary>Profili personalizzati (' +
    ids.length +
    ')</summary>';
  h +=
    '<p class="sez-desc" style="margin-bottom:10px">I cinque profili del documento firmato sono fissi. Qui si creano altre figure (per esempio Compliance o Segretariato) partendo da una copia di un profilo esistente e decidendo voce per voce cosa vede e cosa modifica. Poi si assegnano agli operatori come gli altri.</p>';
  h += '<div class="tipo-list" style="margin-bottom:10px">';
  ids.forEach((id) => {
    const voci = cust[id].voci || {};
    const nM = Object.values(voci).filter((v) => v === 'M').length;
    const nV = Object.values(voci).filter((v) => v === 'V').length;
    const usato = Object.keys(profiliOperatori || {}).filter((n) => profiliOperatori[n] === id);
    h +=
      '<div class="tipo-item"><span class="tipo-item-name">' +
      escP(cust[id].nome) +
      '</span><span style="font-size:var(--fs-sm,.8125rem);color:var(--muted)">' +
      nM +
      ' voci in modifica · ' +
      nV +
      ' in sola vista' +
      (usato.length ? ' · assegnato a ' + escP(usato.join(', ')) : '') +
      '</span><span style="flex:1"></span><button class="btn-del-tipo" onclick="profCustomModifica(\'' +
      id +
      '\')">Modifica</button><button class="btn-del-tipo pericolo" style="margin-left:4px" onclick="profCustomElimina(\'' +
      id +
      '\')">Elimina</button></div>';
  });
  if (!ids.length)
    h += '<p style="color:var(--muted);font-size:var(--fs-md,.875rem);margin:0">Nessun profilo personalizzato.</p>';
  h += '</div>';
  h +=
    '<div class="add-tipo-row sez-form"><div class="field"><label>Nome del nuovo profilo</label><input type="text" id="prof-nuovo-nome" placeholder="es. Compliance"></div><div class="field"><label>Parti da una copia di</label><select id="prof-nuovo-base">' +
    _profiliTuttiIds()
      .map((p) => '<option value="' + p + '">' + escP(_profiloNome(p)) + '</option>')
      .join('') +
    '<option value="">Tutto a No</option></select></div><button class="btn-add-tipo" onclick="profCustomCrea()">Crea e apri la tabella</button></div>';
  h += '<div id="prof-editor">' + (window._profCustomEdit ? _profCustomEditorHtml() : '') + '</div></details>';
  return h;
}
function _profCustomEditorHtml() {
  const ed = window._profCustomEdit;
  if (!ed) return '';
  const gruppi = [
    ['pagine', 'Pagine'],
    ['funzioni', 'Funzioni'],
    ['piano_schede', 'Piano · schede visibili'],
    ['piano_modifica', 'Piano · schede modificabili'],
    ['permessi', 'Permessi di modifica'],
  ];
  let h =
    '<div class="sez-box" style="margin-top:12px"><div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px"><b>' +
    (ed.id ? 'Modifica profilo' : 'Nuovo profilo') +
    '</b><input type="text" id="prof-edit-nome" value="' +
    escP(ed.nome) +
    '" style="padding:6px 8px;border:1px solid var(--line);border-radius:2px;background:var(--paper);color:var(--ink);min-width:220px"><span style="flex:1"></span>' +
    '<button class="btn-add-tipo" onclick="profCustomSalva()">Salva profilo</button><button class="btn-secondario" onclick="profCustomAnnulla()">Annulla</button></div>' +
    '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;font-size:var(--fs-md,.875rem)"><span>Parti da una copia di:</span><select id="prof-edit-base" style="padding:5px 8px"><option value="">scegli</option><optgroup label="Profilo">' +
    _profiliTuttiIds()
      .filter((p) => p !== ed.id)
      .map((p) => '<option value="prof:' + p + '">' + escP(_profiloNome(p)) + '</option>')
      .join('') +
    '</optgroup><optgroup label="Permessi reali di un operatore">' +
    operatoriAuthCache
      .map((o) => o.nome)
      .sort()
      .map((o) => '<option value="op:' + escP(o) + '">Come ' + escP(o) + '</option>')
      .join('') +
    '</optgroup></select><button class="btn-secondario" onclick="profCustomPrecompila()">Riempi la tabella</button><span style="color:var(--muted)">Riempie le caselle qui sotto; poi cambi quello che vuoi e salvi.</span></div>' +
    '<p class="sez-desc" style="margin-bottom:8px">Modifica = può cambiare; Vede = solo lettura; No = non la vede. Le voci di modifica del Piano e i permessi non hanno la sola vista, tranne le viste riservate.</p>';
  gruppi.forEach(([g, titolo]) => {
    const voci = VIS_ITEMS[g] || {};
    h +=
      '<div class="vis-gruppo">' +
      titolo +
      '</div><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:4px 16px">';
    Object.entries(voci).forEach(([k, label]) => {
      const cur = ed.voci[k] || (PROFILI_VOCI_FUORI.includes(k) ? '' : '-');
      h +=
        '<label style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:4px 8px;background:var(--paper);border:1px solid var(--line);border-radius:3px;font-size:var(--fs-md,.875rem)"><span>' +
        label +
        '</span><select class="prof-edit-voce" data-k="' +
        k +
        '" style="padding:3px 6px">' +
        _profCustomOpzioni(g, k)
          .map(
            (v) => '<option value="' + v + '"' + (cur === v ? ' selected' : '') + '>' + _PROF_VAL_LBL[v] + '</option>',
          )
          .join('') +
        '</select></label>';
    });
    h += '</div>';
  });
  h += '</div>';
  return h;
}
// permessi REALI di un operatore tradotti in valori della tabella
function _profCustomVociDaOperatore(nome) {
  const voci = {};
  _profiliChiavi().forEach((k) => {
    if (!_visHaAccessoOggi(k, nome)) voci[k] = '-';
    else voci[k] = PROFILI_VOCI_DI_SOLA_VISTA.indexOf(k) >= 0 ? 'V' : 'M';
  });
  return voci;
}
function profCustomPrecompila() {
  const val = (document.getElementById('prof-edit-base') || {}).value || '';
  if (!val) {
    toast('Scegli da cosa partire');
    return;
  }
  const voci =
    val.indexOf('op:') === 0 ? _profCustomVociDaOperatore(val.substring(3)) : _profCustomVociDa(val.substring(5));
  let n = 0;
  document.querySelectorAll('.prof-edit-voce').forEach((sel) => {
    const v = voci[sel.dataset.k] || (PROFILI_VOCI_FUORI.includes(sel.dataset.k) ? '' : '-');
    const ok = [...sel.options].some((o) => o.value === v);
    sel.value = ok ? v : v === 'V' ? 'M' : '-';
    n++;
  });
  toast('Tabella riempita (' + n + ' voci): ora cambia quello che vuoi e salva');
}
function _profCustomVociDa(base) {
  const voci = {};
  _profiliChiavi().forEach((k) => {
    voci[k] = (base ? _profiloVoce(k, base) : null) || (PROFILI_VOCI_FUORI.includes(k) ? '' : '-');
  });
  return voci;
}
function profCustomCrea() {
  if (!isAdmin()) return;
  const nome = ((document.getElementById('prof-nuovo-nome') || {}).value || '').trim();
  const base = (document.getElementById('prof-nuovo-base') || {}).value || '';
  if (!nome) {
    toast('Scrivi il nome del profilo');
    return;
  }
  if (_profiliTuttiIds().some((p) => _profiloNome(p).toLowerCase() === nome.toLowerCase())) {
    toast('Esiste già un profilo con questo nome');
    return;
  }
  window._profCustomEdit = { id: '', nome: nome, voci: _profCustomVociDa(base) };
  renderVisibilitaUI();
  setTimeout(() => {
    const el = document.getElementById('prof-editor');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, 50);
}
function profCustomModifica(id) {
  const c = _profiliCustom()[id];
  if (!c) return;
  window._profCustomEdit = { id: id, nome: c.nome, voci: Object.assign(_profCustomVociDa(''), c.voci || {}) };
  renderVisibilitaUI();
}
function profCustomAnnulla() {
  window._profCustomEdit = null;
  window._profCustomAssegnaA = null;
  renderVisibilitaUI();
}
async function _salvaProfiliCustom(obj) {
  if (!(await salvaImp('profili_custom', JSON.stringify(obj)))) return false;
  window._profiliCustom = obj;
  return true;
}
async function profCustomSalva() {
  if (!isAdmin()) return;
  const ed = window._profCustomEdit;
  if (!ed) return;
  const nome = ((document.getElementById('prof-edit-nome') || {}).value || '').trim();
  if (!nome) {
    toast('Scrivi il nome del profilo');
    return;
  }
  const doppio = _profiliTuttiIds().some((p) => p !== ed.id && _profiloNome(p).toLowerCase() === nome.toLowerCase());
  if (doppio) {
    toast('Esiste già un profilo con questo nome');
    return;
  }
  const voci = {};
  document.querySelectorAll('.prof-edit-voce').forEach((sel) => (voci[sel.dataset.k] = sel.value));
  if (
    !Object.values(voci).some((v) => v && v !== '-') &&
    !(await chiediConferma('Il profilo non concede nessuna voce: chi lo riceve non vede nulla. Salvare lo stesso?'))
  )
    return;
  const id =
    ed.id ||
    'p_' +
      nome
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '') +
      '_' +
      Date.now().toString(36);
  const obj = Object.assign({}, _profiliCustom());
  obj[id] = { nome: nome, voci: voci };
  if (!(await _salvaProfiliCustom(obj))) return;
  logAzione('Profili personalizzati', (ed.id ? 'modificato ' : 'creato ') + nome);
  const assegnaA = window._profCustomAssegnaA;
  window._profCustomAssegnaA = null;
  if (assegnaA && operatoriAuthCache.some((o) => o.nome === assegnaA)) {
    profiliOperatori[assegnaA] = id;
    await salvaImp('profili_operatori', JSON.stringify(profiliOperatori));
    await _applicaProfiliA([assegnaA]);
    toast('Profilo "' + nome + '" salvato e applicato a ' + assegnaA);
  } else toast('Profilo "' + nome + '" salvato. Assegnalo agli operatori e premi "Applica i profili"');
  window._profCustomEdit = null;
  renderVisibilitaUI();
  renderOperatoriUI();
}
async function profCustomElimina(id) {
  if (!isAdmin()) return;
  const c = _profiliCustom()[id];
  if (!c) return;
  const usato = Object.keys(profiliOperatori || {}).filter((n) => profiliOperatori[n] === id);
  const msg =
    'Eliminare il profilo "' +
    c.nome +
    '"?' +
    (usato.length
      ? '\n\nE assegnato a: ' +
        usato.join(', ') +
        '. Questi operatori restano senza profilo; i loro permessi attuali non cambiano finché non premi "Applica i profili".'
      : '');
  if (!(await chiediConferma(msg))) return;
  const obj = Object.assign({}, _profiliCustom());
  delete obj[id];
  if (!(await _salvaProfiliCustom(obj))) return;
  if (usato.length) {
    usato.forEach((n) => delete profiliOperatori[n]);
    await salvaImp('profili_operatori', JSON.stringify(profiliOperatori));
  }
  logAzione('Profili personalizzati', 'eliminato ' + c.nome);
  toast('Profilo eliminato');
  renderVisibilitaUI();
}
// RESPONSABILE DI SETTORE NEI MODULI
// Allineamenti, RDI e apprezzamenti propongono un nome gia' scritto nel campo
// "Resp. Settore". Prima era fisso dentro il programma, quindi Tavoli, Valet e
// Cleaning si trovavano davanti il responsabile degli Slot e bisognava
// correggerlo a mano ogni volta.
function renderModuliRespUI() {
  const el = document.getElementById('moduli-resp-list');
  if (!el) return;
  let html = '';
  getReparti().forEach((r) => {
    const v = (moduliRespCfg && moduliRespCfg[r.key]) || '';
    html +=
      '<div class="tipo-item"><div class="tipo-item-name" style="min-width:120px">' +
      escP(r.label) +
      '</div><input type="text" value="' +
      escP(v) +
      '" placeholder="Es: Sig.ra Cognome Nome (vuoto = da compilare ogni volta)" onchange="salvaModuloResp(\'' +
      r.key +
      '\',this.value)" style="flex:1"></div>';
  });
  el.innerHTML = html;
}
async function salvaModuloResp(rep, val) {
  if (!isAdmin()) return;
  const cfg = Object.assign({}, moduliRespCfg || {});
  const prima = cfg[rep] || '';
  const v = String(val || '').trim();
  if (v) cfg[rep] = v;
  else delete cfg[rep];
  moduliRespCfg = cfg;
  if (!(await salvaImp('moduli_responsabili', JSON.stringify(cfg)))) return;
  logAzione('Moduli: responsabile di settore', repartoLabel(rep) + ': ' + (prima || 'vuoto') + ' → ' + (v || 'vuoto'));
  toast('Salvato · ' + repartoLabel(rep) + ': ' + (v || 'nessun nome proposto'));
}
async function renderVisibilitaUI() {
  const el = document.getElementById('visibilita-list');
  if (!el) return;
  await _caricaProfiliCustom();
  const opList = operatoriAuthCache.map((o) => o.nome).sort();
  const cercato = (document.getElementById('vis-cerca') || {}).value || '';
  let html = renderProfiliUI(opList);
  html +=
    '<div class="vis-gruppo">Chi può vedere e fare cosa</div><p class="sez-desc" style="margin-bottom:10px">Una riga per voce, una colonna per operatore. Con <b>Selezionati</b> si spuntano le persone; l’amministratore vede e può sempre tutto. Ogni scelta si salva subito.</p>' +
    '<input type="search" id="vis-cerca" class="imp-cerca vis-cerca" placeholder="Cerca una voce, es. vacanze" aria-label="Cerca un permesso" autocomplete="off" oninput="_visFiltra()">';
  const nomeCol = (n) => {
    const p = String(n).split(' ');
    return escP(p[0]) + (p.length > 1 ? '<br><span>' + escP(p.slice(1).join(' ')) + '</span>' : '');
  };
  const gruppi = [
    ['pagine', 'Pagine', '', (k) => visGet(k)],
    ['funzioni', 'Funzioni', '', (k) => visGet(k)],
    [
      'piano_schede',
      'Piano · schede visibili',
      '"Nascosto" toglie la scheda dal menu. Ogni operatore lavora comunque solo sui collaboratori del suo settore.',
      (k) => visGet(k),
    ],
    [
      'piano_modifica',
      'Piano · schede modificabili',
      'Restringe la MODIFICA di una scheda senza nasconderla: chi resta fuori la vede in sola lettura. Vale in aggiunta ai permessi di modifica qui sotto. "Tutti" = nessuna restrizione in più.',
      (k) => visGet(k),
    ],
    [
      'permessi',
      'Permessi di modifica',
      'Chi non è abilitato vede comunque punti, premi, categorie, competenze e valutazioni in sola lettura.',
      (k) => visibilitaConfig[k] || 'admin',
    ],
  ];
  html +=
    '<div class="vis-scorri" id="vis-scorri"><table class="vis-tabella" id="vis-tabella"><thead><tr><th scope="col" class="vis-nome">Voce</th><th scope="col" class="vis-chi">Chi</th>' +
    opList.map((n) => '<th scope="col" class="vis-op" title="' + escP(n) + '">' + nomeCol(n) + '</th>').join('') +
    '</tr></thead>';
  gruppi.forEach(([g, titolo, nota, valore]) => {
    const voci = Object.entries(VIS_ITEMS[g]);
    const chiuso = !!(window._visChiusi || {})[titolo.toLowerCase()];
    html +=
      '<tbody data-gruppo="' +
      escP(titolo.toLowerCase()) +
      '"' +
      (chiuso ? ' class="chiuso"' : '') +
      '><tr class="vis-gruppo-riga"><th scope="colgroup" colspan="' +
      (opList.length + 2) +
      '"><button type="button" aria-expanded="' +
      !chiuso +
      '" onclick="_visGruppoApri(this)"><i class="icx icx-giu" aria-hidden="true"></i> ' +
      titolo +
      ' <span>' +
      voci.length +
      '</span></button>' +
      (nota ? '<p>' + nota + '</p>' : '') +
      '</th></tr>' +
      voci.map(([k, label]) => _visRigaHtml(k, label, valore(k), opList)).join('') +
      '</tbody>';
  });
  html += '</table></div><p class="imp-nessuna" id="vis-nessuna" hidden>Nessuna voce trovata</p>';
  if (!opList.length) html += '<p class="sez-stato">Nessun operatore creato</p>';
  el.innerHTML = html;
  if (cercato) {
    document.getElementById('vis-cerca').value = cercato;
    _visFiltra();
  }
}
// nel Registro: quale voce, com era e com e (chi ha avuto o perso un permesso)
function _visRegistra(key, prima) {
  let nome = key;
  Object.values(VIS_ITEMS).forEach((g) => g[key] && (nome = g[key].split(/[:(]/)[0].trim()));
  if (VIS_ITEMS.piano_modifica && VIS_ITEMS.piano_modifica[key]) nome += ' (modifica)';
  const dopo = visibilitaConfig[key];
  const ops = (v) => (v && typeof v === 'object' ? v.operatori || [] : null);
  const testo = (v) =>
    ops(v)
      ? ops(v).length + (ops(v).length === 1 ? ' operatore' : ' operatori')
      : { tutti: 'tutti', admin: 'solo amministratore', nascosto: 'nascosto' }[v] || 'predefinito';
  let che = testo(prima) + ' → ' + testo(dopo);
  if (ops(prima) && ops(dopo)) {
    const piu = ops(dopo).filter((n) => !ops(prima).includes(n));
    const meno = ops(prima).filter((n) => !ops(dopo).includes(n));
    che =
      (piu.length ? 'dato a ' + piu.join(', ') : '') +
      (piu.length && meno.length ? ' · ' : '') +
      (meno.length ? 'tolto a ' + meno.join(', ') : '');
  }
  logAzione('Permesso cambiato', nome + ': ' + (che || 'nessun cambio'));
}
async function cambiaVisibilita(key, val) {
  // il controllo era solo nell'interfaccia: la funzione resta richiamabile dalla console
  if (!isAdmin()) {
    toast("Riservato all'amministratore");
    return;
  }
  const prima = visibilitaConfig[key];
  const box = document.getElementById('vis-ops-' + key);
  if (val === 'selezionati') {
    // C19 (controllo C): "Operatori selezionati" NON salva subito un elenco vuoto (tutti
    // perdevano l accesso finche non si spuntavano i nomi). Si parte da chi ha l accesso oggi:
    // l elenco di prima se si torna a "selezionati", tutti gli operatori se era "Tutti",
    // nessuno se era "Solo admin" o "Nascosto" (e allora si salva alla prima spunta).
    const ops = box ? [...box.querySelectorAll('input[type=checkbox]')].map((cb) => cb.value) : [];
    const ricordati = (window._visOpsPrecedenti || {})[key];
    // senza voce: Piano e permessi di modifica = solo admin, il resto = tutti
    const senzaVoce = key === 'piano' || (VIS_ITEMS.permessi && VIS_ITEMS.permessi[key]) ? 'admin' : 'tutti';
    const tipoPrima = prima && typeof prima === 'object' ? 'selezionati' : prima || senzaVoce;
    let lista = [];
    if (Array.isArray(ricordati)) lista = ricordati.filter((n) => ops.includes(n));
    else if (tipoPrima === 'tutti') lista = ops.slice();
    if (box) {
      _visRigaTipo(key, 'selezionati');
      box.querySelectorAll('input[type=checkbox]').forEach((cb) => (cb.checked = lista.includes(cb.value)));
    }
    if (!lista.length) {
      toast('Spunta gli operatori: la scelta si salva alla prima spunta (fino ad allora resta com’era)', 6000);
      return;
    }
    visibilitaConfig[key] = { tipo: 'selezionati', operatori: lista };
  } else {
    // l elenco dei selezionati si ricorda (tornando a "selezionati" non si perde)
    if (prima && typeof prima === 'object' && Array.isArray(prima.operatori)) {
      window._visOpsPrecedenti = window._visOpsPrecedenti || {};
      window._visOpsPrecedenti[key] = prima.operatori.slice();
    }
    // C10 (controllo C): "Tutti" si salva sempre esplicito. Prima la chiave si cancellava e,
    // senza chiave, il Piano di lavoro restava al solo amministratore (programma e database)
    // e i permessi tornavano "solo admin", mentre il menu mostrava "Tutti".
    visibilitaConfig[key] = val;
    _visRigaTipo(key, val);
  }
  if (!(await salvaImp('visibilita', JSON.stringify(visibilitaConfig)))) {
    if (prima === undefined) delete visibilitaConfig[key];
    else visibilitaConfig[key] = prima;
    return;
  }
  _visRegistra(key, prima);
  applicaVisibilita();
  toast('Visibilità aggiornata');
}
async function aggiornaVisOps(key) {
  if (!isAdmin()) {
    toast("Riservato all'amministratore");
    return;
  }
  const box = document.getElementById('vis-ops-' + key);
  if (!box) return;
  const checked = [...box.querySelectorAll('input[type=checkbox]:checked')].map((cb) => cb.value);
  const prima = visibilitaConfig[key];
  visibilitaConfig[key] = { tipo: 'selezionati', operatori: checked };
  if (!(await salvaImp('visibilita', JSON.stringify(visibilitaConfig)))) {
    if (prima === undefined) delete visibilitaConfig[key];
    else visibilitaConfig[key] = prima;
    return;
  }
  _visRegistra(key, prima);
  if (!checked.length) toast('Nessun operatore selezionato: la voce resta al solo amministratore', 5000);
  applicaVisibilita();
}
async function aggiungiOperatoreConPwd() {
  const n = document.getElementById('new-operatore-nome').value.trim(),
    p = document.getElementById('new-operatore-pwd').value,
    p2 = document.getElementById('new-operatore-pwd2').value;
  if (!n) {
    toast('Scrivi il nome del nuovo operatore');
    return;
  }
  // messaggi distinti: "minimo 4 caratteri" con il campo vuoto faceva pensare a
  // una password rifiutata, mentre il campo non era stato compilato
  if (!p) {
    toast('Manca la password: scrivila nel campo Password');
    const el = document.getElementById('new-operatore-pwd');
    if (el) el.focus();
    return;
  }
  if (regolaPassword(p)) {
    toast(regolaPassword(p), 6000);
    return;
  }
  if (!p2) {
    toast('Manca la conferma: ripeti la password nel campo Conferma password');
    const el2 = document.getElementById('new-operatore-pwd2');
    if (el2) el2.focus();
    return;
  }
  if (p !== p2) {
    toast('Le due password non coincidono');
    return;
  }
  if (operatoriAuthCache.find((o) => o.nome.toLowerCase() === n.toLowerCase())) {
    toast('Operatore già esistente');
    return;
  }
  // SETTORE da indicare per forza (C25): prima il predefinito era "Tutti i settori" e un
  // operatore nuovo vedeva tutto se non lo si cambiava. Con "stessi accessi di" vale il
  // settore del collega.
  const repScelto = (document.getElementById('new-operatore-rep') || {}).value || '';
  const sceltaProf = (document.getElementById('new-operatore-prof') || {}).value || '';
  const srcCopia = sceltaProf.indexOf('copia:') === 0 ? sceltaProf.substring(6) : '';
  if (!repScelto && !(srcCopia && operatoriRepartoMap[srcCopia])) {
    toast('Scegli il settore del nuovo operatore');
    const elR = document.getElementById('new-operatore-rep');
    if (elR) elR.focus();
    return;
  }
  const h = await secureHash(p, n);
  try {
    try {
      await _rpcConEsito('add_operator', {
        p_nome: n,
        p_hash: h,
        p_token: getAdminToken(),
      });
    } catch (e) {
      // l operatore non esiste nel database: niente in memoria, niente "creato"
      toastErrore('Operatore non creato: ' + (e.message || e));
      return;
    }
    operatoriAuthCache.push({ nome: n, ruolo: 'operatore' });
    if (!operatoriSalvati.includes(n)) {
      operatoriSalvati.push(n);
      operatoriSalvati.sort();
      await saveOperatori();
    }
    let rep = repScelto;
    const scelta = sceltaProf;
    let esito = '';
    if (scelta.indexOf('copia:') === 0) {
      // stessi accessi di un collega: settore (se non scelto), profilo, accessi extra, voci selezionate
      const src = scelta.substring(6);
      if (!rep && operatoriRepartoMap[src]) rep = operatoriRepartoMap[src];
      esito = ' · accessi copiati da ' + src;
    }
    operatoriRepartoMap[n] = rep;
    await setImp('operatori_reparto', JSON.stringify(operatoriRepartoMap));
    if (scelta.indexOf('copia:') === 0) await _copiaAccessiDa(scelta.substring(6), n);
    else if (scelta.indexOf('prof:') === 0) {
      const pid = scelta.substring(5);
      if (_profiloNome(pid)) {
        profiliOperatori[n] = pid;
        await salvaImp('profili_operatori', JSON.stringify(profiliOperatori));
        await _applicaProfiliA([n]);
        esito = ' · profilo ' + _profiloNome(pid) + ' applicato';
      }
    }
    logAzione('Operatore creato', n + ' (' + repartoLabel(rep) + ')' + esito);
    document.getElementById('new-operatore-nome').value = '';
    document.getElementById('new-operatore-pwd').value = '';
    document.getElementById('new-operatore-pwd2').value = '';
    const selP = document.getElementById('new-operatore-prof');
    if (selP) selP.value = '';
    renderOperatoriUI();
    toast('Operatore "' + n + '" creato (' + repartoLabel(rep) + ')' + esito);
    if (scelta === 'nuovo') {
      // apre subito la tabella del nuovo profilo: al salvataggio viene assegnato a questo operatore
      window._profCustomEdit = { id: '', nome: '', voci: _profCustomVociDa('') };
      window._profCustomAssegnaA = n;
      await renderVisibilitaUI();
      _settingsVai('visibilita-section');
      setTimeout(() => {
        const el = document.getElementById('prof-editor');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        const nm = document.getElementById('prof-edit-nome');
        if (nm) nm.focus();
      }, 400);
      toast('Scrivi il nome del nuovo profilo e scegli le voci: al salvataggio viene assegnato a ' + n, 6000);
    }
  } catch (e) {
    toastErrore('Operatore creato, ma impostazioni non completate: ' + (e.message || e));
  }
}
// Copia da un collega: profilo, accessi extra e presenza nelle voci "Operatori
// selezionati" di Visibilita. Il settore lo decide chi crea l operatore.
async function _copiaAccessiDa(src, dst) {
  if (profiliOperatori[src]) {
    profiliOperatori[dst] = profiliOperatori[src];
    await salvaImp('profili_operatori', JSON.stringify(profiliOperatori));
  }
  const extra = window._operatoriAccessiExtra || {};
  if (extra[src]) {
    extra[dst] = JSON.parse(JSON.stringify(extra[src]));
    window._operatoriAccessiExtra = extra;
    await salvaImp('operatori_accessi_extra', JSON.stringify(extra));
    localStorage.setItem('_cache_operatori_accessi_extra', JSON.stringify(extra));
  }
  let toccate = 0;
  Object.keys(visibilitaConfig).forEach((k) => {
    const v = visibilitaConfig[k];
    if (v && typeof v === 'object' && v.tipo === 'selezionati' && (v.operatori || []).indexOf(src) >= 0) {
      if (v.operatori.indexOf(dst) < 0) v.operatori = v.operatori.concat([dst]).sort();
      toccate++;
    }
  });
  if (toccate && !(await salvaImp('visibilita', JSON.stringify(visibilitaConfig)))) return false;
  applicaVisibilita();
  logAzione('Accessi copiati', dst + ' come ' + src + ' (' + toccate + ' voci)');
  return true;
}
// menu "Posizione e permessi" del nuovo operatore: profili fissi e
// personalizzati, copia da un collega, nuovo profilo
async function _popolaSelectProfiloNuovoOp() {
  const sel = document.getElementById('new-operatore-prof');
  if (!sel) return;
  await _caricaProfiliCustom();
  const cur = sel.value;
  let h = '<option value="">Da impostare dopo</option><optgroup label="Profilo">';
  _profiliTuttiIds().forEach((p) => {
    h +=
      '<option value="prof:' + p + '">' + escP(_profiloNome(p)) + (PROFILI[p] ? '' : ' (personalizzato)') + '</option>';
  });
  h += '<option value="nuovo">Nuovo profilo personalizzato...</option></optgroup>';
  const ops = operatoriAuthCache.map((o) => o.nome).sort();
  if (ops.length) {
    h += '<optgroup label="Stessi accessi di un collega">';
    ops.forEach((o) => {
      h += '<option value="copia:' + escP(o) + '">Come ' + escP(o) + '</option>';
    });
    h += '</optgroup>';
  }
  sel.innerHTML = h;
  if ([...sel.options].some((o) => o.value === cur)) sel.value = cur;
}
// ---- Accessi extra: modal di configurazione per operatore ----
function apriAccessiExtra(nome) {
  if (!isAdmin()) return;
  const proprio = operatoriRepartoMap[nome] || 'entrambi';
  if (proprio === 'entrambi') {
    toast(nome + ' vede già tutti i settori');
    return;
  }
  const cfg = (window._operatoriAccessiExtra || {})[nome] || {};
  const altri = getReparti().filter((r) => r.key !== proprio);
  const pagineDisponibili = [['diario', 'Diario']].concat(
    Object.keys(VIS_ITEMS.pagine).map((k) => [k, VIS_ITEMS.pagine[k]]),
    [
      ['inventario', 'Inventario'],
      ['registro', 'Registro'],
    ],
  );
  const b = document.getElementById('pwd-modal-content');
  let h =
    '<h3>Accessi extra · ' +
    escP(nome) +
    '</h3><p style="font-size:var(--fs-sm,.8125rem);color:var(--muted);margin-bottom:10px">Settore principale: <b>' +
    escP(repartoLabel(proprio)) +
    '</b>. Concedi l\'accesso a sezioni di altri settori: tutte, oppure solo quelle che spunti. Senza "può modificare" l\'accesso è in sola lettura.</p>' +
    '<div style="max-height:52vh;overflow:auto;text-align:left">';
  altri.forEach((r) => {
    const v = cfg[r.key];
    const modalita = !v ? 'nessuno' : v === 'tutte' || (v && v.pagine === 'tutte') ? 'tutte' : 'scelte';
    const pagineAttive = Array.isArray(v) ? v : (v && Array.isArray(v.pagine) && v.pagine) || [];
    const modifica = !!(v && v.modifica === true);
    h +=
      '<div style="border:1px solid var(--line);border-left:4px solid ' +
      repartoColore(r.key) +
      ';border-radius:3px;padding:10px 12px;margin-bottom:10px">' +
      '<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:6px"><b style="min-width:80px;--cat:' +
      repartoColore(r.key) +
      ';color:var(--cat)">' +
      escP(r.label) +
      '</b>' +
      '<select id="ae-mod-sel-' +
      r.key +
      '" onchange="document.getElementById(\'ae-pagine-' +
      r.key +
      "').style.display=this.value==='scelte'?'flex':'none'\" style=\"padding:5px 8px\">" +
      '<option value="nessuno"' +
      (modalita === 'nessuno' ? ' selected' : '') +
      '>Nessun accesso</option><option value="scelte"' +
      (modalita === 'scelte' ? ' selected' : '') +
      '>Solo sezioni scelte</option><option value="tutte"' +
      (modalita === 'tutte' ? ' selected' : '') +
      '>Tutte le sezioni</option></select>' +
      '<label style="font-size:var(--fs-sm,.8125rem)"><input type="checkbox" id="ae-scrivi-' +
      r.key +
      '"' +
      (modifica ? ' checked' : '') +
      '> può anche modificare</label></div>' +
      '<div id="ae-pagine-' +
      r.key +
      '" style="display:' +
      (modalita === 'scelte' ? 'flex' : 'none') +
      ';gap:8px;flex-wrap:wrap;padding-top:4px;border-top:1px dashed var(--line)">' +
      pagineDisponibili
        .map(
          ([k, lbl]) =>
            '<label style="font-size:var(--fs-sm,.8125rem);background:var(--paper2);padding:3px 8px;border-radius:10px;border:1px solid var(--line)"><input type="checkbox" class="ae-pag-' +
            r.key +
            '" value="' +
            k +
            '"' +
            (pagineAttive.includes(k) ? ' checked' : '') +
            '> ' +
            escP(lbl) +
            '</label>',
        )
        .join('') +
      '</div></div>';
  });
  h +=
    '</div><div class="pwd-modal-btns" style="margin-top:12px"><button class="btn-modal-cancel" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">Annulla</button><button class="btn-modal-ok" onclick="salvaAccessiExtra(\'' +
    _jsArg(nome) +
    '\')">Salva</button></div>';
  b.innerHTML = h;
  document.getElementById('pwd-modal').classList.remove('hidden');
}
async function salvaAccessiExtra(nome) {
  if (!isAdmin()) return;
  const proprio = operatoriRepartoMap[nome] || 'entrambi';
  const cfg = {};
  getReparti()
    .filter((r) => r.key !== proprio)
    .forEach((r) => {
      const modalita = (document.getElementById('ae-mod-sel-' + r.key) || {}).value;
      const mod = (document.getElementById('ae-scrivi-' + r.key) || {}).checked;
      if (modalita === 'tutte') cfg[r.key] = { pagine: 'tutte', modifica: !!mod };
      else if (modalita === 'scelte') {
        const scelte = [...document.querySelectorAll('.ae-pag-' + r.key + ':checked')].map((x) => x.value);
        if (scelte.length) cfg[r.key] = { pagine: scelte, modifica: !!mod };
      }
    });
  window._operatoriAccessiExtra = window._operatoriAccessiExtra || {};
  if (Object.keys(cfg).length) window._operatoriAccessiExtra[nome] = cfg;
  else delete window._operatoriAccessiExtra[nome];
  if (!(await salvaImp('operatori_accessi_extra', JSON.stringify(window._operatoriAccessiExtra)))) return;
  localStorage.setItem('_cache_operatori_accessi_extra', JSON.stringify(window._operatoriAccessiExtra));
  logAzione(
    'Accessi extra operatore',
    nome +
      ': ' +
      (Object.keys(cfg)
        .map(
          (k) =>
            k +
            '=' +
            (cfg[k].pagine === 'tutte' ? 'tutte' : cfg[k].pagine.join('+')) +
            (cfg[k].modifica ? ' (modifica)' : ' (lettura)'),
        )
        .join(', ') || 'nessuno'),
  );
  document.getElementById('pwd-modal').classList.add('hidden');
  toast('Accessi extra salvati per ' + nome);
  renderOperatoriUI();
}
async function cambiaRepartoOperatore(nome, rep) {
  operatoriRepartoMap[nome] = rep;
  if (!(await salvaImp('operatori_reparto', JSON.stringify(operatoriRepartoMap)))) return;
  logAzione('Settore operatore', nome + ': ' + repartoLabel(rep));
  renderOperatoriUI();
  toast(nome + ' → ' + repartoLabel(rep));
}
async function rimuoviOperatore(n) {
  if (!(await chiediConferma('Rimuovere operatore "' + n + '"?'))) return;
  // prima l accesso (la password nel database): se il database rifiuta,
  // l operatore resta com era, in elenco e in memoria, e lo si dice
  try {
    await _rpcConEsito('remove_operator', { p_nome: n, p_token: getAdminToken() });
  } catch (e) {
    toastErrore('Operatore non rimosso: ' + (e.message || e));
    return;
  }
  operatoriAuthCache = operatoriAuthCache.filter((o) => o.nome !== n);
  const primaLista = operatoriSalvati;
  operatoriSalvati = operatoriSalvati.filter((o) => o !== n);
  if (!(await saveOperatori())) {
    operatoriSalvati = primaLista;
    renderOperatoriUI();
    return;
  }
  delete operatoriRepartoMap[n];
  if (!(await salvaImp('operatori_reparto', JSON.stringify(operatoriRepartoMap)))) return;
  // C8 (controllo C): il database (remove_operator) ha gia tolto il nome da Visibilita, profilo,
  // accessi extra e settore; qui la memoria della pagina, altrimenti il prossimo salvataggio
  // di Visibilita rimetteva il nome e un nuovo operatore omonimo ereditava i permessi
  Object.keys(visibilitaConfig).forEach((k) => {
    const v = visibilitaConfig[k];
    if (v && typeof v === 'object' && Array.isArray(v.operatori)) v.operatori = v.operatori.filter((o) => o !== n);
  });
  if (typeof profiliOperatori !== 'undefined' && profiliOperatori) delete profiliOperatori[n];
  if (window._operatoriAccessiExtra && window._operatoriAccessiExtra[n]) {
    delete window._operatoriAccessiExtra[n];
    try {
      localStorage.setItem('_cache_operatori_accessi_extra', JSON.stringify(window._operatoriAccessiExtra));
    } catch (e) {}
  }
  logAzione('Operatore rimosso', n);
  renderOperatoriUI();
  toast('Rimosso');
}
async function cambiaPasswordOperatore() {
  const op = getOperatore();
  if (!op) {
    toast('Seleziona prima un operatore');
    return;
  }
  const b = document.getElementById('pwd-modal-content');
  b.innerHTML =
    '<h3>Cambia password operatore</h3><p>Operatore: <strong>' +
    escP(op) +
    '</strong></p><div class="pwd-field"><label>Password attuale</label><input type="password" id="op-old-pwd"></div><div class="pwd-field"><label>Nuova password (' +
    PASSWORD_REGOLA +
    ')</label><input type="password" id="op-new-pwd-1"></div><div class="pwd-field"><label>Conferma</label><input type="password" id="op-new-pwd-2"></div><div class="pwd-modal-btns"><button class="btn-modal-cancel" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">Annulla</button><button class="btn-modal-ok" onclick="eseguiCambioPwdOp()">Conferma</button></div><div class="pwd-modal-error" id="pwd-modal-error"></div>';
  document.getElementById('pwd-modal').classList.remove('hidden');
}
async function eseguiCambioPwdOp() {
  const op = getOperatore(),
    o = document.getElementById('op-old-pwd').value,
    p1 = document.getElementById('op-new-pwd-1').value,
    p2 = document.getElementById('op-new-pwd-2').value,
    err = document.getElementById('pwd-modal-error');
  // la vecchia impronta SHA-256 non serve piu: il primo accesso la converte (migrazione 20260911)
  const oh = await secureHash(o, op);
  if (regolaPassword(p1)) {
    err.textContent = regolaPassword(p1);
    return;
  }
  if (p1 !== p2) {
    err.textContent = 'Non coincidono';
    return;
  }
  const nh = await secureHash(p1, op);
  // con il token di chi cambia: le altre sessioni e i dispositivi biometrici della
  // persona si chiudono, questa resta aperta (v407)
  const res = await sbRpc('change_op_pwd', {
    p_nome: op,
    p_old_hash: oh,
    p_new_hash: nh,
    p_token: getOpToken(),
  });
  if (!res || !res.success) {
    err.textContent = 'Password attuale errata';
    return;
  }
  try {
    document.getElementById('pwd-modal-content').innerHTML =
      '<h3>Password aggiornata!</h3><p style="text-align:center;color:var(--muted)">La tua password è stata cambiata.</p><div class="pwd-modal-btns"><button class="btn-modal-ok" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">OK</button></div>';
    toast('Password operatore aggiornata!');
  } catch (e) {
    err.textContent = 'Errore salvataggio';
  }
}
function renderOperatoriUI() {
  const el = document.getElementById('operatori-list');
  if (!el) return;
  const cur = getOperatore();
  const admin = isAdmin();
  document.getElementById('op-attuale').textContent = cur || 'Nessuno';
  const tutti = admin ? [...new Set([...operatoriSalvati, ...operatoriAuthCache.map((o) => o.nome)])].sort() : [];
  el.innerHTML = tutti.length
    ? tutti
        .map((n) => {
          const hasAuth = operatoriAuthCache.find((o) => o.nome === n);
          const rep = operatoriRepartoMap[n] || 'entrambi';
          const repBadge =
            rep === 'entrambi' || !getRepartoInfo(rep)
              ? '<span class="mini-badge" style="background:var(--accent2)">Tutti</span>'
              : '<span class="mini-badge" style="background:' +
                repartoColore(rep) +
                '">' +
                escP(repartoLabel(rep)) +
                '</span>';
          const ne = _jsArg(n);
          return (
            '<div class="tipo-item" style="flex-wrap:wrap' +
            (n === cur ? ';border-color:var(--accent2)' : '') +
            '"><span class="tipo-item-name" style="flex:0 1 auto;font-weight:' +
            (n === cur ? '700' : '600') +
            '">' +
            escP(n) +
            '</span>' +
            // l admin cambia il settore dalla tendina qui a destra: il badge ripeteva la stessa cosa
            (admin ? '' : repBadge) +
            (hasAuth
              ? '<span style="font-size:var(--fs-sm,.8125rem);color:var(--c-verde,#2c6e49);font-weight:600">Con password</span>'
              : '') +
            (admin
              ? '<span style="flex:1"></span><button class="btn-del-tipo" onclick="apriAccessiExtra(\'' +
                ne +
                '\')">Accessi extra' +
                (Object.keys((window._operatoriAccessiExtra || {})[n] || {}).length
                  ? ' (' + Object.keys((window._operatoriAccessiExtra || {})[n] || {}).length + ')'
                  : '') +
                '</button><select onchange="cambiaRepartoOperatore(\'' +
                ne +
                '\',this.value)" title="Settore dell\'operatore" aria-label="Settore di ' +
                escP(n) +
                '">' +
                opzioniRepartoHtml(rep, true) +
                '</select>'
              : '') +
            (admin && hasAuth
              ? '<button class="btn-del-tipo" onclick="resetPasswordOperatore(\'' + ne + '\')">Nuova password</button>'
              : '') +
            (admin
              ? '<button class="btn-del-tipo pericolo" onclick="rimuoviOperatore(\'' + ne + '\')">Rimuovi</button>'
              : '') +
            '</div>'
          );
        })
        .join('')
    : '<p style="color:var(--muted);font-size:var(--fs-md,.875rem)">Nessun operatore.</p>';
  // Nascondi form creazione se non admin
  const addRow = el.parentElement.querySelector('.add-tipo-row');
  if (addRow) addRow.style.display = admin ? '' : 'none';
  if (admin) _popolaSelectProfiloNuovoOp();
}

// CAMPI RAPPORTO
// Tutti i campi configurati (per il pannello Impostazioni)
function getCampiRapportoTutti() {
  let list = [
    ...CAMPI_RAPPORTO_DEFAULT.filter((c) => !campiNascosti.includes(c.key)).map((c) =>
      campiLabelOverride[c.key] ? { ...c, label: campiLabelOverride[c.key] } : c,
    ),
    ...campiRapportoExtra,
  ];
  if (campiOrdine.length)
    list.sort((a, b) => {
      const ia = campiOrdine.indexOf(a.key),
        ib = campiOrdine.indexOf(b.key);
      return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
    });
  return list;
}
// Campi del rapporto per il SETTORE corrente: ogni campo può essere limitato
// ad alcuni settori (campiReparti); senza limite appare ovunque
function getCampiRapporto() {
  return getCampiRapportoTutti().filter((c) => {
    const rr = campiReparti[c.key];
    return !Array.isArray(rr) || !rr.length || rr.includes(currentReparto);
  });
}
function campoInReparto(key, repKey) {
  const rr = campiReparti[key];
  return !Array.isArray(rr) || !rr.length || rr.includes(repKey);
}
async function toggleCampoReparto(key, repKey, attivo) {
  const tuttiRep = getReparti().map((r) => r.key);
  let rr = Array.isArray(campiReparti[key]) && campiReparti[key].length ? campiReparti[key].slice() : tuttiRep.slice();
  rr = attivo ? [...new Set([...rr, repKey])] : rr.filter((k) => k !== repKey);
  if (!rr.length) {
    toast('Il campo deve restare visibile in almeno un settore');
    renderCampiRapportoUI();
    return;
  }
  // se copre tutti i settori torna al default "ovunque" (robusto ai settori futuri)
  if (tuttiRep.every((k) => rr.includes(k))) delete campiReparti[key];
  else campiReparti[key] = rr;
  if (!(await salvaImp('campi_rapporto_reparti', JSON.stringify(campiReparti)))) return;
  logAzione('Campi rapporto', key + ' → settori: ' + (campiReparti[key] ? campiReparti[key].join(',') : 'tutti'));
  renderCampiRapportoUI();
}
async function saveCampiExtra() {
  return salvaImp('campi_rapporto_extra', JSON.stringify(campiRapportoExtra));
}
async function aggiungiCampoRapporto() {
  const n = document.getElementById('new-campo-nome').value.trim();
  if (!n) {
    toast('Inserisci un nome');
    return;
  }
  const key = 'extra_' + n.toLowerCase().replace(/[^a-z0-9]/g, '_');
  if (getCampiRapportoTutti().find((c) => c.label.toLowerCase() === n.toLowerCase())) {
    toast('Campo già esistente');
    return;
  }
  campiRapportoExtra.push({ key, label: n, type: 'text' });
  if (!(await saveCampiExtra())) return;
  document.getElementById('new-campo-nome').value = '';
  renderCampiRapportoUI();
  toast('Campo aggiunto');
}
async function rimuoviCampoRapporto(key) {
  if (!(await chiediConferma('Rimuovere questo campo?'))) return;
  campiRapportoExtra = campiRapportoExtra.filter((c) => c.key !== key);
  if (!(await saveCampiExtra())) return;
  renderCampiRapportoUI();
  toast('Campo rimosso');
}
async function nascondiCampoDefault(key) {
  const d = CAMPI_RAPPORTO_DEFAULT.find((x) => x.key === key);
  if (
    !(await chiediConferma(
      'Nascondere il campo "' + (d ? d.label : key) + '"? I dati esistenti non verranno eliminati.',
    ))
  )
    return;
  campiNascosti.push(key);
  if (!(await salvaImp('campi_nascosti', JSON.stringify(campiNascosti)))) return;
  renderCampiRapportoUI();
  toast('Campo nascosto');
}
async function ripristinaCampoDefault(key) {
  campiNascosti = campiNascosti.filter((k) => k !== key);
  if (!(await salvaImp('campi_nascosti', JSON.stringify(campiNascosti)))) return;
  renderCampiRapportoUI();
  toast('Campo ripristinato');
}
async function spostaTipo(nome, dir) {
  const tutti = getTuttiTipi().map((t) => t.nome);
  const i = tutti.indexOf(nome);
  if (i === -1) return;
  const ni = i + dir;
  if (ni < 0 || ni >= tutti.length) return;
  [tutti[i], tutti[ni]] = [tutti[ni], tutti[i]];
  tipiOrdine = tutti;
  if (!(await salvaImp('tipi_ordine', JSON.stringify(tipiOrdine)))) return;
  renderTipiUI();
}
async function spostaCampo(key, dir) {
  const campi = getCampiRapportoTutti().map((c) => c.key);
  const i = campi.indexOf(key);
  if (i === -1) return;
  const ni = i + dir;
  if (ni < 0 || ni >= campi.length) return;
  [campi[i], campi[ni]] = [campi[ni], campi[i]];
  campiOrdine = campi;
  if (!(await salvaImp('campi_ordine', JSON.stringify(campiOrdine)))) return;
  renderCampiRapportoUI();
}
function rinominaCampo(key) {
  const campi = getCampiRapportoTutti();
  const c = campi.find((x) => x.key === key);
  if (!c) return;
  const b = document.getElementById('pwd-modal-content');
  b.innerHTML =
    '<h3>Rinomina campo</h3><div class="pwd-field"><label>Nuovo nome</label><input type="text" id="rename-campo-val" value="' +
    escP(c.label) +
    '"></div><div class="pwd-modal-btns"><button class="btn-modal-cancel" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">Annulla</button><button class="btn-modal-ok" onclick="eseguiRinominaCampo(\'' +
    key +
    '\')">Salva</button></div>';
  document.getElementById('pwd-modal').classList.remove('hidden');
  setTimeout(() => {
    const inp = document.getElementById('rename-campo-val');
    inp.focus();
    inp.select();
  }, 100);
}
async function eseguiRinominaCampo(key) {
  const val = document.getElementById('rename-campo-val').value.trim();
  if (!val) {
    toast('Inserisci un nome');
    return;
  }
  const isDefault = CAMPI_RAPPORTO_DEFAULT.find((d) => d.key === key);
  if (isDefault) {
    campiLabelOverride[key] = val;
    if (!(await salvaImp('campi_label_override', JSON.stringify(campiLabelOverride)))) return;
  } else {
    const c = campiRapportoExtra.find((x) => x.key === key);
    if (c) {
      c.label = val;
      if (!(await saveCampiExtra())) return;
    }
  }
  document.getElementById('pwd-modal').classList.add('hidden');
  renderCampiRapportoUI();
  toast('Campo rinominato');
}
function rinominaTipo(nome) {
  const b = document.getElementById('pwd-modal-content');
  b.innerHTML =
    '<h3>Rinomina tipo evento</h3><div class="pwd-field"><label>Nuovo nome</label><input type="text" id="rename-tipo-val" value="' +
    escP(nome) +
    '"></div><div class="pwd-modal-btns"><button class="btn-modal-cancel" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">Annulla</button><button class="btn-modal-ok" onclick="eseguiRinominaTipo(\'' +
    _jsArg(nome) +
    '\')">Salva</button></div>';
  document.getElementById('pwd-modal').classList.remove('hidden');
  setTimeout(() => {
    const inp = document.getElementById('rename-tipo-val');
    inp.focus();
    inp.select();
  }, 100);
}
async function eseguiRinominaTipo(vecchioNome) {
  const nuovoNome = document.getElementById('rename-tipo-val').value.trim();
  if (!nuovoNome) {
    toast('Inserisci un nome');
    return;
  }
  if (nuovoNome === vecchioNome) {
    document.getElementById('pwd-modal').classList.add('hidden');
    return;
  }
  if (getTuttiTipi().find((t) => t.nome.toLowerCase() === nuovoNome.toLowerCase() && t.nome !== vecchioNome)) {
    toast('Nome già esistente');
    return;
  }
  // Trova il nome originale (default) se era già stato rinominato
  const origDefault = Object.entries(tipiRinominati).find(([k, v]) => v === vecchioNome);
  const nomeOriginale = origDefault ? origDefault[0] : vecchioNome;
  const isDefault = TIPI_DEFAULT.find((d) => d.nome === nomeOriginale);
  if (isDefault) {
    tipiRinominati[nomeOriginale] = nuovoNome;
    if (!(await salvaImp('tipi_rinominati', JSON.stringify(tipiRinominati)))) return;
    if (coloriOverride[vecchioNome]) {
      coloriOverride[nomeOriginale] = coloriOverride[vecchioNome];
      if (vecchioNome !== nomeOriginale) delete coloriOverride[vecchioNome];
      if (!(await saveColoriOverride())) return;
    }
    const oi = tipiOrdine.indexOf(vecchioNome);
    if (oi !== -1) {
      tipiOrdine[oi] = nuovoNome;
      if (!(await salvaImp('tipi_ordine', JSON.stringify(tipiOrdine)))) return;
    }
    // Aggiorna registrazioni nel DB e nella cache
    // le registrazioni con il tipo vecchio: se il database non le aggiorna, si dice (prima
    // restavano orfane mentre la pagina mostrava il nome nuovo)
    try {
      await secPatch('registrazioni', 'tipo=eq.' + encodeURIComponent(vecchioNome), { tipo: nuovoNome });
      datiCache.forEach((e) => {
        if (e.tipo === vecchioNome) e.tipo = nuovoNome;
      });
    } catch (e) {
      toastErrore(
        'Le registrazioni con il tipo ' + vecchioNome + ' NON sono state rinominate: ' + ((e && e.message) || e),
        10000,
      );
    }
  } else {
    const tp = tipiPersonalizzati.find((t) => t.nome === vecchioNome);
    if (tp) {
      tp.nome = nuovoNome;
      if (coloriOverride[vecchioNome]) {
        coloriOverride[nuovoNome] = coloriOverride[vecchioNome];
        delete coloriOverride[vecchioNome];
      }
      const oi = tipiOrdine.indexOf(vecchioNome);
      if (oi !== -1) tipiOrdine[oi] = nuovoNome;
      if (!(await saveTipiP())) return;
      if (!(await saveColoriOverride())) return;
      if (tipiOrdine.length && !(await salvaImp('tipi_ordine', JSON.stringify(tipiOrdine)))) return;
      // le registrazioni con il tipo vecchio: se il database non le aggiorna, si dice (prima
      // restavano orfane mentre la pagina mostrava il nome nuovo)
      try {
        await secPatch('registrazioni', 'tipo=eq.' + encodeURIComponent(vecchioNome), { tipo: nuovoNome });
        datiCache.forEach((e) => {
          if (e.tipo === vecchioNome) e.tipo = nuovoNome;
        });
      } catch (e) {
        toastErrore(
          'Le registrazioni con il tipo ' + vecchioNome + ' NON sono state rinominate: ' + ((e && e.message) || e),
          10000,
        );
      }
    }
  }
  if (tipoSelezionato === vecchioNome) tipoSelezionato = nuovoNome;
  document.getElementById('pwd-modal').classList.add('hidden');
  renderTipiUI();
  render();
  updateStats();
  toast('Tipo rinominato');
}
function renderCampiRapportoUI() {
  const el = document.getElementById('rapporto-campi-list');
  if (!el) return;
  const campi = getCampiRapportoTutti();
  const adm = isAdmin();
  const reps = getReparti();
  const settoriHtml = (key) =>
    adm
      ? '<span style="display:inline-flex;gap:8px;margin-left:10px;flex-wrap:wrap">' +
        reps
          .map(
            (r) =>
              '<label style="display:inline-flex;align-items:center;gap:3px;font-size:var(--fs-sm,.8125rem);color:var(--muted);cursor:pointer" title="Il campo appare nel rapporto di questo settore"><input type="checkbox"' +
              (campoInReparto(key, r.key) ? ' checked' : '') +
              ' onchange="toggleCampoReparto(\'' +
              key +
              "','" +
              r.key +
              '\',this.checked)">' +
              escP(r.label) +
              '</label>',
          )
          .join('') +
        '</span>'
      : '';
  let cHtml = campi
    .map((c, idx) => {
      const isDefault = CAMPI_RAPPORTO_DEFAULT.find((d) => d.key === c.key);
      return (
        '<div class="tipo-item"><div class="tipo-color" style="background:' +
        (c.type === 'number' ? '#3498db' : '#2ecc71') +
        '"></div><div class="tipo-item-name">' +
        escP(c.label) +
        (isDefault ? ' <span class="tipo-item-default">(predefinito)</span>' : '') +
        settoriHtml(c.key) +
        '</div>' +
        (adm
          ? '<div style="display:flex;gap:3px;margin-left:auto"><button class="btn-ord" onclick="spostaCampo(\'' +
            c.key +
            '\',-1)"' +
            (idx === 0 ? ' disabled' : '') +
            '>&#9650;</button><button class="btn-ord" onclick="spostaCampo(\'' +
            c.key +
            '\',1)"' +
            (idx === campi.length - 1 ? ' disabled' : '') +
            '>&#9660;</button></div><button class="btn-del-tipo" style="margin-left:6px" onclick="rinominaCampo(\'' +
            c.key +
            '\')">Rinomina</button><button class="btn-del-tipo' +
            // i campi predefiniti non si eliminano: si nascondono (e si rimettono dall elenco
            // "Campi nascosti" qui sotto). "Rimuovi" solo per quelli aggiunti a mano.
            (isDefault ? '" title="Nasconde il campo dal rapporto; i dati restano e si può rimettere"' : ' pericolo"') +
            ' style="margin-left:4px" onclick="' +
            (isDefault ? 'nascondiCampoDefault' : 'rimuoviCampoRapporto') +
            "('" +
            c.key +
            '\')">' +
            (isDefault ? 'Nascondi' : 'Rimuovi') +
            '</button>'
          : '') +
        '</div>'
      );
    })
    .join('');
  if (adm && campiNascosti.length) {
    cHtml +=
      '<div style="margin-top:12px;padding:10px;background:var(--paper2);border-radius:3px"><small style="color:var(--muted);display:block;margin-bottom:6px">Campi nascosti (clicca per rimetterli nel rapporto):</small>' +
      campiNascosti
        .map((k) => {
          const d = CAMPI_RAPPORTO_DEFAULT.find((x) => x.key === k);
          return (
            '<button style="margin:2px 4px;padding:3px 10px;font-size:var(--fs-sm,.8125rem);cursor:pointer;border:1px dashed var(--accent2);color:var(--accent2);background:none;border-radius:2px;font-family:Source Sans 3,sans-serif" onclick="ripristinaCampoDefault(\'' +
            k +
            '\')">+ ' +
            (d ? escP(d.label) : k) +
            '</button>'
          );
        })
        .join('') +
      '</div>';
  }
  el.innerHTML = cHtml;
  const addCampo = el.parentElement.querySelector('.add-tipo-row');
  if (addCampo) addCampo.style.display = adm ? '' : 'none';
}

// TEMA
function getTemaKey() {
  return 'tema_' + (getOperatore() || 'default');
}
function toggleTema() {
  document.body.classList.toggle('dark-theme');
  const isDark = document.body.classList.contains('dark-theme');
  localStorage.setItem(getTemaKey(), isDark ? 'dark' : 'light');
  document.getElementById('btn-tema').innerHTML = isDark
    ? '<i class="icx icx-sole"></i> Tema chiaro'
    : '<i class="icx icx-luna"></i> Tema scuro';
  graficiColoriTema();
}
// GRAFICI: scritte e griglia con i colori del tema attivo (nel tema scuro il
// grigio predefinito di Chart.js non si leggeva). Vale per i grafici nuovi e
// aggiorna quelli gia disegnati.
function graficiColoriTema() {
  if (typeof Chart === 'undefined') return;
  const cs = getComputedStyle(document.body);
  const testo = cs.getPropertyValue('--ink').trim() || '#1a1208';
  const griglia = cs.getPropertyValue('--line').trim() || '#e8dfd0';
  Chart.defaults.color = testo;
  Chart.defaults.borderColor = griglia;
  // il carattere del programma (prima Arial) e numeri interi sugli assi dei conteggi
  Chart.defaults.font.family = "'Source Sans 3', sans-serif";
  if (Chart.defaults.scales && Chart.defaults.scales.linear) Chart.defaults.scales.linear.ticks.precision = 0;
  Object.values(Chart.instances || {}).forEach((ch) => {
    try {
      ch.options.color = testo;
      Object.values(ch.options.scales || {}).forEach((sc) => {
        if (sc.ticks) sc.ticks.color = testo;
        if (sc.title) sc.title.color = testo; // titoli degli assi: prima scuri anche al buio
        if (sc.pointLabels) sc.pointLabels.color = testo;
        if (sc.grid) sc.grid.color = griglia;
      });
      if (ch.options.plugins && ch.options.plugins.legend && ch.options.plugins.legend.labels)
        ch.options.plugins.legend.labels.color = testo;
      ch.update('none');
    } catch (e) {}
  });
}
// DIMENSIONE DEL TESTO PER OPERATORE: dal 90% al 130%. Si applica cambiando la
// base di tutte le misure (--scala-testo). Salvata sul dispositivo, per partire
// subito, e nel database, cosi segue l operatore su ogni PC.
const TESTO_SCALE = [0.9, 1, 1.1, 1.2, 1.3];
function _testoChiave() {
  return 'testo_operatore_' + (getOperatore() || 'default');
}
function applicaDimensioneTesto(v) {
  const n = TESTO_SCALE.includes(Number(v)) ? Number(v) : 1;
  document.documentElement.style.setProperty('--scala-testo', String(n));
  const lbl = document.getElementById('testo-dim-lbl');
  if (lbl) lbl.textContent = Math.round(n * 100) + '%';
  return n;
}
async function cambiaDimensioneTesto(passo) {
  const ora = Number(getComputedStyle(document.documentElement).getPropertyValue('--scala-testo')) || 1;
  const i = Math.max(0, Math.min(TESTO_SCALE.length - 1, TESTO_SCALE.indexOf(ora) + passo));
  const v = applicaDimensioneTesto(TESTO_SCALE[i < 0 ? 1 : i]);
  try {
    localStorage.setItem(_testoChiave(), String(v));
  } catch (e) {}
  // preferenza personale: fuori da Annulla (_setImpRaw), come il tema
  if (getOperatore() && typeof _setImpRaw === 'function') {
    try {
      await _setImpRaw(_testoChiave(), String(v));
    } catch (e) {
      console.warn('Dimensione testo non salvata nel database:', e.message);
    }
  }
}
async function caricaDimensioneTesto() {
  let v = null;
  try {
    v = localStorage.getItem(_testoChiave());
  } catch (e) {}
  applicaDimensioneTesto(v || 1);
  if (!getOperatore()) return;
  try {
    const db = await getImp(_testoChiave());
    if (db && db !== v) {
      applicaDimensioneTesto(db);
      try {
        localStorage.setItem(_testoChiave(), db);
      } catch (e) {}
    }
  } catch (e) {}
}
function applicaTemaOperatore() {
  caricaDimensioneTesto();
  const t = localStorage.getItem(getTemaKey()) || localStorage.getItem('tema') || 'light';
  if (t === 'dark') {
    document.body.classList.add('dark-theme');
    document.getElementById('btn-tema').innerHTML = '<i class="icx icx-sole"></i> Tema chiaro';
  } else {
    document.body.classList.remove('dark-theme');
    document.getElementById('btn-tema').innerHTML = '<i class="icx icx-luna"></i> Tema scuro';
  }
  graficiColoriTema();
}

// NAVIGATION

// ================================================================
// PERSONALIZZAZIONI ADMIN: valori buoni Maison + backup completo
// ================================================================
// TIPI DI BUONO (admin): sigla bloccata, nome, valore, attivo, parole chiave per
// riconoscere un tipo nuovo nel file Maison importato
function renderBuoniTipiUI() {
  const box = document.getElementById('buoni-tipi-box');
  if (!box || typeof BUONI_TIPI === 'undefined') return;
  const inp = (cls, val, w, extra) =>
    '<input class="' +
    cls +
    '" value="' +
    escP(val == null ? '' : String(val)) +
    '" style="width:' +
    w +
    'px;padding:6px 8px;border:1px solid var(--line);border-radius:2px;background:var(--paper);color:var(--ink)"' +
    (extra || '') +
    '>';
  let h =
    '<div style="overflow:auto"><table class="piano-table" style="font-size:var(--fs-md,.875rem);min-width:640px"><thead><tr><th>Sigla</th><th style="text-align:left">Nome</th><th>Valore CHF</th><th>Attivo</th><th title="Acceso: è un buono vero, quando si dà esce dall’inventario (Buono Unico, Buono Lounge...). Spento: una voce con un valore ma senza buono di carta (Maison Unico, Maison Lounge), l’inventario non cambia">Togli dall\'inventario</th><th style="text-align:left" title="Settori in cui il buono compare nei menu (Maison, Inventario). Nessuna spunta = tutti">Settori</th><th style="text-align:left" title="Per i tipi aggiunti: parole che, scritte nel file Maison, indicano questo buono (separate da virgola). La sigla con la quantità (es. 2 XX) si riconosce sempre">Parole nel file importato</th></tr></thead><tbody>';
  BUONI_TIPI.forEach((t) => {
    const base = BUONI_TIPI_BASE.some((b) => b.codice === t.codice);
    h +=
      '<tr data-codice="' +
      escP(t.codice) +
      '"><td style="font-weight:700">' +
      escP(t.codice) +
      '</td><td style="text-align:left">' +
      inp('bt-nome', t.nome, 200) +
      '</td><td>' +
      inp('bt-valore', t.valore, 80, ' type="number" min="0" step="0.5"') +
      '</td><td><input type="checkbox" class="bt-attivo"' +
      (t.attivo !== false ? ' checked' : '') +
      '></td><td><input type="checkbox" class="bt-inventario"' +
      (t.inventario !== false ? ' checked' : '') +
      '></td><td style="text-align:left;white-space:nowrap">' +
      _buoniSettoriMaison()
        .map(
          (r) =>
            '<label style="margin-right:8px;font-size:var(--fs-sm,.8125rem)"><input type="checkbox" class="bt-settore" value="' +
            escP(r.key) +
            '"' +
            (Array.isArray(t.settori) && t.settori.includes(r.key) ? ' checked' : '') +
            '> ' +
            escP(r.label) +
            '</label>',
        )
        .join('') +
      '</td><td style="text-align:left">' +
      (base
        ? '<span style="color:var(--muted);font-size:var(--fs-sm,.8125rem)">riconoscimento integrato</span>'
        : inp('bt-parole', t.parole, 220, ' placeholder="es. brunch, colazione"')) +
      '</td></tr>';
  });
  h += '</tbody></table></div>';
  h +=
    '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end;margin-top:10px"><button class="btn-add-tipo" onclick="salvaBuonoValori()">Salva</button></div>';
  h +=
    '<div class="add-tipo-row sez-form" style="margin-top:12px"><div class="field"><label>Nuova sigla</label><input id="bt-nuovo-cod" maxlength="6" placeholder="es. BR" style="width:90px;text-transform:uppercase"></div><div class="field"><label>Nome</label><input id="bt-nuovo-nome" placeholder="es. Buono Brunch"></div><div class="field"><label>Valore CHF</label><input id="bt-nuovo-val" type="number" min="0" step="0.5" style="width:90px"></div><div class="field"><label>Parole nel file (facoltative)</label><input id="bt-nuovo-parole" placeholder="es. brunch"></div><div class="field"><label><input type="checkbox" id="bt-nuovo-inv" checked> Togli dall\'inventario</label></div><button class="btn-add-tipo" onclick="aggiungiBuonoTipo()">+ Aggiungi</button></div>';
  h +=
    "<p style=\"font-size:var(--fs-sm,.8125rem);color:var(--muted);margin:6px 0 0\">La sigla non si può cambiare dopo l'aggiunta: è scritta nelle registrazioni. Un tipo che non si usa più si disattiva: sparisce dai menu ma resta leggibile nello storico, nelle statistiche e negli export. Con le spunte dei Settori un buono compare solo nei menu di quei settori (nessuna spunta = in tutti). «Togli dall'inventario» acceso: è un buono vero, quando si dà esce dall'inventario e resta uscito anche dopo la cancellazione automatica. Spento (Maison Unico, Maison Lounge): la voce ha un valore, il numero si calcola dall'importo, ma l'inventario non cambia.</p>";
  box.innerHTML = h;
}
// settori con la Maison (buoni): quelli dove l inventario ha la categoria Buoni
function _buoniSettoriMaison() {
  return (typeof getReparti === 'function' ? getReparti() : []).filter((r) => repartoConMaison(r.key));
}
function _buoniLeggiTabella() {
  const out = [];
  document.querySelectorAll('#buoni-tipi-box tr[data-codice]').forEach((tr) => {
    const t = BUONI_TIPI.find((x) => x.codice === tr.dataset.codice) || { codice: tr.dataset.codice };
    const v = parseFloat(String((tr.querySelector('.bt-valore') || {}).value || '').replace(',', '.'));
    out.push({
      codice: t.codice,
      nome: ((tr.querySelector('.bt-nome') || {}).value || '').trim() || t.codice,
      valore: isNaN(v) ? 0 : v,
      attivo: !!(tr.querySelector('.bt-attivo') || {}).checked,
      inventario: !!(tr.querySelector('.bt-inventario') || {}).checked,
      parole: ((tr.querySelector('.bt-parole') || {}).value || t.parole || '').trim(),
      settori: [...tr.querySelectorAll('.bt-settore:checked')].map((x) => x.value),
    });
  });
  return out;
}
async function _buoniSalvaLista(lista, cosa) {
  for (const t of lista)
    if (t.attivo && !(t.valore > 0)) {
      toast('Inserisci un valore valido per ' + t.codice);
      return false;
    }
  const bv = {};
  lista.forEach((t) => (bv[t.codice] = t.valore));
  bv._tipi = lista.map((t) => ({
    codice: t.codice,
    nome: t.nome,
    attivo: t.attivo,
    parole: t.parole || '',
    settori: Array.isArray(t.settori) && t.settori.length ? t.settori : undefined,
    inventario: t.inventario !== false,
  }));
  if (!(await salvaImp('buono_valori', JSON.stringify(bv)))) return false;
  _buoniDaImpostazione(bv);
  logAzione(
    'Tipi di buono Maison',
    (cosa ? cosa + ' · ' : '') +
      lista
        .map(
          (t) =>
            t.codice +
            ' ' +
            t.nome +
            ' ' +
            t.valore +
            (t.inventario === false ? ' (senza inventario)' : '') +
            (t.attivo ? '' : ' (disattivato)'),
        )
        .join(' / '),
  );
  renderBuoniTipiUI();
  if (typeof renderMaisonDashboard === 'function' && document.getElementById('maison-filt-tipo')) {
    try {
      renderMaisonDashboard();
    } catch (e) {}
  }
  return true;
}
async function salvaBuonoValori() {
  if (!isAdmin()) return;
  if (await _buoniSalvaLista(_buoniLeggiTabella())) toast('Tipi di buono salvati');
}
async function aggiungiBuonoTipo() {
  if (!isAdmin()) return;
  const cod = String((document.getElementById('bt-nuovo-cod') || {}).value || '')
    .trim()
    .toUpperCase();
  const nome = String((document.getElementById('bt-nuovo-nome') || {}).value || '').trim();
  const val = parseFloat(String((document.getElementById('bt-nuovo-val') || {}).value || '').replace(',', '.'));
  const parole = String((document.getElementById('bt-nuovo-parole') || {}).value || '').trim();
  const invEl = document.getElementById('bt-nuovo-inv');
  const inventario = invEl ? !!invEl.checked : true;
  if (!/^[A-Z][A-Z0-9]{1,5}$/.test(cod)) {
    toast('Sigla: da 2 a 6 lettere o cifre, inizia con una lettera');
    return;
  }
  if (BUONI_TIPI.some((t) => t.codice === cod)) {
    toast('La sigla ' + cod + ' esiste già');
    return;
  }
  if (!nome) {
    toast('Scrivi il nome del buono');
    return;
  }
  if (!(val > 0)) {
    toast('Inserisci il valore in CHF');
    return;
  }
  const lista = _buoniLeggiTabella();
  lista.push({ codice: cod, nome: nome, valore: val, attivo: true, parole: parole, inventario: inventario });
  if (await _buoniSalvaLista(lista, 'aggiunto ' + cod)) toast('Buono ' + cod + ' aggiunto');
}

// Backup completo di tutti i dati in un file JSON scaricabile (solo admin)
const _TABELLE_BACKUP = [
  'registrazioni',
  'note_fissate',
  'scadenze',
  'collaboratori',
  'moduli',
  'log_attivita',
  'costi_maison',
  'maison_budget',
  'promemoria',
  'consegne_turno',
  'spese_extra',
  'regali_maison',
  'note_clienti',
  'rapporti_giornalieri',
  'impostazioni',
  'inventario',
  'valutazioni',
  'punti_eventi',
  'hr_eventi',
  'chat_groups',
  'chat_group_members',
  'chat_messages',
  'piano',
  'piano_turni',
  'piano_codici',
  'piano_fabbisogni',
  'piano_regole',
  'piano_festivi',
  'piano_timbrature',
  'piano_mappature',
  'piano_vacanze',
  'piano_regole_gruppo',
  'piano_formulari',
  'piano_briefing',
  // tabelle del Piano aggiunte a settembre 2026: senza queste il backup era incompleto
  'piano_ore_mese',
  'piano_festivita',
  'piano_recupero_ore',
  'piano_saldo_iniziale',
  'piano_cgf_riporto',
  'collab_congedi_np',
  'hr_allegati',
  'push_subscriptions',
  'chat_message_letti',
  'chat_message_hidden',
  // note tra colleghi: il canale sicuro restituisce solo quelle visibili a
  // chi esporta; i messaggi chat restano cifrati anche nel backup
  'note_colleghi',
];
// versioni del piano nel backup del browser: ultimi mesi, al massimo tot righe (le piu recenti)
const BACKUP_STORICO_MESI = 3;
const BACKUP_STORICO_MAX = 100000;
// le altre tabelle si leggono intere (il Piano cresce di circa 40.000 righe all anno: con il tetto
// di prima, 100.000 dalle piu vecchie, dopo 2-3 anni i mesi recenti restavano fuori senza dirlo).
// Oltre questo numero il backup lo scrive, a video e nel file
const BACKUP_TABELLA_MAX = 600000;
// tabelle senza lettura generica: intere, solo amministratore (leggi_backup_extra, 20260937_d)
const _TABELLE_BACKUP_EXTRA = [
  'collaboratori_cestino',
  'punti_proposte',
  'modelli_documenti_versioni',
  'procedure_testi',
];
// operatori_auth NON passa dall'app per sicurezza (contiene le password):
// per la migrazione completa c'e' il backup server nel pacchetto IT
async function esportaBackupCompleto() {
  if (!isAdmin()) {
    toast('Solo admin');
    return;
  }
  const st = document.getElementById('backup-status');
  if (st) st.textContent = 'Esportazione in corso...';
  try {
    const dati = {};
    let totale = 0;
    const mancano = {}; // tabella -> perche non e (tutta) nel file: si scrive nel file e a video
    for (const t of _TABELLE_BACKUP) {
      if (st) st.textContent = 'Esportazione in corso: ' + t + '...';
      dati[t] = await secGet(t + '?limit=' + BACKUP_TABELLA_MAX);
      totale += (dati[t] || []).length;
      if ((dati[t] || []).length >= BACKUP_TABELLA_MAX)
        mancano[t] = 'solo le prime ' + BACKUP_TABELLA_MAX + ' righe: serve il backup del server';
    }
    const perche = (e) => 'non esportata: ' + erroreInChiaro((e && e.message) || e);
    // istruzioni del settore: tabella senza lettura generica, si leggono con la loro
    // funzione (l amministratore le riceve tutte; stesse colonne della tabella, cosi
    // import_backup.py le rimette al loro posto)
    try {
      const istr = await _conSessione((t) => _rpcSicura('leggi_istruzioni_settore', { p_token: t }), getOpToken());
      if (Array.isArray(istr)) {
        dati.istruzioni_settore = istr;
        totale += istr.length;
      }
    } catch (e) {
      mancano.istruzioni_settore = perche(e);
    }
    // modelli dei documenti (migrazione 20260915): stessa strada, stesse colonne della tabella
    try {
      const mod = await _conSessione((t) => _rpcSicura('leggi_modelli_documenti', { p_token: t }), getOpToken());
      if (Array.isArray(mod)) {
        dati.modelli_documenti = mod;
        totale += mod.length;
      }
    } catch (e) {
      mancano.modelli_documenti = perche(e);
    }
    // storico delle scelte del piano (migrazione 20260923): stessa strada, stesse colonne
    try {
      const sc = await _conSessione((t) => _rpcSicura('leggi_scelte_storico', { p_token: t }), getOpToken());
      if (Array.isArray(sc)) {
        dati.collab_scelte_storico = sc;
        totale += sc.length;
      }
    } catch (e) {
      mancano.collab_scelte_storico = perche(e);
    }
    // funzione e percentuale da una data (migrazione 20260938_a): stessa strada
    try {
      const im = await _conSessione((t) => _rpcSicura('leggi_impiego_storico', { p_token: t }), getOpToken());
      dati.collab_impiego_storico = (im && im.righe) || [];
      totale += dati.collab_impiego_storico.length;
    } catch (e) {
      mancano.collab_impiego_storico = perche(e);
    }
    // C18 (controllo C): versioni del piano (piano_storico) degli ultimi BACKUP_STORICO_MESI mesi,
    // al massimo BACKUP_STORICO_MAX righe (le piu recenti), e registro delle preparazioni
    // automatiche (senza il lasciapassare), a pagine da 5000. Lo storico cresce di decine di
    // migliaia di righe per ogni mese generato (ogni cella scritta, con prima e dopo; nella copia
    // di prova 2,5 milioni di righe in 3 mesi = 1,5 GB): nel file del browser solo le versioni
    // recenti che servono a "Riporta a prima"; lo storico completo resta nel database e nel
    // backup del server (pacchetto IT).
    const extraDal = new Date();
    extraDal.setMonth(extraDal.getMonth() - BACKUP_STORICO_MESI);
    const extraNote = {};
    extraNote.procedure_originali = 'i PDF originali delle procedure sono solo nel backup del server (i testi ci sono)';
    for (const tab of ['piano_storico', 'piano_auto_esecuzioni'].concat(_TABELLE_BACKUP_EXTRA)) {
      const intera = _TABELLE_BACKUP_EXTRA.includes(tab);
      const tetto = intera ? BACKUP_TABELLA_MAX : BACKUP_STORICO_MAX;
      try {
        const righe = [];
        for (let off = 0; off < tetto; off += 5000) {
          const pag = await _conSessione(
            (t) =>
              _rpcSicura('leggi_backup_extra', {
                p_token: t,
                p_tabella: tab,
                p_dal: intera ? null : extraDal.toISOString(),
                p_limit: 5000,
                p_offset: off,
              }),
            getOpToken(),
          );
          if (!Array.isArray(pag) || !pag.length) break;
          for (const x of pag) righe.push(x);
          if (pag.length < 5000) break;
          if (righe.length >= tetto) {
            extraNote[tab] =
              'solo le ultime ' +
              righe.length +
              ' righe (dal ' +
              String(righe[righe.length - 1].quando || '').substring(0, 10) +
              ')';
            if (intera) mancano[tab] = extraNote[tab];
            break;
          }
        }
        dati[tab] = righe;
        totale += righe.length;
      } catch (e) {
        mancano[tab] = perche(e);
      }
    }
    const backup = {
      app: identita().programma + ' · ' + identita().azienda,
      esportato_il: new Date().toISOString(),
      esportato_da: getOperatore(),
      // piano_storico e piano_auto_esecuzioni dal giorno indicato (non tutta la storia)
      storico_dal: extraDal.toISOString(),
      note:
        Object.keys(extraNote).length || Object.keys(mancano).length
          ? Object.assign({}, extraNote, mancano)
          : undefined,
      tabelle: dati,
    };
    // il file si scrive a pezzi (una tabella alla volta): con un unico JSON.stringify un
    // backup grande superava la lunghezza massima di un testo ("Invalid string length") e
    // l esportazione falliva senza aggiornare "Ultimo backup"
    const testa = Object.assign({}, backup);
    delete testa.tabelle;
    const pezzi = [JSON.stringify(testa).replace(/}$/, '') + (Object.keys(testa).length ? ',' : '') + '"tabelle":{'];
    Object.keys(dati).forEach((t, i) =>
      pezzi.push((i ? ',\n' : '\n') + JSON.stringify(t) + ':' + JSON.stringify(dati[t] || [])),
    );
    pezzi.push('\n}}');
    const blob = new Blob(pezzi, { type: 'application/json' });
    Object.assign(document.createElement('a'), {
      href: URL.createObjectURL(blob),
      download: 'diario_backup_' + oggiLocale() + '.json',
    }).click();
    logAzione('Backup completo esportato', totale + ' record, ' + Object.keys(dati).length + ' tabelle');
    await setImp('backup_ultimo', new Date().toISOString());
    _aggiornaBackupInfo();
    const nMancano = Object.keys(mancano).length;
    if (st)
      st.textContent =
        'Backup scaricato: ' +
        totale +
        ' record da ' +
        Object.keys(dati).length +
        ' tabelle.' +
        (nMancano
          ? ' ATTENZIONE, non è completo. ' +
            Object.keys(mancano)
              .map((t) => t + ': ' + mancano[t])
              .join('; ') +
            '.'
          : '');
    if (nMancano)
      toastErrore(
        'Backup scaricato ma non completo: ' +
          (nMancano === 1 ? '1 tabella manca' : nMancano + ' tabelle mancano') +
          '. Il dettaglio è sotto il pulsante.',
        12000,
      );
    else toast('Backup completo scaricato');
  } catch (e) {
    console.error(e);
    if (st) st.textContent = "Errore durante l'esportazione.";
    toastNonRiuscito('Backup NON scaricato', e);
  }
}

// ---- BACKUP AUTOMATICO: all'accesso admin, se l'ultimo backup e' piu'
// vecchio di N giorni (configurabile, 0 = off) il file si scarica da solo ----
async function _backupAutoCheck() {
  if (!isAdmin()) return;
  try {
    const giorni = parseInt(await getImp('backup_auto_giorni'));
    const nGiorni = isNaN(giorni) ? 7 : giorni; // default: settimanale
    _aggiornaBackupInfo();
    if (!nGiorni) return;
    const ultimo = await getImp('backup_ultimo');
    const etaMs = ultimo ? Date.now() - new Date(ultimo).getTime() : Infinity;
    if (etaMs < nGiorni * 24 * 3600 * 1000) return;
    toast(
      'Backup automatico in corso (ultimo: ' + (ultimo ? new Date(ultimo).toLocaleDateString('it-IT') : 'mai') + ')',
    );
    await esportaBackupCompleto();
  } catch (e) {}
}
async function _aggiornaBackupInfo() {
  try {
    const el = document.getElementById('backup-ultimo-info');
    const inp = document.getElementById('backup-auto-giorni');
    const ultimo = await getImp('backup_ultimo');
    const giorni = parseInt(await getImp('backup_auto_giorni'));
    if (inp && !inp.dataset.init) {
      inp.value = isNaN(giorni) ? 7 : giorni;
      inp.dataset.init = '1';
    }
    if (el)
      el.textContent = ultimo
        ? 'Ultimo backup: ' +
          new Date(ultimo).toLocaleDateString('it-IT') +
          ' ' +
          new Date(ultimo).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
        : 'Nessun backup registrato finora.';
  } catch (e) {}
}
// ===== CONSERVAZIONE DATI (regolamento aziendale / RAP) =====
function renderConservazioneUI() {
  const a = document.getElementById('conservazione-anni');
  const g = document.getElementById('conservazione-grazia');
  const st = document.getElementById('conservazione-stato');
  const anni = typeof conservazioneAnni === 'function' ? conservazioneAnni() : 5;
  const gg = typeof conservazioneGiorniGrazia === 'function' ? conservazioneGiorniGrazia() : 30;
  if (a) a.value = String(anni);
  if (g) g.value = String(gg);
  if (st)
    st.textContent = anni
      ? 'Protezione ATTIVA: le voci più vecchie di ' +
        gg +
        ' giorni e degli ultimi ' +
        anni +
        ' anni non si possono eliminare definitivamente.'
      : 'Protezione DISATTIVATA: tutto è eliminabile definitivamente dal Cestino.';
}
async function salvaConservazioneAnni(v) {
  if (!isAdmin()) return;
  const n = Math.max(0, Math.min(30, parseInt(v) || 0));
  if (
    n < 5 &&
    !(await chiediConferma(
      'Il regolamento chiede almeno 5 anni.\n\nConfermi comunque ' + n + (n === 1 ? ' anno?' : ' anni?'),
    ))
  ) {
    renderConservazioneUI();
    return;
  }
  conservazioneAnniCfg = n;
  if (!(await salvaImp('conservazione_anni', String(n)))) return;
  logAzione('Conservazione dati', n ? 'minimo ' + n + ' anni' : 'protezione disattivata');
  toast(n ? 'Conservazione: ' + n + (n === 1 ? ' anno' : ' anni') : 'Protezione conservazione disattivata');
  renderConservazioneUI();
}
async function salvaConservazioneGrazia(v) {
  if (!isAdmin()) return;
  const n = Math.max(0, Math.min(365, parseInt(v) || 0));
  conservazioneGraziaCfg = n;
  if (!(await salvaImp('conservazione_giorni_grazia', String(n)))) return;
  logAzione('Conservazione dati', 'finestra correzione ' + n + ' giorni');
  toast('Correzione possibile entro ' + n + (n === 1 ? ' giorno' : ' giorni'));
  renderConservazioneUI();
}
async function salvaBackupAutoGiorni(v) {
  if (!isAdmin()) return;
  const n = Math.max(0, Math.min(90, parseInt(v) || 0));
  if (!(await salvaImp('backup_auto_giorni', String(n)))) return;
  logAzione('Backup automatico', n ? 'ogni ' + n + ' giorni' : 'disattivato');
  toast(
    n
      ? n === 1
        ? 'Backup automatico: ogni giorno'
        : 'Backup automatico: ogni ' + n + ' giorni'
      : 'Backup automatico disattivato',
  );
}
// ================================================================
// SETTORI (admin): aggiungi/rinomina/colore/disattiva + pagine per settore
// ================================================================
function renderSettoriUI() {
  const el = document.getElementById('settori-list');
  if (!el || !isAdmin()) return;
  let html = '';
  getRepartiTutti().forEach((r) => {
    const custom = !r.fisso;
    const disattivo = custom && r.attivo === false;
    const nDati =
      collaboratoriCache.filter((c) => c.reparto_dip === r.key).length +
      datiCache.filter((d) => d.reparto_dip === r.key).length;
    html +=
      '<div class="tipo-item" style="flex-direction:column;align-items:stretch;margin-bottom:8px' +
      (disattivo ? ';opacity:.55' : '') +
      '"><div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px">';
    html +=
      '<span class="mini-badge" style="background:' +
      r.colore +
      ';font-size:var(--fs-sm,.8125rem)">' +
      escP(r.label) +
      '</span>';
    if (custom) {
      html += '<input type="text" id="settore-label-' + r.key + '" value="' + escP(r.label) + '" style="width:170px">';
    } else {
      html += '<span style="font-size:var(--fs-sm,.8125rem);color:var(--muted)">settore di base (fisso)</span>';
    }
    html +=
      '<input type="color" id="settore-colore-' +
      r.key +
      '" value="' +
      (r.colore || '#8a7d6b') +
      '" style="width:40px;height:30px;border:1px solid var(--line);border-radius:2px;cursor:pointer;background:var(--paper2)" title="Colore del settore">';
    html +=
      '<label class="settore-doc" title="Nome ufficiale usato nei fogli di cambio turno e nelle stampe (piano, briefing, vacanze, crediti). Vuoto = ' +
      escP(r.label) +
      '">Nome nei documenti <input type="text" id="settore-doc-' +
      r.key +
      '" value="' +
      escP((repartiNomiDocumenti || {})[r.key] || '') +
      '" placeholder="' +
      escP(r.label) +
      '"></label>';
    html += '<button class="btn-del-tipo" onclick="salvaSettore(\'' + r.key + '\')">Salva</button>';
    if (custom) {
      html +=
        '<button class="btn-del-tipo" onclick="toggleAttivoSettore(\'' +
        r.key +
        '\')" style="margin-left:4px">' +
        (disattivo ? 'Riattiva' : 'Disattiva') +
        '</button>';
      if (nDati)
        html +=
          '<span style="font-size:var(--fs-sm,.8125rem);color:var(--muted)" title="Collaboratori e registrazioni di questo settore: disattivarlo non li cancella">' +
          nDati +
          ' dati collegati</span>';
    }
    html += '</div>';
    // MAISON (buoni e sigarette): per i settori aggiunti si sceglie qui (maison:true/false
    // in reparti_config, letto da repartoConMaison); Slots e Tavoli l hanno sempre
    const conMaison = typeof repartoConMaison === 'function' ? repartoConMaison(r.key) : !custom;
    html +=
      '<label class="st-maison" title="' +
      (custom
        ? 'Se spuntata, il settore usa la Maison: buoni, sigarette e i loro movimenti'
        : 'Nei settori di base la Maison è sempre attiva') +
      '"><input type="checkbox"' +
      (conMaison ? ' checked' : '') +
      (custom ? ' onchange="salvaMaisonSettore(\'' + r.key + '\',this.checked)"' : ' disabled') +
      '> <b>Buoni e sigarette (Maison)</b>' +
      (custom ? '' : ' <span>sempre attivi nei settori di base</span>') +
      '</label>';
    // BRIEFING E PAUSE (decisione del titolare 01/11/2026): per i settori aggiunti si sceglie
    // qui (briefing:true/false in reparti_config, letto da repartoConBriefing); senza la spunta
    // il Piano non mostra la scheda Briefing (foglio del giorno e pause). Slots e Tavoli sempre
    const conBrief = typeof repartoConBriefing === 'function' ? repartoConBriefing(r.key) : true;
    html +=
      '<label class="st-maison" title="' +
      (custom
        ? 'Se spuntata, il Piano del settore ha la scheda Briefing: foglio del giorno e pause'
        : 'Nei settori di base il briefing è sempre attivo') +
      '"><input type="checkbox"' +
      (conBrief ? ' checked' : '') +
      (custom ? ' onchange="salvaBriefingSettore(\'' + r.key + '\',this.checked)"' : ' disabled') +
      '> <b>Briefing e pause</b>' +
      (custom ? '' : ' <span>sempre attivi nei settori di base</span>') +
      '</label>';
    // pagine abilitate per questo settore
    html += '<div style="display:flex;flex-wrap:wrap;gap:4px 14px;padding-left:4px">';
    Object.entries(PAGINE_REPARTO).forEach(([pk, plabel]) => {
      html +=
        '<label style="display:flex;align-items:center;gap:4px;font-size:var(--fs-sm,.8125rem);color:var(--muted);cursor:pointer"><input type="checkbox"' +
        (paginaAbilitataReparto(pk, r.key) ? ' checked' : '') +
        ' onchange="salvaPaginaSettore(\'' +
        r.key +
        "','" +
        pk +
        '\',this.checked)"> ' +
        plabel +
        '</label>';
    });
    html += '</div></div>';
  });
  html +=
    '<div class="add-tipo-row sez-form"><div class="field"><label>Nuovo settore</label><input type="text" id="nuovo-settore-nome" placeholder="Es: Bar, Sicurezza, Reception"></div><div class="field" style="flex:0 0 auto;min-width:0"><label>Colore</label><input type="color" id="nuovo-settore-colore" value="#b8860b"></div><button class="btn-add-tipo" onclick="aggiungiSettore()">Aggiungi settore</button></div>';
  el.innerHTML = html;
}
async function _salvaRepartiConfig() {
  if (!(await salvaImp('reparti_config', JSON.stringify(getRepartiCustom())))) return false;
  _salvaCacheReparti();
  if (typeof renderRepartoSwitch === 'function') renderRepartoSwitch();
  if (typeof applicaVisibilita === 'function') applicaVisibilita();
  if (typeof aggiornaMenuMobile === 'function') aggiornaMenuMobile();
  popolaLoginSettore();
  return true;
}
async function aggiungiSettore() {
  const nome = ((document.getElementById('nuovo-settore-nome') || {}).value || '').trim();
  const colore = (document.getElementById('nuovo-settore-colore') || {}).value || '#b8860b';
  if (!nome) {
    toast('Inserisci il nome del settore');
    return;
  }
  const key = settoreChiave(nome);
  if (!key || getRepartiTutti().some((r) => r.key === key)) {
    toast('Settore già esistente o nome non valido');
    return;
  }
  repartiConfig = [...getRepartiCustom(), { key, label: nome, colore, attivo: true }];
  if (!(await _salvaRepartiConfig())) return;
  logAzione('Settore aggiunto', nome);
  renderSettoriUI();
  toast('Settore "' + nome + '" creato');
}
async function salvaSettore(key) {
  const lista = getRepartiCustom();
  const r = lista.find((x) => x.key === key);
  const colore = (document.getElementById('settore-colore-' + key) || {}).value;
  if (r) {
    const label = ((document.getElementById('settore-label-' + key) || {}).value || '').trim();
    if (label) r.label = label;
    if (colore) r.colore = colore;
    repartiConfig = lista;
  } else {
    // settore base: solo colore
    const base = REPARTI_BASE.find((x) => x.key === key);
    if (base && colore && colore !== base.colore) {
      const primaCol = base.colore;
      base.colore = colore;
      // prima il colore di Slots e Tavoli valeva solo fino al ricaricamento
      const colori = {};
      REPARTI_BASE.forEach((x) => (colori[x.key] = x.colore));
      if (!(await salvaImp('reparti_colori_base', JSON.stringify(colori)))) {
        base.colore = primaCol; // non salvato: un secondo Salva deve riprovare
        return;
      }
    }
  }
  if (!(await _salvaRepartiConfig())) return;
  // nome nei documenti (vale anche per i settori di base)
  const nomeDoc = ((document.getElementById('settore-doc-' + key) || {}).value || '').trim();
  const nomi = Object.assign({}, repartiNomiDocumenti || {});
  if (nomeDoc) nomi[key] = nomeDoc;
  else delete nomi[key];
  if (JSON.stringify(nomi) !== JSON.stringify(repartiNomiDocumenti || {})) {
    if (!(await salvaImp('reparti_nomi_documenti', JSON.stringify(nomi)))) return;
    repartiNomiDocumenti = nomi;
  }
  logAzione('Settore modificato', key + (nomeDoc ? ' · nei documenti: ' + nomeDoc : ''));
  renderSettoriUI();
  toast('Settore salvato');
}
async function toggleAttivoSettore(key) {
  const lista = getRepartiCustom();
  const r = lista.find((x) => x.key === key);
  if (!r) return;
  const disattiva = r.attivo !== false;
  if (disattiva && getReparti().length < 2) {
    toastErrore('È l’unico settore attivo: prima aggiungine un altro');
    return;
  }
  if (disattiva) {
    const nDati =
      collaboratoriCache.filter((c) => c.reparto_dip === key).length +
      datiCache.filter((d) => d.reparto_dip === key).length;
    if (
      !(await chiediConferma(
        'Disattivare il settore "' +
          r.label +
          '"?\n\nSparisce dallo switch e dai menu ma NESSUN dato viene toccato' +
          (nDati ? ' (' + nDati + ' record restano al sicuro)' : '') +
          '. Puoi riattivarlo quando vuoi.',
      ))
    )
      return;
  }
  r.attivo = !disattiva ? true : false;
  repartiConfig = lista;
  if (currentReparto === key && disattiva) currentReparto = settorePredefinito();
  if (!(await _salvaRepartiConfig())) return;
  logAzione('Settore ' + (disattiva ? 'disattivato' : 'riattivato'), r.label);
  renderSettoriUI();
  toast('Settore ' + (disattiva ? 'disattivato' : 'riattivato'));
}
// Casella "Buoni e sigarette (Maison)" di un settore aggiunto: scrive maison true/false
// nel settore (reparti_config), la stessa proprieta che repartoConMaison legge
async function salvaMaisonSettore(key, on) {
  await _salvaFlagSettore(key, 'maison', on, 'Settore: Maison', 'buoni e sigarette');
}
async function salvaBriefingSettore(key, on) {
  await _salvaFlagSettore(key, 'briefing', on, 'Settore: briefing', 'briefing e pause');
  if (typeof _pianoTab !== 'undefined' && _pianoTab === 'briefing' && !on && typeof renderPiano === 'function')
    renderPiano();
}
// interruttore di un settore aggiunto (maison, briefing) salvato in reparti_config
async function _salvaFlagSettore(key, campo, on, azione, cosa) {
  if (!isAdmin()) {
    toast('Non hai il permesso');
    renderSettoriUI();
    return;
  }
  const lista = getRepartiCustom().map((x) => Object.assign({}, x));
  const r = lista.find((x) => x.key === key);
  if (!r) return;
  r[campo] = !!on;
  const prima = repartiConfig;
  repartiConfig = lista;
  if (!(await _salvaRepartiConfig())) {
    repartiConfig = prima;
    renderSettoriUI();
    return;
  }
  logAzione(azione, r.label + ' · ' + cosa + ' ' + (on ? 'attivi' : 'non attivi'));
  renderSettoriUI();
  toast(r.label + ': ' + cosa + ' ' + (on ? 'attivi' : 'non attivi'));
}
async function salvaPaginaSettore(repKey, pageKey, abilitata) {
  if (!repartiPagineCfg || typeof repartiPagineCfg !== 'object') repartiPagineCfg = {};
  if (!repartiPagineCfg[repKey]) repartiPagineCfg[repKey] = {};
  if (abilitata) delete repartiPagineCfg[repKey][pageKey];
  else repartiPagineCfg[repKey][pageKey] = false;
  if (!Object.keys(repartiPagineCfg[repKey]).length) delete repartiPagineCfg[repKey];
  if (!(await salvaImp('reparti_pagine', JSON.stringify(repartiPagineCfg)))) return;
  logAzione('Pagine settore', repartoLabel(repKey) + ' · ' + pageKey + ': ' + (abilitata ? 'attiva' : 'disattivata'));
  if (typeof applicaVisibilita === 'function') applicaVisibilita();
  if (typeof aggiornaMenuMobile === 'function') aggiornaMenuMobile();
  toast(
    (abilitata ? 'Attivata' : 'Disattivata') +
      ' "' +
      (PAGINE_REPARTO[pageKey] || pageKey) +
      '" per ' +
      repartoLabel(repKey),
  );
}

// ================================================================
// PREMIO GIUBILEO (admin): scaglioni anni di servizio → importo CHF
// ================================================================
function renderGiubileoUI() {
  const el = document.getElementById('giubileo-list');
  if (!el || !isAdmin()) return;
  const cfg = getGiubileoConfig();
  el.innerHTML = cfg.length
    ? cfg
        .map(
          (g, i) =>
            '<div class="tipo-item"><div class="tipo-item-name">' +
            g.anni +
            ' anni di servizio</div><input type="number" value="' +
            g.importo +
            '" min="0" step="50" onchange="modificaGiubileo(' +
            i +
            ',this.value)" style="width:110px;text-align:center"> <span style="font-size:var(--fs-sm,.8125rem);color:var(--muted)">CHF</span><span style="flex:1"></span><button class="btn-del-tipo pericolo" onclick="rimuoviGiubileo(' +
            i +
            ')">Rimuovi</button></div>',
        )
        .join('')
    : '<p style="color:var(--muted);font-size:var(--fs-md,.875rem)">Nessuno scaglione configurato.</p>';
}
async function _salvaGiubileoConfig(cfg) {
  giubileoConfig = cfg;
  if (!(await salvaImp('giubileo_config', JSON.stringify(cfg)))) return false;
  renderGiubileoUI();
  return true;
}
async function aggiungiGiubileo() {
  const anni = parseInt((document.getElementById('giubileo-anni-input') || {}).value);
  const importo = parseFloat((document.getElementById('giubileo-importo-input') || {}).value);
  if (!(anni > 0) || !(importo >= 0)) {
    toast('Inserisci anni e importo validi');
    return;
  }
  const cfg = getGiubileoConfig();
  if (cfg.some((g) => g.anni === anni)) {
    toast('Scaglione già esistente');
    return;
  }
  cfg.push({ anni, importo });
  if (!(await _salvaGiubileoConfig(cfg.sort((a, b) => a.anni - b.anni)))) return;
  logAzione('Giubileo: scaglione aggiunto', anni + ' anni = ' + fmtCHF(importo) + ' CHF');
  toast('Scaglione ' + anni + ' anni aggiunto');
}
async function modificaGiubileo(idx, val) {
  const cfg = getGiubileoConfig();
  const n = parseFloat(val);
  if (!cfg[idx] || !(n >= 0)) return;
  cfg[idx].importo = n;
  if (!(await _salvaGiubileoConfig(cfg))) return;
  logAzione('Giubileo: importo modificato', cfg[idx].anni + ' anni = ' + fmtCHF(n) + ' CHF');
  toast('Importo aggiornato');
}
async function rimuoviGiubileo(idx) {
  const cfg = getGiubileoConfig();
  if (!cfg[idx]) return;
  if (!(await chiediConferma('Rimuovere lo scaglione ' + cfg[idx].anni + ' anni?'))) return;
  const rimosso = cfg.splice(idx, 1)[0];
  if (!(await _salvaGiubileoConfig(cfg))) return;
  logAzione('Giubileo: scaglione rimosso', rimosso.anni + ' anni');
}

async function salvaGiubileoPreavviso(val) {
  const g = parseInt(val) || 0;
  giubileoPreavviso = g;
  if (!(await salvaImp('giubileo_preavviso', String(g)))) return;
  logAzione('Giubileo: preavviso notifica', g ? g + ' giorni' : 'disattivato');
  toast(g ? 'Notifica giubileo: ' + g + ' giorni prima' : 'Notifica giubileo disattivata');
}

// ================================================================
// SEZIONI RICHIUDIBILI: le sezioni di Impostazioni (e la config admin
// di Formazione) si aprono/chiudono cliccando sul titolo; lo stato
// viene ricordato per dispositivo. Default: tutte chiuse (pagina pulita).
// ================================================================
function initSezioniRichiudibili(rootId) {
  const root = document.getElementById(rootId);
  if (!root) return;
  let aperte = {};
  try {
    aperte = JSON.parse(localStorage.getItem('_sezioni_aperte') || '{}');
  } catch (e) {}
  // da OPERATORE le sezioni solo-admin non compaiono (sono inutilizzabili);
  // restano Gestione Collaboratori (si regola coi suoi permessi) e Sicurezza
  // (impronta del dispositivo, personale), e il Cestino (chi cestina deve poter ripristinare,
  // decisione del titolare 11/10)
  if (rootId === 'page-impostazioni' && !isAdmin()) {
    // il titolo sta dentro l intestazione della sezione (.sez-head): prima si cercava solo
    // un h4 figlio diretto e con un nome vecchio, cosi non si nascondeva nessuna sezione
    const perOperatori = ['gestione collaboratori', 'collaboratori', 'sicurezza', 'cestino'];
    root.querySelectorAll('.settings-section').forEach((sec) => {
      const h = sec.querySelector('h4');
      if (!h) return;
      const titolo = (h.childNodes[0].textContent || '').trim().toLowerCase();
      if (!perOperatori.includes(titolo)) sec.style.display = 'none';
    });
  }
  // indice rapido in cima: un chip per ogni sezione VISIBILE, clic = apre e scorre lì
  {
    const vecchio = document.getElementById(rootId + '-indice');
    if (vecchio) vecchio.remove();
    const sezioni = [...root.querySelectorAll('.settings-section')].filter(
      (s) => s.querySelector(':scope > h4') && s.style.display !== 'none',
    );
    if (sezioni.length > 5) {
      const nav = document.createElement('div');
      nav.id = rootId + '-indice';
      nav.className = 'settings-indice';
      sezioni.forEach((sec) => {
        const titolo = (sec.querySelector(':scope > h4').childNodes[0].textContent || '').trim();
        if (!titolo) return;
        const chip = document.createElement('span');
        chip.className = 'settings-indice-chip';
        chip.textContent = titolo;
        chip.onclick = () => {
          sec.classList.remove('sec-collapsed');
          sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
        };
        nav.appendChild(chip);
      });
      root.insertBefore(nav, root.firstElementChild);
    }
  }
  root.querySelectorAll('.settings-section').forEach((sec, i) => {
    const h = sec.querySelector(':scope > h4');
    if (!h || sec.hasAttribute('data-maison')) return; // scheda della Maison: sempre aperta
    const key = rootId + ':' + (sec.id || 'sec_' + i);
    if (!h.querySelector('.sec-chev')) h.insertAdjacentHTML('beforeend', '<span class="sec-chev">&#9660;</span>');
    sec.classList.toggle('sec-collapsed', !aperte[key]);
    _titoloRichiudibile(h, sec, 'sec-collapsed');
    if (h.dataset.accInit) return;
    h.dataset.accInit = '1';
    h.addEventListener('click', (e) => {
      if (e.target.closest('button, input, select, a, label')) return;
      sec.classList.toggle('sec-collapsed');
      aperte[key] = !sec.classList.contains('sec-collapsed');
      try {
        localStorage.setItem('_sezioni_aperte', JSON.stringify(aperte));
      } catch (err) {}
    });
  });
}

// titolo di un riquadro che si apre e si chiude: anche da tastiera (Tab, poi Invio o Spazio)
// e con lo stato detto a chi usa un lettore dello schermo. Prima funzionava solo il mouse.
function _titoloRichiudibile(h, riquadro, classeChiuso) {
  if (h.getAttribute('role') !== 'button') {
    h.setAttribute('role', 'button');
    h.tabIndex = 0;
    h.addEventListener('keydown', (e) => {
      if (e.target !== h || (e.key !== 'Enter' && e.key !== ' ')) return;
      e.preventDefault();
      h.click();
    });
    new MutationObserver(() => _titoloRichiudibileStato(h, riquadro, classeChiuso)).observe(riquadro, {
      attributes: true,
      attributeFilter: ['class'],
    });
  }
  _titoloRichiudibileStato(h, riquadro, classeChiuso);
}
function _titoloRichiudibileStato(h, riquadro, classeChiuso) {
  const v = riquadro.classList.contains(classeChiuso) ? 'false' : 'true';
  if (h.getAttribute('aria-expanded') !== v) h.setAttribute('aria-expanded', v);
}

// Card richiudibili (es. pagina Formazione): titolo cliccabile, stato ricordato.
// aperteDefault = elenco di prefissi dei titoli aperti al primo utilizzo, oppure 'prima':
// aperto il primo riquadro (una scheda di soli titoli chiusi sembrava vuota).
function initCardRichiudibili(rootId, aperteDefault) {
  const root = document.getElementById(rootId);
  if (!root) return;
  let stato = {};
  try {
    stato = JSON.parse(localStorage.getItem('_sezioni_aperte') || '{}');
  } catch (e) {}
  let prima = true;
  root.querySelectorAll('.main-card').forEach((card) => {
    const h = card.querySelector(':scope > .card-header');
    if (!h) return;
    const ePrima = prima;
    prima = false;
    const titolo = (h.textContent || '').trim();
    const key = rootId + ':card:' + titolo.substring(0, 30);
    if (!h.querySelector('.sec-chev')) h.insertAdjacentHTML('beforeend', '<span class="sec-chev">&#9660;</span>');
    const aperta =
      key in stato
        ? stato[key]
        : aperteDefault === 'prima'
          ? ePrima
          : (aperteDefault || []).some((p) => titolo.toLowerCase().startsWith(p.toLowerCase()));
    card.classList.toggle('card-collapsed', !aperta);
    _titoloRichiudibile(h, card, 'card-collapsed');
    if (h.dataset.accInit) return;
    h.dataset.accInit = '1';
    h.addEventListener('click', (e) => {
      if (e.target.closest('button, input, select, a, label')) return;
      card.classList.toggle('card-collapsed');
      try {
        stato = JSON.parse(localStorage.getItem('_sezioni_aperte') || '{}');
      } catch (err) {}
      stato[key] = !card.classList.contains('card-collapsed');
      try {
        localStorage.setItem('_sezioni_aperte', JSON.stringify(stato));
      } catch (err) {}
    });
  });
}

// ===== INDICE DELLE IMPOSTAZIONI =====
// Elenco a sinistra con la ricerca e UNA SEZIONE ALLA VOLTA a destra (v484; prima schede in alto
// che scorrendo sparivano, e fino a 9 schermate di sezioni una sotto l altra). Al telefono l elenco
// e un menu a tendina. Si costruisce dai titoli delle sezioni VISIBILI: per aggiungerne una basta
// data-gruppo nella pagina. L ultima sezione aperta si ricorda.
const SETTINGS_GRUPPI = [
  'Persone',
  'Accessi',
  'Registrazioni',
  'Documenti',
  'Maison',
  'Programma',
  'Dati e sistema',
  'Altro',
];
// le impostazioni del Piano restano nel Piano: qui solo i collegamenti
const SETTINGS_PIANO = [
  ['turni', 'Turni', 'sigle orari durata colore codici speciali supplemento notturno'],
  ['regole', 'Regole del piano', 'riposo domeniche ore jolly regole di gruppo limiti chi puo fare cosa'],
  ['festivi', 'Festivi e orari di chiusura', 'festivita vigilia cgf chiusura'],
  [
    'impostazioni',
    'Preferenze collaboratori',
    'turni bloccati consentiti vietati giorni di lavoro garantiti solo diurni notturni affiancato',
    'pimp-preferenze',
  ],
  [
    'impostazioni',
    'Funzioni e turni per funzione',
    'ruoli supervisor croupier principale preferito competenze aree',
    'pimp-funzioni',
  ],
  [
    'impostazioni',
    'Ore, generazione automatica, esporta',
    'ore settimanali cambi weekend generazione automatica importa esporta modelli organico motore',
    'pimp-ore',
  ],
];
// UN MOTORE, DUE PAGINE (25/12/2026): Impostazioni generali e Piano › Impostazioni. Le due pagine
// stanno insieme nel documento: ognuna ha il suo elenco, la sua ricerca e la sua sezione ricordata
const IMP_GENERALI = {
  page: 'page-impostazioni',
  nav: 'settings-indice',
  mem: 'settings_sezione',
  cerca: 'imp-cerca',
  gruppi: SETTINGS_GRUPPI,
};
const IMP_PIANO = {
  page: 'piano-config',
  nav: 'piano-imp-indice',
  mem: 'piano_imp_sezione',
  cerca: 'piano-imp-cerca',
  gruppi: ['Persone', 'Funzioni e aree', 'Ore e calendario', 'Preparazione del mese', 'Analisi e file'],
};
// pagina a cui appartiene una sezione
function _impDi(id) {
  const el = document.getElementById(id);
  return el && el.closest('#' + IMP_PIANO.page) ? IMP_PIANO : IMP_GENERALI;
}
// ricerca senza accenti ne maiuscole: "visibilita" trova Visibilità
function cercaNorma(t) {
  return String(t == null ? '' : t)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}
function _settingsGruppiVisibili(k) {
  const page = document.getElementById((k || IMP_GENERALI).page);
  const perGruppo = {};
  if (!page) return perGruppo;
  page.querySelectorAll('.settings-section').forEach((sec, i) => {
    if (sec.style.display === 'none') return;
    const h4 = sec.querySelector('h4');
    if (!h4) return;
    if (!sec.id) sec.id = 'settings-sez-' + i;
    const g = sec.getAttribute('data-gruppo') || 'Altro';
    (perGruppo[g] = perGruppo[g] || []).push({ id: sec.id, titolo: h4.textContent.trim(), el: sec });
  });
  return perGruppo;
}
// parole con cui si puo cercare una sezione: titolo, descrizione e i sinonimi di Cerca ovunque
function _settingsParole(v) {
  const sin = (typeof RG_FUNZIONI !== 'undefined' ? RG_FUNZIONI : [])
    .filter(
      (f) =>
        f[2] &&
        ((f[2].sez && v.titolo.toLowerCase().startsWith(f[2].sez.toLowerCase())) || (f[2].pimp && f[2].pimp === v.id)),
    )
    .map((f) => f[0] + ' ' + f[1])
    .join(' ');
  const testi = [...v.el.querySelectorAll('.sez-desc, .sez-come p, .sez-sottotitolo')].map((x) => x.textContent);
  return cercaNorma(v.titolo + ' ' + sin + ' ' + (v.el.dataset.parole || '') + ' ' + testi.join(' '));
}
function _settingsAggiornaIndice(k) {
  k = k === IMP_PIANO ? IMP_PIANO : IMP_GENERALI;
  const nav = document.getElementById(k.nav);
  const page = document.getElementById(k.page);
  if (!nav || !page) return;
  const perGruppo = _settingsGruppiVisibili(k);
  const gruppi = k.gruppi.filter((g) => perGruppo[g] && perGruppo[g].length);
  if (!gruppi.length) {
    nav.innerHTML = '';
    return;
  }
  const tutte = gruppi.map((g) => perGruppo[g]).flat();
  // una sola voce: niente elenco, la sezione a tutta larghezza
  page.classList.toggle('imp-una', tutte.length === 1);
  // il testo cercato resta anche se la pagina e stata ridisegnata (Piano)
  const cerca = (document.getElementById(k.cerca) || {}).value || k.testo || '';
  const piano =
    k === IMP_GENERALI
      ? SETTINGS_PIANO.filter(
          ([t, , , sez]) =>
            typeof pianoTabVisibile === 'function' &&
            isVis('piano') &&
            pianoTabVisibile(t) &&
            (!sez || sez === 'pimp-preferenze' || isAdmin()),
        )
      : [];
  const arg = k === IMP_PIANO ? ',IMP_PIANO' : '';
  let h =
    '<input type="search" id="' +
    k.cerca +
    '" class="imp-cerca"' +
    (tutte.length < 3 ? ' hidden' : '') +
    ' placeholder="Cerca un’impostazione..." aria-label="Cerca un’impostazione" autocomplete="off" oninput="_settingsCerca(this.value' +
    arg +
    ')" onkeydown="if(event.key===\'Enter\')_settingsCercaApri(' +
    arg.substring(1) +
    ')">' +
    '<select class="imp-scegli" aria-label="Sezione delle impostazioni" onchange="_settingsMostra(this.value)">' +
    gruppi
      .map(
        (g) =>
          '<optgroup label="' +
          escP(g) +
          '">' +
          perGruppo[g].map((v) => '<option value="' + v.id + '">' + escP(v.titolo) + '</option>').join('') +
          '</optgroup>',
      )
      .join('') +
    (piano.length
      ? '<optgroup label="Piano di lavoro">' +
        piano
          .map(
            ([t, nome, , sez]) => '<option value="piano:' + t + ':' + (sez || '') + '">' + escP(nome) + ' ›</option>',
          )
          .join('') +
        '</optgroup>'
      : '') +
    '</select><div class="imp-elenco">';
  gruppi.forEach((g) => {
    h += '<div class="imp-gruppo"><div class="imp-gruppo-tit">' + escP(g) + '</div>';
    perGruppo[g].forEach((v) => {
      h +=
        '<button type="button" class="imp-voce" data-sez="' +
        v.id +
        '" data-parole="' +
        escP(_settingsParole(v)) +
        '" onclick="_settingsMostra(\'' +
        v.id +
        '\')">' +
        escP(v.titolo) +
        '</button>';
    });
    h += '</div>';
  });
  if (piano.length)
    h +=
      '<div class="imp-gruppo"><div class="imp-gruppo-tit">Piano di lavoro</div>' +
      piano
        .map(
          ([t, nome, parole, sez]) =>
            '<button type="button" class="imp-voce imp-voce-piano" title="Si apre nella pagina Piano" data-parole="' +
            escP(cercaNorma(nome + ' piano ' + parole)) +
            '" onclick="_settingsVaiPiano(\'' +
            t +
            "','" +
            (sez || '') +
            '\')">' +
            escP(nome) +
            '</button>',
        )
        .join('') +
      '</div>';
  h += '<p class="imp-nessuna" hidden>Nessuna impostazione trovata</p></div>';
  nav.innerHTML = h;
  if (cerca) {
    document.getElementById(k.cerca).value = cerca;
    _settingsCerca(cerca, k);
  }
  _settingsOsserva(k, page);
  const ricordata = localStorage.getItem(k.mem);
  // la sezione ricordata non c e (ancora): si apre la prima, ma la scelta resta quella
  const giusta = tutte.find((v) => v.id === ricordata);
  _settingsApri((giusta || tutte[0]).id, !giusta);
}
// UNA SEZIONE CHE COMPARE DOPO (ricaricando la pagina Gestione collaboratori arrivava quando
// l elenco era gia scritto e spariva fino a rientrare in Impostazioni, titolare 25/12/2026):
// quando una sezione si mostra o si nasconde l elenco si rifa
function _settingsOsserva(k, page) {
  const foto = () => [...page.querySelectorAll('.settings-section')].map((s) => +(s.style.display !== 'none')).join('');
  k.foto = foto();
  if (k !== IMP_GENERALI || k.osserva || typeof MutationObserver !== 'function') return;
  k.osserva = new MutationObserver(() => {
    if (foto() !== k.foto) _settingsAggiornaIndice(k);
  });
  k.osserva.observe(page, { subtree: true, attributes: true, attributeFilter: ['style'] });
}
// Invio nella ricerca: si apre la prima trovata
function _settingsCercaApri(k) {
  const b = [...document.querySelectorAll('#' + (k || IMP_GENERALI).nav + ' .imp-voce')].find((x) => !x.hidden);
  if (b) b.click();
}
function _settingsCerca(testo, k) {
  k = k || IMP_GENERALI;
  k.testo = testo;
  const parole = cercaNorma(testo).split(/\s+/).filter(Boolean);
  let n = 0;
  document.querySelectorAll('#' + k.nav + ' .imp-gruppo').forEach((g) => {
    let qui = 0;
    g.querySelectorAll('.imp-voce').forEach((b) => {
      const ok = parole.every((p) => b.dataset.parole.includes(p));
      b.hidden = !ok;
      if (ok) qui++;
    });
    g.hidden = !qui;
    n += qui;
  });
  const vuoto = document.querySelector('#' + k.nav + ' .imp-nessuna');
  if (vuoto) vuoto.hidden = n > 0;
}
// mostra la sezione senza spostare la pagina
function _settingsApri(id, provvisoria) {
  const k = _impDi(id);
  const page = document.getElementById(k.page);
  const el = document.getElementById(id);
  if (!page || !el) return false;
  page.querySelectorAll('.settings-section').forEach((sec) => {
    if (sec === el) sec.removeAttribute('data-fuori-gruppo');
    else sec.setAttribute('data-fuori-gruppo', '1');
  });
  document.querySelectorAll('#' + k.nav + ' .imp-voce').forEach((b) => {
    const on = b.dataset.sez === id;
    b.classList.toggle('attiva', on);
    if (on) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  const sel = document.querySelector('#' + k.nav + ' .imp-scegli');
  if (sel) sel.value = id;
  if (!provvisoria) localStorage.setItem(k.mem, id);
  return true;
}
// scelta dall elenco: la sezione comincia sempre in alto
function _settingsMostra(id) {
  if (String(id).startsWith('piano:')) return _settingsVaiPiano(...String(id).split(':').slice(1)); // telefono
  // scelta a mano: un evidenziato di prima non deve riaprire la sua sezione
  if (typeof navTogliEvidenza === 'function') navTogliEvidenza();
  if (!_settingsApri(id)) return;
  const page = document.getElementById(_impDi(id).page);
  const y = page.getBoundingClientRect().top + window.scrollY - 60;
  if (window.scrollY > y) window.scrollTo({ top: Math.max(0, y) });
}
function _settingsVaiPiano(scheda, sezione) {
  if (sezione) localStorage.setItem(IMP_PIANO.mem, sezione);
  switchPage('piano');
  pianoCambiaTab(scheda);
}
function _settingsVai(id) {
  const el = document.getElementById(id);
  if (!el) return;
  _settingsMostra(id);
  el.classList.remove('settings-evidenzia');
  void el.offsetWidth;
  el.classList.add('settings-evidenzia');
  setTimeout(() => el.classList.remove('settings-evidenzia'), 1600);
}

// ===== SCHEDA PERMESSI STAMPABILE =====
// Lo stato REALE dei permessi (non la matrice dei profili): per ogni
// operatore, cosa vede e cosa puo fare, con profilo, settori e accessi
// extra. Si apre in una finestra pronta per la stampa o il PDF.
// operatori della scheda dei permessi (stampa e scheda da compilare)
function _schedaPermessiOperatori() {
  return [
    ...new Set(
      (typeof operatoriSalvati !== 'undefined' ? operatoriSalvati : []).concat(
        (typeof operatoriAuthCache !== 'undefined' ? operatoriAuthCache : []).map((o) => o.nome),
      ),
    ),
  ]
    .filter(Boolean)
    .sort();
}
// SCHEDA DA COMPILARE: file HTML gia spuntato con i permessi di adesso (caselle Si/no
// modificabili, note, firme, Salva copia compilata), dal modello unico js/scheda-permessi.js
// settore di ogni operatore come lo legge chi controlla: "Tutti i settori" (che comprende anche
// Valet e Cleaning), non la chiave interna "entrambi" (C23)
function _schedaPermessiSettori() {
  const rep = typeof operatoriRepartoMap !== 'undefined' && operatoriRepartoMap ? operatoriRepartoMap : {};
  const out = {};
  Object.keys(rep).forEach((o) => (out[o] = rep[o] ? repartoLabel(rep[o]) : ''));
  return out;
}
function scaricaSchedaPermessiCompilabile() {
  if (!isAdmin()) {
    toast("Riservato all'amministratore");
    return;
  }
  const nomiProf = Object.assign({}, PROFILI);
  Object.keys(_profiliCustom()).forEach((id) => (nomiProf[id] = _profiliCustom()[id].nome + ' (personalizzato)'));
  const ops = _schedaPermessiOperatori();
  const oggi = new Date()
    .toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' })
    .replace(/\//g, '.');
  const pagina = SchedaPermessi.html({
    ops: ops,
    nomiProfili: nomiProf,
    profili: typeof profiliOperatori !== 'undefined' && profiliOperatori ? profiliOperatori : {},
    settori: _schedaPermessiSettori(),
    extra: window._operatoriAccessiExtra || {},
    vis: visibilitaConfig,
    voci: VIS_ITEMS,
    ereditati: PIANO_AUTO_EREDITATI,
    oggi: oggi,
    programma: identita().programma,
  });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([pagina], { type: 'text/html;charset=utf-8' }));
  a.download = 'SCHEDA_PERMESSI_' + oggi.split('.').reverse().join('-') + '.html';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  logAzione('Scheda permessi scaricata', ops.length + ' operatori');
  toast('Scheda scaricata: aprila, controlla le caselle e usa Salva copia compilata');
}
function stampaSchedaPermessi() {
  if (!isAdmin()) {
    toast("Riservato all'amministratore");
    return;
  }
  const ops = _schedaPermessiOperatori();
  const prof = typeof profiliOperatori !== 'undefined' && profiliOperatori ? profiliOperatori : {};
  const rep = typeof operatoriRepartoMap !== 'undefined' && operatoriRepartoMap ? operatoriRepartoMap : {};
  const extra = window._operatoriAccessiExtra || {};
  const nomiProf = Object.assign({}, typeof PROFILI !== 'undefined' ? PROFILI : {});
  Object.keys(_profiliCustom()).forEach((id) => (nomiProf[id] = _profiliCustom()[id].nome));
  // stesse regole del programma e della scheda da compilare (js/scheda-permessi.js)
  const _vDi = (key) => SchedaPermessi.valore(visibilitaConfig, key, VIS_ITEMS, PIANO_AUTO_EREDITATI);
  const concesso = (key, op) => SchedaPermessi.concesso(visibilitaConfig, key, op, VIS_ITEMS, PIANO_AUTO_EREDITATI);
  const impostazione = (key) => {
    const v = _vDi(key);
    return v === 'tutti'
      ? 'tutti'
      : v === 'admin'
        ? 'solo amministratore'
        : v === 'nascosto'
          ? 'nascosta'
          : 'selezionati';
  };
  const gruppi = [
    ['Pagine', VIS_ITEMS.pagine],
    ['Funzioni', VIS_ITEMS.funzioni],
    ['Permessi', VIS_ITEMS.permessi],
    ['Piano: schede visibili', VIS_ITEMS.piano_schede],
    ['Piano: schede modificabili', VIS_ITEMS.piano_modifica],
  ];
  const oggi = new Date().toLocaleDateString('it-IT');
  let h =
    '<!DOCTYPE html><html lang="it"><head><meta charset="utf-8"><title>Scheda permessi</title><style>body{font-family:Georgia,serif;color:#1c1a17;margin:24px;font-size:13px}h1{font-size:var(--fs-xl,1.25rem);margin:0 0 4px}h2{font-size:var(--fs-lg,1.0625rem);margin:22px 0 6px;letter-spacing:.06em;text-transform:uppercase;border-bottom:1px solid #000;padding-bottom:4px}table{border-collapse:collapse;width:100%;font-size:11.5px}th,td{border:1px solid #999;padding:3px 6px;text-align:center}th{background:#eee}td.l{text-align:left}tr.g td{background:#f3efe6;text-align:left;font-weight:700}.si{background:#e3f0e8;font-weight:700}.no{color:#999}p{margin:4px 0;color:#444}.nb{margin:12px 0}@media print{.nb{display:none}body{margin:10mm}table{font-size:10px}}@page{size:A4 landscape;margin:9mm}@media print{html,body{width:auto!important;margin:0!important}table{width:100%!important;table-layout:fixed;font-size:9px!important}td,th{overflow-wrap:anywhere;word-break:break-word;padding:2px 3px!important}thead{display:table-header-group}tr{break-inside:avoid}h2{break-after:avoid}}</style></head><body>' +
    '<h1>' +
    escP(identita().programma) +
    ' · scheda dei permessi attuali</h1><p>Stato delle Impostazioni al ' +
    oggi +
    '. Sì = può (vedere la pagina o la scheda, oppure eseguire la funzione); vuoto = no. L\'amministratore può tutto ed è escluso dalla tabella.</p><div class="nb"><button onclick="window.print()">Stampa / PDF</button></div>';
  h +=
    '<h2>Operatori, profilo e settori</h2><table><tr><th>Operatore</th><th>Profilo</th><th>Settori</th><th>Accessi extra</th></tr>';
  ops.forEach((o) => {
    const ex = extra[o] && typeof extra[o] === 'object' ? extra[o] : {};
    const ext = Object.keys(ex)
      .map((k) => k + ': ' + (ex[k] && ex[k].modifica ? 'modifica' : 'sola lettura'))
      .join(', ');
    h +=
      '<tr><td class="l"><b>' +
      escP(o) +
      '</b></td><td>' +
      escP(nomiProf[prof[o]] || 'nessuno') +
      '</td><td>' +
      escP(rep[o] ? repartoLabel(rep[o]) : '?') +
      '</td><td class="l">' +
      (escP(ext) || '-') +
      '</td></tr>';
  });
  h +=
    '</table><h2>Cosa può vedere e fare ognuno</h2><table><tr><th style="text-align:left">Voce</th><th>Impostazione</th>' +
    ops.map((o) => '<th>' + escP(o) + '</th>').join('') +
    '</tr>';
  gruppi.forEach(([gt, voci]) => {
    h += '<tr class="g"><td colspan="' + (ops.length + 2) + '">' + escP(gt) + '</td></tr>';
    Object.keys(voci).forEach((k) => {
      h +=
        '<tr><td class="l">' +
        escP(voci[k]) +
        '</td><td style="font-size:10px;color:#555">' +
        escP(impostazione(k)) +
        '</td>' +
        ops.map((o) => (concesso(k, o) ? '<td class="si">Sì</td>' : '<td class="no"></td>')).join('') +
        '</tr>';
    });
  });
  h += '</table></body></html>';
  const w = window.open('', '_blank');
  if (!w) {
    toastErrore('Il browser ha bloccato la finestra: consenti le finestre a comparsa per questo sito');
    return;
  }
  w.document.write(h);
  w.document.close();
  logAzione('Scheda permessi stampata', ops.length + ' operatori');
}

// ================================================================
// GESTIONE COLLABORATORI · elenco in sola lettura + scheda con Salva (ondata 3)
// Prima ogni riga aveva una decina di menu che salvavano al primo clic: un clic
// sbagliato cambiava un dato. Ora l elenco si legge soltanto; un clic apre la scheda
// della persona, si cambia quello che serve e si conferma con Salva (Annulla = niente).
// I salvataggi passano dalle STESSE funzioni di prima (cambiaImpiegoCollaboratore,
// cambiaCategoriaCollaboratore, cambiaFunzioneCollaboratore, ... in moduli.js), con
// gli stessi controlli dei permessi, registro attivita e storico HR.
// ================================================================
// sigle delle funzioni piu comuni scritte per esteso (le altre restano come sono)
const _GC_FUNZIONI_NOMI = {
  RESP: 'Responsabile',
  SUP: 'Supervisore',
  BO: 'Back Office',
  CR: 'Croupier',
  ISP: 'Ispettore',
};
function _gcFunzioneTesto(f) {
  const s = String(f || '').toUpperCase();
  // nome scritto in Piano › Impostazioni › Funzioni del settore, poi i nomi noti
  const nome = (typeof funzioneNomeEsteso === 'function' && funzioneNomeEsteso(s)) || _GC_FUNZIONI_NOMI[s];
  return s && nome ? s + ' · ' + nome : s;
}
// settore della scala dei livelli: quello della persona; "Tutti i settori" o vuoto = quello aperto
function _gcRepLivello(c) {
  const r = c && c.reparto_dip;
  return r && r !== 'entrambi' && getCompetenzeConfigAll()[r] ? r : currentReparto;
}
function _gcSettoreTesto(rep) {
  return rep === 'entrambi' ? 'Tutti i settori' : repartoLabel(rep || 'slots');
}
// percentuale scritta com e salvata (0,875 = 87,5%): prima si arrotondava a 88% e ogni
// Salva riscriveva 0,88 con un evento nello Storico HR
function _gcPercValTesto(v) {
  return String(Math.round((parseFloat(v) || 1) * 1000) / 10).replace('.', ',') + '%';
}
function _gcPercTesto(c) {
  return _gcPercValTesto(c.percentuale);
}
function _gcDataIt(d) {
  return d ? String(d).substring(0, 10).split('-').reverse().join('.') : '';
}
// permessi calcolati una volta da renderCollaboratoriUI (moduli.js) e riusati dalla scheda
function _gcPermessi() {
  return window._gcPerm || {};
}
// righe dell elenco (sola lettura). p = permessi, lista = collaboratori attivi del settore
function _gcElencoHtml(attivi, inattivi, p) {
  const puoVedereCat = p.puoCat || (typeof puoVedereCategorie === 'function' && puoVedereCategorie());
  // colonna Categoria solo se almeno una persona ce l ha: tutta "-" non diceva niente
  const vedeCat = puoVedereCat && attivi.some((c) => c.categoria);
  const ordina = (arr) =>
    arr
      .slice()
      .sort((a, b) =>
        vedeCat
          ? (a.categoria || 9) - (b.categoria || 9) || a.nome.localeCompare(b.nome)
          : a.nome.localeCompare(b.nome),
      );
  const testa =
    '<thead><tr><th>Collaboratore</th><th>Funzione nel piano</th>' +
    (vedeCat ? '<th>Categoria</th>' : '') +
    '<th class="num">Percentuale</th><th>Settore</th><th>Livello</th><th class="gc-col-apri"><span class="fz-sr">Apri</span></th></tr></thead>';
  const riga = (c) => {
    const cop = typeof _coperturaSettori === 'function' ? _coperturaSettori(c) : [];
    return (
      '<tr class="collab-riga gc-riga" tabindex="0" role="button" data-nome="' +
      escP(c.nome.toLowerCase()) +
      '" onclick="gcApriScheda(' +
      c.id +
      ")\" onkeydown=\"if(event.key==='Enter'||event.key===' '){event.preventDefault();gcApriScheda(" +
      c.id +
      ')}" title="Apri la scheda per modificare">' +
      '<td data-et="Collaboratore"><span class="gc-nome">' +
      escP(c.nome) +
      '</span>' +
      (c.data_fine_rapporto
        ? ' <span class="gc-etichetta gc-fine" title="Ultimo giorno di lavoro: dal giorno dopo non è più nel piano e nelle ore dovute">fine contratto ' +
          _gcDataIt(c.data_fine_rapporto) +
          '</span>'
        : '') +
      (typeof pianoImpiegoNota === 'function' && pianoImpiegoNota(c)
        ? '<span class="gc-sotto">' + escP(pianoImpiegoNota(c)) + '</span>'
        : '') +
      (cop.length
        ? '<span class="gc-sotto">Copre anche: ' + cop.map((k) => escP(repartoLabel(k))).join(', ') + '</span>'
        : '') +
      (_gcJollyIncoerente(c)
        ? '<span class="gc-etichetta gc-fine" title="Elenco e piano non sono d’accordo: Controlla il sistema › Coerenza fisso/jolly › Allinea">piano: ' +
          (c.is_jolly ? 'Jolly' : 'Fisso') +
          '</span>'
        : '') +
      '</td><td data-et="Funzione nel piano">' +
      (c.funzione ? escP(_gcFunzioneTesto(c.funzione)) : '<span class="gc-manca">da indicare</span>') +
      '</td>' +
      (vedeCat
        ? '<td data-et="Categoria">' +
          (c.categoria ? c.categoria + '&ordf;' : '<span class="gc-manca">-</span>') +
          '</td>'
        : '') +
      '<td data-et="Percentuale" class="num">' +
      _gcPercTesto(c) +
      '</td><td data-et="Settore">' +
      escP(_gcSettoreTesto(c.reparto_dip)) +
      '</td><td data-et="Livello">' +
      (typeof livelloEtichettaHtml === 'function'
        ? livelloEtichettaHtml(c, { rep: _gcRepLivello(c), compatto: true, vuoto: '<span class="gc-manca">-</span>' })
        : '') +
      '</td><td class="gc-col-apri" aria-hidden="true">&rsaquo;</td></tr>'
    );
  };
  const gruppo = (titolo, arr, spiega) =>
    arr.length
      ? '<h5 class="gc-gruppo">' +
        titolo +
        ' <span>' +
        arr.length +
        (spiega ? ' · ' + spiega : '') +
        '</span></h5><table class="gc-tab">' +
        testa +
        '<tbody>' +
        ordina(arr).map(riga).join('') +
        '</tbody></table>'
      : '';
  let h =
    // l istruzione (clic sul nome, Salva) sta una volta sola, nella descrizione della sezione
    '<p class="gc-intro">' +
    (puoVedereCat && !vedeCat && attivi.length
      ? 'Nessuno ha ancora la categoria: si indica nella scheda di ciascuno, poi compare la colonna. '
      : '') +
    'Vai a: <a href="#" onclick="switchPage(\'formazione\');return false">Formazione</a> · <a href="#" onclick="switchPage(\'piano\');if(typeof pianoCambiaTab===\'function\')pianoCambiaTab(\'impostazioni\');return false">Piano › Impostazioni</a></p>';
  if (attivi.length > 8)
    h +=
      '<input type="text" id="collab-cerca" placeholder="Cerca collaboratore..." aria-label="Cerca collaboratore" oninput="filtraCollaboratoriUI(this.value)" class="campo-cerca">';
  const fissi = attivi.filter((c) => c.impiego === 'fisso');
  const jolly = attivi.filter((c) => c.impiego === 'jolly');
  const senza = attivi.filter((c) => !c.impiego);
  h += gruppo('Fissi', fissi);
  h += gruppo('Jolly', jolly, 'chiamati quando serve');
  h += gruppo('Impiego da indicare', senza, 'apri la scheda e scegli Fisso o Jolly');
  if (!attivi.length) h += '<p class="gc-intro">Nessun collaboratore in questo settore.</p>';
  if (inattivi.length && p.adminFull)
    h +=
      '<div class="gc-disattivati"><h5 class="gc-gruppo">Disattivati <span>' +
      inattivi.length +
      ' · clicca un nome per riattivarlo (chiede conferma)</span></h5><div class="gc-disattivati-lista">' +
      inattivi
        .map(
          (c) =>
            '<button type="button" class="gc-btn-riattiva" onclick="gcRiattiva(\'' +
            _jsArg(c.nome) +
            '\')">' +
            escP(c.nome) +
            '</button>',
        )
        .join('') +
      '</div></div>';
  return h;
}
async function gcRiattiva(nome) {
  if (
    !(await chiediConferma('Riattivare ' + nome + '?\n\nTorna negli elenchi, nel piano e nelle scelte dei nomi.', {
      ok: 'Riattiva',
    }))
  )
    return;
  if (typeof riattivaCollaboratore === 'function') await riattivaCollaboratore(nome);
}
// FISSO/JOLLY (controllo C, C14): l impiego della scheda e il vecchio campo is_jolly che
// leggono piano, ore dovute, C attorno alle vacanze e CGF devono dire la stessa cosa. Dalla
// 20260929_c_jolly_fisso il database li tiene allineati a ogni scrittura; le schede di prima
// in contraddizione si vedono qui e si sistemano con Controlla il sistema > Allinea.
// true = l elenco (impiego) e il piano (is_jolly) non sono d accordo
function _gcJollyIncoerente(c) {
  if (!c) return false;
  const imp = c.impiego || '';
  if (imp === 'jolly') return !c.is_jolly;
  if (imp === 'fisso') return !!c.is_jolly;
  return !!c.is_jolly; // impiego da indicare, ma il piano lo tratta da Jolly
}
// ---- scheda (finestra) ----
function _gcCerca(id) {
  return (window._gcRecords || []).find((x) => x.id === id) || (collaboratoriCache || []).find((x) => x.id === id);
}
function gcApriScheda(id) {
  const c = _gcCerca(id);
  if (!c) return;
  const p = _gcPermessi();
  const vedeCat = p.puoCat || (typeof puoVedereCategorie === 'function' && puoVedereCategorie());
  const imp = c.impiego || '';
  const cat = c.categoria || '';
  const sel = (id2, opz, abil, extra) =>
    '<select id="' + id2 + '"' + (abil ? '' : ' disabled') + (extra || '') + '>' + opz + '</select>';
  const opt = (v, t, cur) =>
    '<option value="' + escP(String(v)) + '"' + (String(cur) === String(v) ? ' selected' : '') + '>' + t + '</option>';
  const campo = (et, html, aiuto) =>
    '<label class="gc-campo"><span class="gc-campo-et">' +
    et +
    '</span>' +
    html +
    (aiuto ? '<span class="gc-campo-aiuto">' + aiuto + '</span>' : '') +
    '</label>';
  const funzioni =
    typeof _pianoFunzioniDi === 'function'
      ? _pianoFunzioniDi(c.reparto_dip || 'slots')
      : window._pianoFunzioni || ['RESP', 'SUP', 'BO', 'HOST'];
  if (c.funzione && !funzioni.includes(c.funzione)) funzioni.push(c.funzione);
  // PERCENTUALE: il valore salvato resta esatto (0,875 non diventa 0,88). Prima la
  // scheda arrotondava al centesimo e ogni Salva lo riscriveva con un evento HR.
  const percCur = parseFloat(c.percentuale) || 1;
  const percOpz = [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2];
  if (!percOpz.some((v) => Math.abs(v - percCur) < 1e-9)) percOpz.unshift(percCur);
  const percSel = String(percOpz.find((v) => Math.abs(v - percCur) < 1e-9));
  // SETTORE: un settore disattivato non e fra quelli attivi ma resta quello della persona:
  // si mostra "(disattivato)" e non cambia finche non lo si sceglie diverso. Prima la
  // persona finiva su "Tutti i settori" al primo Salva senza accorgersene.
  const repCur = c.reparto_dip || 'slots';
  let settOpz = opt('entrambi', 'Tutti i settori', repCur);
  const repAttivi = getReparti();
  repAttivi.forEach((r) => (settOpz += opt(r.key, escP(r.label), repCur)));
  if (repCur !== 'entrambi' && !repAttivi.some((r) => r.key === repCur))
    settOpz += opt(repCur, escP(repartoLabel(repCur)) + ' (disattivato)', repCur);
  const lvH = typeof livelloEtichettaHtml === 'function' ? livelloEtichettaHtml(c, { rep: _gcRepLivello(c) }) : '';
  let h =
    '<div class="fz-fin-testa"><div><h3 id="gc-titolo">' +
    escP(c.nome) +
    '</h3><p>' +
    (lvH ? lvH + ' · ' : '') +
    escP(_gcSettoreTesto(c.reparto_dip)) +
    (c.data_fine_rapporto ? ' · <b>fine contratto ' + _gcDataIt(c.data_fine_rapporto) + '</b>' : '') +
    '</p></div><button type="button" class="fz-chiudi" aria-label="Chiudi senza salvare" onclick="gcChiudiScheda()">&times;</button></div>';
  h +=
    '<form class="gc-form" onsubmit="event.preventDefault();gcSalvaScheda(' +
    c.id +
    ')" oninput="_gcSegnaModifica()" onchange="_gcSegnaModifica()">';
  h += '<fieldset><legend>Contratto</legend><div class="gc-griglia">';
  h += campo(
    'Impiego',
    sel(
      'gc-impiego',
      opt('', 'Da indicare', imp) + opt('fisso', 'Fisso', imp) + opt('jolly', 'Jolly (chiamato quando serve)', imp),
      p.puoImp,
    ),
    _gcJollyIncoerente(c)
      ? imp
        ? '<b>Il piano oggi lo tratta da ' +
          (c.is_jolly ? 'Jolly' : 'Fisso') +
          '</b>: con Salva il piano segue questa scheda (' +
          (imp === 'jolly' ? 'Jolly' : 'Fisso') +
          ')'
        : '<b>Il piano oggi lo tratta da Jolly</b>: scegli Fisso o Jolly'
      : imp
        ? ''
        : 'Finché non è indicato il piano lo tratta da fisso',
  );
  if (vedeCat)
    h += campo(
      'Categoria',
      sel(
        'gc-categoria',
        opt('', 'Nessuna', cat) + [5, 4, 3, 2, 1].map((n) => opt(n, n + 'ª categoria', cat)).join(''),
        p.puoCat,
      ),
      '5ª = ingresso, 1ª = la più alta',
    );
  if (p.puoImpiegoDati) {
    h += campo(
      'Funzione nel piano',
      sel(
        'gc-funzione',
        opt('', 'Da indicare', c.funzione || '') +
          funzioni.map((f) => opt(f, escP(_gcFunzioneTesto(f)), c.funzione || '')).join(''),
        true,
      ),
      'La sigla usata dal Piano di lavoro per le regole dei turni (es. BO, SUP)',
    );
    h += campo(
      'Percentuale d’impiego',
      sel('gc-perc', percOpz.map((v) => opt(v, _gcPercValTesto(v), percSel)).join(''), true),
      'Per il saldo delle ore e i codici del contratto',
    );
    h += campo(
      'Lingue parlate',
      '<input type="text" id="gc-lingue" maxlength="20" placeholder="IT, EN" value="' + escP(c.lingue || '') + '">',
      'Sigle separate da spazio o virgola (IT italiano, EN inglese, DE tedesco, FR francese)',
    );
  }
  if (p.adminFull)
    h += campo('Settore', sel('gc-settore', settOpz, true), 'Il settore dove ha il contratto e le ore dovute');
  h += '</div></fieldset>';
  if (p.puoImpiegoDati && typeof impiegoSchedaHtml === 'function') h += impiegoSchedaHtml(c);
  if (p.puoHrMod)
    h +=
      '<fieldset><legend>Date</legend><div class="gc-griglia">' +
      campo(
        'Data di nascita',
        '<input type="text" id="gc-nascita" placeholder="12.01.1997" value="' +
          escP(c.data_nascita ? dataNascitaLabel(c.data_nascita, false) : '') +
          '">',
        'Basta giorno e mese (12.01) se l’anno non si conosce',
      ) +
      campo(
        'Inizio attività',
        '<input type="text" id="gc-inizio" placeholder="01.05.2024" value="' +
          escP(_gcDataIt(c.data_assunzione)) +
          '">',
        'Serve per anzianità, giubilei e giorni di vacanza',
      ) +
      '</div></fieldset>';
  h +=
    '<div class="gc-pulsanti"><button type="button" class="btn-secondario" onclick="gcChiudiScheda()">' +
    // chi puo solo aggiungere persone legge la scheda: niente da salvare
    (p.puoImp || p.puoCat || p.puoImpiegoDati || p.puoHrMod
      ? 'Annulla</button><button type="submit" class="btn-add-tipo" id="gc-salva">Salva</button>'
      : 'Chiudi</button>') +
    '</div></form>';
  // ALTRE AZIONI (amministratore): aprono la loro finestra, con le loro conferme
  if (p.adminFull) {
    const cop = typeof _coperturaSettori === 'function' ? _coperturaSettori(c) : [];
    h +=
      '<div class="gc-azioni"><h4>Altre azioni</h4>' +
      '<div class="gc-azione"><div><b>Copertura di altri settori</b><span>' +
      (cop.length
        ? 'Può coprire i buchi in: ' + cop.map((k) => escP(repartoLabel(k))).join(', ')
        : 'Per ora lavora solo nel suo settore') +
      '</span></div><button type="button" class="btn-secondario fz-btn-piccolo" onclick="gcAltraAzione(\'copertura\',' +
      c.id +
      ')">Imposta copertura</button></div>' +
      '<div class="gc-azione"><div><b>Cambia il nome</b><span>Il nuovo nome vale ovunque: piano, Diario, storico</span></div><button type="button" class="btn-secondario fz-btn-piccolo" onclick="gcAltraAzione(\'rinomina\',' +
      c.id +
      ')">Rinomina</button></div>' +
      '<div class="gc-azione"><div><b>Due schede della stessa persona</b><span>Unisce questa scheda con un’altra: piano, Diario e moduli passano a quella che resta</span></div><button type="button" class="btn-secondario fz-btn-piccolo" onclick="gcAltraAzione(\'unisci\',' +
      c.id +
      ')">Unisci schede</button></div>' +
      '<div class="gc-azione"><div><b>' +
      (c.data_fine_rapporto ? 'Fine contratto' : 'Disattiva o fine contratto') +
      '</b><span>' +
      (c.data_fine_rapporto
        ? 'Ultimo giorno ' + _gcDataIt(c.data_fine_rapporto) + ': puoi cambiare la data o toglierla'
        : 'Chiede l’ultimo giorno di lavoro: fino a quel giorno resta tutto') +
      '</span></div><button type="button" class="btn-secondario fz-btn-piccolo fz-btn-pericolo" onclick="gcAltraAzione(\'disattiva\',' +
      c.id +
      ')">' +
      (c.data_fine_rapporto ? 'Cambia' : 'Disattiva') +
      '</button></div>' +
      '</div>';
  }
  let velo = document.getElementById('gc-velo');
  if (!velo) {
    velo = document.createElement('div');
    velo.id = 'gc-velo';
    velo.className = 'fz-velo';
    velo.innerHTML =
      '<div class="fz-finestra gc-finestra" role="dialog" aria-modal="true" aria-labelledby="gc-titolo"><div id="gc-corpo"></div></div>';
    velo.addEventListener('mousedown', (e) => {
      if (e.target === velo) gcChiudiScheda();
    });
    document.body.appendChild(velo);
    document.addEventListener('keydown', _gcTasti, true);
  }
  document.getElementById('gc-corpo').innerHTML = h;
  window._gcModificata = false;
  const primo = velo.querySelector('select:not([disabled]),input');
  if (primo) primo.focus();
}
function _gcSegnaModifica() {
  window._gcModificata = true;
}
function _gcTasti(e) {
  if (
    e.key === 'Escape' &&
    !document.querySelector('.finestra-velo') &&
    document.getElementById('pwd-modal').classList.contains('hidden')
  ) {
    e.preventDefault();
    gcChiudiScheda();
  }
}
async function gcChiudiScheda(forza) {
  if (!forza && (window._gcModificata || document.getElementById('imp-data'))) {
    if (
      !(await chiediConferma('Ci sono modifiche non salvate. Chiudere la scheda senza salvarle?', {
        ok: 'Chiudi senza salvare',
      }))
    )
      return false;
  }
  const v = document.getElementById('gc-velo');
  if (v) v.remove();
  document.removeEventListener('keydown', _gcTasti, true);
  window._gcModificata = false;
  return true;
}
// rinomina, copertura e disattivazione hanno le loro finestre e conferme: si chiude la
// scheda (chiedendo se ci sono modifiche non salvate) e si apre la loro
async function gcAltraAzione(cosa, id) {
  const c = _gcCerca(id);
  if (!c || !(await gcChiudiScheda())) return;
  if (cosa === 'copertura' && typeof apriCoperturaCollab === 'function') apriCoperturaCollab(id);
  else if (cosa === 'rinomina' && typeof rinominaCollaboratore === 'function') rinominaCollaboratore(c.nome);
  else if (cosa === 'unisci' && typeof coerenzaUnisciDaScheda === 'function') coerenzaUnisciDaScheda(c.nome);
  else if (cosa === 'disattiva' && typeof disattivaCollaboratore === 'function') disattivaCollaboratore(c.nome);
}
// SALVA: per ogni campo cambiato si chiama la funzione di sempre, una alla volta.
// Alla fine si controlla che i valori siano davvero arrivati (le funzioni mostrano da
// sole l errore o chiedono conferma per le date): se qualcosa non e passato la scheda resta aperta.
async function gcSalvaScheda(id) {
  const c = _gcCerca(id);
  if (!c) return;
  // un cambio da una data ancora aperto si salva con la scheda (se non va, la scheda resta aperta)
  if (document.getElementById('imp-data')) {
    await impiegoSalva(id);
    if (document.getElementById('imp-data')) return;
  }
  const p = _gcPermessi();
  const val = (k) => {
    const el = document.getElementById(k);
    return el && !el.disabled ? el.value : undefined;
  };
  const prima = {
    // impiego in contraddizione con il piano (is_jolly): Salva lo riscrive anche se il menu non
    // e stato toccato. Prima rispondeva "Nessuna modifica" e la contraddizione restava (C14)
    impiego: c.impiego && _gcJollyIncoerente(c) ? '(da allineare)' : c.impiego || '',
    categoria: c.categoria ? String(c.categoria) : '',
    funzione: c.funzione || '',
    percentuale: String(parseFloat(c.percentuale) || 1),
    lingue: c.lingue || '',
    reparto_dip: c.reparto_dip || 'slots',
    data_nascita: c.data_nascita ? dataNascitaLabel(c.data_nascita, false) : '',
    data_assunzione: _gcDataIt(c.data_assunzione),
  };
  const dopo = {
    impiego: val('gc-impiego'),
    categoria: val('gc-categoria'),
    funzione: val('gc-funzione'),
    percentuale: val('gc-perc') !== undefined ? String(parseFloat(val('gc-perc'))) : undefined,
    lingue: val('gc-lingue') !== undefined ? val('gc-lingue').trim() : undefined,
    reparto_dip: val('gc-settore'),
    data_nascita: val('gc-nascita') !== undefined ? val('gc-nascita').trim() : undefined,
    data_assunzione: val('gc-inizio') !== undefined ? val('gc-inizio').trim() : undefined,
  };
  const cambiati = Object.keys(dopo).filter((k) => dopo[k] !== undefined && dopo[k] !== prima[k]);
  if (!cambiati.length) {
    gcChiudiScheda(true);
    toast('Nessuna modifica');
    return;
  }
  // FUNZIONE O PERCENTUALE CAMBIATE NEI MENU: da quando? Senza data il valore vale anche per i
  // mesi passati (ore dovute e saldi si rifanno): va bene solo per correggere un errore
  if (
    (cambiati.includes('funzione') || cambiati.includes('percentuale')) &&
    typeof impiegoFormApri === 'function' &&
    !_pianoImpiegoAssente
  ) {
    const scelta = await chiediScelta(
      'Da quando vale il cambio di ' +
        [cambiati.includes('funzione') ? 'funzione' : '', cambiati.includes('percentuale') ? 'percentuale' : '']
          .filter(Boolean)
          .join(' e ') +
        ' di ' +
        c.nome +
        '?\n\n«Da una data»: i mesi prima restano come sono.\n«Correzione»: il valore di oggi era sbagliato e si corregge anche nei mesi passati.',
      [
        { valore: 'data', etichetta: 'Da una data' },
        { valore: 'correzione', etichetta: 'Correzione' },
      ],
      { titolo: 'Funzione e percentuale' },
    );
    if (!scelta) return;
    if (scelta === 'data') {
      const pre = {};
      if (cambiati.includes('funzione')) pre.funzione = dopo.funzione;
      if (cambiati.includes('percentuale')) pre.percentuale = dopo.percentuale;
      // i menu tornano ai valori di oggi: il cambio passa dal riquadro con la data
      const mf = document.getElementById('gc-funzione');
      if (mf) mf.value = prima.funzione;
      const mp = document.getElementById('gc-perc');
      if (mp) mp.value = prima.percentuale;
      impiegoFormApri(id, null, pre);
      return;
    }
  }
  const b = document.getElementById('gc-salva');
  if (b) b.disabled = true;
  // ogni campo cambiato passa dalla sua funzione (stessi controlli e storico di prima), in
  // modo "scheda": niente messaggi sparsi, ritorna l esito e il motivo (opz.errore)
  const esiti = {};
  for (const k of cambiati) {
    const opz = { scheda: true };
    let ok = false;
    if (k === 'impiego' && p.puoImp) ok = await cambiaImpiegoCollaboratore(id, dopo.impiego, opz);
    else if (k === 'categoria' && p.puoCat) ok = await cambiaCategoriaCollaboratore(id, dopo.categoria, opz);
    else if (k === 'funzione') ok = await cambiaFunzioneCollaboratore(id, dopo.funzione, opz);
    else if (k === 'percentuale') ok = await cambiaPercentualeCollaboratore(id, dopo.percentuale, opz);
    else if (k === 'lingue') ok = await cambiaLingueCollaboratore(id, dopo.lingue, opz);
    else if (k === 'data_nascita' || k === 'data_assunzione') ok = await cambiaDataCollaboratore(id, k, dopo[k], opz);
    else if (k === 'reparto_dip' && p.adminFull) ok = await cambiaRepartoCollaboratore(id, dopo.reparto_dip, opz);
    else opz.errore = 'permesso';
    esiti[k] = { ok: ok === true, errore: opz.errore };
  }
  // verifica: rileggo dal database i campi cambiati. Una riga che non si rilegge e esclusa
  // dai permessi (altro settore): non e salvato niente, anche se nessuno ha dato errore.
  let rec = null;
  let letto = false;
  try {
    const r = await secGet('collaboratori?id=eq.' + id + '&limit=1');
    rec = Array.isArray(r) ? r[0] || null : null;
    letto = true;
  } catch (e) {}
  const nonSalvati = [];
  cambiati.forEach((k) => {
    if (!esiti[k].ok) nonSalvati.push(k);
  });
  if (rec) {
    const ora = {
      impiego: rec.impiego || '',
      categoria: rec.categoria ? String(rec.categoria) : '',
      funzione: rec.funzione || '',
      percentuale: String(parseFloat(rec.percentuale) || 1),
      reparto_dip: rec.reparto_dip || 'slots',
    };
    cambiati.forEach((k) => {
      if (nonSalvati.includes(k)) return;
      if (ora[k] !== undefined && ora[k] !== dopo[k]) nonSalvati.push(k);
      if (k === 'data_nascita' || k === 'data_assunzione') {
        // stessa lettura di cambiaDataCollaboratore: 12.01.1997, 12/01/1997, solo 12.01
        const atteso = dopo[k] ? _parseDataNascita(dopo[k]) : null;
        if (String(rec[k] || '').substring(0, 10) !== String(atteso || '')) nonSalvati.push(k);
      }
    });
    Object.assign(c, rec);
    const inCache = (collaboratoriCache || []).find((x) => x.id === id);
    if (inCache && inCache !== c) Object.assign(inCache, rec);
  }
  if (b) b.disabled = false;
  const permesso = (letto && !rec) || cambiati.some((k) => !esiti[k].ok && collabErrorePermesso(esiti[k].errore));
  if (permesso) {
    // la scheda resta aperta: si vede cosa si voleva cambiare
    toastErrore('Non hai il permesso di modificare questo collaboratore');
    renderCollaboratoriUI();
    return;
  }
  if (nonSalvati.length) {
    const nomi = {
      impiego: 'impiego',
      categoria: 'categoria',
      funzione: 'funzione',
      percentuale: 'percentuale',
      lingue: 'lingue',
      reparto_dip: 'settore',
      data_nascita: 'data di nascita',
      data_assunzione: 'inizio attività',
    };
    const salvati = cambiati.filter((k) => !nonSalvati.includes(k));
    // una data che si e scelto di non cambiare (Annulla nella domanda) non e un errore
    const soloAnnullati = nonSalvati.every((k) => esiti[k].errore === 'annullato');
    const motivo = nonSalvati.map((k) => esiti[k].errore).find((e) => e && typeof e === 'object' && e.message);
    if (soloAnnullati && !salvati.length) return;
    toastErrore(
      (salvati.length ? 'Salvato: ' + salvati.map((k) => nomi[k] || k).join(', ') + '. ' : '') +
        'Non salvato: ' +
        nonSalvati.map((k) => nomi[k] || k).join(', ') +
        (motivo ? ' (' + String(motivo.message).substring(0, 120) + ')' : '') +
        '. Controlla e riprova.',
    );
    renderCollaboratoriUI();
    return;
  }
  window._gcModificata = false;
  gcChiudiScheda(true);
  toast('Scheda di ' + c.nome + ' salvata');
  renderCollaboratoriUI();
}

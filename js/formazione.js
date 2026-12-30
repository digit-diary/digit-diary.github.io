/**
 * Diario Collaboratori · Casino Lugano SA
 * © 2026 Suisse Prestige Sagl, Via Rinaldo Simen 18, 6900 Lugano, Svizzera. Tutti i diritti riservati.
 * Uso consentito solo con licenza (vedi il file LICENZA).
 * File: formazione.js
 * Progetto Multidisciplinarità: mappatura competenze (spunte per reparto),
 * livelli L1/L2/L3, sistema punti personalizzabile e premi.
 */

// ================================================================
// CONFIGURAZIONE (personalizzabile da admin, salvata in impostazioni)
// ================================================================
const COMPETENZE_DEFAULT = {
  slots: [
    { key: 'sala', label: 'Sala Slot', livello: 1 },
    { key: 'reception', label: 'Reception', livello: 2 },
    { key: 'cassa', label: 'Cassa', livello: 3 },
    { key: 'accoglienza', label: 'Accoglienza', livello: 4 },
    { key: 'bo', label: 'Back Office (BO)', livello: 5 },
    { key: 'sup', label: 'Supervisor (SUP)', livello: 6 },
  ],
  tavoli: [
    { key: 'croupier', label: 'Croupier', livello: 1 },
    { key: 'ispettore', label: 'Ispettore tavolo', livello: 2 },
    { key: 'cassa_tavoli', label: 'Cassa Tavoli', livello: 3 },
  ],
  valet: [
    { key: 'valet_servizio', label: 'Servizio Valet', livello: 1 },
    { key: 'valet_accoglienza', label: 'Accoglienza clienti', livello: 2 },
  ],
  cleaning: [
    { key: 'cleaning_sale', label: 'Pulizia sale', livello: 1 },
    { key: 'cleaning_speciali', label: 'Interventi speciali', livello: 2 },
  ],
};
const PUNTI_DEFAULT = {
  azioni: [
    { key: 'copertura', label: 'Copertura turno (malattia)', punti: 10 },
    { key: 'cambio_turno', label: 'Cambio turno accettato', punti: 5 },
    {
      key: 'sessione_formativa',
      label: 'Sessione formativa completata',
      punti: 5,
    },
    { key: 'competenza', label: 'Competenza certificata', punti: 20 },
    { key: 'formatore', label: 'Formatore in sessione', punti: 15 },
    {
      key: 'apprezzamento',
      label: 'Apprezzamento / feedback positivo',
      punti: 10,
    },
    {
      key: 'disponibilita_negata',
      label: 'Disponibilità negata (rifiuto copertura)',
      punti: -5,
    },
  ],
  soglie: [
    { punti: 75, premio: 'Aperitivo' },
    { punti: 150, premio: 'Cena per due' },
  ],
  premi_livello: {
    2: 'Aperitivo di team',
    3: 'Cena + proposta riconoscimento HR',
  },
  // Punti assegnati automaticamente al raggiungimento di ogni livello (0 = disattivato)
  punti_livello: { 1: 0, 2: 0, 3: 0 },
  // 'privato' = premi/livelli notificati solo all'interessato; 'tutti' = annuncio a tutta la squadra; 'off' = nessuna push
  notifiche: 'privato',
};

// SCALA DEI LIVELLI (ondata 3): il nome di un livello si ricava dalle competenze.
// - nome scelto a mano (impostazione 'formazione_livelli_nomi' = { settore: { '1': 'nome' } })
// - altrimenti, se il livello ha UNA sola competenza, il nome di quella (L4 = "ISP 2")
// - altrimenti i nomi delle sue competenze uniti ("Croupier + Cassa"), fino a tre
// - altrimenti "Livello N"
// Cosi il nome non si scrive due volte e i badge mostrano "ISP 2", non "Livello 4".
function _lvNomeManuale(lv, rep) {
  try {
    const cfg = window._livelliNomiCfg || {};
    const r = cfg[rep || currentReparto] || {};
    return r[String(lv)] ? String(r[String(lv)]) : '';
  } catch (e) {
    return '';
  }
}
function _lvCompetenzeDi(lv, rep) {
  const n = parseInt(lv) || 0;
  if (!n) return [];
  return (getCompetenzeConfigAll()[rep || currentReparto] || []).filter((k) => (parseInt(k.livello) || 0) === n);
}
function _lvNomeAutomatico(lv, rep) {
  const comps = _lvCompetenzeDi(lv, rep);
  if (comps.length === 1) return comps[0].label;
  if (comps.length > 1 && comps.length <= 3) return comps.map((k) => k.label).join(' + ');
  return 'Livello ' + (parseInt(lv) || 0);
}
function livelloNome(lv, rep) {
  return _lvNomeManuale(lv, rep) || _lvNomeAutomatico(lv, rep);
}
// sigla nei testi ed esportazioni: numero + nome ("L3 · Cassa"), come il badge
function livelloSigla(lv, rep) {
  return _lvSigla(lv, rep);
}
// Testo dentro un attributo HTML (value="...", title="..."): escP non converte
// le virgolette, quindi una nota con " veniva troncata e poi risalvata monca.
// Definita qui e usata anche da valutazioni.js (stesso scope globale).
function _escAttr(s) {
  return escP(String(s == null ? '' : s)).replace(/"/g, '&quot;');
}
// Scala dei livelli: la lunghezza la decidono le competenze configurate
// (Slots arriva a L6, altri settori a L3), mai il programma. Minimo tre come
// nella configurazione. Da usare ovunque si elencano i livelli.
function _lvMaxReparto(rep) {
  const comps = getCompetenzeConfigAll()[rep || currentReparto] || [];
  return Math.max(3, ...comps.map((k) => parseInt(k.livello) || 0));
}
function _lvMaxTutti() {
  return Math.max(3, ...getRepartiTutti().map((r) => _lvMaxReparto(r.key)));
}
// Colore del livello: UN SOLO TONO (blu petrolio) dal chiaro (primo gradino) allo scuro
// (ultimo), mai rosso (sembrava un errore). Testo scuro sui gradini chiari, bianco sugli scuri.
// ultimo gradino che il settore ha davvero (senza il minimo di tre di _lvMaxReparto)
function _lvMaxReale(rep) {
  const comps = getCompetenzeConfigAll()[rep || currentReparto] || [];
  return Math.max(1, ...comps.map((k) => parseInt(k.livello) || 0));
}
function _lvTono(lv, rep) {
  const n = parseInt(lv) || 0;
  const max = Math.max(_lvMaxReale(rep), n);
  const t = max > 1 ? Math.min(1, Math.max(0, (n - 1) / (max - 1))) : 1;
  const luce = Math.round(86 - t * 60); // 86% -> 26%
  return { bg: 'hsl(203,' + Math.round(38 + t * 22) + '%,' + luce + '%)', fg: luce > 56 ? '#0f2433' : '#ffffff' };
}
function _lvColore(lv, rep) {
  const n = parseInt(lv) || 0;
  return n > 0 ? _lvTono(n, rep).bg : 'var(--muted)';
}
// Sigla del gradino: numero + nome ("L3 · Cassa"), cosi il nome di un gradino non sembra
// "solo cassa"; se il nome e quello automatico "Livello 3" basta "L3"
function _lvSigla(lv, rep) {
  const n = parseInt(lv) || 0;
  const nome = livelloNome(n, rep);
  return nome === 'Livello ' + n ? 'L' + n : 'L' + n + ' · ' + nome;
}
// Badge del gradino ("L3 · Cassa"); 0 = "Senza livello" ben visibile (persone da
// classificare). opz.soloNome: solo il nome (anteprima nella configurazione della scala)
function _lvBadge(lv, rep, extraTitle, opz) {
  const n = parseInt(lv) || 0;
  if (!n)
    return (
      '<span class="fz-lv fz-lv-nessuno" title="' +
      _escAttr(extraTitle || 'Nessuna competenza della scala certificata: da classificare') +
      '">Senza livello</span>'
    );
  const t = _lvTono(n, rep);
  return (
    '<span class="fz-lv" style="background:' +
    t.bg +
    ';color:' +
    t.fg +
    '" title="' +
    _escAttr(extraTitle || 'Livello ' + n + ' di ' + Math.max(_lvMaxReale(rep), n) + ' della scala') +
    '">' +
    escP(opz && opz.soloNome ? livelloNome(n, rep) : _lvSigla(n, rep)) +
    '</span>'
  );
}
async function salvaNomeLivello(lv, nome) {
  if (!isAdmin()) return;
  const cfg = window._livelliNomiCfg || {};
  cfg[currentReparto] = cfg[currentReparto] || {};
  const v = String(nome || '').trim();
  if (v) cfg[currentReparto][String(lv)] = v;
  else delete cfg[currentReparto][String(lv)];
  window._livelliNomiCfg = cfg;
  await setImp('formazione_livelli_nomi', JSON.stringify(cfg));
  logAzione('Nome livello', 'L' + lv + ' → ' + (v || 'default'));
  toast('Nome livello salvato');
  renderFormazione();
}
function getCompetenzeConfigAll() {
  const cfg = competenzeConfig && typeof competenzeConfig === 'object' ? competenzeConfig : {};
  const out = {};
  getRepartiTutti().forEach((r) => {
    out[r.key] = Array.isArray(cfg[r.key]) ? cfg[r.key] : COMPETENZE_DEFAULT[r.key] || [];
  });
  return out;
}
// due competenze con lo stesso nome (maiuscole, spazi e accenti a parte) sono la stessa
function _compNomeNorm(t) {
  return String(t || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
// sempre in ordine di livello (L1, L2, ...), anche se l elenco salvato e in disordine;
// dentro lo stesso livello vale l ordine scelto con le frecce (v377)
function getCompetenzeReparto() {
  return _compOrdinate(getCompetenzeConfigAll()[currentReparto] || []);
}
async function saveCompetenzeConfig(cfg) {
  competenzeConfig = cfg;
  await setImp('competenze_config', JSON.stringify(cfg));
}
function getPuntiConfig() {
  const cfg = puntiConfig && typeof puntiConfig === 'object' ? puntiConfig : PUNTI_DEFAULT;
  return {
    // interruttore generale del sistema incentivi: se la direzione lo spegne,
    // niente punti e niente popup da nessuna parte (default: acceso)
    attivo: cfg.attivo !== false,
    azioni: Array.isArray(cfg.azioni) && cfg.azioni.length ? cfg.azioni : PUNTI_DEFAULT.azioni,
    soglie: Array.isArray(cfg.soglie) ? cfg.soglie : PUNTI_DEFAULT.soglie,
    premi_livello: cfg.premi_livello || PUNTI_DEFAULT.premi_livello,
    punti_livello: cfg.punti_livello || PUNTI_DEFAULT.punti_livello,
    // valori propri di un settore (punti e premi del passaggio di livello): { tavoli: {
    // punti_livello: {...}, premi_livello: {...} } }. Senza voce il settore usa i globali.
    per_settore: cfg.per_settore && typeof cfg.per_settore === 'object' ? cfg.per_settore : {},
    notifiche: cfg.notifiche === 'tutti' || cfg.notifiche === 'off' ? cfg.notifiche : 'privato',
    inventario: Array.isArray(cfg.inventario) ? cfg.inventario : [],
  };
}
// INCENTIVI SPENTI = NESSUNA TRACCIA (decisione del titolare 23/10/2026): con l interruttore
// «Incentivi attivi» spento non si vedono punti, premi, contatori e pulsanti dei punti in
// tutto il programma (Formazione, scheda e PDF del collaboratore, Confronta, Diario, Home,
// Registro, statistiche); resta solo Configurazione incentivi e premi, per riaccenderli.
// I punti gia dati restano nel database e tornano visibili quando si riaccende. Un solo
// punto di verita: incentiviAttivi (assegnazione) parte da qui.
function incentiviVisibili(cfgP) {
  return (cfgP || getPuntiConfig()).attivo !== false;
}
// testi fissi della pagina (index.html) con i punti: menu e sottotitolo di Formazione
function incentiviAggiornaTesti() {
  if (typeof document === 'undefined') return;
  const vis = incentiviVisibili();
  const nav = document.querySelector('.nav-tab[data-page="formazione"]');
  if (nav) nav.title = vis ? 'Competenze, livelli e punti dei collaboratori' : 'Competenze e livelli dei collaboratori';
  const cont = document.getElementById('formazione-content');
  const sott = cont && cont.previousElementSibling ? cont.previousElementSibling.querySelector('p') : null;
  if (sott)
    sott.textContent = vis ? 'Chi sa fare cosa: livelli, specialità e punti' : 'Chi sa fare cosa: livelli e specialità';
}
// Il sistema incentivi (o la singola azione) e' acceso? Un solo punto di
// verita' usato ovunque: assegnazione punti E apertura dei popup.
function incentiviAttivi(azioneKey) {
  const cfg = getPuntiConfig();
  if (!incentiviVisibili(cfg)) return false;
  if (azioneKey) {
    const az = (cfg.azioni || []).find((a) => a.key === azioneKey);
    if (az && az.attiva === false) return false;
  }
  return true;
}

// INCENTIVI DEL PASSAGGIO DI LIVELLO PER SETTORE: punti e premio del livello lv nel
// settore rep. Se il settore ha valori suoi (Formazione > Configurazione, "Valori propri
// del settore") vale quello del settore per quel livello; altrimenti il valore globale
// di sempre. Un premio vuoto scritto nel settore vuol dire "nessun premio" in quel settore.
function incentiviLivelloSettore(rep, cfgP) {
  const ps = (cfgP || getPuntiConfig()).per_settore || {};
  const o = rep ? ps[rep] : null;
  return o && typeof o === 'object' ? o : null;
}
function _incLivelloVoce(campo, lv, rep, cfgP) {
  const cfg = cfgP || getPuntiConfig();
  const own = incentiviLivelloSettore(rep, cfg);
  const k = String(lv);
  if (own && own[campo] && Object.prototype.hasOwnProperty.call(own[campo], k)) return own[campo][k];
  return (cfg[campo] || {})[k];
}
function puntiLivelloDi(lv, rep, cfgP) {
  return parseInt(_incLivelloVoce('punti_livello', lv, rep, cfgP)) || 0;
}
function premioLivelloDi(lv, rep, cfgP) {
  const p = _incLivelloVoce('premi_livello', lv, rep, cfgP);
  return p == null ? '' : String(p);
}
// PUNTI DEL PASSAGGIO DI LIVELLO (C27, decisione del titolare 23/10/2026): chi salta dei
// livelli (L1 -> L3) riceve punti e premio SOLO del livello raggiunto, non di quelli saltati.
// Prima i punti si davano per ogni livello fra prima e dopo (L2 + L3). Ritorna [{ lv, punti }]:
// vuoto senza passaggio o con 0 punti configurati per quel livello.
function puntiPassaggioLivello(prima, dopo, rep, cfgP) {
  if (!(dopo > prima)) return [];
  const pl = puntiLivelloDi(dopo, rep, cfgP);
  return pl ? [{ lv: dopo, punti: pl }] : [];
}
// premi di livello del settore, per l elenco "Passaggio livello" dei traguardi
function premiLivelloDelSettore(rep, cfgP) {
  const cfg = cfgP || getPuntiConfig();
  const own = incentiviLivelloSettore(rep, cfg);
  const out = Object.assign({}, cfg.premi_livello || {}, (own && own.premi_livello) || {});
  Object.keys(out).forEach((k) => {
    if (!String(out[k] || '').trim()) delete out[k];
  });
  return out;
}

// === LIMITI MENSILI, INVENTARIO E ATTESE PREMI ===
// La soglia si ritrova dal testo del premio (la consegna può arrivare anche come 'Livello 3: X')
function _premioSogliaDi(premio) {
  const p = String(premio || '').toLowerCase();
  return getPuntiConfig().soglie.find((s) => s.premio && p.includes(String(s.premio).toLowerCase())) || null;
}
function _consegnatiMesePremio(premio, ym) {
  const p = String(premio || '').toLowerCase();
  return getPuntiReparto().filter(
    (e) =>
      e.azione === 'premio' && (e.data_evento || '').startsWith(ym) && (e.descrizione || '').toLowerCase().includes(p),
  ).length;
}
// Attese non ancora evase: 'premio_attesa' senza una consegna successiva dello stesso premio alla stessa persona.
// Ordinate per data (chi aspetta da più tempo ha priorità), a parità di data per punti.
function _attesePremi() {
  const eventi = getPuntiReparto();
  return eventi
    .filter((a) => a.azione === 'premio_attesa')
    .filter((a) => {
      const prem = (a.descrizione || '').replace(/^In attesa premio:\s*/i, '').toLowerCase();
      return !eventi.some(
        (e) =>
          e.azione === 'premio' &&
          e.collaboratore === a.collaboratore &&
          (e.descrizione || '').toLowerCase().includes(prem) &&
          (e.data_evento || '') >= (a.data_evento || ''),
      );
    })
    .sort(
      (a, b) =>
        (a.data_evento || '').localeCompare(b.data_evento || '') ||
        puntiTotali(b.collaboratore) - puntiTotali(a.collaboratore),
    );
}
// Push incentivi: i punti personali arrivano sempre e solo all'interessato (se è anche operatore);
// premi e passaggi di livello seguono la scelta admin (privato / annuncio a tutti / off)
function _notificaIncentivo(nome, titolo, corpo, soloPrivato) {
  if (typeof inviaPush !== 'function') return;
  const mode = getPuntiConfig().notifiche;
  if (mode === 'off' || !incentiviVisibili()) return;
  if (mode === 'tutti' && !soloPrivato) {
    inviaPush(['tutti'], titolo, corpo, 'general');
    return;
  }
  const isOp = (operatoriAuthCache || []).some((o) => (o.nome || '').toLowerCase() === nome.toLowerCase());
  if (isOp) inviaPush([nome], titolo, corpo, 'general');
}
async function savePuntiConfig(cfg) {
  puntiConfig = cfg;
  await setImp('punti_config', JSON.stringify(cfg));
}

// Un JOLLY che completa TUTTI i livelli: promemoria + evento HR per valutare il contratto fisso
async function _proponiContrattoFisso(c, dopo) {
  try {
    const comps = getCompetenzeReparto().filter((k) => k.livello >= 1);
    if (!comps.length) return;
    const maxLv = Math.max.apply(
      null,
      comps.map((k) => parseInt(k.livello) || 0),
    );
    if (!maxLv || dopo < maxLv || c.impiego !== 'jolly') return;
    if (typeof _insertHrEvento === 'function')
      _insertHrEvento(c.nome, 'impiego', 'Tutti i livelli completati da jolly: valutare proposta di contratto fisso');
    const d = new Date();
    d.setDate(d.getDate() + 7);
    const scad =
      d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const r = await secPost('promemoria', {
      titolo: 'Valutare contratto fisso: ' + c.nome,
      descrizione:
        'Jolly con tutti i livelli di formazione completati (Livello ' +
        dopo +
        ' multidisciplinare). Da discutere con HR.',
      data_scadenza: scad,
      assegnato_a: '',
      creato_da: getOperatore(),
      ripetizione: null,
      reparto_dip: currentReparto,
    });
    if (r && r[0] && typeof promemoriaCache !== 'undefined') {
      promemoriaCache.push(r[0]);
      promemoriaCache.sort((a, b) => a.data_scadenza.localeCompare(b.data_scadenza));
      if (typeof aggiornaPromemoriaBadge === 'function') aggiornaPromemoriaBadge();
    }
    toast('Promemoria creato: valutare contratto fisso per ' + c.nome);
  } catch (e) {}
}

// ================================================================
// LIVELLI E PUNTI · helpers
// ================================================================
// LIVELLI: due letture della stessa scala (PianoRegole.livelloScala, unico calcolo)
//  - EFFETTIVO = gradino piu alto certificato: e il livello mostrato ovunque e quello che
//    usa il Piano (_pianoLivelloNelSettore). Se mancano gradini sotto e "parziale" (es. chi
//    arriva da un altro casino e fa subito cassa: L3 Cassa parziale, manca Sala, Reception).
//  - COMPLETO = tutte le competenze di livello <= n spuntate: SOLO per incentivi e passaggi
//    di livello (punti e premi per livello, messaggio "raggiunto il livello", Storico HR,
//    proposta di contratto fisso), che restano invariati: niente premi per gradini parziali.
function livelloScalaDi(c, rep) {
  return PianoRegole.livelloScala(getCompetenzeConfigAll()[rep || currentReparto] || [], (c && c.competenze) || {});
}
// livello COMPLETO (incentivi e passaggi di livello, vedi sopra); 0 se il settore non ha scala
function livelloDiCollaboratore(c, rep) {
  const s = livelloScalaDi(c, rep);
  return s ? s.completo : 0;
}
// livello EFFETTIVO (gradino piu alto certificato); 0 se nessuno o il settore non ha scala
function livelloEffettivoDi(c, rep) {
  const s = livelloScalaDi(c, rep);
  return s ? s.effettivo : 0;
}
// UNICA FORMATTAZIONE del livello in tutte le schermate: badge "L3 · Cassa" e, se mancano
// gradini sotto, "manca Sala, Reception" (opz.compatto: solo "incompleto", il
// resto nel title, per gli elenchi stretti). Al passaggio del mouse l elenco delle
// competenze comprese. opz.rep: settore (default quello aperto); opz.vuoto: cosa
// mostrare se il settore non ha scala (default niente).
function livelloEtichettaHtml(c, opz) {
  const o = opz || {};
  const rep = o.rep || currentReparto;
  const s = livelloScalaDi(c, rep);
  if (!s) return o.vuoto != null ? o.vuoto : '';
  if (!s.effettivo) return _lvBadge(0, rep);
  const manca = s.mancanti.map((k) => k.label).join(', ');
  const titolo =
    'Livello ' +
    s.effettivo +
    ' di ' +
    Math.max(_lvMaxReale(rep), s.effettivo) +
    ' della scala. Comprende: ' +
    s.comprese.map((k) => k.label + (k.certificata ? '' : ' (manca)')).join(', ') +
    (s.parziale ? '. Per il Piano vale comunque questo livello.' : '');
  let h = _lvBadge(s.effettivo, rep, titolo);
  if (s.parziale)
    h +=
      ' <span class="fz-lv-parz" title="' +
      _escAttr('Manca ' + manca + '. Per il Piano vale comunque ' + _lvSigla(s.effettivo, rep) + '.') +
      '">' +
      (o.compatto ? 'incompleto' : 'manca ' + escP(manca)) +
      '</span>';
  return h;
}
// stesso testo senza HTML (PDF, CSV): "L3 · Cassa · manca Sala, Reception"
function livelloEtichettaTesto(c, rep) {
  const r = rep || currentReparto;
  const s = livelloScalaDi(c, r);
  if (!s) return '-';
  if (!s.effettivo) return 'Senza livello';
  return _lvSigla(s.effettivo, r) + (s.parziale ? ' · manca ' + s.mancanti.map((k) => k.label).join(', ') : '');
}
function puntiTotali(nome, anno) {
  const a = anno || new Date().getFullYear();
  return getPuntiReparto()
    .filter((p) => p.collaboratore.toLowerCase() === nome.toLowerCase() && (p.data_evento || '').startsWith(String(a)))
    .reduce((s, p) => s + (parseInt(p.punti) || 0), 0);
}
function conteggioAzione(nome, azioneKey, anno) {
  const a = anno || new Date().getFullYear();
  return getPuntiReparto().filter(
    (p) =>
      p.collaboratore.toLowerCase() === nome.toLowerCase() &&
      p.azione === azioneKey &&
      (p.data_evento || '').startsWith(String(a)),
  ).length;
}
function prossimaSoglia(punti) {
  const soglie = getPuntiConfig()
    .soglie.slice()
    .sort((a, b) => a.punti - b.punti);
  return soglie.find((s) => punti < s.punti) || null;
}
function sogliePremiRaggiunti(nome, anno) {
  const tot = puntiTotali(nome, anno);
  return getPuntiConfig()
    .soglie.filter((s) => tot >= s.punti)
    .map((s) => s.premio);
}

// ================================================================
// PAGINA FORMAZIONE
// ================================================================
// ================================================================
// PROTOCOLLI DI FORMAZIONE (formulari ufficiali digitalizzati)
// Template Excel scaricabile -> il formatore compila (X sui punti svolti,
// voti 1-5 nella valutazione) -> import automatico: riconosce allievo,
// punti e voti, registra nello storico HR e a protocollo completo propone
// la certificazione della competenza (che abilita nel Piano di lavoro).
// Personalizzabili con l'impostazione 'formazione_protocolli'.
// ================================================================
const FORMAZIONE_PROTOCOLLI_DEFAULT = {
  slots: {
    sala: {
      titolo: 'FORMAZIONE TECNICA SLOT ATTENDANT (5 giorni)',
      punti: [
        [
          'FASE 1 · Ambientazione',
          'Visita Casinò',
          'Giro guidato, punti significativi, registrazione entrata/uscita e accesso ai locali',
        ],
        [
          'FASE 1 · Ambientazione',
          'Teoria',
          'Regolamento interno, meccanismi operativi, modelli comportamentali, Manuale Slot',
        ],
        [
          'FASE 1 · Ambientazione',
          'Turnazioni/Pause',
          'Procedure amministrative: foglio disponibilità, turnazione Slot',
        ],
        ['FASE 2 · Tecnica', 'Materiale in dotazione', 'Tessera Slot Attendant, chiavi, telefonino (numeri utili)'],
        ['FASE 2 · Tecnica', 'Nozioni tecniche', 'Struttura slot, menù interno, tipologia di macchine'],
        [
          'FASE 2 · Tecnica',
          'Risoluzione problematiche',
          'Messaggi di errore monitor, Ultrascreen (EGM locked, saldo tessera, controllo banconote)',
        ],
        [
          'FASE 2 · Tecnica',
          'Interventi per problemi',
          'Banconote non accreditate, Bill Reader, Bill Box, crediti spariti, contestazioni pagamenti',
        ],
        [
          'FASE 3 · Pratica',
          'Teoria LRD / CS',
          'Limiti LRD, ordinanza e responsabilità su RICICLAGGIO e CONCEZIONE SOCIALE',
        ],
        [
          'FASE 3 · Pratica',
          'Customer Care',
          'Comportamento in sala, clienti Maison, linguaggio non verbale, clienti difficili, riservazioni, oggetti/denaro trovati',
        ],
        ['FASE 3 · Pratica', 'Pagamenti', 'Progressive Jackpot, Cancel Credit, Short Pay, giochi, conteggio crediti'],
      ],
      valutazione: [
        'Conoscenza tipologie di macchine',
        'Conoscenza giochi',
        'Pagamenti Progressive',
        'Gestione problematiche tecniche',
        'Comportamento positivo e attivo con i clienti',
        'Procedure / Regolamentazione',
      ],
    },
    reception: {
      titolo: 'FORMAZIONE TECNICA RECEPTION',
      punti: [
        ['Formazione', 'Visita Casinò', 'Postazioni di lavoro, registrazione entrata/uscita e accesso ai locali'],
        [
          'Formazione',
          'Teoria',
          'Regolamento interno, meccanismi operativi, modelli comportamentali, Manuale Ricezione',
        ],
        [
          'Formazione',
          'Turnazioni/Pause',
          'Procedure amministrative: foglio ore, foglio disponibilità, turnazione Ricezione',
        ],
        ['Formazione', 'Programmi informatici', 'Programma REC, VETO, monitoraggi'],
        [
          'Guardaroba',
          'Gestione Guardaroba',
          'Chiavi Valet, biglietti Piazza Castello/Campo Marzio, dress code, accessori, oggetti smarriti, prenotazioni alberghi e ristorante',
        ],
        [
          'Controllo',
          'Controllo documenti',
          'Visitors, procedure, documenti validi, autenticità, Remark, limitazioni e divieti, Concezione Sociale e Sicurezza',
        ],
        ['Controllo', 'Centralino', 'Come si risponde, deviazioni chiamate, informazioni da comunicare'],
        [
          'Formazione',
          'Lugano Class',
          'Emissione/ristampa carta, informazioni al cliente, problematiche, collaborazione Marketing',
        ],
        [
          'Formazione',
          'Servizio al cliente',
          'Comunicazione verbale e non, problematiche, informazioni su giochi/carte/ristorante/eventi/orari',
        ],
        ['Formazione', 'Direttive aziendali', 'Direttive e procedure aziendali'],
      ],
      valutazione: [
        'Gestione guardaroba',
        'Controllo documenti',
        'Centralino e comunicazione',
        'Lugano Class',
        'Servizio al cliente',
        'Procedure / Regolamentazione',
      ],
    },
    cassa: {
      titolo: 'FORMAZIONE TECNICA CASSA',
      punti: [
        ['Formazione', 'Visita Casinò', 'Postazioni di lavoro, registrazione entrata/uscita e accesso ai locali'],
        ['Formazione', 'Teoria', 'Regolamento interno, meccanismi operativi, Manuale Cassa'],
        [
          'Formazione',
          'Turnazioni/Pause',
          'Procedure amministrative: foglio ore, foglio disponibilità, turnazione Casse',
        ],
        ['Formazione', 'Programmi informatici', 'Programma CASSA, programma LRD'],
        [
          'Pratica',
          'Apertura Cassa',
          'Procedura apertura Casinò (Back Office), conteggio e stesura valori, trapassi da/per il Back Office',
        ],
        [
          'Pratica',
          'Operazioni di Cassa',
          'Cambi valuta, denaro falso, cambi denominazione, cashless, handpay/progressive, short pay, assegni, carte di credito, bonifici, conti gettoni, fill e credit Live Game, Lugano Class',
        ],
        ['Pratica', 'Transazioni particolari', 'Tutte le transazioni del programma di cassa'],
        ['Pratica', 'Transazioni RICICLAGGIO', 'Tutte le transazioni del programma LRD'],
        ['Formazione', 'Ordinanza LRD / CS', 'Responsabilità del collaboratore su LRD e Concezione Sociale'],
        [
          'Pratica',
          'Chiusura Cassa',
          'Conteggio valori, passaggio intermedio col collega, procedura a chiusura Casinò',
        ],
      ],
      valutazione: [
        'Gestione apertura/chiusura cassa',
        'Stesura banconote/chip',
        'Conti gettoni',
        'Procedure SIP/Pagamenti Slot',
        'Assegni/Bonifici/Carte di Credito',
        'Transazioni di cassa',
        'Procedure / Regolamentazione',
      ],
    },
  },
};
const VALUTAZIONE_PERSONALE_STD = [
  'Comunicazione',
  'Capacità di apprendimento',
  'Resistenza allo stress',
  'Organizzazione',
  'Ruolo',
  'Atteggiamento',
  'Coinvolgimento',
  'Presenza (aspetto al lavoro)',
  'Puntualità',
  'Comportamento verso colleghi e superiori',
];
function getProtocolli() {
  let cfg = null;
  try {
    cfg = window._formazioneProtocolli || null;
  } catch (e) {}
  const base = FORMAZIONE_PROTOCOLLI_DEFAULT[currentReparto] || {};
  return cfg && cfg[currentReparto] ? Object.assign({}, base, cfg[currentReparto]) : base;
}
function _renderProtocolliCard() {
  const prot = getProtocolli();
  const chiavi = Object.keys(prot);
  const comps = getCompetenzeReparto();
  let h =
    '<div class="main-card"><div class="card-header">Schede di formazione da stampare</div><div style="padding:10px 16px">';
  h +=
    '<p style="font-size:var(--fs-sm,.8125rem);color:var(--muted);margin-bottom:8px">Sono i documenti Word originali di <b>Piano &gt; Moduli da stampare</b> (cartella <b>Formazione</b>): si aprono identici, si stampano e il formatore li compila e li firma con l\'allievo. Un formulario caricato o sostituito in quella cartella compare subito anche qui. Il foglio firmato si allega alla scheda del collaboratore (Allegati HR).</p>';
  // riempito dopo il disegno: i formulari si leggono dal database
  h += '<div id="prot-formulari" style="font-size:var(--fs-md,.875rem);color:var(--muted)">Carico i formulari...</div>';
  if (chiavi.length) {
    h +=
      '<details style="margin-top:12px"><summary style="cursor:pointer;font-size:var(--fs-sm,.8125rem);color:var(--muted)">Registro digitale in Excel (facoltativo): punti svolti e voti da importare</summary><p style="font-size:var(--fs-sm,.8125rem);color:var(--muted);margin:6px 0">Se il formatore preferisce segnare punti e voti al computer: scarica il registro, scrivi X sui punti svolti e i voti 1-5, poi reimportalo. Il sistema registra tutto nello storico HR e a registro completo propone la certificazione della competenza.</p>';
    chiavi.forEach((k) => {
      const c = comps.find((x) => x.key === k);
      h +=
        '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:6px 0"><b style="min-width:180px">' +
        escP(c ? c.label : k) +
        '</b><button class="btn-export" style="font-size:var(--fs-sm,.8125rem);padding:3px 10px" onclick="scaricaProtocolloExcel(\'' +
        k +
        '\')">Scarica registro Excel</button>' +
        '<button class="btn-export" style="font-size:var(--fs-sm,.8125rem);padding:3px 10px" onclick="document.getElementById(\'prot-file-' +
        k +
        '\').click()">Importa registro compilato</button><input type="file" id="prot-file-' +
        k +
        '" accept=".xlsx,.xls,.csv" style="display:none" onchange="importaProtocolloExcel(\'' +
        k +
        '\',this)"></div>';
    });
    h += '</details>';
  }
  h += '</div></div>';
  setTimeout(_protCaricaFormulari, 0);
  return h;
}
// formulari della cartella Formazione (Piano > Formulari) per competenza: lo
// stesso file, cosi le due parti si vedono uguali
const _PROT_PAROLE = [
  [/cass/i, /cass/i],
  [/(recep|ricez|^rec$)/i, /(recep|ricez)/i],
  [/(sala|slot)/i, /slot/i],
  [/accogl/i, /accogl/i],
  [/(^bo$|back)/i, /(back office|\bbo\b)/i],
  [/(^sup$|superv)/i, /superv/i],
];
async function _protCaricaFormulari() {
  const box = document.getElementById('prot-formulari');
  if (!box) return;
  let lista = [];
  try {
    lista =
      (await secGet(
        'piano_formulari?reparto_dip=eq.' + currentReparto + '&cartella=eq.Formazione&order=nome.asc&limit=100',
      )) || [];
  } catch (e) {
    box.textContent = 'Formulari non leggibili: ' + (e.message || e);
    return;
  }
  // i file servono gia caricati ad apriFormulario
  if (typeof _pianoFormulariCache !== 'undefined')
    lista.forEach((f) => {
      if (!_pianoFormulariCache.some((x) => x.id === f.id)) _pianoFormulariCache.push(f);
    });
  if (!lista.length) {
    box.innerHTML =
      'Nella cartella <b>Formazione</b> di Piano &gt; Moduli da stampare non ci sono ancora schede: caricale da lì (Carica formulario, cartella Formazione).';
    return;
  }
  const apri = (f) =>
    '<button class="btn-export" style="font-size:var(--fs-sm,.8125rem);padding:3px 10px" onclick="apriFormulario(' +
    Number(f.id) +
    ')">' +
    (String(f.estensione || '').startsWith('doc') ? 'Apri Word' : 'Apri') +
    '</button>';
  // per competenza: il formulario piu recente che le corrisponde
  const comps = getCompetenzeReparto();
  let h = '';
  const usati = new Set();
  comps.forEach((c) => {
    const regola = _PROT_PAROLE.find((x) => x[0].test(c.key) || x[0].test(c.label));
    if (!regola) return;
    const trovati = lista.filter((f) => regola[1].test(f.nome)).sort((a, b) => b.id - a.id);
    if (!trovati.length) return;
    trovati.forEach((f) => usati.add(f.id));
    h +=
      '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:6px 0;color:var(--ink)"><b style="min-width:180px">' +
      escP(c.label) +
      '</b>' +
      trovati
        .map((f, i) => (i ? '' : apri(f)) + (i ? '' : ' <span style="color:var(--muted)">' + escP(f.nome) + '</span>'))
        .join('') +
      (trovati.length > 1
        ? ' <span style="color:var(--muted)">· anche: ' +
          trovati
            .slice(1)
            .map(
              (f) =>
                '<a href="#" class="fz-link" onclick="apriFormulario(' +
                Number(f.id) +
                ');return false">' +
                escP(f.nome) +
                '</a>',
            )
            .join(', ') +
          '</span>'
        : '') +
      '</div>';
  });
  const altri = lista.filter((f) => !usati.has(f.id));
  if (altri.length)
    h +=
      '<div style="margin-top:10px;color:var(--ink)"><b>Altri formulari della cartella Formazione</b></div>' +
      altri
        .map(
          (f) =>
            '<div style="display:flex;gap:8px;align-items:center;margin:4px 0;color:var(--ink)">' +
            apri(f) +
            ' ' +
            escP(f.nome) +
            '</div>',
        )
        .join('');
  box.innerHTML = h;
}
async function scaricaProtocolloExcel(compKey) {
  if (!(await assicuraLibreria('xlsx'))) return;
  if (!window.XLSX) {
    toast('Libreria Excel non caricata');
    return;
  }
  const p = getProtocolli()[compKey];
  if (!p) return;
  const righe = [
    [p.titolo],
    [],
    ['ALLIEVO:', ''],
    ['FORMATORE:', ''],
    ['INIZIO FORMAZIONE:', ''],
    ['FORMAZIONE TERMINATA IL:', ''],
    [],
    ['N', 'ARGOMENTO', 'SVOLGIMENTO', 'FIRMA ALLIEVO per accettazione', 'SVOLTO (X)'],
  ];
  let faseCorrente = null;
  let numero = 0;
  p.punti.forEach((pt) => {
    if (pt[0] !== faseCorrente) {
      faseCorrente = pt[0];
      righe.push(['', faseCorrente.toUpperCase(), '', '', '']);
    }
    numero++;
    righe.push([numero, pt[1], pt[2], '', '']);
  });
  const ws = XLSX.utils.aoa_to_sheet(righe);
  ws['!cols'] = [{ wch: 4 }, { wch: 30 }, { wch: 75 }, { wch: 28 }, { wch: 10 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Protocollo');
  const rigV = [
    ['VALUTAZIONE FORMATORE'],
    ['insufficiente  1  2  3  4  5  eccellente · scrivere il voto nella colonna VOTO'],
    [],
    ['COMPETENZE TECNICHE', 'VOTO (1-5)'],
  ];
  (p.valutazione || []).forEach((v) => rigV.push([v, '']));
  rigV.push([]);
  rigV.push(['COMPETENZE PERSONALI E ATTITUDINE', 'VOTO (1-5)']);
  VALUTAZIONE_PERSONALE_STD.forEach((v) => rigV.push([v, '']));
  rigV.push([]);
  rigV.push(['GIUDIZIO COMPLESSIVO FORMATORE', '']);
  rigV.push(["VALUTAZIONE DELL'ALLIEVO SUL FORMATORE", '']);
  const wsV = XLSX.utils.aoa_to_sheet(rigV);
  wsV['!cols'] = [{ wch: 60 }, { wch: 12 }];
  XLSX.utils.book_append_sheet(wb, wsV, 'Valutazione');
  const comps = getCompetenzeReparto();
  const c = comps.find((x) => x.key === compKey);
  XLSX.writeFile(wb, 'Protocollo_' + (c ? c.label.replace(/[^A-Za-z0-9]+/g, '_') : compKey) + '.xlsx');
  logAzione('Protocollo scaricato', compKey);
}
// ALLIEVO del registro Excel: nome uguale (anche al contrario), altrimenti chi lo contiene. Con piu
// persone possibili si chiede (prima prendeva la prima dell elenco). undefined = nessuno, null = annullato
async function _protTrovaAllievo(allievo) {
  const parole = (t) => _compNomeNorm(t).split(' ').filter(Boolean);
  const cerca = parole(allievo);
  if (!cerca.length) return undefined;
  const attivi = (collaboratoriCache || []).filter((c) => c.attivo !== false);
  const uguali = attivi.filter((c) => parole(c.nome).sort().join(' ') === cerca.slice().sort().join(' '));
  let l = uguali.length ? uguali : attivi.filter((c) => cerca.every((p) => parole(c.nome).includes(p)));
  if (!l.length) l = attivi.filter((c) => cerca.every((p) => _compNomeNorm(c.nome).includes(p)));
  if (l.length < 2) return l[0];
  const scelta = await chiediScelta(
    'Nel registro c’è scritto «' + allievo + '». Chi è?',
    l.map((c) => ({ valore: String(c.id), etichetta: c.nome + ' · ' + repartoLabel(c.reparto_dip || 'slots') })),
    { titolo: 'Quale collaboratore?' },
  );
  return scelta ? l.find((c) => String(c.id) === scelta) : null;
}
async function importaProtocolloExcel(compKey, input) {
  if (!(await assicuraLibreria('xlsx'))) return;
  if (typeof puoModificare === 'function' && !puoModificare('gestione_competenze')) {
    toast('Non hai il permesso');
    input.value = '';
    return;
  }
  const file = input.files[0];
  input.value = '';
  if (!file || !window.XLSX) return;
  try {
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf);
    const dati = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
    // intestazione: ALLIEVO / FORMATORE / date
    let allievo = '';
    let formatore = '';
    let fine = '';
    dati.slice(0, 10).forEach((r) => {
      const et = String(r[0] || '').toUpperCase();
      if (et.startsWith('ALLIEVO')) allievo = String(r[1] || '').trim();
      if (et.startsWith('FORMATORE')) formatore = String(r[1] || '').trim();
      if (et.startsWith('FORMAZIONE TERMINATA')) fine = String(r[1] || '').trim();
    });
    const collab = await _protTrovaAllievo(allievo);
    if (collab === null) return;
    if (!collab) {
      toast('Allievo non riconosciuto: scrivi cognome e nome nella cella accanto ad ALLIEVO');
      return;
    }
    // punti svolti: righe dopo la testata N|FASE|...
    const iTesta = dati.findIndex((r) => String(r[0]).trim().toUpperCase() === 'N');
    let fatti = 0;
    let totale = 0;
    const mancanti = [];
    if (iTesta >= 0)
      dati.slice(iTesta + 1).forEach((r) => {
        if (isNaN(parseInt(r[0]))) return; // righe FASE o vuote
        totale++;
        const svoltoX =
          String(r[4] || '')
            .trim()
            .toUpperCase() === 'X' ||
          String(r[3] || '')
            .trim()
            .toUpperCase() === 'X';
        if (svoltoX) fatti++;
        else mancanti.push(String(r[1] || '').trim());
      });
    // valutazioni (secondo foglio, se presente)
    const voti = [];
    if (wb.SheetNames[1]) {
      const dv = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[1]], { header: 1, defval: '' });
      dv.forEach((r) => {
        const voto = parseInt(r[1]);
        const criterio = String(r[0] || '').trim();
        if (criterio && !isNaN(voto) && voto >= 1 && voto <= 5 && !criterio.toUpperCase().startsWith('COMPETENZE'))
          voti.push(criterio + ': ' + voto + '/5');
      });
    }
    const completo = totale > 0 && fatti === totale;
    if (
      !(await chiediConferma(
        'Protocollo ' +
          compKey.toUpperCase() +
          ' · ' +
          collab.nome +
          '\n\n• Punti svolti: ' +
          fatti +
          '/' +
          totale +
          (mancanti.length
            ? '\n• Mancano: ' + mancanti.slice(0, 4).join(', ') + (mancanti.length > 4 ? '...' : '')
            : '') +
          (formatore ? '\n• Formatore: ' + formatore : '') +
          (voti.length ? '\n• Valutazioni riconosciute: ' + voti.length : '') +
          '\n\nRegistrare nello storico HR?',
      ))
    )
      return;
    if (typeof _insertHrEvento === 'function') {
      const comps = getCompetenzeReparto();
      const cDef = comps.find((x) => x.key === compKey);
      await _insertHrEvento(
        collab.nome,
        'formazione',
        'Protocollo ' +
          (cDef ? cDef.label : compKey) +
          ': ' +
          fatti +
          '/' +
          totale +
          ' punti svolti' +
          (formatore ? ' · formatore: ' + formatore : '') +
          (fine ? ' · terminata il ' + fine : '') +
          (voti.length ? '\n' + voti.join('; ') : ''),
      );
    }
    logAzione('Protocollo importato', collab.nome + ' ' + compKey + ' ' + fatti + '/' + totale);
    if (completo && !(collab.competenze || {})[compKey]) {
      if (
        await chiediConferma(
          'Protocollo COMPLETO: certificare la competenza a ' +
            collab.nome +
            '? (lo abilita anche nel Piano di lavoro)',
        )
      ) {
        // come la spunta in tabella: chiede dei livelli sotto, Storico HR, punti e passaggio di livello
        await certificaCompetenzaDaPiano(collab.nome, compKey, true, { rep: currentReparto, formatore: formatore });
      }
    }
    toast('Protocollo registrato: ' + fatti + '/' + totale + ' punti' + (completo ? ' · completo' : ''));
    renderFormazione();
  } catch (e) {
    console.error(e);
    toastNonRiuscito('Protocollo NON letto', e);
  }
}

// Stesso ordine del piano (ordineCollabPiano: RESP in cima, poi l ordine trascinato a
// mano nel piano, poi SUP, BO, gli altri, jolly in fondo)
function _formOrdineComePiano(lista) {
  const per = {};
  lista.forEach((c) => (per[c.nome] = c));
  return ordineCollabPiano(
    lista.map((c) => c.nome),
    currentReparto,
  ).map((n) => per[n]);
}
async function _formCaricaOrdinePiano() {
  // l'ordine manuale del piano vive nell'imp 'piano_ordine_collab': se la pagina
  // Formazione viene aperta prima del Piano lo carico qui, poi ridisegno
  if (window._pianoOrdineCollab !== undefined || typeof getImp !== 'function') return;
  window._pianoOrdineCollab = {};
  try {
    const v = await getImp('piano_ordine_collab');
    if (v) window._pianoOrdineCollab = JSON.parse(v);
    if (Object.keys(window._pianoOrdineCollab).length) renderFormazione();
  } catch (e) {}
}
// ordinamento per colonna dello storico punti: 1° clic decrescente, poi si inverte
function formStoricoSort(campo) {
  const s0 = window._formStoricoSort || { campo: 'data_evento', dir: -1 };
  window._formStoricoSort = { campo: campo, dir: s0.campo === campo ? -s0.dir : -1 };
  renderFormazione();
}
// COMPETENZE NON COLLEGATE AL PIANO (solo amministratore): le competenze della scala che
// non aprono nessun gruppo di turni del settore (_pianoCompetenzeScollegate). Si avvisa
// solo se il settore ha turni nel Piano; se la configurazione del Piano non e ancora in
// memoria (Formazione aperta prima del Piano) la carico una volta e ridisegno.
let _fzCfgPianoChiesta = false;
function _fzAvvisoScollegate() {
  if (typeof _pianoCompetenzeScollegate !== 'function' || typeof pianoTurniCache === 'undefined') return '';
  if (!pianoTurniCache.length) {
    if (!_fzCfgPianoChiesta && typeof _pianoCaricaCfg === 'function') {
      _fzCfgPianoChiesta = true;
      _pianoCaricaCfg()
        .then(() => {
          if (pianoTurniCache.length) renderFormazione();
        })
        .catch(() => {});
    }
    return '';
  }
  const rep = currentReparto;
  if (!pianoTurniCache.some((t) => t.attivo !== false && _repartoDi(t) === rep)) return '';
  const scollegate = _pianoCompetenzeScollegate(rep);
  if (!scollegate.length) return '';
  return (
    '<div class="fz-avviso"><i class="icx icx-avviso"></i> <span>' +
    (scollegate.length === 1
      ? 'Per questo livello non è indicato quali turni può fare, quindi il Piano non lo usa: '
      : 'Per questi livelli non è indicato quali turni possono fare, quindi il Piano non li usa: ') +
    scollegate.map((k) => '<b>' + escP(k.label) + '</b>').join(', ') +
    '.</span> <button type="button" class="btn-secondario fz-btn-piccolo" onclick="fzApriConfigScala()">Indica i turni</button></div>'
  );
}
// PRIMO PASSO GUIDATO: settore con la scala vuota o con quasi tutti "Senza livello"
// (almeno 8 su 10 senza nessuna competenza di livello). Tre passi in ordine, con i pulsanti che li fanno; sparisce da solo
// quando la maggior parte delle persone ha un livello.
function _fzComeIniziare(comps, collabs, adm, puoProporre) {
  if (!adm && !puoProporre) return '';
  const scala = comps.filter((k) => (parseInt(k.livello) || 0) >= 1);
  const senza = collabs.filter((c) => livelloEffettivoDi(c) === 0).length;
  const quasiTutti = collabs.length > 0 && senza / collabs.length >= 0.8;
  if (scala.length && !quasiTutti) return '';
  const rep = currentReparto;
  const passo = (n, titolo, testo, azioni, fatto) =>
    '<li class="fz-inizio-passo' +
    (fatto ? ' fz-inizio-fatto' : '') +
    '"><span class="fz-num">' +
    (fatto ? '<i class="icx icx-check" aria-hidden="true"></i><span class="fz-sr">fatto</span>' : n) +
    '</span><div><b>' +
    titolo +
    '</b><span>' +
    testo +
    '</span>' +
    (azioni ? '<div class="fz-inizio-azioni">' + azioni + '</div>' : '') +
    '</div></li>';
  // il passo da fare e il pulsante pieno; un passo gia fatto resta rivedibile
  const p1 = adm
    ? scala.length
      ? '<button type="button" class="btn-secondario fz-btn-piccolo" onclick="fzApriConfigScala()">Rivedi la scala</button>'
      : '<button type="button" class="btn-add-tipo fz-btn-piccolo" onclick="fzApriConfigScala()">Imposta la scala dei livelli</button>'
    : '';
  const p2 =
    (puoProporre
      ? '<button type="button" class="btn-secondario fz-btn-piccolo" onclick="formLivelliDaTurni()">Proponi livelli in base ai turni fatti</button>'
      : '') +
    (adm
      ? '<label class="btn-secondario fz-btn-piccolo fz-inizio-file">Importa da Excel<input type="file" accept=".xlsx,.xls,.xlsm" class="fz-sr" onchange="formImportaMatrice(this,\'' +
        rep +
        '\')"></label>'
      : '');
  const p3 = senza
    ? '<button type="button" class="btn-secondario fz-btn-piccolo" onclick="fzFiltraLivello(\'0\')">Mostra chi è senza livello (' +
      senza +
      ')</button>'
    : '';
  return (
    '<section class="main-card fz-inizio" aria-labelledby="fz-inizio-titolo"><h3 id="fz-inizio-titolo">Come iniziare</h3>' +
    '<p>' +
    (scala.length
      ? senza +
        (senza === 1 ? ' persona su ' : ' persone su ') +
        collabs.length +
        ' in ' +
        escP(repartoLabel(rep)) +
        (senza === 1
          ? ' è ancora senza livello. Tre passi per classificarla:'
          : ' sono ancora senza livello. Tre passi per classificarle:')
      : 'Il settore ' + escP(repartoLabel(rep)) + ' non ha ancora una scala dei livelli. Tre passi per partire:') +
    '</p><ol class="fz-inizio-passi">' +
    passo(
      1,
      'Imposta la scala dei livelli',
      'L’ordine in cui si impara il lavoro: ogni livello comprende quelli sotto.' +
        (adm ? '' : ' La imposta l’amministratore.'),
      p1,
      scala.length > 0,
    ) +
    passo(
      2,
      'Dai i livelli alle persone',
      'Il programma propone i livelli guardando i turni fatti negli ultimi 12 mesi (decidi tu persona per persona), oppure li importi da un file Excel.',
      scala.length ? p2 : '',
      false,
    ) +
    passo(
      3,
      'Controlla chi resta senza livello',
      'Per chi rimane, metti le spunte a mano nella tabella qui sotto.',
      scala.length ? p3 : '',
      false,
    ) +
    '</ol></section>'
  );
}
// SCHEDE: competenze, formazione, punti e premi, riservato HR. Una scheda vuota (permesso che manca,
// incentivi spenti) non compare; l ultima aperta si ricorda
const _FZ_SCHEDE = [
  ['comp', 'Competenze'],
  ['form', 'Formazione'],
  ['premi', 'Punti e premi'],
  ['hr', 'Riservato HR'],
];
function _fzSchedaAperta(sez) {
  const ci = _FZ_SCHEDE.map((x) => x[0]).filter((k) => !sez || sez[k]);
  const v = window._fzScheda || localStorage.getItem('fz_scheda') || 'comp';
  return ci.includes(v) ? v : ci[0];
}
function _fzSchedeHtml(sez) {
  const aperta = _fzSchedaAperta(sez);
  const ci = _FZ_SCHEDE.filter((x) => sez[x[0]]);
  return (
    (ci.length > 1
      ? '<div class="fz-schede" role="tablist" aria-label="Formazione e competenze">' +
        ci
          .map(
            ([k, nome]) =>
              '<button type="button" role="tab" id="fz-tab-' +
              k +
              '" aria-controls="fz-pan-' +
              k +
              '" aria-selected="' +
              (k === aperta) +
              '"' +
              (k === aperta ? '' : ' tabindex="-1"') +
              ' onclick="fzScheda(\'' +
              k +
              '\')" onkeydown="_fzSchedeTasti(event)">' +
              nome +
              '</button>',
          )
          .join('') +
        '</div>'
      : '') +
    ci
      .map(
        ([k]) =>
          '<div role="tabpanel" id="fz-pan-' +
          k +
          '" aria-labelledby="fz-tab-' +
          k +
          '"' +
          (k === aperta ? '' : ' hidden') +
          '>' +
          sez[k] +
          '</div>',
      )
      .join('')
  );
}
function fzScheda(k) {
  if (!document.getElementById('fz-pan-' + k)) return;
  window._fzScheda = k;
  try {
    localStorage.setItem('fz_scheda', k);
  } catch (e) {}
  _FZ_SCHEDE.forEach(([x]) => {
    const pan = document.getElementById('fz-pan-' + x);
    const tab = document.getElementById('fz-tab-' + x);
    if (pan) pan.hidden = x !== k;
    if (tab) {
      tab.setAttribute('aria-selected', x === k ? 'true' : 'false');
      if (x === k) tab.removeAttribute('tabindex');
      else tab.tabIndex = -1;
    }
  });
}
// frecce destra e sinistra fra le schede
function _fzSchedeTasti(e) {
  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
  const l = [...e.target.parentNode.querySelectorAll('[role="tab"]')];
  const n = l[(l.indexOf(e.target) + (e.key === 'ArrowRight' ? 1 : -1) + l.length) % l.length];
  e.preventDefault();
  fzScheda(n.id.replace('fz-tab-', ''));
  n.focus();
}
// gli affiancamenti (formazione sui turni) si pianificano nel Piano: da qui solo la strada
function _fzAffiancamentiCard() {
  if (typeof pianoTabVisibile !== 'function' || !pianoTabVisibile('formazioni')) return '';
  if (typeof isVis === 'function' && !isVis('piano')) return '';
  return (
    '<div class="main-card"><div class="card-header">Affiancamenti sul lavoro</div><div class="fz-rimando"><span>Un affiancamento mette l’allievo nei turni insieme a un formatore. Si prepara nel Piano di lavoro; quando finisce, la competenza si aggiorna qui.</span>' +
    '<button type="button" class="btn-secondario" onclick="fzVaiAffiancamenti()">Apri gli affiancamenti</button></div></div>'
  );
}
function fzVaiAffiancamenti() {
  if (typeof _pianoVaiAlSettore === 'function') _pianoVaiAlSettore(currentReparto);
  _pianoTab = 'formazioni';
  switchPage('piano');
}
function renderFormazione() {
  const el = document.getElementById('formazione-content');
  if (!el) return;
  const adm = isAdmin();
  const puoPunti = typeof puoModificare === 'function' ? puoModificare('gestione_punti') : adm;
  const puoComp = typeof puoModificare === 'function' ? puoModificare('gestione_competenze') : adm;
  // incentivi spenti: niente colonna Punti, assegnazione, traguardi e punti delle formazioni
  const incVis = incentiviVisibili();
  incentiviAggiornaTesti();
  const comps = getCompetenzeReparto();
  _formCaricaOrdinePiano();
  // anche chi COPRE questo settore da un altro (reparti extra / copertura, es. un collaboratore
  // degli Slots che copre il Valet): la competenza del settore va certificata qui, altrimenti
  // il Piano non lo considera mai abilitato ai turni di questo settore
  const _copre = collaboratoriCache.filter(
    (c) =>
      c.attivo !== false &&
      !getCollaboratoriReparto().includes(c) &&
      typeof _pianoAppartieneAlReparto === 'function' &&
      _pianoAppartieneAlReparto(c, currentReparto),
  );
  // solo chi e in servizio: la fine contratto gia passata (ultimo giorno di lavoro prima di
  // oggi) non conta fra i "collaboratori attivi" ne nei conteggi per livello (C26), come
  // benessere e organico dalla v461
  const _oggiFz = dataLocaleISO(new Date());
  const _inServizioFz = (c) => !c.data_fine_rapporto || String(c.data_fine_rapporto).substring(0, 10) >= _oggiFz;
  const collabs = _formOrdineComePiano(
    getCollaboratoriReparto()
      .filter((c) => c.attivo !== false)
      .concat(_copre)
      .filter(_inServizioFz),
  );
  // COMANDI IN TESTA: configurazione della scala del settore aperto e proposta dai turni
  const puoProporre = adm || (typeof puoModificare === 'function' && puoModificare('gestione_formazioni'));
  // con il riquadro "Come iniziare" i comandi stanno nei suoi passi: niente doppioni sopra
  let html = _fzComeIniziare(comps, collabs, adm, puoProporre);
  if (!html && (adm || puoProporre))
    html +=
      '<div class="fz-comandi">' +
      (adm
        ? '<button class="btn-add-tipo" onclick="fzApriConfigScala()"><i class="icx icx-settings"></i> Imposta livelli e specialità</button>'
        : '') +
      (puoProporre
        ? '<button class="btn-secondario" onclick="formLivelliDaTurni()" title="Guarda i turni fatti negli ultimi 12 mesi (e il piano già scritto): chi lavora in un’area per cui non risulta formato viene proposto per quel livello. Nulla cambia senza la tua conferma.">Proponi livelli in base ai turni fatti</button>'
        : '') +
      '</div>';
  if (adm) html += _fzAvvisoScollegate();
  // PUNTI DA APPROVARE (punti-proposte.js): proposte di chi non gestisce i punti
  const daApprovare = typeof puntiProposteCardHtml === 'function' ? puntiProposteCardHtml() : '';
  // PERSONE PER LIVELLO: una sola riga, ogni persona contata una volta al gradino piu alto
  // certificato (il livello effettivo, quello del Piano); chi ha la scala parziale e contato
  // anche a parte in "Scala incompleta". I totali per competenza stanno in fondo alla matrice.
  const lvMax = _lvMaxReale();
  const perLivello = {};
  let incompleti = 0;
  collabs.forEach((c) => {
    const sc = livelloScalaDi(c);
    const lv = sc ? sc.effettivo : 0;
    perLivello[lv] = (perLivello[lv] || 0) + 1;
    if (sc && sc.parziale) incompleti++;
  });
  const filtroLv = window._fzFiltroLv == null ? '' : String(window._fzFiltroLv);
  const chip = (val, contenuto, n, cls, title) =>
    '<button type="button" class="fz-conta' +
    (cls ? ' ' + cls : '') +
    (filtroLv === String(val) ? ' attivo' : '') +
    '" onclick="fzFiltraLivello(\'' +
    val +
    '\')" title="' +
    _escAttr(title || 'Mostra nella tabella solo queste persone') +
    '">' +
    contenuto +
    '<b>' +
    n +
    '</b></button>';
  const conLivelli = comps.some((k) => (parseInt(k.livello) || 0) >= 1);
  html +=
    '<div class="main-card fz-persone"><div class="fz-persone-testa"><span class="fz-persone-titolo">Persone per livello</span>' +
    '<span class="fz-persone-tot">' +
    collabs.length +
    ' collaboratori attivi' +
    (filtroLv !== ''
      ? ' · <a href="#" onclick="fzFiltraLivello(\'\');return false">mostra tutti</a>'
      : ' · clicca un livello per vedere solo quelle persone') +
    '</span></div><div class="fz-persone-riga">';
  if (conLivelli) {
    html += chip(
      '0',
      '<span class="fz-lv fz-lv-nessuno">Senza livello</span>',
      perLivello[0] || 0,
      (perLivello[0] || 0) > 0 ? 'fz-conta-avviso' : '',
      'Persone senza nessuna competenza di livello certificata: da classificare',
    );
    for (let l = 1; l <= lvMax; l++) {
      if (!_lvCompetenzeDi(l).length) continue; // gradino vuoto (es. L1, L2, L4 senza L3)
      html += chip(
        String(l),
        _lvBadge(l),
        perLivello[l] || 0,
        '',
        'Persone il cui livello più alto è ' + _lvSigla(l) + (l === lvMax ? ' (ultimo della scala)' : ''),
      );
    }
    if (incompleti)
      html += chip(
        'inc',
        '<span class="fz-lv-lacuna"><i class="icx icx-avviso"></i> Manca un livello sotto</span>',
        incompleti,
        'fz-conta-avviso',
        'Hanno un livello alto ma ne manca uno sotto: per il Piano vale comunque il più alto',
      );
  } else
    html +=
      '<span class="fz-vuoto">Questo settore non ha ancora una scala dei livelli.' +
      (adm ? ' Usa <b>Imposta livelli e specialità</b> qui sopra.' : '') +
      '</span>';
  html += '</div></div>';

  // CHI SA FARE COSA (tabella)
  html += '<div class="main-card"><div class="card-header"><span>Chi sa fare cosa</span></div>';
  html +=
    '<div class="filters fz-barra"><div class="filter-group filter-cerca"><span class="filter-label">Cerca</span><input type="text" id="form-matr-cerca" class="campo-cerca" placeholder="Cerca collaboratore..." aria-label="Cerca collaboratore" value="' +
    _escAttr(window._fzCerca || '') +
    '" oninput="window._fzCerca=this.value;_filtraMatrice()"></div>' +
    '<div class="export-btns"><button class="btn-export" onclick="esportaMatriceCSV()">CSV</button><button class="btn-export btn-export-pdf" onclick="esportaMatricePDF()">PDF</button></div></div>';
  // colonna colorata come i turni di quel gruppo nel piano (Sala, Rec, ...)
  const coloreComp = (key) => {
    try {
      const g = (typeof _pianoCompetenzeGruppi === 'function' ? _pianoCompetenzeGruppi() : {})[key];
      return (typeof PIANO_COLORI_GRUPPO !== 'undefined' ? PIANO_COLORI_GRUPPO : {})[g] || '';
    } catch (e) {
      return '';
    }
  };
  const scala = comps.filter((k) => (parseInt(k.livello) || 0) >= 1);
  const special = comps.filter((k) => !(parseInt(k.livello) || 0));
  html +=
    '<div class="fz-matrice-scroll"><table class="collab-table fz-matrice" id="matrice-competenze"><thead>' +
    (scala.length && special.length
      ? '<tr class="fz-gruppi"><th></th><th colspan="' +
        scala.length +
        '" class="fz-gruppo-scala">Scala dei livelli <span>dal primo all’ultimo</span></th><th colspan="' +
        special.length +
        '" class="fz-gruppo-spec">Specialità <span>senza livello</span></th><th class="fz-col-livello"></th>' +
        (incVis ? '<th></th>' : '') +
        '</tr>'
      : '') +
    '<tr><th>Collaboratore</th>';
  comps.forEach((k) => {
    const cc = coloreComp(k.key);
    const lvK = parseInt(k.livello) || 0;
    // sotto il nome si scrive il livello SOLO quando dice qualcosa in piu (livello con piu
    // competenze o nome scelto a mano): niente "CR 1 L1"
    const nomeLv = lvK ? livelloNome(lvK) : '';
    const sotto = lvK && nomeLv !== k.label ? 'livello ' + nomeLv : !lvK && !scala.length ? 'specialità' : '';
    html +=
      '<th class="num' +
      (lvK ? '' : ' fz-col-spec') +
      '"' +
      (cc ? ' style="background:' + cc + ' !important;color:' + _briefTestoSu(cc) + '"' : '') +
      ' title="' +
      _escAttr(lvK ? 'Livello ' + lvK + ' della scala' : 'Specialità: non conta per il livello') +
      '">' +
      escP(k.label) +
      (sotto ? '<span class="fz-th-sotto">' + escP(sotto) + '</span>' : '') +
      '</th>';
  });
  html +=
    '<th class="fz-col-livello">Livello</th>' +
    (incVis ? '<th class="num">Punti ' + new Date().getFullYear() + '</th>' : '') +
    '</tr></thead><tbody>';
  collabs.forEach((c) => {
    const sc = livelloScalaDi(c);
    const lv = sc ? sc.effettivo : 0;
    const pts = puntiTotali(c.nome);
    const ne = _jsArg(c.nome);
    html +=
      '<tr data-matr-nome="' +
      escP(c.nome).toLowerCase() +
      '" data-lv="' +
      lv +
      '"' +
      (sc && sc.parziale ? ' data-inc="1"' : '') +
      '><td><span class="entry-name" onclick="apriSchedaCollaboratore(\'' +
      ne +
      '\')"><strong>' +
      escP(c.nome) +
      '</strong></span>' +
      (_copre.includes(c)
        ? ' <span class="mini-badge" style="background:var(--pieno-azzurro,#2a7ab0);font-size:var(--fs-sm,.8125rem)" title="Appartiene a un altro settore e copre anche questo">copre da ' +
          escP(repartoLabel(c.reparto_dip || 'slots')) +
          '</span>'
        : '') +
      (c.impiego
        ? ' <span class="mini-badge" style="background:' +
          (c.impiego === 'fisso' ? '#1a7a6d' : '#e67e22') +
          ';font-size:var(--fs-sm,.8125rem)">' +
          (c.impiego === 'fisso' ? 'Fisso' : 'Jolly') +
          '</span>'
        : '') +
      (c.categoria && typeof puoVedereCategorie === 'function' && puoVedereCategorie()
        ? ' <span class="mini-badge" style="background:var(--accent2);font-size:var(--fs-sm,.8125rem)">' +
          c.categoria +
          '&ordf;</span>'
        : '') +
      '<span class="fz-lv-tel">' +
      livelloEtichettaHtml(c, { compatto: true }) +
      '</span></td>';
    comps.forEach((k) => {
      const on = (c.competenze || {})[k.key] === true;
      const cc2 = coloreComp(k.key);
      html +=
        '<td class="num' +
        (parseInt(k.livello) || 0 ? '' : ' fz-col-spec') +
        '" data-comp="' +
        escP(k.key) +
        '"' +
        (cc2 ? ' style="background:' + cc2 + '40"' : '') +
        '><input type="checkbox" ' +
        (on ? 'checked ' : '') +
        (puoComp ? '' : 'disabled ') +
        'aria-label="' +
        _escAttr(k.label + ' · ' + c.nome) +
        '" onchange="toggleCompetenza(' +
        c.id +
        ",'" +
        k.key +
        '\',this)" style="width:18px;height:18px;accent-color:#2c6e49;cursor:' +
        (puoComp ? 'pointer' : 'default') +
        '"></td>';
    });
    html +=
      '<td class="num fz-col-livello">' +
      livelloEtichettaHtml(c) +
      '</td>' +
      (incVis
        ? '<td class="num"><strong style="color:' +
          (pts < 0 ? 'var(--accent)' : 'var(--accent2)') +
          '">' +
          pts +
          '</strong></td>'
        : '') +
      '</tr>';
  });
  html += '</tbody>';
  // totali per competenza: quante persone la sanno fare (prima erano riquadri in alto
  // mescolati ai livelli e sembravano in conflitto con i conteggi per livello)
  if (comps.length)
    html +=
      '<tfoot><tr><th>Persone che lo sanno fare</th>' +
      comps
        .map(
          (k) =>
            '<td class="num' +
            (parseInt(k.livello) || 0 ? '' : ' fz-col-spec') +
            '">' +
            collabs.filter((c) => (c.competenze || {})[k.key] === true).length +
            '</td>',
        )
        .join('') +
      '<td class="fz-col-livello"></td>' +
      (incVis ? '<td></td>' : '') +
      '</tr></tfoot>';
  html += '</table></div></div>';
  // LE SCHEDE DELLA PAGINA (titolare 30/12/2026): prima nove riquadri uno sotto l altro
  const sez = { comp: html, form: '', premi: '', hr: '' };
  html = '';

  // PUNTI · assegnazione rapida + registro, TRAGUARDI E PREMI: solo con gli incentivi accesi
  if (incVis) {
    html += '<div class="main-card"><div class="card-header">Assegna punti e storico</div><div class="form-area">';
    if (puoPunti) {
      const cfg = getPuntiConfig();
      // classe con la sua regola per il telefono: lo stile scritto qui vinceva sulla regola del
      // telefono e Nota e "+ Assegna" finivano fuori dallo schermo (controllo C, C13)
      html += '<div class="form-row fz-punti-assegna">';
      html +=
        '<div class="field"><label>Collaboratore</label><select id="pt-collab" style="padding:10px">' +
        collabs.map((c) => '<option>' + escP(c.nome) + '</option>').join('') +
        '</select></div>';
      html +=
        '<div class="field"><label>Azione</label><select id="pt-azione" style="padding:10px">' +
        cfg.azioni
          .map(
            (a) =>
              '<option value="' +
              escP(a.key) +
              '">' +
              escP(a.label) +
              ' (' +
              (a.punti > 0 ? '+' : '') +
              a.punti +
              ')</option>',
          )
          .join('') +
        '<option value="manuale">Punti manuali...</option></select></div>';
      html +=
        '<div class="field"><label>Nota (opzionale)</label><input type="text" id="pt-nota" placeholder="Es: copertura turno del 15/08 per..."></div>';
      html += '<button class="btn-add-tipo" onclick="assegnaPuntiRapido()">+ Assegna</button></div>';
      html +=
        '<p style="color:var(--muted);font-size:var(--fs-sm,.8125rem);margin-top:6px">I punti si guadagnano con azioni positive (coperture, formazione, apprezzamenti). Le malattie NON tolgono mai punti: solo il rifiuto esplicito di una disponibilità richiesta può essere conteggiato, se configurato.</p>';
    } else {
      html +=
        '<p style="color:var(--muted);font-size:var(--fs-md,.875rem)">I punti vengono assegnati dal responsabile.</p>';
    }
    html += '</div>';
    // registro eventi punti: cerca per nome/voce + ordinamento
    const cercaSt = ((window._formStoricoCerca || '') + '').toLowerCase();
    const srtF = window._formStoricoSort || { campo: 'data_evento', dir: -1 };
    let eventi = getPuntiReparto();
    if (cercaSt)
      eventi = eventi.filter((p) =>
        ((p.collaboratore || '') + ' ' + (p.azione || '') + ' ' + (p.descrizione || ''))
          .toLowerCase()
          .includes(cercaSt),
      );
    eventi = eventi.slice().sort((a, b) => {
      const d =
        srtF.campo === 'punti'
          ? srtF.dir * ((a.punti || 0) - (b.punti || 0))
          : srtF.dir * String(a[srtF.campo] || '').localeCompare(String(b[srtF.campo] || ''));
      return d || (b.data_evento || '').localeCompare(a.data_evento || '');
    });
    eventi = eventi.slice(0, cercaSt ? 200 : 60);
    html += '<div style="padding:0 16px 16px">';
    html +=
      '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px">' +
      '<input type="text" value="' +
      _escAttr(window._formStoricoCerca || '') +
      '" placeholder="Cerca nome o voce nello storico..." onchange="window._formStoricoCerca=this.value;renderFormazione()" class="campo-cerca"></div>';
    if (!eventi.length) html += '<p style="color:var(--muted);padding:10px">Nessun punto assegnato finora.</p>';
    else {
      const thSort = (campo, label, cls) =>
        '<th' +
        (cls ? ' class="' + cls + '"' : '') +
        ' style="cursor:pointer" title="Clicca per ordinare" onclick="formStoricoSort(\'' +
        campo +
        '\')">' +
        label +
        (srtF.campo === campo
          ? srtF.dir === 1
            ? ' &#9650;'
            : ' &#9660;'
          : ' <span style="opacity:.35">&#8597;</span>') +
        '</th>';
      html +=
        '<div class="fz-punti-storico"><table class="collab-table"><thead><tr>' +
        thSort('data_evento', 'Data') +
        thSort('collaboratore', 'Collaboratore') +
        thSort('punti', 'Punti', 'num') +
        thSort('azione', 'Azione') +
        thSort('descrizione', 'Nota') +
        thSort('operatore', 'Da') +
        (adm ? '<th></th>' : '') +
        '</tr></thead><tbody>';
      const azLabels = { premio: 'Premio consegnato', premio_attesa: 'In attesa premio' };
      getPuntiConfig().azioni.forEach((a) => (azLabels[a.key] = a.label));
      eventi.forEach((p) => {
        html +=
          '<tr><td style="white-space:nowrap">' +
          new Date(p.data_evento + 'T12:00:00').toLocaleDateString('it-IT') +
          '</td><td><strong>' +
          escP(p.collaboratore) +
          '</strong></td><td class="num"><strong style="color:' +
          (p.punti < 0 ? 'var(--accent)' : p.punti > 0 ? 'var(--c-verde,#2c6e49)' : 'var(--muted)') +
          '">' +
          (p.punti > 0 ? '+' : '') +
          p.punti +
          '</strong></td><td>' +
          escP(azLabels[p.azione] || p.azione) +
          '</td><td style="color:var(--muted);font-size:var(--fs-md,.875rem)">' +
          escP(p.descrizione || '') +
          '</td><td style="color:var(--muted);font-size:var(--fs-sm,.8125rem)">' +
          escP(p.operatore || '') +
          '</td>' +
          (adm
            ? '<td><button class="btn-act del" onclick="eliminaPuntiEvento(' +
              p.id +
              ')" style="font-size:var(--fs-sm,.8125rem)" title="Elimina questi punti" aria-label="Elimina questi punti di ' +
              _escAttr(p.collaboratore) +
              '">Elimina</button></td>'
            : '') +
          '</tr>';
      });
      html += '</tbody></table></div>';
    }
    html += '</div></div>';

    sez.premi = html;
    html = '';
    // PUNTI E PREMI RAGGIUNTI
    const cfgP = getPuntiConfig();
    html +=
      '<div class="main-card"><div class="card-header" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">Punti e premi raggiunti' +
      (adm || puoPunti
        ? '<span class="fz-report">Report PDF dell’anno <select id="ri-anno" aria-label="Anno del report" style="padding:4px;border:1px solid var(--line);border-radius:2px;background:var(--paper);color:var(--ink);font-size:var(--fs-sm,.8125rem)">' +
          [0, 1, 2, 3]
            .map((d) => {
              const a = new Date().getFullYear() - d;
              return '<option value="' + a + '">' + a + '</option>';
            })
            .join('') +
          '</select><button class="btn-export btn-export-pdf" onclick="esportaReportIncentiviPDF()" style="font-size:var(--fs-sm,.8125rem);padding:4px 12px">Apri</button></span>'
        : '') +
      '</div><div style="padding:16px">';
    html +=
      '<p style="color:var(--muted);font-size:var(--fs-md,.875rem);margin-bottom:10px">Soglie punti: ' +
      cfgP.soglie.map((s) => '<strong>' + s.punti + '</strong> = ' + escP(s.premio)).join(' · ') +
      ' · Passaggio livello: ' +
      Object.entries(premiLivelloDelSettore(currentReparto, cfgP))
        .map(([l, p]) => escP(livelloSigla(l)) + ' = ' + escP(p))
        .join(' · ') +
      '</p>';
    // limiti mensili: consegnati/limite del mese corrente + attese con priorità
    const soglieConLimite = cfgP.soglie.filter((s) => parseInt(s.limite_mese) > 0);
    const attese = _attesePremi();
    if (soglieConLimite.length || attese.length) {
      const ymCorr = oggiLocale().substring(0, 7);
      html +=
        '<div style="padding:8px 12px;background:var(--paper2);border:1px solid var(--line);border-radius:3px;margin-bottom:12px">';
      if (soglieConLimite.length) {
        html +=
          '<p style="font-size:var(--fs-sm,.8125rem);margin:0 0 4px"><strong>Premi del mese:</strong> ' +
          soglieConLimite
            .map((s) => {
              const usati = _consegnatiMesePremio(s.premio, ymCorr);
              const lim = parseInt(s.limite_mese);
              const pieno = usati >= lim;
              const inv = s.inventario ? (cfgP.inventario.find((i) => i.nome === s.inventario) || {}).qta : null;
              return (
                escP(s.premio) +
                ' <strong style="color:' +
                (pieno ? 'var(--accent)' : 'var(--c-verde,#2c6e49)') +
                '">' +
                usati +
                '/' +
                lim +
                '</strong>' +
                (pieno ? ' (esaurito)' : '') +
                (inv != null ? ' · magazzino: ' + inv : '')
              );
            })
            .join(' &nbsp;·&nbsp; ') +
          '</p>';
      }
      if (attese.length) {
        html +=
          '<p style="font-size:var(--fs-sm,.8125rem);margin:0"><strong>In attesa (priorità dal mese dopo):</strong></p>' +
          attese
            .map((a) => {
              const prem = (a.descrizione || '').replace(/^In attesa premio:\s*/i, '');
              return (
                '<div style="font-size:var(--fs-sm,.8125rem);display:flex;align-items:center;gap:8px;padding:2px 0">' +
                '<span>&#9203; <strong>' +
                escP(a.collaboratore) +
                '</strong> · ' +
                escP(prem) +
                ' <span style="color:var(--muted)">(dal ' +
                new Date((a.data_evento || '') + 'T12:00:00').toLocaleDateString('it-IT') +
                ')</span></span>' +
                (adm || puoPunti
                  ? '<button class="btn-export" style="font-size:var(--fs-sm,.8125rem);padding:2px 10px" onclick="registraPremioConsegnato(\'' +
                    _jsArg(a.collaboratore) +
                    "','" +
                    _jsArg(prem) +
                    '\')">Consegna ora</button>'
                  : '') +
                '</div>'
              );
            })
            .join('');
      }
      html += '</div>';
    }
    const conPunti = collabs
      .map((c) => ({
        nome: c.nome,
        c: c,
        punti: puntiTotali(c.nome),
        lv: livelloEffettivoDi(c),
      }))
      .filter((x) => x.punti !== 0 || x.lv > 0)
      .sort((a, b) => b.punti - a.punti);
    if (!conPunti.length) html += '<p style="color:var(--muted)">Nessun traguardo in corso.</p>';
    else {
      // solo chi ha punti: 40 righe a zero nascondevano chi ne ha
      const mostrati = window._fzPremiTutti ? conPunti : conPunti.filter((x) => x.punti !== 0);
      if (!mostrati.length) html += '<p class="fz-vuoto">Nessuno ha ancora punti quest’anno.</p>';
      const maxS = cfgP.soglie.length ? Math.max(...cfgP.soglie.map((s) => s.punti)) : 100;
      mostrati.forEach((x) => {
        const next = prossimaSoglia(x.punti);
        const raggiunti = sogliePremiRaggiunti(x.nome);
        const pct = Math.max(0, Math.min(100, Math.round((x.punti / maxS) * 100)));
        const mancano = next ? next.punti - x.punti : 0;
        html +=
          '<div class="fz-premio"><strong>' +
          escP(x.nome) +
          '</strong><span>' +
          livelloEtichettaHtml(x.c, { compatto: true }) +
          '</span><span class="fz-premio-punti">' +
          x.punti +
          (Math.abs(x.punti) === 1 ? ' punto' : ' punti') +
          '</span><div class="budget-bar"><div class="budget-bar-fill" style="width:' +
          pct +
          '%;background:var(--accent2)"></div></div><span class="fz-premio-esito">' +
          (raggiunti.length ? '<b><i class="icx icx-trofeo"></i> ' + raggiunti.map(escP).join(', ') + '</b> ' : '') +
          (next
            ? (mancano === 1 ? 'Manca 1 punto: ' : 'Mancano ' + mancano + ' punti: ') + escP(next.premio)
            : cfgP.soglie.length
              ? 'Tutti i premi raggiunti'
              : '') +
          '</span></div>';
      });
      const aZero = conPunti.filter((x) => x.punti === 0).length;
      if (aZero)
        html +=
          '<button type="button" class="btn-secondario fz-btn-piccolo" style="margin-top:12px" onclick="window._fzPremiTutti=!window._fzPremiTutti;renderFormazione()">' +
          (window._fzPremiTutti ? 'Mostra solo chi ha punti' : 'Mostra anche chi non ha punti (' + aZero + ')') +
          '</button>';
    }
    html += '</div></div>';
    sez.premi = html + sez.premi;
    html = '';
  }

  // REGISTRA FORMAZIONE SVOLTA (admin o permesso gestione_formazioni: es. supervisor)
  const puoForm = adm || (typeof puoModificare === 'function' && puoModificare('gestione_formazioni'));
  if (puoForm) {
    html +=
      '<div class="main-card"><div class="card-header">Registra un corso o una formazione</div><div class="form-area">';
    html +=
      '<div class="form-row" style="grid-template-columns:1fr 1.4fr 1fr auto auto;gap:10px;align-items:flex-end">';
    html +=
      '<div class="field"><label>Collaboratore</label><select id="frm-collab" style="padding:10px">' +
      collabs.map((c) => '<option>' + escP(c.nome) + '</option>').join('') +
      '</select></div>';
    html +=
      '<div class="field"><label>Corso o formazione</label><input type="text" id="frm-desc" placeholder="Es: corso di primo soccorso, formazione Reception..."></div>';
    html +=
      '<div class="field"><label>Formatore</label><input type="text" id="frm-formatore" value="' +
      _escAttr(getOperatore() || '') +
      '"></div>';
    html +=
      '<div class="field"><label>Data</label><input type="date" id="frm-data" value="' +
      oggiLocale() +
      '" style="padding:10px"></div>';
    html += '<button class="btn-add-tipo" onclick="registraFormazioneSvolta()">+ Registra</button></div>';
    if (puoPunti && incVis) {
      const azF = getPuntiConfig().azioni.find((a) => a.key === 'sessione_formativa');
      html +=
        '<label style="display:flex;align-items:center;gap:6px;font-size:var(--fs-sm,.8125rem);color:var(--muted);margin-top:8px;cursor:pointer"><input type="checkbox" id="frm-punti" checked> Assegna anche i punti "Sessione formativa completata"' +
        (azF ? ' (+' + azF.punti + ')' : '') +
        '</label>';
      const azFmt = getPuntiConfig().azioni.find((a) => a.key === 'formatore');
      html +=
        '<label style="display:flex;align-items:center;gap:6px;font-size:var(--fs-sm,.8125rem);color:var(--muted);margin-top:4px;cursor:pointer"><input type="checkbox" id="frm-punti-fmt"> Assegna i punti "Formatore in sessione" al formatore' +
        (azFmt ? ' (+' + azFmt.punti + ')' : '') +
        ' · facoltativo, solo se il formatore è un collaboratore</label>';
    }
    html +=
      '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:8px">' +
      '<span style="font-size:var(--fs-sm,.8125rem);color:var(--muted)">Allega scheda (facoltativo):</span>' +
      '<input type="file" id="frm-allegato" accept=".pdf,.xlsx,.xls,.jpg,.jpeg,.png" style="font-size:var(--fs-sm,.8125rem);max-width:260px">' +
      '<span style="font-size:var(--fs-sm,.8125rem);color:var(--muted)">PDF, Excel o immagine · max 2 MB, visibile nello Storico HR</span></div>';
    html +=
      '<p style="color:var(--muted);font-size:var(--fs-sm,.8125rem);margin-top:6px">La formazione viene tracciata con data e formatore nello Storico HR del collaboratore (visibile solo a admin e operatori autorizzati).</p>';
    html += '</div></div>';
  }

  html += _fzAffiancamentiCard();
  html += _renderProtocolliCard();
  sez.form = html;
  html = '';

  // PANORAMICA HR (riservato: admin + permesso storico_hr)
  if (typeof puoVedereStoricoHr === 'function' && puoVedereStoricoHr()) {
    html += _renderPanoramicaHrCard(collabs);
  }
  // PREMI GIUBILEO (riservato: admin + permesso storico_hr)
  if (typeof puoVedereStoricoHr === 'function' && puoVedereStoricoHr()) {
    html += _renderGiubileiCard(collabs);
  }
  // EQUITÀ CATEGORIE (riservato: admin + permesso storico_hr) · sistema meritocratico
  if (typeof puoVedereStoricoHr === 'function' && puoVedereStoricoHr()) {
    html += _renderEquitaCard(collabs);
  }

  sez.hr = html;
  // CONFIG ADMIN
  if (adm) sez.premi += _renderFormazioneConfig();
  el.innerHTML = daApprovare + _fzSchedeHtml(sez);
  if (typeof initSezioniRichiudibili === 'function') initSezioniRichiudibili('formazione-content');
  if (typeof initCardRichiudibili === 'function')
    initCardRichiudibili('formazione-content', [
      'Chi sa fare cosa',
      'Persone per livello',
      'Punti',
      'Assegna',
      'Registra',
      'Affiancamenti',
      'Schede di formazione',
      'Panoramica HR',
    ]);
  if (window._fzFiltroLv != null || window._fzCerca) _filtraMatrice();
  // la finestra "Imposta livelli e competenze", se aperta, segue le modifiche
  if (document.getElementById('fz-cfg-velo')) fzDisegnaConfigScala();
}

// Registra una sessione formativa nello storico HR (+ punti opzionali)
async function registraFormazioneSvolta() {
  const adm = isAdmin();
  if (!adm && !(typeof puoModificare === 'function' && puoModificare('gestione_formazioni'))) {
    toast('Non hai il permesso di registrare formazioni');
    return;
  }
  const nome = (document.getElementById('frm-collab') || {}).value;
  const desc = ((document.getElementById('frm-desc') || {}).value || '').trim();
  const formatore = ((document.getElementById('frm-formatore') || {}).value || '').trim();
  const data = (document.getElementById('frm-data') || {}).value || oggiLocale();
  if (!nome || !desc) {
    toast('Indica collaboratore e formazione svolta');
    return;
  }
  try {
    // senza la riga nello Storico HR la formazione non e registrata: niente punti ne «registrata»
    if (!(await _insertHrEvento(nome, 'formazione', desc + (formatore ? ' · formatore: ' + formatore : ''), data)))
      return;
    logAzione('Formazione registrata', nome + ' · ' + desc + (formatore ? ' (formatore ' + formatore + ')' : ''));
    // Allegato facoltativo (scheda originale) → Storico HR
    const fEl = document.getElementById('frm-allegato');
    const fAll = fEl && fEl.files && fEl.files[0];
    if (fAll && typeof _uploadHrAllegato === 'function') {
      const rAll = await _uploadHrAllegato(fAll, nome, 'Scheda formazione: ' + desc);
      if (rAll) toast('Scheda allegata allo Storico HR');
      fEl.value = '';
    }
    const puoP = adm || (typeof puoModificare === 'function' && puoModificare('gestione_punti'));
    const conPunti = (document.getElementById('frm-punti') || {}).checked;
    if (conPunti && puoP) {
      const az = getPuntiConfig().azioni.find((a) => a.key === 'sessione_formativa');
      if (az && az.punti) await _insertPuntiEvento(nome, az.punti, 'sessione_formativa', desc, { dataEvento: data });
    }
    // Punti al formatore: facoltativi, solo se il nome corrisponde a un collaboratore
    const conPuntiFmt = (document.getElementById('frm-punti-fmt') || {}).checked;
    if (conPuntiFmt && puoP && formatore) {
      const collFmt = (collaboratoriCache || []).find((x) => (x.nome || '').toLowerCase() === formatore.toLowerCase());
      const azF = getPuntiConfig().azioni.find((a) => a.key === 'formatore');
      if (!collFmt) {
        toast('Formatore "' + formatore + '" non trovato tra i collaboratori: punti formatore non assegnati');
      } else if (azF && azF.punti) {
        await _insertPuntiEvento(collFmt.nome, azF.punti, 'formatore', 'Formatore in sessione: ' + desc, {
          dataEvento: data,
        });
      }
    }
    document.getElementById('frm-desc').value = '';
    renderFormazione();
    toast('Formazione registrata per ' + nome);
  } catch (e) {
    toastNonRiuscito('Formazione NON registrata', e);
  }
}

// Confronto meritocratico: segnala chi ha più anzianità e pari livello ma categoria inferiore
function _renderEquitaCard(collabs) {
  const righe = collabs.map((c) => {
    // la stessa anzianita che si legge in tabella, senza i congedi non pagati
    const anzGiorni = c.data_assunzione ? anzianitaGiorni(c.data_assunzione, c.mesi_congedo_non_pagato, c.nome) : null;
    let media = null;
    if (typeof getValutazioniReparto === 'function' && typeof _mediaValutazione === 'function') {
      const v = getValutazioniReparto()
        .filter((x) => x.collaboratore.toLowerCase() === c.nome.toLowerCase())
        .sort((a, b) => b.anno - a.anno)[0];
      if (v) media = _mediaValutazione(v.aree);
    }
    return {
      nome: c.nome,
      impiego: c.impiego || '',
      categoria: c.categoria || null,
      dataAss: c.data_assunzione || '',
      mesiFermo: parseInt(c.mesi_congedo_non_pagato) || 0,
      anzGiorni,
      c: c,
      lv: livelloEffettivoDi(c),
      punti: puntiTotali(c.nome),
      media,
    };
  });
  // segnalazioni: X penalizzato se esiste Y con categoria migliore, almeno 6 mesi di anzianità in meno e livello pari o inferiore
  righe.forEach((x) => {
    if (!x.categoria || x.anzGiorni == null) return;
    const y = righe
      .filter(
        (o) =>
          o.categoria &&
          o.anzGiorni != null &&
          o.categoria < x.categoria &&
          x.anzGiorni > o.anzGiorni + (typeof equitaMesi !== 'undefined' ? equitaMesi : 6) * 30 &&
          (o.lv || 0) <= (x.lv || 0),
      )
      .sort((a, b) => a.anzGiorni - b.anzGiorni)[0];
    if (y)
      x.flag =
        'In ' +
        x.categoria +
        'ª con più anzianità di ' +
        y.nome +
        ' (' +
        y.categoria +
        'ª, livello pari o inferiore) · valutare revisione';
  });
  const conDati = righe.filter((r) => r.categoria || r.dataAss);
  let html =
    '<div class="main-card"><div class="card-header" style="display:flex;align-items:center;gap:8px">Confronto categorie e anzianità <span class="mini-badge" style="background:var(--accent);font-size:var(--fs-sm,.8125rem)">RISERVATO</span>' +
    (isAdmin()
      ? '<span style="margin-left:auto;font-size:var(--fs-sm,.8125rem);font-weight:400;display:flex;align-items:center;gap:6px">Segnala da <select onchange="salvaEquitaMesi(this.value)" style="padding:4px;border:1px solid var(--line);border-radius:2px;background:var(--paper);color:var(--ink);font-size:var(--fs-sm,.8125rem)">' +
        [3, 6, 9, 12]
          .map(
            (m) =>
              '<option value="' +
              m +
              '"' +
              ((typeof equitaMesi !== 'undefined' ? equitaMesi : 6) === m ? ' selected' : '') +
              '>' +
              m +
              ' mesi</option>',
          )
          .join('') +
        '</select> di anzianità in più</span>'
      : '') +
    '</div>';
  if (!conDati.length) {
    html +=
      '<p style="color:var(--muted);padding:16px;font-size:var(--fs-md,.875rem)">Assegna categorie e date di inizio contratto (scheda collaboratore → Storico HR) per attivare il confronto.</p></div>';
    return html;
  }
  conDati.sort((a, b) => (a.categoria || 9) - (b.categoria || 9) || (b.anzGiorni || 0) - (a.anzGiorni || 0));
  html +=
    '<div style="padding:0 16px 8px;overflow-x:auto"><table class="collab-table"><thead><tr><th>Collaboratore</th><th>Impiego</th><th class="num">Cat.</th><th>Anzianità</th><th class="num">Livello</th>' +
    (incentiviVisibili() ? '<th class="num">Punti</th>' : '') +
    '<th class="num">Valutazione</th><th>Segnalazione</th></tr></thead><tbody>';
  conDati.forEach((r) => {
    html +=
      '<tr' +
      (r.flag ? ' style="background:rgba(192,57,43,0.06)"' : '') +
      '><td><strong>' +
      escP(r.nome) +
      '</strong></td><td>' +
      (r.impiego === 'fisso' ? 'Fisso' : r.impiego === 'jolly' ? 'Jolly' : '-') +
      '</td><td class="num"><strong>' +
      (r.categoria ? r.categoria + 'ª' : '-') +
      '</strong></td><td>' +
      (r.dataAss ? anzianitaLabel(r.dataAss, r.mesiFermo, r.nome) : '-') +
      '</td><td class="num">' +
      livelloEtichettaHtml(r.c, { compatto: true, vuoto: '-' }) +
      '</td>' +
      (incentiviVisibili() ? '<td class="num">' + r.punti + '</td>' : '') +
      '<td class="num">' +
      (r.media != null ? r.media + '%' : '-') +
      '</td><td style="font-size:var(--fs-sm,.8125rem);color:var(--accent)">' +
      (r.flag ? '<i class="icx icx-avviso"></i> ' + escP(r.flag) : '') +
      '</td></tr>';
  });
  html += '</tbody></table></div>';
  html +=
    '<p style="color:var(--muted);font-size:var(--fs-sm,.8125rem);padding:0 16px 14px">Analisi indicativa basata su anzianità (inizio contratto), categoria e livello · segnala con almeno ' +
    (typeof equitaMesi !== 'undefined' ? equitaMesi : 6) +
    ' mesi di anzianità in più a parità di livello: la decisione sulle categorie resta al responsabile e a HR.</p></div>';
  return html;
}
function _filtraMatrice() {
  const q = ((document.getElementById('form-matr-cerca') || {}).value || '').toLowerCase();
  const f = window._fzFiltroLv == null ? '' : String(window._fzFiltroLv);
  document.querySelectorAll('#matrice-competenze tbody tr').forEach((tr) => {
    const okNome = !q || (tr.dataset.matrNome || '').includes(q);
    const okLv = !f || (f === 'inc' ? tr.dataset.inc === '1' : tr.dataset.lv === f);
    tr.style.display = okNome && okLv ? '' : 'none';
  });
}
// clic su un conteggio di "Persone per livello": la matrice mostra solo quelle persone
// (secondo clic, o "mostra tutti", toglie il filtro)
function fzFiltraLivello(val) {
  const v = String(val == null ? '' : val);
  window._fzFiltroLv = !v || String(window._fzFiltroLv) === v ? null : v;
  window._fzScheda = 'comp';
  renderFormazione();
  if (window._fzFiltroLv != null) {
    const m = document.getElementById('matrice-competenze');
    if (m) m.closest('.main-card').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

// GRADINI SOTTO (decisione del titolare: chiedere ogni volta). Spuntando un gradino della
// scala con gradini sotto vuoti si chiede se spuntarli: "Si" = formazione completa (come
// sempre, incentivi compresi); "No" = solo il gradino cliccato, livello parziale (chi arriva
// gia formato da un altro casino). Nomi dalla scala del settore. 'si' | 'no' | null (annulla)
function _fzElencoNomi(nomi) {
  return nomi.length > 1 ? nomi.slice(0, -1).join(', ') + ' e ' + nomi[nomi.length - 1] : nomi.join('');
}
function _fzTestoGradiniSotto(nome, comp, mancanti) {
  return (
    'Spunto anche ' +
    _fzElencoNomi(mancanti) +
    '?\n\n' +
    comp +
    ' comprende di solito i livelli sotto. Se ' +
    nome +
    ' ha già esperienza in ' +
    comp +
    ' (per esempio da un altro posto di lavoro), si spunta solo ' +
    comp +
    ' e si legge che sotto manca qualcosa: per il Piano vale comunque ' +
    comp +
    '.'
  );
}
function _fzChiediGradiniSotto(nome, comp, mancanti) {
  return chiediScelta(
    _fzTestoGradiniSotto(nome, comp, mancanti),
    [
      { valore: 'si', etichetta: 'Sì, formazione completa' },
      { valore: 'no', etichetta: 'No, solo ' + comp + ' (esperienza già fatta)' },
    ],
    { titolo: 'Livelli sotto ' + comp },
  );
}

// Toggle spunta competenza (admin) + punti automatici + rilevamento passaggio livello
// Una spunta alla volta per persona e competenza: il doppio click salvava due volte, con
// due eventi nello Storico HR e le domande (formatore, punti) ripetute. Mentre si salva la
// casella resta bloccata; un secondo clic arrivato comunque viene annullato.
function toggleCompetenza(collabId, key, cb) {
  const chiave = 'fz-competenza|' + collabId + '|' + key;
  if (typeof _salvataggiInCorso !== 'undefined' && _salvataggiInCorso.has(chiave)) {
    if (cb) cb.checked = !cb.checked;
    return;
  }
  return unaVoltaSola(chiave, () => _toggleCompetenzaEsegui(collabId, key, cb), cb || null);
}
async function _toggleCompetenzaEsegui(collabId, key, cb) {
  if (typeof puoModificare === 'function' && !puoModificare('gestione_competenze')) {
    cb.checked = !cb.checked;
    toast('Non hai il permesso di certificare competenze');
    return;
  }
  const c = collaboratoriCache.find((x) => x.id === collabId);
  if (!c) return;
  // INCENTIVI: passaggi di livello, punti e premi guardano il livello COMPLETO (tutti i
  // gradini sotto certificati), non quello effettivo del Piano: un gradino parziale non da premi
  const prima = livelloDiCollaboratore(c);
  const nuove = Object.assign({}, c.competenze || {});
  const attiva = cb.checked;
  nuove[key] = attiva;
  // SCALA DEI LIVELLI: certificare un livello implica quelli inferiori
  // (chi fa Back Office ha passato anche Sala, Reception e Cassa)
  const compsRep = getCompetenzeReparto();
  const compAtt = compsRep.find((k) => k.key === key);
  const lvAtt = compAtt ? parseInt(compAtt.livello) || 0 : 0;
  const implicate = [];
  if (attiva && lvAtt > 1) {
    const sotto = compsRep.filter((k) => {
      const lv = parseInt(k.livello) || 0;
      return lv > 0 && lv < lvAtt && nuove[k.key] !== true;
    });
    // gradini sotto vuoti: si chiede ogni volta (Annulla/Esc = la casella torna vuota)
    const risp = sotto.length
      ? await _fzChiediGradiniSotto(
          c.nome,
          compAtt ? compAtt.label : key,
          sotto.map((k) => k.label),
        )
      : 'si';
    if (!risp) {
      cb.checked = false;
      return;
    }
    if (risp === 'si')
      sotto.forEach((k) => {
        nuove[k.key] = true;
        implicate.push(k.label);
      });
  }
  // TOGLIERE una competenza cambia i turni che il Piano propone: si chiede sempre conferma,
  // dicendo l effetto (prima si salvava al clic e la persona spariva dai turni dell area)
  if (!attiva) {
    const nomeC = compAtt ? compAtt.label : key;
    const area = typeof _pianoCompetenzeGruppi === 'function' ? (_pianoCompetenzeGruppi() || {})[key] : null;
    if (
      !(await chiediConferma(
        'Togliere la competenza "' +
          nomeC +
          '" a ' +
          c.nome +
          '?' +
          (area
            ? "\n\nDa quel momento il Piano non gli proporrà più i turni dell'area " +
              String(area).toUpperCase() +
              ' (bozza, cambi, coperture).'
            : ''),
        { ok: 'Togli', pericolo: true },
      ))
    ) {
      cb.checked = true;
      return;
    }
  }
  if (!attiva && lvAtt > 0) {
    const superiori = compsRep.filter((k) => (parseInt(k.livello) || 0) > lvAtt && nuove[k.key] === true);
    if (superiori.length) {
      if (
        !(await chiediConferma(
          c.nome +
            ' ha anche ' +
            superiori.map((k) => k.label).join(', ') +
            ' (livelli superiori che implicano questo).\nTogliere comunque solo "' +
            (compAtt ? compAtt.label : key) +
            '"?',
        ))
      ) {
        cb.checked = true;
        return;
      }
    }
  }
  try {
    await secPatch('collaboratori', 'id=eq.' + collabId, { competenze: nuove });
    c.competenze = nuove;
    if (implicate.length) {
      toast('Spuntati anche i livelli inferiori: ' + implicate.join(', '));
      logAzione(
        'Competenze implicite',
        c.nome + ' · ' + implicate.join(', ') + ' (da ' + (compAtt ? compAtt.label : key) + ')',
      );
    }
    const compDef = getCompetenzeReparto().find((k) => k.key === key);
    logAzione('Competenza ' + (attiva ? 'certificata' : 'rimossa'), c.nome + ' · ' + (compDef ? compDef.label : key));
    // Traccia nello storico HR: cosa è stato formato, quando e da chi
    if (attiva && typeof _insertHrEvento === 'function') {
      const fmt = ((await chiediTesto('Formatore che ha svolto la formazione (opzionale):', '')) || '').trim();
      // con i gradini sotto spuntati insieme ("Si, formazione completa"): anche loro nello
      // Storico HR, prima erano solo nel Registro (C28)
      _insertHrEvento(
        c.nome,
        'formazione',
        'Competenza certificata: ' +
          (compDef ? compDef.label : key) +
          (implicate.length ? ' · con i livelli sotto: ' + implicate.join(', ') : '') +
          (fmt ? ' · formatore: ' + fmt : ''),
      );
    }
    // Rimozione spunta: se per questa competenza erano stati dati punti,
    // proponi di toglierli (con conferma)
    if (!attiva) {
      const descrizioneAward = 'Competenza certificata: ' + (compDef ? compDef.label : key);
      const eventi = (puntiEventiCache || []).filter(
        (e) => e.collaboratore === c.nome && e.azione === 'competenza' && (e.descrizione || '') === descrizioneAward,
      );
      for (const ev of eventi) {
        if (
          await chiediConferma(
            'A ' +
              c.nome +
              ' erano stati assegnati ' +
              ev.punti +
              ' punti per "' +
              (compDef ? compDef.label : key) +
              '" (' +
              (ev.data_evento || '') +
              ').\nTogliere anche i punti?',
          )
        ) {
          await secDel('punti_eventi', 'id=eq.' + ev.id);
          puntiEventiCache = puntiEventiCache.filter((x) => x.id !== ev.id);
          logAzione(
            'Punti rimossi',
            c.nome + ' -' + ev.punti + ' (competenza rimossa: ' + (compDef ? compDef.label : key) + ')',
          );
          toast('Rimossi ' + ev.punti + ' punti a ' + c.nome);
        }
      }
    }
    // Punti automatici per competenza certificata
    if (attiva) {
      const az = getPuntiConfig().azioni.find((a) => a.key === 'competenza');
      if (az && az.punti && incentiviAttivi('competenza')) {
        if (
          await chiediConferma(
            'Assegnare ' +
              az.punti +
              ' punti a ' +
              c.nome +
              ' per la competenza certificata "' +
              (compDef ? compDef.label : key) +
              '"?',
          )
        ) {
          await _insertPuntiEvento(
            c.nome,
            az.punti,
            'competenza',
            'Competenza certificata: ' + (compDef ? compDef.label : key),
          );
        }
      }
    }
    // Passaggio livello? (livello COMPLETO, vedi sopra)
    const dopo = livelloDiCollaboratore(c);
    if (dopo > prima) {
      // Punti SOLO del livello raggiunto (C27: i livelli saltati non danno punti)
      for (const x of puntiPassaggioLivello(prima, dopo, currentReparto))
        await _insertPuntiEvento(
          c.nome,
          x.punti,
          'livello_' + x.lv,
          'Raggiunto Livello ' + x.lv + ' multidisciplinare',
        );
    }
    if (dopo > prima && dopo >= 2) {
      const premio = incentiviVisibili() ? premioLivelloDi(dopo, currentReparto) : '';
      logAzione('Passaggio livello', c.nome + ' → ' + livelloNome(dopo) + ' (livello ' + dopo + ' della scala)');
      if (typeof _insertHrEvento === 'function')
        _insertHrEvento(
          c.nome,
          'livello',
          'Raggiunto il livello ' + livelloNome(dopo) + ' (livello ' + dopo + ' della scala)',
        );
      await _proponiContrattoFisso(c, dopo);
      _notificaIncentivo(
        c.nome,
        c.nome + ' · raggiunto il livello ' + livelloNome(dopo),
        'Tutte le competenze fino a ' + livelloNome(dopo) + ' completate' + (premio ? ' · premio: ' + premio : ''),
      );
      const b = document.getElementById('pwd-modal-content');
      b.innerHTML =
        '<h3><i class="icx icx-premio"></i> ' +
        escP(c.nome) +
        ' → ' +
        escP(livelloNome(dopo)) +
        '</h3><p style="margin-bottom:14px">Ha completato la scala fino a ' +
        escP(livelloNome(dopo)) +
        ' (livello ' +
        dopo +
        ' della scala).</p>' +
        (premio
          ? '<p style="margin-bottom:16px">Premio previsto: <strong>' +
            escP(premio) +
            '</strong></p><div class="pwd-modal-btns"><button class="btn-modal-ok" onclick="registraPremioConsegnato(\'' +
            _jsArg(c.nome) +
            "','Livello " +
            dopo +
            ': ' +
            _jsArg(premio) +
            '\')">Registra premio consegnato</button><button class="btn-modal-cancel" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">Più tardi</button></div>'
          : '<div class="pwd-modal-btns"><button class="btn-modal-ok" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">OK</button></div>');
      document.getElementById('pwd-modal').classList.remove('hidden');
    }
    renderFormazione();
  } catch (e) {
    cb.checked = !attiva;
    toastNonRiuscito('Competenza NON salvata', e);
  }
}
// rif (punti automatici di copertura, cambio turno e rifiuto): { assente, data } = la persona
// assente (o a cui e cambiato il turno) e il giorno. Il database li controlla con il piano e il
// Diario: senza "Punti e premi" i punti valgono solo per un fatto vero, una volta (20260928).
async function _insertPuntiEvento(nome, punti, azione, descrizione, rif) {
  // INTERRUTTORE INCENTIVI: se il sistema (o questa azione) e' spento dalla
  // direzione, non si scrive nulla. Blocco all'origine, cosi' vale per ogni
  // percorso (popup, manuale, automatico) senza doverlo ripetere ovunque.
  if (typeof incentiviAttivi === 'function' && !incentiviAttivi(azione)) return false;
  // ANTI-DOPPIONI (vale per OGNI incentivo: coperture, cambi, competenze, livelli, premi, manuali).
  // Controlla sul database, non solo in cache, cosi' vede anche i punti dati da altri operatori.
  const _desc = (descrizione || '').trim();
  // i punti di una formazione valgono nel giorno (e nell anno) in cui e stata fatta, mai nel futuro
  const _giorno = String((rif && rif.dataEvento) || '').substring(0, 10);
  const _oggi = /^\d{4}-\d\d-\d\d$/.test(_giorno) && _giorno < oggiLocale() ? _giorno : oggiLocale();
  let _giaDati = null;
  try {
    _giaDati = await secGet(
      'punti_eventi?collaboratore=eq.' +
        encodeURIComponent(nome) +
        '&azione=eq.' +
        encodeURIComponent(azione) +
        '&order=id.desc&limit=300',
    );
  } catch (e) {}
  if (!Array.isArray(_giaDati))
    _giaDati = (puntiEventiCache || []).filter((x) => x.collaboratore === nome && x.azione === azione);
  const _fmtIt = (d) => (d ? String(d).split('-').reverse().join('/') : '');
  const _stessoMotivo = _desc ? _giaDati.find((x) => (x.descrizione || '').trim() === _desc) : null;
  if (_stessoMotivo) {
    // il secondo accredito per lo stesso motivo lo fa solo chi ha Punti e premi (il database
    // lo rifiuta comunque, migrazione 20260913): si dice subito invece di chiedere
    if (typeof puoModificare === 'function' && !puoModificare('gestione_punti')) {
      toast('Punti già assegnati a ' + nome + ' per questo motivo: un secondo accredito lo fa chi ha Punti e premi');
      return false;
    }
    if (
      !(await chiediConferma(
        'ATTENZIONE: punti già assegnati.\n\n' +
          nome +
          ' ha già ricevuto ' +
          (_stessoMotivo.punti > 0 ? '+' : '') +
          _stessoMotivo.punti +
          ' punti per questo stesso motivo il ' +
          _fmtIt(_stessoMotivo.data_evento) +
          ':\n"' +
          _desc +
          '"\n\nAssegnare comunque una SECONDA volta?',
        // i pulsanti dicono cosa fanno: il testo parlava di "OK", il pulsante era "Conferma" (C29)
        { ok: 'Assegna una seconda volta', annulla: 'Nessun doppione' },
      ))
    ) {
      toast('Nessun doppione: punti non assegnati a ' + nome);
      return false;
    }
  } else {
    const _stessoGiorno = _giaDati.find((x) => x.data_evento === _oggi);
    if (
      _stessoGiorno &&
      !(await chiediConferma(
        nome +
          ' ha già ricevuto ' +
          (_oggi === oggiLocale() ? 'oggi' : 'il ' + _fmtIt(_oggi)) +
          ' ' +
          (_stessoGiorno.punti > 0 ? '+' : '') +
          _stessoGiorno.punti +
          ' punti per "' +
          azione +
          '"' +
          (_stessoGiorno.descrizione ? ' (' + _stessoGiorno.descrizione + ')' : '') +
          '.\n\nQuesto sembra un motivo diverso: assegnare anche questi punti?',
      ))
    ) {
      toast('Punti non assegnati a ' + nome);
      return false;
    }
  }
  const riga = {
    collaboratore: nome,
    punti: punti,
    azione: azione,
    descrizione: descrizione || '',
    data_evento: _oggi,
    operatore: getOperatore(),
    reparto_dip: currentReparto,
  };
  if (rif && rif.assente && rif.data) {
    riga.rif_assente = rif.assente;
    riga.rif_data = String(rif.data).substring(0, 10);
  }
  if (typeof puoModificare === 'function' && !puoModificare('gestione_punti')) {
    // SENZA PUNTI E PREMI (decisione del titolare, 20260931_c): niente punti validi, una
    // PROPOSTA da approvare. Non conta nei totali, nei livelli e nei premi finche chi gestisce
    // i punti non la approva (Formazione > Punti da approvare). Nomi, punti, autore e giorno
    // li controlla il database; Annulla la ritira, Ripristina la ripresenta.
    const x = await _conSessione(
      (t) =>
        _rpcSicura('punti_proponi', {
          p_token: t,
          p_azione: azione,
          p_collaboratore: nome,
          p_assente: (rif && rif.assente) || null,
          p_data: rif && rif.data ? String(rif.data).substring(0, 10) : null,
          p_descrizione: descrizione || '',
        }),
      getOpToken(),
      true,
    );
    if (x && x.id && typeof _annullaPronto === 'function' && _annullaPronto())
      window.Annulla.azione(
        {
          tipo: 'rpc',
          annulla: { fn: 'punti_proposte_decidi', params: { p_ids: [x.id], p_decisione: 'ritira' } },
          ripristina: { fn: 'punti_proposte_decidi', params: { p_ids: [x.id], p_decisione: 'ripresenta' } },
        },
        'Proposta di punti: ' + nome,
      );
    toast(
      'Proposta inviata: ' +
        nome +
        ' ' +
        (x && Number(x.punti) > 0 ? '+' : '') +
        ((x && x.punti) || punti) +
        ' punti. La approva chi gestisce i punti',
    );
    return 'proposta';
  }
  const r = await secPost('punti_eventi', riga);
  if (r && r[0]) puntiEventiCache.unshift(r[0]);
  logAzione('Punti assegnati', nome + ' ' + (punti > 0 ? '+' : '') + punti + ' (' + azione + ')');
  if (punti > 0)
    _notificaIncentivo(
      nome,
      '+' + punti + ' punti',
      (descrizione || azione) +
        ' · totale ' +
        (_oggi.substring(0, 4) === oggiLocale().substring(0, 4) ? '' : _oggi.substring(0, 4) + ' ') +
        puntiTotali(nome, _oggi.substring(0, 4)) +
        ' punti',
      true,
    );
  return true;
}
// un assegnamento alla volta: il doppio click su "+ Assegna" dava i punti due volte
function assegnaPuntiRapido() {
  return unaVoltaSola('punti-assegna-rapido', () => _assegnaPuntiRapidoEsegui());
}
async function _assegnaPuntiRapidoEsegui() {
  if (typeof puoModificare === 'function' && !puoModificare('gestione_punti')) {
    toast('Non hai il permesso di assegnare punti');
    return;
  }
  const nome = (document.getElementById('pt-collab') || {}).value;
  const azKey = (document.getElementById('pt-azione') || {}).value;
  const nota = ((document.getElementById('pt-nota') || {}).value || '').trim();
  if (!nome || !azKey) return;
  let punti;
  let azione = azKey;
  if (azKey === 'manuale') {
    const v = await chiediTesto('Quanti punti? (negativo per togliere)', '10');
    if (v === null) return;
    punti = parseInt(v) || 0;
  } else {
    const az = getPuntiConfig().azioni.find((a) => a.key === azKey);
    if (!az) return;
    punti = az.punti;
  }
  try {
    // false = non scritto (incentivi spenti o doppione rifiutato): niente "+N punti"
    const scritto = await _insertPuntiEvento(nome, punti, azione, nota);
    if (!scritto) {
      if (typeof incentiviAttivi === 'function' && !incentiviAttivi(azione))
        toast('Incentivi disattivati: punti non assegnati a ' + nome);
      return;
    }
    document.getElementById('pt-nota').value = '';
    // Soglia premio appena raggiunta?
    const tot = puntiTotali(nome);
    const raggiunta = getPuntiConfig().soglie.find((s) => tot >= s.punti && tot - punti < s.punti);
    renderFormazione();
    toast(nome + ': ' + (punti > 0 ? '+' : '') + punti + ' punti (totale ' + tot + ')');
    if (raggiunta)
      _notificaIncentivo(
        nome,
        'Traguardo raggiunto: ' + raggiunta.premio,
        nome + ' ha raggiunto ' + raggiunta.punti + ' punti · premio: ' + raggiunta.premio,
      );
    if (raggiunta) {
      setTimeout(() => {
        const b = document.getElementById('pwd-modal-content');
        b.innerHTML =
          '<h3><i class="icx icx-trofeo"></i> Traguardo raggiunto!</h3><p style="margin-bottom:14px"><strong>' +
          escP(nome) +
          '</strong> ha raggiunto <strong>' +
          raggiunta.punti +
          ' punti</strong>.</p><p style="margin-bottom:16px">Premio: <strong>' +
          escP(raggiunta.premio) +
          '</strong></p><div class="pwd-modal-btns"><button class="btn-modal-ok" onclick="registraPremioConsegnato(\'' +
          _jsArg(nome) +
          "','" +
          _jsArg(raggiunta.premio) +
          '\')">Registra premio consegnato</button><button class="btn-modal-cancel" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">Più tardi</button></div>';
        document.getElementById('pwd-modal').classList.remove('hidden');
      }, 300);
    }
  } catch (e) {
    toastNonRiuscito('Punti NON assegnati', e);
  }
}
async function registraPremioConsegnato(nome, premio) {
  document.getElementById('pwd-modal').classList.add('hidden');
  if (typeof puoModificare === 'function' && !puoModificare('gestione_punti')) {
    toast('Non hai il permesso di registrare premi');
    return;
  }
  // con gli incentivi spenti _insertPuntiEvento non scrive nulla: allora
  // niente attese, niente scarico inventario, niente riga nello Storico HR e
  // nessun "registrato", altrimenti i due archivi raccontavano cose diverse
  if (typeof incentiviAttivi === 'function' && !incentiviAttivi('premio')) {
    toast('Incentivi disattivati: premio non registrato');
    return;
  }
  try {
    const soglia = _premioSogliaDi(premio);
    const ym = oggiLocale().substring(0, 7);
    const lim = soglia && parseInt(soglia.limite_mese) > 0 ? parseInt(soglia.limite_mese) : 0;
    if (lim) {
      const usati = _consegnatiMesePremio(soglia.premio, ym);
      if (usati >= lim) {
        if (
          await chiediConferma(
            'Limite mensile raggiunto per "' +
              soglia.premio +
              '" (' +
              usati +
              ' su ' +
              lim +
              ').\n\nMettere ' +
              nome +
              ' IN ATTESA con priorità dal mese prossimo?',
            { ok: 'Metti in attesa', annulla: 'Consegna comunque (fuori limite)' },
          )
        ) {
          await _insertPuntiEvento(nome, 0, 'premio_attesa', 'In attesa premio: ' + soglia.premio);
          logAzione('Premio in attesa', nome + ' · ' + soglia.premio + ' (limite mensile ' + lim + ' raggiunto)');
          _notificaIncentivo(
            nome,
            '⏳ Premio in attesa',
            nome +
              ': "' +
              soglia.premio +
              '" ha raggiunto il limite di questo mese · priorità dal 1° del mese prossimo',
            true,
          );
          renderFormazione();
          toast(nome + ' in attesa con priorità per: ' + soglia.premio);
          return;
        }
      }
    }
    // premio legato a un oggetto dell'inventario: scarico di 1 pezzo, solo dopo che la consegna e
    // scritta (prima un doppione rifiutato lasciava l'inventario con un pezzo in meno)
    let scarico = null;
    if (soglia && soglia.inventario) {
      const cfg = getPuntiConfig();
      const item = (cfg.inventario || []).find((i) => i.nome === soglia.inventario);
      if (item) {
        const q = parseInt(item.qta) || 0;
        if (q <= 0) {
          if (
            !(await chiediConferma(
              'Inventario esaurito per "' + item.nome + '" (0 pezzi). Registrare comunque la consegna?',
            ))
          )
            return;
        } else {
          scarico = { cfg, item, q };
        }
      }
    }
    // movimento non scritto (doppione rifiutato): niente riga HR
    const scritto = await _insertPuntiEvento(nome, 0, 'premio', 'Premio consegnato: ' + premio);
    if (!scritto) {
      renderFormazione();
      return;
    }
    if (scarico) {
      scarico.item.qta = scarico.q - 1;
      try {
        await savePuntiConfig(scarico.cfg);
        logAzione('Inventario premi', scarico.item.nome + ' −1 (consegna a ' + nome + '), restano ' + scarico.item.qta);
      } catch (e) {
        scarico.item.qta = scarico.q; // non scaricato: la memoria torna come il database
        toastErrore(
          'Consegna registrata, ma inventario NON aggiornato: togli un pezzo a mano (' + ((e && e.message) || e) + ')',
        );
      }
    }
    if (typeof _insertHrEvento === 'function') _insertHrEvento(nome, 'premio', 'Premio consegnato: ' + premio);
    _notificaIncentivo(nome, 'Premio consegnato', nome + ': ' + premio);
    renderFormazione();
    toast('Premio registrato per ' + nome);
  } catch (e) {
    toastNonRiuscito('Premio NON registrato', e);
  }
}
async function eliminaPuntiEvento(id) {
  if (typeof puoModificare === 'function' && !puoModificare('gestione_punti')) {
    toast('Non hai il permesso');
    return;
  }
  // chi, quanti punti, perche e di quando: nella domanda e nel Registro (prima solo "ID 42", C30)
  const ev = (puntiEventiCache || []).find((p) => p.id === id);
  const descr = ev
    ? ev.collaboratore +
      ' · ' +
      (ev.punti > 0 ? '+' : '') +
      ev.punti +
      ' punti · ' +
      (ev.descrizione || ev.azione || '') +
      ' · ' +
      new Date(ev.data_evento + 'T12:00:00').toLocaleDateString('it-IT')
    : 'movimento n. ' + id;
  if (!(await chiediConferma('Eliminare questo movimento punti?\n\n' + descr, { ok: 'Elimina' }))) return;
  try {
    await secDel('punti_eventi', 'id=eq.' + id);
    puntiEventiCache = puntiEventiCache.filter((p) => p.id !== id);
    logAzione('Punti evento eliminato', descr + ' (n. ' + id + ')');
    renderFormazione();
    toast('Eliminato');
  } catch (e) {
    toastNonRiuscito('Riga dei punti NON eliminata', e);
  }
}

// ================================================================
// EXPORT MATRICE
// ================================================================
function _matriceRows() {
  const comps = getCompetenzeReparto();
  const collabs = getCollaboratoriReparto()
    .filter((c) => c.attivo !== false)
    .sort((a, b) => a.nome.localeCompare(b.nome));
  const head = [
    'Collaboratore',
    ...comps.map((k) => k.label + (parseInt(k.livello) ? ' (L' + parseInt(k.livello) + ')' : '')),
    'Livello',
  ];
  // incentivi spenti: niente colonna dei punti nell esportazione
  const inc = incentiviVisibili();
  if (inc) head.push('Punti ' + new Date().getFullYear());
  const rows = collabs.map((c) => {
    const r = [
      c.nome,
      ...comps.map((k) => ((c.competenze || {})[k.key] === true ? 'SI' : '-')),
      livelloEtichettaTesto(c),
    ];
    if (inc) r.push(puntiTotali(c.nome));
    return r;
  });
  return { head, rows };
}
function esportaMatriceCSV() {
  const { head, rows } = _matriceRows();
  const blob = new Blob(
    ['﻿' + [head, ...rows].map((r) => r.map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(';')).join('\n')],
    { type: 'text/csv;charset=utf-8' },
  );
  Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(blob),
    download: 'matrice_competenze_' + currentReparto + '_' + oggiLocale() + '.csv',
  }).click();
  toast('Matrice CSV esportata!');
}
async function esportaMatricePDF() {
  if (!window.jspdf) {
    toast('Caricamento PDF...');
    if (!(await caricaJsPDF())) {
      toastErrore('Non riesco a preparare il PDF: controlla la connessione internet e riprova');
      return;
    }
  }
  const { head, rows } = _matriceRows();
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF('landscape', 'mm', 'a4');
  const pw = doc.internal.pageSize.getWidth();
  let y = 14;
  identitaLogoPdf(doc, pw / 2, y, 40, 22.5, true);
  y += 28;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('Matrice Competenze · Progetto Multidisciplinarità', pw / 2, y, {
    align: 'center',
  });
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100);
  doc.text(
    'Reparto ' +
      currentReparto.charAt(0).toUpperCase() +
      currentReparto.slice(1) +
      ' · ' +
      new Date().toLocaleDateString('it-IT') +
      ' · ' +
      identita().azienda,
    pw / 2,
    y,
    { align: 'center' },
  );
  y += 8;
  doc.setTextColor(0);
  doc.autoTable({
    theme: 'grid',
    startY: y,
    margin: { left: 14, right: 14 },
    head: [head],
    body: rows,
    headStyles: {
      fillColor: [26, 18, 8],
      textColor: [250, 247, 242],
      fontSize: 8,
    },
    styles: {
      lineColor: [220, 215, 205],
      lineWidth: 0.15,
      fontSize: 8.5,
      cellPadding: 2.5,
      halign: 'center',
    },
    columnStyles: { 0: { halign: 'left', fontStyle: 'bold' } },
    alternateRowStyles: { fillColor: [250, 247, 242] },
    didParseCell: function (d) {
      if (d.section === 'body' && d.cell.raw === 'SI') {
        d.cell.styles.textColor = [44, 110, 73];
        d.cell.styles.fontStyle = 'bold';
      }
    },
  });
  doc.setFontSize(7);
  doc.setTextColor(150);
  doc.text(identita().azienda + ' · Matrice competenze · Riservato', 14, doc.internal.pageSize.getHeight() - 8);
  mostraPdfPreview(doc, 'matrice_competenze_' + currentReparto + '.pdf', 'Matrice Competenze');
}

// Report annuale incentivi per HR: riepilogo per collaboratore + registro premi + movimenti punti
async function esportaReportIncentiviPDF() {
  if (!window.jspdf) {
    toast('Caricamento PDF...');
    if (!(await caricaJsPDF())) {
      toastErrore('Non riesco a preparare il PDF: controlla la connessione internet e riprova');
      return;
    }
  }
  if (!incentiviVisibili()) {
    toast('Incentivi spenti: il report si prepara con gli incentivi attivi');
    return;
  }
  const anno = parseInt((document.getElementById('ri-anno') || {}).value) || new Date().getFullYear();
  const azLabels = {};
  getPuntiConfig().azioni.forEach((a) => (azLabels[a.key] = a.label));
  azLabels.premio = 'Premio consegnato';
  azLabels.manuale = 'Assegnazione manuale';
  const eventi = getPuntiReparto().filter((p) => (p.data_evento || '').startsWith(String(anno)));
  const collabs = getCollaboratoriReparto();
  const righe = collabs
    .map((c) => {
      const premiCons = eventi.filter(
        (p) => p.azione === 'premio' && p.collaboratore.toLowerCase() === c.nome.toLowerCase(),
      );
      return {
        nome: c.nome,
        c: c,
        lv: livelloEffettivoDi(c),
        punti: puntiTotali(c.nome, anno),
        cop: conteggioAzione(c.nome, 'copertura', anno),
        rif: conteggioAzione(c.nome, 'disponibilita_negata', anno),
        raggiunti: sogliePremiRaggiunti(c.nome, anno).join(', '),
        consegnati: premiCons.length,
      };
    })
    .filter((r) => r.punti !== 0 || r.lv > 0 || r.cop || r.rif || r.consegnati)
    .sort((a, b) => b.punti - a.punti);
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF('portrait', 'mm', 'a4');
  const pw = doc.internal.pageSize.getWidth();
  let y = 14;
  identitaLogoPdf(doc, pw / 2, y, 40, 22.5, true);
  y += 28;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('Report Incentivi ' + anno + ' · Progetto Multidisciplinarità', pw / 2, y, { align: 'center' });
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100);
  doc.text(
    'Reparto ' +
      currentReparto.charAt(0).toUpperCase() +
      currentReparto.slice(1) +
      ' · generato il ' +
      new Date().toLocaleDateString('it-IT') +
      ' · ' +
      identita().azienda +
      ' · Documento riservato HR',
    pw / 2,
    y,
    { align: 'center' },
  );
  y += 8;
  doc.setTextColor(0);
  const stiliTab = {
    theme: 'grid',
    margin: { left: 14, right: 14 },
    headStyles: { fillColor: [26, 18, 8], textColor: [250, 247, 242], fontSize: 8 },
    styles: { lineColor: [220, 215, 205], lineWidth: 0.15, fontSize: 8.5, cellPadding: 2 },
    alternateRowStyles: { fillColor: [250, 247, 242] },
  };
  doc.autoTable(
    Object.assign({}, stiliTab, {
      startY: y,
      head: [['Collaboratore', 'Livello', 'Punti ' + anno, 'Coperture', 'Rifiuti', 'Premi raggiunti', 'Consegnati']],
      body: righe.length
        ? righe.map((r) => [
            r.nome,
            livelloEtichettaTesto(r.c),
            r.punti,
            r.cop,
            r.rif,
            r.raggiunti || '-',
            r.consegnati,
          ])
        : [['Nessun dato per il ' + anno, '', '', '', '', '', '']],
      columnStyles: { 0: { halign: 'left', fontStyle: 'bold' } },
    }),
  );
  y = doc.lastAutoTable.finalY + 10;
  const premi = eventi
    .filter((p) => p.azione === 'premio')
    .sort((a, b) => (b.data_evento || '').localeCompare(a.data_evento || ''));
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Registro premi consegnati', 14, y);
  y += 4;
  doc.autoTable(
    Object.assign({}, stiliTab, {
      startY: y,
      head: [['Data', 'Collaboratore', 'Premio', 'Registrato da']],
      body: premi.length
        ? premi.map((p) => [
            p.data_evento ? new Date(p.data_evento + 'T12:00:00').toLocaleDateString('it-IT') : '',
            p.collaboratore,
            (p.descrizione || '').replace(/^Premio consegnato:\s*/, ''),
            p.operatore || '',
          ])
        : [['Nessun premio consegnato nel ' + anno, '', '', '']],
      columnStyles: { 1: { fontStyle: 'bold' } },
    }),
  );
  y = doc.lastAutoTable.finalY + 10;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Movimenti punti ' + anno, 14, y);
  y += 4;
  doc.autoTable(
    Object.assign({}, stiliTab, {
      startY: y,
      head: [['Data', 'Collaboratore', 'Punti', 'Azione', 'Nota', 'Operatore']],
      body: eventi.length
        ? eventi
            .slice()
            .sort((a, b) => (b.data_evento || '').localeCompare(a.data_evento || ''))
            .map((p) => [
              p.data_evento ? new Date(p.data_evento + 'T12:00:00').toLocaleDateString('it-IT') : '',
              p.collaboratore,
              (p.punti > 0 ? '+' : '') + p.punti,
              azLabels[p.azione] || p.azione,
              p.descrizione || '',
              p.operatore || '',
            ])
        : [['Nessun movimento nel ' + anno, '', '', '', '', '']],
      columnStyles: { 2: { halign: 'center', fontStyle: 'bold' } },
    }),
  );
  doc.setFontSize(7);
  doc.setTextColor(150);
  doc.text(identita().azienda + ' · Report incentivi · Riservato HR', 14, doc.internal.pageSize.getHeight() - 8);
  logAzione('Report incentivi', 'PDF esportato · reparto ' + currentReparto + ', anno ' + anno);
  mostraPdfPreview(doc, 'report_incentivi_' + currentReparto + '_' + anno + '.pdf', 'Report Incentivi');
}

// ================================================================
// CONFIG ADMIN (competenze per reparto + punti + soglie)
// ================================================================
function _renderFormazioneConfig() {
  const cfgP = getPuntiConfig();
  let html = '<div class="settings-section"><h4>Impostazioni di punti e premi</h4>';
  // livelli e competenze: si impostano nella finestra apposita, solo per il settore aperto
  // (prima erano qui in fondo, con le competenze di tutti i settori insieme)
  html +=
    '<div class="fz-cfg-rimando"><span>Livelli, nomi dei livelli e specialità di <b>' +
    escP(repartoLabel(currentReparto)) +
    '</b> si impostano in una finestra apposita.</span><button class="btn-secondario" onclick="fzApriConfigScala()">Imposta livelli e specialità</button></div>';
  // INTERRUTTORE GENERALE del sistema incentivi
  html +=
    '<p style="font-size:var(--fs-sm,.8125rem);letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:700;margin:16px 0 6px">Punti e premi accesi o spenti</p>' +
    '<label class="tipo-item" style="cursor:pointer;font-size:var(--fs-base,.9375rem)"><input type="checkbox"' +
    (cfgP.attivo ? ' checked' : '') +
    ' onchange="toggleIncentiviGlobale(this.checked)" style="width:18px;height:18px;margin-right:10px"><b>Punti e premi attivi</b>' +
    '<span style="margin-left:8px;color:var(--muted);font-size:var(--fs-sm,.8125rem)">' +
    (cfgP.attivo
      ? 'accesi: punti e popup funzionano'
      : 'SPENTI: punti e premi nascosti in tutto il programma (quelli già dati restano salvati e tornano riaccendendo)') +
    '</span></label>';
  // punti azioni (ciascuna con la sua spunta attiva/disattiva)
  html +=
    '<p style="font-size:var(--fs-sm,.8125rem);letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:700;margin:16px 0 6px">Azioni e punti</p>' +
    '<p style="font-size:var(--fs-sm,.8125rem);color:var(--muted);margin:0 0 6px">La spunta a sinistra accende o spegne la singola azione. Il numero sono i punti. Se il sistema qui sopra è spento, tutte le azioni sono spente.</p>';
  cfgP.azioni.forEach((a, i) => {
    const attiva = a.attiva !== false;
    html +=
      '<div class="tipo-item" style="' +
      (attiva && cfgP.attivo ? '' : 'opacity:.55') +
      '"><input type="checkbox"' +
      (attiva ? ' checked' : '') +
      ' onchange="toggleAzioneCfg(' +
      i +
      ',this.checked)" title="Accendi o spegni questa azione" style="width:17px;height:17px;margin-right:8px"><div class="tipo-item-name">' +
      escP(a.label) +
      '</div><input type="number" value="' +
      a.punti +
      '" onchange="modificaPuntiAzione(' +
      i +
      ',this.value)" style="width:70px;padding:5px;border:1px solid var(--line);border-radius:2px;background:var(--paper);color:var(--ink);text-align:center"><button class="btn-del-tipo" style="margin-left:6px;color:var(--accent2);border-color:var(--accent2)" onclick="rinominaAzioneCfg(' +
      i +
      ')">Rinomina</button><button class="btn-del-tipo pericolo" style="margin-left:4px" onclick="rimuoviAzioneCfg(' +
      i +
      ')">Rimuovi</button></div>';
  });
  html +=
    '<div class="add-tipo-row" style="margin:6px 0 4px"><div class="field"><label>Nuova azione</label><input type="text" id="cfg-az-nome" placeholder="Es: Straordinario festivo..."></div><div class="field"><label>Punti</label><input type="number" id="cfg-az-punti" value="5" style="width:90px"></div><button class="btn-add-tipo" onclick="aggiungiAzioneCfg()">+ Aggiungi</button></div>';
  // soglie premi
  html +=
    '<p style="font-size:var(--fs-sm,.8125rem);letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:700;margin:16px 0 6px">Soglie premi (punti annuali)</p>';
  html +=
    '<p style="font-size:var(--fs-sm,.8125rem);color:var(--muted);margin:0 0 6px">Max/mese: quanti se ne possono consegnare al mese (vuoto = senza limite, dipende dal budget). Chi resta fuori va in attesa con priorità dal mese dopo. Inventario: se il premio è un oggetto aziendale, alla consegna viene scalato di 1.</p>';
  const invNomi = (cfgP.inventario || []).map((x) => x.nome).filter(Boolean);
  cfgP.soglie.forEach((s, i) => {
    html +=
      '<div class="tipo-item"><input type="number" value="' +
      s.punti +
      '" onchange="modificaSoglia(' +
      i +
      ',\'punti\',this.value)" style="width:80px;padding:5px;border:1px solid var(--line);border-radius:2px;background:var(--paper);color:var(--ink);text-align:center"><input type="text" value="' +
      _escAttr(s.premio) +
      '" onchange="modificaSoglia(' +
      i +
      ',\'premio\',this.value)" style="flex:1;padding:5px 8px;border:1px solid var(--line);border-radius:2px;background:var(--paper);color:var(--ink)"><input type="number" min="0" value="' +
      (parseInt(s.limite_mese) > 0 ? parseInt(s.limite_mese) : '') +
      '" placeholder="max/mese" title="Massimo consegnabili al mese (vuoto = illimitato)" onchange="modificaSoglia(' +
      i +
      ',\'limite_mese\',this.value)" style="width:78px;padding:5px;border:1px solid var(--line);border-radius:2px;background:var(--paper);color:var(--ink);text-align:center"><select title="Oggetto dell\'inventario collegato (scalato alla consegna)" onchange="modificaSoglia(' +
      i +
      ",'inventario',this.value)\" style=\"width:120px;padding:5px;border:1px solid var(--line);border-radius:2px;background:var(--paper);color:var(--ink)\"><option value=''" +
      (!s.inventario ? ' selected' : '') +
      '>· inventario</option>' +
      invNomi
        .map(
          (n) =>
            '<option value="' +
            _escAttr(n) +
            '"' +
            (s.inventario === n ? ' selected' : '') +
            '>' +
            escP(n) +
            '</option>',
        )
        .join('') +
      '</select><button class="btn-del-tipo pericolo" onclick="rimuoviSoglia(' +
      i +
      ')">Rimuovi</button></div>';
  });
  html +=
    '<div class="add-tipo-row" style="margin:6px 0 4px"><div class="field"><label>Punti</label><input type="number" id="cfg-soglia-punti" value="100" style="width:90px"></div><div class="field"><label>Premio</label><input type="text" id="cfg-soglia-premio" placeholder="Es: Buono ristorante..."></div><button class="btn-add-tipo" onclick="aggiungiSoglia()">+ Aggiungi</button></div>';
  // inventario premi (oggetti aziendali: watch, cuffie...)
  html +=
    '<p style="font-size:var(--fs-sm,.8125rem);letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:700;margin:16px 0 6px">Inventario premi (oggetti aziendali)</p>';
  (cfgP.inventario || []).forEach((it, i) => {
    html +=
      '<div class="tipo-item"><input type="text" value="' +
      _escAttr(it.nome || '') +
      '" onchange="modificaInvIncentivo(' +
      i +
      ',\'nome\',this.value)" style="flex:1;padding:5px 8px;border:1px solid var(--line);border-radius:2px;background:var(--paper);color:var(--ink)"><input type="number" min="0" value="' +
      (parseInt(it.qta) || 0) +
      '" title="Pezzi disponibili" onchange="modificaInvIncentivo(' +
      i +
      ',\'qta\',this.value)" style="width:70px;padding:5px;border:1px solid var(--line);border-radius:2px;background:var(--paper);color:var(--ink);text-align:center"><input type="text" value="' +
      _escAttr(it.note || '') +
      '" placeholder="note" onchange="modificaInvIncentivo(' +
      i +
      ',\'note\',this.value)" style="width:160px;padding:5px 8px;border:1px solid var(--line);border-radius:2px;background:var(--paper);color:var(--ink)"><button class="btn-del-tipo pericolo" onclick="rimuoviInvIncentivo(' +
      i +
      ')">Rimuovi</button></div>';
  });
  html +=
    '<div class="add-tipo-row" style="margin:6px 0 4px"><div class="field"><label>Oggetto</label><input type="text" id="cfg-inv-nome" placeholder="Es: Smartwatch, Cuffie..."></div><div class="field"><label>Pezzi</label><input type="number" id="cfg-inv-qta" value="1" min="0" style="width:80px"></div><button class="btn-add-tipo" onclick="aggiungiInvIncentivo()">+ Aggiungi</button></div>';
  html +=
    '<p style="font-size:var(--fs-sm,.8125rem);color:var(--muted);margin:2px 0 0">Ogni scarico alla consegna resta tracciato nel Registro attività.</p>';
  // punti passaggio livello
  // I livelli non sono piu' fissi a tre: si segue la scala piu' lunga fra i
  // settori (oggi Slot arriva a L6), cosi' aggiungendo un livello compare da
  // solo anche qui. L'assegnazione gestiva gia' qualsiasi livello: era solo
  // questa lista a fermarsi a L3.
  // VALORI PER SETTORE: il settore aperto puo avere punti e premi suoi; senza, valgono i
  // valori globali (per numero di gradino, in tutti i settori), come sempre
  const _repInc = currentReparto;
  const _ownInc = incentiviLivelloSettore(_repInc, cfgP);
  const _lvMaxT = _ownInc ? _lvMaxReparto(_repInc) : _lvMaxTutti();
  // accanto al numero si legge come si chiama quel gradino nel settore aperto
  const _fzLvQui = (l) =>
    _lvCompetenzeDi(l).length || _lvNomeManuale(l)
      ? ' <span class="tipo-item-default">(' +
        escP(repartoLabel(currentReparto)) +
        ': ' +
        escP(livelloNome(l)) +
        ')</span>'
      : ' <span class="tipo-item-default">(non esiste in ' + escP(repartoLabel(currentReparto)) + ')</span>';
  const _argRep = _ownInc ? ",'" + String(_repInc).replace(/[^a-z0-9_-]/gi, '') + "'" : '';
  html +=
    '<p style="font-size:var(--fs-sm,.8125rem);letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:700;margin:16px 0 6px">Punti e premi del passaggio di livello</p>' +
    '<div class="tipo-item"><div class="tipo-item-name">Valori per ' +
    escP(repartoLabel(_repInc)) +
    '</div><select id="cfg-inc-settore" onchange="impostaIncentiviSettore(\'' +
    String(_repInc).replace(/[^a-z0-9_-]/gi, '') +
    '\',this.value===\'propri\')" style="padding:8px;border:1px solid var(--line);border-radius:2px;background:var(--paper);color:var(--ink)">' +
    '<option value="globali"' +
    (_ownInc ? '' : ' selected') +
    '>Uguali per tutti i settori</option><option value="propri"' +
    (_ownInc ? ' selected' : '') +
    '>Propri di ' +
    escP(repartoLabel(_repInc)) +
    '</option></select></div>' +
    '<p style="font-size:var(--fs-sm,.8125rem);color:var(--muted);margin:2px 0 6px">' +
    (_ownInc
      ? 'Stai modificando i valori di <b>' +
        escP(repartoLabel(_repInc)) +
        '</b>: valgono solo per chi sale di livello in questo settore. Gli altri settori restano sui valori di tutti i settori.'
      : 'Stai modificando i valori di <b>tutti i settori</b>: un livello vale nei settori dove esiste, i settori con una scala più corta si fermano prima. Con "Propri di ' +
        escP(repartoLabel(_repInc)) +
        '" questo settore parte da questi valori e li cambia solo per sé.') +
    '</p>';
  html +=
    '<p style="font-size:var(--fs-sm,.8125rem);letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:700;margin:16px 0 6px">Punti al raggiungimento del livello (0 = disattivato)</p>' +
    '<p style="font-size:var(--fs-sm,.8125rem);color:var(--muted);margin:0 0 6px">Chi salta dei livelli (es. da L1 a L3) riceve punti e premio solo del livello raggiunto, non di quelli saltati.</p>';
  for (let l = 1; l <= _lvMaxT; l++) {
    html +=
      '<div class="tipo-item"><div class="tipo-item-name">Livello ' +
      l +
      _fzLvQui(l) +
      '</div><input type="number" value="' +
      (_ownInc ? puntiLivelloDi(l, _repInc, cfgP) : parseInt(cfgP.punti_livello[String(l)]) || 0) +
      '" onchange="modificaPuntiLivello(' +
      l +
      ',this.value' +
      _argRep +
      ')" style="width:70px;padding:5px;border:1px solid var(--line);border-radius:2px;background:var(--paper);color:var(--ink);text-align:center"></div>';
  }
  // premi livello (dal 2 in su: il passaggio al livello 1 non e' un traguardo)
  html +=
    '<p style="font-size:var(--fs-sm,.8125rem);letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:700;margin:16px 0 6px">Premi passaggio livello</p>';
  for (let l = 2; l <= _lvMaxT; l++) {
    html +=
      '<div class="tipo-item"><div class="tipo-item-name">Livello ' +
      l +
      _fzLvQui(l) +
      '</div><input type="text" value="' +
      _escAttr(_ownInc ? premioLivelloDi(l, _repInc, cfgP) : cfgP.premi_livello[String(l)] || '') +
      '" placeholder="nessun premio" onchange="modificaPremioLivello(' +
      l +
      ',this.value' +
      _argRep +
      ')" style="flex:1;padding:5px 8px;border:1px solid var(--line);border-radius:2px;background:var(--paper);color:var(--ink)"></div>';
  }
  // notifiche incentivi
  html +=
    '<p style="font-size:var(--fs-sm,.8125rem);letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:700;margin:16px 0 6px">Notifiche incentivi</p>';
  html +=
    '<div class="tipo-item"><div class="tipo-item-name">Premi e passaggi di livello</div><select onchange="modificaNotificheCfg(this.value)" style="padding:8px;border:1px solid var(--line);border-radius:2px;background:var(--paper);color:var(--ink)">' +
    '<option value="privato"' +
    (cfgP.notifiche === 'privato' ? ' selected' : '') +
    '>Privato (solo interessato)</option><option value="tutti"' +
    (cfgP.notifiche === 'tutti' ? ' selected' : '') +
    '>Annuncio a tutti</option><option value="off"' +
    (cfgP.notifiche === 'off' ? ' selected' : '') +
    '>Disattivate</option></select></div>';
  html +=
    '<p style="font-size:var(--fs-sm,.8125rem);color:var(--muted);margin:4px 0 0">I punti personali arrivano sempre e solo all\'interessato (se ha un account operatore con notifiche attive). La scelta qui sopra riguarda premi raggiunti, premi consegnati e passaggi di livello. Per HR apri il «Report PDF dell’anno» in «Punti e premi raggiunti».</p>';
  html += '</div>';
  return html;
}
// La configurazione (competenze, azioni, soglie, inventario, livelli,
// notifiche) la vede e la salva solo l'admin: il controllo si ripete qui
// perche' le funzioni sono globali e richiamabili anche fuori dai pulsanti.
function _soloAdminCfg() {
  if (isAdmin()) return true;
  toast('Non hai il permesso');
  return false;
}
async function modificaNotificheCfg(val) {
  if (!_soloAdminCfg()) return;
  const cfg = getPuntiConfig();
  cfg.notifiche = val === 'tutti' || val === 'off' ? val : 'privato';
  await savePuntiConfig(cfg);
  logAzione('Notifiche incentivi', 'Modalità: ' + cfg.notifiche);
  toast(
    'Notifiche incentivi: ' +
      (cfg.notifiche === 'tutti' ? 'annuncio a tutti' : cfg.notifiche === 'off' ? 'disattivate' : 'privato'),
  );
}
// ORDINE DELLE COMPETENZE: sempre per livello (L1, L2, ...); dentro lo stesso livello
// l ordine lo sceglie l amministratore con le frecce
// posto nell ordine: L1, L2, ... e Extra (livello 0, fuori dalla scala) in fondo
function _compPosto(k) {
  const lv = parseInt(k.livello) || 0;
  return lv > 0 ? lv : 9999;
}
function _compOrdinate(lista) {
  return lista
    .map((k, i) => ({ k: k, i: i }))
    .sort((a, b) => _compPosto(a.k) - _compPosto(b.k) || a.i - b.i)
    .map((x) => x.k);
}
function _compFuoriOrdine(lista) {
  return lista.some((k, i) => i > 0 && _compPosto(k) < _compPosto(lista[i - 1]));
}
function _compLvTesto(lv) {
  return (parseInt(lv) || 0) > 0 ? 'livello ' + parseInt(lv) : 'specialità (senza livello)';
}
// cambia il livello di una competenza: cambia anche il livello dei collaboratori
// (L(n) = tutte le competenze fino a n), quindi si chiede conferma
async function cambiaLivelloCompetenzaCfg(rep, idx, val) {
  if (!_soloAdminCfg()) return;
  const cfg = getCompetenzeConfigAll();
  const k = (cfg[rep] || [])[idx];
  const lv = parseInt(val);
  if (!k || isNaN(lv) || lv < 0 || lv === (parseInt(k.livello) || 0)) return;
  if (
    !(await chiediConferma(
      'Spostare "' +
        k.label +
        '"?\n\nPrima: ' +
        _compLvTesto(k.livello) +
        '\nDopo: ' +
        _compLvTesto(lv) +
        '\n\nIl livello dei collaboratori si ricalcola (un livello richiede tutti quelli sotto). Le spunte già date restano.',
    ))
  ) {
    renderFormazione();
    return;
  }
  const prima = k.livello;
  const l = (cfg[rep] || []).slice();
  l[idx] = Object.assign({}, k, { livello: lv });
  // nel nuovo livello va in fondo: tolta e rimessa, poi in ordine di livello
  const voce = l.splice(idx, 1)[0];
  l.push(voce);
  cfg[rep] = _compOrdinate(l);
  await saveCompetenzeConfig(cfg);
  logAzione(
    'Competenza: livello cambiato',
    rep + ': ' + k.label + ' ' + _compLvTesto(prima) + ' -> ' + _compLvTesto(lv),
  );
  renderFormazione();
  toast(k.label + ': ora ' + _compLvTesto(lv));
}
// ================================================================
// FINESTRA "IMPOSTA LIVELLI E COMPETENZE" (ondata 3)
// Solo il settore aperto. Una sola scala: ogni gradino mostra le sue competenze e il
// nome del livello (automatico = la competenza, se e una sola; si puo scriverne uno
// diverso), con l anteprima del badge mentre si scrive. Le specialita (senza livello)
// stanno in un riquadro a parte. I salvataggi usano le stesse funzioni di prima.
// ================================================================
function apriRiordinoCompetenze() {
  fzApriConfigScala();
}
function fzApriConfigScala() {
  if (!_soloAdminCfg()) return;
  if (!document.getElementById('fz-cfg-velo')) {
    const velo = document.createElement('div');
    velo.id = 'fz-cfg-velo';
    velo.className = 'fz-velo';
    velo.innerHTML =
      '<div class="fz-finestra" role="dialog" aria-modal="true" aria-labelledby="fz-cfg-titolo"><div id="fz-cfg-corpo"></div></div>';
    velo.addEventListener('click', (e) => {
      if (e.target === velo) fzChiudiConfigScala();
    });
    document.body.appendChild(velo);
    document.addEventListener('keydown', _fzCfgTasti, true);
  }
  fzDisegnaConfigScala();
  const t = document.getElementById('fz-cfg-chiudi');
  if (t) t.focus();
  // "Turni che può fare" legge i turni e i collegamenti del Piano: se il Piano non e
  // ancora stato aperto si caricano adesso e la finestra si ridisegna
  if (!_fzPianoPronto() && typeof _pianoCaricaCfg === 'function')
    _pianoCaricaCfg()
      .then(() => {
        if (document.getElementById('fz-cfg-velo')) fzDisegnaConfigScala();
      })
      .catch(() => {
        const r = document.querySelectorAll('.fz-turni-attesa');
        r.forEach(
          (x) => (x.textContent = 'Turni che può fare: impostazioni del Piano non caricate, riapri la finestra'),
        );
      });
}
function _fzCfgTasti(e) {
  // Esc chiude solo se non c e sopra una domanda (le finestre di conferma gestiscono Esc da sole)
  if (e.key === 'Escape' && !document.querySelector('.finestra-velo')) fzChiudiConfigScala();
}
function fzChiudiConfigScala() {
  const v = document.getElementById('fz-cfg-velo');
  if (v) v.remove();
  document.removeEventListener('keydown', _fzCfgTasti, true);
}
// ---- collegamento ai turni (lo stesso dato di Piano › Impostazioni, "Competenze
// Formazione → aree del piano": impostazione piano_competenze_gruppi, salvata da
// salvaCompetenzaGruppo in piano-impostazioni.js). Un dato solo, due posti per cambiarlo.
function _fzPianoPronto() {
  return typeof _pianoCfgCaricata !== 'undefined' && _pianoCfgCaricata === true;
}
function _fzGruppiTurni(rep) {
  if (typeof pianoTurniCache === 'undefined') return [];
  return [
    ...new Set(
      pianoTurniCache
        .filter((t) => t.attivo !== false && _repartoDi(t) === rep)
        .map((t) => String(t.gruppo || '').toUpperCase())
        .filter(Boolean),
    ),
  ].sort();
}
function _fzTurniRiga(rep, k) {
  if (typeof salvaCompetenzaGruppo !== 'function' || typeof _pianoCompetenzeGruppiGrezze !== 'function') return '';
  if (!_fzPianoPronto()) return '<div class="fz-turni fz-turni-attesa">Turni che può fare: caricamento…</div>';
  const gruppi = _fzGruppiTurni(rep);
  const cur = String(_pianoCompetenzeGruppiGrezze()[k.key] || '');
  if (!gruppi.length)
    return '<div class="fz-turni">Turni che può fare: questo settore non ha ancora turni nel Piano.</div>';
  const valido = !cur || cur === '-' || gruppi.includes(cur.toUpperCase());
  return (
    '<label class="fz-turni">Turni che può fare <select aria-label="Turni che può fare: ' +
    _escAttr(k.label) +
    '" onchange="fzSalvaTurniLivello(\'' +
    _jsArg(k.key) +
    '\',this.value)"><option value="">Da scegliere</option><option value="-"' +
    (cur === '-' ? ' selected' : '') +
    '>Nessun turno dedicato: va bene così</option>' +
    gruppi
      .map(
        (g) =>
          '<option value="' +
          escP(g) +
          '"' +
          (cur.toUpperCase() === g ? ' selected' : '') +
          '>' +
          escP(g) +
          '</option>',
      )
      .join('') +
    (valido
      ? ''
      : '<option selected value="' +
        escP(cur) +
        '">' +
        escP(cur) +
        ' (non è un gruppo di questo settore: non vale)</option>') +
    '</select></label>' +
    (cur && valido ? '' : '<span class="fz-turni-nota">finché non scegli, il Piano non usa questa voce</span>')
  );
}
async function fzSalvaTurniLivello(chiave, gruppo) {
  if (!_soloAdminCfg() || !_fzPianoPronto()) return;
  await salvaCompetenzaGruppo(chiave, gruppo);
  renderFormazione();
  fzDisegnaConfigScala();
}
// FUNZIONE NEL PIANO accanto al livello (CR, BO, SUP...): solo se si ricava con certezza
// dal nome. Sigla fra parentesi alla fine ("Back Office (BO)"), nome uguale alla sigla o
// al nome per esteso della funzione ("Croupier" = CR), e la funzione esiste nel settore.
function _fzSiglaFunzione(k, rep) {
  const funz = typeof _pianoFunzioniDi === 'function' ? _pianoFunzioniDi(rep) : [];
  if (!funz.length) return '';
  const lab = String(k.label || '').trim();
  const par = lab.match(/\(([A-Za-z]{1,8})\)\s*$/);
  if (par && funz.includes(par[1].toUpperCase())) return par[1].toUpperCase();
  const tutto = lab.toUpperCase();
  if (funz.includes(tutto)) return tutto;
  const nomi = typeof _GC_FUNZIONI_NOMI !== 'undefined' ? _GC_FUNZIONI_NOMI : {};
  return funz.find((f) => nomi[f] && nomi[f].toUpperCase() === tutto) || '';
}
function _fzSiglaHtml(k, rep) {
  const s = _fzSiglaFunzione(k, rep);
  return s
    ? '<span class="fz-sigla" title="Funzione nel piano: ' +
        _escAttr(s) +
        '">Funzione nel piano: <b>' +
        escP(s) +
        '</b></span>'
    : '';
}
// comandi di una voce (frecce d ordine, Sposta in, Rinomina, Rimuovi): colonne fisse,
// cosi i pulsanti restano allineati anche con nomi lunghi
function _fzComandiVoce(rep, lista, k, comandiOrdine) {
  const i = lista.indexOf(k);
  const lvK = parseInt(k.livello) || 0;
  const max = Math.max(_lvMaxReale(rep), lvK);
  // "Sposta in": i livelli esistenti, uno nuovo in cima, oppure fra le specialita
  let opz = '';
  for (let n = 1; n <= max + 1; n++)
    opz +=
      '<option value="' +
      n +
      '"' +
      (n === lvK ? ' selected' : '') +
      '>' +
      (n <= max
        ? 'Livello ' + n + (_lvCompetenzeDi(n, rep).length ? ' · ' + livelloNome(n, rep) : '')
        : 'Nuovo livello ' + n) +
      '</option>';
  opz += '<option value="0"' + (lvK ? '' : ' selected') + '>Specialità (senza livello)</option>';
  const freccia = (dir, attiva, testo, icona) =>
    attiva
      ? '<button type="button" class="fz-btn-mini" title="' +
        testo +
        '" aria-label="' +
        testo +
        '" onclick="spostaCompetenzaCfg(\'' +
        rep +
        "'," +
        i +
        ',' +
        dir +
        ')">' +
        icona +
        '</button>'
      : '';
  const su = i > 0 && (parseInt(lista[i - 1].livello) || 0) === lvK;
  const giu = i < lista.length - 1 && (parseInt(lista[i + 1].livello) || 0) === lvK;
  return (
    '<details class="fz-comp-modifica"' +
    (window._fzModifica === k.key ? ' open' : '') +
    ' ontoggle="_fzModificaAperta(this,\'' +
    _jsArg(k.key) +
    '\')"><summary>Modifica</summary><div class="fz-comp-comandi">' +
    '<span class="fz-comp-ordine">' +
    (comandiOrdine && (su || giu)
      ? freccia(-1, su, 'Sposta a sinistra nella tabella', '&#9664;') +
        freccia(1, giu, 'Sposta a destra nella tabella', '&#9654;')
      : '') +
    '</span>' +
    '<label class="fz-comp-sposta">Sposta in <select aria-label="Sposta ' +
    _escAttr(k.label) +
    '" onchange="cambiaLivelloCompetenzaCfg(\'' +
    rep +
    "'," +
    i +
    ',this.value)">' +
    opz +
    '</select></label>' +
    '<button type="button" class="btn-secondario fz-btn-piccolo" onclick="rinominaCompetenzaCfg(\'' +
    rep +
    "'," +
    i +
    ')">Rinomina</button>' +
    '<button type="button" class="btn-secondario fz-btn-piccolo fz-btn-pericolo" onclick="rimuoviCompetenzaCfg(\'' +
    rep +
    "'," +
    i +
    ')">Rimuovi</button></div></details>'
  );
}
// resta aperta «Modifica» della voce che si sta cambiando, una alla volta
function _fzModificaAperta(el, k) {
  if (el.open) {
    window._fzModifica = k;
    document.querySelectorAll('.fz-comp-modifica[open]').forEach((d) => d !== el && (d.open = false));
  } else if (window._fzModifica === k && document.contains(el)) window._fzModifica = null;
}
function _fzDoppioVoce(rep, lista, k) {
  const i = lista.indexOf(k);
  const doppi = lista.filter((x, j) => j !== i && _compNomeNorm(x.label) === _compNomeNorm(k.label));
  return doppi.length
    ? '<div class="fz-comp-doppio"><i class="icx icx-avviso"></i> Stesso nome di ' +
        doppi.map((x) => escP(x.label) + ' (' + _compLvTesto(x.livello) + ')').join(', ') +
        ' <button type="button" class="btn-secondario fz-btn-piccolo" title="Tiene questa (nome e livello), le passa le spunte dell’altra e toglie l’altra" onclick="unisciCompetenzaCfg(\'' +
        rep +
        "'," +
        i +
        ')">Tieni questa</button></div>'
    : '';
}
// una voce dentro un livello con piu voci, o una specialita: nome | comandi, poi i turni
function _fzVoceComp(rep, lista, k, comandiOrdine) {
  return (
    '<div class="fz-comp"><span class="fz-comp-nome">' +
    escP(k.label) +
    _fzSiglaHtml(k, rep) +
    '</span>' +
    _fzComandiVoce(rep, lista, k, comandiOrdine) +
    _fzTurniRiga(rep, k) +
    _fzDoppioVoce(rep, lista, k) +
    '</div>'
  );
}
function fzDisegnaConfigScala() {
  const corpo = document.getElementById('fz-cfg-corpo');
  if (!corpo) return;
  const rep = currentReparto;
  const lista = getCompetenzeConfigAll()[rep] || [];
  const max = _lvMaxReale(rep);
  const scala = lista.filter((k) => (parseInt(k.livello) || 0) >= 1);
  const special = lista.filter((k) => !(parseInt(k.livello) || 0));
  let h =
    '<div class="fz-fin-testa"><div><h3 id="fz-cfg-titolo">Livelli e specialità · ' +
    escP(repartoLabel(rep)) +
    '</h3><p>La <b>scala dei livelli</b> è l’ordine in cui si impara il lavoro: chi ha un livello ha anche quelli sotto. Le <b>specialità</b> non fanno salire di livello. Per ogni voce scegli i <b>turni che può fare</b> nel Piano. Vale solo per ' +
    escP(repartoLabel(rep)) +
    ': per un altro settore cambialo in alto e riapri.</p></div>' +
    '<button type="button" id="fz-cfg-chiudi" class="fz-chiudi" aria-label="Chiudi" onclick="fzChiudiConfigScala()">&times;</button></div>';
  if (_compFuoriOrdine(lista))
    h +=
      '<div class="fz-avviso"><i class="icx icx-avviso"></i> L’elenco salvato non è in ordine di livello. <button type="button" class="btn-secondario fz-btn-piccolo" onclick="ordinaCompetenzeCfg(\'' +
      rep +
      '\')">Rimetti in ordine</button></div>';
  // 1. SCALA
  h += '<section class="fz-blocco"><h4>Scala dei livelli</h4>';
  if (!scala.length)
    h += '<p class="fz-vuoto">Nessun livello: aggiungi qui sotto il primo scegliendo «Nuovo livello 1».</p>';
  for (let n = 1; n <= max; n++) {
    const comps = lista.filter((k) => (parseInt(k.livello) || 0) === n);
    if (!comps.length) {
      if (scala.length)
        h +=
          '<div class="fz-gradino fz-gradino-vuoto"><span class="fz-num">' +
          n +
          '</span><span class="fz-vuoto">Livello ' +
          n +
          ' vuoto: viene saltato nel calcolo.</span></div>';
      continue;
    }
    const man = _lvNomeManuale(n, rep);
    const auto = _lvNomeAutomatico(n, rep);
    const campoNome =
      '<label class="fz-nome-lv">Nome del livello <input type="text" maxlength="30" value="' +
      _escAttr(man) +
      '" placeholder="' +
      _escAttr(auto) +
      '" oninput="fzAnteprimaNomeLivello(' +
      n +
      ',this.value)" onchange="salvaNomeLivello(' +
      n +
      ',this.value)"></label><span class="fz-nome-aiuto">vuoto = «' +
      escP(auto) +
      '»</span>';
    const badge =
      '<span class="fz-num" title="Livello ' +
      n +
      '">' +
      n +
      '</span><span id="fz-prev-' +
      n +
      '" class="fz-prev">' +
      _lvBadge(n, rep, null, { soloNome: true }) +
      '</span>';
    if (comps.length === 1) {
      // un livello = una voce: una sola riga (numero e nome | comandi), sotto i turni;
      // un nome del livello diverso si scrive solo se serve (riquadro che si apre)
      const k = comps[0];
      h +=
        '<div class="fz-gradino"><div class="fz-gradino-riga"><span class="fz-gradino-nome">' +
        badge +
        '<span class="fz-sr">' +
        escP(k.label) +
        '</span>' +
        _fzSiglaHtml(k, rep) +
        '</span>' +
        _fzComandiVoce(rep, lista, k, false) +
        '</div>' +
        _fzTurniRiga(rep, k) +
        _fzDoppioVoce(rep, lista, k) +
        '<details class="fz-nome-altro"' +
        (man ? ' open' : '') +
        '><summary>' +
        (man ? 'Nome del livello scritto a mano' : 'Scrivi un nome diverso per il livello') +
        '</summary><div class="fz-gradino-testa">' +
        campoNome +
        '</div></details></div>';
    } else
      h +=
        '<div class="fz-gradino"><div class="fz-gradino-testa">' +
        badge +
        campoNome +
        '</div>' +
        comps.map((k) => _fzVoceComp(rep, lista, k, true)).join('') +
        '</div>';
  }
  h += '</section>';
  // 2. SPECIALITA
  h +=
    '<section class="fz-blocco fz-blocco-spec"><h4>Specialità <span>(senza livello)</span></h4><p class="fz-nota">Non fanno salire di livello (per esempio un gioco particolare). Nella tabella hanno una colonna a parte' +
    (special.length > 1 ? '; con le frecce scegli in che ordine compaiono' : '') +
    '.</p>';
  if (!special.length) h += '<p class="fz-vuoto">Nessuna specialità.</p>';
  h += special.map((k) => _fzVoceComp(rep, lista, k, true)).join('');
  h += '</section>';
  // 3. AGGIUNGI
  let dove = '';
  for (let n = 1; n <= max; n++)
    if (lista.some((k) => (parseInt(k.livello) || 0) === n))
      dove += '<option value="' + n + '">Dentro il livello ' + n + ' · ' + escP(livelloNome(n, rep)) + '</option>';
  const nuovoLv = scala.length ? max + 1 : 1;
  dove +=
    '<option value="' +
    nuovoLv +
    '"' +
    ' selected>Nuovo livello ' +
    nuovoLv +
    ' (in cima alla scala)</option><option value="0">Specialità (senza livello)</option>';
  // esempi separati: un livello e una specialita sono due cose diverse
  const esempio =
    rep === 'tavoli'
      ? 'Es. livello: Ispettore 1 · Es. specialità: Punto Banco'
      : 'Es. livello: Reception · Es. specialità: Primo soccorso';
  h +=
    '<section class="fz-blocco"><h4>Aggiungi un livello o una specialità</h4><div class="fz-aggiungi">' +
    '<label class="fz-campo">Nome<input type="text" id="cfg-comp-nome-' +
    rep +
    '" maxlength="40" aria-describedby="fz-esempio-nome" oninput="fzAnteprimaNuova()"></label>' +
    '<label class="fz-campo">Dove<select id="cfg-comp-lv-' +
    rep +
    '" onchange="fzAnteprimaNuova()">' +
    dove +
    '</select></label>' +
    '<button type="button" class="btn-add-tipo" onclick="aggiungiCompetenzaCfg(\'' +
    rep +
    '\')">Aggiungi</button></div><p class="fz-nota fz-esempio" id="fz-esempio-nome">' +
    esempio +
    '</p><div class="fz-anteprima" id="fz-prev-nuova"></div></section>';
  // 4. IMPORTA DA EXCEL (v429)
  h +=
    '<section class="fz-blocco"><h4>Importa le spunte da Excel</h4><p class="fz-nota">Un collaboratore per riga, un livello o una specialità per colonna, X = la sa fare. Prima di salvare vedi un’anteprima.</p><div class="fz-aggiungi">' +
    '<label class="btn-secondario" style="cursor:pointer;margin:0">Scegli il file Excel<input type="file" accept=".xlsx,.xls,.xlsm" style="display:none" onchange="formImportaMatrice(this,\'' +
    rep +
    '\')"></label>' +
    (typeof _fziUltimoImport === 'function' && (_fziUltimoImport() || {}).rep === rep
      ? '<button type="button" class="btn-secondario" onclick="formAnnullaUltimoImport()">Annulla l’ultimo import (' +
        escP(_fziUltimoImport().file) +
        ')</button>'
      : '') +
    '</div></section>';
  h +=
    '<div class="fz-fin-piede"><span>Ogni modifica si salva subito e resta nel Registro attività.</span><button type="button" class="btn-add-tipo" onclick="fzChiudiConfigScala()">Fatto</button></div>';
  // il campo che si stava scrivendo resta dov era dopo il ridisegno
  const att = document.activeElement;
  const idAtt = att && corpo.contains(att) && att.id ? att.id : '';
  const scorri = corpo.closest('.fz-finestra');
  const top = scorri ? scorri.scrollTop : 0;
  corpo.innerHTML = h;
  if (scorri) scorri.scrollTop = top;
  if (idAtt && document.getElementById(idAtt)) document.getElementById(idAtt).focus();
  fzAnteprimaNuova();
}
// anteprima del badge mentre si scrive il nome del livello
function fzAnteprimaNomeLivello(n, testo) {
  const el = document.getElementById('fz-prev-' + n);
  if (!el) return;
  const t = String(testo || '').trim() || _lvNomeAutomatico(n);
  const tono = _lvTono(n);
  el.innerHTML = '<span class="fz-lv" style="background:' + tono.bg + ';color:' + tono.fg + '">' + escP(t) + '</span>';
}
function fzAnteprimaNuova() {
  const box = document.getElementById('fz-prev-nuova');
  if (!box) return;
  const rep = currentReparto;
  const nome = ((document.getElementById('cfg-comp-nome-' + rep) || {}).value || '').trim();
  const lv = parseInt((document.getElementById('cfg-comp-lv-' + rep) || {}).value) || 0;
  if (!nome) {
    box.innerHTML = '';
    return;
  }
  if (!lv) {
    box.innerHTML = 'Anteprima: <span class="fz-spec">' + escP(nome) + '</span> · specialità, non cambia il livello';
    return;
  }
  const gia = _lvCompetenzeDi(lv, rep);
  const nomeLv =
    _lvNomeManuale(lv, rep) ||
    (gia.length
      ? gia
          .map((k) => k.label)
          .concat(nome)
          .join(' + ')
      : nome);
  const tono = _lvTono(lv, rep);
  box.innerHTML =
    'Anteprima: <span class="fz-lv" style="background:' +
    tono.bg +
    ';color:' +
    tono.fg +
    '">' +
    escP(gia.length >= 3 && !_lvNomeManuale(lv, rep) ? 'Livello ' + lv : nomeLv) +
    '</span>' +
    (gia.length ? ' · il livello ' + lv + ' comprenderà ' + (gia.length + 1) + ' voci: puoi dargli un nome tuo' : '');
}
async function ordinaCompetenzeCfg(rep) {
  if (!_soloAdminCfg()) return;
  const cfg = getCompetenzeConfigAll();
  cfg[rep] = _compOrdinate(cfg[rep] || []);
  await saveCompetenzeConfig(cfg);
  logAzione('Competenze ordinate per livello', rep);
  renderFormazione();
}
async function spostaCompetenzaCfg(rep, idx, dir) {
  if (!_soloAdminCfg()) return;
  const cfg = getCompetenzeConfigAll();
  const l = (cfg[rep] || []).slice();
  const j = idx + dir;
  if (!l[idx] || !l[j] || l[j].livello !== l[idx].livello) return;
  [l[idx], l[j]] = [l[j], l[idx]];
  cfg[rep] = l;
  await saveCompetenzeConfig(cfg);
  logAzione('Competenza spostata', rep + ': ' + l[j].label);
  renderFormazione();
}
// competenze tolte: { settore: [{ key, label }] }
async function _compTolte() {
  try {
    const v = JSON.parse((await getImp('competenze_tolte')) || '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch (e) {
    return {};
  }
}
// chiave di una competenza nuova: unica fra i settori (le spunte stanno sulla persona, per chiave)
function _compChiaveLibera(key, rep, cfg) {
  const altrove = (k) =>
    Object.keys(cfg).some((r) => r !== rep && (cfg[r] || []).some((x) => x.key === k)) ||
    (!(cfg[rep] || []).some((x) => x.key === k) &&
      (collaboratoriCache || []).some((c) => (c.reparto_dip || 'slots') !== rep && (c.competenze || {})[k] === true));
  if (!altrove(key)) return key;
  let nuova = key + '_' + rep;
  for (let n = 2; altrove(nuova); n++) nuova = key + '_' + rep + n;
  return nuova;
}
async function aggiungiCompetenzaCfg(rep) {
  if (!_soloAdminCfg()) return;
  const nome = (document.getElementById('cfg-comp-nome-' + rep) || {}).value.trim();
  // 0 = specialita (senza livello): prima "|| 1" la trasformava in L1
  const lvLetto = parseInt((document.getElementById('cfg-comp-lv-' + rep) || {}).value);
  const lv = isNaN(lvLetto) || lvLetto < 0 ? 1 : lvLetto;
  if (!nome) {
    toast('Inserisci un nome');
    return;
  }
  const cfg = getCompetenzeConfigAll();
  let key = nome
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const gia = cfg[rep].findIndex((k) => k.key === key || _compNomeNorm(k.label) === _compNomeNorm(nome));
  // la stessa chiave in un altro settore (due «Reception») mescolava spunte e turni dei due settori
  const tolta =
    gia < 0 ? ((await _compTolte())[rep] || []).find((x) => _compNomeNorm(x.label) === _compNomeNorm(nome)) : null;
  const inUso = tolta && Object.keys(cfg).some((r) => (cfg[r] || []).some((x) => x.key === tolta.key));
  key = tolta && !inUso ? tolta.key : _compChiaveLibera(key, rep, cfg);
  if (gia >= 0) {
    const g = cfg[rep][gia];
    if ((parseInt(g.livello) || 0) === lv) toast('"' + g.label + '" esiste già in ' + _compLvTesto(lv));
    // stessa competenza in un altro livello: si sposta quella (le spunte restano)
    else await cambiaLivelloCompetenzaCfg(rep, gia, lv);
    return;
  }
  // in ordine di livello: la nuova va dopo l ultima del suo livello (v376)
  cfg[rep] = _compOrdinate([...cfg[rep], { key, label: nome, livello: lv }]);
  await saveCompetenzeConfig(cfg);
  logAzione('Competenza config aggiunta', rep + ': ' + nome + ' (' + _compLvTesto(lv) + ')');
  renderFormazione();
  toast('Competenza aggiunta');
}
// Rinomina: cambia solo l'etichetta visualizzata; la chiave interna resta invariata,
// quindi le spunte già assegnate ai collaboratori vengono conservate.
async function rinominaCompetenzaCfg(rep, idx) {
  if (!_soloAdminCfg()) return;
  const cfg = getCompetenzeConfigAll();
  const k = cfg[rep][idx];
  if (!k) return;
  const nuovo = await chiediTesto('Nuovo nome per "' + k.label + '":', k.label);
  if (nuovo === null) return;
  const label = nuovo.trim();
  if (!label) {
    toast('Inserisci un nome');
    return;
  }
  if (cfg[rep].some((x, j) => j !== idx && _compNomeNorm(x.label) === _compNomeNorm(label))) {
    toast('Esiste già una competenza "' + label + '" in questo settore');
    return;
  }
  const vecchio = k.label;
  cfg[rep][idx] = Object.assign({}, k, { label });
  await saveCompetenzeConfig(cfg);
  logAzione('Competenza rinominata', rep + ': ' + vecchio + ' → ' + label);
  renderFormazione();
  toast(vecchio + ' → ' + label);
}
// Doppioni (stesso nome, chiavi diverse): si tiene la competenza scelta, con il suo nome e
// livello; le spunte dei collaboratori (anche formatore fmt_), il gruppo di turni e il
// modello delle Formazioni delle altre passano a questa, poi le altre si tolgono.
async function unisciCompetenzaCfg(rep, idx) {
  if (!_soloAdminCfg()) return;
  const cfg = getCompetenzeConfigAll();
  const tieni = (cfg[rep] || [])[idx];
  if (!tieni) return;
  const via = cfg[rep].filter((x, j) => j !== idx && _compNomeNorm(x.label) === _compNomeNorm(tieni.label));
  if (!via.length) return;
  const chiavi = via.map((x) => x.key).filter((x) => x !== tieni.key);
  // TUTTI i collaboratori, anche i disattivati (in memoria ci sono solo gli attivi: chi
  // tornava attivo perdeva la certificazione) e le formazioni gia pianificate (alla
  // fine avrebbero spuntato la chiave tolta, senza alzare il livello)
  let tutti;
  try {
    tutti = (await secGet('collaboratori?select=id,nome,competenze,attivo')) || [];
  } catch (e) {
    toastErrore('Unione non possibile: elenco dei collaboratori non letto');
    return;
  }
  const daCambiare = tutti.filter((c) =>
    chiavi.some((k) => (c.competenze || {})[k] !== undefined || (c.competenze || {})['fmt_' + k] !== undefined),
  );
  let formazioni = [];
  try {
    formazioni = (
      (await secGet(
        'moduli?tipo=eq.' + encodeURIComponent(typeof FORM_TIPO !== 'undefined' ? FORM_TIPO : 'formazione_piano') + '',
      )) || []
    ).filter((m) => m.dati && m.dati.comp && chiavi.includes(m.dati.comp.key));
  } catch (e) {}
  const conSpunta = daCambiare.filter((c) => chiavi.some((k) => (c.competenze || {})[k] === true)).length;
  if (
    !(await chiediConferma(
      'Tenere "' +
        tieni.label +
        '" (' +
        _compLvTesto(tieni.livello) +
        ') e togliere ' +
        via.map((x) => '"' + x.label + '" (' + _compLvTesto(x.livello) + ')').join(', ') +
        '?\n\nLe spunte passano a quella tenuta (' +
        conSpunta +
        ' collaboratori certificati, formatori compresi), insieme al gruppo di turni e al modello delle Formazioni. Il livello dei collaboratori si ricalcola.',
    ))
  )
    return;
  let errori = 0;
  for (const c of daCambiare) {
    const nuove = Object.assign({}, c.competenze || {});
    chiavi.forEach((k) => {
      ['', 'fmt_'].forEach((pre) => {
        if (nuove[pre + k] === true) nuove[pre + tieni.key] = true;
        delete nuove[pre + k];
      });
    });
    try {
      await secPatch('collaboratori', 'id=eq.' + c.id, { competenze: nuove });
      const inMem = collaboratoriCache.find((x) => x.id === c.id);
      if (inMem) inMem.competenze = nuove;
    } catch (e) {
      errori++;
    }
  }
  for (const m of formazioni) {
    const dati = Object.assign({}, m.dati, {
      comp: Object.assign({}, m.dati.comp, { key: tieni.key, label: tieni.label }),
    });
    try {
      await secPatch('moduli', 'id=eq.' + m.id, { dati: dati });
      const mm = (typeof moduliCache !== 'undefined' ? moduliCache : []).find((x) => x.id === m.id);
      if (mm) mm.dati = dati;
    } catch (e) {
      errori++;
    }
  }
  if (errori) {
    // configurazione lasciata com e: si puo ripetere senza perdere niente
    toast(
      'Unione non completata: ' +
        errori +
        (errori === 1 ? ' collaboratore non aggiornato. Riprova.' : ' collaboratori non aggiornati. Riprova.'),
    );
    return;
  }
  // gruppo di turni e modello delle Formazioni (per settore) e mappa competenza -> gruppo
  try {
    const mod = JSON.parse((await getImp('piano_formazione_modelli')) || '{}') || {};
    let cambiato = false;
    Object.values(mod).forEach((set) => {
      ['_gruppi', '_comp'].forEach((campo) => {
        const m = set && set[campo];
        if (!m) return;
        chiavi.forEach((k) => {
          if (m[k] === undefined) return;
          if (m[tieni.key] === undefined) m[tieni.key] = m[k];
          delete m[k];
          cambiato = true;
        });
      });
    });
    if (cambiato && (await salvaImp('piano_formazione_modelli', JSON.stringify(mod)))) window._formModelli = mod;
    const mg = JSON.parse((await getImp('piano_competenze_gruppi')) || 'null');
    if (mg && typeof mg === 'object' && chiavi.some((k) => mg[k] !== undefined)) {
      chiavi.forEach((k) => {
        if (mg[k] !== undefined && mg[tieni.key] === undefined) mg[tieni.key] = mg[k];
        delete mg[k];
      });
      if (await salvaImp('piano_competenze_gruppi', JSON.stringify(mg))) window._pianoCompGruppiCfg = mg;
    }
  } catch (e) {
    console.warn('unione competenze: impostazioni del piano', e);
  }
  cfg[rep] = cfg[rep].filter((x, j) => j === idx || !via.includes(x));
  await saveCompetenzeConfig(cfg);
  logAzione(
    'Competenze unite',
    rep +
      ': ' +
      via.map((x) => x.label + ' ' + _compLvTesto(x.livello)).join(', ') +
      ' -> ' +
      tieni.label +
      ' ' +
      _compLvTesto(tieni.livello),
  );
  renderFormazione();
  toast('Unite in "' + tieni.label + '" (' + _compLvTesto(tieni.livello) + ')');
}
async function rimuoviCompetenzaCfg(rep, idx) {
  if (!_soloAdminCfg()) return;
  const cfg = getCompetenzeConfigAll();
  const k = cfg[rep][idx];
  if (!k) return;
  const gruppo = typeof _pianoCompetenzeGruppi === 'function' ? _pianoCompetenzeGruppi()[k.key] : '';
  if (
    !(await chiediConferma(
      'Rimuovere "' +
        k.label +
        '"?\n\nSparisce dalla tabella e il Piano non la usa più.' +
        (gruppo
          ? ' Per i turni ' +
            gruppo +
            ', se nessun’altra voce li apre, decideranno le aree della persona e i turni già fatti.'
          : '') +
        '\n\nLe spunte restano salvate: tornano se rimetti una voce con lo stesso nome.',
    ))
  )
    return;
  cfg[rep] = cfg[rep].filter((_, i) => i !== idx);
  await saveCompetenzeConfig(cfg);
  // la chiave si ricorda: rimettendo lo stesso nome tornano le spunte e il collegamento ai turni
  const tolte = await _compTolte();
  tolte[rep] = (tolte[rep] || [])
    .filter((x) => _compNomeNorm(x.label) !== _compNomeNorm(k.label))
    .concat({ key: k.key, label: k.label })
    .slice(-50);
  await salvaImp('competenze_tolte', JSON.stringify(tolte));
  logAzione('Competenza config rimossa', rep + ': ' + k.label);
  renderFormazione();
}
async function aggiungiAzioneCfg() {
  if (!_soloAdminCfg()) return;
  const nome = (document.getElementById('cfg-az-nome') || {}).value.trim();
  const punti = parseInt((document.getElementById('cfg-az-punti') || {}).value) || 0;
  if (!nome) {
    toast('Inserisci un nome');
    return;
  }
  const cfg = getPuntiConfig();
  const key = nome
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (cfg.azioni.some((a) => a.key === key || _compNomeNorm(a.label) === _compNomeNorm(nome))) {
    toast('"' + nome + '" esiste già fra le azioni');
    return;
  }
  cfg.azioni = [...cfg.azioni, { key, label: nome, punti }];
  await savePuntiConfig(cfg);
  renderFormazione();
  toast('Azione aggiunta');
}
async function modificaPuntiAzione(idx, val) {
  if (!_soloAdminCfg()) return;
  const cfg = getPuntiConfig();
  if (!cfg.azioni[idx]) return;
  cfg.azioni[idx].punti = parseInt(val) || 0;
  await savePuntiConfig(cfg);
  toast('Punti aggiornati');
}
// Interruttore generale: accende/spegne tutto il sistema incentivi
async function toggleIncentiviGlobale(on) {
  if (typeof puoModificare === 'function' && !puoModificare('gestione_punti')) {
    toast('Non hai il permesso di gestire gli incentivi');
    return;
  }
  const cfg = getPuntiConfig();
  cfg.attivo = !!on;
  await savePuntiConfig(cfg);
  toast(on ? 'Incentivi ACCESI' : 'Incentivi SPENTI: punti e premi nascosti, nessun popup');
  if (typeof renderFormazione === 'function') renderFormazione();
}
// Accende/spegne una singola azione degli incentivi
async function toggleAzioneCfg(idx, on) {
  if (typeof puoModificare === 'function' && !puoModificare('gestione_punti')) {
    toast('Non hai il permesso di gestire gli incentivi');
    return;
  }
  const cfg = getPuntiConfig();
  if (!cfg.azioni[idx]) return;
  cfg.azioni[idx].attiva = !!on;
  await savePuntiConfig(cfg);
  toast('"' + cfg.azioni[idx].label + '" ' + (on ? 'attivata' : 'disattivata'));
  if (typeof renderFormazione === 'function') renderFormazione();
}
// Rinomina azione punti: cambia solo l'etichetta; il registro storico resta coerente
// perché i movimenti referenziano la chiave interna, non il nome.
async function rinominaAzioneCfg(idx) {
  if (!_soloAdminCfg()) return;
  const cfg = getPuntiConfig();
  const a = cfg.azioni[idx];
  if (!a) return;
  const nuovo = await chiediTesto('Nuovo nome per "' + a.label + '":', a.label);
  if (nuovo === null) return;
  const label = nuovo.trim();
  if (!label) {
    toast('Inserisci un nome');
    return;
  }
  const vecchio = a.label;
  cfg.azioni[idx] = Object.assign({}, a, { label });
  await savePuntiConfig(cfg);
  logAzione('Azione punti rinominata', vecchio + ' → ' + label);
  renderFormazione();
  toast(vecchio + ' → ' + label);
}
async function rimuoviAzioneCfg(idx) {
  if (!_soloAdminCfg()) return;
  const cfg = getPuntiConfig();
  const a = cfg.azioni[idx];
  if (!a) return;
  if (!(await chiediConferma('Rimuovere "' + a.label + '"?'))) return;
  cfg.azioni = cfg.azioni.filter((_, i) => i !== idx);
  await savePuntiConfig(cfg);
  renderFormazione();
}
async function aggiungiSoglia() {
  if (!_soloAdminCfg()) return;
  const punti = parseInt((document.getElementById('cfg-soglia-punti') || {}).value) || 0;
  const premio = ((document.getElementById('cfg-soglia-premio') || {}).value || '').trim();
  if (!punti || !premio) {
    toast('Compila punti e premio');
    return;
  }
  const cfg = getPuntiConfig();
  cfg.soglie = [...cfg.soglie, { punti, premio }].sort((a, b) => a.punti - b.punti);
  await savePuntiConfig(cfg);
  renderFormazione();
  toast('Soglia aggiunta');
}
async function modificaSoglia(idx, campo, val) {
  if (!_soloAdminCfg()) return;
  const cfg = getPuntiConfig();
  if (!cfg.soglie[idx]) return;
  if (campo === 'punti') cfg.soglie[idx][campo] = parseInt(val) || 0;
  else if (campo === 'limite_mese') cfg.soglie[idx][campo] = parseInt(val) > 0 ? parseInt(val) : null;
  else cfg.soglie[idx][campo] = val;
  await savePuntiConfig(cfg);
  toast('Soglia aggiornata');
}
async function aggiungiInvIncentivo() {
  if (!_soloAdminCfg()) return;
  const nome = ((document.getElementById('cfg-inv-nome') || {}).value || '').trim();
  const qta = parseInt((document.getElementById('cfg-inv-qta') || {}).value) || 0;
  if (!nome) {
    toast("Inserisci il nome dell'oggetto");
    return;
  }
  const cfg = getPuntiConfig();
  if (cfg.inventario.some((i) => i.nome.toLowerCase() === nome.toLowerCase())) {
    toast('Oggetto già in inventario');
    return;
  }
  cfg.inventario = [...cfg.inventario, { nome, qta, note: '' }];
  await savePuntiConfig(cfg);
  logAzione('Inventario premi', 'Aggiunto: ' + nome + ' (' + qta + ' pezzi)');
  renderFormazione();
}
async function modificaInvIncentivo(idx, campo, val) {
  if (!_soloAdminCfg()) return;
  const cfg = getPuntiConfig();
  if (!cfg.inventario[idx]) return;
  const prima = cfg.inventario[idx][campo];
  cfg.inventario[idx][campo] = campo === 'qta' ? Math.max(0, parseInt(val) || 0) : val;
  await savePuntiConfig(cfg);
  if (campo === 'qta')
    logAzione('Inventario premi', cfg.inventario[idx].nome + ': ' + prima + ' → ' + cfg.inventario[idx].qta);
  toast('Inventario aggiornato');
}
async function rimuoviInvIncentivo(idx) {
  if (!_soloAdminCfg()) return;
  const cfg = getPuntiConfig();
  if (!cfg.inventario[idx]) return;
  if (!(await chiediConferma('Rimuovere "' + cfg.inventario[idx].nome + '" dall\'inventario premi?'))) return;
  logAzione('Inventario premi', 'Rimosso: ' + cfg.inventario[idx].nome);
  cfg.inventario = cfg.inventario.filter((_, i) => i !== idx);
  await savePuntiConfig(cfg);
  renderFormazione();
}
async function rimuoviSoglia(idx) {
  if (!_soloAdminCfg()) return;
  if (!(await chiediConferma('Eliminare questa soglia dei premi?'))) return;
  const cfg = getPuntiConfig();
  cfg.soglie = cfg.soglie.filter((_, i) => i !== idx);
  await savePuntiConfig(cfg);
  renderFormazione();
}
// rep: settore con valori propri (vuoto = valori globali, come sempre)
async function modificaPremioLivello(lv, val, rep) {
  if (!_soloAdminCfg()) return;
  const cfg = getPuntiConfig();
  const own = rep ? incentiviLivelloSettore(rep, cfg) : null;
  if (rep && !own) return;
  const dest = own ? (own.premi_livello = own.premi_livello || {}) : cfg.premi_livello;
  dest[String(lv)] = String(val || '').trim();
  await savePuntiConfig(cfg);
  if (own)
    logAzione('Premio livello', repartoLabel(rep) + ' · Livello ' + lv + ' → ' + (dest[String(lv)] || 'nessuno'));
  toast('Premio livello aggiornato' + (own ? ' (' + repartoLabel(rep) + ')' : ''));
}
async function modificaPuntiLivello(lv, val, rep) {
  if (!_soloAdminCfg()) return;
  const cfg = getPuntiConfig();
  const own = rep ? incentiviLivelloSettore(rep, cfg) : null;
  if (rep && !own) return;
  const dest = own ? (own.punti_livello = own.punti_livello || {}) : cfg.punti_livello;
  dest[String(lv)] = parseInt(val) || 0;
  await savePuntiConfig(cfg);
  logAzione(
    'Punti livello',
    (own ? repartoLabel(rep) + ' · ' : '') + 'Livello ' + lv + ' → ' + (parseInt(val) || 0) + ' punti',
  );
  toast('Punti livello ' + lv + ' aggiornati' + (own ? ' (' + repartoLabel(rep) + ')' : ''));
}
// VALORI PROPRI DEL SETTORE per punti e premi del passaggio di livello. Accendendo si parte
// dai valori globali di oggi (copiati per i livelli del settore); spegnendo il settore torna
// ai valori globali e i suoi valori si cancellano.
async function impostaIncentiviSettore(rep, propri) {
  if (!_soloAdminCfg()) return;
  if (!rep) return;
  const cfg = getPuntiConfig();
  const ps = (cfg.per_settore = Object.assign({}, cfg.per_settore || {}));
  if (propri) {
    if (ps[rep]) return;
    const max = _lvMaxReparto(rep);
    const punti = {};
    const premi = {};
    for (let l = 1; l <= max; l++) {
      punti[String(l)] = parseInt((cfg.punti_livello || {})[String(l)]) || 0;
      if (l >= 2) premi[String(l)] = String((cfg.premi_livello || {})[String(l)] || '');
    }
    ps[rep] = { punti_livello: punti, premi_livello: premi };
  } else {
    if (!ps[rep]) return;
    if (
      !(await chiediConferma(
        'Togliere i valori propri di ' +
          repartoLabel(rep) +
          '?\nPunti e premi del passaggio di livello torneranno quelli validi per tutti i settori.',
      ))
    ) {
      renderFormazione();
      return;
    }
    delete ps[rep];
    if (!Object.keys(ps).length) delete cfg.per_settore;
  }
  await savePuntiConfig(cfg);
  logAzione(
    'Incentivi di livello',
    repartoLabel(rep) + (propri ? ': valori propri del settore' : ': valori uguali per tutti i settori'),
  );
  toast(
    propri
      ? repartoLabel(rep) + ': valori propri, partono da quelli di tutti i settori'
      : repartoLabel(rep) + ': valori di tutti i settori',
  );
  renderFormazione();
}

// ================================================================
// POPUP COPERTURA MALATTIA
// Appare quando si registra una malattia (Diario o rapporto giornaliero):
// chiede chi copre il turno (+punti) e chi NON ha dato disponibilità (-punti).
// Ritorna una Promise risolta alla chiusura (per accodare più assenze).
// ================================================================
// Data di riferimento della copertura per una registrazione malattia:
// primo giorno del range se indicato nel testo, altrimenti la data della registrazione.
function _dataRifCopertura(entry) {
  const m = (entry.testo || '').match(/dal (\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
  return giornoDi(entry.data);
}
// Eventi copertura/rifiuto già registrati per una specifica assenza
function eventiCopertura(assente, dataRif, dataFine) {
  if (!assente) return [];
  const nomeL = assente.toLowerCase();
  // Un'assenza puo' durare piu' giorni e la copertura viene registrata sul
  // giorno effettivamente coperto: si accettano tutti i giorni del periodo,
  // altrimenti una copertura del secondo giorno risulterebbe inesistente.
  const etichette = [];
  if (dataRif) {
    const d = new Date(dataRif + 'T12:00:00');
    const fine = dataFine ? new Date(dataFine + 'T12:00:00') : new Date(d);
    let giri = 0;
    while (d <= fine && giri < 200) {
      etichette.push(d.toLocaleDateString('it-IT'));
      d.setDate(d.getDate() + 1);
      giri++;
    }
  }
  if (!etichette.length) return [];
  return getPuntiReparto().filter(
    (p) =>
      (p.azione === 'copertura' || p.azione === 'disponibilita_negata') &&
      (p.descrizione || '').toLowerCase().includes(nomeL) &&
      etichette.some((lab) => (p.descrizione || '').includes('del ' + lab)),
  );
}
// Periodo di un'assenza letto dal testo: "dal 08/09/2026 al 10/09/2026".
// Senza periodo scritto vale il giorno della registrazione.
function _periodoCopertura(entry) {
  const dal = _dataRifCopertura(entry);
  // «al» come parola: prima trovava l «al» dentro «dal 08/09/2026» e la fine era il primo giorno
  const m = (entry.testo || '').match(/(?:^|[^A-Za-zÀ-ü])al (\d{1,2})\/(\d{1,2})\/(\d{4})/);
  const al = m ? m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0') : dal;
  return { dal: dal, al: al };
}
// Badge riassuntivo per la riga del diario ("Coperto: X" / "Senza copertura" / rifiuti)
function badgeCoperturaHtml(entry) {
  const per = _periodoCopertura(entry);
  const ev = eventiCopertura(entry.nome, per.dal, per.al);
  const cop = ev.find((p) => p.azione === 'copertura');
  const rifiuti = ev.filter((p) => p.azione === 'disponibilita_negata').length;
  let h = '';
  if (cop)
    h +=
      '<span style="display:inline-block;margin-left:6px;padding:2px 8px;background:#1a7a6d;color:white;border-radius:2px;font-size:var(--fs-sm,.8125rem);font-weight:700">Coperto: ' +
      escP(cop.collaboratore) +
      '</span>';
  else
    h +=
      '<span style="display:inline-block;margin-left:6px;padding:2px 8px;background:var(--muted);color:white;border-radius:2px;font-size:var(--fs-sm,.8125rem);font-weight:600">Senza copertura</span>';
  if (rifiuti)
    h +=
      '<span style="display:inline-block;margin-left:4px;padding:2px 8px;background:var(--accent);color:white;border-radius:2px;font-size:var(--fs-sm,.8125rem);font-weight:700">' +
      rifiuti +
      ' rifiut' +
      (rifiuti === 1 ? 'o' : 'i') +
      '</span>';
  return h;
}
// Fine dell'assenza letta dalla registrazione di malattia che inizia quel
// giorno: il popup deve vedere le coperture di tutto il periodo, come il badge
// nel diario, altrimenti una copertura del secondo giorno risultava assente.
function _dataFineAssenza(assente, dataRif) {
  if (!assente || !dataRif) return dataRif;
  const tipoMal = typeof nomeCorrente === 'function' ? nomeCorrente('Malattia') : 'Malattia';
  const tipoAss = typeof nomeCorrente === 'function' ? nomeCorrente('Assenza') : 'Assenza';
  const nomeL = assente.toLowerCase();
  const e = (typeof datiCache !== 'undefined' ? datiCache : []).find(
    (x) =>
      (x.tipo === tipoMal || x.tipo === tipoAss) &&
      (x.nome || '').toLowerCase() === nomeL &&
      _dataRifCopertura(x) === dataRif,
  );
  return e ? _periodoCopertura(e).al : dataRif;
}
function apriPopupCopertura(assente, dataRif, modo, dataFine) {
  // modo 'cambio' = cambio turno per esigenze operative: chi accetta prende
  // i punti "Cambio turno accettato" invece di quelli di copertura malattia
  // Se gli incentivi (o l'azione collegata) sono spenti, il popup non si apre.
  const azione = (modo || 'malattia') === 'cambio' ? 'cambio_turno' : 'copertura';
  if (typeof incentiviAttivi === 'function' && !incentiviAttivi(azione)) return Promise.resolve(null);
  return new Promise((resolve) => {
    window._copResolve = resolve;
    const dal = dataRif || oggiLocale();
    window._copCtx = {
      assente,
      dataRif: dal,
      dataFine: dataFine || _dataFineAssenza(assente, dal),
      modo: modo || 'malattia',
    };
    _renderPopupCopertura();
    // il piano del giorno arriva subito dopo: dice che turno aveva l'assente,
    // che turno hanno gli altri e chi e' formato per quella posizione
    _copCaricaPianoDelGiorno();
  });
}
// Piano del giorno dell'assenza: serve per dire all'operatore CHI puo'
// davvero coprire. Un elenco di nomi senza il turno di ciascuno costringe a
// controllare il piano a parte, ed e' li' che nascono gli errori.
async function _copCaricaPianoDelGiorno() {
  const ctx = window._copCtx;
  if (!ctx || !ctx.dataRif) return;
  try {
    const righe = (await secGet('piano?data=eq.' + ctx.dataRif + '&limit=2000')) || [];
    // storia dei gruppi del settore dell assente: chi non ha settori e "formato" solo per
    // i gruppi gia fatti, come nella bozza
    const infoA = typeof _pianoCollabInfo === 'function' ? _pianoCollabInfo(ctx.assente) : null;
    if (typeof _pianoCaricaStoriaGruppi === 'function')
      await _pianoCaricaStoriaGruppi((infoA && infoA.reparto_dip) || 'slots').catch(() => {});
    const perNome = {};
    righe.forEach((r) => (perNome[r.collaboratore] = r.codice));
    ctx.piano = perNome;
    ctx.turnoAssente = perNome[ctx.assente] || '';
    _renderPopupCopertura();
  } catch (e) {
    /* senza piano il popup resta comunque utilizzabile */
  }
}
// Stato di un collega per la copertura: che turno ha quel giorno e se e'
// formato per il turno scoperto.
function _copStatoCollega(nome) {
  const ctx = window._copCtx || {};
  const cod = (ctx.piano || {})[nome] || '';
  const turnoScoperto =
    ctx.turnoAssente && typeof _pianoTurnoInfo === 'function' ? _pianoTurnoInfo(ctx.turnoAssente) : null;
  const suo = cod && typeof _pianoTurnoInfo === 'function' ? _pianoTurnoInfo(cod) : null;
  const libero = !cod || (!suo && cod !== 'M' && cod !== 'V');
  let formato = null;
  if (turnoScoperto && typeof _pianoIdoneoPerTurno === 'function') {
    try {
      // con la data: giorni di lavoro della persona e fine del contratto
      formato =
        _pianoIdoneoPerTurno(nome, turnoScoperto, ctx.dataRif) &&
        (!ctx.dataRif || typeof _pianoOperativoIl !== 'function' || _pianoOperativoIl(nome, ctx.dataRif));
    } catch (e) {
      formato = null;
    }
  }
  return { codice: cod, suoTurno: suo, libero: libero, formato: formato };
}

function _renderPopupCopertura() {
  const ctx = window._copCtx;
  if (!ctx) return;
  const assente = ctx.assente;
  const collabs = getCollaboratoriReparto()
    .filter(
      (c) => c.attivo !== false && (ctx.modo === 'cambio' || c.nome.toLowerCase() !== (assente || '').toLowerCase()),
    )
    .sort((a, b) => a.nome.localeCompare(b.nome));
  if (!collabs.length) {
    _chiudiPopupCopertura(false);
    return;
  }
  const cfg = getPuntiConfig();
  const modoCambio = ctx.modo === 'cambio';
  const azCop = cfg.azioni.find((a) => a.key === (modoCambio ? 'cambio_turno' : 'copertura'));
  const azNeg = cfg.azioni.find((a) => a.key === 'disponibilita_negata');
  const dataLabel = ctx.dataRif ? new Date(ctx.dataRif + 'T12:00:00').toLocaleDateString('it-IT') : 'oggi';
  let html = modoCambio
    ? '<h3>Incentivi · cambio per esigenze · ' +
      escP(assente) +
      '</h3><p style="color:var(--muted);font-size:var(--fs-md,.875rem);margin-bottom:14px">Cambio turno del ' +
      dataLabel +
      ': chi ha accettato la modifica può ricevere i punti disponibilità; chi ha rifiutato si può segnare qui sotto.</p>'
    : '<h3>Copertura turno · ' +
      escP(assente) +
      '</h3><div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;padding:8px 12px;background:var(--paper2);border-left:3px solid var(--accent2);border-radius:3px">' +
      '<span style="font-size:var(--fs-md,.875rem)">Assenza del <b>' +
      dataLabel +
      '</b></span>' +
      (ctx.turnoAssente
        ? '<span style="font-size:var(--fs-md,.875rem)">Turno scoperto: <b style="background:#c0392b;color:#fff;padding:2px 8px;border-radius:2px">' +
          escP(ctx.turnoAssente) +
          '</b></span>'
        : ctx.piano
          ? '<span style="font-size:var(--fs-sm,.8125rem);color:var(--muted)">Nessun turno nel piano quel giorno</span>'
          : '<span style="font-size:var(--fs-sm,.8125rem);color:var(--muted)">lettura del piano...</span>') +
      '</div><p style="color:var(--muted);font-size:var(--fs-sm,.8125rem);margin-bottom:12px">Se il turno non viene sostituito, chiudi con "Nessuna copertura".</p>';
  // Già registrato per questa assenza (con possibilità di rimuovere/correggere)
  // tutto il periodo dell'assenza, come il badge nel diario
  const esistenti = eventiCopertura(assente, ctx.dataRif, ctx.dataFine);
  if (esistenti.length) {
    html +=
      '<div style="margin-bottom:14px;padding:10px 12px;background:var(--paper2);border-radius:3px;border-left:3px solid var(--accent2)"><div style="font-size:var(--fs-sm,.8125rem);letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:700;margin-bottom:6px">Già registrato</div>' +
      esistenti
        .map(
          (p) =>
            '<div style="display:flex;align-items:center;gap:8px;padding:3px 0;font-size:var(--fs-md,.875rem)"><strong>' +
            escP(p.collaboratore) +
            '</strong><span style="color:' +
            (p.punti < 0 ? 'var(--accent)' : 'var(--c-verdeacqua,#1a7a6d)') +
            ';font-weight:700">' +
            (p.punti > 0 ? '+' : '') +
            p.punti +
            '</span><span style="color:var(--muted);font-size:var(--fs-sm,.8125rem);flex:1">' +
            (p.azione === 'copertura' ? 'copertura' : 'rifiuto disponibilità') +
            '</span>' +
            (puntiAutomaticiRimovibili(p)
              ? '<button class="btn-act del" style="font-size:var(--fs-sm,.8125rem)" onclick="_rimuoviEventoCopertura(' +
                p.id +
                ')">Rimuovi</button>'
              : '') +
            '</div>',
        )
        .join('') +
      '</div>';
  }
  html +=
    '<div class="pwd-field"><label>' +
    (modoCambio ? 'Chi ha accettato il cambio' : 'Chi copre il turno') +
    (azCop ? ' (+' + azCop.punti + ' punti)' : '') +
    '</label><select id="cop-chi" style="width:100%;padding:10px;border:1.5px solid var(--line);border-radius:2px;background:var(--paper2);color:var(--ink)"><option value="">· Nessuno / da decidere ·</option>' +
    collabs
      .map((c) => {
        const st = _copStatoCollega(c.nome);
        const etichette = [];
        if (st.codice) etichette.push(st.suoTurno ? 'turno ' + st.codice : st.codice);
        else if (ctx.piano) etichette.push('libero');
        if (st.formato === true) etichette.push('formato');
        else if (st.formato === false) etichette.push('NON formato');
        return (
          '<option' +
          (modoCambio && c.nome === assente ? ' selected' : '') +
          ' value="' +
          _escAttr(c.nome) +
          '">' +
          escP(c.nome) +
          (etichette.length ? '  ·  ' + etichette.join(' · ') : '') +
          '</option>'
        );
      })
      .join('') +
    '</select>' +
    (ctx.turnoAssente
      ? '<p style="font-size:var(--fs-sm,.8125rem);color:var(--muted);margin-top:5px">Accanto a ogni nome: che turno ha quel giorno e se è formato per il turno scoperto. Chi non è formato si può scegliere lo stesso, ma resta scritto nel registro.</p>'
      : '') +
    '</div>';
  if (azNeg) {
    html +=
      '<div class="pwd-field"><label>Chi NON ha dato disponibilità (' +
      azNeg.punti +
      ' punti ciascuno)</label><div style="max-height:170px;overflow-y:auto;border:1px solid var(--line);border-radius:2px;padding:6px 10px;background:var(--paper2)">' +
      collabs
        .slice()
        .sort((x, y) => {
          // prima chi puo' davvero coprire: formato e libero quel giorno
          const a1 = _copStatoCollega(x.nome);
          const b1 = _copStatoCollega(y.nome);
          const peso = (s2) => (s2.formato === true ? 0 : s2.formato === false ? 2 : 1) + (s2.libero ? 0 : 0.5);
          return peso(a1) - peso(b1) || x.nome.localeCompare(y.nome);
        })
        .map((c) => {
          const st = _copStatoCollega(c.nome);
          const tag = (testo, colore) =>
            '<span style="font-size:var(--fs-sm,.8125rem);padding:1px 7px;border-radius:9px;background:' +
            colore +
            ';color:#fff;font-weight:700">' +
            testo +
            '</span>';
          let badge = '';
          if (st.formato === true) badge += tag('formato', '#1a7a6d');
          else if (st.formato === false) badge += tag('non formato', '#b0803a');
          if (st.codice) badge += ' ' + tag(st.codice, st.suoTurno ? '#4a5568' : '#8a94a6');
          else if (ctx.piano) badge += ' ' + tag('libero', '#2c6e49');
          return (
            '<label style="display:flex;align-items:center;gap:9px;padding:5px 2px;cursor:pointer;font-size:var(--fs-md,.875rem);border-bottom:1px solid var(--line)"><input type="checkbox" class="cop-negato-cb" value="' +
            _escAttr(c.nome) +
            '" style="width:16px;height:16px"><span style="flex:1">' +
            escP(c.nome) +
            '</span>' +
            badge +
            '</label>'
          );
        })
        .join('') +
      '</div></div>';
  }
  html +=
    '<div class="pwd-field"><label>Nota (opzionale)</label><input type="text" id="cop-nota" placeholder="Es: doppio turno, chiamati in 3..."></div>';
  html +=
    '<div class="pwd-modal-btns"><button class="btn-modal-cancel" onclick="_chiudiPopupCopertura(false)">Nessuna copertura</button><button class="btn-modal-ok" onclick="_chiudiPopupCopertura(true)">Conferma</button></div>';
  html +=
    '<p style="font-size:var(--fs-sm,.8125rem);color:var(--muted);text-align:center;margin-top:8px">Puoi sempre assegnare o correggere i punti dopo, dalla pagina Formazione.</p>';
  document.getElementById('pwd-modal-content').innerHTML = html;
  // chiusa cliccando fuori o con Esc: come "Nessuna copertura" (la promessa non resta appesa)
  pwdModalSeAnnullata(() => _chiudiPopupCopertura(false));
  document.getElementById('pwd-modal').classList.remove('hidden');
}
// C2 (controllo C): senza "Punti e premi" si tolgono solo i punti automatici scritti da se
// stessi nell ultima ora (stessa regola del database, secure_delete); gli altri restano a chi
// gestisce i punti
function puntiAutomaticiRimovibili(p) {
  if (!p) return false;
  if (
    (typeof isAdmin === 'function' && isAdmin()) ||
    (typeof puoModificare === 'function' && puoModificare('gestione_punti'))
  )
    return true;
  const t = p.created_at
    ? Date.parse(
        String(p.created_at)
          .replace(' ', 'T')
          .replace(/([+-]\d{2})$/, '$1:00'),
      )
    : NaN;
  return p.operatore === getOperatore() && !isNaN(t) && Date.now() - t < 59 * 60 * 1000;
}
async function _rimuoviEventoCopertura(id) {
  const p = puntiEventiCache.find((x) => x.id === id);
  if (!p) return;
  if (!puntiAutomaticiRimovibili(p)) {
    toast('Questi punti li toglie chi ha il permesso Punti e premi (o chi li ha scritti, entro un’ora)', 6000);
    return;
  }
  if (
    !(await chiediConferma(
      'Rimuovere "' +
        (p.azione === 'copertura' ? 'copertura' : 'rifiuto') +
        '" di ' +
        p.collaboratore +
        ' (' +
        (p.punti > 0 ? '+' : '') +
        p.punti +
        ' punti)?',
    ))
  )
    return;
  try {
    await secDel('punti_eventi', 'id=eq.' + id);
    puntiEventiCache = puntiEventiCache.filter((x) => x.id !== id);
    logAzione('Copertura rimossa', p.collaboratore + ' (' + p.punti + ' pt) · ' + (p.descrizione || ''));
    toast('Rimosso');
    _renderPopupCopertura();
    if (typeof render === 'function' && localStorage.getItem('pagina_corrente') === 'diario') render();
  } catch (e) {
    toastNonRiuscito('NON rimosso', e);
  }
}
async function _chiudiPopupCopertura(conferma) {
  const ctx = window._copCtx || {};
  const resolve = window._copResolve;
  const dataLabel = ctx.dataRif ? new Date(ctx.dataRif + 'T12:00:00').toLocaleDateString('it-IT') : '';
  if (conferma) {
    const chi = (document.getElementById('cop-chi') || {}).value || '';
    const nota = ((document.getElementById('cop-nota') || {}).value || '').trim();
    const negati = [...document.querySelectorAll('.cop-negato-cb:checked')].map((cb) => cb.value);
    const cfg = getPuntiConfig();
    const modoCambio = ctx.modo === 'cambio';
    const azCop = cfg.azioni.find((a) => a.key === (modoCambio ? 'cambio_turno' : 'copertura'));
    const azNeg = cfg.azioni.find((a) => a.key === 'disponibilita_negata');
    // Chi copre non può essere anche tra i rifiuti
    const negatiValidi = negati.filter((n) => n !== chi);
    // il fatto a cui si riferiscono i punti (controllato dal database): assenza o cambio
    const rifCop = { assente: ctx.assente, data: ctx.dataRif };
    // ogni persona per conto suo (riverifica 3 L2): se la copertura e rifiutata dal database i
    // rifiuti si registrano lo stesso (prima stavano nello stesso try e si perdevano)
    const fatti = [];
    const errori = [];
    let proposte = 0;
    const una = async (nome, punti, azione, desc) => {
      try {
        const esito = await _insertPuntiEvento(nome, punti, azione, desc, rifCop);
        if (esito) {
          fatti.push(nome + ' ' + (punti > 0 ? '+' : '') + punti);
          if (esito === 'proposta') proposte++;
        }
      } catch (e) {
        errori.push(nome + ': ' + ((e && e.message) || e));
      }
    };
    if (chi && azCop)
      await una(
        chi,
        azCop.punti,
        modoCambio ? 'cambio_turno' : 'copertura',
        (modoCambio ? 'Cambio turno per esigenze accettato, del ' : 'Copertura per ' + ctx.assente + ' del ') +
          dataLabel +
          (nota ? ' · ' + nota : ''),
      );
    if (azNeg)
      for (const n of negatiValidi)
        await una(
          n,
          azNeg.punti,
          'disponibilita_negata',
          (modoCambio
            ? 'Disponibilità negata per cambio turno del '
            : 'Disponibilità negata per assenza di ' + ctx.assente + ' del ') +
            dataLabel +
            (nota ? ' · ' + nota : ''),
        );
    if (fatti.length)
      toast(
        (proposte ? 'Proposte inviate: ' : 'Punti registrati: ') +
          fatti.join(' · ') +
          (proposte ? '. Le approva chi gestisce i punti' : ''),
        5000,
      );
    if (errori.length) toastErrore('Punti non registrati per ' + errori.join(' · '), 9000);
  }
  document.getElementById('pwd-modal').classList.add('hidden');
  window._copCtx = null;
  window._copResolve = null;
  // Aggiorna i badge copertura nelle righe del diario
  if (typeof render === 'function' && localStorage.getItem('pagina_corrente') === 'diario') render();
  if (resolve) resolve(!!conferma);
}

// Soglia (mesi di anzianità in più) per la segnalazione di equità categorie
async function salvaEquitaMesi(val) {
  const m = parseInt(val) || 6;
  equitaMesi = m;
  await setImp('equita_mesi', String(m));
  logAzione('Soglia equità categorie', m + ' mesi');
  renderFormazione();
  toast('Soglia equità: ' + m + ' mesi di anzianità');
}

// Card riservata HR: giubilei maturati da consegnare + in arrivo nei prossimi 12 mesi
function _renderGiubileiCard(collabs) {
  const daConsegnare = [];
  const inArrivo = [];
  const tra12mesi = new Date();
  tra12mesi.setFullYear(tra12mesi.getFullYear() + 1);
  collabs.forEach((c) => {
    const gb = giubileiCollaboratore(c);
    gb.maturati.filter((g) => !g.registrato).forEach((g) => daConsegnare.push({ nome: c.nome, g }));
    if (gb.prossimo && new Date(gb.prossimo.data + 'T12:00:00') <= tra12mesi)
      inArrivo.push({ nome: c.nome, g: gb.prossimo });
  });
  if (!daConsegnare.length && !inArrivo.length) return '';
  let html =
    '<div class="main-card"><div class="card-header" style="display:flex;align-items:center;gap:8px">Premi di anzianità <span class="mini-badge" style="background:var(--accent);font-size:var(--fs-sm,.8125rem)">RISERVATO</span></div><div style="padding:14px 16px">';
  if (daConsegnare.length) {
    html +=
      '<p style="font-size:var(--fs-sm,.8125rem);letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:700;margin-bottom:6px">Da consegnare</p>';
    daConsegnare.forEach((x) => {
      html +=
        '<div style="display:flex;align-items:center;gap:10px;padding:5px 0;border-bottom:1px solid var(--line);flex-wrap:wrap"><strong style="min-width:170px;cursor:pointer" onclick="apriSchedaCollaboratore(\'' +
        _jsArg(x.nome) +
        '\')">' +
        escP(x.nome) +
        '</strong><span class="mini-badge" style="background:#8b6914;font-size:var(--fs-sm,.8125rem)">' +
        x.g.anni +
        ' anni</span><span style="font-size:var(--fs-md,.875rem)">maturato il ' +
        x.g.dataLabel +
        '</span><strong style="color:var(--c-oro,#8b6914)">' +
        fmtCHF(x.g.importo) +
        ' CHF</strong></div>';
    });
  }
  if (inArrivo.length) {
    html +=
      '<p style="font-size:var(--fs-sm,.8125rem);letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:700;margin:12px 0 6px">In arrivo (12 mesi)</p>';
    inArrivo.forEach((x) => {
      html +=
        '<div style="display:flex;align-items:center;gap:10px;padding:4px 0;font-size:var(--fs-md,.875rem);color:var(--muted);flex-wrap:wrap"><span style="min-width:170px;color:var(--ink)">' +
        escP(x.nome) +
        '</span>' +
        x.g.anni +
        ' anni il ' +
        x.g.dataLabel +
        ' · ' +
        fmtCHF(x.g.importo) +
        ' CHF</div>';
    });
  }
  html +=
    '<p style="color:var(--muted);font-size:var(--fs-sm,.8125rem);margin-top:10px">La consegna si registra dalla scheda del collaboratore (Storico HR). Importi configurabili in Impostazioni → Premio giubileo.</p></div></div>';
  return html;
}

// Card riservata HR: numeri chiave del settore corrente · organico (fissi/jolly),
// distribuzione categorie e livelli, spese giubilei e premi incentivi consegnati
// Inverso esatto di fmtCHF (locale de-CH): le migliaia sono separate
// dall'apostrofo tipografico U+2019 (in altri runtime l'apostrofo ASCII o lo
// spazio sottile). Con il solo apostrofo ASCII "1'000.00 CHF" valeva 0 e i
// giubilei sopra i mille franchi sparivano dalla Panoramica HR.
function _estraiChf(testo) {
  const m = String(testo || '').match(/(\d[\d'’  ]*(?:\.\d+)?)\s*CHF/);
  return m ? parseFloat(m[1].replace(/['’  ]/g, '')) || 0 : 0;
}
function _renderPanoramicaHrCard(collabs) {
  const anno = new Date().getFullYear();
  const fissi = collabs.filter((c) => c.impiego === 'fisso').length;
  const jolly = collabs.filter((c) => c.impiego === 'jolly').length;
  const senza = collabs.length - fissi - jolly;
  const perCat = {};
  collabs.forEach((c) => {
    if (c.categoria) perCat[c.categoria] = (perCat[c.categoria] || 0) + 1;
  });
  // per gradino piu alto certificato (livello effettivo); i parziali contati anche a parte
  const perLiv = {};
  let lvParziali = 0;
  collabs.forEach((c) => {
    const sc = livelloScalaDi(c);
    if (sc && sc.effettivo) perLiv[sc.effettivo] = (perLiv[sc.effettivo] || 0) + 1;
    if (sc && sc.parziale) lvParziali++;
  });
  const giubilei = getHrEventiReparto().filter((e) => e.tipo === 'giubileo');
  const giubAnno = giubilei.filter((e) => (e.data_evento || '').startsWith(String(anno)));
  const spesaGiubAnno = giubAnno.reduce((s2, e) => s2 + _estraiChf(e.descrizione), 0);
  const spesaGiubTot = giubilei.reduce((s2, e) => s2 + _estraiChf(e.descrizione), 0);
  const premiAnno = getPuntiReparto().filter(
    (p) => p.azione === 'premio' && (p.data_evento || '').startsWith(String(anno)),
  ).length;
  // Collaboratori attivi ancora senza scheda di valutazione (nessuna, di nessun anno)
  const conValutazione = new Set(
    (typeof getValutazioniReparto === 'function' ? getValutazioniReparto() : []).map((v) =>
      (v.collaboratore || '').toLowerCase(),
    ),
  );
  const senzaVal = collabs.filter((c) => !conValutazione.has((c.nome || '').toLowerCase())).length;
  let html =
    '<div class="main-card"><div class="card-header" style="display:flex;align-items:center;gap:8px">Panoramica HR · ' +
    escP(repartoLabel(currentReparto)) +
    ' <span class="mini-badge" style="background:var(--accent);font-size:var(--fs-sm,.8125rem)">RISERVATO</span></div><div style="padding:14px 16px">';
  html +=
    '<div class="stats-bar" style="grid-template-columns:repeat(auto-fill,minmax(140px,1fr));margin-bottom:12px">';
  const kpi = (n, lbl, col) =>
    '<div class="stat"><div class="stat-num"' +
    (col ? ' style="color:' + col + '"' : '') +
    '>' +
    n +
    '</div><div class="stat-label">' +
    lbl +
    '</div></div>';
  html += kpi(collabs.length, 'Collaboratori');
  html += kpi(fissi, 'Fissi', 'var(--c-verdeacqua,#1a7a6d)');
  html += kpi(jolly, 'Jolly', 'var(--c-arancio,#e67e22)');
  if (senza) html += kpi(senza, 'Senza inquadramento', 'var(--muted)');
  if (incentiviVisibili()) html += kpi(premiAnno, 'Premi consegnati ' + anno, 'var(--c-oro,#b8860b)');
  if (senzaVal && puoVedereValutazioni()) html += kpi(senzaVal, 'Senza valutazione', 'var(--c-rosso,#8a1c1c)');
  html += kpi(
    '<span class="fz-nowrap">' + fmtCHF(spesaGiubAnno) + ' CHF</span>',
    'Premi di anzianità ' + anno,
    'var(--c-oro,#8b6914)',
  );
  html += kpi(
    '<span class="fz-nowrap">' + fmtCHF(spesaGiubTot) + ' CHF</span>',
    'Premi di anzianità, totale',
    'var(--c-oro,#8b6914)',
  );
  html += '</div>';
  const righe = [];
  const catStr = [5, 4, 3, 2, 1]
    .filter((n) => perCat[n])
    .map((n) => n + 'ª: <strong>' + perCat[n] + '</strong>')
    .join(' · ');
  if (catStr) righe.push('<span style="color:var(--muted)">Categorie ·</span> ' + catStr);
  const livStr = [];
  for (let n = 1; n <= _lvMaxReparto(); n++)
    if (perLiv[n]) livStr.push(escP(livelloSigla(n)) + ': <strong>' + perLiv[n] + '</strong>');
  if (livStr.length && lvParziali) livStr.push('con un livello che manca sotto: <strong>' + lvParziali + '</strong>');
  const livStrTesto = livStr.join(', '); // virgola: la sigla "L3 · Cassa" contiene gia il punto
  if (livStrTesto) righe.push('<span style="color:var(--muted)">Livelli ·</span> ' + livStrTesto);
  if (righe.length) html += '<p style="font-size:var(--fs-md,.875rem);line-height:1.8">' + righe.join('<br>') + '</p>';
  html +=
    '<p style="color:var(--muted);font-size:var(--fs-sm,.8125rem);margin-top:8px">Dati del settore corrente: usa i settori in alto per vedere gli altri. Dettaglio per persona in «Confronto categorie e anzianità».</p></div></div>';
  return html;
}

// LIVELLI DAI TURNI DEL PIANO (Formazione, per chi c e gia): gli ultimi 12 mesi del
// settore e il piano gia scritto a mano o importato; chi ha turni di un gruppo per cui non risulta formato
// riceve il livello, con l elenco prima e l incentivo (stessa funzione dell import)
async function formLivelliDaTurni() {
  if (!isAdmin() && !(typeof puoModificare === 'function' && puoModificare('gestione_formazioni'))) return;
  if (typeof _pianoProponiCertificazioniBulk !== 'function') return;
  const rep = currentReparto || 'slots';
  const salvaRep = _pianoRepartoSel; // null = il piano segue il settore dell app
  try {
    if (!pianoTurniCache.length && typeof _pianoCaricaCfg === 'function') await _pianoCaricaCfg();
    _pianoRepartoSel = rep; // sigle dei turni del settore della Formazione
    const oggi = new Date();
    const da = new Date(oggi);
    da.setFullYear(da.getFullYear() - 1);
    const oggiStr = dataLocaleISO(oggi);
    const righe = (
      (await secGet(
        'piano?reparto_dip=eq.' +
          encodeURIComponent(rep) +
          '&data=gte.' +
          dataLocaleISO(da) +
          '&select=collaboratore,codice,commento,data,generato',
      )) || []
    )
      // i turni gia fatti, e quelli futuri scritti a mano o importati (il piano ufficiale);
      // non quelli futuri della bozza, che non mette nessuno dove non e formato
      .filter((r) => String(r.data).substring(0, 10) <= oggiStr || !r.generato);
    await _pianoProponiCertificazioniBulk(
      righe.map((r) => ({ nome: r.collaboratore, codice: r.codice, commento: r.commento || '' })),
      { titolo: 'Livelli in base ai turni fatti (ultimi 12 mesi e piano già scritto)', avvisaVuoto: true },
    );
  } catch (e) {
    console.error(e);
    toastErrore('Proposta dei livelli non calcolata: ' + ((e && e.message) || e));
  } finally {
    _pianoRepartoSel = salvaRep;
  }
  renderFormazione();
}
// Certificazione HEADLESS richiamata dal Piano (avviso "non formato" e
// formazioni completate dai commenti): stesso flusso della spunta in
// Formazione · scala dei livelli, storico HR, punti su conferma.
// chiediPunti: true = chiede punti e formatore; false = niente punti; 'livelli' = solo
// l incentivo dei livelli raggiunti, senza domande (livelli dai turni, gia confermati).
// Le competenze sono quelle del SETTORE DELLA PERSONA (prima: del settore aperto nel
// Diario, sbagliato importando un piano di un altro settore).
// opz: rep = settore della competenza (se non e quello della persona), formatore = gia noto
async function certificaCompetenzaDaPiano(nome, key, chiediPunti, opz) {
  const c = collaboratoriCache.find((x) => x.nome === nome);
  if (!c) return false;
  const repC = (opz && opz.rep) || c.reparto_dip || 'slots';
  // punti e premi del livello sul livello COMPLETO, come la spunta in Formazione
  const livDi = (x) => livelloDiCollaboratore(x, repC);
  const prima = livDi(c);
  const nuove = Object.assign({}, c.competenze || {});
  if (nuove[key] === true) return true;
  nuove[key] = true;
  const compsRep = (getCompetenzeConfigAll()[repC] || []).slice();
  const compAtt = compsRep.find((k) => k.key === key);
  const lvAtt = compAtt ? parseInt(compAtt.livello) || 0 : 0;
  const implicate = [];
  const sotto =
    lvAtt > 1
      ? compsRep.filter((k) => {
          const lv = parseInt(k.livello) || 0;
          return lv > 0 && lv < lvAtt && nuove[k.key] !== true;
        })
      : [];
  // una certificazione alla volta dal Piano (chiediPunti true: "come dalla Formazione") fa la
  // stessa domanda della spunta in Formazione; "Proponi livelli" ('livelli') ha gia confermato
  // l elenco "con le competenze dei livelli sotto" e resta in cascata
  let risp = 'si';
  if (sotto.length && chiediPunti === true)
    risp = await _fzChiediGradiniSotto(
      nome,
      compAtt ? compAtt.label : key,
      sotto.map((k) => k.label),
    );
  if (!risp) return false;
  if (risp === 'si')
    sotto.forEach((k) => {
      nuove[k.key] = true;
      implicate.push(k.label);
    });
  await secPatch('collaboratori', 'id=eq.' + c.id, { competenze: nuove });
  c.competenze = nuove;
  logAzione(
    'Competenza certificata (dal Piano)',
    nome + ' · ' + (compAtt ? compAtt.label : key) + (implicate.length ? ' + ' + implicate.join(', ') : ''),
  );
  if (typeof _insertHrEvento === 'function') {
    const fmt =
      opz && opz.formatore
        ? String(opz.formatore).trim()
        : chiediPunti === true
          ? ((await chiediTesto('Formatore che ha svolto la formazione (opzionale):', '')) || '').trim()
          : '';
    _insertHrEvento(
      nome,
      'formazione',
      'Competenza certificata: ' +
        (compAtt ? compAtt.label : key) +
        (implicate.length ? ' · con i livelli sotto: ' + implicate.join(', ') : '') +
        (fmt ? ' · formatore: ' + fmt : '') +
        (chiediPunti === 'livelli' ? ' · dai turni del piano' : ''),
    );
  }
  if (chiediPunti === 'livelli') {
    // INCENTIVO come la spunta in Formazione, gia confermato nell elenco: punti della
    // competenza, punti dei livelli raggiunti, premio del livello (anti-doppioni in
    // _insertPuntiEvento)
    const cfgP = getPuntiConfig();
    const az = (cfgP.azioni || []).find((a) => a.key === 'competenza');
    if (az && az.punti)
      await _insertPuntiEvento(
        nome,
        az.punti,
        'competenza',
        'Competenza certificata: ' + (compAtt ? compAtt.label : key) + ' (dai turni del piano)',
      );
    const dopo = livDi(c);
    for (const x of puntiPassaggioLivello(prima, dopo, repC, cfgP))
      await _insertPuntiEvento(nome, x.punti, 'livello_' + x.lv, 'Raggiunto Livello ' + x.lv + ' multidisciplinare');
    if (dopo > prima && dopo >= 2) {
      const premio = incentiviVisibili(cfgP) ? premioLivelloDi(dopo, repC, cfgP) : '';
      logAzione('Passaggio livello', nome + ' → Livello ' + dopo + ' (dai turni del piano)');
      if (typeof _insertHrEvento === 'function')
        _insertHrEvento(nome, 'livello', 'Raggiunto Livello ' + dopo + ' multidisciplinare (dai turni del piano)');
      if (typeof _notificaIncentivo === 'function')
        _notificaIncentivo(
          nome,
          nome + ' · raggiunto il livello ' + dopo,
          'Competenze fino al livello ' + dopo + ' certificate' + (premio ? ' · premio: ' + premio : ''),
        );
    }
  } else if (chiediPunti) {
    const az = getPuntiConfig().azioni.find((a) => a.key === 'competenza');
    if (
      az &&
      az.punti &&
      incentiviAttivi('competenza') &&
      (await chiediConferma(
        'Assegnare ' + az.punti + ' punti a ' + nome + ' per "' + (compAtt ? compAtt.label : key) + '"?',
      ))
    )
      await _insertPuntiEvento(
        nome,
        az.punti,
        'competenza',
        'Competenza certificata: ' + (compAtt ? compAtt.label : key),
      );
    const dopo = livDi(c);
    for (const x of puntiPassaggioLivello(prima, dopo, repC))
      await _insertPuntiEvento(nome, x.punti, 'livello_' + x.lv, 'Raggiunto Livello ' + x.lv + ' multidisciplinare');
    if (dopo > prima) await _proponiContrattoFisso(c, dopo);
  }
  toast(nome + ' certificato: ' + (compAtt ? compAtt.label : key));
  return true;
}

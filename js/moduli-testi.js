/**
 * Diario Collaboratori · Casino Lugano SA
 * © 2026 Suisse Prestige Sagl, Via Rinaldo Simen 18, 6900 Lugano, Svizzera. Tutti i diritti riservati.
 * Uso consentito solo con licenza (vedi il file LICENZA).
 * File: moduli-testi.js
 *
 * TESTI DEI MODULI CON L INTELLIGENZA ARTIFICIALE (v478): allineamento, apprezzamento, RDI,
 * "Migliora testo" e Assistente testo.
 * - NOMI: prima dell invio collaboratori e clienti diventano segnaposto; nella risposta tornano
 *   com erano scritti. Le parole comuni che sono anche cognomi ("la somma", "della") non si
 *   toccano piu (22/12/2026: "la somma" diventava una persona).
 * - GENERE: lei o lui da "Sig./Sig.ra" o dal testo; se non si capisce si chiede.
 * - CONTROLLI: importi, orari e date persi o aggiunti, procedure citate fuori elenco.
 * - PROCEDURE: l elenco NON sta nel codice (il sito e pubblico) ma nell impostazione
 *   "moduli_regole", che si legge solo dopo l accesso e che cambia solo l amministratore.
 * - UN FOGLIO: caratteri e spazi un po piu stretti e, se non basta, proposta di riassunto.
 */

// ---------------------------------------------------------------- nomi
const _AI_SEGNAPOSTO_RE = /\[\s*(COLLABORATORE|CLIENTE|PERSONA|DATO)(?:\s*(\d+))?\s*\]/gi;
let _aiNomiMappa = []; // { seg, nome, scritto, intero } della chiamata in corso
const _AI_TITOLO_RE = /^(?:sig\.?\s?ra|sig\.?\s?na|signor[ae]?|sig|s\.re)\.?\s+/i;
const _AI_PARTICELLE = new Set(
  "di de del della dello dei degli delle da dal dalla d' lo la le li il el van von al to".split(' '),
);
// parole di tutti i giorni che possono essere anche un cognome o un nome: scritte minuscole
// sono sempre la parola comune
const _AI_PAROLE_COMUNI = new Set(
  (
    'somma asta basso bassa bianchi bianco rossi rosso verdi neri bruno grasso branca lima pace papa prete pin ' +
    'nome cognome clemente costa costo conti conte corso corsi massimo massima liberale valenti gloria chiara ' +
    'serena donato santo santi sassi sala cassa banca bar guardia guerra fiore fiori forte giusto giusta gentile ' +
    'leone monte monti moro nota oro perla piazza ponte porta re riva rosa sera serra sole testa torre villa vita ' +
    'viola vittoria campo casa caro cara croce ferro ferri fine franco grande greco longo lungo mancini marino ' +
    'martello messina messa pepe piccolo quadri ricci ricco salvo sarto silvestri speranza stella valle vento ' +
    'allegra bella bello buono buona cortese felice innocente onesti pagano parente parenti primo secondo terzo ' +
    'quarto quinto sesto settimo ottavo decimo amore aurora alba luna luce grazia maggio marzo aprile agosto'
  ).split(' '),
);
// sigle e parole con la maiuscola che non sono mai il nome di un cliente
const _AI_NON_NOMI =
  /^(?:chf|eur|usd|gbp|euro|lrd|pep|cctv|log|ir|vip|sup|sup_\w+|cas|rec|surv|sic|bok|dir|co|cr|isp|sa|aaga|nrt|gd|cd\d*|qm|asterix|kiosk|reception|lugano|class|casin[oò]|poker|il|lo|la|i|gli|le|un|una|alle|dalle|in|con|per|che|non|ha|si|e|ed)$/i;

function _aiSenzaTitolo(n) {
  return String(n || '')
    .trim()
    .replace(_AI_TITOLO_RE, '')
    .replace(/\s+/g, ' ');
}
// "Sig.ra" / "Sig." scritto davanti al nome, in forma unica; '' se non c e
function _moduloTitoloNome(n) {
  const t = String(n || '').trim();
  if (/^(?:sig\.?\s?ra|sig\.?\s?na|signora)\.?\s+/i.test(t)) return 'Sig.ra';
  return /^(?:sig|signore?|s\.re)\.?\s+/i.test(t) ? 'Sig.' : '';
}
function _aiNomeRe(parte) {
  const esc = parte
    .trim()
    .split(/\s+/)
    .map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('\\s+');
  return new RegExp('(^|[^\\p{L}])(' + esc + ')(?![\\p{L}])', 'giu');
}
// modi in cui si puo scrivere un nome: intero (in ogni ordine), cognome con particella, pezzo singolo
function _aiVariantiNome(nome) {
  const p = nome.split(/\s+/).filter(Boolean);
  const partic = (x) => _AI_PARTICELLE.has(x.toLowerCase());
  const interi = [];
  if (p.length > 1)
    for (let i = 0; i < p.length; i++) {
      // niente rotazioni che spezzano una particella dal suo cognome
      if (i && partic(p[i - 1])) continue;
      interi.push(p.slice(i).concat(p.slice(0, i)).join(' '));
    }
  const composti = [];
  for (let i = 0; i < p.length - 1; i++) {
    if (!partic(p[i]) || (i && partic(p[i - 1]))) continue;
    let j = i;
    while (j < p.length - 1 && partic(p[j])) j++;
    composti.push(p.slice(i, j + 1).join(' '));
  }
  const singoli = p.filter((x) => x.length >= 3 && !partic(x) && !/\.$/.test(x));
  return { interi, composti, singoli };
}
function _aiInizioFrase(prima) {
  const s = prima.replace(/[\s"'«“(]+$/u, '');
  if (!s) return true;
  if (/(?:^|[^\p{L}])(?:sig|sig\.?ra|s\.re|dott|dott\.ssa)\.$/iu.test(s)) return false;
  return /[.!?:;•\n–-]$/u.test(s) || /\n\s*$/.test(prima);
}
function _aiSeg(tipo) {
  const n = _aiNomiMappa.filter((x) => x.tipo === tipo).length;
  return '[' + tipo + (n ? ' ' + (n + 1) : '') + ']';
}
// clienti: le parole con la maiuscola dopo "cliente", "ospite", "giocatore" (anche con Sig.)
// clienti senza la parola "cliente" davanti: "il S.re ROSSI Mario" o "Rossi Mario (ITA 01.02.1970)"
const _AI_NASCITA = '\\((?:[A-Z]{2,3}[\\s,.-]+)?(?:nat[oa]\\s+(?:il\\s+)?)?\\d{1,2}[./-]\\d{1,2}[./-]\\d{4}\\)';
const _AI_CLIENTE_SCRITTO = new RegExp(
  "((?:^|[^\\p{L}])(?:[Ss]\\.re\\s+|(?:[Ss]ig\\.?\\s?(?:ra)?\\.?\\s+)?(?=(?:\\p{Lu}[\\p{L}'’-]+\\s+){1,4}" +
    _AI_NASCITA +
    ")))((?:\\p{Lu}[\\p{L}'’-]+)(?:\\s+\\p{Lu}[\\p{L}'’-]+){0,3})",
  'gu',
);
function _aiNascondiClienti(testo, altra, tranne, tipo) {
  const T = tipo || 'CLIENTE';
  const re =
    altra ||
    /((?:^|[^\p{L}])(?:client[ei]|ospit[ei]|giocat(?:ore|rice|ori))\s*:?\s+(?:(?:sig\.?\s?ra|sig\.?\s?r?|signor[ae]?|s\.re)\.?\s+)?)((?:\p{Lu}[\p{L}'’-]+)(?:\s+\p{Lu}[\p{L}'’-]+){0,3})/giu;
  const trovati = [];
  let out = testo.replace(re, (tutto, prima, nome) => {
    const parole = nome.split(/\s+/);
    let k = 0;
    // la ricerca non guarda le maiuscole (per "Cliente"): qui si tengono solo le parole maiuscole
    while (k < parole.length && /^\p{Lu}/u.test(parole[k]) && !_AI_NON_NOMI.test(parole[k])) k++;
    if (!k) return tutto;
    const scritto = parole.slice(0, k).join(' ');
    if (tranne && tranne(scritto)) return tutto;
    let v = _aiNomiMappa.find((x) => x.tipo === T && x.scritto.toLowerCase() === scritto.toLowerCase());
    if (!v) {
      v = { tipo: T, seg: _aiSeg(T), nome: scritto, scritto, intero: true };
      _aiNomiMappa.push(v);
      trovati.push(v);
    }
    return prima + v.seg + (k < parole.length ? ' ' + parole.slice(k).join(' ') : '');
  });
  // lo stesso cliente nominato di nuovo piu avanti, anche con il solo cognome
  trovati.forEach((v) => {
    [v.scritto].concat(v.scritto.split(/\s+/).filter((x) => x.length >= 4)).forEach((p) => {
      // cognome che e anche una parola comune: solo con la maiuscola dentro la frase
      out = out.replace(_aiNomeRe(p), (t, a, m, pos, tutto) =>
        /^\p{Lu}/u.test(m) && (!_AI_PAROLE_COMUNI.has(m.toLowerCase()) || !_aiInizioFrase(tutto.slice(0, pos) + a))
          ? a + v.seg
          : t,
      );
    });
  });
  return out;
}
// "dott. Ferri", "Sig.ra Conti"
const _AI_PERSONA_TITOLO =
  /((?:^|[^\p{L}])(?:[Ss]ig\.?\s?(?:ra|na)|[Ss]ig\.?|[Ss]ignor[ae]?|[Dd]ott\.?\s?(?:ssa)?|[Dd]r\.?\s?(?:ssa)?|[Aa]vv\.?|[Ii]ng\.?|[Pp]rof\.?\s?(?:ssa)?)\.?\s+)((?:\p{Lu}[\p{L}'’-]+)(?:\s+\p{Lu}[\p{L}'’-]+){0,2})/gu;
// indirizzi mail, IBAN e telefoni
const _AI_CONTATTI =
  /[\w.+-]+@[\w-]+(?:\.[\w-]+)+|\b[A-Z]{2}(?=(?:\s?[A-Z]?\d){10})\d{2}(?:\s?[A-Z0-9]{4}){3,7}(?:\s?[A-Z0-9]{1,3})?\b|(?<![\d.,'’])(?:(?:\+|00)[1-9]\d(?:[\s./-]?\(?0?\)?\d){8,10}|0\d{2}[\s./-]?\d{3}[\s./-]?\d{2}[\s./-]?\d{2})(?!\d)/g;
function _aiNascondiContatti(testo) {
  return testo.replace(_AI_CONTATTI, (x) => {
    let v = _aiNomiMappa.find((y) => y.tipo === 'DATO' && y.scritto === x);
    if (!v) _aiNomiMappa.push((v = { tipo: 'DATO', seg: _aiSeg('DATO'), nome: x, scritto: x, intero: true }));
    return v.seg;
  });
}
function _aiAnonimizza(testo, nomi) {
  _aiNomiMappa = [];
  let out = String(testo || '');
  if (!out.trim()) return out;
  out = _aiNascondiClienti(_aiNascondiContatti(out));
  // prima dei collaboratori: il nome di un cliente puo essere anche quello di un collega.
  // Chi e in anagrafica con nome e cognome, o e la persona del modulo, non diventa un cliente
  const chiave = (n) => _aiSenzaTitolo(n).toLowerCase().split(/\s+/).sort().join(' ');
  const noti = new Set(
    (nomi || [])
      .concat(((typeof collaboratoriCache !== 'undefined' && collaboratoriCache) || []).map((c) => c.nome))
      .map(chiave),
  );
  const delModulo = new Set((nomi || []).flatMap((n) => chiave(n).split(' ')));
  out = _aiNascondiClienti(
    out,
    _AI_CLIENTE_SCRITTO,
    (n) => noti.has(chiave(n)) || (!/\s/.test(n) && delModulo.has(n.toLowerCase())),
  );
  const visti = {};
  const persone = [];
  const aggiungi = (n, principale) => {
    const k = _aiSenzaTitolo(n);
    if (k.length < 3 || visti[k.toLowerCase()] || /^(?:cognome nome|nome cognome)$/i.test(k)) return;
    visti[k.toLowerCase()] = true;
    persone.push({ nome: k, principale, v: _aiVariantiNome(k), voce: null });
  };
  (nomi || []).forEach((n) => aggiungi(n, true));
  ((typeof collaboratoriCache !== 'undefined' && collaboratoriCache) || []).forEach((c) => aggiungi(c.nome, false));
  const segna = (p, scritto, intero) => {
    if (!p.voce) {
      p.voce = { tipo: 'COLLABORATORE', seg: _aiSeg('COLLABORATORE'), nome: p.nome, scritto, intero: !!intero };
      _aiNomiMappa.push(p.voce);
    }
    if (intero) p.voce.intero = true;
    return p.voce.seg;
  };
  // la persona del modulo e sempre [COLLABORATORE], anche se nominata dopo un altra o mai
  // (prova con l AI vera del 22/12/2026: restava scritto [COLLABORATORE] nel documento)
  persone.filter((p) => p.principale).forEach((p) => segna(p, p.nome, true));
  // 1) nome intero, in qualsiasi ordine e con qualsiasi maiuscola
  persone.forEach((p) =>
    p.v.interi.forEach((x) => {
      out = out.replace(_aiNomeRe(x), (t, a, m) => a + segna(p, m, true));
    }),
  );
  // 2) cognome con particella ("Della Pica"): solo se scritto come un nome, "della pace" no
  persone.forEach((p) =>
    p.v.composti.forEach((x) => {
      out = out.replace(_aiNomeRe(x), (t, a, m) =>
        /^\p{Lu}/u.test(m.split(/\s+/).pop()) || !_AI_PAROLE_COMUNI.has(m.split(/\s+/).pop().toLowerCase())
          ? a + segna(p, m, false)
          : t,
      );
    }),
  );
  // 3) solo cognome o solo nome. Se lo portano in piu persone vale chi e gia nel testo
  const perPezzo = new Map();
  persone.forEach((p) =>
    p.v.singoli.forEach((x) => {
      const k = x.toLowerCase();
      if (!perPezzo.has(k)) perPezzo.set(k, []);
      perPezzo.get(k).push(p);
    }),
  );
  [...perPezzo.keys()]
    .sort((a, b) => b.length - a.length)
    .forEach((k) => {
      const chi = perPezzo.get(k);
      const comune = _AI_PAROLE_COMUNI.has(k);
      out = out.replace(_aiNomeRe(k), (t, a, m, pos, tutto) => {
        const p = chi.find((x) => x.principale) || chi.find((x) => x.voce) || chi[0];
        if (comune) {
          if (!/^\p{Lu}/u.test(m)) return t;
          if (!p.principale && _aiInizioFrase(tutto.slice(0, pos) + a)) return t;
        }
        return a + segna(p, m, false);
      });
    });
  // ultima: persone esterne con il titolo davanti (chi era in anagrafica e gia un segnaposto)
  return _aiTogliNascita(_aiNascondiClienti(out, _AI_PERSONA_TITOLO, null, 'PERSONA'));
}
// "(ITA 22.04.1974)" accanto al cliente: non si invia e non va scambiata per la data del fatto.
// Il programma la rimette dopo il nome, la prima volta che compare
function _aiTogliNascita(testo) {
  return testo.replace(new RegExp('(\\[CLIENTE(?: \\d+)?\\])\\s*(' + _AI_NASCITA + ')', 'g'), (t, seg, nascita) => {
    const v = _aiNomiMappa.find((x) => x.seg === seg);
    if (!v || v.nascita) return t;
    v.nascita = nascita;
    return seg;
  });
}
function _aiRimettiNascita(testo) {
  return _aiNomiMappa.reduce(
    (t, v) => {
      if (!v.nascita || v.nascitaMessa || !t.includes(v.seg)) return t;
      v.nascitaMessa = true;
      return t.replace(v.seg, () => v.seg + ' ' + v.nascita);
    },
    String(testo || ''),
  );
}
// nella risposta tornano i nomi: per intero la persona del modulo e chi era scritto per intero,
// gli altri come li ha scritti l utente (mai un nome che nel testo non c era)
function _aiRipristina(testo) {
  const S = '(?:(?:sig\\.?\\s?ra|sig\\.?|signora?)\\s+)?';
  let t = String(testo || '');
  // "Sig.ra [COLLABORATORE] Sig.ra [COLLABORATORE]" -> una volta sola
  t = t.replace(
    new RegExp(
      '(' + S + '\\[\\s*(?:COLLABORATORE|CLIENTE|PERSONA|DATO)(?:\\s*\\d+)?\\s*\\])(?:\\s+' + S + '\\1)+',
      'gi',
    ),
    '$1',
  );
  t = t.replace(
    new RegExp('(\\[\\s*(COLLABORATORE|CLIENTE|PERSONA|DATO)(?:\\s*\\d+)?\\s*\\])(?:\\s+' + S + '\\1)+', 'gi'),
    '$1',
  );
  return _aiRimettiNascita(t).replace(_AI_SEGNAPOSTO_RE, (tutto, tipo, n) => {
    const seg = '[' + tipo.toUpperCase() + (n && parseInt(n) > 1 ? ' ' + parseInt(n) : '') + ']';
    const m = _aiNomiMappa.find((x) => x.seg === seg);
    return m ? (m.intero ? m.nome : m.scritto) : tutto;
  });
}
const _AI_REGOLA_SEGNAPOSTO =
  '\n- Le persone compaiono come segnaposto [COLLABORATORE], [COLLABORATORE 2], [CLIENTE], [PERSONA], e i contatti come [DATO]: lasciali ESATTAMENTE così, scrivi ognuno una volta sola per frase e non inventare nomi';

// ---------------------------------------------------------------- lei o lui
// 'f', 'm' oppure '' quando non si capisce. testo: gia con i segnaposto
function _moduloGenere(campoNome, testo) {
  const c = String(campoNome || '').trim();
  if (/^(?:sig\.?\s?ra|signora)\b/i.test(c)) return 'f';
  if (/^(?:sig\.?|signore?)\s/i.test(c)) return 'm';
  const t = String(testo || '');
  const f =
    /(?:sig\.?\s?ra|signora)\s+\[COLLABORATORE\]/i.test(t) ||
    /\b(?:collaboratrice|impiegata)\b(?!\s+(?:sig\.?(?:ra)?\s+)?\[COLLABORATORE \d)/i.test(t);
  const m =
    /(?:sig\.?r?|signore?)\s+\[COLLABORATORE\]/i.test(t.replace(/sig\.?\s?ra/gi, '')) ||
    /\b(?:il|del|al|dal|un)\s+(?:collaboratore|impiegato)\b(?!\/)(?!\s+(?:sig\.?(?:ra)?\s+)?\[COLLABORATORE \d)/i.test(
      t,
    );
  return f === m ? '' : f ? 'f' : 'm';
}
async function _moduloGenereChiedi(campoNome, testo) {
  const g = _moduloGenere(campoNome, testo);
  if (g) return g;
  // gia risposto per questa persona in questo modulo
  const sel = document.getElementById('mod-titolo');
  if (sel && sel.dataset.genere) return sel.dataset.genere;
  const scelta = await chiediScelta(
    'Il testo riguarda una collaboratrice o un collaboratore?\n\nPer non rispondere ogni volta, scegli Sig.ra o Sig. in «Titolo sul documento».',
    [
      { valore: 'f', etichetta: 'Collaboratrice' },
      { valore: 'm', etichetta: 'Collaboratore' },
    ],
    { titolo: 'Lei o lui' },
  );
  if (sel && scelta) sel.dataset.genere = scelta;
  return scelta;
}
// ultima rete: le frasi standard restate al maschile (o "il/la collaboratore/trice")
function _moduloAccorda(testo, genere) {
  if (!genere) return String(testo || '');
  const f = genere === 'f';
  const come = (orig, x) => (/^\p{Lu}/u.test(orig) ? x[0].toUpperCase() + x.slice(1) : x);
  let t = String(testo || '')
    .replace(/\b(?:il\/la|la\/il)\s+collaborat(?:ore\/(?:trice|collaboratrice)|rice\/tore)/gi, (m) =>
      come(m, f ? 'la collaboratrice' : 'il collaboratore'),
    )
    .replace(/\b(?:il Sig\.?\s?\/\s?la Sig\.?ra|Sig\.?\s?\/\s?Sig\.?ra)/gi, (m) =>
      /^il/i.test(m) ? come(m, f ? 'la Sig.ra' : 'il Sig.') : f ? 'Sig.ra' : 'Sig.',
    );
  // non se la frase parla di un altra persona ([COLLABORATORE 2]) o di un collega in generale
  const altra = '(?!\\s+(?:sig\\.?(?:ra)?\\s+)?\\[COLLABORATORE \\d)';
  if (f) {
    const art = { il: 'la', del: 'della', al: 'alla', dal: 'dalla', nel: 'nella', sul: 'sulla' };
    t = t.replace(new RegExp('\\b(il|del|al|dal|nel|sul)\\s+collaboratore\\b' + altra, 'gi'), (m, a) =>
      come(a, art[a.toLowerCase()] + ' collaboratrice'),
    );
    t = t.replace(/\bSig\.?\s+(\[COLLABORATORE\])/g, 'Sig.ra $1');
  } else {
    const art = { la: 'il', della: 'del', alla: 'al', dalla: 'dal', nella: 'nel', sulla: 'sul' };
    t = t.replace(new RegExp('\\b(la|della|alla|dalla|nella|sulla)\\s+collaboratrice\\b' + altra, 'gi'), (m, a) =>
      come(a, art[a.toLowerCase()] + ' collaboratore'),
    );
    t = t.replace(/\bSig\.?\s?ra\s+(\[COLLABORATORE\])/g, 'Sig. $1');
  }
  return t;
}

// ---------------------------------------------------------------- sigle delle procedure
// richiesta del titolare 22/12/2026: "come nelle procedure", anche nelle mail dell Assistente
function _aiSigle(testo) {
  const rep = typeof currentReparto !== 'undefined' ? currentReparto : 'slots';
  const sup = { slots: 'SUP_FBS', tavoli: 'SUP_LG' }[rep];
  let t = String(testo || '')
    .replace(
      /\bsupervisor(?:e|i)?\s+(?:(?:di sala|del settore|dei|degli|delle|di)\s+)?(?:fo\.?\s?bo\.?\s?slot|slots?)\b/gi,
      'SUP_FBS',
    )
    .replace(
      /\bsupervisor(?:e|i)?\s+(?:(?:di sala|del settore|dei|degli|di)\s+)?(?:tavoli|tavolo|live\s?game)\b/gi,
      'SUP_LG',
    )
    // sigla gia spiegata fra parentesi: resta la sigla
    .replace(/\bsupervisor(?:e|i)?\s*\((SUP_\w+)\)/gi, '$1')
    .replace(/\bslot attendants?\b/gi, 'SA')
    .replace(/\bcroupiers?\b/gi, 'CR')
    .replace(/\bcassier[ea]\b/gi, 'CAS')
    .replace(/\breceptionist\b/gi, 'REC')
    .replace(/\bispettore(?:\s+(?:di|al)\s+tavolo|\s+tavolo)?\b/gi, 'ISP')
    .replace(/\bincident report\b/gi, 'IR')
    .replace(/\b(la|alla|dalla|della|con la|a|di|da)\s+sorveglianza\b(?!\s+(?:video|del|delle|dei))/gi, '$1 SURV');
  if (sup) t = t.replace(/\bsupervisor(?:e|i)?\b(?!\s+[A-Z])/gi, sup);
  return t.replace(/\b(\w+)\s+\(\1\)/g, '$1');
}
// QUANTO DOVUTO E QUANTO CONSEGNATO: chi ha avuto di meno lo dicono i numeri, non le parole
// (caso del 22/12/2026: "a favore del cliente" con meno soldi consegnati; l AI lo ripeteva)
function _moduloVersoImporti(dati) {
  const t = String(dati || '');
  const n = "(\\d[\\d'’.,]*\\d|\\d)";
  // "EUR 4210,50" oppure "4210,50 in banconote euro"
  const num =
    '(?:(EUR|CHF|Euro)\\.?\\s*' + n + '|' + n + '\\s*(?:in\\s+)?(?:banconote\\s+|gettoni\\s+)?(EUR|CHF|Euro)\\b)';
  const cerca = (verbo) => {
    const m = t.match(new RegExp(verbo + '[^;\\n]{0,90}?' + num, 'i'));
    if (!m) return null;
    const v = [..._moduloNumeri(m[2] || m[3])][0];
    return v ? { valuta: (m[1] || m[4]).toUpperCase().slice(0, 2), v: parseFloat(v) } : null;
  };
  const dovuto = cerca('(?:registrat[ao]|dovut[ao]|spettante)');
  const dato = cerca('\\b(?:consegnat[ao]|consegna|fornit[ao]|fornisce|pagat[ao]|versat[ao]|dat[oi])\\b');
  if (!dovuto || !dato || dovuto.valuta !== dato.valuta || dovuto.v === dato.v) return '';
  return dato.v < dovuto.v ? 'sfavore' : 'favore';
}
// ---------------------------------------------------------------- numeri: persi o aggiunti
const _MODULO_MESI = [
  'gennaio|januar|janvier|january',
  'febbraio|februar|février|february',
  'marzo|märz|mars|march',
  'aprile|april|avril',
  'maggio|mai|may',
  'giugno|juni|juin|june',
  'luglio|juli|juillet|july',
  'agosto|august|août',
  'settembre|september|septembre',
  'ottobre|oktober|octobre|october',
  'novembre|november',
  'dicembre|dezember|décembre|december',
];
function _moduloNumeri(testo) {
  // i contatti non sono numeri del fatto: si controllano a parte
  let t = ' ' + String(testo || '').replace(_AI_CONTATTI, ' ') + ' ';
  const out = new Set();
  const togli = (re, fn) => {
    t = t.replace(re, (...a) => {
      const v = fn(...a);
      if (v) out.add(v);
      return ' ';
    });
  };
  // riferimenti alle procedure e agli articoli: non sono dati del fatto
  togli(/\b(?:QM\s*)?\d{1,2}-\d{3}\b/gi, () => '');
  togli(/\b(?:art|cpv|artt)\.?\s*\d+\w*/gi, () => '');
  togli(/\b(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d{2})\b/g, (m, g, me, a) =>
    [g.padStart(2, '0'), me.padStart(2, '0'), a.length === 2 ? '20' + a : a].join('.'),
  );
  // "5 gennaio 2027" = 05.01.2027, "5 gennaio" = 05.01 (anche nelle altre lingue)
  _MODULO_MESI.forEach((nomi, i) => {
    const me = String(i + 1).padStart(2, '0');
    const data = (g, a) => g.padStart(2, '0') + '.' + me + (a ? '.' + a : '');
    togli(
      new RegExp(
        '(?<!\\d)(\\d{1,2})(?:[.°º]|st|nd|rd|th|er)?\\s+(?:' + nomi + ')(?!\\p{L})(?:,?\\s+(\\d{4})(?!\\d))?',
        'giu',
      ),
      (m, g, a) => data(g, a),
    );
    togli(new RegExp('(?<!\\p{L})(?:' + nomi + ')\\s+(\\d{1,2})(?!\\d)(?:,?\\s+(\\d{4})(?!\\d))?', 'giu'), (m, g, a) =>
      data(g, a),
    );
  });
  togli(/\b([01]?\d|2[0-3]):([0-5]\d)\b/g, (m, h, mi) => h.padStart(2, '0') + ':' + mi);
  togli(/\bore\s+([01]?\d|2[0-3])[.,]([0-5]\d)\b/gi, (m, h, mi) => h.padStart(2, '0') + ':' + mi);
  // "alle 14" = 14:00
  togli(
    /\b(?:alle|dalle|ore|um)\s+(?:ore\s+)?([01]?\d|2[0-3])(?![\d.,:'’]*\d|\s*(?:chf|eur))/gi,
    (m, h) => h.padStart(2, '0') + ':00',
  );
  togli(/\b([01]?\d|2[0-3])\s*(?:uhr|h|heures?)\b/gi, (m, h) => h.padStart(2, '0') + ':00');
  // importi e altri numeri: 4'210,50 = 4210.50 = 4210.5
  togli(/\d{1,3}(?:['’ .]\d{3})+(?:[.,]\d{1,2})?(?!\d)|\d+(?:[.,]\d{1,2})?(?!\d)/g, (m) => {
    let x = m.replace(/['’ ]/g, '');
    x = /^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(x) ? x.replace(/\./g, '').replace(',', '.') : x.replace(',', '.');
    const n = parseFloat(x);
    // i numeri di una cifra (1., 2 persone) cambiano forma senza cambiare i fatti
    return isNaN(n) || n < 10 ? '' : String(n);
  });
  return out;
}
// lo stesso dato scritto in un altro modo (avvisi sbagliati nelle prove vere del 30/12/2026):
// «13.30» e «13:30», «alle 19 invece delle 20» e «20:00», «5, 12 e 19 dicembre» e «dicembre 5, 12 e 19»
function _moduloStessoDato(x, dove, qui, altrove) {
  const importo = (n, t) =>
    new RegExp('(?:chf|eur|fr\\.?)\\s*' + n + '(?!\\d)|(?<!\\d)' + n + '\\s*(?:chf|eur|franchi|euro)', 'i').test(t);
  const mesi = (t) => {
    const m = new Set([..._moduloNumeri(t)].filter((y) => /^\d\d\.\d\d(\.\d{4})?$/.test(y)).map((y) => y.slice(3, 5)));
    _MODULO_MESI.forEach((n, i) => {
      if (new RegExp('(?<!\\p{L})(?:' + n + ')(?!\\p{L})', 'iu').test(t)) m.add(String(i + 1).padStart(2, '0'));
    });
    return m;
  };
  const daSolo = (n, t) => new RegExp('(?<![\\d.,:/])' + n + '(?![\\d:/]|[.,]\\d)').test(t);
  if (/^\d\d:\d\d$/.test(x)) {
    const [h, m] = x.split(':');
    if (m === '00' && daSolo('0?' + +h, altrove)) return !importo(+h, altrove);
    return (
      new RegExp('(?<![\\d.,])0?' + +h + '[.,]' + m + '(?!\\d)').test(altrove) && !importo(+h + '[.,]' + m, altrove)
    );
  }
  // giorno senza il mese accanto: il mese deve esserci in tutti e due i testi
  if (/^\d\d\.\d\d$/.test(x)) return daSolo('0?' + +x.slice(0, 2), altrove) && mesi(altrove).has(x.slice(3));
  if (/^\d+(\.\d+)?$/.test(x) && !importo(x.replace('.', '[.,]') + '0?', qui)) {
    const ora = [...dove].some((y) => /^\d\d:\d\d$/.test(y) && parseFloat(y.replace(':', '.')) === +x);
    const m = mesi(qui);
    return ora || [...dove].some((y) => /^\d\d\.\d\d$/.test(y) && +y.slice(0, 2) === +x && m.has(y.slice(3)));
  }
  return false;
}
function _moduloNumeriDiversi(prima, dopo) {
  const a = _moduloNumeri(prima);
  const b = _moduloNumeri(dopo);
  // "05.01" e "05.01.2027" sono lo stesso giorno, se l anno e scritto da una parte sola
  const manca = (x, dove) =>
    !dove.has(x) &&
    !(/^\d\d\.\d\d$/.test(x) && [...dove].some((y) => y.startsWith(x + '.'))) &&
    !(/^\d\d\.\d\d\.\d{4}$/.test(x) && dove.has(x.slice(0, 5)));
  return {
    persi: [...a].filter((x) => manca(x, b) && !_moduloStessoDato(x, b, prima, dopo)),
    nuovi: [...b].filter((x) => manca(x, a) && !_moduloStessoDato(x, a, dopo, prima)),
  };
}

// ---------------------------------------------------------------- procedure citate
let _moduliRegole = null; // { abbreviazioni, principi, regole: [{ codice, titolo, parole, testo, controllata }] }
function _moduliRegolePulisci(x) {
  const o = x && typeof x === 'object' ? x : {};
  const s = (v, n) =>
    String(v == null ? '' : v)
      .trim()
      .slice(0, n);
  const visti = {};
  return {
    abbreviazioni: s(o.abbreviazioni, 6000),
    principi: s(o.principi, 6000),
    regole: (Array.isArray(o.regole) ? o.regole : [])
      .map((r) => ({
        codice: s(r && r.codice, 40).replace(/^qm\s*/i, ''),
        titolo: s(r && r.titolo, 160),
        parole: s(r && r.parole, 600),
        testo: s(r && r.testo, 4000),
        controllata: !!(r && r.controllata),
      }))
      .filter((r) => r.codice && r.testo && !visti[r.codice.toLowerCase()] && (visti[r.codice.toLowerCase()] = true)),
  };
}
async function moduliRegoleCarica(forza) {
  // un elenco vuoto si rilegge: potrebbe essere stato caricato intanto da un altro PC
  if (_moduliRegole && _moduliRegole.regole.length && !forza) return _moduliRegole;
  const v = await getImp('moduli_regole');
  let x = {};
  try {
    x = v ? JSON.parse(v) : {};
  } catch (e) {}
  return (_moduliRegole = _moduliRegolePulisci(x));
}
// solo le procedure che c entrano con il fatto (parole chiave), al massimo 3: meno testo da
// inviare e niente citazioni a caso. Quelle con "sempre" fra le parole ci sono in ogni modulo
function _moduliRegoleAdatte(regole, testo) {
  const norm = (s) =>
    String(s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '');
  const t = ' ' + norm(testo).replace(/[^a-z0-9-]+/g, ' ') + ' ';
  return (regole || [])
    .map((r, i) => {
      const parole = norm(r.parole)
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);
      const cod = norm(r.codice).replace(/^qm\s*/, '');
      let p = t.includes(' ' + cod + ' ') ? 10 : 0;
      parole.forEach((w) => {
        if (w === 'sempre') p += 100;
        // inizio di parola: "cambi" vale per cambio e cambiare
        else if (t.includes(' ' + w)) p += w.includes(' ') ? 3 : 2;
      });
      return { r, p, i };
    })
    .filter((x) => x.p > 0)
    .sort((a, b) => b.p - a.p || a.i - b.i)
    .slice(0, 3)
    .map((x) => x.r);
}
// uso: '' = non conformita (la procedura ci deve essere); 'forma' = altri campi e Assistente:
// le procedure servono per scrivere cose giuste e si citano solo se il testo ne parla
function _moduliRegoleTesto(rg, adatte, uso) {
  return (
    (rg.abbreviazioni ? '\n\nABBREVIAZIONI: ' + rg.abbreviazioni : '') +
    (rg.principi ? '\n\nPRINCIPI: ' + rg.principi : '') +
    (uso === 'forma'
      ? '\n\nPROCEDURE INTERNE che riguardano l’argomento (da conoscere per scrivere cose corrette):\n'
      : '\n\nPROCEDURE CHE PUOI CITARE (solo queste, solo se c’entrano davvero con il fatto):\n') +
    (adatte.length
      ? adatte
          .map((r) => '• ' + (/^\d/.test(r.codice) ? 'QM ' : '') + r.codice + ' ' + r.titolo + ': ' + r.testo)
          .join('\n')
      : '(nessuna trovata per questo fatto)') +
    (uso === 'forma'
      ? '\nUsa i termini delle procedure e non scrivere niente che le contraddica. Se il testo parla di un comportamento, di una regola da seguire o di un’irregolarità trattati da una di queste, indica il numero ("come previsto dalla procedura QM ...") una volta sola; altrimenti non citarle. Non aggiungere obblighi o passaggi che il testo non chiede.'
      : '\nSe nessuna è adatta scrivi "[procedura da indicare]".') +
    ' Non citare mai un codice o un articolo che non è scritto qui sopra o nei dati.'
  );
}
function _moduliRegoleCitate(testo, dati, rg) {
  const cod = (s) => [...new Set(String(s || '').match(/\b\d{1,2}-\d{3}\b/g) || [])];
  const trova = (c) => rg.regole.find((r) => r.codice === c);
  const nelTesto = cod(testo);
  return {
    fuori: nelTesto.filter((c) => !trova(c) && !cod(dati).includes(c)),
    daControllare: nelTesto.filter((c) => trova(c) && !trova(c).controllata),
  };
}

// ---------------------------------------------------------------- istruzioni per l AI
// Le frasi fisse e la struttura le mette il programma (_moduloComponi): l AI riempie solo i
// contenuti. Con i testi interi (prova del 22/12/2026 con l AI vera) dimenticava la procedura,
// cambiava la formula d invito e inventava scadenze.
const _MODULO_STILE =
  'COMPITO: chi scrive dà pochi appunti; tu ne fai un testo professionale, chiaro e completo, che si capisce anche senza conoscere il caso. Dici le stesse cose, spiegate bene e in ordine: non serve essere brevi, serve essere precisi. Niente giri di parole, premesse, commenti o frasi che non dicono nulla.\nSTILE: italiano corretto e sobrio da documento aziendale, frasi complete e scorrevoli, passato prossimo. Nessun giudizio sulla persona, nessuna accusa di intenzione, nessuna ripetizione.\nGRAMMATICA: usa gli articoli ("presso la sala mensa", non "presso sala mensa") e solo i luoghi scritti negli appunti.\nSIGLE: per funzioni e settori usa le sigle delle procedure senza spiegarle (CAS, SUP_FBS, SURV, ISP, CR, SA, HR...).\nFEDELTÀ: tutti i fatti degli appunti e SOLO quelli. Vietato aggiungere cause, conseguenze, orari, firme, registri, provvedimenti o altre mancanze: se gli appunti non dicono che una cosa non è stata fatta, non scriverlo; non scrivere che la persona "ha riferito" o "ha ammesso" qualcosa se non c’è. Copia importi, valute, orari, date, numeri di LOG/IR e postazioni ESATTAMENTE. Importi così: CHF 3\'000, EUR 2\'157.90. Per le soglie: "pari o superiore a".';
function _moduloPromptGenere(g) {
  return g === 'f'
    ? '\nLa persona è una DONNA: "la collaboratrice", "la Sig.ra [COLLABORATORE]", participi al femminile, ovunque.'
    : g === 'm'
      ? '\nLa persona è un UOMO: "il collaboratore", "il Sig. [COLLABORATORE]", ovunque.'
      : '';
}
function _moduloPromptCampi(tipo, soloFatto) {
  if (tipo === 'apprezzamento')
    return 'CAMPI DEL JSON, in quest’ordine:\n- descrizione (testo): che cosa ha fatto, in 1-3 frasi che cominciano con "In data ..." o "Nel mese di ..." se c’è, poi "la collaboratrice Sig.ra [COLLABORATORE]" o "il collaboratore Sig. [COLLABORATORE]".\n- osservazioni (testo): UNA frase, "Ringraziamo la Sig.ra [COLLABORATORE] per ..." (o "il Sig."), legata a quel fatto, senza raccontarlo di nuovo.';
  return (
    'CAMPI DEL JSON, in quest’ordine:\n- analisi (testo, non va nel documento): elenca i fatti degli appunti uno per uno; per gli importi: quanto era dovuto, quanto è stato consegnato, chi ha avuto di MENO; che cosa si contraddice; quale procedura è adatta.\n- fatto (testo): un paragrafo in ordine di tempo con TUTTI i fatti elencati nell’analisi. Comincia con "In data ..., alle ore ..., presso ..." (solo le parti che ci sono: se manca la data comincia dall’ora, mai "in data non specificata"). Se il fatto emerge dalle immagini la prima frase comincia con "Dalla revisione delle immagini CCTV si rileva che" e poi data, ora e luogo. Poi "la collaboratrice Sig.ra [COLLABORATORE]" o "il collaboratore Sig. [COLLABORATORE]"; dopo basta "la collaboratrice" o "il collaboratore". Il cliente compra, cambia o deposita; CAS vende, registra o consegna. Gli importi seguono i numeri: se il cliente ha ricevuto meno del dovuto la differenza è a SUO SFAVORE, anche se negli appunti c’è scritto "a favore". Una spiegazione data dalla persona si riporta in modo neutro. Un LOG o un IR si cita alla fine ("Per i dettagli si rimanda al LOG ..." o "all’IR ...") SOLO se il numero è negli appunti.\n- valutazione (testo): SEMPRE presente, un paragrafo di 3-4 frasi che chi legge capisce senza aprire la procedura, in quest’ordine: 1) "La procedura QM (codice) prevede che ..." con i passaggi che riguardano questo fatto; 2) quale di questi passaggi non risulta rispettato e perché lo si vede dai fatti; 3) perché quel passaggio è importante, in modo concreto (per esempio: ciò che si consegna al cliente deve corrispondere a ciò che è registrato). Tono fermo e professionale ma senza giudizi: mai "grave", "negligenza", "inaccettabile". Non raccontare di nuovo il fatto. Una procedura, due solo se indispensabile. Se fra quelle elencate nessuna tratta questo comportamento scrivi solo: "Il comportamento non è conforme a [procedura da indicare]."' +
    (soloFatto
      ? ''
      : '\n- obiettivi (elenco di 1-3 testi): che cosa deve fare la persona perché QUESTO fatto non si ripeta; frase chiara e precisa che comincia con un verbo all’infinito minuscolo. Solo ciò che chiedono la procedura o gli appunti; ogni mancanza un punto; niente tempi in minuti, firme o passaggi inventati, niente punti generici.\n- scadenza (testo): il termine scritto negli appunti, altrimenti "A partire da subito".')
  );
}
// esempio di stile (fatto inventato): il modello imita il registro, non il contenuto
const _MODULO_ESEMPIO =
  '\n\nESEMPIO (fatto inventato: imita il modo, NON copiare fatti o frasi):\nappunti: "14.03.2025 20:15 lasciata aperta porta deposito dopo consegna merce, chiusa da un collega alle 20:40, dice che si è dimenticato"\nfatto: "In data 14.03.2025, alle ore 20:15, il collaboratore Sig. [COLLABORATORE] ha lasciato aperta la porta del deposito dopo la consegna della merce. La porta è stata chiusa da un collega alle ore 20:40. Il collaboratore ha riferito di essersene dimenticato."\nvalutazione: "La procedura QM 99-001 prevede che il deposito venga chiuso a ogni uscita e che chi esce per ultimo ne verifichi la chiusura. Dai fatti risulta che questa verifica non è stata eseguita, poiché la porta è rimasta aperta fino all’intervento di un collega. Il controllo è necessario affinché alla merce acceda soltanto il personale autorizzato."\nobiettivi: ["chiudere la porta del deposito a ogni uscita"]';
function _moduloPromptGenera(tipo, genere, regoleTesto, dati, livello, soloFatto) {
  return (
    'Sei un responsabile di settore del ' +
    _idAziendaPrompt() +
    ', casa da gioco svizzera. Dagli appunti prepara i contenuti di ' +
    (tipo === 'apprezzamento'
      ? 'un "Colloquio di apprezzamento"'
      : tipo === 'rdi'
        ? 'un "Rapporto disciplinare interno" di ' + (livello === 'II' ? 'II' : 'I') + '° livello'
        : 'un "Rilevamento di non conformità e colloquio di allineamento"') +
    '.\n' +
    _MODULO_STILE +
    _AI_REGOLA_SEGNAPOSTO +
    _moduloPromptGenere(genere) +
    regoleTesto +
    (tipo === 'apprezzamento' ? '' : _MODULO_ESEMPIO) +
    '\n\n' +
    _moduloPromptCampi(tipo, soloFatto) +
    (soloFatto
      ? '\nGli appunti possono essere già un testo quasi finito: tieni tutti i dettagli e, se è adatta, la procedura che vi è citata, ma NON ricopiare le frasi: riscrivile in forma professionale, al passato prossimo, con frasi collegate (per esempio "si presenta e intende acquistare" diventa "si è presentato per acquistare"; "1000 euro in meno del dovuto" diventa "con una differenza di EUR 1\'000 a sfavore del cliente").'
      : '') +
    '\n\nRispondi SOLO con il JSON.\n\nAPPUNTI:\n' +
    dati
  );
}
// SECONDA LETTURA: un altro modello confronta la bozza con gli appunti e corregge solo gli errori
function _moduloPromptRileggi(tipo, genere, regoleTesto, dati, bozza) {
  return (
    'Confronta la BOZZA di un documento del personale con gli APPUNTI e correggi SOLO gli errori veri. Se una frase è giusta lasciala identica: non riscrivere, non allungare, non aggiungere.\n\nERRORI DA CORREGGERE:\n- un fatto, importo, orario, data o mancanza che negli APPUNTI non c’è: toglilo;\n- un fatto degli APPUNTI che manca (recidiva, spiegazione della persona, correzione già avvenuta): aggiungilo in poche parole;\n- chi ha ricevuto di meno: se il cliente ha avuto meno del dovuto la differenza è "a sfavore del cliente";\n' +
    (tipo === 'apprezzamento'
      ? ''
      : '- la procedura citata non è fra quelle qui sotto o le si fa dire altro: correggi, o usa "[procedura da indicare]";\n- un obiettivo con tempi, firme o passaggi inventati: toglilo;\n') +
    '- grammatica, accordi, frasi incomplete.\nTieni sigle (CAS, SUP_FBS...), segnaposto come [COLLABORATORE] e [CLIENTE] e gli stessi campi JSON.' +
    _moduloPromptGenere(genere) +
    regoleTesto +
    '\n\nAPPUNTI:\n' +
    dati +
    '\n\nBOZZA:\n' +
    JSON.stringify(bozza) +
    '\n\nRispondi SOLO con il JSON corretto.'
  );
}
const _moduloTesto = (v) => (Array.isArray(v) ? v.join('\n') : typeof v === 'string' ? v : '').trim();
// dai contenuti dell AI ai campi del modulo: struttura e frasi fisse sono sempre le stesse
function _moduloPulisci(t, dati) {
  let x = _moduloTesto(t)
    // rimando a un LOG o IR che negli appunti non c e
    .replace(/\s*Per i dettagli si rimanda[^.]*?\b(\d+)\s*\./gi, (m, n) =>
      new RegExp('(^|\\D)' + n + '(\\D|$)').test(String(dati || '')) ? m : '',
    )
    .trim();
  if (x && !/[.!?\]]$/.test(x)) x += '.';
  return x;
}
function _moduloComponi(tipo, r, genere, dati) {
  if (tipo === 'apprezzamento')
    return { descrizione: _moduloPulisci(r.descrizione, dati), osservazioni: _moduloPulisci(r.osservazioni, dati) };
  const fatto = _moduloInizioFatto(_moduloPulisci(r.fatto, dati), dati);
  const val = _moduloPulisci(r.valutazione, dati);
  const punti = (Array.isArray(r.obiettivi) ? r.obiettivi : String(r.obiettivi || '').split('\n'))
    .map((x) =>
      String(x || '')
        .replace(/^[\s\-•*\d.)]+(?=\p{L})/u, '')
        .replace(/[\s;.,]+$/, ''),
    )
    .filter(Boolean)
    .slice(0, 4)
    .map((x) => x[0].toLowerCase() + x.slice(1));
  return {
    non_conformita: fatto ? fatto + '\n\n' + (val || '[procedura da indicare]') : '',
    obiettivo: punti.length
      ? 'Si invita formalmente ' +
        (genere === 'f' ? 'la collaboratrice' : 'il collaboratore') +
        ' a:\n' +
        punti.map((x, i) => '- ' + x + (i < punti.length - 1 ? ';' : '.')).join('\n')
      : '',
  };
}
// documenti del personale: compito 'testo' = il modello piu capace, 'json' = l altro. Se uno non
// risponde si prova con l altro. Il servizio esterno conta anche max_tokens nel limite al minuto
// (8000 con l abbonamento di oggi): istruzioni e risposta devono restare corte.
async function _moduloChiediJson(prompt, compito) {
  const corpo = {
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.2,
    top_p: 0.9,
    max_tokens: 2800,
    response_format: { type: 'json_object' },
  };
  const c = compito || 'testo';
  const altro = c === 'testo' ? 'json' : 'testo';
  try {
    return _aiLeggiJson(await aiChat(Object.assign({ model: aiModello(c) }, corpo), c));
  } catch (e) {
    if (aiModello(altro) === aiModello(c)) throw e;
    console.warn('AI moduli: ' + e.message + ' -> altro modello');
    return _aiLeggiJson(await aiChat(Object.assign({ model: aiModello(altro) }, corpo), altro));
  }
}
function _aiLeggiJson(txt) {
  const m = String(txt || '')
    .replace(/```(?:json)?\s*/g, '')
    .match(/\{[\s\S]*\}/);
  try {
    return JSON.parse(m ? m[0] : txt);
  } catch (e) {
    throw new Error('Risposta AI non valida: riprova');
  }
}
const _moduloScrivi = (id, v) => {
  const el = document.getElementById(id);
  if (!el || !v) return;
  el.value = v;
  if (el.tagName === 'TEXTAREA') {
    el.style.height = 'auto';
    el.style.height = Math.max(80, el.scrollHeight) + 'px';
  }
};
const _moduloVal = (id) => ((document.getElementById(id) || {}).value || '').trim();
const _MODULO_CAMPI = {
  allineamento: [
    ['non_conformita', 'mod-non-conf', 'Non conformità rilevata'],
    ['obiettivo', 'mod-obiettivo', 'Obiettivo concordato'],
  ],
  apprezzamento: [
    ['descrizione', 'mod-descrizione', 'Descrizione'],
    ['osservazioni', 'mod-osservazioni', 'Osservazioni'],
  ],
};
_MODULO_CAMPI.rdi = _MODULO_CAMPI.allineamento;
// righe da leggere prima di firmare: dette dall AI e trovate dal programma
function _moduloAvvisi(dati, testo, daControllare, rg, regoleTesto) {
  const out = (daControllare || []).slice();
  const n = _moduloNumeriDiversi(dati, testo);
  const nelleRegole = _moduloNumeri(regoleTesto || '');
  n.nuovi = n.nuovi.filter((x) => !nelleRegole.has(x));
  if (n.persi.length) out.push('Dati dei tuoi appunti che nel testo non trovo: ' + n.persi.join(', '));
  if (n.nuovi.length) out.push('Numeri che non erano nei tuoi appunti: ' + n.nuovi.join(', '));
  // parole messe in bocca alla persona (prova vera del 22/12/2026)
  if (
    /\bha(?:nno)?\s+(?:riferito|dichiarato|ammesso|affermato|spiegato|riconosciuto|confermato)\b/i.test(testo) &&
    !/\b(?:dice|dett[oa]|dichiar|riferi|ammett|ammess|afferm|spiega|riconosc|conferma|secondo (?:lei|lui))/i.test(dati)
  )
    out.push('Il testo riporta una dichiarazione della persona che non era nei tuoi appunti: toglila se non è vera');
  if (rg) {
    if (!rg.regole.length)
      out.push(
        'L’elenco delle procedure è vuoto: un amministratore lo carica in Impostazioni › Documenti › Procedure citate nei moduli',
      );
    const c = _moduliRegoleCitate(testo, dati, rg);
    if (c.fuori.length) out.push('Procedure citate che non sono nel tuo elenco: ' + c.fuori.join(', '));
    if (c.daControllare.length)
      out.push('Procedure non ancora confrontate con il documento originale: ' + c.daControllare.join(', '));
  }
  if (/\[procedura da indicare\]/i.test(testo)) out.push('Scrivi la procedura dove trovi "[procedura da indicare]"');
  return out;
}
function _moduloAvvisiHtml(avvisi, inizio) {
  return (
    '<span style="color:var(--c-verde,#2c6e49)">' +
    escP(inizio) +
    '</span>' +
    (avvisi.length
      ? '<div class="modulo-avvisi"><b>Da controllare prima di firmare</b><ul>' +
        avvisi.map((x) => '<li>' + escP(x) + '</li>').join('') +
        '</ul></div>'
      : '')
  );
}
// la data del fatto c e? le date di nascita non contano
function _moduloHaData(dati) {
  const t = String(dati || '');
  if (/\b\d{1,2}°?\s+(?:gen|feb|mar|apr|mag|giu|lug|ago|set|ott|nov|dic)/i.test(t)) return true;
  const minimo = new Date().getFullYear() - 5;
  return [...t.matchAll(/\b\d{1,2}[./-]\d{1,2}[./-](\d{4}|\d{2})\b/g)].some(
    (m) => +(m[1].length === 2 ? '20' + m[1] : m[1]) >= minimo,
  );
}
// uguale per "Genera tutti i campi" e per "Migliora testo": nomi nascosti (mappa di QUESTA
// chiamata), verso degli importi, avvisi, procedure adatte
function _moduloPrepara(tipo, dati, campoNome, rg) {
  const verso = _moduloVersoImporti(dati);
  const controlli = [];
  const giusto = (t) =>
    verso
      ? t.replace(/\ba\s+(s?favore)\s+(del|della|dei)\s+(client\w)/gi, (m, f, d, c) => 'a ' + verso + ' ' + d + ' ' + c)
      : t;
  if (giusto(dati) !== dati)
    controlli.push(
      'Avevi scritto "a ' +
        (verso === 'favore' ? 'sfavore' : 'favore') +
        ' del cliente", ma dagli importi il cliente ha ricevuto ' +
        (verso === 'favore' ? 'di più' : 'di meno') +
        ': nel testo c’è "a ' +
        verso +
        '"',
    );
  if (tipo !== 'apprezzamento' && !_moduloHaData(dati)) controlli.push('Manca la data del fatto: aggiungila nel testo');
  const anon = _aiAnonimizza(giusto(dati), [campoNome]);
  const regole =
    tipo === 'apprezzamento'
      ? _moduliRegoleTesto(rg, _moduliRegoleAdatte(rg.regole, dati), 'forma')
      : _moduliRegoleTesto(rg, _moduliRegoleAdatte(rg.regole, dati));
  return { giusto, controlli, anon, mappa: _aiNomiMappa, regole };
}
// da dove si sa il fatto resta sempre scritto (titolare 22/12/2026: "lo dice la CCTV, cioè la SURV");
// una data che manca non diventa "in data non specificata"
function _moduloInizioFatto(fatto, dati) {
  let t = String(fatto || '').replace(
    /\bin data\s+(?:non (?:specificata|indicata|precisata|nota)|sconosciuta|da (?:specificare|indicare))\s*,?\s*(\p{L})/giu,
    (m, x, pos) => (pos === 0 ? x.toUpperCase() : x),
  );
  if (
    t &&
    /\b(?:cctv|videosorveglianza|(?:immagini|revisione|visione|filmat[oi])\s+(?:delle?|dei|di)?\s*(?:immagini|telecamer[ae]|filmat[oi]|video))/i.test(
      dati,
    ) &&
    !/\b(?:cctv|immagini|filmat[oi]|videosorveglianza|telecamer[ae])\b/i.test(t)
  )
    t =
      'Dalla revisione delle immagini CCTV si rileva che' +
      (/^(?:in data|alle ore|alle|il giorno|presso)\b/i.test(t) ? ', ' : ' ') +
      (/^(?:\[|Sig|[A-Z]{2})/.test(t) ? t : t[0].toLowerCase() + t.slice(1));
  return t;
}
async function generaModuloAI(tipo) {
  const dati = _moduloVal('ai-gen-prompt');
  if (!dati) {
    toast("Scrivi una descrizione: la foto resta locale e non viene inviata all'AI");
    return;
  }
  if (!aiPronta()) {
    toast('Intelligenza artificiale non configurata: Impostazioni > Programma > Intelligenza artificiale');
    return;
  }
  // l AI riscrive tutti i campi: quelli compilati a mano si perderebbero
  const scritti = _MODULO_CAMPI[tipo].some(([, id]) => {
    const el = document.getElementById(id);
    return el && el.value.trim() && _moduloPartenza && _moduloPartenza.get(el) !== el.value;
  });
  if (
    scritti &&
    !(await chiediConferma('I campi hanno già del testo scritto: l’AI lo sostituisce. Continuare?', {
      titolo: 'Testo già scritto',
      ok: 'Sostituisci il testo',
      annulla: 'Tieni il mio testo',
      pericolo: true,
      attenzione: true,
    }))
  )
    return;
  const campoNome = _moduloNomeConTitolo();
  const genere = await _moduloGenereChiedi(campoNome, _aiAnonimizza(dati, [campoNome]));
  if (!genere) return;
  const btn = document.getElementById('btn-ai-gen');
  const status = document.getElementById('ai-gen-status');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Generazione in corso...';
  }
  if (status)
    status.textContent =
      "L'AI sta compilando i campi..." + (_moduloFotoB64 ? ' (la foto resta locale, non viene inviata)' : '');
  try {
    const rg = await moduliRegoleCarica();
    const { giusto, controlli, anon, mappa, regole } = _moduloPrepara(tipo, dati, campoNome, rg);
    let r = await _moduloChiediJson(_moduloPromptGenera(tipo, genere, regole, anon, _moduloVal('mod-livello')));
    if (status) status.textContent = 'Rilettura del testo: fatti, importi, procedure...';
    let riletto = false;
    try {
      const bozza = Object.assign({}, r);
      delete bozza.analisi;
      const r2 = await _moduloChiediJson(_moduloPromptRileggi(tipo, genere, regole, anon, bozza), 'json');
      // vale solo se completa: altrimenti resta la prima stesura
      const c1 = _moduloComponi(tipo, r, genere);
      const c2 = _moduloComponi(tipo, r2, genere);
      if (
        _MODULO_CAMPI[tipo].every(([k]) => !c1[k] || c2[k]) &&
        (!_moduloTesto(r.valutazione) || _moduloTesto(r2.valutazione))
      ) {
        r = Object.assign({}, r, r2);
        riletto = true;
      }
    } catch (e) {
      console.warn('Rilettura non riuscita: ' + e.message);
    }
    _aiNomiMappa = mappa;
    const pronto = (v) => _aiRipristina(_aiSigle(giusto(_moduloAccorda(_moduloTesto(v), genere)))).trim();
    const campi = _moduloComponi(tipo, r, genere, dati);
    const testi = _MODULO_CAMPI[tipo].map(([k]) => pronto(campi[k]));
    if (!testi.some(Boolean)) throw new Error('Risposta AI vuota: riprova');
    _MODULO_CAMPI[tipo].forEach(([, id], i) => _moduloScrivi(id, testi[i]));
    if (tipo !== 'apprezzamento') _moduloScrivi('mod-scadenza', pronto(r.scadenza));
    // il nome si scrive solo se il campo e vuoto e nel testo c e una persona riconosciuta
    const p = mappa.find((x) => x.seg === '[COLLABORATORE]');
    if (!campoNome && p) {
      _moduloScrivi('mod-collaboratore', p.nome);
      moduloNomePulito();
    }
    const avvisi = _moduloAvvisi(dati, testi.join('\n') + '\n' + _moduloVal('mod-scadenza'), controlli, rg, regole);
    if (!riletto) avvisi.push('La rilettura automatica non è riuscita: controlla il testo con più attenzione');
    if (status) status.innerHTML = _moduloAvvisiHtml(avvisi, 'Campi compilati: rileggi e correggi se serve.');
    toast("Campi compilati dall'AI!");
  } catch (e) {
    console.error(e);
    const msg = e.message || 'Errore AI';
    if (status) status.innerHTML = '<span style="color:var(--c-rosso,#c0392b)">' + escP(msg) + '</span>';
    toast(msg);
  }
  if (btn) {
    btn.disabled = false;
    btn.textContent = 'Genera tutti i campi';
  }
}
async function miglioraTesto(fieldId, contesto) {
  const el = document.getElementById(fieldId);
  if (!el) return;
  const testo = el.value.trim();
  if (!testo) {
    toast('Scrivi prima un testo da migliorare');
    return;
  }
  if (!aiPronta()) {
    toast('Intelligenza artificiale non configurata: Impostazioni > Programma > Intelligenza artificiale');
    return;
  }
  const campoNome = _moduloNomeConTitolo();
  const genere = await _moduloGenereChiedi(campoNome, _aiAnonimizza(testo, [campoNome]));
  if (!genere) return;
  const btn = el.parentElement.querySelector('.btn-ai');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Elaborazione...';
  }
  try {
    const rg = await moduliRegoleCarica();
    // la non conformità ha sempre fatto + procedura, come con "Genera tutti i campi" (22/12/2026:
    // qui la procedura spariva). Gli altri campi cambiano solo la forma
    if (fieldId === 'mod-non-conf') {
      const tipo = document.getElementById('mod-livello') ? 'rdi' : 'allineamento';
      const p = _moduloPrepara(tipo, testo, campoNome, rg);
      const r = await _moduloChiediJson(
        _moduloPromptGenera(tipo, genere, p.regole, p.anon, _moduloVal('mod-livello'), true),
      );
      _aiNomiMappa = p.mappa;
      const nc = _moduloComponi(tipo, r, genere, testo).non_conformita;
      const nuovo = _aiRipristina(_aiSigle(p.giusto(_moduloAccorda(nc, genere)))).trim();
      if (!nuovo) throw new Error('Risposta AI vuota: riprova');
      _moduloScrivi(fieldId, nuovo);
      const avvisi = _moduloAvvisi(testo, nuovo, p.controlli, rg, p.regole);
      if (avvisi.length) await mostraAvviso('• ' + avvisi.join('\n• '), { titolo: 'Testo migliorato: da controllare' });
      else toast('Testo migliorato!');
      return;
    }
    const anon = _aiAnonimizza(testo, [campoNome]);
    const mappa = _aiNomiMappa;
    // l obiettivo si lega al fatto: le procedure si cercano anche nella non conformita
    const regole = _moduliRegoleTesto(
      rg,
      _moduliRegoleAdatte(rg.regole, testo + '\n' + (fieldId === 'mod-obiettivo' ? _moduloVal('mod-non-conf') : '')),
      'forma',
    );
    const migliorato = await aiChat({
      model: aiModello('testo'),
      messages: [
        {
          role: 'user',
          content:
            'Sei un responsabile di settore del ' +
            _idAziendaPrompt() +
            '. Riscrivi il testo per un documento formale (' +
            contesto +
            '): migliora la forma e tieni tutti i fatti; non serve essere brevi, serve essere chiari.\n' +
            _MODULO_STILE +
            _AI_REGOLA_SEGNAPOSTO +
            _moduloPromptGenere(genere) +
            regole +
            '\nSe è un elenco resta un elenco con "- ".\nRispondi SOLO con il testo riscritto.\n\nTESTO:\n' +
            anon,
        },
      ],
      temperature: 0.3,
      max_tokens: 2000,
    });
    _aiNomiMappa = mappa;
    const nuovo = _aiRipristina(_aiSigle(_moduloAccorda(migliorato, genere))).trim();
    if (!nuovo) throw new Error('Risposta AI vuota: riprova');
    _moduloScrivi(fieldId, nuovo);
    const avvisi = _moduloAvvisi(testo, nuovo, [], rg, regole);
    if (avvisi.length) await mostraAvviso('• ' + avvisi.join('\n• '), { titolo: 'Testo migliorato: da controllare' });
    else toast('Testo migliorato!');
  } catch (e) {
    console.error(e);
    toast(e && e.message ? e.message : 'Errore AI');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Migliora testo con AI';
    }
  }
}

// ---------------------------------------------------------------- tutto in un foglio
// Prova la misura normale, poi due piu strette (mai sotto 8,5 punti). Se non ci sta in un
// foglio resta la misura normale su piu fogli.
const MODULO_MISURE = 3;
function pdfModuloUnFoglio(tipo, c, testi) {
  let primo = null;
  for (let i = 0; i < MODULO_MISURE; i++) {
    const doc = _pdfModuloDisciplinare(tipo, Object.assign({}, c, { misura: i }), testi);
    const pagine = doc.internal.getNumberOfPages();
    if (pagine === 1) return { doc, misura: i, pagine };
    if (!primo) primo = { doc, misura: 0, pagine };
  }
  return primo;
}
// quanti caratteri ci stanno in un foglio, con le proporzioni dei testi di adesso
function _moduloCaratteriFoglio(tipo, c, testi) {
  const k = tipo === 'apprezzamento' ? ['desc', 'oss'] : ['nonConf', 'obiettivo'];
  const tot = k.reduce((s, x) => s + String(c[x] || '').length, 0);
  for (let f = 0.95; f > 0.15; f -= 0.05) {
    const p = Object.assign({}, c, { misura: MODULO_MISURE - 1 });
    k.forEach((x) => (p[x] = String(c[x] || '').slice(0, Math.floor(String(c[x] || '').length * f))));
    if (_pdfModuloDisciplinare(tipo, p, testi).internal.getNumberOfPages() === 1) return Math.floor(tot * f * 0.92);
  }
  return Math.floor(tot * 0.2);
}
// confronto: a sinistra il testo di adesso, a destra quello corto (si puo correggere)
function _moduloConfronto(voci, avvisi) {
  return new Promise((risolvi) => {
    const velo = document.createElement('div');
    velo.className = 'finestra-velo';
    velo.innerHTML =
      '<div class="finestra-box modulo-confronto" role="dialog" aria-modal="true" aria-labelledby="modulo-conf-tit"><h3 id="modulo-conf-tit">Testo corto per un foglio</h3>' +
      '<div class="finestra-testo">Confronta e correggi il testo a destra, poi scegli.</div><div class="modulo-conf-corpo">' +
      voci
        .map(
          (v, i) =>
            '<div class="modulo-conf-riga"><b>' +
            escP(v.nome) +
            '</b><div><div><small>Adesso (' +
            v.prima.length +
            ' caratteri)</small><div class="modulo-conf-prima">' +
            escP(v.prima) +
            '</div></div><div><small>Corto (' +
            v.dopo.length +
            ' caratteri)</small><textarea data-v="' +
            i +
            '" aria-label="' +
            escP(v.nome) +
            ', testo corto"></textarea></div></div></div>',
        )
        .join('') +
      '</div>' +
      (avvisi.length
        ? '<div class="modulo-avvisi"><b>Da controllare</b><ul>' +
          avvisi.map((x) => '<li>' + escP(x) + '</li>').join('') +
          '</ul></div>'
        : '') +
      '<div class="finestra-pulsanti"><button type="button" class="finestra-no">Tieni il mio testo</button><button type="button" class="finestra-ok">Usa il testo corto</button></div></div>';
    const ta = [...velo.querySelectorAll('textarea')];
    ta.forEach((t, i) => (t.value = voci[i].dopo));
    const chiudi = (x) => {
      document.removeEventListener('keydown', tasti, true);
      velo.remove();
      risolvi(x);
    };
    const tasti = (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      chiudi(null);
    };
    velo.querySelector('.finestra-no').onclick = () => chiudi(null);
    velo.querySelector('.finestra-ok').onclick = () => chiudi(ta.map((t) => t.value.trim()));
    document.addEventListener('keydown', tasti, true);
    document.body.appendChild(velo);
    ta[0].focus();
  });
}
// true = testo corto accettato e scritto nei campi
async function moduloRiassumi(tipo, massimo) {
  const voci = _MODULO_CAMPI[tipo]
    .map(([k, id, nome]) => ({ k, id, nome, prima: _moduloVal(id) }))
    .filter((v) => v.prima);
  if (!voci.length) {
    toast('Scrivi prima il testo del modulo');
    return false;
  }
  if (!aiPronta()) {
    toast('Per riassumere serve l’intelligenza artificiale: Impostazioni > Programma > Intelligenza artificiale');
    return false;
  }
  const campoNome = _moduloNomeConTitolo();
  const SEP = '\n@@@\n';
  const prima = voci.map((v) => v.prima).join(SEP);
  const max = Math.max(300, massimo || Math.floor(prima.length * 0.7));
  toast('Riassumo il testo...');
  try {
    const anon = _aiAnonimizza(prima, [campoNome]).split(SEP);
    const mappa = _aiNomiMappa;
    const genere = _moduloGenere(campoNome, anon.join('\n'));
    const chiedi = {};
    voci.forEach((v, i) => (chiedi[v.k] = anon[i]));
    const r = await _moduloChiediJson(
      'Accorcia i testi di questo documento del personale: in tutto NON più di ' +
        max +
        ' caratteri. Togli ripetizioni e frasi generiche; tieni ogni fatto, importo, orario, data, numero di LOG/IR e codice di procedura. Gli elenchi restano elenchi con "- ".\n' +
        _MODULO_STILE +
        _AI_REGOLA_SEGNAPOSTO +
        _moduloPromptGenere(genere) +
        '\n\nRispondi SOLO con JSON con gli stessi campi:\n' +
        JSON.stringify(chiedi),
    );
    _aiNomiMappa = mappa;
    voci.forEach((v) => {
      const x = Array.isArray(r[v.k]) ? r[v.k].join('\n') : r[v.k];
      v.dopo = _aiRipristina(_moduloAccorda(typeof x === 'string' ? x : '', genere)).trim() || v.prima;
    });
    const scelti = await _moduloConfronto(voci, _moduloAvvisi(prima, voci.map((v) => v.dopo).join('\n'), [], null));
    if (!scelti) return false;
    voci.forEach((v, i) => _moduloScrivi(v.id, scelti[i] || v.prima));
    return true;
  } catch (e) {
    console.error(e);
    toastErrore('Riassunto non riuscito: ' + ((e && e.message) || e));
    return false;
  }
}

// ---------------------------------------------------------------- elenco delle procedure (Impostazioni)
let _mrgAperta = -1; // riga aperta in modifica; -1 nessuna, -2 abbreviazioni e principi
const _mrgAdmin = () => typeof isAdmin === 'function' && isAdmin();
async function renderModuliRegoleUI() {
  const sec = document.getElementById('moduli-regole-section');
  if (!sec) return;
  sec.style.display = _mrgAdmin() ? '' : 'none';
  if (!_mrgAdmin()) return;
  const box = document.getElementById('moduli-regole-ui');
  let rg;
  try {
    rg = await moduliRegoleCarica(true);
  } catch (e) {
    box.textContent = 'Elenco non letto: ' + ((e && e.message) || e);
    return;
  }
  const campo = (id, nome, v, righe) =>
    '<label for="' +
    id +
    '">' +
    nome +
    '</label>' +
    (righe
      ? '<textarea id="' + id + '" rows="' + righe + '">' + escP(v) + '</textarea>'
      : '<input type="text" id="' + id + '" value="' + escP(v) + '">');
  const modulo = (r, i) =>
    '<div class="mrg-modulo">' +
    campo('mrg-codice', 'Codice (es. 5-003)', r.codice) +
    campo('mrg-titolo', 'Titolo', r.titolo) +
    campo('mrg-parole', 'Parole che la richiamano, separate da virgola ("sempre" = in ogni modulo)', r.parole) +
    campo('mrg-testo', 'Che cosa chiede, in parole semplici', r.testo, 6) +
    '<label class="mrg-spunta"><input type="checkbox" id="mrg-ok"' +
    (r.controllata ? ' checked' : '') +
    '> Confrontata con il documento originale</label><div class="mrg-azioni"><button type="button" class="btn-salva" onclick="moduliRegolaSalva(' +
    i +
    ')">Salva</button><button type="button" class="btn-secondario" onclick="moduliRegolaApri(-1)">Annulla</button></div></div>';
  const cercato = (document.getElementById('mrg-cerca') || {}).value || '';
  box.innerHTML =
    (rg.regole.length > 8
      ? '<input type="search" id="mrg-cerca" class="imp-cerca" style="margin-bottom:10px" placeholder="Cerca fra le ' +
        rg.regole.length +
        ' procedure" aria-label="Cerca una procedura" autocomplete="off" oninput="_moduliRegoleFiltra()"><p class="imp-nessuna" id="mrg-nessuna" hidden>Nessuna procedura trovata</p>'
      : '') +
    (rg.regole.length
      ? rg.regole
          .map((r, i) =>
            _mrgAperta === i
              ? modulo(r, i)
              : '<div class="mdl-riep-riga" data-parole="' +
                escP(cercaNorma(r.codice + ' ' + r.titolo + ' ' + r.parole)) +
                '"><div><b>' +
                escP(r.codice + ' · ' + r.titolo) +
                '</b><span>' +
                (r.controllata ? 'Controllata' : 'Da confrontare con il documento') +
                '</span></div><div class="mrg-azioni"><button type="button" class="btn-secondario" onclick="moduliRegolaApri(' +
                i +
                ')">Modifica</button><button type="button" class="btn-secondario" onclick="moduliRegolaElimina(' +
                i +
                ')">Elimina</button></div></div>',
          )
          .join('')
      : '<p>Nessuna procedura: nei moduli l’AI scrive "[procedura da indicare]".</p>') +
    (_mrgAperta === rg.regole.length ? modulo({ codice: '', titolo: '', parole: '', testo: '' }, _mrgAperta) : '') +
    (_mrgAperta === -2
      ? '<div class="mrg-modulo">' +
        campo('mrg-abbr', 'Abbreviazioni', rg.abbreviazioni, 5) +
        campo('mrg-princ', 'Principi validi per tutti', rg.principi, 5) +
        '<div class="mrg-azioni"><button type="button" class="btn-salva" onclick="moduliRegoleComuniSalva()">Salva</button><button type="button" class="btn-secondario" onclick="moduliRegolaApri(-1)">Annulla</button></div></div>'
      : '') +
    '<div class="mrg-azioni" style="margin-top:12px"><button type="button" class="btn-secondario" onclick="moduliRegolaApri(' +
    rg.regole.length +
    ')">Aggiungi procedura</button><button type="button" class="btn-secondario" onclick="moduliRegolaApri(-2)">Abbreviazioni e principi</button><button type="button" class="btn-secondario" onclick="document.getElementById(\'mrg-file\').click()">Carica elenco da file</button><button type="button" class="btn-secondario" onclick="moduliRegoleScarica()">Salva elenco su file</button><input type="file" id="mrg-file" accept=".json,application/json" style="display:none" onchange="moduliRegoleImporta(this)"></div>';
  if (cercato && document.getElementById('mrg-cerca')) {
    document.getElementById('mrg-cerca').value = cercato;
    _moduliRegoleFiltra();
  }
}
function _moduliRegoleFiltra() {
  const q = cercaNorma(document.getElementById('mrg-cerca').value).trim();
  let viste = 0;
  document.querySelectorAll('#moduli-regole-ui .mdl-riep-riga').forEach((r) => {
    r.hidden = !!q && !r.dataset.parole.includes(q);
    if (!r.hidden) viste++;
  });
  document.getElementById('mrg-nessuna').hidden = viste > 0;
}
function moduliRegolaApri(i) {
  _mrgAperta = i;
  return renderModuliRegoleUI();
}
async function _moduliRegoleSalva(rg, azione) {
  const p = _moduliRegolePulisci(rg);
  if (!(await salvaImp('moduli_regole', JSON.stringify(p)))) return false;
  _moduliRegole = p;
  _mrgAperta = -1;
  logAzione('Procedure dei moduli', azione);
  await renderModuliRegoleUI();
  return true;
}
async function moduliRegolaSalva(i) {
  const r = {
    codice: _moduloVal('mrg-codice').replace(/^qm\s*/i, ''),
    titolo: _moduloVal('mrg-titolo'),
    parole: _moduloVal('mrg-parole'),
    testo: _moduloVal('mrg-testo'),
    controllata: document.getElementById('mrg-ok').checked,
  };
  if (!r.codice || !r.testo) return toastErrore('Scrivi almeno il codice e che cosa chiede la procedura');
  // riletto prima di scrivere: un altro PC puo averlo cambiato
  const prima = _moduliRegole.regole[i];
  const rg = JSON.parse(JSON.stringify(await moduliRegoleCarica(true)));
  const qui = prima ? rg.regole.findIndex((x) => x.codice === prima.codice) : -1;
  if (rg.regole.some((x, j) => j !== qui && x.codice.toLowerCase() === r.codice.toLowerCase()))
    return toastErrore('La procedura ' + r.codice + ' è già nell’elenco');
  if (qui >= 0) rg.regole[qui] = r;
  else rg.regole.push(r);
  if (await _moduliRegoleSalva(rg, (qui >= 0 ? 'Modificata ' : 'Aggiunta ') + r.codice)) toast('Procedura salvata');
}
async function moduliRegolaElimina(i) {
  const r = _moduliRegole.regole[i];
  if (!r || !(await chiediConferma('Eliminare la procedura ' + r.codice + ' dall’elenco?'))) return;
  const rg = JSON.parse(JSON.stringify(await moduliRegoleCarica(true)));
  rg.regole = rg.regole.filter((x) => x.codice !== r.codice);
  await _moduliRegoleSalva(rg, 'Eliminata ' + r.codice);
}
async function moduliRegoleComuniSalva() {
  const nuovo = { abbreviazioni: _moduloVal('mrg-abbr'), principi: _moduloVal('mrg-princ') };
  const rg = Object.assign({}, await moduliRegoleCarica(true), nuovo);
  if (await _moduliRegoleSalva(rg, 'Abbreviazioni e principi')) toast('Salvato');
}
async function moduliRegoleImporta(inp) {
  const f = inp.files[0];
  inp.value = '';
  if (!f) return;
  let x;
  try {
    x = _moduliRegolePulisci(JSON.parse(await f.text()));
  } catch (e) {
    return toastErrore('File non leggibile: serve un elenco salvato con "Salva elenco su file"');
  }
  if (!x.regole.length) return toastErrore('Nel file non c’è nessuna procedura');
  const ora = await moduliRegoleCarica(true);
  if (
    ora.regole.length &&
    !(await chiediConferma(
      'L’elenco di adesso (' +
        ora.regole.length +
        ' procedure) viene sostituito con quello del file (' +
        x.regole.length +
        '). Continuare?',
      { titolo: 'Carica elenco', ok: 'Sostituisci' },
    ))
  )
    return;
  if (await _moduliRegoleSalva(x, 'Elenco caricato da file: ' + x.regole.length + ' procedure'))
    toast(x.regole.length + ' procedure caricate');
}
async function moduliRegoleScarica() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(await moduliRegoleCarica(), null, 2)], { type: 'application/json' }),
  );
  a.download = 'procedure_moduli.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

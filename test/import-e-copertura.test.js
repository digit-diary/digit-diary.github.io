// Import del piano e copertura malattia (02/01/2027): il colore del file vale anche nei giorni
// chiusi, il foglio si legge sempre da A1, dopo la conferma non si apre una seconda finestra e
// chi e a casa ma non proposto si vede con il motivo.
// Come si lancia: node test/import-e-copertura.test.js
const fs = require('fs');
const path = require('path');
const leggi = (f) => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8');
const prendi = (src, nome) => {
  const i = src.indexOf('function ' + nome + '(');
  return src.slice(i, src.indexOf('\n}\n', i) + 3);
};
let ok = 0;
let ko = 0;
const vero = (c, n) => {
  if (c) ok++;
  else {
    ko++;
    console.log('NO ' + n);
  }
};
const conf = leggi('piano-config.js');
const cambi = leggi('piano-cambi.js');
const imp = prendi(conf, '_importaPianoDaWb');
const colori = imp.slice(imp.indexOf('const voluto = coloreVoluto(r, x);'), imp.indexOf('coloriDiversi.push'));
vero(colori.length > 20 && !/GiornoBloccato/.test(colori), 'il colore si allinea anche nei giorni chiusi');
vero(/_xlsLeggiFoglioA1\(wb\.Sheets\[foglioMese\]\)/.test(imp), 'foglio letto da A1 come colori e commenti');
vero(!/apriPopupCopertura/.test(prendi(cambi, '_confermaCoperturaMalattiaEsegui')), 'nessuna seconda finestra');
// elenco degli altri a casa
const html = new Function(
  'escP',
  '_escAttr',
  '_pianoMsgSemplice',
  prendi(cambi, '_copHtmlACasa') + 'return _copHtmlACasa;',
)(
  (x) => String(x),
  (x) => String(x),
  (x) => x,
);
const h = html(
  {
    g: 5,
    aCasa: [
      { n: 'Rossi Mario', era: 'C', no: false, perche: ['riposo corto'] },
      { n: 'Bianchi Anna', era: '', no: true, perche: ['non disponibile (Diario)'] },
    ],
  },
  '2027-01-05',
);
vero(/Altri a casa \(2\)/.test(h) && /riposo corto/.test(h), 'elenco con i motivi');
vero(
  (h.match(/>Scegli</g) || []).length === 1 && /data-n="Rossi Mario"/.test(h),
  'chi non e disponibile non si sceglie',
);
vero(html({ g: 5, aCasa: [] }, '2027-01-05') === '', 'nessuno: niente elenco');
console.log(ok + ' ok, ' + ko + ' falliti');
process.exit(ko ? 1 : 0);

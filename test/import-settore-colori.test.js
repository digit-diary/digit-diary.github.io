// Import del piano (22/12/2026): file di un altro settore, colore delle sigle solo se vale
// per la maggior parte delle celle, tavolozza uguale ai file Excel.
// Come si lancia: node test/import-settore-colori.test.js
const fs = require('fs');
const path = require('path');
const leggi = (f) => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8');
const prendi = (src, nome) => {
  const i = src.indexOf('function ' + nome + '(');
  return src.slice(i, src.indexOf('\n}\n', i) + 3);
};
const conf = leggi('piano-config.js');
const extra = leggi('piano-extra.js');
const i0 = extra.indexOf('const PIANO_COLORI_CELLA');
const T = new Function(
  prendi(conf, '_xlsAltroSettore') +
    prendi(conf, '_xlsColoreSigla') +
    extra.slice(i0, extra.indexOf('function _pianoColoriBarHtml')) +
    prendi(extra, '_stileCella') +
    'return { _xlsAltroSettore, _xlsColoreSigla, _stileCella, _coloreExcel, PIANO_COLORI_CELLA, PIANO_COLORI_NOMI, PIANO_COLORI_VECCHI };',
)();
let ok = 0;
let ko = 0;
const eq = (r, a, n) => {
  if (JSON.stringify(r) === JSON.stringify(a)) ok++;
  else {
    ko++;
    console.log('NO ' + n + ': ' + JSON.stringify(r) + ' invece di ' + JSON.stringify(a));
  }
};
const settore = (c) => (/^X/.test(c) ? 'valet' : /^[SRC]\d/.test(c) ? 'slots' : '');
const persone = (s, n, cod) => Array.from({ length: n }, () => ({ settore: s, codici: cod }));
const slots = persone('slots', 40, ['S1', 'C', 'C4']).concat(persone('valet', 4, ['X1', 'R22']));
const valet = persone('valet', 12, ['X1', 'C']).concat(persone('slots', 2, ['X2', 'S5']));
eq((T._xlsAltroSettore(slots, 'valet', settore) || {}).settore, 'slots', 'file Slots nel Valet');
eq(T._xlsAltroSettore(slots, 'slots', settore), null, 'file Slots nelle Slots');
eq((T._xlsAltroSettore(valet, 'slots', settore) || {}).settore, 'valet', 'file Valet nelle Slots');
eq(T._xlsAltroSettore(valet, 'valet', settore), null, 'file Valet nel Valet');
eq((T._xlsAltroSettore(persone('', 5, ['S1']), 'valet', settore) || {}).settore, 'slots', 'nomi nuovi: turni');
eq(T._xlsAltroSettore(persone('', 5, ['X1']), 'valet', settore), null, 'nomi nuovi del settore giusto');
eq(T._xlsAltroSettore([], 'valet', settore), null, 'file vuoto');
eq(T._xlsColoreSigla({ '#C6EFCE': 1 }, 35), '', 'regola su una casella isolata');
eq(T._xlsColoreSigla({ '#F2DCDB': 34 }, 35), '#F2DCDB', 'regola su quasi tutte');
eq(T._xlsColoreSigla({ '': 30 }, 35), '', 'mai bianco da una regola');
eq(T._stileCella('#FF6B6B|b').c, '#FF0000', 'rosso di prima: rosso Excel');
eq(T._stileCella('#95e06c').c, '#92D050', 'verde di prima, minuscolo');
eq(T._stileCella('#93CDDD||#FF0000'), { c: '#93CDDD', b: false, i: false, t: '#FF0000' }, 'altri colori intatti');
eq(T._coloreExcel(null), '', 'nessun colore');
['#FF0000', '#FFFF00', '#92D050', '#FFC000', '#00B0F0'].forEach((c) =>
  eq(T.PIANO_COLORI_CELLA.includes(c), true, 'tavolozza con ' + c),
);
eq(
  T.PIANO_COLORI_CELLA.every((c) => T.PIANO_COLORI_NOMI[c]),
  true,
  'ogni colore ha un nome',
);
eq(
  Object.values(T.PIANO_COLORI_VECCHI).every((c) => T.PIANO_COLORI_CELLA.includes(c)),
  true,
  'colori vecchi',
);
console.log(ok + ' passati, ' + ko + ' falliti');
process.exit(ko ? 1 : 0);

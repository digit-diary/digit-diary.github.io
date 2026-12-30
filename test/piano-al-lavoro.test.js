// RIGA «AL LAVORO» (22/12/2026): persone al lavoro ogni giorno, in rosso se manca qualcuno
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/../js/piano-core.js', 'utf8');
const i = src.indexOf('function _pianoGiornoAlLavoro(');
const calcola = new Function(
  '_pianoCopreFabbisogno',
  '_pianoTurnoInfo',
  src.slice(i, src.indexOf('\n}\n', i) + 3) + 'return _pianoGiornoAlLavoro;',
)(
  (r) => !r.allievo && !r.altro,
  (c) => ({ S1: { tipo: 'DIURNO' }, S8: { tipo: 'NOTTURNO' } })[c],
);
let ok = 0;
let ko = 0;
const eq = (a, b, m) =>
  JSON.stringify(a) === JSON.stringify(b)
    ? ok++
    : (ko++, console.log('NO ' + m + ': ' + JSON.stringify(a) + ' atteso ' + JSON.stringify(b)));
const riga = (n, d, c, x) => Object.assign({ collaboratore: n, data: '2026-12-0' + d, codice: c }, x);
const o = calcola(
  [
    riga('A', 1, 'S1'),
    riga('B', 1, 'S8'),
    riga('C', 1, 'C'),
    riga('D', 1, 'V'),
    riga('E', 1, 'S1', { allievo: true }),
    riga('F', 1, 'S1', { altro: true }),
    riga('A', 2, 'S1'),
    riga('B', 2, 'S1'),
    riga('B', 2, 'S1'),
  ],
  [
    { data: '2026-12-01', turno_codice: 'S1', quantita: 1 },
    { data: '2026-12-01', turno_codice: 'S8', quantita: 1 },
    { data: '2026-12-02', turno_codice: 'S1', quantita: 1 },
    { data: '2026-12-02', turno_codice: 'S8', quantita: 2 },
  ],
  3,
);
eq([o[1].persone.size, o[1].giorno, o[1].notte], [2, 1, 1], 'riposi, vacanze, allievi e altri settori non contano');
eq(o[1].mancano, [], 'coperto');
eq([o[2].persone.size, o[2].servono], [2, 3], 'la stessa persona conta una volta');
eq(o[2].mancano, ['2 S8'], 'mancano i turni scoperti anche se un altro turno ha una persona in piu');
eq([o[3].persone.size, o[3].servono], [0, 0], 'giorno vuoto');
const x = calcola(
  [riga('A', 1, 'S1'), riga('B', 1, 'S1')],
  [{ data: '2026-12-01', turno_codice: 'S1', quantita: 2 }],
  1,
  {
    'B|2026-12-01': true,
  },
);
eq([x[1].persone.size, x[1].mancano], [1, ['S1']], 'malato nel Diario con il turno ancora nella cella: non lavora');
// totali sotto Pianificazione, Differenze ed Effettivi: mancanti e in piu non si annullano
const j = src.indexOf('function _pianoTotaliGiorno(');
const tot = new Function(src.slice(j, src.indexOf('\n}\n', j) + 3) + 'return _pianoTotaliGiorno;')();
const T = tot(
  ['S1', 'S8', 'C4'],
  { S1: { 1: 3, 2: 1 }, C4: { 2: 2 } },
  { S1: { 1: 1, 2: 1 }, S8: { 1: 2 } },
  { S8: { 1: 1 } },
  3,
);
eq([T[1].ass, T[1].req, T[1].extra, T[1].manca, T[1].piu], [3, 3, 1, 2, 2], 'pari nel totale ma 2 mancano e 2 in piu');
eq([T[1].mancano, T[1].inPiu], [['2 S8'], ['2 S1']], 'in quali turni');
eq([T[2].ass, T[2].manca, T[2].piu], [3, 0, 2], 'turno senza fabbisogno: in piu');
eq([T[3].ass, T[3].req, T[3].manca, T[3].piu], [0, 0, 0, 0], 'giorno vuoto');
console.log(ok + ' passati, ' + ko + ' falliti');
process.exit(ko ? 1 : 0);

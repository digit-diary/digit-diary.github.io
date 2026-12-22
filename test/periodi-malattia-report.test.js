/**
 * Prove (controllo 22/12/2026) dei conti per periodo:
 *   - giorni di malattia veri, divisi fra i mesi, senza contare due volte
 *   - mese e giorno in ora locale (notte del 1. gennaio), giornata di gioco in Home
 *   - differenze di cassa nel Riepilogo mensile
 *   - valutazione di un altro anno coperta
 */
process.env.TZ = 'Europe/Zurich';
const fs = require('fs');
const path = require('path');
let passati = 0;
let falliti = 0;
const eq = (o, a, nome) => {
  if (JSON.stringify(o) === JSON.stringify(a)) passati++;
  else {
    falliti++;
    console.log('FALLITO: ' + nome + '\n  atteso   ' + JSON.stringify(a) + '\n  ottenuto ' + JSON.stringify(o));
  }
};
const leggi = (f) => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8');
const pezzo = (f, n) => {
  const src = leggi(f);
  const i = src.indexOf('function ' + n + '(');
  if (i < 0) throw new Error('non trovato: ' + n);
  return src.slice(i, src.indexOf('\n}\n', i) + 3);
};
const P = new Function(
  'const nomeCorrente = (x) => x;' +
    [
      ['utils.js', 'dataLocaleISO'],
      ['utils.js', 'giornoDi'],
      ['utils.js', '_giorniMalattiaDi'],
      ['utils.js', '_contaGiorniMalattia'],
      ['utils.js', '_contaTotaleMalattie'],
      ['piano-core.js', '_pianoDateMalattia'],
      ['piano-core.js', '_pianoGiorniRegistrazione'],
      ['stats.js', '_rdInPeriodo'],
      ['stats.js', '_rdGiorniMalattia'],
      ['consegna.js', '_giornataRegistrazione'],
      ['search.js', '_registrazioniCassa'],
      ['valutazioni.js', '_valSchedaCoperta'],
    ]
      .map(([f, n]) => pezzo(f, n))
      .join('') +
    'return { _contaTotaleMalattie, _contaGiorniMalattia, _rdGiorniMalattia, _rdInPeriodo, _giornataRegistrazione, _registrazioniCassa, _valSchedaCoperta };',
)();

const rap = {
  nome: 'Rossi Mario',
  tipo: 'Malattia',
  data: '2026-12-29T20:00:00.000Z',
  testo: 'dal 29/12/2026 al 06/01/2027 (9 giorni) (da rapporto PRESTO del 29/12/2026)',
};
eq(P._rdGiorniMalattia([rap], '2026-12', '2026-12'), 3, 'dicembre: 3 giorni (prima 9)');
eq(P._rdGiorniMalattia([rap], '2027-01', '2027-01'), 6, 'gennaio: 6 giorni (prima 0)');
eq(P._contaTotaleMalattie([rap], 'Malattia'), 9, 'senza periodo: tutti e 9');
const perGiorno = ['04', '05', '06', '07'].map((g) => ({
  nome: 'Bianchi Anna',
  tipo: 'Malattia',
  data: '2032-03-' + g + 'T08:00:00.000Z',
  testo: 'influenza (4 giorni) (dal 04/03/2032 al 07/03/2032)',
}));
eq(P._contaTotaleMalattie(perGiorno, 'Malattia'), 4, 'una riga per giorno con «(4 giorni)»: 4 (prima 16)');
eq(P._contaGiorniMalattia(perGiorno[0]), 1, 'una riga di un periodo: un giorno');
eq(P._contaTotaleMalattie(perGiorno, 'Malattia', '2032-03-05', '2032-03-06'), 2, 'filtro Dal/Al');
eq(
  P._contaTotaleMalattie([rap, Object.assign({}, rap, { testo: 'il 30/12/2026' })], 'Malattia'),
  9,
  'stesso giorno due volte: uno',
);
eq(P._contaGiorniMalattia({ data: '2032-05-01T08:00:00Z', testo: 'febbre' }), 1, 'senza date: un giorno');

eq(P._rdInPeriodo('2026-12-31T23:30:00.000Z', '2027-01', '2027-12'), true, '1.1.2027 alle 00:30: anno 2027');
eq(P._rdInPeriodo('2026-12-31T23:30:00.000Z', '2026-01', '2026-12'), false, 'non nel 2026');
eq(P._rdInPeriodo('2026-12-31', '2026-12', '2026-12'), true, 'data semplice');

eq(
  P._giornataRegistrazione({ data: '2032-02-10T01:30:00.000Z', testo: 'x' }),
  '2032-02-09',
  'alle 02:30: giornata di ieri',
);
eq(P._giornataRegistrazione({ data: '2032-02-10T06:00:00.000Z', testo: 'x' }), '2032-02-10', 'alle 07:00: oggi');
eq(
  P._giornataRegistrazione({ data: '2032-02-09T23:30:00.000Z', testo: 'malato (da rapporto NOTTE del 10/02/2032)' }),
  '2032-02-10',
  'dal Rapporto: vale il giorno del rapporto',
);

const err = (o) => Object.assign({ tipo: 'Errore', reparto: 'Cassa', importo: 100 }, o);
eq(
  P._registrazioniCassa([
    err({ id: 1 }),
    err({ id: 2, reparto: 'Sala' }),
    err({ id: 3, importo: 0 }),
    err({ id: 4, tipo: 'Attività' }),
  ]).map((e) => e.id),
  [1],
  'differenze di cassa: Errore del reparto Cassa con importo',
);

const schede = [
  { id: 1, anno: 2026, tipo: 'valutazione' },
  { id: 2, anno: 2025, tipo: 'valutazione' },
];
eq(P._valSchedaCoperta(schede, 2025, 'valutazione', 1).id, 2, 'aperta 2026, salvata come 2025: coprirebbe la 2025');
eq(P._valSchedaCoperta(schede, 2026, 'valutazione', 1), null, 'stessa scheda: niente domanda');
eq(P._valSchedaCoperta(schede, 2025, 'intermedia', 1), null, 'altro tipo libero');
eq(P._valSchedaCoperta(schede, 2026, 'valutazione', null).id, 1, 'nuova con una scheda gia presente');

console.log(passati + ' passati, ' + falliti + ' falliti');
process.exit(falliti ? 1 : 0);

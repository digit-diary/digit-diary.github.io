// Vacanze per eta (RAP 4.1): meno di 20 anni o 50 compiuti = quota piena anche nei primi due anni.
// Come si lancia: node test/vacanze-eta.test.js
const R = require('../js/piano-regole.js');
let ok = 0;
let ko = 0;
const eq = (a, b, n) => {
  if (a === b) ok++;
  else {
    ko++;
    console.log('NO ' + n + ': ' + a + ' invece di ' + b);
  }
};
const g = (ass, anno, nascita, altro) =>
  R.giorniVacanzaSpettanti(ass, anno, Object.assign({ nascita: nascita }, altro)).giorniEsatti;
eq(g('2026-01-01', 2027, '1990-05-10'), 28, 'eta normale: 28');
eq(g('2026-01-01', 2027, '1970-05-10'), 35, 'piu di 50 anni: 35 anche al secondo anno');
eq(g('2026-01-01', 2027, '1977-07-10'), 31.5, '50 anni a luglio: 31.5 (4 settimane e mezza)');
eq(g('2026-01-01', 2027, '1977-07-10', { arrotondaDa: 0.35 }), 31.5, 'valore esatto invariato con l arrotondamento');
eq(
  R.giorniVacanzaSpettanti('2026-01-01', 2027, { nascita: '1977-07-10', arrotondaDa: 0.35 }).giorni,
  32,
  'arrotondati: 32',
);
eq(g('2026-01-01', 2027, '2009-03-01'), 35, 'meno di 20 anni: 35');
eq(g('2026-01-01', 2027, '2007-06-15'), 31.5, '20 anni a giugno: quota piena fino a giugno compreso');
eq(g('2020-01-01', 2027, '1977-07-10'), 35, 'oltre due anni di servizio: 35, niente di piu');
eq(g('2026-01-01', 2027, '1900-07-10'), 28, 'anno 1900 = eta sconosciuta');
eq(g('2026-01-01', 2027, ''), 28, 'senza data di nascita: come prima');
eq(g('2027-07-01', 2027, '1970-01-01'), 17.5, 'assunto a luglio con piu di 50 anni: meta di 35');
eq(R.giorniVacanzaSpettanti('2026-01-01', 2027, { nascita: '1977-07-10' }).mesiEta, 6, 'mesi grazie all eta');
eq(R.giorniVacanzaDomeniche('2026-06-01', 2027, 28, 35, false, '1970-01-01'), 35, 'domeniche: 5 settimane');
eq(R.giorniVacanzaDomeniche('2026-06-01', 2027, 28, 35, false, '1990-01-01'), 28, 'domeniche: 4 settimane');
eq(R.giorniVacanzaDomeniche('2026-06-01', 2027, 28, 35, true, '1970-01-01'), 28, 'ausiliario: invariato');
console.log(ok + ' ok, ' + ko + ' falliti');
process.exit(ko ? 1 : 0);

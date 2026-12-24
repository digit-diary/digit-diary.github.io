/**
 * Funzione e percentuale da una data (js/piano-impiego.js, v486).
 *   node test/piano-impiego.test.js
 * Esce con 0 se tutti i test passano, 1 se qualcuno fallisce. Nomi di fantasia.
 */
const fs = require('fs');
const path = require('path');
const I = require('../js/piano-impiego.js');
let falliti = 0;
function ok(cond, nome) {
  if (!cond) falliti++;
  console.log((cond ? '  OK  ' : '  FAIL ') + nome);
}
const vicino = (a, b) => Math.abs(a - b) < 1e-6;

console.log('== in programma: SUP 80% -> BO 60% dal 01.01.2027 ==');
const anna = { id: 7, nome: 'Rossi Anna', funzione: 'SUP', percentuale: 0.8, competenze: { bo: true } };
const altra = { id: 8, nome: 'Bianchi Eva', funzione: 'HOST', percentuale: 1 };
const riga = (campo, valore, dal, applicato, prima) => ({
  collaboratore_id: 7,
  campo,
  valore,
  valore_prima: prima || '',
  valido_dal: dal,
  applicato: !!applicato,
});
let x = I.indice([riga('funzione', 'BO', '2027-01-01'), riga('percentuale', '0.6', '2027-01-01')]);
let v = (c, d, idx) => I.valoreIl(anna, c, d, idx || x);
ok(v('funzione', '2026-12-31') === 'SUP' && v('percentuale', '2026-12-31') === 0.8, 'il giorno prima: SUP 80%');
ok(v('funzione', '2027-01-01') === 'BO' && v('percentuale', '2027-01-01') === 0.6, 'dal giorno: BO 60%');
ok(I.infoIl(anna, '2027-02-10', x).competenze.bo === true, 'gli altri dati della scheda restano');
ok(anna.funzione === 'SUP', 'la scheda in memoria non cambia');
ok(I.infoIl(altra, '2027-02-10', x) === altra, 'chi non ha cambi: la sua scheda, nessuna copia');
ok(I.infoMese(anna, '2026-12', x).percentuale === 0.8, 'dicembre: 80%');
ok(I.infoMese(anna, '2027-01', x).percentuale === 0.6, 'gennaio: 60%');

console.log('== gia in vigore: la scheda ha i valori nuovi ==');
const dopo = Object.assign({}, anna, { funzione: 'BO', percentuale: 0.6 });
x = I.indice([
  riga('funzione', 'BO', '2027-01-01', true, 'SUP'),
  riga('percentuale', '0.6', '2027-01-01', true, '0.8'),
]);
ok(I.valoreIl(dopo, 'funzione', '2026-12-31', x) === 'SUP', 'dicembre resta SUP');
ok(I.valoreIl(dopo, 'percentuale', '2026-06-01', x) === 0.8, 'giugno resta 80%');
ok(I.valoreIl(dopo, 'percentuale', '2027-05-01', x) === 0.6, 'maggio: 60%');
ok(
  I.valoreIl(Object.assign({}, dopo, { percentuale: 0.7 }), 'percentuale', '2027-05-01', x) === 0.7,
  'una correzione vale dall ultimo cambio',
);

console.log('== due cambi: 80 -> 60 (in vigore) -> 100 (in programma) ==');
x = I.indice([riga('percentuale', '1', '2027-07-01'), riga('percentuale', '0.6', '2027-01-01', true, '0.8')]);
ok(
  [
    ['2026-12-31', 0.8],
    ['2027-06-30', 0.6],
    ['2027-07-01', 1],
  ].every(([d, a]) => I.valoreIl(dopo, 'percentuale', d, x) === a),
  'ogni tratto ha il suo valore',
);
const c = I.cambiDi(dopo, x);
ok(
  c.length === 2 && c[0].dal === '2027-07-01' && c[0].percentuale.prima === 0.6 && !c[0].inVigore,
  'elenco: il piu recente in alto',
);
ok(c[1].percentuale.prima === 0.8 && c[1].percentuale.dopo === 0.6 && c[1].inVigore, 'elenco: valore di prima giusto');

console.log('== cambio a meta mese ==');
x = I.indice([riga('percentuale', '0.6', '2027-04-16')]);
const apr = I.infoMese(anna, '2027-04', x).percentuale;
ok(vicino(apr, 0.7), 'aprile, 15 giorni al 80% e 15 al 60%: 70%');
ok(vicino((30 / 7) * 42 * apr, (15 / 7) * 42 * 0.8 + (15 / 7) * 42 * 0.6), 'ore dovute = somma dei due tratti');
ok(
  vicino(I.infoMese(anna, '2027-04', x, (d) => d >= '2027-04-11').percentuale, (5 * 0.8 + 15 * 0.6) / 20),
  'contano solo i giorni dovuti',
);
ok(
  I.infoMese(anna, '2027-03', x).percentuale === 0.8 && I.infoMese(anna, '2027-05', x).percentuale === 0.6,
  'mesi vicini interi',
);
ok(I.tagli(anna, '2027-04-01', '2027-04-30', x).join() === '2027-04-16', 'il giorno del cambio');

console.log('== collegamenti ==');
const leggi = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
ok(/js\/piano-impiego\.js/.test(leggi('index.html')) && /piano-impiego\.js/.test(leggi('sw.js')), 'file caricato');
// nessun calcolo di ore prende la percentuale direttamente dalla lista dei collaboratori
const diretti = ['piano-core.js', 'piano-genera.js', 'piano-schede.js', 'piano-extra.js', 'piano-organico.js'].filter(
  (f) => /parseFloat\(c\.percentuale\)/.test(leggi('js/' + f).replace(/_orePref[\s\S]*?\n}\n/, '')),
);
ok(
  diretti.join() === '' || diretti.join() === 'piano-genera.js',
  'ore: percentuale del giorno o del mese ' + diretti.join(),
);
const sql = leggi('supabase/migrations/20260938_a_impiego_da_data.sql');
ok(
  /_impiego_controlla\(p_token, p_collaboratore_id\)/.test(sql) &&
    /REVOKE ALL ON public\.collab_impiego_storico/.test(sql),
  'database: permessi controllati',
);
console.log(falliti ? falliti + ' FALLITI' : 'tutti passati');
process.exit(falliti ? 1 : 0);

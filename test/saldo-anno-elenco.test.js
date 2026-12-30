/**
 * Saldo dell anno (_pianoAggiornaYtd, js/piano-core.js, v486): uguale con qualsiasi ordine di apertura,
 * anche per chi e nel piano ma non piu in elenco, e con due letture nello stesso momento.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '../js/piano-core.js'), 'utf8');
const pezzo = src.slice(
  src.indexOf('let _pianoYtdMap = {};'),
  src.indexOf('// Scrive le ORE REALI di un mese per un collaboratore.'),
);
let ko = 0;
const eq = (a, b, m) => {
  const ok = JSON.stringify(a) === JSON.stringify(b);
  if (!ok) ko++;
  console.log((ok ? 'OK ' : 'KO ') + m + (ok ? '' : ' ' + JSON.stringify(a) + ' invece di ' + JSON.stringify(b)));
};
function nuovo() {
  const c = {
    guasto: false,
    _pianoMeseSel: '2026-10',
    _pianoOreSett: 42,
    _pianoReparto: () => 'tavoli',
    _pianoCaricaFestivita: async () => {},
    _pianoCaricaSaldoIniziale: async () => {},
    _pianoRecuperiPeriodo: async () => [],
    _pianoRiporto: (n) => (n === 'Anna' ? 5 : 0),
    _pianoCollabInfo: () => ({ percentuale: 1 }),
    _pianoRegistraGiorniTurno: () => {},
    _pianoOreDiRiga: () => 180,
    _pianoMeseDentroRiporto: () => false,
    _pianoPercMese: () => 1,
    _pianoGgDovuti: () => 30, // 180 ore dovute
    secGet: async (q) => {
      await new Promise((r) => setTimeout(r, 5));
      if (c.guasto) throw new Error('rete');
      if (!q.startsWith('piano?')) return [];
      return ['Anna', 'Uscito']
        .filter((n) => q.includes(n))
        .map((n) => ({ collaboratore: n, data: '2026-06-01' }))
        .concat(q.includes('Uscito') ? [{ collaboratore: 'Uscito', data: '2026-06-02' }] : []);
    },
  };
  vm.createContext(c);
  vm.runInContext(pezzo + '\nthis.leggi = () => Object.assign({}, _pianoYtdMap);', c);
  return c;
}
(async () => {
  let c = nuovo();
  await c._pianoAggiornaYtd(['Anna']);
  eq(c.leggi(), { Anna: 5 }, 'solo chi e in elenco');
  await c._pianoAggiornaYtd(['Anna', 'Uscito']);
  eq(c.leggi(), { Anna: 5, Uscito: 180 }, 'chi non e piu in elenco si aggiunge');
  await c._pianoAggiornaYtd([]);
  await c._pianoAggiornaYtd(['Anna']);
  eq(c.leggi(), { Anna: 5, Uscito: 180 }, 'una richiesta piu piccola non toglie nessuno');
  c = nuovo();
  let visto = null;
  await Promise.all([
    c._pianoAggiornaYtd(['Anna', 'Uscito']),
    c._pianoAggiornaYtd(['Anna', 'Uscito']).then(() => (visto = c.leggi())),
  ]);
  eq(visto, { Anna: 5, Uscito: 180 }, 'due letture insieme: la seconda trova i saldi pronti');
  c = nuovo();
  c.guasto = true;
  const errori = [];
  await c._pianoAggiornaYtd(['Anna']).catch((e) => errori.push(e.message));
  c.guasto = false;
  await c._pianoAggiornaYtd(['Anna']);
  eq([errori, c.leggi()], [['rete'], { Anna: 5 }], 'dopo una lettura non riuscita si riprova');
  process.exit(ko ? 1 : 0);
})();

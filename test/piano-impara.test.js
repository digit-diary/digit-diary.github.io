/* Il piano impara (js/piano-impara.js): stile dei piani a mano, proposte dalle correzioni, ritocco che
 * non peggiora mai niente. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ctx = {
  console: console,
  window: {},
  pianoCedi: async () => {},
  performance: performance,
  PianoRicerca: require('../js/piano-ricerca.js'),
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/piano-impara.js'), 'utf8'), ctx);
let ko = 0;
const ok = (c, t, x) => {
  if (!c) ko++;
  console.log((c ? 'ok  ' : 'KO  ') + t + (c || x === undefined ? '' : ' ' + JSON.stringify(x)));
};
const eT = (c) => ['S1', 'S7', 'S8'].includes(c);
(async () => {
  const righe = [];
  for (let i = 0; i < 40; i++)
    righe.push({ collaboratore: 'A', data: '2026-0' + (1 + (i % 9)) + '-10', codice: i < 30 ? 'S7' : 'S1' });
  for (let i = 0; i < 50; i++) righe.push({ collaboratore: 'A', data: '2026-11-10', codice: 'S8', generato: true });
  for (let i = 0; i < 50; i++) righe.push({ collaboratore: 'A', data: '2027-01-10', codice: 'S8' });
  righe.push({ collaboratore: 'B', data: '2026-05-10', codice: 'S8' });
  const st = ctx._pianoStile(righe, '2027-01-01', eT);
  ok(st.A.S7 === 1 && Math.abs(st.A.S1 - 1 / 3) < 1e-9, 'stile: quota sul turno piu frequente', st);
  ok(!('S8' in st.A), 'celle del programma e bozze future non contano');
  ok(!st.B, 'chi ha pochi turni non ha uno stile');

  const c = (n, d, da, a) => ({ collaboratore: n, data: '2026-12-' + d, da: da, a: a });
  let p = ctx._pianoCorrezioniProposte([c('A', '01', 'S8', 'S1'), c('A', '02', 'S8', 'S7')], eT);
  ok(!p.length, 'due volte: nessuna proposta');
  p = ctx._pianoCorrezioniProposte(
    [c('A', '01', 'S8', 'S1'), c('A', '02', 'S8', 'S7'), c('A', '03', 'S8', 'S7'), c('A', '04', 'S8', 'V')],
    eT,
  );
  ok(p.length === 1 && p[0].tipo === 'evita' && p[0].v === 'S8' && p[0].volte === 3, 'tre volte: evita S8', p);
  p = ctx._pianoCorrezioniProposte(
    ['01', '02', '03'].map((d) => c('A', d, 'S8', 'S1')).concat(['04', '05'].map((d) => c('A', d, 'S1', 'S8'))),
    eT,
  );
  ok(!p.length, 'succede anche il contrario: nessuna proposta', p);
  p = ctx._pianoCorrezioniProposte(
    ['07', '14', '21'].map((d) => c('A', d, 'S1', 'C')),
    eT,
  );
  ok(p.length === 1 && p[0].tipo === 'libero' && p[0].v === '1', 'tre lunedì a casa: libero il lunedì', p);
  p = ctx._pianoCorrezioniProposte(
    ['01', '01', '01'].map((d) => c('A', d, 'S8', 'S1')),
    eT,
  );
  ok(!p.length, 'lo stesso giorno conta una volta');

  const base = { legge: 0, scoperti: 1, conti: { x: 1 } };
  ok(!ctx._ricercaPeggiora(base, { legge: 0, scoperti: 1, conti: { x: 1 } }), 'uguale non e peggio');
  ok(ctx._ricercaPeggiora(base, { legge: 0, scoperti: 2, conti: {} }), 'un posto scoperto in piu e peggio');
  ok(ctx._ricercaPeggiora(base, { legge: 0, scoperti: 0, conti: { y: 1 } }), 'una regola nuova rotta e peggio');

  // due persone nello stesso giorno, ognuna sul turno dell altra
  const prep = (costo, modificabile) => ({
    imparato: { stile: { A: { S7: 1 }, B: { S8: 1 } }, si: {} },
    valuta: { persona: costo, giorno: null, mese: null },
    problema: {
      persone: ['A', 'B'],
      giorni: ['2027-01-04'],
      modificabile: modificabile || (() => true),
      ammessi: () => ['S7', 'S8'],
      tipoNotte: () => 1,
      gruppoEquita: () => 'g',
      toccaMese: () => false,
    },
  });
  const stato = { A: { '2027-01-04': 'S8' }, B: { '2027-01-04': 'S7' } };
  let r = await ctx._ricercaAbitudini(
    prep(() => ({ costo: 0, conti: {} })),
    stato,
  );
  ok(r.scambi === 1 && r.stato.A['2027-01-04'] === 'S7' && r.stato.B['2027-01-04'] === 'S8', 'scambio fatto', r);
  ok(stato.A['2027-01-04'] === 'S8', 'lo stato di partenza non si tocca');
  r = await ctx._ricercaAbitudini(
    prep((n, m) => ({ costo: n === 'B' && m['2027-01-04'] === 'S8' ? 1 : 0, conti: {} })),
    stato,
  );
  ok(r.scambi === 0 && r.stato.A['2027-01-04'] === 'S8', 'se a uno dei due costa di piu: niente scambio', r);
  r = await ctx._ricercaAbitudini(
    prep((n, m) => ({ costo: 0, conti: n === 'A' && m['2027-01-04'] === 'S7' ? { riposo: 1 } : {} })),
    stato,
  );
  ok(r.scambi === 0, 'una regola rotta in piu, anche a costo uguale: niente scambio');
  r = await ctx._ricercaAbitudini(
    prep(
      () => ({ costo: 0, conti: {} }),
      (n) => n === 'A',
    ),
    stato,
  );
  ok(r.scambi === 0, 'cella protetta o scritta a mano: non si tocca');
  // DIVISIONE DELLE NOTTI: quota sui turni di tutto il mese, celle fisse comprese (revisione v504)
  const mese = (notti, giorni) => {
    const x = {};
    for (let i = 1; i <= notti + giorni; i++) x['2026-12-' + String(i).padStart(2, '0')] = i <= notti ? 'S7' : 'S1';
    return x;
  };
  const conNotti = (stile, si) => {
    const q = prep(() => ({ costo: 0, conti: {} }));
    q.imparato = { stile: stile, si: si || {} };
    q.problema.giorni = ['2026-12-01', '2026-12-02', '2026-12-20'];
    q.problema.ammessi = () => ['S7', 'S1', ''];
    q.problema.tipoNotte = (c) => (c === 'S7' ? 1 : c ? 0 : null);
    return q;
  };
  // A 10 notti su 20, B 6 su 10: dare ad B le notti di A allarga la differenza
  const sN = { A: mese(10, 10), B: mese(6, 4) };
  sN.B['2026-12-01'] = 'S1';
  sN.B['2026-12-08'] = 'S7';
  const qN = conNotti({ A: { S1: 1 }, B: { S7: 1 } });
  const n0 = ctx._ricercaNotti(qN, sN);
  r = await ctx._ricercaAbitudini(qN, sN);
  ok(ctx._ricercaNotti(qN, r.stato) <= n0 + 1e-9, 'lo squilibrio delle notti non sale mai', [
    n0,
    ctx._ricercaNotti(qN, r.stato),
  ]);
  ok(r.scambi === 0, 'chi ha gia piu notti in proporzione non ne riceve altre', r.scambi);

  // riposo: solo per un giorno accettato come libero, mai al posto di un WD
  const vuoto = () => ({ evita: new Set(), preferisce: new Set(), libero: new Set() });
  const lib = (si, amm) => {
    const q = prep(() => ({ costo: 0, conti: {} }));
    q.imparato = { stile: {}, si: { A: si } };
    q.problema.ammessi = (n) => (n === 'A' && amm ? amm : ['S7', 'S8', '']);
    return q;
  };
  const sL = { A: { '2027-01-04': 'S8' }, B: { '2027-01-04': '' } }; // un lunedi
  r = await ctx._ricercaAbitudini(lib(Object.assign(vuoto(), { libero: new Set(['1']) })), sL);
  ok(r.scambi === 1 && r.stato.A['2027-01-04'] === '' && r.stato.B['2027-01-04'] === 'S8', 'libero il lunedì: riposo');
  r = await ctx._ricercaAbitudini(lib(Object.assign(vuoto(), { evita: new Set(['S8']) })), sL);
  ok(r.scambi === 0, 'evitare un turno non toglie il lavoro');
  r = await ctx._ricercaAbitudini(lib(Object.assign(vuoto(), { libero: new Set(['1']) }), ['S7', 'S8', 'WD']), sL);
  ok(r.scambi === 0, 'dove il riposo non e ammesso (WD) resta il turno');

  // una parte che sale non si compensa con un altra che scende
  r = await ctx._ricercaAbitudini(
    prep((n, m) => {
      const nuovo = n === 'A' && m['2027-01-04'] === 'S7';
      return { costo: nuovo ? 0 : 200, conti: {}, voci: { ore: nuovo ? 0 : 200, preferito: nuovo ? 40 : 0 } };
    }),
    stato,
  );
  ok(r.scambi === 0, 'turno preferito perso: niente scambio anche se le ore migliorano');
  ctx.window._ricercaFerma = true;
  r = await ctx._ricercaAbitudini(
    prep(() => ({ costo: 0, conti: {} })),
    stato,
  );
  ok(r.scambi === 0 && r.finito === false, 'Ferma: si ferma e lo dice');
  ctx.window._ricercaFerma = false;

  const cb = ctx._ricercaCambiFra({ A: { d1: 'S1' } }, { A: { d1: 'S1', d2: 'S7' } });
  ok(cb.length === 1 && cb[0].data === 'd2' && cb[0].prima === '' && cb[0].dopo === 'S7', 'elenco dei cambi');
  if (ko) process.exit(1);
})();

/* Il piano impara (js/piano-impara.js): stile dei piani a mano, proposte dalle correzioni, ritocco che
 * non peggiora mai niente. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ctx = { console: console, window: {}, pianoCedi: async () => {} };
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
  const cb = ctx._ricercaCambiFra({ A: { d1: 'S1' } }, { A: { d1: 'S1', d2: 'S7' } });
  ok(cb.length === 1 && cb[0].data === 'd2' && cb[0].prima === '' && cb[0].dopo === 'S7', 'elenco dei cambi');
  if (ko) process.exit(1);
})();

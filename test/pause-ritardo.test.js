/* Apertura in ritardo (1. gennaio 2027, 13:30-21:00): S1 da tutte le pause, in fila (_peFilaPause). */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '../js/pause-engine.js'), 'utf8');
const ctx = {};
vm.createContext(ctx);
vm.runInContext(
  src.match(/function _peFilaPause\([\s\S]*?\n}\n/)[0] + src.match(/const _PE_SPEC = [\s\S]*?;\n/)[0],
  ctx,
);
let ko = 0;
const ok = (c, t, x) => {
  if (!c) ko++;
  console.log((c ? 'ok  ' : 'KO  ') + t + (c || x === undefined ? '' : ' ' + JSON.stringify(x)));
};
const col = { da: 840, a: 1260 }; // S1 14-21, sue pause 16.00-16.15 e 19.00-19.30
const fisse = [
  [960, 975],
  [1140, 1170],
];
const occupato = (a, b) => fisse.some((x) => a < x[1] && b > x[0]);
const fai = (tardi, fin, durate, sigle) => {
  const lavori = [];
  sigle.forEach((s, i) => {
    const x = { p: { ini: 810, fin: fin, tardi: tardi }, pos: s, per: s + i };
    durate.forEach((d, k) => lavori.push({ x: x, giro: k, ordine: i, dur: d }));
  });
  return ctx._peFilaPause(col, lavori, occupato);
};
const S = ['C0', 'C23', 'R22', 'R22', 'S22', 'C4', 'S22'];
const f = fai(true, 1260, [30, 15], S);
ok(f && f.length === 14, 'sette persone, 30+15: ci stanno tutte');
ok(f[0].ini === 840, 'si comincia alle 14.00, senza buchi', f[0]);
ok(
  f.every((r, i) => !occupato(r.ini, r.fin) && (!i || r.ini >= f[i - 1].fin)),
  'mai due insieme, mai sulle pause di S1',
);
const di = (per) => f.filter((r) => r.per === per);
ok(
  ['C00', 'C231', 'R222', 'R223'].every((p) => di(p)[0].fin - di(p)[0].ini === 30),
  'casse e rec: prima la mezz ora',
);
ok(di('R223')[0].ini === di('R222')[0].fin, 'i due R22 uno dopo l altro');
ok(
  [...new Set(f.map((r) => r.per))].every((p) => {
    const l = di(p);
    return l[1].ini - l[0].fin >= 60 && l[0].ini - 810 <= 210 && l[1].ini - l[0].fin <= 210 && 1260 - l[1].fin <= 210;
  }),
  'almeno un ora fra le due, nessuna attesa oltre 3 ore e mezza',
);
ok(fai(false, 1260, [30, 15], S) === null, 'chi comincia all ora di sempre: niente cambia');
ok(fai(true, 1260, [30, 15], ['C0', 'C23']) === null, 'solo due persone in ritardo: come prima');
if (ko) process.exit(1);

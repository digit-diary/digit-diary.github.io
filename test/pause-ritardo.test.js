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
const col = { da: 840, a: 1260 }; // S1 14-21, nello schema le sue pause sono 16.00-16.15 e 19.00-19.30
const sue = [
  { ini: 960, fin: 975 },
  { ini: 1140, fin: 1170 },
];
const ora = (m) => Math.floor(m / 60) + '.' + String(m % 60).padStart(2, '0');
const fai = (tardi, fin, durate, sigle, primo) => {
  const lavori = [];
  sigle.forEach((s, i) => {
    const x = { p: { ini: i === 0 && primo ? primo : 810, fin: fin, tardi: tardi }, pos: s, per: s };
    const fr = { 2: [0.34, 0.67], 3: [0.22, 0.5, 0.78] }[durate.length];
    durate.forEach((d, k) =>
      lavori.push({ x: x, giro: k, ordine: i, dur: d, ideale: x.p.ini + (fin - x.p.ini) * fr[k] - d / 2 }),
    );
  });
  const f = ctx._peFilaPause(col, lavori, [], sue);
  return f && f.righe.concat(f.sue).sort((a, b) => a.ini - b.ini);
};
const testo = (f) => f.map((r) => ora(r.ini) + ' ' + r.pos).join(', ');

// il foglio fatto a mano dal titolare il 25.12.2026 (13.30-21.30, 30+15+15)
const v = fai(true, 1290, [30, 15, 15], ['C0', 'C23', 'C4', 'S22', 'R22', 'R22']);
ok(
  testo(v) ===
    '14.00 R22, 14.30 R22, 15.00 S22, 15.30 C0, 16.00 C23, 16.30 C4, 17.00 PAUSA, 17.15 R22, 17.30 R22, 17.45 S22, ' +
      '18.00 C0, 18.15 C23, 18.30 C4, 18.45 PAUSA, 19.15 R22, 19.30 R22, 19.45 S22, 20.00 C0, 20.15 C23, 20.30 C4',
  '25 dicembre: identico al foglio del titolare',
  testo(v),
);
// 1. gennaio 2027 (13.30-21.00, 30+15), due S22
const g = fai(true, 1260, [30, 15], ['C0', 'C23', 'C4', 'S22', 'S22', 'R22', 'R22']);
ok(g.length === 16, '1. gennaio: sette persone con 30+15 e le due pause di S1', testo(g));
ok(g[0].ini === 840 && g[0].pos === 'R22' && g[0].fin === 870, 'si comincia alle 14.00 con la mezz ora del rec');
ok(
  g.every((r, i) => !i || r.ini >= g[i - 1].fin),
  'mai due insieme',
);
ok(g[g.length - 1].fin <= 1230, 'niente pause nell ultima mezz ora');
ok(
  !!fai(true, 1260, [30, 15], ['C0', 'C23', 'C4', 'S22', 'R22', 'R22'], 930),
  'un orario diverso non blocca il metodo',
);
ok(
  fai(false, 1260, [30, 15], ['C0', 'C23', 'C4', 'S22', 'R22']) === null,
  'chi comincia all ora di sempre: niente cambia',
);
ok(fai(true, 1260, [30, 15], ['C0', 'C23']) === null, 'solo due persone in ritardo: come prima');
if (ko) process.exit(1);

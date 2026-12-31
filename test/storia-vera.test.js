/* Abitudini solo dai mesi veri: le bozze dei mesi futuri non contano (_pianoStoriaFino). */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '../js/piano-core.js'), 'utf8');
const m = src.match(/function _pianoStoriaFino\([\s\S]*?\n}\n/);
const ctx = { _pianoOggiStr: () => '2026-12-31' };
vm.createContext(ctx);
vm.runInContext(m[0], ctx);
let ko = 0;
const ok = (a, b, t) => {
  if (a !== b) ko++;
  console.log((a === b ? 'ok  ' : 'KO  ') + t + (a === b ? '' : ' ' + a + ' != ' + b));
};
ok(ctx._pianoStoriaFino('2027-01'), '2027-01-01', 'gennaio dal 31 dicembre: fino a dicembre');
ok(ctx._pianoStoriaFino('2027-03'), '2027-01-01', 'marzo dal 31 dicembre: gennaio e febbraio (bozze) non contano');
ok(ctx._pianoStoriaFino('2027-02', '2027-01-05'), '2027-01-01', 'il 5 gennaio: gennaio non conta ancora');
ok(ctx._pianoStoriaFino('2027-02', '2027-01-20'), '2027-02-01', 'il 20 gennaio: gennaio conta');
ok(ctx._pianoStoriaFino('2026-12', '2026-12-20'), '2026-12-01', 'il mese aperto non conta mai');
ok(ctx._pianoStoriaFino('2026-08', '2026-12-31'), '2026-08-01', 'un mese passato: solo quelli prima');
if (ko) process.exit(1);

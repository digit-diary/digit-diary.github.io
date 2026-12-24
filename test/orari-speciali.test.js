/**
 * Orari speciali di un giorno nel briefing (v485) e scrittura delle celle delle pause.
 *   node test/orari-speciali.test.js   (0 = tutto bene)
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const leggi = (f) => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8');
let ko = 0;
const ok = (c, n) => {
  if (!c) ko++;
  console.log((c ? '  OK  ' : '  FAIL ') + n);
};
const estrai = (src, nome) => {
  const i = src.search(new RegExp('^(async )?function ' + nome + '\\(', 'm'));
  return src.slice(i, src.indexOf('\n}\n', i) + 3);
};
const pe = leggi('pause-engine.js');
const br = leggi('piano-briefing-ui.js');
const ctx = {
  window: {},
  _briefState: null,
  _pianoTurniReparto: () => [
    { codice: 'C0', ora_inizio: '11:40:00', ora_fine: '20:00:00' },
    { codice: 'X3', ora_inizio: '20:00', ora_fine: '04:00' },
  ],
};
vm.createContext(ctx);
vm.runInContext(
  ['_peOraMin', '_peOrarioPunti', '_peOrariTurni', '_peIntervalloScritto'].map((n) => estrai(pe, n)).join('\n') +
    ['_briefOrariSpeciali', '_briefOrarioTurno', '_briefOraScritta', '_briefOrarioHM']
      .map((n) => estrai(br, n))
      .join('\n'),
  ctx,
);
const f = (s) => vm.runInContext(s, ctx);
ok(f('_peOrariTurni().C0.ini') === 700 && f('_peOrariTurni().C0.dur') === 500, 'senza speciali: 11.40-20.00');
ctx._briefState = { orari: { C0: { da: '13:30', a: '20:00' }, X3: { da: '21:00', a: '02:00' } } };
ok(f('_peOrariTurni().C0.ini') === 810 && f('_peOrariTurni().C0.dur') === 390, 'speciale: 13.30-20.00, 6 ore e mezza');
ok(f('_peOrariTurni().X3.dur') === 300, 'speciale dopo mezzanotte: 21.00-02.00, 5 ore');
ok(f('_peOrariTurni(true).C0.ini') === 700, 'standard = true: orario della tabella Turni');
ok(
  ['1330', '13.30', '13:30', '13,30'].every((x) => f('_briefOraScritta(' + JSON.stringify(x) + ')') === '13:30') &&
    f("_briefOraScritta('14')") === '14:00' &&
    f("_briefOraScritta('99')") === null &&
    f("_briefOraScritta('12:75')") === null,
  'orari scritti in ogni modo, quelli sbagliati rifiutati',
);
ok(
  ['1330-1400', '13:30 - 14:00', '13.30 14.00', '13:30-14'].every(
    (x) => f('_peIntervalloScritto(' + JSON.stringify(x) + ')') === '13.30 - 14.00',
  ) && f("_peIntervalloScritto('libero')") === 'libero',
  'pause scritte in ogni modo',
);
ok(/data-ge="v\|' \+\s*i \+\s*'\|p' \+\s*k/.test(pe), 'Valet: PAUSA 1, 2, 3 sono celle modificabili');
console.log(ko ? ko + ' FALLITI' : 'tutti passati');
process.exit(ko ? 1 : 0);

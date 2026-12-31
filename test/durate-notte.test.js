/* Controllo delle durate dei turni: ore dall'orologio + 10% delle ore di notte, al millesimo, per ogni settore. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const leggi = (f) => fs.readFileSync(path.join(__dirname, '../js/' + f), 'utf8');
const prendi = (src, nome) => src.match(new RegExp('(?:async )?function ' + nome + '\\([\\s\\S]*?\\n}\\n'))[0];
const el = { innerHTML: '', classList: { add() {}, remove() {} } };
const ctx = {
  document: { getElementById: () => el },
  isAdmin: () => true,
  escP: (x) => String(x),
  repartoLabel: (x) => x,
  _repartoDi: (t) => t.reparto_dip,
  _pianoRegolaVal: () => undefined,
  _pianoOra: (o) => {
    const m = String(o || '').match(/^(\d{1,2}):(\d{2})/);
    return m ? +m[1] + m[2] / 60 : null;
  },
};
ctx.window = ctx;
vm.createContext(ctx);
const cfg = leggi('piano-config.js');
const gest = leggi('piano-gestione.js');
vm.runInContext(
  ['_pianoDurataAttesa', '_pianoOreHm', '_pianoDurataOrologio', 'pianoVerificaDurateNotte']
    .map((n) => prendi(cfg, n))
    .concat(['_pianoOreNotturneTurno', '_pianoNotteRecupero'].map((n) => prendi(gest, n)))
    .join('\n'),
  ctx,
);
let ko = 0;
const ok = (c, t, x) => {
  if (!c) ko++;
  console.log((c ? 'ok  ' : 'KO  ') + t + (c || x === undefined ? '' : ' ' + JSON.stringify(x)));
};
const T = (codice, da, a, ore, rep) => ({
  id: codice,
  codice: codice,
  ora_inizio: da,
  ora_fine: a,
  durata_ore: ore,
  reparto_dip: rep,
});
[
  ['16:00', '22:00', 6],
  ['15:30', '01:15', 9.975],
  ['17:00', '02:15', 9.575],
  ['20:30', '05:15', 9.375],
  ['20:45', '04:15', 8.025],
  ['21:00', '05:00', 8.6],
  ['22:00', '06:00', 8.7],
].forEach((c) => {
  const v = ctx._pianoDurataAttesa({ ora_inizio: c[0], ora_fine: c[1] });
  ok(v === c[2], c[0] + '-' + c[1] + ' = ' + c[2], v);
});
(async () => {
  ctx.pianoTurniCache = [
    T('31', '15:30', '01:15', 9.975, 'TAVOLI'),
    T('5', '17:00', '02:15', 9.575, 'TAVOLI'),
    T('V', '15:30', '01:15', 9.98, 'TAVOLI'),
    T('S4', '22:00', '06:00', 8, 'SICUREZZA'),
    T('N1', '22:00', '06:00', 8, 'SETTORE_NUOVO'),
    T('M', '08:00', '16:00', 8.02, 'SLOT'),
  ];
  await ctx.pianoVerificaDurateNotte();
  const f = (ctx._pianoDurateDaFixare || []).map((x) => x.codice + ':' + x.attesa).join(' ');
  ok(f === 'S4:8.7 N1:8.7 M:8', 'turni giusti non segnalati, uno scarto di un minuto si, settori nuovi compresi', f);
  console.log(ko ? ko + ' falliti' : '0 falliti');
  process.exit(ko ? 1 : 0);
})();

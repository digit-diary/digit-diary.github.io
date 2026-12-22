// ORA LEGALE (controllo 22/12/2026): il riposo fra due turni usa l ora vera dell orologio
process.env.TZ = 'Europe/Zurich';
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/../js/piano-genera.js', 'utf8');
const pezzo = (n) => {
  const i = src.indexOf('function ' + n + '(');
  return src.slice(i, src.indexOf('\n}\n', i) + 3);
};
const iv = new Function(
  '_pianoTurnoInfo',
  '_pianoTurnoDelGiorno',
  '_pianoIsLavoro',
  ['_pianoOra', '_pianoIstante', '_pianoIntervalloLavoro'].map(pezzo).join('\n') + 'return _pianoIntervalloLavoro;',
)(
  (c) => ({ ora_inizio: c.split('-')[0], ora_fine: c.split('-')[1] }),
  (t) => t,
  () => true,
);
let ok = 0;
let ko = 0;
const riposo = (d1, t1, d2, t2) => iv({ codice: t2, data: d2 }).ini - iv({ codice: t1, data: d1 }).fin;
const eq = (a, b, m) => (Math.abs(a - b) < 1e-6 ? ok++ : (ko++, console.log('NO ' + m + ': ' + a + ' atteso ' + b)));
eq(riposo('2027-03-27', '21:00-05:00', '2027-03-28', '16:00-23:00'), 11, 'marzo, notte del cambio');
eq(riposo('2027-10-30', '21:00-05:00', '2027-10-31', '15:00-23:00'), 10, 'ottobre, notte del cambio');
eq(riposo('2027-03-27', '14:00-23:00', '2027-03-28', '10:00-18:00'), 10, 'marzo, il riposo comprende il cambio');
eq(riposo('2027-10-30', '14:00-23:00', '2027-10-31', '10:00-18:00'), 12, 'ottobre, il riposo comprende il cambio');
eq(riposo('2027-01-05', '21:00-05:00', '2027-01-06', '16:15-23:00'), 11.25, 'notte normale');
const fascia = new Function(
  '_pianoIntervalloLavoro',
  '_pianoIstante',
  pezzo('_pianoInFascia') + 'return _pianoInFascia;',
)(iv, new Function(pezzo('_pianoIstante') + 'return _pianoIstante;')());
const f = { ini: 22, fin: 26 };
['2027-03-21', '2027-03-28', '2027-10-31'].forEach((d) =>
  eq(fascia({ codice: '18:00-24:00', data: d }, f) ? 1 : 0, 1, 'fascia 22-02 il ' + d),
);
console.log(ok + ' passati, ' + ko + ' falliti');
process.exit(ko ? 1 : 0);

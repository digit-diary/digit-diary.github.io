/**
 * «Fa solo questi turni» e blocchi di giorno / di notte (v510), senza browser e senza database.
 *   node test/solo-turni-e-blocchi.test.js
 */
const assert = require('assert');
const R = require('../js/piano-regole.js');
const B = require('../js/piano-benessere.js');
let n = 0;
const eq = (a, b, m) => {
  assert.deepStrictEqual(a, b, m);
  n++;
};
const T = (codice, tipo) => ({ codice, tipo, gruppo: 'SALA' });
const C20 = T('C20', 'NOTTURNO');
const S22 = T('S22', 'DIURNO');
const ctx = { settoriDi: () => ['SALA'] };
const puo = (info, t, modo) => R.idoneita(info, t, Object.assign({}, ctx, { modo })).ok;
const solo = { turni_consentiti: 'C20=' };
eq(R.soloTurniDi(solo), ['C20'], 'lettura');
eq(R.soloTurniDi({ turni_consentiti: 'L1?,10' }), [], 'i consentiti normali non limitano');
eq(puo(solo, C20, 'bozza'), true, 'C20 si');
eq(puo(solo, S22, 'bozza'), false, 'altro turno no');
eq(R.idoneita(solo, S22, ctx).passo, 'solo_turni', 'motivo');
eq(puo(solo, T('NUOVO1', 'NOTTURNO'), 'bozza'), false, 'un turno creato dopo resta fuori');
eq(puo(solo, S22, 'mano'), true, 'a mano si puo');
eq(R.idoneoPerTurno(solo, S22, { settoriDi: () => null, regoleGruppoDi: () => [] }), false, 'anche idoneoPerTurno');
eq(puo({ turni_consentiti: 'C20=,C5=' }, T('C5', 'NOTTURNO'), 'bozza'), true, 'due turni');
eq(puo({ turni_consentiti: 'L1' }, S22, 'bozza'), true, 'consentiti: gli altri restano');
eq(puo({ turni_consentiti: 'C20=', turni_bloccati: 'C20' }, C20, 'bozza'), false, 'bloccato vince');
eq(R.idoneita(solo, C20, { settoriDi: () => ['REC'] }).ok, false, 'serve la Formazione dell area');
// scrittura: togliere «solo» non perde i consentiti
for (const s of ['C20=', 'L1?!,10', 'C20,C20=', 'L1?,L1=,C5='])
  eq(R.turniConsentitiScrivi(R.turniConsentitiVoci({ turni_consentiti: s })), s, 'andata e ritorno ' + s);
eq(R.turniConsentitiScrivi([{ sigla: 'x1', seServe: true }]), 'X1?', 'voce nuova dalla finestra');
// benessere: solo C20 = solo notti
const tipi = { C20, S22 };
eq(B.profilo(solo, (k) => tipi[k]).soloNotti, true, 'solo C20 vale come solo notti');
eq(B.profilo({ turni_consentiti: 'C20=,S22=' }, (k) => tipi[k]).soloNotti, false, 'misti no');
// blocchi
const m = (s, alterna = true) =>
  R.blocchiMisti(s.split(''), { da: 0, a: s.length - 1, alterna }).map((v) => v.tipo[0] + (v.verso || '') + v.i);
eq(m('GGGGRRNNNN'), [], 'presti poi notti');
eq(m('GGNNRR'), ['mGN2'], 'giorno -> notte');
eq(m('NNGRRR'), ['mNG2'], 'notte -> giorno');
eq(m('GGGRRGGG'), ['u5'], 'due blocchi uguali');
eq(m('GGGRRGGG', false), [], 'chi non alterna');
eq(m('GGGXXXGGG'), [], 'dopo una vacanza si riparte');
eq(
  R.blocchiMisti('NGGG'.split(''), { da: 1, a: 3, alterna: true }).map((v) => v.i),
  [1],
  'conta la fine del mese prima',
);
console.log(n + ' passati, 0 falliti');

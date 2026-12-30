// CHIUSURA DELL ANNO (22/12/2026): riporti di vacanze, CGF e ore nell anno dopo
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/../js/piano-chiusura.js', 'utf8');
const F = new Function(
  src +
    '; return { _chiusuraVoce, _chiusuraNota, _chiusuraDaNota, _chiusuraScritture, _chiusuraNum, _chiusuraAnnoDi, _chiusuraRiepilogo };',
)();
let ok = 0;
let ko = 0;
const eq = (a, b, m) =>
  JSON.stringify(a) === JSON.stringify(b)
    ? ok++
    : (ko++, console.log('NO ' + m + ': ' + JSON.stringify(a) + ' atteso ' + JSON.stringify(b)));
const N = F._chiusuraNota(2026, { CGF: 2, vacanze: 5.5 });
eq(N, 'Chiusura 2026, calcolato: CGF 2, vacanze 5.5', 'nota');
eq([F._chiusuraDaNota(N, 'CGF'), F._chiusuraDaNota(N, 'vacanze')], [2, 5.5], 'nota riletta');
eq(F._chiusuraDaNota(F._chiusuraNota(2026, { ore: -12.3 }), 'ore'), -12.3, 'ore negative');
eq(F._chiusuraDaNota('scritto da HR: ore 5', 'ore'), null, 'nota di altri: non e una chiusura');
eq(F._chiusuraVoce(5, null, null, 'vacanze'), { proposta: 5, stato: '' }, 'da riportare');
eq(F._chiusuraVoce(null, null, null, 'vacanze'), { proposta: null, stato: 'vuoto' }, 'senza data di assunzione');
eq(F._chiusuraVoce(5.5, 5.5, N, 'vacanze').stato, 'fatto', 'gia riportato');
eq(F._chiusuraVoce(3.5, 5.5, N, 'vacanze'), { proposta: 3.5, stato: 'cambiato' }, 'dopo la chiusura ha fatto 2 giorni');
eq(
  F._chiusuraVoce(1, 4, N, 'CGF'),
  { proposta: 3, stato: 'cambiato' },
  'corretto a mano (+2) e poi cambiato: resta +2',
);
eq(F._chiusuraVoce(9, 4, '', 'CGF'), { proposta: 4, stato: 'mano' }, 'scritto a mano: si tiene');
eq([F._chiusuraNum('-3,5'), F._chiusuraNum(''), F._chiusuraNum('−2')], [-3.5, null, -2], 'numeri scritti a mano');
eq([F._chiusuraAnnoDi('2027-01'), F._chiusuraAnnoDi('2026-12')], [2026, 2026], 'anno da chiudere');
const voce = (a, s, n, v) => F._chiusuraVoce(a, s, n, v);
const riga = (nome, a, c, o) => ({
  nome,
  adesso: a,
  rigaCgf: c,
  rigaOre: o,
  vacanze: voce(a.vacanze, c ? c.vacanze : null, c && c.nota, 'vacanze'),
  cgf: voce(a.cgf, c ? c.riporto : null, c && c.nota, 'CGF'),
  ore: voce(a.ore, o ? o.ore : null, o && o.nota, 'ore'),
});
const D = { anno: 2026, reparto: 'slots', righe: [riga('A', { vacanze: 5, cgf: 1, ore: -8.3 }, null, null)] };
const s = F._chiusuraScritture(D, [{ vacanze: 5, cgf: 1, ore: -8.3 }]);
eq(s.length, 2, 'due scritture per persona');
eq([s[0].dati.anno, s[0].dati.riporto, s[0].dati.vacanze], [2027, 1, 5], 'CGF e vacanze nella stessa riga, anno nuovo');
eq([s[1].dati.ore, s[1].dati.data_riferimento], [-8.3, '2026-12-31'], 'ore al 31.12');
const dopo = {
  anno: 2026,
  reparto: 'slots',
  righe: [
    riga(
      'A',
      { vacanze: 5, cgf: 1, ore: -8.3 },
      Object.assign({ id: 7 }, s[0].dati),
      Object.assign({ id: 8 }, s[1].dati),
    ),
  ],
};
eq(F._chiusuraScritture(dopo, [{ vacanze: 5, cgf: 1, ore: -8.3 }]), [], 'rifatta uguale: niente da scrivere');
eq(
  F._chiusuraScritture(dopo, [{ vacanze: null, cgf: null, ore: null }]).map((x) => [x.id, x.dati]),
  [
    [7, null],
    [8, null],
  ],
  'caselle svuotate: riporti tolti',
);
eq(F._chiusuraRiepilogo(D.righe), { daFare: 1, cambiati: 0, chiuso: false }, 'riepilogo prima');
eq(F._chiusuraRiepilogo(dopo.righe), { daFare: 0, cambiati: 0, chiuso: true }, 'riepilogo dopo');
eq(
  F._chiusuraScritture({ anno: 2026, reparto: 'valet', righe: [Object.assign({ casa: 'slots' }, D.righe[0])] }, [{}]),
  [],
  'due settori: si chiude solo in quello di casa',
);
console.log(ok + ' passati, ' + ko + ' falliti');
process.exit(ko ? 1 : 0);

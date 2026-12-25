// Proposte di affiancamento (v483): candidati, scelta, violazioni nuove. node test/formazione-proposte.test.js
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const T = { S3: 'SALA', C0: 'CASSA', C23: 'CASSA', C4: 'CASSA', C5: 'CASSA', C15: 'CASSA', C8: 'CASSA' };
const NOTTE = ['C5', 'C15', 'C8'];
const ctx = {
  console,
  window: {},
  collaboratoriCache: [],
  oggiLocale: () => '2027-01-02',
  dataLocaleISO: (d) => d.toISOString().substring(0, 10),
  _pianoTurnoInfo: (c) => (T[c] ? { codice: c, gruppo: T[c], tipo: NOTTE.includes(c) ? 'NOTTURNO' : 'DIURNO' } : null),
  _pianoTurniReparto: () => [],
  _pianoReparto: () => 'slots',
  _pianoMalattieMese: () => ({ 'B|2027-01-12': true }),
  _pianoCnpMese: () => ({}),
  _pianoFineMese: () => ({}),
  _pianoNdMese: () => ({}),
  _pianoCellaRiservata: (c) => c.motivo_blocco || '',
  _pianoCopreQui: () => true,
  _pianoGiornoBloccato: () => false,
  _pianoGiornoSbloccato: () => false,
  _pianoUltimoGiorno: () => 31,
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/piano-formazioni.js'), 'utf8'), ctx);
let ko = 0;
const eq = (nome, ok, x) => {
  console.log((ok ? 'ok ' : 'KO ') + nome + (ok ? '' : ' ' + JSON.stringify(x)));
  if (!ok) ko++;
};
const comp = { key: 'cassa', label: 'Cassa', gruppo: 'CASSA' };
const seq = ctx._formSequenzaDN(comp, 2, 3);
eq('2 presti e 3 notti', seq.map((x) => x.fase).join('') === 'DDNNN', seq);
const r = { allievo: 'X', comp, formatoriD: ['A', 'B'], formatoriN: ['A', 'B'], dal: '2027-01-10', al: '2027-01-15' };
const c = (n, d, codice, altro) => Object.assign({ collaboratore: n, data: '2027-01-' + d, codice }, altro);
const cerca = (righe, extra) => ctx._formCandidati(Object.assign({}, r, extra), seq, '2027-01', righe, {}, {});
let l = cerca([c('A', 10, 'S3'), c('A', 11, 'S3')], {});
const dentro = (x) => x.giorni.every((g) => g.data >= '2027-01-10' && g.data <= '2027-01-15');
eq('solo le date scelte', l.length > 0 && l.every(dentro), l.length);
eq(
  'prima i presti poi le notti',
  l.every((x) => x.giorni.map((g) => g.fase).join('') === 'DDNNN'),
);
eq(
  'formatore con turni di sala accettato',
  l.some((x) => x.giorni.some((g) => g.formatore === 'A' && g.ha === 'S3')),
);
eq(
  'malato mai formatore',
  l.every((x) => !x.giorni.some((g) => g.formatore === 'B' && g.data === '2027-01-12')),
);
eq('nessun giorno in vacanza', !cerca([c('X', 12, 'V'), c('X', 13, 'V')], {}).length);
eq(
  'sempre di fila',
  cerca([], { modo: 'fila' }).every((x) => x.giorni[4].data === ctx._formPiu(x.giorni[0].data, 4)),
);
eq(
  'altra formazione quel giorno: non libero',
  !cerca(
    [11, 12, 13].map((d) => c('X', d, 'C0', { commento: 'FORMAZIONE CASSA con Y' })),
    {},
  ).length,
);
const suoi = ['C0', 'C4', 'C5', 'C15', 'C8'].map((x, i) => c('B', 20 + i, x));
l = ctx._formScegliCandidati(cerca(suoi, { dal: '2027-01-05', al: '2027-01-28' }), 3);
eq(
  'per primo il formatore che ha gia quei turni',
  l[0].giorni.every((g) => g.ha === g.codice && g.formatore === 'B'),
  l[0],
);
l = cerca([], { formatoriD: ['A', 'B', 'D'], formatoriN: ['A', 'B', 'D'], tuttiUguali: true });
eq(
  'alternative: al massimo due formatori',
  l.every((x) => new Set(x.giorni.map((g) => g.formatore)).size <= 2),
);
const v = ctx._formViolNuove(['A 3: ore 170'], ['A 3: ore 172', 'B 4: riposo 9 ore']);
eq('violazioni nuove', v.length === 1 && /^B/.test(v[0]), v);
// ultimi giorni con il supervisor (v488)
const firma = (q) => q.map((x) => x.fase + (x.sup ? 's' : '')).join(' ');
eq('ultimo giorno SUP dentro il totale', firma(ctx._formSequenzaSup(comp, 2, 2, 1, 'dentro')) === 'D D N Ns');
eq('due giorni SUP in piu di presto', firma(ctx._formSequenzaSup(comp, 3, 0, 2, 'piuD')) === 'D D D Ds Ds');
eq('un giorno SUP in piu di notte', firma(ctx._formSequenzaSup(comp, 1, 1, 1, 'piuN')) === 'D N Ns');
eq('senza SUP come prima', firma(ctx._formSequenzaSup(comp, 2, 3, 0)) === 'D D N N N');
l = ctx._formCandidati(
  Object.assign({}, r, { supervisori: ['S', 'T'], supScelti: [] }),
  ctx._formSequenzaSup(comp, 3, 0, 1, 'dentro'),
  '2027-01',
  [c('T', 12, 'S3')],
  {},
  {},
);
eq(
  'il supervisor solo nell ultimo giorno, con un turno del reparto',
  l.length > 0 &&
    l.every((x) =>
      x.giorni.every(
        (g, i) => (i === 2) === !!g.sup && (i === 2) === ['S', 'T'].includes(g.formatore) && T[g.codice] === 'CASSA',
      ),
    ),
  l[0],
);
if (ko) process.exit(1);

/**
 * Settore di una cella e accoglienza (v487, richieste del titolare 25/12/2026).
 *  - una sigla di un altro settore vale solo come orario per chi in quel settore non lavora
 *  - le colonne «S5 ALT.» non nascondono le pause che mancano nel foglio
 *  - l S5 all accoglienza non riceve le righe S5
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const PC = require('../js/pause-controlli.js');
let ko = 0;
const eq = (a, b, m) => {
  const ok = JSON.stringify(a) === JSON.stringify(b);
  if (!ok) ko++;
  console.log((ok ? 'OK ' : 'KO ') + m + (ok ? '' : ' ' + JSON.stringify(a) + ' invece di ' + JSON.stringify(b)));
};
const src = fs.readFileSync(path.join(__dirname, '../js/piano-core.js'), 'utf8');
const c = {
  _repartoDi: (x) => x.reparto_dip || 'slots',
  _pianoReparto: () => 'slots',
  pianoTurniCache: [
    { codice: 'R30', reparto_dip: 'slots' },
    { codice: 'X1', reparto_dip: 'valet' },
  ],
  collaboratoriCache: [
    { nome: 'Rossi Uno', reparto_dip: 'valet', reparti_extra: 'cleaning' },
    { nome: 'Verdi Due', reparto_dip: 'valet', reparti_extra: 'slots' },
  ],
};
vm.createContext(c);
vm.runInContext(
  src.slice(src.indexOf('function _pianoAppartieneAlReparto('), src.indexOf('// accompagnamento_settori: accetta')) +
    src.slice(src.indexOf('let _pianoDoveIdx = null;'), src.indexOf('// la cella copre un posto del settore aperto?')),
  c,
);
const sett = (nome, codice) => c._pianoSettoreTurno({ collaboratore: nome, codice, reparto_dip: 'valet' }, 'slots');
eq(sett('Rossi Uno', 'R30'), 'valet', 'R30 a chi non copre le Slots: resta nel Valet');
eq(sett('Verdi Due', 'R30'), 'slots', 'R30 a chi copre le Slots: posto delle Slots');
eq(sett('Sconosciuto', 'R30'), 'slots', 'persona non in anagrafica: come prima, decide la sigla');
c.collaboratoriCache[0].reparti_extra = 'cleaning,slots';
eq(sett('Rossi Uno', 'R30'), 'slots', 'copertura appena impostata: vale subito');

const foglio = (colonne) => {
  const celle = {};
  colonne.forEach((k) => {
    const r0 = k.r || 5;
    celle[r0 + '|' + k.base] = { v: k.post, hdr: 1, opz: k.opz };
    celle[r0 + '|' + (k.base + 1)] = { v: k.nome, hdr: 1 };
    celle[r0 + 1 + '|' + (k.base + 1)] = { v: k.orario, ora: 1 };
    k.righe.forEach(([pos, ora], i) => {
      celle[r0 + 2 + i + '|' + k.base] = { v: pos };
      celle[r0 + 2 + i + '|' + (k.base + 1)] = { v: ora };
    });
  });
  return { celle, nR: 60 };
};
const s5 = (nome, acc) => ({ nome, turno: 'S5', ini: 1020, fin: 1560, attese: [30, 15, 15], acc: !!acc });
const alt = (nome, base) => ({
  base,
  r: 30,
  post: 'S5 ALT.',
  nome,
  opz: 'S5 tra loro',
  orario: '17.00 - 02.00',
  righe: [
    ['PAUSA', '19.30 - 20.00'],
    ['PAUSA', '22.15 - 22.30'],
    ['PAUSA', '24.15 - 24.30'],
  ],
});
const s7 = (righe) => ({ base: 1, post: 'S7', nome: 'GIALLI', orario: '19.50 - 04.00', righe });
const piene = [
  ['S5', '19.30 - 20.00'],
  ['S5', '20.00 - 20.30'],
  ['S5', '22.15 - 22.30'],
  ['S5', '22.30 - 22.45'],
  ['S5', '24.15 - 24.30'],
  ['S5', '24.30 - 24.45'],
];
const ore = (f, l) => PC.controlla(f, l, {}).filter((a) => a.tipo === 'ore').length;
const due = [s5('ANNA'), s5('BICE')];
eq(ore(foglio([s7(piene), alt('ANNA', 4), alt('BICE', 7)]), due), 0, 'foglio completo: nessun avviso');
const vuoto = foglio([s7([['SALA', '20.00 - 04.00']]), alt('ANNA', 4), alt('BICE', 7)]);
eq(ore(vuoto, due), 2, 'pause S5 tolte dal foglio: due avvisi anche con le colonne ALT.');
vuoto.stampaOpz = { ANNA: true, BICE: true };
eq(ore(vuoto, due), 0, 'colonne ALT. scelte per la stampa: valgono al posto del foglio');
const pp = PC.pausePersone(foglio([s7(piene)]), due.concat(s5('CARLA', true)), []);
eq(
  ['ANNA', 'BICE', 'CARLA'].map((n) => pp[n].alternative[0].pause.length),
  [3, 3, 0],
  'tre S5, uno all accoglienza: le righe vanno agli altri due',
);
process.exit(ko ? 1 : 0);

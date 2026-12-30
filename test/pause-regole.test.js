/**
 * Test del motore delle regole pause (js/pause-engine.js).
 *   node test/pause-regole.test.js
 * Carica il file nel contesto di Node con i pochi appoggi che servono
 * (settore corrente, turni del settore, impostazioni) e verifica:
 * traduzione delle vecchie impostazioni, composizione per turno e durata,
 * controlli alla creazione, generazione algoritmica con fascia e persone
 * insieme, verifica delle pause generate.
 */
const fs = require('fs');
const vm = require('vm');
const ctx = {
  window: {},
  console,
  document: { getElementById: () => null, querySelectorAll: () => [] },
  localStorage: { getItem: () => null, setItem() {} },
};
ctx.window = ctx;
ctx._pianoReparto = () => ctx.__settore;
ctx._pianoTurniReparto = () => ctx.__turni;
ctx.pianoCodiciCache = [];
ctx.escP = (x) => String(x);
ctx.isAdmin = () => true;
ctx._briefGruppo = () => 0;
ctx._pianoColore = () => '';
ctx._briefOrarioHM = (x) => (x ? String(x).substring(0, 5) : '');
ctx._briefData = '2026-09-30';
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(__dirname + '/../js/pause-engine.js', 'utf8'), ctx);

let passati = 0,
  falliti = 0;
const ok = (c, n) => {
  c ? passati++ : falliti++;
  console.log((c ? '  OK  ' : '  FAIL ') + n);
};
const eq = (a, b, n) =>
  ok(
    JSON.stringify(a) === JSON.stringify(b),
    n + ' (atteso ' + JSON.stringify(b) + ', ottenuto ' + JSON.stringify(a) + ')',
  );

// turni del settore di prova
ctx.__turni = [
  { codice: 'S3', ora_inizio: '15:00', ora_fine: '23:00' },
  { codice: 'X1', ora_inizio: '11:00', ora_fine: '20:00' },
  { codice: 'N1', ora_inizio: '20:00', ora_fine: '03:00' },
];
const orari = {
  S3: { ini: 900, fin: 1380, dur: 480 },
  X1: { ini: 660, fin: 1200, dur: 540 },
  N1: { ini: 1200, fin: 1620, dur: 420 },
};

console.log('\n== traduzione vecchie impostazioni ==');
ctx.__settore = 'slots';
ctx._briefPauseCfgObj = { slots_6h: 30, slots_7h: 45, slots_9h: 60, turni: { S3: '15+15', ZZ: '10' } };
let r = ctx._peRegolePause('slots');
eq(
  r.filter((x) => x.tipo === 'durata').map((x) => x.pause),
  ['15+15', '30+15', '30+15+15'],
  'slots: tre fasce dai minuti',
);
eq(
  r.filter((x) => x.tipo === 'turno').map((x) => x.turno),
  ['S3'],
  'slots: solo i turni del settore',
);
ctx.__settore = 'valet';
ctx._briefPauseCfgObj = { valet_gap: 50, picco_da: '22.30', picco_a: '00.30', valet_nota: 'ciao' };
r = ctx._peRegolePause('valet');
eq(r.find((x) => x.tipo === 'distanza').minuti, 50, 'valet: distanza dal vecchio gap');
eq(r.find((x) => x.tipo === 'fascia').giorni, [5, 6], 'valet: fascia ven/sab');
eq(r.find((x) => x.tipo === 'nota').testo, 'ciao', 'valet: nota');

console.log('\n== composizione ==');
ctx.__settore = 'slots';
ctx._briefPauseCfgObj = {
  regole: {
    slots: [
      { tipo: 'durata', da: 7, a: 9, pause: '30+15' },
      { tipo: 'durata', da: 9, a: 24, pause: '30+15+15' },
      { tipo: 'turno', turno: 'S3', pause: '20+20' },
    ],
  },
};
eq(ctx._pePauseSplit(orari, 'S3'), [20, 20], 'regola turno vince');
eq(ctx._pePauseSplit(orari, 'X1'), [30, 15, 15], '9 ore: fascia 9-24');
eq(ctx._pePauseSplit(orari, 'N1'), [30, 15], '7 ore: fascia 7-9');
ctx._briefPauseCfgObj = { regole: { slots: [{ tipo: 'turno', turno: 'S3', pause: '0' }] }, slots_7h: 45 };
eq(ctx._pePauseSplit(orari, 'S3'), [], 'turno con 0 = nessuna pausa');
eq(ctx._pePauseSplit(orari, 'X1'), [30, 15, 15], 'senza regola per durata: valore di base (9 ore)');
eq(ctx._pePauseSplit(orari, 'N1'), [30, 15], 'senza regola per durata: 7 ore = 30+15');
ok(
  ctx._peDurataLbl(7, 8) === 'Turni di 7 ore' &&
    ctx._peDurataLbl(8, 24) === 'Turni da 8 ore in su' &&
    ctx._peDurataLbl(6, 8) === 'Turni da 6 a meno di 8 ore',
  'dicitura delle fasce',
);

console.log('\n== controlli ==');
ctx._briefPauseCfgObj = {};
ok(
  ctx._peValidaRegolaPausa({ tipo: 'turno', turno: 'QQ', pause: '15' }, 'slots', []).errore,
  'sigla inesistente bloccata',
);
ok(!ctx._peValidaRegolaPausa({ tipo: 'turno', turno: 's3', pause: '15+15' }, 'slots', []).errore, 'sigla esistente ok');
ok(
  ctx._peValidaRegolaPausa({ tipo: 'durata', da: 9, a: 7, pause: '15' }, 'slots', []).errore,
  'ore invertite bloccate',
);
ok(
  ctx._peValidaRegolaPausa({ tipo: 'durata', da: 6, a: 8, pause: '15' }, 'slots', [
    { tipo: 'durata', da: 7, a: 9, pause: '30' },
  ]).avvisi.length === 1,
  'sovrapposizione avvisata',
);
ok(
  ctx._peValidaRegolaPausa({ tipo: 'fascia', da: '23.00', a: 'x', giorni: [] }, 'valet', []).errore,
  'orario sbagliato bloccato',
);
ok(ctx._peValidaRegolaPausa({ tipo: 'insieme', n: 0 }, 'valet', []).errore, 'zero persone bloccato');
ok(
  ctx._peValidaRegolaPausa({ tipo: 'fascia', da: '23.00', a: '01.00', giorni: [5] }, 'slots', []).avvisi.length === 1,
  'slots: fascia = solo segnalazione, avvisato',
);
ok(
  ctx._peValidaRegolaPausa({ tipo: 'durata', da: 6, a: 8, pause: '15', giorni: [0] }, 'slots', [
    { tipo: 'durata', da: 7, a: 9, pause: '30', giorni: [5, 6] },
  ]).avvisi.length === 0,
  'giorni diversi: nessuna sovrapposizione',
);

console.log('\n== giorni: lun-gio / ven-sab / dom ==');
ctx.__settore = 'slots';
ctx._briefPauseCfgObj = {
  regole: {
    slots: [
      { tipo: 'durata', da: 7, a: 9, pause: '30+15' },
      { tipo: 'durata', da: 7, a: 9, pause: '30+15+15', giorni: [5, 6] },
      { tipo: 'turno', turno: 'S3', pause: '15+15', giorni: [0] },
    ],
  },
};
eq(ctx._pePauseSplit(orari, 'S3', 'slots', 3), [30, 15], 'mercoledi: regola senza giorni');
eq(ctx._pePauseSplit(orari, 'S3', 'slots', 6), [30, 15, 15], 'sabato: vince la regola ven-sab');
eq(ctx._pePauseSplit(orari, 'S3', 'slots', 0), [15, 15], 'domenica: vince la regola del turno');
ok(
  ctx._peRegolaDescr({ tipo: 'durata', da: 7, a: 9, pause: '30+15+15', giorni: [5, 6] }).includes('venerdì-sabato'),
  'descrizione con giorni',
);

console.log('\n== generazione algoritmica con regole ==');
ctx.__settore = 'valet';
ctx._briefPauseCfgObj = {
  regole: {
    valet: [
      { tipo: 'durata', da: 0, a: 24, pause: '30' },
      { tipo: 'fascia', giorni: [], da: '16.00', a: '18.00' },
      { tipo: 'insieme', n: 1 },
      { tipo: 'distanza', minuti: 60 },
    ],
  },
};
ctx.__turni = [{ codice: 'V1', ora_inizio: '14:00', ora_fine: '22:00' }];
const righe = [
  { nome: 'A', turno: 'V1' },
  { nome: 'B', turno: 'V1' },
  { nome: 'C', turno: 'V1' },
];
const out = ctx._peGeneraValet(righe, '2026-09-30');
ok(out && out.righe.length === 3, 'tre righe generate');
const min = (t) => ctx._peOraMin(t.split(' - ')[0]);
const inizi = out.righe.map((x) => min(x.pause[0])).sort((a, b) => a - b);
ok(
  inizi.every((m) => m >= 14 * 60 + 60),
  'prima pausa almeno 60 minuti dopo l inizio',
);
ok(
  inizi.every((m) => m + 30 <= 16 * 60 || m >= 18 * 60),
  'nessuna pausa nella fascia 16-18',
);
ok(new Set(inizi).size === 3, 'una persona alla volta');
eq(ctx._peVerificaRegolePause(out, '2026-09-30', 'valet'), [], 'verifica: nessuna violazione');
ctx._briefPauseCfgObj.regole.valet.push({ tipo: 'fascia', giorni: [3], da: '14.00', a: '22.00' });
ok(
  ctx._peVerificaRegolePause(out, '2026-09-30', 'valet').length === 3,
  'verifica: fascia del mercoledi segnala le tre pause',
);
ok(ctx._peVerificaRegolePause(out, '2026-10-01', 'valet').length === 0, 'verifica: giovedi la fascia non vale');

console.log('\n== verifica su foglio slots ==');
const sh = { tipo: 'slots', nR: 8, celle: {} };
sh.celle['4|1'] = { v: 'ROSSI', hdr: 1 };
sh.celle['4|2'] = { v: '15.00 - 23.00', hdr: 1 };
sh.celle['5|1'] = { v: 'PAUSA' };
sh.celle['5|2'] = { v: '15.15 - 15.45' };
sh.celle['4|4'] = { v: 'BIANCHI', hdr: 1 };
sh.celle['4|5'] = { v: '15.00 - 23.00', hdr: 1 };
sh.celle['5|4'] = { v: 'PAUSA' };
sh.celle['5|5'] = { v: '15.30 - 16.00' };
ctx.__settore = 'slots';
ctx._briefPauseCfgObj = {
  regole: {
    slots: [
      { tipo: 'distanza', minuti: 60 },
      { tipo: 'insieme', n: 1 },
    ],
  },
};
const v = ctx._peVerificaRegolePause(sh, '2026-09-30', 'slots');
ok(
  v.some((x) => x.startsWith('ROSSI')),
  'distanza: pausa a 15 minuti dall inizio segnalata',
);
ok(
  v.some((x) => x.includes('2 persone in pausa insieme')),
  'insieme: sovrapposizione segnalata',
);

console.log('\n== formazione: chi e in formazione va con il collega dello stesso turno ==');
{
  const r = (nome, turno, fm) => ({ nome, turno, fm: fm || undefined });
  let f = ctx._pcFormazione([r('ROSSI', 'R22', true), r('GRASSO', 'R22'), r('BURIC', 'S1')]);
  eq(
    f.righe.map((x) => x.nome),
    ['GRASSO', 'BURIC'],
    'R22 in formazione non conta come persona a se',
  );
  eq(f.affiancati, [{ nome: 'ROSSI', turno: 'R22', con: 'GRASSO' }], 'va con GRASSO (R22)');
  f = ctx._pcFormazione([r('GIANELLI', 'R23', true), r('PAROLI', 'R23', true)]);
  eq(
    f.righe.map((x) => x.nome),
    ['GIANELLI'],
    'tutti e due con la scritta formazione: contano come una persona',
  );
  // 02.10.2026: TEPESCU e LETIZIA (R22) con FORMAZIONE REC, MURATOVIC R22 senza
  f = ctx._pcFormazione([r('MURATOVIC', 'R22'), r('TEPESCU', 'R22', true), r('LETIZIA', 'R22', true)]);
  eq(
    f.affiancati.map((x) => x.nome + '>' + x.con),
    ['LETIZIA>TEPESCU'],
    'due con la scritta formazione sono la coppia (non con il terzo R22)',
  );
  eq(
    f.righe.map((x) => x.nome),
    ['MURATOVIC', 'TEPESCU'],
    'restano due persone: MURATOVIC e la coppia',
  );
  eq(
    ctx._pcFormazione(f.righe).righe.map((x) => x.nome),
    ['MURATOVIC', 'TEPESCU'],
    'applicata di nuovo allo stesso elenco non rifa le coppie',
  );
  f = ctx._pcFormazione([r('A', 'S22', true), r('T1', 'S22'), r('B', 'C0', true), r('T2', 'C0')]);
  eq(
    f.affiancati.map((x) => x.nome + '>' + x.con),
    ['A>T1', 'B>T2'],
    'scritta su una persona sola: va con il collega del suo turno',
  );
  f = ctx._pcFormazione([r('SOLO', 'C23', true), r('ALTRO', 'C0')]);
  eq(f.righe.length, 2, 'in formazione ma solo sul suo turno: persona normale');
  f = ctx._pcFormazione([r('BALDONI', 'C0', true), r('DACOSTA', 'C0')]);
  eq(
    f.righe.map((x) => x.nome),
    ['DACOSTA'],
    'vale anche in cassa (C0)',
  );
}

console.log('\n== sistemazione automatica: attese troppo lunghe senza pausa ==');
{
  vm.runInContext(fs.readFileSync(__dirname + '/../js/pause-controlli.js', 'utf8'), ctx);
  ctx._briefPauseCfgObj = {};
  eq(ctx._peOttimizzaCfg(), { attivo: true, attesaMax: 180 }, 'di base attiva, massimo 3h senza pausa');
  // S5 17.00-02.00 con pause 19.30, 23.00 e 24.45 (come il 02.10 prima della v316)
  const p = { nome: 'PINCELLI', turno: 'S5', ini: 1020, fin: 1560, attese: [30, 15, 15] };
  const c = {
    celle: {},
    nR: 0,
    biglietti: [
      {
        righe: [
          { pos: 'PAUSA', nome: 'PINCELLI', ini: 1170, fin: 1200 },
          { pos: 'PAUSA', nome: 'PINCELLI', ini: 1380, fin: 1395 },
          { pos: 'PAUSA', nome: 'PINCELLI', ini: 1485, fin: 1500 },
        ],
      },
    ],
  };
  eq(ctx._pcPunteggio(c, [p], true).attesa, 0, '20.00-23.00 sono 3h: dentro il massimo');
  ctx._briefPauseCfgObj = { ottimizza: { attesaMax: 150 } };
  eq(ctx._pcPunteggio(c, [p], true).attesa, 30, 'con massimo 2h30: 30 minuti di troppo');
  c.biglietti[0].righe[1] = { pos: 'PAUSA', nome: 'PINCELLI', ini: 1290, fin: 1305 };
  c.biglietti[0].righe[2] = { pos: 'PAUSA', nome: 'PINCELLI', ini: 1425, fin: 1440 };
  eq(
    ctx._pcPunteggio(c, [p], true).attesa,
    0,
    'pause 19.30, 21.30, 23.45 (02.10 dalla v316): nessuna attesa di troppo',
  );
  ctx._briefPauseCfgObj = { ottimizza: { attivo: false } };
  eq(ctx._peOttimizza(c, [], '2026-10-02'), [], 'spenta: nessuno spostamento');
  ctx._briefPauseCfgObj = {};
}

console.log('\n== JG (Jolly Giornata): reparto e orario scelti per il giorno ==');
{
  const PC = ctx.PauseControlli;
  eq(PC.settore({ turno: 'JG', sett: 'S' }), 'S', 'JG in sala: reparto S');
  eq(PC.settore({ turno: 'JG' }), null, 'JG senza scelta: nessun reparto dalla sigla');
  const jg = { nome: 'FERDINANDO', turno: 'JG', sett: 'S', ini: 840, fin: 1320 };
  eq(PC.posizione(jg, null, [], 900), 'sala', 'JG in sala alle 15.00 conta in sala');
  eq(PC.salaVuota({ celle: {}, nR: 0 }, [jg], {}, []).length, 0, 'con il JG in sala la sala non e vuota');
  const jgC = Object.assign({}, jg, { sett: 'C' });
  eq(PC.posizione(jgC, null, [], 900), 'altro', 'JG in cassa non e in sala');
  eq(PC.reparto(jgC, null, [], 900), 'C', 'JG in cassa: reparto cassa');
  ctx._briefState = {
    righe: [],
    pianoRighe: [{ codice: 'JG', collaboratore: 'Ferdinando Peralta', ora_inizio: '14:00:00', ora_fine: '22:00:00' }],
  };
  eq(
    ctx._peJgOrario({ nome: 'FERDINANDO', nomeFull: 'Ferdinando Peralta', oi: '', of: '' }),
    { ini: 840, fin: 1320 },
    'orario del JG preso dalla cella del Piano',
  );
  ctx.window._peJg = { FERDINANDO: 'corso' };
  eq(
    ctx._pcPersone([{ nome: 'FERDINANDO', nomeFull: 'Ferdinando Peralta', turno: 'JG' }], '2026-03-31').length,
    0,
    'JG al corso: non conta',
  );
  ctx.window._peJg = { FERDINANDO: 'S' };
  const pj = ctx._pcPersone([{ nome: 'FERDINANDO', nomeFull: 'Ferdinando Peralta', turno: 'JG' }], '2026-03-31');
  eq(
    pj.map((x) => [x.sett, x.ini, x.fin, x.attese.length]),
    [['S', 840, 1320, 3]],
    'JG in sala 14.00-22.00: persona di sala con le pause della regola delle ore',
  );
  // la cella del Piano corretta dopo vale piu dell orario rimasto nel foglio
  eq(
    ctx._peJgOrario({ nome: 'FERDINANDO', nomeFull: 'Ferdinando Peralta', oi: '10.00', of: '18.00' }),
    { ini: 840, fin: 1320 },
    'orario del JG: vale la cella del Piano',
  );
  // le funzioni delle fasce vere, dai loro file
  const pezzo = (f, da, a) => {
    const t = fs.readFileSync(__dirname + '/../js/' + f, 'utf8');
    return t.slice(t.indexOf('function ' + da + '('), t.indexOf(a, t.indexOf('function ' + da + '(')));
  };
  vm.runInContext(
    pezzo('piano-genera.js', '_pianoFasceRiga', '// "10:00-12:00 + 19:00-03:00"') +
      pezzo('piano-celle.js', '_pianoCampiFasce', 'function _pianoOrarioDaNota(') +
      'function _pianoOra(h){ const m = /^(\\d+):(\\d+)/.exec(h); return m ? +m[1] + m[2] / 60 : null; }',
    ctx,
  );
  // due fasce: valgono la piu lunga e, correggendo l orario, l altra resta
  const due = () => ({
    codice: 'JG',
    collaboratore: 'Ferdinando Peralta',
    ora_inizio: '10:00',
    ora_fine: '03:00',
    fasce: [
      { da: '10:00', a: '12:00' },
      { da: '19:00', a: '03:00' },
    ],
  });
  ctx._briefState = { righe: [], pianoRighe: [due()] };
  const rj = { nome: 'FERDINANDO', nomeFull: 'Ferdinando Peralta', oi: '14.00', of: '22.00' };
  eq(ctx._peJgOrario(rj), { ini: 1140, fin: 180 }, 'JG con due fasce: la piu lunga, anche con il foglio vecchio');
  eq(
    ctx._peJgCampi(due(), '20:00', '03:00').fasce,
    [
      { da: '10:00', a: '12:00' },
      { da: '20:00', a: '03:00' },
    ],
    'orario corretto: la prima fascia resta',
  );
  eq(ctx._peJgCampi(due(), '11:00', '20:00'), null, 'orario sopra l altra fascia: non si scrive');
  rj.oraMano = ctx._peJgFirma(due());
  eq(ctx._peJgOrario(rj), { ini: 840, fin: 1320 }, 'orario solo del foglio finche la cella e quella');
  ctx._briefState.pianoRighe[0].fasce[1].a = '04:00';
  eq(ctx._peJgOrario(rj), { ini: 1140, fin: 240 }, 'cella corretta dopo: torna a valere il Piano');
  // turni prima dell alba con quelli del mattino: mai due pause insieme
  ctx.__settore = 'cleaning';
  ctx._briefPauseCfgObj = {};
  ctx._briefState = null;
  const alba = ctx._peGeneraValet(
    [
      { nome: 'A', turno: 'Q1', oi: '04.45', of: '12.45' },
      { nome: 'B', turno: 'Q2', oi: '05.00', of: '13.00' },
      { nome: 'C', turno: 'Q3', oi: '00.00', of: '06.00' },
      { nome: 'D', turno: 'Q4', oi: '20.00', of: '04.00' },
    ],
    '2026-12-30',
  );
  const quarti = [];
  alba.righe.forEach((x) =>
    x.pause.forEach((q) => {
      const [a, b] = q.split(' - ').map((t) => ctx._peOraMin(t));
      for (let m = a; m !== b; m = (m + 15) % 1440) quarti.push(m);
    }),
  );
  ok(new Set(quarti).size === quarti.length, 'turni dell alba, del mattino e della notte: una pausa alla volta');
  // Valet, Tavoli, Cleaning e gli altri settori: il JG con orario riceve le pause
  ['valet', 'tavoli', 'cleaning', 'nuovo'].forEach((s) => {
    ctx.__settore = s;
    ctx._briefPauseCfgObj = {};
    const r = [{ nome: 'BIANCHI', turno: 'JG', oi: '20.00', of: '04.00' }];
    ctx._briefState = { righe: r, pianoRighe: [] };
    ctx.window._peJg = { BIANCHI: 'L' };
    const f = ctx._peGeneraValet(r, '2026-12-30');
    eq([f.righe[0].orario, f.righe[0].pause.length], ['20.00 - 04.00', 3], s + ': JG con le pause delle 8 ore');
    ctx.window._peJg = { BIANCHI: 'corso' };
    eq(ctx._peGeneraValet(r, '2026-12-30'), null, s + ': JG al corso fuori dal foglio');
  });
  ctx.__settore = 'slots';
  ctx.window._peJg = null;
  ctx._briefState = null;
}

console.log(
  '\n=======================================\n  ' +
    passati +
    ' passati, ' +
    falliti +
    ' falliti\n=======================================',
);
process.exit(falliti ? 1 : 0);

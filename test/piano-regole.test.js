/**
 * Test automatici del motore delle regole del piano (js/piano-regole.js).
 *
 * Come si lancia (senza browser ne' server):
 *   node test/piano-regole.test.js
 *
 * Esce con codice 0 se tutti i test passano, 1 se qualcuno fallisce.
 * Da eseguire dopo OGNI modifica alle regole, prima di pubblicare.
 */
const R = require('../js/piano-regole.js');

let passati = 0;
let falliti = 0;
function ok(cond, nome) {
  if (cond) {
    passati++;
    console.log('  OK  ' + nome);
  } else {
    falliti++;
    console.log('  FAIL ' + nome);
  }
}
function eq(a, b, nome) {
  ok(
    JSON.stringify(a) === JSON.stringify(b),
    nome + '  (atteso ' + JSON.stringify(b) + ', ottenuto ' + JSON.stringify(a) + ')',
  );
}

// --- turni di prova (come nel piano reale) ---
const TURNI = {
  PRESTO: { codice: 'PRESTO', ora_inizio: '06:00', ora_fine: '14:00', oltre23: false, tipo: 'DIURNO', gruppo: 'SALA' },
  POM: { codice: 'POM', ora_inizio: '14:00', ora_fine: '22:00', oltre23: false, tipo: 'DIURNO', gruppo: 'SALA' },
  NOTTE: { codice: 'NOTTE', ora_inizio: '22:00', ora_fine: '06:00', oltre23: true, tipo: 'NOTTURNO', gruppo: 'SALA' },
  REC: { codice: 'REC', ora_inizio: '10:00', ora_fine: '18:00', oltre23: false, tipo: 'DIURNO', gruppo: 'REC' },
};
const turnoDi = (c) => TURNI[c] || null;
const isLavoro = (c) => !!TURNI[c];

console.log('\n== oraNum ==');
eq(R.oraNum('08:30'), 8.5, 'oraNum 08:30');
eq(R.oraNum('00:00'), 0, 'oraNum 00:00');
eq(R.oraNum(''), null, 'oraNum vuoto = null');

console.log('\n== riposoOre ==');
// notte finisce alle 06:00, presto inizia alle 06:00 il giorno dopo -> 0h (in realta' 24h dal giorno prima)
eq(R.riposoOre(TURNI.NOTTE, TURNI.PRESTO), 0, 'notte -> presto = 0h di riposo');
// pom finisce 22:00, presto giorno dopo 06:00 -> 8h
eq(R.riposoOre(TURNI.POM, TURNI.PRESTO), 8, 'pom -> presto = 8h');
// presto finisce 14:00, presto giorno dopo 06:00 -> 16h
eq(R.riposoOre(TURNI.PRESTO, TURNI.PRESTO), 16, 'presto -> presto = 16h');
eq(R.riposoOre(null, TURNI.PRESTO), null, 'riposo con turno mancante = null');

console.log('\n== violazioniCella: riposo ==');
// presto il giorno 11 dopo la notte del 10 -> viola (0h < 11h)
eq(
  R.violazioniCella({
    mappaGiorni: { '2099-11-10': 'NOTTE', '2099-11-11': 'PRESTO' },
    giorno: '2099-11-11',
    minRiposo: 11,
    maxCons: 5,
    turnoDi,
    isLavoro,
  }).length,
  1,
  'presto dopo notte = 1 avviso',
);
// stessa cosa vista dal giorno prima (metto la notte il 10, il presto c'e' gia' l'11)
ok(
  R.violazioniCella({
    mappaGiorni: { '2099-11-10': 'NOTTE', '2099-11-11': 'PRESTO' },
    giorno: '2099-11-10',
    minRiposo: 11,
    maxCons: 5,
    turnoDi,
    isLavoro,
  }).some((a) => /giorno dopo/.test(a)),
  'notte prima del presto = avviso "giorno dopo"',
);
// pom -> presto = 8h < 11h -> viola
ok(
  R.violazioniCella({
    mappaGiorni: { '2099-11-10': 'POM', '2099-11-11': 'PRESTO' },
    giorno: '2099-11-11',
    minRiposo: 11,
    maxCons: 5,
    turnoDi,
    isLavoro,
  }).length === 1,
  'pom -> presto (8h) = viola',
);
// presto -> presto = 16h -> ok
eq(
  R.violazioniCella({
    mappaGiorni: { '2099-11-10': 'PRESTO', '2099-11-11': 'PRESTO' },
    giorno: '2099-11-11',
    minRiposo: 11,
    maxCons: 5,
    turnoDi,
    isLavoro,
  }),
  [],
  'presto -> presto (16h) = nessun avviso',
);

console.log('\n== violazioniCella: consecutivi ==');
// 6 giorni di fila -> viola (max 5)
const sei = {};
for (let d = 10; d <= 15; d++) sei['2099-11-' + d] = 'PRESTO';
ok(
  R.violazioniCella({ mappaGiorni: sei, giorno: '2099-11-15', minRiposo: 11, maxCons: 5, turnoDi, isLavoro }).some(
    (a) => /consecutivi/.test(a),
  ),
  '6 giorni di fila = avviso consecutivi',
);
// 5 giorni -> ok
const cinque = {};
for (let d = 10; d <= 14; d++) cinque['2099-11-' + d] = 'PRESTO';
ok(
  !R.violazioniCella({ mappaGiorni: cinque, giorno: '2099-11-14', minRiposo: 11, maxCons: 5, turnoDi, isLavoro }).some(
    (a) => /consecutivi/.test(a),
  ),
  '5 giorni di fila = nessun avviso consecutivi',
);
// CROSS-MESE: 31/10..04/11 = 5, il 5/11 sarebbe il 6o
const cross = {};
for (const d of ['2099-10-31', '2099-11-01', '2099-11-02', '2099-11-03', '2099-11-04', '2099-11-05'])
  cross[d] = 'PRESTO';
ok(
  R.violazioniCella({ mappaGiorni: cross, giorno: '2099-11-05', minRiposo: 11, maxCons: 5, turnoDi, isLavoro }).some(
    (a) => /consecutivi/.test(a),
  ),
  'consecutivi contati a cavallo tra ottobre e novembre',
);

console.log('\n== violazioniCella: idoneita ==');
eq(
  R.violazioniCella({
    mappaGiorni: { '2099-11-11': 'REC' },
    giorno: '2099-11-11',
    minRiposo: 11,
    maxCons: 5,
    turnoDi,
    isLavoro,
    idoneo: false,
    codiceNuovo: 'REC',
  }).filter((a) => /non risulta formato/.test(a)).length,
  1,
  'non idoneo = avviso formato',
);

console.log('\n== violazioniCella: regole spente ==');
eq(
  R.violazioniCella({
    mappaGiorni: { '2099-11-11': 'NOTTE' },
    giorno: '2099-11-11',
    minRiposo: 0,
    maxCons: 0,
    turnoDi,
    isLavoro,
  }),
  [],
  'regole spente (0/0) = nessun avviso',
);

console.log('\n== violazioniAccompagnamento ==');
const gruppoDi = (c) => (turnoDi(c) ? turnoDi(c).gruppo.toUpperCase() : '');
// Papa accompagnato in REC, da solo in REC -> viola
eq(
  R.violazioniAccompagnamento({
    perNome: { Papa: 'REC' },
    turnoDi,
    gruppoDi,
    isAccompagnato: (n, g) => n === 'Papa' && g === 'REC',
  }),
  [{ nome: 'Papa', gruppo: 'REC' }],
  'accompagnato da solo = violazione',
);
// Papa con un collega in REC -> ok
eq(
  R.violazioniAccompagnamento({
    perNome: { Papa: 'REC', Rossi: 'REC' },
    turnoDi,
    gruppoDi,
    isAccompagnato: (n, g) => n === 'Papa' && g === 'REC',
  }),
  [],
  'accompagnato con un collega = nessuna violazione',
);

console.log('\n== idoneoPerTurno ==');
const ctxBase = {
  settoriDi: () => null, // nessun vincolo di settore
  regoleGruppoDi: () => [],
  campoOk: () => true,
  mappFunzione: () => null,
  regolaVal: () => null,
};
ok(R.idoneoPerTurno({ funzione: 'SA' }, TURNI.PRESTO, ctxBase), 'nessun vincolo = idoneo');
ok(!R.idoneoPerTurno({ solo_diurni: true }, TURNI.NOTTE, ctxBase), 'solo_diurni = non idoneo alla notte');
ok(!R.idoneoPerTurno({ turni_bloccati: 'PRESTO' }, TURNI.PRESTO, ctxBase), 'turno bloccato = non idoneo');
// preferenze 07.10: solo notti e giorni di lavoro (5 venerdi, 6 sabato)
ok(!R.idoneoPerTurno({ solo_notti: true }, TURNI.PRESTO, ctxBase), 'solo_notti = non idoneo al diurno');
ok(R.idoneoPerTurno({ solo_notti: true }, TURNI.NOTTE, ctxBase), 'solo_notti = idoneo alla notte');
ok(R.idoneoPerTurno({ giorni_lavoro: '5,6' }, TURNI.PRESTO, { ...ctxBase, dow: 5 }), 'lavora ven e sab: il venerdi si');
ok(
  !R.idoneoPerTurno({ giorni_lavoro: '5,6' }, TURNI.PRESTO, { ...ctxBase, dow: 2 }),
  'lavora ven e sab: il martedi no',
);
ok(R.idoneoPerTurno({ giorni_lavoro: '5,6' }, TURNI.PRESTO, ctxBase), 'giorno non noto: nessun limite');
ok(R.lavoraNelGiorno({ giorni_lavoro: '' }, 3), 'nessun giorno scelto = tutti i giorni');
ok(R.lavoraNelGiorno({ giorni_lavoro: '5,6,0' }, 0), 'caselle V S D (domenica salvata 0): la domenica si');
ok(R.lavoraNelGiorno({ giorni_lavoro: '5,6,7' }, 0), 'domenica scritta 7: vale anche');
ok(!R.lavoraNelGiorno({ giorni_lavoro: '1,2' }, 0), 'lavora lun e mar: la domenica no');
ok(!R.lavoraNelGiorno({ giorni_lavoro: '5,6,0' }, 4), 'caselle V S D: il giovedi no');
ok(
  !R.idoneoPerTurno({ giorni_lavoro: '4,5,6,0' }, TURNI.PRESTO, { ...ctxBase, dow: 3 }),
  'lavora gio-dom: il mercoledi no',
);
// settore non assegnato senza campo -> non idoneo
ok(
  !R.idoneoPerTurno({ funzione: 'SA' }, TURNI.REC, { ...ctxBase, settoriDi: () => ['SALA'] }),
  'settore REC non assegnato = non idoneo',
);
ok(
  R.idoneoPerTurno({ funzione: 'SA' }, TURNI.REC, { ...ctxBase, settoriDi: () => ['SALA', 'REC'] }),
  'settore REC assegnato = idoneo',
);

console.log('\n== indiceBenessere ==');
const soglie = { domenicheAnno: 12, maxConsecutivi: 5, vacanzeAnno: 20 };
// caso ideale: tutto nella norma
const ideale = R.indiceBenessere(
  {
    domenicheLibere: 12,
    domenicheTot: 52,
    weekendLavorati: 20,
    weekendMediaSettore: 20,
    notti: 30,
    giorniLavorati: 200,
    riposiIsolati: 0,
    serieMax: 5,
    vacanzeGiorni: 20,
  },
  soglie,
);
eq(ideale.punteggio, 100, 'situazione ideale = 100 punti');
// caso pesante: nessuna domenica libera, molti weekend, tante notti, serie lunghe
const pesante = R.indiceBenessere(
  {
    domenicheLibere: 0,
    domenicheTot: 52,
    weekendLavorati: 40,
    weekendMediaSettore: 20,
    notti: 150,
    giorniLavorati: 200,
    riposiIsolati: 10,
    serieMax: 9,
    vacanzeGiorni: 0,
  },
  soglie,
);
eq(pesante.punteggio, 0, 'situazione critica = 0 punti');
ok(ideale.voci.length === 6, 'sei indicatori valutati');
eq(
  ideale.voci.reduce((s, v) => s + v.max, 0),
  100,
  'i pesi sommano a 100',
);
// mezze misure: 6 domeniche su 12 = meta dei punti di quella voce
const meta = R.indiceBenessere(
  {
    domenicheLibere: 6,
    domenicheTot: 52,
    weekendLavorati: 20,
    weekendMediaSettore: 20,
    notti: 30,
    giorniLavorati: 200,
    riposiIsolati: 0,
    serieMax: 5,
    vacanzeGiorni: 20,
  },
  soglie,
);
eq(meta.voci[0].punti, 13, 'sei domeniche su dodici = circa meta punti');
ok(meta.punteggio < ideale.punteggio, 'meno domeniche libere = punteggio piu basso');
// la malattia non deve influire: non e' tra i criteri
ok(!ideale.voci.some((v) => /malatt/i.test(v.nome)), 'le malattie non tolgono punti (non sono una colpa)');

console.log('\n== giorniVacanzaSpettanti ==');
// scala per anzianita' (assunto il 1 gennaio, cosi' gli anni sono pieni)
eq(R.giorniVacanzaSpettanti('2000-01-01', 2001).giorni, 28, 'primo anno = 28 giorni');
eq(R.giorniVacanzaSpettanti('2000-01-01', 2002).giorni, 35, 'dal secondo anniversario = 35 giorni');
eq(R.giorniVacanzaSpettanti('2000-01-01', 2009).giorni, 35, 'nove anni = ancora 35');
// giorni in piu per anzianita: UNA VOLTA SOLA, nell anno dell anniversario
eq(R.giorniVacanzaSpettanti('2000-01-01', 2010).giorni, 36, 'anno dei dieci anni = 36 (+1)');
eq(R.giorniVacanzaSpettanti('2000-01-01', 2011).giorni, 35, 'l anno dopo i dieci anni si torna a 35');
eq(R.giorniVacanzaSpettanti('2000-01-01', 2015).giorni, 37, 'anno dei quindici anni = 37 (+2)');
eq(R.giorniVacanzaSpettanti('2000-01-01', 2016).giorni, 35, 'l anno dopo i quindici anni = 35');
eq(R.giorniVacanzaSpettanti('2000-01-01', 2020).giorni, 38, 'anno dei venti anni = 38 (+3)');
eq(R.giorniVacanzaSpettanti('2000-01-01', 2025).giorni, 39, 'anno dei venticinque anni = 39 (+4)');
eq(R.giorniVacanzaSpettanti('2000-01-01', 2026).giorni, 35, 'dopo i venticinque: 35');
eq(R.giorniVacanzaSpettanti('2000-01-01', 2030).giorni, 40, 'anno dei trenta anni = 40 (+5)');
eq(R.giorniVacanzaSpettanti('2000-01-01', 2031).giorni, 35, 'dopo i trenta: 35');
eq(R.giorniVacanzaSpettanti('2005-03-12', 2025).giorni, 38, 'esempio Giannelli: 20 anni nel 2025 = 38');
eq(R.giorniVacanzaSpettanti('2005-03-12', 2026).giorni, 35, 'esempio Giannelli: nel 2026 di nuovo 35');
eq(R.giorniVacanzaSpettanti('2000-01-01', 2016).bonus, 0, 'a 16 anni nessun giorno in piu');
eq(R.giorniVacanzaSpettanti('2000-01-01', 2026).voci.length, 0, 'nessuna voce di anzianita fuori dagli anni giusti');
eq(R.giorniVacanzaSpettanti('2000-01-01', 2025).voci[0].anni, 25, 'nell anno dei 25 anni la voce e quella dei 25 anni');

// PRO RATA nell'anno in cui si compiono i due anni: assunto 1 maggio 2024,
// nel 2026 compie 2 anni il 1 maggio -> gen-apr a 28/12, mag-dic a 35/12
const pr = R.giorniVacanzaSpettanti('2024-05-01', 2026);
eq(pr.mesiBase1, 4, 'quattro mesi ancora a 28 giorni');
eq(pr.mesiBase2, 8, 'otto mesi gia a 35 giorni');
eq(pr.giorni, 32.67, 'anno del passaggio: 32.67 giorni (9.33 + 23.33)');

// anno di assunzione: contano solo i mesi lavorati
const primo = R.giorniVacanzaSpettanti('2026-07-01', 2026);
eq(primo.mesiBase1, 6, 'assunto a luglio: sei mesi nel primo anno');
eq(primo.giorni, 14, 'assunto a luglio: 14 giorni (mezza annata a 28)');

// il bonus e' pieno nell'anno dell'anniversario, non proporzionato
const b10 = R.giorniVacanzaSpettanti('2016-05-01', 2026);
eq(b10.bonus, 1, 'compie dieci anni a maggio: il giorno in piu vale per intero');
eq(b10.giorni, 36, 'dieci anni compiuti in corso d anno = 36 giorni pieni');

// nessuna data di assunzione = nessun calcolo
// il giorno in piu' spetta DAL GIORNO DOPO l'anniversario
eq(
  R.giorniVacanzaSpettanti('2016-12-31', 2026).bonus,
  0,
  'dieci anni compiuti il 31 dicembre: il giorno in piu vale dall anno dopo',
);
eq(R.giorniVacanzaSpettanti('2016-12-31', 2027).bonus, 1, 'lo stesso caso, l anno seguente vale');
eq(R.giorniVacanzaSpettanti('2016-12-30', 2026).bonus, 1, 'anniversario il 30 dicembre: vale gia quest anno');
eq(
  R.giorniVacanzaSpettanti('2016-01-01', 2026, { mesiCongedo: 0 }).bonus,
  1,
  'dieci anni senza congedi: il giorno in piu spetta',
);
eq(
  R.giorniVacanzaSpettanti('2016-01-01', 2026, { mesiCongedo: 6 }).bonus,
  1,
  'sei mesi di congedo: i dieci anni cadono comunque dentro il 2026 (a luglio)',
);
eq(
  R.giorniVacanzaSpettanti('2016-01-01', 2026, { mesiCongedo: 12 }).bonus,
  0,
  'un anno intero di congedo non pagato: i dieci anni slittano al 2027',
);
eq(
  R.giorniVacanzaSpettanti('2016-01-01', 2027, { mesiCongedo: 12 }).bonus,
  1,
  'lo stesso caso: nel 2027 il giorno in piu spetta',
);
ok(R.giorniVacanzaSpettanti('', 2026) === null, 'senza data di assunzione non si calcola');
// 31/12/2026: uscita durante l anno (RAP 4.1, pro rata temporis) e congedo nel primo anno
const vs = (d, a, c) => R.giorniVacanzaSpettanti(d, a, c).giorni;
eq(vs('2010-03-01', 2027, { fineRapporto: '2027-06-30' }), 17.5, 'esce a fine giugno: meta dei giorni');
eq(vs('2010-03-01', 2028, { fineRapporto: '2027-06-30' }), 0, 'l anno dopo l uscita: niente');
eq(vs('2010-03-01', 2027, { fineRapporto: '2028-06-30' }), 35, 'esce l anno dopo: anno intero');
eq(vs('2017-09-01', 2027, { fineRapporto: '2027-06-30' }), 17.5, 'giubileo dopo l uscita: niente giorni in piu');
eq(vs('2027-01-01', 2027, { giorniCongedo: 180, giorniAnzianita: 0 }), 14.19, 'congedo nel primo anno');
eq(vs('2027-01-01', 2027, { giorniCongedo: 180, giorniAnzianita: 180 }), 14.19, 'lo stesso, tolto una volta sola');

eq(R.giorniVacanzaSpettanti('2027-01-01', 2026).giorni, 0, 'assunto l anno dopo: zero giorni');

console.log('\n== festivita e orari di chiusura ==');
// Pasqua: date verificate sul calendario
eq(R.pasqua(2026), '2026-04-05', 'Pasqua 2026');
eq(R.pasqua(2027), '2027-03-28', 'Pasqua 2027');
eq(R.pasqua(2028), '2028-04-16', 'Pasqua 2028');
// L'elenco 2027 deve coincidere con quello fornito dalla direzione
const f27 = R.festivitaItaliane(2027);
eq(f27.length, 12, 'dodici festivita italiane');
ok(
  f27.some((x) => x.data === '2027-03-29' && /Angelo/.test(x.nome)),
  'Lunedi dell Angelo 2027 = 29 marzo',
);
ok(
  f27.some((x) => x.data === '2027-08-15' && /Ferragosto/.test(x.nome)),
  'Ferragosto 15 agosto',
);
// Chiusure
const FEST = { '2027-01-06': 'Epifania', '2027-12-25': 'Natale' };
// SI CHIUDE TARDI LA NOTTE PRIMA DEL FESTIVO, non la notte del festivo
const vigilia = R.chiusuraDelGiorno('2027-01-05', FEST, {}); // martedi, vigilia dell Epifania
eq(vigilia.ora, 5, 'vigilia infrasettimanale: chiusura alle 5');
eq(vigilia.marcatore, 'CH5', 'e va segnalata nel piano');
ok(/Epifania/.test(vigilia.motivo), 'il motivo dice di quale festa e la vigilia');
const ilFestivo = R.chiusuraDelGiorno('2027-01-06', FEST, {}); // il giorno di festa in se
eq(ilFestivo.ora, 4, 'il giorno di festa chiude all orario normale: la sera dopo si lavora');
eq(ilFestivo.marcatore, '', 'nessun marcatore sul festivo stesso');
const vigiliaVen = R.chiusuraDelGiorno('2027-12-24', FEST, {}); // 24 dicembre 2027 e venerdi
eq(vigiliaVen.ora, 5, 'vigilia di venerdi: sempre alle 5');
eq(vigiliaVen.marcatore, '', 'ma nessun marcatore: il venerdi chiude gia alle 5');
const feriale = R.chiusuraDelGiorno('2027-01-07', FEST, {}); // giovedi qualunque
eq(feriale.ora, 4, 'giorno feriale normale: chiusura alle 4');
eq(feriale.marcatore, '', 'nessun marcatore');
const ven = R.chiusuraDelGiorno('2027-01-08', FEST, {}); // venerdi
eq(ven.ora, 5, 'venerdi: chiusura alle 5 anche senza festivita');
const fine = R.chiusuraDelGiorno('2026-12-31', {}, {});
eq(fine.ora, 7, '31 dicembre: chiusura alle 7');
eq(fine.marcatore, 'CH7', 'e si segnala sempre');
// tutto configurabile: se un giorno si decidesse di chiudere alle 6
const alt = R.chiusuraDelGiorno('2027-01-05', FEST, { oraTardi: 6 });
eq(alt.marcatore, 'CH6', 'orario di chiusura configurabile');

console.log('\n== arrotondamento vacanze al giorno pieno ==');
// assunzione 01/05/2024: nel 2026 il pro-rata esatto e' 32.67
const arr = { arrotondaDa: 0.35 };
eq(R.giorniVacanzaSpettanti('2024-05-01', 2026, arr).giorni, 33, '32.67 arrotonda a 33');
eq(R.giorniVacanzaSpettanti('2024-05-01', 2026, arr).giorniEsatti, 32.67, 'il valore esatto resta disponibile');
// assunzione 01/03/2026: 10 mesi a 28/12 = 23.33 -> resta 23 (sotto la soglia)
eq(R.giorniVacanzaSpettanti('2026-03-01', 2026, arr).giorni, 23, '23.33 resta 23');
// assunzione 01/08/2024: 7 mesi a 28/12 + 5 a 35/12 = 30.92 -> 31
eq(R.giorniVacanzaSpettanti('2024-08-01', 2026, arr).giorni, 31, '30.92 arrotonda a 31');
// senza soglia: nessun arrotondamento
eq(R.giorniVacanzaSpettanti('2024-05-01', 2026, {}).giorni, 32.67, 'senza regola resta il valore esatto');
// soglia diversa (0.33): anche i .33 salgono
eq(
  R.giorniVacanzaSpettanti('2026-03-01', 2026, { arrotondaDa: 0.33 }).giorni,
  24,
  'con soglia 0.33 il 23.33 sale a 24',
);
// i valori interi non cambiano mai
eq(R.giorniVacanzaSpettanti('2000-01-01', 2010, arr).giorni, 36, 'i valori interi restano interi');

console.log('\n== giorni chiusi (blocco del piano passato) ==');
const ORA = (x) => new Date(x);
// ieri e' bloccato solo da mezzogiorno di oggi in poi
eq(R.giornoBloccato('2026-09-07', ORA('2026-09-08T11:59:00'), {}), false, 'ieri, alle 11:59: ancora aperto');
eq(R.giornoBloccato('2026-09-07', ORA('2026-09-08T12:00:00'), {}), true, 'ieri, a mezzogiorno: chiuso');
eq(R.giornoBloccato('2026-09-08', ORA('2026-09-08T23:00:00'), {}), false, 'oggi non si blocca mai');
eq(R.giornoBloccato('2026-09-09', ORA('2026-09-08T12:00:00'), {}), false, 'il futuro non si blocca');
eq(R.giornoBloccato('2026-06-15', ORA('2026-09-08T09:00:00'), {}), true, 'giugno: chiuso da un pezzo');
eq(R.giornoBloccato('2026-09-07', ORA('2026-09-08T13:00:00'), { attivo: false }), false, 'blocco spento dalla regola');
eq(
  R.giornoBloccato('2026-09-07', ORA('2026-09-08T13:30:00'), { oraLimite: 14 }),
  false,
  'ora limite configurabile: alle 14 non ancora',
);
eq(R.giornoBloccato('2026-09-07', ORA('2026-09-08T14:00:00'), { oraLimite: 14 }), true, 'alle 14 in punto: chiuso');

console.log('\n== mese chiuso (saldo dei mesi passati) ==');
const OR = (x) => new Date(x);
eq(R.meseBloccato('2026-09', OR('2026-09-30T23:00:00'), {}), false, 'settembre il 30 settembre: ancora aperto');
eq(R.meseBloccato('2026-09', OR('2026-10-01T11:00:00'), {}), false, 'il 1 ottobre alle 11: ancora aperto (respiro)');
eq(R.meseBloccato('2026-09', OR('2026-10-01T12:00:00'), {}), true, 'il 1 ottobre a mezzogiorno: settembre chiuso');
eq(R.meseBloccato('2026-10', OR('2026-10-15T12:00:00'), {}), false, 'il mese in corso non si chiude mai');
eq(R.meseBloccato('2026-02', OR('2026-10-01T09:00:00'), {}), true, 'febbraio: chiuso da un pezzo');
eq(R.meseBloccato('2026-09', OR('2026-10-05T12:00:00'), { attivo: false }), false, 'blocco spento dalla regola');

console.log('\n== congedi non pagati (RAP 5.14) ==');
eq(R.giorniVacanzaSpettanti('2000-01-01', 2009, { giorniCongedo: 0 }).giorni, 35, 'senza congedo = 35');
eq(
  R.giorniVacanzaSpettanti('2000-01-01', 2009, { giorniCongedo: 73 }).giorni,
  28,
  '73 giorni di congedo (1/5 anno) = 35 x 292/365 = 28',
);
eq(R.giorniVacanzaSpettanti('2000-01-01', 2010, { giorniAnzianita: 0 }).giorni, 36, 'dieci anni senza congedo = 36');
eq(
  R.giorniVacanzaSpettanti('2000-06-01', 2010, { giorniAnzianita: 250 }).giorni,
  35,
  '250 giorni di congedo lungo: i 10 anni slittano al 2011, nel 2010 niente giorno in piu',
);
eq(R.giorniVacanzaSpettanti('2000-06-01', 2010, {}).giorni, 36, 'stesso caso senza congedo = 36');

console.log('\n== regole chi fa cosa (turni_solo_funzioni, funzione_turni_giorni) ==');
const RG = [
  { tipo_regola: 'turni_solo_funzioni', valore: 'L1,9:BO,SUP' },
  { tipo_regola: 'funzione_turni_giorni', valore: 'SUP:Z*,L1,9:0,1,2,3' },
  { tipo_regola: 'funzione_turni_giorni', valore: 'SUP:Z*,S*,L1,9:4,5' },
];
const tL1 = { codice: 'L1', gruppo: 'BO' };
const tC0 = { codice: 'C0', gruppo: 'SALA' };
const tZ8 = { codice: 'Z8', gruppo: 'SALA' };
const tS1 = { codice: 'S1', gruppo: 'SALA' };
eq(R.violazioneFunzioneTurno({ funzione: 'HOST' }, tL1, 2, RG) !== null, true, 'HOST su L1 = riservato');
eq(R.violazioneFunzioneTurno({ funzione: 'BO' }, tL1, 2, RG), null, 'BO su L1 ok');
eq(R.violazioneFunzioneTurno({ funzione: 'HOST', _settori: ['BO'] }, tL1, 2, RG), null, 'HOST con settore BO su L1 ok');
// TURNI PER LIVELLO di Formazione (livello_turni)
const RL = [
  { tipo_regola: 'livello_turni', valore: '10,10C:L2' },
  { tipo_regola: 'livello_turni', valore: '1:L1-L1' },
];
const t10 = { codice: '10', tipo: 'NOTTURNO', gruppo: 'TAVOLI' };
const t1 = { codice: '1', tipo: 'DIURNO', gruppo: 'TAVOLI' };
eq(R.violazioneFunzioneTurno({ _livello: 1 }, t10, 2, RL) !== null, true, 'livello L1 su turno da L2 = escluso');
eq(R.violazioneFunzioneTurno({ _livello: 2 }, t10, 2, RL), null, 'livello L2 su turno da L2 ok');
eq(R.violazioneFunzioneTurno({ _livello: 3 }, t10, 2, RL), null, 'livello L3 su turno da L2 ok');
eq(
  R.violazioneFunzioneTurno({ _livello: 2 }, t1, 2, RL) !== null,
  true,
  'livello L2 su turno solo L1 = escluso (massimo)',
);
eq(R.violazioneFunzioneTurno({ _livello: 1, turni_consentiti: '10' }, t10, 2, RL), null, 'eccezione Turni consentiti');
eq(R.violazioneFunzioneTurno({ _livello: null }, t10, 2, RL), null, 'settore senza livelli: regola non applicata');
eq(R.violazioneFunzioneTurno({ _livello: 0 }, t10, 2, RL) !== null, true, 'nessun livello su turno da L2 = escluso');
eq(R.violazioneFunzioneTurno({ funzione: 'SUP' }, tC0, 2, RG) !== null, true, 'SUP con C0 martedi = vietato');
eq(R.violazioneFunzioneTurno({ funzione: 'SUP' }, tZ8, 2, RG), null, 'SUP con Z8 martedi ok');
eq(R.violazioneFunzioneTurno({ funzione: 'SUP' }, tS1, 5, RG), null, 'SUP con S1 venerdi ok');
eq(R.violazioneFunzioneTurno({ funzione: 'SUP' }, tS1, 2, RG) !== null, true, 'SUP con S1 martedi = vietato');
eq(
  R.violazioneFunzioneTurno({ funzione: 'SUP' }, tC0, 0, RG),
  null,
  'SUP con C0 domenica: nessuna regola sulla domenica',
);
eq(
  R.violazioneFunzioneTurno({ funzione: 'SUP' }, tC0, null, RG),
  null,
  'senza giorno le regole a giorni non si applicano',
);
eq(R.violazioneFunzioneTurno({ funzione: 'HOST' }, tC0, 2, RG), null, 'HOST con C0 ok');

console.log('\n== funzioni che fanno tutto (a mano) ==');
const ctxFT = {
  settoriDi: () => ['SALA'],
  regoleGruppoDi: () => [{ tipo_regola: 'richiede_funzione', valore: 'BO' }],
  campoOk: () => false,
  mappFunzione: () => null,
  regolaVal: () => null,
  regoleTurnoFunzione: () => [{ tipo_regola: 'turni_solo_funzioni', valore: 'L1,9:BO' }],
  fannoTutto: (fz) => fz === 'SUP' || fz === 'RESP',
};
eq(
  R.idoneoPerTurno({ funzione: 'HOST' }, { codice: 'L1', gruppo: 'BO' }, ctxFT),
  false,
  'HOST non idoneo a L1 (riservato a BO)',
);
eq(
  R.idoneoPerTurno({ funzione: 'SUP' }, { codice: 'L1', gruppo: 'BO' }, ctxFT),
  true,
  'SUP fa tutto: idoneo a L1 a mano',
);
eq(
  R.idoneoPerTurno({ funzione: 'SUP', solo_diurni: true }, { codice: 'Z8', gruppo: 'SALA', tipo: 'NOTTURNO' }, ctxFT),
  false,
  'ma la preferenza personale solo diurni resta',
);

console.log('\n== storia dei gruppi (proposte come la bozza) ==');
const ctxSt = (storia, mapp) =>
  Object.assign({}, ctxBase, {
    settoriDi: () => null,
    storiaDi: () => (storia ? new Set(storia) : null),
    mappFunzione: () => mapp || null,
  });
const CASSA = { codice: 'C23', gruppo: 'CASSA', tipo: 'DIURNO' };
eq(
  R.idoneoPerTurno({ funzione: 'HOST' }, CASSA, ctxSt(['SALA'])),
  false,
  'senza settori: gruppo mai fatto = non idoneo',
);
eq(R.idoneoPerTurno({ funzione: 'HOST' }, CASSA, ctxSt(['SALA', 'CASSA'])), true, 'gruppo gia fatto = idoneo');
eq(R.idoneoPerTurno({ funzione: 'HOST' }, CASSA, ctxSt(null)), true, 'storia non letta = regola di prima');
eq(
  R.idoneoPerTurno({ funzione: 'BO' }, CASSA, ctxSt([], [{ tipo: 'PRINCIPALE', turno_codice: 'C23' }])),
  true,
  'mappatura con turni principali decide da sola (come la bozza)',
);
eq(
  R.idoneoPerTurno({ funzione: 'HOST' }, CASSA, Object.assign(ctxSt([]), { settoriDi: () => ['CASSA'] })),
  true,
  'con i settori la storia non conta',
);

// TURNI RISERVATI A COLLABORATORI SCELTI (turni_solo_collaboratori, 08/10/2026)
const RC = [{ tipo_regola: 'turni_solo_collaboratori', valore: 'AX,Z*:ROSSI MARIO;BIANCHI ANNA' }];
const tAX = { codice: 'AX', gruppo: 'SALA' };
const tZ0 = { codice: 'Z0', gruppo: 'SUP' };
eq(R.violazioneFunzioneTurno({ nome: 'Rossi Mario' }, tAX, 2, RC), null, 'AX a un collaboratore scelto: ok');
eq(R.violazioneFunzioneTurno({ nome: 'bianchi anna' }, tAX, 2, RC), null, 'nome senza maiuscole: ok');
eq(R.violazioneFunzioneTurno({ nome: 'Verdi Luca' }, tAX, 2, RC) !== null, true, 'AX a un altro = riservato');
eq(R.violazioneFunzioneTurno({ nome: 'Verdi Luca' }, tZ0, 2, RC) !== null, true, 'modello Z* vale per Z0');
eq(R.violazioneFunzioneTurno({ nome: 'Verdi Luca' }, tS1, 2, RC), null, 'turno non nella regola: libero');
eq(
  R.idoneoPerTurno(
    { nome: 'Verdi Luca', funzione: 'BO' },
    tAX,
    Object.assign(ctxSt([]), { settoriDi: () => ['SALA'], regoleTurnoFunzione: () => RC }),
  ),
  false,
  'idoneita: AX non idoneo a chi non e scelto',
);
eq(
  R.idoneoPerTurno(
    { nome: 'Rossi Mario', funzione: 'BO' },
    tAX,
    Object.assign(ctxSt([]), { settoriDi: () => ['SALA'], regoleTurnoFunzione: () => RC }),
  ),
  true,
  'idoneita: AX idoneo a chi e scelto',
);

// scelto per nome: idoneo anche se la funzione da sola non lo permetterebbe (SUP che fa accoglienza)
const RC2 = RC.concat([{ tipo_regola: 'funzione_turni_giorni', valore: 'SUP:Z*,L1,9:0,1,2,3' }]);
const tS31 = { codice: 'S31', gruppo: 'ACCOGLIENZA' };
const RC3 = RC2.concat([{ tipo_regola: 'turni_solo_collaboratori', valore: 'S31:SAVIO MATTIA' }]);
eq(
  R.violazioneFunzioneTurno({ nome: 'Savio Mattia', funzione: 'SUP' }, tS31, 2, RC3),
  null,
  'SUP scelto per S31 il martedi: ok',
);
eq(
  R.violazioneFunzioneTurno({ nome: 'Altro Sup', funzione: 'SUP' }, tS1, 2, RC3) !== null,
  true,
  'altro SUP il martedi su S1: regola funzione vale',
);
eq(
  R.idoneoPerTurno(
    { nome: 'Savio Mattia', funzione: 'SUP' },
    tS31,
    Object.assign(ctxSt([]), {
      settoriDi: () => [],
      mappFunzione: () => [{ tipo: 'PRINCIPALE', turno_codice: 'Z0' }],
      regoleTurnoFunzione: () => RC3,
    }),
  ),
  true,
  'scelto per nome: idoneo anche fuori dalla mappatura della funzione',
);
eq(
  R.idoneoPerTurno(
    { nome: 'Savio Mattia', funzione: 'SUP', turni_bloccati: 'S31' },
    tS31,
    Object.assign(ctxSt([]), { settoriDi: () => [], regoleTurnoFunzione: () => RC3 }),
  ),
  false,
  'scelto per nome ma turno bloccato nelle preferenze: resta bloccato',
);

console.log('\n== idoneita: motore unico (10.10) ==');
{
  const tZ = { codice: 'Z0', gruppo: 'SUP', tipo: 'DIURNO' };
  const tS = { codice: 'S5', gruppo: 'SALA', tipo: 'NOTTURNO' };
  const tR = { codice: 'R22', gruppo: 'REC', tipo: 'DIURNO' };
  const mapp = {
    SUP: [
      { turno_codice: 'Z0', tipo: 'PRINCIPALE' },
      { turno_codice: 'S5', tipo: 'AMMESSO' },
    ],
  };
  const ctx = (extra) =>
    Object.assign(
      {
        settoriDi: (i) => i.settori || null,
        regoleGruppoDi: () => [],
        campoOk: () => true,
        mappFunzione: (fz) => mapp[String(fz || '').toUpperCase()] || null,
        regoleTurnoFunzione: () => [],
        fannoTutto: (fz) => fz === 'SUP',
        accompagnamentoDi: (i) => (i.affiancato ? [i.affiancato] : []),
      },
      extra || {},
    );
  const sup = { nome: 'S', funzione: 'SUP', settori: ['SUP', 'SALA'] };
  eq(R.idoneita(sup, tZ, ctx()).passo, 'mapp_principale', 'SUP su Z0: turno principale');
  eq(R.idoneita(sup, tS, ctx()).esito, 'serve', 'SUP su S5: ammesso = solo se serve');
  eq(R.idoneita(sup, tR, ctx()).passo, 'mapp_fuori', 'SUP su R22: fuori dai suoi turni (bozza)');
  eq(R.idoneita(sup, tR, ctx({ modo: 'mano' })).passo, 'fa_tutto', 'SUP su R22 a mano: fa tutto');
  const host = { nome: 'H', funzione: 'HOST', settori: ['SALA'], turni_bloccati: 'S5' };
  eq(R.idoneita(host, tS, ctx()).passo, 'bloccato', 'turno bloccato: la bozza non lo da');
  eq(R.idoneita(host, tS, ctx({ modo: 'mano' })).ok, true, 'turno bloccato: a mano nessun avviso');
  eq(R.idoneita(host, tR, ctx()).passo, 'area', 'area non abilitata');
  eq(
    R.idoneita(Object.assign({}, host, { affiancato: 'REC' }), tR, ctx()).passo,
    'area_affiancamento',
    'affiancato in REC: puo fare il turno (mai da solo)',
  );
  eq(R.idoneita({ turni_solo_a_mano: true }, tS, ctx()).passo, 'solo_a_mano', 'solo a mano: mai dalla bozza');
  const senza = { nome: 'N', funzione: 'CR' };
  eq(R.idoneita(senza, tR, ctx({ storiaDi: () => null })).ok, true, 'storia non letta: l area non ferma');
  eq(
    R.idoneita(senza, tR, ctx({ storiaDi: () => new Set(), storiaSconosciutaPassa: false })).passo,
    'area',
    'storia letta e vuota: non ci ha mai lavorato',
  );
  eq(R.idoneita(senza, tR, ctx({ storiaDi: () => new Set(['REC']) })).passo, 'area_storia', 'storia: ha gia fatto REC');
  eq(
    R.idoneita(sup, tS, ctx({ coperturaDi: () => ({ gruppi: 'REC' }) })).passo,
    'copertura_area',
    'chi copre da un altro settore solo nell area della copertura',
  );
  eq(
    R.idoneita(
      { funzione: 'SUP' },
      { codice: 'X1', gruppo: 'ACCOGLIENZA', tipo: 'DIURNO' },
      ctx({
        mappFunzione: () => null,
        regoleGruppoDi: () => [{ id: 7, tipo_regola: 'richiede_campo', valore: 'accoglienza>0' }],
        campoOk: () => true,
        settoriDi: () => [],
      }),
    ).passo,
    'area_campo',
    'requisito sulla scheda soddisfatto = lasciapassare per l area',
  );
  eq(R.idoneita(host, tS, ctx({ dow: 1 })).passo === 'bloccato', true, 'il giorno non cambia un blocco');
  eq(
    R.idoneita(Object.assign({}, host, { turni_bloccati: '', giorni_lavoro: '5,6' }), tS, ctx({ dow: 1 })).passo,
    'giorno',
    'giorni di lavoro: lunedi no',
  );
}

console.log('\n== preferenze esplicite prima delle regole generiche (23/10/2026) ==');
{
  const tL1 = { codice: 'L1', gruppo: 'BO', tipo: 'PRESTO' };
  const regole = [{ id: 9, tipo_regola: 'turni_solo_funzioni', valore: 'L1,9:BO,SUP,RESP' }];
  const ctx = (extra) =>
    Object.assign(
      {
        settoriDi: (i) => i.settori || null,
        regoleGruppoDi: () => [],
        campoOk: () => true,
        mappFunzione: () => null,
        regoleTurnoFunzione: () => regole,
        accompagnamentoDi: (i) => (i.affiancato ? [i.affiancato] : []),
        turniPreferiti: () => ['L1'],
      },
      extra || {},
    );
  const host = { nome: 'Prova Host', funzione: 'HOST', settori: ['SALA', 'REC'], affiancato: 'BO', prefers_l1: true };
  eq(
    R.idoneita(Object.assign({}, host, { prefers_l1: false }), tL1, ctx()).passo,
    'funzione_turno',
    'senza Preferisce: L1 solo BO, SUP, RESP',
  );
  const r = R.idoneita(host, tL1, ctx());
  eq(
    r.ok && r.affiancato && r.personale,
    true,
    'Preferisce L1: ammessa (affiancata in BO), prima della regola della funzione',
  );
  eq(
    R.idoneita(Object.assign({}, host, { affiancato: '' }), tL1, ctx()).passo,
    'area',
    'Preferisce L1 senza BO: la competenza resta',
  );
  eq(
    R.idoneita(Object.assign({}, host, { turni_bloccati: 'L1' }), tL1, ctx()).passo,
    'bloccato',
    'turno bloccato: resta',
  );
  eq(
    R.idoneita(Object.assign({}, host, { turni_solo_a_mano: true }), tL1, ctx()).passo,
    'solo_a_mano',
    'turni solo a mano: resta',
  );
  eq(
    R.idoneita(host, tL1, ctx({ turniPreferiti: () => [] })).passo,
    'funzione_turno',
    'L1 non e il turno preferito del settore: la regola resta',
  );
  // turni per funzione (mappatura): il turno consentito o preferito passa, l area no
  const mapp = { HOST: [{ turno_codice: 'S5', tipo: 'PRINCIPALE' }] };
  eq(
    R.idoneita(
      Object.assign({}, host, { prefers_l1: false }),
      tL1,
      ctx({ mappFunzione: (f) => mapp[f], regoleTurnoFunzione: () => [] }),
    ).passo,
    'mapp_fuori',
    'mappatura HOST: L1 fuori',
  );
  eq(
    R.idoneita(
      Object.assign({}, host, { prefers_l1: false, turni_consentiti: 'L1' }),
      tL1,
      ctx({ mappFunzione: (f) => mapp[f], regoleTurnoFunzione: () => [] }),
    ).ok,
    true,
    'L1 fra i Turni consentiti: la mappatura non lo ferma',
  );
  // per giorno (funzione_turni_giorni)
  const perGiorno = [{ id: 10, tipo_regola: 'funzione_turni_giorni', valore: 'HOST:S*:0,1,2,3' }];
  eq(
    R.idoneita(
      Object.assign({}, host, { prefers_l1: false }),
      tL1,
      ctx({ dow: 1, regoleTurnoFunzione: () => perGiorno }),
    ).passo,
    'funzione_turno',
    'HOST il lunedi solo S*',
  );
  eq(
    R.idoneita(host, tL1, ctx({ dow: 1, regoleTurnoFunzione: () => perGiorno })).ok,
    true,
    'Preferisce L1: anche il lunedi',
  );
  eq(
    [...R.turniPersonali({ turni_consentiti: '10, 9', prefers_l1: true }, ['L1'])].join(),
    '10,9,L1',
    'turni personali',
  );
}

console.log('\n== turni consentiti: solo se serve e senza formazione (23/10/2026) ==');
{
  const tL1 = { codice: 'L1', gruppo: 'BO', tipo: 'PRESTO' };
  const regole = [{ id: 9, tipo_regola: 'turni_solo_funzioni', valore: 'L1,9:BO,SUP,RESP' }];
  const ctx = {
    settoriDi: (i) => i.settori || null,
    regoleGruppoDi: (g) => (g === 'BO' ? [{ id: 1, tipo_regola: 'richiede_funzione', valore: 'BO,SUP' }] : []),
    campoOk: () => true,
    mappFunzione: () => null,
    regoleTurnoFunzione: () => regole,
    accompagnamentoDi: () => [],
    turniPreferiti: () => ['L1'],
  };
  const v = R.turniConsentitiVoci({ turni_consentiti: 'L1?!, 10 ,10?' });
  eq(
    JSON.stringify(v),
    JSON.stringify([
      { sigla: 'L1', seServe: true, senzaArea: true, solo: false, base: true },
      { sigla: '10', seServe: true, senzaArea: false, solo: false, base: true },
    ]),
    'lettura dei segni',
  );
  eq(R.turniConsentitiScrivi(v), 'L1?!,10?', 'scrittura');
  const host = { nome: 'Prova', funzione: 'HOST', settori: ['SALA', 'REC'], solo_diurni: true };
  eq(
    R.idoneita(Object.assign({}, host, { turni_consentiti: 'L1?' }), tL1, ctx).passo,
    'area_funzioni',
    'solo se serve senza BO: la competenza resta',
  );
  const r = R.idoneita(Object.assign({}, host, { turni_consentiti: 'L1?!' }), tL1, ctx);
  eq(
    r.ok && r.seServe && r.senzaArea && r.passo === 'area_eccezione',
    true,
    'solo se serve, anche senza formazione BO: ammessa, solo se serve',
  );
  eq(
    R.idoneita(Object.assign({}, host, { turni_consentiti: 'L1!' }), { codice: '9', gruppo: 'BO', tipo: 'PRESTO' }, ctx)
      .ok,
    false,
    'eccezione solo per quel turno: 9 no',
  );
  eq(
    R.idoneita(Object.assign({}, host, { turni_consentiti: 'L1?!' }), Object.assign({}, tL1, { tipo: 'NOTTURNO' }), ctx)
      .passo,
    'solo_diurni',
    'solo diurni resta',
  );
}

console.log('== domeniche libere dell anno: una regola per Valida e bozza ==');
{
  const conto = { prima: 8, attese: 10 }; // ne servono 2 in questo mese
  const a = R.domenicheLibereMese(['libera', 'lavoro', 'libera', 'esclusa'], conto);
  eq(a.libere, 2, 'due libere valide');
  eq(a.violata, false, '8 + 2 = 10 attese: rispettata');
  const b = R.domenicheLibereMese(['libera', 'lavoro', 'non_valida', 'lavoro'], conto);
  eq(b.violata, true, 'una sola libera valida (l altra ha il sabato oltre le 23): violata');
  const c = R.domenicheLibereMese(['libera', 'aperta', 'lavoro'], conto);
  eq([c.violata, c.raggiungibile, c.possibili], [true, true, 2], 'una aperta: oggi violata, ma ancora raggiungibile');
  eq(R.domenicheLibereMese(['lavoro', 'lavoro'], null).violata, true, 'senza conto annuale: almeno una nel mese');
  eq(R.domenicheLibereMese(['lavoro', 'libera'], null).violata, false, 'senza conto annuale: una basta');
  eq(R.domenicheLibereMese([], conto).violata, false, 'mese senza domeniche: niente da segnalare');
  eq(R.domenicheLibereMese(['lavoro'], { prima: 12, attese: 10 }).violata, false, 'chi e avanti puo lavorare');
  // bozza: il turno si mette se si arriva ancora alle domeniche dovute
  eq(
    R.domenicaTurnoAmmesso(['aperta', 'aperta', 'aperta'], ['lavoro', 'aperta', 'aperta'], conto),
    true,
    'restano 2 domeniche aperte su 2 dovute: si puo lavorare',
  );
  eq(
    R.domenicaTurnoAmmesso(['lavoro', 'aperta', 'aperta'], ['lavoro', 'lavoro', 'aperta'], conto),
    false,
    'resterebbe 1 domenica su 2 dovute: no',
  );
  eq(
    R.domenicaTurnoAmmesso(['lavoro', 'aperta', 'aperta'], ['lavoro', 'non_valida', 'aperta'], conto),
    false,
    'un sabato oltre le 23 prima di una domenica che serve: no',
  );
  eq(
    R.domenicaTurnoAmmesso(['aperta', 'aperta'], ['lavoro', 'aperta'], { prima: 0, attese: 5 }),
    true,
    'gia indietro senza rimedio (predefinito): puo lavorare, Valida lo segnala comunque',
  );
  eq(
    R.domenicaTurnoAmmesso(['aperta', 'aperta'], ['lavoro', 'aperta'], { prima: 0, attese: 5 }, true),
    false,
    'gia indietro senza rimedio, rigido: non perde altre domeniche libere',
  );
  eq(
    R.domenicaTurnoAmmesso(
      ['lavoro', 'esclusa', 'aperta'],
      ['lavoro', 'esclusa', 'aperta'],
      { prima: 0, attese: 5 },
      true,
    ),
    true,
    'rigido: un turno che non toglie domeniche si puo mettere',
  );
}

console.log('\n== blocchi compatti (blocchiSpezzati, v453) ==');
{
  const B = (txt, par) =>
    R.blocchiSpezzati(txt.split(''), Object.assign({ minimo: 2, riposoSingolo: true, maxCons: 5 }, par || {}));
  const tipi = (v) => v.map((x) => x.tipo + '@' + x.i);
  eq(tipi(B('RRLLLLRRLLLLLRR')), [], 'blocchi di 4 e 5 con riposi a coppie: nessun buco');
  eq(tipi(B('RRLRRLLLL')), ['lavoro_isolato@2'], 'un giorno di lavoro fra due liberi: lavoro isolato');
  eq(tipi(B('RLLLRLRR')), ['riposo_singolo@4', 'lavoro_isolato@5'], '3-1-1: libero solo e giorno isolato');
  eq(tipi(B('RLLRLLR')), ['riposo_singolo@3'], '2-1-2: libero solo fra due blocchi corti');
  eq(tipi(B('RLRLLLR')), ['lavoro_isolato@1', 'riposo_singolo@2'], '1-1-3');
  eq(tipi(B('RLLLRLLLR')), [], '3-1-3 supera i giorni di fila (5): il libero solo serve');
  eq(tipi(B('RLLRLLR', { riposoSingolo: false })), [], 'riposi a coppie spento');
  eq(tipi(B('RRLRR', { minimo: 0 })), [], 'blocco minimo 0: il giorno isolato non conta');
  eq(tipi(B('RLLRRR', { minimo: 3 })), ['lavoro_isolato@1'], 'blocco minimo 3: anche due giorni soli');
  eq(tipi(B('XLRLLR')), [], 'accanto a una vacanza (X) non si giudica');
  eq(tipi(B('LRL')), [], 'al bordo dei giorni letti non si giudica');
  eq(tipi(B('RRLRRRLRR', { da: 5, a: 8 })), ['lavoro_isolato@6'], 'solo i giorni del mese (da-a)');
  eq(B('RLLRLLR')[0].prima + '-' + B('RLLRLLR')[0].dopo, '2-2', 'riposo singolo: lunghezze dei due blocchi');
}

console.log('\n== modello 4+2 / 5+2 (blocchiSpezzati, 15/10/2026) ==');
{
  const M = { minimo: 3, riposoSingolo: true, maxCons: 5, preferito: 4, massimo: 5, riposoMin: 2 };
  const B = (txt, par) => R.blocchiSpezzati(txt.split(''), Object.assign({}, M, par || {}));
  const tipi = (v) => v.map((x) => x.tipo + '@' + x.i);
  eq(tipi(B('RRLLLLRRLLLLRR')), [], '4+2 4+2: nessun buco');
  eq(tipi(B('RRLLLLLRRLLLLRR')), [], '5+2: accettato, nessun buco');
  eq(tipi(B('RRLLLLLRRLLLLRR', { conPreferito: true })), ['fuori_preferito@2'], '5 invece di 4: fuori preferito');
  eq(tipi(B('RRLLLLRLLLLRR')), ['riposo_singolo@6'], '4-1-4: il libero solo e un buco');
  eq(tipi(B('RRLLLLRLLLLRR', { riposoMin: 0 })), [], 'riposo preferito 0: 4-1-4 come prima');
  eq(tipi(B('RRLLLRLRR')), ['riposo_singolo@5', 'lavoro_isolato@6'], '3-1-1: due buchi');
  eq(tipi(B('RRLLRRLLLLRR')), ['lavoro_isolato@2'], 'minimo 3: due giorni soli sono un buco');
  eq(tipi(B('RRLRLRLRR')).length, 5, 'alternanza 1-1-1-1-1: ogni giorno e un buco');
  eq(tipi(B('RRLLLLLLRR', { maxCons: 6, massimo: 5 })), ['blocco_lungo@2'], 'oltre il massimo accettato');
}

console.log('\n== sabato oltre le 23 per chi e indietro con le domeniche (15/10/2026) ==');
{
  const conto = { prima: 6, attese: 9, arretrato: 2, diritto: 12, restanti: 4 };
  const opz = { evita: true, copertura: true };
  // indietro: arretrato dei mesi passati, oppure il mese non arriva alla quota
  eq(R.domenicheIndietro(['libera', 'aperta'], conto), true, 'arretrato: indietro');
  eq(R.domenicheIndietro(['aperta', 'aperta'], { prima: 6, attese: 7, arretrato: 0 }), false, 'in linea: non indietro');
  eq(R.domenicheIndietro(['lavoro', 'aperta'], { prima: 6, attese: 8, arretrato: 0 }), true, 'mese sotto la quota');
  eq(R.domenicheIndietro(['lavoro'], null), false, 'senza conto annuale: mai indietro');
  // sabato tardi: non conta come libera (come non_valida)
  eq(R.domenicheLibereMese(['libera', 'sabato_tardi'], null).libere, 1, 'sabato_tardi non e libera');
  // avviso e legge: manca solo per il sabato tardi e l anno si recupera -> avviso, non legge
  let v = R.domenicheVerdetto(['libera', 'libera', 'sabato_tardi', 'lavoro'], conto, opz);
  eq([v.violata, v.legge, v.avvisi, v.recuperabile], [true, false, [2], true], 'copertura: avviso, non legge');
  // a fine anno non ci si arriva piu: resta la legge
  v = R.domenicheVerdetto(
    ['libera', 'libera', 'sabato_tardi', 'lavoro'],
    Object.assign({}, conto, { restanti: 1 }),
    opz,
  );
  eq([v.legge, v.avvisi], [true, [2]], 'anno non recuperabile: legge (e l avviso)');
  // manca anche per una domenica lavorata: resta la legge
  v = R.domenicheVerdetto(['libera', 'lavoro', 'sabato_tardi', 'lavoro'], conto, opz);
  eq(v.legge, true, 'manca anche per un turno di domenica: legge');
  // copertura spenta: il sabato tardi non e mai un semplice avviso
  v = R.domenicheVerdetto(['libera', 'libera', 'sabato_tardi', 'lavoro'], conto, { evita: true, copertura: false });
  eq([v.legge, v.avvisi], [true, [2]], 'copertura No: legge come prima');
  // impostazione spenta: niente avvisi, legge come prima
  v = R.domenicheVerdetto(['libera', 'libera', 'sabato_tardi', 'lavoro'], conto, { evita: false, copertura: true });
  eq([v.legge, v.avvisi], [true, []], 'evita No: come prima');
  // chi e in linea non riceve avvisi
  v = R.domenicheVerdetto(
    ['libera', 'sabato_tardi', 'libera'],
    { prima: 6, attese: 8, arretrato: 0, diritto: 12, restanti: 4 },
    opz,
  );
  eq([v.legge, v.avvisi], [false, []], 'in linea: nessun avviso');
}

console.log('\n== turni consentiti come eccezione ai turni riservati a funzioni (15/10/2026) ==');
eq(
  R.violazioneFunzioneTurno({ funzione: 'HOST', turni_consentiti: 'L1' }, tL1, 2, RG),
  null,
  'HOST con L1 fra i turni consentiti: idoneo a L1',
);
eq(
  R.violazioneFunzioneTurno({ funzione: 'HOST', turni_consentiti: 'L1' }, { codice: '9', gruppo: 'BO' }, 2, RG) !==
    null,
  true,
  'HOST con L1 consentito: 9 resta riservato',
);

console.log('\n=======================================');
console.log('  ' + passati + ' passati, ' + falliti + ' falliti');
console.log('=======================================\n');
process.exit(falliti ? 1 : 0);

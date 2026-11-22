/**
 * Tavoli, Fase 2 (19/11/2026), senza browser e senza database:
 *  - competenze unite da + (basta una) ed etichetta;
 *  - regola weekend liberi al massimo (_pianoWeekendScala, _pianoWeekendMax, _pianoWeekendLiberiViol);
 *  - turni vietati in certi giorni (PianoRegole.turnoVietatoNelGiorno, idoneita);
 *  - orari dei turni con data di validita (_pianoTurnoVersioneIl, _pianoTurnoDelGiorno);
 *  - fabbisogno a due livelli: lettura «8+2» (_pianoFabbLeggiValore, _pianoFabbTesto) e Migliora
 *    con i posti se possibile (PianoRicerca: niente doppioni, posti riempiti se conviene);
 *  - giorni delle preferenze nuove (_pianoGiorniDaTesto, _pianoGiorniTesto, _pianoVietatiTesto).
 *   node test/tavoli-fase2.test.js
 */
const fs = require('fs');
const vm = require('vm');
const path = require('path');
let passati = 0,
  falliti = 0;
const ok = (c, n) => {
  c ? passati++ : falliti++;
  console.log((c ? '  OK  ' : '  FAIL ') + n);
};
function estrai(file, nomi) {
  const src = fs.readFileSync(path.join(__dirname, '..', 'js', file), 'utf8');
  return nomi
    .map((n) => {
      const re = new RegExp('^(?:async )?function ' + n + '\\(|^(?:const|let) ' + n + ' =', 'm');
      const m = re.exec(src);
      if (!m) throw new Error(n + ' non trovata in ' + file);
      const riga = src.substring(m.index, src.indexOf('\n', m.index));
      if (/^(const|let)/.test(m[0])) {
        if (/;\s*(\/\/.*)?$/.test(riga)) return riga;
        const e = src.slice(m.index).search(/\n[\]}];/);
        return src.substring(m.index, m.index + e + 3);
      }
      return src.substring(m.index, src.indexOf('\n}', m.index) + 2);
    })
    .join('\n');
}
const PianoRegole = require('../js/piano-regole.js');
const PianoRicerca = require('../js/piano-ricerca.js');
const ctx = { console, Date, Set, Map, JSON, Promise, Object, Array, String, parseInt, parseFloat, isNaN, Math };
vm.createContext(ctx);
vm.runInContext(
  [
    'var collaboratoriCache = []; var _righeSett = [];',
    'function _pianoReparto(){ return "tavoli"; } function _repartoDi(x){ return x.reparto_dip || "slots"; }',
    'function _pianoRigheSettimane(){ return _righeSett; }',
    'function getCompetenzeConfigAll(){ return { tavoli: [{key:"di",label:"DI"},{key:"isp1",label:"ISP 1"}] }; }',
    'function _pianoTurnoInfo(c){ return ["1","8","10"].includes(String(c)) ? { codice: c } : null; }',
    'function _pianoCodiciLavoro(){ return new Set(["JG"]); }',
    'function _pianoOperativoIl(){ return true; }',
    'function _pianoGiornoChiusuraTardi(){ return false; } function _pianoTurnoPresenteIlGiorno(){ return false; } function _pianoOra(h){ const m = /^(\\d{1,2}):(\\d{2})/.exec(String(h||"")); return m ? parseInt(m[1]) + parseInt(m[2]) / 60 : null; }',
    estrai('utils.js', ['dataLocaleISO']),
    estrai('piano-genera.js', [
      '_pianoLunediDi',
      '_pianoIsLavoro',
      '_pianoHaCompetenza',
      '_pianoEtichettaCompetenza',
      'PIANO_CODICI_ASSENZA_WE',
      '_pianoWeekendScala',
      '_pianoWeekendMax',
      '_pianoWeekendPersone',
      '_pianoWeekendInVacanza',
      '_pianoWeekendLiberiViol',
    ]),
    estrai('piano-core.js', ['_pianoTurnoVersioni', '_pianoTurnoVersioneIl', '_pianoTurnoDelGiorno']),
    estrai('piano-config.js', ['_pianoFabbLeggiValore', '_pianoFabbTesto']),
    estrai('piano-impostazioni.js', ['_PREF_GIORNI', '_pianoGiorniDaTesto', '_pianoGiorniTesto', '_pianoVietatiTesto']),
    'this.T = { _pianoHaCompetenza, _pianoEtichettaCompetenza, _pianoWeekendScala, _pianoWeekendMax, _pianoWeekendLiberiViol, _pianoTurnoVersioneIl, _pianoTurnoDelGiorno, _pianoFabbLeggiValore, _pianoFabbTesto, _pianoGiorniDaTesto, _pianoGiorniTesto, _pianoVietatiTesto, setCollab: (l) => { collaboratoriCache = l; } };',
  ].join('\n'),
  ctx,
);
const T = ctx.T;

console.log('Competenze unite da +');
const di = { competenze: { di: true } };
const isp2 = { competenze: { isp2: true, isp1: false } };
ok(T._pianoHaCompetenza(di, 'di+isp1+isp2'), 'DI conta in di+isp1+isp2');
ok(T._pianoHaCompetenza(isp2, 'di+isp1+isp2'), 'ISP2 conta in di+isp1+isp2');
ok(!T._pianoHaCompetenza(isp2, 'di+isp1'), 'ISP2 non conta in di+isp1 (isp1 false)');
ok(T._pianoHaCompetenza(di, 'DI'), 'una sola competenza, maiuscole come prima');
ok(T._pianoEtichettaCompetenza('di+isp1') === 'una fra DI, ISP 1', 'etichetta di piu competenze');
ok(T._pianoEtichettaCompetenza('isp1') === 'ISP 1', 'etichetta di una competenza');

console.log('Weekend liberi al massimo');
const sc = T._pianoWeekendScala('0-2:3;3:3;4:2;5-99:1');
ok(
  sc.length === 4 &&
    T._pianoWeekendMax(sc, 0) === 3 &&
    T._pianoWeekendMax(sc, 4) === 2 &&
    T._pianoWeekendMax(sc, 7) === 1,
  'soglie lette',
);
ok(T._pianoWeekendScala('x').length === 0, 'valore sbagliato: nessuna soglia');
// 6 fissi, 1 jolly e 1 SUP solo a mano; gennaio 2027: sab 2, dom 3
const pers = ['A', 'B', 'C', 'D', 'E', 'F'].map((n) => ({ nome: n, reparto_dip: 'tavoli', attivo: true }));
pers.push({ nome: 'J', reparto_dip: 'tavoli', attivo: true, is_jolly: true });
pers.push({ nome: 'S', reparto_dip: 'tavoli', attivo: true, turni_solo_a_mano: true });
T.setCollab(pers);
const righe = [];
const metti = (n, d, c) => righe.push({ collaboratore: n, data: d, codice: c });
// A e B lavorano il sabato, C la domenica: liberi D, E, F (+ J e S non contano) = 3
metti('A', '2027-01-02', '8');
metti('B', '2027-01-02', '8');
metti('C', '2027-01-03', '1');
metti('D', '2027-01-02', 'C');
let v = T._pianoWeekendLiberiViol(righe, '2027-01', 31, '0-2:2;3-99:1');
ok(
  v.length === 1 && /weekend liberi 3 \(al massimo 2 con 0 in vacanza/.test(v[0].msg) && v[0].giorno === 3,
  'tre liberi su un massimo di 2: segnalato la domenica 3',
);
v = T._pianoWeekendLiberiViol(righe, '2027-01', 31, '0-2:3');
ok(v.length === 0, 'tre liberi su un massimo di 3: nessuna segnalazione');
// E in vacanza nella settimana (lunedi 28.12): non conta fra i liberi, 1 in vacanza
metti('E', '2026-12-29', 'V');
metti('E', '2027-01-02', 'V');
v = T._pianoWeekendLiberiViol(righe, '2027-01', 31, '0:5;1-99:1');
ok(
  v.length === 1 && /weekend liberi 2 \(al massimo 1 con 1 in vacanza/.test(v[0].msg),
  'chi e in vacanza non conta e cambia la soglia',
);
// malattia: non e un weekend libero
metti('F', '2027-01-03', 'M');
v = T._pianoWeekendLiberiViol(righe, '2027-01', 31, '0:5;1-99:1');
ok(v.length === 0, 'malattia la domenica: non e libero');
ok(
  T._pianoWeekendLiberiViol([{ collaboratore: 'A', data: '2027-01-02', codice: '8' }], '2027-01', 31, '0-99:0')
    .length === 0,
  'righe del solo sabato (ricerca giorno per giorno): non si giudica',
);

console.log('Turni vietati in certi giorni');
const chierico = { turni_vietati_giorni: '1,2,2C,3,31@1,2,3,4,5;10@6' };
ok(PianoRegole.turnoVietatoNelGiorno(chierico, '2', 3), 'pomeridiano di mercoledi vietato');
ok(!PianoRegole.turnoVietatoNelGiorno(chierico, '2', 0), 'pomeridiano di domenica permesso');
ok(
  PianoRegole.turnoVietatoNelGiorno(chierico, '10', 6) && !PianoRegole.turnoVietatoNelGiorno(chierico, '10', 5),
  'secondo gruppo: 10 solo il sabato',
);
ok(!PianoRegole.turnoVietatoNelGiorno(chierico, '8', 3), 'serale permesso');
ok(!PianoRegole.turnoVietatoNelGiorno(chierico, '2', null), 'giorno non noto: non ferma');
const ctxI = { modo: 'bozza', dow: 2, regoleGruppoDi: () => [], mappFunzione: () => null, settoriDi: () => null };
ok(
  PianoRegole.idoneita(Object.assign({ nome: 'X' }, chierico), { codice: '3', gruppo: 'TAVOLI' }, ctxI).passo ===
    'vietato_giorno',
  'idoneita: no con passo vietato_giorno',
);
ok(
  PianoRegole.idoneita(
    Object.assign({ nome: 'X' }, chierico),
    { codice: '3', gruppo: 'TAVOLI' },
    Object.assign({}, ctxI, { modo: 'mano' }),
  ).passo !== 'vietato_giorno',
  'a mano si puo scrivere (lo segnala Controlla)',
);

console.log('Orari con data di validita');
const p2 = {
  codice: '2',
  ora_inizio: '14:00',
  ora_fine: '23:00',
  durata_ore: 9,
  tipo: 'DIURNO',
  versioni: [
    {
      fino_al: '2026-12-31',
      ora_inizio: '14:00',
      ora_fine: '23:45',
      durata_ore: 9.825,
      tipo: 'NOTTURNO',
      oltre23: true,
    },
  ],
};
ok(
  T._pianoTurnoDelGiorno(p2, '2026-12-15').durata === 9.825 &&
    T._pianoTurnoDelGiorno(p2, '2026-12-15').ora_fine === '23:45',
  'dicembre 2026: orario e ore di prima',
);
ok(T._pianoTurnoDelGiorno(p2, '2026-12-31').durata === 9.825, 'ultimo giorno della versione compreso');
ok(
  T._pianoTurnoDelGiorno(p2, '2027-01-01').durata === 9 &&
    T._pianoTurnoDelGiorno(p2, '2027-01-01').ora_fine === '23:00',
  'dal 01.01.2027 il nuovo orario',
);
ok(
  T._pianoTurnoDelGiorno(Object.assign({}, p2, { versioni: JSON.stringify(p2.versioni) }), '2026-11-01').durata ===
    9.825,
  'versioni anche come testo JSON',
);
ok(
  T._pianoTurnoDelGiorno(Object.assign({}, p2, { versioni: null }), '2026-11-01').durata === 9,
  'senza versioni: come prima',
);

console.log('Fabbisogno a due livelli: lettura della cella');
const lv = (s) => JSON.stringify(T._pianoFabbLeggiValore(s));
ok(lv('8') === '{"q":8,"qx":null}', '«8»: posti se possibile invariati');
ok(lv('8+2') === '{"q":8,"qx":2}' && lv(' 22 + 2 ') === '{"q":22,"qx":2}', '«8+2» e con spazi');
ok(lv('') === '{"q":0,"qx":null}', 'vuota = 0');
ok(T._pianoFabbLeggiValore('8+') === null && T._pianoFabbLeggiValore('a') === null, 'scritture sbagliate rifiutate');
ok(
  T._pianoFabbTesto({ quantita: 8, quantita_extra: 2 }) === '8+2' && T._pianoFabbTesto({ quantita: 8 }) === '8',
  'testo della cella',
);

console.log('Migliora con i posti se possibile');
{
  const giorni = ['2027-01-04'];
  const persone = ['A', 'B', 'C'];
  const base = {
    giorni,
    persone,
    stato: { A: { '2027-01-04': '8' }, B: { '2027-01-04': '' }, C: { '2027-01-04': '' } },
    modificabile: () => true,
    ammessi: () => ['8', ''],
    riposo: '',
    fabbisogno: { '2027-01-04': { 8: 1 } },
    // B e C sotto le ore: ogni turno in piu abbassa il costo (come le ore fuori tolleranza)
    costoPersona: (n, m) => (n === 'A' ? 0 : m['2027-01-04'] === '8' ? 0 : 50),
  };
  const r0 = PianoRicerca.cerca(base, { seme: 1, rifinituraScambi: 0, rifinituraScoperti: 0 }, 3000);
  ok(r0.dopo.eccesso === 0, 'senza posti se possibile: nessun doppione (resta 1 su 8)');
  const r1 = PianoRicerca.cerca(
    Object.assign({}, base, { fabbisognoExtra: { '2027-01-04': { 8: 1 } } }),
    { seme: 1, rifinituraScambi: 0, rifinituraScoperti: 0 },
    3000,
  );
  const su8 = persone.filter((n) => r1.stato[n]['2027-01-04'] === '8').length;
  ok(
    su8 === 2 && r1.dopo.eccesso === 0 && r1.dopo.desiderati === 0,
    'con 1 posto se possibile: 2 su 8, non e un doppione',
  );
  ok(r1.ammesso, 'risultato ammesso');
}

console.log('Migliora: giorni collegati (la domenica dipende dal sabato)');
{
  const giorni = ['2027-01-02', '2027-01-03'];
  const fa = (collegati) =>
    PianoRicerca.cerca(
      {
        giorni,
        persone: ['A'],
        stato: { A: { '2027-01-02': '', '2027-01-03': '' } },
        // solo il sabato si puo cambiare
        modificabile: (n, d) => d === '2027-01-02',
        ammessi: () => ['8', ''],
        riposo: '',
        fabbisogno: {},
        // lavorare il sabato costa 10 alla persona
        costoPersona: (n, m) => (m['2027-01-02'] === '8' ? 10 : 0),
        // la domenica costa 100 se A e libero sabato e domenica (weekend libero oltre il massimo)
        costoGiorno: (d, x, perNomeDi) =>
          d === '2027-01-03' && perNomeDi && !perNomeDi('2027-01-02').A && !x.A ? 100 : 0,
        giorniCollegati: collegati ? (d) => (d === '2027-01-02' ? ['2027-01-03'] : []) : null,
      },
      { seme: 3, rifinituraScambi: 0, rifinituraScoperti: 0 },
      2000,
    );
  ok(
    fa(true).stato.A['2027-01-02'] === '8',
    'con i giorni collegati: A lavora il sabato (il weekend libero costa di piu)',
  );
  ok(fa(false).stato.A['2027-01-02'] === '', 'senza: la domenica non si ricalcola e il sabato resta libero');
}

console.log('Giorni delle preferenze');
ok(JSON.stringify(T._pianoGiorniDaTesto('ven,sab,dom')) === '[5,6,0]', 'ven,sab,dom -> 5,6,0 (lunedi per primo)');
ok(JSON.stringify(T._pianoGiorniDaTesto('lun-ven')) === '[1,2,3,4,5]', 'lun-ven');
ok(T._pianoGiorniDaTesto('xyz') === null, 'giorno sconosciuto rifiutato');
ok(T._pianoGiorniTesto('5,6,0') === 'ven,sab,dom', 'testo dei giorni');
ok(T._pianoVietatiTesto('1,2@1,2,3,4,5;10@6') === '1,2@lun,mar,mer,gio,ven;10@sab', 'testo dei turni vietati');

console.log('\n' + passati + ' passati, ' + falliti + ' falliti');
if (falliti) process.exit(1);

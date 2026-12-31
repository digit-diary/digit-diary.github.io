/**
 * Timbrature (js/piano-schede.js, v503): la timbratura sostituisce le ore del suo giorno, non del mese;
 * piu intervalli al giorno, 10% di notte, assenze pagate, recuperi, rientro dopo mezzanotte.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const leggi = (f) => fs.readFileSync(path.join(__dirname, '../js/' + f), 'utf8');
const taglia = (s, a, b) => s.slice(s.indexOf(a), s.indexOf(b, s.indexOf(a)));
const schede = leggi('piano-schede.js');
const gest = leggi('piano-gestione.js');
const gen = leggi('piano-genera.js');
const TURNI = {
  G: { ora_inizio: '12:00', ora_fine: '20:00', durata: 8 },
  N: { ora_inizio: '20:00', ora_fine: '04:00', durata: 8.5 },
};
const ASS = { V: 8.4, M: 8.4, C: 0 };
const c = {
  _pianoRighe: [],
  _pianoRegolaVal: () => null,
  _pianoTurnoInfoRiga: (r) => (r && TURNI[r.codice]) || null,
  _pianoTurnoDelGiorno: (t) => t,
  _pianoCollabInfo: () => ({ percentuale: 1 }),
  _pianoOreDiRiga: (r) => (TURNI[r.codice] ? TURNI[r.codice].durata : ASS[r.codice] || 0),
  _pianoIsLavoro: (x) => !!TURNI[x],
};
vm.createContext(c);
vm.runInContext(
  taglia(gen, 'function _pianoOra(', '// Giorno del mese entro cui') +
    taglia(gen, 'function _pianoGiornoPrima(', '// Domeniche libere valide') +
    taglia(gest, 'function _pianoOreEffettiveTurno(', "// INDENNITA' DEGLI AUSILIARI") +
    taglia(schede, '// Intervallo timbrato CON LA REGOLA', '// timbrature del mese per calendario') +
    taglia(schede, '// Il giorno a cui appartiene', 'async function importaTimbrature'),
  c,
);
let ko = 0;
const eq = (a, b, m) => {
  const ok = JSON.stringify(a) === JSON.stringify(b);
  if (!ok) ko++;
  console.log((ok ? 'OK ' : 'KO ') + m + (ok ? '' : ' ' + JSON.stringify(a) + ' invece di ' + JSON.stringify(b)));
};
const R = (codice, g) => ({ collaboratore: 'A', data: '2027-03-' + g, codice });
const T = (g, e, u, ore) => ({ collaboratore: 'A', data: '2027-03-' + g, ora_entrata: e, ora_uscita: u, ore });
const somma = (l) => Math.round(l.reduce((s, x) => s + x.ore, 0) * 100) / 100;
const mese = [R('G', '01'), R('G', '02'), R('V', '03'), R('M', '04'), R('N', '05'), R('C', '06')];
const sc = (t, rec) => somma(c._pianoScostamentiTimbrati(mese, t, rec || []));

eq(sc([]), 0, 'nessuna timbratura: il piano resta');
eq(sc([T('01', '12:00', '20:00')]), 0, 'turno esatto: vacanze, malattia e altri giorni restano');
eq(sc([T('01', '11:50', '21:00')]), 1, 'entrata prima = inizio turno, uscita dopo = conta');
eq(sc([T('01', '12:00', '15:00'), T('01', '15:30', '20:00')]), -0.5, 'due intervalli: la pausa non conta');
eq(sc([T('05', '20:00', '04:00')]), 0, 'turno di notte esatto: 10% compreso');
eq(sc([T('05', '19:50', '00:00'), T('05', '00:30', '04:00')]), -0.55, 'notte in due parti: mezz ora e il suo 10%');
eq(sc([T('05', '20:00', '04:00'), T('05', '20:01', '04:00')]), 0, 'intervalli sovrapposti contati una volta');
eq(sc([T('01', '08:00', '10:00'), T('01', '12:00', '20:00')]), 2, 'intervallo tutto prima del turno');
eq(sc([T('04', '12:00', '14:00')]), 0, 'a casa malato dopo due ore: resta la malattia');
eq(sc([T('06', '12:00', '16:00')]), 4, 'lavoro in un giorno libero');
eq(sc([T('07', '12:00', '16:00')]), 4, 'giorno senza sigla');
eq(
  sc([T('01', '12:00', '21:00')], [{ collaboratore: 'A', data: '2027-03-01', ore: 1 }]),
  0,
  'recupero dello stesso giorno: una volta sola',
);
eq(
  sc([T('01', '12:00', '21:00')], [{ collaboratore: 'A', data: '2027-03-02', ore: 1 }]),
  1,
  'recupero di un altro giorno: resta',
);
eq(sc([T('01', null, null, 7)]), -1, 'solo il totale delle ore');
eq(sc([T('01', '12:00', '12:00')]), -8, 'entrata e uscita uguali: zero ore, non 24');
eq(
  sc([T('04', '12:00', '21:30')], [{ collaboratore: 'A', data: '2027-03-04', ore: 3 }]),
  0,
  'assenza con recupero gia scritto: vale il totale piu alto',
);
const g = (dt, oin) => c._pianoGiornoDellaTimbrata({ nome: 'A', dt: '2027-03-' + dt, oin }, mese);
eq(
  [g('06', '00:30'), g('06', '12:00'), g('02', '00:30'), g('06', '05:00')],
  ['2027-03-05', '2027-03-06', '2027-03-02', '2027-03-06'],
  'rientro dopo mezzanotte: turno della sera prima',
);
// ---- importazione
TURNI.X = { ora_inizio: '00:00', ora_fine: '04:00', durata: 4.4 };
const F = (dt, oin, oout) => ({ nome: 'A', dt: '2027-03-' + dt, oin, oout });
const prep = (l, righe, gia) => {
  const x = c._pianoPreparaTimbrate(l, righe || mese, gia || []);
  return [x.valide.map((v) => v.dt.slice(8) + ' ' + v.oin), x.incompleti.map((y) => y.slice(-2)), x.compilati.length];
};
const notti = [R('N', '05'), R('N', '06')];
eq(prep([F('05', '20:00', '00:00'), F('06', '00:30', null)]), [[], ['05'], 0], 'manca l uscita dopo mezzanotte');
eq(prep([F('05', '20:00', null), F('06', '00:30', '04:00')]), [[], ['05'], 0], 'manca l uscita della sera');
eq(prep([F('05', '20:00', null), F('06', null, '04:20')], notti), [[], ['05'], 0], 'la sola uscita e del turno prima');
eq(
  prep([F('05', '20:00', '00:00'), F('06', '00:30', null), F('06', '20:00', '04:00')], notti),
  [['06 20:00'], ['05'], 0],
  'il turno buono della sera dopo si importa',
);
eq(prep([F('05', '23:55', '04:00')], [R('X', '06')]), [['06 23:55'], [], 0], 'turno che comincia a mezzanotte');
eq(
  somma(c._pianoScostamentiTimbrati([R('X', '06')], [T('06', '23:55', '04:00')], [])),
  0,
  'turno di mezzanotte: ore contate una volta',
);
eq(prep([F('01', '12:05', '20:00')], mese, [T('01', '12:00', '18:00')]), [[], [], 1], 'giorno corretto a mano: resta');
eq(
  prep([F('01', '12:00', '15:00'), F('01', '15:30', '20:00')], mese, [T('01', '12:00', '15:00')]),
  [['01 15:30'], [], 0],
  'file piu completo dello stesso giorno: si aggiunge il resto',
);
process.exit(ko ? 1 : 0);

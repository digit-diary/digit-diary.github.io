/**
 * Test di logica (senza browser e senza database) per la riverifica A del 23/10/2026, A-N1:
 * il Diario non deve sovrascrivere ne cancellare nel Rapporto la voce di un collega che ha
 * lo stesso nome di battesimo o una parola in comune (prefisso, cognome doppio).
 *  - _rapportoParolaNome: nome intero, cognome unico in anagrafica, mai una parola in comune
 *  - _rapportoTogliNome: un frammento che nomina un altro collaboratore non si tocca
 *  - percorso vero: _diarioRapportoAllinea (Diario -> Rapporto), _rapportoAggiungiAssenza
 *    (Piano -> Rapporto), _rapportoTogliRegistrazione e _rapportoRimettiRegistrazione con il
 *    Rapporto finto in memoria
 *   node test/rapporto-nomi-simili.test.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
let passati = 0,
  falliti = 0;
const eq = (a, b, n) => {
  const c = JSON.stringify(a) === JSON.stringify(b);
  c ? passati++ : falliti++;
  console.log(
    (c ? '  OK  ' : '  FAIL ') +
      n +
      (c ? '' : ' (atteso ' + JSON.stringify(b) + ', ottenuto ' + JSON.stringify(a) + ')'),
  );
};
// la funzione intera (anche async) dal file
function estrai(file, nome) {
  const src = fs.readFileSync(path.join(__dirname, '..', 'js', file), 'utf8');
  let i = src.indexOf('\nfunction ' + nome + '(');
  if (i < 0) i = src.indexOf('\nasync function ' + nome + '(');
  if (i < 0) throw new Error(nome + ' non trovata in ' + file);
  i++;
  let j = src.indexOf('{', src.indexOf(')', i)),
    liv = 0;
  for (; j < src.length; j++) {
    if (src[j] === '{') liv++;
    else if (src[j] === '}' && --liv === 0) break;
  }
  return src.substring(i, j + 1);
}
// anagrafica con i casi del controllo (nomi veri simili)
const ANAGRAFICA = [
  'Clementi Chiara',
  'Bianchi Chiara',
  'Rainaldi Andrea',
  'Morandini Andrea',
  'De Lira Marco',
  'Lima Paolo',
  'Rossi Luca',
  'FIX3 Jollyrv Sara',
  'FIX3 D Angelorv Pia',
  'Del Prato Roberta',
  'Della Pica Jacobo',
];
const rapporti = {}; // 'ds|turno' -> testo delle assenze
const ctx = {
  console,
  currentReparto: 'slots',
  window: {},
  collaboratoriCache: ANAGRAFICA.map((n) => ({ nome: n, reparto_dip: 'slots', attivo: true })),
  datiCache: [],
  isVis: () => true,
  nomeCorrente: (t) => t,
  getOperatore: () => 'Prova',
  logAzione: () => {},
  toast: () => {},
  toastErrore: (m) => {
    throw new Error(m);
  },
  _avvisoUnaVolta: () => {},
  // Rapporto finto: una riga per giorno e turno, con le sole assenze
  _rapportoRiga: async (o) => {
    const t = rapporti[o.ds + '|' + o.turno];
    return t === undefined ? null : { assenze: t, updated_at: 'x' };
  },
  _rapportoScriviCampo: async (o, riga, valore) => {
    rapporti[o.ds + '|' + o.turno] = valore;
  },
  _diarioScriviAssenzeRapporto: async (o, calcola) => {
    const k = o.ds + '|' + o.turno;
    rapporti[k] = calcola(rapporti[k] || '');
    return true;
  },
  _processaAssenzeRapporto: async () => ({ ok: true, errori: [], falliti: [] }),
  _rapportoCacheSet: () => {},
  secPost: async () => [],
  _pianoTurnoInfo: () => null,
  _rapportoVoceAssenza: (rec, rg) => 'malato dal ' + rg.i + ' al ' + rg.f,
  _getRangeMalattiaRec: () => ({ i: '2028-01-10', f: '2028-01-11' }),
  _diarioVoceRapporto: (nome, tipo, righe) => (righe.length ? nome + ' malato dal 10/01/2028 al 10/01/2028' : null),
};
vm.createContext(ctx);
const srcR = fs.readFileSync(path.join(__dirname, '..', 'js', 'rapporto.js'), 'utf8');
vm.runInContext('var _RAPP_LETTERE = ' + srcR.match(/const _RAPP_LETTERE = ([^\n]+);/)[1] + ';', ctx);
[
  ['rapporto.js', '_rapportoEsc'],
  ['rapporto.js', '_rapportoTrovaNelTesto'],
  ['rapporto.js', '_rapportoParoleDi'],
  ['rapporto.js', '_rapportoParolaNome'],
  ['rapporto.js', '_rapportoNominaAltri'],
  ['rapporto.js', '_rapportoTogliNome'],
  ['rapporto.js', '_rapportoOrigineDi'],
  ['rapporto.js', '_rapportoValoreCampo'],
  ['rapporto.js', '_rapportoTogliRegistrazione'],
  ['rapporto.js', '_rapportoRimettiRegistrazione'],
  ['rapporto.js', '_rapportoAggiungiAssenza'],
  ['diario.js', '_diarioOrigineRapporto'],
  ['diario.js', '_diarioRapportoAllinea'],
].forEach(([f, n]) => vm.runInContext(estrai(f, n), ctx));
// funzioni del Diario che il percorso usa e qui non servono
vm.runInContext(
  'function _diarioTipoNelRapporto() { return true; } function _diarioPuoRapporto() { return true; }',
  ctx,
);
const P = (t, n) => ctx._rapportoParolaNome(t, n);
const T = (t, n, nuovo) => ctx._rapportoTogliNome(t, n, nuovo).testo;

console.log('Persona nel testo del Rapporto');
eq(P('Clementi Chiara malato', 'Bianchi Chiara'), '', 'Bianchi Chiara non e «Clementi Chiara» (nome in comune)');
eq(P('Clementi Chiara malato', 'Clementi Chiara'), 'Clementi Chiara', 'nome intero');
eq(P('Chiara Clementi malato', 'Clementi Chiara'), 'Chiara Clementi', 'nome intero al contrario');
eq(P('Clementi malato', 'Clementi Chiara'), 'Clementi', 'cognome unico in anagrafica');
eq(P('Chiara malata', 'Clementi Chiara'), '', 'il solo nome di battesimo in comune non basta');
eq(P('Morandini Andrea ferie', 'Rainaldi Andrea'), '', 'Rainaldi Andrea non e «Morandini Andrea ferie»');
eq(P('De Lira Marco assente', 'De Lira Marco'), 'De Lira Marco', 'cognome doppio: nome intero');
eq(P('Lima Paolo assente', 'De Lira Marco'), '', '«Lima» e anche di Lima Paolo: non basta');
eq(P('Marco assente', 'De Lira Marco'), 'Marco', '«Marco» solo suo in anagrafica');
eq(P('FIX3 Jollyrv Sara ND', 'FIX3 D Angelorv Pia'), '', 'prefisso in comune (come «RV-A»): non basta');
eq(P('Rossì malato', 'Rossi Luca'), '', 'lettere accentate: «Rossì» non e «Rossi»');

console.log('Togliere o riscrivere la voce');
eq(
  T('Clementi Chiara malato', 'Bianchi Chiara'),
  'Clementi Chiara malato',
  'cancellando Bianchi la voce di Clementi resta',
);
eq(
  T('Clementi Chiara malato', 'Bianchi Chiara', 'Bianchi Chiara malato dal 10/01/2028 al 10/01/2028'),
  'Clementi Chiara malato\nBianchi Chiara malato dal 10/01/2028 al 10/01/2028',
  'la malattia di Bianchi si aggiunge, Clementi resta',
);
eq(
  T('Morandini Andrea ferie', 'Rainaldi Andrea'),
  'Morandini Andrea ferie',
  'Rainaldi Andrea non toglie «Morandini Andrea ferie»',
);
eq(
  T('Rainaldi Andrea malato, Morandini Andrea ferie', 'Rainaldi Andrea'),
  'Morandini Andrea ferie',
  'si toglie solo Rainaldi Andrea',
);
eq(
  T('Rainaldi e Morandini assenti', 'Rainaldi Andrea'),
  'Morandini assenti',
  '«Rainaldi e Morandini»: si toglie solo il nome',
);
eq(
  T('Rainaldi malato sostituito da Morandini', 'Rainaldi Andrea'),
  'Rainaldi malato sostituito da Morandini',
  'il frammento che nomina anche Morandini non si cancella',
);
eq(
  T('De Lira Marco assente', 'De Lira Marco', 'De Lira Marco malato dal 10/01/2028 al 11/01/2028'),
  'De Lira Marco malato dal 10/01/2028 al 11/01/2028',
  'De Lira Marco riscritto con il nome intero',
);
eq(T('Lima Paolo assente', 'De Lira Marco'), 'Lima Paolo assente', '«Lima Paolo» resta togliendo De Lira Marco');

console.log('Particelle (riverifica 2, A-R1)');
eq(P('Morandini Andrea malato del turno di notte', 'Del Prato Roberta'), '', '«del» non e Del Prato Roberta');
eq(P('Rossi assente della mattina', 'Della Pica Jacobo'), '', '«della» non e Della Pica Jacobo');
eq(P('Del Prato malata', 'Del Prato Roberta'), 'Del Prato', 'Del Prato: cognome intero unico');
eq(P('Prato malata', 'Del Prato Roberta'), 'Prato', '«Prato» solo suo in anagrafica');
eq(T('Morandini Andrea malato del turno di notte', 'Morandini Andrea'), '', 'cancellata nel Diario: la voce sparisce');
eq(
  T('Morandini Andrea malato della notte, Della Pica Jacobo ferie', 'Morandini Andrea'),
  'Della Pica Jacobo ferie',
  'resta solo Della Pica Jacobo',
);
eq(
  T('Morandini Andrea malato, sostituito da Della Pica', 'Morandini Andrea'),
  'sostituito da Della Pica',
  'frammento a parte con il collega: resta',
);
eq(
  T('Morandini Andrea malato sostituito da Della Pica Jacobo', 'Morandini Andrea'),
  'Morandini Andrea malato sostituito da Della Pica Jacobo',
  'stesso frammento con il nome intero di un collega: non si tocca',
);

(async () => {
  console.log('Percorso vero: Diario -> Rapporto (_diarioRapportoAllinea)');
  rapporti['2028-01-10|PRESTO'] = 'Clementi Chiara malato dal 10/01/2028 al 12/01/2028';
  const orig = 'diario|PRESTO|2028-01-10';
  ctx.datiCache.push({
    id: 1,
    nome: 'Bianchi Chiara',
    tipo: 'Malattia',
    origine: orig,
    testo: 'x',
    data: '2028-01-10',
  });
  await ctx._diarioRapportoAllinea(orig, 'Bianchi Chiara', 'Malattia');
  eq(
    rapporti['2028-01-10|PRESTO'],
    'Clementi Chiara malato dal 10/01/2028 al 12/01/2028\nBianchi Chiara malato dal 10/01/2028 al 10/01/2028',
    'malattia di Bianchi Chiara nel Diario: Clementi Chiara resta nel Rapporto',
  );
  ctx.datiCache.length = 0; // Bianchi cancellata dal Diario
  await ctx._diarioRapportoAllinea(orig, 'Bianchi Chiara', 'Malattia');
  eq(
    rapporti['2028-01-10|PRESTO'],
    'Clementi Chiara malato dal 10/01/2028 al 12/01/2028',
    'cancellata nel Diario: via solo Bianchi Chiara',
  );
  rapporti['2028-01-11|NOTTE'] = 'FIX3 Jollyrv Sara non disponibile (ND) il 11/01/2028';
  const o2 = 'diario|NOTTE|2028-01-11';
  ctx.datiCache.push({
    id: 2,
    nome: 'FIX3 D Angelorv Pia',
    tipo: 'Malattia',
    origine: o2,
    testo: 'x',
    data: '2028-01-11',
  });
  await ctx._diarioRapportoAllinea(o2, 'FIX3 D Angelorv Pia', 'Malattia');
  eq(
    rapporti['2028-01-11|NOTTE'].split('\n')[0],
    'FIX3 Jollyrv Sara non disponibile (ND) il 11/01/2028',
    'prefisso in comune (caso RV-A del 22/09 NOTTE): la ND del collega resta',
  );
  ctx.datiCache.length = 0;

  console.log('Percorso vero: Piano -> Rapporto (_rapportoAggiungiAssenza)');
  rapporti['2028-02-01|PRESTO'] = 'Morandini Andrea ferie';
  await ctx._rapportoAggiungiAssenza('Rainaldi Andrea', '2028-02-01', '2028-02-02', '', 'M');
  eq(
    rapporti['2028-02-01|PRESTO'],
    'Morandini Andrea ferie\nRainaldi Andrea malato con certificato dal 01/02/2028 al 02/02/2028',
    'M a Rainaldi Andrea nel Piano: «Morandini Andrea ferie» resta',
  );
  await ctx._rapportoAggiungiAssenza('Rainaldi Andrea', '2028-02-01', '2028-02-03', '', 'M');
  eq(
    rapporti['2028-02-01|PRESTO'],
    'Morandini Andrea ferie\nRainaldi Andrea malato con certificato dal 01/02/2028 al 03/02/2028',
    'M allungata: si riscrive la voce di Rainaldi, non quella di Morandini',
  );

  console.log('Percorso vero: cancellata e rimessa (Cestino, Annulla)');
  rapporti['2028-02-05|PRESTO'] = 'Morandini Andrea ferie';
  const rec = {
    nome: 'Rainaldi Andrea',
    tipo: 'Malattia',
    testo: 'Assente per malattia dal 05/02/2028 al 06/02/2028 (2 giorni, da rapporto PRESTO del 05/02/2028)',
    reparto_dip: 'slots',
  };
  eq(await ctx._rapportoTogliRegistrazione(rec), false, 'cancellata Rainaldi: niente da togliere (Morandini non e lui)');
  eq(rapporti['2028-02-05|PRESTO'], 'Morandini Andrea ferie', 'la voce di Morandini resta');
  const o3 = await ctx._rapportoRimettiRegistrazione(rec);
  eq(!!o3, true, 'rimessa Rainaldi: non risulta «gia presente» per la parola in comune');
  eq(
    rapporti['2028-02-05|PRESTO'],
    'Morandini Andrea ferie, Rainaldi Andrea malato dal 2028-01-10 al 2028-01-11',
    'rimessa con il nome intero',
  );
  eq((await ctx._rapportoTogliRegistrazione(rec)) !== false, true, 'cancellata di nuovo: via Rainaldi');
  eq(rapporti['2028-02-05|PRESTO'], 'Morandini Andrea ferie', 'e Morandini resta');

  console.log('\n' + passati + ' passati, ' + falliti + ' falliti');
  process.exit(falliti ? 1 : 0);
})();

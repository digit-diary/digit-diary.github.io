// CORREZIONI DEL PIANO (controllo 22/12/2026): vacanze a periodi, scambio settimane, coperture,
// orario del JG, sostituzioni a cavallo del mese, domani dopo mezzanotte, pause da due PC.
// node test/piano-correzioni-dicembre.test.js
process.env.TZ = 'Europe/Zurich';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const leggi = (f) => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8');
const pezzo = (f, n) => {
  const src = leggi(f);
  const m = src.match(new RegExp('^(async )?function ' + n + '\\(', 'm'));
  if (!m) throw new Error('manca ' + n + ' in ' + f);
  return src.slice(m.index, src.indexOf('\n}\n', m.index) + 3);
};
let ok = 0;
let ko = 0;
const eq = (a, b, m) => {
  const x = JSON.stringify(a);
  const y = JSON.stringify(b);
  if (x === y) return ok++;
  ko++;
  console.log('  FAIL ' + m + ': ' + x + ' atteso ' + y);
};
const si = (c, m) => eq(!!c, true, m);

(async () => {
  // ---- vacanze
  const V = { window: {}, console, dataLocaleISO: (d) => new Date(d.getTime() + 7200000).toISOString().slice(0, 10) };
  V.getOpToken = () => 't';
  V._conSessione = (f) => f('t');
  let inviate = null;
  V._rpcSicura = async (n, x) => {
    inviate = [n, x.p_ops];
    return { tolte: 1, cambiate: 1, aggiunte: [{ id: 9 }] };
  };
  const annulla = [];
  V.window.Annulla = { conferma: (o) => annulla.push(o.tipo), dopoPost: (t, r) => annulla.push('post' + r.length) };
  vm.createContext(V);
  vm.runInContext(
    "var _VAC_CAMPI_ATTESI = ['collaboratore', 'anno', 'settimana', 'dal', 'al', 'confermata', 'codice'];" +
      ['_pianoGiorniSettimana', '_vacGiorni', '_vacCodice', '_vacScambioCalcola', '_vacOpsServer', '_vacScrivi']
        .concat(['_vacElencoGiorni', '_vacScambioTesto'])
        .map((n) => pezzo('piano-schede.js', n))
        .join('\n'),
    V,
  );
  const riga = (id, c, settimana, dal, al) => ({
    id,
    collaboratore: c,
    anno: 2033,
    settimana,
    dal: dal || null,
    al: al || null,
  });
  const A = riga(1, 'Rossi', 20, '2033-05-18');
  const B = riga(2, 'Bianchi', 24);
  let s = V._vacScambioCalcola([A, B], A, B);
  eq(
    s.ops.map((o) => [o.v.id, o.dati.settimana, o.dati.dal, o.dati.al]),
    [
      [1, 24, '2033-06-15', null],
      [2, 20, null, null],
    ],
    'scambio: ognuno tiene i suoi giorni della settimana',
  );
  eq([s.dopoA.length, s.dopoB.length], [5, 7], 'scambio: stessi giorni di vacanza di prima');
  const A2 = riga(3, 'Rossi', 20, '2033-05-16', '2033-05-17');
  const A3 = riga(4, 'Rossi', 20, '2033-05-21');
  s = V._vacScambioCalcola([A2, A3, B], A3, B);
  eq(s.ops.length, 3, 'scambio: la settimana divisa in due periodi si sposta tutta');
  eq(V._vacScambioTesto(s.dopoA), '13.06-14.06, 18.06-19.06', 'scambio: testo dei giorni');
  s = V._vacScambioCalcola([A, B, riga(5, 'Rossi', 24, '2033-06-17')], A, B);
  eq(s.occupati, ['Rossi'], 'scambio: giorni nuovi gia occupati');
  await V._vacScrivi([
    { op: 'togli', v: A2 },
    { op: 'cambia', v: A3, dati: { dal: null } },
    { op: 'aggiungi', dati: { collaboratore: 'Rossi' } },
  ]);
  eq(inviate[0], 'piano_vacanze_scrivi', 'vacanze: una sola scrittura');
  eq(inviate[1][0].atteso.dal, '2033-05-16', 'vacanze: con la riga come la vede chi scrive');
  eq(annulla, ['del', 'patch', 'post1'], 'vacanze: Annulla riceve ogni parte');
  V._rpcSicura = async () => {
    throw Object.assign(new Error('x'), { status: 404 });
  };
  si(
    await V._vacScrivi([{ op: 'togli', v: A }]).catch((e) => /20260937_b/.test(e.message)),
    'vacanze: migrazione mancante detta',
  );

  // ---- coperture
  const C = { _pianoRighe: [] };
  C._pianoTurnoInfo = (c) => (['S7', 'S1'].includes(c) ? { codice: c } : null);
  C._pianoCodiceInfo = (c) => (['C', 'V', 'JG', 'CGF'].includes(c) ? { codice: c } : null);
  C._pianoAttesoDi = (r) => ({ codice: r.codice });
  vm.createContext(C);
  vm.runInContext(
    ['_pianoSiglaCopre', '_pianoCopreMalattiaDi', '_pianoNotaCopreFinita', '_pianoOpsCopertoFinito']
      .map((n) => pezzo('piano-cambi.js', n))
      .join('\n'),
    C,
  );
  const nota = 'Ex C - copre Rossi Mario (malattia) - Op';
  const copre = (codice) => C._pianoCopreMalattiaDi({ codice, commento: nota }, 'Rossi Mario');
  eq(
    ['S7', 'X9', 'C', 'JG', '', 'ND'].map(copre),
    [true, true, false, false, false, false],
    'copre solo chi ha un turno',
  );
  si(C._pianoCopreMalattiaDi({ commento: nota }, 'Rossi Mario'), 'riga letta senza sigla: vale la nota');
  const sost = { collaboratore: 'Bianchi', data: '2033-05-10', codice: 'S7', commento: nota };
  eq(
    C._pianoNotaCopreFinita(sost, 'C', 'Op').commento,
    'Era S7: non copre più Rossi Mario (malattia) - Op',
    'nota nuova',
  );
  eq(C._pianoNotaCopreFinita(sost, 'S1', 'Op'), {}, 'ancora un turno: la nota resta');
  C._pianoRighe = [
    { collaboratore: 'Rossi Mario', data: '2033-05-10', codice: 'M', commento: 'Ex S7 - coperto da Bianchi - Op' },
  ];
  eq(
    C._pianoOpsCopertoFinito(sost, 'C').map((o) => o.dati.commento),
    ['Ex S7 - Op'],
    'sul malato sparisce «coperto da»',
  );
  eq(C._pianoOpsCopertoFinito(sost, 'S1'), [], 'ancora coperto: niente');

  // ---- orario del JG
  const senza = new Function(pezzo('piano-core.js', '_pianoOpsSenzaOrario') + 'return _pianoOpsSenzaOrario;')();
  const op = (da, dati) => senza([{ atteso: da ? { codice: da } : null, dati }])[0].dati;
  eq(
    op('JG', { codice: 'S7' }),
    { codice: 'S7', ora_inizio: null, ora_fine: null, fasce: null },
    'JG -> S7: orario tolto',
  );
  eq(op('JG', { codice: 'JG' }), { codice: 'JG' }, 'stessa sigla: orario com era');
  eq(op('JG', { commento: 'x' }), { commento: 'x' }, 'solo la nota: orario com era');
  eq(op('S7', { codice: 'JG', ora_inizio: '10:00' }).ora_inizio, '10:00', 'orario scritto: vale quello');
  eq(op('JG', { codice: 'M' }), { codice: 'M' }, 'malattia sopra: l orario resta sotto');
  eq(
    op('M', { codice: 'JG', prima_malattia: null }),
    { codice: 'JG', prima_malattia: null },
    'malattia tolta: torna com era',
  );
  eq(op(null, { codice: 'S7' }), { codice: 'S7' }, 'cella nuova');

  // ---- sostituzione a cavallo del mese
  const S = {
    MESI_FULL: ['Gennaio'],
    dataLocaleISO: (d) =>
      [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((x) => String(x).padStart(2, '0')).join('-'),
  };
  S._pianoUltimoGiorno = (ym) => new Date(+ym.slice(0, 4), +ym.slice(5), 0).getDate();
  vm.createContext(S);
  vm.runInContext(
    ['_coperturaPeriodoErrore', '_coperturaTratto', '_coperturaMeseNome']
      .map((n) => pezzo('piano-cambi.js', n))
      .join('\n'),
    S,
  );
  eq(S._coperturaPeriodoErrore('', '2032-12-30', '2033-01-03'), 'Scegli il collaboratore', 'manca la persona');
  eq(
    S._coperturaPeriodoErrore('A', '2033-01-03', '2032-12-30'),
    'La data di inizio deve venire prima della fine',
    'date al contrario',
  );
  eq(S._coperturaPeriodoErrore('A', '2032-12-30', '2033-01-03'), '', 'tutto a posto');
  eq(
    S._coperturaTratto('2032-12-30', '2033-01-03'),
    { dal: '2032-12-30', al: '2032-12-31', resto: { dal: '2033-01-01', al: '2033-01-03' } },
    'dicembre e poi gennaio',
  );
  eq(S._coperturaTratto('2033-01-02', '2033-01-03').resto, null, 'un mese solo');
  eq(S._coperturaMeseNome('2033-01'), 'gennaio 2033', 'nome del mese');

  // ---- briefing: domani della giornata di casino
  const domani = (iso) => {
    class F extends Date {
      constructor(...a) {
        super(...(a.length ? a : [iso]));
      }
    }
    return new Function('Date', pezzo('piano-briefing-ui.js', '_briefDomani') + 'return _briefDomani();')(F);
  };
  eq(domani('2026-12-22T01:00:00'), '2026-12-22', 'all una di notte');
  eq(domani('2026-12-22T05:59:00'), '2026-12-22', 'prima delle 6');
  eq(domani('2026-12-22T06:00:00'), '2026-12-23', 'dalle 6');
  eq(domani('2027-01-01T02:00:00'), '2027-01-01', 'notte di capodanno');

  // ---- pause: due PC, giorno cambiato, errore
  const src = leggi('pause-engine.js');
  const i = src.indexOf('let _briefPauseSaveTimer = null;');
  const blocco = src.slice(i, src.indexOf('function _briefRefreshPause()', i));
  const P = {
    console: { error() {} },
    document: { getElementById: () => null },
    getOperatore: () => 'A',
    render: 0,
    msg: [],
    dom: 0,
  };
  P.timer = [];
  P.setTimeout = (f, ms) => (P.timer.push([f, ms]), P.timer.length);
  P.clearTimeout = () => {};
  P.toast = P.toastErrore = (m) => P.msg.push(m);
  P.renderPiano = () => P.render++;
  P.chiediConferma = async () => (P.dom++, false);
  P.db = { 1: { id: 1, contenuto: { a: 0 }, updated_at: 't0' }, 2: { id: 2, contenuto: {}, updated_at: 't0' } };
  ['t0'].forEach(() => Object.values(P.db).forEach((r) => (r.updated_at = '2033-05-10T10:00:00Z')));
  P.secGet = async (q) => {
    if (P.rotta) throw new Error('rete');
    return [JSON.parse(JSON.stringify(P.db[+q.match(/id=eq\.(\d+)/)[1]]))];
  };
  P.secPatch = async (t, f, d) => Object.assign(P.db[+f.split('.')[1]], JSON.parse(JSON.stringify(d)));
  vm.createContext(P);
  vm.runInContext('var _briefState = null;\n' + blocco, P);
  const apri = (id) => (P._briefState = { pause: JSON.parse(JSON.stringify(P.db[id])) });
  apri(1).pause.contenuto.a = 1;
  P._briefSalvaPauseDebounce();
  apri(2); // giorno cambiato prima del salvataggio
  await P._briefSalvaPauseOra();
  eq([P.db[1].contenuto.a, P.db[2].contenuto], [1, {}], 'pause: salvate sul foglio toccato');
  const mia = apri(1).pause;
  Object.assign(P.db[1], { contenuto: { a: 7 }, updated_at: '2033-05-10T11:00:00Z' }); // un collega
  mia.contenuto.a = 2;
  P._briefSalvaPauseDebounce();
  await P._briefSalvaPauseOra();
  eq([P.dom, P.db[1].contenuto.a], [1, 7], 'pause: cambiate da un collega, si chiede e non si sovrascrive');
  apri(1).pause.contenuto.a = 3;
  P._briefSalvaPauseDebounce();
  P.rotta = true;
  await P._briefSalvaPauseOra();
  si(/NON salvate/.test(P.msg.join()) && P._briefPauseDaFinire(), 'pause: errore detto, resta da salvare');
  P.rotta = false;
  await P.timer[P.timer.length - 1][0]();
  eq([P.db[1].contenuto.a, P._briefPauseDaFinire()], [3, false], 'pause: tornata la rete si salvano');

  // ---- la domanda di Prepara il mese sta solo nel pulsante, non nella bozza che usano gli automatismi
  si(
    /_pianoPreparaDomanda\(\)/.test(pezzo('piano-core.js', '_pianoPreparaMeseEsegui')),
    'Prepara il mese chiede prima',
  );
  si(
    !/_pianoPreparaDomanda/.test(leggi('piano-genera.js') + leggi('piano-auto.js') + leggi('piano-mesi.js')),
    'automatismi senza domanda',
  );
  // celle dell affiancamento: solo dalla scrittura controllata
  const appl = pezzo('piano-formazioni.js', 'formazioneApplicaProposta');
  si(
    !/sec(Patch|Post|Del)\(\s*'piano'/.test(appl) && /_pianoScriviCelle\(ops\)/.test(appl),
    'affiancamento: tutto o niente',
  );
  // provate per intero nel browser; qui solo che la strada giusta non si perda
  const scambio = pezzo('piano-cambi.js', '_confermaScambioTurnoEsegui');
  si(
    scambio.indexOf('ra = await trova(') > 0 && scambio.indexOf('ra = await trova(') < scambio.indexOf('caPre'),
    'restituzione: celle lette dal database prima dei controlli',
  );
  si(
    /_vacGiorni\(v, anno\)\.filter\([\s\S]{0,400}mesiPersona/.test(leggi('piano-extra.js')),
    'avvisi vacanze: solo i giorni dal / al',
  );
  si(
    /blocchi\.push\(\[-coda, -coda\]\)/.test(pezzo('piano-schede.js', '_applicaVacanzeMese')),
    'C del rientro: vacanza finita qualche giorno prima della fine del mese',
  );
  si(!/secPatch/.test(pezzo('piano-celle.js', 'pianoOrarioJG')), 'orario del JG: scrittura controllata');
  console.log(ok + ' passati, ' + ko + ' falliti');
  process.exit(ko ? 1 : 0);
})();

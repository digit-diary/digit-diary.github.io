// RAPPORTO DA DUE PC E RETE CADUTA (revisione 22/12/2026): ne le righe del collega ne le mie si perdono
const fs = require('fs'),
  vm = require('vm');
const dir = __dirname + '/../js';
const src = fs.readFileSync(dir + '/rapporto.js', 'utf8');
function mk() {
  const els = {};
  const el = (id, v) => (els[id] = els[id] || { id, value: v || '', textContent: '' });
  let db = null,
    hold = null;
  const ctx = {
    console,
    setTimeout,
    clearTimeout,
    Promise,
    Date,
    JSON,
    parseInt,
    window: { addEventListener() {} },
    document: { getElementById: (i) => els[i] || null, querySelectorAll: () => [], addEventListener() {} },
    currentReparto: 'slots',
    getOperatore: () => 'op',
    toast() {},
    toastErrore() {},
    datiCache: [],
    RAPPORTO_DB_COLS: ['note', 'eventi'],
    _salvataggiInCorso: new Set(),
    secGet: async (q) => {
      if (q.startsWith('rapporti')) {
        const r = db ? [Object.assign({}, db)] : [];
        if (ctx.offline) throw new Error('Failed to fetch');
        return r;
      }
      return [];
    },
    secPatch: async (t, f, r) => {
      if (ctx.gate) await ctx.gate;
      if (ctx.offline) throw new Error('Failed to fetch');
      Object.assign(db, r);
    },
    secPost: async (t, r) => {
      db = Object.assign({}, r);
    },
    renderCassaAlerts() {},
    renderRischioAlerts() {},
    renderAmmonimentiAlerts() {},
  };
  ctx.unaVoltaSola = async (k, f) => {
    ctx._salvataggiInCorso.add(k);
    try {
      return await f();
    } finally {
      ctx._salvataggiInCorso.delete(k);
    }
  };
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  vm.runInContext(
    "getCampiRapporto=()=>[{key:'note',label:'Note'},{key:'eventi',label:'Eventi'}];_processaAssenzeRapporto=async()=>{};parseDifferenzeCassa=async()=>{};_rapportoCacheSet=()=>{};_rapportoCacheGet=()=>({});rapportoGiornoAperto='2026-12-20'",
    ctx,
  );
  return {
    ctx,
    el,
    get db() {
      return db;
    },
    set db(v) {
      db = v;
    },
    run: (c) => vm.runInContext(c, ctx),
  };
}

let ok = 0;
let ko = 0;
const eq = (a, b, m) =>
  JSON.stringify(a) === JSON.stringify(b)
    ? ok++
    : (ko++, console.log('NO ' + m + ': ' + JSON.stringify(a) + ' atteso ' + JSON.stringify(b)));
const DS = '2026-12-20';
const salva = (m) => m.run("salvaRapportoTurno('" + DS + "','PRESTO','presto')");
const att = (ms) => new Promise((r) => setTimeout(r, ms));
console.error = () => {};
(async () => {
  for (const coda of [false, true]) {
    const m = mk();
    m.db = { note: 'riga iniziale', eventi: '', note_extra: '{}' };
    m.el('presto-note', 'riga iniziale');
    m.el('presto-eventi', '');
    m.run("_rappSegnaBase('" + DS + "','PRESTO',{note:'riga iniziale',eventi:''})");
    m.db.note = 'riga iniziale\nCOLLEGA';
    m.db.eventi = 'EVENTO DEL COLLEGA';
    m.el('presto-note').value = 'riga iniziale\nmia';
    let libera;
    m.ctx.gate = new Promise((r) => (libera = r));
    const p1 = salva(m);
    await att(20);
    m.el('presto-note').value = 'riga iniziale\nmia e altro';
    const p2 = coda ? salva(m) : null;
    libera();
    m.ctx.gate = null;
    await p1;
    if (p2) await p2;
    await salva(m);
    eq(
      [m.db.note, m.db.eventi],
      ['riga iniziale\nCOLLEGA\nmia e altro', 'EVENTO DEL COLLEGA'],
      coda ? 'salvataggio in coda' : 'scrivo mentre si salva',
    );
  }
  // rete caduta: la bozza torna con la sua base
  const m = mk();
  m.db = { note: 'a', eventi: '', note_extra: '{}' };
  m.el('presto-note', 'a');
  m.el('presto-eventi', '');
  m.run("_rappSegnaBase('" + DS + "','PRESTO',{note:'a',eventi:''})");
  m.ctx.offline = true;
  m.el('presto-note').value = 'a mia';
  await salva(m);
  m.ctx.offline = false;
  m.db.eventi = 'EVENTO DEL COLLEGA';
  const b = m.run("_rappBozze[_rappBaseChiave('" + DS + "','PRESTO')]");
  eq(b && b.mio.note, 'a mia', 'senza rete il testo resta in memoria');
  // come apriGiorno: base riletta, poi quella della bozza
  m.run("_rappSegnaBase('" + DS + "','PRESTO',{note:'a',eventi:'EVENTO DEL COLLEGA'})");
  m.run("_rappBase[_rappBaseChiave('" + DS + "','PRESTO')] = _rappBozze[_rappBaseChiave('" + DS + "','PRESTO')].base");
  Object.keys(b.mio).forEach((k) => (m.el('presto-' + k).value = b.mio[k]));
  await salva(m);
  eq([m.db.note, m.db.eventi], ['a mia', 'EVENTO DEL COLLEGA'], 'tornata la rete: restano tutti e due');
  eq(m.run('Object.keys(_rappBozze).length'), 0, 'bozza tolta dopo il salvataggio');
  // vacanze riportate: della persona, non del settore
  const s = fs.readFileSync(dir + '/piano-gestione.js', 'utf8');
  const pz = (n, a) => {
    const i = s.indexOf((a || '') + 'function ' + n + '(');
    return s.slice(i, s.indexOf('\n}\n', i) + 3);
  };
  const righe = [
    { collaboratore: 'Uno', reparto_dip: 'slots', anno: 2027, riporto: 2, vacanze: 5, modificato_il: '2027-01-02' },
    { collaboratore: 'Uno', reparto_dip: 'tavoli', anno: 2027, riporto: 1, vacanze: 5, modificato_il: '2027-01-03' },
    { collaboratore: 'Due', reparto_dip: 'slots', anno: 2027, riporto: null, vacanze: 3 },
  ];
  const sch = fs.readFileSync(dir + '/piano-schede.js', 'utf8');
  const iR = sch.indexOf('function _pianoRigheDellaPersona(');
  const rigaPersona = sch.slice(iR, sch.indexOf('\n}\n', iR) + 3);
  for (const rep of ['slots', 'tavoli']) {
    const c = {
      _pianoCollabInfo: (n) => ({ nome: n, reparto_dip: 'slots' }),
      _pianoAppartieneAlReparto: () => true,
      _pianoReparto: () => rep,
      _repartoDi: (r) => r.reparto_dip,
      secGet: async () => righe,
      Date,
      Number,
      String,
      parseFloat,
    };
    vm.createContext(c);
    vm.runInContext(
      'var _pianoCgfRiporto={},_pianoVacRiporto={};' +
        pz('_pianoRigaRiportoCgf') +
        pz('_pianoRiportoVacanze') +
        rigaPersona +
        pz('_pianoCaricaCgfRiporto', 'async '),
      c,
    );
    await vm.runInContext('_pianoCaricaCgfRiporto(2027)', c);
    eq(
      vm.runInContext("[_pianoRiportoVacanze('Uno',2027),_pianoRiportoVacanze('Due',2027)]", c),
      [5, 3],
      rep + ': vacanze della persona, mai sommate',
    );
    eq(
      vm.runInContext("(_pianoRigaRiportoCgf('Uno',2027)||{}).riporto", c),
      2,
      rep + ': CGF della persona (riga del settore di casa)',
    );
    eq(vm.runInContext("_pianoRigaRiportoCgf('Due',2027)", c), null, rep + ': solo vacanze, nessun riporto CGF');
  }
  console.log(ok + ' passati, ' + ko + ' falliti');
  process.exit(ko ? 1 : 0);
})();

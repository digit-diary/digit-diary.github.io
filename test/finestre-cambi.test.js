// Finestre: «qualcosa e cambiato?» (finestre.js) e rientro a sessione scaduta (auth.js)
const fs = require('fs');
const vm = require('vm');
const path = require('path');
let ko = 0;
const eq = (a, b, m) => {
  const ok = JSON.stringify(a) === JSON.stringify(b);
  if (!ok) ko++;
  console.log((ok ? '  OK  ' : '  FAIL ') + m + (ok ? '' : ' ' + JSON.stringify(a)));
};
const js = (f) => fs.readFileSync(path.join(__dirname, '../js/' + f), 'utf8');

// --- confronto dei campi
const F = { console };
vm.createContext(F);
vm.runInContext(js('finestre.js') + '\n;this.T={_finestraFoto,_finestraCambiata,_finestraObbligatoria};', F);
const campo = (o) =>
  Object.assign({ type: 'text', value: '', className: '', matches: () => true, closest: () => null }, o);
const tasto = (cls) => ({
  className: cls,
  matches: () => false,
  closest: () => null,
  getAttribute: () => null,
});
const c1 = campo({ value: 'Rossi' });
const c2 = campo({ type: 'checkbox', checked: false });
const cerca = campo({ type: 'search', value: '' });
const t1 = tasto('tipo-tag active');
const foto = F.T._finestraFoto({ querySelectorAll: () => [c1, c2, cerca, t1] });
eq(F.T._finestraCambiata(foto), false, 'niente cambiato');
cerca.value = 'abc';
eq(F.T._finestraCambiata(foto), false, 'una ricerca non e un testo da salvare');
c1.value = 'Rossi M';
eq(F.T._finestraCambiata(foto), true, 'testo scritto');
c1.value = 'Rossi';
eq(F.T._finestraCambiata(foto), false, 'testo rimesso com era');
c2.checked = true;
eq(F.T._finestraCambiata(foto), true, 'casella spuntata');
c2.checked = false;
t1.className = 'tipo-tag';
eq(F.T._finestraCambiata(foto), true, 'tipo di evento cambiato');
const box = (t, cod) => ({ textContent: t, querySelector: () => (cod ? {} : null) });
eq(F.T._finestraObbligatoria(box('Benvenuto Rossi! scegli')), true, 'prima password: non si chiude');
eq(F.T._finestraObbligatoria(box('Aggiornata!', true)), true, 'codice di recupero: non si chiude');
eq(F.T._finestraObbligatoria(box('Modifica registrazione')), false, 'finestra normale');

// --- rientro
const mem = () => {
  const m = {};
  return {
    getItem: (k) => (k in m ? m[k] : null),
    setItem: (k, v) => (m[k] = String(v)),
    removeItem: (k) => delete m[k],
    m,
  };
};
function ambiente(o) {
  const chiamate = [];
  const c = {
    console,
    Date,
    localStorage: mem(),
    sessionStorage: mem(),
    document: { getElementById: () => null },
    location: {},
    navigator: {},
    currentReparto: 'slots',
    _loginLockUntil: 0,
    _loginFailCount: 0,
    secureHash: async (p, s) => 'h:' + p + ':' + s,
    sha256: async (p) => 's:' + p,
    setOpToken: (t) => c.sessionStorage.setItem('op_token', t),
    getOperatore: () => c.localStorage.getItem('operatore_corrente') || '',
    isAdmin: () => c.sessionStorage.getItem('is_admin') === '1',
    sbRpc: async (fn, p) => {
      chiamate.push([fn, p]);
      return o[fn] ? o[fn](p, c) : null;
    },
    setTimeout,
  };
  c.window = c;
  vm.createContext(c);
  vm.runInContext(js('auth.js') + '\n;this.T={_rientraVerifica,_personaPaginaAnnota};', c);
  c.chiamate = chiamate;
  return c;
}
const nomi = (c) => c.chiamate.map((x) => x[0]);
(async () => {
  const buono = {
    verify_login: (p) => ({ valid: p.p_hash === 'h:giusta:Rossi', found: true, session_token: 'NUOVO' }),
    validate_op_session: () => ({ valid: true, operatore: 'Rossi', is_admin: false }),
  };
  let c = ambiente(buono);
  c.localStorage.setItem('operatore_corrente', 'Rossi');
  c.sessionStorage.setItem('op_token', 'VECCHIO');
  c.T._personaPaginaAnnota();
  eq((await c.T._rientraVerifica('sbagliata')).errore, 'Password errata per Rossi', 'password sbagliata');
  eq(c.sessionStorage.getItem('op_token'), 'VECCHIO', 'password sbagliata: la sessione non cambia');
  eq((await c.T._rientraVerifica('giusta')).ok, true, 'stessa persona: rientra');
  eq(c.sessionStorage.getItem('op_token'), 'NUOVO', 'vale la sessione nuova');

  c = ambiente(buono);
  c.localStorage.setItem('operatore_corrente', 'Rossi');
  c.T._personaPaginaAnnota();
  c.localStorage.setItem('operatore_corrente', 'Bianchi'); // un altra scheda e entrata con un altro nome
  eq((await c.T._rientraVerifica('giusta')).altra, true, 'altra persona nel browser: si torna all accesso');
  eq(nomi(c), [], 'altra persona: nessuna password mandata al server');

  c = ambiente(
    Object.assign({}, buono, { validate_op_session: () => ({ valid: true, operatore: 'Bianchi', is_admin: false }) }),
  );
  c.localStorage.setItem('operatore_corrente', 'Rossi');
  c.T._personaPaginaAnnota();
  eq((await c.T._rientraVerifica('giusta')).altra, true, 'il server dice un altro nome: non si accetta');
  eq(c.sessionStorage.getItem('op_token'), null, 'il server dice un altro nome: sessione non usata');
  eq(nomi(c).pop(), 'invalidate_op_session', 'il server dice un altro nome: sessione chiusa');

  c = ambiente(
    Object.assign({}, buono, {
      validate_op_session: (p, amb) => {
        amb.localStorage.setItem('operatore_corrente', 'Bianchi'); // cambia mentre si aspetta il server
        return { valid: true, operatore: 'Rossi', is_admin: false };
      },
    }),
  );
  c.localStorage.setItem('operatore_corrente', 'Rossi');
  c.T._personaPaginaAnnota();
  eq((await c.T._rientraVerifica('giusta')).altra, true, 'nome cambiato durante l attesa: non si accetta');

  c = ambiente({
    verify_master_pwd: (p) => ({ valid: p.p_hash === 'h:master:__master__', session_token: 'ADM' }),
    validate_op_session: () => ({ valid: true, operatore: 'Admin', is_admin: true }),
  });
  c.localStorage.setItem('operatore_corrente', 'Admin');
  c.sessionStorage.setItem('is_admin', '1');
  c.T._personaPaginaAnnota();
  eq((await c.T._rientraVerifica('master')).ok, true, 'amministratore: password principale');
  eq(c.sessionStorage.getItem('admin_token'), 'ADM', 'amministratore: anche il suo token');
  eq(nomi(c).includes('verify_login'), false, 'amministratore: mai l accesso da operatore');

  c = ambiente({});
  c.localStorage.setItem('operatore_corrente', 'Rossi');
  c.T._personaPaginaAnnota();
  eq(/non risponde/.test((await c.T._rientraVerifica('x')).errore), true, 'rete assente: lo dice');
  c = ambiente({ verify_login: () => ({ valid: false, found: true }) });
  c.localStorage.setItem('operatore_corrente', 'Rossi');
  c.T._personaPaginaAnnota();
  for (let i = 0; i < 5; i++) await c.T._rientraVerifica('x');
  eq(/Troppi tentativi/.test((await c.T._rientraVerifica('x')).errore), true, 'cinque errori: si aspetta');
  console.log(ko ? ko + ' falliti' : 'tutti passati');
  process.exit(ko ? 1 : 0);
})();

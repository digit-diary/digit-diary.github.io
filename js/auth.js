/**
 * Diario Collaboratori · Casino Lugano SA
 * © 2026 Suisse Prestige Sagl, Via Rinaldo Simen 18, 6900 Lugano, Svizzera. Tutti i diritti riservati.
 * Uso consentito solo con licenza (vedi il file LICENZA).
 * File: auth.js
 * Autenticazione: login, password, sessioni, biometrico
 */

// SENZA RETE O CON IL SERVER FERMO (22/12/2026): prima il pulsante Accedi non diceva niente (la
// chiamata lanciava un errore che nessuno leggeva) e, con il server in errore, diceva «password
// errata» e contava un tentativo sbagliato.
const SENZA_RETE = 'Connessione assente: controlla la rete e riprova.';
async function checkPwd() {
  const err = document.getElementById('login-error');
  try {
    await _checkPwdEsegui();
    // avvio rimasto a meta per la rete (vedi _avvioSenzaRete): ora che si e dentro si riparte
    if (window._avvioIncompleto && document.getElementById('login-overlay').classList.contains('hidden'))
      location.reload();
  } catch (e) {
    console.error('Accesso', e);
    const rete = _erroreDiRete(e);
    const testo = rete ? SENZA_RETE : 'Accesso non riuscito: ' + erroreInChiaro((e && e.message) || e);
    err.textContent = testo;
    // l errore e arrivato dopo l ingresso (caricamento dei dati)
    if (document.getElementById('login-overlay').classList.contains('hidden')) toastErrore(testo, 9000);
  }
}
function _erroreDiRete(e) {
  return (
    !!(e && e.rete) || /Failed to fetch|NetworkError|Load failed|Network request failed/i.test((e && e.message) || '')
  );
}
// la verifica della password: null senza risposta valida vuol dire server in errore, non password errata
async function _rpcAccesso(fn, params) {
  const r = await sbRpc(fn, params);
  if (r === null && _sbUltimoErrore && _sbUltimoErrore.fn === fn) {
    const e = new Error('il server non risponde (errore ' + _sbUltimoErrore.status + '), riprova fra poco');
    e.dalServer = true;
    throw e;
  }
  return r;
}
async function _checkPwdEsegui() {
  const nome = document.getElementById('login-nome').value.trim(),
    v = document.getElementById('pwd-input').value,
    err = document.getElementById('login-error');
  // Rate limiting client-side
  if (_loginLockUntil && Date.now() < _loginLockUntil) {
    const secs = Math.ceil((_loginLockUntil - Date.now()) / 1000);
    err.textContent = 'Troppi tentativi. Riprova tra ' + secs + 's';
    return;
  }
  // la vecchia impronta SHA-256 (senza sale) si manda SOLO se il database la chiede
  // (serve_legacy: operatore che non e ancora entrato dopo il passaggio alla nuova)
  // Try individual operator login first
  if (nome) {
    const opH = await secureHash(v, nome);
    let res = await _rpcAccesso('verify_login', { p_nome: nome, p_hash: opH });
    if (res && res.serve_legacy)
      res = await _rpcAccesso('verify_login', { p_nome: nome, p_hash: opH, p_legacy_hash: await sha256(v) });
    if (res && res.locked) {
      err.textContent = 'Troppi tentativi. Riprova tra 1 minuto';
      return;
    }
    if (res && res.valid) {
      _loginFailCount = 0;
      localStorage.setItem('operatore_corrente', nome);
      localStorage.setItem('diario_auth_ts', String(Date.now()));
      sessionStorage.setItem('bio_verified', '1');
      sessionStorage.setItem('session_active', '1');
      sessionStorage.setItem('diario_auth', '1');
      sessionStorage.removeItem('is_admin');
      sessionStorage.removeItem('admin_token');
      if (res.session_token) setOpToken(res.session_token);
      _personaPaginaAnnota(true);
      document.getElementById('login-overlay').classList.add('hidden');
      document.getElementById('operatore-display').textContent = 'Operatore: ' + nome;
      var loginSettore = document.getElementById('login-settore');
      const _settoreScelto = loginSettore ? loginSettore.value : '';
      currentReparto = settoreDopoAccesso(nome, _settoreScelto) || currentReparto;
      _ricordaSettore(true);
      applicaTemaOperatore();
      registraPushSubscription();
      await loadAll();
      if (!datiCache.length && nome) {
        console.warn('Login: dati vuoti, rinnovo token...');
        if (await _renewToken()) await loadAll();
      }
      _settoreSceltoDopoCaricamento(nome, _settoreScelto);
      _initNoteRealtime();
      applicaVisibilita();
      // dopo l accesso si apre la Home (decisione del titolare 23.10, A27)
      switchPage('dashboard');
      _renderPostLogin();
      if (res.deve_cambiare_pwd) setTimeout(() => forzaCambioPwdOperatore(nome), 300);
      else {
        setTimeout(() => mostraNoteNonLette(), 500);
        setTimeout(() => mostraPromemoriaLogin(), 1200);
        setTimeout(() => mostraConsegnaLogin(), 1800);
        setTimeout(checkQrHash, 800);
        setTimeout(() => offriBiometrico(), 600);
      }
      return;
    }
    if (res && res.found) {
      _loginFailCount++;
      if (_loginFailCount >= 5) {
        _loginLockUntil = Date.now() + 30000;
        _loginFailCount = 0;
      }
      err.textContent = 'Password errata per ' + nome;
      document.getElementById('pwd-input').value = '';
      document.getElementById('pwd-input').focus();
      setTimeout(() => (err.textContent = ''), 2500);
      return;
    }
  }
  // Fallback: master password (admin) - salt sempre __master__
  const masterH = await secureHash(v, '__master__');
  let masterRes = await _rpcAccesso('verify_master_pwd', { p_hash: masterH });
  if (masterRes && masterRes.serve_legacy)
    masterRes = await _rpcAccesso('verify_master_pwd', { p_hash: masterH, p_legacy_hash: await sha256(v) });
  if (masterRes && masterRes.locked) {
    err.textContent = 'Troppi tentativi. Riprova tra 1 minuto';
    return;
  }
  if (masterRes && masterRes.valid) {
    _loginFailCount = 0;
    document.getElementById('login-overlay').classList.add('hidden');
    localStorage.setItem('diario_auth_ts', String(Date.now()));
    sessionStorage.setItem('bio_verified', '1');
    sessionStorage.setItem('session_active', '1');
    sessionStorage.setItem('diario_auth', '1');
    sessionStorage.setItem('is_admin', '1');
    if (masterRes.session_token) {
      sessionStorage.setItem('admin_token', masterRes.session_token);
      setOpToken(masterRes.session_token);
    }
    var loginSettore = document.getElementById('login-settore');
    if (loginSettore && loginSettore.value) currentReparto = loginSettore.value;
    _ricordaSettore(true);
    if (nome) {
      localStorage.setItem('operatore_corrente', nome);
      document.getElementById('operatore-display').textContent = 'Operatore: ' + nome;
    } else {
      localStorage.setItem('operatore_corrente', 'Admin');
      document.getElementById('operatore-display').textContent = 'Admin';
    }
    _personaPaginaAnnota(true);
    await loadAll();
    if (!datiCache.length && getOperatore()) {
      console.warn('Admin login: dati vuoti, rinnovo token...');
      if (await _renewToken()) await loadAll();
    }
    _initNoteRealtime();
    applicaTemaOperatore();
    renderOperatoriUI();
    renderCampiRapportoUI();
    document.getElementById('tab-registro').style.display = '';
    applicaVisibilita();
    registraPushSubscription();
    // dopo l accesso si apre la Home (decisione del titolare 23.10, A27)
    switchPage('dashboard');
    _renderPostLogin();
    setTimeout(() => mostraNoteNonLette(), 500);
    setTimeout(() => mostraPromemoriaLogin(), 1200);
    setTimeout(() => mostraConsegnaLogin(), 1800);
    setTimeout(checkQrHash, 800);
  } else {
    _loginFailCount++;
    if (_loginFailCount >= 5) {
      _loginLockUntil = Date.now() + 30000;
      _loginFailCount = 0;
    }
    err.textContent = nome ? 'Operatore non trovato o password errata' : 'Password errata';
    document.getElementById('pwd-input').value = '';
    document.getElementById('pwd-input').focus();
    setTimeout(() => (err.textContent = ''), 2500);
  }
}
// SESSIONE SCADUTA: SI RIENTRA SENZA RICARICARE (22/12/2026). Prima «Rientra» riportava alla
// schermata di accesso e la modifica aperta andava persa. Ora la password si chiede sopra la
// pagina, che resta com e. Sicurezza:
//  - si chiede la password della STESSA persona di questa pagina, con gli stessi controlli
//    dell accesso (tentativi contati qui e dal server);
//  - la sessione nuova si accetta solo se il server dice che e di quella persona;
//  - per entrare con un altro nome si torna all accesso e la pagina si ricarica: sullo schermo
//    ci sono dati caricati con i permessi di chi c era prima.
// Chi sta usando questa pagina: si annota al caricamento dei dati (api.js). Il nome salvato nel
// browser non basta, un altra scheda puo averlo cambiato.
function _personaPaginaAnnota(nuovoAccesso) {
  if (nuovoAccesso || !window._personaPagina)
    window._personaPagina = { nome: getOperatore(), admin: isAdmin(), settore: currentReparto };
}
// true se nel browser risulta ancora la persona di questa pagina
function _personaPaginaUguale() {
  const p = window._personaPagina;
  return !!p && p.nome === getOperatore() && p.admin === isAdmin();
}
// Verifica la password e, solo se tutto torna, mette la sessione nuova.
// Risponde { ok } oppure { errore } (da mostrare) oppure { altra: true } (serve l accesso).
async function _rientraVerifica(password) {
  const p = window._personaPagina;
  if (!_personaPaginaUguale()) return { altra: true };
  if (_loginLockUntil && Date.now() < _loginLockUntil)
    return { errore: 'Troppi tentativi. Riprova tra ' + Math.ceil((_loginLockUntil - Date.now()) / 1000) + 's' };
  const chiama = (param) =>
    p.admin
      ? sbRpc('verify_master_pwd', { p_hash: param.h, ...(param.l ? { p_legacy_hash: param.l } : {}) })
      : sbRpc('verify_login', { p_nome: p.nome, p_hash: param.h, ...(param.l ? { p_legacy_hash: param.l } : {}) });
  const h = await secureHash(password, p.admin ? '__master__' : p.nome);
  let res = await chiama({ h: h });
  if (res && res.serve_legacy) res = await chiama({ h: h, l: await sha256(password) });
  if (!res) return { errore: 'Il server non risponde: controlla la connessione e riprova' };
  if (res.locked) return { errore: 'Troppi tentativi. Riprova tra 1 minuto' };
  if (!res.valid || !res.session_token) {
    _loginFailCount++;
    if (_loginFailCount >= 5) {
      _loginLockUntil = Date.now() + 30000;
      _loginFailCount = 0;
    }
    return { errore: p.admin ? 'Password principale errata' : 'Password errata per ' + p.nome };
  }
  // di chi e la sessione appena creata? Lo dice il server, non il browser
  const v = await sbRpc('validate_op_session', { p_token: res.session_token });
  const giusta = v && v.valid && (p.admin ? v.is_admin === true : v.operatore === p.nome && !v.is_admin);
  // mentre il server rispondeva un altra scheda puo essere entrata con un altro nome
  if (!giusta || !_personaPaginaUguale()) {
    sbRpc('invalidate_op_session', { p_token: res.session_token });
    return giusta || (v && v.valid) ? { altra: true } : { errore: 'Sessione non confermata dal server: riprova' };
  }
  _loginFailCount = 0;
  setOpToken(res.session_token);
  if (p.admin) sessionStorage.setItem('admin_token', res.session_token);
  else sessionStorage.removeItem('admin_token');
  localStorage.setItem('diario_auth_ts', String(Date.now()));
  sessionStorage.setItem('session_active', '1');
  sessionStorage.setItem('bio_verified', '1');
  sessionStorage.setItem('diario_auth', '1');
  window._sessioneScadutaAvvisata = false;
  return { ok: true, deveCambiare: !p.admin && !!res.deve_cambiare_pwd };
}
let _rientroAperto = null;
function rientraSessione() {
  if (_rientroAperto) return _rientroAperto;
  if (!_personaPaginaUguale()) {
    // in un altra scheda e entrata un altra persona: qui non si puo continuare
    _rientroAperto = mostraAvviso(
      'La sessione è scaduta e su questo computer è entrata un’altra persona. Copia il testo che ti serve: con OK si torna all’accesso.',
      { titolo: 'Sessione scaduta' },
    ).then(() => {
      _rientroAperto = null;
      // la sessione dell altra persona non si tocca: si ricarica e basta
      location.reload();
    });
    return _rientroAperto;
  }
  const turno = _finestraCoda.then(() => _rientroFinestra());
  _finestraCoda = turno.catch(() => {});
  _rientroAperto = turno.finally(() => (_rientroAperto = null));
  return _rientroAperto;
}
function _rientroFinestra() {
  // mentre la finestra aspettava il suo turno la sessione puo essere gia tornata buona
  if (!window._sessioneFinita) return Promise.resolve(true);
  const barra = document.getElementById('rientro-barra');
  if (barra) barra.remove();
  const p = window._personaPagina;
  return new Promise((fine) => {
    const velo = document.createElement('div');
    velo.className = 'finestra-velo';
    velo.innerHTML =
      '<form class="finestra-box" role="dialog" aria-modal="true" aria-labelledby="rientro-titolo">' +
      '<h3 id="rientro-titolo">Sessione scaduta</h3><div class="finestra-testo">Scrivi ' +
      (p.admin ? 'la password principale' : 'la password di <strong>' + escP(p.nome) + '</strong>') +
      ' per continuare. Quello che stavi scrivendo resta sulla pagina.</div>' +
      '<input type="text" name="username" autocomplete="username" value="' +
      escP(p.nome) +
      '" hidden>' +
      '<input type="password" class="finestra-campo" id="rientro-pwd" autocomplete="current-password" aria-label="Password" aria-describedby="rientro-errore">' +
      '<div id="rientro-errore" class="pwd-modal-error" role="alert"></div>' +
      '<div class="finestra-pulsanti"><button type="button" class="finestra-no" data-r="altro">Cambia persona</button>' +
      '<button type="button" class="finestra-no" data-r="dopo">Più tardi</button><button type="submit" class="finestra-ok">Rientra</button></div></form>';
    const prima = document.activeElement;
    const campo = velo.querySelector('#rientro-pwd');
    const err = velo.querySelector('#rientro-errore');
    const ok = velo.querySelector('.finestra-ok');
    let inCorso = false;
    const chiudi = (esito) => {
      document.removeEventListener('keydown', tasti, true);
      campo.value = '';
      velo.remove();
      try {
        if (prima && prima.isConnected) prima.focus({ preventScroll: true });
      } catch (e) {}
      if (!esito) _rientroBarra();
      fine(esito);
    };
    const tasti = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (!inCorso) chiudi(false);
      } else if (e.key === 'Tab') {
        const el = [campo, ...velo.querySelectorAll('button')].filter((x) => !x.disabled);
        const i = el.indexOf(document.activeElement);
        e.preventDefault();
        e.stopPropagation();
        el[(i + (e.shiftKey ? -1 : 1) + el.length) % el.length].focus();
      } else if (velo.contains(document.activeElement)) e.stopPropagation();
    };
    velo.querySelector('form').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (inCorso) return;
      if (!campo.value) {
        err.textContent = 'Scrivi la password';
        return;
      }
      inCorso = true;
      ok.disabled = true;
      err.textContent = '';
      const r = await _rientraVerifica(campo.value).catch(() => ({
        errore: 'Il server non risponde: controlla la connessione e riprova',
      }));
      inCorso = false;
      ok.disabled = false;
      if (r.ok) {
        chiudi(true);
        toast('Sei rientrato: ora puoi salvare', 5000);
        if (r.deveCambiare) _rientroCambioPassword(p.nome);
        return;
      }
      if (r.altra) {
        chiudi(false);
        rientraSessione();
        return;
      }
      err.textContent = r.errore;
      campo.value = '';
      campo.focus();
    });
    velo.querySelector('[data-r="dopo"]').addEventListener('click', () => !inCorso && chiudi(false));
    velo.querySelector('[data-r="altro"]').addEventListener('click', () => {
      if (inCorso) return;
      chiudi(false);
      chiediConferma('La pagina si ricarica e il testo non ancora salvato va perso.', {
        titolo: 'Cambiare persona?',
        ok: 'Vai all’accesso',
      }).then((si) => si && esci());
    });
    document.addEventListener('keydown', tasti, true);
    document.body.appendChild(velo);
    campo.focus();
  });
}
// «Piu tardi»: un pulsante resta in vista, altrimenti non c era piu modo di rientrare
function _rientroBarra() {
  if (document.getElementById('rientro-barra')) return;
  const d = document.createElement('div');
  d.id = 'rientro-barra';
  d.setAttribute('role', 'status');
  d.innerHTML =
    '<span><i class="icx icx-avviso"></i> Sessione scaduta: le modifiche non si salvano</span><button type="button" class="btn-secondario">Rientra</button>';
  d.querySelector('button').onclick = () => rientraSessione();
  document.body.appendChild(d);
}
// password provvisoria data dall amministratore: va cambiata, ma senza coprire la finestra
// che si stava compilando
function _rientroCambioPassword(nome) {
  const m = document.getElementById('pwd-modal');
  if (m && !m.classList.contains('hidden')) {
    setTimeout(() => _rientroCambioPassword(nome), 1500);
    return;
  }
  forzaCambioPwdOperatore(nome);
}
async function eseguiPrimoCambio() {
  const p1 = document.getElementById('new-pwd-1').value,
    p2 = document.getElementById('new-pwd-2').value,
    err = document.getElementById('pwd-modal-error');
  if (regolaPassword(p1)) {
    err.textContent = regolaPassword(p1);
    return;
  }
  if (p1 !== p2) {
    err.textContent = 'Non coincidono';
    return;
  }
  // solo l impronta nuova (PBKDF2): la vecchia SHA-256 non si salva piu
  const nhV2 = await secureHash(p1, '__master__'),
    nc = genCode();
  // il codice di recupero si mostra SOLO se il database l ha salvato: un codice
  // mostrato ma non salvato non servirebbe a nulla il giorno che serve
  try {
    await _rpcConEsito('setup_master_pwd', {
      p_default_hash: DEFAULT_PWD_HASH,
      p_new_hash: null,
      p_new_recovery: nc,
      p_new_hash_v2: nhV2,
    });
  } catch (e) {
    err.textContent = 'Password NON salvata: ' + (e.message || e);
    return;
  }
  document.getElementById('pwd-modal-content').innerHTML =
    '<h3>Password impostata!</h3><div class="recovery-code-box"><div class="code">' +
    nc +
    '</div><small>Salvalo in un posto sicuro.</small></div><div class="pwd-modal-btns"><button class="btn-modal-ok" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\');chiediOperatore()">OK</button></div>';
  toast('Password impostata!');
}
function cambiaPassword() {
  const b = document.getElementById('pwd-modal-content');
  b.innerHTML =
    '<h3>Cambia password</h3><p>Inserisci la password attuale</p><div class="pwd-field"><label>Password attuale</label><input type="password" id="old-pwd"></div><div class="pwd-field"><label>Nuova password (' +
    PASSWORD_REGOLA +
    ')</label><input type="password" id="new-pwd-1"></div><div class="pwd-field"><label>Conferma</label><input type="password" id="new-pwd-2"></div><div class="pwd-modal-btns"><button class="btn-modal-cancel" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">Annulla</button><button class="btn-modal-ok" onclick="eseguiCambioPwd()">Conferma</button></div><div class="pwd-modal-error" id="pwd-modal-error"></div>';
  document.getElementById('pwd-modal').classList.remove('hidden');
}
async function eseguiCambioPwd() {
  const o = document.getElementById('old-pwd').value,
    p1 = document.getElementById('new-pwd-1').value,
    p2 = document.getElementById('new-pwd-2').value,
    err = document.getElementById('pwd-modal-error');
  if (regolaPassword(p1)) {
    err.textContent = regolaPassword(p1);
    return;
  }
  if (p1 !== p2) {
    err.textContent = 'Non coincidono';
    return;
  }
  // la vecchia impronta SHA-256 non serve: chi e entrato ha gia quella nuova
  const oh = await secureHash(o, '__master__'),
    nh = await secureHash(p1, '__master__'),
    nc = genCode();
  const res = await sbRpc('change_master_pwd', {
    p_old_hash: oh,
    p_new_hash: nh,
    p_new_recovery: nc,
    p_token: getAdminToken(),
  });
  if (!res || !res.success) {
    err.textContent = 'Password attuale errata';
    return;
  }
  document.getElementById('pwd-modal-content').innerHTML =
    '<h3>Aggiornata!</h3><div class="recovery-code-box"><div class="code">' +
    nc +
    '</div><small>Nuovo codice di recupero.</small></div><div class="pwd-modal-btns"><button class="btn-modal-ok" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">OK</button></div>';
  toast('Password aggiornata!');
}
async function recuperoPassword() {
  const rc = await sbRpc('has_recovery_code');
  if (!rc || !rc.exists) {
    document.getElementById('login-error').textContent = 'Nessun codice di recupero';
    setTimeout(() => (document.getElementById('login-error').textContent = ''), 3000);
    return;
  }
  const b = document.getElementById('pwd-modal-content');
  b.innerHTML =
    '<h3>Recupero</h3><div class="pwd-field"><label>Codice recupero</label><input type="text" id="recovery-input" style="text-transform:uppercase;letter-spacing:.2em;text-align:center"></div><div class="pwd-field"><label>Nuova password (' +
    PASSWORD_REGOLA +
    ')</label><input type="password" id="new-pwd-1"></div><div class="pwd-field"><label>Conferma</label><input type="password" id="new-pwd-2"></div><div class="pwd-modal-btns"><button class="btn-modal-cancel" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">Annulla</button><button class="btn-modal-ok" onclick="eseguiRecupero()">Reimposta</button></div><div class="pwd-modal-error" id="pwd-modal-error"></div>';
  document.getElementById('pwd-modal').classList.remove('hidden');
}
async function eseguiRecupero() {
  const c = document.getElementById('recovery-input').value.toUpperCase().trim(),
    p1 = document.getElementById('new-pwd-1').value,
    p2 = document.getElementById('new-pwd-2').value,
    err = document.getElementById('pwd-modal-error');
  if (regolaPassword(p1)) {
    err.textContent = regolaPassword(p1);
    return;
  }
  if (p1 !== p2) {
    err.textContent = 'Non coincidono';
    return;
  }
  const nhV2 = await secureHash(p1, '__master__'),
    nc = genCode();
  const res = await sbRpc('recovery_master_pwd', {
    p_code: c,
    p_new_hash: null,
    p_new_recovery: nc,
    p_new_hash_v2: nhV2,
  });
  if (!res || !res.success) {
    err.textContent = 'Codice errato';
    return;
  }
  document.getElementById('pwd-modal-content').innerHTML =
    '<h3>Reimpostata!</h3><div class="recovery-code-box"><div class="code">' +
    nc +
    '</div></div><div class="pwd-modal-btns"><button class="btn-modal-ok" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">OK</button></div>';
  toast('Password reimpostata!');
}

// OPERATORE
function chiediOperatore() {
  const nomi = [
    ...new Set([
      ...operatoriSalvati,
      ...operatoriAuthCache.map((o) => o.nome),
      ...datiCache.map((e) => e.operatore).filter(Boolean),
    ]),
  ].sort();
  document.getElementById('operatore-modal-content').innerHTML =
    '<h3>Chi sei?</h3><p>Seleziona o inserisci il tuo nome (per tracciare chi inserisce)</p><div class="pwd-field"><label>Nome operatore</label><input type="text" id="inp-operatore" list="op-list" placeholder="Il tuo nome..."><datalist id="op-list">' +
    nomi.map((n) => '<option value="' + escP(n).replace(/"/g, '&quot;') + '">').join('') +
    '</datalist></div><div class="pwd-modal-btns"><button class="btn-modal-ok" onclick="confermaOperatore()">Conferma</button></div>';
  document.getElementById('operatore-modal').classList.remove('hidden');
  setTimeout(() => document.getElementById('inp-operatore').focus(), 100);
}
function confermaOperatore() {
  const n = document.getElementById('inp-operatore').value.trim();
  if (!n) {
    toast('Inserisci un nome');
    return;
  }
  localStorage.setItem('operatore_corrente', n);
  _personaPaginaAnnota(true);
  sessionStorage.removeItem('bio_verified');
  chiudiTuttiModali();
  document.getElementById('operatore-display').textContent = 'Operatore: ' + n;
  setTimeout(() => mostraNoteNonLette(), 500);
}
function chiudiTuttiModali() {
  ['pwd-modal', 'operatore-modal', 'modal-overlay', 'profilo-modal', 'note-modal'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.classList.add('hidden');
  });
}
function forzaCambioPwdOperatore(nome) {
  const b = document.getElementById('pwd-modal-content');
  b.innerHTML =
    '<h3>Benvenuto ' +
    escP(nome) +
    '!</h3><p>Per sicurezza, scegli una nuova password personale.</p><div class="pwd-field"><label>Nuova password (' +
    PASSWORD_REGOLA +
    ')</label><input type="password" id="op-new-pwd-1"></div><div class="pwd-field"><label>Conferma password</label><input type="password" id="op-new-pwd-2"></div><div class="pwd-modal-btns"><button class="btn-modal-ok" onclick="eseguiForzaCambioPwdOp(\'' +
    _jsArg(nome) +
    '\')">Imposta</button></div><div class="pwd-modal-error" id="pwd-modal-error"></div>';
  document.getElementById('pwd-modal').classList.remove('hidden');
  setTimeout(() => document.getElementById('op-new-pwd-1').focus(), 100);
}
async function eseguiForzaCambioPwdOp(nome) {
  const p1 = document.getElementById('op-new-pwd-1').value,
    p2 = document.getElementById('op-new-pwd-2').value,
    err = document.getElementById('pwd-modal-error');
  if (regolaPassword(p1)) {
    err.textContent = regolaPassword(p1);
    return;
  }
  if (p1 !== p2) {
    err.textContent = 'Le password non coincidono';
    return;
  }
  const nh = await secureHash(p1, nome);
  try {
    // la sessione della persona stessa (appena entrata con la password provvisoria)
    await _rpcConEsito('force_change_pwd', {
      p_nome: nome,
      p_new_hash: nh,
      p_deve_cambiare: false,
      p_token: getOpToken(),
    });
    document.getElementById('pwd-modal-content').innerHTML =
      '<h3>Password impostata!</h3><p style="text-align:center;color:var(--muted)">Da ora accedi con la tua nuova password.</p><div class="pwd-modal-btns"><button class="btn-modal-ok" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\');mostraNoteNonLette()">OK</button></div>';
    toast('Password personale impostata!');
  } catch (e) {
    err.textContent = 'Password NON salvata: ' + (e.message || e);
  }
}
async function esci() {
  // il rapporto scritto negli ultimi secondi si salva prima di uscire (al massimo 4 s)
  if (typeof flushRapportoSave === 'function')
    await Promise.race([flushRapportoSave(), new Promise((x) => setTimeout(x, 4000))]).catch(() => {});
  const tk = getOpToken() || getAdminToken();
  if (tk) {
    // La sessione va chiusa sul server PRIMA del reload: senza attesa il
    // ricaricamento interrompeva le chiamate e il token restava valido.
    // Si aspetta al massimo 1,5 s, poi si esce comunque.
    await Promise.race([
      Promise.allSettled([
        sbRpc('invalidate_op_session', { p_token: tk }),
        sbRpc('invalidate_admin_session', { p_token: tk }),
      ]),
      new Promise((r) => setTimeout(r, 1500)),
    ]);
  }
  // FIX BUG #20: cleanup polling interval e canale realtime al logout
  if (window._notePollingId) {
    clearInterval(window._notePollingId);
    window._notePollingId = null;
  }
  if (_noteChannel) {
    try {
      _noteChannel.unsubscribe();
    } catch (e) {}
    _noteChannel = null;
  }
  // Pulisci TUTTO: sessione, operatore, pagina, cache
  localStorage.removeItem('diario_auth_ts');
  localStorage.removeItem('pagina_corrente');
  localStorage.removeItem('operatore_corrente');
  sessionStorage.removeItem('is_admin');
  sessionStorage.removeItem('admin_token');
  sessionStorage.removeItem('op_token');
  sessionStorage.removeItem('diario_auth');
  sessionStorage.removeItem('session_active');
  sessionStorage.removeItem('bio_verified');
  sessionStorage.removeItem('note_popup_shown');
  // Svuota cache in memoria
  noteColleghiCache = [];
  datiCache = [];
  moduliCache = [];
  logCache = [];
  maisonCache = [];
  maisonAnonCache = [];
  promemoriaCache = [];
  consegneCache = [];
  speseExtraCache = [];
  speseExtraAnonCache = [];
  regaliCache = [];
  noteClientiCache = [];
  scadenzeCache = [];
  inventarioCache = [];
  location.reload();
}
// FACE ID / TOUCH ID (WebAuthn)
async function biometricAvailable() {
  if (!window.PublicKeyCredential) return false;
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch (e) {
    return false;
  }
}
function getBioName() {
  var ua = navigator.userAgent || '';
  if (/iPhone/.test(ua)) {
    var h = window.screen.height;
    return h >= 812 ? 'Face ID' : 'Touch ID';
  }
  // iPad (anche quelli che si presentano come Mac): con Face ID o Touch ID secondo il modello
  if (/iPad|Macintosh/.test(ua) && navigator.maxTouchPoints > 0) return 'Face ID / Touch ID';
  if (/Mac/.test(ua)) return 'Touch ID';
  if (/Android/.test(ua)) return 'Sblocco biometrico';
  if (/Windows/.test(ua)) return 'Windows Hello';
  // altri dispositivi: nome generico (prima "Face ID / Touch ID" anche dove non esistono, C32)
  return 'Accesso biometrico';
}
// "Attiva" delle Impostazioni (C32): prima chiamava offriBiometrico, che usciva in silenzio
// senza autenticatore o se in passato si era risposto "No grazie"
async function attivaBiometricoDaImpostazioni() {
  if (!(await biometricAvailable())) {
    toastErrore(
      getBioName() + ' non disponibile: su questo dispositivo non c’è un autenticatore (impronta, volto o PIN)',
    );
    return;
  }
  var op = getOperatore();
  if (!op) {
    toast('Accedi prima con la password');
    return;
  }
  localStorage.removeItem('bio_declined_' + op);
  if (_hasBioForCurrentOp()) {
    toast(getBioName() + ' è già attivo per ' + op);
    return;
  }
  await offriBiometrico();
}
async function offriBiometrico() {
  if (!(await biometricAvailable())) return;
  if (_hasBioForCurrentOp()) return;
  var op = getOperatore();
  if (!op) return;
  // Se l'operatore ha gia rifiutato, non chiedere piu
  if (localStorage.getItem('bio_declined_' + op)) return;
  var b = document.getElementById('pwd-modal-content');
  var bn = getBioName();
  b.innerHTML =
    '<h3>Attivare ' +
    bn +
    '?</h3><p style="color:var(--muted);font-size:var(--fs-md,.875rem)">Accedi più velocemente la prossima volta senza inserire la password.</p><div class="pwd-modal-btns"><button class="btn-modal-cancel" onclick="localStorage.setItem(\'bio_declined_\'+getOperatore(),\'1\');document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">No grazie</button><button class="btn-modal-ok" onclick="registraBiometrico()">Attiva</button></div>';
  document.getElementById('pwd-modal').classList.remove('hidden');
}
async function registraBiometrico() {
  try {
    var op = getOperatore();
    if (!op) {
      toast('Nessun operatore');
      return;
    }
    // Se esiste bio di un altro operatore, chiedi conferma prima di sovrascrivere
    var existing = localStorage.getItem('webauthn_cred');
    if (existing) {
      var exOp = JSON.parse(existing).op;
      if (
        exOp !== op &&
        !(await chiediConferma(
          getBioName() + ' è attivo per ' + exOp + ' su questo dispositivo. Sostituire con il tuo?',
        ))
      )
        return;
    }
    var userId = new TextEncoder().encode(op);
    var cred = await navigator.credentials.create({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        rp: { name: identita().programma, id: location.hostname },
        user: { id: userId, name: op, displayName: op },
        pubKeyCredParams: [
          { alg: -7, type: 'public-key' },
          { alg: -257, type: 'public-key' },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred',
        },
        timeout: 60000,
      },
    });
    var credId = btoa(String.fromCharCode.apply(null, new Uint8Array(cred.rawId)));
    // SEGRETO DEL DISPOSITIVO: creato qui, resta solo su questo dispositivo;
    // il server conserva la sua impronta. All'accesso biometrico il server
    // rilascia la sessione SOLO se l'impronta coincide: prima bastava il nome.
    var segreto = Array.from(crypto.getRandomValues(new Uint8Array(32)))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    var impronta = await secureHash(segreto, op);
    await _rpcSicura('set_bio_device', {
      p_token: getOpToken(),
      p_impronta: impronta,
      p_nome_dispositivo: (navigator.platform || '') + ' ' + (navigator.userAgent || '').substring(0, 60),
    });
    localStorage.setItem('webauthn_cred', JSON.stringify({ id: credId, op: op, v: 4, segreto: segreto }));
    localStorage.removeItem('bio_declined_' + op);
    document.getElementById('pwd-modal').classList.add('hidden');
    toast(getBioName() + ' attivato!');
  } catch (e) {
    document.getElementById('pwd-modal').classList.add('hidden');
    if (e && e.dalDatabase) toastErrore('Attivazione non riuscita: ' + (e.message || ''));
    else if (e && e.name === 'NotAllowedError')
      toast(getBioName() + ' non attivato: richiesta annullata o scaduta, puoi riprovare dalle Impostazioni');
    else toastErrore(getBioName() + ' non disponibile su questo dispositivo');
  }
}
// Impronta del dispositivo biometrico registrato per 'op' (null se non c'e').
// La usa anche il rinnovo automatico della sessione (realtime.js).
async function _bioImprontaLocale(op) {
  try {
    var stored = JSON.parse(localStorage.getItem('webauthn_cred') || 'null');
    if (!stored || stored.op !== op || !stored.segreto) return null;
    return await secureHash(stored.segreto, op);
  } catch (e) {
    return null;
  }
}
// Motivo dell'ultimo rifiuto biometrico, per dare all'operatore un messaggio
// preciso invece del generico "Autenticazione fallita"
var _bioRifiuto = '';
async function loginBiometrico() {
  _bioRifiuto = '';
  try {
    var stored = JSON.parse(localStorage.getItem('webauthn_cred'));
    if (!stored) return false;
    // Rimuovi credenziali vecchie PRIMA di tentare: dalla versione 4 il
    // dispositivo ha un segreto verificato dal server, le precedenti no
    if (!stored.v || stored.v < 4) {
      localStorage.removeItem('webauthn_cred');
      _bioRifiuto =
        getBioName() + ' va riattivato dalle Impostazioni (nuovo sistema di verifica): accedi con la password';
      return false;
    }
    // Si chiede SOLO la credenziale registrata e si controlla che sia quella
    // usata: senza allowCredentials e senza confronto del rawId, una passkey
    // di un altro operatore rimasta sul dispositivo apriva la sessione
    var storedId = Uint8Array.from(atob(stored.id), (c) => c.charCodeAt(0));
    var cred = await navigator.credentials.get({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        rpId: location.hostname,
        allowCredentials: [{ type: 'public-key', id: storedId }],
        userVerification: 'required',
        timeout: 60000,
      },
    });
    var usataId = btoa(String.fromCharCode.apply(null, new Uint8Array(cred.rawId)));
    if (usataId !== stored.id) {
      _bioRifiuto = 'Credenziale biometrica diversa da quella registrata: accedi con la password';
      return false;
    }
    return true;
  } catch (e) {
    if (e.name !== 'NotAllowedError') {
      localStorage.removeItem('webauthn_cred');
    }
    return false;
  }
}
async function tentaBiometrico() {
  var ok = await loginBiometrico();
  if (ok) {
    var stored = JSON.parse(localStorage.getItem('webauthn_cred'));
    // Sicurezza: verifica che la credenziale sia dell'operatore atteso
    var expectedOp = localStorage.getItem('operatore_corrente');
    if (expectedOp && stored.op !== expectedOp) {
      toast('Credenziale non valida per questo operatore');
      return;
    }
    localStorage.setItem('diario_auth_ts', String(Date.now()));
    localStorage.setItem('operatore_corrente', stored.op);
    sessionStorage.setItem('bio_verified', '1');
    sessionStorage.setItem('session_active', '1');
    // Sessione server: il server controlla l'impronta del dispositivo
    var impronta = await _bioImprontaLocale(stored.op);
    var bioSession = null;
    try {
      if (impronta) bioSession = await sbRpc('create_bio_session', { p_nome: stored.op, p_impronta: impronta });
    } catch (e) {
      sessionStorage.removeItem('session_active');
      sessionStorage.removeItem('bio_verified');
      document.getElementById('login-error').textContent = SENZA_RETE;
      return;
    }
    if (bioSession && bioSession.session_token) {
      setOpToken(bioSession.session_token);
      if (bioSession.is_admin) sessionStorage.setItem('is_admin', '1');
    } else {
      sessionStorage.removeItem('session_active');
      sessionStorage.removeItem('bio_verified');
      toastErrore(
        bioSession && bioSession.locked
          ? 'Troppi tentativi: riprova fra 30 secondi'
          : 'Dispositivo non riconosciuto dal server: accedi con la password e riattiva ' + getBioName(),
        8000,
      );
      return;
    }
    _personaPaginaAnnota(true);
    var loginSettore = document.getElementById('login-settore');
    const _settoreScelto = loginSettore ? loginSettore.value : '';
    currentReparto = settoreDopoAccesso(stored.op, _settoreScelto) || currentReparto;
    _ricordaSettore(true);
    document.getElementById('login-overlay').classList.add('hidden');
    document.getElementById('operatore-display').textContent = 'Operatore: ' + stored.op;
    applicaTemaOperatore();
    registraPushSubscription();
    await loadAll();
    if (!datiCache.length && stored.op) {
      console.warn('Bio login: dati vuoti, rinnovo token...');
      if (await _renewToken()) await loadAll();
    }
    _settoreSceltoDopoCaricamento(stored.op, _settoreScelto);
    _initNoteRealtime();
    applicaVisibilita();
    // dopo l accesso si apre la Home (decisione del titolare 23.10, A27)
    switchPage('dashboard');
    _renderPostLogin();
    // Controlla se admin ha resettato la password → forza cambio
    // la risposta vale solo con la sessione della persona (20260911)
    var _dcCheck = await sbRpc('check_deve_cambiare', { p_nome: stored.op, p_token: getOpToken() }).catch(() => null);
    if (_dcCheck && _dcCheck.deve_cambiare_pwd) {
      setTimeout(() => forzaCambioPwdOperatore(stored.op), 300);
    } else {
      setTimeout(() => mostraNoteNonLette(), 500);
      setTimeout(() => mostraPromemoriaLogin(), 1200);
      setTimeout(() => mostraConsegnaLogin(), 1800);
    }
  } else toast(_bioRifiuto || 'Autenticazione fallita');
}
async function disattivaBiometrico() {
  if (!_hasBioForCurrentOp()) {
    toast('Non puoi disattivare il biometrico di un altro operatore');
    return;
  }
  // anche il server dimentica il dispositivo: senza, l'impronta resterebbe valida
  try {
    var impronta = await _bioImprontaLocale(getOperatore());
    if (impronta && getOpToken())
      await _rpcSicura('remove_bio_device', { p_token: getOpToken(), p_impronta: impronta });
  } catch (e) {
    toastErrore('Il server non ha potuto dimenticare il dispositivo: ' + (e.message || ''));
    return;
  }
  localStorage.removeItem('webauthn_cred');
  sessionStorage.removeItem('bio_verified');
  toast(getBioName() + ' disattivato');
  renderBiometricSettings();
}
function renderBiometricSettings() {
  var el = document.getElementById('biometric-settings');
  if (!el) return;
  var cred = localStorage.getItem('webauthn_cred');
  var curOp = getOperatore();
  var bn = getBioName();
  if (cred) {
    var credOp = JSON.parse(cred).op;
    var isMine = credOp === curOp;
    if (isMine) {
      el.innerHTML =
        '<div style="display:flex;align-items:center;justify-content:space-between"><div><strong>' +
        bn +
        '</strong><br><span style="font-size:var(--fs-md,.875rem);color:var(--muted)">Attivo per: ' +
        escP(curOp) +
        '</span></div><button onclick="disattivaBiometrico()" style="padding:8px 16px;font-size:var(--fs-md,.875rem);font-family:Source Sans 3,sans-serif;font-weight:600;border:1.5px solid #c0392b;color:var(--c-rosso,#c0392b);background:none;border-radius:2px;cursor:pointer">Disattiva</button></div>';
    } else {
      biometricAvailable().then(function (ok) {
        el.innerHTML = ok
          ? '<div style="display:flex;align-items:center;justify-content:space-between"><div><strong>' +
            bn +
            '</strong><br><span style="font-size:var(--fs-md,.875rem);color:var(--muted)">Non attivo</span></div><button onclick="attivaBiometricoDaImpostazioni()" style="padding:8px 16px;font-size:var(--fs-md,.875rem);font-family:Source Sans 3,sans-serif;font-weight:600;border:1.5px solid var(--accent2);color:var(--accent2);background:none;border-radius:2px;cursor:pointer">Attiva</button></div>'
          : '<span style="font-size:var(--fs-md,.875rem);color:var(--muted)">' +
            bn +
            ' non disponibile su questo dispositivo</span>';
      });
    }
  } else {
    biometricAvailable().then(function (ok) {
      el.innerHTML = ok
        ? '<div style="display:flex;align-items:center;justify-content:space-between"><div><strong>' +
          bn +
          '</strong><br><span style="font-size:var(--fs-md,.875rem);color:var(--muted)">Non attivo</span></div><button onclick="attivaBiometricoDaImpostazioni()" style="padding:8px 16px;font-size:var(--fs-md,.875rem);font-family:Source Sans 3,sans-serif;font-weight:600;border:1.5px solid var(--accent2);color:var(--accent2);background:none;border-radius:2px;cursor:pointer">Attiva</button></div>'
        : '<span style="font-size:var(--fs-md,.875rem);color:var(--muted)">' +
          bn +
          ' non disponibile su questo dispositivo</span>';
    });
  }
}
async function resetPasswordOperatore(nome) {
  const b = document.getElementById('pwd-modal-content');
  b.innerHTML =
    '<h3>Nuova password</h3><p>Imposta una nuova password temporanea per <strong>' +
    escP(nome) +
    '</strong></p><div class="pwd-field"><label>Nuova password (' +
    PASSWORD_REGOLA +
    ')</label><input type="password" id="reset-pwd-1"></div><div class="pwd-field"><label>Conferma</label><input type="password" id="reset-pwd-2"></div><div class="pwd-modal-btns"><button class="btn-modal-cancel" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">Annulla</button><button class="btn-modal-ok" onclick="eseguiResetPwdOp(\'' +
    _jsArg(nome) +
    '\')">Resetta</button></div><div class="pwd-modal-error" id="pwd-modal-error"></div>';
  document.getElementById('pwd-modal').classList.remove('hidden');
}
async function eseguiResetPwdOp(nome) {
  const p1 = document.getElementById('reset-pwd-1').value,
    p2 = document.getElementById('reset-pwd-2').value,
    err = document.getElementById('pwd-modal-error');
  if (regolaPassword(p1)) {
    err.textContent = regolaPassword(p1);
    return;
  }
  if (p1 !== p2) {
    err.textContent = 'Non coincidono';
    return;
  }
  const nh = await secureHash(p1, nome);
  try {
    await _rpcConEsito('force_change_pwd', {
      p_nome: nome,
      p_new_hash: nh,
      p_deve_cambiare: true,
      p_token: getAdminToken(),
    });
    document.getElementById('pwd-modal-content').innerHTML =
      '<h3>Password resettata!</h3><p style="text-align:center">' +
      escP(nome) +
      ' dovrà cambiarla al prossimo accesso.</p><div class="pwd-modal-btns"><button class="btn-modal-ok" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">OK</button></div>';
    toast('Password di ' + nome + ' resettata');
  } catch (e) {
    err.textContent = 'Password NON resettata: ' + (e.message || e);
  }
}

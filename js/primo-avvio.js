/**
 * Diario Collaboratori
 * © 2026 Suisse Prestige Sagl, Via Rinaldo Simen 18, 6900 Lugano, Svizzera. Tutti i diritti riservati.
 * Uso consentito solo con licenza (vedi il file LICENZA).
 * File: primo-avvio.js
 *
 * PRIMO AVVIO SU UN DATABASE VUOTO (30/12/2026): al posto dell accesso, quattro passi per
 * l azienda nuova: 1 azienda e logo, 2 settori, 3 password dell amministratore, 4 codice di recupero. Si apre solo se
 * nessuna password e mai stata impostata (is_default_master_pwd); la password la crea
 * setup_master_pwd, che il database accetta una volta sola.
 */
let _paDati = { azienda: '', programma: '', sigla: '' };
let _paSettori = [''];
const _PA_COLORI = ['#1a4a7a', '#8e44ad', '#1a7a6d', '#b8860b', '#a93226', '#5d6d7e', '#2c6e49', '#b9770e'];

// sigla proposta dal nome: iniziali delle parole, senza la forma giuridica
function _paSigla(azienda) {
  const parole = String(azienda || '')
    .replace(/\b(s\.?a\.?g\.?l\.?|s\.?a\.?|s\.?r\.?l\.?|s\.?p\.?a\.?|gmbh|ag|ltd|inc)(?=\s|$)\.?/gi, ' ')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((x) => x && !/^(di|de|del|della|dei|e|il|la|lo|i|gli|le)$/i.test(x));
  const s = parole.length > 1 ? parole.map((x) => x[0]).join('') : (parole[0] || '').slice(0, 3);
  return s.toUpperCase().slice(0, 5);
}
// senza un logo suo: la sigla su fondo scuro (mai il logo di un altra azienda)
function _paLogoDaSigla(sigla) {
  const c = document.createElement('canvas');
  c.width = 360;
  c.height = 200;
  const x = c.getContext('2d');
  x.fillStyle = '#2b2118';
  x.fillRect(0, 0, 360, 200);
  x.fillStyle = '#ffffff';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  let corpo = 110;
  do {
    x.font = 'bold ' + corpo + 'px Georgia, serif';
    corpo -= 6;
  } while (x.measureText(sigla).width > 310 && corpo > 30);
  x.fillText(sigla, 180, 106);
  return c.toDataURL('image/png');
}
function _paCampo(id, etichetta, tipo, extra, aiuto) {
  return (
    '<div class="pwd-field"><label for="' +
    id +
    '">' +
    etichetta +
    '</label><input type="' +
    tipo +
    '" id="' +
    id +
    '" ' +
    (extra || '') +
    '>' +
    (aiuto ? '<small class="pa-aiuto">' + aiuto + '</small>' : '') +
    '</div>'
  );
}
function primoAvvio() {
  const velo = document.getElementById('login-overlay');
  document.documentElement.classList.remove('authed');
  velo.classList.remove('hidden');
  velo.querySelector('.login-box').style.display = 'none';
  const box = document.createElement('div');
  box.className = 'login-box pa-box';
  box.id = 'primo-avvio';
  velo.appendChild(box);
  document.title = 'Primo avvio';
  _identitaBozza = {};
  _paPasso1();
}
function _paDisegna(n, titolo, testo, corpo, pulsanti, invio) {
  const box = document.getElementById('primo-avvio');
  box.innerHTML =
    '<p class="pa-passo">Passo ' +
    n +
    ' di 4</p><h2>' +
    titolo +
    '</h2><p>' +
    testo +
    '</p><form novalidate>' +
    corpo +
    '<div class="pwd-modal-error" id="pa-errore" role="alert"></div><div class="pwd-modal-btns">' +
    pulsanti +
    '</div></form>';
  box.querySelector('form').addEventListener('submit', (e) => {
    e.preventDefault();
    invio();
  });
  const primo = box.querySelector('input:not([type=file]):not([type=checkbox])');
  if (primo) primo.focus();
}
function _paErrore(t, campo) {
  document.getElementById('pa-errore').textContent = t;
  const el = campo && document.getElementById(campo);
  if (el) el.focus();
}
// ---- 1. azienda e logo
function _paPasso1() {
  const d = _paDati;
  _paDisegna(
    1,
    'Benvenuto',
    'Prepariamo il programma per la tua azienda. Tutto si può cambiare dopo, nelle Impostazioni.',
    _paCampo(
      'pa-azienda',
      'Nome dell’azienda',
      'text',
      'maxlength="80" autocomplete="organization" value="' + escP(d.azienda) + '"',
    ) +
      _paCampo(
        'pa-sigla',
        'Sigla breve',
        'text',
        'maxlength="12" value="' + escP(d.sigla) + '"',
        'Compare nei documenti. Se la lasci vuota la ricavo dal nome.',
      ) +
      _paCampo(
        'pa-programma',
        'Nome del programma',
        'text',
        'maxlength="60" placeholder="' + escP(IDENTITA_PREDEFINITA.programma) + '" value="' + escP(d.programma) + '"',
      ) +
      '<div class="pwd-field"><label>Logo (facoltativo)</label><div class="pa-logo"><img id="pa-logo-img" alt="" hidden><button type="button" class="btn-secondario" id="pa-logo-btn">Scegli un’immagine</button><input type="file" id="pa-logo-file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" hidden></div><small class="pa-aiuto">Senza logo uso la sigla.</small></div>',
    '<button type="submit" class="btn-modal-ok">Avanti</button>',
    () => {
      _paLeggi1();
      if (!_paDati.azienda) return _paErrore('Scrivi il nome dell’azienda', 'pa-azienda');
      if (!_paDati.sigla) _paDati.sigla = _paSigla(_paDati.azienda);
      _paPassoSettori();
    },
  );
  const file = document.getElementById('pa-logo-file');
  document.getElementById('pa-logo-btn').onclick = () => file.click();
  file.onchange = async () => {
    await _identitaCaricaLogo(file);
    _paLogoMostra();
  };
  _paLogoMostra();
}
function _paLeggi1() {
  ['azienda', 'sigla', 'programma'].forEach(
    (k) =>
      (_paDati[k] = document
        .getElementById('pa-' + k)
        .value.replace(/\s+/g, ' ')
        .trim()),
  );
}
function _paLogoMostra() {
  const img = document.getElementById('pa-logo-img');
  const logo = (_identitaBozza && _identitaBozza.logo) || '';
  img.hidden = !logo;
  if (logo) img.src = logo;
}
// ---- 2. settori: almeno uno, con il nome che usa l azienda
function _paPassoSettori() {
  _paDisegna(
    2,
    'Settori',
    'I gruppi di lavoro dell’azienda: ognuno ha le sue persone, i suoi turni e il suo piano. Se siete un gruppo solo, scrivine uno. Altri si aggiungono dopo.',
    '<div id="pa-settori">' +
      _paSettori
        .map(
          (n, i) =>
            '<div class="pwd-field"><input type="text" maxlength="30" aria-label="Settore ' +
            (i + 1) +
            '" placeholder="' +
            (['Per esempio: Reception', 'Per esempio: Cucina', 'Per esempio: Manutenzione'][i] || 'Altro settore') +
            '" value="' +
            escP(n) +
            '"></div>',
        )
        .join('') +
      '</div><button type="button" class="btn-secondario" id="pa-settore-piu">Aggiungi un settore</button>',
    '<button type="button" class="btn-modal-cancel" id="pa-indietro">Indietro</button><button type="submit" class="btn-modal-ok">Avanti</button>',
    () => {
      _paLeggiSettori();
      const errore = _paSettoriErrore(_paSettori);
      if (errore) return _paErrore(errore);
      _paPasso2();
    },
  );
  document.getElementById('pa-indietro').onclick = () => {
    _paLeggiSettori();
    _paPasso1();
  };
  document.getElementById('pa-settore-piu').onclick = () => {
    _paLeggiSettori();
    _paSettori.push('');
    _paPassoSettori();
    const campi = document.querySelectorAll('#pa-settori input');
    campi[campi.length - 1].focus();
  };
}
function _paLeggiSettori() {
  _paSettori = [...document.querySelectorAll('#pa-settori input')].map((x) => x.value.replace(/\s+/g, ' ').trim());
}
function _paSettoriErrore(nomi) {
  const pieni = nomi.filter(Boolean);
  if (!pieni.length) return 'Scrivi almeno un settore';
  const chiavi = pieni.map(settoreChiave);
  const no = chiavi.findIndex((k) => !k);
  if (no >= 0) return '«' + pieni[no] + '» non si può usare come nome: scegline un altro';
  const doppio = chiavi.findIndex((k, i) => chiavi.indexOf(k) !== i);
  return doppio >= 0 ? '«' + pieni[doppio] + '» è scritto due volte' : '';
}
function _paSettoriConfig(nomi) {
  return nomi
    .filter(Boolean)
    .map((n, i) => ({ key: settoreChiave(n), label: n, colore: _PA_COLORI[i % _PA_COLORI.length], attivo: true }));
}
// ---- 3. password dell amministratore
function _paPasso2() {
  _paDisegna(
    3,
    'Password dell’amministratore',
    'Chi la conosce può fare tutto: impostazioni, operatori, dati. Gli altri avranno poi il loro nome e la loro password.',
    _paCampo('pa-pwd-1', 'Password (' + PASSWORD_REGOLA + ')', 'password', 'autocomplete="new-password"') +
      _paCampo('pa-pwd-2', 'Ripeti la password', 'password', 'autocomplete="new-password"'),
    '<button type="button" class="btn-modal-cancel" id="pa-indietro">Indietro</button><button type="submit" class="btn-modal-ok" id="pa-crea">Crea</button>',
    _paCrea,
  );
  document.getElementById('pa-indietro').onclick = _paPassoSettori;
}
// Password, azienda e settori si salvano INSIEME, prima di mostrare il codice: chi ricaricava la
// pagina sul codice restava con nome, logo e settori predefiniti e la guida non tornava piu.
let _paCodice = ''; // pieno = la password e gia stata creata
async function _paCrea() {
  const p1 = document.getElementById('pa-pwd-1').value;
  const b = document.getElementById('pa-crea');
  const ind = document.getElementById('pa-indietro');
  if (!_paCodice) {
    const regola = regolaPassword(p1);
    if (regola) return _paErrore(regola, 'pa-pwd-1');
    if (p1 !== document.getElementById('pa-pwd-2').value)
      return _paErrore('Le due password non sono uguali', 'pa-pwd-2');
    b.disabled = ind.disabled = true;
    _paErrore('');
    const codice = genCode();
    try {
      await _rpcConEsito('setup_master_pwd', {
        p_default_hash: DEFAULT_PWD_HASH,
        p_new_hash: null,
        p_new_recovery: codice,
        p_new_hash_v2: await secureHash(p1, '__master__'),
      });
    } catch (e) {
      b.disabled = ind.disabled = false;
      // intanto qualcun altro l ha gia impostata: si va all accesso normale
      const c = await sbRpc('is_default_master_pwd', { p_default_hash: DEFAULT_PWD_HASH }).catch(() => null);
      if (c && !c.is_default) return location.reload();
      return _paErrore('Password non salvata: ' + erroreInChiaro((e && e.message) || e));
    }
    _paCodice = codice;
    // creata: non si cambia piu qui, il pulsante serve solo a riprovare il resto
    document.getElementById('pa-pwd-1').disabled = document.getElementById('pa-pwd-2').disabled = true;
  }
  b.disabled = true;
  _paErrore('');
  const errore = await _paCompleta(p1).catch((e) => erroreInChiaro((e && e.message) || e));
  document.getElementById('login-overlay').classList.remove('hidden');
  if (errore) {
    b.disabled = false;
    b.textContent = 'Riprova';
    return _paErrore('Password creata, ma manca il resto: ' + errore + '. Non chiudere la pagina e premi Riprova.');
  }
  _paPasso3(_paCodice);
}
// entra come amministratore e salva settori e azienda; ritorna il testo dell errore, vuoto se tutto e salvato
async function _paCompleta(pwd) {
  if (!isAdmin()) {
    document.getElementById('login-nome').value = '';
    document.getElementById('pwd-input').value = pwd;
    await checkPwd();
    if (!isAdmin()) return document.getElementById('login-error').textContent || 'accesso non riuscito';
  }
  const settori = _paSettoriConfig(_paSettori);
  if (!(await salvaImp('reparti_config', JSON.stringify(settori))) || !(await salvaImp('reparti_base', '[]')))
    return 'settori non salvati';
  repartiConfig = settori;
  settoriBaseImposta('[]');
  currentReparto = settorePredefinito();
  _salvaCacheReparti();
  const id = _identitaPulisci(
    Object.assign({}, _paDati, { logo: (_identitaBozza || {}).logo || _paLogoDaSigla(_paDati.sigla) }),
  );
  if (!(await salvaImp('identita', JSON.stringify(id)))) return 'nome e logo dell’azienda non salvati';
  identitaImposta(id);
  logAzione('Primo avvio', _paDati.azienda);
  return '';
}
// ---- 4. codice di recupero, poi si entra
function _paPasso3(codice) {
  _paDisegna(
    4,
    'Codice di recupero',
    'Se un giorno dimentichi la password, serve questo codice. Si vede solo adesso: scrivilo e tienilo in un posto sicuro.',
    '<div class="recovery-code-box"><div class="code">' +
      codice +
      '</div></div><label class="pa-spunta"><input type="checkbox" id="pa-salvato"> L’ho scritto in un posto sicuro</label>',
    '<button type="submit" class="btn-modal-ok" id="pa-entra">Entra nel programma</button>',
    () => {
      if (!document.getElementById('pa-salvato').checked)
        return _paErrore('Prima scrivi il codice e metti la spunta', 'pa-salvato');
      setReparto(currentReparto);
      if (typeof applicaRepartoVisibilita === 'function') applicaRepartoVisibilita();
      popolaLoginSettore();
      document.getElementById('primo-avvio').remove();
      document.querySelector('#login-overlay .login-box').style.display = '';
      document.getElementById('login-overlay').classList.add('hidden');
    },
  );
}

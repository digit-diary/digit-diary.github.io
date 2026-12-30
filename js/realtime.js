/**
 * Diario Collaboratori · Casino Lugano SA
 * © 2026 Suisse Prestige Sagl, Via Rinaldo Simen 18, 6900 Lugano, Svizzera. Tutti i diritti riservati.
 * Uso consentito solo con licenza (vedi il file LICENZA).
 * File: realtime.js
 */

// ================================================================
// SEZIONE 4: REALTIME E POLLING
// WebSocket per notifiche chat, polling fallback
// ================================================================
// --- SUPABASE REALTIME ---
let _sbClient = null,
  _noteChannel = null;
function _getSbClient() {
  if (_sbClient) return _sbClient;
  if (typeof supabase !== 'undefined' && supabase.createClient) {
    _sbClient = supabase.createClient(SB_URL, SB_KEY);
    return _sbClient;
  }
  return null;
}
function _initNoteRealtime() {
  if (_noteChannel || window._notePollingId) return;
  const sb = _getSbClient();
  if (!sb) {
    console.warn('Supabase client non disponibile, fallback a polling');
    window._notePollingId = setInterval(pollNuoveNote, 15000);
    return;
  }
  // ENTERPRISE REALTIME: subscribe SOLO a chat_messages (tabella principale).
  // Le altre tabelle (letti, hidden) vengono sincronizzate via _resyncNote al cambio tab.
  // Sottoscrivere 3 tabelle in un canale causava loop errore/riconnessione su Supabase free.
  let _rtRetryCount = 0;
  const _RT_MAX_RETRIES = 5;
  _noteChannel = sb
    .channel('chat-msg-live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_messages' }, async function (payload) {
      try {
        _rtRetryCount = 0; // reset retry su evento ricevuto con successo
        const op = getOperatore();
        if (!op) return;
        if (payload.eventType === 'INSERT') {
          const m = payload.new;
          // Skip messaggi propri (evita auto-notifica) E duplicati gia' in cache
          if (m.da_operatore === op) return;
          if (chatMessagesCache.find((x) => x.id === m.id)) return;
          if (m.messaggio && m.messaggio.startsWith('ENC:')) m.messaggio = await decryptNota(m.messaggio);
          m._decrypted = true;
          chatMessagesCache.unshift(m);
          _chatBuildNoteCache();
          aggiornaNoteBadge();
          const pg = localStorage.getItem('pagina_corrente');
          if (pg === 'note-collega') renderNoteCollega();
          if (m.da_operatore !== op) {
            let isForMe = false;
            if (m.a_operatore === op) isForMe = true;
            else if (
              m.group_id &&
              chatGroupMembersCache.some((gm) => gm.group_id === m.group_id && gm.operatore === op)
            )
              isForMe = true;
            if (isForMe) {
              let convKey = null;
              if (m.a_operatore === op) convKey = m.da_operatore;
              else if (m.group_id) {
                const g = _chatGetGroupById(m.group_id);
                if (g) convKey = 'gruppo:' + _chatGroupGid(g);
              }
              const _isCurrentConv =
                window._noteConvAttiva && pg === 'note-collega' && window._noteConvAttiva === convKey;
              if (!_isCurrentConv) {
                const _cleanMsg = (m.messaggio || '')
                  .substring(0, 80)
                  .replace(/\[GNAME:[^\]]*\]/g, '')
                  .replace(/\[REPLY:[^\]]*\]/g, '')
                  .trim();
                if (m.urgente) {
                  mostraNotifBanner('urgente', '\u26A0\uFE0F URGENTE da ' + m.da_operatore, _cleanMsg, () =>
                    switchPage('note-collega'),
                  );
                  inviaNotifica('\u26A0\uFE0F URGENTE da ' + m.da_operatore, _cleanMsg);
                } else {
                  mostraNotifBanner('nota', 'Nota da ' + m.da_operatore, _cleanMsg, () => switchPage('note-collega'));
                  inviaNotifica('Nota da ' + m.da_operatore, _cleanMsg);
                }
              } else {
                _chatPatchMessage(m.id, { letta: true })
                  .then(() => aggiornaNoteBadge())
                  .catch((e) => console.warn('Auto-mark read failed:', e.message));
              }
            }
          }
        } else if (payload.eventType === 'UPDATE') {
          const m = payload.new;
          const idx = chatMessagesCache.findIndex((x) => x.id === m.id);
          if (idx !== -1) {
            if (m.messaggio && m.messaggio.startsWith('ENC:')) m.messaggio = await decryptNota(m.messaggio);
            else if (chatMessagesCache[idx]._decrypted) m.messaggio = chatMessagesCache[idx].messaggio;
            m._decrypted = true;
            chatMessagesCache[idx] = m;
            _chatBuildNoteCache();
            aggiornaNoteBadge();
            const pg = localStorage.getItem('pagina_corrente');
            if (pg === 'note-collega') renderNoteCollega();
          }
        } else if (payload.eventType === 'DELETE') {
          const old = payload.old;
          chatMessagesCache = chatMessagesCache.filter((x) => x.id !== old.id);
          chatLettiCache = chatLettiCache.filter((l) => l.message_id !== old.id);
          chatHiddenCache = chatHiddenCache.filter((h) => h.message_id !== old.id);
          _chatBuildNoteCache();
          aggiornaNoteBadge();
          const pg = localStorage.getItem('pagina_corrente');
          if (pg === 'note-collega') renderNoteCollega();
        }
      } catch (e) {
        console.error('Realtime chat callback error:', e);
      }
    })
    .subscribe(function (status) {
      if (status === 'SUBSCRIBED') {
        console.log('Realtime chat: connesso');
        _rtRetryCount = 0;
      }
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        _rtRetryCount++;
        if (_rtRetryCount <= _RT_MAX_RETRIES) {
          console.warn('Realtime chat: errore (' + _rtRetryCount + '/' + _RT_MAX_RETRIES + '), risincronizzazione...');
          setTimeout(_resyncNote, 3000 * _rtRetryCount); // backoff crescente
        } else {
          console.warn('Realtime chat: troppi errori, passaggio a polling ogni 30s');
          try {
            _noteChannel.unsubscribe();
          } catch (e) {}
          _noteChannel = null;
          window._notePollingId = setInterval(pollNuoveNote, 30000);
        }
      }
    });
  // Riconnessione: quando il tab torna attivo, rinnova token e risincronizza
  document.addEventListener('visibilitychange', async function () {
    if (!document.hidden) {
      await _ensureToken();
      _resyncNote();
    }
  });
}
async function _resyncNote() {
  // ENTERPRISE: rifetch chat_* tables
  try {
    const [msgs, letti, hidden, grps, members] = await Promise.all([
      secGet('chat_messages?order=created_at.desc'),
      secGet('chat_message_letti?order=letta_at.desc'),
      secGet('chat_message_hidden?order=hidden_at.desc'),
      secGet('chat_groups?order=id.asc'),
      secGet('chat_group_members?order=group_id.asc'),
    ]);
    chatMessagesCache = msgs || [];
    chatLettiCache = letti || [];
    chatHiddenCache = hidden || [];
    chatGroupsCache = grps || [];
    chatGroupMembersCache = members || [];
    await decryptChatMessagesCache();
    _chatBuildNoteCache();
    aggiornaNoteBadge();
    const pg = localStorage.getItem('pagina_corrente');
    if (pg === 'note-collega') renderNoteCollega();
  } catch (e) {
    console.warn('_resyncNote enterprise:', e.message);
  }
}
const CAMPI_RAPPORTO_DEFAULT = [
  { key: 'sup_note', label: 'Supervisore', type: 'input' },
  { key: 'cassa_note', label: 'Cassa', type: 'text' },
  { key: 'differenze_cassa', label: 'Differenze Cassa', type: 'text' },
  { key: 'sala_note', label: 'Sala', type: 'text' },
  { key: 'n_assegni', label: 'Incasso Assegni', type: 'text' },
  { key: 'prelievi', label: 'Prelievi', type: 'text' },
  { key: 'assenze', label: 'Assenze', type: 'text' },
];
const RAPPORTO_DB_COLS = ['sup_note', 'cassa_note', 'sala_note', 'n_assegni', 'prelievi', 'assenze'];
let campiRapportoExtra = [],
  tipiNascosti = [],
  campiNascosti = [],
  tipiOrdine = [],
  campiOrdine = [],
  campiLabelOverride = {},
  campiReparti = {}, // campo -> [settori dove appare]; assente = tutti i settori
  tipiRinominati = {};
let visibilitaConfig = {};
// nome operatore -> profilo (direzione/resp/sost/sup/hr) del documento Profili e permessi
let profiliOperatori = {};
// nome del responsabile proposto nei moduli, per settore
let moduliRespCfg = {};
let collaboratoriCache = [],
  moduliCache = [],
  logCache = [],
  maisonCache = [],
  // righe Maison senza nome (la cancellazione automatica toglie i nomi e lascia i numeri):
  // servono solo all inventario dei buoni e ai Totali del mese, mai alle liste per cliente
  maisonAnonCache = [],
  maisonBudgetCache = [],
  promemoriaCache = [],
  consegneCache = [],
  speseExtraCache = [],
  // spese extra senza beneficiario (stessa regola della Maison): solo per i Totali del mese
  speseExtraAnonCache = [],
  regaliCache = [],
  noteClientiCache = [],
  inventarioCache = [];
// === MULTIDISCIPLINARITA: valutazioni, punti, competenze ===
let valutazioniCache = [],
  puntiEventiCache = [],
  competenzeConfig = null, // {slots:[{key,label,livello}], tavoli:[...]} · null = default
  puntiConfig = null, // {azioni:[{key,label,punti}], soglie:[{punti,premio}], premi_livello:{}}
  maisonAutoDeleteGiorni = 0, // 0 = disattivato; 1 = conserva solo GD corrente; N = conserva N giorni
  maisonConservaTotali = true, // cancellazione automatica: true = toglie solo i nomi (restano franchi, persone, buoni); false = cancella anche i franchi
  inventarioCategorieExtra = [], // categorie inventario personalizzate [{key,label}] oltre a buoni/sigarette
  soglieAlertCfg = null, // {allineamento, rdi} soglie CHF alert differenze · null = default 90/500
  soglieDisciplinariCfg = null, // {amm, recidiva, accumulo} soglie percorso disciplinare · null = default 2/3/3
  equitaMesi = 6, // mesi di anzianità in più per far scattare la segnalazione equità categorie
  hrEventiCache = [], // storico HR riservato: assunzione, categoria, impiego, premi, livelli
  repartiConfig = null, // settori personalizzati [{key,label,colore,attivo}] · null = default valet+cleaning
  repartiPagineCfg = null, // pagine visibili per settore {repKey:{maison:false,...}} · assente = tutte
  giubileoConfig = null, // premio giubileo [{anni,importo}] · null = default 5/10/15/20/25/30 anni
  giubileoPreavviso = 60, // giorni di preavviso notifica giubileo a HR (0 = disattivata)
  // CONSERVAZIONE DATI (regolamento aziendale / RAP): anni minimi in cui i dati
  // del personale NON possono essere cancellati definitivamente. 0 = protezione
  // spenta. La finestra di grazia lascia correggere quanto inserito da poco.
  conservazioneAnniCfg = 5,
  conservazioneGraziaCfg = 30;
let currentReparto = 'slots',
  operatoriRepartoMap = {};
function nomeCorrente(orig) {
  return tipiRinominati[orig] || orig;
}
function getTuttiTipi() {
  let list = [
    ...TIPI_DEFAULT.filter((t) => !tipiNascosti.includes(t.nome)).map((t) => {
      const c = coloriOverride[t.nome] || t.colore;
      const n = tipiRinominati[t.nome] || t.nome;
      return { nome: n, colore: c, _orig: t.nome };
    }),
    ...tipiPersonalizzati,
  ];
  if (tipiOrdine.length) {
    // un tipo predefinito nuovo che l ordine salvato non conosce (Assenza, 15.10.2026) va
    // accanto al suo vicino (prima di Malattia), non in fondo
    const vicino = { Assenza: 'Malattia' };
    const pos = (t) => {
      const i = tipiOrdine.indexOf(t.nome);
      if (i !== -1) return i;
      const v = t._orig && vicino[t._orig] ? tipiOrdine.indexOf(nomeCorrente(vicino[t._orig])) : -1;
      return v !== -1 ? v - 0.5 : 999;
    };
    list.sort((a, b) => pos(a) - pos(b));
  }
  return list;
}
function getColore(n) {
  return coloriOverride[n] || (getTuttiTipi().find((t) => t.nome === n) || {}).colore || '#8a7d6b';
}
function getOperatore() {
  return localStorage.getItem('operatore_corrente') || '';
}
// Settore dell app, settore e mese del Piano ricordati per la scheda del browser:
// aggiornando la pagina si resta dove si era (prima si tornava sempre a Slots).
// Un nuovo accesso parte dal settore scelto nella schermata di accesso.
// Finche il ripristino dopo un aggiornamento non e fatto non si scrive niente:
// il primo disegno della pagina (settore di partenza) cancellava il ricordo.
let _settorePronto = false;
function _ricordaSettore(nuovoAccesso) {
  if (nuovoAccesso) _settorePronto = true;
  if (!_settorePronto) return;
  try {
    sessionStorage.setItem('settore_app', currentReparto);
    if (nuovoAccesso) {
      sessionStorage.removeItem('settore_piano');
      sessionStorage.removeItem('piano_mese');
      return;
    }
    if (typeof _pianoRepartoSel !== 'undefined') sessionStorage.setItem('settore_piano', _pianoRepartoSel || '');
    if (typeof _pianoMeseSel !== 'undefined') sessionStorage.setItem('piano_mese', _pianoMeseSel || '');
  } catch (e) {}
}
// dopo loadAll: i permessi (settori ammessi) sono gia noti e si controllano
function _ripristinaSettore() {
  _settorePronto = true;
  try {
    const a = sessionStorage.getItem('settore_app');
    if (a && getReparti().some((r) => r.key === a)) currentReparto = a;
    else if (!getReparti().some((r) => r.key === currentReparto)) currentReparto = settorePredefinito();
    if (typeof applicaRepartoVisibilita === 'function') applicaRepartoVisibilita();
    const p = sessionStorage.getItem('settore_piano');
    if (typeof _pianoRepartoSel !== 'undefined')
      _pianoRepartoSel = p && p !== currentReparto && _pianoRepartiAmmessi().includes(p) ? p : null;
    const m = sessionStorage.getItem('piano_mese');
    if (m && /^\d{4}-\d{2}$/.test(m) && typeof _pianoMeseSel !== 'undefined') _pianoMeseSel = m;
  } catch (e) {}
}
function _isSessionValid() {
  var ts = parseInt(localStorage.getItem('diario_auth_ts') || '0');
  if (!ts) return false;
  if (_hasBioForCurrentOp()) return true;
  return sessionStorage.getItem('session_active') === '1' && Date.now() - ts < 28800000;
}
function _hasBioForCurrentOp() {
  var c = localStorage.getItem('webauthn_cred');
  if (!c) return false;
  try {
    var o = JSON.parse(c);
    if (!o.v || o.v < 3) {
      localStorage.removeItem('webauthn_cred');
      return false;
    }
    return o.op === localStorage.getItem('operatore_corrente');
  } catch (e) {
    localStorage.removeItem('webauthn_cred');
    return false;
  }
}
function _hasBioForAnyOp() {
  var c = localStorage.getItem('webauthn_cred');
  if (!c) return false;
  try {
    var o = JSON.parse(c);
    if (!o.v || o.v < 3) {
      localStorage.removeItem('webauthn_cred');
      return false;
    }
    return true;
  } catch (e) {
    localStorage.removeItem('webauthn_cred');
    return false;
  }
}
async function sha256(t) {
  const d = new TextEncoder().encode(t),
    h = await crypto.subtle.digest('SHA-256', d);
  return Array.from(new Uint8Array(h))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
function _e(s) {
  const r = [];
  for (let i = 0; i < s.length; i++) r.push(String.fromCharCode(s.charCodeAt(i) ^ _k.charCodeAt(i % _k.length)));
  return btoa(r.join(''));
}
async function secureHash(password, salt) {
  const enc = new TextEncoder();
  const km = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: enc.encode('DiarioCL26_v2_' + (salt || '').toLowerCase()),
      iterations: 100000,
      hash: 'SHA-256',
    },
    km,
    256,
  );
  return Array.from(new Uint8Array(bits))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
// REGOLA DELLA PASSWORD (controllo C, 20260928): almeno 10 caratteri, con almeno una lettera e
// almeno un numero. Vale per ogni password NUOVA (operatori, amministratore, recupero, reset):
// le password di oggi restano valide fino al prossimo cambio. Il database riceve solo
// l impronta PBKDF2 e non puo misurare la password: la regola si controlla qui.
const PASSWORD_MIN = 10;
const PASSWORD_REGOLA = 'almeno ' + PASSWORD_MIN + ' caratteri, con lettere e numeri';
// '' = va bene; altrimenti il motivo, da mostrare cosi com e
function regolaPassword(p) {
  const s = String(p || '');
  if (s.length < PASSWORD_MIN)
    return 'Password troppo corta: ' + PASSWORD_REGOLA + ' (ne hai scritti ' + s.length + ')';
  if (!/\p{L}/u.test(s)) return 'La password deve contenere almeno una lettera';
  if (!/\d/.test(s)) return 'La password deve contenere almeno un numero';
  return '';
}
let _loginFailCount = 0,
  _loginLockUntil = 0;
function getAdminToken() {
  return sessionStorage.getItem('op_token') || sessionStorage.getItem('admin_token') || '';
}
function getOpToken() {
  return sessionStorage.getItem('op_token') || '';
}
function setOpToken(t) {
  if (t) {
    sessionStorage.setItem('op_token', t);
    window._sessioneFinita = false; // sessione nuova (accesso o rinnovo): si riparte
  }
}
// RINNOVO DELLA SESSIONE: si passa il token che si ha (anche scaduto da
// poco) e il server ne rilascia uno nuovo. Prima bastava il nome
// dell'operatore, quindi chiunque con la chiave pubblica poteva ottenere una
// sessione. Se il token non e' piu' rinnovabile si prova il dispositivo
// biometrico registrato; altrimenti serve rifare l'accesso.
// Pagina che si chiude o si ricarica: le letture in corso vengono interrotte dal
// browser e sembrano errori di rete. Rinnovare la sessione in quel momento
// faceva cancellare il token vecchio dal server senza che il nuovo arrivasse
// alla pagina: dopo l aggiornamento si tornava all accesso (e l admin perdeva
// i diritti). Mentre la pagina si chiude non si rinnova niente.
let _paginaInChiusura = false;
window.addEventListener('pagehide', () => (_paginaInChiusura = true));
window.addEventListener('beforeunload', () => {
  _paginaInChiusura = true;
  // se l uscita viene annullata (es. briefing non salvato) la pagina resta: si torna normali
  setTimeout(() => (_paginaInChiusura = false), 5000);
});
window.addEventListener('pageshow', () => (_paginaInChiusura = false));
// UN SOLO RINNOVO ALLA VOLTA. Il server chiude il token vecchio quando ne rilascia
// uno nuovo (dalla 20260903 dopo 2 minuti, per le richieste ancora in viaggio): con piu letture in parallelo fallite insieme (token scaduto dopo 24 ore,
// rete che cade un attimo) ognuna chiedeva il rinnovo con lo stesso token vecchio, la
// prima riusciva e le altre ricevevano "Sessione non valida" e mostravano "Sessione
// scaduta" anche se la sessione era appena stata rinnovata. Ora chi arriva mentre un
// rinnovo e in corso aspetta quello; e chi ha usato un token gia sostituito riprova
// con quello nuovo senza chiedere altro (tkUsato = il token della richiesta fallita).
let _rinnovoInCorso = null;
function _renewToken(tkUsato) {
  if (tkUsato && getOpToken() && getOpToken() !== tkUsato) return Promise.resolve(true);
  // sessione chiusa dal server: non si riprova a ogni lettura (prima decine di tentativi e
  // centinaia di letture rifiutate in pochi minuti); si rientra con la password
  if (window._sessioneFinita) return Promise.resolve(false);
  if (!_rinnovoInCorso)
    _rinnovoInCorso = _renewTokenUnaVolta().finally(() => {
      _rinnovoInCorso = null;
    });
  return _rinnovoInCorso;
}
// CHIAMATA PROTETTA CON UN SECONDO TENTATIVO. Rete caduta un attimo: si riprova con
// lo STESSO token (la sessione e buona, non serve rinnovarla; prima si rinnovava e il
// rinnovo chiudeva il token mentre altre scritture erano ancora in viaggio: venivano
// rifiutate con un falso "Permesso mancante" e Migliora la bozza non scriveva niente).
// Sessione davvero scaduta: rinnovo (uno solo alla volta) e nuovo tentativo.
// senzaRipetereSuRete: per gli INSERIMENTI. Con la rete caduta la prima richiesta puo
// essere arrivata al database: ripeterla creava righe doppie (consegne, spese, una
// registrazione contata due volte negli ammonimenti). Si ripete solo se la sessione era
// scaduta (allora la prima e stata rifiutata).
async function _conSessione(chiama, tk, senzaRipetereSuRete) {
  try {
    return await chiama(tk);
  } catch (e) {
    let err = e;
    if (senzaRipetereSuRete && !err.sessione) throw err;
    if (!err.sessione && /Failed to fetch|NetworkError/i.test(err.message || '')) {
      await new Promise((x) => setTimeout(x, 800));
      try {
        return await chiama(getOpToken() || tk);
      } catch (e2) {
        err = e2;
      }
    }
    if ((err.sessione || /Failed to fetch|NetworkError/i.test(err.message || '')) && (await _renewToken(tk)))
      return await chiama(getOpToken());
    throw err;
  }
}
async function _renewTokenUnaVolta() {
  const op = getOperatore();
  if (!op || _paginaInChiusura) return false;
  const tk = getOpToken();
  try {
    if (tk) {
      const r = await sbRpc('renew_op_session', { p_token: tk });
      if (r && r.session_token) {
        setOpToken(r.session_token);
        window._sessioneScadutaAvvisata = false; // una scadenza vera piu avanti si avvisa di nuovo
        return true;
      }
      // il server ha risposto che la sessione non vale piu (non e la rete): fine
      if (
        _sbUltimoErrore &&
        _sbUltimoErrore.fn === 'renew_op_session' &&
        /Sessione non valida/i.test(_sbUltimoErrore.testo || '')
      ) {
        window._sessioneFinita = true;
        // password chiesta sopra la pagina (auth.js): cio che si stava scrivendo resta li
        if (window._loadAllDone && typeof rientraSessione === 'function') rientraSessione();
        return false;
      }
    }
    // la biometria NON rinnova piu la sessione in silenzio (v407): serve un gesto della
    // persona (impronta o volto) alla schermata di accesso, altrimenti il segreto salvato
    // nel browser bastava da solo a rientrare
  } catch (e) {}
  if (!window._sessioneScadutaAvvisata) {
    window._sessioneScadutaAvvisata = true;
    if (typeof toastErrore === 'function')
      toastErrore(
        typeof navigator !== 'undefined' && navigator.onLine === false
          ? 'Connessione assente: le modifiche non vengono salvate finché la rete non torna.'
          : 'Sessione scaduta: esci e rientra con la password per continuare a salvare.',
        9000,
      );
  }
  return false;
}
// LETTURE SENZA UN catch A SESSIONE SCADUTA (riverifica C-N6): aprendo Impostazioni con la
// sessione chiusa alcune letture (modelli, istruzioni, ...) finivano in un errore non gestito
// della pagina. La sessione scaduta ha gia la sua finestra «Rientra» (sopra): qui l errore
// si ferma e, se nessuno l ha ancora detto, compare l avviso
if (typeof window !== 'undefined' && window.addEventListener)
  window.addEventListener('unhandledrejection', (ev) => {
    const r = ev && ev.reason;
    if (!r || !(r.sessione || /Sessione non valida/i.test(String(r.message || r)))) return;
    ev.preventDefault();
    if (window._sessioneFinita || window._sessioneScadutaAvvisata) return;
    window._sessioneScadutaAvvisata = true;
    if (typeof toastErrore === 'function')
      toastErrore('Sessione scaduta: esci e rientra con la password per continuare a salvare.', 9000);
  });
let _renewingToken = false;
async function _ensureToken() {
  if (_renewingToken) return;
  const tk = getOpToken();
  if (tk) {
    const v = await sbRpc('validate_op_session', { p_token: tk });
    if (v && v.valid) return;
  }
  _renewingToken = true;
  try {
    await _renewToken();
  } finally {
    _renewingToken = false;
  }
}
function genCode() {
  const c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let r = '';
  // numeri casuali di sicurezza (32 lettere: nessuna piu probabile delle altre)
  crypto.getRandomValues(new Uint8Array(8)).forEach((n) => (r += c[n % c.length]));
  return r;
}

// SUPABASE
function sbH(x) {
  return Object.assign(
    {
      apikey: SB_KEY,
      Authorization: 'Bearer ' + SB_KEY,
      'Content-Type': 'application/json',
    },
    x || {},
  );
}
// Le chiamate dirette (senza sessione) sono oneste come quelle del canale
// sicuro: un errore del server e un errore, mai una lista vuota o un "fatto".
// Chiamate solo da secGet e _secDelRaw quando non c e sessione.
async function sbGet(path) {
  const r = await fetch(SB_URL + '/rest/v1/' + path, { headers: sbH() });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}
async function sbPost(table, data, extra) {
  const r = await fetch(SB_URL + '/rest/v1/' + table, {
    method: 'POST',
    headers: sbH(Object.assign({ Prefer: 'return=representation' }, extra || {})),
    body: JSON.stringify(data),
  });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}
async function sbPatch(table, filter, data) {
  const r = await fetch(SB_URL + '/rest/v1/' + table + '?' + filter, {
    method: 'PATCH',
    headers: sbH({ Prefer: 'return=representation' }),
    body: JSON.stringify(data),
  });
  if (!r.ok) throw new Error(await r.text());
}
async function sbDel(table, filter) {
  const r = await fetch(SB_URL + '/rest/v1/' + table + '?' + filter, {
    method: 'DELETE',
    headers: sbH(),
  });
  if (!r.ok) throw new Error(await r.text());
}
let _sbUltimoErrore = null; // ultimo errore ricevuto dal database via RPC
async function sbRpc(fn, params) {
  const r = await fetch(SB_URL + '/rest/v1/rpc/' + fn, {
    method: 'POST',
    headers: sbH(),
    body: JSON.stringify(params || {}),
  });
  if (!r.ok) {
    let errTxt = '';
    try {
      errTxt = await r.text();
      console.error('sbRpc ' + fn + ' ' + r.status + ':', errTxt);
    } catch (e) {}
    // l'errore resta a disposizione di chi ha chiamato: senza questo, un rifiuto
    // del database (riga doppia, vincolo) sarebbe indistinguibile da "funzione
    // non raggiungibile" e porterebbe a un ripiego che non puo' funzionare
    _sbUltimoErrore = { fn: fn, status: r.status, testo: errTxt, quando: Date.now() };
    return null;
  }
  _sbUltimoErrore = null;
  const txt = await r.text();
  if (!txt) return null;
  try {
    return JSON.parse(txt);
  } catch (e) {
    return null;
  }
}
// --- FUNZIONI SICURE (token-based) con fallback a sbGet/sbPost/etc ---
function _parseRestFilter(path) {
  // Converte 'table?col=eq.val&col2=gte.val2' in {table, filter SQL, order, limit}
  const qIdx = path.indexOf('?');
  if (qIdx === -1) return { table: path, filter: '', order: '', limit: 5000, limitEsplicito: false };
  const table = path.substring(0, qIdx);
  const params = new URLSearchParams(path.substring(qIdx + 1));
  let filters = [],
    order = '',
    limit = 5000,
    limitEsplicito = false,
    selectCols = '';
  for (const [k, v] of params.entries()) {
    if (k === 'order') {
      order = v.replace(/\./g, ' ').replace(/,/g, ', ');
    } else if (k === 'limit') {
      limit = parseInt(v) || 5000;
      limitEsplicito = true;
    } else if (k === 'select') {
      selectCols = v;
    } else {
      // Un filtro che il traduttore non conosce NON si scarta: scartarlo
      // vorrebbe dire leggere (o cancellare) righe che non c'entrano. Meglio
      // un errore chiaro subito, in fase di sviluppo, che dati sbagliati.
      filters.push(_filtroSqlClausola(k, v));
    }
  }
  return { table, filter: filters.join(' AND '), order, limit, limitEsplicito };
}
// UNICO traduttore REST -> SQL per una clausola 'colonna' + 'op.valore'.
// Operatori: eq neq gt gte lt lte like ilike is in. Tutto il resto e' errore.
function _filtroSqlClausola(k, v) {
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(k)) throw new Error('Filtro non valido: colonna "' + k + '"');
  let rest = v;
  try {
    rest = decodeURIComponent(v);
  } catch (e) {}
  const lit = (x) => {
    if (x === 'true') return 'TRUE';
    if (x === 'false') return 'FALSE';
    if (x === 'null') return 'NULL';
    return "'" + x.replace(/'/g, "''") + "'";
  };
  const mIn = rest.match(/^in\.\((.*)\)$/);
  if (mIn) {
    const vals = mIn[1]
      .split(',')
      .map((x) => x.trim())
      .filter((x) => x !== '');
    if (!vals.length) throw new Error('Filtro non valido: ' + k + '=in.() vuoto');
    return k + ' IN (' + vals.map(lit).join(', ') + ')';
  }
  const m = rest.match(/^(eq|neq|gt|gte|lt|lte|like|ilike|is)\.([\s\S]*)$/);
  if (!m) throw new Error('Filtro non valido: ' + k + '=' + v + ' (operatore non supportato dal canale sicuro)');
  const op = { eq: '=', neq: '!=', gt: '>', gte: '>=', lt: '<', lte: '<=', like: 'LIKE', ilike: 'ILIKE', is: 'IS' }[
    m[1]
  ];
  if (m[1] === 'is' && !/^(true|false|null)$/.test(m[2])) throw new Error('Filtro non valido: ' + k + '=is.' + m[2]);
  // like/ilike: il jolly e * (come PostgREST), tradotto qui in % di SQL; il %
  // scritto direttamente puo essere scambiato per un codice (es. "%Be")
  if (m[1] === 'like' || m[1] === 'ilike') return k + ' ' + op + ' ' + lit(m[2].replace(/\*/g, '%'));
  return k + ' ' + op + ' ' + lit(m[2]);
}
// Chiamata RPC che NON puo' fallire in silenzio: se il database risponde con
// un errore, qui diventa un'eccezione con il testo del database. Le funzioni
// secure_* la usano tutte, cosi' "salvato" vuol dire salvato davvero.
// Le scritture (tutto cio che non e secure_read) si contano: chi rilegge i dati in sottofondo
// (datiRileggiSeServe in api.js) scarta la lettura se nel frattempo si e scritto qualcosa
let _scrittureFatte = 0;
let _scrittureInCorso = 0;
async function _rpcSicura(fn, params) {
  const scrive = fn !== 'secure_read';
  if (scrive) {
    _scrittureFatte++;
    _scrittureInCorso++;
  }
  let r;
  try {
    r = await sbRpc(fn, params);
  } finally {
    if (scrive) {
      _scrittureFatte++;
      _scrittureInCorso--;
    }
  }
  if (r === null && _sbUltimoErrore && _sbUltimoErrore.fn === fn) {
    const err = new Error(_sbErroreTesto(_sbUltimoErrore));
    err.status = _sbUltimoErrore.status;
    err.sessione = /Sessione non valida|sessione/i.test(_sbUltimoErrore.testo || '');
    err.dalDatabase = true;
    throw err;
  }
  return r;
}
// Come _rpcSicura, per le funzioni che rispondono { success, error } invece di
// lanciare (operatori, password): anche "success: false" e un errore, con il
// motivo dato dal database. Chi chiama aggiorna l interfaccia solo se non lancia.
async function _rpcConEsito(fn, params) {
  const r = await _rpcSicura(fn, params);
  if (!r || r.success !== true) {
    const err = new Error((r && r.error) || 'il database non ha confermato il salvataggio');
    err.dalDatabase = true;
    throw err;
  }
  return r;
}
function _sbErroreTesto(e) {
  try {
    const j = JSON.parse(e.testo);
    if (j && (j.message || j.hint)) return String(j.message || j.hint);
  } catch (x) {}
  return (e.testo || 'errore ' + e.status).substring(0, 300);
}
// LETTURA A PAGINE, niente tagli silenziosi. Senza "limit" si legge TUTTO, a
// pagine da 5000; con un "limit" si leggono fino a quel numero (pagine da max
// 10000). Se una lettura con limite arriva proprio al limite, nel registro della
// console resta l avviso: vuol dire che c erano altre righe.
const _SEC_PAGINA_MAX = 10000;
// chiave delle tabelle senza colonna id (per leggere a pagine in ordine stabile)
const _SEC_CHIAVE_SENZA_ID = {
  chat_group_members: 'group_id ASC, operatore ASC',
  chat_message_hidden: 'message_id ASC, operatore ASC',
  chat_message_letti: 'message_id ASC, operatore ASC',
  impostazioni: 'chiave ASC',
  note_fissate: 'registrazione_id ASC',
};
async function _secLeggiTutto(t, p) {
  const leggi = (offset, dim, ordine) =>
    _rpcSicura(
      'secure_read',
      Object.assign(
        { p_token: t, p_table: p.table, p_filter: p.filter, p_order: ordine, p_limit: dim },
        offset ? { p_offset: offset } : {},
      ),
    );
  const voluto = p.limitEsplicito ? p.limit : Infinity;
  const dim = Math.min(p.limitEsplicito ? p.limit : 5000, _SEC_PAGINA_MAX);
  let righe = (await leggi(0, dim, p.order)) || [];
  if (righe.length < dim || righe.length >= voluto) {
    if (p.limitEsplicito && righe.length >= voluto && voluto >= 2000)
      console.warn('Lettura arrivata al limite di ' + voluto + ' righe: ' + p.table + ' ' + p.filter);
    return righe;
  }
  // servono altre pagine: l ordine deve essere STABILE e univoco, altrimenti fra
  // una pagina e l altra righe con lo stesso valore (stessa data) possono comparire
  // due volte o mancare. Spareggio: la chiave per le tabelle senza id, altrimenti
  // l id (vale anche se la lettura sceglie colonne senza id: l ordine e nel database;
  // una tabella senza id non elencata da errore dal database invece di dati a meta).
  const spareggio = _SEC_CHIAVE_SENZA_ID[p.table] || 'id ASC';
  const ordine = p.order ? p.order + ', ' + spareggio : spareggio;
  righe = (await leggi(0, dim, ordine)) || [];
  for (let pagina = 1; pagina < 60 && righe.length < voluto; pagina++) {
    const altre = (await leggi(righe.length, Math.min(dim, voluto - righe.length), ordine)) || [];
    righe = righe.concat(altre);
    if (altre.length < dim) break;
  }
  return righe;
}
async function secGet(path) {
  let tk = getOpToken();
  if (tk) {
    const p = _parseRestFilter(path); // un filtro non valido e' un errore del programma: si vede subito
    const leggi = (t) => _secLeggiTutto(t, p);
    // Token scaduto o rete caduta: un nuovo tentativo (_conSessione). Ogni altro
    // errore resta visibile: il vecchio ripiego anonimo tornava [] (la RLS blocca
    // tutto) e l'app mostrava liste vuote come se fosse normale, azzerando le cache.
    return (await _conSessione(leggi, tk)) || [];
  }
  return sbGet(path);
}
async function _secPostRaw(table, data) {
  const tk = getOpToken();
  if (!tk) return sbPost(table, data);
  // come secPatch e secDel: token scaduto o rete caduta -> rinnovo e UN nuovo tentativo;
  // ogni altro errore del database arriva a chi chiama. Prima la sessione scaduta non si
  // rinnovava qui (le registrazioni nuove fallivano con "Errore salvataggio") e un
  // errore di rete ripiegava sulla scrittura anonima, bloccata in silenzio dalle regole.
  const scrivi = (t) => _rpcSicura('secure_insert', { p_token: t, p_table: table, p_data: data });
  try {
    const r = await _conSessione(scrivi, tk, true);
    return r ? [r] : [];
  } catch (e) {
    if (e.sessione || !/Failed to fetch|NetworkError/i.test(e.message || '')) throw e;
    // riga con il suo numero (registrazioni, ...): si riprova, e un "esiste gia" vuol dire
    // che la prima richiesta era arrivata
    if (data && !Array.isArray(data) && data.id != null) {
      await new Promise((x) => setTimeout(x, 800));
      try {
        const r = await scrivi(getOpToken() || tk);
        return r ? [r] : [];
      } catch (e2) {
        if (/duplicate key|already exists|23505/i.test(e2.message || '')) return [data];
        throw e2;
      }
    }
    const err = new Error(
      'Connessione interrotta durante il salvataggio: controlla se è stato salvato prima di riprovare',
    );
    err.rete = true;
    throw err;
  }
}
// SOSTITUZIONE IN UN COLPO SOLO (fabbisogno del mese, import Maison di un giorno): il
// database cancella le righe del filtro e inserisce le nuove nella stessa operazione;
// se qualcosa va storto non cambia niente. Prima si cancellava e poi si reinseriva a
// pezzi: con la rete caduta a meta il mese restava senza fabbisogno.
// Su un server non ancora aggiornato (funzione assente) si usa la strada di prima.
async function secSostituisci(table, filter, righe) {
  const tk = getOpToken();
  const sql = _filtroSqlDaRest(filter);
  if (!sql) throw new Error('secSostituisci senza filtro su ' + table);
  if (tk) {
    const opDel = _annullaPronto() ? await window.Annulla.primaDiDel(table, filter) : null;
    try {
      const r = await _conSessione(
        (t) => _rpcSicura('secure_sostituisci', { p_token: t, p_table: table, p_filter: sql, p_rows: righe }),
        tk,
        true,
      );
      if (opDel) window.Annulla.conferma(opDel);
      const nuove = Array.isArray(r) ? r : [];
      if (_annullaPronto() && nuove.length) window.Annulla.dopoPost(table, nuove);
      return nuove;
    } catch (e) {
      const manca =
        e.status === 404 || /secure_sostituisci|PGRST202|Could not find the function/i.test(e.message || '');
      if (!manca) throw e;
    }
  }
  await secDel(table, filter);
  const out = [];
  for (let i = 0; i < righe.length; i += 10) {
    const parte = await Promise.all(righe.slice(i, i + 10).map((x) => secPost(table, x)));
    parte.forEach((p) => out.push(...(p || [])));
  }
  return out;
}
// Converte un filtro REST (id=eq.123&nome=eq.X) nel filtro SQL per le RPC secure_*
// Ogni clausola passa da _filtroSqlClausola: un operatore che il canale non
// conosce (or=, not., cs. ...) e' un errore, non una clausola che sparisce.
function _filtroSqlDaRest(filter) {
  return String(filter || '')
    .split('&')
    .filter((p) => p.trim() !== '')
    .map((p) => {
      const [k] = p.split('=');
      const rest = p.substring(k.length + 1);
      return _filtroSqlClausola(k, rest);
    })
    .join(' AND ');
}
async function _secPatchRaw(table, filter, data) {
  const tk = getOpToken();
  if (tk) {
    // Un filtro vuoto aggiornerebbe TUTTA la tabella: mai.
    const sql = _filtroSqlDaRest(filter);
    if (!sql) throw new Error('secPatch senza filtro su ' + table);
    const scrivi = (t) => _rpcSicura('secure_update', { p_token: t, p_table: table, p_filter: sql, p_data: data });
    // Token scaduto o rete caduta: un nuovo tentativo. Ogni altro errore e' VISIBILE:
    // il vecchio fallback anonimo veniva bloccato in silenzio dalla RLS (0 righe
    // toccate ma nessun errore) e l'app credeva di aver salvato · dati "fantasma".
    await _conSessione(scrivi, tk);
  } else {
    await sbPatch(table, filter, data);
  }
}
async function _secDelRaw(table, filter) {
  const tk = getOpToken();
  if (tk) {
    // Un filtro vuoto o non tradotto cancellerebbe piu' del voluto: mai.
    const sql = _filtroSqlDaRest(filter);
    if (!sql) throw new Error('secDel senza filtro su ' + table);
    const cancella = (t) => _rpcSicura('secure_delete', { p_token: t, p_table: table, p_filter: sql });
    // Come secPatch; mai fallback anonimo silenzioso (la RLS rispondeva OK senza
    // cancellare nulla → le righe "riapparivano")
    await _conSessione(cancella, tk);
  } else {
    await sbDel(table, filter);
  }
}
async function getImp(k) {
  const d = await secGet('impostazioni?chiave=eq.' + k + '&select=valore');
  return d.length ? d[0].valore : null;
}
// PIU IMPOSTAZIONI IN UNA SOLA LETTURA (all avvio erano 29 letture separate):
// ritorna i valori nello stesso ordine delle chiavi, null se la chiave non c e
async function getImpMolte(chiavi) {
  const d = (await secGet('impostazioni?chiave=in.(' + chiavi.join(',') + ')&select=chiave,valore&limit=1000')) || [];
  const per = {};
  d.forEach((r) => (per[r.chiave] = r.valore));
  return chiavi.map((k) => (Object.prototype.hasOwnProperty.call(per, k) ? per[k] : null));
}
async function _setImpRaw(k, v) {
  const tk = getOpToken();
  if (tk) {
    // Un'impostazione non salvata e' un errore da vedere (prima si tentavano
    // tre strade in silenzio e l'ultima poteva fallire senza dirlo).
    const salva = (t) => _rpcSicura('upsert_impostazione', { p_token: t, p_chiave: k, p_valore: v });
    await _conSessione(salva, tk);
    return;
  }
  await secPatch('impostazioni', 'chiave=eq.' + k, { valore: v });
  const check = await getImp(k);
  if (check !== v) await secPost('impostazioni', { chiave: k, valore: v });
}

// ---- ANNULLA / RIPRISTINA generale: ogni scrittura viene annotata (js/annulla.js) ----
function _annullaPronto() {
  return typeof window !== 'undefined' && window.Annulla && typeof window.Annulla.primaDiPatch === 'function';
}
// COLLABORATORE NUOVO, da qualsiasi strada (import Excel, Diario, moduli, Gestione
// collaboratori, cestino): riceve i turni bloccati di partenza del suo settore
// (Piano > Impostazioni > Preferenze, es. Slots S1 e S3 che danno le pause in cassa e
// reception). Poi si cambiano come sempre. Se il salvataggio indica gia i turni
// bloccati, vale quello.
function _collabNuovoConBloccati(data) {
  const una = (d) => {
    if (!d || typeof d !== 'object' || d.turni_bloccati !== undefined) return d;
    const cod = typeof pianoBloccatiDiPartenza === 'function' ? pianoBloccatiDiPartenza(d.reparto_dip || 'slots') : '';
    return cod ? Object.assign({}, d, { turni_bloccati: cod }) : d;
  };
  return Array.isArray(data) ? data.map(una) : una(data);
}
async function secPost(table, data) {
  if (table === 'collaboratori') data = _collabNuovoConBloccati(data);
  const r = await _secPostRaw(table, data);
  if (_annullaPronto()) window.Annulla.dopoPost(table, Array.isArray(r) ? r : r ? [r] : []);
  return r;
}
async function secPatch(table, filter, data) {
  const op = _annullaPronto() ? await window.Annulla.primaDiPatch(table, filter, data) : null;
  await _secPatchRaw(table, filter, data);
  if (op) window.Annulla.conferma(op);
  // SCELTE DEL PIANO (solo notti, solo diurni, giorni...): il database ne registra il cambio
  // (migrazione 20260923); qui si rilegge lo storico, da qualsiasi strada arrivi il salvataggio
  if (
    table === 'collaboratori' &&
    data &&
    typeof pianoScelteCambiate === 'function' &&
    typeof PianoScelte !== 'undefined' &&
    PianoScelte.CAMPI.some((k) => Object.prototype.hasOwnProperty.call(data, k))
  )
    pianoScelteCambiate();
}
async function secDel(table, filter) {
  const op = _annullaPronto() ? await window.Annulla.primaDiDel(table, filter) : null;
  await _secDelRaw(table, filter);
  if (op) window.Annulla.conferma(op);
}
async function setImp(k, v) {
  const pre = _annullaPronto() ? await window.Annulla.primaDiImp(k) : null;
  await _setImpRaw(k, v);
  if (_annullaPronto()) window.Annulla.dopoImp(pre, k, v);
}

/**
 * Diario Collaboratori · Casino Lugano SA
 * © 2026 Suisse Prestige Sagl, Via Rinaldo Simen 18, 6900 Lugano, Svizzera. Tutti i diritti riservati.
 * Uso consentito solo con licenza (vedi il file LICENZA).
 * File: chat-ui.js
 */

function getDestinatariSelezionati() {
  return [...document.querySelectorAll('#nota-dest-box input[type=checkbox]:not(#nota-tutti)')]
    .filter((cb) => cb.checked)
    .map((cb) => cb.value);
}
async function inviaNotaCollega() {
  const dests = getDestinatariSelezionati(),
    msg = document.getElementById('nota-msg').value.trim(),
    da = getOperatore();
  if (!da) {
    toast('Seleziona prima un operatore (in alto)');
    return;
  }
  if (!dests.length) {
    toast('Seleziona almeno un destinatario');
    return;
  }
  if (!msg) {
    toast('Scrivi un messaggio');
    _highlightField('nota-msg');
    return;
  }
  const msgEnc = await encryptNota(msg);
  try {
    if (dests.length === 1) {
      // 1-to-1
      await _chatInsertMessage({
        da,
        partner: dests[0],
        messaggioCifrato: msgEnc,
        messaggioPlain: msg,
      });
    } else {
      // Gruppo ad-hoc → crea custom group
      const legacyGid =
        '__gruppo_custom_' +
        [da, ...dests]
          .sort()
          .join('|')
          .replace(/[^a-zA-Z0-9]/g, '_')
          .substring(0, 60);
      await _chatInsertMessage({
        da,
        partner: 'gruppo:' + legacyGid,
        messaggioCifrato: msgEnc,
        messaggioPlain: msg,
        gruppoMembers: [da, ...dests],
      });
    }
    document.getElementById('nota-msg').value = '';
    document.querySelectorAll('#nota-dest-box input[type=checkbox]').forEach((cb) => (cb.checked = false));
    renderNoteCollega();
    toast('Nota inviata a ' + dests.join(', '));
    inviaPush(dests, 'Nota da ' + da, msg.substring(0, 120), 'nota', true);
  } catch (e) {
    toastNonRiuscito('Nota NON inviata', e);
  }
}
async function segnaNotaLetta(id) {
  try {
    await _chatPatchMessage(id, { letta: true });
    renderNoteCollega();
  } catch (e) {
    toastNonRiuscito('Nota NON segnata come letta', e);
  }
}
function rispondiNota(mittente, notaId) {
  // Segna come letta se non lo è
  const nota = noteColleghiCache.find((n) => n.id === notaId);
  if (nota && !nota.letta) segnaNotaLetta(notaId);
  // FIX: se il messaggio era in un gruppo, apri la chat del gruppo (non la chat privata col mittente)
  let convKey = mittente;
  if (nota && nota.gruppo_id && nota.gruppo_id.startsWith('__gruppo_')) {
    convKey = 'gruppo:' + nota.gruppo_id;
  }
  apriConversazione(convKey);
  // Focus on chat input
  setTimeout(() => {
    const ta = document.getElementById('nota-msg-chat');
    if (ta) {
      ta.focus();
      ta.placeholder = 'Rispondi a ' + mittente + '...';
    }
  }, 200);
}
async function eliminaNotaCollega(id, ruolo) {
  if (!(await chiediConferma('Eliminare questa nota?'))) return;
  // ENTERPRISE: id e' chat_messages.id, basta UNA operazione (nascondi per me)
  const campo = ruolo === 'mitt' ? 'nascosta_mitt' : 'nascosta_dest';
  try {
    await _chatPatchMessage(id, { [campo]: true });
    renderNoteCollega();
    toast('Nota rimossa');
  } catch (e) {
    toastNonRiuscito('Nota NON eliminata', e);
  }
}
function modificaNotaCollega(id) {
  const n = noteColleghiCache.find((n) => n.id === id);
  if (!n) return;
  const gid = n.gruppo_id;
  const _nTime2 = new Date(n.created_at || 0).getTime();
  const gruppo = gid
    ? noteColleghiCache.filter(
        (x) =>
          x.gruppo_id === gid &&
          x.da_operatore === n.da_operatore &&
          (x.messaggio || '') === (n.messaggio || '') &&
          Math.abs(new Date(x.created_at || 0).getTime() - _nTime2) < 10000,
      )
    : null;
  const destLabel =
    gruppo && gruppo.length > 1 ? gruppo.map((x) => escP(x.a_operatore)).join(', ') : escP(n.a_operatore);
  // FIX EDGE CASE #2: salva snapshot del messaggio corrente per optimistic lock
  // Se al momento del salvataggio il messaggio risulta cambiato (es. modificato altrove via realtime),
  // abortiamo con warning invece di sovrascrivere ciecamente.
  // i segni interni in testa al messaggio (risposta «[REPLY:..]», nome del gruppo «[GNAME:..]»)
  // non si mostrano nel campo e si rimettono uguali salvando: prima il campo mostrava
  // «[REPLY:3:Camponovo Andrea:...]» (A30)
  const _tag = (String(n.messaggio || '').match(/^(?:\[(?:REPLY:\d+:[^:]*:[^\]]*|GNAME:[^\]]*)\])+/) || [''])[0];
  window._editNoteSnapshot = {
    id: id,
    originalMsg: n.messaggio,
    originalCreatedAt: n.created_at,
    tag: _tag,
  };
  const b = document.getElementById('pwd-modal-content');
  b.innerHTML =
    '<h3>Modifica nota</h3><p>Destinatari: <strong>' +
    destLabel +
    '</strong></p><div class="pwd-field"><label>Messaggio</label><textarea id="edit-nota-msg" style="width:100%;min-height:80px;padding:10px;font-family:\'Source Sans 3\',sans-serif;font-size:var(--fs-base,.9375rem);border:1.5px solid var(--line);border-radius:2px;resize:vertical">' +
    escP(String(n.messaggio || '').substring(_tag.length)) +
    '</textarea></div><div class="pwd-modal-btns"><button class="btn-modal-cancel" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">Annulla</button><button class="btn-modal-ok" onclick="salvaModificaNota(' +
    id +
    ')">Salva</button></div>';
  document.getElementById('pwd-modal').classList.remove('hidden');
}
async function salvaModificaNota(id) {
  let msg = document.getElementById('edit-nota-msg').value.trim();
  if (!msg) {
    toast('Scrivi un messaggio');
    return;
  }
  const n = noteColleghiCache.find((n) => n.id === id);
  if (!n) {
    toast('Nota non trovata');
    return;
  }
  // FIX EDGE CASE #2: optimistic lock
  const snap = window._editNoteSnapshot;
  if (snap && snap.id === id && snap.originalMsg !== n.messaggio) {
    toast('La nota è stata modificata altrove. Riapri il messaggio per vedere la versione aggiornata.');
    document.getElementById('pwd-modal').classList.add('hidden');
    window._editNoteSnapshot = null;
    return;
  }
  if (snap && snap.id === id && snap.tag) msg = snap.tag + msg;
  // ENTERPRISE: 1 sola PATCH su chat_messages
  const msgEnc = await encryptNota(msg);
  try {
    await _chatPatchMessage(id, { messaggio: msgEnc });
    // Aggiorna anche la cache locale chat_messages con il testo decifrato per uso immediato
    const cm = chatMessagesCache.find((x) => x.id === id);
    if (cm) {
      cm.messaggio = msg;
      cm._decrypted = true;
    }
    _chatBuildNoteCache();
    document.getElementById('pwd-modal').classList.add('hidden');
    window._editNoteSnapshot = null;
    renderNoteCollega();
    toast('Nota modificata');
  } catch (e) {
    toastNonRiuscito('Nota NON modificata', e);
  }
}
async function eliminaNotaSmart(id) {
  // ENTERPRISE: id e' chat_messages.id. Check letti via chat_message_letti.
  const cm = _chatFindMsg(id);
  if (!cm) return;
  const letti = _chatLetti(id).filter((l) => l.operatore !== cm.da_operatore);
  const qualcunoHaLetto = letti.length > 0;
  if (!qualcunoHaLetto) {
    if (!(await chiediConferma("Nessuno ha ancora letto. Annullare l'invio per tutti?"))) return;
    try {
      await _chatDeleteMessage(id);
      renderNoteCollega();
      toast('Invio annullato per tutti');
    } catch (e) {
      toastErrore('Invio NON annullato: ' + ((e && e.message) || e) + '. Riprova.', 8000);
    }
  } else {
    if (!(await chiediConferma('Eliminare dalla tua vista?'))) return;
    try {
      await _chatPatchMessage(id, { nascosta_mitt: true });
      renderNoteCollega();
      toast('Messaggio eliminato dalla tua vista');
    } catch (e) {
      toastErrore('Messaggio NON nascosto: ' + ((e && e.message) || e) + '. Riprova.', 8000);
    }
  }
}
// _migraNoteGruppi: OBSOLETA dopo refactor enterprise (la migrazione SQL ha gia' creato chat_groups)
async function _migraNoteGruppi() {
  return;
}
function renderNoteCollega() {
  const op = getOperatore();
  if (!op) return;
  const listEl = document.getElementById('note-conv-list');
  if (!listEl) return;
  // Build conversations from noteColleghiCache
  const myNotes = noteColleghiCache.filter((n) => {
    const isMitt = n.da_operatore === op && !n.nascosta_mitt;
    const isDest = n.a_operatore === op && !n.nascosta_dest;
    return isMitt || isDest;
  });
  // Group by conversation partner or group
  const convMap = {};
  myNotes.forEach((n) => {
    let key;
    if (n.gruppo_id && n.gruppo_id.startsWith('__gruppo_')) {
      // Persistent group (department or custom): always show as group for everyone
      key = 'gruppo:' + n.gruppo_id;
    } else if (n.gruppo_id) {
      // Legacy ad-hoc group: keep old behavior
      const gNotes = noteColleghiCache.filter((x) => x.gruppo_id === n.gruppo_id);
      const partners = new Set();
      gNotes.forEach((x) => {
        if (x.da_operatore !== op) partners.add(x.da_operatore);
        if (x.a_operatore !== op) partners.add(x.a_operatore);
      });
      if (partners.size > 1) {
        key = 'gruppo:' + n.gruppo_id;
      } else {
        key = partners.size === 1 ? [...partners][0] : n.da_operatore === op ? n.a_operatore : n.da_operatore;
      }
    } else if (!n.gruppo_id || !n.gruppo_id.startsWith('__gruppo_')) {
      key = n.da_operatore === op ? n.a_operatore : n.da_operatore;
    } else {
      key = 'gruppo:' + n.gruppo_id;
    }
    if (!convMap[key]) convMap[key] = { partner: key, notes: [], unread: 0, lastTime: '' };
    if (!convMap[key].notes.find((x) => x.id === n.id)) convMap[key].notes.push(n);
    if (n.a_operatore === op && !n.letta) convMap[key].unread++;
    const t = n.created_at || '';
    if (t > convMap[key].lastTime) convMap[key].lastTime = t;
  });
  // Lista unica ordinata per data ultimo messaggio (stile WhatsApp): groups e singoli mescolati
  const allConvs = Object.values(convMap).sort((a, b) => b.lastTime.localeCompare(a.lastTime));
  // Render conversation list
  let html =
    '<div style="position:relative"><div class="conv-new-btn" id="conv-new-wrap" onclick="toggleConvNewDropdown(event)">&#43; Nuova conversazione</div>';
  html +=
    '<div id="conv-new-dropdown" class="conv-new-dropdown" style="display:none;position:absolute;left:0;right:0;z-index:100;box-shadow:0 4px 12px rgba(0,0,0,.15)"></div></div>';
  html +=
    '<div style="padding:8px 10px;border-bottom:1px solid var(--line)"><input type="text" id="conv-search-input" placeholder="Cerca conversazione..." oninput="filtraConversazioni()" class="campo-cerca campo-cerca-pieno"></div>';
  if (!allConvs.length) {
    html +=
      '<div style="padding:20px;text-align:center;color:var(--muted);font-size:var(--fs-md,.875rem)">Nessuna conversazione</div>';
  }
  // Lista mescolata: l'ultimo che scrive (gruppo o persona) sale in cima
  allConvs.forEach((c) => {
    _renderConvItem(c);
  });
  function _renderConvItem(c) {
    const isActive = window._noteConvAttiva === c.partner;
    const isGroup = c.partner.startsWith('gruppo:');
    const _gid = isGroup ? c.partner.replace('gruppo:', '') : '';
    const _customNome = _gid.startsWith('__gruppo_custom_') ? _getGruppoNome(_gid) : '';
    const partnerLabel =
      _gid.startsWith('__gruppo_') && getRepartoInfo(_gid.replace('__gruppo_', ''))
        ? 'Tutti ' + repartoLabel(_gid.replace('__gruppo_', ''))
        : _gid === '__gruppo_tutti'
          ? 'Tutti'
          : _customNome
            ? escP(_customNome)
            : isGroup
              ? _chatGroupLabel(c)
              : escP(c.partner);
    const lastNote = c.notes.sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
    const _prevMsg = lastNote
      ? (lastNote.messaggio || '')
          .replace(/\[REPLY:\d+:[^:]*:[^\]]*\]/g, '')
          .replace(/\[GNAME:[^\]]*\]/g, '')
          .trim()
      : '';
    const preview = lastNote
      ? (lastNote.da_operatore === op ? 'Tu: ' : '') + _prevMsg.substring(0, 40) + (_prevMsg.length > 40 ? '...' : '')
      : '';
    const timeStr = lastNote ? _chatTimeShort(lastNote.created_at) : '';
    const rep = !isGroup ? operatoriRepartoMap[c.partner] || '' : '';
    const repBadge = _repBadge(rep, true);
    html +=
      '<div class="conv-item' +
      (isActive ? ' active' : '') +
      '" data-conv-name="' +
      (c.partner + ' ' + preview).toLowerCase().replace(/"/g, '') +
      '" onclick="apriConversazione(\'' +
      _jsArg(c.partner) +
      '\')">';
    html += '<div style="display:flex;justify-content:space-between;align-items:center">';
    const _pLog = !isGroup ? logCache.find((l) => l.operatore === c.partner) : null;
    const _pOnline = _pLog && Date.now() - new Date(_pLog.created_at).getTime() < 300000;
    const _onlineDot = _pOnline
      ? '<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#2c6e49;margin-right:4px;vertical-align:middle"></span>'
      : '';
    html +=
      '<div style="font-weight:' +
      (c.unread > 0 ? '700' : '600') +
      ';font-size:var(--fs-md,.875rem);color:var(--ink)">' +
      _onlineDot +
      partnerLabel +
      repBadge +
      '</div>';
    html += '<div style="display:flex;align-items:center;gap:6px">';
    if (c.unread > 0) html += '<span class="conv-badge">' + c.unread + '</span>';
    html += '<span style="font-size:var(--fs-sm,.8125rem);color:var(--muted)">' + timeStr + '</span>';
    html += '</div></div>';
    html +=
      '<div style="font-size:var(--fs-sm,.8125rem);color:var(--muted);margin-top:3px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap' +
      (c.unread > 0 ? ';font-weight:600;color:var(--ink)' : '') +
      '">' +
      escP(preview) +
      '</div>';
    html += '</div>';
  }
  listEl.innerHTML = html;
  // Position the dropdown correctly
  const wrapEl = document.getElementById('conv-new-wrap');
  if (wrapEl) wrapEl.style.position = 'relative';
  // Render active chat
  if (window._noteConvAttiva) {
    renderNoteChat(window._noteConvAttiva);
  } else {
    // Show placeholder on desktop
    const chatArea = document.getElementById('note-chat-area');
    const header = document.getElementById('note-chat-header');
    const msgs = document.getElementById('note-chat-messages');
    const inp = document.getElementById('note-chat-input');
    if (window.innerWidth > 700) {
      chatArea.classList.remove('chat-hidden');
      header.innerHTML = '<span style="color:var(--muted);font-weight:400">Note Colleghi</span>';
      msgs.innerHTML =
        '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:var(--muted);font-size:var(--fs-base,.9375rem)">Seleziona una conversazione</div>';
      inp.style.display = 'none';
    }
  }
}
function _nomeBreve(nome) {
  // "Pisano Pamela" → "Pamela P." / "Rondinella Alessio" → "Alessio R."
  const parts = (nome || '').trim().split(/\s+/);
  if (parts.length < 2) return nome;
  // Cognome = primo, Nome = secondo (convenzione casino)
  return parts.slice(1).join(' ') + ' ' + parts[0].charAt(0) + '.';
}
function _chatGroupLabel(conv) {
  const op = getOperatore();
  const partners = new Set();
  conv.notes.forEach((n) => {
    if (n.da_operatore !== op) partners.add(n.da_operatore);
    if (n.a_operatore !== op) partners.add(n.a_operatore);
  });
  const arr = [...partners];
  if (arr.length <= 3) return arr.map((p) => escP(_nomeBreve(p))).join(', ');
  return escP(_nomeBreve(arr[0])) + ', ' + escP(_nomeBreve(arr[1])) + ' +' + (arr.length - 2);
}
function _chatTimeShort(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  const now = new Date();
  const today = oggiLocale();
  const dateStr = dataLocaleISO(d);
  if (dateStr === today)
    return d.toLocaleTimeString('it-IT', {
      hour: '2-digit',
      minute: '2-digit',
    });
  const ieri = new Date(now);
  ieri.setDate(ieri.getDate() - 1);
  if (dateStr === dataLocaleISO(ieri)) return 'Ieri';
  return d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' });
}
function _chatDateLabel(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  const now = new Date();
  const today = oggiLocale();
  const dateStr = dataLocaleISO(d);
  if (dateStr === today) return 'Oggi';
  const ieri = new Date(now);
  ieri.setDate(ieri.getDate() - 1);
  if (dateStr === dataLocaleISO(ieri)) return 'Ieri';
  return d.toLocaleDateString('it-IT', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}
function toggleConvNewDropdown(ev) {
  ev.stopPropagation();
  const dd = document.getElementById('conv-new-dropdown');
  if (!dd) return;
  if (dd.style.display !== 'none') {
    dd.style.display = 'none';
    return;
  }
  const op = getOperatore();
  const tutti = operatoriAuthCache
    .map((o) => o.nome)
    .sort()
    .filter((n) => n && n !== op);
  const myRep = operatoriRepartoMap[op] || 'entrambi';
  let h = '';
  // Group buttons
  h +=
    '<div onclick="event.stopPropagation();apriConversazioneGruppo(\'tutti\')" style="font-weight:700;color:var(--ink)">Tutti</div>';
  getReparti().forEach(function (r) {
    if (myRep !== r.key && myRep !== 'entrambi') return;
    h +=
      '<div onclick="event.stopPropagation();apriConversazioneGruppo(\'' +
      r.key +
      '\')" style="font-weight:700;--cat:' +
      r.colore +
      ';color:var(--cat)">Tutti ' +
      escP(r.label) +
      '</div>';
  });
  h += '<div style="height:1px;background:var(--line);padding:0;cursor:default"></div>';
  tutti.forEach((n) => {
    const rep = operatoriRepartoMap[n] || 'entrambi';
    const badge = _repBadge(rep);
    h +=
      '<div style="display:flex;align-items:center;gap:8px" onclick="event.stopPropagation()"><input type="checkbox" class="conv-group-cb" value="' +
      escP(n).replace(/"/g, '&quot;') +
      '" onchange="_aggiornaGruppoBtn()" style="cursor:pointer;width:16px;height:16px;flex-shrink:0"><span onclick="apriConversazione(\'' +
      _jsArg(n) +
      "');document.getElementById('conv-new-dropdown').style.display='none'\" style=\"flex:1;cursor:pointer\">" +
      escP(n) +
      badge +
      '</span></div>';
  });
  h +=
    '<div id="conv-group-action" style="display:none;padding:8px 12px;border-top:1px solid var(--line);text-align:center"><button onclick="event.stopPropagation();_apriGruppoSelezionato()" style="padding:6px 16px;background:var(--accent2);color:white;border:none;border-radius:2px;cursor:pointer;font-size:var(--fs-md,.875rem);font-weight:600;font-family:Source Sans 3,sans-serif">Crea gruppo (<span id="conv-group-count">0</span>)</button></div>';
  dd.innerHTML = h;
  dd.style.display = 'block';
  // Close on outside click
  setTimeout(() => {
    document.addEventListener(
      'click',
      function _cl() {
        dd.style.display = 'none';
        document.removeEventListener('click', _cl);
      },
      { once: true },
    );
  }, 0);
}
// Amministratore di un gruppo personalizzato = chi lo ha creato (primo
// messaggio). Unica fonte per l'intestazione e per le azioni: rinominare e
// cambiare i membri si controllano anche qui, non solo nei pulsanti.
function _adminGruppo(gid) {
  const note = noteColleghiCache
    .filter((x) => x.gruppo_id === gid)
    .sort((a, b) => (a.created_at || '').localeCompare(b.created_at || ''));
  return note.length ? note[0].da_operatore : '';
}
function _sonoAdminGruppo(gid) {
  const adm = String(gid || '').startsWith('__gruppo_custom_') ? _adminGruppo(gid) : '';
  if (adm && adm === getOperatore()) return true;
  toast('Solo chi ha creato il gruppo può modificarlo');
  return false;
}
async function _rinominaGruppo(gid, partner) {
  if (!_sonoAdminGruppo(gid)) return;
  const nomeAttuale = _getGruppoNome(gid) || '';
  const nuovo = await chiediTesto('Nuovo nome del gruppo:', nomeAttuale);
  if (nuovo === null) return;
  const label = nuovo.trim();
  if (label) localStorage.setItem('_gruppo_nome_' + gid, label);
  else localStorage.removeItem('_gruppo_nome_' + gid);
  // ENTERPRISE: aggiorna nome direttamente su chat_groups + invia messaggio sistema GNAME
  const op = getOperatore();
  const group = chatGroupsCache.find((g) => g.legacy_gid === gid || String(g.id) === gid);
  if (group && label) {
    try {
      await secPatch('chat_groups', 'id=eq.' + group.id, { nome: label });
      group.nome = label;
    } catch (e) {
      console.warn('Update nome gruppo:', e.message);
    }
  }
  if (group && label) {
    const msgTxt = '[GNAME:' + label + ']Gruppo rinominato in "' + label + '"';
    const msgEnc = await encryptNota(msgTxt);
    try {
      await _chatInsertMessage({
        da: op,
        partner: 'gruppo:' + gid,
        messaggioCifrato: msgEnc,
        messaggioPlain: msgTxt,
      });
    } catch (e) {
      console.warn('Send GNAME message:', e.message);
    }
  }
  logAzione('Gruppo rinominato', (nomeAttuale || 'senza nome') + ' → ' + (label || 'nomi automatici'));
  renderNoteChat(partner);
  renderNoteCollega();
  toast('Gruppo rinominato');
}
function _apriRimuoviMembri(gid, partner) {
  if (!_sonoAdminGruppo(gid)) return;
  const op = getOperatore();
  const allGruppo = noteColleghiCache.filter((x) => x.gruppo_id === gid);
  const membri = new Set();
  allGruppo.forEach((n) => {
    if (n.da_operatore !== op) membri.add(n.da_operatore);
    if (n.a_operatore !== op) membri.add(n.a_operatore);
  });
  const arr = [...membri].sort();
  if (arr.length < 2) {
    toast('Il gruppo deve avere almeno 2 membri');
    return;
  }
  const mc = document.getElementById('pwd-modal-content');
  let html = '<h3>Rimuovi dal gruppo</h3>';
  html +=
    '<p style="color:var(--muted);font-size:var(--fs-md,.875rem);margin-bottom:12px">Seleziona chi rimuovere. I messaggi futuri non verranno più inviati a questa persona.</p>';
  html += '<div style="max-height:250px;overflow-y:auto">';
  arr.forEach((n) => {
    html +=
      '<div style="padding:6px 0;display:flex;align-items:center;gap:8px"><input type="checkbox" class="rm-member-cb" value="' +
      escP(n).replace(/"/g, '&quot;') +
      '" style="width:16px;height:16px"><span>' +
      escP(n) +
      '</span></div>';
  });
  html += '</div>';
  html +=
    '<div class="pwd-modal-btns"><button class="btn-modal-cancel" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">Annulla</button><button class="btn-modal-ok" style="background:var(--accent)" onclick="_confermaRimuoviMembri(\'' +
    _jsArg(gid) +
    "','" +
    _jsArg(partner) +
    '\')">Rimuovi</button></div>';
  mc.innerHTML = html;
  document.getElementById('pwd-modal').classList.remove('hidden');
}
async function _confermaRimuoviMembri(gid, partner) {
  if (!_sonoAdminGruppo(gid)) return;
  const cbs = document.querySelectorAll('.rm-member-cb:checked');
  let daRimuovere = [...cbs].map((cb) => cb.value);
  if (!daRimuovere.length) {
    toast('Seleziona almeno una persona');
    return;
  }
  const op = getOperatore();
  // ENTERPRISE: rimuovi membri direttamente da chat_group_members
  const group = chatGroupsCache.find((g) => g.legacy_gid === gid || String(g.id) === gid);
  if (!group) {
    toast('Gruppo non trovato');
    return;
  }
  const nonRimossi = [];
  for (const m of daRimuovere) {
    try {
      await secDel('chat_group_members', 'group_id=eq.' + group.id + '&operatore=eq.' + encodeURIComponent(m));
      chatGroupMembersCache = chatGroupMembersCache.filter((x) => !(x.group_id === group.id && x.operatore === m));
    } catch (e) {
      console.warn('Remove member fallita:', e.message);
      nonRimossi.push(m);
    }
  }
  // chi non e stato tolto non si annuncia come rimosso (prima si diceva comunque "rimosso")
  if (nonRimossi.length) {
    toastErrore('Non rimossi dal gruppo: ' + nonRimossi.map((n) => _nomeBreve(n)).join(', '), 8000);
    daRimuovere = daRimuovere.filter((m) => !nonRimossi.includes(m));
    if (!daRimuovere.length) return;
  }
  // Manda messaggio di sistema notificando la rimozione
  const msgTxt =
    daRimuovere.map((n) => _nomeBreve(n)).join(', ') +
    ' rimoss' +
    (daRimuovere.length === 1 ? 'o/a' : 'i') +
    ' dal gruppo';
  const msgEnc = await encryptNota(msgTxt);
  try {
    await _chatInsertMessage({
      da: op,
      partner: 'gruppo:' + gid,
      messaggioCifrato: msgEnc,
      messaggioPlain: msgTxt,
    });
  } catch (e) {}
  document.getElementById('pwd-modal').classList.add('hidden');
  logAzione('Membro rimosso dal gruppo', daRimuovere.join(', ') + ' rimossi da ' + (_getGruppoNome(gid) || 'gruppo'));
  renderNoteChat(partner);
  renderNoteCollega();
  toast(daRimuovere.map((n) => _nomeBreve(n)).join(', ') + ' rimoss' + (daRimuovere.length === 1 ? 'o/a' : 'i'));
}
function _aggiornaGruppoBtn() {
  const cbs = document.querySelectorAll('.conv-group-cb:checked');
  const action = document.getElementById('conv-group-action');
  const count = document.getElementById('conv-group-count');
  if (action) {
    action.style.display = cbs.length >= 2 ? 'block' : 'none';
  }
  if (count) count.textContent = cbs.length;
}
async function _apriGruppoSelezionato() {
  const cbs = document.querySelectorAll('.conv-group-cb:checked');
  const dests = [...cbs].map((cb) => cb.value);
  if (dests.length < 2) {
    toast('Seleziona almeno 2 persone');
    return;
  }
  // Chiedi nome gruppo
  const nomeDefault =
    dests.length <= 3
      ? dests.map((n) => _nomeBreve(n)).join(', ')
      : _nomeBreve(dests[0]) + ', ' + _nomeBreve(dests[1]) + ' +' + (dests.length - 2);
  const nomeGruppo = await chiediTesto('Nome del gruppo (oppure lascia vuoto):', nomeDefault);
  if (nomeGruppo === null) return; // annullato
  const label = nomeGruppo.trim() || nomeDefault;
  const op = getOperatore();
  const membri = [op, ...dests].sort().join('|');
  // FIX EDGE CASE #3: per gruppi corti il gid e' come prima (backward compat),
  // per gruppi lunghi (>60 char puliti) appende un hash deterministico per evitare collisioni di troncamento.
  const _cleanMembri = membri.replace(/[^a-zA-Z0-9]/g, '_');
  let gid;
  if (_cleanMembri.length <= 60) {
    gid = '__gruppo_custom_' + _cleanMembri;
  } else {
    // Hash djb2 short, alphanumeric · guarantees uniqueness anche per truncation collisions
    let _h = 5381;
    for (let _i = 0; _i < _cleanMembri.length; _i++) _h = ((_h << 5) + _h + _cleanMembri.charCodeAt(_i)) | 0;
    const _hash = Math.abs(_h).toString(36);
    gid = '__gruppo_custom_' + _cleanMembri.substring(0, 50) + '_' + _hash;
  }
  // Salva nome gruppo in localStorage + nel gid per condividerlo
  localStorage.setItem('_gruppo_nome_' + gid, label);
  window._noteConvGruppo = {
    reparto: 'custom',
    dests: dests,
    gid: gid,
    label: label,
  };
  window._noteConvAttiva = 'gruppo:' + gid;
  const dd = document.getElementById('conv-new-dropdown');
  if (dd) dd.style.display = 'none';
  _chatShowArea();
  renderNoteChat(window._noteConvAttiva);
  renderNoteCollega();
}
// il nome arriva dal testo dei messaggi: niente caratteri di markup (un nome con codice
// HTML veniva eseguito nell intestazione di chi apriva la chat)
function _gruppoNomePulito(v) {
  return String(v || '')
    .replace(/[<>"'`&]/g, '')
    .trim()
    .substring(0, 80);
}
function _getGruppoNome(gid) {
  const ls = _gruppoNomePulito(localStorage.getItem('_gruppo_nome_' + gid));
  if (ls) return ls;
  // Cerca il nome più recente nei messaggi del gruppo (tag [GNAME:...])
  const notes = noteColleghiCache
    .filter((n) => n.gruppo_id === gid && (n.messaggio || '').includes('[GNAME:'))
    .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
  if (notes.length) {
    const gm = (notes[0].messaggio || '').match(/\[GNAME:([^\]]+)\]/);
    const nome = gm ? _gruppoNomePulito(gm[1]) : '';
    if (nome) {
      localStorage.setItem('_gruppo_nome_' + gid, nome);
      return nome;
    }
  }
  return '';
}
function _apriAggiungiMembri(gid, partner) {
  if (!_sonoAdminGruppo(gid)) return;
  const op = getOperatore();
  // Trova membri attuali dal DB
  const allGruppo = noteColleghiCache.filter((x) => x.gruppo_id === gid);
  const membriAttuali = new Set();
  membriAttuali.add(op);
  allGruppo.forEach((n) => {
    membriAttuali.add(n.da_operatore);
    membriAttuali.add(n.a_operatore);
  });
  // Tutti gli operatori disponibili
  const tutti = operatoriAuthCache
    .map((o) => o.nome)
    .sort()
    .filter((n) => n && !membriAttuali.has(n));
  if (!tutti.length) {
    toast('Tutti gli operatori sono già nel gruppo');
    return;
  }
  const mc = document.getElementById('pwd-modal-content');
  let html = '<h3>Aggiungi al gruppo</h3>';
  html +=
    '<p style="color:var(--muted);font-size:var(--fs-md,.875rem);margin-bottom:12px">Membri attuali: ' +
    [...membriAttuali].map((n) => escP(_nomeBreve(n))).join(', ') +
    '</p>';
  html += '<div style="max-height:250px;overflow-y:auto">';
  tutti.forEach((n) => {
    const rep = operatoriRepartoMap[n] || 'entrambi';
    const badge = _repBadge(rep);
    html +=
      '<div style="padding:6px 0;display:flex;align-items:center;gap:8px"><input type="checkbox" class="add-member-cb" value="' +
      escP(n).replace(/"/g, '&quot;') +
      '" style="width:16px;height:16px"><span>' +
      escP(n) +
      badge +
      '</span></div>';
  });
  html += '</div>';
  html +=
    '<div class="pwd-modal-btns"><button class="btn-modal-cancel" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">Annulla</button><button class="btn-modal-ok" onclick="_confermaAggiungiMembri(\'' +
    _jsArg(gid) +
    "','" +
    _jsArg(partner) +
    '\')">Aggiungi</button></div>';
  mc.innerHTML = html;
  document.getElementById('pwd-modal').classList.remove('hidden');
}
async function _confermaAggiungiMembri(gid, partner) {
  if (!_sonoAdminGruppo(gid)) return;
  const cbs = document.querySelectorAll('.add-member-cb:checked');
  const nuovi = [...cbs].map((cb) => cb.value);
  if (!nuovi.length) {
    toast('Seleziona almeno una persona');
    return;
  }
  const op = getOperatore();
  const msgTxt =
    nuovi.map((n) => _nomeBreve(n)).join(', ') + ' aggiunt' + (nuovi.length === 1 ? 'o/a' : 'i') + ' al gruppo';
  const msgEnc = await encryptNota(msgTxt);
  try {
    // ENTERPRISE: aggiungi membri direttamente in chat_group_members + invia messaggio sistema
    const group = chatGroupsCache.find((g) => g.legacy_gid === gid || String(g.id) === gid);
    if (group) {
      for (const m of nuovi) {
        if (!chatGroupMembersCache.some((x) => x.group_id === group.id && x.operatore === m)) {
          try {
            await secPost('chat_group_members', {
              group_id: group.id,
              operatore: m,
            });
            chatGroupMembersCache.push({
              group_id: group.id,
              operatore: m,
              joined_at: new Date().toISOString(),
            });
          } catch (e) {
            console.warn('Add member fallita:', e.message);
          }
        }
      }
    }
    // Messaggio di sistema notificando l'aggiunta
    await _chatInsertMessage({
      da: op,
      partner: 'gruppo:' + gid,
      messaggioCifrato: msgEnc,
      messaggioPlain: msgTxt,
    });
    document.getElementById('pwd-modal').classList.add('hidden');
    // Aggiorna nome gruppo se salvato
    const nomeGruppo = _getGruppoNome(gid);
    if (!nomeGruppo) {
      const allMembri = new Set();
      noteColleghiCache
        .filter((x) => x.gruppo_id === gid)
        .forEach((n) => {
          if (n.da_operatore !== op) allMembri.add(n.da_operatore);
          if (n.a_operatore !== op) allMembri.add(n.a_operatore);
        });
      const arr = [...allMembri];
      const newLabel =
        arr.length <= 3
          ? arr.map((n) => _nomeBreve(n)).join(', ')
          : _nomeBreve(arr[0]) + ', ' + _nomeBreve(arr[1]) + ' +' + (arr.length - 2);
      // Non salva in localStorage, si ricalcola automaticamente
    }
    renderNoteChat(partner);
    renderNoteCollega();
    toast(nuovi.map((n) => _nomeBreve(n)).join(', ') + ' aggiunt' + (nuovi.length === 1 ? 'o/a' : 'i') + ' al gruppo');
  } catch (e) {
    toastNonRiuscito('Persone NON aggiunte al gruppo', e);
  }
}
function apriConversazioneGruppo(reparto) {
  const op = getOperatore();
  const dests = operatoriAuthCache
    .map((o) => o.nome)
    .filter((n) => {
      if (!n || n === op) return false;
      if (reparto === 'tutti') return true;
      const r = operatoriRepartoMap[n] || 'entrambi';
      return r === reparto || r === 'entrambi';
    });
  if (!dests.length) {
    toast('Nessun operatore');
    return;
  }
  const gid = '__gruppo_' + reparto;
  window._noteConvGruppo = { reparto: reparto, dests: dests, gid: gid };
  window._noteConvAttiva = 'gruppo:' + gid;
  const dd = document.getElementById('conv-new-dropdown');
  if (dd) dd.style.display = 'none';
  _chatShowArea();
  renderNoteChat(window._noteConvAttiva);
  renderNoteCollega();
}
function apriConversazione(partner) {
  window._noteConvAttiva = partner;
  window._noteConvGruppo = null;
  const dd = document.getElementById('conv-new-dropdown');
  if (dd) dd.style.display = 'none';
  // ENTERPRISE: marca come letti i messaggi non ancora letti dall'operatore corrente
  const op = getOperatore();
  const ora = new Date().toISOString();
  const conv = _getConvNotes(partner, op);
  // Filtra: messaggi diretti a me oppure messaggi gruppo non miei che non ho ancora letto
  const daLeggere = conv.filter((n) => n.a_operatore === op && !n.letta && n.da_operatore !== op);
  if (daLeggere.length) {
    // Optimistic: aggiungi entry in chatLettiCache
    const tk = getOpToken();
    const messageIds = [...new Set(daLeggere.map((n) => n._chat_id || n.id))];
    for (const mid of messageIds) {
      if (!chatLettiCache.some((l) => l.message_id === mid && l.operatore === op)) {
        chatLettiCache.push({ message_id: mid, operatore: op, letta_at: ora });
      }
    }
    _chatBuildNoteCache();
    aggiornaNoteBadge();
    (async () => {
      const failed = [];
      for (const mid of messageIds) {
        try {
          await sbRpc('chat_mark_letta', { p_token: tk, p_message_id: mid });
        } catch (e) {
          console.error('chat_mark_letta fallito per id ' + mid + ':', e.message);
          failed.push(mid);
        }
      }
      if (failed.length) {
        // Rollback dei falliti
        chatLettiCache = chatLettiCache.filter((l) => !(failed.includes(l.message_id) && l.operatore === op));
        _chatBuildNoteCache();
        aggiornaNoteBadge();
        const pg = localStorage.getItem('pagina_corrente');
        if (pg === 'note-collega') renderNoteCollega();
        toast(
          failed.length +
            (failed.length === 1
              ? ' messaggio non segnato come letto (errore di rete)'
              : ' messaggi non segnati come letti (errore di rete)'),
        );
      }
    })();
  }
  // Show chat area on mobile
  _chatShowArea();
  renderNoteChat(partner);
  renderNoteCollega();
  // Se c'è una ricerca attiva, trova e scrolla al primo messaggio che matcha
  if (_convSearchQuery) {
    const ql = _convSearchQuery;
    requestAnimationFrame(() => {
      const bubbles = document.querySelectorAll('.chat-bubble');
      let found = null;
      bubbles.forEach((b) => {
        if (found) return;
        const txt = (b.textContent || '').toLowerCase();
        if (txt.includes(ql)) found = b;
      });
      if (found) {
        found.scrollIntoView({ behavior: 'smooth', block: 'center' });
        found.style.transition = 'background .3s';
        found.style.background = 'rgba(46,204,113,0.4)';
        setTimeout(() => {
          found.style.background = '';
        }, 2000);
      }
      // Pulisci la ricerca dopo
      _convSearchQuery = '';
      const si = document.getElementById('conv-search-input');
      if (si) si.value = '';
      document.querySelectorAll('.conv-item').forEach((el) => (el.style.display = ''));
    });
  }
}
function _chatShowArea() {
  if (window.innerWidth <= 700) {
    document.getElementById('note-conv-list').classList.add('chat-hidden');
    document.getElementById('note-chat-area').classList.remove('chat-hidden');
  } else {
    document.getElementById('note-chat-area').classList.remove('chat-hidden');
  }
}
function _chatBackToList() {
  window._noteConvAttiva = null;
  window._noteConvGruppo = null;
  document.getElementById('note-conv-list').classList.remove('chat-hidden');
  document.getElementById('note-chat-area').classList.add('chat-hidden');
  renderNoteCollega();
}
function _getConvNotes(partner, op) {
  if (partner.startsWith('gruppo:')) {
    const gid = partner.replace('gruppo:', '');
    // Persistent group: get all messages, deduplicate intelligente
    if (gid.startsWith('__gruppo_')) {
      const all = noteColleghiCache.filter(
        (n) =>
          n.gruppo_id === gid &&
          ((n.da_operatore === op && !n.nascosta_mitt) || (n.a_operatore === op && !n.nascosta_dest)),
      );
      // FIX BUG #1 + REGRESSIONE: dedup per inviati con doppio approccio:
      // 1. Nuovi messaggi (post-fix): hanno created_at IDENTICO su tutte le righe del batch (set esplicito in inviaNotaChat) → match esatto
      // 2. Messaggi vecchi (pre-fix): timestamp leggermente diversi → fallback con contenuto + finestra 30s
      // Per ricevuti ogni riga e' unica per id (no dedup needed).
      // Sort cronologico desc per gestire correttamente la finestra
      const sorted = all.slice().sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
      const seen = new Set();
      const seenSent = new Map(); // key=da_op|gid|content50, value=last_ts_ms
      const result = [];
      sorted.forEach((n) => {
        const isSent = n.da_operatore === op;
        if (isSent) {
          // Step 1: prova match esatto (nuovi messaggi col batch_ts esplicito)
          const exactKey = 's:' + n.da_operatore + '|' + n.gruppo_id + '|' + (n.created_at || '');
          if (seen.has(exactKey)) return;
          // Step 2: fallback per messaggi vecchi - finestra 30s su (sender + content)
          const contentKey = n.da_operatore + '|' + n.gruppo_id + '|' + (n.messaggio || '').substring(0, 80);
          const currTs = new Date(n.created_at || 0).getTime();
          const lastTs = seenSent.get(contentKey);
          if (lastTs !== undefined && Math.abs(currTs - lastTs) < 30000) return; // stesso batch (entro 30s, stesso contenuto)
          seen.add(exactKey);
          seenSent.set(contentKey, currTs);
          result.push(n);
        } else {
          // Ricevuti: ogni riga unica, no dedup
          const key = 'r:' + n.id;
          if (!seen.has(key)) {
            seen.add(key);
            result.push(n);
          }
        }
      });
      // Restore chronological order ascending (oldest first) per la chat
      return result.reverse();
    }
    return noteColleghiCache.filter(
      (n) =>
        n.gruppo_id === gid &&
        ((n.da_operatore === op && !n.nascosta_mitt) || (n.a_operatore === op && !n.nascosta_dest)),
    );
  }
  return noteColleghiCache.filter((n) => {
    // Escludi messaggi di gruppi persistenti dalle chat 1-a-1
    if (n.gruppo_id && n.gruppo_id.startsWith('__gruppo_')) return false;
    const isSent = n.da_operatore === op && n.a_operatore === partner && !n.nascosta_mitt;
    const isRecv = n.a_operatore === op && n.da_operatore === partner && !n.nascosta_dest;
    return isSent || isRecv;
  });
}
function renderNoteChat(partner) {
  const op = getOperatore();
  const chatArea = document.getElementById('note-chat-area');
  const header = document.getElementById('note-chat-header');
  const msgsEl = document.getElementById('note-chat-messages');
  const inp = document.getElementById('note-chat-input');
  chatArea.classList.remove('chat-hidden');
  // Show star filter bar
  const _sfBar = document.getElementById('note-chat-star-filter');
  if (_sfBar) _sfBar.style.display = 'block';
  // Header
  const isGroup = partner.startsWith('gruppo:');
  const _gidChat = isGroup ? partner.replace('gruppo:', '') : '';
  const isPersistentGroup = _gidChat.startsWith('__gruppo_');
  let headerLabel = '';
  let _groupMembersHtml = '';
  let _grpAdmin = '';
  const isCustomGroup = _gidChat.startsWith('__gruppo_custom_');
  if (isPersistentGroup) {
    let headerGruppo = '',
      membri = [];
    if (isCustomGroup) {
      // Custom group: derive members from notes or from _noteConvGruppo
      if (window._noteConvGruppo && window._noteConvGruppo.gid === _gidChat) {
        headerGruppo = window._noteConvGruppo.label || _getGruppoNome(_gidChat) || 'Gruppo';
        membri = window._noteConvGruppo.dests || [];
      } else {
        // Cerca tutti i membri dal DB originale (non deduplicato)
        const allGruppo = noteColleghiCache.filter((x) => x.gruppo_id === _gidChat);
        const ps = new Set();
        allGruppo.forEach((n) => {
          if (n.da_operatore !== op) ps.add(n.da_operatore);
          if (n.a_operatore !== op) ps.add(n.a_operatore);
        });
        membri = [...ps];
        headerGruppo =
          _getGruppoNome(_gidChat) ||
          (membri.length <= 3
            ? membri.map((n) => _nomeBreve(n)).join(', ')
            : _nomeBreve(membri[0]) + ', ' + _nomeBreve(membri[1]) + ' +' + (membri.length - 2));
      }
      headerLabel = escP(headerGruppo);
    } else {
      const rep = _gidChat.replace('__gruppo_', '');
      headerLabel = rep === 'tutti' ? 'Tutti' : 'Tutti ' + escP(repartoLabel(rep));
      membri = operatoriAuthCache
        .map((o) => o.nome)
        .filter((n) => {
          if (!n || n === op) return false;
          if (rep === 'tutti') return true;
          const r = operatoriRepartoMap[n] || 'entrambi';
          return r === rep || r === 'entrambi';
        });
    }
    // Trova admin del gruppo (creatore = primo messaggio): stessa fonte delle azioni
    _grpAdmin = _adminGruppo(_gidChat);
    const _isMyAdmin = _grpAdmin === op;
    const _adminBadge =
      '<span style="background:var(--accent2);color:white;font-size:var(--fs-sm,.8125rem);padding:0 4px;border-radius:8px;margin-left:2px;font-weight:700;vertical-align:middle">A</span>';
    _groupMembersHtml =
      '<div class="group-members-tooltip" style="display:none;position:absolute;top:100%;left:0;background:var(--paper);border:1px solid var(--line);border-radius:4px;padding:8px 12px;box-shadow:0 4px 12px rgba(0,0,0,.15);z-index:100;font-size:var(--fs-sm,.8125rem);max-width:300px;line-height:1.6">' +
      ['Tu' + (_isMyAdmin ? _adminBadge : '')]
        .concat(membri.sort().map((n) => escP(n) + (n === _grpAdmin ? _adminBadge : '')))
        .map(
          (n) =>
            '<span style="display:inline-block;margin:2px 4px;padding:1px 8px;background:var(--paper2);border-radius:12px;font-size:var(--fs-sm,.8125rem)">' +
            n +
            '</span>',
        )
        .join('') +
      '</div>';
  } else if (isGroup) {
    const conv = _getConvNotes(partner, op);
    const partners = new Set();
    conv.forEach((n) => {
      if (n.da_operatore !== op) partners.add(n.da_operatore);
      if (n.a_operatore !== op) partners.add(n.a_operatore);
    });
    headerLabel = escP([...partners].join(', '));
  } else {
    headerLabel = escP(partner);
  }
  // Ultimo visto da log_attivita
  let _lastSeenHtml = '';
  if (!isGroup) {
    const _lastLog = logCache.find((l) => l.operatore === partner);
    if (_lastLog) {
      const _lsDate = new Date(_lastLog.created_at);
      const _now = new Date();
      const _diffMin = Math.round((_now - _lsDate) / 60000);
      let _lsText = '';
      if (_diffMin < 2) _lsText = 'online';
      else if (_diffMin < 60) _lsText = 'attivo ' + _diffMin + ' min fa';
      else if (_diffMin < 1440) {
        const h = Math.floor(_diffMin / 60);
        _lsText = 'attivo ' + h + 'h fa';
      } else {
        _lsText =
          'visto il ' +
          _lsDate.toLocaleDateString('it-IT', {
            day: '2-digit',
            month: '2-digit',
          }) +
          ' alle ' +
          _lsDate.toLocaleTimeString('it-IT', {
            hour: '2-digit',
            minute: '2-digit',
          });
      }
      const _lsColor =
        _diffMin < 5 ? 'var(--c-verde,#2c6e49)' : _diffMin < 60 ? 'var(--c-arancio,#e67e22)' : 'var(--muted)';
      const _lsDot =
        _diffMin < 5
          ? ' <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#2c6e49;vertical-align:middle"></span>'
          : '';
      _lastSeenHtml =
        '<div style="font-size:var(--fs-sm,.8125rem);color:' +
        _lsColor +
        ';font-weight:400">' +
        _lsText +
        _lsDot +
        '</div>';
    }
  }
  const backBtn =
    '<button class="chat-back-btn" onclick="_chatBackToList()" style="display:none;background:none;border:none;cursor:pointer;font-size:var(--fs-xl,1.25rem);color:var(--ink);padding:4px 8px" title="Indietro">&#8592;</button>';
  const searchBtn =
    '<button onclick="apriCercaChat()" style="margin-left:auto;background:none;border:none;cursor:pointer;font-size:var(--fs-lg,1.0625rem);color:var(--muted);padding:4px 8px" title="Cerca"><i class="icx icx-cerca"></i></button>';
  const _gpEsc = _jsArg(_gidChat);
  const _ptEsc = _jsArg(partner);
  const _amIAdmin = isCustomGroup && _grpAdmin === op;
  const addMemberBtn =
    isCustomGroup && _amIAdmin
      ? '<button onclick="_apriAggiungiMembri(\'' +
        _gpEsc +
        "','" +
        _ptEsc +
        '\')" style="background:none;border:none;cursor:pointer;font-size:var(--fs-lg,1.0625rem);color:var(--accent2);padding:4px 6px" title="Aggiungi membri">&#43;</button><button onclick="_rinominaGruppo(\'' +
        _gpEsc +
        "','" +
        _ptEsc +
        '\')" style="background:none;border:none;cursor:pointer;font-size:var(--fs-md,.875rem);color:var(--muted);padding:4px 6px" title="Rinomina gruppo"><i class="icx icx-modifica"></i></button><button onclick="_apriRimuoviMembri(\'' +
        _gpEsc +
        "','" +
        _ptEsc +
        '\')" style="background:none;border:none;cursor:pointer;font-size:var(--fs-md,.875rem);color:var(--muted);padding:4px 6px" title="Rimuovi membro"><i class="icx icx-utenti"></i></button>'
      : '';
  const starFilterBtn =
    '<button class="btn-star-filter' +
    (_starFilterActive ? ' active' : '') +
    '" onclick="toggleStarFilter()" style="margin-left:4px" title="Filtra importanti"><i class="icx icx-stella-piena"></i></button>';
  header.innerHTML =
    backBtn +
    '<div style="flex:1;position:relative"><div style="cursor:' +
    (isPersistentGroup ? 'pointer' : 'default') +
    "\" onclick=\"var t=this.parentElement.querySelector('.group-members-tooltip');if(t)t.style.display=t.style.display==='none'?'block':'none'\" onmouseenter=\"var t=this.parentElement.querySelector('.group-members-tooltip');if(t)t.style.display='block'\" onmouseleave=\"var t=this.parentElement.querySelector('.group-members-tooltip');if(t)t.style.display='none'\">" +
    headerLabel +
    (isPersistentGroup ? ' <span style="font-size:var(--fs-sm,.8125rem);color:var(--muted)">&#9660;</span>' : '') +
    '</div>' +
    _groupMembersHtml +
    _lastSeenHtml +
    '</div>' +
    addMemberBtn +
    starFilterBtn +
    searchBtn;
  // Show input
  inp.style.display = 'flex';
  // Messages
  if (isPersistentGroup && !_getConvNotes(partner, op).length) {
    msgsEl.innerHTML =
      '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:var(--muted);font-size:var(--fs-md,.875rem)">Scrivi un messaggio al gruppo</div>';
    return;
  }
  let notes = _getConvNotes(partner, op).sort((a, b) => (a.created_at || '').localeCompare(b.created_at || ''));
  if (_starFilterActive) notes = notes.filter((n) => n.importante);
  if (!notes.length) {
    msgsEl.innerHTML =
      '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:var(--muted);font-size:var(--fs-md,.875rem)">' +
      (_starFilterActive ? 'Nessun messaggio importante' : 'Nessun messaggio. Inizia la conversazione!') +
      '</div>';
    return;
  }
  let html = '';
  let lastDate = '';
  notes.forEach((n) => {
    const dateStr = (n.created_at || '').substring(0, 10);
    if (dateStr !== lastDate) {
      lastDate = dateStr;
      html += '<div class="chat-date-sep">' + _chatDateLabel(n.created_at) + '</div>';
    }
    const isSent = n.da_operatore === op;
    const cls = isSent ? 'sent' : 'received';
    const time = new Date(n.created_at).toLocaleTimeString('it-IT', {
      hour: '2-digit',
      minute: '2-digit',
    });
    // Ticks for sent messages
    let ticks = '';
    if (isSent) {
      if (n.letta) ticks = '<span class="chat-ticks read">&#10003;&#10003;</span>';
      else ticks = '<span class="chat-ticks unread">&#10003;</span>';
    }
    // Sender label for group chats (WhatsApp style)
    let senderLabel = '';
    if (isGroup && !isSent) senderLabel = '<div class="chat-sender-label">' + escP(n.da_operatore) + '</div>';
    if (isGroup && isSent) senderLabel = '<div class="chat-sender-label" style="color:var(--c-oro,#8b6914)">Tu</div>';
    // Group read status: aggregated (3/5 letti)
    let destLabel = '';
    if (isSent && n.gruppo_id && isGroup) {
      // Trova tutte le copie di questo messaggio (stesso gruppo_id, stesso mittente, stesso testo)
      const _nTimeR = new Date(n.created_at || 0).getTime();
      const gNotes = noteColleghiCache.filter(
        (x) =>
          x.gruppo_id === n.gruppo_id &&
          x.da_operatore === op &&
          (x.messaggio || '') === (n.messaggio || '') &&
          Math.abs(new Date(x.created_at || 0).getTime() - _nTimeR) < 10000,
      );
      // Deduplicare per destinatario (evita nomi doppi)
      const _byDest = {};
      gNotes.forEach((x) => {
        if (!_byDest[x.a_operatore]) _byDest[x.a_operatore] = x;
      });
      const gNotesUniq = Object.values(_byDest);
      if (gNotesUniq.length > 1) {
        const lettiList = [...new Set(gNotesUniq.filter((x) => x.letta).map((x) => x.a_operatore))];
        const nonLettiList = [...new Set(gNotesUniq.filter((x) => !x.letta).map((x) => x.a_operatore))];
        const letti = lettiList.length;
        const tooltipId = 'read-tip-' + n.id;
        let tooltipHtml =
          '<div id="' +
          tooltipId +
          '" style="display:none;position:absolute;bottom:100%;left:0;background:var(--paper);border:1px solid var(--line);border-radius:4px;padding:8px 12px;box-shadow:0 4px 12px rgba(0,0,0,.15);z-index:100;font-size:var(--fs-sm,.8125rem);min-width:160px;max-width:280px">';
        if (lettiList.length)
          tooltipHtml +=
            '<div style="color:var(--c-verde,#2c6e49);margin-bottom:4px"><strong>&#10003;&#10003; Letto da:</strong></div>' +
            lettiList.map((n) => '<div style="padding:1px 0">' + escP(n) + '</div>').join('');
        if (nonLettiList.length)
          tooltipHtml +=
            '<div style="color:var(--muted);margin-top:6px"><strong>&#10003; Non letto:</strong></div>' +
            nonLettiList.map((n) => '<div style="padding:1px 0">' + escP(n) + '</div>').join('');
        tooltipHtml += '</div>';
        destLabel =
          '<div class="chat-group-label" style="font-size:var(--fs-sm,.8125rem);color:var(--muted);cursor:pointer;position:relative" onmouseenter="document.getElementById(\'' +
          tooltipId +
          "').style.display='block'\" onmouseleave=\"document.getElementById('" +
          tooltipId +
          "').style.display='none'\" onclick=\"var t=document.getElementById('" +
          tooltipId +
          "');t.style.display=t.style.display==='none'?'block':'none'\">" +
          letti +
          '/' +
          gNotesUniq.length +
          ' letti' +
          tooltipHtml +
          '</div>';
      }
    }
    // Action buttons
    const _qualcunoLetto =
      isSent && n.gruppo_id
        ? noteColleghiCache.some(
            (x) =>
              x.gruppo_id === n.gruppo_id &&
              x.da_operatore === op &&
              (x.messaggio || '') === (n.messaggio || '') &&
              x.letta,
          )
        : n.letta;
    const canEdit = isSent && !_qualcunoLetto;
    let actions = '<div class="chat-msg-actions">';
    actions +=
      '<button class="btn-act" style="font-size:var(--fs-sm,.8125rem);padding:2px 6px;color:#d4a017;border-color:#d4a017" onclick="event.stopPropagation();toggleImportante(' +
      n.id +
      ')" title="' +
      (n.importante ? 'Rimuovi importante' : 'Segna importante') +
      '">' +
      (n.importante ? '<i class="icx icx-stella-piena"></i>' : '<i class="icx icx-stella"></i>') +
      '</button>';
    if (canEdit)
      actions +=
        '<button class="btn-act tipo" style="font-size:var(--fs-sm,.8125rem);padding:2px 6px" onclick="event.stopPropagation();modificaNotaCollega(' +
        n.id +
        ')" title="Modifica"><i class="icx icx-modifica"></i></button>';
    if (isSent)
      actions +=
        '<button class="btn-act del" style="font-size:var(--fs-sm,.8125rem);padding:2px 6px" onclick="event.stopPropagation();eliminaNotaSmart(' +
        n.id +
        ')" title="Elimina"><i class="icx icx-cestino"></i></button>';
    else
      actions +=
        '<button class="btn-act" style="font-size:var(--fs-sm,.8125rem);padding:2px 6px;color:var(--muted);border-color:var(--muted)" onclick="event.stopPropagation();eliminaNotaCollega(' +
        n.id +
        ',\'dest\')" title="Elimina per me"><i class="icx icx-cestino"></i></button>';
    actions +=
      '<button class="btn-act" style="font-size:var(--fs-sm,.8125rem);padding:2px 6px;color:var(--accent2);border-color:var(--accent2)" onclick="event.stopPropagation();rispondiAMessaggio(' +
      n.id +
      ')" title="Rispondi">&#8617;</button>';
    actions +=
      '<button class="btn-act" style="font-size:var(--fs-sm,.8125rem);padding:2px 6px;color:var(--muted);border-color:var(--muted)" onclick="event.stopPropagation();inoltraMessaggio(' +
      n.id +
      ')" title="Inoltra">&#10132;</button>';
    actions += '</div>';
    // Parse reply quote
    let msgText = (n.messaggio || '').replace(/\[GNAME:[^\]]*\]/g, '');
    let quoteHtml = '';
    const replyMatch = msgText.match(/^\[REPLY:(\d+):([^:]*):([^\]]*)\]/);
    if (replyMatch) {
      msgText = msgText.substring(replyMatch[0].length);
      quoteHtml =
        '<div class="chat-quote" onclick="scrollToNote(' +
        replyMatch[1] +
        ')"><div class="quote-name">' +
        escP(replyMatch[2]) +
        '</div><div>' +
        escP(replyMatch[3].substring(0, 80)) +
        '</div></div>';
    }
    // Render reactions
    let reactionsHtml = renderReazioni(n);
    const _extraCls = (n.importante ? ' importante' : '') + (n.urgente ? ' urgente' : '');
    html +=
      '<div class="chat-bubble ' +
      cls +
      _extraCls +
      '" id="note-bubble-' +
      n.id +
      '" style="position:relative" ontouchstart="_reactionTouchStart(event,' +
      n.id +
      ')" ontouchend="_reactionTouchEnd(' +
      n.id +
      ')" ontouchmove="_reactionTouchCancel(' +
      n.id +
      ')">';
    html +=
      '<div class="reaction-picker" id="reaction-picker-' +
      n.id +
      '">' +
      _REACTION_EMOJIS
        .map(
          (e) =>
            '<button onclick="event.stopPropagation();toggleReazione(' +
            n.id +
            ",'" +
            e +
            '\')">' +
            _reazioneHtml(e) +
            '</button>',
        )
        .join('') +
      '</div>';
    if (n.urgente) html += '<div class="urgente-label">&#10071; URGENTE</div>';
    html += senderLabel + destLabel + quoteHtml;
    html += '<div>' + esc(msgText) + '</div>';
    const _starIcon = n.importante
      ? '<span class="chat-star-icon" onclick="event.stopPropagation();toggleImportante(' +
        n.id +
        ')" title="Importante"><i class="icx icx-stella-piena"></i></span>'
      : '';
    html += '<div class="chat-time">' + _starIcon + time + ' ' + ticks + '</div>';
    html += reactionsHtml;
    html += actions;
    html += '</div>';
  });
  msgsEl.innerHTML = html;
  // Auto-scroll to bottom (con delay per rendering DOM)
  requestAnimationFrame(() => {
    msgsEl.scrollTop = msgsEl.scrollHeight;
  });
  // Desktop hover per reaction picker: doppio click
  if (window.innerWidth > 700) {
    msgsEl.querySelectorAll('.chat-bubble').forEach((bubble) => {
      bubble.addEventListener('dblclick', function (e) {
        if (
          e.target.closest('.chat-msg-actions') ||
          e.target.closest('.reaction-badge') ||
          e.target.closest('.reaction-picker')
        )
          return;
        _closeAllReactionPickers();
        const picker = bubble.querySelector('.reaction-picker');
        if (picker) picker.classList.add('show');
        e.preventDefault();
      });
    });
  }
}
// Reply state
let _replyToNote = null;
function rispondiAMessaggio(noteId) {
  const note = noteColleghiCache.find((n) => n.id === noteId);
  if (!note) return;
  _replyToNote = note;
  const bar = document.getElementById('note-chat-reply-bar');
  const nameEl = document.getElementById('reply-preview-name');
  const textEl = document.getElementById('reply-preview-text');
  if (bar && nameEl && textEl) {
    nameEl.textContent = note.da_operatore;
    let previewMsg = note.messaggio || '';
    const rm = previewMsg.match(/^\[REPLY:\d+:[^:]*:[^\]]*\]/);
    if (rm) previewMsg = previewMsg.substring(rm[0].length);
    textEl.textContent = previewMsg.substring(0, 80) + (previewMsg.length > 80 ? '...' : '');
    bar.style.display = 'flex';
  }
  document.getElementById('nota-msg-chat').focus();
}
function annullaRispondi() {
  _replyToNote = null;
  const bar = document.getElementById('note-chat-reply-bar');
  if (bar) bar.style.display = 'none';
}
function scrollToNote(noteId) {
  const el = document.getElementById('note-bubble-' + noteId);
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.style.background = 'rgba(184,134,11,0.15)';
    setTimeout(() => (el.style.background = ''), 1500);
  }
}
// ===== EMOJI REACTIONS =====
// nel database la chiave resta quella di sempre (le reazioni gia date restano valide);
// a schermo icona e parola, come nel resto del programma
const _REACTION_EMOJIS = ['\u{1F44D}', '\u2705', '\u2764\uFE0F', '\u{1F602}', '\u{1F62E}', '\u{1F64F}'];
const _REAZIONI_ASPETTO = [
  ['icx-check', 'Va bene'],
  ['icx-clipboard', 'Fatto'],
  ['icx-stella-piena', 'Mi piace'],
  ['icx-sole', 'Divertente'],
  ['icx-avviso', 'Sorpresa'],
  ['icx-premio', 'Grazie'],
];
function _reazioneHtml(chiave) {
  const a = _REAZIONI_ASPETTO[_REACTION_EMOJIS.indexOf(chiave)] || ['icx-stella', 'Reazione'];
  return '<i class="icx ' + a[0] + '"></i> ' + a[1];
}
let _reactionTimers = {};
function _reactionTouchStart(e, noteId) {
  if (
    e.target.closest('.chat-msg-actions') ||
    e.target.closest('.reaction-badge') ||
    e.target.closest('.reaction-picker')
  )
    return;
  _reactionTimers[noteId] = setTimeout(() => {
    _closeAllReactionPickers();
    const picker = document.getElementById('reaction-picker-' + noteId);
    if (picker) picker.classList.add('show');
    _reactionTimers[noteId] = null;
  }, 500);
}
function _reactionTouchEnd(noteId) {
  if (_reactionTimers[noteId]) {
    clearTimeout(_reactionTimers[noteId]);
    _reactionTimers[noteId] = null;
  }
}
function _reactionTouchCancel(noteId) {
  if (_reactionTimers[noteId]) {
    clearTimeout(_reactionTimers[noteId]);
    _reactionTimers[noteId] = null;
  }
}
function _closeAllReactionPickers() {
  document.querySelectorAll('.reaction-picker.show').forEach((p) => p.classList.remove('show'));
}
document.addEventListener('click', function (e) {
  if (!e.target.closest('.reaction-picker') && !e.target.closest('.reaction-badge')) _closeAllReactionPickers();
});
async function toggleReazione(noteId, emoji) {
  const op = getOperatore();
  if (!op) return;
  const n = noteColleghiCache.find((x) => x.id === noteId);
  if (!n) return;
  // FIX BUG #16: salva lo stato precedente per rollback in caso di fallimento PATCH
  const _reazioniPrecedenti = n.reazioni;
  let reazioni = n.reazioni || {};
  if (typeof reazioni === 'string') {
    try {
      reazioni = JSON.parse(reazioni);
    } catch (e) {
      reazioni = {};
    }
  }
  reazioni = { ...reazioni };
  if (!reazioni[emoji]) reazioni[emoji] = [];
  else reazioni[emoji] = [...reazioni[emoji]];
  const idx = reazioni[emoji].indexOf(op);
  if (idx >= 0) reazioni[emoji].splice(idx, 1);
  else reazioni[emoji].push(op);
  if (reazioni[emoji].length === 0) delete reazioni[emoji];
  n.reazioni = reazioni;
  _closeAllReactionPickers();
  // Update UI immediately (optimistic)
  const bubbleEl = document.getElementById('note-bubble-' + noteId);
  if (bubbleEl) {
    const oldR = bubbleEl.querySelector('.chat-reactions');
    const newR = document.createElement('div');
    newR.innerHTML = renderReazioni(n);
    const newEl = newR.firstChild;
    if (oldR && newEl) oldR.replaceWith(newEl);
    else if (oldR && !newEl) oldR.remove();
    else if (!oldR && newEl) {
      const timeEl = bubbleEl.querySelector('.chat-time');
      if (timeEl) timeEl.after(newEl);
    }
  }
  // Save to DB - ENTERPRISE: aggiorna chat_messages.reazioni
  try {
    await _chatPatchMessage(noteId, { reazioni: reazioni });
  } catch (e) {
    console.error('Errore salvataggio reazione:', e);
    // Rollback cache + UI
    n.reazioni = _reazioniPrecedenti;
    const cm = chatMessagesCache.find((x) => x.id === noteId);
    if (cm) cm.reazioni = _reazioniPrecedenti;
    _chatBuildNoteCache();
    if (bubbleEl) {
      const oldR = bubbleEl.querySelector('.chat-reactions');
      const newR = document.createElement('div');
      newR.innerHTML = renderReazioni(n);
      const newEl = newR.firstChild;
      if (oldR && newEl) oldR.replaceWith(newEl);
      else if (oldR && !newEl) oldR.remove();
      else if (!oldR && newEl) {
        const timeEl = bubbleEl.querySelector('.chat-time');
        if (timeEl) timeEl.after(newEl);
      }
    }
    toastNonRiuscito('Reazione NON salvata', e);
  }
}
function renderReazioni(note) {
  let reazioni = note.reazioni || {};
  if (typeof reazioni === 'string') {
    try {
      reazioni = JSON.parse(reazioni);
    } catch (e) {
      reazioni = {};
    }
  }
  const keys = Object.keys(reazioni).filter((k) => reazioni[k] && reazioni[k].length > 0);
  if (!keys.length) return '';
  const op = getOperatore();
  let html = '<div class="chat-reactions">';
  keys.forEach((emoji) => {
    const nomi = reazioni[emoji];
    const isMine = nomi.includes(op);
    const tooltipText = nomi.join(', ');
    html +=
      '<span class="reaction-badge' +
      (isMine ? ' mine' : '') +
      '" onclick="event.stopPropagation();toggleReazione(' +
      note.id +
      ",'" +
      _jsArg(emoji) +
      '\')">';
    html += '<span class="reaction-tooltip">' + escP(tooltipText) + '</span>';
    html += '<span class="r-emoji">' + _reazioneHtml(emoji) + '</span>';
    if (nomi.length > 1) html += '<span class="r-count">' + nomi.length + '</span>';
    html += '</span>';
  });
  html += '</div>';
  return html;
}
// ===== MESSAGE FORWARDING =====
function inoltraMessaggio(noteId) {
  const n = noteColleghiCache.find((x) => x.id === noteId);
  if (!n) return;
  const op = getOperatore();
  // Get clean message text
  let msgText = (n.messaggio || '')
    .replace(/\[GNAME:[^\]]*\]/g, '')
    .replace(/\[REPLY:\d+:[^:]*:[^\]]*\]/g, '')
    .trim();
  // Build modal with conversation list
  const mc = document.getElementById('pwd-modal-content');
  let html = '<h3>Inoltra messaggio</h3>';
  html += '<p style="color:var(--muted);font-size:var(--fs-md,.875rem);margin-bottom:4px">Messaggio:</p>';
  html +=
    '<div style="background:var(--paper2);border-left:3px solid var(--accent2);padding:8px 12px;border-radius:0 4px 4px 0;font-size:var(--fs-md,.875rem);margin-bottom:14px;max-height:80px;overflow:hidden;color:var(--ink)">' +
    escP(msgText.substring(0, 200)) +
    (msgText.length > 200 ? '...' : '') +
    '</div>';
  html += '<p style="color:var(--muted);font-size:var(--fs-md,.875rem);margin-bottom:8px">Inoltra a:</p>';
  html += '<div style="max-height:280px;overflow-y:auto">';
  // Groups
  html +=
    '<div onclick="_eseguiInoltro(' +
    noteId +
    ',\'gruppo:__gruppo_tutti\')" style="padding:8px 12px;cursor:pointer;border-bottom:1px solid var(--line);font-weight:600" onmouseenter="this.style.background=\'rgba(184,134,11,.08)\'" onmouseleave="this.style.background=\'\'">Tutti</div>';
  html +=
    '<div onclick="_eseguiInoltro(' +
    noteId +
    ',\'gruppo:__gruppo_slots\')" style="padding:8px 12px;cursor:pointer;border-bottom:1px solid var(--line);font-weight:600;color:var(--c-blu,#1a4a7a)" onmouseenter="this.style.background=\'rgba(184,134,11,.08)\'" onmouseleave="this.style.background=\'\'">Tutti Slots</div>';
  html +=
    '<div onclick="_eseguiInoltro(' +
    noteId +
    ',\'gruppo:__gruppo_tavoli\')" style="padding:8px 12px;cursor:pointer;border-bottom:1px solid var(--line);font-weight:600;color:var(--c-viola,#7b2d8b)" onmouseenter="this.style.background=\'rgba(184,134,11,.08)\'" onmouseleave="this.style.background=\'\'">Tutti Tavoli</div>';
  html += '<div style="height:1px;background:var(--line)"></div>';
  // Individual operators
  const tutti = operatoriAuthCache
    .map((o) => o.nome)
    .sort()
    .filter((x) => x && x !== op);
  tutti.forEach((nome) => {
    const rep = operatoriRepartoMap[nome] || 'entrambi';
    const badge = _repBadge(rep);
    html +=
      '<div onclick="_eseguiInoltro(' +
      noteId +
      ",'" +
      _jsArg(nome) +
      '\',true)" style="padding:8px 12px;cursor:pointer;border-bottom:1px solid var(--line);font-size:var(--fs-md,.875rem)" onmouseenter="this.style.background=\'rgba(184,134,11,.08)\'" onmouseleave="this.style.background=\'\'">' +
      escP(nome) +
      badge +
      '</div>';
  });
  html += '</div>';
  html +=
    '<div class="pwd-modal-btns"><button class="btn-modal-cancel" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">Annulla</button></div>';
  mc.innerHTML = html;
  document.getElementById('pwd-modal').classList.remove('hidden');
}
async function _eseguiInoltro(noteId, destKey, isSingle) {
  const n = noteColleghiCache.find((x) => x.id === noteId);
  if (!n) return;
  const op = getOperatore();
  let msgText = (n.messaggio || '')
    .replace(/\[GNAME:[^\]]*\]/g, '')
    .replace(/\[REPLY:\d+:[^:]*:[^\]]*\]/g, '')
    .trim();
  const fwdMsg = 'Inoltrato da ' + _nomeBreve(n.da_operatore) + ':\n' + msgText;
  const msgEnc = await encryptNota(fwdMsg);
  // ENTERPRISE: usa _chatInsertMessage per 1 sola INSERT (per gruppi) o N (per singoli)
  try {
    let dests = [];
    if (isSingle) {
      // 1-to-1
      await _chatInsertMessage({
        da: op,
        partner: destKey,
        messaggioCifrato: msgEnc,
        messaggioPlain: fwdMsg,
      });
      dests = [destKey];
    } else {
      // Gruppo persistente
      const gidKey = destKey.replace('gruppo:', '');
      // Calcola membri per il chat_get_or_create_group
      let members = [];
      if (gidKey === '__gruppo_tutti') members = operatoriAuthCache.map((o) => o.nome).filter((x) => x);
      else if (gidKey.startsWith('__gruppo_') && getRepartoInfo(gidKey.replace('__gruppo_', ''))) {
        const repGrp = gidKey.replace('__gruppo_', '');
        members = operatoriAuthCache
          .map((o) => o.nome)
          .filter((x) => {
            if (!x) return false;
            const r = operatoriRepartoMap[x] || 'entrambi';
            return r === repGrp || r === 'entrambi';
          });
      }
      await _chatInsertMessage({
        da: op,
        partner: destKey,
        messaggioCifrato: msgEnc,
        messaggioPlain: fwdMsg,
        gruppoMembers: members,
      });
      dests = members.filter((x) => x !== op);
    }
    document.getElementById('pwd-modal').classList.add('hidden');
    renderNoteCollega();
    toast('Messaggio inoltrato');
    inviaPush(dests, 'Nota da ' + op, '[Inoltrato] ' + msgText.substring(0, 100), 'nota', true);
  } catch (e) {
    toastNonRiuscito('Messaggio NON inoltrato', e);
  }
}
// un salvataggio alla volta: il doppio click creava righe doppie (unaVoltaSola in utils.js)
function inviaNotaChat() {
  return unaVoltaSola('chat-invia', () => _inviaNotaChatEsegui());
}
async function _inviaNotaChatEsegui() {
  const ta = document.getElementById('nota-msg-chat');
  if (!ta) return;
  let msg = ta.value.trim();
  if (!msg) {
    toast('Scrivi un messaggio');
    return;
  }
  if (_replyToNote) {
    let origMsg = _replyToNote.messaggio || '';
    const rm = origMsg.match(/^\[REPLY:\d+:[^:]*:[^\]]*\]/);
    if (rm) origMsg = origMsg.substring(rm[0].length);
    // FIX EDGE CASE #4: sanitize anche il NOME del mittente nella citation REPLY
    // (prima solo il testo veniva sanitizzato, il nome poteva contenere : o ] e rompere il regex)
    const _replySafeName = (_replyToNote.da_operatore || '').replace(/[\[\]:]/g, '');
    const _replySafeMsg = origMsg.substring(0, 60).replace(/[\[\]:]/g, '');
    msg = '[REPLY:' + _replyToNote.id + ':' + _replySafeName + ':' + _replySafeMsg + ']' + msg;
  }
  const op = getOperatore();
  if (!op) {
    toast('Seleziona prima un operatore');
    return;
  }
  const partner = window._noteConvAttiva;
  if (!partner) {
    toast('Seleziona una conversazione');
    return;
  }
  // Per nuovi gruppi custom: includi tag nome nel primo messaggio
  const _isNewCustom =
    partner.startsWith('gruppo:__gruppo_custom_') &&
    !noteColleghiCache.some((n) => n.gruppo_id === partner.replace('gruppo:', ''));
  const _gName = _isNewCustom ? _getGruppoNome(partner.replace('gruppo:', '')) || '' : '';
  if (_gName && !msg.includes('[GNAME:')) msg = '[GNAME:' + _gName + ']' + msg;
  const msgEnc = await encryptNota(msg);
  let dests = [];
  let gid = null;
  const isGroup = partner.startsWith('gruppo:');
  const _gidSend = isGroup ? partner.replace('gruppo:', '') : '';
  const isPersGroup = _gidSend.startsWith('__gruppo_');
  if (isPersGroup && _gidSend.startsWith('__gruppo_custom_')) {
    // Custom group: get members from DB originale (non deduplicato)
    const allGruppo = noteColleghiCache.filter((x) => x.gruppo_id === _gidSend);
    const ps = new Set();
    allGruppo.forEach((n) => {
      if (n.a_operatore !== op) ps.add(n.a_operatore);
      if (n.da_operatore !== op) ps.add(n.da_operatore);
    });
    dests = [...ps];
    // If new group (no notes yet), use stored dests
    if (!dests.length && window._noteConvGruppo) dests = window._noteConvGruppo.dests || [];
    gid = _gidSend;
  } else if (isPersGroup) {
    // Department group: send to all current members
    const rep = _gidSend.replace('__gruppo_', '');
    dests = operatoriAuthCache
      .map((o) => o.nome)
      .filter((n) => {
        if (!n || n === op) return false;
        if (rep === 'tutti') return true;
        const r = operatoriRepartoMap[n] || 'entrambi';
        return r === rep || r === 'entrambi';
      });
    gid = _gidSend;
  } else if (isGroup) {
    const gNotes = _getConvNotes(partner, op);
    const ps = new Set();
    gNotes.forEach((n) => {
      if (n.a_operatore !== op) ps.add(n.a_operatore);
      if (n.da_operatore !== op) ps.add(n.da_operatore);
    });
    dests = [...ps];
    gid = _gidSend;
  } else if (window._noteConvGruppo && window._noteConvGruppo.gid) {
    dests = window._noteConvGruppo.dests;
    gid = window._noteConvGruppo.gid;
  } else {
    dests = [partner];
  }
  if (!dests.length) {
    toast('Nessun destinatario');
    return;
  }
  if (!gid && dests.length > 1) gid = crypto.randomUUID();
  const _sendUrgent = _isUrgentMode;
  // ENTERPRISE CHAT: scrivi UNA SOLA riga in chat_messages (1-to-1 o gruppo)
  // Per gruppi, prima trova/crea il chat_groups corrispondente con chat_get_or_create_group RPC
  const _batchCreatedAt = new Date().toISOString();
  try {
    let chatGroupId = null;
    if (isGroup) {
      // Cerca chat_groups esistente per legacy_gid
      let existingGroup = chatGroupsCache.find((g) => g.legacy_gid === gid);
      if (!existingGroup) {
        // Crea nuovo gruppo via RPC
        let tipo = 'custom';
        let nome = null;
        if (gid === '__gruppo_slots') {
          tipo = 'slots';
          nome = 'Tutti Slots';
        } else if (gid === '__gruppo_tavoli') {
          tipo = 'tavoli';
          nome = 'Tutti Tavoli';
        } else if (gid === '__gruppo_tutti') {
          tipo = 'tutti';
          nome = 'Tutti';
        } else if (gid.startsWith('__gruppo_custom_')) {
          nome = _getGruppoNome(gid) || 'Gruppo personalizzato';
        }
        const tk = getOpToken();
        const newGroupId = await sbRpc('chat_get_or_create_group', {
          p_token: tk,
          p_tipo: tipo,
          p_legacy_gid: gid,
          p_nome: nome,
          p_members: [op, ...dests],
        });
        chatGroupId = newGroupId;
        // Aggiorna cache locale
        existingGroup = {
          id: newGroupId,
          nome,
          tipo,
          legacy_gid: gid,
          creato_da: op,
          created_at: _batchCreatedAt,
        };
        chatGroupsCache.push(existingGroup);
        for (const m of [op, ...dests]) {
          if (!chatGroupMembersCache.some((x) => x.group_id === newGroupId && x.operatore === m)) {
            chatGroupMembersCache.push({
              group_id: newGroupId,
              operatore: m,
              joined_at: _batchCreatedAt,
            });
          }
        }
      } else {
        chatGroupId = existingGroup.id;
        // I destinatari di un gruppo esistente sono i suoi MEMBRI attuali: chi e stato
        // rimosso non rientra (prima tornava dentro al primo messaggio, perche i
        // destinatari si ricavavano dai messaggi vecchi). Solo i gruppi di settore
        // (Tutti, Tutti Slots...) aggiungono da soli i colleghi nuovi del settore.
        const deSettore = isPersGroup && !gid.startsWith('__gruppo_custom_');
        if (!deSettore)
          dests = chatGroupMembersCache
            .filter((x) => x.group_id === chatGroupId && x.operatore !== op)
            .map((x) => x.operatore);
        for (const m of deSettore ? dests : []) {
          if (!chatGroupMembersCache.some((x) => x.group_id === chatGroupId && x.operatore === m)) {
            // Aggiungi al DB e cache
            try {
              await secPost('chat_group_members', {
                group_id: chatGroupId,
                operatore: m,
              });
              chatGroupMembersCache.push({
                group_id: chatGroupId,
                operatore: m,
                joined_at: _batchCreatedAt,
              });
            } catch (_) {}
          }
        }
      }
    }
    // Crea il record chat_messages
    const rec = {
      da_operatore: op,
      messaggio: msgEnc,
      created_at: _batchCreatedAt,
    };
    if (_sendUrgent) rec.urgente = true;
    if (isGroup) {
      rec.group_id = chatGroupId;
    } else {
      rec.a_operatore = dests[0];
    }
    const r = await secPost('chat_messages', rec);
    const newMsg = r[0];
    // Decifra localmente per uso immediato
    newMsg.messaggio = msg;
    newMsg._decrypted = true;
    chatMessagesCache.unshift(newMsg);
    // Rigenera la cache sintetizzata per il rendering
    _chatBuildNoteCache();
    ta.value = '';
    ta.style.height = 'auto';
    annullaRispondi();
    // Reset urgent mode after sending
    if (_isUrgentMode) {
      _isUrgentMode = false;
      const ub = document.getElementById('btn-urgent-mode');
      if (ub) ub.classList.remove('active');
      ta.placeholder = 'Scrivi un messaggio...';
    }
    // Switch to persistent group conversation
    if (isPersGroup || (_gidSend && !isPersGroup)) {
      /* already on correct conv */
    } else if (window._noteConvGruppo && window._noteConvGruppo.gid) {
      window._noteConvAttiva = 'gruppo:' + window._noteConvGruppo.gid;
      window._noteConvGruppo = null;
    }
    renderNoteCollega();
    toast(_sendUrgent ? 'Messaggio urgente inviato' : 'Nota inviata');
    inviaPush(dests, (_sendUrgent ? '\u26A0\uFE0F URGENTE da ' : 'Nota da ') + op, msg.substring(0, 120), 'nota', true);
  } catch (e) {
    toastNonRiuscito('Messaggio NON inviato', e);
  }
}
// Filtra conversazioni nella lista (cerca in nome + tutti i messaggi)
let _convSearchQuery = '';
function filtraConversazioni() {
  const q = (document.getElementById('conv-search-input') || {}).value || '';
  const ql = q.trim().toLowerCase();
  _convSearchQuery = ql;
  if (!ql) {
    document.querySelectorAll('.conv-item').forEach((el) => (el.style.display = ''));
    return;
  }
  const op = getOperatore();
  // Trova quali partner hanno messaggi che contengono la query
  const partnerConMatch = new Set();
  noteColleghiCache.forEach((n) => {
    if (
      (n.messaggio || '').toLowerCase().includes(ql) ||
      (n.da_operatore || '').toLowerCase().includes(ql) ||
      (n.a_operatore || '').toLowerCase().includes(ql)
    ) {
      if (n.da_operatore === op) partnerConMatch.add(n.a_operatore.toLowerCase());
      else if (n.a_operatore === op) partnerConMatch.add(n.da_operatore.toLowerCase());
      if (n.gruppo_id) partnerConMatch.add('gruppo:' + n.gruppo_id);
    }
  });
  document.querySelectorAll('.conv-item').forEach((el) => {
    const name = el.getAttribute('data-conv-name') || '';
    // FIX BUG #11: prima usava name.split(' ')[0] che prendeva solo il primo cognome,
    // mancando match per nomi composti tipo "Pisano Pamela". Ora controlla se uno
    // qualsiasi dei partner con match e' contenuto in name.
    let show = name.includes(ql);
    if (!show)
      for (const p of partnerConMatch) {
        if (name.includes(p)) {
          show = true;
          break;
        }
      }
    el.style.display = show ? '' : 'none';
  });
}
// Ricerca nella chat
let _chatSearchResults = [],
  _chatSearchIdx = -1;
function apriCercaChat() {
  const bar = document.getElementById('note-chat-search-bar');
  if (bar) {
    bar.style.display = 'flex';
    document.getElementById('note-chat-search').focus();
  }
}
function chiudiCercaChat() {
  const bar = document.getElementById('note-chat-search-bar');
  if (bar) {
    bar.style.display = 'none';
    document.getElementById('note-chat-search').value = '';
  }
  _chatSearchResults = [];
  _chatSearchIdx = -1;
  document.getElementById('note-search-count').textContent = '';
  // Rimuovi evidenziazioni
  document.querySelectorAll('.chat-bubble .chat-highlight').forEach((el) => {
    el.outerHTML = el.textContent;
  });
}
function cercaInChat() {
  const q = (document.getElementById('note-chat-search').value || '').trim().toLowerCase();
  const countEl = document.getElementById('note-search-count');
  // Pulisci precedenti
  document.querySelectorAll('.chat-bubble .chat-highlight').forEach((el) => {
    el.outerHTML = el.textContent;
  });
  _chatSearchResults = [];
  _chatSearchIdx = -1;
  if (!q || q.length < 2) {
    countEl.textContent = '';
    return;
  }
  // Evidenzia e raccogli risultati
  document.querySelectorAll('.chat-bubble').forEach((bubble) => {
    const textNodes = [];
    const walker = document.createTreeWalker(bubble, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (node.parentElement.classList.contains('chat-time') || node.parentElement.classList.contains('chat-ticks'))
        continue;
      if (node.textContent.toLowerCase().includes(q)) textNodes.push(node);
    }
    textNodes.forEach((tn) => {
      const txt = tn.textContent;
      const idx = txt.toLowerCase().indexOf(q);
      if (idx === -1) return;
      const before = txt.substring(0, idx);
      const match = txt.substring(idx, idx + q.length);
      const after = txt.substring(idx + q.length);
      const span = document.createElement('span');
      span.innerHTML =
        escP(before) +
        '<mark class="chat-highlight" style="background:#f1c40f;padding:0 2px;border-radius:2px">' +
        escP(match) +
        '</mark>' +
        escP(after);
      tn.parentNode.replaceChild(span, tn);
      _chatSearchResults.push(span.querySelector('.chat-highlight'));
    });
  });
  countEl.textContent = _chatSearchResults.length
    ? (_chatSearchIdx + 1 < 1 ? 1 : _chatSearchIdx + 1) + '/' + _chatSearchResults.length
    : '0 risultati';
  if (_chatSearchResults.length) {
    _chatSearchIdx = 0;
    _chatSearchResults[0].scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    });
  }
}
function cercaInChatNav(dir) {
  if (!_chatSearchResults.length) return;
  if (_chatSearchResults[_chatSearchIdx]) _chatSearchResults[_chatSearchIdx].style.background = '#f1c40f';
  _chatSearchIdx = (_chatSearchIdx + dir + _chatSearchResults.length) % _chatSearchResults.length;
  _chatSearchResults[_chatSearchIdx].style.background = '#e67e22';
  _chatSearchResults[_chatSearchIdx].scrollIntoView({
    behavior: 'smooth',
    block: 'center',
  });
  document.getElementById('note-search-count').textContent = _chatSearchIdx + 1 + '/' + _chatSearchResults.length;
}
// ===== STAR / IMPORTANT MESSAGES =====
let _starFilterActive = false;
function toggleStarFilter() {
  _starFilterActive = !_starFilterActive;
  const btn = document.querySelector('#note-chat-star-filter .btn-star-filter');
  if (btn) btn.classList.toggle('active', _starFilterActive);
  if (window._noteConvAttiva) renderNoteChat(window._noteConvAttiva);
}
async function toggleImportante(noteId) {
  const n = noteColleghiCache.find((x) => x.id === noteId);
  if (!n) return;
  const nuovoVal = !n.importante;
  // Optimistic update
  const cm = chatMessagesCache.find((x) => x.id === noteId);
  if (cm) cm.importante = nuovoVal;
  _chatBuildNoteCache();
  if (window._noteConvAttiva) renderNoteChat(window._noteConvAttiva);
  try {
    await _chatPatchMessage(noteId, { importante: nuovoVal });
  } catch (e) {
    // Rollback
    if (cm) cm.importante = !nuovoVal;
    _chatBuildNoteCache();
    toastNonRiuscito('Segno «importante» NON salvato', e);
    if (window._noteConvAttiva) renderNoteChat(window._noteConvAttiva);
  }
}
// ===== URGENT MODE =====
let _isUrgentMode = false;
function toggleUrgentMode() {
  _isUrgentMode = !_isUrgentMode;
  const btn = document.getElementById('btn-urgent-mode');
  if (btn) btn.classList.toggle('active', _isUrgentMode);
  const ta = document.getElementById('nota-msg-chat');
  if (ta) ta.placeholder = _isUrgentMode ? 'Messaggio URGENTE...' : 'Scrivi un messaggio...';
}
let _noteFpInit = false;
function initNoteFlatpickr() {
  _noteFpInit = true;
}
let _consFpInit = false;
function initConsFlatpickr() {
  if (_consFpInit || !window.flatpickr) return;
  _consFpInit = true;
  const o = {
    locale: 'it',
    dateFormat: 'Y-m-d',
    altInput: true,
    altFormat: 'd/m/Y',
    allowInput: false,
    onChange: () => renderConsegne(),
  };
  flatpickr('#cons-filt-dal', o);
  flatpickr('#cons-filt-al', o);
}
function resetConsFiltri() {
  ['cons-filt-dal', 'cons-filt-al', 'cons-filt-cerca'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.value = '';
      if (el._flatpickr) el._flatpickr.clear();
    }
  });
  renderConsegne();
}
function aggiornaNoteBadge() {
  const op = getOperatore();
  const badge = document.getElementById('note-badge');
  if (!badge || !op) return;
  const nonLette = noteColleghiCache.filter((n) => n.a_operatore === op && !n.letta && !n.nascosta_dest).length;
  if (nonLette > 0) {
    badge.style.display = 'inline';
    badge.textContent = nonLette;
  } else {
    badge.style.display = 'none';
  }
}
// ========================
// SCHEDA COLLABORATORE
// ========================
let _schedaCharts = {};
function _destroySchedaCharts() {
  Object.values(_schedaCharts).forEach((c) => {
    try {
      c.destroy();
    } catch (e) {}
  });
  _schedaCharts = {};
}

// CLIC SUL NOME = SCHEDA DEL COLLABORATORE, in tutto il sistema.
// Un solo gestore per tutta la pagina invece di un onclick per ogni tabella:
// funziona anche sulle tabelle che verranno aggiunte in futuro, purche' la
// riga porti data-nome (o l'elemento data-collab).
// Nel piano di lavoro il clic singolo sul nome resta la selezione della riga:
// li' la scheda si apre col doppio clic, gestito in piano.js.
document.addEventListener('click', function (e) {
  if (typeof apriSchedaCollaboratore !== 'function') return;
  if (e.target.closest('input, select, textarea, button, a, .piano-pdf-ico, .icx')) return;
  let nome = null;
  const esplicito = e.target.closest('[data-collab]');
  if (esplicito) nome = esplicito.getAttribute('data-collab');
  else {
    const td = e.target.closest('td');
    if (td && td.cellIndex === 0 && !td.classList.contains('piano-nome')) {
      const tr = td.closest('tr[data-nome]');
      if (tr) nome = tr.dataset.nome;
    }
  }
  if (!nome) return;
  // solo nomi veri: cosi' un data-nome usato per altro non apre nulla
  if (!(collaboratoriCache || []).some((c) => c.nome === nome)) return;
  e.stopPropagation();
  apriSchedaCollaboratoreSicuro(nome);
});
// Apertura protetta: se qualcosa va storto l'operatore deve VEDERE il motivo.
// Un clic che non produce nulla e' il peggior modo di fallire, perche' sembra
// che il programma ignori il comando.
async function apriSchedaCollaboratoreSicuro(nome) {
  try {
    // la scheda mostra TUTTA la storia: le registrazioni piu vecchie della
    // finestra del Diario si leggono ora, solo per questa persona
    if (typeof diarioCaricaPersona === 'function') {
      try {
        await diarioCaricaPersona(nome);
      } catch (e) {
        toastErrore('Storia completa non caricata: ' + ((e && e.message) || e));
      }
    }
    apriSchedaCollaboratore(nome);
    const box = document.getElementById('profilo-modal');
    if (!box || box.classList.contains('hidden')) {
      console.error('Scheda non aperta per', nome);
      if (typeof toast === 'function') toast('Non riesco ad aprire la scheda di ' + nome);
    }
  } catch (err) {
    console.error('Scheda collaboratore', nome, err);
    if (typeof toast === 'function') toast('Errore aprendo la scheda: ' + (err && err.message ? err.message : err));
  }
}

// Sorgente UNICA della scheda, del suo PDF e del grafico: chi ha lo Storico HR
// vede il fascicolo intero (tutti i settori), gli altri solo il settore
// corrente. Prima il PDF e il grafico leggevano sempre il solo settore e i
// numeri non tornavano con quelli a video.
function _schedaSorgenti(nome) {
  var completa = typeof puoVedereStoricoHr === 'function' && puoVedereStoricoHr();
  var nomeL = (nome || '').toLowerCase();
  return {
    completa: completa,
    entries: (completa ? datiCache : getDatiReparto()).filter(function (e) {
      return e.nome === nome;
    }),
    moduli: (completa
      ? moduliCache.filter(
          (m) => m.tipo !== 'cambio_turno' && m.tipo !== 'non_disponibilita' && m.tipo !== 'formazione_piano',
        )
      : getModuliReparto()
    ).filter(function (m) {
      return m.collaboratore && m.collaboratore.toLowerCase() === nomeL;
    }),
  };
}
// I moduli salvano i campi dentro m.dati (moduli.js); quelli piu' vecchi li
// hanno alla radice. Unico punto di lettura per anteprima e suggerimenti.
function _moduloCampi(m) {
  var dt = (m && m.dati) || {};
  var leggi = function (k) {
    return dt[k] != null && dt[k] !== '' ? dt[k] : (m && m[k]) || '';
  };
  return {
    non_conformita: leggi('non_conformita'),
    descrizione: leggi('descrizione'),
    obiettivo: leggi('obiettivo'),
    scadenza: leggi('scadenza'),
    osservazioni: leggi('osservazioni'),
    livello: leggi('livello'),
  };
}
// Malattie: UNA unita' in scheda, confronto, media team e PDF. Si contano i
// giorni (via _contaTotaleMalattie di utils.js) e, tra
// parentesi, gli episodi. Prima la scheda mostrava giorni e il confronto episodi.
function _malattieDi(entries, tipoMal) {
  var ep = entries.filter(function (e) {
    return e.tipo === tipoMal;
  });
  return {
    giorni: _contaTotaleMalattie(ep, tipoMal),
    episodi: ep.length,
  };
}
function _malattieLabel(m) {
  if (!m.episodi) return '0';
  return m.giorni + ' gg (' + m.episodi + (m.episodi === 1 ? ' episodio)' : ' episodi)');
}

function apriSchedaCollaboratore(nome) {
  _destroySchedaCharts();
  window._schedaTlTipo = null;
  // Vista completa (admin + permesso Storico HR): la storia del collaboratore attraverso
  // TUTTI i settori · i record restano archiviati nel settore dove sono avvenuti,
  // ma il fascicolo della persona si vede intero. Gli altri vedono solo il settore corrente.
  const _src = _schedaSorgenti(nome);
  const vistaCompleta = _src.completa;
  window._schedaVistaCompleta = vistaCompleta;
  const allData = getDatiReparto();
  const entries = _src.entries;
  const moduli = _src.moduli;
  const now = new Date();
  const tipoErr = nomeCorrente('Errore'),
    tipoMal = nomeCorrente('Malattia'),
    tipoAmm = nomeCorrente('Ammonimento Verbale');

  // KPI counts
  const totReg = entries.length;
  const errori = entries.filter((e) => e.tipo === tipoErr);
  const totErr = errori.length;
  const _mal = _malattieDi(entries, tipoMal);
  const totMal = _mal.giorni;
  const totAmm = entries.filter((e) => e.tipo === tipoAmm).length;
  const tipoND = nomeCorrente('Non Disponibilità');
  const totND = entries.filter((e) => e.tipo === tipoND).length;
  const allineamenti = moduli.filter((m) => m.tipo === 'allineamento').length;
  const apprezzamenti = moduli.filter((m) => m.tipo === 'apprezzamento').length;
  const rdiCount = moduli.filter((m) => m.tipo === 'rdi').length;
  const totNeg = totErr + totAmm + allineamenti + rdiCount;
  const ratio = totNeg > 0 ? apprezzamenti / totNeg : apprezzamenti > 0 ? 999 : 0;

  // Birthday - check collaboratoriCache
  const collabRec = collaboratoriCache.find((c) => c.nome === nome);
  const dataNascita = collabRec && collabRec.data_nascita ? collabRec.data_nascita : '';
  const isBirthday = dataNascita ? _isCompleannoOggi(dataNascita) : false;
  const neS = _jsArg(nome);
  // PERMESSI DELLA SCHEDA (v348): tutti vedono il lavoro (turni, registrazioni,
  // errori del Diario); i dati HR (contratto, anzianita, congedi, costo errori,
  // malattie, percorso disciplinare) solo chi vede lo Storico HR; si modificano
  // solo con "Storico HR, modificare". Il database applica le stesse regole.
  const _hrVede = typeof puoVedereStoricoHr === 'function' && puoVedereStoricoHr();
  const _hrMod = typeof puoModificareStoricoHr === 'function' && puoModificareStoricoHr();

  // HEADER
  let html =
    '<div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:8px;flex-wrap:wrap;gap:8px">';
  html +=
    '<div><h3 style="font-size:var(--fs-2xl,1.5rem)">' +
    escP(nome) +
    (isBirthday
      ? ' <span style="font-size:var(--fs-xl,1.25rem)" title="Compleanno oggi!"><i class="icx icx-torta"></i></span>'
      : '') +
    (collabRec && collabRec.impiego
      ? ' <span class="mini-badge" style="background:' +
        (collabRec.impiego === 'fisso' ? '#1a7a6d' : '#e67e22') +
        ';font-size:var(--fs-sm,.8125rem);vertical-align:middle">' +
        (collabRec.impiego === 'fisso' ? 'Fisso' : 'Jolly') +
        '</span>'
      : '') +
    (collabRec && collabRec.categoria && typeof puoVedereCategorie === 'function' && puoVedereCategorie()
      ? ' <span class="mini-badge" style="background:var(--accent2);font-size:var(--fs-sm,.8125rem);vertical-align:middle" title="Categoria professionale (5&ordf; = ingresso, 1&ordf; = massima)">Cat. ' +
        collabRec.categoria +
        '&ordf;</span>'
      : '') +
    '</h3>';
  html += '<div style="display:flex;align-items:center;gap:8px;margin-top:6px;flex-wrap:wrap">';
  html +=
    '<span style="font-size:var(--fs-sm,.8125rem);color:var(--muted)">' +
    (_hrVede ? 'Data di nascita:' : 'Compleanno:') +
    '</span>';
  if (dataNascita && !_hrVede) {
    // senza permesso HR: solo giorno e mese (per il compleanno), non l eta
    const _gm = String(dataNascita).substring(0, 10).split('-');
    html += '<b style="font-size:var(--fs-md,.875rem)">' + escP(_gm[2] + '.' + _gm[1]) + '</b>';
  } else if (dataNascita) {
    // DATA PRESENTE: solo lettura, come l'inizio contratto. L'anno 1900 e' il
    // segnaposto di "solo giorno e mese": non si mostra, cosi' non sembra un
    // errore. La modifica passa da Gestione collaboratori (con conferma).
    html +=
      '<b style="font-size:var(--fs-md,.875rem)" title="Si modifica in Gestione collaboratori, dove sta l\'anagrafica">' +
      escP(dataNascitaLabel(dataNascita)) +
      '</b>';
  } else if (!_hrMod) {
    html += '<span style="font-size:var(--fs-md,.875rem);color:var(--muted)">non inserita</span>';
  } else {
    // DATA MANCANTE: campo e Salva compaiono solo qui, per inserirla al volo
    html +=
      '<input type="text" id="scheda-nascita" value="" data-iso-value="" placeholder="12.01 o 12.01.1997" title="Basta giorno e mese per il compleanno; l\'anno solo se lo conosci" style="padding:4px 10px;border:1px solid var(--line);border-radius:2px;font-size:var(--fs-sm,.8125rem);background:var(--paper2);color:var(--ink);width:120px">';
    html +=
      '<button class="btn-salva" onclick="salvaSchedaNascita(\'' +
      neS +
      '\')" style="font-size:var(--fs-sm,.8125rem);padding:5px 14px;background:var(--accent2)">Salva</button>';
  }
  // INIZIO CONTRATTO: si legge qui, dove si consulta il fascicolo. Si modifica
  // in Gestione collaboratori, che e' il posto dell'anagrafica.
  if (_hrVede && collabRec && collabRec.data_assunzione) {
    const _dAss = String(collabRec.data_assunzione).substring(0, 10);
    const _anni =
      typeof anzianitaLabel === 'function'
        ? anzianitaLabel(_dAss, collabRec.mesi_congedo_non_pagato, collabRec.nome)
        : Math.floor((Date.now() - new Date(_dAss + 'T12:00:00').getTime()) / 31557600000) + ' anni';
    html +=
      '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:6px">' +
      '<span style="font-size:var(--fs-md,.875rem);color:var(--muted)">In servizio dal</span>' +
      '<b style="font-size:var(--fs-md,.875rem)">' +
      _dAss.split('-').reverse().join('.') +
      '</b>' +
      '<span class="mini-badge" style="background:#1a7a6d;font-size:var(--fs-sm,.8125rem)"' +
      (parseInt(collabRec.mesi_congedo_non_pagato) > 0
        ? ' title="Tolti ' + parseInt(collabRec.mesi_congedo_non_pagato) + ' mesi di congedo non pagato"'
        : '') +
      '>' +
      escP(String(_anni)) +
      '</span></div>';
    // CONGEDI NON PAGATI registrati (Piano, scheda Collaboratori): si leggono
    // qui perche' spiegano l'anzianita' e il diritto vacanze
    const _cnp = typeof _pianoCongediDi === 'function' ? _pianoCongediDi(collabRec.nome) : [];
    if (_cnp.length) {
      html +=
        '<div style="font-size:var(--fs-sm,.8125rem);color:var(--muted);margin-top:4px">Congedi non pagati: ' +
        _cnp
          .map(
            (c) =>
              escP(String(c.dal).substring(0, 10).split('-').reverse().join('.')) +
              ' / ' +
              escP(String(c.al).substring(0, 10).split('-').reverse().join('.')) +
              (c.motivo ? ' (' + escP(c.motivo) + ')' : ''),
          )
          .join('; ') +
        '</div>';
    }
    // registrare un congedo non pagato direttamente dalla scheda (stesso salvataggio
    // della sezione Piano > Impostazioni > Congedi non pagati)
    if (typeof apriCongedoNpScheda === 'function' && _hrMod)
      html +=
        '<button class="btn-act" style="margin-top:6px" onclick="apriCongedoNpScheda(\'' +
        neS +
        '\')">Registra congedo non pagato</button>';
  }
  html += '<div id="collab-crediti" style="font-size:var(--fs-sm,.8125rem);margin-top:6px"></div>';
  html += '</div></div>';
  html +=
    '<div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn-export btn-export-pdf" onclick="stampaSchedaPDF(\'' +
    neS +
    '\')" style="font-size:var(--fs-sm,.8125rem);padding:5px 14px">PDF</button>';
  html +=
    '<button class="btn-export" onclick="apriConfrontoScheda(\'' +
    neS +
    '\')" style="font-size:var(--fs-sm,.8125rem);padding:5px 14px;border-color:var(--c-verdeacqua,#1a7a6d);color:var(--c-verdeacqua,#1a7a6d)">Confronta</button>';
  html +=
    '<button class="btn-modal-cancel" onclick="document.getElementById(\'profilo-modal\').classList.add(\'hidden\');_destroySchedaCharts()" style="padding:6px 12px;font-size:var(--fs-sm,.8125rem)">Chiudi</button></div></div>';

  const _malColor =
    totMal >= 5 ? 'var(--accent)' : totMal >= 3 ? 'var(--c-arancio,#e67e22)' : 'var(--c-verdeacqua,#1a7a6d)';
  // Ultima registrazione
  const _lastEntry = entries.length ? entries.sort((a, b) => (b.data || '').localeCompare(a.data || ''))[0] : null;
  const _lastDateStr = _lastEntry ? new Date(_lastEntry.data).toLocaleDateString('it-IT') : '-';
  const _lastTipo = _lastEntry ? _lastEntry.tipo : '';
  // SCHEDE (v410): la testata resta sempre visibile; sotto, il fascicolo e'
  // diviso in pagine (Panoramica, Diario, Piano, Moduli, HR) invece di una
  // colonna unica dove cambi turno e moduli ND si accodavano tutti di fila
  const _hTestata = html;
  html = '';

  // KPI CARDS · cliccabili: aprono l'anteprima delle voci nella cronologia
  const _kpiClick = function (source, tipo) {
    return ' onclick="schedaKpiFiltra(\'' + neS + "','" + source + "','" + _jsArg(String(tipo)) + '\')"';
  };
  const _kpiAttr = function (source, tipo) {
    return ' style="cursor:pointer" title="Clicca per vedere le voci"' + _kpiClick(source, tipo);
  };
  // ASSENZE IN ATTESA DI CERTIFICATO (Assenza nel Diario, ASS nel Piano): non sono malattia,
  // 0 ore. Chi ha Storico HR · modificare registra il certificato da qui.
  const _assTipoS = nomeCorrente('Assenza');
  const _assGgS = [];
  // ASSENZE NON GIUSTIFICATE (Certificato non ricevuto): separate, solo il numero dei giorni e
  // le date (nessun provvedimento proposto)
  const _ngGgS = [];
  entries
    .filter((e) => e.tipo === _assTipoS && !e.eliminato)
    .forEach((e) => {
      const ng = typeof _assNgGiorniReg === 'function' ? _assNgGiorniReg(e) : [];
      ng.forEach((d) => !_ngGgS.includes(d) && _ngGgS.push(d));
      (typeof _pianoDateMalattia === 'function' ? _pianoDateMalattia(e.testo || '', e.data) : []).forEach(
        (d) => !_assGgS.includes(d) && !ng.includes(d) && _assGgS.push(d),
      );
    });
  const _ggS = (d) => d.substring(8, 10) + '.' + d.substring(5, 7) + '.' + d.substring(0, 4);
  const _assAttesa = _assGgS.filter((d) => !_ngGgS.includes(d)).sort();
  if ((_assAttesa.length || _ngGgS.length) && _hrVede) {
    _ngGgS.sort();
    const _bordoAss = typeof PIANO_COLORI_SPECIALI !== 'undefined' ? PIANO_COLORI_SPECIALI.ASS : '#8e5bb5';
    if (_assAttesa.length)
      html +=
        '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:0 0 10px;padding:8px 12px;border-left:4px solid ' +
        _bordoAss +
        ';background:var(--paper2);border-radius:3px;font-size:var(--fs-md,.875rem)"><span><b>Assenza in attesa di certificato</b> (ASS, 0 ore): ' +
        _assAttesa.map(_ggS).join(', ') +
        '</span>' +
        (_hrMod && typeof apriCertificatoRicevuto === 'function'
          ? '<button class="btn-salva" style="padding:5px 12px" onclick="apriCertificatoRicevuto(\'' +
            neS +
            "','" +
            _assAttesa[0] +
            '\')">Certificato ricevuto</button><button class="btn-modal-cancel" style="padding:5px 12px" onclick="apriCertificatoNonRicevuto(\'' +
            neS +
            "','" +
            _assAttesa[0] +
            '\')">Certificato non ricevuto</button>'
          : '<span style="color:var(--muted)">il certificato lo registra chi ha Storico HR · modificare</span>') +
        '</div>';
    if (_ngGgS.length)
      html +=
        '<div class="scheda-ass-ng" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:0 0 10px;padding:8px 12px;border-left:4px dashed ' +
        _bordoAss +
        ';background:var(--paper2);border-radius:3px;font-size:var(--fs-md,.875rem)"><span><b>Assenze non giustificate: ' +
        _ngGgS.length +
        (_ngGgS.length === 1 ? ' giorno' : ' giorni') +
        '</b> (certificato non ricevuto, ASS a 0 ore): ' +
        _ngGgS.map(_ggS).join(', ') +
        '</span>' +
        (_hrMod && typeof apriCertificatoRicevuto === 'function'
          ? '<button class="btn-modal-cancel" style="padding:5px 12px" title="Il certificato è arrivato dopo: i giorni diventano malattia" onclick="apriCertificatoRicevuto(\'' +
            neS +
            "','" +
            _ngGgS[0] +
            '\')">Certificato arrivato dopo</button>'
          : '') +
        '</div>';
  }
  html += '<div class="scheda-kpi-grid">';
  html +=
    '<div class="scheda-kpi"' +
    _kpiAttr('', '') +
    '><div class="kpi-val" style="color:var(--ink)">' +
    totReg +
    '</div><div class="kpi-lbl">Registrazioni</div></div>';
  html +=
    '<div class="scheda-kpi"' +
    _kpiAttr('reg', tipoErr) +
    '><div class="kpi-val" style="color:var(--accent)">' +
    totErr +
    '</div><div class="kpi-lbl">Errori</div></div>';
  // Niente totale delle differenze di cassa nella scheda (decisione del titolare, 15/10/2026):
  // demoralizza nella valutazione; restano il numero degli errori e l importo di ogni registrazione.
  if (_hrVede)
    html +=
      '<div class="scheda-kpi"' +
      _kpiAttr('reg', tipoMal) +
      '><div class="kpi-val" style="color:' +
      _malColor +
      '">' +
      totMal +
      (_mal.episodi
        ? ' <span style="font-size:var(--fs-sm,.8125rem);font-weight:400">(' +
          _mal.episodi +
          (_mal.episodi === 1 ? ' episodio' : ' episodi') +
          ')</span>'
        : '') +
      '</div><div class="kpi-lbl">Malattie (giorni)</div></div>';
  if (totAmm && _hrVede)
    html +=
      '<div class="scheda-kpi"' +
      _kpiAttr('reg', tipoAmm) +
      '><div class="kpi-val" style="color:var(--c-viola,#7b2d8b)">' +
      totAmm +
      '</div><div class="kpi-lbl">Amm. verbali</div></div>';
  if (totND)
    html +=
      '<div class="scheda-kpi"' +
      _kpiAttr('reg', tipoND) +
      '><div class="kpi-val" style="color:#5d6d7e">' +
      totND +
      '</div><div class="kpi-lbl">Non disponib.</div></div>';
  if (allineamenti)
    html +=
      '<div class="scheda-kpi"' +
      _kpiAttr('mod', 'Allineamento') +
      '><div class="kpi-val" style="color:var(--c-blu,#1a4a7a)">' +
      allineamenti +
      '</div><div class="kpi-lbl">Allineamenti</div></div>';
  if (apprezzamenti)
    html +=
      '<div class="scheda-kpi"' +
      _kpiAttr('mod', 'Apprezzamento') +
      '><div class="kpi-val" style="color:var(--c-oro,#8b6914)">' +
      apprezzamenti +
      '</div><div class="kpi-lbl">Apprezzamenti</div></div>';
  if (apprezzamenti && totNeg) {
    const ratioColor = ratio >= 1 ? 'var(--c-verde,#2c6e49)' : 'var(--accent)';
    html +=
      '<div class="scheda-kpi"><div class="kpi-val" style="color:' +
      ratioColor +
      '">' +
      (ratio >= 999 ? '&#8734;' : ratio.toFixed(1)) +
      '</div><div class="kpi-lbl">Pos/Neg ratio</div></div>';
  }
  if (_lastEntry)
    html +=
      '<div class="scheda-kpi"><div class="kpi-val" style="color:var(--ink);font-size:var(--fs-md,.875rem)">' +
      _lastDateStr +
      '</div><div class="kpi-lbl">Ultima reg. (' +
      _lastTipo +
      ')</div></div>';
  html += '</div>';

  // MULTIDISCIPLINARITA: livello, punti, coperture/rifiuti
  if (typeof livelloDiCollaboratore === 'function') {
    const _mdCollab = getCollaboratoriReparto().find((c) => c.nome.toLowerCase() === nome.toLowerCase());
    if (_mdCollab) {
      const _mdPts = puntiTotali(nome);
      const _mdCop = conteggioAzione(nome, 'copertura');
      const _mdRif = conteggioAzione(nome, 'disponibilita_negata');
      const _mdNext = prossimaSoglia(_mdPts);
      html += '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:-6px 0 14px">';
      html += livelloEtichettaHtml(_mdCollab);
      const _mdComps = getCompetenzeReparto().filter((k) => (_mdCollab.competenze || {})[k.key] === true);
      if (_mdComps.length)
        html +=
          '<span style="font-size:var(--fs-sm,.8125rem);color:var(--muted)">' +
          _mdComps.map((k) => escP(k.label)).join(' · ') +
          '</span>';
      // incentivi spenti: niente punti, premi e contatori (incentiviVisibili, formazione.js)
      const _mdInc = typeof incentiviVisibili !== 'function' || incentiviVisibili();
      if (_mdInc)
        html +=
          '<span class="mini-badge" style="background:var(--accent2);font-size:var(--fs-sm,.8125rem)" title="Punti ' +
          new Date().getFullYear() +
          '">' +
          _mdPts +
          ' punti</span>';
      if (_mdInc && _mdNext)
        html +=
          '<span style="font-size:var(--fs-sm,.8125rem);color:var(--muted)">-' +
          (_mdNext.punti - _mdPts) +
          ' pt al premio: ' +
          escP(_mdNext.premio) +
          '</span>';
      if (_mdInc && _mdCop)
        html +=
          '<span class="mini-badge" style="background:#2c6e49;font-size:var(--fs-sm,.8125rem)" title="Coperture turno">' +
          _mdCop +
          ' coperture</span>';
      if (_mdInc && _mdRif)
        html +=
          '<span class="mini-badge" style="background:var(--accent);font-size:var(--fs-sm,.8125rem)" title="Disponibilità negate">' +
          _mdRif +
          ' rifiuti</span>';
      html += '</div>';
    }
  }

  // MONTHLY TREND CHART (last 6 months) · solo se ci sono dati significativi
  const _hasChartData = totErr > 0 || allineamenti > 0 || rdiCount > 0 || apprezzamenti > 0 || totReg >= 3;
  if (_hasChartData) {
    html += '<div class="scheda-section"><h4>Andamento mensile (ultimi 6 mesi)</h4>';
    html += '<div class="scheda-chart-wrap"><canvas id="scheda-chart-trend"></canvas></div>';

    // Month-over-month comparison
    const curMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const prevMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const errCur = entries.filter((e) => {
      const d = new Date(e.data);
      return e.tipo === tipoErr && d.getMonth() === curMonth.getMonth() && d.getFullYear() === curMonth.getFullYear();
    }).length;
    const errPrev = entries.filter((e) => {
      const d = new Date(e.data);
      return e.tipo === tipoErr && d.getMonth() === prevMonth.getMonth() && d.getFullYear() === prevMonth.getFullYear();
    }).length;
    const momDiff = errPrev > 0 ? Math.round(((errCur - errPrev) / errPrev) * 100) : errCur > 0 ? 100 : 0;
    html += '<div class="scheda-mom">';
    html +=
      '<div class="scheda-mom-card" style="background:' +
      (momDiff > 0
        ? 'rgba(192,57,43,0.1);color:var(--accent)'
        : momDiff < 0
          ? 'rgba(44,110,73,0.1);color:var(--c-verde,#2c6e49)'
          : 'rgba(138,125,107,0.1);color:var(--muted)') +
      '">' +
      MESI[curMonth.getMonth()] +
      ' vs ' +
      MESI[prevMonth.getMonth()] +
      ': ' +
      (momDiff > 0 ? '+' : '') +
      momDiff +
      '% errori</div>';
    html +=
      '<span style="font-size:var(--fs-sm,.8125rem);color:var(--muted)">' +
      errCur +
      ' errori questo mese, ' +
      errPrev +
      ' il mese scorso</span>';
    html += '</div></div>';
  } // fine _hasChartData

  let _pPan = html;
  html = '';
  // DISCIPLINARY PATH · solo se c'è almeno 1 evento
  if (_hrVede && (totAmm || allineamenti || rdiCount)) {
    html += '<div class="scheda-section"><h4>Percorso disciplinare</h4>';
    html += '<div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap">';
    html +=
      '<span class="scheda-path-step" style="background:rgba(123,45,139,0.12);color:var(--c-viola,#7b2d8b);cursor:pointer" title="Clicca per vedere le voci"' +
      _kpiClick('reg', tipoAmm) +
      '>' +
      totAmm +
      ' Amm. verbali</span>';
    html += '<span class="scheda-path-arrow">&#10132;</span>';
    html +=
      '<span class="scheda-path-step" style="background:rgba(26,74,122,0.12);color:var(--c-blu,#1a4a7a);cursor:pointer" title="Clicca per vedere le voci"' +
      _kpiClick('mod', 'Allineamento') +
      '>' +
      allineamenti +
      ' Allineamenti</span>';
    html += '<span class="scheda-path-arrow">&#10132;</span>';
    html +=
      '<span class="scheda-path-step" style="background:rgba(192,57,43,0.12);color:var(--accent);cursor:pointer" title="Clicca per vedere le voci"' +
      _kpiClick('mod', 'RDI') +
      '>' +
      rdiCount +
      ' RDI</span>';
    html += '</div>';

    // Auto-suggestions (basate su stesso motivo)
    const _ammEntries = entries.filter((e) => e.tipo === tipoAmm);
    const _ammGruppi = [];
    _ammEntries.forEach((e) => {
      let trovato = false;
      for (const g of _ammGruppi) {
        if (_motivoSimile(e.testo, g.motivo, nome)) {
          g.count++;
          trovato = true;
          break;
        }
      }
      if (!trovato) _ammGruppi.push({ motivo: e.testo, count: 1 });
    });
    const _ammMaxSame = _ammGruppi.reduce((mx, g) => Math.max(mx, g.count), 0);
    if (_ammMaxSame >= getSoglieDisciplinari().amm && allineamenti === 0) {
      html +=
        '<div class="scheda-suggestion" style="background:rgba(230,126,34,0.12);color:var(--c-arancio,#b85c0e)"><i class="icx icx-avviso"></i> ' +
        _ammMaxSame +
        ' ammonimenti stesso motivo senza allineamento &#8594; Preparare allineamento</div>';
    }
    // Allineamenti → RDI
    const _allinMods = moduli.filter((m) => m.tipo === 'allineamento');
    const _allinGruppi = [];
    _allinMods.forEach((m) => {
      const _nc = _moduloCampi(m).non_conformita;
      let trovato = false;
      for (const g of _allinGruppi) {
        if (_motivoSimile(_nc, g.motivo, nome)) {
          g.count++;
          trovato = true;
          break;
        }
      }
      if (!trovato) _allinGruppi.push({ motivo: _nc, count: 1 });
    });
    const _allinMaxSame = _allinGruppi.reduce((mx, g) => Math.max(mx, g.count), 0);
    if (_allinMaxSame >= getSoglieDisciplinari().recidiva && rdiCount === 0) {
      html +=
        '<div class="scheda-suggestion" style="background:rgba(192,57,43,0.12);color:var(--accent)"><i class="icx icx-avviso"></i> ' +
        _allinMaxSame +
        ' allineamenti stesso motivo senza RDI &#8594; Recidiva, preparare RDI</div>';
    } else if (_allinMods.length >= getSoglieDisciplinari().accumulo && rdiCount === 0) {
      html +=
        '<div class="scheda-suggestion" style="background:rgba(230,126,34,0.12);color:var(--c-arancio,#b85c0e)"><i class="icx icx-avviso"></i> ' +
        _allinMods.length +
        ' allineamenti totali senza RDI &#8594; Valutare RDI</div>';
    }
    // Check last 3 months for 0 errors + appreciations
    const threeMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 3, 1);
    const recentErr = entries.filter((e) => e.tipo === tipoErr && new Date(e.data) >= threeMonthsAgo).length;
    const recentApprMod = moduli.filter(
      (m) => m.tipo === 'apprezzamento' && new Date(m.created_at) >= threeMonthsAgo,
    ).length;
    if (recentErr === 0 && recentApprMod > 0) {
      html +=
        '<div class="scheda-suggestion" style="background:rgba(44,110,73,0.12);color:var(--c-verde,#2c6e49)">&#11088; 0 errori da 3 mesi + ' +
        recentApprMod +
        ' apprezzamenti' +
        (typeof incentiviVisibili !== 'function' || incentiviVisibili() ? ' &#8594; Candidato per premio' : '') +
        '</div>';
    } else if (recentErr === 0 && totReg > 5) {
      html +=
        '<div class="scheda-suggestion" style="background:rgba(44,110,73,0.12);color:var(--c-verde,#2c6e49)"><i class="icx icx-check"></i> 0 errori negli ultimi 3 mesi</div>';
    }
    html += '</div>';
  } // fine percorso disciplinare
  const _pDisc = html;
  html = '';

  // SICK DAY PATTERNS · analisi riservata (richiesta HR): percentuali per
  // giorno, avviso Lunedi/Venerdi e confronto col team li vede solo chi ha il
  // permesso "Pattern malattie" (o l'admin). Il CONTEGGIO dei giorni di malattia
  // nei riquadri in alto lo vede chi vede lo Storico HR (v348; prima tutti).
  const _vedePatternMal = isAdmin() || (typeof puoModificare === 'function' && puoModificare('vista_malattie_pct'));
  if (totMal > 0 && _vedePatternMal) {
    html += '<div class="scheda-section"><h4>Andamento delle malattie</h4>';
    const malEntries = entries.filter((e) => e.tipo === tipoMal);
    const dayDist = [0, 0, 0, 0, 0, 0, 0];
    malEntries.forEach((e) => {
      // Espandi range: "dal DD/MM/YYYY al DD/MM/YYYY (N giorni)"
      const rangeM = (e.testo || '').match(/dal\s+(\d{2})\/(\d{2})\/(\d{4})\s+al\s+(\d{2})\/(\d{2})\/(\d{4})/);
      if (rangeM) {
        const dI = new Date(rangeM[3] + '-' + rangeM[2] + '-' + rangeM[1] + 'T12:00:00');
        const dF = new Date(rangeM[6] + '-' + rangeM[5] + '-' + rangeM[4] + 'T12:00:00');
        for (let d = new Date(dI); d <= dF; d.setDate(d.getDate() + 1)) dayDist[d.getDay()]++;
      } else {
        dayDist[new Date(e.data).getDay()]++;
      }
    });
    const lunVen = dayDist[1] + dayDist[5];
    const lunVenPct = totMal > 0 ? Math.round((lunVen / totMal) * 100) : 0;
    html += '<div style="display:flex;gap:10px;flex-wrap:wrap;margin:8px 0">';
    const go = [1, 2, 3, 4, 5, 6, 0];
    go.forEach((i) => {
      const pct = totMal > 0 ? Math.round((dayDist[i] / totMal) * 100) : 0;
      html +=
        '<div style="text-align:center;min-width:45px"><div style="font-weight:700;font-size:var(--fs-md,.875rem);color:var(--ink)">' +
        dayDist[i] +
        '</div><div style="font-size:var(--fs-sm,.8125rem);color:var(--muted)">' +
        GIORNI_SHORT[i] +
        '</div><div style="font-size:var(--fs-sm,.8125rem);color:var(--muted)">' +
        pct +
        '%</div></div>';
    });
    html += '</div>';
    if (lunVenPct > 50) {
      html +=
        '<div class="scheda-sick-flag" style="background:rgba(192,57,43,0.1);color:var(--accent)"><i class="icx icx-avviso"></i> ' +
        lunVenPct +
        '% delle malattie cade di Lunedì o Venerdì (' +
        lunVen +
        '/' +
        totMal +
        ')</div>';
    }
    // Team average comparison
    const teamMal = _malattieDi(allData, tipoMal).giorni;
    const teamCollabs = new Set(allData.map((e) => e.nome)).size;
    const avgMal = teamCollabs > 0 ? teamMal / teamCollabs : 0;
    html +=
      '<div style="font-size:var(--fs-sm,.8125rem);color:var(--muted);margin-top:6px">Media team: ' +
      avgMal.toFixed(1) +
      ' giorni di malattia/collaboratore · ' +
      (totMal > avgMal
        ? '<span style="color:var(--accent);font-weight:600">Sopra media</span>'
        : '<span style="color:var(--c-verde,#2c6e49);font-weight:600">Nella norma</span>') +
      '</div>';
    html += '</div>';
  }

  _pPan += html;
  html = '';
  // VALUTAZIONE ANNUALE (11 aree della scheda HR rev. 2026)
  if (typeof _renderValutazioneSezione === 'function') html += _renderValutazioneSezione(nome);

  // STORICO HR (riservato: admin + operatori con permesso storico_hr)
  if (typeof _renderStoricoHrSezione === 'function') html += _renderStoricoHrSezione(nome);

  const _pHr = html;
  html = '';
  // TIMELINE with date filter
  html +=
    '<div class="scheda-section"><h4>Cronologia completa' +
    (vistaCompleta
      ? ' <span class="mini-badge" style="background:var(--accent2);font-size:var(--fs-sm,.8125rem)" title="Stai vedendo gli eventi di tutti i settori (vista admin/HR)">TUTTI I SETTORI</span>'
      : '') +
    '</h4>';
  html += '<div style="display:flex;gap:10px;align-items:center;margin-bottom:10px;flex-wrap:wrap">';
  html += '<span style="font-size:var(--fs-sm,.8125rem);color:var(--muted);font-weight:600">FILTRO:</span>';
  html +=
    '<input type="text" id="scheda-tl-dal" placeholder="Dal..." readonly style="cursor:pointer;padding:4px 10px;border:1px solid var(--line);border-radius:2px;font-size:var(--fs-sm,.8125rem);background:var(--paper2);color:var(--ink);width:120px">';
  html +=
    '<input type="text" id="scheda-tl-al" placeholder="Al..." readonly style="cursor:pointer;padding:4px 10px;border:1px solid var(--line);border-radius:2px;font-size:var(--fs-sm,.8125rem);background:var(--paper2);color:var(--ink);width:120px">';
  html += '<button class="btn-reset" onclick="schedaResetTlFilter(\'' + neS + '\')">Azzera filtri</button>';
  html += '<span id="scheda-tl-tipo-chip"></span>';
  html += '</div>';
  html +=
    '<div id="scheda-timeline" class="profilo-entries" style="max-height:350px">' +
    _renderSchedaTimeline(nome, entries, moduli, '', '') +
    '</div>';
  html += '</div>';

  const _pDiario = html;
  const _pPiano = _schedaPianoHtml(nome);
  const _mod = _schedaModuliHtml(nome, moduli);
  const _pMod = _pDisc + _mod.html;
  const _schede = [
    { id: 'pan', label: 'Panoramica', html: _pPan },
    { id: 'diario', label: 'Diario', html: _pDiario, n: totReg + moduli.length },
    { id: 'piano', label: 'Piano', html: _pPiano.html, n: _pPiano.n },
    { id: 'moduli', label: 'Moduli', html: _pMod, n: _mod.n },
    { id: 'hr', label: 'HR e formazione', html: _pHr },
  ].filter((t) => t.html);
  // si riapre sulla pagina usata per ultima, se questo collaboratore ce l'ha
  const _tabAttiva = _schede.some((t) => t.id === window._schedaTab) ? window._schedaTab : 'pan';
  html = _hTestata + '<div class="scheda-tabs" role="tablist">';
  _schede.forEach((t) => {
    html +=
      '<button type="button" role="tab" class="scheda-tab' +
      (t.id === _tabAttiva ? ' attiva' : '') +
      '" data-tab="' +
      t.id +
      '" aria-selected="' +
      (t.id === _tabAttiva) +
      '" onclick="schedaMostraTab(\'' +
      t.id +
      '\')">' +
      t.label +
      (t.n ? '<span class="scheda-tab-n">' + t.n + '</span>' : '') +
      '</button>';
  });
  html += '</div>';
  _schede.forEach((t) => {
    html +=
      '<div class="scheda-pannello" role="tabpanel" data-pannello="' +
      t.id +
      '"' +
      (t.id === _tabAttiva ? '' : ' hidden') +
      '>' +
      t.html +
      '</div>';
  });

  const box = document.getElementById('profilo-content');
  box.className = 'profilo-box scheda-wide';
  box.innerHTML = html;
  document.getElementById('profilo-modal').classList.remove('hidden');
  if (typeof _pianoCreditiScheda === 'function' && typeof _pianoVisOk === 'function' && _pianoVisOk('ptab_crediti'))
    _pianoCreditiScheda(nome);

  // Init flatpickrs
  setTimeout(function () {
    if (window.flatpickr) {
      _initNascitaInput('scheda-nascita');
      var tlOpts = {
        locale: 'it',
        dateFormat: 'Y-m-d',
        altInput: true,
        altFormat: 'd/m/Y',
        allowInput: false,
        onChange: function () {
          _schedaFilterTimeline(nome);
        },
      };
      flatpickr('#scheda-tl-dal', tlOpts);
      flatpickr('#scheda-tl-al', tlOpts);
    }
    // Render trend chart (solo se canvas esiste)
    if (document.getElementById('scheda-chart-trend')) _renderSchedaTrendChart(nome, entries);
    // Radar valutazione
    if (typeof _initSchedaValutazione === 'function') _initSchedaValutazione(nome);
  }, 120);
}

// Gruppo richiudibile della scheda (mese o anno): il piu' recente resta aperto
function _schedaGruppo(titolo, dettaglio, righe, aperto) {
  return (
    '<details class="scheda-gruppo"' +
    (aperto ? ' open' : '') +
    '><summary><span class="scheda-gruppo-tit">' +
    escP(titolo) +
    '</span><span class="scheda-gruppo-n">' +
    escP(dettaglio) +
    '</span></summary><div class="scheda-gruppo-righe">' +
    righe +
    '</div></details>'
  );
}
function _schedaMeseAnno(ym) {
  var m = parseInt(String(ym).substring(5, 7), 10);
  return (MESI_FULL[m - 1] || ym) + ' ' + String(ym).substring(0, 4);
}
// Pagina Piano della scheda: tutti i cambi turno (per mese) e tutti i moduli di
// non disponibilita' (per anno), ognuno con l'anteprima del foglio firmato
function _schedaPianoHtml(nome) {
  var cache = typeof moduliCache !== 'undefined' ? moduliCache : [];
  var dataIt = function (d) {
    return String(d || '')
      .slice(0, 10)
      .split('-')
      .reverse()
      .join('.');
  };
  var html = '';
  var n = 0;
  var fogli =
    typeof _pianoVisOk === 'function' && !_pianoVisOk('ptab_cambi')
      ? []
      : cache
          .filter(function (m) {
            var d = m.dati || {};
            return (
              m.tipo === 'cambio_turno' &&
              !m.eliminato &&
              ((d.a && d.a.nome === nome) || (d.b && d.b.nome === nome) || m.collaboratore === nome)
            );
          })
          .sort(function (a, b) {
            return String(b.data_modulo || '').localeCompare(String(a.data_modulo || ''));
          });
  if (fogli.length) {
    n += fogli.length;
    var perMese = {};
    fogli.forEach(function (m) {
      var ym = String(m.data_modulo || '').substring(0, 7);
      (perMese[ym] = perMese[ym] || []).push(m);
    });
    html +=
      '<div class="scheda-section"><h4 class="scheda-h4-azioni">Cambi turno <span class="scheda-conta">' +
      fogli.length +
      '</span>' +
      (typeof apriCambiTurnoDi === 'function'
        ? '<button class="btn-secondario" onclick="apriCambiTurnoDi(\'' + _jsArg(nome) + '\')">Apri nel Piano</button>'
        : '') +
      '</h4>';
    Object.keys(perMese).forEach(function (ym, i) {
      var righe = perMese[ym]
        .map(function (m) {
          var d = m.dati || {};
          var collega = d.a && d.a.nome === nome ? (d.b || {}).nome : (d.a || {}).nome;
          return (
            '<div class="scheda-riga"><span class="scheda-riga-data">' +
            dataIt(m.data_modulo) +
            '</span><span class="scheda-riga-testo">' +
            (collega ? 'con <b>' + escP(collega) + '</b>' : 'cambio') +
            (d.tipo === 'ESIGENZE' ? ' · esigenze operative' : '') +
            (d.motivo ? '<span class="scheda-riga-nota">' + escP(d.motivo) + '</span>' : '') +
            '</span><button class="btn-secondario" onclick="ristampaModuloPDF(' +
            Number(m.id) +
            ')">Anteprima</button></div>'
          );
        })
        .join('');
      var k = perMese[ym].length;
      html += _schedaGruppo(_schedaMeseAnno(ym), k + (k === 1 ? ' cambio' : ' cambi'), righe, i === 0);
    });
    html += '</div>';
  }
  var nd = cache
    .filter(function (m) {
      return m.tipo === 'non_disponibilita' && !m.eliminato && m.collaboratore === nome;
    })
    .sort(function (a, b) {
      return String(b.data_modulo || '').localeCompare(String(a.data_modulo || ''));
    });
  if (nd.length) {
    n += nd.length;
    var perAnno = {};
    nd.forEach(function (m) {
      var y = String(m.data_modulo || '').substring(0, 4);
      (perAnno[y] = perAnno[y] || []).push(m);
    });
    html +=
      '<div class="scheda-section"><h4 class="scheda-h4-azioni">Moduli di non disponibilit&agrave; <span class="scheda-conta">' +
      nd.length +
      '</span></h4>';
    Object.keys(perAnno)
      .sort()
      .reverse()
      .forEach(function (y, i) {
        var gg = 0;
        var righe = perAnno[y]
          .map(function (m) {
            var giorni = (m.dati && m.dati.giorni) || [];
            gg += giorni.length;
            return (
              '<div class="scheda-riga"><span class="scheda-riga-data">' +
              escP(_schedaMeseAnno(String(m.data_modulo || '').substring(0, 7)).split(' ')[0]) +
              '</span><span class="scheda-riga-testo"><b>' +
              giorni.length +
              (giorni.length === 1 ? ' giorno' : ' giorni') +
              '</b>' +
              (giorni.length
                ? '<span class="scheda-riga-nota">' +
                  escP(
                    giorni
                      .map(function (x) {
                        return x.g;
                      })
                      .join(', '),
                  ) +
                  '</span>'
                : '') +
              '</span><button class="btn-secondario" onclick="ndApriModulo(' +
              Number(m.id) +
              ')">Anteprima</button></div>'
            );
          })
          .join('');
        var k = perAnno[y].length;
        html += _schedaGruppo(
          y,
          k + (k === 1 ? ' mese' : ' mesi') + ' · ' + gg + (gg === 1 ? ' giorno' : ' giorni'),
          righe,
          i === 0,
        );
      });
    html += '</div>';
  }
  return { html: html, n: n };
}
// Pagina Moduli della scheda: RDI, allineamenti e apprezzamenti divisi per
// tipo e per anno (prima stavano solo mescolati nella cronologia)
function _schedaModuliHtml(nome, moduli) {
  var TIPI = [
    { k: 'rdi', label: 'RDI', col: '#c0392b' },
    { k: 'allineamento', label: 'Allineamenti', col: '#1a4a7a' },
    { k: 'apprezzamento', label: 'Apprezzamenti', col: '#b8860b' },
  ];
  var noti = TIPI.map(function (t) {
    return t.k;
  });
  moduli.forEach(function (m) {
    if (noti.indexOf(m.tipo) === -1) {
      noti.push(m.tipo);
      TIPI.push({ k: m.tipo, label: String(m.tipo || 'Altro'), col: 'var(--muted)' });
    }
  });
  var quando = function (m) {
    return String(m.created_at || m.data_modulo || '');
  };
  var html = '';
  TIPI.forEach(function (t) {
    var lista = moduli
      .filter(function (m) {
        return m.tipo === t.k;
      })
      .sort(function (a, b) {
        return quando(b).localeCompare(quando(a));
      });
    if (!lista.length) return;
    var perAnno = {};
    lista.forEach(function (m) {
      var y = quando(m).substring(0, 4);
      (perAnno[y] = perAnno[y] || []).push(m);
    });
    html +=
      '<div class="scheda-section"><h4 class="scheda-h4-azioni"><span class="scheda-punto" style="background:' +
      t.col +
      '"></span>' +
      escP(t.label) +
      ' <span class="scheda-conta">' +
      lista.length +
      '</span></h4>';
    Object.keys(perAnno)
      .sort()
      .reverse()
      .forEach(function (y, i) {
        var righe = perAnno[y]
          .map(function (m) {
            var c = _moduloCampi(m);
            var oggetto = c.non_conformita || c.descrizione || '';
            return (
              '<div class="scheda-riga scheda-riga-click" title="Clicca per l\'anteprima completa" onclick="apriVoceTimeline(\'mod\',' +
              Number(m.id) +
              ')"><span class="scheda-riga-data">' +
              new Date(quando(m)).toLocaleDateString('it-IT') +
              '</span><span class="scheda-riga-testo">' +
              (oggetto ? escP(String(oggetto).substring(0, 140)) : 'Modulo ' + escP(t.label)) +
              (m.resp_settore ? '<span class="scheda-riga-nota">Resp. ' + escP(m.resp_settore) + '</span>' : '') +
              '</span>' +
              (m.operatore ? '<span class="scheda-riga-op">' + escP(m.operatore) + '</span>' : '') +
              '</div>'
            );
          })
          .join('');
        var k = perAnno[y].length;
        html += _schedaGruppo(y, k + (k === 1 ? ' modulo' : ' moduli'), righe, i === 0);
      });
    html += '</div>';
  });
  return { html: html, n: moduli.length };
}

function _renderSchedaTimeline(nome, entries, moduli, dal, al) {
  // Merge entries + moduli into unified timeline
  var items = [];
  entries.forEach(function (e) {
    items.push({
      id: e.id,
      date: e.data,
      tipo: e.tipo,
      text: e.testo,
      source: 'reg',
      operatore: e.operatore || '',
      importo: e.importo,
      valuta: e.valuta,
      reparto: e.reparto,
      repDip: e.reparto_dip || 'slots',
    });
  });
  moduli.forEach(function (m) {
    var label =
      {
        allineamento: 'Allineamento',
        apprezzamento: 'Apprezzamento',
        rdi: 'RDI',
      }[m.tipo] || m.tipo;
    items.push({
      id: m.id,
      date: m.created_at || m.data_modulo,
      tipo: label,
      text: 'Modulo ' + label + (m.resp_settore ? ' · Resp: ' + m.resp_settore : ''),
      source: 'mod',
      operatore: m.operatore || '',
      repDip: m.reparto_dip || 'slots',
    });
  });
  items.sort(function (a, b) {
    return b.date.localeCompare(a.date);
  });
  if (dal)
    items = items.filter(function (i) {
      return i.date >= dal;
    });
  if (al)
    items = items.filter(function (i) {
      return i.date <= al + 'T23:59:59';
    });
  // Filtro per tipo (click sulle card KPI della scheda)
  var tf = window._schedaTlTipo;
  if (tf && tf.tipo)
    items = items.filter(function (i) {
      return (!tf.source || i.source === tf.source) && i.tipo === tf.tipo;
    });
  if (!items.length)
    return '<div style="padding:14px;text-align:center;color:var(--muted)">Nessun evento nel periodo selezionato</div>';
  return items
    .map(function (i) {
      var d = new Date(i.date);
      var dateStr =
        d.toLocaleDateString('it-IT') + ' ' + d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
      var bgCol =
        i.source === 'mod'
          ? i.tipo === 'RDI'
            ? '#c0392b'
            : i.tipo === 'Allineamento'
              ? '#1a4a7a'
              : '#b8860b'
          : getColore(i.tipo);
      var impSeg = importoConSegno(i);
      var impBadge = impSeg
        ? '<span style="margin-left:4px;padding:1px 6px;background:' +
          (impSeg.colore || 'var(--accent)') +
          ';color:white;border-radius:2px;font-size:var(--fs-sm,.8125rem);font-weight:700">' +
          impSeg.txt +
          ' ' +
          (i.valuta || 'CHF') +
          '</span>'
        : '';
      var repBadge = i.reparto
        ? '<span style="margin-left:4px;padding:1px 6px;background:var(--muted);color:white;border-radius:2px;font-size:var(--fs-sm,.8125rem)">' +
          escP(i.reparto) +
          '</span>'
        : '';
      var srcBadge =
        i.source === 'mod'
          ? '<span style="margin-left:4px;padding:1px 5px;border:1px solid var(--line);border-radius:2px;font-size:var(--fs-sm,.8125rem);color:var(--muted)">MODULO</span>'
          : '';
      var setBadge =
        window._schedaVistaCompleta && i.repDip && typeof repartoLabel === 'function'
          ? '<span class="mini-badge" style="margin-left:4px;background:' +
            repartoColore(i.repDip) +
            ';font-size:var(--fs-sm,.8125rem)">' +
            escP(repartoLabel(i.repDip)) +
            '</span>'
          : '';
      return (
        '<div class="scheda-timeline-item" style="cursor:pointer" title="Clicca per l\'anteprima completa" onclick="apriVoceTimeline(\'' +
        i.source +
        "'," +
        i.id +
        ')"><span style="font-size:var(--fs-sm,.8125rem);color:var(--muted);min-width:100px">' +
        dateStr +
        '</span><span class="mini-badge" style="background:' +
        bgCol +
        '">' +
        escP(i.tipo) +
        '</span>' +
        srcBadge +
        setBadge +
        repBadge +
        impBadge +
        '<span style="flex:1;overflow:hidden;text-overflow:ellipsis">' +
        esc(i.text) +
        '</span>' +
        (i.operatore
          ? '<span style="font-size:var(--fs-sm,.8125rem);color:var(--accent2)">' + escP(i.operatore) + '</span>'
          : '') +
        '</div>'
      );
    })
    .join('');
}

// Click su una card KPI della scheda: mostra in anteprima solo quelle voci nella cronologia
function schedaKpiFiltra(nome, source, tipo) {
  // le voci stanno nella pagina Diario
  schedaMostraTab('diario');
  window._schedaTlTipo = tipo ? { source: source, tipo: tipo } : null;
  _schedaFilterTimeline(nome);
  var chip = document.getElementById('scheda-tl-tipo-chip');
  if (chip)
    chip.innerHTML = tipo
      ? '<span class="mini-badge" style="background:var(--accent2);cursor:pointer;font-size:var(--fs-sm,.8125rem)" title="Rimuovi filtro" onclick="schedaKpiFiltra(\'' +
        _jsArg(nome) +
        "','','')\">" +
        escP(tipo) +
        ' &#10005;</span>'
      : '';
  var tl = document.getElementById('scheda-timeline');
  if (tl && tipo)
    try {
      tl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (e) {}
}

// ========================
// STORICO HR (riservato: admin + permesso storico_hr)
// ========================
var _HR_TIPO_STILE = {
  assunzione: { label: 'Inizio contratto', col: '#1a7a6d' },
  categoria: { label: 'Categoria', col: 'var(--accent2)' },
  impiego: { label: 'Impiego', col: '#5d6d7e' },
  premio: { label: 'Premio', col: '#b8860b' },
  giubileo: { label: 'Giubileo', col: '#8b6914' },
  livello: { label: 'Livello', col: '#2c6e49' },
  formazione: { label: 'Formazione', col: '#1a4a7a' },
  nota: { label: 'Nota', col: 'var(--muted)' },
  congedo_np: { label: 'Congedo non pagato', col: '#7b2d8b' },
  cessazione: { label: 'Fine contratto', col: '#c0392b' },
  // Certificato ricevuto: le assenze in attesa di certificato (ASS) diventano malattia
  certificato: { label: 'Certificato medico', col: '#1a7a6d' },
  // Certificato non ricevuto: l ASS resta ASS (0 ore) ma non giustificata
  assenza_ng: { label: 'Assenza non giustificata', col: '#8e5bb5' },
};
function _renderStoricoHrSezione(nome) {
  const _hrFull = typeof puoVedereStoricoHr === 'function' && puoVedereStoricoHr();
  // chi ha il permesso "Formazioni" (es. supervisor) vede SOLO le righe formazione,
  // senza contratti, categorie, premi e giubilei
  const _soloFormazioni = !_hrFull && typeof puoModificare === 'function' && puoModificare('gestione_formazioni');
  if (!_hrFull && !_soloFormazioni) return '';
  // chi VEDE lo Storico HR legge le date; solo chi lo MODIFICA ha campi e pulsanti
  const _hrMod = typeof puoModificareStoricoHr === 'function' && puoModificareStoricoHr();
  const _dataIt = function (d) {
    return d ? String(d).substring(0, 10).split('-').reverse().join('.') : '';
  };
  var c = collaboratoriCache.find(function (x) {
    return x.nome === nome;
  });
  var eventi = (window._schedaVistaCompleta ? hrEventiCache : getHrEventiReparto())
    .filter(function (e) {
      if (_soloFormazioni && e.tipo !== 'formazione') return false;
      // incentivi spenti: i premi consegnati non si mostrano (restano nel database)
      if (e.tipo === 'premio' && typeof incentiviVisibili === 'function' && !incentiviVisibili()) return false;
      return e.collaboratore.toLowerCase() === nome.toLowerCase();
    })
    .sort(function (a, b) {
      return (b.data_evento || '').localeCompare(a.data_evento || '') || (b.id || 0) - (a.id || 0);
    });
  var neS = _jsArg(nome);
  var html = _soloFormazioni
    ? '<div class="scheda-section"><h4 style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">Formazioni svolte <span class="mini-badge" style="background:#1a4a7a;font-size:var(--fs-sm,.8125rem)">SUPERVISOR</span></h4>'
    : '<div class="scheda-section"><h4 style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">Storico HR <span class="mini-badge" style="background:var(--accent);font-size:var(--fs-sm,.8125rem)">RISERVATO</span></h4>';
  // Inizio contratto + anzianità (solo vista HR completa)
  var dataAss = (c && c.data_assunzione) || '';
  if (_soloFormazioni) dataAss = '';
  if (!_soloFormazioni) {
    html += '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px">';
    html += '<span style="font-size:var(--fs-md,.875rem);color:var(--muted)">Inizio contratto:</span>';
    if (_hrMod) {
      html +=
        '<input type="date" id="hr-assunzione" value="' +
        escP(dataAss) +
        '" style="padding:5px 10px;border:1px solid var(--line);border-radius:2px;font-size:var(--fs-md,.875rem);background:var(--paper2);color:var(--ink)">';
      html +=
        '<button class="btn-salva" onclick="salvaDataAssunzione(\'' +
        neS +
        '\')" style="font-size:var(--fs-sm,.8125rem);padding:5px 14px;background:var(--accent2)">Salva</button>';
    } else {
      html += '<b style="font-size:var(--fs-md,.875rem)">' + escP(_dataIt(dataAss) || 'non inserito') + '</b>';
    }
    if (dataAss)
      html +=
        '<span class="mini-badge" style="background:#1a7a6d;font-size:var(--fs-sm,.8125rem)" title="' +
        // il record del collaboratore in questa funzione si chiama 'c':
        // 'collabRec' e' la variabile dell'altra funzione e qui non esiste
        (c && parseInt(c.mesi_congedo_non_pagato) > 0
          ? 'Tolti ' + parseInt(c.mesi_congedo_non_pagato) + ' mesi di congedo non pagato'
          : '') +
        '">Anzianità: ' +
        anzianitaLabel(dataAss, c && c.mesi_congedo_non_pagato, c && c.nome) +
        '</span>';
    html += '</div>';
    // FINE CONTRATTO (data_fine_rapporto): compare solo se c e; altrimenti un piccolo
    // pulsante la apre. Dal giorno dopo non e piu operativo nel Piano; il resto resta.
    var dataFine = (c && c.data_fine_rapporto ? String(c.data_fine_rapporto).substring(0, 10) : '') || '';
    var spiegaFine =
      'Ultimo giorno di lavoro: dal giorno dopo non è più nel calendario, nella bozza, nelle coperture e nei cambi e non ha ore dovute. Diario, scheda, storico, vacanze e CGF restano.';
    html +=
      '<div id="hr-fine-riga" style="display:' +
      (dataFine ? 'flex' : 'none') +
      ';align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px" title="' +
      escP(spiegaFine) +
      '">';
    html += '<span style="font-size:var(--fs-md,.875rem);color:var(--muted)">Fine contratto:</span>';
    if (!_hrMod) html += '<b style="font-size:var(--fs-md,.875rem)">' + escP(_dataIt(dataFine)) + '</b>';
    else
      html +=
        '<input type="date" id="hr-fine" value="' +
        escP(dataFine) +
        '" style="padding:5px 10px;border:1px solid var(--line);border-radius:2px;font-size:var(--fs-md,.875rem);background:var(--paper2);color:var(--ink)">' +
        '<button class="btn-salva" onclick="salvaFineRapporto(\'' +
        neS +
        '\')" style="font-size:var(--fs-sm,.8125rem);padding:5px 14px;background:var(--accent2)">Salva</button>';
    if (dataFine && _hrMod)
      html +=
        '<button class="btn-act" onclick="salvaFineRapporto(\'' +
        neS +
        '\', true)" title="Torna operativo">Togli</button>';
    html += '</div>';
    if (!dataFine && _hrMod)
      html +=
        '<button class="btn-act" style="margin-bottom:10px" title="' +
        escP(spiegaFine) +
        "\" onclick=\"document.getElementById('hr-fine-riga').style.display='flex';this.remove()\">+ Fine contratto</button>";
    // Premio giubileo (ogni N anni di servizio, importi configurabili da admin)
    if (dataAss && typeof giubileiCollaboratore === 'function') {
      var gb = giubileiCollaboratore(c);
      var daConsegnare = gb.maturati.filter(function (g) {
        return !g.registrato;
      });
      if (daConsegnare.length || gb.prossimo) {
        html += '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px">';
        html += '<span style="font-size:var(--fs-md,.875rem);color:var(--muted)">Premio giubileo:</span>';
        daConsegnare.forEach(function (g) {
          html +=
            '<span class="mini-badge" style="background:#8b6914;font-size:var(--fs-sm,.8125rem)">' +
            g.anni +
            ' anni maturato il ' +
            g.dataLabel +
            ' · ' +
            fmtCHF(g.importo) +
            ' CHF</span>' +
            (_hrMod
              ? '<button class="btn-salva" style="font-size:var(--fs-sm,.8125rem);padding:4px 12px" onclick="registraGiubileo(\'' +
                _jsArg(nome) +
                "'," +
                g.anni +
                ',' +
                g.importo +
                ",'" +
                g.data +
                '\')">Registra consegna</button>'
              : '');
        });
        if (!daConsegnare.length && gb.prossimo)
          html +=
            '<span style="font-size:var(--fs-sm,.8125rem);color:var(--muted)">prossimo: ' +
            gb.prossimo.anni +
            ' anni il ' +
            gb.prossimo.dataLabel +
            ' (' +
            fmtCHF(gb.prossimo.importo) +
            ' CHF)</span>';
        html += '</div>';
      }
    }
  }
  // Timeline eventi
  if (!eventi.length) {
    html += _soloFormazioni
      ? '<p style="color:var(--muted);font-size:var(--fs-md,.875rem)">Nessuna formazione registrata per questo collaboratore.</p>'
      : '<p style="color:var(--muted);font-size:var(--fs-md,.875rem)">Nessun evento registrato. Categoria, impiego, premi, livelli e formazioni verranno tracciati qui automaticamente con la data.</p>';
  } else {
    html += '<div class="profilo-entries" style="max-height:240px">';
    eventi.forEach(function (e) {
      var st = _HR_TIPO_STILE[e.tipo] || _HR_TIPO_STILE.nota;
      html +=
        '<div class="scheda-timeline-item"><span style="font-size:var(--fs-sm,.8125rem);color:var(--muted);min-width:78px">' +
        (e.data_evento ? new Date(e.data_evento + 'T12:00:00').toLocaleDateString('it-IT') : '') +
        '</span><span class="mini-badge" style="background:' +
        st.col +
        ';font-size:var(--fs-sm,.8125rem)">' +
        st.label +
        '</span><span style="flex:1">' +
        escP(e.descrizione || '') +
        '</span>' +
        (e.operatore
          ? '<span style="font-size:var(--fs-sm,.8125rem);color:var(--accent2)">' + escP(e.operatore) + '</span>'
          : '') +
        (isAdmin()
          ? '<button class="btn-act del" onclick="eliminaHrEvento(' +
            e.id +
            ",'" +
            neS +
            '\')" style="font-size:var(--fs-sm,.8125rem)">X</button>'
          : '') +
        '</div>';
    });
    html += '</div>';
  }
  // Allegati (schede valutazione/formazione originali) · caricati on-demand, non pesano sull'apertura
  if (typeof puoVedereAllegatiHr === 'function' && puoVedereAllegatiHr()) {
    html +=
      '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:12px">' +
      '<span style="font-size:var(--fs-sm,.8125rem);letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:700">Allegati (schede originali)</span>' +
      '<button class="btn-export" style="font-size:var(--fs-sm,.8125rem);padding:3px 10px" onclick="caricaAllegatiCollab(\'' +
      neS +
      '\')">Mostra</button>' +
      '<button class="btn-export" style="font-size:var(--fs-sm,.8125rem);padding:3px 10px" onclick="document.getElementById(\'hr-allegato-file\').click()">+ Carica file</button>' +
      '<input type="file" id="hr-allegato-file" accept=".pdf,.xlsx,.xls,.jpg,.jpeg,.png" style="display:none" onchange="caricaNuovoAllegatoScheda(this,\'' +
      neS +
      '\')">' +
      '<span style="font-size:var(--fs-sm,.8125rem);color:var(--muted)">PDF, Excel o immagine · max 2 MB</span>' +
      '</div><div id="hr-allegati-list" style="margin-top:6px"></div>';
  }
  html += '</div>';
  return html;
}
async function salvaDataAssunzione(nome) {
  if (typeof puoModificareStoricoHr !== 'function' || !puoModificareStoricoHr()) {
    toast('Non hai il permesso');
    return;
  }
  var val = (document.getElementById('hr-assunzione') || {}).value || '';
  if (!val) {
    toast('Seleziona una data');
    return;
  }
  var c = collaboratoriCache.find(function (x) {
    return x.nome === nome;
  });
  if (!c) return;
  var prima = c.data_assunzione;
  try {
    await secPatch('collaboratori', 'id=eq.' + c.id, { data_assunzione: val });
    c.data_assunzione = val;
    let hrOk = true;
    if (val !== prima)
      hrOk = await _insertHrEvento(
        nome,
        'assunzione',
        'Inizio contratto: ' + new Date(val + 'T12:00:00').toLocaleDateString('it-IT'),
        val,
      );
    logAzione('Inizio contratto', nome + ' · ' + val);
    // la data e salvata; se la riga dello Storico HR e stata rifiutata resta a video quell avviso
    if (hrOk) toast('Inizio contratto salvato');
    apriSchedaCollaboratore(nome);
  } catch (e) {
    toastNonRiuscito('Inizio contratto NON salvato', e);
  }
}
async function salvaFineRapporto(nome, togli) {
  if (typeof puoModificareStoricoHr !== 'function' || !puoModificareStoricoHr()) {
    toast('Non hai il permesso');
    return;
  }
  var val = togli ? null : (document.getElementById('hr-fine') || {}).value || '';
  if (await _salvaFineContratto(nome, val, togli)) apriSchedaCollaboratore(nome);
}
// FINE CONTRATTO (scheda > Storico HR e Gestione collaboratori > Disattiva): ultimo giorno
// di lavoro; dal giorno dopo fuori da calendario, bozza, coperture, cambi e ore dovute,
// prima tutto resta. Ritorna true se salvata. Chi chiama controlla il permesso.
async function _salvaFineContratto(nome, val, togli) {
  var c = collaboratoriCache.find(function (x) {
    return x.nome === nome;
  });
  if (!c) return false;
  if (!togli && !val) {
    toast("Scegli l'ultimo giorno di lavoro");
    return false;
  }
  if (val && c.data_assunzione && val < String(c.data_assunzione).substring(0, 10)) {
    toastErrore("La fine del contratto è prima dell'inizio del contratto");
    return false;
  }
  // turni gia scritti nel piano dopo la fine: si dicono (non si cancellano da soli)
  var dopo = [];
  if (val) {
    try {
      dopo =
        (await secGet(
          'piano?collaboratore=eq.' + encodeURIComponent(nome) + '&data=gt.' + val + '&order=data.asc&limit=400',
        )) || [];
    } catch (e) {}
    dopo = dopo.filter(function (r) {
      return typeof _pianoTurnoInfo === 'function' ? !!_pianoTurnoInfo(r.codice) : true;
    });
  }
  var msg = togli
    ? 'Tolgo la fine del contratto di ' + nome + '? Torna operativo nel Piano.'
    : 'Fine contratto di ' +
      nome +
      ': ultimo giorno ' +
      val.split('-').reverse().join('.') +
      '.\n\nDal giorno dopo non è più nel calendario, nella bozza, nelle coperture e nei cambi e non ha ore dovute. Diario, scheda, storico, vacanze e CGF restano.' +
      (dopo.length
        ? '\n\nATTENZIONE: ha ancora ' +
          dopo.length +
          ' turni nel piano dopo quella data (dal ' +
          String(dopo[0].data).substring(0, 10).split('-').reverse().join('.') +
          '): restano scritti finché non li sposti o li cancelli; nel calendario sono a righe grigie.'
        : '');
  if (!(await chiediConferma(msg, { titolo: togli ? 'Torna operativo' : 'Fine contratto' }))) return false;
  try {
    await secPatch('collaboratori', 'id=eq.' + c.id, { data_fine_rapporto: val });
    c.data_fine_rapporto = val;
    const hrOk = await _insertHrEvento(
      nome,
      togli ? 'altro' : 'cessazione',
      togli
        ? 'Fine contratto tolta: torna operativo'
        : 'Fine contratto: ultimo giorno ' + new Date(val + 'T12:00:00').toLocaleDateString('it-IT'),
      val || oggiLocale(),
    );
    logAzione(togli ? 'Fine contratto tolta' : 'Fine contratto', nome + (val ? ' · ultimo giorno ' + val : ''));
    if (hrOk) toast(togli ? nome + ' torna operativo' : 'Fine contratto salvata');
    return true;
  } catch (e) {
    toastErrore('Fine contratto non salvata: ' + ((e && e.message) || e));
    return false;
  }
}
async function eliminaHrEvento(id, nome) {
  if (!isAdmin()) return;
  if (!(await chiediConferma('Eliminare questo evento dallo storico HR per sempre? Non va nel Cestino.'))) return;
  try {
    await secDel('hr_eventi', 'id=eq.' + id);
    hrEventiCache = hrEventiCache.filter(function (e) {
      return e.id !== id;
    });
    logAzione('Evento HR eliminato', nome + ' ID ' + id);
    apriSchedaCollaboratore(nome);
  } catch (e) {
    toastNonRiuscito('Evento dello Storico HR NON eliminato', e);
  }
}

// Anteprima completa di una voce della cronologia (registrazione o modulo)
function apriVoceTimeline(source, id) {
  var b = document.getElementById('pwd-modal-content');
  if (!b) return;
  var html = '';
  var riga = function (label, val) {
    if (!val) return '';
    return (
      '<div style="margin-bottom:8px"><div style="font-size:var(--fs-sm,.8125rem);letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:700">' +
      label +
      '</div><div style="font-size:var(--fs-md,.875rem);line-height:1.45">' +
      esc(String(val)) +
      '</div></div>'
    );
  };
  if (source === 'reg') {
    var e = datiCache.find(function (x) {
      return x.id === id;
    });
    if (!e) return;
    var d = new Date(e.data);
    html =
      '<h3 style="margin-bottom:4px">' +
      escP(e.tipo) +
      ' · ' +
      escP(e.nome) +
      '</h3><p style="color:var(--muted);font-size:var(--fs-sm,.8125rem);margin-bottom:12px">' +
      d.toLocaleDateString('it-IT') +
      ' ' +
      d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) +
      (e.reparto ? ' · ' + escP(e.reparto) : '') +
      (e.operatore ? ' · inserito da ' + escP(e.operatore) : '') +
      '</p>';
    const _impSeg = importoConSegno(e);
    if (_impSeg)
      html +=
        '<p style="margin-bottom:10px"><span class="mini-badge" style="background:' +
        (_impSeg.colore || 'var(--accent)') +
        ';font-size:var(--fs-sm,.8125rem)">' +
        _impSeg.txt +
        ' ' +
        (e.valuta || 'CHF') +
        '</span></p>';
    html += riga('Testo completo', e.testo);
  } else {
    var m = moduliCache.find(function (x) {
      return x.id === id;
    });
    if (!m) return;
    var label = { allineamento: 'Allineamento', apprezzamento: 'Apprezzamento', rdi: 'RDI' }[m.tipo] || m.tipo;
    var mc = _moduloCampi(m);
    var rawD = m.data_modulo || m.created_at || '';
    var dObj = rawD ? new Date(String(rawD).length <= 10 ? rawD + 'T12:00:00' : rawD) : null;
    var dm = dObj && !isNaN(dObj) ? dObj.toLocaleDateString('it-IT') : '';
    html =
      '<h3 style="margin-bottom:4px">Modulo ' +
      escP(label) +
      ' · ' +
      escP(m.collaboratore) +
      '</h3><p style="color:var(--muted);font-size:var(--fs-sm,.8125rem);margin-bottom:12px">' +
      dm +
      (m.resp_settore ? ' · Resp. settore: ' + escP(m.resp_settore) : '') +
      (m.operatore ? ' · inserito da ' + escP(m.operatore) : '') +
      (mc.livello ? ' · Livello ' + escP(mc.livello) : '') +
      '</p>';
    html += riga('Non conformità', mc.non_conformita);
    html += riga('Descrizione', mc.descrizione);
    html += riga('Obiettivo', mc.obiettivo);
    html += riga('Scadenza', mc.scadenza);
    html += riga('Osservazioni', mc.osservazioni);
  }
  html += '<div class="pwd-modal-btns" style="margin-top:14px">';
  if (source === 'mod')
    html += '<button class="btn-modal-ok" onclick="apriPdfModuloDaScheda(' + id + ')">Apri PDF modulo</button>';
  html +=
    '<button class="btn-modal-ok" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">Chiudi</button></div>';
  b.innerHTML = html;
  document.getElementById('pwd-modal').classList.remove('hidden');
}

// Dall'anteprima di un modulo nella scheda: genera e mostra il PDF ufficiale del modulo
function apriPdfModuloDaScheda(id) {
  document.getElementById('pwd-modal').classList.add('hidden');
  document.getElementById('profilo-modal').classList.add('hidden');
  _destroySchedaCharts();
  // ristampaModuloPDF attende che il modulo (firme comprese) sia caricato
  if (typeof ristampaModuloPDF === 'function') return ristampaModuloPDF(id);
}

// Pagine della scheda: mostra quella scelta e la ricorda per la prossima apertura
function schedaMostraTab(id) {
  var box = document.getElementById('profilo-content');
  if (!box || !box.querySelector('.scheda-pannello[data-pannello="' + id + '"]')) return;
  window._schedaTab = id;
  box.querySelectorAll('.scheda-tab').forEach(function (b) {
    var on = b.getAttribute('data-tab') === id;
    b.classList.toggle('attiva', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  box.querySelectorAll('.scheda-pannello').forEach(function (p) {
    p.hidden = p.getAttribute('data-pannello') !== id;
  });
  // i grafici disegnati mentre la pagina era nascosta hanno misura zero
  Object.values(_schedaCharts).forEach(function (c) {
    try {
      c.resize();
    } catch (e) {}
  });
  var tabs = box.querySelector('.scheda-tabs');
  if (tabs && box.scrollTop > tabs.offsetTop) box.scrollTop = tabs.offsetTop;
}

function _schedaFilterTimeline(nome) {
  var dalEl = document.getElementById('scheda-tl-dal'),
    alEl = document.getElementById('scheda-tl-al');
  var dal = dalEl ? dalEl.value : '',
    al = alEl ? alEl.value : '';
  var src = _schedaSorgenti(nome);
  var tl = document.getElementById('scheda-timeline');
  if (tl) tl.innerHTML = _renderSchedaTimeline(nome, src.entries, src.moduli, dal, al);
}

function schedaResetTlFilter(nome) {
  window._schedaTlTipo = null;
  var chip = document.getElementById('scheda-tl-tipo-chip');
  if (chip) chip.innerHTML = '';
  ['scheda-tl-dal', 'scheda-tl-al'].forEach(function (id) {
    var el = document.getElementById(id);
    if (el) {
      el.value = '';
      if (el._flatpickr) el._flatpickr.clear();
    }
  });
  _schedaFilterTimeline(nome);
}

function _renderSchedaTrendChart(nome, entries) {
  var tipoErr = nomeCorrente('Errore');
  // stessa sorgente della scheda a video (tutti i settori con lo Storico HR)
  var moduli = _schedaSorgenti(nome).moduli;
  var now = new Date();
  var labels = [],
    errData = [],
    apprData = [],
    allinData = [],
    rdiData = [];
  for (var i = 5; i >= 0; i--) {
    var d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    labels.push(MESI[d.getMonth()] + ' ' + d.getFullYear());
    var mErr = 0,
      mAppr = 0,
      mAllin = 0,
      mRdi = 0;
    entries.forEach(function (e) {
      var ed = new Date(e.data);
      if (ed.getMonth() === d.getMonth() && ed.getFullYear() === d.getFullYear()) {
        if (e.tipo === tipoErr) mErr++;
      }
    });
    moduli.forEach(function (m) {
      var md = new Date(m.created_at);
      if (md.getMonth() === d.getMonth() && md.getFullYear() === d.getFullYear()) {
        if (m.tipo === 'apprezzamento') mAppr++;
        else if (m.tipo === 'allineamento') mAllin++;
        else if (m.tipo === 'rdi') mRdi++;
      }
    });
    errData.push(mErr);
    apprData.push(mAppr);
    allinData.push(mAllin);
    rdiData.push(mRdi);
  }
  // Trend direction
  var trendImproving = errData.length >= 2 && errData[errData.length - 1] <= errData[errData.length - 2];
  var el = document.getElementById('scheda-chart-trend');
  if (!el) return;
  if (_schedaCharts.trend) _schedaCharts.trend.destroy();
  _schedaCharts.trend = new Chart(el, {
    type: 'line',
    data: {
      labels: labels,
      datasets: [
        {
          label: 'Errori',
          data: errData,
          borderColor: '#c0392b',
          backgroundColor: 'rgba(192,57,43,0.1)',
          fill: true,
          tension: 0.3,
          pointRadius: 4,
          pointBackgroundColor: '#c0392b',
        },
        {
          label: 'Allineamenti',
          data: allinData,
          borderColor: '#1a4a7a',
          backgroundColor: 'rgba(26,74,122,0.1)',
          fill: false,
          tension: 0.3,
          pointRadius: 4,
          pointBackgroundColor: '#1a4a7a',
          borderDash: [5, 3],
        },
        {
          label: 'RDI',
          data: rdiData,
          borderColor: '#7b2d8b',
          backgroundColor: 'rgba(123,45,139,0.1)',
          fill: false,
          tension: 0.3,
          pointRadius: 4,
          pointBackgroundColor: '#7b2d8b',
          borderDash: [2, 2],
        },
        {
          label: 'Apprezzamenti',
          data: apprData,
          borderColor: '#b8860b',
          backgroundColor: 'rgba(184,134,11,0.1)',
          fill: true,
          tension: 0.3,
          pointRadius: 4,
          pointBackgroundColor: '#b8860b',
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      plugins: { legend: { position: 'top', labels: { font: { size: 12 } } } },
      scales: {
        y: { beginAtZero: true, ticks: { stepSize: 1, font: { size: 12 } } },
        x: { ticks: { font: { size: 12 } } },
      },
    },
  });
}

async function salvaSchedaNascita(nome) {
  if (typeof puoModificareStoricoHr !== 'function' || !puoModificareStoricoHr()) {
    toast('Non hai il permesso di modificare i dati HR');
    return;
  }
  var inp = document.getElementById('scheda-nascita');
  if (!inp) return;
  var val = _parseDataNascita(inp.value) || inp.dataset.isoValue || '';
  if (inp.value.trim() && !val) {
    toast('Formato data non valido');
    return;
  }
  var coll = collaboratoriCache.find(function (c) {
    return c.nome === nome;
  });
  // non in memoria (es. collaboratore disattivato, scheda aperta dalle
  // Statistiche): si cerca nell anagrafica. Prima qui si creava un NUOVO
  // collaboratore attivo con lo stesso nome, cioe un doppione.
  if (!coll) {
    try {
      coll = ((await secGet('collaboratori?nome=eq.' + encodeURIComponent(nome) + '&limit=1')) || [])[0] || null;
    } catch (e) {
      coll = null;
    }
  }
  if (!coll) {
    toast(nome + " non è nell'anagrafica: aggiungilo da Gestione collaboratori");
    return;
  }
  // La data di nascita e' un dato personale: modificarla o cancellarla
  // richiede una conferma esplicita, cosi' non si perde per un clic
  var _vecchia = coll.data_nascita || '';
  if (_vecchia && !val) {
    if (
      !(await chiediConferma(
        'ELIMINA\n\nCancellare la data di nascita di ' + nome + ' (' + dataNascitaLabel(_vecchia) + ')?',
      ))
    ) {
      apriSchedaCollaboratore(nome);
      return;
    }
  } else if (_vecchia && val && _vecchia !== val) {
    if (
      !(await chiediConferma(
        'MODIFICA\n\nCambiare la data di nascita di ' +
          nome +
          '?\n\nDa ' +
          dataNascitaLabel(_vecchia) +
          ' a ' +
          dataNascitaLabel(val),
      ))
    ) {
      apriSchedaCollaboratore(nome);
      return;
    }
  }
  try {
    await secPatch('collaboratori', 'id=eq.' + coll.id, {
      data_nascita: val || null,
    });
    coll.data_nascita = val || null;
    logAzione('Data nascita collaboratore', nome + ' → ' + (val || 'rimossa'));
    toast(val ? 'Data nascita salvata' : 'Data nascita eliminata');
  } catch (e) {
    toastNonRiuscito('Data di nascita NON salvata', e);
  }
}

async function stampaSchedaPDF(nome) {
  if (!(await assicuraLibreria('jspdf'))) return;
  if (!window.jspdf) {
    toast('Libreria PDF non caricata');
    return;
  }
  // stessa sorgente della scheda a video (tutti i settori con lo Storico HR)
  var _src = _schedaSorgenti(nome);
  var entries = _src.entries;
  var moduli = _src.moduli;
  var tipoErr = nomeCorrente('Errore'),
    tipoMal = nomeCorrente('Malattia'),
    tipoAmm = nomeCorrente('Ammonimento Verbale');
  var totErr = entries.filter(function (e) {
    return e.tipo === tipoErr;
  }).length;
  var totMal = _malattieLabel(_malattieDi(entries, tipoMal));
  var totAmm = entries.filter(function (e) {
    return e.tipo === tipoAmm;
  }).length;
  var allin = moduli.filter(function (m) {
    return m.tipo === 'allineamento';
  }).length;
  var apprMod = moduli.filter(function (m) {
    return m.tipo === 'apprezzamento';
  }).length;
  var rdi = moduli.filter(function (m) {
    return m.tipo === 'rdi';
  }).length;

  // Optional date range filter
  var dal = document.getElementById('scheda-tl-dal') ? document.getElementById('scheda-tl-dal').value : '';
  var al = document.getElementById('scheda-tl-al') ? document.getElementById('scheda-tl-al').value : '';

  var jsPDF = window.jspdf.jsPDF;
  var doc = new jsPDF('portrait', 'mm', 'a4');
  var pw = doc.internal.pageSize.getWidth();
  var y = 14;
  if (identitaLogoPdf(doc, pw / 2, y, 40, 22.5, true)) y += 27;
  doc.setFontSize(15);
  doc.setFont('helvetica', 'bold');
  doc.text('Scheda Collaboratore · ' + nome, pw / 2, y + 4, { align: 'center' });
  y += 10;
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100);
  // riga anagrafica: impiego, categoria, data di nascita, reparto
  var cRec = collaboratoriCache.find(function (c) {
    return c.nome === nome;
  });
  var anag = [];
  if (cRec && cRec.impiego) anag.push(cRec.impiego === 'fisso' ? 'Fisso' : 'Jolly');
  if (cRec && cRec.categoria && typeof puoVedereCategorie === 'function' && puoVedereCategorie())
    anag.push('Categoria ' + cRec.categoria + 'ª');
  // stessi permessi della scheda a video (v348)
  var _pdfHr = typeof puoVedereStoricoHr === 'function' && puoVedereStoricoHr();
  if (cRec && cRec.data_nascita)
    anag.push(
      _pdfHr && String(cRec.data_nascita).substring(0, 4) > '1900'
        ? 'Data di nascita: ' + compleannoLabel(cRec.data_nascita)
        : 'Compleanno ' + String(cRec.data_nascita).substring(8, 10) + '.' + String(cRec.data_nascita).substring(5, 7),
    );
  anag.push('Reparto ' + currentReparto.charAt(0).toUpperCase() + currentReparto.slice(1));
  anag.push('Generata il ' + new Date().toLocaleDateString('it-IT'));
  if (dal || al) anag.push('Periodo: ' + (dal || 'inizio') + ' · ' + (al || 'oggi'));
  doc.text(anag.join('  ·  '), pw / 2, y, { align: 'center' });
  doc.setTextColor(0);
  y += 6;

  // KPI table: malattie e dati disciplinari solo con lo Storico HR (niente totale delle differenze di cassa)
  var _kpiTesta = ['Registrazioni', 'Errori'];
  var _kpiRiga = [entries.length, totErr];
  if (_pdfHr) {
    _kpiTesta.push('Malattie (giorni)', 'Amm. Verbali', 'Allineamenti');
    _kpiRiga.push(totMal, totAmm, allin);
  }
  _kpiTesta.push('Apprezzamenti');
  _kpiRiga.push(apprMod);
  if (_pdfHr) {
    _kpiTesta.push('RDI');
    _kpiRiga.push(rdi);
  }
  doc.autoTable({
    theme: 'grid',
    startY: y,
    head: [_kpiTesta],
    body: [_kpiRiga],
    headStyles: { fillColor: [26, 74, 122], fontSize: 7 },
    bodyStyles: { fontSize: 8, halign: 'center' },
    margin: { left: 14, right: 14 },
  });

  // Multidisciplinarità: livello, punti, coperture/rifiuti, competenze certificate
  if (typeof livelloDiCollaboratore === 'function' && cRec) {
    var lvPdf = typeof livelloEtichettaTesto === 'function' ? livelloEtichettaTesto(cRec) : '-';
    var ptsPdf = puntiTotali(nome);
    var copPdf = conteggioAzione(nome, 'copertura');
    var rifPdf = conteggioAzione(nome, 'disponibilita_negata');
    var compsPdf = getCompetenzeReparto()
      .filter(function (k) {
        return (cRec.competenze || {})[k.key] === true;
      })
      .map(function (k) {
        return k.label;
      });
    // incentivi spenti: solo livello e competenze (niente punti e contatori)
    var incPdf = typeof incentiviVisibili !== 'function' || incentiviVisibili();
    doc.autoTable({
      theme: 'grid',
      startY: doc.lastAutoTable.finalY + 4,
      head: [
        incPdf
          ? [
              'Livello multidisciplinare',
              'Punti ' + new Date().getFullYear(),
              'Coperture',
              'Rifiuti disp.',
              'Competenze certificate',
            ]
          : ['Livello multidisciplinare', 'Competenze certificate'],
      ],
      body: [
        incPdf
          ? [lvPdf, ptsPdf, copPdf, rifPdf, compsPdf.length ? compsPdf.join(', ') : '-']
          : [lvPdf, compsPdf.length ? compsPdf.join(', ') : '-'],
      ],
      headStyles: { fillColor: [139, 105, 20], fontSize: 7 },
      bodyStyles: { fontSize: 8, halign: 'center' },
      margin: { left: 14, right: 14 },
    });
  }

  // Valutazione più recente: media + aree (solo chi vede le valutazioni)
  if (
    typeof getValutazioniCollab === 'function' &&
    typeof puoVedereValutazioni === 'function' &&
    puoVedereValutazioni()
  ) {
    var valsPdf = getValutazioniCollab(nome);
    if (valsPdf.length) {
      var vP = valsPdf[0];
      var areeP = typeof _areeNormalizza === 'function' ? _areeNormalizza(vP.aree) : vP.aree || {};
      var mediaP = _mediaValutazione(areeP);
      doc.autoTable({
        theme: 'grid',
        startY: doc.lastAutoTable.finalY + 4,
        head: [
          [
            {
              content:
                'Valutazione ' +
                vP.anno +
                ' · media ' +
                mediaP +
                '% (' +
                _giudizioScala(mediaP) +
                ')' +
                (vP.valutatore ? ' · valutatore: ' + vP.valutatore : ''),
              colSpan: 4,
            },
          ],
        ],
        body: (function () {
          var righe = [];
          for (var i = 0; i < AREE_VALUTAZIONE.length; i += 2) {
            var a1 = AREE_VALUTAZIONE[i],
              a2 = AREE_VALUTAZIONE[i + 1];
            righe.push([
              a1.label,
              areeP[a1.key] != null ? areeP[a1.key] + '%' : '-',
              a2 ? a2.label : '',
              a2 && areeP[a2.key] != null ? areeP[a2.key] + '%' : a2 ? '-' : '',
            ]);
          }
          return righe;
        })(),
        headStyles: { fillColor: [44, 110, 73], fontSize: 8 },
        bodyStyles: { fontSize: 7.5 },
        columnStyles: {
          1: { halign: 'center', fontStyle: 'bold', cellWidth: 16 },
          3: { halign: 'center', fontStyle: 'bold', cellWidth: 16 },
        },
        margin: { left: 14, right: 14 },
      });
    }
  }

  // Timeline table
  var items = [];
  var filteredEntries = entries;
  var filteredModuli = moduli;
  if (dal) {
    filteredEntries = filteredEntries.filter(function (e) {
      return e.data >= dal;
    });
    filteredModuli = filteredModuli.filter(function (m) {
      return (m.created_at || m.data_modulo) >= dal;
    });
  }
  if (al) {
    filteredEntries = filteredEntries.filter(function (e) {
      return e.data <= al + 'T23:59:59';
    });
    filteredModuli = filteredModuli.filter(function (m) {
      return (m.created_at || m.data_modulo) <= al + 'T23:59:59';
    });
  }
  // 23/10/2026: descrizioni intere (la tabella va a capo; oltre 600 caratteri si taglia a fine
  // parola con "…", prima a 110 caratteri a meta parola), moduli con il loro contenuto e non
  // solo il responsabile, ordine per data vera (la data italiana senza zeri non si ordinava)
  var _taglia = function (t, max) {
    t = String(t || '')
      .replace(/\s+/g, ' ')
      .trim();
    if (t.length <= max) return t;
    var c = t.slice(0, max);
    var sp = c.lastIndexOf(' ');
    return (sp > max * 0.6 ? c.slice(0, sp) : c) + '…';
  };
  var _chiaveData = function (v) {
    var d = new Date(v);
    return isNaN(d) ? String(v || '') : d.toISOString();
  };
  filteredEntries.forEach(function (e) {
    var txt = e.testo || '';
    var _iSeg = importoConSegno(e);
    if (_iSeg) txt += ' (' + _iSeg.txt + ' ' + (e.valuta || 'CHF') + ')';
    items.push({
      k: _chiaveData(e.data),
      r: [new Date(e.data).toLocaleDateString('it-IT'), e.tipo, _taglia(txt, 600), e.operatore || ''],
    });
  });
  filteredModuli.forEach(function (m) {
    var label = typeof moduloTipoEtichetta === 'function' ? moduloTipoEtichetta(m.tipo) : m.tipo;
    var c = _moduloCampi(m);
    var desc = [
      c.non_conformita || c.descrizione,
      c.obiettivo ? 'Obiettivo: ' + c.obiettivo : '',
      m.tipo === 'rdi' && c.livello ? 'Livello ' + c.livello : '',
      m.resp_settore ? 'Resp. ' + m.resp_settore : '',
    ]
      .filter(Boolean)
      .join(' · ');
    items.push({
      k: _chiaveData(m.created_at || m.data_modulo),
      r: [
        new Date(m.created_at || m.data_modulo).toLocaleDateString('it-IT'),
        '[Modulo] ' + label,
        _taglia(desc, 600),
        m.operatore || '',
      ],
    });
  });
  items = items
    .sort(function (a, b) {
      return b.k.localeCompare(a.k);
    })
    .map(function (x) {
      return x.r;
    });

  if (items.length) {
    doc.autoTable({
      theme: 'grid',
      startY: doc.lastAutoTable.finalY + 6,
      head: [['Data', 'Tipo', 'Descrizione', 'Operatore']],
      body: items,
      theme: 'striped',
      headStyles: { fillColor: [26, 74, 122], fontSize: 7 },
      bodyStyles: { fontSize: 7 },
      columnStyles: { 2: { cellWidth: 80 } },
      margin: { left: 14, right: 14 },
    });
  }
  doc.setFontSize(6.5);
  doc.setTextColor(150);
  doc.text(identita().azienda + ' · Scheda collaboratore · Riservato', 14, doc.internal.pageSize.getHeight() - 8);

  mostraPdfPreview(
    doc,
    'scheda_' + nome.replace(/\s+/g, '_') + '_' + new Date().toLocaleDateString('it-IT').replace(/\//g, '-') + '.pdf',
    'Scheda ' + nome,
  );
}

// CONFRONTO COLLABORATORI
function apriConfrontoScheda(nomeIniziale) {
  var nomi = getNomiLista();
  var mc = document.getElementById('pwd-modal-content');
  // "selected" solo nella prima casella (23/10/2026): prima tutte e tre proponevano la persona
  // aperta e "Confronta" usciva "De Lima vs De Lima vs De Lima"
  var opzioni = function (scelto) {
    return nomi
      .map(function (n) {
        return '<option value="' + escP(n) + '"' + (n === scelto ? ' selected' : '') + '>' + escP(n) + '</option>';
      })
      .join('');
  };
  var optHtml = opzioni('');
  var h =
    '<h3>Confronta collaboratori</h3><p style="color:var(--muted);margin-bottom:14px">Seleziona 2-3 collaboratori da confrontare</p>';
  h +=
    '<div class="modulo-field"><label>Collaboratore 1</label><select id="conf-c1" style="padding:10px">' +
    opzioni(nomeIniziale) +
    '</select></div>';
  h +=
    '<div class="modulo-field"><label>Collaboratore 2</label><select id="conf-c2" style="padding:10px"><option value="">&middot; Seleziona &middot;</option>' +
    optHtml +
    '</select></div>';
  h +=
    '<div class="modulo-field"><label>Collaboratore 3 (opzionale)</label><select id="conf-c3" style="padding:10px"><option value="">&middot; Nessuno &middot;</option>' +
    optHtml +
    '</select></div>';
  h +=
    '<div class="pwd-modal-btns" style="margin-top:14px"><button class="btn-modal-cancel" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">Annulla</button><button class="btn-modal-ok" onclick="eseguiConfronto()">Confronta</button></div>';
  mc.innerHTML = h;
  document.getElementById('pwd-modal').classList.remove('hidden');
}

function eseguiConfronto() {
  var c1 = (document.getElementById('conf-c1') || {}).value || '';
  var c2 = (document.getElementById('conf-c2') || {}).value || '';
  var c3 = (document.getElementById('conf-c3') || {}).value || '';
  if (!c1 || !c2) {
    toastErrore('Seleziona almeno 2 collaboratori');
    return;
  }
  var selezione = [c1, c2];
  if (c3) selezione.push(c3);
  if (new Set(selezione).size !== selezione.length) {
    toastErrore('Hai scelto due volte lo stesso collaboratore: scegline uno diverso per ogni casella');
    return;
  }
  document.getElementById('pwd-modal').classList.add('hidden');
  _mostraConfronto(selezione);
}

function _mostraConfronto(nomi) {
  _destroySchedaCharts();
  var allData = getDatiReparto();
  var tipoErr = nomeCorrente('Errore');
  var now = new Date();
  var labels = [];
  var datasets = [];
  var colors = ['#c0392b', '#1a4a7a', '#b8860b'];
  for (var i = 5; i >= 0; i--) {
    var d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    labels.push(MESI[d.getMonth()] + ' ' + d.getFullYear());
  }
  nomi.forEach(function (nome, idx) {
    var entries = allData.filter(function (e) {
      return e.nome === nome;
    });
    var data = [];
    for (var i = 5; i >= 0; i--) {
      var d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      data.push(
        entries.filter(function (e) {
          var ed = new Date(e.data);
          return e.tipo === tipoErr && ed.getMonth() === d.getMonth() && ed.getFullYear() === d.getFullYear();
        }).length,
      );
    }
    datasets.push({
      label: nome,
      data: data,
      borderColor: colors[idx],
      backgroundColor: 'transparent',
      tension: 0.3,
      pointRadius: 4,
      pointBackgroundColor: colors[idx],
    });
  });

  // Build KPI comparison table
  var tipoMal = nomeCorrente('Malattia'),
    tipoAmm = nomeCorrente('Ammonimento Verbale');
  // malattie e dati disciplinari: solo chi vede lo Storico HR (come nella scheda)
  var _cfHr = typeof puoVedereStoricoHr === 'function' && puoVedereStoricoHr();
  var tableRows = nomi
    .map(function (nome) {
      var entries = allData.filter(function (e) {
        return e.nome === nome;
      });
      var moduli = getModuliReparto().filter(function (m) {
        return m.collaboratore && m.collaboratore.toLowerCase() === nome.toLowerCase();
      });
      return (
        '<tr><td><strong>' +
        escP(nome) +
        '</strong></td><td class="num">' +
        entries.length +
        '</td><td class="num">' +
        entries.filter(function (e) {
          return e.tipo === tipoErr;
        }).length +
        (_cfHr
          ? '</td><td class="num">' +
            _malattieLabel(_malattieDi(entries, tipoMal)) +
            '</td><td class="num">' +
            entries.filter(function (e) {
              return e.tipo === tipoAmm;
            }).length +
            '</td><td class="num">' +
            moduli.filter(function (m) {
              return m.tipo === 'allineamento';
            }).length
          : '') +
        '</td><td class="num">' +
        moduli.filter(function (m) {
          return m.tipo === 'apprezzamento';
        }).length +
        '</td></tr>'
      );
    })
    .join('');

  var html =
    '<div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:16px"><div><h3>Confronto collaboratori</h3><p style="color:var(--muted);font-size:var(--fs-sm,.8125rem)">' +
    nomi.join(' vs ') +
    '</p></div>';
  html +=
    '<button class="btn-modal-cancel" onclick="document.getElementById(\'profilo-modal\').classList.add(\'hidden\');_destroySchedaCharts()" style="padding:6px 12px;font-size:var(--fs-sm,.8125rem)">Chiudi</button></div>';
  html +=
    '<table class="collab-table" style="margin-bottom:16px"><thead><tr><th>Collaboratore</th><th class="num">Tot</th><th class="num">Errori</th>' +
    (_cfHr
      ? '<th class="num">Malattie (giorni)</th><th class="num">Amm. Verb.</th><th class="num">Allineam.</th>'
      : '') +
    '<th class="num">Appr.</th></tr></thead><tbody>' +
    tableRows +
    '</tbody></table>';
  html +=
    '<h4 style="font-family:Playfair Display,serif;color:var(--ink);margin-bottom:8px">Errori/mese (ultimi 6 mesi)</h4>';
  html += '<div class="scheda-chart-wrap"><canvas id="scheda-chart-confronto"></canvas></div>';

  var box = document.getElementById('profilo-content');
  box.className = 'profilo-box scheda-wide';
  box.innerHTML = html;
  document.getElementById('profilo-modal').classList.remove('hidden');
  setTimeout(function () {
    var el = document.getElementById('scheda-chart-confronto');
    if (!el) return;
    if (_schedaCharts.confronto) _schedaCharts.confronto.destroy();
    _schedaCharts.confronto = new Chart(el, {
      type: 'line',
      data: { labels: labels, datasets: datasets },
      options: {
        responsive: true,
        maintainAspectRatio: true,
        animation: { duration: 400 },
        plugins: {
          legend: { position: 'top', labels: { font: { size: 12 } } },
        },
        scales: {
          y: { beginAtZero: true, ticks: { stepSize: 1 } },
          x: { ticks: { font: { size: 12 } } },
        },
      },
    });
  }, 100);
}

// BIRTHDAY ALERTS BANNER
function checkCompleanniBanner() {
  var banner = document.getElementById('compleanni-banner');
  if (!banner) return;
  var compleanni = [];
  collaboratoriCache.forEach(function (c) {
    // stesso criterio del riquadro in home: settore dall'anagrafica e solo un
    // 'attivo' esplicitamente falso esclude. Prima la fascia mostrava tutti i
    // settori e includeva i disattivati, quindi i due elenchi non coincidevano.
    if (c.attivo === false || !c.data_nascita) return;
    var repC = c.reparto_dip || 'slots';
    if (repC !== currentReparto && repC !== 'entrambi') return;
    if (_isCompleannoOggi(c.data_nascita)) compleanni.push(c.nome);
  });
  // una riga sola: icona, nomi e la X per chiuderla (resta chiusa per oggi, su questo dispositivo).
  // Prima "Buon compleanno a:", i nomi e il "!" finale erano sparsi su tutta la larghezza.
  var chiave = 'compleanni_chiuso_' + oggiLocale() + '_' + currentReparto;
  var chiuso = false;
  try {
    chiuso = localStorage.getItem(chiave) === compleanni.join('|');
  } catch (e) {}
  if (compleanni.length && !chiuso) {
    banner.innerHTML =
      '<i class="icx icx-torta" aria-hidden="true"></i><span class="compleanni-testo">Buon compleanno a <strong>' +
      compleanni
        .map(function (n) {
          return escP(n);
        })
        .join(', ') +
      '</strong>!</span><button type="button" class="compleanni-chiudi" aria-label="Chiudi l\'avviso dei compleanni per oggi" title="Chiudi per oggi"><i class="icx icx-chiudi"></i></button>';
    banner.querySelector('.compleanni-chiudi').onclick = function () {
      try {
        localStorage.setItem(chiave, compleanni.join('|'));
      } catch (e) {}
      banner.classList.add('hidden');
      banner.style.display = 'none';
    };
    banner.setAttribute('role', 'status');
    banner.classList.remove('hidden');
    banner.style.display = 'flex';
  } else {
    banner.classList.add('hidden');
    banner.style.display = 'none';
  }
}

// NOTIFICHE BROWSER + WEB PUSH
function urlBase64ToUint8Array(b) {
  var p = '='.repeat((4 - (b.length % 4)) % 4);
  var b64 = (b + p).replace(/-/g, '+').replace(/_/g, '/');
  var raw = atob(b64);
  var arr = new Uint8Array(raw.length);
  for (var i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
  return arr;
}
async function registraPushSubscription() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission();
    return;
  }
  var perm = await Notification.requestPermission();
  if (perm !== 'granted') return;
  try {
    var reg = await navigator.serviceWorker.ready;
    var sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
      });
    }
    var j = sub.toJSON();
    var op = getOperatore();
    if (!op || !j.endpoint || !j.keys) return;
    await fetch(SB_URL + '/functions/v1/send-push', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + SB_KEY,
        'x-push-secret': PUSH_SECRET,
      },
      body: JSON.stringify({
        action: 'register',
        operatore: op,
        reparto_dip: currentReparto,
        endpoint: j.endpoint,
        p256dh: j.keys.p256dh,
        auth: j.keys.auth,
      }),
    });
  } catch (e) {
    console.error('Push reg:', e);
  }
}
function inviaPush(destinatari, titolo, corpo, tipo, crossReparto) {
  var op = getOperatore();
  if (!op) return;
  var body = {
    destinatari: Array.isArray(destinatari) ? destinatari : [destinatari],
    titolo: titolo,
    corpo: (corpo || '').substring(0, 200),
    mittente: op,
    tipo: tipo || 'general',
  };
  if (!crossReparto) body.reparto_dip = currentReparto;
  fetch(SB_URL + '/functions/v1/send-push', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + SB_KEY,
      'x-push-secret': PUSH_SECRET,
    },
    body: JSON.stringify(body),
  }).catch(function () {});
}
function checkBudgetPushAfterInsert(nomeCliente) {
  var budget = getBudgetReparto().find(function (b) {
    return b.nome.toLowerCase() === nomeCliente.toLowerCase();
  });
  if (!budget || !budget.budget_chf) return;
  var now = new Date(),
    meseStart = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-01';
  var spent = getMaisonRepartoExpanded()
    .filter(function (r) {
      return r.nome.toLowerCase() === nomeCliente.toLowerCase() && r.data_giornata >= meseStart;
    })
    .reduce(function (s, r) {
      return s + parseFloat(r.costo || 0);
    }, 0);
  if (spent >= budget.budget_chf)
    inviaPush(
      ['tutti'],
      'Budget superato: ' + nomeCliente,
      nomeCliente + ' ' + spent.toFixed(0) + '/' + budget.budget_chf.toFixed(0) + ' CHF',
      'budget',
    );
}
function inviaNotifica(titolo, corpo, onClick) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  try {
    const n = new Notification(titolo, {
      body: corpo,
      icon: 'icon-192.png',
      badge: 'icon-192.png',
    });
    if (onClick)
      n.onclick = function () {
        window.focus();
        onClick();
        n.close();
      };
  } catch (e) {}
}
async function pollNuoveNote() {
  if (sessionStorage.getItem('diario_auth') !== '1') return;
  try {
    const op = getOperatore();
    // ENTERPRISE: refetch da chat_messages + chat_message_letti + chat_message_hidden
    const [msgs, letti, hidden] = await Promise.all([
      secGet('chat_messages?order=created_at.desc'),
      secGet('chat_message_letti?order=letta_at.desc'),
      secGet('chat_message_hidden?order=hidden_at.desc'),
    ]);
    const vecchieNonLette = noteColleghiCache.filter(
      (n) => n.a_operatore === op && !n.letta && !n.nascosta_dest,
    ).length;
    chatMessagesCache = msgs || [];
    chatLettiCache = letti || [];
    chatHiddenCache = hidden || [];
    await decryptChatMessagesCache();
    _chatBuildNoteCache();
    aggiornaNoteBadge();
    const nuoveNonLette = noteColleghiCache.filter((n) => n.a_operatore === op && !n.letta && !n.nascosta_dest).length;
    if (nuoveNonLette > vecchieNonLette) {
      toast('Hai ' + nuoveNonLette + (nuoveNonLette === 1 ? ' nota non letta' : ' note non lette'));
      const nuoveArr = noteColleghiCache.filter((n) => n.a_operatore === op && !n.letta && !n.nascosta_dest);
      if (nuoveArr.length)
        inviaNotifica('Nuova nota da ' + nuoveArr[0].da_operatore, (nuoveArr[0].messaggio || '').substring(0, 80));
    }
    const pg = localStorage.getItem('pagina_corrente');
    if (pg === 'note-collega') renderNoteCollega();
  } catch (e) {}
}
function mostraNoteNonLette() {
  const op = getOperatore();
  if (!op) return;
  if (sessionStorage.getItem('note_popup_shown')) return;
  const nonLette = noteColleghiCache.filter((n) => n.a_operatore === op && !n.letta && !n.nascosta_dest);
  if (!nonLette.length) return;
  sessionStorage.setItem('note_popup_shown', '1');
  const mc = document.getElementById('note-modal-content');
  // Segna tutte come lette automaticamente all'apertura del popup
  segnaNoteLette();
  // FIX BUG #2: pulisci il testo da tag [REPLY:id:nome:testo] e [GNAME:nome] prima di mostrarlo
  // FIX BUG #3: indica se il messaggio era in un gruppo (label gruppo accanto al mittente)
  const _pulisciTesto = (t) =>
    (t || '')
      .replace(/\[REPLY:\d+:[^:]*:[^\]]*\]/g, '')
      .replace(/\[GNAME:[^\]]*\]/g, '')
      .trim();
  const _gruppoLabel = (n) => {
    if (!n.gruppo_id || !n.gruppo_id.startsWith('__gruppo_')) return '';
    const gid = n.gruppo_id;
    if (gid === '__gruppo_slots') return ' (in Tutti Slots)';
    if (gid === '__gruppo_tavoli') return ' (in Tutti Tavoli)';
    if (gid === '__gruppo_tutti') return ' (in Tutti)';
    if (gid.startsWith('__gruppo_custom_')) {
      const nm = _getGruppoNome(gid);
      return nm ? ' (in ' + escP(nm) + ')' : ' (in gruppo)';
    }
    return ' (in gruppo)';
  };
  mc.innerHTML =
    '<h3 style="margin-bottom:4px">Hai ' +
    nonLette.length +
    (nonLette.length === 1 ? ' nota non letta' : ' note non lette') +
    '</h3><p style="color:var(--muted);font-size:var(--fs-sm,.8125rem);margin-bottom:16px">Messaggi dai tuoi colleghi</p>' +
    nonLette
      .map((n) => {
        const testoPulito = _pulisciTesto(n.messaggio);
        const ctxGruppo = _gruppoLabel(n);
        return (
          '<div style="background:var(--paper2);border-radius:3px;padding:12px;margin-bottom:10px;border-left:3px solid var(--accent2)"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><strong style="color:var(--accent2)">Da: ' +
          escP(n.da_operatore) +
          '<span style="font-weight:400;color:var(--muted);font-size:var(--fs-sm,.8125rem)">' +
          ctxGruppo +
          '</span></strong><span style="font-size:var(--fs-sm,.8125rem);color:var(--muted)">' +
          new Date(n.created_at).toLocaleString('it-IT', {
            day: '2-digit',
            month: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
          }) +
          '</span></div><div style="font-size:var(--fs-base,.9375rem)">' +
          esc(testoPulito) +
          "</div><button style=\"margin-top:8px;color:var(--accent2);border:1px solid var(--accent2);background:none;padding:4px 14px;border-radius:2px;font-size:var(--fs-sm,.8125rem);font-weight:600;cursor:pointer;font-family:Source Sans 3,sans-serif\" onclick=\"document.getElementById('note-modal').classList.add('hidden');switchPage('note-collega');setTimeout(function(){rispondiNota('" +
          _jsArg(n.da_operatore) +
          "'," +
          n.id +
          ')},300)">Rispondi</button></div>'
        );
      })
      .join('') +
    '<div class="pwd-modal-btns"><button class="btn-modal-ok" onclick="document.getElementById(\'note-modal\').classList.add(\'hidden\')">Chiudi</button></div>';
  document.getElementById('note-modal').classList.remove('hidden');
}
async function segnaNoteLette() {
  // ENTERPRISE: marca tutti i messaggi non letti dell'operatore corrente via chat_mark_letta
  const op = getOperatore();
  const tk = getOpToken();
  const nonLette = noteColleghiCache.filter((n) => n.a_operatore === op && !n.letta && n.da_operatore !== op);
  const messageIds = [...new Set(nonLette.map((n) => n._chat_id || n.id))];
  const ora = new Date().toISOString();
  const failed = [];
  for (const mid of messageIds) {
    try {
      await sbRpc('chat_mark_letta', { p_token: tk, p_message_id: mid });
      if (!chatLettiCache.some((l) => l.message_id === mid && l.operatore === op)) {
        chatLettiCache.push({ message_id: mid, operatore: op, letta_at: ora });
      }
    } catch (e) {
      console.error('chat_mark_letta fallita per id ' + mid + ':', e.message);
      failed.push(mid);
    }
  }
  if (failed.length)
    toast(
      failed.length +
        (failed.length === 1
          ? ' nota non segnata come letta (errore di rete)'
          : ' note non segnate come lette (errore di rete)'),
    );
  _chatBuildNoteCache();
  renderNoteCollega();
}

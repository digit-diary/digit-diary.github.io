/**
 * Diario Collaboratori · Casino Lugano SA
 * © 2026 Suisse Prestige Sagl, Via Rinaldo Simen 18, 6900 Lugano, Svizzera. Tutti i diritti riservati.
 * Uso consentito solo con licenza (vedi il file LICENZA).
 * File: consegna.js
 */

// ================================================================
// SEZIONE 11: CONSEGNA TURNO
// Passaggio consegne tra turni con multi-destinatario
// ================================================================
// CONSEGNA TURNO
// ========================
async function initConsegnaUI() {
  const turno = _getTurnoCorrente();
  const sel = document.getElementById('cons-turno');
  if (sel) sel.value = turno;
  // Default destinatari "tutti" (il widget custom multi-select gestisce la selezione)
  const hidden = document.getElementById('cons-destinatario');
  if (!hidden) return;
  // un messaggio cominciato tiene i destinatari scelti, anche tornando da un altra pagina
  const bozza = () => ((document.getElementById('cons-messaggio') || {}).value || '').trim();
  const settore = currentReparto;
  if (bozza() && window._consBozzaSettore === settore) return;
  // bozza cominciata in un altro settore: quei destinatari qui non la vedrebbero
  if (bozza() && window._consBozzaSettore)
    toast('Consegna: hai cambiato settore, i destinatari tornano a «Tutti». Controllali prima di inviare', 7000);
  window._consBozzaSettore = settore;
  const scelto = hidden.value;
  const ops = operatoriAuthCache
    .map((o) => o.nome)
    .filter((n) => {
      const rep = operatoriRepartoMap[n] || 'entrambi';
      return rep === currentReparto || rep === 'entrambi';
    })
    .sort();
  // Carica rapporto di oggi se non in cache
  const oggi = getGiornataCasino();
  if (!rapportiCache[_rapportoKey(oggi)]) {
    try {
      const rData = await secGet('rapporti_giornalieri?data_rapporto=eq.' + oggi + '&reparto_dip=eq.' + currentReparto);
      if (rData && rData.length) {
        rData.forEach((r) => {
          _rapportoCacheSet(oggi, r.turno, r);
        });
      }
    } catch (e) {}
  }
  // mentre si leggeva il rapporto: settore cambiato, messaggio cominciato o destinatario scelto a mano
  if (currentReparto !== settore || (hidden.value !== scelto && hidden.value)) return;
  // Cerca supervisore dell'altro turno dal rapporto giornaliero (suggerimento default)
  let suggerito = '';
  const rapp = _rapportoCacheGet(oggi);
  if (turno === 'PRESTO') {
    if (rapp.NOTTE && rapp.NOTTE.sup_note) suggerito = rapp.NOTTE.sup_note.trim();
  } else {
    const domani = new Date(new Date(oggi + 'T12:00:00').getTime() + 86400000);
    const domaniStr =
      domani.getFullYear() +
      '-' +
      String(domani.getMonth() + 1).padStart(2, '0') +
      '-' +
      String(domani.getDate()).padStart(2, '0');
    const rappD = _rapportoCacheGet(domaniStr);
    if (rappD.PRESTO && rappD.PRESTO.sup_note) suggerito = rappD.PRESTO.sup_note.trim();
    // domani non ancora scritto: resta «Tutti» (prima proponeva chi ha fatto il presto OGGI, e chi
    // arrivava dopo non vedeva la consegna)
  }
  const sugMatch = suggerito ? matchCollaboratoreOps(suggerito, ops) : '';
  const btn = document.getElementById('cons-destinatario-btn');
  if (sugMatch) {
    // Pre-seleziona il supervisore suggerito come unico destinatario
    hidden.value = sugMatch;
    if (btn) btn.textContent = sugMatch + ' (suggerito dal rapporto)';
    toast('Destinatario suggerito: ' + sugMatch);
  } else {
    hidden.value = 'tutti';
    if (btn) btn.textContent = 'Tutti';
  }
}
function matchCollaboratoreOps(nome, ops) {
  nome = nome.toLowerCase();
  return (
    ops.find((n) => n.toLowerCase() === nome) ||
    ops.find((n) => {
      const w = n.toLowerCase().split(/\s+/);
      return w.some((p) => p === nome || nome === p);
    }) ||
    ops.find((n) => n.toLowerCase().includes(nome) || nome.includes(n.toLowerCase())) ||
    ''
  );
}
// un salvataggio alla volta: il doppio click creava righe doppie (unaVoltaSola in utils.js)
function inviaConsegnaTurno() {
  return unaVoltaSola('consegna-invia', () => _inviaConsegnaTurnoEsegui());
}
async function _inviaConsegnaTurnoEsegui() {
  const turno = document.getElementById('cons-turno').value;
  const msg = document.getElementById('cons-messaggio').value.trim();
  const priorita = document.getElementById('cons-priorita').value;
  if (!msg) {
    toast('Scrivi un messaggio di consegna');
    return;
  }
  const oggi = getGiornataCasino();
  const destinatario = document.getElementById('cons-destinatario').value;
  try {
    const rec = {
      data_giornata: oggi,
      turno_uscente: turno,
      operatore: getOperatore(),
      messaggio: msg,
      priorita,
      destinatario,
      reparto_dip: currentReparto,
    };
    const r = await secPost('consegne_turno', rec);
    consegneCache.unshift(r[0]);
    document.getElementById('cons-messaggio').value = '';
    document.getElementById('cons-priorita').value = 'normale';
    initConsegnaUI();
    logAzione('Consegna turno', turno + ' · ' + msg.substring(0, 50));
    renderConsegne();
    aggiornaConsegnaBadge();
    toast('Consegna inviata!');
    // Push: gestisci CSV multi-destinatario
    const pushDests =
      destinatario === 'tutti'
        ? ['tutti']
        : destinatario
            .split(',')
            .map((s) => s.trim())
            .filter((s) => s);
    inviaPush(pushDests, 'Consegna ' + turno + ' da ' + getOperatore(), msg.substring(0, 120), 'consegna');
  } catch (e) {
    toastNonRiuscito('Consegna NON inviata', e);
  }
}
// LETTA PER PERSONA (A15 del 23.10): letto_da e l elenco di chi l ha letta («Rossi Mario,
// Bianchi Anna»). Prima era un nome solo: con una consegna a «Tutti» il primo che la apriva la
// segnava letta per tutti e spariva dal numero degli altri.
function _consegnaLettaDa(c, op) {
  return !!(c && c.letto_da) && _includeOpInCsv(c.letto_da, op);
}
async function segnaConsegnaLetta(id) {
  const op = getOperatore();
  const c = consegneCache.find((x) => x.id === id);
  if (c && _consegnaLettaDa(c, op)) return;
  try {
    let r = null;
    try {
      // il database aggiunge il nome all elenco in una sola istruzione (due colleghi insieme
      // restano tutti e due)
      r = await _rpcSicura('consegna_segna_letta', { p_token: getOpToken(), p_id: id });
    } catch (e) {
      // database non ancora aggiornato (funzione assente): come prima, solo se nessuno l ha letta
      if (!(e.status === 404 || /consegna_segna_letta|PGRST202|Could not find the function/i.test(e.message || '')))
        throw e;
      if (c && c.letto_da) return;
      await secPatch('consegne_turno', 'id=eq.' + id + '&letto_da=is.null', {
        letto_da: op,
        letto_at: new Date().toISOString(),
      });
      r = { letto_da: op, letto_at: new Date().toISOString() };
    }
    if (c && r) {
      c.letto_da = r.letto_da;
      c.letto_at = r.letto_at;
    }
    renderConsegne();
    aggiornaConsegnaBadge();
  } catch (e) {
    toastNonRiuscito('Consegna NON segnata come letta', e);
  }
}
// Consegne che un operatore puo' vedere: le sue, quelle destinate a lui o a tutti
// (l'admin anche quelle senza destinatario). Unico filtro per pagina Consegne e Home.
function _consegneVisibiliA(op) {
  return getConsegneReparto().filter(
    (c) => c.operatore === op || _includeOpInCsv(c.destinatario, op) || (isAdmin() && !c.destinatario),
  );
}
// CONSEGNE PIU VECCHIE (22/12/2026). All accesso si leggono le ultime CONSEGNE_RECENTI; i filtri e
// «Mostra altre» leggono dal database, a pagine. Prima si cercava solo fra le ultime 50 di tutti i
// settori e se ne mostravano 20 senza dirlo: una consegna vecchia risultava «Nessuna consegna».
// Le righe lette dopo hanno _archivio: non entrano nel numero rosso delle non lette.
const CONSEGNE_RECENTI = 300;
const CONSEGNE_DA_LEGGERE = 50;
const CONSEGNE_PASSO = 20;
const CONSEGNE_PAGINA = 200;
let _consTutteLette = false; // il database non ne ha altre oltre a quelle recenti
let _consVista = null; // vista aperta: { chiave, mostra, sotto, fine, inCorso, errore, tagliata }
function consegneImpostaRecenti(righe) {
  // le non lette (numero rosso, avviso all accesso) si contano come sempre sulle ultime 50
  const nuove = (righe || []).map((c, i) => (i < CONSEGNE_DA_LEGGERE ? c : Object.assign({}, c, { _archivio: true })));
  const ids = new Set(nuove.map((c) => c.id));
  _consTutteLette = nuove.length < CONSEGNE_RECENTI;
  consegneCache = nuove.concat((consegneCache || []).filter((c) => c._archivio && !ids.has(c.id)));
}
function _consFiltri() {
  const v = (id) => ((document.getElementById(id) || {}).value || '').trim();
  return { dal: v('cons-filt-dal'), al: v('cons-filt-al'), cerca: v('cons-filt-cerca').toLowerCase() };
}
function _consAggiungi(righe) {
  const ids = new Set(consegneCache.map((c) => c.id));
  (righe || []).forEach(
    (r) => !ids.has(r.id) && ids.add(r.id) && consegneCache.push(Object.assign(r, { _archivio: true })),
  );
  consegneCache.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
}
// una lettura per la vista v: con il testo in tutte le colonne dove si cerca, altrimenti una pagina
async function _consLeggiPagina(v, f) {
  const base =
    'consegne_turno?reparto_dip=eq.' +
    currentReparto +
    (f.dal ? '&data_giornata=gte.' + f.dal : '') +
    (f.al ? '&data_giornata=lte.' + f.al : '');
  if (f.cerca) {
    const pat = encodeURIComponent('*' + f.cerca.replace(/[*%_,()\\]/g, ' ').trim() + '*');
    const parti = await Promise.all(
      ['messaggio', 'operatore', 'destinatario', 'turno_uscente'].map((c) =>
        secGet(base + '&' + c + '=ilike.' + pat + '&order=id.desc&limit=' + CONSEGNE_RECENTI),
      ),
    );
    v.fine = true;
    v.tagliata = parti.some((p) => p.length >= CONSEGNE_RECENTI);
    return [].concat(...parti);
  }
  const righe = await secGet(base + (v.sotto ? '&id=lt.' + v.sotto : '') + '&order=id.desc&limit=' + CONSEGNE_PAGINA);
  v.fine = righe.length < CONSEGNE_PAGINA;
  if (righe.length) v.sotto = Math.min(...righe.map((r) => r.id));
  return righe;
}
// legge finche ci sono abbastanza consegne da mostrare (o sono finite)
async function _consLeggi(v) {
  if (v.inCorso || v.fine) return;
  v.inCorso = true;
  v.errore = '';
  renderConsegne();
  try {
    for (let giri = 0; giri < 10 && !v.fine && _consVista === v; giri++) {
      _consAggiungi(await _consLeggiPagina(v, _consFiltri()));
      if (_consFiltrate().length >= v.mostra) break;
    }
  } catch (e) {
    v.errore = erroreInChiaro((e && e.message) || e);
  }
  v.inCorso = false;
  if (_consVista === v) renderConsegne();
}
function consegneMostraAltre() {
  const v = _consVista;
  if (!v) return;
  v.mostra += CONSEGNE_PASSO;
  if (_consFiltrate().length < v.mostra && !v.fine) return _consLeggi(v);
  renderConsegne();
}
function _consPiede(quante) {
  const v = _consVista;
  const viste = Math.min(quante, v.mostra);
  let t = '';
  if (v.inCorso) t = 'Cerco nelle consegne più vecchie…';
  else if (v.errore) t = 'Consegne più vecchie non lette: ' + v.errore;
  else if (quante) t = 'Mostrate ' + viste + (v.fine ? ' di ' + quante : ', ce ne possono essere di più vecchie');
  if (v.tagliata) t += '. Troppi risultati: restringi le date o scrivi una parola in più.';
  const altre = !v.inCorso && (viste < quante || !v.fine);
  if (!t && !altre) return '';
  return (
    '<div style="display:flex;gap:12px;align-items:center;justify-content:center;flex-wrap:wrap;padding:8px 0;color:var(--muted);font-size:var(--fs-sm,.8125rem)" role="status"><span>' +
    escP(t) +
    '</span>' +
    (altre
      ? '<button type="button" class="btn-act" onclick="consegneMostraAltre()">' +
        (v.errore ? 'Riprova' : 'Mostra altre') +
        '</button>'
      : '') +
    '</div>'
  );
}
function _consFiltrate() {
  const { dal: _consDal, al: _consAl, cerca: _consCerca } = _consFiltri();
  return _consegneVisibiliA(getOperatore()).filter((c) => {
    const d = (c.data_giornata || c.created_at || '').substring(0, 10);
    if (
      _consCerca &&
      ![c.messaggio, c.operatore, c.destinatario, c.turno_uscente].join(' ').toLowerCase().includes(_consCerca)
    )
      return false;
    if (_consDal && d < _consDal) return false;
    if (_consAl && d > _consAl) return false;
    return true;
  });
}
function renderConsegne() {
  const el = document.getElementById('consegne-list');
  if (!el) return;
  const op = getOperatore();
  const f = _consFiltri();
  const chiave = JSON.stringify([currentReparto, op, f]);
  if (!_consVista || _consVista.chiave !== chiave) {
    const v = { chiave, mostra: CONSEGNE_PASSO, sotto: 0, fine: _consTutteLette, inCorso: false, errore: '' };
    _consVista = v;
    clearTimeout(window._consAttesa);
    // con un filtro si guarda subito anche nel database (dopo una pausa, mentre si scrive)
    if (!v.fine && (f.dal || f.al || f.cerca))
      window._consAttesa = setTimeout(() => _consVista === v && _consLeggi(v), 350);
  }
  const _cr = _consFiltrate();
  if (!_cr.length) {
    el.innerHTML =
      (f.dal || f.al || f.cerca
        ? '<div class="empty-state"><p>Nessuna consegna trovata</p><small>Cambia le date o la parola cercata</small></div>'
        : '<div class="empty-state"><p>Nessuna consegna</p><small>Le consegne appariranno qui dopo essere state inviate</small></div>') +
      _consPiede(0);
    return;
  }
  el.innerHTML = _cr
    .slice(0, _consVista.mostra)
    .map((c) => {
      const d = new Date(c.created_at);
      const isAlta = c.priorita === 'alta';
      const isMia = c.operatore === op;
      // chi l ha scritta la vede «letta» appena qualcuno l ha letta (non si modifica piu); gli
      // altri quando l hanno letta loro
      const letto = isMia ? !!c.letto_da : _consegnaLettaDa(c, op);
      const canEdit = isMia && !letto;
      const destLabel = c.destinatario && c.destinatario !== 'tutti' ? c.destinatario : 'Tutti';
      let btns = '';
      if (isMia) {
        if (canEdit) {
          btns +=
            '<button class="btn-act edit" onclick="modificaConsegna(' +
            c.id +
            ')" style="font-size:var(--fs-sm,.8125rem)">Modifica</button>';
          btns +=
            '<button class="btn-act del" onclick="annullaConsegna(' +
            c.id +
            ')" style="font-size:var(--fs-sm,.8125rem)">Annulla invio</button>';
        } else if (letto) {
          btns +=
            '<span style="font-size:var(--fs-sm,.8125rem);color:var(--muted);font-style:italic">Non modificabile (letta)</span>';
        }
      }
      // La lettura la conferma l'operatore con il bottone: segnarla al render la faceva
      // risultare "letta" anche solo ricaricando la pagina o cambiando settore
      if (!isMia && !letto) {
        btns +=
          '<button class="btn-act pin" onclick="segnaConsegnaLetta(' +
          c.id +
          ')" style="font-size:var(--fs-sm,.8125rem);color:var(--c-verde,#2c6e49);border-color:var(--c-verde,#2c6e49)">Segna come letta</button>';
      }
      return (
        '<div style="padding:14px;margin-bottom:12px;border-radius:3px;border-left:3px solid ' +
        // letta: filetto grigio e fondo chiaro, il testo resta leggibile (sbiadito era 2,5:1)
        (letto ? 'var(--line-forte)' : isAlta ? 'var(--accent)' : 'var(--accent2)') +
        ';background:' +
        (letto ? 'var(--paper)' : 'var(--paper2)') +
        '"><div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap"><span class="mini-badge" style="background:' +
        (c.turno_uscente === 'PRESTO' ? '#e67e22' : '#2c3e50') +
        '">' +
        c.turno_uscente +
        '</span><strong>' +
        escP(c.operatore) +
        '</strong><span style="font-size:var(--fs-sm,.8125rem);color:var(--c-azzurro,#1f6fa3);font-weight:600">→ ' +
        escP(destLabel) +
        '</span><span style="color:var(--muted);font-size:var(--fs-sm,.8125rem)">' +
        d.toLocaleDateString('it-IT') +
        ' ' +
        d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) +
        '</span>' +
        (isAlta
          ? '<span style="color:var(--accent);font-size:var(--fs-sm,.8125rem);font-weight:700">PRIORITÀ ALTA</span>'
          : '') +
        (letto
          ? '<span style="color:var(--c-verde,#2c6e49);font-size:var(--fs-sm,.8125rem);font-weight:600">Letto da ' +
            escP(c.letto_da) +
            ' il ' +
            new Date(c.letto_at).toLocaleDateString('it-IT') +
            '</span>'
          : '') +
        '<div style="display:flex;gap:6px">' +
        btns +
        '</div></div><div style="white-space:pre-line;font-size:var(--fs-base,.9375rem);line-height:1.5">' +
        esc(c.messaggio) +
        '</div></div>'
      );
    })
    .join('');
  el.insertAdjacentHTML('beforeend', _consPiede(_cr.length));
}
function modificaConsegna(id) {
  const c = consegneCache.find((x) => x.id === id);
  if (!c || c.letto_da) return;
  const b = document.getElementById('pwd-modal-content');
  b.innerHTML =
    '<h3>Modifica consegna</h3><div class="pwd-field"><label>Messaggio</label><textarea id="edit-cons-msg" style="width:100%;min-height:100px;padding:10px;font-family:Source Sans 3,sans-serif;font-size:var(--fs-base,.9375rem);border:1.5px solid var(--line);border-radius:2px;resize:vertical">' +
    escP(c.messaggio) +
    '</textarea></div><div class="pwd-modal-btns"><button class="btn-modal-cancel" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">Annulla</button><button class="btn-modal-ok" onclick="salvaModificaConsegna(' +
    id +
    ')">Salva</button></div>';
  document.getElementById('pwd-modal').classList.remove('hidden');
}
async function salvaModificaConsegna(id) {
  const msg = document.getElementById('edit-cons-msg').value.trim();
  if (!msg) {
    toast('Scrivi un messaggio');
    return;
  }
  try {
    // solo se nessuno l ha ancora letta, anche da un altro PC (A16): il filtro lo controlla nel
    // database e la riga riletta dice com e andata
    await secPatch('consegne_turno', 'id=eq.' + id + '&letto_da=is.null', { messaggio: msg });
    const c = consegneCache.find((x) => x.id === id);
    const ora = ((await secGet('consegne_turno?id=eq.' + id)) || [])[0];
    if (ora && c) Object.assign(c, ora);
    document.getElementById('pwd-modal').classList.add('hidden');
    if (ora && ora.letto_da && ora.messaggio !== msg) {
      renderConsegne();
      toastErrore('Non modificata: la consegna è già stata letta da ' + ora.letto_da, 7000);
      return;
    }
    if (c) c.messaggio = msg;
    renderConsegne();
    toast('Consegna modificata');
  } catch (e) {
    toastNonRiuscito('Consegna NON modificata', e);
  }
}
async function annullaConsegna(id) {
  const c = consegneCache.find((x) => x.id === id);
  if (!c) return;
  if (c.letto_da) {
    toast('Non puoi annullare: già letta da ' + c.letto_da);
    return;
  }
  if (
    !(await chiediConferma("Annullare l'invio di questa consegna? Verrà eliminata.", {
      pericolo: true,
      ok: "Annulla l'invio",
      annulla: 'Tieni',
    }))
  )
    return;
  try {
    // solo se nessuno l ha ancora letta, anche da un altro PC (A16)
    await secDel('consegne_turno', 'id=eq.' + id + '&letto_da=is.null');
    const resta = ((await secGet('consegne_turno?id=eq.' + id)) || [])[0];
    if (resta) {
      Object.assign(c, resta);
      renderConsegne();
      aggiornaConsegnaBadge();
      toastErrore('Invio non annullato: la consegna è già stata letta da ' + (resta.letto_da || 'un collega'), 7000);
      return;
    }
    consegneCache = consegneCache.filter((x) => x.id !== id);
    logAzione('Consegna annullata', c.messaggio.substring(0, 50));
    renderConsegne();
    aggiornaConsegnaBadge();
    toast('Consegna annullata');
  } catch (e) {
    toastNonRiuscito('Invio NON annullato', e);
  }
}
function aggiornaConsegnaBadge() {
  const op = getOperatore();
  const badge = document.getElementById('consegna-badge');
  if (!badge || !op) return;
  const nonLette = getConsegneReparto().filter(
    (c) => !c._archivio && !_consegnaLettaDa(c, op) && c.operatore !== op && _includeOpInCsv(c.destinatario, op),
  ).length;
  if (nonLette) {
    badge.style.display = 'inline';
    badge.textContent = nonLette;
  } else {
    badge.style.display = 'none';
  }
}
function mostraConsegnaLogin() {
  const op = getOperatore();
  if (!op) return;
  // senza la pagina Consegna niente avviso (riverifica A-N2): aprendolo la consegna risultava
  // «letta» da chi non poteva leggerla e l autore non poteva piu correggerla
  if (typeof isVis === 'function' && !isVis('consegna')) return;
  const nonLette = getConsegneReparto().filter(
    (c) => !c._archivio && !_consegnaLettaDa(c, op) && c.operatore !== op && _includeOpInCsv(c.destinatario, op),
  );
  if (!nonLette.length) return;
  const ultima = nonLette[0];
  const isAlta = ultima.priorita === 'alta';
  mostraNotifBanner('consegna', 'Consegna da ' + ultima.operatore, ultima.messaggio.substring(0, 80), () =>
    switchPage('consegna'),
  );
  const mc = document.getElementById('note-modal-content');
  let html =
    '<h3 style="margin-bottom:4px">' +
    (isAlta ? '<span style="color:var(--accent)"><i class="icx icx-avviso"></i></span> ' : '') +
    'Consegna dal turno ' +
    ultima.turno_uscente +
    '</h3><p style="color:var(--accent2);font-size:var(--fs-md,.875rem);margin-bottom:12px">da ' +
    escP(ultima.operatore) +
    ' · ' +
    new Date(ultima.created_at).toLocaleDateString('it-IT') +
    ' ' +
    new Date(ultima.created_at).toLocaleTimeString('it-IT', {
      hour: '2-digit',
      minute: '2-digit',
    }) +
    '</p>';
  if (isAlta)
    html +=
      '<p style="color:var(--accent);font-size:var(--fs-sm,.8125rem);font-weight:700;margin-bottom:10px">PRIORITÀ ALTA</p>';
  html +=
    '<div style="background:var(--paper2);border-radius:3px;padding:14px;border-left:3px solid ' +
    (isAlta ? 'var(--accent)' : 'var(--accent2)') +
    ';white-space:pre-line;font-size:var(--fs-base,.9375rem);line-height:1.6;margin-bottom:16px">' +
    esc(ultima.messaggio) +
    '</div>';
  if (nonLette.length > 1)
    html +=
      '<p style="color:var(--muted);font-size:var(--fs-sm,.8125rem);margin-bottom:12px">+ altre ' +
      (nonLette.length - 1) +
      ' consegne non lette</p>';
  html +=
    '<div class="pwd-modal-btns"><button class="btn-modal-ok" onclick="document.getElementById(\'note-modal\').classList.add(\'hidden\');segnaConsegnaLetta(' +
    ultima.id +
    ")\">Segna come letta</button><button class=\"btn-modal-cancel\" onclick=\"document.getElementById('note-modal').classList.add('hidden');switchPage('consegna')\">Apri le consegne</button><button class=\"btn-modal-cancel\" onclick=\"document.getElementById('note-modal').classList.add('hidden')\">Più tardi</button></div>";
  mc.innerHTML = html;
  document.getElementById('note-modal').classList.remove('hidden');
}

// ========================
// DASHBOARD PANORAMICA
// ========================
function _getTurnoCorrente() {
  const now = new Date();
  const h = now.getHours();
  const m = now.getMinutes();
  const day = now.getDay(); // 0=dom,5=ven,6=sab
  // PRESTO: 06:00 - 20:00 (dom-gio) o 06:00 - 20:45 (ven-sab)
  const finePresto = day === 5 || day === 6 ? 20.75 : 20; // 20:45 = 20.75
  const oraDecimale = h + m / 60;
  return oraDecimale >= 6 && oraDecimale < finePresto ? 'PRESTO' : 'NOTTE';
}
// "Fatto" dalla Home: prima renderDashboard() partiva senza aspettare il salvataggio
// e il promemoria restava a video (con doppi click, doppie occorrenze dei ripetitivi)
async function _completaPromemoriaDaHome(id) {
  await completaPromemoria(id);
  renderDashboard();
}
// GIORNATA DI GIOCO DI UNA REGISTRAZIONE: come getGiornataCasino, fino alle 6 vale il giorno prima.
// Prima si confrontava la data UTC: di notte le registrazioni appena fatte non contavano. Quelle
// nate dal Rapporto portano gia il giorno del rapporto (l ora e solo quella del salvataggio).
function _giornataRegistrazione(e) {
  const g = giornoDi(e && e.data);
  if (!g || /da rapporto (PRESTO|NOTTE)/.test(e.testo || '') || !/T\d/.test(String(e.data))) return g;
  const d = new Date(e.data);
  if (d.getHours() >= 6) return g;
  d.setDate(d.getDate() - 1);
  return dataLocaleISO(d);
}
function renderDashboard() {
  const oggi = getGiornataCasino();
  const now = new Date();
  const turno = _getTurnoCorrente();
  const gd = new Date(oggi + 'T12:00:00');
  // Titolo: usa la giornata di gioco, non la data di sistema
  document.getElementById('dash-titolo').textContent =
    'Giornata del ' + gd.getDate() + ' ' + MESI_FULL[gd.getMonth()].toLowerCase() + ' ' + gd.getFullYear();
  document.getElementById('dash-sottotitolo').textContent =
    GIORNI[gd.getDay()] + ' · turno ' + turno + ' · ' + getOperatore();
  // Stats bar: 6 KPI
  const op = getOperatore();
  const pmMiei = promemoriaCache.filter(
    (p) => !p.completata && (!p.reparto_dip || p.reparto_dip === currentReparto) && _includeOpInCsv(p.assegnato_a, op),
  );
  const pmScaduti = pmMiei.filter((p) => p.data_scadenza < oggi);
  const noteNL = noteColleghiCache.filter((n) => n.a_operatore === op && !n.letta && !n.nascosta_dest).length;
  const _rd = getDatiReparto(),
    _rm = getMaisonRepartoExpanded();
  const maisonOggi = _rm.filter((r) => r.data_giornata === oggi).reduce((s, r) => s + parseFloat(r.costo || 0), 0);
  const alertCassa = checkCassaAlerts().length;
  const regOggi = _rd.filter((e) => _giornataRegistrazione(e) === oggi).length;
  const alertRischio = checkRischioAlerts().length;
  // ogni riquadro apre la sua pagina (prima erano solo numeri)
  const riquadro = (num, etichetta, cls, vai, dove) =>
    '<button type="button" class="stat dash-kpi" onclick="' +
    vai +
    '"><span class="stat-num' +
    (cls ? ' ' + cls : '') +
    '">' +
    num +
    '</span><span class="stat-label">' +
    etichetta +
    '</span><span class="dash-kpi-vai">' +
    dove +
    ' ›</span></button>';
  let statsH = '';
  // proposte di punti da approvare (solo per chi approva, punti-proposte.js)
  const nProp = typeof puntiProposteCache !== 'undefined' ? puntiProposteCache.length : 0;
  if (nProp) statsH += riquadro(nProp, 'Punti da approvare', 'red', 'puntiProposteApri()', 'approva');
  if (isVis('promemoria'))
    statsH += riquadro(
      pmMiei.length,
      'Promemoria' +
        (pmScaduti.length ? ' (' + pmScaduti.length + (pmScaduti.length === 1 ? ' scaduto)' : ' scaduti)') : ''),
      pmScaduti.length ? 'red' : '',
      "switchPage('promemoria')",
      'apri i promemoria',
    );
  const consDaLeggere = isVis('consegna')
    ? getConsegneReparto().filter(
        (c) => !c._archivio && !_consegnaLettaDa(c, op) && c.operatore !== op && _includeOpInCsv(c.destinatario, op),
      )
    : [];
  if (isVis('consegna'))
    statsH += riquadro(
      consDaLeggere.length,
      consDaLeggere.length === 1 ? 'Consegna da leggere' : 'Consegne da leggere',
      consDaLeggere.length ? 'red' : '',
      "switchPage('consegna')",
      'apri le consegne',
    );
  if (isVis('note_collega'))
    statsH += riquadro(noteNL, 'Note non lette', noteNL ? 'red' : '', "switchPage('note-collega')", 'apri le note');
  if (isVis('alert_cassa'))
    statsH += riquadro(alertCassa, 'Avvisi di cassa', alertCassa ? 'red' : '', '_dashVaiAvvisi()', 'vedi gli avvisi');
  if (isVis('alert_rischio'))
    statsH += riquadro(
      alertRischio,
      alertRischio === 1 ? 'Collaboratore a rischio' : 'Collaboratori a rischio',
      alertRischio ? 'red' : '',
      '_dashVaiAvvisi()',
      'vedi gli avvisi',
    );
  if (isVis('maison'))
    statsH += riquadro(fmtCHF(maisonOggi), 'Maison oggi CHF', 'gold', "switchPage('maison')", 'apri la Maison');
  statsH += riquadro(regOggi, 'Registrazioni oggi', 'blue', "switchPage('diario')", 'apri il Diario');
  document.getElementById('dash-stats').innerHTML = statsH;
  // Giorno dell avviso: regola unica in promemoria.js (accetta "1 giorno prima" e "3 giorni prima";
  // prima qui si cercava solo il vecchio "giorno/i prima" e la Home non li mostrava)
  const _getDataRemind = promemoriaDataAvviso;
  const domani = dataLocaleISO(new Date(new Date(oggi + 'T12:00:00').getTime() + 86400000));
  // DA FARE OGGI: scaduti + reminder di oggi + note non lette + compleanni oggi + ammonimenti
  const todoEl = document.getElementById('dash-todo-list');
  let todoH = '';
  const daFare = (testo, vai, pulsante, pieno) =>
    '<div class="dash-riga"><i class="dash-punto"></i><span>' +
    testo +
    '</span><button type="button" class="' +
    (pieno ? 'btn-add-tipo' : 'btn-secondario') +
    ' fz-btn-piccolo" onclick="' +
    vai +
    '">' +
    pulsante +
    '</button></div>';
  // RAPPORTO del turno in corso (e quello del presto, se di notte manca ancora)
  if (isVis('rapporto')) {
    const rappO = _rapportoCacheGet(oggi);
    ['PRESTO', 'NOTTE'].forEach((t) => {
      if (rappO[t] || (t === 'NOTTE' && turno === 'PRESTO')) return;
      todoH += daFare(
        '<strong>Rapporto ' + t + '</strong> da compilare',
        "switchPage('rapporto')",
        'Compila',
        t === turno,
      );
    });
  }
  consDaLeggere.slice(0, 3).forEach((c) => {
    todoH += daFare(
      '<strong>Consegna da ' +
        escP(c.operatore) +
        '</strong>' +
        (c.priorita === 'alta' ? ' <b style="color:var(--accent)">priorità alta</b>' : '') +
        ' · <span class="dash-tronca">' +
        escP(c.messaggio) +
        '</span>',
      "switchPage('consegna')",
      'Leggi',
    );
  });
  const pmOggi = (isVis('promemoria') ? pmMiei : []).filter((p) => {
    const dr = _getDataRemind(p);
    return p.data_scadenza <= oggi || dr <= oggi;
  });
  pmOggi.forEach((p) => {
    const isScaduto = p.data_scadenza < oggi;
    // stessa spunta "Fatto" della pagina Promemoria, a sinistra
    todoH +=
      '<div class="dash-pm-riga" style="padding:8px 0;border-bottom:1px solid var(--line);display:flex;align-items:center;gap:10px"><label class="pm-spunta" title="Segna come fatto"><input type="checkbox" onchange="this.closest(\'.dash-pm-riga\').classList.add(\'pm-fatto\');_completaPromemoriaDaHome(' +
      p.id +
      ')" aria-label="Segna come fatto: ' +
      escP(p.titolo) +
      '"></label><span style="flex:1;cursor:pointer" onclick="switchPage(\'promemoria\')"><strong class="pm-titolo">' +
      escP(p.titolo) +
      '</strong>' +
      (isScaduto
        ? ' <span style="color:var(--accent);font-weight:700;font-size:var(--fs-sm,.8125rem)">scaduto il ' +
          new Date(p.data_scadenza + 'T12:00:00').toLocaleDateString('it-IT') +
          '</span>'
        : p.data_scadenza !== oggi
          ? ' <span style="color:var(--muted);font-size:var(--fs-sm,.8125rem)">scade il ' +
            new Date(p.data_scadenza + 'T12:00:00').toLocaleDateString('it-IT') +
            '</span>'
          : ' <span style="color:var(--c-arancio,#b85c0e);font-weight:600;font-size:var(--fs-sm,.8125rem)">scade oggi</span>') +
      '</span></div>';
  });
  if (noteNL && isVis('note_collega'))
    todoH +=
      '<div style="padding:8px 0;border-bottom:1px solid var(--line);display:flex;align-items:center;gap:8px;cursor:pointer" onclick="switchPage(\'note-collega\')"><span style="color:var(--c-azzurro,#1f6fa3);font-size:var(--fs-lg,1.0625rem)"><i class="icx icx-mail"></i></span><span>' +
      (noteNL === 1 ? '1 nota non letta' : noteNL + ' note non lette') +
      '</span></div>';
  const bdays = isVis('alert_compleanni') ? _getCompleanniProssimi(0) : [];
  bdays.forEach((bd) => {
    todoH +=
      '<div style="padding:8px 0;border-bottom:1px solid var(--line);display:flex;align-items:center;gap:8px"><span style="font-size:var(--fs-lg,1.0625rem)"><i class="icx icx-torta"></i></span><span style="flex:1"><strong>' +
      escP(bd.nome) +
      '</strong> <span style="color:var(--muted);font-size:var(--fs-sm,.8125rem)">(' +
      compleannoChi(bd) +
      ')</span> · <span style="color:var(--accent2);font-weight:700">compie gli anni oggi</span></span></div>';
  });
  const ammA = isVis('alert_rischio') ? checkAmmonimentiAlerts() : [];
  ammA.forEach((a) => {
    const ne = _jsArg(a.nome);
    todoH +=
      '<div style="padding:8px 0;border-bottom:1px solid var(--line);display:flex;align-items:center;gap:8px"><span style="color:var(--c-arancio,#b85c0e);font-weight:700;font-size:var(--fs-lg,1.0625rem)">!</span><span style="flex:1;cursor:pointer" onclick="apriProfilo(\'' +
      ne +
      '\')"><strong>' +
      escP(a.nome) +
      '</strong> · ' +
      a.count +
      ' ammonimenti per lo stesso motivo</span></div>';
  });
  if (!todoH)
    todoH =
      '<p style="color:var(--c-verde,#2c6e49);text-align:center;padding:20px;font-weight:600">Tutto in ordine!</p>';
  todoEl.innerHTML = todoH;
  // DA FARE DOMANI: reminder di domani + scadenze domani + compleanni domani
  const domaniEl = document.getElementById('dash-domani-list');
  let domH = '';
  const pmDomani = (isVis('promemoria') ? pmMiei : []).filter((p) => {
    const dr = _getDataRemind(p);
    return (p.data_scadenza === domani || dr === domani) && !pmOggi.includes(p);
  });
  pmDomani.forEach((p) => {
    domH +=
      '<div style="padding:8px 0;border-bottom:1px solid var(--line);display:flex;align-items:center;gap:8px;cursor:pointer" onclick="switchPage(\'promemoria\')"><span style="color:var(--c-viola,#7b2d8b);font-size:var(--fs-lg,1.0625rem)">&#9679;</span><span style="flex:1"><strong>' +
      escP(p.titolo) +
      '</strong> <span style="color:var(--muted);font-size:var(--fs-sm,.8125rem)">scade il ' +
      new Date(p.data_scadenza + 'T12:00:00').toLocaleDateString('it-IT') +
      '</span></span></div>';
  });
  domaniEl.innerHTML = domH;
  // COMPLEANNI dei prossimi 7 giorni (quelli di oggi sono in «Da fare adesso»)
  const compEl = document.getElementById('dash-compleanni-list');
  const dashComp = document.getElementById('dash-compleanni');
  if (compEl && isVis('alert_compleanni')) {
    const _oggiDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    // Compleanni clienti maison (filtrati per reparto)
    const bdaysMaison = [];
    getBudgetReparto().forEach((b) => {
      if (!b.data_nascita) return;
      const dn = new Date(b.data_nascita + 'T12:00:00');
      const quest = new Date(now.getFullYear(), dn.getMonth(), dn.getDate());
      if (quest < _oggiDate) quest.setFullYear(quest.getFullYear() + 1);
      const diff = Math.round((quest - _oggiDate) / 86400000);
      if (diff >= 1 && diff <= 7)
        bdaysMaison.push({
          nome: b.nome,
          data: quest,
          giorni: diff,
          tipo: 'cliente',
        });
    });
    // Compleanni collaboratori. Il settore si legge dall'anagrafica, non dalle
    // registrazioni: prima chi non aveva mai una riga nel diario spariva da qui
    // pur comparendo nella fascia in cima alla pagina, e i due elenchi non
    // coincidevano. Stesso criterio ovunque, cosi' i compleanni sono uno solo.
    const bdaysCollab = [];
    collaboratoriCache.forEach((c) => {
      // 'attivo' non valorizzato vuol dire attivo: solo un false esplicito esclude
      if (c.attivo === false || !c.data_nascita) return;
      const _repC = c.reparto_dip || 'slots';
      if (_repC !== currentReparto && _repC !== 'entrambi') return;
      const dn = new Date(c.data_nascita + 'T12:00:00');
      const quest = new Date(now.getFullYear(), dn.getMonth(), dn.getDate());
      if (quest < _oggiDate) quest.setFullYear(quest.getFullYear() + 1);
      const diff = Math.round((quest - _oggiDate) / 86400000);
      if (diff >= 1 && diff <= 7)
        bdaysCollab.push({
          nome: c.nome,
          data: quest,
          giorni: diff,
          tipo: 'collaboratore',
        });
    });
    let compH = '';
    if (bdaysCollab.length) {
      compH +=
        '<div style="font-size:var(--fs-sm,.8125rem);letter-spacing:.1em;text-transform:uppercase;color:var(--muted);margin-bottom:6px;font-weight:600">Collaboratori</div>';
      bdaysCollab
        .sort((a, b) => a.giorni - b.giorni)
        .forEach((bd) => {
          const isOggi = bd.giorni === 0;
          compH +=
            '<div style="padding:8px 10px;margin-bottom:4px;border-radius:3px;display:flex;align-items:center;gap:10px;' +
            (isOggi
              ? 'background:rgba(184,134,11,0.12);border-left:3px solid var(--accent2)'
              : 'border-bottom:1px solid var(--line)') +
            '"><span style="font-size:var(--fs-2xl,1.5rem)"><i class="icx icx-torta"></i></span><div style="flex:1"><strong>' +
            escP(bd.nome) +
            '</strong> <span style="font-size:var(--fs-sm,.8125rem);font-weight:700;color:' +
            (isOggi ? 'var(--accent2)' : 'var(--muted)') +
            '">' +
            (isOggi ? 'compleanno oggi' : 'tra ' + bd.giorni + (bd.giorni === 1 ? ' giorno' : ' giorni')) +
            '</span></div></div>';
        });
    }
    if (bdaysMaison.length) {
      compH +=
        '<div style="font-size:var(--fs-sm,.8125rem);letter-spacing:.1em;text-transform:uppercase;color:var(--accent2);margin:' +
        (bdaysCollab.length ? '10px' : '0') +
        ' 0 6px;font-weight:600">Clienti Maison</div>';
      bdaysMaison
        .sort((a, b) => a.giorni - b.giorni)
        .forEach((bd) => {
          const ne = _jsArg(bd.nome);
          const isOggi = bd.giorni === 0;
          compH +=
            '<div style="padding:8px 10px;margin-bottom:4px;border-radius:3px;display:flex;align-items:center;gap:10px;' +
            (isOggi
              ? 'background:rgba(184,134,11,0.12);border-left:3px solid var(--accent2)'
              : 'border-bottom:1px solid var(--line)') +
            '"><span style="font-size:var(--fs-2xl,1.5rem)"><i class="icx icx-torta"></i></span><div style="flex:1"><strong class="entry-name" onclick="apriDettaglioMaison(\'' +
            ne +
            '\')">' +
            escP(bd.nome) +
            '</strong> <span style="font-size:var(--fs-sm,.8125rem);font-weight:700;color:' +
            (isOggi ? 'var(--accent2)' : 'var(--muted)') +
            '">' +
            (isOggi ? 'compleanno oggi' : 'tra ' + bd.giorni + (bd.giorni === 1 ? ' giorno' : ' giorni')) +
            '</span></div></div>';
        });
    }
    if (!compH)
      compH =
        '<p style="color:var(--muted);text-align:center;padding:12px">' +
        (domH ? '' : 'Niente in programma. ') +
        'Nessun compleanno nei prossimi 7 giorni</p>';
    compEl.innerHTML = compH;
    if (dashComp) dashComp.style.display = '';
  } else {
    if (dashComp) dashComp.style.display = 'none';
    if (!domH)
      domaniEl.innerHTML = '<p style="color:var(--muted);text-align:center;padding:20px">Niente in programma</p>';
  }
  // ALERT ATTIVI
  const alertEl = document.getElementById('dash-alert-list');
  let alertH = '';
  // ogni riga con il suo permesso (prima si nascondeva o si mostrava tutto il riquadro)
  (isVis('alert_cassa') ? checkCassaAlerts() : []).forEach((a) => {
    const ne = _jsArg(a.nome);
    alertH +=
      '<div style="padding:8px 0;border-bottom:1px solid var(--line)"><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:' +
      (a.type === 'rdi' ? 'var(--accent)' : '#e67e22') +
      ';margin-right:8px"></span><span class="entry-name" onclick="apriProfilo(\'' +
      ne +
      '\')"><strong>' +
      escP(a.nome) +
      '</strong></span>: ' +
      (a.type === 'rdi'
        ? 'differenze per ' + fmtCHF(a.importo) + ' CHF in totale · preparare il rapporto disciplinare (RDI)'
        : 'differenza di ' + fmtCHF(a.importo) + ' CHF · preparare l’allineamento') +
      '</div>';
  });
  (isVis('alert_rischio') ? checkRischioAlerts() : []).forEach((a) => {
    const ne = _jsArg(a.nome);
    alertH +=
      '<div style="padding:8px 0;border-bottom:1px solid var(--line)"><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#8e44ad;margin-right:8px"></span><span class="entry-name" onclick="apriProfilo(\'' +
      ne +
      '\')"><strong>' +
      escP(a.nome) +
      '</strong></span>: ' +
      a.count +
      ' allineamenti · a rischio di rapporto disciplinare (RDI)</div>';
  });
  (isVis('maison') ? getBudgetReparto() : []).forEach((b) => {
    const spent = _spesoPerBudget(b.nome);
    const ne = _jsArg(b.nome);
    if (b.budget_chf && spent >= b.budget_chf * 0.8) {
      alertH +=
        '<div style="padding:8px 0;border-bottom:1px solid var(--line)"><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:' +
        (spent >= b.budget_chf ? 'var(--accent)' : '#e67e22') +
        ';margin-right:8px"></span><span class="entry-name" onclick="apriDettaglioMaison(\'' +
        ne +
        '\')"><strong>' +
        escP(b.nome) +
        '</strong></span>: Maison questo mese ' +
        fmtCHF(spent) +
        '/' +
        fmtCHF(parseFloat(b.budget_chf)) +
        ' CHF (' +
        Math.round((spent / b.budget_chf) * 100) +
        '%)</div>';
    }
  });
  // Stato rapporto giornaliero · carica da DB se non in cache, mostra solo se NON compilato
  if (isVis('rapporto')) {
    if (!rapportiCache[_rapportoKey(oggi)]) {
      // Il settore va fissato prima della risposta: nel frattempo l'utente puo' cambiarlo
      const _repRichiesto = currentReparto;
      secGet('rapporti_giornalieri?data_rapporto=eq.' + oggi + '&reparto_dip=eq.' + _repRichiesto)
        .then((rData) => {
          if (rData && rData.length) {
            const k = _rapportoKey(oggi, _repRichiesto);
            if (!rapportiCache[k]) rapportiCache[k] = {};
            rData.forEach((r) => {
              rapportiCache[k][r.turno] = r;
            });
            if (_repRichiesto === currentReparto) renderDashboard();
          }
        })
        .catch(() => {});
    }
  }
  if (!alertH)
    alertH = '<p style="color:var(--c-verde,#2c6e49);text-align:center;padding:20px;font-weight:600">Nessun avviso</p>';
  alertEl.innerHTML = alertH;
  // ULTIME REGISTRAZIONI
  const recEl = document.getElementById('dash-recenti-list');
  // le ultime INSERITE (created_at; quelle appena salvate in questa sessione non l hanno ancora
  // e vengono prima), non le piu avanti nel tempo: una malattia futura di 8 giorni riempiva
  // l elenco con 8 righe uguali (A24). Le righe «un giorno per riga» di un periodo: una sola.
  const _visti = new Set();
  const ultimi = _rd
    .slice()
    .sort((a, b) => String(b.created_at || '9999').localeCompare(String(a.created_at || '9999')))
    .filter((e) => {
      const k = e.nome + '|' + e.tipo + '|' + e.testo;
      if (_visti.has(k)) return false;
      _visti.add(k);
      return true;
    })
    .slice(0, 8);
  recEl.innerHTML = ultimi.length
    ? ultimi
        .map((e) => {
          const d = new Date(e.data);
          const ne = _jsArg(e.nome);
          const gdS = _giornataRegistrazione(e);
          const gdD = gdS !== giornoDi(e.data);
          const gdDt = gdD ? new Date(gdS + 'T12:00:00') : null;
          const gdB = gdD
            ? '<span class="mini-badge" style="background:var(--accent2)">GD ' +
              gdDt.getDate() +
              '.' +
              String(gdDt.getMonth() + 1).padStart(2, '0') +
              '</span>'
            : '';
          return (
            '<div style="padding:6px 0;border-bottom:1px solid var(--line);display:flex;align-items:center;gap:8px;font-size:var(--fs-md,.875rem)"><span style="color:var(--muted);font-size:var(--fs-sm,.8125rem);min-width:78px">' +
            // il giorno: sono in ordine di inserimento, con la sola ora sembravano in disordine
            d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' }).replace('/', '.') +
            ' ' +
            d.toLocaleTimeString('it-IT', {
              hour: '2-digit',
              minute: '2-digit',
            }) +
            '</span><span class="mini-badge" style="background:' +
            getColore(e.tipo) +
            '">' +
            escP(e.tipo) +
            '</span>' +
            gdB +
            '<span class="entry-name" onclick="apriProfilo(\'' +
            ne +
            '\')"><strong>' +
            escP(e.nome) +
            '</strong></span> <span style="color:var(--muted);flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' +
            escP(e.testo.substring(0, 40)) +
            '</span></div>'
          );
        })
        .join('')
    : '<p style="color:var(--muted);text-align:center;padding:20px">Nessuna registrazione</p>';
  // MAISON OGGI
  const mEl = document.getElementById('dash-maison-content');
  const maisonOggiRighe = _rm.filter((r) => r.data_giornata === oggi);
  if (maisonOggiRighe.length) {
    const byN = {};
    maisonOggiRighe.forEach((r) => {
      byN[r.nome] = (byN[r.nome] || 0) + parseFloat(r.costo || 0);
    });
    const sorted = Object.entries(byN).sort((a, b) => b[1] - a[1]);
    mEl.innerHTML =
      sorted
        .map(([n, c]) => {
          const ne = _jsArg(n);
          return (
            '<div style="padding:5px 0;border-bottom:1px solid var(--line);display:flex;justify-content:space-between;font-size:var(--fs-md,.875rem)"><span class="entry-name" onclick="apriDettaglioMaison(\'' +
            ne +
            '\')">' +
            escP(n) +
            '</span><strong>' +
            fmtCHF(c) +
            ' CHF</strong></div>'
          );
        })
        .join('') +
      '<div style="padding:8px 0;display:flex;justify-content:space-between;font-weight:700;color:var(--accent2)"><span>Totale</span><span>CHF ' +
      fmtCHF(maisonOggi) +
      '</span></div>';
  } else {
    mEl.innerHTML = '<p style="color:var(--muted);text-align:center;padding:20px">Nessun dato Maison oggi</p>';
  }
  // Visibilita widget Dashboard in base alle impostazioni admin
  const dashMaison = document.getElementById('dash-maison');
  // il riquadro solo quando oggi c e qualcosa: vuoto occupava mezzo schermo
  if (dashMaison) dashMaison.style.display = isVis('maison') && maisonOggiRighe.length ? '' : 'none';
  const dashTodo = document.getElementById('dash-todo');
  // note, compleanni e rapporti restano anche a chi non ha promemoria o avvisi di cassa
  if (dashTodo) dashTodo.style.display = '';
  const dashAlerts = document.getElementById('dash-alerts');
  if (dashAlerts) dashAlerts.style.display = '';
  // i report stanno in Statistiche: chi non vede quella pagina li tiene qui
  const dashRep = document.getElementById('dash-report');
  if (dashRep) dashRep.hidden = isVis('statistiche');
  // PIANO: una riga di richiamo agli avvisi del piano (il dettaglio e nella scheda
  // Piano > Avvisi)
  _dashRigaAvvisiPiano();
  _dashDomaniScoperti();
}
function _dashVaiAvvisi() {
  const b = document.getElementById('dash-alerts');
  if (!b) return;
  b.scrollIntoView({ behavior: 'smooth', block: 'center' });
  b.classList.add('dash-lampo');
  setTimeout(() => b.classList.remove('dash-lampo'), 1600);
}
// DOMANI MANCA QUALCUNO? Stesso conto della riga «Al lavoro» del calendario: posti del fabbisogno
// scoperti, turno per turno; chi e malato nel Diario non conta anche se ha ancora il turno
async function _dashDomaniScoperti() {
  try {
    if (typeof _pianoGiornoAlLavoro !== 'function' || !pianoTabVisibile('calendario') || !isVis('piano')) return;
    const rep = currentReparto;
    if (typeof pianoTurniCache !== 'undefined' && !pianoTurniCache.length) await _pianoCaricaCfg();
    const d = dataLocaleISO(new Date(new Date(getGiornataCasino() + 'T12:00:00').getTime() + 86400000));
    const [tutte, fabb] = await Promise.all([
      secGet('piano?data=eq.' + d + '&limit=1000'),
      secGet('piano_fabbisogni?data=eq.' + d + '&reparto_dip=eq.' + rep + '&limit=200'),
    ]);
    if (rep !== currentReparto || !fabb || !fabb.length || _pianoReparto() !== rep) return;
    // stesse celle del calendario (_pianoCaricaMeseSettore): quelle del settore, quelle dei suoi
    // scritte altrove e chi copre un posto di qui dal piano di un altro settore
    const suoi = new Set(collaboratoriCache.filter((c) => _pianoAppartieneAlReparto(c, rep)).map((c) => c.nome));
    const attivi = pianoTurniCache.filter((t) => t.attivo !== false);
    const soloQui = (cod) =>
      attivi.some((t) => t.codice === cod && _repartoDi(t) === rep) &&
      !attivi.some((t) => t.codice === cod && _repartoDi(t) !== rep);
    const righe = (tutte || []).filter(
      (r) =>
        _repartoDi(r) === rep ||
        suoi.has(r.collaboratore) ||
        (soloQui(r.codice) && !_pianoFuoriDaSettore(r.collaboratore, rep)),
    );
    const ym = d.substring(0, 7);
    const assenti = Object.assign({}, _pianoNdMese(ym), _pianoMalattieMese(ym));
    const o = _pianoGiornoAlLavoro(righe, fabb, 31, assenti)[parseInt(d.substring(8))];
    const vecchia = document.getElementById('dash-domani-scoperti');
    if (vecchia) vecchia.remove();
    const el = document.getElementById('dash-alert-list');
    if (!o || !o.mancano.length || !el) return;
    const scoperti = Object.keys(o.vuole)
      .map((c) => [c, o.vuole[c] - (o.ass[c] || 0)])
      .filter((x) => x[1] > 0);
    const n = scoperti.reduce((t, x) => t + x[1], 0);
    if (el.firstElementChild && el.firstElementChild.tagName === 'P') el.innerHTML = '';
    el.insertAdjacentHTML(
      'afterbegin',
      '<div class="dash-riga" id="dash-domani-scoperti"><i class="dash-punto"></i><span><strong>Domani ' +
        (n === 1 ? 'manca 1 persona' : 'mancano ' + n + ' persone') +
        '</strong> · ' +
        escP(scoperti.map((x) => x[0] + (x[1] > 1 ? ' (' + x[1] + ')' : '')).join(', ')) +
        '</span><button type="button" class="btn-secondario fz-btn-piccolo" onclick="_dashApriDomani(\'' +
        d +
        '\')">Apri il calendario</button></div>',
    );
  } catch (e) {
    console.warn('[home] domani', e);
  }
}
function _dashApriDomani(d) {
  _pianoMeseSel = d.substring(0, 7);
  if (typeof _pianoVaiAlSettore === 'function') _pianoVaiAlSettore(currentReparto);
  _pianoTab = 'calendario';
  switchPage('piano');
}
async function _dashRigaAvvisiPiano() {
  try {
    if (typeof _pianoAvvisiConteggioHome !== 'function' || typeof pianoTabVisibile !== 'function') return;
    if (!pianoTabVisibile('avvisi') || (typeof isVis === 'function' && !isVis('piano'))) return;
    if (typeof pianoRegoleCache !== 'undefined' && !pianoRegoleCache.length && typeof _pianoCaricaCfg === 'function')
      await _pianoCaricaCfg();
    const n = await _pianoAvvisiConteggioHome(currentReparto);
    const el = document.getElementById('dash-alert-list');
    if (!el || !n) return;
    const vecchia = document.getElementById('dash-avvisi-piano');
    if (vecchia) vecchia.remove();
    const riga = document.createElement('div');
    riga.id = 'dash-avvisi-piano';
    riga.className = 'dash-riga';
    riga.innerHTML =
      '<i class="dash-punto"></i><span><strong>Piano</strong> · ' +
      n +
      (n === 1 ? ' settimana' : ' settimane') +
      ' con ore lavorate oltre il massimo</span><button type="button" class="btn-secondario fz-btn-piccolo">Apri gli avvisi</button>';
    riga.querySelector('button').onclick = () => {
      switchPage('piano');
      setTimeout(() => pianoCambiaTab('avvisi'), 300);
    };
    if (el.firstElementChild && el.firstElementChild.tagName === 'P') el.innerHTML = '';
    el.insertBefore(riga, el.firstChild);
    const box = document.getElementById('dash-alerts');
    if (box) box.style.display = '';
  } catch (e) {}
}
var _dashSettOffset = 0;
function navigaDashSettimana(dir) {
  _dashSettOffset += dir;
  renderDashSettimanaOnly();
}
function renderDashSettimanaOnly() {
  _renderDashSettimana(getDatiReparto(), getMaisonRepartoExpanded());
}
function _renderDashSettimana(_rd, _rm) {
  const sett = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i + _dashSettOffset * 7);
    sett.push(
      d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'),
    );
  }
  const titEl = document.getElementById('dash-sett-titolo');
  if (titEl) {
    if (_dashSettOffset === 0) titEl.textContent = 'Andamento settimanale';
    else {
      const d0 = new Date(sett[0] + 'T12:00:00'),
        d6 = new Date(sett[6] + 'T12:00:00');
      titEl.textContent =
        d0.getDate() +
        ' ' +
        MESI[d0.getMonth()] +
        ' · ' +
        d6.getDate() +
        ' ' +
        MESI[d6.getMonth()] +
        ' ' +
        d6.getFullYear();
    }
  }
  const regPerGiorno = sett.map((ds) => _rd.filter((e) => _giornataRegistrazione(e) === ds).length);
  const maisonPerGiorno = sett.map((ds) =>
    _rm.filter((r) => r.data_giornata === ds).reduce((s, r) => s + parseFloat(r.costo || 0), 0),
  );
  renderChart(
    'chart-dash-settimana',
    'bar',
    {
      labels: sett.map((ds) => {
        const d = new Date(ds + 'T12:00:00');
        return d.getDate() + ' ' + MESI[d.getMonth()];
      }),
      datasets: [
        {
          label: 'Registrazioni',
          data: regPerGiorno,
          backgroundColor: 'rgba(26,74,122,0.7)',
          borderRadius: 4,
          yAxisID: 'y',
        },
        {
          label: 'Maison CHF',
          data: maisonPerGiorno,
          backgroundColor: 'rgba(184,134,11,0.4)',
          borderRadius: 4,
          type: 'line',
          borderColor: '#b8860b',
          tension: 0.3,
          pointRadius: 4,
          yAxisID: 'y1',
        },
      ],
    },
    {
      plugins: { legend: { position: 'top' } },
      scales: {
        y: {
          beginAtZero: true,
          position: 'left',
          title: { display: true, text: 'Registrazioni' },
        },
        y1: {
          beginAtZero: true,
          position: 'right',
          grid: { drawOnChartArea: false },
          title: { display: true, text: 'Maison CHF' },
        },
      },
    },
  );
}

// ========================
// REPORT CONFIG MODAL
// ========================
// anni che si possono scegliere: da gennaio a marzo si propone quello appena finito
function _reportAnni() {
  const a = _getAnnoCorrente();
  return { anni: [a, a - 1, a - 2], scelto: new Date().getMonth() < 3 ? a - 1 : a };
}
// formato 'csv' (solo annuale): si sceglie l'anno, le sezioni non servono
function apriReportConfig(tipo, formato) {
  const csv = formato === 'csv';
  const an = _reportAnni();
  var mc = document.getElementById('pwd-modal-content');
  var sez = [
    { key: 'panoramica', label: 'Panoramica', checked: true },
    { key: 'cassa', label: 'Differenze Cassa', checked: true },
    { key: 'maison', label: 'Costi Maison', checked: true },
    { key: 'spese_extra', label: 'Spese Extra', checked: true },
    { key: 'regali', label: 'Regali', checked: true },
    { key: 'moduli', label: 'Moduli Disciplinari', checked: true },
    { key: 'promemoria', label: 'Promemoria', checked: true },
    {
      key: 'registrazioni',
      label: 'Registrazioni dettagliate',
      checked: false,
    },
  ];
  mc.innerHTML =
    '<h3>Report ' +
    (tipo === 'settimanale' ? 'Settimanale' : 'Annuale') +
    '</h3>' +
    (tipo === 'annuale'
      ? '<div class="pwd-field"><label for="report-anno">Anno</label><select id="report-anno">' +
        an.anni.map((x) => '<option' + (x === an.scelto ? ' selected' : '') + '>' + x + '</option>').join('') +
        '</select></div>'
      : '') +
    (csv ? '' : '<p style="color:var(--muted);margin-bottom:14px">Scegli le sezioni da includere:</p>') +
    '<div id="report-sez-list" style="display:' +
    (csv ? 'none' : 'flex') +
    ';flex-direction:column;gap:8px">' +
    sez
      .map(function (s) {
        return (
          '<label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:var(--fs-md,.875rem)"><input type="checkbox" id="rep-sez-' +
          s.key +
          '" ' +
          (s.checked ? 'checked' : '') +
          ' style="width:18px;height:18px"> ' +
          s.label +
          '</label>'
        );
      })
      .join('') +
    '</div><div class="pwd-modal-btns" style="margin-top:18px"><button class="btn-modal-cancel" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">Annulla</button><button class="btn-modal-ok" onclick="eseguiReport(\'' +
    tipo +
    "','" +
    (csv ? 'csv' : 'pdf') +
    '\')">Genera ' +
    (csv ? 'CSV' : 'PDF') +
    '</button></div>';
  document.getElementById('pwd-modal').classList.remove('hidden');
}
function _getReportSez() {
  var sez = {};
  ['panoramica', 'cassa', 'maison', 'spese_extra', 'regali', 'moduli', 'promemoria', 'registrazioni'].forEach(
    function (k) {
      var cb = document.getElementById('rep-sez-' + k);
      sez[k] = cb ? cb.checked : true;
    },
  );
  return sez;
}
function eseguiReport(tipo, formato) {
  const anno = parseInt((document.getElementById('report-anno') || {}).value) || _reportAnni().scelto;
  if (formato === 'csv') {
    document.getElementById('pwd-modal').classList.add('hidden');
    return generaReportAnnualeCSV(anno);
  }
  const sez = _getReportSez();
  // nessuna sezione scelta: prima usciva un PDF vuoto senza dire niente (A26)
  if (!Object.values(sez).some(Boolean)) {
    toastErrore('Scegli almeno una sezione del report');
    return;
  }
  document.getElementById('pwd-modal').classList.add('hidden');
  if (tipo === 'settimanale') generaReportSettimanale(_getReportSez());
  else generaReportAnnuale(sez, anno);
}
// ========================
// REPORT SETTIMANALE PDF
// ========================
async function generaReportSettimanale(sez) {
  if (!sez)
    sez = {
      panoramica: true,
      cassa: true,
      maison: true,
      spese_extra: true,
      regali: true,
      moduli: true,
      promemoria: true,
      registrazioni: false,
    };
  if (!window.jspdf) {
    toast('Caricamento PDF...');
    if (!(await caricaJsPDF())) {
      toastErrore('Non riesco a preparare il PDF: controlla la connessione internet e riprova');
      return;
    }
  }
  const now = new Date();
  const sett = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    sett.push(
      d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'),
    );
  }
  const dalLabel = new Date(sett[0] + 'T12:00:00').toLocaleDateString('it-IT'),
    alLabel = new Date(sett[6] + 'T12:00:00').toLocaleDateString('it-IT');
  const settData = getDatiReparto().filter((e) => giornoDi(e.data) >= sett[0] && giornoDi(e.data) <= sett[6]);
  const settMaison = getMaisonRepartoExpanded().filter((r) => r.data_giornata >= sett[0] && r.data_giornata <= sett[6]);
  const settModuli = getModuliReparto().filter((m) => giornoDi(m.created_at || m.data_modulo) >= sett[0]);
  const settPM = promemoriaCache.filter(
    (p) =>
      (!p.reparto_dip || p.reparto_dip === currentReparto) && p.data_scadenza >= sett[0] && p.data_scadenza <= sett[6],
  );
  try {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF('portrait', 'mm', 'a4');
    const pw = doc.internal.pageSize.getWidth();
    const mx = 16;
    let y = 14;
    identitaLogoPdf(doc, pw / 2, y, 40, 22.5, true);
    y += 28;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text('Report Settimanale', pw / 2, y, { align: 'center' });
    y += 7;
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100);
    doc.text(dalLabel + ' · ' + alLabel + ' · ' + identita().azienda, pw / 2, y, {
      align: 'center',
    });
    y += 10;
    doc.setTextColor(0);
    // PANORAMICA
    const totMaison = settMaison.reduce((s, r) => s + parseFloat(r.costo || 0), 0);
    if (sez.panoramica) {
      const nErr = settData.filter((e) => e.tipo === nomeCorrente('Errore')).length;
      const nMal = _contaTotaleMalattie(getDatiReparto(), nomeCorrente('Malattia'), sett[0], sett[6]);
      const nAllin = settModuli.filter((m) => m.tipo === 'allineamento').length;
      const nRdi = settModuli.filter((m) => m.tipo === 'rdi').length;
      const nApprMod = settModuli.filter((m) => m.tipo === 'apprezzamento').length;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text('Panoramica', mx, y);
      y += 2;
      doc.autoTable({
        theme: 'grid',
        startY: y,
        margin: { left: mx, right: mx },
        body: [
          ['Registrazioni', settData.length],
          ['Errori', nErr],
          ['Malattie', nMal],
          ['Costi Maison', 'CHF ' + fmtCHF(totMaison)],
          ['Allineamenti generati', nAllin],
          ['Apprezzamenti (moduli)', nApprMod],
          ['RDI generati', nRdi],
        ],
        theme: 'grid',
        styles: {
          lineColor: [220, 215, 205],
          lineWidth: 0.15,
          fontSize: 9,
          cellPadding: 3,
        },
        columnStyles: {
          0: { fontStyle: 'bold', cellWidth: 80 },
          1: { halign: 'center' },
        },
        alternateRowStyles: { fillColor: [250, 247, 242] },
      });
      y = doc.lastAutoTable.finalY + 8;
    }
    // DIFFERENZE CASSA
    if (sez.cassa) {
      const errCassa = settData.filter(
        (e) => e.tipo === nomeCorrente('Errore') && e.reparto === 'Cassa' && parseFloat(e.importo) > 0,
      );
      if (errCassa.length) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.text('Differenze Cassa', mx, y);
        y += 2;
        doc.autoTable({
          theme: 'grid',
          startY: y,
          margin: { left: mx, right: mx },
          head: [['Data', 'Collaboratore', 'Importo']],
          body: errCassa.map((e) => {
            const d = new Date(e.data);
            const _is = importoConSegno(e);
            return [
              d.toLocaleDateString('it-IT'),
              e.nome,
              (_is ? _is.txt : fmtCHF(e.importo)) + ' ' + (e.valuta || 'CHF'),
            ];
          }),
          headStyles: { fillColor: [192, 57, 43] },
          styles: {
            lineColor: [220, 215, 205],
            lineWidth: 0.15,
            fontSize: 9,
            cellPadding: 3,
          },
          alternateRowStyles: { fillColor: [250, 247, 242] },
        });
        y = doc.lastAutoTable.finalY + 8;
      }
    }
    // COSTI MAISON
    if (sez.maison && settMaison.length) {
      const byN = {};
      settMaison.forEach((r) => {
        if (!byN[r.nome]) byN[r.nome] = { tot: 0, visite: 0 };
        byN[r.nome].tot += parseFloat(r.costo || 0);
        byN[r.nome].visite++;
      });
      const top10 = Object.entries(byN)
        .sort((a, b) => b[1].tot - a[1].tot)
        .slice(0, 10);
      if (y + 30 > doc.internal.pageSize.getHeight() - 20) {
        doc.addPage();
        y = 16;
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text('Top Clienti Maison', mx, y);
      y += 2;
      doc.autoTable({
        theme: 'grid',
        startY: y,
        margin: { left: mx, right: mx },
        head: [['Cliente', 'Visite', 'Totale CHF']],
        body: top10.map(([n, d]) => [n, d.visite, fmtCHF(d.tot)]),
        foot: [['TOTALE', '', 'CHF ' + fmtCHF(totMaison)]],
        headStyles: { fillColor: [184, 134, 11] },
        footStyles: {
          fillColor: [245, 243, 238],
          textColor: [0, 0, 0],
          fontStyle: 'bold',
        },
        styles: {
          lineColor: [220, 215, 205],
          lineWidth: 0.15,
          fontSize: 9,
          cellPadding: 3,
        },
        columnStyles: { 1: { halign: 'center' }, 2: { halign: 'right' } },
        alternateRowStyles: { fillColor: [250, 247, 242] },
      });
      y = doc.lastAutoTable.finalY + 8;
    }
    // MODULI
    if (sez.moduli) {
      const settModAll = [...settModuli];
      if (settModAll.length) {
        if (y + 20 > doc.internal.pageSize.getHeight() - 20) {
          doc.addPage();
          y = 16;
        }
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.text('Moduli Disciplinari', mx, y);
        y += 2;
        doc.autoTable({
          theme: 'grid',
          startY: y,
          margin: { left: mx, right: mx },
          head: [['Tipo', 'Collaboratore', 'Data', 'Resp.']],
          body: settModAll.map((m) => [
            m.tipo.charAt(0).toUpperCase() + m.tipo.slice(1),
            m.collaboratore,
            m.data_modulo || '',
            m.resp_settore || '',
          ]),
          headStyles: { fillColor: [26, 18, 8] },
          styles: {
            lineColor: [220, 215, 205],
            lineWidth: 0.15,
            fontSize: 9,
            cellPadding: 3,
          },
          alternateRowStyles: { fillColor: [250, 247, 242] },
        });
        y = doc.lastAutoTable.finalY + 8;
      }
    }
    // PROMEMORIA
    if (sez.promemoria && settPM.length) {
      if (y + 20 > doc.internal.pageSize.getHeight() - 20) {
        doc.addPage();
        y = 16;
      }
      const pmFatti = settPM.filter((p) => p.completata).length,
        pmScad = settPM.filter((p) => !p.completata && p.data_scadenza <= sett[6]).length;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text('Promemoria', mx, y);
      y += 2;
      doc.autoTable({
        theme: 'grid',
        startY: y,
        margin: { left: mx, right: mx },
        head: [['Titolo', 'Scadenza', 'Assegnato', 'Stato']],
        body: settPM.map((p) => [
          p.titolo,
          p.data_scadenza ? p.data_scadenza.split('-').reverse().join('.') : '',
          !p.assegnato_a || p.assegnato_a === 'tutti' ? 'Tutti' : p.assegnato_a,
          p.completata ? 'Completato' + (p.completata_da ? ' da ' + p.completata_da : '') : 'In corso',
        ]),
        headStyles: { fillColor: [142, 68, 173] },
        styles: {
          lineColor: [220, 215, 205],
          lineWidth: 0.15,
          fontSize: 9,
          cellPadding: 3,
        },
        alternateRowStyles: { fillColor: [250, 247, 242] },
      });
      y = doc.lastAutoTable.finalY + 8;
    }
    // Spese Extra
    if (sez.spese_extra) {
      const settSE = getSpeseReparto().filter((r) => r.data_spesa >= sett[0] && r.data_spesa <= sett[6]);
      if (settSE.length) {
        const totSE = settSE.reduce((s, r) => s + parseFloat(r.importo || 0), 0);
        if (y + 20 > doc.internal.pageSize.getHeight() - 20) {
          doc.addPage();
          y = 16;
        }
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.text('Spese Extra (CHF ' + fmtCHF(totSE) + ')', mx, y);
        y += 2;
        doc.autoTable({
          theme: 'grid',
          startY: y,
          margin: { left: mx, right: mx },
          head: [['Data', 'Beneficiario', 'Tipo', 'Luogo', 'CHF']],
          body: settSE.map((r) => [
            new Date(r.data_spesa + 'T12:00:00').toLocaleDateString('it-IT'),
            r.beneficiario,
            SE_TIPI_LABEL[r.tipo] || r.tipo,
            r.luogo || '',
            fmtCHF(r.importo),
          ]),
          headStyles: { fillColor: [41, 128, 185] },
          styles: {
            lineColor: [220, 215, 205],
            lineWidth: 0.15,
            fontSize: 9,
            cellPadding: 3,
          },
          columnStyles: { 4: { halign: 'right' } },
          alternateRowStyles: { fillColor: [250, 247, 242] },
        });
        y = doc.lastAutoTable.finalY + 8;
      }
    }
    // Regali
    if (sez.regali) {
      const settReg = getRegaliReparto().filter(
        (r) => (r.data_regalo || '') >= sett[0] && (r.data_regalo || '') <= sett[6],
      );
      if (settReg.length) {
        const totReg = settReg.reduce((s, r) => s + parseFloat(r.importo || 0), 0);
        if (y + 20 > doc.internal.pageSize.getHeight() - 20) {
          doc.addPage();
          y = 16;
        }
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.text('Regali' + (totReg ? ' (CHF ' + fmtCHF(totReg) + ')' : ''), mx, y);
        y += 2;
        doc.autoTable({
          theme: 'grid',
          startY: y,
          margin: { left: mx, right: mx },
          head: [['Data', 'Cliente', 'Descrizione', 'CHF']],
          body: settReg.map((r) => [
            new Date((r.data_regalo || r.created_at) + 'T12:00:00').toLocaleDateString('it-IT'),
            r.nome,
            r.descrizione || '',
            r.importo ? fmtCHF(r.importo) : '-',
          ]),
          headStyles: { fillColor: [139, 105, 20] },
          styles: {
            lineColor: [220, 215, 205],
            lineWidth: 0.15,
            fontSize: 9,
            cellPadding: 3,
          },
          alternateRowStyles: { fillColor: [250, 247, 242] },
        });
        y = doc.lastAutoTable.finalY + 8;
      }
    }
    // Footer
    const tp = doc.internal.getNumberOfPages();
    for (let i = 1; i <= tp; i++) {
      doc.setPage(i);
      doc.setFontSize(7);
      doc.setTextColor(150);
      doc.text(
        identita().azienda + ' · Report ' + dalLabel + ' / ' + alLabel + ' · Pag. ' + i + '/' + tp,
        mx,
        doc.internal.pageSize.getHeight() - 8,
      );
    }
    mostraPdfPreview(
      doc,
      'report_settimanale_' + dalLabel.replace(/\//g, '-') + '_' + alLabel.replace(/\//g, '-') + '.pdf',
      'Report Settimanale',
    );
  } catch (e) {
    console.error(e);
    toast('Errore PDF: ' + e.message);
  }
}

// REPORT SETTIMANALE CSV
function generaReportSettimanaleCSV() {
  const sett = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    sett.push(
      d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'),
    );
  }
  const dalL = new Date(sett[0] + 'T12:00:00').toLocaleDateString('it-IT'),
    alL = new Date(sett[6] + 'T12:00:00').toLocaleDateString('it-IT');
  const settData = getDatiReparto().filter((e) => giornoDi(e.data) >= sett[0] && giornoDi(e.data) <= sett[6]);
  const settMaison = getMaisonRepartoExpanded().filter((r) => r.data_giornata >= sett[0] && r.data_giornata <= sett[6]);
  const settSE = getSpeseReparto().filter((r) => r.data_spesa >= sett[0] && r.data_spesa <= sett[6]);
  const rows = [
    ['REPORT SETTIMANALE ' + dalL + ' - ' + alL],
    [''],
    ['REGISTRAZIONI'],
    ['Data', 'Ora', 'Collaboratore', 'Tipo', 'Descrizione'],
  ];
  settData.forEach((e) => {
    const d = new Date(e.data);
    rows.push([
      d.toLocaleDateString('it-IT'),
      d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }),
      e.nome,
      e.tipo,
      e.testo.replace(/\n/g, ' '),
    ]);
  });
  rows.push([''], ['COSTI MAISON'], ['Data', 'Cliente', 'PX', 'Costo CHF', 'Tipo']);
  settMaison.forEach((r) => {
    rows.push([
      new Date(r.data_giornata + 'T12:00:00').toLocaleDateString('it-IT'),
      r.nome,
      r.px,
      r.costo,
      r.tipo_buono || '',
    ]);
  });
  if (settSE.length) {
    rows.push([''], ['SPESE EXTRA'], ['Data', 'Beneficiario', 'Tipo', 'Luogo', 'CHF']);
    settSE.forEach((r) => {
      rows.push([
        new Date(r.data_spesa + 'T12:00:00').toLocaleDateString('it-IT'),
        r.beneficiario,
        SE_TIPI_LABEL[r.tipo] || r.tipo,
        r.luogo || '',
        r.importo,
      ]);
    });
  }
  const blob = new Blob(
    ['\uFEFF' + rows.map((r) => r.map((c) => '"' + String(c || '').replace(/"/g, '""') + '"').join(';')).join('\n')],
    { type: 'text/csv;charset=utf-8' },
  );
  Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(blob),
    download: 'report_settimanale_' + dalL.replace(/\//g, '-') + '_' + alL.replace(/\//g, '-') + '.csv',
  }).click();
  toast('Report settimanale CSV esportato!');
}

// REPORT ANNUALE
function _getAnnoCorrente() {
  return new Date().getFullYear();
}
// Le righe della Maison e delle spese a cui il nome e stato tolto contano nei totali
// (31/12/2026: prima i loro franchi sparivano dal report)
async function _getDatiAnno(anno) {
  // il Diario tiene in memoria solo gli ultimi mesi: per un anno intero serve tutto l'archivio
  await diarioCaricaTutto();
  const start = anno + '-01-01',
    end = anno + '-12-31';
  const nel = (d) => String(d || '').substring(0, 10) >= start && String(d || '').substring(0, 10) <= end;
  return {
    data: getDatiReparto().filter((e) => giornoDi(e.data) >= start && giornoDi(e.data) <= end),
    maison: getMaisonRepartoExpanded()
      .concat(getMaisonAnonReparto())
      .filter((r) => nel(r.data_giornata)),
    spese: getSpeseReparto()
      .concat(getSpeseAnonReparto())
      .filter((r) => nel(r.data_spesa)),
    regali: getRegaliReparto().filter((r) => nel(r.data_regalo || giornoDi(r.created_at))),
    moduli: getModuliReparto().filter((m) => giornoDi(m.created_at || m.data_modulo).startsWith(anno + '-')),
    promemoria: promemoriaCache.filter(
      (p) => (!p.reparto_dip || p.reparto_dip === currentReparto) && nel(p.data_scadenza),
    ),
  };
}
async function generaReportAnnuale(sez, anno) {
  if (!sez)
    sez = {
      panoramica: true,
      cassa: true,
      maison: true,
      spese_extra: true,
      regali: true,
      moduli: true,
      promemoria: true,
      registrazioni: false,
    };
  if (!window.jspdf) {
    toast('Caricamento PDF...');
    if (!(await caricaJsPDF())) {
      toastErrore('Non riesco a preparare il PDF: controlla la connessione internet e riprova');
      return;
    }
  }
  anno = anno || _reportAnni().scelto;
  let d;
  try {
    d = await _getDatiAnno(anno);
  } catch (e) {
    return toastErrore('Report non creato: archivio non letto (' + ((e && e.message) || e) + ')');
  }
  const nErr = d.data.filter((e) => e.tipo === nomeCorrente('Errore')).length;
  const nMal = _rdGiorniMalattia(getDatiReparto(), anno + '-01', anno + '-12');
  const totMaison = d.maison.reduce((s, r) => s + parseFloat(r.costo || 0), 0);
  const totSE = d.spese.reduce((s, r) => s + parseFloat(r.importo || 0), 0);
  try {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF('portrait', 'mm', 'a4');
    const pw = doc.internal.pageSize.getWidth();
    const mx = 16;
    let y = 14;
    identitaLogoPdf(doc, pw / 2, y, 40, 22.5, true);
    y += 28;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.text('Report Annuale ' + anno, pw / 2, y, { align: 'center' });
    y += 7;
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100);
    doc.text(identita().azienda, pw / 2, y, { align: 'center' });
    y += 10;
    doc.setTextColor(0);
    if (sez.panoramica) {
      // Panoramica
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text('Panoramica', mx, y);
      y += 2;
      doc.autoTable({
        theme: 'grid',
        startY: y,
        margin: { left: mx, right: mx },
        body: [
          ['Registrazioni totali', d.data.length],
          ['Errori', nErr],
          ['Malattie', nMal],
          ['Apprezzamenti (moduli)', d.moduli.filter((m) => m.tipo === 'apprezzamento').length],
          ['Costi Maison totali', 'CHF ' + fmtCHF(totMaison)],
          ['Spese Extra totali', 'CHF ' + fmtCHF(totSE)],
          ['Totale complessivo (Maison+Extra)', 'CHF ' + fmtCHF(totMaison + totSE)],
          ['Allineamenti', d.moduli.filter((m) => m.tipo === 'allineamento').length],
          ['RDI', d.moduli.filter((m) => m.tipo === 'rdi').length],
        ],
        theme: 'grid',
        styles: {
          lineColor: [220, 215, 205],
          lineWidth: 0.15,
          fontSize: 9,
          cellPadding: 3,
        },
        columnStyles: {
          0: { fontStyle: 'bold', cellWidth: 90 },
          1: { halign: 'center' },
        },
        alternateRowStyles: { fillColor: [250, 247, 242] },
      });
      y = doc.lastAutoTable.finalY + 8;
      // Riepilogo mensile
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text('Riepilogo per mese', mx, y);
      y += 2;
      const mesiBody = [];
      for (let m = 0; m < 12; m++) {
        const ms = anno + '-' + String(m + 1).padStart(2, '0');
        const mData = d.data.filter((e) => giornoDi(e.data).startsWith(ms));
        const mMaison = d.maison.filter((r) => r.data_giornata.startsWith(ms));
        const mSE = d.spese.filter((r) => r.data_spesa.startsWith(ms));
        if (mData.length || mMaison.length || mSE.length)
          mesiBody.push([
            MESI_FULL[m],
            mData.length,
            mData.filter((e) => e.tipo === nomeCorrente('Errore')).length,
            mMaison.reduce((s, r) => s + parseFloat(r.costo || 0), 0).toFixed(0),
            mSE.reduce((s, r) => s + parseFloat(r.importo || 0), 0).toFixed(0),
          ]);
      }
      if (mesiBody.length) {
        doc.autoTable({
          theme: 'grid',
          startY: y,
          margin: { left: mx, right: mx },
          head: [['Mese', 'Registr.', 'Errori', 'Maison CHF', 'Extra CHF']],
          body: mesiBody,
          headStyles: { fillColor: [26, 18, 8] },
          styles: {
            lineColor: [220, 215, 205],
            lineWidth: 0.15,
            fontSize: 9,
            cellPadding: 3,
          },
          columnStyles: {
            1: { halign: 'center' },
            2: { halign: 'center' },
            3: { halign: 'right' },
            4: { halign: 'right' },
          },
          alternateRowStyles: { fillColor: [250, 247, 242] },
        });
        y = doc.lastAutoTable.finalY + 8;
      }
    }
    // Top clienti maison
    if (sez.maison && d.maison.length) {
      const byN = {};
      d.maison.forEach((r) => {
        const chi = r.nome || 'Senza nome (tolto dalla conservazione dati)';
        if (!byN[chi]) byN[chi] = 0;
        byN[chi] += parseFloat(r.costo || 0);
      });
      const top15 = Object.entries(byN)
        // i totali senza nome in fondo: non sono un cliente
        .sort((a, b) => /^Senza nome/.test(a[0]) - /^Senza nome/.test(b[0]) || b[1] - a[1])
        .filter((x, i) => i < 15 || /^Senza nome/.test(x[0]));
      if (y + 30 > doc.internal.pageSize.getHeight() - 20) {
        doc.addPage();
        y = 16;
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text('Top 15 Clienti Maison', mx, y);
      y += 2;
      doc.autoTable({
        theme: 'grid',
        startY: y,
        margin: { left: mx, right: mx },
        head: [['Cliente', 'Totale CHF']],
        body: top15.map(function (x) {
          return [x[0], fmtCHF(x[1])];
        }),
        headStyles: { fillColor: [184, 134, 11] },
        styles: {
          lineColor: [220, 215, 205],
          lineWidth: 0.15,
          fontSize: 9,
          cellPadding: 3,
        },
        columnStyles: { 1: { halign: 'right' } },
        alternateRowStyles: { fillColor: [250, 247, 242] },
      });
      y = doc.lastAutoTable.finalY + 8;
    }
    // le altre sezioni scelte: una tabella ciascuna
    const gg = (x) => (x ? new Date(String(x).substring(0, 10) + 'T12:00:00').toLocaleDateString('it-IT') : '');
    const tabella = (titolo, testa, corpo, colore) => {
      if (!corpo.length) return;
      if (y + 30 > doc.internal.pageSize.getHeight() - 20) {
        doc.addPage();
        y = 16;
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text(titolo, mx, y);
      doc.autoTable({
        theme: 'grid',
        startY: y + 2,
        margin: { left: mx, right: mx },
        head: [testa],
        body: corpo,
        headStyles: { fillColor: colore },
        styles: { lineColor: [220, 215, 205], lineWidth: 0.15, fontSize: 9, cellPadding: 3 },
        alternateRowStyles: { fillColor: [250, 247, 242] },
      });
      y = doc.lastAutoTable.finalY + 8;
    };
    if (sez.cassa)
      tabella(
        'Differenze Cassa',
        ['Data', 'Collaboratore', 'Importo'],
        d.data
          .filter((e) => e.tipo === nomeCorrente('Errore') && e.reparto === 'Cassa' && parseFloat(e.importo) > 0)
          .map((e) => {
            const x = importoConSegno(e);
            return [gg(giornoDi(e.data)), e.nome, (x ? x.txt : fmtCHF(e.importo)) + ' ' + (e.valuta || 'CHF')];
          }),
        [192, 57, 43],
      );
    if (sez.spese_extra)
      tabella(
        'Spese Extra (CHF ' + fmtCHF(totSE) + ')',
        ['Data', 'Beneficiario', 'Tipo', 'Luogo', 'CHF'],
        d.spese.map((r) => [
          gg(r.data_spesa),
          r.beneficiario || 'Senza nome',
          SE_TIPI_LABEL[r.tipo] || r.tipo,
          r.luogo || '',
          fmtCHF(r.importo),
        ]),
        [41, 128, 185],
      );
    if (sez.regali)
      tabella(
        'Regali',
        ['Data', 'Cliente', 'Descrizione', 'CHF'],
        d.regali.map((r) => [
          gg(r.data_regalo || giornoDi(r.created_at)),
          r.nome,
          r.descrizione || '',
          r.importo ? fmtCHF(r.importo) : '-',
        ]),
        [139, 105, 20],
      );
    if (sez.moduli)
      tabella(
        'Moduli Disciplinari',
        ['Tipo', 'Collaboratore', 'Data', 'Resp.'],
        d.moduli.map((m) => [
          m.tipo.charAt(0).toUpperCase() + m.tipo.slice(1),
          m.collaboratore,
          m.data_modulo || '',
          m.resp_settore || '',
        ]),
        [26, 18, 8],
      );
    if (sez.promemoria)
      tabella(
        'Promemoria',
        ['Titolo', 'Scadenza', 'Assegnato', 'Stato'],
        d.promemoria.map((p) => [
          p.titolo,
          gg(p.data_scadenza),
          !p.assegnato_a || p.assegnato_a === 'tutti' ? 'Tutti' : p.assegnato_a,
          p.completata ? 'Completato' + (p.completata_da ? ' da ' + p.completata_da : '') : 'In corso',
        ]),
        [142, 68, 173],
      );
    if (sez.registrazioni)
      tabella(
        'Registrazioni',
        ['Data', 'Collaboratore', 'Tipo', 'Descrizione'],
        d.data.map((e) => [gg(giornoDi(e.data)), e.nome, e.tipo, String(e.testo || '').replace(/\s+/g, ' ')]),
        [26, 18, 8],
      );
    // Footer
    var tp = doc.internal.getNumberOfPages();
    for (var i = 1; i <= tp; i++) {
      doc.setPage(i);
      doc.setFontSize(7);
      doc.setTextColor(150);
      doc.text(
        identita().azienda + ' · Report Annuale ' + anno + ' · Pag. ' + i + '/' + tp,
        mx,
        doc.internal.pageSize.getHeight() - 8,
      );
    }
    mostraPdfPreview(doc, 'report_annuale_' + anno + '.pdf', 'Report Annuale ' + anno);
  } catch (e) {
    console.error(e);
    toast('Errore PDF: ' + e.message);
  }
}
async function generaReportAnnualeCSV(anno) {
  anno = anno || _reportAnni().scelto;
  let d;
  try {
    d = await _getDatiAnno(anno);
  } catch (e) {
    return toastErrore('Report non creato: archivio non letto (' + ((e && e.message) || e) + ')');
  }
  const rows = [['REPORT ANNUALE ' + anno + ' · ' + identita().azienda], ['']];
  // Riepilogo mensile
  rows.push(['RIEPILOGO MENSILE'], ['Mese', 'Registrazioni', 'Errori', 'Malattie', 'Maison CHF', 'Spese Extra CHF']);
  for (var m = 0; m < 12; m++) {
    var ms = anno + '-' + String(m + 1).padStart(2, '0');
    var mData = d.data.filter(function (e) {
      return giornoDi(e.data).startsWith(ms);
    });
    var mMaison = d.maison.filter(function (r) {
      return r.data_giornata.startsWith(ms);
    });
    var mSE = d.spese.filter(function (r) {
      return r.data_spesa.startsWith(ms);
    });
    rows.push([
      MESI_FULL[m],
      mData.length,
      mData.filter(function (e) {
        return e.tipo === nomeCorrente('Errore');
      }).length,
      _rdGiorniMalattia(getDatiReparto(), ms, ms),
      fmtCHF(
        mMaison.reduce(function (s, r) {
          return s + parseFloat(r.costo || 0);
        }, 0),
      ),
      fmtCHF(
        mSE.reduce(function (s, r) {
          return s + parseFloat(r.importo || 0);
        }, 0),
      ),
    ]);
  }
  // Registrazioni
  rows.push([''], ['REGISTRAZIONI'], ['Data', 'Collaboratore', 'Tipo', 'Descrizione']);
  d.data.forEach(function (e) {
    var dt = new Date(e.data);
    rows.push([dt.toLocaleDateString('it-IT'), e.nome, e.tipo, e.testo.replace(/\n/g, ' ')]);
  });
  // Costi Maison
  rows.push([''], ['COSTI MAISON'], ['Data', 'Cliente', 'PX', 'Costo CHF', 'Tipo']);
  d.maison.forEach(function (r) {
    rows.push([
      new Date(r.data_giornata + 'T12:00:00').toLocaleDateString('it-IT'),
      r.nome || 'Senza nome',
      r.px,
      r.costo,
      r.tipo_buono || '',
    ]);
  });
  // Spese Extra
  if (d.spese.length) {
    rows.push([''], ['SPESE EXTRA'], ['Data', 'Beneficiario', 'Tipo', 'Luogo', 'CHF']);
    d.spese.forEach(function (r) {
      rows.push([
        new Date(r.data_spesa + 'T12:00:00').toLocaleDateString('it-IT'),
        r.beneficiario || 'Senza nome',
        SE_TIPI_LABEL[r.tipo] || r.tipo,
        r.luogo || '',
        r.importo,
      ]);
    });
  }
  var blob = new Blob(
    [
      '\uFEFF' +
        rows
          .map(function (r) {
            return r
              .map(function (c) {
                return '"' + String(c || '').replace(/"/g, '""') + '"';
              })
              .join(';');
          })
          .join('\n'),
    ],
    { type: 'text/csv;charset=utf-8' },
  );
  Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(blob),
    download: 'report_annuale_' + anno + '.csv',
  }).click();
  toast('Report annuale CSV esportato!');
}

// ========================

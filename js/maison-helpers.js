/**
 * Diario Collaboratori · Casino Lugano SA
 * © 2026 Suisse Prestige Sagl, Via Rinaldo Simen 18, 6900 Lugano, Svizzera. Tutti i diritti riservati.
 * Uso consentito solo con licenza (vedi il file LICENZA).
 * File: maison-helpers.js
 * Maison: import, parser nomi, helpers
 */

function _completaNomeDaBudget(input) {
  const inp = (input || '').trim();
  if (!inp) return { nome: '', candidates: [], needDisambiguation: false };
  // Se l'input ha gia' piu' parole (cognome + nome), non serve completarlo
  if (inp.split(/\s+/).length >= 2) {
    return {
      nome: capitalizzaNome(inp),
      candidates: [],
      needDisambiguation: false,
    };
  }
  // Cerca tutti i clienti che iniziano col cognome scritto (sia in costi_maison sia in budget categorizzato)
  const inpLower = inp.toLowerCase();
  const tuttiNomi = [
    ...new Set([...getMaisonReparto().map((r) => r.nome), ...getBudgetReparto().map((b) => b.nome)]),
  ].filter((n) => n && !n.includes('/')); // escludi gia' gruppi
  // Match esatto cognome (primo token uguale)
  const matches = tuttiNomi.filter((n) => {
    const tokens = n.toLowerCase().split(/\s+/);
    return tokens[0] === inpLower;
  });
  if (matches.length === 1) return { nome: matches[0], candidates: [], needDisambiguation: false };
  if (matches.length > 1) return { nome: '', candidates: matches, needDisambiguation: true };
  // Nessun match esatto: prova match senza spazi (es. "delledonne" → "Delle Donne Mario")
  const matchesNoSpace = tuttiNomi.filter((n) => n.toLowerCase().replace(/\s/g, '').startsWith(inpLower));
  if (matchesNoSpace.length === 1)
    return {
      nome: matchesNoSpace[0],
      candidates: [],
      needDisambiguation: false,
    };
  if (matchesNoSpace.length > 1) return { nome: '', candidates: matchesNoSpace, needDisambiguation: true };
  // Nessun match: ritorna l'input cosi' com'e' (sara' creato come nuovo cliente)
  return {
    nome: capitalizzaNome(inp),
    candidates: [],
    needDisambiguation: false,
  };
}
// Helper: controlla se un operatore e' incluso in un campo destinatario CSV (es. "Mario,Anna,Luca" o "tutti")
function _includeOpInCsv(field, op) {
  if (!field) return false;
  if (field === 'tutti') return true;
  if (field === op) return true;
  return field
    .split(',')
    .map((s) => s.trim())
    .includes(op);
}
// === MULTI-SELECT OPERATORI (per consegne, promemoria, ecc.) ===
// Apre un modal con checkbox per selezionare uno o piu' operatori del reparto corrente,
// + opzioni "Tutti" / "Tutti Slots" / "Tutti Tavoli". Salva il risultato come CSV nel hidden input.
// hiddenInputId = id del input nascosto che memorizza il valore (es. "cons-destinatario")
// btnId = id del bottone che mostra la label (es. "cons-destinatario-btn")
// title = titolo del modal
function apriMultiSelectOperatori(hiddenInputId, btnId, title) {
  const op = getOperatore();
  const ops = operatoriAuthCache
    .map((o) => o.nome)
    .filter((n) => {
      const rep = operatoriRepartoMap[n] || 'entrambi';
      return rep === currentReparto || rep === 'entrambi';
    })
    .sort();
  const cur = (document.getElementById(hiddenInputId) || {}).value || 'tutti';
  // Parse current selection (CSV o single value)
  const selected = new Set();
  if (cur === 'tutti') selected.add('__tutti');
  else
    cur
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s)
      .forEach((s) => selected.add(s));
  const mc = document.getElementById('pwd-modal-content');
  let html = '<h3>' + escP(title || 'Seleziona operatori') + '</h3>';
  html +=
    '<p style="color:var(--muted);font-size:var(--fs-md,.875rem);margin-bottom:12px">Seleziona uno o più destinatari, oppure "Tutti" per inviare a tutto il reparto.</p>';
  // Opzione "Tutti"
  html +=
    '<div style="padding:10px 12px;background:var(--paper2);border-radius:3px;margin-bottom:10px"><label style="display:flex;align-items:center;gap:10px;cursor:pointer;font-weight:600"><input type="checkbox" id="msop-tutti"' +
    (selected.has('__tutti') ? ' checked' : '') +
    ' onclick="_msopToggleTutti()" style="width:18px;height:18px"><span>Tutti gli operatori del reparto (' +
    ops.length +
    ')</span></label></div>';
  // Lista operatori individuali
  html += '<div style="max-height:280px;overflow-y:auto;border:1px solid var(--line);border-radius:3px;padding:8px">';
  ops.forEach((n) => {
    const rep = operatoriRepartoMap[n] || 'entrambi';
    const badge = _repBadge(rep);
    const isMe = n === op ? ' (Tu)' : '';
    html +=
      '<div style="padding:5px 0"><label style="display:flex;align-items:center;gap:10px;cursor:pointer;font-size:var(--fs-base,.9375rem)"><input type="checkbox" class="msop-cb" value="' +
      escP(n).replace(/"/g, '&quot;') +
      '"' +
      (selected.has(n) ? ' checked' : '') +
      ' onclick="_msopToggleSingolo()" style="width:16px;height:16px"><span>' +
      escP(n) +
      badge +
      isMe +
      '</span></label></div>';
  });
  html += '</div>';
  html +=
    '<div class="pwd-modal-btns"><button class="btn-modal-cancel" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">Annulla</button><button class="btn-modal-ok" onclick="_msopConferma(\'' +
    hiddenInputId +
    "','" +
    btnId +
    '\')">Conferma</button></div>';
  mc.innerHTML = html;
  document.getElementById('pwd-modal').classList.remove('hidden');
}
// Toggle "Tutti": deseleziona tutti gli individuali
function _msopToggleTutti() {
  const tutti = document.getElementById('msop-tutti');
  if (tutti && tutti.checked) {
    document.querySelectorAll('.msop-cb').forEach((cb) => (cb.checked = false));
  }
}
// Toggle individuale: deseleziona "Tutti"
function _msopToggleSingolo() {
  const tutti = document.getElementById('msop-tutti');
  if (tutti) tutti.checked = false;
}
// Conferma selezione: salva nel hidden input + aggiorna label del bottone
function _msopConferma(hiddenInputId, btnId) {
  const tutti = document.getElementById('msop-tutti');
  const selected = [...document.querySelectorAll('.msop-cb:checked')].map((cb) => cb.value);
  let valore, label;
  if (tutti && tutti.checked) {
    valore = 'tutti';
    label = 'Tutti gli operatori';
  } else if (selected.length === 0) {
    toast('Seleziona almeno un destinatario');
    return;
  } else if (selected.length === 1) {
    valore = selected[0];
    label = selected[0];
  } else {
    valore = selected.join(',');
    label =
      selected.length + ' operatori (' + selected.slice(0, 2).join(', ') + (selected.length > 2 ? '...' : '') + ')';
  }
  document.getElementById(hiddenInputId).value = valore;
  const btn = document.getElementById(btnId);
  if (btn) btn.textContent = label;
  document.getElementById('pwd-modal').classList.add('hidden');
}
// Modal di disambiguazione: mostra una scelta tra piu' candidati e ritorna una Promise
function _scegliCandidatoNome(input, candidates) {
  return new Promise((resolve) => {
    const mc = document.getElementById('pwd-modal-content');
    let html = '<h3>Quale "' + escP(input) + '"?</h3>';
    html +=
      '<p style="color:var(--muted);font-size:var(--fs-md,.875rem);margin-bottom:12px">Esistono più clienti con questo cognome. Seleziona quello giusto:</p>';
    html += '<div style="max-height:280px;overflow-y:auto">';
    candidates.forEach((c, i) => {
      html +=
        '<div style="padding:8px 0;display:flex;align-items:center;gap:10px"><input type="radio" name="dis-nome-radio" value="' +
        i +
        '" id="dis-nome-' +
        i +
        '"' +
        (i === 0 ? ' checked' : '') +
        ' style="width:18px;height:18px"><label for="dis-nome-' +
        i +
        '" style="cursor:pointer;font-size:var(--fs-base,.9375rem)">' +
        escP(c) +
        '</label></div>';
    });
    html +=
      '<div style="padding:8px 0;display:flex;align-items:center;gap:10px;border-top:1px solid var(--line);margin-top:6px"><input type="radio" name="dis-nome-radio" value="-1" id="dis-nome-new" style="width:18px;height:18px"><label for="dis-nome-new" style="cursor:pointer;font-size:var(--fs-base,.9375rem);color:var(--muted)">Crea come nuovo cliente "' +
      escP(input) +
      '"</label></div>';
    html += '</div>';
    html +=
      '<div class="pwd-modal-btns"><button class="btn-modal-cancel" id="dis-cancel">Annulla</button><button class="btn-modal-ok" id="dis-ok">Conferma</button></div>';
    mc.innerHTML = html;
    document.getElementById('pwd-modal').classList.remove('hidden');
    pwdModalSeAnnullata(() => resolve(null));
    document.getElementById('dis-cancel').onclick = () => {
      document.getElementById('pwd-modal').classList.add('hidden');
      resolve(null);
    };
    document.getElementById('dis-ok').onclick = () => {
      const sel = document.querySelector('input[name="dis-nome-radio"]:checked');
      const idx = sel ? parseInt(sel.value) : 0;
      document.getElementById('pwd-modal').classList.add('hidden');
      resolve(idx === -1 ? capitalizzaNome(input) : candidates[idx]);
    };
  });
}
async function riallineaNomiMaison() {
  const budget = getBudgetReparto();
  if (!budget.length) {
    toast('Nessun cliente categorizzato. Importa prima le categorie.');
    return;
  }
  // Trova nomi in costi_maison che non matchano esattamente nessun budget
  const costiNomi = [...new Set(getMaisonReparto().map((r) => r.nome))];
  const extraNomi = [...new Set(getSpeseReparto().map((r) => r.beneficiario))];
  const budgetNomi = budget.map((b) => b.nome);
  const correzioni = []; // {vecchio, nuovo, costiCount, extraCount}
  // Controlla costi maison
  costiNomi.forEach((nome) => {
    if (budgetNomi.find((b) => b.toLowerCase() === nome.toLowerCase())) return; // match esatto, ok
    // Cerca match fuzzy
    const nl = nome.toLowerCase();
    const nlNoSp = nl.replace(/\s/g, '');
    let matchBudget = null;
    // Cognome singolo → trova nome completo nel budget (Frigerio → Frigerio Luciano)
    if (nome.split(/\s+/).length <= 1) {
      const cogMatch = budgetNomi.filter((b) => b.toLowerCase().split(/\s+/)[0] === nl);
      if (cogMatch.length === 1) matchBudget = cogMatch[0];
    }
    // Senza spazi (Dalozzo → Da Lozzo)
    if (!matchBudget) matchBudget = budgetNomi.find((b) => b.toLowerCase().replace(/\s/g, '') === nlNoSp);
    // Levenshtein (Armelin → Armellin)
    if (!matchBudget && nl.length > 3)
      matchBudget = budgetNomi.find(
        (b) => _levenshtein(nl, b.toLowerCase().split(/\s+/)[0]) <= 2 && nl.length <= b.split(/\s+/)[0].length + 2,
      );
    if (!matchBudget && nl.length > 3) matchBudget = budgetNomi.find((b) => _levenshtein(nl, b.toLowerCase()) <= 2);
    if (matchBudget && matchBudget.toLowerCase() !== nome.toLowerCase()) {
      const nuovoNome = _soloCorrezioneCognome(nome, matchBudget);
      if (nuovoNome.toLowerCase() === nome.toLowerCase()) return; // nessuna correzione necessaria
      const existing = correzioni.find((c) => c.vecchio === nome && c.nuovo === nuovoNome);
      if (!existing) {
        const cc = getMaisonReparto().filter((r) => r.nome === nome).length;
        const ec = getSpeseReparto().filter((r) => r.beneficiario === nome).length;
        correzioni.push({
          vecchio: nome,
          nuovo: nuovoNome,
          costiCount: cc,
          extraCount: ec,
        });
      }
    }
  });
  // Controlla spese extra
  extraNomi.forEach((nome) => {
    if (budgetNomi.find((b) => b.toLowerCase() === nome.toLowerCase())) return;
    if (correzioni.find((c) => c.vecchio === nome)) return; // già trovato sopra
    const nl = nome.toLowerCase();
    const nlNoSp = nl.replace(/\s/g, '');
    let matchBudget = null;
    // Cognome singolo → trova nome completo nel budget
    if (nome.split(/\s+/).length <= 1) {
      const cogMatch = budgetNomi.filter((b) => b.toLowerCase().split(/\s+/)[0] === nl);
      if (cogMatch.length === 1) matchBudget = cogMatch[0];
    }
    if (!matchBudget) matchBudget = budgetNomi.find((b) => b.toLowerCase().replace(/\s/g, '') === nlNoSp);
    if (!matchBudget && nl.length > 3)
      matchBudget = budgetNomi.find(
        (b) => _levenshtein(nl, b.toLowerCase().split(/\s+/)[0]) <= 2 && nl.length <= b.split(/\s+/)[0].length + 2,
      );
    if (!matchBudget && nl.length > 3) matchBudget = budgetNomi.find((b) => _levenshtein(nl, b.toLowerCase()) <= 2);
    if (matchBudget && matchBudget.toLowerCase() !== nome.toLowerCase()) {
      const nuovoNome = _soloCorrezioneCognome(nome, matchBudget);
      if (nuovoNome.toLowerCase() === nome.toLowerCase()) return;
      const ec = getSpeseReparto().filter((r) => r.beneficiario === nome).length;
      correzioni.push({
        vecchio: nome,
        nuovo: nuovoNome,
        costiCount: 0,
        extraCount: ec,
      });
    }
  });
  if (!correzioni.length) {
    toast('Tutti i nomi sono già allineati!');
    return;
  }
  correzioni.sort((a, b) => b.costiCount + b.extraCount - (a.costiCount + a.extraCount));
  // Stato globale per il riallineamento interattivo
  window._riallineaState = {
    correzioni,
    confermati: 0,
    saltati: 0,
    errori: 0,
    vociCorr: 0,
  };
  _renderRiallineaUI();
}
function _renderRiallineaUI() {
  const st = window._riallineaState;
  const mc = document.getElementById('pwd-modal-content');
  const rimaste = st.correzioni.filter((c) => !c._done);
  if (!rimaste.length) {
    // Riepilogo finale
    mc.innerHTML =
      '<div style="text-align:center;padding:20px"><div style="font-size:var(--fs-4xl,2.5rem);margin-bottom:8px"><i class="icx icx-check"></i></div><h3 style="font-family:Playfair Display,serif;margin-bottom:12px">Riallineamento completato</h3><div style="display:flex;gap:12px;justify-content:center;margin-bottom:16px"><div style="text-align:center"><div style="font-family:Playfair Display,serif;font-size:var(--fs-2xl,1.5rem);font-weight:700;color:var(--c-verde,#2c6e49)">' +
      st.confermati +
      '</div><div style="font-size:var(--fs-sm,.8125rem);color:var(--muted);text-transform:uppercase">Confermati</div></div><div style="text-align:center"><div style="font-family:Playfair Display,serif;font-size:var(--fs-2xl,1.5rem);font-weight:700;color:var(--muted)">' +
      st.saltati +
      '</div><div style="font-size:var(--fs-sm,.8125rem);color:var(--muted);text-transform:uppercase">Saltati</div></div><div style="text-align:center"><div style="font-family:Playfair Display,serif;font-size:var(--fs-2xl,1.5rem);font-weight:700;color:var(--ink)">' +
      st.vociCorr +
      '</div><div style="font-size:var(--fs-sm,.8125rem);color:var(--muted);text-transform:uppercase">Voci corrette</div></div></div><button class="btn-modal-ok" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">Chiudi</button></div>';
    renderMaisonDashboard();
    renderSpeseExtra();
    logAzione('Riallinea nomi', st.confermati + ' confermati, ' + st.saltati + ' saltati, ' + st.vociCorr + ' voci');
    return;
  }
  const totOrig = st.correzioni.length;
  let html =
    '<div style="text-align:center;margin-bottom:12px"><h3 style="font-family:Playfair Display,serif;margin-bottom:4px">Riallinea Nomi</h3><p style="color:var(--muted);font-size:var(--fs-md,.875rem)">' +
    rimaste.length +
    ' di ' +
    totOrig +
    ' rimaste</p></div>';
  // Contatori
  html += '<div style="display:flex;gap:8px;margin-bottom:12px;justify-content:center">';
  html +=
    '<span style="font-size:var(--fs-sm,.8125rem);color:var(--c-verde,#2c6e49);font-weight:600">' +
    st.confermati +
    ' confermati</span>';
  html += '<span style="font-size:var(--fs-sm,.8125rem);color:var(--muted)">' + st.saltati + ' saltati</span>';
  html += '</div>';
  // Lista con bottoni per ogni voce
  html += '<div id="riallinea-lista" style="max-height:400px;overflow-y:auto">';
  rimaste.forEach((c, i) => {
    const idx = st.correzioni.indexOf(c);
    html +=
      '<div id="riallinea-row-' +
      idx +
      '" style="padding:10px 12px;margin-bottom:6px;border-radius:3px;background:var(--paper2);display:flex;align-items:center;gap:8px;flex-wrap:wrap;transition:all .3s">';
    html +=
      '<span style="font-size:var(--fs-md,.875rem);color:var(--accent);text-decoration:line-through">' +
      escP(c.vecchio) +
      '</span>';
    html += '<span style="color:var(--muted)">&#8594;</span>';
    html +=
      '<strong style="font-size:var(--fs-md,.875rem);color:var(--c-verde,#2c6e49)">' + escP(c.nuovo) + '</strong>';
    html += '<span style="font-size:var(--fs-sm,.8125rem);color:var(--muted)">';
    if (c.costiCount) html += c.costiCount + ' costi';
    if (c.costiCount && c.extraCount) html += ' + ';
    if (c.extraCount) html += c.extraCount + ' extra';
    html += '</span>';
    html += '<div style="margin-left:auto;display:flex;gap:6px;flex-shrink:0">';
    html +=
      '<button class="btn-salva" style="font-size:var(--fs-sm,.8125rem);padding:5px 12px" onclick="confermaRiallinea(' +
      idx +
      ')">Conferma</button>';
    html +=
      '<button class="btn-modal-cancel" style="font-size:var(--fs-sm,.8125rem);padding:5px 12px" onclick="saltaRiallinea(' +
      idx +
      ')">Salta</button>';
    html += '</div></div>';
  });
  html += '</div>';
  html +=
    '<div class="pwd-modal-btns" style="margin-top:16px"><button class="btn-modal-cancel" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">Chiudi</button></div>';
  mc.innerHTML = html;
  document.getElementById('pwd-modal').classList.remove('hidden');
}
async function confermaRiallinea(idx) {
  const st = window._riallineaState;
  const c = st.correzioni[idx];
  const row = document.getElementById('riallinea-row-' + idx);
  if (row) row.style.opacity = '0.5';
  // costi, spese extra, note, regali e pre-assegnati insieme: con un errore la correzione resta
  // nell elenco e si riprova (prima contava come fatta)
  try {
    st.vociCorr += await _maisonRinominaOvunque(c.vecchio, c.nuovo);
  } catch (e) {
    st.errori++;
    if (row) row.style.opacity = '1';
    toastNonRiuscito('Nome NON corretto (' + c.vecchio + ')', e);
    return;
  }
  // il server ha spostato i buoni del mese sulla scheda del nome giusto
  await _maisonRileggiContatori();
  c._done = true;
  st.confermati++;
  if (row) {
    row.style.background = 'rgba(44,110,73,0.1)';
    row.innerHTML =
      '<span style="color:var(--c-verde,#2c6e49);font-size:var(--fs-md,.875rem)"><i class="icx icx-check"></i> ' +
      escP(c.vecchio) +
      ' → <strong>' +
      escP(c.nuovo) +
      '</strong></span>';
    setTimeout(() => {
      row.style.maxHeight = '0';
      row.style.padding = '0';
      row.style.margin = '0';
      row.style.overflow = 'hidden';
      setTimeout(() => _checkRiallineaDone(), 300);
    }, 800);
  } else _checkRiallineaDone();
}
function saltaRiallinea(idx) {
  const st = window._riallineaState;
  const c = st.correzioni[idx];
  c._done = true;
  st.saltati++;
  const row = document.getElementById('riallinea-row-' + idx);
  if (row) {
    row.style.opacity = '0.3';
    row.innerHTML =
      '<span style="color:var(--muted);font-size:var(--fs-md,.875rem)">&#10060; ' +
      escP(c.vecchio) +
      ' · saltato</span>';
    setTimeout(() => {
      row.style.maxHeight = '0';
      row.style.padding = '0';
      row.style.margin = '0';
      row.style.overflow = 'hidden';
      setTimeout(() => _checkRiallineaDone(), 300);
    }, 500);
  } else _checkRiallineaDone();
}
function _checkRiallineaDone() {
  const st = window._riallineaState;
  const rimaste = st.correzioni.filter((c) => !c._done);
  // Aggiorna contatori
  const cntEl = document.querySelector('#riallinea-lista');
  if (cntEl && cntEl.parentElement) {
    const p = cntEl.parentElement.querySelector('p');
    if (p) p.textContent = rimaste.length + ' di ' + st.correzioni.length + ' rimaste';
  }
  if (!rimaste.length) _renderRiallineaUI();
}
async function unisciDuplicatiMaison() {
  const budget = getBudgetReparto();
  if (!budget.length) {
    toast('Nessun cliente nel budget.');
    return;
  }
  // Raggruppa per cognome (primo token)
  const byCognome = {};
  budget.forEach((b) => {
    const cogn = b.nome.trim().split(/\s+/)[0].toLowerCase();
    if (!byCognome[cogn]) byCognome[cogn] = [];
    byCognome[cogn].push(b);
  });
  const coppie = [];
  Object.keys(byCognome).forEach((cogn) => {
    const gruppo = byCognome[cogn];
    if (gruppo.length < 2) return;
    // Trova coppie dove i nomi NON sono identici (case-insensitive)
    for (let i = 0; i < gruppo.length; i++) {
      for (let j = i + 1; j < gruppo.length; j++) {
        if (gruppo[i].nome.toLowerCase() === gruppo[j].nome.toLowerCase()) continue;
        // Determina quale ha il nome piu lungo (nome+cognome)
        let longer = gruppo[i],
          shorter = gruppo[j];
        if (
          gruppo[j].nome.trim().split(/\s+/).length > gruppo[i].nome.trim().split(/\s+/).length ||
          (gruppo[j].nome.trim().split(/\s+/).length === gruppo[i].nome.trim().split(/\s+/).length &&
            gruppo[j].nome.length > gruppo[i].nome.length)
        ) {
          longer = gruppo[j];
          shorter = gruppo[i];
        }
        // Merge: nome dal piu lungo, dati dal piu ricco
        const merged = {
          nome: longer.nome,
          categoria: longer.categoria || shorter.categoria || null,
          data_nascita: longer.data_nascita || shorter.data_nascita || null,
          budget_chf: longer.budget_chf || shorter.budget_chf || null,
          budget_bu: longer.budget_bu || shorter.budget_bu || null,
          budget_bl: longer.budget_bl || shorter.budget_bl || null,
        };
        // Se il corto ha costi e il lungo no, prendi budget dal corto
        if (!longer.budget_chf && shorter.budget_chf) merged.budget_chf = shorter.budget_chf;
        if (!longer.budget_bu && shorter.budget_bu) merged.budget_bu = shorter.budget_bu;
        if (!longer.budget_bl && shorter.budget_bl) merged.budget_bl = shorter.budget_bl;
        if (!longer.categoria && shorter.categoria) merged.categoria = shorter.categoria;
        // data_nascita: preferisci dal nome lungo (import compleanni piu accurato)
        if (longer.data_nascita) merged.data_nascita = longer.data_nascita;
        else if (shorter.data_nascita) merged.data_nascita = shorter.data_nascita;
        coppie.push({ keep: longer, remove: shorter, merged });
      }
    }
  });
  if (!coppie.length) {
    toast('Nessun duplicato trovato!');
    return;
  }
  window._unisciState = {
    coppie,
    confermati: 0,
    saltati: 0,
    errori: 0,
    vociCorr: 0,
  };
  _renderUnisciUI();
}
function _renderUnisciUI() {
  const st = window._unisciState;
  const mc = document.getElementById('pwd-modal-content');
  const rimaste = st.coppie.filter((c) => !c._done);
  if (!rimaste.length) {
    mc.innerHTML =
      '<div style="text-align:center;padding:20px"><div style="font-size:var(--fs-4xl,2.5rem);margin-bottom:8px"><i class="icx icx-check"></i></div><h3 style="font-family:Playfair Display,serif;margin-bottom:12px">Unione duplicati completata</h3><div style="display:flex;gap:12px;justify-content:center;margin-bottom:16px"><div style="text-align:center"><div style="font-family:Playfair Display,serif;font-size:var(--fs-2xl,1.5rem);font-weight:700;color:var(--c-verde,#2c6e49)">' +
      st.confermati +
      '</div><div style="font-size:var(--fs-sm,.8125rem);color:var(--muted);text-transform:uppercase">Uniti</div></div><div style="text-align:center"><div style="font-family:Playfair Display,serif;font-size:var(--fs-2xl,1.5rem);font-weight:700;color:var(--muted)">' +
      st.saltati +
      '</div><div style="font-size:var(--fs-sm,.8125rem);color:var(--muted);text-transform:uppercase">Saltati</div></div><div style="text-align:center"><div style="font-family:Playfair Display,serif;font-size:var(--fs-2xl,1.5rem);font-weight:700;color:var(--ink)">' +
      st.vociCorr +
      '</div><div style="font-size:var(--fs-sm,.8125rem);color:var(--muted);text-transform:uppercase">Voci aggiornate</div></div></div><button class="btn-modal-ok" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">Chiudi</button></div>';
    renderMaisonBudgetUI();
    renderMaisonDashboard();
    renderSpeseExtra();
    logAzione(
      'Unisci duplicati maison',
      st.confermati + ' uniti, ' + st.saltati + ' saltati, ' + st.vociCorr + ' voci',
    );
    return;
  }
  const totOrig = st.coppie.length;
  const _catLabel = function (c) {
    return maisonCatLabel(c) || '';
  };
  const _fmtDn = function (d) {
    if (!d) return '';
    const p = d.split('-');
    return p[2] + '/' + p[1];
  };
  let html =
    '<div style="text-align:center;margin-bottom:12px"><h3 style="font-family:Playfair Display,serif;margin-bottom:4px">Unisci Duplicati</h3><p style="color:var(--muted);font-size:var(--fs-md,.875rem)">' +
    rimaste.length +
    ' di ' +
    totOrig +
    ' coppie</p></div>';
  html += '<div style="display:flex;gap:8px;margin-bottom:12px;justify-content:center">';
  html +=
    '<span style="font-size:var(--fs-sm,.8125rem);color:var(--c-verde,#2c6e49);font-weight:600">' +
    st.confermati +
    ' uniti</span>';
  html += '<span style="font-size:var(--fs-sm,.8125rem);color:var(--muted)">' + st.saltati + ' saltati</span>';
  html += '</div>';
  html += '<div id="unisci-lista" style="max-height:400px;overflow-y:auto">';
  rimaste.forEach(function (c) {
    const idx = st.coppie.indexOf(c);
    const kInfo = [];
    const rInfo = [];
    if (c.keep.budget_chf) kInfo.push(fmtCHF(parseFloat(c.keep.budget_chf)) + ' CHF');
    if (c.keep.categoria) kInfo.push(_catLabel(c.keep.categoria));
    if (c.keep.data_nascita) kInfo.push('<i class="icx icx-torta"></i> ' + _fmtDn(c.keep.data_nascita));
    if (c.remove.budget_chf) rInfo.push(fmtCHF(parseFloat(c.remove.budget_chf)) + ' CHF');
    if (c.remove.categoria) rInfo.push(_catLabel(c.remove.categoria));
    if (c.remove.data_nascita) rInfo.push('<i class="icx icx-torta"></i> ' + _fmtDn(c.remove.data_nascita));
    const mInfo = [];
    if (c.merged.categoria) mInfo.push(_catLabel(c.merged.categoria));
    if (c.merged.budget_chf) mInfo.push(fmtCHF(parseFloat(c.merged.budget_chf)) + ' CHF');
    if (c.merged.data_nascita) mInfo.push('<i class="icx icx-torta"></i> ' + _fmtDn(c.merged.data_nascita));
    html +=
      '<div id="unisci-row-' +
      idx +
      '" style="padding:10px 12px;margin-bottom:8px;border-radius:3px;background:var(--paper2);transition:all .3s">';
    html +=
      '<div style="font-size:var(--fs-md,.875rem);margin-bottom:4px"><strong>' +
      escP(c.remove.nome) +
      '</strong>' +
      (rInfo.length
        ? ' <span style="color:var(--muted);font-size:var(--fs-sm,.8125rem)">(' + rInfo.join(', ') + ')</span>'
        : '') +
      ' <span style="color:var(--muted)">+</span> <strong>' +
      escP(c.keep.nome) +
      '</strong>' +
      (kInfo.length
        ? ' <span style="color:var(--muted);font-size:var(--fs-sm,.8125rem)">(' + kInfo.join(', ') + ')</span>'
        : '') +
      '</div>';
    html +=
      '<div style="font-size:var(--fs-sm,.8125rem);color:var(--c-blu,#1a4a7a);margin-bottom:8px">&#8594; Unisci in: <strong>' +
      escP(c.merged.nome) +
      '</strong>' +
      (mInfo.length ? ' (' + mInfo.join(', ') + ')' : '') +
      '</div>';
    html += '<div style="display:flex;gap:6px;justify-content:flex-end">';
    html +=
      '<button class="btn-salva" style="font-size:var(--fs-sm,.8125rem);padding:5px 12px" onclick="confermaUnisci(' +
      idx +
      ')">Conferma</button>';
    html +=
      '<button class="btn-modal-cancel" style="font-size:var(--fs-sm,.8125rem);padding:5px 12px" onclick="saltaUnisci(' +
      idx +
      ')">Salta</button>';
    html += '</div></div>';
  });
  html += '</div>';
  html +=
    '<div class="pwd-modal-btns" style="margin-top:16px"><button class="btn-modal-cancel" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">Chiudi</button></div>';
  mc.innerHTML = html;
  document.getElementById('pwd-modal').classList.remove('hidden');
}
// somma i buoni del mese rimasti nella scheda «via» (righe senza nome) a quelli della scheda
// «resta», per mese e tipo
async function _maisonUnisciContatori(resta, via) {
  const leggi = async (id) => {
    const r = await secGet('maison_budget?select=id,buoni_mese&id=eq.' + encodeURIComponent(id));
    return (r && r[0] && r[0].buoni_mese) || {};
  };
  const daVia = await leggi(via.id);
  if (!Object.keys(daVia).length) return;
  const somma = JSON.parse(JSON.stringify(await leggi(resta.id)));
  Object.keys(daVia).forEach((mese) => {
    const tipi = daVia[mese] || {};
    somma[mese] = somma[mese] || {};
    Object.keys(tipi).forEach((t) => (somma[mese][t] = (parseInt(somma[mese][t]) || 0) + (parseInt(tipi[t]) || 0)));
  });
  await secPatch('maison_budget', 'id=eq.' + resta.id, { buoni_mese: somma });
  resta.buoni_mese = somma;
}
async function confermaUnisci(idx) {
  const st = window._unisciState;
  const c = st.coppie[idx];
  const row = document.getElementById('unisci-row-' + idx);
  if (row) row.style.opacity = '0.5';
  try {
    // Il database sposta righe, note, regali, pre-assegnati e buoni del mese sulla scheda che resta
    // e mette l altra nel Cestino, tutto insieme (22/12/2026). Sul server non ancora aggiornato si
    // fa a pezzi: la scheda si toglie solo se TUTTE le righe sono passate (prima si toglieva lo
    // stesso e l errore non compariva)
    st.vociCorr += await _maisonRinominaOvunque(c.remove.nome, c.merged.nome, true);
    if (maisonBudgetCache.some((b) => b.id === c.remove.id)) await _maisonUnisciSchedeSenzaServer(c);
    sincronizzaPareggioBuoni();
    // le altre coppie con la scheda appena tolta non si possono piu unire
    st.coppie.forEach((x, i) => {
      if (x === c || x._done || (x.keep.id !== c.remove.id && x.remove.id !== c.remove.id)) return;
      x._done = true;
      const r2 = document.getElementById('unisci-row-' + i);
      if (r2) r2.remove();
    });
    c._done = true;
    st.confermati++;
    if (row) {
      row.style.background = 'rgba(44,110,73,0.1)';
      row.innerHTML =
        '<span style="color:var(--c-verde,#2c6e49);font-size:var(--fs-md,.875rem)"><i class="icx icx-check"></i> ' +
        escP(c.remove.nome) +
        ' unito in <strong>' +
        escP(c.merged.nome) +
        '</strong></span>';
      setTimeout(function () {
        row.style.maxHeight = '0';
        row.style.padding = '0';
        row.style.margin = '0';
        row.style.overflow = 'hidden';
        setTimeout(function () {
          _checkUnisciDone();
        }, 300);
      }, 800);
    } else _checkUnisciDone();
  } catch (e) {
    // la coppia resta nell elenco: si puo riprovare
    st.errori++;
    if (row) row.style.opacity = '1';
    toastNonRiuscito('Clienti NON uniti (' + c.remove.nome + ' con ' + c.keep.nome + ')', e);
  }
}
async function _maisonUnisciSchedeSenzaServer(c) {
  const dati = {};
  ['categoria', 'data_nascita', 'budget_chf', 'budget_bu', 'budget_bl'].forEach((k) => {
    if (c.merged[k]) dati[k] = c.merged[k];
  });
  if (Object.keys(dati).length) await secPatch('maison_budget', 'id=eq.' + c.keep.id, dati);
  const k = maisonBudgetCache.find((b) => b.id === c.keep.id);
  if (k) Object.assign(k, dati);
  // buoni del mese (controllo 17/12/2026): il server ha gia spostato quelli delle righe con il
  // nome; quelli delle righe gia senza nome restano solo nella scheda che si toglie e si sommano
  // qui, altrimenti il cliente potrebbe ricevere un buono oltre il suo massimo
  await _maisonUnisciContatori(c.keep, c.remove);
  const via = { eliminato: true, eliminato_da: getOperatore(), eliminato_at: new Date().toISOString() };
  await secPatch('maison_budget', 'id=eq.' + c.remove.id, Object.assign({ buoni_mese: {} }, via));
  maisonBudgetCache = maisonBudgetCache.filter((b) => b.id !== c.remove.id);
}
function saltaUnisci(idx) {
  const st = window._unisciState;
  const c = st.coppie[idx];
  c._done = true;
  st.saltati++;
  const row = document.getElementById('unisci-row-' + idx);
  if (row) {
    row.style.opacity = '0.3';
    row.innerHTML =
      '<span style="color:var(--muted);font-size:var(--fs-md,.875rem)">&#10060; ' +
      escP(c.remove.nome) +
      ' / ' +
      escP(c.keep.nome) +
      ' · saltato</span>';
    setTimeout(function () {
      row.style.maxHeight = '0';
      row.style.padding = '0';
      row.style.margin = '0';
      row.style.overflow = 'hidden';
      setTimeout(function () {
        _checkUnisciDone();
      }, 300);
    }, 500);
  } else _checkUnisciDone();
}
function _checkUnisciDone() {
  const st = window._unisciState;
  const rimaste = st.coppie.filter((c) => !c._done);
  const cntEl = document.querySelector('#unisci-lista');
  if (cntEl && cntEl.parentElement) {
    const p = cntEl.parentElement.querySelector('p');
    if (p) p.textContent = rimaste.length + ' di ' + st.coppie.length + ' coppie';
  }
  if (!rimaste.length) _renderUnisciUI();
}
// TOGLI UN CLIENTE DALLA SCHEDA (21/10/2026): va nel Cestino (Impostazioni > Cestino, voce
// Clienti Maison) e si rimette da li; i costi gia registrati restano. Prima la scheda si
// cancellava per sempre, con categoria, budget e compleanno.
async function rimuoviMaisonBudget(id) {
  const b = maisonBudgetCache.find((x) => x.id === id);
  if (!b) return;
  if (
    !(await chiediConferma(
      'Togliere ' +
        b.nome +
        ' dalla scheda clienti?\n\nVa nel Cestino e si può ripristinare. I costi già registrati restano.',
    ))
  )
    return;
  try {
    const dati = { eliminato: true, eliminato_da: getOperatore(), eliminato_at: new Date().toISOString() };
    await secPatch('maison_budget', 'id=eq.' + id, dati);
    maisonBudgetCache = maisonBudgetCache.filter((x) => x.id !== id);
    logAzione('Cliente Maison tolto (nel Cestino)', b.nome);
    renderMaisonBudgetUI();
    renderMaisonDashboard();
    renderMaisonBudgetAlerts();
    toast(b.nome + ' tolto: è nel Cestino');
  } catch (e) {
    toastErrore('Cliente non tolto: ' + ((e && e.message) || 'errore del database'));
  }
}
function renderMaisonBudgetAlerts() {
  const container = document.getElementById('maison-alerts-container');
  if (!container) return;
  const now = new Date(),
    mese = now.getMonth(),
    anno = now.getFullYear();
  const periodo = (document.getElementById('maison-budget-periodo') || {}).value || 'mese';
  const periodoLabel =
    periodo === 'anno'
      ? 'anno ' + anno
      : [
          'Gennaio',
          'Febbraio',
          'Marzo',
          'Aprile',
          'Maggio',
          'Giugno',
          'Luglio',
          'Agosto',
          'Settembre',
          'Ottobre',
          'Novembre',
          'Dicembre',
        ][mese] +
        ' ' +
        anno;
  const alerts = [];
  getBudgetReparto().forEach((b) => {
    // Stesso calcolo di lista Budget, Home e dashboard (mese corrente; anno = budget x12)
    const periodoData = _righePerBudget(b.nome, periodo);
    const spent = periodoData.reduce((s, r) => s + parseFloat(r.costo || 0), 0);
    // mese: i buoni dati anche nei giorni a cui la cancellazione automatica ha tolto i nomi
    // (contatore della scheda del cliente); anno: solo le righe con il nome
    const _meseOra = dataLocaleISO(new Date()).substring(0, 7);
    const nBU = periodo === 'mese' ? maisonBuoniDelMeseCliente(b, _meseOra, 'BU') : _contaBuoni(periodoData, 'BU');
    const nBL = periodo === 'mese' ? maisonBuoniDelMeseCliente(b, _meseOra, 'BL') : _contaBuoni(periodoData, 'BL');
    const budgetChf = periodo === 'anno' && b.budget_chf ? b.budget_chf * 12 : b.budget_chf;
    const budgetBu = periodo === 'anno' && b.budget_bu ? b.budget_bu * 12 : b.budget_bu;
    const budgetBl = periodo === 'anno' && b.budget_bl ? b.budget_bl * 12 : b.budget_bl;
    if (budgetChf && spent >= budgetChf) alerts.push({ nome: b.nome, tipo: 'chf_over', spent, budget: budgetChf });
    else if (budgetChf && spent >= budgetChf * 0.8)
      alerts.push({ nome: b.nome, tipo: 'chf_near', spent, budget: budgetChf });
    if (budgetBu && nBU >= budgetBu) alerts.push({ nome: b.nome, tipo: 'bu_over', count: nBU, max: budgetBu });
    if (budgetBl && nBL >= budgetBl) alerts.push({ nome: b.nome, tipo: 'bl_over', count: nBL, max: budgetBl });
  });
  let html =
    '<div style="display:flex;align-items:center;gap:10px;margin-bottom:8px"><span style="font-size:var(--fs-sm,.8125rem);color:var(--muted)">Periodo budget:</span><select id="maison-budget-periodo" aria-label="Periodo del budget" onchange="renderMaisonBudgetAlerts()" style="padding:4px 8px;border:1px solid var(--line);border-radius:2px;font-size:var(--fs-sm,.8125rem);background:var(--paper);color:var(--ink)"><option value="mese"' +
    (periodo === 'mese' ? ' selected' : '') +
    '>Mese corrente</option><option value="anno"' +
    (periodo === 'anno' ? ' selected' : '') +
    '>Anno corrente</option></select><span style="font-size:var(--fs-sm,.8125rem);color:var(--muted)">(' +
    periodoLabel +
    ')</span></div>';
  if (!alerts.length) {
    container.innerHTML = html;
    return;
  }
  const overAlerts = alerts.filter((a) => a.tipo.includes('over'));
  const nearAlerts = alerts.filter((a) => a.tipo.includes('near'));
  if (overAlerts.length) {
    html +=
      '<div class="cassa-alert-banner rdi" style="margin-bottom:8px;cursor:default"><i class="icx icx-avviso"></i> Budget superato: ' +
      overAlerts
        .map(
          (a) =>
            escP(a.nome) +
            (a.spent
              ? ' (' + fmtCHF(a.spent) + '/' + fmtCHF(a.budget) + ' CHF)'
              : a.count
                ? ' (' + a.count + '/' + a.max + ' buoni)'
                : ''),
        )
        .join(' · ') +
      '</div>';
  }
  if (nearAlerts.length) {
    html +=
      '<div class="cassa-alert-banner allin" style="margin-bottom:8px;cursor:default"><i class="icx icx-avviso"></i> Quasi al budget (80%+): ' +
      nearAlerts.map((a) => escP(a.nome) + ' (' + fmtCHF(a.spent) + '/' + fmtCHF(a.budget) + ' CHF)').join(' · ') +
      '</div>';
  }
  container.innerHTML = html;
}
function acFiltraMaison(inputId, dropId) {
  const inp = document.getElementById(inputId),
    drop = document.getElementById(dropId);
  if (!inp || !drop) return;
  const v = inp.value.toLowerCase();
  const _catLabelsAc = maisonCatMappa('label');
  const _catColorsAc = maisonCatMappa('colore');
  // Budget names con categoria (prioritari)
  const budgetNomi = getBudgetReparto().map((b) => ({
    nome: b.nome,
    cat: b.categoria || null,
  }));
  const budgetSet = new Set(budgetNomi.map((b) => b.nome.toLowerCase()));
  // Nomi da costi esistenti non in budget
  const costiNomi = [...new Set(getMaisonRepartoExpanded().map((r) => r.nome))]
    .filter((n) => !budgetSet.has(n.toLowerCase()))
    .map((n) => ({ nome: n, cat: null }));
  // Unisci: budget prima, poi extra
  const tutti = budgetNomi.concat(costiNomi);
  // Filtra: match su qualsiasi parte del nome (cognome, nome)
  const filtrati = v ? tutti.filter((item) => item.nome.toLowerCase().includes(v)) : tutti;
  // Ordina: budget first, poi alfa
  filtrati.sort((a, b) => {
    if (a.cat && !b.cat) return -1;
    if (!a.cat && b.cat) return 1;
    return a.nome.localeCompare(b.nome);
  });
  if (!filtrati.length) {
    drop.classList.remove('show');
    return;
  }
  drop.innerHTML = filtrati
    .slice(0, 50)
    .map((item) => {
      const badge = item.cat
        ? '<span class="mini-badge" style="background:' +
          (_catColorsAc[item.cat] || 'var(--muted)') +
          ';margin-left:6px;font-size:var(--fs-sm,.8125rem);vertical-align:middle">' +
          escP(_catLabelsAc[item.cat] || '') +
          '</span>'
        : '';
      const catTipo = maisonCatTipoBuono(item.cat);
      return (
        '<div onmousedown="document.getElementById(\'' +
        inputId +
        "').value='" +
        _jsArg(item.nome) +
        "';document.getElementById('" +
        dropId +
        "').classList.remove('show');_preimpostaTipoMaison('" +
        _jsArg(item.cat || '') +
        '\')" style="display:flex;align-items:center;justify-content:space-between">' +
        escP(item.nome) +
        badge +
        '</div>'
      );
    })
    .join('');
  drop.classList.add('show');
}
// Cliente scelto (elenco, Invio o nome scritto per intero): la categoria del budget
// imposta il tipo di buono come prima. Se il tipo era stato messo da qui per il cliente
// precedente e il nuovo cliente non ha buoni, si torna a Normale (prima restava il buono
// dell altro cliente). Un tipo scelto a mano non si tocca.
function _preimpostaTipoMaison(cat) {
  // tipo di buono della categoria del cliente (BU, BL, CG... tutti i tipi configurati)
  const tipoCat = maisonCatTipoBuono(cat);
  // Sezione Maison
  const tipoSel = document.getElementById('maison-man-tipo');
  if (tipoSel && tipoCat) {
    tipoSel.value = tipoCat;
    tipoSel.dispatchEvent(new Event('change'));
    tipoSel.dataset.auto = '1';
  } else if (tipoSel && tipoSel.dataset.auto === '1' && tipoSel.value) {
    tipoSel.value = '';
    tipoSel.dispatchEvent(new Event('change'));
  }
  // Sezione Inventario - Buono a Cliente
  const invTipoSel = document.getElementById('inv-usc-tipo');
  if (invTipoSel && tipoCat && buonoInInventario(tipoCat)) {
    invTipoSel.value = tipoCat;
  }
  // Ricalcola qty se c'è già un importo
  _autoCalcolaBuoniManuale();
}
// Nome scritto a mano senza sceglierlo dall elenco: se e' un cliente del budget (nome intero)
// vale come averlo scelto; con piu' nomi ("A / B") cambia solo il conteggio dei nomi
function _maisonManNomeCambiato() {
  const el = document.getElementById('maison-man-nome');
  if (!el) return;
  const v = el.value.trim().toLowerCase();
  const b = v && !v.includes('/') ? getBudgetReparto().find((x) => x.nome.toLowerCase() === v) : null;
  if (b) _preimpostaTipoMaison(b.categoria || '');
  else _autoCalcolaBuoniManuale();
}
// Dati di partenza del numero di buoni: quanti nomi, PX, importo, tipo
function _maisonManFonte() {
  const val = (id) => ((document.getElementById(id) || {}).value || '').trim();
  const nNomi =
    val('maison-man-nome')
      .split(/\s*\/\s*/)
      .filter((n) => n).length || 1;
  return [
    nNomi,
    parseInt(val('maison-man-px')) || 1,
    parseFloat(val('maison-man-importo')) || 0,
    val('maison-man-tipo'),
  ].join('|');
}
// Numero di buoni proposto per il modulo (null se manca tipo o importo)
function _maisonManAutoQty() {
  const [nNomi, px, importo, tipo] = _maisonManFonte().split('|');
  if (!tipo || !BUONO_VALORI[tipo]) return null;
  return _buoniAutoQty(importo, BUONO_VALORI[tipo], +nNomi, _ripartisciPx(+px, +nNomi)[0]);
}
// L operatore corregge a mano il numero di buoni: la correzione vale per questi dati di partenza
function _maisonManQtyAMano() {
  const qtyEl = document.getElementById('maison-man-qty');
  if (!qtyEl) return;
  qtyEl.dataset.manuale = '1';
  qtyEl.dataset.fonte = _maisonManFonte();
}
// NUMERO DI BUONI DA SOLO (ripristinato 16/10/2026, era cosi' da marzo al 24/09): scegliendo il
// tipo o il cliente con la categoria, o cambiando importo, PX o numero di nomi, N buoni diventa
// importo / valore del buono arrotondato in su (_buoniAutoQty). Una correzione a mano resta
// finche' non cambia uno di quei dati; se cambia, il calcolo riparte (il dato nuovo vince).
function _autoCalcolaBuoniManuale() {
  const qtyEl = document.getElementById('maison-man-qty');
  if (!qtyEl) return;
  const fonte = _maisonManFonte();
  if (qtyEl.dataset.manuale === '1' && qtyEl.dataset.fonte === fonte) return;
  delete qtyEl.dataset.manuale;
  qtyEl.dataset.fonte = fonte;
  const q = _maisonManAutoQty();
  if (q) qtyEl.value = q;
  else if (!(parseInt(qtyEl.value) >= 1)) qtyEl.value = 1;
}
// Export
function esportaMaisonCSV() {
  const data = getMaisonFiltrati();
  if (!data.length) {
    toast('Nessun dato');
    return;
  }
  // Raggruppato per cliente con buoni e categoria
  const _catLabels = maisonCatMappa('label');
  const byNome = {};
  data.forEach((r) => {
    if (!byNome[r.nome]) byNome[r.nome] = { tot: 0, px: 0, visite: 0, buoni: {} };
    const d = byNome[r.nome];
    d.tot += parseFloat(r.costo || 0);
    d.px += r.px || 0;
    d.visite++;
    const _bq = (() => {
      const m = (r.note || '').match(buonoRegexQta());
      return m ? parseInt(m[1]) : 1;
    })();
    if (r.tipo_buono) d.buoni[r.tipo_buono] = (d.buoni[r.tipo_buono] || 0) + _bq;
  });
  const sorted = Object.entries(byNome).sort((a, b) => b[1].tot - a[1].tot);
  const _cols = buoniColonne(data);
  const rows = [['Cliente', 'Categoria', 'Visite', 'PX'].concat(_cols, ['Totale CHF', 'Media CHF'])];
  sorted.forEach(([n, d]) => {
    const budget = maisonClienteDi(n);
    const cat = budget && budget.categoria ? _catLabels[budget.categoria] || '' : '';
    rows.push([n, cat, d.visite, d.px, ..._cols.map((c) => d.buoni[c] || ''), fmtCHF(d.tot), fmtCHF(d.tot / d.visite)]);
  });
  rows.push([
    'TOTALE',
    '',
    sorted.reduce((s, c) => s + c[1].visite, 0),
    sorted.reduce((s, c) => s + c[1].px, 0) + ' PX',
    ..._cols.map((b) => {
      const t = sorted.reduce((s, c) => s + (c[1].buoni[b] || 0), 0);
      return t ? t + ' ' + b : '';
    }),
    'CHF ' + fmtCHF(sorted.reduce((s, c) => s + c[1].tot, 0)),
    '',
  ]);
  const blob = new Blob(
    ['\uFEFF' + rows.map((r) => r.map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(';')).join('\n')],
    { type: 'text/csv;charset=utf-8' },
  );
  Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(blob),
    download: 'costi_maison_' + _maisonFilePeriodo(data) + '.csv',
  }).click();
  toast('CSV esportato!');
}
async function esportaMaisonPDF() {
  const data = getMaisonFiltrati();
  if (!data.length) {
    toast('Nessun dato');
    return;
  }
  if (!window.jspdf) {
    toast('Caricamento PDF...');
    if (!(await caricaJsPDF())) {
      toastErrore('Non riesco a preparare il PDF: controlla la connessione internet e riprova');
      return;
    }
  }
  const _catLabels = maisonCatMappa('label');
  const _catColors = maisonCatMappa('rgb');
  const byNome = {};
  data.forEach((r) => {
    if (!byNome[r.nome]) byNome[r.nome] = { tot: 0, px: 0, visite: 0, buoni: {} };
    const d = byNome[r.nome];
    d.tot += parseFloat(r.costo || 0);
    d.px += r.px || 0;
    d.visite++;
    const _bq = (() => {
      const m = (r.note || '').match(buonoRegexQta());
      return m ? parseInt(m[1]) : 1;
    })();
    if (r.tipo_buono) d.buoni[r.tipo_buono] = (d.buoni[r.tipo_buono] || 0) + _bq;
  });
  const sorted = Object.entries(byNome).sort((a, b) => b[1].tot - a[1].tot);
  const totale = sorted.reduce((s, c) => s + c[1].tot, 0);
  const _cols = buoniColonne(data);
  try {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF('portrait', 'mm', 'a4');
    const pw = doc.internal.pageSize.getWidth();
    let y = 14;
    identitaLogoPdf(doc, pw / 2, y, 40, 22.5, true);
    y += 28;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text('Costi Maison', pw / 2, y, { align: 'center' });
    y += 7;
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100);
    const fd = (document.getElementById('maison-filt-dal') || {}).value,
      fa = (document.getElementById('maison-filt-al') || {}).value;
    let _periodoLabel = '';
    if (fd && fa) {
      _periodoLabel =
        new Date(fd + 'T12:00:00').toLocaleDateString('it-IT') +
        ' · ' +
        new Date(fa + 'T12:00:00').toLocaleDateString('it-IT');
    } else if (data.length) {
      const _dates = data.map((r) => r.data_giornata).sort();
      const _d1 = new Date(_dates[0] + 'T12:00:00');
      const _d2 = new Date(_dates[_dates.length - 1] + 'T12:00:00');
      if (_d1.getMonth() === _d2.getMonth() && _d1.getFullYear() === _d2.getFullYear())
        _periodoLabel = MESI_FULL[_d1.getMonth()] + ' ' + _d1.getFullYear();
      else
        _periodoLabel =
          MESI_FULL[_d1.getMonth()] +
          ' ' +
          _d1.getFullYear() +
          ' · ' +
          MESI_FULL[_d2.getMonth()] +
          ' ' +
          _d2.getFullYear();
    } else {
      _periodoLabel = 'Tutti i dati';
    }
    doc.text(_periodoLabel + ' · ' + identita().azienda, pw / 2, y, {
      align: 'center',
    });
    y += 10;
    doc.setTextColor(0);
    doc.autoTable({
      theme: 'grid',
      startY: y,
      margin: { left: 16, right: 16 },
      head: [['Cliente', 'Categoria', 'Visite', 'PX'].concat(_cols, ['Totale CHF', 'Media CHF'])],
      body: sorted.map(([n, d]) => {
        const budget = maisonClienteDi(n);
        const cat = budget && budget.categoria ? _catLabels[budget.categoria] || '' : '';
        return [n, cat, d.visite, d.px, ..._cols.map((c) => d.buoni[c] || ''), fmtCHF(d.tot), fmtCHF(d.tot / d.visite)];
      }),
      showFoot: 'lastPage',
      foot: [
        [
          'TOTALE',
          '',
          sorted.reduce((s, c) => s + c[1].visite, 0),
          sorted.reduce((s, c) => s + c[1].px, 0) + ' PX',
          ..._cols.map((b) => {
            const t = sorted.reduce((s, c) => s + (c[1].buoni[b] || 0), 0);
            return t ? t + ' ' + b : '';
          }),
          'CHF ' + fmtCHF(totale),
          '',
        ],
      ],
      headStyles: { fillColor: [26, 18, 8], halign: 'center' },
      footStyles: {
        fillColor: [245, 243, 238],
        textColor: [0, 0, 0],
        fontStyle: 'bold',
      },
      styles: {
        lineColor: [220, 215, 205],
        lineWidth: 0.15,
        fontSize: 7.5,
        cellPadding: 2.5,
        lineColor: [220, 215, 205],
        lineWidth: 0.15,
      },
      columnStyles: {
        0: { cellWidth: 38, halign: 'left' },
        1: { cellWidth: 28, halign: 'left' },
        2: { halign: 'center', cellWidth: 14 },
        3: { halign: 'center', cellWidth: 12 },
        ...Object.fromEntries(_cols.map((c, i) => [4 + i, { halign: 'center', cellWidth: 10 }])),
        [4 + _cols.length]: { halign: 'right', cellWidth: 22 },
        [5 + _cols.length]: { halign: 'right', cellWidth: 18 },
      },
      didParseCell: function (d) {
        if (d.section === 'body' && d.column.index === 1) {
          const c = Object.entries(_catLabels).find(([k, v]) => v === d.cell.raw);
          if (c && _catColors[c[0]]) {
            d.cell.styles.textColor = _catColors[c[0]];
            d.cell.styles.fontStyle = 'bold';
          }
        }
      },
      alternateRowStyles: { fillColor: [250, 247, 242] },
    });
    y = doc.lastAutoTable.finalY + 6;
    const tp = doc.internal.getNumberOfPages();
    for (let i = 1; i <= tp; i++) {
      doc.setPage(i);
      doc.setFontSize(7);
      doc.setTextColor(150);
      doc.text(
        identita().azienda + ' · Costi Maison · Pag. ' + i + '/' + tp,
        16,
        doc.internal.pageSize.getHeight() - 8,
      );
    }
    mostraPdfPreview(doc, 'costi_maison_' + _maisonFilePeriodo(data) + '.pdf', 'Costi Maison');
  } catch (e) {
    console.error(e);
    toast('Errore PDF: ' + e.message);
  }
}

// ========================
// SPESE EXTRA
// ========================
const SE_TIPI_LABEL = {
  cena_esterna: 'Cena esterna',
  pranzo_esterno: 'Pranzo esterno',
  rimborso: 'Rimborso spese',
  viaggio: 'Viaggio',
  biglietti: 'Biglietti',
  regalo: 'Regalo',
  hotel: 'Hotel/Alloggio',
  altro: 'Altro',
};
const SE_TIPI_COLOR = {
  cena_esterna: '#c0392b',
  pranzo_esterno: '#e67e22',
  rimborso: '#2980b9',
  viaggio: '#8e44ad',
  biglietti: '#2c6e49',
  regalo: '#b8860b',
  hotel: '#1a4a7a',
  altro: '#8a7d6b',
};
let _seFpInit = false;
function initSpeseExtraFP() {
  if (_seFpInit || !window.flatpickr) return;
  _seFpInit = true;
  flatpickr('#se-data', {
    locale: 'it',
    dateFormat: 'Y-m-d',
    altInput: true,
    altFormat: 'd/m/Y',
    allowInput: false,
  });
  const o = {
    locale: 'it',
    dateFormat: 'Y-m-d',
    altInput: true,
    altFormat: 'd/m/Y',
    allowInput: false,
    onChange: () => renderSpeseExtra(),
  };
  flatpickr('#se-filt-dal', o);
  flatpickr('#se-filt-al', o);
}
function acFiltraSpeseExtra() {
  const inp = document.getElementById('se-beneficiario'),
    drop = document.getElementById('ac-se-benef');
  if (!inp || !drop) return;
  const v = inp.value.toLowerCase();
  const nomi = [
    ...new Set([...getSpeseReparto().map((r) => r.beneficiario), ...getMaisonRepartoExpanded().map((r) => r.nome)]),
  ].sort();
  const f = v ? nomi.filter((n) => n.toLowerCase().includes(v)) : nomi;
  if (!f.length) {
    drop.classList.remove('show');
    return;
  }
  drop.innerHTML = f
    .slice(0, 12)
    .map(
      (n) =>
        "<div onmousedown=\"document.getElementById('se-beneficiario').value='" +
        _jsArg(n) +
        "';document.getElementById('ac-se-benef').classList.remove('show')\">" +
        escP(n) +
        '</div>',
    )
    .join('');
  drop.classList.add('show');
}
// un salvataggio alla volta: il doppio click creava righe doppie (unaVoltaSola in utils.js)
function salvaSpeseExtra() {
  return unaVoltaSola('spese-extra-salva', () => _salvaSpeseExtraEsegui());
}
async function _salvaSpeseExtraEsegui() {
  let benef = capitalizzaNome(document.getElementById('se-beneficiario').value.trim());
  const tipo = document.getElementById('se-tipo').value;
  const data = document.getElementById('se-data').value;
  const luogo = document.getElementById('se-luogo').value.trim();
  const importo = parseFloat(document.getElementById('se-importo').value) || 0;
  const desc = document.getElementById('se-descrizione').value.trim();
  if (!benef) {
    toast('Inserisci il beneficiario');
    _highlightField('se-beneficiario');
    return;
  }
  const nomeEsistente =
    getMaisonRepartoExpanded().find((r) => r.nome.toLowerCase() === benef.toLowerCase()) ||
    getSpeseReparto().find((r) => r.beneficiario.toLowerCase() === benef.toLowerCase());
  if (!nomeEsistente) {
    const simile = _trovaNomeSimileMaison(benef);
    if (simile && simile.tipo === 'simile') {
      if (
        await chiediConferma(
          'Hai scritto "' + benef + '" ma esiste "' + simile.nome + '". Usare "' + simile.nome + '"?',
        )
      )
        benef = simile.nome;
    } else if (simile && simile.tipo === 'ambiguo') {
      const scelto = await _maisonScegliTraSimili(benef, simile.nomi);
      if (scelto === null) return;
      benef = scelto;
    }
  }
  if (!data) {
    toast('Seleziona la data');
    return;
  }
  if (!importo) {
    toast("Inserisci l'importo");
    return;
  }
  if (importo < 0) {
    toastErrore('Importo non valido: deve essere maggiore di zero.');
    return;
  }
  // Controllo duplicati: stesso beneficiario + stessa data + stesso importo
  const seDup = getSpeseReparto().find(
    (r) =>
      r.beneficiario.toLowerCase() === benef.toLowerCase() &&
      r.data_spesa === data &&
      parseFloat(r.importo) === importo,
  );
  if (seDup) {
    if (
      !(await chiediConferma(
        benef +
          ' ha già una spesa di ' +
          importo.toFixed(2) +
          ' CHF il ' +
          new Date(data + 'T12:00:00').toLocaleDateString('it-IT') +
          '.\n\nVuoi aggiungere comunque?',
      ))
    )
      return;
  }
  const px = parseInt(document.getElementById('se-px').value) || 1;
  try {
    const rec = {
      beneficiario: benef,
      tipo,
      descrizione: desc + (px > 1 ? ' (' + px + ' px)' : ''),
      importo,
      data_spesa: data,
      luogo,
      operatore: getOperatore(),
      reparto_dip: currentReparto,
    };
    const r = await secPost('spese_extra', rec);
    speseExtraCache.unshift(r[0]);
    document.getElementById('se-beneficiario').value = '';
    document.getElementById('se-luogo').value = '';
    document.getElementById('se-importo').value = '';
    document.getElementById('se-descrizione').value = '';
    document.getElementById('se-px').value = '1';
    const fp = document.getElementById('se-data');
    if (fp && fp._flatpickr) fp._flatpickr.clear();
    logAzione('Spesa extra', benef + ' · ' + SE_TIPI_LABEL[tipo] + ' · ' + importo.toFixed(2) + ' CHF');
    renderSpeseExtra();
    renderMaisonDashboard();
    toast('Spesa aggiunta');
  } catch (e) {
    toastNonRiuscito('Spesa extra NON salvata', e);
  }
}
async function eliminaSpeseExtra(id) {
  const _s = speseExtraCache.find((x) => x.id === id);
  if (
    !(await chiediConferma(
      _s
        ? 'Eliminare la spesa di ' +
            _s.beneficiario +
            ' (' +
            fmtCHF(_s.importo) +
            ' CHF del ' +
            String(_s.data_spesa || '')
              .split('-')
              .reverse()
              .join('.') +
            ')?'
        : 'Eliminare questa spesa?',
    ))
  )
    return;
  try {
    await secDel('spese_extra', 'id=eq.' + id);
    speseExtraCache = speseExtraCache.filter((x) => x.id !== id);
    renderSpeseExtra();
    renderMaisonDashboard();
    logAzione('Eliminata spesa extra', 'ID ' + id);
    toast('Eliminata');
  } catch (e) {
    toastNonRiuscito('Spesa extra NON eliminata', e);
  }
}
function modificaSpeseExtra(id) {
  const s = speseExtraCache.find((x) => x.id === id);
  if (!s) return;
  const b = document.getElementById('pwd-modal-content');
  b.innerHTML =
    '<h3>Modifica spesa extra</h3><div class="pwd-field"><label>Beneficiario</label><input type="text" id="edit-se-benef" value="' +
    escP(s.beneficiario) +
    '"></div><div class="pwd-field"><label>Tipo</label><select id="edit-se-tipo" style="padding:10px;width:100%"><option value="cena_esterna"' +
    (s.tipo === 'cena_esterna' ? ' selected' : '') +
    '>Cena esterna</option><option value="pranzo_esterno"' +
    (s.tipo === 'pranzo_esterno' ? ' selected' : '') +
    '>Pranzo esterno</option><option value="rimborso"' +
    (s.tipo === 'rimborso' ? ' selected' : '') +
    '>Rimborso spese</option><option value="viaggio"' +
    (s.tipo === 'viaggio' ? ' selected' : '') +
    '>Viaggio</option><option value="biglietti"' +
    (s.tipo === 'biglietti' ? ' selected' : '') +
    '>Biglietti</option><option value="regalo"' +
    (s.tipo === 'regalo' ? ' selected' : '') +
    '>Regalo</option><option value="hotel"' +
    (s.tipo === 'hotel' ? ' selected' : '') +
    '>Hotel / Alloggio</option><option value="altro"' +
    (s.tipo === 'altro' ? ' selected' : '') +
    '>Altro</option></select></div><div class="pwd-field"><label>Luogo</label><input type="text" id="edit-se-luogo" value="' +
    escP(s.luogo || '') +
    '"></div><div class="pwd-field"><label>Importo CHF</label><input type="number" id="edit-se-importo" value="' +
    s.importo +
    '" step="0.01"></div><div class="pwd-field"><label>Descrizione</label><input type="text" id="edit-se-desc" value="' +
    escP(s.descrizione || '') +
    '"></div><div class="pwd-modal-btns"><button class="btn-modal-cancel" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">Annulla</button><button class="btn-modal-ok" onclick="salvaModificaSE(' +
    id +
    ')">Salva</button></div>';
  document.getElementById('pwd-modal').classList.remove('hidden');
}
async function salvaModificaSE(id) {
  const benef = capitalizzaNome(document.getElementById('edit-se-benef').value.trim());
  const tipo = document.getElementById('edit-se-tipo').value;
  const luogo = document.getElementById('edit-se-luogo').value.trim();
  const importo = parseFloat(document.getElementById('edit-se-importo').value) || 0;
  const desc = document.getElementById('edit-se-desc').value.trim();
  if (!benef || !importo) {
    toast('Compila beneficiario e importo');
    return;
  }
  if (importo < 0) {
    toastErrore('Importo non valido: deve essere maggiore di zero.');
    return;
  }
  try {
    await secPatch('spese_extra', 'id=eq.' + id, {
      beneficiario: benef,
      tipo,
      luogo,
      importo,
      descrizione: desc,
    });
    const s = speseExtraCache.find((x) => x.id === id);
    if (s) {
      s.beneficiario = benef;
      s.tipo = tipo;
      s.luogo = luogo;
      s.importo = importo;
      s.descrizione = desc;
    }
    document.getElementById('pwd-modal').classList.add('hidden');
    renderSpeseExtra();
    renderMaisonDashboard();
    logAzione('Modifica spesa extra', benef + ' ' + importo + ' CHF');
    toast('Modificata');
    // Riapri scheda cliente se era aperta
    if (
      document.getElementById('profilo-modal') &&
      !document.getElementById('profilo-modal').classList.contains('hidden')
    )
      apriDettaglioMaison(benef);
  } catch (e) {
    toastNonRiuscito('Spesa extra NON modificata', e);
  }
}
function getSpeseExtraFiltrate() {
  const fn = (document.getElementById('se-filt-nome') || {}).value || '';
  const ft = (document.getElementById('se-filt-tipo') || {}).value || '';
  const fd = (document.getElementById('se-filt-dal') || {}).value || '';
  const fa = (document.getElementById('se-filt-al') || {}).value || '';
  return getSpeseReparto().filter((r) => {
    if (fn && !r.beneficiario.toLowerCase().includes(fn.toLowerCase())) return false;
    if (ft && r.tipo !== ft) return false;
    if (fd && r.data_spesa < fd) return false;
    if (fa && r.data_spesa > fa) return false;
    return true;
  });
}
// Eliminazione per giorno/mese SOLO delle spese extra del settore corrente (admin).
// Regali e bottiglie Maison NON vengono mai toccati da queste funzioni.
function _renderSpeseExtraDel() {
  const wrap = document.getElementById('se-del-wrap');
  if (!wrap) return;
  const tutte = getSpeseReparto();
  if (!isAdmin() || !tutte.length) {
    wrap.style.display = 'none';
    wrap.innerHTML = '';
    return;
  }
  const stile =
    'padding:6px 10px;border:1px solid var(--line);border-radius:2px;font-size:var(--fs-sm,.8125rem);background:var(--paper);color:var(--ink)';
  const giorni = [...new Set(tutte.map((r) => r.data_spesa))].filter(Boolean).sort().reverse();
  const mesi = [...new Set(tutte.map((r) => (r.data_spesa || '').substring(0, 7)))].filter(Boolean).sort().reverse();
  wrap.style.display = 'inline-flex';
  wrap.innerHTML =
    '<select id="se-del-giorno" aria-label="Giorno da cancellare" style="' +
    stile +
    '"><option value="">Seleziona giorno...</option>' +
    giorni
      .map((g) => '<option value="' + g + '">' + new Date(g + 'T12:00:00').toLocaleDateString('it-IT') + '</option>')
      .join('') +
    '</select><button class="btn-act del" onclick="eliminaSpeseExtraGiorno()" style="padding:5px 12px">Elimina giorno</button>' +
    '<select id="se-del-mese" aria-label="Mese da cancellare" style="' +
    stile +
    '"><option value="">Seleziona mese...</option>' +
    mesi
      .map(
        (m) =>
          '<option value="' + m + '">' + MESI_FULL[parseInt(m.split('-')[1]) - 1] + ' ' + m.split('-')[0] + '</option>',
      )
      .join('') +
    '</select><button class="btn-act del" onclick="eliminaSpeseExtraMese()" style="padding:5px 12px">Elimina mese</button>';
}
async function eliminaSpeseExtraGiorno() {
  if (!isAdmin()) {
    toast('Solo un amministratore può eliminare le spese extra di un giorno');
    return;
  }
  const sel = document.getElementById('se-del-giorno');
  if (!sel || !sel.value) {
    toast('Seleziona un giorno');
    return;
  }
  const giorno = sel.value;
  const label = new Date(giorno + 'T12:00:00').toLocaleDateString('it-IT');
  const count = getSpeseReparto().filter((r) => r.data_spesa === giorno).length;
  const senzaNome = getSpeseAnonReparto().filter((r) => r.data_spesa === giorno).length;
  if (!count && !senzaNome) {
    toast('Nessuna spesa extra il ' + label);
    return;
  }
  // come per i Costi Maison: togliere solo i nomi (privacy) o eliminare tutto (errore)
  const modo = count ? await _speseSceltaElimina('Spese extra del ' + label) : 'tutto';
  if (!modo) return;
  if (modo === 'nomi') return _speseTogliNomiPeriodo(giorno, giorno, 'giorno ' + label);
  if (
    !(await chiediConferma(
      'Eliminare le ' +
        (count + senzaNome) +
        ' spese extra del ' +
        label +
        ' (' +
        currentReparto +
        ')?\nRegali e bottiglie NON vengono toccati.',
    ))
  )
    return;
  try {
    await _secDelReparto('spese_extra', 'data_spesa=eq.' + giorno);
    _speseImpostaCache(
      speseExtraCache
        .concat(speseExtraAnonCache)
        .filter((r) => !(r.data_spesa === giorno && (r.reparto_dip || 'slots') === currentReparto)),
    );
    logAzione('Spese extra: eliminato giorno', label + ' (' + (count + senzaNome) + ' righe, ' + currentReparto + ')');
    renderMaisonTotaliMese();
    renderSpeseExtra();
    toast('Spese extra del ' + label + ' eliminate');
  } catch (e) {
    toastNonRiuscito('Spese extra NON eliminate', e);
  }
}
async function eliminaSpeseExtraMese() {
  if (!isAdmin()) {
    toast('Solo un amministratore può eliminare le spese extra di un mese');
    return;
  }
  const sel = document.getElementById('se-del-mese');
  if (!sel || !sel.value) {
    toast('Seleziona un mese');
    return;
  }
  const mese = sel.value;
  const meseStart = mese + '-01';
  // ultimo giorno REALE del mese (mai '-31' fisso: Febbraio/Aprile fallirebbero)
  const _parti = mese.split('-');
  const _ultimoGiorno = new Date(parseInt(_parti[0]), parseInt(_parti[1]), 0).getDate();
  const meseEnd = mese + '-' + String(_ultimoGiorno).padStart(2, '0');
  const label = MESI_FULL[parseInt(_parti[1]) - 1] + ' ' + _parti[0];
  const count = getSpeseReparto().filter((r) => r.data_spesa >= meseStart && r.data_spesa <= meseEnd).length;
  const senzaNome = getSpeseAnonReparto().filter((r) => r.data_spesa >= meseStart && r.data_spesa <= meseEnd).length;
  if (!count && !senzaNome) {
    toast('Nessuna spesa extra per ' + label);
    return;
  }
  const modo = count ? await _speseSceltaElimina('Spese extra di ' + label) : 'tutto';
  if (!modo) return;
  if (modo === 'nomi') return _speseTogliNomiPeriodo(meseStart, meseEnd, label);
  if (
    !(await chiediConferma(
      'Eliminare le ' +
        (count + senzaNome) +
        ' spese extra di ' +
        label +
        ' (' +
        currentReparto +
        ')?\nRegali e bottiglie NON vengono toccati.',
    ))
  )
    return;
  try {
    await _secDelReparto('spese_extra', 'data_spesa=gte.' + meseStart + '&data_spesa=lte.' + meseEnd);
    _speseImpostaCache(
      speseExtraCache
        .concat(speseExtraAnonCache)
        .filter(
          (r) =>
            !(r.data_spesa >= meseStart && r.data_spesa <= meseEnd && (r.reparto_dip || 'slots') === currentReparto),
        ),
    );
    logAzione('Spese extra: eliminato mese', label + ' (' + (count + senzaNome) + ' righe, ' + currentReparto + ')');
    renderMaisonTotaliMese();
    renderSpeseExtra();
    const tot = count + senzaNome;
    toast('Spese extra di ' + label + ' eliminate (' + tot + (tot === 1 ? ' riga' : ' righe') + ')');
  } catch (e) {
    toastNonRiuscito('Spese extra NON eliminate', e);
  }
}
function renderSpeseExtra() {
  _renderSpeseExtraDel();
  const data = getSpeseExtraFiltrate();
  const el = document.getElementById('spese-extra-list');
  if (!el) return;
  const tot = data.reduce((s, r) => s + parseFloat(r.importo || 0), 0);
  if (!data.length) {
    el.innerHTML =
      '<div class="empty-state"><p>Nessuna spesa extra</p><small>Aggiungi una spesa compilando il form sopra</small></div>';
    return;
  }
  const nBenef = new Set(data.map((r) => r.beneficiario)).size;
  const topTipo = data.reduce((m, r) => {
    m[r.tipo] = (m[r.tipo] || 0) + 1;
    return m;
  }, {});
  const topTipoLabel =
    Object.entries(topTipo)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 1)
      .map((t) => SE_TIPI_LABEL[t[0]] || t[0])[0] || '';
  let h =
    '<div class="mini-stats-bar"><div class="mini-stat"><div class="mini-stat-num gold">' +
    fmtCHF(tot) +
    '</div><div class="mini-stat-label">Totale CHF</div></div><div class="mini-stat"><div class="mini-stat-num blue">' +
    data.length +
    '</div><div class="mini-stat-label">Spese</div></div><div class="mini-stat"><div class="mini-stat-num">' +
    nBenef +
    '</div><div class="mini-stat-label">Beneficiari</div></div>' +
    (topTipoLabel
      ? '<div class="mini-stat"><div class="mini-stat-num" style="font-size:var(--fs-lg,1.0625rem)">' +
        topTipoLabel +
        '</div><div class="mini-stat-label">Tipo frequente</div></div>'
      : '') +
    '</div>';
  // Raggruppato per beneficiario con dettaglio tipi
  const byBenef = {};
  data.forEach((r) => {
    const k = r.beneficiario;
    if (!byBenef[k]) byBenef[k] = { tot: 0, visite: 0, tipi: {} };
    byBenef[k].tot += parseFloat(r.importo || 0);
    byBenef[k].visite++;
    byBenef[k].tipi[r.tipo] = (byBenef[k].tipi[r.tipo] || 0) + 1;
  });
  const sorted = Object.entries(byBenef).sort((a, b) => b[1].tot - a[1].tot);
  h +=
    '<div style="overflow-x:auto"><table class="collab-table"><thead><tr><th>Beneficiario</th><th class="num">Visite</th><th>Tipi</th><th class="num">Totale CHF</th><th class="num">Media CHF</th><th></th></tr></thead><tbody>';
  sorted.forEach(([nome, d], idx) => {
    const ne = _jsArg(nome);
    const _seBudget = maisonClienteDi(nome);
    const _seCatBadge = maisonCatBadgeHtml(_seBudget && _seBudget.categoria, 'font-size:var(--fs-sm,.8125rem)');
    const tipiBadges = Object.entries(d.tipi)
      .map(
        ([t, n]) =>
          '<span class="mini-badge" style="background:' +
          (SE_TIPI_COLOR[t] || 'var(--muted)') +
          ';font-size:var(--fs-sm,.8125rem)">' +
          n +
          ' ' +
          (SE_TIPI_LABEL[t] || t) +
          '</span>',
      )
      .join(' ');
    h +=
      '<tr style="' +
      (idx % 2 ? 'background:rgba(0,0,0,0.03)' : '') +
      '"><td><strong><span class="entry-name" onclick="apriDettaglioMaison(\'' +
      ne +
      '\')">' +
      escP(nome) +
      '</span></strong>' +
      _seCatBadge +
      '</td><td class="num">' +
      d.visite +
      '</td><td>' +
      tipiBadges +
      '</td><td class="num"><strong>' +
      fmtCHF(d.tot) +
      '</strong></td><td class="num">' +
      fmtCHF(d.tot / d.visite) +
      '</td><td style="white-space:nowrap"><button class="btn-act edit" onclick="rinominaSpeseExtraBenef(\'' +
      ne +
      '\')" style="font-size:var(--fs-sm,.8125rem);padding:3px 8px">Rinomina</button> <button class="btn-act del" onclick="eliminaSpeseExtraBenef(\'' +
      ne +
      '\')" style="font-size:var(--fs-sm,.8125rem);padding:3px 8px">Elimina</button></td></tr>';
  });
  h +=
    '<tr style="border-top:2px solid var(--ink);background:var(--paper2)"><td><strong>TOTALE</strong></td><td class="num"><strong>' +
    data.length +
    '</strong></td><td></td><td class="num"><strong>CHF ' +
    fmtCHF(tot) +
    '</strong></td><td></td><td></td></tr></tbody></table></div>';
  el.innerHTML = h;
}
async function eliminaSpeseExtraBenef(nome) {
  const ids = speseExtraCache.filter((r) => r.beneficiario === nome && (r.reparto_dip || 'slots') === currentReparto);
  if (!ids.length) {
    toast('Nessuna spesa');
    return;
  }
  if (!(await chiediConferma('Eliminare tutte le ' + ids.length + ' spese extra di "' + nome + '"?'))) return;
  try {
    for (const r of ids) {
      await secDel('spese_extra', 'id=eq.' + r.id);
    }
    speseExtraCache = speseExtraCache.filter(
      (r) => !(r.beneficiario === nome && (r.reparto_dip || 'slots') === currentReparto),
    );
    logAzione('Eliminato spese extra', nome + ' (' + ids.length + ' righe)');
    renderSpeseExtra();
    renderMaisonDashboard();
    toast(nome + ' eliminato (' + ids.length + ' spese)');
  } catch (e) {
    toastNonRiuscito('Spese del beneficiario NON eliminate', e);
  }
}
function rinominaSpeseExtraBenef(vecchio) {
  const mc = document.getElementById('pwd-modal-content');
  mc.innerHTML =
    '<h3>Rinomina beneficiario</h3><p style="color:var(--muted);font-size:var(--fs-md,.875rem);margin-bottom:12px">Rinomina tutte le spese extra di <strong>' +
    escP(vecchio) +
    '</strong></p><div class="pwd-field"><label>Nuovo nome</label><input type="text" id="se-rename-nuovo" value="' +
    escP(vecchio) +
    '"></div><div class="pwd-modal-btns"><button class="btn-modal-cancel" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">Annulla</button><button class="btn-modal-ok" onclick="eseguiRinominaSE(\'' +
    _jsArg(vecchio) +
    '\')">Rinomina tutti</button></div>';
  document.getElementById('pwd-modal').classList.remove('hidden');
  setTimeout(() => {
    const i = document.getElementById('se-rename-nuovo');
    if (i) {
      i.focus();
      i.select();
    }
  }, 100);
}
async function eseguiRinominaSE(vecchio) {
  const nuovo = capitalizzaNome(document.getElementById('se-rename-nuovo').value.trim());
  if (!nuovo) {
    toast('Inserisci un nome');
    return;
  }
  if (nuovo === vecchio) {
    document.getElementById('pwd-modal').classList.add('hidden');
    return;
  }
  const ids = speseExtraCache
    .filter((r) => r.beneficiario === vecchio && (r.reparto_dip || 'slots') === currentReparto)
    .map((r) => r.id);
  try {
    for (const id of ids) {
      await secPatch('spese_extra', 'id=eq.' + id, { beneficiario: nuovo });
    }
    speseExtraCache.forEach((r) => {
      if (r.beneficiario === vecchio && (r.reparto_dip || 'slots') === currentReparto) r.beneficiario = nuovo;
    });
    logAzione('Rinomina spese extra', vecchio + ' → ' + nuovo + ' (' + ids.length + ' righe)');
    document.getElementById('pwd-modal').classList.add('hidden');
    renderSpeseExtra();
    toast(vecchio + ' → ' + nuovo + ' (' + ids.length + (ids.length === 1 ? ' riga' : ' righe') + ')');
  } catch (e) {
    toastNonRiuscito('Beneficiario NON rinominato', e);
  }
}
function resetSpeseExtraFiltri() {
  document.getElementById('se-filt-nome').value = '';
  document.getElementById('se-filt-tipo').value = '';
  ['se-filt-dal', 'se-filt-al'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.value = '';
      if (el._flatpickr) el._flatpickr.clear();
    }
  });
  renderSpeseExtra();
}
function esportaSpeseExtraCSV() {
  const data = getSpeseExtraFiltrate();
  if (!data.length) {
    toast('Nessun dato');
    return;
  }
  const rows = [['Data', 'Beneficiario', 'Tipo', 'Luogo', 'Descrizione', 'Importo CHF', 'Operatore']];
  data.forEach((r) => {
    rows.push([
      new Date(r.data_spesa + 'T12:00:00').toLocaleDateString('it-IT'),
      r.beneficiario,
      SE_TIPI_LABEL[r.tipo] || r.tipo,
      r.luogo || '',
      r.descrizione || '',
      fmtCHF(r.importo),
      r.operatore || '',
    ]);
  });
  const blob = new Blob(
    ['\uFEFF' + rows.map((r) => r.map((c) => '\"' + String(c).replace(/\"/g, '\"\"') + '\"').join(';')).join('\n')],
    { type: 'text/csv;charset=utf-8' },
  );
  Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(blob),
    download: 'spese_extra_' + new Date().toLocaleDateString('it-IT').replace(/\//g, '-') + '.csv',
  }).click();
  toast('CSV esportato!');
}
async function esportaSpeseExtraPDF() {
  const data = getSpeseExtraFiltrate();
  if (!data.length) {
    toast('Nessun dato');
    return;
  }
  if (!window.jspdf) {
    toast('Caricamento PDF...');
    if (!(await caricaJsPDF())) {
      toastErrore('Non riesco a preparare il PDF: controlla la connessione internet e riprova');
      return;
    }
  }
  const tot = data.reduce((s, r) => s + parseFloat(r.importo || 0), 0);
  try {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF('portrait', 'mm', 'a4');
    const pw = doc.internal.pageSize.getWidth();
    let y = 14;
    identitaLogoPdf(doc, pw / 2, y, 40, 22.5, true);
    y += 28;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text('Spese Extra', pw / 2, y, { align: 'center' });
    y += 7;
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100);
    doc.text(identita().azienda + ' · ' + data.length + ' spese · CHF ' + fmtCHF(tot), pw / 2, y, { align: 'center' });
    y += 10;
    doc.setTextColor(0);
    doc.autoTable({
      theme: 'grid',
      startY: y,
      margin: { left: 16, right: 16 },
      head: [['Data', 'Beneficiario', 'Tipo', 'Luogo', 'Descrizione', 'CHF']],
      body: data.map((r) => [
        new Date(r.data_spesa + 'T12:00:00').toLocaleDateString('it-IT'),
        r.beneficiario,
        SE_TIPI_LABEL[r.tipo] || r.tipo,
        r.luogo || '',
        r.descrizione || '',
        fmtCHF(r.importo),
      ]),
      showFoot: 'lastPage',
      foot: [['', '', '', '', 'TOTALE', 'CHF ' + fmtCHF(tot)]],
      headStyles: { fillColor: [26, 18, 8] },
      footStyles: {
        fillColor: [245, 243, 238],
        textColor: [0, 0, 0],
        fontStyle: 'bold',
      },
      styles: {
        lineColor: [220, 215, 205],
        lineWidth: 0.15,
        fontSize: 8,
        cellPadding: 3,
      },
      columnStyles: { 5: { halign: 'right' } },
      alternateRowStyles: { fillColor: [250, 247, 242] },
    });
    const tp = doc.internal.getNumberOfPages();
    for (let i = 1; i <= tp; i++) {
      doc.setPage(i);
      doc.setFontSize(7);
      doc.setTextColor(150);
      doc.text(identita().azienda + ' · Spese Extra · Pag. ' + i + '/' + tp, 16, doc.internal.pageSize.getHeight() - 8);
    }
    mostraPdfPreview(doc, 'spese_extra.pdf', 'Spese Extra');
  } catch (e) {
    toastNonRiuscito('PDF non creato', e);
  }
}

// REPARTO SWITCH
function aggiornaLoginOperatori() {
  var settore = document.getElementById('login-settore').value;
  var loginNome = document.getElementById('login-nome');
  if (!settore) {
    loginNome.innerHTML = '<option value="">-- Seleziona operatore --</option>';
    return;
  }
  var ops = operatoriAuthCache
    .map(function (o) {
      return o.nome;
    })
    .filter(function (n) {
      var rep = operatoriRepartoMap[n] || 'entrambi';
      return rep === settore || rep === 'entrambi';
    })
    .sort();
  loginNome.innerHTML =
    '<option value="">-- Amministratore (password principale) --</option>' +
    ops
      .map(function (n) {
        return '<option value="' + escP(n) + '">' + escP(n) + '</option>';
      })
      .join('');
}
function setReparto(rep) {
  // sicurezza: un operatore non-admin può andare solo nel proprio reparto
  // o nei reparti concessi come accesso extra
  if (typeof isAdmin === 'function' && !isAdmin()) {
    var _op = getOperatore();
    var _proprio = operatoriRepartoMap[_op] || 'entrambi';
    if (_proprio !== 'entrambi') {
      var _extra = typeof _accessiExtraDi === 'function' ? _accessiExtraDi(_op) : null;
      var _ok = rep === _proprio || !!(_extra && _extra[rep]);
      if (!_ok) return;
    }
  }
  // Rapporto scritto e non ancora salvato: prima si salva nel settore dove si e scritto
  if (rep !== currentReparto && typeof rapportoDaSalvare === 'function' && rapportoDaSalvare()) {
    rapportoSalvaPrima().then(() => setReparto(rep));
    return;
  }
  currentReparto = rep;
  _ricordaSettore();
  _aggiornaBottoniReparto();
  // menu dei buoni: i tipi attivi in questo settore
  if (typeof buoniRiempiSelect === 'function') buoniRiempiSelect();
  // pagine abilitate per settore: nascondi tab e, se la pagina corrente non è disponibile, torna alla Home
  if (typeof applicaVisibilita === 'function') applicaVisibilita();
  var _pgCur = localStorage.getItem('pagina_corrente') || 'dashboard';
  if (
    !['dashboard', 'diario', 'impostazioni'].includes(_pgCur) &&
    typeof isVis === 'function' &&
    !isVis(_pgCur.replace(/-/g, '_'))
  )
    switchPage('dashboard');
  if (typeof _invTabDefault === 'function') {
    _invTab = _invTabDefault();
    if (
      document.getElementById('page-inventario') &&
      document.getElementById('page-inventario').classList.contains('active')
    )
      renderInventario();
  }
  registraPushSubscription();
  // Pagine dipendenti dal settore che prima restavano "congelate" al cambio:
  var _pgAttiva = function (id) {
    var p = document.getElementById(id);
    return p && p.classList.contains('active');
  };
  if (_pgAttiva('page-formazione') && typeof renderFormazione === 'function') renderFormazione();
  if (typeof _pianoRepartoSel !== 'undefined') _pianoRepartoSel = null; // il Piano torna a seguire il settore dell'app
  _ricordaSettore();
  if (_pgAttiva('page-piano') && typeof renderPiano === 'function') renderPiano();
  if (_pgAttiva('page-impostazioni') && typeof renderCollaboratoriUI === 'function') renderCollaboratoriUI();
  if (typeof renderPromemoria === 'function') renderPromemoria();
  if (typeof aggiornaPromemoriaBadge === 'function') aggiornaPromemoriaBadge();
  if (_pgAttiva('page-promemoria') && typeof initPromemoriaUI === 'function') initPromemoriaUI();
  // Re-render TUTTE le pagine (dati devono essere sempre freschi per il reparto)
  aggiornaNomi();
  render();
  updateStats();
  renderDashboard();
  renderStatistiche();
  renderMaisonDashboard();
  renderMaisonBudgetUI();
  renderSpeseExtra();
  renderRegali();
  if (typeof renderModuliList === 'function') renderModuliList();
  if (typeof renderRapporto === 'function') renderRapporto();
  renderConsegne();
  aggiornaConsegnaBadge();
  renderCassaAlerts();
  renderRischioAlerts();
  renderAmmonimentiAlerts();
}
// Switch reparti dinamico: i bottoni vengono generati da getReparti() (configurabile da admin)
function renderRepartoSwitch() {
  var sw = document.getElementById('reparto-switch');
  if (!sw) return;
  sw.innerHTML = getReparti()
    .map(function (r) {
      return (
        '<button class="reparto-btn" id="btn-rep-' +
        r.key +
        '" onclick="setReparto(\'' +
        r.key +
        '\')">' +
        escP(r.label) +
        '</button>'
      );
    })
    .join('');
  _aggiornaBottoniReparto();
}
function _aggiornaBottoniReparto() {
  getReparti().forEach(function (r) {
    var btn = document.getElementById('btn-rep-' + r.key);
    if (!btn) return;
    var attivo = currentReparto === r.key;
    // aspetto (v440): il settore attivo e una scheda chiara con il filetto nel colore del settore
    btn.classList.toggle('attivo', attivo);
    btn.style.setProperty('--rep', r.colore || 'var(--accent)');
  });
}
function applicaRepartoVisibilita() {
  var sw = document.getElementById('reparto-switch');
  if (!sw) return;
  renderRepartoSwitch();
  var op = getOperatore();
  var opRep = operatoriRepartoMap[op] || 'entrambi';
  if (isAdmin()) opRep = 'entrambi';
  // se il reparto corrente non esiste più (disattivato), torna al primo
  if (
    !getReparti().some(function (r) {
      return r.key === currentReparto;
    })
  )
    currentReparto = settorePredefinito();
  // accessi extra: reparti aggiuntivi concessi all'operatore (solo alcune
  // sezioni, in lettura o modifica) · il selettore mostra proprio + extra
  var extraCfg = typeof _accessiExtraDi === 'function' && opRep !== 'entrambi' ? _accessiExtraDi(op) : null;
  var repartiExtra = extraCfg
    ? Object.keys(extraCfg).filter(function (k) {
        return extraCfg[k];
      })
    : [];
  if (opRep !== 'entrambi' && repartiExtra.length && getReparti().length > 1) {
    sw.style.display = 'flex';
    sw.classList.remove('hidden');
    var ammessi = [opRep].concat(repartiExtra);
    getReparti().forEach(function (r) {
      var btn = document.getElementById('btn-rep-' + r.key);
      if (btn) btn.style.display = ammessi.indexOf(r.key) !== -1 ? '' : 'none';
    });
    if (ammessi.indexOf(currentReparto) === -1) currentReparto = opRep;
    _aggiornaBottoniReparto();
    return;
  }
  // 'entrambi' = tutti i reparti; altrimenti l'operatore vede solo il proprio
  if (opRep === 'entrambi' && getReparti().length > 1) {
    sw.style.display = 'flex';
    sw.classList.remove('hidden');
  } else {
    sw.style.display = 'none';
    sw.classList.add('hidden');
    if (opRep !== 'entrambi')
      currentReparto = getReparti().some(function (r) {
        return r.key === opRep;
      })
        ? opRep
        : settorePredefinito();
  }
  _aggiornaBottoniReparto();
}
function getDatiReparto() {
  return datiCache.filter(function (e) {
    return (e.reparto_dip || 'slots') === currentReparto;
  });
}
// Le righe lette dal server si dividono: con il nome (tutte le schermate della Maison) e senza
// nome (la cancellazione automatica ha tolto i nomi, 09/12/2026): queste contano solo per
// l inventario dei buoni e per i Totali del mese, cosi nessuna lista mostra righe vuote
function _maisonImpostaCache(righe) {
  const tutte = righe || [];
  maisonCache = tutte.filter((r) => String(r.nome || '') !== '');
  maisonAnonCache = tutte.filter((r) => String(r.nome || '') === '');
}
// SPESE EXTRA: stessa divisione (09/12/2026). Le righe senza beneficiario restano solo per i
// Totali del mese; la lista, le ricerche e le schede dei clienti vedono solo quelle con il nome.
function _speseImpostaCache(righe) {
  const tutte = righe || [];
  speseExtraCache = tutte.filter((r) => String(r.beneficiario || '') !== '');
  speseExtraAnonCache = tutte.filter((r) => String(r.beneficiario || '') === '');
}
function getSpeseAnonReparto() {
  return (typeof speseExtraAnonCache !== 'undefined' ? speseExtraAnonCache : []).filter(
    (r) => (r.reparto_dip || 'slots') === currentReparto,
  );
}
function getMaisonAnonReparto() {
  return (typeof maisonAnonCache !== 'undefined' ? maisonAnonCache : []).filter(
    (r) => (r.reparto_dip || 'slots') === currentReparto,
  );
}
function getMaisonReparto() {
  return maisonCache.filter(function (r) {
    return (r.reparto_dip || 'slots') === currentReparto;
  });
}
// Riga vecchia "A / B" con un buono: il buono appartiene al nome con categoria budget
// corrispondente (bu/bl), altrimenti al primo. Prima veniva copiato su tutti e contato due volte.
function _indiceNomeConBuono(nomi, r) {
  if (!r.tipo_buono) return -1;
  var _br = getBudgetReparto();
  for (var i = 0; i < nomi.length; i++) {
    var b = _br.find(function (x) {
      return x.nome.toLowerCase() === capitalizzaNome(nomi[i]).toLowerCase();
    });
    if (b && maisonCatTipoBuono(b.categoria) && maisonCatTipoBuono(b.categoria) === r.tipo_buono) return i;
  }
  return 0;
}
function getMaisonRepartoExpanded() {
  return getMaisonReparto().flatMap(function (r) {
    if (!r.nome || !r.nome.includes('/')) return [r];
    var nomi = r.nome
      .split(/\s*\/\s*/)
      .map(function (n) {
        return n.trim();
      })
      .filter(Boolean);
    if (nomi.length < 2) return [r];
    // Costo e persone divisi con il resto all'ultimo (somme esatte), buono solo su chi lo ha
    var idxBuono = _indiceNomeConBuono(nomi, r);
    var pxQuote = _ripartisciPx(r.px || 0, nomi.length);
    var costoTot = Math.round(parseFloat(r.costo || 0) * 100);
    var costoBase = Math.floor(costoTot / nomi.length);
    return nomi.map(function (n, i) {
      var haBuono = i === idxBuono;
      var centesimi = i === nomi.length - 1 ? costoTot - costoBase * (nomi.length - 1) : costoBase;
      return Object.assign({}, r, {
        nome: capitalizzaNome(n),
        costo: centesimi / 100,
        px: pxQuote[i],
        tipo_buono: haBuono ? r.tipo_buono : null,
        note: haBuono
          ? r.note
          : (r.note || '')
              .replace(buonoRegexTogli(), '')
              .replace(/^[,\s]+|[,\s]+$/g, '')
              .trim(),
        _costoOriginale: parseFloat(r.costo || 0),
        _nCondiviso: nomi.length,
        _gruppoOriginale: r.nome,
      });
    });
  });
}
function getBudgetReparto() {
  return maisonBudgetCache.filter(function (b) {
    return (b.reparto_dip || 'slots') === currentReparto;
  });
}
// CLIENTE MAISON DI UN NOME REGISTRATO (23/10/2026, unica funzione per categoria, budget e scheda):
// 1) nome uguale (maiuscole e spazi non contano); 2) solo se il nome registrato e' di UNA parola
// (es. "Porcello") e un solo cliente ha quel cognome, quel cliente. Prima bastava il primo
// cognome uguale: "Porcello Bruno" prendeva la categoria di "Porcello Angelo", "QA-B Uno" quella
// di "QA-B Cliente BL", e un cliente tolto quella di un omonimo.
function _maisonNomeChiave(n) {
  return String(n == null ? '' : n)
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}
function maisonClienteDi(nome, lista) {
  const k = _maisonNomeChiave(nome);
  if (!k) return null;
  const clienti = lista || getBudgetReparto();
  const uguale = clienti.find((b) => _maisonNomeChiave(b.nome) === k);
  if (uguale) return uguale;
  if (k.indexOf(' ') >= 0 || k.length < 3) return null;
  const perCognome = clienti.filter((b) => _maisonNomeChiave(b.nome).split(' ')[0] === k);
  return perCognome.length === 1 ? perCognome[0] : null;
}
function getSpeseReparto() {
  return speseExtraCache.filter(function (r) {
    return (r.reparto_dip || 'slots') === currentReparto;
  });
}
// MODULI DISCIPLINARI del settore (allineamenti, RDI, apprezzamenti). I fogli di
// cambio turno stanno nella stessa tabella ma non sono moduli: si vedono in
// Piano > Cambi turno e non entrano in conteggi, rapporti e ricerche dei moduli.
function getModuliReparto() {
  return moduliCache.filter(function (m) {
    return (
      (m.reparto_dip || 'slots') === currentReparto &&
      m.tipo !== 'cambio_turno' &&
      m.tipo !== 'non_disponibilita' &&
      m.tipo !== 'formazione_piano'
    );
  });
}
function getFogliCambioReparto(rep) {
  const r = rep || currentReparto;
  return moduliCache.filter(function (m) {
    return m.tipo === 'cambio_turno' && (m.reparto_dip || 'slots') === r;
  });
}
// Collaboratori del reparto corrente ('entrambi' visibile in tutti i reparti)
function getCollaboratoriReparto() {
  return collaboratoriCache.filter(function (c) {
    var rep = c.reparto_dip || 'slots';
    return rep === currentReparto || rep === 'entrambi';
  });
}
function getValutazioniReparto() {
  return valutazioniCache.filter(function (v) {
    return (v.reparto_dip || 'slots') === currentReparto;
  });
}
function getPuntiReparto() {
  return puntiEventiCache.filter(function (p) {
    return (p.reparto_dip || 'slots') === currentReparto;
  });
}
function getConsegneReparto() {
  return consegneCache.filter(function (c) {
    return (c.reparto_dip || 'slots') === currentReparto;
  });
}
// === STORICO HR (riservato: admin + permesso storico_hr) ===
function getHrEventiReparto() {
  return hrEventiCache.filter(function (e) {
    return (e.reparto_dip || 'slots') === currentReparto;
  });
}
// Traccia in automatico gli eventi HR (categoria, impiego, premio, livello, assunzione).
// Ritorna false se non salvato (avviso gia mostrato): chi scrive solo questo non dice «fatto»
async function _insertHrEvento(nome, tipo, descrizione, dataEvento) {
  try {
    const r = await secPost('hr_eventi', {
      collaboratore: nome,
      tipo: tipo,
      descrizione: descrizione || '',
      data_evento: dataEvento || oggiLocale(),
      operatore: getOperatore(),
      reparto_dip: currentReparto,
    });
    if (r && r[0]) hrEventiCache.unshift(r[0]);
    return true;
  } catch (e) {
    // lo storico HR e un registro: una riga mancante si deve sapere
    console.error('Storico HR', tipo, nome, e);
    toastErrore('Storico HR NON aggiornato (' + nome + ': ' + tipo + '): ' + ((e && e.message) || e), 8000);
    return false;
  }
}

// === ALLEGATI STORICO HR: schede originali (PDF/Excel/immagine, max 2 MB) ===
// La tabella hr_allegati NON è in loadAll: si legge on-demand dalla scheda collaboratore.
const HR_ALLEGATO_MAX = 2 * 1024 * 1024;
const HR_ALLEGATO_MIME = {
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
};
function puoVedereAllegatiHr() {
  if (typeof puoVedereStoricoHr === 'function' && puoVedereStoricoHr()) return true;
  return typeof puoModificare === 'function' && puoModificare('gestione_formazioni');
}
async function _uploadHrAllegato(file, collaboratore, titolo) {
  const est = (file.name.split('.').pop() || '').toLowerCase();
  const mime = HR_ALLEGATO_MIME[est];
  if (!mime) {
    toast('Formato non supportato: usa PDF, Excel o immagine (jpg/png)');
    return null;
  }
  if (file.size > HR_ALLEGATO_MAX) {
    toast('File troppo grande: massimo 2 MB');
    return null;
  }
  const b64 = await new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(String(fr.result).split(',')[1]);
    fr.onerror = rej;
    fr.readAsDataURL(file);
  });
  const r = await secPost('hr_allegati', {
    collaboratore: collaboratore,
    titolo: titolo || file.name,
    filename: file.name,
    mime: mime,
    dati: b64,
    data_evento: oggiLocale(),
    operatore: getOperatore(),
    reparto_dip: currentReparto,
  });
  logAzione('Allegato HR caricato', collaboratore + ' · ' + (titolo || file.name));
  return r && r[0] ? r[0] : null;
}
window._hrAllegatiScheda = []; // ultimo elenco caricato (per apri/elimina)
async function caricaAllegatiCollab(nome) {
  const el = document.getElementById('hr-allegati-list');
  if (!el) return;
  el.innerHTML = '<p style="color:var(--muted);font-size:var(--fs-sm,.8125rem)">Caricamento allegati...</p>';
  try {
    const rows = await secGet(
      'hr_allegati?collaboratore=eq.' + encodeURIComponent(nome) + '&order=created_at.desc&limit=50',
    );
    window._hrAllegatiScheda = rows || [];
    if (!rows || !rows.length) {
      el.innerHTML = '<p style="color:var(--muted);font-size:var(--fs-sm,.8125rem)">Nessun allegato caricato.</p>';
      return;
    }
    el.innerHTML = rows
      .map((a) => {
        const d = new Date(a.created_at || a.data_evento);
        return (
          '<div class="tipo-item" style="gap:8px"><div class="tipo-item-name" style="min-width:0"><i class="icx icx-modulo"></i> ' +
          escP(a.titolo) +
          ' <span class="tipo-item-default">(' +
          escP(a.filename) +
          ' · ' +
          d.toLocaleDateString('it-IT') +
          (a.operatore ? ' · ' + escP(a.operatore) : '') +
          ')</span></div><button class="btn-del-tipo" style="color:var(--accent2);border-color:var(--accent2)" onclick="apriHrAllegato(' +
          a.id +
          ')">Apri</button>' +
          (isAdmin()
            ? '<button class="btn-del-tipo pericolo" style="margin-left:4px" onclick="eliminaHrAllegato(' +
              a.id +
              ",'" +
              _jsArg(nome) +
              '\')">Elimina</button>'
            : '') +
          '</div>'
        );
      })
      .join('');
  } catch (e) {
    el.innerHTML = '<p style="color:var(--accent);font-size:var(--fs-sm,.8125rem)">Errore caricamento allegati.</p>';
  }
}
function apriHrAllegato(id) {
  const a = (window._hrAllegatiScheda || []).find((x) => x.id === id);
  if (!a) return;
  const bin = atob(a.dati);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  // i PDF passano dall anteprima del programma (non dipende dal lettore PDF del browser)
  if (/pdf/i.test(a.mime || '') && typeof mostraPdfBlob === 'function') {
    mostraPdfBlob(new Blob([arr], { type: 'application/pdf' }), a.filename, a.filename);
    return;
  }
  const url = URL.createObjectURL(new Blob([arr], { type: a.mime }));
  const w = window.open(url, '_blank');
  if (!w) {
    // popup bloccato: scarica direttamente
    const link = document.createElement('a');
    link.href = url;
    link.download = a.filename;
    link.click();
  }
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
async function eliminaHrAllegato(id, nome) {
  if (!isAdmin()) {
    toast('Solo un amministratore può eliminare gli allegati');
    return;
  }
  if (!(await chiediConferma('Eliminare questo allegato? Operazione definitiva.'))) return;
  try {
    await secDel('hr_allegati', 'id=eq.' + id);
    logAzione('Allegato HR eliminato', 'id ' + id + ' (' + nome + ')');
    toast('Allegato eliminato');
    caricaAllegatiCollab(nome);
  } catch (e) {
    toastNonRiuscito('Allegato NON eliminato', e);
  }
}
async function caricaNuovoAllegatoScheda(input, nome) {
  const file = input.files[0];
  input.value = '';
  if (!file) return;
  if (!puoVedereAllegatiHr()) {
    toast('Non hai il permesso di caricare allegati');
    return;
  }
  const titolo = (
    (await chiediTesto('Titolo allegato (es. "Scheda valutazione 2026 · valutatore"):', file.name)) || ''
  ).trim();
  if (!titolo) return;
  try {
    const r = await _uploadHrAllegato(file, nome, titolo);
    if (r) {
      toast('Allegato caricato');
      caricaAllegatiCollab(nome);
    }
  } catch (e) {
    toastNonRiuscito('Allegato NON caricato', e);
  }
}

// === PREMIO GIUBILEO (riservato HR/admin): somma in denaro ogni N anni di servizio ===
const GIUBILEO_DEFAULT = [
  { anni: 5, importo: 500 },
  { anni: 10, importo: 1000 },
  { anni: 15, importo: 1500 },
  { anni: 20, importo: 2000 },
  { anni: 25, importo: 2500 },
  { anni: 30, importo: 3000 },
];
function getGiubileoConfig() {
  const cfg =
    typeof giubileoConfig !== 'undefined' && Array.isArray(giubileoConfig) ? giubileoConfig : GIUBILEO_DEFAULT;
  return cfg
    .filter(function (g) {
      return parseInt(g.anni) > 0 && parseFloat(g.importo) >= 0;
    })
    .slice()
    .sort(function (a, b) {
      return a.anni - b.anni;
    });
}
// Stato giubilei di un collaboratore: maturati (con o senza consegna registrata) e prossimo
function giubileiCollaboratore(c) {
  if (!c || !c.data_assunzione) return { maturati: [], prossimo: null };
  const base = new Date(c.data_assunzione + 'T12:00:00');
  if (isNaN(base)) return { maturati: [], prossimo: null };
  const oggi = new Date();
  const maturati = [];
  let prossimo = null;
  // CONGEDO NON PAGATO (RAP 5.14): solo i congedi registrati oltre la soglia
  // in mesi (regola congedo_np_mesi_anzianita) spostano i giubilei, di tutta
  // la loro durata in giorni. Il vecchio campo a mesi resta per compatibilita'.
  const mesiFermo = Math.max(0, parseInt(c.mesi_congedo_non_pagato) || 0);
  const ggFermo =
    typeof _pianoCongedoNpEffetti === 'function'
      ? _pianoCongedoNpEffetti(c.nome, oggi.getFullYear()).giorniAnzianita
      : 0;
  getGiubileoConfig().forEach(function (g) {
    const dataMat = new Date(base);
    dataMat.setFullYear(base.getFullYear() + parseInt(g.anni));
    if (mesiFermo) dataMat.setMonth(dataMat.getMonth() + mesiFermo);
    if (ggFermo) dataMat.setDate(dataMat.getDate() + ggFermo);
    const voce = {
      anni: parseInt(g.anni),
      importo: parseFloat(g.importo),
      data: dataMat.toISOString().split('T')[0],
      dataLabel: dataMat.toLocaleDateString('it-IT'),
    };
    if (dataMat <= oggi) {
      voce.registrato = hrEventiCache.some(function (e) {
        return (
          e.tipo === 'giubileo' &&
          e.collaboratore.toLowerCase() === c.nome.toLowerCase() &&
          (e.descrizione || '').indexOf('giubileo ' + voce.anni + ' anni') !== -1
        );
      });
      maturati.push(voce);
    } else if (!prossimo) {
      prossimo = voce;
    }
  });
  return { maturati: maturati, prossimo: prossimo };
}
async function registraGiubileo(nome, anni, importo, dataMat) {
  if (!puoModificareStoricoHr()) {
    toastErrore('Giubileo non registrato: serve il permesso di modificare lo Storico HR');
    return;
  }
  if (
    !(await chiediConferma(
      'Registrare la consegna del premio giubileo ' + anni + ' anni (' + fmtCHF(importo) + ' CHF) a ' + nome + '?',
    ))
  )
    return;
  const ok = await _insertHrEvento(
    nome,
    'giubileo',
    'Premio giubileo ' +
      anni +
      ' anni · ' +
      fmtCHF(importo) +
      ' CHF (maturato il ' +
      new Date(dataMat + 'T12:00:00').toLocaleDateString('it-IT') +
      ')',
  );
  // rifiutato dal database: resta l avviso con il motivo, il giubileo e ancora da registrare
  if (!ok) return;
  logAzione('Premio giubileo consegnato', nome + ' · ' + anni + ' anni, ' + fmtCHF(importo) + ' CHF');
  toast('Giubileo registrato per ' + nome);
  apriSchedaCollaboratore(nome);
}
// Notifica anticipata giubilei agli operatori con permesso Storico HR (una sola volta per giubileo).
// Il preavviso (giorni) è configurabile da admin in Impostazioni → Premio giubileo.
async function _checkGiubileiNotifiche() {
  const giorni = typeof giubileoPreavviso !== 'undefined' ? giubileoPreavviso : 60;
  if (!giorni || giorni <= 0) return;
  // avvisi a chi registra la consegna (Storico HR, modificare); senza, a chi lo vede
  const cfgHr = visibilitaConfig && (visibilitaConfig.storico_hr_modifica || visibilitaConfig.storico_hr);
  const destinatari = cfgHr && cfgHr.tipo === 'selezionati' && Array.isArray(cfgHr.operatori) ? cfgHr.operatori : [];
  if (!destinatari.length) return; // nessun operatore HR configurato: resta la card in Formazione
  const limite = new Date();
  limite.setDate(limite.getDate() + giorni);
  const daNotificare = [];
  collaboratoriCache.forEach(function (c) {
    if (c.attivo === false || !c.data_assunzione) return;
    const gb = giubileiCollaboratore(c);
    gb.maturati
      .filter(function (g) {
        return !g.registrato;
      })
      .forEach(function (g) {
        daNotificare.push({ nome: c.nome, g: g, maturato: true });
      });
    if (gb.prossimo && new Date(gb.prossimo.data + 'T12:00:00') <= limite)
      daNotificare.push({ nome: c.nome, g: gb.prossimo, maturato: false });
  });
  if (!daNotificare.length) return;
  let notificati = [];
  try {
    notificati = JSON.parse((await getImp('giubileo_notificati')) || '[]');
  } catch (e) {}
  const nuovi = daNotificare.filter(function (x) {
    return !notificati.includes(x.nome + '|' + x.g.anni);
  });
  if (!nuovi.length) return;
  nuovi.forEach(function (x) {
    inviaPush(
      destinatari,
      'Giubileo ' + (x.maturato ? 'maturato' : 'in arrivo') + ': ' + x.nome,
      x.g.anni + ' anni il ' + x.g.dataLabel + ' · ' + fmtCHF(x.g.importo) + ' CHF',
      'general',
      true,
    );
    notificati.push(x.nome + '|' + x.g.anni);
  });
  // controllo automatico all'accesso, non un'azione dell'utente: niente voce nella barretta
  // Annulla (23/10/2026, controllo A28: compariva «Annulla (1) Notifiche giubileo»)
  const scrivi = async () => {
    await setImp('giubileo_notificati', JSON.stringify(notificati.slice(-500)));
    logAzione('Notifiche giubileo', nuovi.length + ' avvisi inviati a HR');
  };
  if (window.Annulla && typeof window.Annulla.senzaTraccia === 'function') await window.Annulla.senzaTraccia(scrivi);
  else await scrivi();
}
// STORICO HR: due permessi distinti (v348). "storico_hr" = VEDERE i dati HR
// (contratto, anzianita, giubilei, congedi, allegati, costo errori, malattie,
// percorso disciplinare); "storico_hr_modifica" = MODIFICARLI. Il database
// applica le stesse regole (migrazione 20260887).
function puoVedereStoricoHr() {
  return (
    isAdmin() ||
    (typeof puoModificare === 'function' && (puoModificare('storico_hr') || puoModificare('storico_hr_modifica')))
  );
}
function puoModificareStoricoHr() {
  return isAdmin() || (typeof puoModificare === 'function' && puoModificare('storico_hr_modifica'));
}
// VALUTAZIONI ANNUALI: le vede chi ha "vista_valutazioni" o chi le gestisce
function puoVedereValutazioni() {
  return (
    isAdmin() ||
    (typeof puoModificare === 'function' &&
      (puoModificare('vista_valutazioni') || puoModificare('gestione_valutazioni')))
  );
}
// Anzianità: giorni di servizio senza i congedi non pagati, e testo leggibile
function anzianitaGiorni(dataAss, mesiFermo, nome) {
  let giorni = Math.floor((Date.now() - new Date(dataAss + 'T12:00:00').getTime()) / 86400000);
  // i congedi non pagati oltre la soglia non contano come servizio (RAP 5.14)
  const fermo = Math.max(0, parseInt(mesiFermo) || 0);
  if (fermo) giorni -= Math.round(fermo * 30.44);
  if (nome && typeof _pianoCongedoNpEffetti === 'function')
    giorni -= _pianoCongedoNpEffetti(nome, new Date().getFullYear()).giorniAnzianita;
  return giorni;
}
function anzianitaLabel(dataAss, mesiFermo, nome) {
  if (!dataAss) return '';
  const giorni = anzianitaGiorni(dataAss, mesiFermo, nome);
  if (giorni < 0) return '';
  // anni e mesi di calendario (prima 365 e 30 giorni: «4 anni e 12 mesi», 25 anni con 5 giorni di
  // anticipo); i congedi che non contano spostano avanti l inizio
  const oggi = new Date();
  const inizio = new Date(dataAss + 'T12:00:00');
  inizio.setDate(inizio.getDate() + Math.floor((oggi - inizio) / 86400000) - giorni);
  let mesiTot = (oggi.getFullYear() - inizio.getFullYear()) * 12 + oggi.getMonth() - inizio.getMonth();
  if (oggi.getDate() < inizio.getDate()) mesiTot--;
  const anni = Math.floor(mesiTot / 12);
  const mesi = mesiTot % 12;
  if (anni > 0)
    return anni + (anni === 1 ? ' anno' : ' anni') + (mesi ? ' e ' + mesi + (mesi === 1 ? ' mese' : ' mesi') : '');
  if (mesi > 0) return mesi + (mesi === 1 ? ' mese' : ' mesi');
  return giorni + ' giorni';
}

// === INVENTARIO ===
let _invTab = 'buoni';
// Campo dell'inventario che collega un preassegno alla riga Maison che lo ha pareggiato.
// Va usato ovunque: leggere r.maison_id (che non esiste) faceva comparire la riga due volte.
const INV_CAMPO_PAREGGIO = 'pareggio_maison_id';
function getInventarioReparto() {
  return inventarioCache.filter((r) => (r.reparto_dip || 'slots') === currentReparto);
}
// MOVIMENTI DEI BUONI (23/10/2026): un'unica lista per la tabella a schermo, il CSV, il PDF e le
// giacenze, cosi' i conti tornano sempre. Ogni riga ha _conta = quanto sposta la giacenza:
//   Carico +q · Uscita manuale -q · Pre-assegnato -q (anche quando poi e' pareggiato con la Maison:
//   prima, pareggiato, il buono non contava piu' e la giacenza risaliva) · Da Maison -q, oppure 0
//   se un pre-assegnato in attesa dello stesso tipo e cliente lo copre gia' (stato "Coperto").
// Le righe Maison gia' pareggiate non compaiono: il buono e' quello del pre-assegnato.
const INV_MOV_ETICHETTE = {
  entrata: 'Carico',
  uscita: 'Uscita manuale',
  preassegno: 'Pre-assegnato',
  auto: 'Da Maison',
};
function _invMovimentiBuoni(inv, maison) {
  const buoni = (inv || getInventarioReparto()).filter((r) => r.categoria === 'buono');
  const linkedIds = new Set(buoni.filter((r) => r[INV_CAMPO_PAREGGIO]).map((r) => r[INV_CAMPO_PAREGGIO]));
  const out = buoni.map((r) => {
    const q = parseInt(r.quantita) || 0;
    const conta = r.movimento === 'entrata' ? q : ['uscita', 'preassegno'].includes(r.movimento) ? -q : 0;
    const stato = r.movimento === 'preassegno' ? (r.pareggiato ? 'Pareggiato' : 'In attesa') : '';
    return Object.assign({}, r, { _conta: conta, _stato: stato });
  });
  // anche le righe senza nome (la cancellazione automatica toglie i nomi, non i buoni dati:
  // prima la riga spariva e la giacenza risaliva); solo i buoni veri, non Maison Unico/Lounge
  (maison || getMaisonReparto().concat(getMaisonAnonReparto()))
    .filter((r) => r.tipo_buono && buonoInInventario(r.tipo_buono) && !linkedIds.has(r.id))
    .forEach((r) => {
      const q = _contaBuoniFromNote(r);
      // senza nome: coperta se il server, prima di togliere il nome, ha ricordato il
      // pre-assegnato che la copriva (preassegno_id) e quello e ancora in attesa (controllo
      // 17/12/2026: prima, tolto il nome, il buono scendeva due volte)
      const coperto = r.nome
        ? buoni.some(
            (p) =>
              p.movimento === 'preassegno' &&
              !p.pareggiato &&
              p.tipo === r.tipo_buono &&
              String(p.cliente || '').toLowerCase() === String(r.nome || '').toLowerCase(),
          )
        : !!r.preassegno_id &&
          buoni.some((p) => p.id === r.preassegno_id && p.movimento === 'preassegno' && !p.pareggiato);
      out.push({
        tipo: r.tipo_buono,
        movimento: 'auto',
        quantita: q,
        cliente: r.nome || '(nome tolto per privacy)',
        data_movimento: r.data_giornata,
        note: 'Da Maison',
        _auto: true,
        _conta: coperto ? 0 : -q,
        _stato: coperto ? 'Coperto dal pre-assegnato' : 'auto',
      });
    });
  return out.sort((a, b) => (b.data_movimento || '').localeCompare(a.data_movimento || ''));
}
function calcolaGiacenzaBuoni() {
  const inv = getInventarioReparto().filter((r) => r.categoria === 'buono');
  const giacenze = {};
  // tipi attivi e quelli disattivati che hanno ancora movimenti
  const _tipiInv = [
    ...new Set(
      buoniCodici(false)
        .filter(buonoInInventario)
        .concat(inv.map((r) => r.tipo).filter(Boolean)),
    ),
  ];
  _tipiInv.forEach((t) => (giacenze[t] = 0));
  _invMovimentiBuoni(inv).forEach((m) => {
    if (giacenze[m.tipo] !== undefined) giacenze[m.tipo] += m._conta;
  });
  return giacenze;
}
// quantita' di una riga con il segno con cui conta (0 = gia' coperta da un pre-assegnato)
function _invQtaSegno(r) {
  if (r.movimento === 'entrata') return '+' + r.quantita;
  if (r._auto && r._conta === 0) return '(' + r.quantita + ')';
  return '-' + r.quantita;
}
// quanti buoni da la riga: il numero davanti al codice del SUO tipo nella nota («2BU»), come il
// server (_maison_qta_buono; controllo 17/12/2026: prima il primo codice qualsiasi della nota,
// con «1BL 3BU» su una riga BU il programma contava 1 e il server 3); almeno 1
function _contaBuoniFromNote(r) {
  const tipo = String((r && r.tipo_buono) || '');
  const m = tipo
    ? (r.note || '').match(new RegExp('(\\d+)\\s*' + tipo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'))
    : (r.note || '').match(buonoRegexQta());
  return Math.max(1, m ? parseInt(m[1]) || 1 : 1);
}
function calcolaGiacenzeSigarette() {
  const inv = getInventarioReparto().filter((r) => r.categoria === 'sigaretta');
  const byMarca = {};
  inv.forEach((r) => {
    if (!byMarca[r.tipo]) byMarca[r.tipo] = 0;
    if (r.movimento === 'entrata') byMarca[r.tipo] += r.quantita;
    else byMarca[r.tipo] -= r.quantita;
  });
  return byMarca;
}
// Categorie inventario personalizzate (oltre a Buoni e Sigarette), gestite da admin
function getInvCategorieExtra() {
  const raw = inventarioCategorieExtra;
  // legacy (array semplice): erano le categorie condivise dei settori storici (Slots/Tavoli)
  if (Array.isArray(raw)) return _repartoStorico(currentReparto) ? raw : [];
  if (raw && typeof raw === 'object') return Array.isArray(raw[currentReparto]) ? raw[currentReparto] : [];
  return [];
}
// Le categorie base Buoni/Sigarette sono legate alla Maison: esistono nei settori con la Maison
function _invConBase() {
  return repartoConMaison(currentReparto);
}
// settore storico (REPARTI_BASE: Slots e Tavoli, dati di prima dei settori configurabili)
function _repartoStorico(key) {
  return typeof REPARTI_BASE !== 'undefined' && REPARTI_BASE.some((r) => r.key === key);
}
// SETTORE CON LA MAISON (buoni e sigarette): la proprieta maison del settore in
// reparti_config (true/false) se c e; senza, i settori storici (Slots e Tavoli, come prima).
// Un settore nuovo non ha la Maison finche maison:true non e impostato.
function repartoConMaison(key) {
  const info = typeof getRepartoInfo === 'function' ? getRepartoInfo(key) : null;
  if (info && typeof info.maison === 'boolean') return info.maison;
  return _repartoStorico(key);
}
// CATEGORIE BASE PERSONALIZZABILI (v368, solo admin): per settore Buoni e Sigarette si
// possono rinominare o nascondere (es. Sigarette ai Tavoli). Calcoli, collegamento con
// i buoni della Maison e movimenti non cambiano: cambia solo come si chiamano e se
// compaiono. Salvato nella stessa impostazione delle categorie personalizzate
// (inventario_categorie_extra, riservata all admin) sotto _base: { settore: { buoni:
// { label, nascosta }, sigarette: {...} } }.
const INV_BASE_NOMI = { buoni: 'Buoni', sigarette: 'Sigarette' };
function _invBaseCfg(key) {
  const raw = inventarioCategorieExtra;
  const b = raw && !Array.isArray(raw) && typeof raw === 'object' && raw._base ? raw._base[currentReparto] || {} : {};
  return b[key] || {};
}
function invNomeBase(key) {
  return String(_invBaseCfg(key).label || INV_BASE_NOMI[key] || key);
}
// Nome da mostrare per il valore della colonna "categoria" di una riga di inventario
// ('buono', 'sigaretta' o la chiave di una categoria personalizzata), con il nome
// rinominato dall admin per le categorie base
function invNomeCategoriaRiga(categoria) {
  if (categoria === 'buono') return invNomeBase('buoni');
  if (categoria === 'sigaretta') return invNomeBase('sigarette');
  const c = getInvCategorieExtra().find((x) => x.key === categoria);
  return (c && c.label) || String(categoria || '');
}
function _invBaseVisibile(key) {
  return _invConBase() && !_invBaseCfg(key).nascosta;
}
async function _setInvBase(key, campi) {
  let obj = inventarioCategorieExtra;
  if (Array.isArray(obj)) obj = { slots: obj, tavoli: obj.slice() };
  if (!obj || typeof obj !== 'object') obj = {};
  obj._base = obj._base || {};
  obj._base[currentReparto] = obj._base[currentReparto] || {};
  obj._base[currentReparto][key] = Object.assign({}, obj._base[currentReparto][key] || {}, campi);
  inventarioCategorieExtra = obj;
  await _saveInvCategorieExtra();
}
async function rinominaCategoriaBase(key) {
  if (!isAdmin()) return;
  const prima = invNomeBase(key);
  const nuovo = await chiediTesto(
    'Nuovo nome per "' +
      prima +
      '" nel settore ' +
      repartoLabel(currentReparto) +
      ' (vuoto = ' +
      INV_BASE_NOMI[key] +
      '):',
    prima,
  );
  if (nuovo === null) return;
  const label = nuovo.trim();
  if (label && getInvCategorieExtra().some((c) => c.label.toLowerCase() === label.toLowerCase())) {
    toast('Esiste già una categoria con questo nome');
    return;
  }
  await _setInvBase(key, { label: label && label !== INV_BASE_NOMI[key] ? label : '' });
  logAzione(
    'Inventario: categoria rinominata',
    repartoLabel(currentReparto) + ' · ' + prima + ' → ' + invNomeBase(key),
  );
  renderInventario();
}
async function nascondiCategoriaBase(key, nascondi) {
  if (!isAdmin()) return;
  const nome = invNomeBase(key);
  if (
    nascondi &&
    !(await chiediConferma(
      'Nascondere "' +
        nome +
        '" nel settore ' +
        repartoLabel(currentReparto) +
        '?\n\nI movimenti registrati restano nel database' +
        (key === 'buoni' ? ' e i buoni della Maison continuano a funzionare' : '') +
        '. Si rimette con "Mostra ' +
        nome +
        '" accanto alle schede.',
    ))
  )
    return;
  await _setInvBase(key, { nascosta: !!nascondi });
  logAzione(
    'Inventario: categoria ' + (nascondi ? 'nascosta' : 'mostrata'),
    repartoLabel(currentReparto) + ' · ' + nome,
  );
  if (nascondi && _invTab === key) _invTab = '';
  else if (!nascondi) _invTab = key;
  renderInventario();
}
// titoli delle sezioni Buoni/Sigarette con il nome scelto (testo originale se non rinominata)
function _invAggiornaTitoli() {
  // segnaposto (Es: Marlboro Gold...) generici quando la categoria e rinominata
  document.querySelectorAll('[data-inv-ph]').forEach((el) => {
    if (!el.dataset.invPhOrig) el.dataset.invPhOrig = el.placeholder;
    el.placeholder = _invBaseCfg(el.dataset.invCat).label ? el.dataset.invPh : el.dataset.invPhOrig;
  });
  document.querySelectorAll('[data-inv-titolo]').forEach((el) => {
    const k = el.dataset.invCat;
    const rinominata = !!_invBaseCfg(k).label;
    const testo = rinominata
      ? el.dataset.invTitolo.replace('{n}', invNomeBase(k)).replace('{nm}', invNomeBase(k).toLowerCase())
      : el.dataset.invOriginale;
    let comandi = '';
    if (isAdmin() && /^(Giacenza|Scorta) /.test(el.dataset.invOriginale))
      comandi =
        '<span><button onclick="rinominaCategoriaBase(\'' +
        k +
        '\')" style="font-size:var(--fs-sm,.8125rem);padding:3px 10px;background:var(--paper);border:1px solid var(--line-forte);color:var(--ink);border-radius:var(--r-1);cursor:pointer">Rinomina</button> <button onclick="nascondiCategoriaBase(\'' +
        k +
        '\',true)" style="font-size:var(--fs-sm,.8125rem);padding:3px 10px;background:var(--paper);border:1px solid var(--line-forte);color:var(--ink);border-radius:var(--r-1);cursor:pointer">Nascondi in questo settore</button></span>';
    if (comandi) {
      el.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap';
      el.innerHTML = '<span>' + escP(testo) + '</span>' + comandi;
    } else el.textContent = testo;
  });
}
function _invTabDefault() {
  if (_invBaseVisibile('buoni')) return 'buoni';
  if (_invBaseVisibile('sigarette')) return 'sigarette';
  const c = getInvCategorieExtra();
  return c.length ? c[0].key : '';
}
function _setInvCategorieReparto(lista) {
  let obj = inventarioCategorieExtra;
  if (Array.isArray(obj)) obj = { slots: obj, tavoli: obj.slice() }; // migra il formato legacy
  if (!obj || typeof obj !== 'object') obj = {};
  obj[currentReparto] = lista;
  inventarioCategorieExtra = obj;
}
// CATEGORIE DELL INVENTARIO PER SETTORE (decisione del titolare 01/11/2026): le crea, rinomina
// e toglie chi ha la pagina Inventario nel proprio settore (o in un settore extra con la
// modifica), oltre all amministratore. Il database controlla che cambino solo le categorie dei
// settori dell operatore (upsert_impostazione, migrazione 20260932_b). Buoni e Sigarette
// (nomi, nascondi) restano dell amministratore.
function _invPuoGestireCategorie() {
  if (isAdmin()) return true;
  if (typeof isVis === 'function' && !isVis('inventario')) return false;
  if (typeof _inRepartoExtra === 'function' && _inRepartoExtra())
    return typeof _extraPuoModificare === 'function' && _extraPuoModificare();
  return true;
}
// true = salvato. Se il database rifiuta (permesso, settore) si dice il motivo e si rileggono
// le categorie salvate, cosi la pagina non mostra una categoria che non esiste
async function _saveInvCategorieExtra() {
  try {
    await setImp('inventario_categorie_extra', JSON.stringify(inventarioCategorieExtra));
    return true;
  } catch (e) {
    toastErrore('Categorie dell’inventario non salvate: ' + ((e && e.message) || e), 8000);
    try {
      const v = await getImp('inventario_categorie_extra');
      inventarioCategorieExtra = v ? JSON.parse(v) : {};
    } catch (_) {}
    renderInventario();
    return false;
  }
}
function _renderInvTabs() {
  const wrap = document.getElementById('inv-tabs');
  if (!wrap) return;
  // Rimuovi tab custom esistenti (rigenerate ogni volta), tieni Buoni/Sigarette
  wrap.querySelectorAll('.inv-tab-custom, .inv-tab-admin').forEach((b) => b.remove());
  // Buoni/Sigarette solo nei settori Maison (Slots/Tavoli), con il nome scelto, se non nascoste
  wrap.querySelectorAll('.inv-tab-btn:not(.inv-tab-custom)').forEach((b) => {
    b.style.display = _invBaseVisibile(b.dataset.tab) ? '' : 'none';
    b.textContent = invNomeBase(b.dataset.tab);
  });
  const stile =
    'padding:8px 20px;border:2px solid var(--line);background:var(--paper);color:var(--ink);border-radius:2px;font-size:var(--fs-md,.875rem);font-weight:600;cursor:pointer;transition:all .2s';
  getInvCategorieExtra().forEach((cat) => {
    const b = document.createElement('button');
    b.className = 'inv-tab-btn inv-tab-custom';
    b.dataset.tab = cat.key;
    b.style.cssText = stile;
    b.textContent = cat.label;
    b.onclick = () => switchInvTab(cat.key);
    wrap.appendChild(b);
  });
  if (_invPuoGestireCategorie()) {
    const add = document.createElement('button');
    add.className = 'inv-tab-admin';
    add.style.cssText = stile + ';border-style:dashed;color:var(--accent2);border-color:var(--accent2)';
    add.textContent = '+ Categoria';
    add.title = 'Aggiungi una categoria inventario personalizzata';
    add.onclick = aggiungiCategoriaInventario;
    wrap.appendChild(add);
  }
  if (isAdmin()) {
    // categorie base nascoste: si rimettono da qui
    if (_invConBase())
      ['buoni', 'sigarette']
        .filter((k) => _invBaseCfg(k).nascosta)
        .forEach((k) => {
          const m = document.createElement('button');
          m.className = 'inv-tab-admin';
          m.style.cssText = stile + ';border-style:dashed;color:var(--muted)';
          m.textContent = 'Mostra ' + invNomeBase(k);
          m.title = 'Categoria nascosta in questo settore: rimettila';
          m.onclick = () => nascondiCategoriaBase(k, false);
          wrap.appendChild(m);
        });
  }
}
function renderInventario() {
  // tab corrente valida per questo settore? (es. 'buoni' non esiste in Valet/Cleaning)
  const _valida =
    (['buoni', 'sigarette'].includes(_invTab) && _invBaseVisibile(_invTab)) ||
    getInvCategorieExtra().some((c) => c.key === _invTab);
  if (!_valida) _invTab = _invTabDefault();
  _renderInvTabs();
  _invAggiornaTitoli();
  const custom = getInvCategorieExtra().find((c) => c.key === _invTab);
  document.getElementById('inv-section-buoni').style.display = _invTab === 'buoni' ? '' : 'none';
  document.getElementById('inv-section-sigarette').style.display = _invTab === 'sigarette' ? '' : 'none';
  const customEl = document.getElementById('inv-section-custom');
  if (customEl) customEl.style.display = custom || !_invTab ? '' : 'none';
  if (!_invTab) {
    // settore senza categorie: via anche quello che il settore aperto prima aveva lasciato
    // nelle sezioni nascoste (giacenze e movimenti di Buoni e Sigarette di un altro settore)
    ['inv-buoni-kpi', 'inv-buoni-table', 'inv-sig-kpi', 'inv-sig-table'].forEach((id) => {
      const x = document.getElementById(id);
      if (x) x.innerHTML = '';
    });
  }
  if (!_invTab && customEl) {
    customEl.innerHTML =
      '<p style="color:var(--muted);padding:20px;text-align:center">Nessuna categoria inventario per il settore ' +
      escP(repartoLabel(currentReparto)) +
      '.' +
      (_invPuoGestireCategorie()
        ? ' Usa "+ Categoria" per crearne una (es. Prodotti pulizia, Pettorine, Chiavi...).'
        : '') +
      '</p>';
    return;
  }
  if (_invTab === 'buoni') renderInventarioBuoni();
  else if (_invTab === 'sigarette') renderInventarioSigarette();
  else if (custom) renderInventarioCustom(custom);
  document.querySelectorAll('#inv-tabs .inv-tab-btn').forEach((b) => {
    const isActive = b.dataset.tab === _invTab;
    b.classList.toggle('active', isActive);
    b.style.background = isActive ? 'var(--ink)' : 'var(--paper)';
    b.style.color = isActive ? 'var(--paper)' : 'var(--ink)';
    b.style.borderColor = isActive ? 'var(--ink)' : 'var(--line)';
  });
  // Card richiudibili: la scorta/giacenza resta aperta, carico/uscita/movimenti si chiudono
  if (typeof initCardRichiudibili === 'function') initCardRichiudibili('page-inventario', ['Scorta', 'Giacenza']);
}
function switchInvTab(tab) {
  _invTab = tab;
  renderInventario();
}
// --- Gestione categorie custom (admin) ---
async function aggiungiCategoriaInventario() {
  if (!_invPuoGestireCategorie()) {
    toastErrore('Categorie dell’inventario: serve la pagina Inventario nel tuo settore');
    return;
  }
  const nome = await chiediTesto('Nome della nuova categoria inventario (es: Accendini, Gadget, Ombrelli...):');
  if (nome === null) return;
  const label = nome.trim();
  if (!label) return;
  const key =
    'cat_' +
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
  if (
    ['buoni', 'sigarette'].includes(key) ||
    getInvCategorieExtra().find((c) => c.key === key) ||
    (_invConBase() && ['buoni', 'sigarette'].some((k) => invNomeBase(k).toLowerCase() === label.toLowerCase()))
  ) {
    toast('Categoria già esistente');
    return;
  }
  _setInvCategorieReparto([...getInvCategorieExtra(), { key, label }]);
  if (!(await _saveInvCategorieExtra())) return;
  logAzione('Inventario: categoria aggiunta', label);
  _invTab = key;
  renderInventario();
  toast('Categoria "' + label + '" aggiunta');
}
async function rinominaCategoriaInventario(key) {
  if (!_invPuoGestireCategorie()) return;
  const cat = getInvCategorieExtra().find((c) => c.key === key);
  if (!cat) return;
  const nuovo = await chiediTesto('Nuovo nome per "' + cat.label + '":', cat.label);
  if (nuovo === null) return;
  const label = nuovo.trim();
  if (!label) return;
  const vecchio = cat.label;
  cat.label = label;
  if (!(await _saveInvCategorieExtra())) return;
  logAzione('Inventario: categoria rinominata', vecchio + ' → ' + label);
  renderInventario();
}
async function rimuoviCategoriaInventario(key) {
  if (!_invPuoGestireCategorie()) return;
  const cat = getInvCategorieExtra().find((c) => c.key === key);
  if (!cat) return;
  const nMov = getInventarioReparto().filter((r) => r.categoria === key).length;
  if (
    !(await chiediConferma(
      'Rimuovere la categoria "' +
        cat.label +
        '"?' +
        (nMov ? '\n\nI ' + nMov + ' movimenti registrati restano nel database ma non saranno più visibili.' : ''),
    ))
  )
    return;
  _setInvCategorieReparto(getInvCategorieExtra().filter((c) => c.key !== key));
  if (!(await _saveInvCategorieExtra())) return;
  logAzione('Inventario: categoria rimossa', cat.label);
  _invTab = _invTabDefault();
  renderInventario();
}
// USCITA PIU GRANDE DELLA GIACENZA: prima veniva accettata e la scorta andava sotto zero.
// Non c e un caso in cui sia giusto (i pezzi arrivati si registrano prima con Carica):
// si blocca e si dice quanti ce ne sono. Ritorna true se l uscita si puo registrare.
function _invUscitaPossibile(giacenza, qty, articolo) {
  const g = Math.max(0, parseInt(giacenza) || 0);
  if (qty <= g) return true;
  toastErrore(
    'Uscita non registrata: di ' +
      articolo +
      (g ? ' ce ne sono solo ' + g : ' non ce ne sono in scorta') +
      ' (richiesti ' +
      qty +
      '). Se sono arrivati nuovi pezzi, registra prima il carico.',
    9000,
  );
  return false;
}
// --- Sezione generica per categoria custom: giacenze, carico, uscita, movimenti ---
function _giacenzeCustom(catKey) {
  const inv = getInventarioReparto().filter((r) => r.categoria === catKey);
  const byArt = {};
  inv.forEach((r) => {
    if (!byArt[r.tipo]) byArt[r.tipo] = 0;
    if (r.movimento === 'entrata') byArt[r.tipo] += r.quantita;
    else byArt[r.tipo] -= r.quantita;
  });
  return byArt;
}
function renderInventarioCustom(cat) {
  const el = document.getElementById('inv-section-custom');
  if (!el) return;
  const adm = _invPuoGestireCategorie();
  const giacenze = _giacenzeCustom(cat.key);
  const articoli = Object.entries(giacenze)
    .filter(([, v]) => v > 0)
    .sort((a, b) => a[0].localeCompare(b[0]));
  const totale = articoli.reduce((s, [, v]) => s + v, 0);
  let html =
    '<div class="main-card"><div class="card-header" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><span>Scorta ' +
    escP(cat.label) +
    '</span>' +
    (adm
      ? '<span><button onclick="rinominaCategoriaInventario(\'' +
        cat.key +
        '\')" style="font-size:var(--fs-sm,.8125rem);padding:3px 10px;background:var(--paper);border:1px solid var(--line-forte);color:var(--ink);border-radius:var(--r-1);cursor:pointer;font-family:Source Sans 3,sans-serif">Rinomina</button> <button onclick="rimuoviCategoriaInventario(\'' +
        cat.key +
        '\')" style="font-size:var(--fs-sm,.8125rem);padding:3px 10px;background:none;border:1px solid #e74c3c;color:var(--c-rosso,#c0392b);border-radius:2px;cursor:pointer;font-family:Source Sans 3,sans-serif">Rimuovi categoria</button></span>'
      : '') +
    '</div>';
  html += '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:10px;padding:16px">';
  if (!articoli.length)
    html +=
      '<p style="color:var(--muted);text-align:center;padding:12px;grid-column:1/-1">Nessun articolo in scorta</p>';
  else {
    articoli.forEach(([art, qty]) => {
      html +=
        '<div class="mini-stat"><div class="mini-stat-num">' +
        qty +
        '</div><div class="mini-stat-label">' +
        escP(art) +
        '</div></div>';
    });
    html +=
      '<div class="mini-stat"><div class="mini-stat-num" style="color:var(--ink)">' +
      totale +
      '</div><div class="mini-stat-label">Totale pezzi</div></div>';
  }
  html += '</div></div>';
  // Carico
  html +=
    '<div class="main-card" style="margin-top:16px"><div class="card-header">Carico ' +
    escP(cat.label) +
    '</div><div class="form-area"><div class="form-row" style="grid-template-columns:repeat(auto-fit,minmax(100px,1fr))">' +
    '<div class="field"><label>Articolo</label><input type="text" id="inv-cust-marca" placeholder="Es: modello, marca..."></div>' +
    '<div class="field"><label>Quantità</label><input type="number" id="inv-cust-qty" value="1" min="1"></div>' +
    '<div class="field"><label>Data</label><input type="text" id="inv-cust-data" placeholder="Oggi" readonly style="cursor:pointer"></div>' +
    '<div class="field"><label>Nota</label><input type="text" id="inv-cust-nota" placeholder="Opzionale..."></div>' +
    '</div><button class="btn-salva" onclick="salvaInvCustomMovimento(\'' +
    cat.key +
    '\',\'entrata\')" style="background:#2c6e49">&#9650; Carica</button></div></div>';
  // Uscita
  html +=
    '<div class="main-card" style="margin-top:16px"><div class="card-header">Uscita ' +
    escP(cat.label) +
    '</div><div class="form-area"><div class="form-row" style="grid-template-columns:repeat(auto-fit,minmax(100px,1fr))">' +
    '<div class="field"><label>Articolo</label><select id="inv-cust-usc-marca" style="padding:11px;border:1px solid var(--line);border-radius:2px;background:var(--paper2);color:var(--ink)"><option value="">Seleziona...</option>' +
    articoli
      .map(([art, qty]) => '<option value="' + escP(art) + '">' + escP(art) + ' (' + qty + ')</option>')
      .join('') +
    '</select></div>' +
    '<div class="field"><label>A chi / destinazione</label><div class="ac-wrap"><input type="text" id="inv-cust-usc-cliente" placeholder="Cliente o destinazione..." oninput="acFiltraMaison(\'inv-cust-usc-cliente\',\'ac-inv-cust-usc\')" onfocus="acFiltraMaison(\'inv-cust-usc-cliente\',\'ac-inv-cust-usc\')"><div class="ac-drop" id="ac-inv-cust-usc"></div></div></div>' +
    '<div class="field"><label>Quantità</label><input type="number" id="inv-cust-usc-qty" value="1" min="1"></div>' +
    '<div class="field"><label>Data</label><input type="text" id="inv-cust-usc-data" placeholder="Oggi" readonly style="cursor:pointer"></div>' +
    '</div><button class="btn-salva" onclick="salvaInvCustomMovimento(\'' +
    cat.key +
    '\',\'uscita\')" style="background:#c0392b">&#9660; Uscita</button></div></div>';
  // Movimenti
  const rows = getInventarioReparto()
    .filter((r) => r.categoria === cat.key)
    .sort((a, b) => (b.data_movimento || '').localeCompare(a.data_movimento || ''));
  html +=
    '<div class="main-card" style="margin-top:16px"><div class="card-header">Movimenti ' + escP(cat.label) + '</div>';
  if (!rows.length) html += '<p style="color:var(--muted);padding:16px;text-align:center">Nessun movimento</p>';
  else {
    html +=
      '<div style="padding:12px 18px;overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:var(--fs-md,.875rem)"><thead><tr style="border-bottom:2px solid var(--line);text-align:left"><th style="padding:8px">Data</th><th style="padding:8px">Articolo</th><th style="padding:8px">Qty</th><th style="padding:8px">Movimento</th><th style="padding:8px">Destinazione</th><th style="padding:8px">Nota</th><th style="padding:8px"></th></tr></thead><tbody>';
    rows.forEach((r) => {
      const d = r.data_movimento ? new Date(r.data_movimento + 'T12:00:00').toLocaleDateString('it-IT') : '';
      const isIn = r.movimento === 'entrata';
      html +=
        '<tr style="border-bottom:1px solid var(--line)"><td style="padding:6px 8px;color:var(--muted);font-size:var(--fs-sm,.8125rem)">' +
        d +
        '</td><td style="padding:6px 8px;font-weight:600">' +
        escP(r.tipo) +
        '</td><td style="padding:6px 8px;font-weight:700;color:' +
        (isIn ? 'var(--c-verde,#2c6e49)' : 'var(--c-rosso,#c0392b)') +
        '">' +
        (isIn ? '+' : '-') +
        r.quantita +
        '</td><td style="padding:6px 8px;color:' +
        (isIn ? 'var(--c-verde,#2c6e49)' : 'var(--c-rosso,#c0392b)') +
        '">' +
        (isIn ? '&#9650; Carico' : '&#9660; Uscita') +
        '</td><td style="padding:6px 8px">' +
        escP(r.cliente || '') +
        '</td><td style="padding:6px 8px;color:var(--muted)">' +
        escP(r.note || '') +
        '</td><td style="padding:6px 8px"><div style="display:flex;gap:4px"><button class="entry-action-btn" onclick="modificaInventario(' +
        r.id +
        ')" title="Modifica"><i class="icx icx-modifica"></i></button><button class="entry-action-btn" onclick="eliminaInventario(' +
        r.id +
        ')" title="Elimina"><i class="icx icx-cestino"></i></button></div></td></tr>';
    });
    html += '</tbody></table></div>';
    html +=
      '<div style="padding:8px 18px 16px;display:flex;gap:8px"><button class="btn-export" onclick="esportaInventarioCSV()" style="padding:6px 14px;font-size:var(--fs-sm,.8125rem)">CSV</button><button class="btn-export btn-export-pdf" onclick="esportaInventarioPDF()" style="padding:6px 14px;font-size:var(--fs-sm,.8125rem)">PDF</button></div>';
  }
  html += '</div>';
  el.innerHTML = html;
  if (window.flatpickr) {
    const opts = { locale: 'it', dateFormat: 'Y-m-d', altInput: true, altFormat: 'd/m/Y', allowInput: false };
    ['inv-cust-data', 'inv-cust-usc-data'].forEach((id) => {
      const f = document.getElementById(id);
      if (f && !f._flatpickr) flatpickr('#' + id, opts);
    });
  }
}
// un salvataggio alla volta: il doppio click creava righe doppie (unaVoltaSola in utils.js)
function salvaInvCustomMovimento(catKey, movimento) {
  return unaVoltaSola('inventario-salva|' + catKey, () => _salvaInvCustomMovimentoEsegui(catKey, movimento));
}
async function _salvaInvCustomMovimentoEsegui(catKey, movimento) {
  const isIn = movimento === 'entrata';
  const art = isIn
    ? capitalizzaNome(((document.getElementById('inv-cust-marca') || {}).value || '').trim())
    : (document.getElementById('inv-cust-usc-marca') || {}).value;
  const qty = parseInt((document.getElementById(isIn ? 'inv-cust-qty' : 'inv-cust-usc-qty') || {}).value) || 0;
  const data = (document.getElementById(isIn ? 'inv-cust-data' : 'inv-cust-usc-data') || {}).value || oggiLocale();
  const nota = isIn ? ((document.getElementById('inv-cust-nota') || {}).value || '').trim() : '';
  const cliente = isIn ? '' : ((document.getElementById('inv-cust-usc-cliente') || {}).value || '').trim();
  if (!art) {
    toast(isIn ? "Inserisci l'articolo" : "Seleziona l'articolo");
    return;
  }
  if (!qty || qty < 1) {
    toast('Inserisci la quantità');
    return;
  }
  const cat = getInvCategorieExtra().find((c) => c.key === catKey);
  if (!isIn && !_invUscitaPossibile(_giacenzeCustom(catKey)[art], qty, art)) return;
  try {
    const r = await secPost('inventario', {
      categoria: catKey,
      tipo: art,
      movimento: movimento,
      quantita: qty,
      cliente: cliente,
      note: nota,
      data_movimento: data,
      operatore: getOperatore(),
      reparto_dip: currentReparto,
    });
    if (r && r[0]) inventarioCache.unshift(r[0]);
    logAzione(
      'Inventario ' + (cat ? cat.label : catKey),
      (isIn ? '+' : '-') + qty + ' ' + art + (cliente ? ' → ' + cliente : ''),
    );
    renderInventario();
    toast((isIn ? 'Caricati ' : 'Usciti ') + qty + ' × ' + art);
  } catch (e) {
    toastErrore('Movimento di inventario NON salvato: ' + ((e && e.message) || e));
  }
}
function renderInventarioBuoni() {
  const giacenze = calcolaGiacenzaBuoni();
  const nonPareggiati = getInventarioReparto().filter(
    (r) => r.categoria === 'buono' && r.movimento === 'preassegno' && !r.pareggiato,
  ).length;
  const kpiEl = document.getElementById('inv-buoni-kpi');
  if (kpiEl) {
    const _tipiKpi = Object.keys(giacenze);
    const _scortaBassa = _tipiKpi.filter((t) => (giacenze[t] || 0) > 0 && (giacenze[t] || 0) <= 10);
    const _scortaFinita = _tipiKpi.filter(
      (t) => (giacenze[t] || 0) <= 0 && getInventarioReparto().some((r) => r.categoria === 'buono' && r.tipo === t),
    );
    kpiEl.innerHTML =
      _tipiKpi
        .map((t) => {
          const v = giacenze[t] || 0;
          const col = v <= 0 ? 'var(--accent)' : v <= 10 ? 'var(--c-arancio,#e67e22)' : 'var(--c-verde,#2c6e49)';
          return (
            '<div class="mini-stat"><div class="mini-stat-num" style="color:' +
            col +
            '">' +
            v +
            '</div><div class="mini-stat-label">' +
            escP(buonoNome(t)) +
            '</div></div>'
          );
        })
        .join('') +
      (_scortaFinita.length
        ? '<div style="width:100%;grid-column:1/-1;margin-top:8px;padding:8px;background:rgba(192,57,43,0.15);color:var(--accent);border-radius:3px;font-size:var(--fs-md,.875rem);font-weight:600"><i class="icx icx-avviso"></i> Scorta esaurita: ' +
          _scortaFinita.join(', ') +
          '</div>'
        : '') +
      (_scortaBassa.length
        ? '<div style="width:100%;grid-column:1/-1;margin-top:8px;padding:8px;background:rgba(230,126,34,0.12);color:var(--c-arancio,#b85c0e);border-radius:3px;font-size:var(--fs-md,.875rem)"><i class="icx icx-avviso"></i> Scorta bassa (&le;10): ' +
          _scortaBassa.map((t) => t + ' (' + giacenze[t] + ')').join(', ') +
          '</div>'
        : '') +
      (nonPareggiati
        ? '<div style="width:100%;grid-column:1/-1;margin-top:8px;padding:8px;background:rgba(230,126,34,0.12);color:var(--c-arancio,#b85c0e);border-radius:3px;font-size:var(--fs-md,.875rem)"><i class="icx icx-avviso"></i> ' +
          nonPareggiati +
          ' ' +
          (nonPareggiati === 1 && invNomeBase('buoni') === 'Buoni'
            ? 'buono pre-assegnato non pareggiato'
            : escP(invNomeBase('buoni').toLowerCase()) + ' pre-assegnati non pareggiati') +
          '</div>'
        : '');
  }
  renderInventarioBuoniTable();
}
function _invPopulateAnni() {
  const anni = new Set();
  getInventarioReparto().forEach((r) => {
    if (r.data_movimento) anni.add(r.data_movimento.substring(0, 4));
  });
  getMaisonReparto()
    .filter((r) => r.tipo_buono)
    .forEach((r) => {
      if (r.data_giornata) anni.add(r.data_giornata.substring(0, 4));
    });
  const sorted = [...anni].sort().reverse();
  ['inv-b-filt-anno', 'inv-s-filt-anno'].forEach((id) => {
    const sel = document.getElementById(id);
    if (!sel) return;
    const cv = sel.value;
    sel.innerHTML =
      '<option value="">Tutti</option>' +
      sorted.map((a) => '<option' + (a === cv ? ' selected' : '') + '>' + a + '</option>').join('');
  });
}
// filtri della tabella dei buoni (gli stessi per schermo, CSV e PDF)
function _invFiltriBuoni() {
  const v = (id) => (document.getElementById(id) || {}).value || '';
  return {
    ft: v('inv-b-filt-tipo'),
    fc: v('inv-b-filt-cliente'),
    fq: v('inv-b-filt-cerca'),
    fmese: v('inv-b-filt-mese'),
    fanno: v('inv-b-filt-anno'),
    fd: v('inv-b-filt-dal'),
    fa: v('inv-b-filt-al'),
    fs: v('inv-b-filt-stato'),
  };
}
function _invFiltraBuoni(lista, f) {
  f = f || {};
  const okData = (d) => {
    if (!d) return false;
    if (f.fd && d < f.fd) return false;
    if (f.fa && d > f.fa) return false;
    if (f.fmese && d.substring(5, 7) !== f.fmese) return false;
    if (f.fanno && d.substring(0, 4) !== f.fanno) return false;
    return true;
  };
  const q = String(f.fq || '').toLowerCase();
  const c = String(f.fc || '').toLowerCase();
  return lista.filter((r) => {
    if (f.ft && r.tipo !== f.ft) return false;
    if (
      c &&
      !String(r.cliente || '')
        .toLowerCase()
        .includes(c)
    )
      return false;
    if (!okData(r.data_movimento)) return false;
    if (
      q &&
      ![r.tipo, r.cliente, r.note, r.movimento, INV_MOV_ETICHETTE[r.movimento]].some((x) =>
        String(x || '')
          .toLowerCase()
          .includes(q),
      )
    )
      return false;
    if (f.fs === 'pareggiato' && !r.pareggiato) return false;
    if (f.fs === 'non_pareggiato' && !(r.movimento === 'preassegno' && !r.pareggiato)) return false;
    return true;
  });
}
function renderInventarioBuoniTable() {
  const el = document.getElementById('inv-buoni-table');
  if (!el) return;
  _invPopulateAnni();
  const all = _invFiltraBuoni(_invMovimentiBuoni(), _invFiltriBuoni());
  if (!all.length) {
    el.innerHTML = '<p style="color:var(--muted);padding:16px;text-align:center">Nessun movimento</p>';
    return;
  }
  const movLabels = {
    entrata: '&#9650; Carico',
    uscita: '&#9660; Uscita man.',
    preassegno: '&#9660; Pre-assegnato',
    auto: '&#9660; Da Maison',
  };
  const movColors = {
    entrata: 'var(--c-verde,#2c6e49)',
    uscita: 'var(--c-rosso,#c0392b)',
    preassegno: 'var(--c-arancio,#e67e22)',
    auto: '#8a7d6b',
  };
  const tipColors = {
    BU: '#b8860b',
    BL: '#1a4a7a',
    CG: '#2c6e49',
    WL: '#7b2d8b',
  };
  let html =
    '<table style="width:100%;border-collapse:collapse;font-size:var(--fs-md,.875rem)"><thead><tr style="border-bottom:2px solid var(--line);text-align:left"><th style="padding:8px">Data</th><th style="padding:8px">Tipo</th><th style="padding:8px">Qty</th><th style="padding:8px">Movimento</th><th style="padding:8px">Cliente</th><th style="padding:8px">Stato</th><th style="padding:8px"></th></tr></thead><tbody>';
  all.forEach((r) => {
    const d = r.data_movimento ? new Date(r.data_movimento + 'T12:00:00').toLocaleDateString('it-IT') : '';
    const mov = movLabels[r.movimento] || r.movimento;
    const col = movColors[r.movimento] || 'var(--ink)';
    const stato =
      r.movimento === 'preassegno'
        ? r.pareggiato
          ? '<span style="color:var(--c-verde,#2c6e49)">&#10003; Pareggiato</span>'
          : '<span style="color:var(--c-arancio,#b85c0e)">&#9203; In attesa</span>'
        : r._auto
          ? '<span style="color:var(--muted)">' + escP(r._stato || 'auto') + '</span>'
          : '';
    const actions = r._auto
      ? ''
      : '<div style="display:flex;gap:4px"><button class="entry-action-btn" onclick="modificaInventario(' +
        r.id +
        ')" title="Modifica"><i class="icx icx-modifica"></i></button><button class="entry-action-btn" onclick="eliminaInventario(' +
        r.id +
        ')" title="Elimina"><i class="icx icx-cestino"></i></button></div>';
    html +=
      '<tr style="border-bottom:1px solid var(--line)"><td style="padding:6px 8px;white-space:nowrap;color:var(--muted);font-size:var(--fs-sm,.8125rem)">' +
      d +
      '</td><td style="padding:6px 8px"><span style="background:' +
      (tipColors[r.tipo] || 'var(--muted)') +
      ';color:white;padding:2px 8px;border-radius:2px;font-size:var(--fs-sm,.8125rem);font-weight:600">' +
      escP(r.tipo) +
      '</span></td><td style="padding:6px 8px;font-weight:700;color:' +
      col +
      '">' +
      _invQtaSegno(r) +
      '</td><td style="padding:6px 8px;color:' +
      col +
      '">' +
      mov +
      '</td><td style="padding:6px 8px">' +
      escP(r.cliente || '') +
      '</td><td style="padding:6px 8px">' +
      stato +
      '</td><td style="padding:6px 8px">' +
      actions +
      '</td></tr>';
  });
  html += '</tbody></table>';
  el.innerHTML = html;
}
function renderInventarioSigarette() {
  const giacenze = calcolaGiacenzeSigarette();
  const kpiEl = document.getElementById('inv-sig-kpi');
  if (kpiEl) {
    const brands = Object.entries(giacenze)
      .filter(([k, v]) => v > 0)
      .sort((a, b) => b[1] - a[1]);
    const totale = brands.reduce((s, [k, v]) => s + v, 0);
    kpiEl.innerHTML =
      brands
        .map(
          ([marca, qty]) =>
            '<div class="mini-stat"><div class="mini-stat-num">' +
            qty +
            '</div><div class="mini-stat-label">' +
            escP(marca) +
            '</div></div>',
        )
        .join('') +
      '<div class="mini-stat"><div class="mini-stat-num" style="color:var(--ink)">' +
      totale +
      '</div><div class="mini-stat-label">' +
      (_invBaseCfg('sigarette').label ? 'Totale pezzi' : 'Totale pacchetti') +
      '</div></div>';
    if (!brands.length)
      kpiEl.innerHTML =
        '<p style="color:var(--muted);text-align:center;padding:12px">' +
        (_invBaseCfg('sigarette').label
          ? 'Nessun pezzo di ' + escP(invNomeBase('sigarette')) + ' in scorta'
          : 'Nessuna sigaretta in scorta') +
        '</p>';
  }
  renderInventarioSigTable();
  _aggiornaMarche();
}
function renderInventarioSigTable() {
  const el = document.getElementById('inv-sig-table');
  if (!el) return;
  _invPopulateAnni();
  const fm = (document.getElementById('inv-s-filt-marca') || {}).value || '';
  const fq = (document.getElementById('inv-s-filt-cerca') || {}).value || '';
  const fmese = (document.getElementById('inv-s-filt-mese') || {}).value || '';
  const fanno = (document.getElementById('inv-s-filt-anno') || {}).value || '';
  const fd = (document.getElementById('inv-s-filt-dal') || {}).value || '';
  const fa = (document.getElementById('inv-s-filt-al') || {}).value || '';
  let rows = getInventarioReparto().filter((r) => r.categoria === 'sigaretta');
  if (fm) rows = rows.filter((r) => r.tipo.toLowerCase().includes(fm.toLowerCase()));
  if (fq) {
    const q = fq.toLowerCase();
    rows = rows.filter(
      (r) =>
        (r.tipo || '').toLowerCase().includes(q) ||
        (r.cliente || '').toLowerCase().includes(q) ||
        (r.note || '').toLowerCase().includes(q),
    );
  }
  if (fmese) rows = rows.filter((r) => r.data_movimento && r.data_movimento.substring(5, 7) === fmese);
  if (fanno) rows = rows.filter((r) => r.data_movimento && r.data_movimento.substring(0, 4) === fanno);
  if (fd) rows = rows.filter((r) => r.data_movimento >= fd);
  if (fa) rows = rows.filter((r) => r.data_movimento <= fa);
  rows.sort((a, b) => (b.data_movimento || '').localeCompare(a.data_movimento || ''));
  if (!rows.length) {
    el.innerHTML = '<p style="color:var(--muted);padding:16px;text-align:center">Nessun movimento</p>';
    return;
  }
  let html =
    '<table style="width:100%;border-collapse:collapse;font-size:var(--fs-md,.875rem)"><thead><tr style="border-bottom:2px solid var(--line);text-align:left"><th style="padding:8px">Data</th><th style="padding:8px">Marca</th><th style="padding:8px">Qty</th><th style="padding:8px">Movimento</th><th style="padding:8px">Cliente</th><th style="padding:8px">Collaboratore</th><th style="padding:8px"></th></tr></thead><tbody>';
  rows.forEach((r) => {
    const d = r.data_movimento ? new Date(r.data_movimento + 'T12:00:00').toLocaleDateString('it-IT') : '';
    const isIn = r.movimento === 'entrata';
    html +=
      '<tr style="border-bottom:1px solid var(--line)"><td style="padding:6px 8px;color:var(--muted);font-size:var(--fs-sm,.8125rem)">' +
      d +
      '</td><td style="padding:6px 8px;font-weight:600">' +
      escP(r.tipo) +
      '</td><td style="padding:6px 8px;font-weight:700;color:' +
      (isIn ? 'var(--c-verde,#2c6e49)' : 'var(--c-rosso,#c0392b)') +
      '">' +
      (isIn ? '+' : '-') +
      r.quantita +
      '</td><td style="padding:6px 8px;color:' +
      (isIn ? 'var(--c-verde,#2c6e49)' : 'var(--c-rosso,#c0392b)') +
      '">' +
      (isIn ? '&#9650; Sbagliata' : '&#9660; Data a cliente') +
      '</td><td style="padding:6px 8px">' +
      escP(r.cliente || '') +
      '</td><td style="padding:6px 8px;color:var(--muted)">' +
      escP(r.note || '') +
      '</td><td style="padding:6px 8px"><div style="display:flex;gap:4px"><button class="entry-action-btn" onclick="modificaInventario(' +
      r.id +
      ')" title="Modifica"><i class="icx icx-modifica"></i></button><button class="entry-action-btn" onclick="eliminaInventario(' +
      r.id +
      ')" title="Elimina"><i class="icx icx-cestino"></i></button></div></td></tr>';
  });
  html += '</tbody></table>';
  el.innerHTML = html;
}
// un salvataggio alla volta: il doppio click creava righe doppie (unaVoltaSola in utils.js)
function salvaInventarioCarico() {
  return unaVoltaSola('inventario-salva|buoni', () => _salvaInventarioCaricoEsegui());
}
async function _salvaInventarioCaricoEsegui() {
  const tipo = (document.getElementById('inv-carico-tipo') || {}).value;
  const qty = parseInt((document.getElementById('inv-carico-qty') || {}).value) || 0;
  const data = (document.getElementById('inv-carico-data') || {}).value || oggiLocale();
  const nota = (document.getElementById('inv-carico-nota') || {}).value || '';
  if (!tipo) {
    toast('Seleziona il tipo');
    return;
  }
  if (!qty || qty < 1) {
    toast('Inserisci la quantit\u00e0');
    return;
  }
  const rec = {
    categoria: 'buono',
    tipo: tipo,
    movimento: 'entrata',
    quantita: qty,
    data_movimento: data,
    note: nota,
    operatore: getOperatore(),
    reparto_dip: currentReparto,
  };
  try {
    const r = await secPost('inventario', rec);
    if (r && r[0]) inventarioCache.unshift(r[0]);
    document.getElementById('inv-carico-qty').value = '';
    document.getElementById('inv-carico-nota').value = '';
    const fp = document.getElementById('inv-carico-data');
    if (fp && fp._flatpickr) fp._flatpickr.clear();
    logAzione('Inventario carico', qty + ' ' + tipo);
    renderInventario();
    toast(qty + ' ' + tipo + ' caricati');
  } catch (e) {
    toastErrore('Carico di inventario NON salvato: ' + ((e && e.message) || e));
  }
}
// un salvataggio alla volta: il doppio click creava righe doppie (unaVoltaSola in utils.js)
function salvaInventarioUscita() {
  return unaVoltaSola('inventario-salva|buoni', () => _salvaInventarioUscitaEsegui());
}
async function _salvaInventarioUscitaEsegui() {
  const cliente = capitalizzaNome((document.getElementById('inv-usc-cliente') || {}).value.trim());
  const tipo = (document.getElementById('inv-usc-tipo') || {}).value;
  const qty = parseInt((document.getElementById('inv-usc-qty') || {}).value) || 0;
  const data = (document.getElementById('inv-usc-data') || {}).value || oggiLocale();
  const nota = (document.getElementById('inv-usc-nota') || {}).value || '';
  if (!cliente) {
    toast('Inserisci il cliente');
    return;
  }
  if (!tipo) {
    toast('Seleziona il tipo');
    return;
  }
  if (!qty || qty < 1) {
    toast('Inserisci la quantit\u00e0');
    return;
  }
  if (!_invUscitaPossibile(calcolaGiacenzaBuoni()[tipo], qty, tipo)) return;
  const rec = {
    categoria: 'buono',
    tipo: tipo,
    movimento: 'preassegno',
    quantita: qty,
    cliente: cliente,
    data_movimento: data,
    note: nota,
    pareggiato: false,
    operatore: getOperatore(),
    reparto_dip: currentReparto,
  };
  try {
    const r = await secPost('inventario', rec);
    if (r && r[0]) inventarioCache.unshift(r[0]);
    document.getElementById('inv-usc-cliente').value = '';
    document.getElementById('inv-usc-qty').value = '1';
    document.getElementById('inv-usc-nota').value = '';
    const fp = document.getElementById('inv-usc-data');
    if (fp && fp._flatpickr) fp._flatpickr.clear();
    logAzione('Inventario uscita', qty + ' ' + tipo + ' a ' + cliente);
    renderInventario();
    toast(qty + ' ' + tipo + ' assegnati a ' + cliente);
  } catch (e) {
    toastErrore('Uscita di inventario NON salvata: ' + ((e && e.message) || e));
  }
}
// un salvataggio alla volta: il doppio click creava righe doppie (unaVoltaSola in utils.js)
function salvaInventarioSigEntrata() {
  return unaVoltaSola('inventario-salva|sigarette', () => _salvaInventarioSigEntrataEsegui());
}
async function _salvaInventarioSigEntrataEsegui() {
  const marca = capitalizzaNome((document.getElementById('inv-sig-marca') || {}).value.trim());
  const collab = (document.getElementById('inv-sig-collab') || {}).value.trim();
  const cliente = (document.getElementById('inv-sig-cliente') || {}).value.trim();
  const qty = parseInt((document.getElementById('inv-sig-qty') || {}).value) || 1;
  const data = (document.getElementById('inv-sig-data') || {}).value || oggiLocale();
  if (!marca) {
    toast('Inserisci la marca');
    return;
  }
  const rec = {
    categoria: 'sigaretta',
    tipo: marca,
    movimento: 'entrata',
    quantita: qty,
    cliente: cliente || '',
    note: collab || '',
    data_movimento: data,
    operatore: getOperatore(),
    reparto_dip: currentReparto,
  };
  try {
    const r = await secPost('inventario', rec);
    if (r && r[0]) inventarioCache.unshift(r[0]);
    document.getElementById('inv-sig-marca').value = '';
    document.getElementById('inv-sig-collab').value = '';
    document.getElementById('inv-sig-cliente').value = '';
    logAzione('Inventario sigaretta', marca + ' (sbagliata per ' + cliente + ')');
    renderInventario();
    toast(marca + ' aggiunta alla scorta');
  } catch (e) {
    toastErrore('Entrata di sigarette NON salvata: ' + ((e && e.message) || e));
  }
}
// un salvataggio alla volta: il doppio click creava righe doppie (unaVoltaSola in utils.js)
function salvaInventarioSigUscita() {
  return unaVoltaSola('inventario-salva|sigarette', () => _salvaInventarioSigUscitaEsegui());
}
async function _salvaInventarioSigUscitaEsegui() {
  const marca = (document.getElementById('inv-sig-usc-marca') || {}).value;
  const cliente = (document.getElementById('inv-sig-usc-cliente') || {}).value.trim();
  const qty = parseInt((document.getElementById('inv-sig-usc-qty') || {}).value) || 1;
  const data = (document.getElementById('inv-sig-usc-data') || {}).value || oggiLocale();
  if (!marca) {
    toast('Seleziona la marca');
    return;
  }
  if (!cliente) {
    toast('Inserisci il cliente');
    return;
  }
  if (!_invUscitaPossibile(calcolaGiacenzeSigarette()[marca], qty, marca)) return;
  const rec = {
    categoria: 'sigaretta',
    tipo: marca,
    movimento: 'uscita',
    quantita: qty,
    cliente: cliente,
    data_movimento: data,
    operatore: getOperatore(),
    reparto_dip: currentReparto,
  };
  try {
    const r = await secPost('inventario', rec);
    if (r && r[0]) inventarioCache.unshift(r[0]);
    document.getElementById('inv-sig-usc-cliente').value = '';
    logAzione('Inventario sigaretta', marca + ' data a ' + cliente);
    renderInventario();
    toast(marca + ' data a ' + cliente);
  } catch (e) {
    toastErrore('Uscita di sigarette NON salvata: ' + ((e && e.message) || e));
  }
}
async function eliminaInventario(id) {
  const m = inventarioCache.find((r) => r.id === id);
  const cosa = m
    ? ' ' +
      (INV_MOV_ETICHETTE[m.movimento] || m.movimento || '').toLowerCase() +
      ' di ' +
      m.quantita +
      ' ' +
      m.tipo +
      (m.cliente ? ' (' + m.cliente + ')' : '') +
      ' del ' +
      String(m.data_movimento || '')
        .split('-')
        .reverse()
        .join('.')
    : '';
  if (!(await chiediConferma('Eliminare questo movimento?' + (cosa ? '\n\n' + cosa.trim() : '')))) return;
  try {
    await secDel('inventario', 'id=eq.' + id);
    inventarioCache = inventarioCache.filter((r) => r.id !== id);
    logAzione('Inventario eliminato', 'ID ' + id);
    renderInventario();
    toast('Movimento eliminato');
  } catch (e) {
    toastNonRiuscito('Movimento NON eliminato', e);
  }
}
function modificaInventario(id) {
  const r = inventarioCache.find((x) => x.id === id);
  if (!r) return;
  const b = document.getElementById('pwd-modal-content');
  const isBuono = r.categoria === 'buono';
  let html = '<h3>Modifica movimento</h3>';
  if (isBuono) {
    html +=
      '<div class="pwd-field"><label>Tipo</label><select id="inv-edit-tipo" style="width:100%;padding:8px;border:1px solid var(--line);border-radius:2px;background:var(--paper2);color:var(--ink)">' +
      buoniOpzioniHtml(r.tipo, 'entrambi') +
      '</select></div>';
  } else {
    html +=
      '<div class="pwd-field"><label>Marca</label><input type="text" id="inv-edit-tipo" value="' +
      escP(r.tipo) +
      '" style="width:100%;padding:8px;border:1px solid var(--line);border-radius:2px;background:var(--paper2);color:var(--ink)"></div>';
  }
  html +=
    '<div class="pwd-field"><label>Quantit\u00e0</label><input type="number" id="inv-edit-qty" value="' +
    r.quantita +
    '" min="1" style="width:100%;padding:8px;border:1px solid var(--line);border-radius:2px;background:var(--paper2);color:var(--ink)"></div>';
  html +=
    '<div class="pwd-field"><label>Cliente</label><input type="text" id="inv-edit-cliente" value="' +
    escP(r.cliente || '') +
    '" style="width:100%;padding:8px;border:1px solid var(--line);border-radius:2px;background:var(--paper2);color:var(--ink)"></div>';
  html +=
    '<div class="pwd-field"><label>Data</label><input type="text" id="inv-edit-data" value="' +
    (r.data_movimento ? new Date(r.data_movimento + 'T12:00:00').toLocaleDateString('it-IT') : '') +
    '" placeholder="GG/MM/AAAA" style="width:100%;padding:8px;border:1px solid var(--line);border-radius:2px;background:var(--paper2);color:var(--ink)"></div>';
  html +=
    '<div class="pwd-field"><label>Nota</label><input type="text" id="inv-edit-nota" value="' +
    escP(r.note || '') +
    '" style="width:100%;padding:8px;border:1px solid var(--line);border-radius:2px;background:var(--paper2);color:var(--ink)"></div>';
  html +=
    '<div class="pwd-modal-btns"><button class="btn-modal-cancel" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">Annulla</button><button class="btn-modal-ok" onclick="salvaModificaInventario(' +
    id +
    ')">Salva</button></div>';
  b.innerHTML = html;
  document.getElementById('pwd-modal').classList.remove('hidden');
  if (window.flatpickr)
    flatpickr('#inv-edit-data', {
      locale: 'it',
      dateFormat: 'd/m/Y',
      allowInput: true,
    });
}
async function salvaModificaInventario(id) {
  const tipo = (document.getElementById('inv-edit-tipo') || {}).value.trim();
  const qty = parseInt((document.getElementById('inv-edit-qty') || {}).value) || 1;
  const cliente = (document.getElementById('inv-edit-cliente') || {}).value.trim();
  const dataRaw = (document.getElementById('inv-edit-data') || {}).value.trim();
  const nota = (document.getElementById('inv-edit-nota') || {}).value.trim();
  let dataISO = '';
  if (dataRaw) {
    const dm = dataRaw.match(/(\d{1,2})[\/\.\-](\d{1,2})[\/\.\-](\d{2,4})/);
    if (dm) {
      const a = parseInt(dm[3]);
      dataISO = (a < 100 ? 2000 + a : a) + '-' + dm[2].padStart(2, '0') + '-' + dm[1].padStart(2, '0');
    } else dataISO = dataRaw;
  }
  const updates = { tipo: tipo, quantita: qty, cliente: cliente, note: nota };
  if (dataISO) updates.data_movimento = dataISO;
  // anche la MODIFICA non puo portare la scorta sotto zero (come le uscite nuove):
  // si prova il movimento cambiato sulla giacenza e, se va sotto, si blocca
  const c0 = inventarioCache.find((x) => x.id === id);
  if (c0) {
    const vecchio = { tipo: c0.tipo, quantita: c0.quantita };
    Object.assign(c0, { tipo: tipo, quantita: qty });
    const giac =
      c0.categoria === 'buono'
        ? calcolaGiacenzaBuoni()
        : c0.categoria === 'sigaretta'
          ? calcolaGiacenzeSigarette()
          : _giacenzeCustom(c0.categoria);
    const sotto = [...new Set([vecchio.tipo, tipo])].filter((t) => (giac[t] || 0) < 0);
    Object.assign(c0, vecchio);
    if (sotto.length) {
      toastErrore(
        'Modifica non salvata: la scorta di ' +
          sotto.join(', ') +
          ' andrebbe sotto zero. Se sono arrivati nuovi pezzi, registra prima il carico.',
        9000,
      );
      return;
    }
  }
  try {
    await secPatch('inventario', 'id=eq.' + id, updates);
    const c = inventarioCache.find((x) => x.id === id);
    if (c) Object.assign(c, updates);
    document.getElementById('pwd-modal').classList.add('hidden');
    logAzione('Inventario modificato', tipo + ' qty=' + qty);
    renderInventario();
    toast('Movimento modificato');
  } catch (e) {
    toastErrore('Movimento non modificato: ' + ((e && e.message) || e));
  }
}
// RIGA MAISON TOLTA CHE AVEVA PAREGGIATO UN PRE-ASSEGNATO (22/12/2026): il database toglie il
// collegamento ma il buono restava «Pareggiato» e non si ricollegava piu: rifatta la riga, contava
// due volte. PRIMA di cancellare le righe del filtro il pre-assegnato torna «In attesa»; il
// pareggio poi ritrova la riga nuova. Le righe gia senza nome non si rifanno: restano pareggiate.
async function _invRiapriPareggi(filtroCosti) {
  const righe = ((await secGet('costi_maison?' + filtroCosti)) || []).filter((r) => r.nome && r.tipo_buono);
  for (let i = 0; i < righe.length; i += 200) {
    const ids = righe.slice(i, i + 200).map((r) => r.id);
    const legati = await secGet(
      'inventario?movimento=eq.preassegno&' + INV_CAMPO_PAREGGIO + '=in.(' + ids.join(',') + ')',
    );
    for (const p of legati || []) {
      const dati = { pareggiato: false };
      dati[INV_CAMPO_PAREGGIO] = null;
      await secPatch('inventario', 'id=eq.' + p.id, dati);
      const c = inventarioCache.find((x) => x.id === p.id);
      if (c) Object.assign(c, dati);
    }
  }
}
async function sincronizzaPareggioBuoni() {
  const inv = getInventarioReparto().filter(
    (r) => r.categoria === 'buono' && r.movimento === 'preassegno' && !r.pareggiato,
  );
  if (!inv.length) return;
  // Una riga Maison pareggia UN solo preassegno (stesso tipo, cliente, quantita', data non
  // precedente): prima la stessa riga chiudeva piu' preassegni e i salvataggi partivano
  // in parallelo senza essere attesi
  const usati = new Set(
    getInventarioReparto()
      .filter((r) => r[INV_CAMPO_PAREGGIO])
      .map((r) => r[INV_CAMPO_PAREGGIO]),
  );
  const maison = getMaisonReparto().filter((r) => r.tipo_buono && !usati.has(r.id));
  let nPareggiati = 0;
  for (const pre of inv) {
    const match = maison.find(
      (m) =>
        !usati.has(m.id) &&
        m.tipo_buono === pre.tipo &&
        m.nome.toLowerCase() === pre.cliente.toLowerCase() &&
        m.data_giornata >= pre.data_movimento &&
        _contaBuoniFromNote(m) === (parseInt(pre.quantita) || 1),
    );
    if (!match) continue;
    try {
      const dati = { pareggiato: true };
      dati[INV_CAMPO_PAREGGIO] = match.id;
      await secPatch('inventario', 'id=eq.' + pre.id, dati);
      pre.pareggiato = true;
      pre[INV_CAMPO_PAREGGIO] = match.id;
      usati.add(match.id);
      nPareggiati++;
    } catch (e) {
      console.warn('Pre-assegnato non pareggiato:', pre.id, e); // resta in attesa, si riprova al prossimo giro
    }
  }
  const pg = document.getElementById('page-inventario');
  if (nPareggiati && pg && pg.classList.contains('active')) renderInventario();
}
function _aggiornaMarche() {
  const sel = document.getElementById('inv-sig-usc-marca');
  if (!sel) return;
  const giacenze = calcolaGiacenzeSigarette();
  const brands = Object.entries(giacenze)
    .filter(([k, v]) => v > 0)
    .sort((a, b) => a[0].localeCompare(b[0]));
  sel.innerHTML =
    '<option value="">Seleziona...</option>' +
    brands.map(([m, q]) => '<option value="' + escP(m) + '">' + escP(m) + ' (' + q + ')</option>').join('');
}
function initInventarioFP() {
  if (!window.flatpickr) return;
  const opts = {
    locale: 'it',
    dateFormat: 'Y-m-d',
    altInput: true,
    altFormat: 'd/m/Y',
    allowInput: false,
  };
  ['inv-carico-data', 'inv-usc-data', 'inv-sig-data', 'inv-sig-usc-data'].forEach((id) => {
    const el = document.getElementById(id);
    if (el && !el._flatpickr) flatpickr('#' + id, opts);
  });
  const fOpts = Object.assign({}, opts, {
    onChange: function () {
      renderInventario();
    },
  });
  ['inv-b-filt-dal', 'inv-b-filt-al', 'inv-s-filt-dal', 'inv-s-filt-al'].forEach((id) => {
    const el = document.getElementById(id);
    if (el && !el._flatpickr) flatpickr('#' + id, fOpts);
  });
}
// righe del CSV e del PDF dell'inventario (23/10/2026): per i buoni le stesse della tabella a
// schermo e delle giacenze (anche "Da Maison"), con le etichette di schermo e non i codici interni
function _invRigheEsporta(tab) {
  const cat = tab === 'buoni' ? 'buono' : tab === 'sigarette' ? 'sigaretta' : tab;
  const dIt = (x) => (x ? new Date(x + 'T12:00:00').toLocaleDateString('it-IT') : '');
  if (tab === 'buoni') {
    return {
      headers: ['Data', 'Tipo', 'Quantità', 'Movimento', 'Cliente', 'Stato', 'Nota'],
      rows: _invMovimentiBuoni().map((r) => [
        dIt(r.data_movimento),
        r.tipo || '',
        _invQtaSegno(r),
        INV_MOV_ETICHETTE[r.movimento] || r.movimento || '',
        r.cliente || '',
        r._stato === 'auto' ? '' : r._stato || '',
        r._auto ? '' : r.note || '',
      ]),
    };
  }
  const data = getInventarioReparto()
    .filter((r) => r.categoria === cat)
    .sort((a, b) => (b.data_movimento || '').localeCompare(a.data_movimento || ''));
  return {
    headers: ['Data', 'Marca', 'Quantità', 'Movimento', 'Cliente', 'Collaboratore'],
    rows: data.map((r) => [
      dIt(r.data_movimento),
      r.tipo,
      (r.movimento === 'entrata' ? '+' : '-') + r.quantita,
      r.movimento === 'entrata' ? 'Sbagliata' : 'Data a cliente',
      r.cliente || '',
      r.note || '',
    ]),
  };
}
function _invEtichettaTab() {
  return ['buoni', 'sigarette'].includes(_invTab)
    ? invNomeBase(_invTab)
    : (getInvCategorieExtra().find((c) => c.key === _invTab) || {}).label || _invTab;
}
function esportaInventarioCSV() {
  const _catLbl = _invEtichettaTab();
  const { headers, rows } = _invRigheEsporta(_invTab);
  if (!rows.length) {
    toast('Nessun movimento da esportare');
    return;
  }
  const csv = [headers, ...rows]
    .map((r) => r.map((c) => '"' + (c + '').replace(/"/g, '""') + '"').join(','))
    .join('\n');
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'inventario_' + _catLbl.toLowerCase().replace(/\s+/g, '_') + '_' + oggiLocale() + '.csv';
  a.click();
}
async function esportaInventarioPDF() {
  if (!(await assicuraLibreria('jspdf'))) return;
  if (!window.jspdf) {
    toastErrore('Non riesco a preparare il PDF: controlla la connessione internet e riprova');
    return;
  }
  const isBuoni = _invTab === 'buoni';
  const _catLbl = _invEtichettaTab();
  const { headers, rows } = _invRigheEsporta(_invTab);
  if (!rows.length) {
    toast('Nessun movimento da esportare');
    return;
  }
  if (typeof _logoB64 !== 'undefined' && !_logoB64 && typeof _loadLogo === 'function') await _loadLogo();
  const settore = repartoNomeDocumento(currentReparto);
  const jsPDF = window.jspdf.jsPDF;
  const doc = new jsPDF('landscape', 'mm', 'a4');
  const pw = doc.internal.pageSize.getWidth();
  let y = 10;
  identitaLogoPdf(doc, pw / 2, y, 32, 18, true);
  y += 24;
  doc.setFontSize(15);
  doc.setFont('helvetica', 'bold');
  doc.text('Inventario ' + _catLbl + ' · ' + settore, pw / 2, y, { align: 'center' });
  y += 6;
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100);
  doc.text(
    identita().azienda +
      ' · generato il ' +
      new Date().toLocaleDateString('it-IT') +
      ' alle ' +
      new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }),
    pw / 2,
    y,
    { align: 'center' },
  );
  doc.setTextColor(0);
  y += 6;
  if (isBuoni) {
    const giacenze = calcolaGiacenzaBuoni();
    doc.setFont('helvetica', 'bold');
    doc.text(
      'Giacenze attuali: ' +
        Object.keys(giacenze)
          .map((t) => buonoNome(t) + ' (' + t + ') ' + giacenze[t])
          .join(' · '),
      pw / 2,
      y,
      { align: 'center' },
    );
    doc.setFont('helvetica', 'normal');
    y += 4.5;
    doc.setFontSize(7.5);
    doc.setTextColor(100);
    doc.text(
      'Giacenza = carichi meno uscite manuali, pre-assegnati e buoni usati nella Maison. Una quantità tra parentesi è già contata nel suo pre-assegnato.',
      pw / 2,
      y,
      { align: 'center' },
    );
    doc.setTextColor(0);
    y += 3;
  }
  doc.autoTable({
    head: [headers],
    body: rows,
    startY: y + 2,
    theme: 'grid',
    margin: { left: 14, right: 14 },
    styles: { fontSize: 8, cellPadding: 2.5, lineColor: [220, 215, 205], lineWidth: 0.15 },
    headStyles: { fillColor: [26, 18, 8], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [250, 247, 242] },
    columnStyles: { 2: { halign: 'right' } },
  });
  const nP = doc.internal.getNumberOfPages();
  for (let p = 1; p <= nP; p++) {
    doc.setPage(p);
    doc.setFontSize(7);
    doc.setTextColor(130);
    doc.text(identita().azienda + ' · Pag. ' + p + '/' + nP, pw - 14, doc.internal.pageSize.getHeight() - 6, {
      align: 'right',
    });
  }
  doc.setTextColor(0);
  const nomeFile = 'inventario_' + _catLbl.toLowerCase().replace(/\s+/g, '_') + '_' + oggiLocale() + '.pdf';
  mostraPdfPreview(doc, nomeFile, 'Inventario ' + _catLbl + ' · ' + settore);
}

// MENU MOBILE (telefono): pannello a sinistra con le pagine in gruppi, come il menu del computer,
// e in fondo le azioni del profilo (testo, tema, stampa, esci) che al telefono non stanno in testata
function toggleMobileNav() {
  const m = document.getElementById('mobile-nav');
  if (m.classList.contains('show')) chiudiMobileNav();
  else {
    aggiornaMenuMobile();
    m.classList.add('show');
    const h = document.getElementById('hamburger-btn');
    if (h) h.setAttribute('aria-expanded', 'true');
    const v = m.querySelector('.mobile-nav-item.active') || m.querySelector('.mobile-nav-close');
    if (v) v.focus();
  }
}
function chiudiMobileNav() {
  const m = document.getElementById('mobile-nav');
  if (!m.classList.contains('show')) return;
  m.classList.remove('show');
  const h = document.getElementById('hamburger-btn');
  if (h) {
    h.setAttribute('aria-expanded', 'false');
    h.focus();
  }
}
document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape') {
    const m = document.getElementById('mobile-nav');
    if (m && m.classList.contains('show')) chiudiMobileNav();
  }
});
// voci del menu: stesse etichette e stessi gruppi del menu del computer (index.html)
const MENU_PAGINE = [
  { g: 'Oggi', page: 'dashboard', icon: 'home', label: 'Home' },
  { g: 'Oggi', page: 'diario', icon: 'diario', label: 'Diario' },
  { g: 'Oggi', page: 'rapporto', icon: 'calendario', label: 'Rapporto', vis: 'rapporto' },
  { g: 'Oggi', page: 'consegna', icon: 'penna', label: 'Consegna', vis: 'consegna', badgeId: 'consegna-badge' },
  {
    g: 'Oggi',
    page: 'promemoria',
    icon: 'clipboard',
    label: 'Promemoria',
    vis: 'promemoria',
    badgeId: 'promemoria-badge',
  },
  {
    g: 'Oggi',
    page: 'note-collega',
    icon: 'mail',
    label: 'Note colleghi',
    vis: 'note_collega',
    badgeId: 'note-badge',
  },
  { g: 'Persone', page: 'piano', icon: 'calendario', label: 'Piano', vis: 'piano' },
  { g: 'Persone', page: 'formazione', icon: 'formazione', label: 'Formazione', vis: 'formazione' },
  { g: 'Persone', page: 'moduli', icon: 'file', label: 'Moduli', vis: 'moduli' },
  { g: 'Maison e inventario', page: 'maison', icon: 'maison', label: 'Maison', vis: 'maison' },
  { g: 'Maison e inventario', page: 'inventario', icon: 'inventario', label: 'Inventario', vis: 'inventario' },
  { g: 'Strumenti', page: 'assistente', icon: 'assistente', label: 'Assistente', vis: 'assistente' },
  { g: 'Strumenti', page: 'statistiche', icon: 'stats', label: 'Statistiche del Diario', vis: 'statistiche' },
  { g: 'Strumenti', page: 'registro', icon: 'clipboard', label: 'Registro attività', vis: 'registro', adminOnly: true },
  { g: 'Strumenti', page: 'procedure', icon: 'file', label: 'Procedure' },
  { g: 'Strumenti', page: 'guida', icon: 'aiuto', label: 'Guida del programma' },
  { g: 'Strumenti', page: 'impostazioni', icon: 'settings', label: 'Impostazioni generali' },
];
function aggiornaMenuMobile() {
  try {
    if (typeof navAggiornaMenu === 'function') navAggiornaMenu();
    const items = document.getElementById('mobile-nav-items');
    if (!items) return;
    const cur = localStorage.getItem('pagina_corrente') || 'dashboard';
    const op = typeof getOperatore === 'function' ? getOperatore() : '';
    const oggi = new Date();
    let html =
      '<div class="mobile-nav-testa"><div class="mobile-nav-titolo">' +
      escP(identita().programma) +
      '</div><div class="mobile-nav-chi">' +
      (op ? escP(op) + ' · ' : '') +
      (typeof GIORNI !== 'undefined' ? GIORNI[oggi.getDay()] + ' ' : '') +
      oggi.toLocaleDateString('it-IT') +
      '</div></div>';
    let gruppoPrima = '';
    MENU_PAGINE.forEach(function (t) {
      if (t.adminOnly && !isAdmin()) return;
      if (t.vis && typeof isVis === 'function' && !isVis(t.vis)) return;
      // stessa regola del menu del computer: una voce nascosta li e nascosta anche qui
      const tabPc = document.querySelector('.nav-tabs .nav-tab[data-page="' + t.page + '"]');
      if (tabPc && tabPc.style.display === 'none') return;
      if (t.g !== gruppoPrima) {
        html += '<div class="mobile-nav-gruppo">' + t.g + '</div>';
        gruppoPrima = t.g;
      }
      var badge = t.badgeId ? document.getElementById(t.badgeId) : null;
      var badgeHtml =
        badge && badge.style.display !== 'none' && badge.textContent
          ? '<span class="nav-badge">' + escP(badge.textContent) + '</span>'
          : '';
      html +=
        '<button class="mobile-nav-item' +
        (cur === t.page ? ' active" aria-current="page' : '') +
        '" onclick="switchPage(\'' +
        t.page +
        '\');chiudiMobileNav()"><i class="icx icx-' +
        t.icon +
        '"></i> ' +
        t.label +
        badgeHtml +
        '</button>';
    });
    // azioni del profilo: al telefono la testata e nascosta, qui restano a portata di dito
    const scuro = document.body.classList.contains('dark-theme');
    const dim = document.getElementById('testo-dim-lbl');
    html +=
      '<div class="mobile-nav-gruppo">Il tuo profilo</div><div class="mobile-nav-profilo">' +
      '<div class="mobile-nav-testo" role="group" aria-label="Dimensione del testo"><button type="button" class="btn-header" onclick="cambiaDimensioneTesto(-1);this.parentNode.querySelector(\'span\').textContent=document.getElementById(\'testo-dim-lbl\').textContent" aria-label="Testo più piccolo">A&minus;</button><span>' +
      escP(dim ? dim.textContent : '100%') +
      '</span><button type="button" class="btn-header" onclick="cambiaDimensioneTesto(1);this.parentNode.querySelector(\'span\').textContent=document.getElementById(\'testo-dim-lbl\').textContent" aria-label="Testo più grande">A+</button></div>' +
      '<button type="button" class="mobile-nav-item" onclick="toggleTema();aggiornaMenuMobile()"><i class="icx icx-' +
      (scuro ? 'sole' : 'luna') +
      '"></i> ' +
      (scuro ? 'Tema chiaro' : 'Tema scuro') +
      '</button>' +
      '<button type="button" class="mobile-nav-item" onclick="chiudiMobileNav();window.print()"><i class="icx icx-stampa"></i> Stampa</button>' +
      '<button type="button" class="mobile-nav-item mobile-nav-esci" onclick="chiudiMobileNav();esci()"><i class="icx icx-esci"></i> Esci</button></div>';
    items.innerHTML = html;
    var curTab = MENU_PAGINE.find(function (t) {
      return t.page === cur;
    });
    var hBtn = document.getElementById('hamburger-btn');
    if (hBtn && curTab)
      hBtn.innerHTML =
        '<i class="icx icx-menu"></i><span class="hamburger-pagina"><i class="icx icx-' +
        curTab.icon +
        '"></i> ' +
        curTab.label +
        '</span><span class="sr-solo"> · apri il menu</span>';
  } catch (e) {
    console.error('Menu mobile error:', e);
  }
}

// AVVIO CON LA RETE CADUTA (F5 senza connessione, 22/12/2026): prima l avvio si fermava al primo
// controllo, con l elenco degli operatori vuoto o la pagina bianca, fino a un altro ricaricamento.
// Ora la schermata di accesso lo dice e la pagina riparte da sola quando la rete torna (la sessione
// resta com e).
function _avvioSenzaRete() {
  window._avvioIncompleto = true;
  document.documentElement.classList.remove('authed');
  document.getElementById('login-overlay').classList.remove('hidden');
  document.getElementById('login-error').textContent =
    'Connessione assente. La pagina riparte da sola quando la rete torna.';
  const riprova = async () => {
    if (document.getElementById('login-overlay').classList.contains('hidden')) return clearInterval(timer);
    // chi sta scrivendo la password non perde il testo
    if (document.getElementById('pwd-input').value) return;
    try {
      await sbRpc('is_default_master_pwd', { p_default_hash: DEFAULT_PWD_HASH });
      location.reload();
    } catch (e) {}
  };
  const timer = setInterval(riprova, 10000);
  window.addEventListener('online', riprova);
}
// INIT
window.addEventListener('load', async () => {
  if (localStorage.getItem('tema') === 'dark') {
    document.body.classList.add('dark-theme');
    document.getElementById('btn-tema').textContent = 'Tema chiaro';
  } // tema provvisorio, poi si applica quello dell'operatore
  document.getElementById('entries-list').innerHTML = '<div class="loading">Caricamento...</div>';
  const h = document.getElementById('login-hint');
  let _senzaRete = false;
  const defCheck = await sbRpc('is_default_master_pwd', {
    p_default_hash: DEFAULT_PWD_HASH,
  }).catch(() => {
    _senzaRete = true;
    return null;
  });
  if ((defCheck && defCheck.is_default) || operatoriAuthCache.length)
    h.innerHTML = 'Accedi come Admin oppure seleziona il tuo nome';
  // Carica mappa reparti e operatori da cache per il login
  if (!Object.keys(operatoriRepartoMap).length) {
    try {
      const cached = localStorage.getItem('_cache_operatori_reparto');
      if (cached) operatoriRepartoMap = JSON.parse(cached);
    } catch (e) {}
  }
  if (!operatoriAuthCache.length) {
    try {
      const cached = localStorage.getItem('_cache_operatori_auth');
      if (cached) operatoriAuthCache = JSON.parse(cached);
    } catch (e) {}
  }
  // Carica dal DB settori e operatori per il login (leggero, senza loadAll): login_elenco
  // da anche i settori aggiunti e il settore di ogni operatore; list_operators resta il
  // ripiego (solo nomi) se il database non la ha ancora.
  if (!(await caricaLoginElenco())) {
    try {
      const _opLogin = await sbRpc('list_operators');
      if (_opLogin && _opLogin.length) {
        operatoriAuthCache = _opLogin;
        localStorage.setItem('_cache_operatori_auth', JSON.stringify(_opLogin));
      }
    } catch (e) {}
  }
  // database vuoto: prima installazione guidata al posto dell accesso (js/primo-avvio.js)
  if (defCheck && defCheck.is_default) return primoAvvio();
  // Populate login dropdown
  aggiornaLoginOperatori();
  if (_senzaRete) return _avvioSenzaRete();
  if (_isSessionValid()) {
    // Se Face ID attivo e non gia verificato in questa tab (refresh): verifica PRIMA di entrare
    if (_hasBioForCurrentOp() && !sessionStorage.getItem('bio_verified')) {
      var bl = document.getElementById('biometric-login');
      if (bl) {
        bl.style.display = 'block';
        var _bb = document.getElementById('bio-login-btn');
        if (_bb) _bb.innerHTML = '<i class="icx icx-lucchetto"></i> ' + escP(getBioName());
      }
      var bioOk = await loginBiometrico();
      if (bioOk) {
        sessionStorage.setItem('bio_verified', '1');
        sessionStorage.setItem('session_active', '1');
      } else {
        document.getElementById('pwd-input').focus();
        var _sel = document.getElementById('login-nome');
        var _sop = localStorage.getItem('operatore_corrente');
        if (_sel && _sop) {
          for (var i = 0; i < _sel.options.length; i++) {
            if (_sel.options[i].value === _sop) {
              _sel.selectedIndex = i;
              break;
            }
          }
        }
        return;
      }
    }
    document.getElementById('login-overlay').classList.add('hidden');
    applicaTemaOperatore();
    // Valida sessione admin se presente
    if (isAdmin()) {
      const tk = getAdminToken();
      if (tk) {
        const sv = await sbRpc('validate_admin_session', { p_token: tk }).catch(() => 'rete');
        if (sv === 'rete') return _avvioSenzaRete();
        if (!sv || !sv.valid) {
          sessionStorage.removeItem('is_admin');
          sessionStorage.removeItem('admin_token');
        }
      } else {
        sessionStorage.removeItem('is_admin');
      }
    }
    // Verifica/rinnova token sessione per caricare dati
    var _opTk = getOpToken();
    if (_opTk) {
      var _vld = await sbRpc('validate_op_session', { p_token: _opTk }).catch(() => 'rete');
      if (_vld === 'rete') return _avvioSenzaRete();
      if (!_vld || !_vld.valid) {
        sessionStorage.removeItem('op_token');
        _opTk = '';
      }
    }
    if (!_opTk) {
      // rinnovo con il token scaduto o con il dispositivo biometrico registrato;
      // se nessuno dei due funziona si rientra con la password (prima bastava
      // il nome dell'operatore per ottenere una sessione nuova)
      if (!(await _renewToken())) {
        sessionStorage.removeItem('session_active');
        document.getElementById('login-overlay').classList.remove('hidden');
        return;
      }
    }
    await loadAll();
    // Se dati vuoti (possibile token scaduto/fallito), rinnova e riprova
    if (!datiCache.length && getOperatore()) {
      console.warn('Init: dati vuoti, rinnovo token...');
      if (await _renewToken()) await loadAll();
    }
    _ripristinaSettore();
    _initNoteRealtime();
    applicaVisibilita();
    var _sp = localStorage.getItem('pagina_corrente');
    switchPage(_sp || 'dashboard');
    _renderPostLogin();
    if (getOperatore()) {
      document.getElementById('operatore-display').textContent = 'Operatore: ' + getOperatore();
      // con il token: il database risponde solo per la persona collegata (migrazione 20260911)
      const authCheck = await sbRpc('check_deve_cambiare', {
        p_nome: getOperatore(),
        p_token: getOpToken(),
      }).catch(() => null);
      if (authCheck && authCheck.deve_cambiare_pwd) setTimeout(() => forzaCambioPwdOperatore(getOperatore()), 300);
      else {
        setTimeout(() => mostraNoteNonLette(), 800);
        setTimeout(() => mostraPromemoriaLogin(), 1500);
        setTimeout(() => mostraConsegnaLogin(), 2100);
      }
      if (isAdmin()) document.getElementById('tab-registro').style.display = '';
    } else if (isAdmin()) {
      document.getElementById('operatore-display').textContent = 'Admin';
      document.getElementById('tab-registro').style.display = '';
    }
  } else {
    // Face ID auto-trigger se QUALSIASI credenziale esiste (login screen)
    if (_hasBioForAnyOp()) {
      // Imposta operatore_corrente dalla credenziale per far funzionare tentaBiometrico
      var _bioC = JSON.parse(localStorage.getItem('webauthn_cred'));
      localStorage.setItem('operatore_corrente', _bioC.op);
      var bl = document.getElementById('biometric-login');
      if (bl) {
        bl.style.display = 'block';
        var _bb = document.getElementById('bio-login-btn');
        if (_bb) _bb.innerHTML = '<i class="icx icx-lucchetto"></i> ' + escP(getBioName() + ' (' + _bioC.op + ')');
      }
      setTimeout(() => tentaBiometrico(), 500);
    } else {
      // Pre-compila operatore se salvato
      var savedOp = localStorage.getItem('operatore_corrente');
      if (savedOp) {
        var sel = document.getElementById('login-nome');
        if (sel) {
          for (var i = 0; i < sel.options.length; i++) {
            if (sel.options[i].value === savedOp) {
              sel.selectedIndex = i;
              break;
            }
          }
        }
      }
      document.getElementById('pwd-input').focus();
    }
  }
  const n = new Date();
  document.getElementById('today-date').innerHTML =
    n.getDate() +
    ' ' +
    MESI[n.getMonth()] +
    ' ' +
    n.getFullYear() +
    '<br><small style="color:var(--muted);font-size:var(--fs-sm,.8125rem)">' +
    GIORNI[n.getDay()] +
    '</small>';
  // Render gia eseguito nel blocco login sopra (dopo loadAll)
  setTimeout(checkQrHash, 1200);
  // Realtime note (con fallback a polling se Supabase JS non caricato)
  _initNoteRealtime();
  // Migra vecchi gruppi note al nuovo formato (una tantum)
  _migraNoteGruppi();
  // Menu mobile
  aggiornaMenuMobile();
  // Flatpickr date pickers
  if (window.flatpickr) {
    const fpOpts = {
      locale: 'it',
      dateFormat: 'Y-m-d',
      altInput: true,
      altFormat: 'd/m/Y',
      allowInput: false,
      onChange: () => render(),
    };
    flatpickr('#filt-dal', fpOpts);
    flatpickr('#filt-al', fpOpts);
    const fpLog = {
      locale: 'it',
      dateFormat: 'Y-m-d',
      altInput: true,
      altFormat: 'd/m/Y',
      allowInput: false,
      onChange: () => renderRegistro(),
    };
    flatpickr('#log-filt-dal', fpLog);
    flatpickr('#log-filt-al', fpLog);
  }
});
// pwd-modal, cambio tipo, note e scheda: clic fuori ed Esc in finestre.js (FINESTRE_PAGINA)
document.getElementById('operatore-modal').addEventListener('click', function (e) {
  if (e.target === this) {
    const inp = document.getElementById('inp-operatore');
    if (inp && inp.value.trim()) confermaOperatore();
    else this.classList.add('hidden');
  }
});
document.getElementById('inp-testo').addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.key === 'Enter') salva();
});
// Ctrl+Invio per note colleghi, consegne, promemoria
document.addEventListener('keydown', (e) => {
  if (!e.ctrlKey || e.key !== 'Enter') return;
  const id = e.target.id;
  if (id === 'nota-msg') inviaNotaCollega();
  else if (id === 'cons-messaggio') inviaConsegnaTurno();
  else if (id === 'assist-input') assistenteGenera();
});
// LOCK SCREEN: solo su PWA installata (mobile), non su browser desktop
var _isPWA = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;
document.addEventListener('visibilitychange', function () {
  if (document.hidden || !_isPWA) return;
  if (_isSessionValid() && _hasBioForCurrentOp()) {
    sessionStorage.removeItem('bio_verified');
    document.getElementById('login-overlay').classList.remove('hidden');
    document.documentElement.classList.remove('authed');
    var bl = document.getElementById('biometric-login');
    if (bl) {
      bl.style.display = 'block';
      var _bb = document.getElementById('bio-login-btn');
      if (_bb) _bb.innerHTML = '<i class="icx icx-lucchetto"></i> ' + escP(getBioName());
    }
    setTimeout(function () {
      tentaBiometrico();
    }, 400);
  }
});
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('message', function (e) {
    if (e.data && e.data.action === 'navigate' && e.data.page) switchPage(e.data.page);
    if (e.data && e.data.action === 'push' && e.data.data) {
      var d = e.data.data;
      toast(d.titolo + (d.corpo ? ' · ' + d.corpo : ''));
    }
  });
}

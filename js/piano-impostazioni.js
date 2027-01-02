/**
 * Diario Collaboratori · Casino Lugano SA
 * © 2026 Suisse Prestige Sagl, Via Rinaldo Simen 18, 6900 Lugano, Svizzera. Tutti i diritti riservati.
 * Uso consentito solo con licenza (vedi il file LICENZA).
 * File: piano-impostazioni.js
 * PIANO · mappature e impostazioni, solver esterno, formulari, card congedi non pagati
 * Parte del modulo Piano: i file piano-*.js si caricano in ordine (index.html) e condividono lo stesso ambito globale.
 */
// ================================================================
// MAPPATURE TURNO-FUNZIONE + IMPOSTAZIONI PIANO (personalizzabili)
// ================================================================
// FUNZIONI DEL SETTORE (richiesta del titolare 12/10/2026): elenco vero al posto della casella
// con le virgole. Per ogni funzione: sigla, nome per esteso (modificabile), quante persone del
// settore la hanno e i turni che fa (Turni per funzione). Si aggiunge con sigla e nome, si
// toglie con un avviso se qualcuno la usa ancora. L elenco si salva con salvaPianoFunzioni
// (stessi controlli di prima), i nomi in piano_funzioni_nomi (validi per tutti i settori).
// ===== PIANO › IMPOSTAZIONI (25/12/2026): elenco a sinistra e una sezione alla volta, come le
// Impostazioni generali (motore in settings.js, IMP_PIANO). Gli id pimp-... sono fissi: li usano la
// ricerca, «Chi può fare cosa» e la sezione ricordata.
// o: { id, gruppo, titolo, desc, come, corpo, tutti (vale per tutti i settori), parole, salva }
function _pianoSez(o) {
  return (
    '<section class="settings-section" id="pimp-' +
    o.id +
    '" data-gruppo="' +
    escP(o.gruppo) +
    '" data-parole="' +
    escP(o.parole || '') +
    '"><div class="sez-head"><div><h4>' +
    escP(o.titolo) +
    '</h4><p class="sez-desc">' +
    o.desc +
    '</p>' +
    (o.come ? '<details class="sez-come"><summary>Come funziona</summary><p>' + o.come + '</p></details>' : '') +
    '</div><span class="sez-ambito' +
    (o.tutti ? ' tutti' : '') +
    '" title="' +
    (o.tutti ? 'Quello che cambi qui vale per tutti i settori' : 'Vale solo per il settore aperto') +
    '">' +
    (o.tutti ? 'Tutti i settori' : escP(repartoLabel(_pianoReparto()))) +
    '</span></div>' +
    o.corpo +
    (o.salva ? '<p class="sez-salva">Si salva da solo appena cambi.</p>' : '') +
    '</section>'
  );
}
function _renderPianoImpostazioniTab() {
  const sezioni = [
    _renderPianoPreferenzeSez(),
    _renderPianoBloccatiSez(),
    _renderPianoFunzioniSez(),
    _renderPianoMappatureSez(),
    _renderPianoCompetenzeSez(),
    typeof _renderPianoBriefingSez === 'function' ? _renderPianoBriefingSez() : '',
    _renderPianoOreSez(),
    _renderPianoAutoSez(),
    _renderPianoImparaSez(),
    _renderPianoMotoreSez(),
    typeof _renderOrganicoSez === 'function' ? _renderOrganicoSez() : '',
    _renderPianoEsportaSez(),
  ].join('');
  if (!sezioni)
    return '<div class="main-card" id="piano-config"><div style="padding:22px 26px"><h4 style="margin:0 0 6px">Impostazioni del piano</h4><p style="margin:0;color:var(--muted)">Qui non c’è nulla che puoi cambiare. Il permesso lo dà un amministratore in Impostazioni generali › Visibilità e permessi.</p></div></div>';
  return (
    '<div id="piano-config" class="imp-pagina"><nav id="' +
    IMP_PIANO.nav +
    '" class="imp-indice" aria-label="Sezioni delle impostazioni del piano"></nav>' +
    sezioni +
    '</div>'
  );
}
function _renderPianoFunzioniSez() {
  if (!isAdmin()) return '';
  const rep = _pianoReparto();
  const lista = _pianoFunzioniDi(rep);
  const salvate = _pianoFunzioniConfig(rep);
  const mapp = (pianoMappatureCache || []).filter((m) => (m.reparto_dip || 'slots') === rep);
  let h =
    '<div style="overflow-x:auto"><table class="piano-table fz-sett-tab tab-schede"><thead><tr><th style="text-align:left">Sigla</th><th style="text-align:left">Nome per esteso</th><th>Persone</th><th style="text-align:left">Turni che fa (da Turni per funzione)</th><th></th></tr></thead><tbody>';
  lista.forEach((f) => {
    const n = collaboratoriCache.filter(
      (c) => c.attivo !== false && _repartoDi(c) === rep && String(c.funzione || '').toUpperCase() === f,
    ).length;
    const suoi = mapp.filter((m) => String(m.funzione).toUpperCase() === f);
    // per tipo, con le parole per esteso: PRINCIPALE e AMMESSO limitano la funzione a quei
    // turni; PREFERITO e solo una preferenza (fa comunque tutti i turni del settore)
    const perTipo = (tipo) =>
      suoi
        .filter((m) => m.tipo === tipo)
        .map((m) => String(m.turno_codice))
        .sort((a, b) => a.localeCompare(b, 'it', { numeric: true }));
    const chip = (cod, cls) => '<span class="fz-sett-turno ' + cls + '">' + escP(cod) + '</span>';
    const princ = perTipo('PRINCIPALE');
    const amm = perTipo('AMMESSO');
    const pref = perTipo('PREFERITO');
    const limitata = princ.length || amm.length;
    let turni = limitata
      ? '<span class="fz-sett-cosa">Solo questi turni</span>'
      : '<span class="fz-sett-cosa">Tutti i turni del settore</span>';
    if (princ.length)
      turni +=
        '<div class="fz-sett-riga"><span class="fz-sett-et">principali</span> ' +
        princ.map((c) => chip(c, 'princ')).join(' ') +
        '</div>';
    if (amm.length)
      turni +=
        '<div class="fz-sett-riga"><span class="fz-sett-et">se mancano ore</span> ' +
        amm.map((c) => chip(c, 'amm')).join(' ') +
        '</div>';
    if (pref.length)
      turni +=
        '<div class="fz-sett-riga"><span class="fz-sett-et">preferiti</span> ' +
        pref.map((c) => chip(c, 'pref')).join(' ') +
        '</div>';
    const soloDaiDati = !salvate.includes(f);
    h +=
      '<tr><td style="text-align:left"><b>' +
      escP(f) +
      '</b>' +
      (soloDaiDati
        ? ' <span class="fz-sett-vuoto" title="Non è nell’elenco salvato: compare perché qualcuno ce l’ha">(dai collaboratori)</span>'
        : '') +
      '</td><td style="text-align:left"><input type="text" class="fz-sett-nome" value="' +
      escP(funzioneNomeEsteso(f, true)) +
      '" placeholder="es. Supervisore" maxlength="40" aria-label="Nome per esteso di ' +
      escP(f) +
      '" onchange="pianoFunzioneNome(\'' +
      escP(f) +
      '\',this.value)"></td><td class="fz-sett-n" data-l="Persone">' +
      n +
      '</td><td style="text-align:left" data-l="Turni che fa">' +
      turni +
      '</td><td><button type="button" class="btn-del-tipo pericolo" onclick="pianoFunzioneRimuovi(\'' +
      escP(f) +
      '\')">Togli</button></td></tr>';
  });
  if (!lista.length)
    h +=
      '<tr><td colspan="5" class="fz-sett-vuoto" style="text-align:left">Nessuna funzione: aggiungine una qui sotto.</td></tr>';
  h += '</tbody></table></div>';
  // chi non puo fare nessun turno del settore (funzione, Formazione, regole di gruppo o
  // preferenze lo escludono da tutti): la bozza non gli darebbe mai niente
  const senza = typeof _pianoSenzaTurniPossibili === 'function' ? _pianoSenzaTurniPossibili(rep) : [];
  if (senza.length)
    h +=
      '<p class="fz-sett-avviso" role="status" style="margin:8px 0 0;color:var(--accent);font-weight:600">' +
      (senza.length === 1 ? '1 persona non può' : senza.length + ' persone non possono') +
      ' fare nessun turno del settore: ' +
      senza.map((x) => escP(x.nome) + (x.funzione ? ' (' + escP(x.funzione) + ')' : '')).join(', ') +
      '. Controlla Turni per funzione, la Formazione e le preferenze (con «Chi può fare cosa» vedi il motivo).</p>';
  h +=
    '<div class="fz-sett-nuova"><div class="field"><label for="fz-nuova-sigla">Sigla</label><input type="text" id="fz-nuova-sigla" maxlength="12" placeholder="es. DI" onkeydown="if(event.key===\'Enter\'){event.preventDefault();pianoFunzioneAggiungi()}"></div>' +
    '<div class="field" style="flex:1;min-width:200px"><label for="fz-nuova-nome">Nome per esteso</label><input type="text" id="fz-nuova-nome" maxlength="40" placeholder="es. Ispettore di gioco" onkeydown="if(event.key===\'Enter\'){event.preventDefault();pianoFunzioneAggiungi()}"></div>' +
    '<button type="button" class="btn-add-tipo" onclick="pianoFunzioneAggiungi()">Aggiungi funzione</button></div>' +
    '<p class="fz-sett-vuoto" style="margin:6px 0 0">Sigla: lettere e cifre, al massimo 12 (es. SUP, CR, ISP1). Il nome per esteso compare nelle schede e negli elenchi.</p>';
  return _pianoSez({
    id: 'funzioni',
    gruppo: 'Funzioni e aree',
    titolo: 'Funzioni del settore',
    desc: 'I ruoli usati nel piano, per esempio Supervisore o Croupier.',
    come: 'La funzione è il ruolo che ogni collaboratore ha nel piano. Si assegna nella sua scheda (Impostazioni generali › Gestione collaboratori) e compare nei menu. I turni di ogni funzione si scelgono in <a href="#" onclick="_settingsVai(\'pimp-turni-funzione\');return false">Turni per funzione</a>. Il nome per esteso vale per tutti i settori.',
    parole: 'ruoli sigle supervisor back office host',
    corpo: h,
  });
}
async function pianoFunzioneAggiungi() {
  if (!isAdmin()) return;
  const sigla = String((document.getElementById('fz-nuova-sigla') || {}).value || '')
    .trim()
    .toUpperCase();
  const nome = String((document.getElementById('fz-nuova-nome') || {}).value || '').trim();
  if (!sigla) {
    toastErrore('Scrivi la sigla della funzione (es. DI)');
    return;
  }
  if (!/^[A-Z0-9_]{1,12}$/.test(sigla)) {
    toastErrore('Sigla non valida: solo lettere, cifre e _, al massimo 12');
    return;
  }
  const rep = _pianoReparto();
  const lista = _pianoFunzioniDi(rep);
  if (lista.includes(sigla) && _pianoFunzioniConfig(rep).includes(sigla)) {
    toastErrore('La funzione ' + sigla + ' c’è già in ' + repartoLabel(rep));
    return;
  }
  if (nome) await _pianoFunzioneSalvaNome(sigla, nome);
  // messaggio e ridisegno li fa salvaPianoFunzioni, solo se il salvataggio riesce
  await salvaPianoFunzioni([...new Set(_pianoFunzioniConfig(rep).concat(lista, [sigla]))].join(','));
}
async function pianoFunzioneRimuovi(sigla) {
  if (!isAdmin()) return;
  const rep = _pianoReparto();
  const n = collaboratoriCache.filter(
    (c) => c.attivo !== false && _repartoDi(c) === rep && String(c.funzione || '').toUpperCase() === sigla,
  ).length;
  const nMapp = (pianoMappatureCache || []).filter(
    (m) => (m.reparto_dip || 'slots') === rep && String(m.funzione).toUpperCase() === sigla,
  ).length;
  if (
    !(await chiediConferma(
      'Togliere la funzione ' +
        sigla +
        ' da ' +
        repartoLabel(rep) +
        '?' +
        (n
          ? '\n\n' +
            n +
            (n === 1 ? ' collaboratore la ha' : ' collaboratori la hanno') +
            ' ancora: resta nei loro dati e negli elenchi finché non la cambi nella loro scheda.'
          : '') +
        (nMapp ? '\n\nI suoi ' + nMapp + ' turni in Turni per funzione restano: toglili lì se non servono più.' : ''),
    ))
  )
    return;
  const resto = _pianoFunzioniConfig(rep).filter((f) => f !== sigla);
  if (!resto.length) {
    toastErrore('Nel settore deve restare almeno una funzione');
    return;
  }
  await salvaPianoFunzioni(resto.join(','));
  renderPiano();
}
async function pianoFunzioneNome(sigla, nome) {
  if (!isAdmin()) return;
  await _pianoFunzioneSalvaNome(sigla, String(nome || '').trim());
  toast('Nome salvato: ' + sigla + (nome ? ' · ' + String(nome).trim() : ''));
}
async function _pianoFunzioneSalvaNome(sigla, nome) {
  const nomi = Object.assign({}, window._pianoFunzioniNomi || {});
  if (nome) nomi[sigla] = nome;
  else delete nomi[sigla];
  if (!(await salvaImp('piano_funzioni_nomi', JSON.stringify(nomi)))) return false;
  window._pianoFunzioniNomi = nomi;
  logAzione('Piano: nome funzione', sigla + ' = ' + (nome || '(nessuno)'));
  return true;
}
// nomi semplici dei tipi: nel database restano PRINCIPALE, AMMESSO e PREFERITO
const PIANO_MAPP_TIPI = { PRINCIPALE: 'Principale', AMMESSO: 'Solo se serve', PREFERITO: 'Preferito' };
function _pianoMappTipo(t) {
  return PIANO_MAPP_TIPI[t] || t;
}
function _renderPianoMappatureSez() {
  if (!isAdmin()) return '';
  let h =
    '<p class="sez-nota"><b>Attenzione:</b> basta un turno Principale o Solo se serve e <b>tutti</b> quelli con quella funzione fanno <b>solo</b> i turni elencati.</p>';
  const personeFz = (fz) =>
    collaboratoriCache.filter(
      (c) =>
        c.attivo !== false &&
        _repartoDi(c) === _pianoReparto() &&
        String(c.funzione || '').toUpperCase() === String(fz).toUpperCase(),
    ).length;
  const ordine = { PRINCIPALE: 1, AMMESSO: 2, PREFERITO: 3 };
  const perFz = {};
  pianoMappatureCache
    .filter((m) => _repartoDi(m) === _pianoReparto())
    .forEach((m) => (perFz[m.funzione] = (perFz[m.funzione] || []).concat(m)));
  Object.keys(perFz)
    .sort()
    .forEach((fz) => {
      const n = personeFz(fz);
      const limita = perFz[fz].some((m) => m.tipo === 'PRINCIPALE' || m.tipo === 'AMMESSO');
      const effetto = !n
        ? 'nessun collaboratore del settore ha questa funzione: non agisce'
        : limita
          ? (n === 1 ? 'questa persona fa' : 'fanno') + ' SOLO i turni qui sotto'
          : 'solo preferenza: non limita';
      h +=
        '<p data-mapp-fz="' +
        escP(String(fz).toUpperCase()) +
        '" style="font-size:var(--fs-md,.875rem);margin:10px 0 4px"><b>' +
        escP(fz) +
        '</b> <span style="color:var(--muted)">· ' +
        n +
        (n === 1 ? ' collaboratore' : ' collaboratori') +
        ' · ' +
        effetto +
        '</span></p><div data-mapp-fz="' +
        escP(String(fz).toUpperCase()) +
        '" style="display:flex;gap:6px;flex-wrap:wrap">';
      perFz[fz]
        .sort((a, b) => (ordine[a.tipo] || 9) - (ordine[b.tipo] || 9) || a.turno_codice.localeCompare(b.turno_codice))
        .forEach((m) => {
          h +=
            '<span class="mapp-chip ' +
            String(m.tipo).toLowerCase() +
            '"><b>' +
            escP(m.turno_codice) +
            '</b> ' +
            escP(_pianoMappTipo(m.tipo).toLowerCase()) +
            '<button type="button" aria-label="Togli ' +
            escP(m.turno_codice + ' da ' + fz) +
            '" title="Togli" onclick="rimuoviPianoMappatura(' +
            m.id +
            ')">&times;</button></span>';
        });
      h += '</div>';
    });
  h +=
    '<div class="add-tipo-row sez-form"><div class="field"><label for="mp-funzione">Funzione</label><select id="mp-funzione">' +
    _pianoFunzioniDi(_pianoReparto())
      .map((f) => '<option>' + escP(f) + '</option>')
      .join('') +
    '</select></div><div class="field"><label for="mp-turno">Turno</label><select id="mp-turno">' +
    _pianoTurniReparto()
      .slice()
      .sort((a, b) => String(a.codice).localeCompare(String(b.codice)))
      .map(
        (t) => '<option value="' + escP(t.codice) + '">' + escP(t.codice) + ' (' + escP(t.gruppo || '') + ')</option>',
      )
      .join('') +
    '</select></div>' +
    '<div class="field"><label for="mp-tipo">Tipo</label><select id="mp-tipo">' +
    Object.keys(PIANO_MAPP_TIPI)
      .map((t) => '<option value="' + t + '">' + PIANO_MAPP_TIPI[t] + '</option>')
      .join('') +
    '</select></div><button class="btn-add-tipo" onclick="aggiungiPianoMappatura()">Aggiungi turno</button></div>';
  return _pianoSez({
    id: 'turni-funzione',
    gruppo: 'Funzioni e aree',
    titolo: 'Turni per funzione',
    desc: 'Quali turni fa ogni funzione.',
    come: '<b>Principale</b>: i turni normali della funzione, la bozza li dà per primi. <b>Solo se serve</b>: la bozza li usa dopo tutti gli altri e solo per chi è sotto le sue ore. <b>Preferito</b>: solo una preferenza, non limita niente. Per una singola persona si usa invece Regole di gruppo, «Turni riservati a collaboratori scelti»; per forti e deboli i livelli di Formazione.',
    parole: 'principale ammesso preferito solo se serve sigle funzione',
    corpo: h,
  });
}
async function aggiungiPianoMappatura() {
  if (!isAdmin()) return;
  const fz = (document.getElementById('mp-funzione') || {}).value;
  const turno = ((document.getElementById('mp-turno') || {}).value || '').trim().toUpperCase();
  const tipo = (document.getElementById('mp-tipo') || {}).value || 'PRINCIPALE';
  if (!fz || !turno) {
    toastErrore('Compila funzione e turno');
    return;
  }
  if (!_pianoTurniReparto().some((t) => String(t.codice).toUpperCase() === turno)) {
    toastErrore(
      'Il turno ' + turno + ' non esiste in ' + repartoLabel(_pianoReparto()) + ': si usano le sigle del settore',
    );
    return;
  }
  if (
    pianoMappatureCache.some((m) => m.funzione === fz && m.turno_codice === turno && _repartoDi(m) === _pianoReparto())
  ) {
    toastErrore(fz + ' ha già il turno ' + turno);
    return;
  }
  // il primo PRINCIPALE o AMMESSO limita tutta la funzione: lo si dice prima di salvare
  const nPers = collaboratoriCache.filter(
    (c) =>
      c.attivo !== false &&
      _repartoDi(c) === _pianoReparto() &&
      String(c.funzione || '').toUpperCase() === String(fz).toUpperCase(),
  ).length;
  const limitavaGia = pianoMappatureCache.some(
    (m) => m.funzione === fz && _repartoDi(m) === _pianoReparto() && (m.tipo === 'PRINCIPALE' || m.tipo === 'AMMESSO'),
  );
  if ((tipo === 'PRINCIPALE' || tipo === 'AMMESSO') && !limitavaGia) {
    const testo = nPers
      ? 'Da ora ' +
        (nPers === 1 ? 'la persona' : 'le ' + nPers + ' persone') +
        ' con funzione ' +
        fz +
        ' in ' +
        repartoLabel(_pianoReparto()) +
        (nPers === 1 ? ' potrà' : ' potranno') +
        ' fare SOLO ' +
        turno +
        ' (e gli altri turni che aggiungerai come Principale o Solo se serve).\n\nPer singole persone si usa invece Regole di gruppo, "Turni riservati a collaboratori scelti".\n\nConfermi?'
      : 'Nessun collaboratore di ' +
        repartoLabel(_pianoReparto()) +
        ' ha la funzione ' +
        fz +
        ': il turno non avrà effetto finché qualcuno non ha questa funzione.\n\nAggiungerla comunque?';
    if (!(await chiediConferma(testo, { titolo: 'Turni per funzione' }))) return;
  }
  try {
    const r = await secPost('piano_mappature', {
      funzione: fz,
      turno_codice: turno,
      tipo: tipo,
      reparto_dip: _pianoReparto(),
    });
    if (r && r[0]) pianoMappatureCache.push(r[0]);
    logAzione('Piano: mappatura aggiunta', repartoLabel(_pianoReparto()) + ' · ' + fz + ' ' + turno + ' ' + tipo);
    _pianoRegistraModifica(
      'Impostazioni',
      'Turni per funzione (' + repartoLabel(_pianoReparto()) + ')',
      fz + ' → ' + turno,
      'assente',
      tipo,
    );
    toast('Aggiunto: ' + fz + ' → ' + turno);
    renderPiano();
  } catch (e) {
    toastErrore('Turno non salvato: ' + (e.message || ''));
  }
}
async function rimuoviPianoMappatura(id) {
  if (!isAdmin()) return;
  const m = pianoMappatureCache.find((x) => x.id === id);
  if (
    !m ||
    !(await chiediConferma('Rimuovere ' + m.funzione + ' → ' + m.turno_codice + ' (' + _pianoMappTipo(m.tipo) + ')?'))
  )
    return;
  try {
    await secDel('piano_mappature', 'id=eq.' + id);
    pianoMappatureCache = pianoMappatureCache.filter((x) => x.id !== id);
    logAzione('Piano: mappatura rimossa', m.funzione + ' ' + m.turno_codice);
    const limitaAncora = pianoMappatureCache.some(
      (x) =>
        x.funzione === m.funzione &&
        _repartoDi(x) === _repartoDi(m) &&
        (x.tipo === 'PRINCIPALE' || x.tipo === 'AMMESSO'),
    );
    const conFz = collaboratoriCache.some(
      (c) =>
        c.attivo !== false &&
        _repartoDi(c) === _repartoDi(m) &&
        String(c.funzione || '').toUpperCase() === String(m.funzione).toUpperCase(),
    );
    if ((m.tipo === 'PRINCIPALE' || m.tipo === 'AMMESSO') && !limitaAncora && conFz)
      toast(
        'Tolto: chi ha la funzione ' +
          m.funzione +
          ' non è più limitato (segue settori, Formazione e Regole di gruppo)',
        7000,
      );
    else toast('Tolto: ' + m.funzione + ' → ' + m.turno_codice);
    renderPiano();
  } catch (e) {
    toastErrore('Turno non tolto: ' + ((e && e.message) || ''));
  }
}

function _renderPianoCompetenzeSez() {
  if (!isAdmin()) return '';
  let h = '';
  // solo i gruppi dei turni DI QUESTO settore (i turni sono divisi per settore)
  const gruppiDisp = [
    ...new Set(
      _pianoTurniReparto()
        .map((t) => (t.gruppo || '').toUpperCase())
        .filter(Boolean),
    ),
  ].sort();
  const mappaCG = _pianoCompetenzeGruppiGrezze();
  const compRep0 = typeof getCompetenzeConfigAll === 'function' ? getCompetenzeConfigAll()[_pianoReparto()] || [] : [];
  const compRep = typeof _compOrdinate === 'function' ? _compOrdinate(compRep0) : compRep0;
  if (compRep.length) {
    h += '<div class="comp-aree">';
    compRep.forEach((k) => {
      h +=
        '<label><span>' +
        escP(k.label) +
        '</span><select onchange="salvaCompetenzaGruppo(\'' +
        escP(k.key) +
        '\',this.value)"><option value="">nessuna area</option><option value="-"' +
        (mappaCG[k.key] === '-' ? ' selected' : '') +
        '>nessun turno dedicato</option>' +
        gruppiDisp
          .map(
            (g) => '<option' + ((mappaCG[k.key] || '').toUpperCase() === g ? ' selected' : '') + '>' + g + '</option>',
          )
          .join('') +
        // collegamento salvato a un gruppo che qui non esiste: si vede (e non vale)
        (mappaCG[k.key] && mappaCG[k.key] !== '-' && !gruppiDisp.includes(String(mappaCG[k.key]).toUpperCase())
          ? '<option selected value="' +
            escP(mappaCG[k.key]) +
            '">' +
            escP(mappaCG[k.key]) +
            ' (non è un’area di questo settore: non vale)</option>'
          : '') +
        '</select></label>';
    });
    h += '</div>';
  } else
    h +=
      '<p class="sez-nota">Questo settore non ha ancora competenze: si creano in <a href="#" onclick="switchPage(\'formazione\');return false">Formazione</a>.</p>';
  h +=
    '<p class="sez-sottotitolo">Certificazione <span class="sez-ambito tutti">Tutti i settori</span></p><div class="add-tipo-row sez-form"><div class="field"><label for="imp-gg-formazione">Giorni di formazione per certificare</label><input type="number" min="1" max="30" id="imp-gg-formazione" value="' +
    (window._pianoGgFormazione || 5) +
    '" onchange="salvaGiorniFormazione()"><small>Giorni di affiancamento nel piano prima di proporre la certificazione</small></div></div>';
  return _pianoSez({
    id: 'competenze',
    gruppo: 'Funzioni e aree',
    titolo: 'Competenze e aree',
    desc: 'Quale competenza di Formazione serve per lavorare in ogni area del piano.',
    come: 'Per le aree collegate qui <b>decide la Formazione</b>: chi ha la competenza certificata può fare i turni di quell’area, chi non ce l’ha ne è escluso. Togliere una spunta in Formazione toglie la persona da quei turni. Le aree senza collegamento seguono le aree della persona.',
    parole: 'formazione certificata gruppo reparto giorni di formazione certificare affiancamento',
    corpo: '<div data-pcfc-comp-gruppi>' + h + '</div>',
    salva: true,
  });
}
function _renderPianoOreSez() {
  if (!isAdmin()) return '';
  const GG_LBL = ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab'];
  const wk = _pianoGiorniWeekend();
  return _pianoSez({
    id: 'ore',
    gruppo: 'Ore e calendario',
    titolo: 'Ore, cambi e fine settimana',
    desc: 'Ore di contratto, cambi turno al mese e giorni di fine settimana.',
    parole: 'ore settimanali contratto saldo massimo cambi al mese weekend sabato domenica venerdi',
    tutti: true,
    salva: true,
    corpo:
      '<div class="add-tipo-row sez-form"><div class="field"><label for="pi-ore-sett">Ore settimanali di contratto</label><input type="number" step="0.5" min="1" max="60" id="pi-ore-sett" value="' +
      _pianoOreSett +
      '" onchange="salvaOreSettimanali(this.value)"><small>Servono per le ore dovute e il saldo</small></div>' +
      '<div class="field"><label for="pi-max-cambi">Cambi turno al mese, al massimo</label><input type="number" min="0" max="31" id="pi-max-cambi" value="' +
      _pianoMaxCambi() +
      '" onchange="salvaMaxCambi(this.value)"><small>0 = nessun limite</small></div></div>' +
      '<p class="sez-sottotitolo">Giorni di fine settimana</p><div class="wk-giorni">' +
      [1, 2, 3, 4, 5, 6, 0]
        .map(
          (d) =>
            '<label><input type="checkbox" id="pi-wk-' +
            d +
            '"' +
            (wk.includes(d) ? ' checked' : '') +
            ' onchange="salvaGiornoWeekend(' +
            d +
            ',this.checked)"> ' +
            GG_LBL[d] +
            '</label>',
        )
        .join('') +
      '</div><p class="sez-aiuto">In verde nel calendario e contati nelle statistiche. La domenica ha sempre il suo colore.</p>',
  });
}
// generazione automatica (js/piano-auto.js): il corpo si riempie da solo; intanto si vede l ultimo
function _renderPianoAutoSez() {
  if (!isAdmin() || typeof _pianoAutoCardSegnaposto !== 'function') return '';
  return _pianoSez({
    id: 'automatica',
    gruppo: 'Preparazione del mese',
    titolo: 'Generazione automatica',
    desc: 'Il programma prepara da solo il piano del mese dopo.',
    come: 'Dal giorno scelto in poi il primo PC con il programma aperto prepara il piano del mese dopo (vacanze, congedi, CGF, turni) e lo migliora per i minuti indicati. Se il PC si accende più tardi, lo fa appena acceso. Una sola volta per mese e settore, anche con più PC. Servono le vacanze dell’anno importate: se mancano aspetta e avvisa. Non tocca mai quello che è scritto a mano e non rifà un mese che ha già una bozza. Alla fine avvisa con una nota chi ha il permesso «Piano: preparare il mese (bozza)».',
    parole: 'bozza automatica prepara mese riprova esecuzioni minuti',
    tutti: true,
    corpo: _pianoAutoCardSegnaposto(),
  });
}
function _renderPianoMotoreSez() {
  if (!isAdmin()) return '';
  return _pianoSez({
    id: 'motore',
    gruppo: 'Preparazione del mese',
    titolo: 'Motore avanzato (IT)',
    desc: 'Indirizzo del server che calcola il piano, se l’IT lo ha attivato.',
    parole: 'solver server interno indirizzo informatica',
    tutti: true,
    salva: true,
    corpo:
      '<div class="add-tipo-row sez-form"><div class="field" style="flex:1;min-width:240px"><label for="pi-solver-url">Indirizzo</label><input type="text" id="pi-solver-url" placeholder="https://server/solver" value="' +
      escP(window._pianoSolverUrl || '') +
      '" onchange="salvaSolverUrl(this.value)"><small>Vuoto = non usato: resta «Prepara il mese»</small></div></div>',
  });
}
// Cambi RICHIESTI nel mese per collaboratore (dal Registro: nel log dello
// scambio il richiedente è il primo nome). Chi ACCETTA non consuma il limite.
async function _pianoCambiRichiesti(ym) {
  // gli scambi annullati (Annulla del Piano scrive "Piano: scambio turno annullato" con
  // lo stesso dettaglio) non contano piu
  const leggi = async (azione) =>
    (await secGet(
      'log_attivita?azione=eq.' +
        encodeURIComponent(azione) +
        '&dettaglio=like.' +
        encodeURIComponent('%il ' + ym + '-%') +
        '&limit=1000',
    )) || [];
  const [logs, annullati] = await Promise.all([leggi('Piano: scambio turno'), leggi('Piano: scambio turno annullato')]);
  const conta = {};
  const segno = (l, n) => {
    const nome = (l.dettaglio || '').split(' (')[0].trim();
    if (nome) conta[nome] = (conta[nome] || 0) + n;
  };
  logs.forEach((l) => segno(l, 1));
  annullati.forEach((l) => segno(l, -1));
  Object.keys(conta).forEach((n) => {
    if (conta[n] <= 0) delete conta[n];
  });
  return conta;
}
function _pianoMaxCambi() {
  const v = parseInt(window._pianoMaxCambiCfg);
  return isNaN(v) ? 0 : v;
}
// ===== MOTORE AVANZATO (server interno, CP-SAT di OR-Tools: cartella IT/solver) =====
// Il programma resta indipendente: con l'indirizzo vuoto la bozza integrata fa tutto. Se l'IT
// attiva il servizio, basta scrivere qui l'indirizzo (es. https://diario.casino.local/solver):
// nel menu compare «Prepara con il motore avanzato».
async function salvaSolverUrl(v) {
  if (!isAdmin()) return;
  const url = String(v || '')
    .trim()
    .replace(/\/+$/, '');
  if (url && !/^https?:\/\/[^\s]+$/.test(url)) {
    toastErrore('Indirizzo non valido: deve iniziare con http:// o https://');
    renderPiano();
    return;
  }
  const prima = window._pianoSolverUrl || '';
  if (!(await salvaImp('piano_solver_url', url))) return;
  window._pianoSolverUrl = url;
  logAzione('Piano: solver esterno', (prima || 'vuoto') + ' \u2192 ' + (url || 'vuoto'));
  _pianoRegistraModifica('Impostazioni', 'Solver esterno', 'indirizzo', prima || 'vuoto', url || 'vuoto');
  toast(url ? 'Motore avanzato collegato: ' + url : 'Motore avanzato scollegato: resta Prepara il mese');
  renderPiano();
}
// PREPARA CON IL MOTORE AVANZATO (v462). Il motore NON scrive nel database: calcola una
// PROPOSTA (le celle da cambiare) che qui si controlla con «Controlla le regole» (le stesse
// funzioni del programma, sul piano proposto in memoria), si mostra con i numeri prima e dopo
// e, con «Applica», si scrive con le scritture sicure (piano_scrivi_celle: tutto o niente, si
// ferma se un collega ha cambiato una cella nel frattempo) in un passo di Annulla.
// Il motore riceve dal programma i valori per persona calcolati con le funzioni di sempre
// (_pianoSolverContesto): idoneita (PianoRegole.idoneita, come la bozza), limiti e obiettivo
// delle ore, conto delle domeniche, giorni non disponibili, ore delle celle: cosi le regole
// restano scritte in un posto solo.
const PIANO_SOLVER_TEMPI = [
  { valore: '60', etichetta: 'circa 1 minuto' },
  { valore: '120', etichetta: 'circa 2 minuti (consigliato)' },
  { valore: '300', etichetta: 'circa 5 minuti (risultato migliore)' },
];
// chiamata al servizio del motore: il token di sessione nell intestazione (lo verifica il database)
async function _pianoSolverChiama(metodo, percorso, corpo) {
  const r = await fetch(window._pianoSolverUrl + percorso, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', 'X-Diario-Token': getOpToken() || '' },
    body: corpo ? JSON.stringify(corpo) : undefined,
    cache: 'no-store',
  });
  let j = null;
  try {
    j = await r.json();
  } catch (e) {}
  if (!r.ok || !j || j.ok === false) {
    const e = new Error((j && j.errore) || 'risposta del motore non valida (' + r.status + ')');
    e.status = r.status;
    e.dati = j;
    throw e;
  }
  return j;
}
// VALORI PER PERSONA calcolati con le funzioni del programma (stessi di bozza e Controlla)
async function _pianoSolverContesto(ym, rep) {
  await _pianoCaricaDomAnno(ym, rep).catch(() => {});
  if (typeof _pianoCaricaStoriaGruppi === 'function') await _pianoCaricaStoriaGruppi(rep).catch(() => {});
  const nG = _pianoUltimoGiorno(ym);
  const fine = ym + '-' + String(nG).padStart(2, '0');
  const nomi = collaboratoriCache.filter((c) => c.attivo !== false && _pianoAppartieneAlReparto(c)).map((c) => c.nome);
  await _pianoAggiornaYtd(nomi);
  if (typeof _pianoCaricaOreMese === 'function') await _pianoCaricaOreMese(ym);
  const domAnno = _pianoDomAnnoDi(ym);
  const conDom = _pianoRegolaVal('domeniche_libere_anno') != null;
  const assente = _pianoAssenzeLettore();
  const turni = _pianoTurniReparto();
  const vp = _pianoRegolaVal('turno_preferito_sigle');
  const sigleSpunta = String(vp == null ? 'L1' : vp)
    .split(',')
    .map((x) => x.trim().toUpperCase())
    .filter(Boolean);
  const persone = {};
  nomi.forEach((n) => {
    const info = _pianoCollabInfo(n, ym) || {};
    const pct = parseFloat(info.percentuale) || 1;
    // funzione che cambia dentro il mese: il motore ragiona per giorno della settimana, quindi
    // riceve solo i turni che la persona puo fare con tutte e due le funzioni
    const giorniFz =
      typeof pianoImpiegoCambiaNelMese === 'function' && pianoImpiegoCambiaNelMese(n, ym) ? [ym + '-01', fine] : [ym];
    // gruppi gia fatti fino alla fine del mese: la storia che usa la bozza (_pianoIdoneoStatico)
    const storia = (typeof _pianoStoriaGruppiDi === 'function' && _pianoStoriaGruppiDi(n, fine, rep)) || new Set();
    const idoneo = {};
    turni.forEach((t) => {
      const dows = [];
      for (let dow = 0; dow < 7; dow++)
        if (giorniFz.every((d) => _pianoIdoneoStatico(n, t, dow, { [n]: storia }, d))) dows.push(dow);
      if (dows.length) idoneo[t.codice] = dows;
    });
    const lim = _pianoLimitiOre(n, nG);
    const ob = _pianoObiettivoConSaldo(n, (_pianoGgDovuti(n, ym) / 7) * _pianoOreSett * pct, nG);
    const domOk = conDom && !_pianoEsenteRiposi(info) && !_pianoDomSospesaMese(n, ym);
    const conto = domOk && domAnno ? _pianoDomAttese(n, ym, domAnno) : null;
    const nd = [];
    for (let g = 1; g <= nG; g++) {
      const d = ym + '-' + String(g).padStart(2, '0');
      if (assente(n, d)) nd.push(d);
    }
    const oreCelle = {};
    (_pianoRighe || []).forEach((r) => {
      if (r.collaboratore !== n || !String(r.data).startsWith(ym)) return;
      oreCelle[String(r.data).substring(0, 10)] = _pianoOreDiRiga(r, pct) || 0;
    });
    const pref = (_pianoMappFunzione(info.funzione) || [])
      .filter((m) => m.tipo === 'PREFERITO')
      .map((m) => m.turno_codice);
    if (info.prefers_l1) sigleSpunta.forEach((x) => pref.push(x));
    persone[n] = {
      funzione: info.funzione || null,
      percentuale: pct,
      idoneo: idoneo,
      obiettivo: ob,
      min: lim.min,
      max: lim.max,
      jolly: !!lim.jolly,
      dom: conto
        ? {
            prima: conto.prima,
            attese: conto.attese,
            arretrato: conto.arretrato,
            diritto: conto.diritto,
            restanti: conto.restanti,
          }
        : null,
      dom_controlla: domOk,
      max_gg_sett: _pianoMaxGiorniSett(n),
      solo_a_mano: !!info.turni_solo_a_mano,
      non_disponibili: nd,
      ore_celle: oreCelle,
      preferiti: pref,
    };
  });
  return { versione: 1, settore: rep, mese: ym, persone: persone };
}
// NUMERI DI UN PIANO con Controlla le regole: il mese in memoria, con le celle della proposta al
// loro posto (niente viene scritto). celle: [{ collaboratore, data, codice }] o null = com e.
function _pianoSolverMisura(celle, fabb) {
  const ym = _pianoMeseSel;
  const rep = _pianoReparto();
  const salvate = _pianoRighe;
  try {
    if (celle) {
      const k = (n, d) => n + '|' + d;
      const idx = new Map(salvate.map((r, i) => [k(r.collaboratore, String(r.data).substring(0, 10)), i]));
      const nuove = salvate.slice();
      const togli = new Set();
      celle.forEach((c) => {
        const i = idx.get(k(c.collaboratore, c.data));
        if (!c.codice) {
          if (i != null) togli.add(i);
          return;
        }
        const r = Object.assign({}, i != null ? nuove[i] : {}, {
          collaboratore: c.collaboratore,
          data: c.data,
          codice: c.codice,
          reparto_dip: rep,
          protetto: false,
          generato: true,
          ora_inizio: null,
          ora_fine: null,
          fasce: null,
        });
        if (i != null) nuove[i] = r;
        else nuove.push(r);
      });
      _pianoRighe = nuove.filter((_, i) => !togli.has(i));
    }
    const v = _pianoCalcolaViolazioni();
    const bl = _pianoBlocchiMese();
    const conta = {};
    _pianoRighe.forEach((x) => {
      if (!String(x.data).startsWith(ym) || !_pianoCopreFabbisogno(x)) return;
      const kk = String(x.data).substring(0, 10) + '|' + x.codice;
      conta[kk] = (conta[kk] || 0) + 1;
    });
    let scoperti = 0;
    (fabb || []).forEach((f) => {
      scoperti += Math.max(0, (f.quantita || 0) - (conta[String(f.data).substring(0, 10) + '|' + f.turno_codice] || 0));
    });
    const legge = v.lista.filter((x) => _pianoViolDiLegge(x.msg));
    return {
      scoperti: scoperti,
      buchi: bl.length,
      isolati: bl.filter((b) => b.tipo === 'lavoro_isolato' && b.lungo === 1).length,
      legge: legge.length,
      leggeLista: legge,
      altre: v.lista.length - legge.length,
      ore: v.lista.filter((x) => /^ore mese /.test(x.msg)).length,
    };
  } finally {
    _pianoRighe = salvate;
  }
}
// finestra del risultato: numeri prima e dopo (Controlla le regole), cambi, Applica / Lascia
function _pianoSolverFinestra(r, prima, dopo) {
  return new Promise((risolvi) => {
    const velo = document.createElement('div');
    velo.className = 'finestra-velo';
    const riga = (nome, a, b, meglioSeMeno) => {
      const peggio = meglioSeMeno ? b > a : b < a;
      const meglio = meglioSeMeno ? b < a : b > a;
      return (
        '<tr><td style="padding:3px 8px">' +
        nome +
        '</td><td style="padding:3px 8px;text-align:right">' +
        a +
        '</td><td style="padding:3px 8px;text-align:right;font-weight:700;color:' +
        (peggio ? 'var(--red,#b42318)' : meglio ? 'var(--green,#1a7f37)' : 'inherit') +
        '">' +
        b +
        '</td></tr>'
      );
    };
    const perPersona = {};
    (r.celle || []).forEach((c) => (perPersona[c.collaboratore] = (perPersona[c.collaboratore] || 0) + 1));
    const cambi = (r.celle || [])
      .slice()
      .sort((a, b) => a.collaboratore.localeCompare(b.collaboratore) || a.data.localeCompare(b.data))
      .slice(0, 400)
      .map(
        (c) =>
          '<tr><td style="padding:1px 6px">' +
          esc(c.collaboratore) +
          '</td><td style="padding:1px 6px">' +
          esc(c.data.split('-').reverse().join('.')) +
          '</td><td style="padding:1px 6px">' +
          esc((c.prima && c.prima.codice) || 'vuota') +
          ' → ' +
          esc(c.codice || 'vuota') +
          '</td></tr>',
      )
      .join('');
    const legge = dopo.leggeLista
      .slice(0, 30)
      .map((x) => '<li>' + esc(x.nome) + (x.giorno ? ', giorno ' + x.giorno : '') + ': ' + esc(x.msg) + '</li>')
      .join('');
    const peggioLegge = dopo.legge > prima.legge;
    velo.innerHTML =
      '<div class="finestra-box" role="dialog" aria-modal="true" style="max-width:640px;max-height:90vh;overflow:auto"><h3>Il motore avanzato propone</h3>' +
      '<div class="finestra-testo">' +
      esc(repartoLabel(r.settore) + ' · ' + r.mese) +
      ' · calcolo di ' +
      esc(String(r.secondi_calcolo)) +
      ' secondi (' +
      esc(r.stato === 'OPTIMAL' ? 'ottimo dimostrato' : 'migliore trovato nel tempo') +
      ')' +
      (r.preparata_il ? ' · preparata il ' + esc(r.preparata_il) : '') +
      '. Numeri di «Controlla le regole» sul piano di adesso e su quello proposto:</div>' +
      '<table style="border-collapse:collapse;margin:8px 0;font-size:var(--fs-md,.875rem)"><tr><th></th><th style="padding:3px 8px">adesso</th><th style="padding:3px 8px">proposta</th></tr>' +
      riga('Posti scoperti', prima.scoperti, dopo.scoperti, true) +
      riga('Buchi nei blocchi', prima.buchi, dopo.buchi, true) +
      riga('di cui giorni di lavoro isolati', prima.isolati, dopo.isolati, true) +
      riga('Regole di legge violate', prima.legge, dopo.legge, true) +
      riga('Altre segnalazioni', prima.altre, dopo.altre, true) +
      riga('Ore del mese fuori tolleranza', prima.ore, dopo.ore, true) +
      '</table>' +
      '<div class="finestra-testo">' +
      (r.celle || []).length +
      ' celle cambiano, per ' +
      Object.keys(perPersona).length +
      ' persone. Non si toccano vacanze, malattie, celle protette o bloccate, inserimenti a mano, giorni chiusi.' +
      (peggioLegge
        ? '<br><b style="color:var(--red,#b42318)">Attenzione: la proposta ha più regole di legge violate del piano di adesso.</b>'
        : '') +
      '</div>' +
      (legge
        ? '<details style="margin:6px 0"><summary>Regole di legge ancora violate nella proposta (' +
          dopo.legge +
          ')</summary><ul style="margin:4px 0 0 18px">' +
          legge +
          '</ul><div style="font-size:var(--fs-sm,.8125rem);color:var(--muted)">Di solito vengono dalle celle che il motore non può cambiare (vacanze, malattie, celle a mano).</div></details>'
        : '') +
      '<details style="margin:6px 0"><summary>Le celle che cambiano</summary><table style="font-size:var(--fs-sm,.8125rem)">' +
      cambi +
      '</table>' +
      ((r.celle || []).length > 400 ? '<div>... e altre ' + ((r.celle || []).length - 400) + '</div>' : '') +
      '</details>' +
      '<div class="finestra-pulsanti"><button type="button" class="finestra-no" data-x="lascia">Lascia</button><button type="button" class="finestra-ok" data-x="applica">Applica</button></div></div>';
    velo.addEventListener('click', (ev) => {
      const b = ev.target.closest('button[data-x]');
      if (!b) return;
      velo.remove();
      risolvi(b.getAttribute('data-x') === 'applica');
    });
    document.body.appendChild(velo);
  });
}
// SCRITTURA della proposta: piano_scrivi_celle (tutto o niente per blocco), con la cella come
// l ha letta il motore (atteso): se un collega l ha cambiata nel frattempo non si scrive niente
// e si chiede se applicare il resto. Un passo di Annulla.
async function _pianoSolverApplica(r) {
  const op = getOperatore();
  const ora = new Date().toISOString();
  const ops = (r.celle || []).map((c) => ({
    collaboratore: c.collaboratore,
    data: c.data,
    atteso: c.prima || null,
    dati: !c.codice
      ? null
      : c.prima
        ? { codice: c.codice, operatore: op, updated_at: ora }
        : {
            codice: c.codice,
            protetto: false,
            generato: true,
            reparto_dip: r.settore,
            operatore: op,
            updated_at: ora,
          },
  }));
  if (!ops.length) return 0;
  const passo = _pianoUndoSnap('motore avanzato ' + r.mese);
  const chiave = (x) => x.collaboratore + '|' + String(x.data).substring(0, 10);
  let scritte = 0;
  const saltate = [];
  try {
    for (let i = 0; i < ops.length; i += 2500) {
      let blocco = ops.slice(i, i + 2500);
      for (let giro = 0; blocco.length && giro < 4; giro++) {
        const es = await _pianoScriviCelle(blocco);
        if (es.ok) {
          scritte += blocco.length;
          blocco = [];
          break;
        }
        const conf = es.conflitti || [];
        const via = new Set(conf.map(chiave));
        if (!via.size) throw _pianoErroreConflitto(conf);
        conf.forEach((c) => saltate.push(c));
        const avanti = await chiediConferma(
          'Mentre il motore calcolava un collega ha cambiato ' +
            (conf.length === 1 ? '1 cella' : conf.length + ' celle') +
            ' della proposta:\n\n• ' +
            conf.slice(0, 12).map(_pianoConflittoTesto).join('\n• ') +
            (conf.length > 12 ? '\n... e altre ' + (conf.length - 12) : '') +
            '\n\nNon ho scritto niente. Conferma = applico gli altri cambi e le sue celle restano come le ha scritte (poi conviene ricontrollare le regole). Annulla = lascio il piano com’era.',
          { titolo: 'Piano cambiato da un collega' },
        );
        if (!avanti) {
          if (!scritte) _pianoUndoScarta(passo);
          await renderPiano();
          return scritte;
        }
        blocco = blocco.filter((o) => !via.has(chiave(o)));
      }
      if (blocco.length) throw new Error('celle cambiate di continuo da un collega: riprova fra poco');
    }
  } catch (e) {
    if (!scritte) _pianoUndoScarta(passo);
    _pianoErroreScrittura(
      scritte ? 'Scrittura interrotta (con Annulla del piano si torna a prima): ' : 'Proposta NON applicata: ',
      e,
    );
    await renderPiano();
    return scritte;
  }
  if (!scritte) _pianoUndoScarta(passo);
  logAzione(
    'Piano: motore avanzato applicato',
    r.mese +
      ' ' +
      r.settore +
      ' · ' +
      scritte +
      ' celle' +
      (saltate.length ? ' · ' + saltate.length + ' lasciate perché modificate nel frattempo' : '') +
      ' · scoperti ' +
      ((r.dopo && r.dopo.scoperti) != null ? r.dopo.scoperti : '?') +
      ', buchi ' +
      ((r.dopo && r.dopo.buchi) != null ? r.dopo.buchi : '?'),
  );
  return scritte;
}
async function generaConSolver() {
  if (!_pianoAzioneAutoConsentita('genera')) return; // azione automatica: permesso apposito
  if (!puoGestirePiano()) return;
  if (!window._pianoSolverUrl) return;
  const ym = _pianoMeseSel;
  const rep = _pianoReparto();
  let stato;
  try {
    stato = await _pianoSolverChiama('GET', '/stato');
  } catch (e) {
    toastErrore(
      'Motore avanzato non raggiungibile (' + (e.message || '') + '). Resta disponibile "Prepara il mese".',
      10000,
    );
    return;
  }
  // proposta preparata di notte (esegui_mese_prossimo.ps1), se c e
  let notte = null;
  try {
    notte = (await _pianoSolverChiama('GET', '/proposta/' + encodeURIComponent(rep) + '/' + ym)).risultato;
  } catch (e) {}
  const maxS = parseInt(stato.max_secondi) || 300;
  const opzioni = PIANO_SOLVER_TEMPI.filter((x) => parseInt(x.valore) <= maxS);
  if (notte && notte.ok && notte.celle)
    opzioni.push({
      valore: 'notte',
      etichetta: 'usa la proposta preparata stanotte (' + (notte.preparata_il || '') + ')',
    });
  const scelta = await chiediModulo(
    'Il motore avanzato sul server interno prepara ' +
      ym +
      ' (' +
      repartoLabel(rep) +
      ') su tutto il mese insieme: prima le regole di legge e i limiti del settore, poi i posti scoperti, poi i blocchi di lavoro e riposo, le ore e l’equità.\n\nNon scrive niente da solo: alla fine mostra la proposta con i numeri di «Controlla le regole» (adesso e dopo) e si sceglie Applica o Lascia. Prima, come Prepara il mese, si mettono le vacanze del mese (V, C e WD attorno). Non tocca vacanze, malattie, celle protette o bloccate, inserimenti a mano, giorni chiusi.' +
      (stato.in_corso && stato.in_corso.length
        ? '\n\nCalcoli già in corso sul server: ' +
          stato.in_corso.map((x) => x.settore + ' (' + x.operatore + ')').join(', ')
        : ''),
    [{ titolo: 'Tempo a disposizione', campi: [{ id: 'sec', tipo: 'scelta', valore: '120', opzioni: opzioni }] }],
    { titolo: 'Prepara con il motore avanzato', ok: 'Avvia' },
  );
  if (!scelta) return;
  let r = null;
  if (scelta.sec === 'notte') r = notte;
  else {
    // passo 0 come Prepara il mese: le vacanze del mese prima di tutto (un passo di Annulla a parte)
    const passoV = _pianoUndoSnap('vacanze ' + ym + ' (motore avanzato)');
    try {
      const v = await _applicaVacanzeMese(false);
      if (!v || !(v.v || v.c || v.wd || v.orfane || v.altre)) _pianoUndoScarta(passoV);
    } catch (e) {
      _pianoUndoScarta(passoV);
      toastErrore('Vacanze del mese non applicate: ' + (e.message || e), 9000);
      return;
    }
    await renderPiano();
    const secondi = parseInt(scelta.sec) || 120;
    const velo = document.createElement('div');
    velo.className = 'finestra-velo';
    velo.innerHTML =
      '<div class="finestra-box" role="dialog" aria-modal="true" style="max-width:460px"><h3>Motore avanzato</h3>' +
      '<div class="finestra-testo" id="slv-testo">Preparo i dati del mese...</div>' +
      '<div style="height:8px;background:var(--line,#ddd);border-radius:4px;overflow:hidden;margin:10px 0"><div id="slv-barra" style="height:100%;width:0;background:var(--accent2,#1a4a7a);transition:width .5s"></div></div>' +
      '<div class="finestra-pulsanti"><button type="button" class="finestra-no" id="slv-ferma">Ferma e mostra il risultato</button></div></div>';
    document.body.appendChild(velo);
    const testo = velo.querySelector('#slv-testo');
    const barra = velo.querySelector('#slv-barra');
    let lavoro = null;
    velo.querySelector('#slv-ferma').onclick = function () {
      this.disabled = true;
      this.textContent = 'Mi fermo...';
      if (lavoro) _pianoSolverChiama('POST', '/lavoro/' + lavoro + '/ferma', {}).catch(() => {});
    };
    try {
      const contesto = await _pianoSolverContesto(ym, rep);
      testo.textContent = 'Invio al motore...';
      try {
        lavoro = (
          await _pianoSolverChiama('POST', '/calcola', {
            settore: rep,
            anno: parseInt(ym.split('-')[0]),
            mese: parseInt(ym.split('-')[1]),
            secondi: secondi,
            contesto: contesto,
          })
        ).lavoro;
      } catch (e) {
        // un calcolo dello stesso operatore gia in corso sul settore: si aspetta quello
        if (e.status === 409 && e.dati && e.dati.lavoro) lavoro = e.dati.lavoro;
        else throw e;
      }
      for (;;) {
        await new Promise((x) => setTimeout(x, 2000));
        const s = await _pianoSolverChiama('GET', '/lavoro/' + lavoro);
        const pass = Math.round(s.trascorsi || 0);
        barra.style.width = Math.min(100, Math.round((pass / (secondi + 5)) * 100)) + '%';
        testo.textContent =
          s.stato === 'in_coda'
            ? 'In coda: il server sta finendo un altro calcolo...'
            : 'Calcolo in corso: ' + pass + ' secondi su circa ' + secondi + '.';
        if (s.stato === 'finito') {
          r = s.risultato;
          break;
        }
        if (s.stato === 'errore') throw new Error(s.errore || 'errore del motore');
      }
    } catch (e) {
      velo.remove();
      toastErrore('Motore avanzato: ' + (e.message || e), 10000);
      return;
    }
    velo.remove();
  }
  if (!r || !r.ok) {
    toastErrore('Motore avanzato: ' + ((r && r.errore) || 'nessuna proposta'), 10000);
    return;
  }
  // controllo con le regole del programma: piano di adesso e piano proposto
  await renderPiano();
  const fabb =
    (await secGet(
      'piano_fabbisogni?data=gte.' +
        ym +
        '-01&data=lte.' +
        ym +
        '-' +
        String(_pianoUltimoGiorno(ym)).padStart(2, '0') +
        '&reparto_dip=eq.' +
        rep +
        '&limit=5000',
    )) || [];
  const prima = _pianoSolverMisura(null, fabb);
  const dopo = _pianoSolverMisura(r.celle || [], fabb);
  logAzione(
    'Piano: motore avanzato, proposta',
    ym +
      ' ' +
      rep +
      ' · scoperti ' +
      prima.scoperti +
      ' → ' +
      dopo.scoperti +
      ', buchi ' +
      prima.buchi +
      ' → ' +
      dopo.buchi +
      ', legge ' +
      prima.legge +
      ' → ' +
      dopo.legge,
  );
  if (!(await _pianoSolverFinestra(r, prima, dopo))) {
    toast('Proposta lasciata: il piano resta com’era');
    return;
  }
  if (
    dopo.legge > prima.legge &&
    !(await chiediConferma('La proposta ha più regole di legge violate del piano di adesso. Applico lo stesso?', {
      pericolo: true,
    }))
  )
    return;
  const n = await _pianoSolverApplica(r);
  _pianoViolCelle = {};
  _pianoViolLista = null;
  await renderPiano();
  if (n) {
    toast('Motore avanzato: ' + n + ' celle scritte (Annulla del piano rimette tutto)');
    if (typeof validaPiano === 'function') validaPiano();
  }
}
async function salvaMaxCambi(v) {
  if (!isAdmin()) return;
  const n = parseInt(v);
  if (isNaN(n) || n < 0 || n > 31) {
    toastErrore('Il massimo di cambi al mese va da 0 (illimitati) a 31');
    renderPiano();
    return;
  }
  const prima = window._pianoMaxCambiCfg;
  if (!(await salvaImp('piano_max_cambi_mese', String(n)))) return renderPiano();
  window._pianoMaxCambiCfg = n;
  logAzione('Piano: max cambi mese', (prima != null ? prima : 'vuoto') + ' \u2192 ' + n);
  _pianoRegistraModifica(
    'Impostazioni',
    'Cambi turno',
    'massimo al mese',
    prima != null ? prima : 'vuoto',
    n || 'illimitati',
  );
  toast('Salvato \u00b7 ' + (n ? 'massimo ' + n + ' cambi al mese' : 'cambi illimitati'));
}
function _pianoGiorniWeekend() {
  const v = window._pianoWeekendCfg;
  if (Array.isArray(v) && v.length) return v;
  return [5, 6]; // default: venerdì e sabato (la domenica ha il suo colore)
}
async function salvaGiornoWeekend(dow, attivo) {
  if (!isAdmin()) return;
  let wk = _pianoGiorniWeekend().slice();
  if (attivo && !wk.includes(dow)) wk.push(dow);
  if (!attivo) wk = wk.filter((x) => x !== dow);
  const primaW = _pianoGiorniWeekend().join(',');
  if (!(await salvaImp('piano_giorni_weekend', JSON.stringify(wk)))) return renderPiano();
  window._pianoWeekendCfg = wk;
  const _gg = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
  const nomi = (v) =>
    v
      ? v
          .split(',')
          .map((x) => _gg[parseInt(x)] || x)
          .join(', ')
      : 'nessuno';
  logAzione('Piano: giorni weekend', primaW + ' \u2192 ' + wk.join(','));
  _pianoRegistraModifica('Impostazioni', 'Weekend', 'giorni', nomi(primaW), nomi(wk.join(',')));
  toast('Salvato \u00b7 weekend: ' + nomi(wk.join(',')));
  renderPiano();
}
async function salvaCompetenzaGruppo(chiave, gruppo) {
  if (!isAdmin()) return;
  const cfg = Object.assign({}, window._pianoCompGruppiCfg || {});
  const primaG = cfg[chiave] || 'nessuno';
  cfg[chiave] = gruppo || '';
  if (!(await salvaImp('piano_competenze_gruppi', JSON.stringify(cfg)))) return renderPiano();
  window._pianoCompGruppiCfg = cfg;
  logAzione('Piano: competenza-gruppo', chiave + ': ' + primaG + ' \u2192 ' + (gruppo || 'nessuno'));
  _pianoRegistraModifica('Impostazioni', chiave, 'gruppo di turni', primaG, gruppo || 'nessuno');
  toast('Salvato \u00b7 ' + chiave + ': ' + primaG + ' \u2192 ' + (gruppo || 'nessuno'));
}
async function salvaOreSettimanali(v) {
  if (!isAdmin()) return;
  const n = parseFloat(String(v).replace(',', '.'));
  if (isNaN(n) || n < 1 || n > 60) {
    toastErrore('Le ore settimanali vanno da 1 a 60 (contratto: 41). Resta ' + _pianoOreSett + '.');
    renderPiano();
    return;
  }
  const primaO = _pianoOreSett;
  if (n === primaO) return; // uscire dalla casella senza cambiare scriveva «41 → 41» nello Storico
  if (!(await salvaImp('piano_ore_settimanali', String(n)))) return renderPiano();
  _pianoOreSett = n;
  logAzione('Piano: ore settimanali', primaO + ' \u2192 ' + n);
  _pianoRegistraModifica('Impostazioni', 'Orario', 'ore settimanali', primaO, n);
  toast('Salvato \u00b7 ore settimanali: ' + primaO + ' \u2192 ' + n);
  renderPiano();
}
async function salvaPianoFunzioni(v) {
  if (!isAdmin()) return;
  const rep = _pianoReparto();
  const lista = [
    ...new Set(
      String(v)
        .split(',')
        .map((x) => x.trim().toUpperCase())
        .filter(Boolean),
    ),
  ];
  if (!lista.length) {
    toastErrore('Inserisci almeno una funzione');
    return;
  }
  const nonValide = lista.filter((f) => !/^[A-Z0-9_]{1,12}$/.test(f));
  if (nonValide.length) {
    toastErrore('Funzioni non valide (solo lettere, cifre e _, max 12): ' + nonValide.join(', '));
    return;
  }
  // FUNZIONI PER SETTORE (v427): si salva solo l elenco del settore aperto. Le funzioni
  // ancora assegnate a collaboratori del settore restano comunque nei menu: si dice quali
  // (prima si chiedeva di "togliere" anche funzioni di altri settori)
  const inUso = [
    ...new Set(
      collaboratoriCache
        .filter((c) => c.attivo !== false && _repartoDi(c) === rep && c.funzione)
        .map((c) => String(c.funzione).toUpperCase()),
    ),
  ];
  const restano = inUso.filter((f) => !lista.includes(f));
  const cfg = window._pianoFunzioni;
  const tutte = Array.isArray(cfg) ? { slots: cfg.slice() } : Object.assign({}, cfg || {});
  tutte[rep] = lista;
  if (!(await salvaImp('piano_funzioni', JSON.stringify(tutte)))) return;
  window._pianoFunzioni = tutte;
  logAzione('Piano: funzioni', repartoLabel(rep) + ' · ' + lista.join(','));
  if (restano.length)
    await mostraAvviso(
      'Funzioni salvate per ' +
        repartoLabel(rep) +
        '. Restano nei menu anche ' +
        restano.join(', ') +
        ', perché le hanno ancora dei collaboratori del settore: per toglierle, cambia prima la funzione nelle loro schede.',
      { titolo: 'Funzioni disponibili' },
    );
  else toast('Funzioni di ' + repartoLabel(rep) + ' aggiornate');
  renderPiano();
}

// Preferenze per collaboratore: solo diurni + turni bloccati
// ---- IMPORT / EXPORT (come la pagina Import/wizard di Turnivo) ----
function _scaricaFile(nomeFile, contenuto, mime) {
  const blob = new Blob(['\ufeff' + contenuto], { type: mime || 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nomeFile;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function _csv(righe) {
  return righe
    .map((r) =>
      r
        .map((v) => {
          const s2 = v == null ? '' : String(v);
          return /[";\n]/.test(s2) ? '"' + s2.replace(/"/g, '""') + '"' : s2;
        })
        .join(';'),
    )
    .join('\n');
}
async function esportaPianoDati(tipo) {
  const ym = _pianoMeseSel;
  const nGiorni = _pianoUltimoGiorno(ym);
  const anno = parseInt(ym.split('-')[0]);
  try {
    if (tipo === 'collaboratori') {
      const righe = [
        [
          'Nome',
          'Funzione',
          'Percentuale',
          'Jolly',
          'Solo diurni',
          'Solo notturni',
          'Giorni di lavoro',
          'Giorni a settimana',
          'Turni bloccati',
          'Turni consentiti',
          'Fa solo questi turni',
          'Preferisce L1',
          'Accoglienza',
          'Accompagnamento',
          'Lingue',
          'Turni solo a mano',
        ],
      ];
      // Preferisce e Accoglienza: solo nei settori dove servono (_pianoColonnePreferenze)
      const colCsv = _pianoColonnePreferenze();
      if (colCsv.preferiti.length) righe[0][11] = 'Preferisce ' + colCsv.preferiti.join(', ');
      if (!colCsv.accoglienza) righe[0].splice(12, 1);
      if (!colCsv.preferiti.length) righe[0].splice(11, 1);
      collaboratoriCache
        .filter((c) => c.attivo !== false && _pianoAppartieneAlReparto(c))
        .forEach((c) =>
          righe.push([
            c.nome,
            c.funzione || '',
            Math.round((parseFloat(c.percentuale) || 1) * 100) + '%',
            c.is_jolly ? 'SI' : '',
            c.solo_diurni ? 'SI' : '',
            c.solo_notti ? 'SI' : '',
            _pianoGiorniLavoroTesto(c.giorni_lavoro),
            c.giorni_settimana || '',
            c.turni_bloccati || '',
            _pianoTurniConsentitiTesto(c),
            PianoRegole.soloTurniDi(c).join(', '),
            ...(colCsv.preferiti.length ? [c.prefers_l1 ? 'SI' : ''] : []),
            ...(colCsv.accoglienza ? [c.accoglienza || 0] : []),
            c.accompagnamento_settori || '',
            c.lingue || '',
            c.turni_solo_a_mano ? 'SI' : '',
          ]),
        );
      _scaricaFile('collaboratori_' + _pianoReparto() + '.csv', _csv(righe));
    } else if (tipo === 'turni') {
      const righe = [['Codice', 'Gruppo', 'Inizio', 'Fine', 'Ore', 'Tipo', 'Oltre23', 'Colore', 'Attivo']];
      _pianoTurniReparto().forEach((t) =>
        righe.push([
          t.codice,
          t.gruppo || '',
          (t.ora_inizio || '').substring(0, 5),
          (t.ora_fine || '').substring(0, 5),
          t.durata_ore || 0,
          t.tipo || '',
          t.oltre23 ? 'SI' : '',
          t.colore || '',
          t.attivo !== false ? 'SI' : 'NO',
        ]),
      );
      _scaricaFile('turni_' + _pianoReparto() + '.csv', _csv(righe));
    } else if (tipo === 'codici') {
      const righe = [['Codice', 'Descrizione', 'Ore', 'Scala %', 'Riposo', 'Attivo']];
      pianoCodiciCache.forEach((c) =>
        righe.push([
          c.codice,
          c.descrizione || '',
          c.ore || 0,
          c.scala_percentuale ? 'SI' : '',
          c.is_riposo ? 'SI' : '',
          c.attivo !== false ? 'SI' : 'NO',
        ]),
      );
      _scaricaFile('codici_speciali.csv', _csv(righe));
    } else if (tipo === 'fabbisogno') {
      const fabb =
        (await secGet(
          'piano_fabbisogni?data=gte.' +
            ym +
            '-01&data=lte.' +
            ym +
            '-' +
            String(nGiorni).padStart(2, '0') +
            '&reparto_dip=eq.' +
            _pianoReparto() +
            '&limit=3000',
        )) || [];
      const perCod = {};
      fabb.forEach(
        (f) => ((perCod[f.turno_codice] = perCod[f.turno_codice] || {})[parseInt(f.data.split('-')[2])] = f.quantita),
      );
      const testata = ['Turno'];
      for (let g = 1; g <= nGiorni; g++) testata.push(g);
      const righe = [testata];
      Object.keys(perCod)
        .sort()
        .forEach((cod) => {
          const r = [cod];
          for (let g = 1; g <= nGiorni; g++) r.push(perCod[cod][g] || '');
          righe.push(r);
        });
      _scaricaFile('fabbisogno_' + ym + '.csv', _csv(righe));
    } else if (tipo === 'vacanze') {
      const vac =
        (await secGet('piano_vacanze?anno=eq.' + anno + '&order=collaboratore.asc,settimana.asc&limit=2000')) || [];
      const righe = [['Collaboratore', 'Settimana', 'Anno', 'Dal', 'Al', 'Confermata']];
      vac.forEach((v) => {
        const gg = _vacGiorni(v, anno); // con le date dal / al
        righe.push([v.collaboratore, v.settimana, v.anno, gg[0], gg[gg.length - 1], v.confermata ? 'SI' : 'NO']);
      });
      _scaricaFile('vacanze_' + anno + '.csv', _csv(righe));
    } else if (tipo === 'piano') {
      const testata = ['Collaboratore'];
      for (let g = 1; g <= nGiorni; g++) testata.push(g);
      const righe = [testata];
      const mappa2 = {};
      _pianoRighe.forEach((r) => (mappa2[r.collaboratore + '|' + parseInt(r.data.split('-')[2])] = r.codice));
      const nomi2 = [...new Set(_pianoRighe.map((r) => r.collaboratore))].sort();
      nomi2.forEach((n) => {
        const r = [n];
        for (let g = 1; g <= nGiorni; g++) r.push(mappa2[n + '|' + g] || '');
        righe.push(r);
      });
      _scaricaFile('piano_' + ym + '.csv', _csv(righe));
    } else if (tipo === 'timbrature') {
      const t2 =
        (await secGet(
          'piano_timbrature?data=gte.' + ym + '-01&data=lte.' + ym + '-' + String(nGiorni).padStart(2, '0') + '',
        )) || [];
      const righe = [['Collaboratore', 'Data', 'Entrata', 'Uscita', 'Ore', 'Fonte']];
      t2.forEach((t) =>
        righe.push([
          t.collaboratore,
          t.data,
          (t.ora_entrata || '').substring(0, 5),
          (t.ora_uscita || '').substring(0, 5),
          t.ore || 0,
          t.fonte || '',
        ]),
      );
      _scaricaFile('timbrature_' + ym + '.csv', _csv(righe));
    }
    logAzione('Export dati piano', tipo + ' ' + ym);
  } catch (e) {
    console.error(e);
    toast('Errore export');
  }
}
function scaricaTemplatePiano(tipo) {
  const ym = _pianoMeseSel;
  const nGiorni = _pianoUltimoGiorno(ym);
  if (tipo === 'fabbisogno') {
    const testata = ['Turno'];
    for (let g = 1; g <= nGiorni; g++) testata.push(g);
    const righe = [testata];
    _pianoTurniReparto()
      .slice(0, 5)
      .forEach((t) => {
        const r = [t.codice];
        for (let g = 1; g <= nGiorni; g++) r.push('');
        righe.push(r);
      });
    _scaricaFile('template_fabbisogno.csv', _csv(righe));
  } else if (tipo === 'vacanze') {
    const testata = ['Cognome', 'Nome', '', '', ''];
    for (let w = 1; w <= 52; w++) testata.push('Sett ' + w);
    const righe = [testata];
    collaboratoriCache
      .filter((c) => c.attivo !== false && _pianoAppartieneAlReparto(c))
      .slice(0, 5)
      .forEach((c) => {
        const parti = c.nome.split(' ');
        const r = [parti[0], parti.slice(1).join(' '), '', '', ''];
        for (let w = 1; w <= 52; w++) r.push('');
        righe.push(r);
      });
    _scaricaFile('template_vacanze.csv', _csv(righe));
  } else if (tipo === 'timbrature') {
    _scaricaFile(
      'template_timbrature.csv',
      _csv([
        ['Nome', 'Data', 'Entrata', 'Uscita'],
        ['Rossi Mario', ym + '-01', '14:00', '22:15'],
      ]),
    );
  }
}
function _renderPianoEsportaSez() {
  if (!puoGestirePiano()) return '';
  const btn = (testo, onclick) =>
    '<button type="button" class="btn-secondario" onclick="' + onclick + '">' + testo + '</button>';
  const riga = (l) => '<div class="settings-btn-row">' + l.join('') + '</div>';
  return _pianoSez({
    id: 'esporta',
    gruppo: 'Analisi e file',
    titolo: 'Esporta e modelli',
    desc: 'Scarica i dati in Excel e i modelli da compilare per l’importazione.',
    come: 'I file si importano nelle loro schermate: fabbisogno e piano nel Calendario, vacanze in Vacanze, timbrature in Timbrature (o da sole dalla timbratrice). La copia completa di tutti i dati è in Impostazioni generali › Dati e sistema.',
    parole: 'importa esporta excel csv file template modello scarica import export',
    corpo:
      '<p class="sez-sottotitolo">Esporta per Excel</p>' +
      riga([
        btn('Piano del mese', "esportaPianoDati('piano')"),
        btn('Fabbisogno del mese', "esportaPianoDati('fabbisogno')"),
        btn('Collaboratori', "esportaPianoDati('collaboratori')"),
        btn('Turni', "esportaPianoDati('turni')"),
        btn('Codici speciali', "esportaPianoDati('codici')"),
        btn('Vacanze dell’anno', "esportaPianoDati('vacanze')"),
        btn('Timbrature del mese', "esportaPianoDati('timbrature')"),
      ]) +
      '<p class="sez-sottotitolo">Modelli vuoti da compilare</p>' +
      riga([
        btn('Fabbisogno', "scaricaTemplatePiano('fabbisogno')"),
        btn('Vacanze', "scaricaTemplatePiano('vacanze')"),
        btn('Timbrature', "scaricaTemplatePiano('timbrature')"),
      ]),
  });
}

const _REGOLE_GRUPPO_TIPI = {
  richiede_funzione:
    'Le funzioni scelte entrano nell’area anche senza esserne abilitate; gli altri devono essere abilitati (Formazione)',
  blocca_tipo_turno: 'Nell’area nessuno fa turni del tipo scelto (per esempio notturni)',
  richiede_campo: 'Nell’area lavora solo chi ha un valore sulla scheda (per esempio accoglienza maggiore di 0)',
  limite_funzione_giorno: 'Al massimo quante persone di una funzione nello stesso giorno',
  limite_funzione_mese:
    'Ogni persona di una funzione fa al massimo quanti turni in quest’area nel mese, a testa (per esempio ogni Supervisor al massimo un turno al BO): bozza e Migliora non lo superano mai, nemmeno per coprire un posto',
  minimo_funzione_mese:
    'Ogni persona di una funzione che lavora nel mese fa almeno quanti turni in quest’area, a testa: la bozza ci prova, Controlla le regole segnala chi resta sotto',
  turni_persona_area_mese:
    'Ogni persona di una funzione fa almeno quanti turni in quest’area nel mese, SE POSSIBILE (per esempio ogni Supervisor un turno al BO, per non dimenticarlo): la bozza ci prova, non è un obbligo',
  minimo_funzione_giorno: 'Almeno quante persone di una funzione al giorno, anche solo certi giorni o certi turni',
  turni_solo_funzioni:
    'I turni scelti li fanno solo le funzioni scelte (per esempio L1 e 9 solo Back Office e Supervisor)',
  funzione_turni_giorni:
    'Nei giorni scelti la funzione fa solo i turni scelti (per esempio i Supervisor da lunedì a giovedì solo i turni che iniziano con Z, L1 e 9)',
  livello_turni:
    'I turni scelti solo da un livello di Formazione in su; eccezioni per persona in Preferenze, Turni consentiti',
  minimo_livello_giorno: 'Almeno quante persone di un livello di Formazione al giorno, anche solo certi giorni o turni',
  minimo_competenza_giorno:
    'Almeno quante persone con una competenza di Formazione (anche una specialità senza livello, per esempio Poker) al giorno, con giorni, tipo di turno e fascia oraria facoltativi; con più competenze spuntate conta chi ne ha almeno una (per esempio almeno 6 tra DI, ISP1, ISP2 e ISP3)',
  massimo_competenza_giorno:
    'Al massimo quante persone con una competenza (o una fra più competenze) nei turni e nei giorni scelti, se possibile (per esempio al massimo 2 tra DI e ISP1 nei pomeridiani): la bozza e Migliora ne tengono conto, Controlla le regole segnala',
  massimo_weekend_liberi:
    'Al massimo quanti weekend liberi (sabato e domenica senza turno) ogni settimana, secondo quante persone sono in vacanza quella settimana; contano i fissi pianificati dal programma, se possibile',
  equilibrio_livelli:
    'Forti e deboli distribuiti nelle fasce orarie: in ogni fascia almeno quanti forti e livello medio vicino a quello del giorno. La bozza bilancia, Valida segnala',
  turni_solo_collaboratori:
    'I turni scelti li fanno solo i collaboratori scelti (per esempio AX a tre persone): vale per bozza, Migliora, proposte e Valida',
  coordinatori:
    'Ogni giorno un coordinatore di giorno (turni di apertura) e uno di notte (turni di chiusura: vale quello che finisce più tardi), scelti fra i collaboratori indicati; se mancano, ne propone un altro. Escono in rosso nel piano e nel briefing',
};
// Etichette in italiano per la scheda (la lingua di chi la usa)
const _REGOLE_GRUPPO_ETICHETTE = {
  richiede_funzione: 'Funzioni che entrano nell’area senza abilitazione',
  blocca_tipo_turno: 'Tipo di turno vietato nel gruppo',
  richiede_campo: 'Requisito sulla scheda del collaboratore',
  limite_funzione_giorno: 'Massimo di una funzione al giorno',
  limite_funzione_mese: 'Massimo turni a testa di una funzione al mese',
  minimo_funzione_mese: 'Minimo turni a testa di una funzione al mese',
  turni_persona_area_mese: 'Turni al mese nell’area per persona (se possibile)',
  minimo_funzione_giorno: 'Minimo di una funzione al giorno',
  turni_solo_funzioni: 'Turni riservati a certe funzioni',
  funzione_turni_giorni: 'Una funzione fa solo certi turni (per giorno)',
  livello_turni: 'Turni per livello di Formazione',
  minimo_livello_giorno: 'Minimo di un livello al giorno',
  coordinatori: 'Coordinatori (apertura e chiusura)',
  turni_solo_collaboratori: 'Turni riservati a collaboratori scelti',
  minimo_competenza_giorno: 'Minimo con una competenza al giorno',
  massimo_competenza_giorno: 'Massimo con una competenza al giorno',
  massimo_weekend_liberi: 'Weekend liberi al massimo (secondo le vacanze)',
  equilibrio_livelli: 'Equilibrio dei livelli nelle fasce orarie',
};
// MODULO GUIDATO DELLE REGOLE DI GRUPPO (v415, richiesta del titolare 08/10/2026): per
// ogni tipo i campi giusti (funzione, livello, numero, tipo di turno, giorni con le
// caselle) e la frase che dice cosa fa la regola. Il valore salvato resta quello di
// sempre (es. SUP:1:NOTTURNO:4,5): bozza, Valida e pacchetto IT non cambiano.
const _RG_GIORNI = ['lun', 'mar', 'mer', 'gio', 'ven', 'sab', 'dom']; // 0 = lunedi, come nelle regole
const _RG_SCHEMI = {
  richiede_funzione: {
    campi: ['fzs'],
    componi: (c) => c.fzs.join(','),
    leggi: (v) => ({ fzs: v.split(',').filter(Boolean) }),
  },
  blocca_tipo_turno: {
    campi: ['tipi'],
    componi: (c) => c.tipi.join(','),
    leggi: (v) => ({ tipi: v.split(',').filter(Boolean) }),
  },
  richiede_campo: {
    campi: ['campo', 'op', 'val'],
    componi: (c) => (c.campo && c.val !== '' ? c.campo + c.op + c.val : ''),
    leggi: (v) => {
      const m = v.match(/^([A-Z_][A-Z0-9_]*)\s*(>=|<=|!=|>|<|=)\s*(.+)$/i) || [];
      return { campo: m[1] || '', op: m[2] || '>', val: m[3] || '' };
    },
  },
  limite_funzione_giorno: { campi: ['fz', 'n'] },
  limite_funzione_mese: { campi: ['fz', 'n'] },
  minimo_funzione_mese: { campi: ['fz', 'n'] },
  turni_persona_area_mese: { campi: ['fz', 'n'] },
  minimo_funzione_giorno: { campi: ['fz', 'n', 'tipo', 'gg'] },
  minimo_livello_giorno: { campi: ['lv', 'n', 'tipo', 'gg'] },
  turni_solo_funzioni: {
    campi: ['turni', 'fzs'],
    componi: (c) => (c.turni && c.fzs.length ? c.turni + ':' + c.fzs.join(',') : ''),
    leggi: (v) => {
      const p = v.split(':');
      return { turni: p[0] || '', fzs: (p[1] || '').split(',').filter(Boolean) };
    },
  },
  funzione_turni_giorni: {
    campi: ['fz', 'turni', 'gg'],
    componi: (c) => (c.fz && c.turni ? c.fz + ':' + c.turni + (c.gg.length ? ':' + c.gg.join(',') : '') : ''),
    leggi: (v) => {
      const p = v.split(':');
      return { fz: p[0] || '', turni: p[1] || '', gg: (p[2] || '').split(',').filter((x) => x !== '') };
    },
  },
  minimo_competenza_giorno: {
    campi: ['comp', 'n', 'tipo', 'gg', 'fascia', 'turni'],
    componi: (c) =>
      c.comp && parseInt(c.n) >= 1
        ? [c.comp, parseInt(c.n), c.tipo || '', c.gg.join(','), c.fascia || '', c.turni || '']
            .join('|')
            .replace(/\|+$/, '')
        : '',
    leggi: (v) => {
      const p = v.split('|');
      return {
        comp: (p[0] || '').toLowerCase(),
        n: p[1] || '1',
        tipo: p[2] || '',
        gg: (p[3] || '').split(',').filter((x) => x !== ''),
        fascia: p[4] || '',
        turni: p[5] || '',
      };
    },
  },
  // stesso formato del minimo; il numero puo essere 0 (nessuno con la competenza)
  massimo_competenza_giorno: {
    campi: ['comp', 'n', 'tipo', 'gg', 'fascia', 'turni'],
    componi: (c) =>
      c.comp && parseInt(c.n) >= 0
        ? [c.comp, parseInt(c.n), c.tipo || '', c.gg.join(','), c.fascia || '', c.turni || '']
            .join('|')
            .replace(/\|+$/, '')
        : '',
    leggi: (v) => {
      const p = v.split('|');
      return {
        comp: (p[0] || '').toLowerCase(),
        n: p[1] || '0',
        tipo: p[2] || '',
        gg: (p[3] || '').split(',').filter((x) => x !== ''),
        fascia: p[4] || '',
        turni: p[5] || '',
      };
    },
  },
  // '0-2:3;3:3;4:2;5-99:1' = con 0-2 persone in vacanza nella settimana al massimo 3 weekend liberi...
  massimo_weekend_liberi: {
    campi: ['scala'],
    componi: (c) => String(c.scala || '').replace(/\s+/g, ''),
    leggi: (v) => ({ scala: v || '0-2:3;3:3;4:2;5-99:1' }),
  },
  equilibrio_livelli: {
    campi: ['fasce', 'forte', 'minf', 'scarto', 'gg'],
    componi: (c) =>
      c.fasce
        ? [c.fasce.replace(/\s+/g, ''), c.forte || '', c.minf || '0', c.scarto || '0', c.gg.join(',')].join('|')
        : '',
    leggi: (v) => {
      const p = v.split('|');
      return {
        fasce: p[0] || '14-18,18-22,22-02,02-05', // regola nuova: le fasce tipiche di una serata
        forte: p[1] || '',
        minf: p[2] || '1',
        scarto: p[3] || '1',
        gg: (p[4] || '').split(',').filter((x) => x !== ''),
      };
    },
  },
  turni_solo_collaboratori: {
    campi: ['turni', 'collab'],
    componi: (c) => (c.turni && c.collab.length ? c.turni + ':' + c.collab.join(';') : ''),
    leggi: (v) => {
      const i = v.indexOf(':');
      return {
        turni: i < 0 ? v : v.substring(0, i),
        collab: (i < 0 ? '' : v.substring(i + 1))
          .split(';')
          .map((x) => x.trim())
          .filter(Boolean),
      };
    },
  },
  coordinatori: {
    campi: ['turniG', 'turniN', 'coord'],
    componi: (c) =>
      c.coord.length && (c.turniG || c.turniN) ? c.turniG + '|' + c.turniN + '|' + c.coord.join(';') : '',
    leggi: (v) => {
      const p = v.split('|');
      return {
        turniG: p[0] || '',
        turniN: p[1] || '',
        coord: (p[2] || '')
          .split(';')
          .map((x) => x.trim())
          .filter(Boolean),
      };
    },
  },
  livello_turni: {
    campi: ['turni', 'lv', 'lvmax'],
    componi: (c) => (c.turni && c.lv ? c.turni + ':' + c.lv + (c.lvmax ? '-' + c.lvmax : '') : ''),
    leggi: (v) => {
      const p = v.split(':');
      const [a, b] = String(p[1] || '').split('-');
      return { turni: p[0] || '', lv: a || 'L1', lvmax: b || '' };
    },
  },
};
// formato comune "PRIMO:NUMERO[:TIPO[:giorni]]" (funzione o livello)
function _rgComponiBase(tipo, c) {
  const primo = tipo === 'minimo_livello_giorno' ? c.lv : c.fz;
  if (!primo || !(parseInt(c.n) >= 0)) return '';
  let v = primo + ':' + parseInt(c.n);
  if (_RG_SCHEMI[tipo].campi.includes('tipo') && (c.tipo || c.gg.length)) v += ':' + (c.tipo || '');
  if (_RG_SCHEMI[tipo].campi.includes('gg') && c.gg.length) v += ':' + c.gg.join(',');
  return v;
}
function _rgLeggiBase(tipo, v) {
  const p = v.split(':');
  const c = { n: p[1] || '1', tipo: p[2] || '', gg: (p[3] || '').split(',').filter((x) => x !== '') };
  if (tipo === 'minimo_livello_giorno') c.lv = p[0] || 'L1';
  else c.fz = p[0] || '';
  return c;
}
function _rgComponi(tipo, c) {
  const s = _RG_SCHEMI[tipo];
  return s && s.componi ? s.componi(c) : _rgComponiBase(tipo, c);
}
function _rgLeggi(tipo, v) {
  const s = _RG_SCHEMI[tipo];
  v = String(v || '').toUpperCase();
  const base = {
    fz: '',
    fzs: [],
    n: '1',
    tipo: '',
    tipi: [],
    gg: [],
    lv: 'L1',
    lvmax: '',
    turni: '',
    turniG: '',
    turniN: '',
    coord: [],
    collab: [],
    comp: '',
    fascia: '',
    fasce: '14-18,18-22,22-02,02-05',
    forte: '',
    minf: '1',
    scarto: '1',
    campo: '',
    op: '>',
    val: '',
    scala: '',
  };
  return Object.assign(base, s && s.leggi ? s.leggi(v) : _rgLeggiBase(tipo, v));
}
// la regola detta a parole, per la tabella
// "Z*,S*,L1,9" -> "i turni che iniziano con Z o S, e L1, 9" (niente simboli tecnici)
function _rgSigleInParole(testo) {
  const voci = String(testo || '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
  const pref = voci.filter((x) => x.endsWith('*')).map((x) => x.slice(0, -1));
  const esatte = voci.filter((x) => !x.endsWith('*'));
  const parti = [];
  if (pref.length) parti.push('i turni che iniziano con ' + pref.join(' o '));
  if (esatte.length) parti.push((pref.length ? 'e ' : 'i turni ') + esatte.join(', '));
  return parti.join(', ');
}
function _rgFrase(r) {
  const tipo = String(r.tipo_regola || '').toLowerCase();
  const c = _rgLeggi(tipo, r.valore);
  const gr = r.gruppo === '*' ? 'in tutti i gruppi' : 'nel gruppo ' + r.gruppo;
  const tipoTxt = c.tipo ? ' sui turni ' + (c.tipo === 'NOTTURNO' ? 'notturni' : 'diurni') : '';
  const giorniTxt = c.gg.length
    ? ', ' +
      c.gg
        .map((x) => _RG_GIORNI[parseInt(x)])
        .filter(Boolean)
        .join(', ')
    : ', ogni giorno';
  switch (tipo) {
    case 'richiede_funzione':
      return (
        (r.gruppo === '*' ? 'In tutti i gruppi' : 'Nel gruppo ' + r.gruppo) +
        ' possono lavorare ' +
        c.fzs.join(', ') +
        ' anche senza la formazione del gruppo'
      );
    case 'blocca_tipo_turno':
      return 'Niente turni ' + c.tipi.map((x) => (x === 'NOTTURNO' ? 'notturni' : 'diurni')).join(' e ') + ' ' + gr;
    case 'richiede_campo':
      return 'Lavora ' + gr + ' solo chi ha ' + c.campo.toLowerCase() + ' ' + c.op + ' ' + c.val + ' nella scheda';
    case 'limite_funzione_giorno':
      return 'Al massimo ' + c.n + ' ' + c.fz + ' al giorno ' + gr;
    case 'limite_funzione_mese':
      return (
        'Ogni ' + c.fz + ' fa al massimo ' + c.n + (c.n === '1' ? ' turno ' : ' turni ') + gr + ' al mese, a testa'
      );
    case 'turni_persona_area_mese':
      return (
        'Ogni ' + c.fz + ' fa almeno ' + c.n + (c.n === '1' ? ' turno ' : ' turni ') + gr + ' al mese, se possibile'
      );
    case 'minimo_funzione_mese':
      return 'Ogni ' + c.fz + ' fa almeno ' + c.n + (c.n === '1' ? ' turno ' : ' turni ') + gr + ' al mese, a testa';
    case 'minimo_funzione_giorno':
      return 'Almeno ' + c.n + ' ' + c.fz + tipoTxt + ' ' + gr + giorniTxt;
    case 'minimo_livello_giorno':
      return (
        'Almeno ' +
        c.n +
        (c.n === '1' ? ' persona' : ' persone') +
        ' di livello ' +
        c.lv +
        ' o più' +
        tipoTxt +
        ' ' +
        gr +
        giorniTxt
      );
    case 'turni_solo_funzioni':
      return 'I turni ' + c.turni + ' li fanno solo ' + c.fzs.join(', ');
    case 'funzione_turni_giorni':
      return c.fz + ' fa solo ' + _rgSigleInParole(c.turni) + (c.gg.length ? giorniTxt : ', sempre');
    case 'livello_turni':
      return 'I turni ' + c.turni + ' solo da ' + (c.lvmax ? c.lv + ' a ' + c.lvmax : c.lv + ' in su');
    case 'massimo_weekend_liberi': {
      const sc = typeof _pianoWeekendScala === 'function' ? _pianoWeekendScala(c.scala) : [];
      return (
        'Weekend liberi (sabato e domenica) al massimo: ' +
        (sc.length
          ? sc
              .map(
                (x) =>
                  x.max +
                  ' con ' +
                  (x.da === x.a ? x.da : x.a >= 99 ? x.da + ' o più' : x.da + '-' + x.a) +
                  ' in vacanza',
              )
              .join(', ')
          : c.scala) +
        ' (fissi del settore, se possibile)'
      );
    }
    case 'minimo_competenza_giorno':
    case 'massimo_competenza_giorno': {
      const fx = c.fascia && typeof _pianoFasciaDaTesto === 'function' ? _pianoFasciaDaTesto(c.fascia) : null;
      const fasciaT = fx ? ' fra le ' + fx.etichetta.replace('-', ' e le ') : c.fascia ? ' fra le ' + c.fascia : '';
      return (
        (tipo === 'massimo_competenza_giorno' ? 'Al massimo ' : 'Almeno ') +
        c.n +
        (c.n === '1' ? ' persona' : ' persone') +
        ' con ' +
        (typeof _pianoEtichettaCompetenza === 'function' ? _pianoEtichettaCompetenza(c.comp) : c.comp) +
        tipoTxt +
        (c.turni ? ' su ' + _rgSigleInParole(c.turni).replace(/^i turni /, '') : '') +
        fasciaT +
        ' ' +
        gr +
        giorniTxt
      );
    }
    case 'equilibrio_livelli': {
      const fs = (typeof _pianoFasceDaTesto === 'function' ? _pianoFasceDaTesto(c.fasce) : []).map((f) => f.etichetta);
      const parti = [];
      if (c.forte && parseInt(c.minf) > 0)
        parti.push('almeno ' + c.minf + ' di livello ' + String(c.forte).toUpperCase() + ' o più');
      if (parseFloat(c.scarto) > 0)
        parti.push('livello medio non più di ' + String(c.scarto).replace('.', ',') + ' sotto quello del giorno');
      return (
        'In ogni fascia (' +
        (fs.join(', ') || c.fasce) +
        ') ' +
        (parti.join(' e ') || 'nessun controllo') +
        ' ' +
        gr +
        giorniTxt
      );
    }
    case 'turni_solo_collaboratori': {
      const nomeV = (x) => {
        const cc = collaboratoriCache.find((k) => k.nome.toLowerCase() === x.toLowerCase());
        return cc ? cc.nome : x;
      };
      return 'I turni ' + c.turni + ' li fanno solo: ' + c.collab.map(nomeV).join(', ');
    }
    case 'coordinatori': {
      const nomeVero = (x) => {
        const cc = collaboratoriCache.find((k) => k.nome.toLowerCase() === x.toLowerCase());
        return cc ? cc.nome : x;
      };
      return (
        'Ogni giorno un coordinatore' +
        (c.turniG ? ' di giorno (' + c.turniG + ')' : '') +
        (c.turniG && c.turniN ? ' e uno' : '') +
        (c.turniN ? ' di notte (' + c.turniN + ', quello che finisce più tardi)' : '') +
        ', fra: ' +
        c.coord.map(nomeVero).join(', ') +
        '; se mancano, il programma ne propone un altro'
      );
    }
  }
  return r.valore;
}
// livello piu alto che esiste davvero nel settore (Formazione mostra almeno L3 anche dove
// la scala e piu corta: per le regole conta la scala vera)
function _rgMaxLivello() {
  const comps = (typeof getCompetenzeConfigAll === 'function' ? getCompetenzeConfigAll()[_pianoReparto()] : null) || [];
  return Math.max(0, ...comps.map((k) => parseInt(k.livello) || 0));
}
// ESEMPI COSTRUITI SUL SETTORE APERTO (gruppi, funzioni e sigle vere): prima gli esempi
// erano quelli delle Slot anche ai Tavoli o al Valet
function _rgEsempiSettore() {
  const turni = _pianoTurniReparto().filter((t) => t.attivo !== false);
  if (!turni.length) return [];
  const ctx = _pianoContestoSettore(_pianoReparto());
  const funzioni = [...ctx.funzioni].sort();
  const pref = (lista, voluti) => voluti.find((x) => lista.includes(x)) || lista[0];
  const fz = pref(funzioni, ['SUP', 'DI', 'BO', 'RESP']) || 'SUP';
  const fz2 = funzioni.filter((f) => f !== fz)[0] || fz;
  const gruppi = [...new Set(turni.map((t) => (t.gruppo || '').toUpperCase()).filter(Boolean))].sort();
  const gr = gruppi[0];
  const sigleGr = turni.filter((t) => (t.gruppo || '').toUpperCase() === gr).map((t) => String(t.codice).toUpperCase());
  const notte = turni.find((t) => (t.tipo || '').toUpperCase() === 'NOTTURNO');
  const grNotte = notte ? (notte.gruppo || gr).toUpperCase() : gr;
  const lettera = String(turni[0].codice || '')
    .charAt(0)
    .toUpperCase();
  const maxLv = _rgMaxLivello();
  const es = [
    {
      tipo_regola: 'turni_solo_funzioni',
      gruppo: '*',
      valore: sigleGr.slice(0, 2).join(',') + ':' + [fz, fz2].filter((x, i, a) => a.indexOf(x) === i).join(','),
    },
    { tipo_regola: 'limite_funzione_giorno', gruppo: gr, valore: fz + ':1' },
    { tipo_regola: 'minimo_funzione_giorno', gruppo: grNotte, valore: fz + ':1' + (notte ? ':NOTTURNO:4,5' : '') },
    { tipo_regola: 'funzione_turni_giorni', gruppo: '*', valore: fz + ':' + lettera + '*:0,1,2,3' },
  ];
  if (maxLv >= 2) {
    es.push({ tipo_regola: 'livello_turni', gruppo: '*', valore: sigleGr.slice(-2).join(',') + ':L2' });
    es.push({
      tipo_regola: 'minimo_livello_giorno',
      gruppo: grNotte,
      valore: 'L' + maxLv + ':1' + (notte ? ':NOTTURNO' : ''),
    });
  }
  return es.filter((e) => !_pianoValidaRegolaGruppo(e.gruppo, e.tipo_regola, e.valore, _pianoReparto()));
}
// le POSIZIONI del settore: sigle dei suoi turni, divise per gruppo, da spuntare; in piu i
// modelli (Z* = tutte le sigle che iniziano con Z)
function _rgTurniHtml(id, etichetta, valore) {
  const scelti = String(valore || '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
  const perGruppo = {};
  _pianoTurniReparto()
    .filter((t) => t.attivo !== false)
    .forEach((t) =>
      (perGruppo[(t.gruppo || '-').toUpperCase()] = perGruppo[(t.gruppo || '-').toUpperCase()] || []).push(
        String(t.codice).toUpperCase(),
      ),
    );
  const codici = new Set([].concat(...Object.values(perGruppo)));
  const modelli = scelti.filter((x) => !codici.has(x));
  // prima i turni del gruppo scelto nel modulo; gli altri gruppi si aprono a richiesta
  // (restano aperti se fra loro c e un turno gia scelto, es. modificando una regola)
  const grSel = String((document.getElementById('rg-gruppo') || {}).value || '*').toUpperCase();
  const tuttiG = Object.keys(perGruppo).sort();
  const primi = grSel !== '*' && perGruppo[grSel] ? [grSel] : tuttiG;
  const altri = tuttiG.filter((g) => !primi.includes(g));
  const rigaGruppo = (g) =>
    '<div style="display:flex;gap:2px 10px;flex-wrap:wrap;align-items:center"><b style="font-size:var(--fs-sm,.8125rem);min-width:90px">' +
    escP(g) +
    '</b>' +
    perGruppo[g]
      .map(
        (cd) =>
          '<label style="display:inline-flex;align-items:center;gap:3px;font-size:var(--fs-sm,.8125rem)"><input type="checkbox" name="' +
          id +
          '" value="' +
          escP(cd) +
          '"' +
          (scelti.includes(cd) ? ' checked' : '') +
          '>' +
          escP(cd) +
          '</label>',
      )
      .join('') +
    '</div>';
  const altriAperti = altri.some((g) => perGruppo[g].some((cd) => scelti.includes(cd)));
  return (
    '<div class="field" style="flex-basis:100%"><label>' +
    escP(etichetta) +
    (grSel !== '*' && perGruppo[grSel] ? ' · gruppo ' + escP(grSel) : '') +
    '</label><div style="display:flex;flex-direction:column;gap:2px;padding:4px 6px;border:1px solid var(--line);border-radius:2px;background:var(--paper);box-sizing:border-box;max-width:100%">' +
    primi.map(rigaGruppo).join('') +
    // altri gruppi e modelli (Z* = tutte le sigle che iniziano con Z): servono di rado
    '<details' +
    (altriAperti || modelli.length ? ' open' : '') +
    ' style="margin-top:2px"><summary style="cursor:pointer;font-size:var(--fs-sm,.8125rem);color:var(--muted)">' +
    (altri.length ? 'Turni degli altri gruppi e modelli' : 'Modelli di sigle') +
    '</summary>' +
    altri.map(rigaGruppo).join('') +
    '<input type="text" id="' +
    id +
    '-modelli" value="' +
    escP(modelli.join(',')) +
    '" placeholder="Modelli, es. Z* = tutte le sigle che iniziano con Z" style="margin-top:4px;width:100%;max-width:360px;padding:6px"></details>' +
    '</div></div>'
  );
}
// SCELTA DEI COLLABORATORI (v426, richiesta del titolare: la lista di tutti i nomi da
// spuntare non era professionale): casella di ricerca con i nomi del settore e, sotto,
// le persone scelte come etichette con la x, nell ordine di scelta (per i Coordinatori
// conta la preferenza). Ogni etichetta porta la casella nascosta name=id: la lettura
// (_rgLeggiCampi) e il valore salvato restano quelli di prima.
function _rgPersoneHtml(id, etichetta, scelti) {
  const persone = ordineCollabPiano(
    collaboratoriCache.filter((x) => x.attivo !== false && _pianoAppartieneAlReparto(x)).map((x) => x.nome),
    _pianoReparto(),
  );
  const nomeVero = (n) => persone.find((p) => p.toLowerCase() === String(n).toLowerCase()) || n;
  return (
    '<div class="field rg-persone" style="flex-basis:100%"><label>' +
    escP(etichetta) +
    '</label><input type="text" id="' +
    id +
    '-cerca" list="' +
    id +
    '-lista" autocomplete="off" placeholder="Scrivi un nome e sceglilo dall’elenco" style="width:100%;max-width:360px;padding:6px;box-sizing:border-box" onchange="_rgAggiungiPersona(\'' +
    id +
    "')\" onkeydown=\"if(event.key==='Enter'){event.preventDefault();_rgAggiungiPersona('" +
    id +
    '\')}"><datalist id="' +
    id +
    '-lista">' +
    persone.map((n) => '<option value="' + escP(n) + '">').join('') +
    '</datalist><div class="rg-chips" id="' +
    id +
    '-chips">' +
    scelti.map((n) => _rgChipHtml(id, nomeVero(n))).join('') +
    '</div><div class="rg-chips-conta" id="' +
    id +
    '-conta">' +
    _rgContaTesto(scelti.length) +
    '</div></div>'
  );
}
function _rgChipHtml(id, nome) {
  return (
    '<span class="rg-chip">' +
    escP(nome) +
    '<button type="button" title="Togli" aria-label="Togli ' +
    escP(nome) +
    '" onclick="this.parentNode.remove();_rgAggiornaConta(\'' +
    id +
    '\');rgAggiornaAnteprima()">\u00d7</button><input type="checkbox" name="' +
    id +
    '" value="' +
    escP(nome) +
    '" checked hidden></span>'
  );
}
function _rgContaTesto(n) {
  return n ? n + (n === 1 ? ' collaboratore scelto' : ' collaboratori scelti') : 'Nessun collaboratore scelto';
}
function _rgAggiornaConta(id) {
  const n = document.querySelectorAll('#' + id + '-chips input[name="' + id + '"]').length;
  const el = document.getElementById(id + '-conta');
  if (el) el.textContent = _rgContaTesto(n);
}
function _rgAggiungiPersona(id) {
  const inp = document.getElementById(id + '-cerca');
  const box = document.getElementById(id + '-chips');
  if (!inp || !box) return;
  const v = inp.value.trim().toLowerCase();
  if (!v) return;
  const opzioni = [...document.querySelectorAll('#' + id + '-lista option')].map((o) => o.value);
  // nome esatto, altrimenti l unico che contiene il testo scritto
  let nome = opzioni.find((n) => n.toLowerCase() === v);
  if (!nome) {
    const simili = opzioni.filter((n) => n.toLowerCase().includes(v));
    if (simili.length === 1) nome = simili[0];
  }
  if (!nome) {
    toast('Scegli il nome dall’elenco dei suggerimenti');
    return;
  }
  const gia = [...box.querySelectorAll('input[name="' + id + '"]')].some((x) => x.value === nome);
  if (!gia) box.insertAdjacentHTML('beforeend', _rgChipHtml(id, nome));
  inp.value = '';
  _rgAggiornaConta(id);
  rgAggiornaAnteprima();
}
// cambio del gruppo nel modulo: i turni si ridisegnano (prima quelli del gruppo) tenendo
// tutto quello che e gia stato scelto
function rgGruppoCambiato() {
  const tipo = (document.getElementById('rg-tipo') || {}).value;
  if (tipo) rgTipoCambiato(_rgLeggiCampi());
}
// campi del modulo per un tipo (c = valori di partenza, per modificare una regola)
function _rgCampiHtml(tipo, c) {
  const s = _RG_SCHEMI[tipo];
  if (!s) return '';
  c = c || _rgLeggi(tipo, '');
  const ctx = _pianoContestoSettore(_pianoReparto());
  const funzioni = [...new Set(_pianoFunzioniDi(_pianoReparto()).concat([...ctx.funzioni]))].sort();
  const maxLv = _rgMaxLivello() || 1;
  const livelli = Array.from({ length: maxLv }, (_, i) => 'L' + (i + 1));
  const stileSel = 'padding:6px 8px';
  const campo = (lbl, html) => '<div class="field"><label>' + lbl + '</label>' + html + '</div>';
  const spunte = (nome, voci, scelti) =>
    '<div style="display:flex;gap:4px 12px;flex-wrap:wrap;padding:4px 0">' +
    voci
      .map(
        (v) =>
          '<label style="display:inline-flex;align-items:center;gap:4px;font-size:var(--fs-md,.875rem);white-space:nowrap"><input type="checkbox" name="' +
          nome +
          '" value="' +
          escP(v.v) +
          '"' +
          (scelti.includes(String(v.v)) ? ' checked' : '') +
          '>' +
          escP(v.l) +
          '</label>',
      )
      .join('') +
    '</div>';
  const out = [];
  s.campi.forEach((k) => {
    if (k === 'fz')
      out.push(
        campo(
          'Funzione',
          '<select id="rgc-fz" style="' +
            stileSel +
            '">' +
            funzioni.map((f) => '<option' + (f === c.fz ? ' selected' : '') + '>' + escP(f) + '</option>').join('') +
            '</select>',
        ),
      );
    if (k === 'fzs')
      out.push(
        campo(
          'Funzioni',
          spunte(
            'rgc-fzs',
            funzioni.map((f) => ({ v: f, l: f })),
            c.fzs,
          ),
        ),
      );
    if (k === 'comp') {
      // PIU COMPETENZE (Fase 2 Tavoli, 19/11/2026): conta chi ne ha almeno una (es. tra DI, ISP1,
      // ISP2 e ISP3); il valore salvato le unisce con + ('di+isp1+isp2+isp3')
      const compS = (getCompetenzeConfigAll()[_pianoReparto()] || []).slice();
      const scelte = String(c.comp || '')
        .toLowerCase()
        .split('+')
        .filter(Boolean);
      out.push(
        '<div class="field" style="flex-basis:100%"><label>Competenze (Formazione): con più competenze conta chi ne ha almeno una</label>' +
          (compS.length
            ? spunte(
                'rgc-comps',
                compS.map((k2) => ({
                  v: String(k2.key).toLowerCase(),
                  l: ((parseInt(k2.livello) || 0) >= 1 ? 'L' + k2.livello : 'Specialità') + ' · ' + k2.label,
                })),
                scelte,
              )
            : '<p style="color:var(--muted)">nessuna competenza in Formazione per questo settore</p>') +
          '</div>',
      );
    }
    if (k === 'scala')
      out.push(
        '<div class="field" style="flex-basis:100%"><label>Weekend liberi al massimo, secondo quante persone sono in vacanza nella settimana (in vacanza:massimo, separati da ;)</label><input type="text" id="rgc-scala" value="' +
          escP(c.scala) +
          '" placeholder="0-2:3;3:3;4:2;5-99:1" style="width:100%;max-width:360px;padding:6px;box-sizing:border-box"></div>',
      );
    if (k === 'fascia')
      out.push(
        campo(
          'Fascia oraria (facoltativa)',
          '<input type="text" id="rgc-fascia" value="' +
            escP(c.fascia) +
            '" placeholder="es. 22:00-02:00" style="width:140px;padding:6px">',
        ),
      );
    if (k === 'fasce')
      out.push(
        '<div class="field" style="flex-basis:100%"><label>Fasce orarie (separate da virgola; dopo la mezzanotte = stessa serata)</label><input type="text" id="rgc-fasce" value="' +
          escP(c.fasce) +
          '" placeholder="14-18, 18-22, 22-02, 02-05" style="width:100%;max-width:360px;padding:6px;box-sizing:border-box"></div>',
      );
    if (k === 'forte')
      out.push(
        campo(
          'Forte dal livello',
          '<select id="rgc-forte" style="' +
            stileSel +
            '"><option value="">nessuno</option>' +
            livelli
              .map((l) => '<option' + (l === String(c.forte).toUpperCase() ? ' selected' : '') + '>' + l + '</option>')
              .join('') +
            '</select>',
        ),
      );
    if (k === 'minf')
      out.push(
        campo(
          'Forti minimo per fascia',
          '<input type="number" id="rgc-minf" min="0" max="20" value="' +
            escP(String(c.minf)) +
            '" style="width:70px;padding:6px">',
        ),
      );
    if (k === 'scarto')
      out.push(
        campo(
          'Scarto massimo dal livello medio del giorno (0 = non controllare)',
          '<input type="number" id="rgc-scarto" min="0" max="5" step="0.5" value="' +
            escP(String(c.scarto)) +
            '" style="width:70px;padding:6px">',
        ),
      );
    if (k === 'n')
      out.push(
        campo(
          tipo.indexOf('limite') === 0 ? 'Al massimo' : 'Almeno',
          '<input type="number" id="rgc-n" min="0" max="99" value="' +
            escP(String(c.n)) +
            '" style="width:70px;padding:6px">',
        ),
      );
    if (k === 'tipo')
      out.push(
        campo(
          'Sui turni',
          '<select id="rgc-tipo" style="' +
            stileSel +
            '">' +
            [
              ['', 'tutti'],
              ['DIURNO', 'diurni'],
              ['NOTTURNO', 'notturni'],
            ]
              .map(
                (o) => '<option value="' + o[0] + '"' + (o[0] === c.tipo ? ' selected' : '') + '>' + o[1] + '</option>',
              )
              .join('') +
            '</select>',
        ),
      );
    if (k === 'tipi')
      out.push(
        campo(
          'Turni vietati',
          spunte(
            'rgc-tipi',
            [
              { v: 'DIURNO', l: 'diurni' },
              { v: 'NOTTURNO', l: 'notturni' },
            ],
            c.tipi,
          ),
        ),
      );
    if (k === 'gg')
      out.push(
        campo(
          'Giorni (nessuno = tutti)',
          spunte(
            'rgc-gg',
            _RG_GIORNI.map((g, i) => ({ v: String(i), l: g })),
            c.gg,
          ),
        ),
      );
    if (k === 'lv' || k === 'lvmax')
      out.push(
        campo(
          k === 'lv' ? (tipo === 'livello_turni' ? 'Dal livello' : 'Livello minimo') : 'Fino al livello (facoltativo)',
          '<select id="rgc-' +
            k +
            '" style="' +
            stileSel +
            '">' +
            (k === 'lvmax' ? '<option value="">nessun limite</option>' : '') +
            livelli
              .map((l) => '<option' + (l === (k === 'lv' ? c.lv : c.lvmax) ? ' selected' : '') + '>' + l + '</option>')
              .join('') +
            '</select>',
        ),
      );
    if (k === 'turni') out.push(_rgTurniHtml('rgc-turni', 'Turni', c.turni));
    if (k === 'turniG') out.push(_rgTurniHtml('rgc-turniG', 'Turni di apertura (coordinatore di giorno)', c.turniG));
    if (k === 'turniN') out.push(_rgTurniHtml('rgc-turniN', 'Turni di chiusura (coordinatore di notte)', c.turniN));
    if (k === 'coord')
      out.push(
        _rgPersoneHtml('rgc-coord', 'Coordinatori scelti (in ordine di preferenza: il primo disponibile)', c.coord),
      );
    if (k === 'collab')
      out.push(
        _rgPersoneHtml('rgc-collab', 'Collaboratori che possono fare questi turni (tutti gli altri no)', c.collab),
      );
    if (k === 'campo')
      out.push(
        campo(
          'Campo della scheda',
          '<input type="text" id="rgc-campo" value="' +
            escP(c.campo) +
            '" placeholder="es. ACCOGLIENZA" style="width:140px;padding:6px">',
        ),
      );
    if (k === 'op')
      out.push(
        campo(
          'Confronto',
          '<select id="rgc-op" style="' +
            stileSel +
            '">' +
            ['>', '>=', '=', '!=', '<', '<=']
              .map((o) => '<option' + (o === c.op ? ' selected' : '') + '>' + escP(o) + '</option>')
              .join('') +
            '</select>',
        ),
      );
    if (k === 'val')
      out.push(
        campo(
          'Valore',
          '<input type="text" id="rgc-val" value="' +
            escP(c.val) +
            '" placeholder="es. 0" style="width:90px;padding:6px">',
        ),
      );
  });
  return out.join('');
}
function _rgLeggiCampi() {
  const val = (id) => ((document.getElementById(id) || {}).value || '').trim().toUpperCase();
  const spunte = (nome) => [...document.querySelectorAll('input[name="' + nome + '"]:checked')].map((x) => x.value);
  const turniDi = (id) =>
    spunte(id)
      .concat(
        val(id + '-modelli')
          .split(',')
          .map((x) => x.replace(/\s+/g, ''))
          .filter(Boolean),
      )
      .join(',');
  return {
    fz: val('rgc-fz'),
    fzs: spunte('rgc-fzs'),
    n: val('rgc-n'),
    tipo: val('rgc-tipo'),
    tipi: spunte('rgc-tipi'),
    gg: spunte('rgc-gg'),
    lv: val('rgc-lv'),
    lvmax: val('rgc-lvmax'),
    turni: turniDi('rgc-turni'),
    turniG: turniDi('rgc-turniG'),
    turniN: turniDi('rgc-turniN'),
    coord: [...document.querySelectorAll('input[name="rgc-coord"]:checked')].map((x) => x.value),
    collab: [...document.querySelectorAll('input[name="rgc-collab"]:checked')].map((x) => x.value),
    comp: spunte('rgc-comps').join('+'),
    scala: val('rgc-scala').replace(/\s+/g, ''),
    fascia: val('rgc-fascia').replace(/\s+/g, ''),
    fasce: val('rgc-fasce').replace(/\s+/g, ''),
    forte: val('rgc-forte'),
    minf: val('rgc-minf'),
    scarto: val('rgc-scarto').replace(',', '.'),
    campo: val('rgc-campo'),
    op: (document.getElementById('rgc-op') || {}).value || '>',
    val: val('rgc-val'),
  };
}
// anteprima: la frase della regola mentre la si compone
function rgAggiornaAnteprima() {
  const tipo = (document.getElementById('rg-tipo') || {}).value;
  const gruppo = (document.getElementById('rg-gruppo') || {}).value;
  const v = _rgComponi(tipo, _rgLeggiCampi());
  const el = document.getElementById('rg-anteprima');
  // solo la frase: il valore tecnico resta nella tabella delle regole
  if (el) el.textContent = v ? _rgFrase({ tipo_regola: tipo, valore: v, gruppo: gruppo }) : '';
}
// suggerimento sotto il modulo: l esempio del settore aperto per quel tipo (prima: sempre
// quello delle Slot)
function _rgAiuto(tipo) {
  const es = _rgEsempiSettore().find((e) => e.tipo_regola === tipo);
  const etichetta = _REGOLE_GRUPPO_ETICHETTE[tipo] || tipo;
  return es ? etichetta + ' · esempio: ' + _rgFrase(es) : etichetta;
}
function rgTipoCambiato(c) {
  const tipo = (document.getElementById('rg-tipo') || {}).value;
  const box = document.getElementById('rg-campi');
  if (box) box.innerHTML = _rgCampiHtml(tipo, c);
  const aiuto = document.getElementById('rg-aiuto');
  if (aiuto) aiuto.textContent = _rgAiuto(tipo);
  rgAggiornaAnteprima();
}
function pianoModificaRegolaGruppo(id) {
  const r = pianoRegoleGruppoCache.find((x) => x.id === id);
  if (!r) return;
  window._rgModifica = id;
  const gSel = document.getElementById('rg-gruppo');
  const tSel = document.getElementById('rg-tipo');
  if (gSel) gSel.value = r.gruppo;
  if (tSel) tSel.value = r.tipo_regola;
  rgTipoCambiato(_rgLeggi(r.tipo_regola, r.valore));
  const b = document.getElementById('rg-salva');
  if (b) b.textContent = 'Salva modifiche';
  const a = document.getElementById('rg-annulla-mod');
  if (a) a.hidden = false;
  const box = document.getElementById('rg-modulo');
  if (box)
    try {
      box.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (e) {}
}
function pianoAnnullaModificaRegola() {
  window._rgModifica = null;
  renderPiano();
}
// TAB GUIDA · manuale rapido della sezione Piano (come la Guida di Turnivo)
// ================================================================
// TAB FORMULARI · moduli stampabili standard (come i formulari vuoti di
// Turnivo) + ARCHIVIO personalizzato: carichi i tuoi formulari (PDF,
// Word, Excel ≤2MB), li organizzi in cartelle nominabili per settore,
// li apri/stampi (PDF direttamente, Word/Excel in download) e li elimini.
// ================================================================
let _pianoFormulariCache = [];
async function _renderPianoFormulariTab() {
  _pianoFormulariCache =
    (await secGet('piano_formulari?reparto_dip=eq.' + _pianoReparto() + '&order=cartella.asc,nome.asc&limit=500')) ||
    [];
  const puoMod = puoGestirePiano() || isAdmin();
  // TESTI DEI FORMULARI (richiesta del titolare 11/12/2026): voci, firme, intestazioni e nomi
  // si cambiano dai Modelli dei documenti; da qui un pulsante per ogni formulario
  const puoTesti = typeof modelliPuoModificare === 'function' && modelliPuoModificare();
  const btnTesti = (tipo) =>
    puoTesti && tipo
      ? '<button class="btn-export" style="font-size:var(--fs-sm,.8125rem);padding:5px 14px" title="Cambia titoli, voci, firme e intestazioni di questo formulario" onclick="modelliApriEditor(\'' +
        tipo +
        '\')">Modifica i testi</button>'
      : '';
  const riga = (titolo, desc, onclick, etichetta, tipo) =>
    '<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding:10px 0;border-bottom:1px solid var(--line)"><div style="flex:1;min-width:260px"><b>' +
    titolo +
    '</b><br><span style="font-size:var(--fs-sm,.8125rem);color:var(--muted)">' +
    desc +
    '</span></div><button class="btn-export" style="font-size:var(--fs-sm,.8125rem);padding:5px 14px" onclick="' +
    onclick +
    '">' +
    (etichetta || 'Stampa PDF') +
    '</button>' +
    btnTesti(tipo) +
    '</div>';
  let h =
    '<div class="main-card"><div class="card-header" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">Moduli standard' +
    (puoTesti
      ? ' <button class="btn-export" style="font-size:var(--fs-sm,.8125rem);padding:3px 12px" title="Reparto HR, redatto da, direttore, AD/CEO: si cambiano una volta sola per tutti i documenti" onclick="modelliApriEditor(\'nomi\')">Nomi e ruoli nei documenti</button>'
      : '') +
    '</div><div style="padding:6px 16px 14px">';
  if (puoTesti)
    h +=
      '<p style="font-size:var(--fs-sm,.8125rem);color:var(--muted);margin:6px 0 2px">Titoli, voci, firme e intestazioni di ogni formulario si cambiano con <b>Modifica i testi</b> (con l’anteprima); nomi e ruoli che compaiono in più documenti (reparto HR, redatto da, direttore, AD/CEO) con <b>Nomi e ruoli nei documenti</b>. Il responsabile di ogni settore si imposta in Impostazioni › Documenti › Responsabile di settore nei moduli.</p>';
  h += riga(
    'Richiesta cambio turno (modulo vuoto)',
    'Da compilare a mano e far firmare: collaboratori A e B, motivazione, autorizzazione.',
    'pdfCambioTurnoVuoto()',
    '',
    'cambio_turno',
  );
  h += riga(
    'Richiesta cambio vacanza (modulo vuoto)',
    'Scambio di settimana di vacanza tra due collaboratori, con firme e autorizzazione.',
    'pdfCambioVacanza()',
    '',
    'cambio_vacanza',
  );
  h += riga(
    "Notifica d'assenza (modulo 827)",
    'Il collaboratore indica le settimane di vacanza o le altre assenze (fino a 8 righe: settimana, dal, al, giorni, motivo); il responsabile autorizza riga per riga.',
    'pdfNotificaAssenza()',
    '',
    'assenza827',
  );
  h += riga(
    'Lista di non disponibilità (Jolly)',
    'Modulo ufficiale HR 1187: i jolly indicano i giorni del mese in cui non sono disponibili (da consegnare entro il ' +
      _pianoGiornoNd() +
      '° giorno del mese).',
    'pdfNonDisponibilitaJolly()',
    '',
    'nd1187',
  );
  const rigaProtocollo = (titolo, nomeOriginale, chiave) =>
    '<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding:10px 0;border-bottom:1px solid var(--line)"><div style="flex:1;min-width:260px"><b>' +
    titolo +
    '</b><br><span style="font-size:var(--fs-sm,.8125rem);color:var(--muted)">Modulo ufficiale Word da stampare/compilare. In alternativa, la versione Excel si compila al computer e si reimporta in Formazione per la certificazione automatica.</span></div>' +
    '<button class="btn-export" style="font-size:var(--fs-sm,.8125rem);padding:5px 14px" onclick="apriFormularioPerNome(\'' +
    _jsArg(nomeOriginale) +
    '\')">Scarica Word (originale)</button>' +
    '<button class="btn-export" style="font-size:var(--fs-sm,.8125rem);padding:4px 10px" onclick="pianoScaricaProtocollo(\'' +
    chiave +
    '\')">Excel per import</button></div>';
  h += rigaProtocollo(
    'Protocollo formazione · Slot Attendant',
    'Formazione Slot Attendant nuovi impiegati (originale)',
    'sala',
  );
  h += rigaProtocollo(
    'Protocollo formazione · Reception',
    'Formazione Reception nuovi impiegati (originale)',
    'reception',
  );
  h += rigaProtocollo('Protocollo formazione · Cassa', 'Protocollo Formazione Cassa (originale)', 'cassa');
  h += '</div></div>';

  // ARCHIVIO personalizzato
  h +=
    '<div class="main-card" style="margin-top:16px"><div class="card-header" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">I tuoi formulari · ' +
    escP(repartoLabel(_pianoReparto())) +
    ' (' +
    _pianoFormulariCache.length +
    ')';
  if (puoMod)
    h +=
      '<button class="btn-export" style="font-size:var(--fs-sm,.8125rem);padding:4px 12px" onclick="document.getElementById(\'form-arch-file\').click()">Carica formulario</button>' +
      '<input type="file" id="form-arch-file" accept=".pdf,.doc,.docx,.xls,.xlsx,.csv" style="display:none" onchange="caricaFormulario(this)">';
  h += '</div><div style="padding:6px 16px 14px">';
  h +=
    '<p style="font-size:var(--fs-sm,.8125rem);color:var(--muted);margin-bottom:8px">PDF, Word ed Excel fino a 2 MB, organizzati in cartelle per settore. I PDF si aprono e stampano direttamente; Word ed Excel si scaricano e si stampano dal programma.</p>';
  if (!_pianoFormulariCache.length) h += '<p style="color:var(--muted);padding:8px 0">Nessun formulario caricato.</p>';
  const perCartella = {};
  _pianoFormulariCache.forEach(
    (f) => (perCartella[f.cartella || 'Generale'] = (perCartella[f.cartella || 'Generale'] || []).concat(f)),
  );
  Object.keys(perCartella)
    .sort()
    .forEach((cart) => {
      h +=
        '<div style="margin:10px 0 4px;font-weight:700;font-size:var(--fs-md,.875rem)"><i class="icx icx-file"></i> ' +
        escP(cart) +
        ' <span style="font-weight:400;color:var(--muted)">(' +
        perCartella[cart].length +
        ')</span></div>';
      perCartella[cart].forEach((f) => {
        const icona =
          f.mime && f.mime.includes('sheet') ? '<i class="icx icx-stats"></i>' : '<i class="icx icx-file"></i>';
        h +=
          '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:6px 0 6px 14px;border-bottom:1px solid var(--line)"><span style="flex:1;min-width:220px">' +
          icona +
          ' ' +
          escP(f.nome) +
          ' <span style="font-size:var(--fs-sm,.8125rem);color:var(--muted)">(' +
          Math.round((f.dimensione || 0) / 1024) +
          ' KB)</span></span>' +
          '<button class="btn-export" style="font-size:var(--fs-sm,.8125rem);padding:3px 10px" onclick="apriFormulario(' +
          f.id +
          ')">' +
          (f.mime === 'application/pdf' ? 'Apri / Stampa' : 'Scarica') +
          '</button>' +
          (puoMod
            ? '<button class="btn-export" style="font-size:var(--fs-sm,.8125rem);padding:3px 10px" onclick="rinominaFormulario(' +
              f.id +
              ')">Rinomina/Sposta</button><button class="btn-export btn-pericolo" style="font-size:var(--fs-sm,.8125rem);padding:3px 10px" onclick="eliminaFormulario(' +
              f.id +
              ')">Elimina</button>'
            : '') +
          '</div>';
      });
    });
  h += '</div></div>';
  return h;
}
function pianoScaricaProtocollo(k) {
  if (typeof scaricaProtocolloExcel === 'function') scaricaProtocolloExcel(k);
}
async function apriFormularioPerNome(nome) {
  let f = _pianoFormulariCache.find((x) => x.nome === nome);
  if (!f) {
    const r = await secGet('piano_formulari?nome=eq.' + encodeURIComponent(nome));
    f = r && r[0];
    if (f) _pianoFormulariCache.push(f);
  }
  if (!f) {
    toast('Originale non trovato nell\'archivio: caricalo con "Carica formulario"');
    return;
  }
  apriFormulario(f.id);
}
async function caricaFormulario(input) {
  if (!puoGestirePiano() && !isAdmin()) return;
  const file = input.files[0];
  input.value = '';
  if (!file) return;
  if (file.size > 2 * 1024 * 1024) {
    toast('File troppo grande (max 2 MB)');
    return;
  }
  const cartella = ((await chiediTesto('Cartella (es. Cambi, Formazione, HR...):', 'Generale')) || '').trim();
  if (cartella === '') return;
  const nome = ((await chiediTesto('Nome del formulario:', file.name.replace(/\.[^.]+$/, ''))) || '').trim();
  if (!nome) return;
  try {
    const buf = await file.arrayBuffer();
    let bin = '';
    const bytes = new Uint8Array(buf);
    for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    const b64 = btoa(bin);
    const r = await secPost('piano_formulari', {
      nome: nome,
      cartella: cartella,
      mime: file.type || 'application/octet-stream',
      estensione: (file.name.split('.').pop() || '').toLowerCase(),
      dimensione: file.size,
      contenuto: b64,
      reparto_dip: _pianoReparto(),
      operatore: getOperatore(),
    });
    if (r && r[0]) _pianoFormulariCache.push(r[0]);
    logAzione('Formulario caricato', nome + ' (' + cartella + ')');
    toast('Formulario "' + nome + '" caricato');
    renderPiano();
  } catch (e) {
    console.error(e);
    toast('Errore caricamento formulario');
  }
}
async function apriFormulario(id) {
  let f = _pianoFormulariCache.find((x) => x.id === id);
  if (f && !f.contenuto) f = null;
  if (!f) {
    const r = await secGet('piano_formulari?id=eq.' + id);
    f = r && r[0];
  }
  if (!f) return;
  try {
    const bin = atob(f.contenuto);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const blob = new Blob([bytes], { type: f.mime || 'application/octet-stream' });
    // PDF: l anteprima del programma (disegnata dentro la pagina, con Scarica e Stampa), non
    // una scheda nuova del browser (bloccata o diversa a seconda del lettore PDF)
    if (f.mime === 'application/pdf' && typeof mostraPdfBlob === 'function') {
      await mostraPdfBlob(blob, f.nome + '.pdf', f.nome);
      return;
    }
    const url = URL.createObjectURL(blob);
    if (f.mime === 'application/pdf') {
      window.open(url, '_blank');
    } else {
      const a = document.createElement('a');
      a.href = url;
      a.download = f.nome + (f.estensione ? '.' + f.estensione : '');
      a.click();
    }
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (e) {
    toast('Errore apertura formulario');
  }
}
async function rinominaFormulario(id) {
  if (!puoGestirePiano() && !isAdmin()) return;
  const f = _pianoFormulariCache.find((x) => x.id === id);
  if (!f) return;
  const nome = ((await chiediTesto('Nome:', f.nome)) || '').trim();
  if (!nome) return;
  const cartella = ((await chiediTesto('Cartella:', f.cartella || 'Generale')) || '').trim() || 'Generale';
  try {
    await secPatch('piano_formulari', 'id=eq.' + id, { nome: nome, cartella: cartella });
    f.nome = nome;
    f.cartella = cartella;
    logAzione('Formulario rinominato', nome + ' (' + cartella + ')');
    renderPiano();
  } catch (e) {
    toastErrore('Formulario NON rinominato: ' + ((e && e.message) || e) + '. Riprova.', 8000);
  }
}
async function eliminaFormulario(id) {
  if (!puoGestirePiano() && !isAdmin()) return;
  const f = _pianoFormulariCache.find((x) => x.id === id);
  if (!f || !(await chiediConferma('Eliminare il formulario "' + f.nome + '"?'))) return;
  try {
    await secDel('piano_formulari', 'id=eq.' + id);
    _pianoFormulariCache = _pianoFormulariCache.filter((x) => x.id !== id);
    logAzione('Formulario eliminato', f.nome);
    toast('Formulario eliminato');
    renderPiano();
  } catch (e) {
    toast('Errore eliminazione');
  }
}
// LISTA DI NON DISPONIBILITÀ (JOLLY) · replica del modulo ufficiale
// HR 1187 del Casinò (giorni 1-31 con casella e osservazioni, firme)
async function pdfNonDisponibilitaJolly() {
  if (!window.jspdf) await caricaJsPDF();
  if (!window.jspdf) return;
  if (typeof modelliCarica === 'function') await modelliCarica();
  const doc = await _pdfNdVuotoDoc();
  mostraPdfPreview(doc, 'non_disponibilita_jolly.pdf', 'Lista non disponibilità Jolly');
}
// modulo 1187 vuoto; testi fissi dal modello del documento "nd1187" (gli stessi del modulo
// compilato, js/modulo-nd.js); testiSovra = testi da usare al posto di quelli salvati.
// In alto il logo, come nel modulo compilato (riverifica B17: prima c era solo il nome
// dell azienda scritto); senza logo caricabile resta il nome
async function _pdfNdVuotoDoc(testiSovra) {
  const t = _ndTesti(testiSovra, { settore: repartoNomeDocumento(_pianoReparto()) });
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF('portrait', 'mm', 'a4');
  const M = 16;
  let y = 14;
  // intestazione documento ufficiale
  let logo = null;
  try {
    logo = typeof _ndLogoRitagliato === 'function' ? await _ndLogoRitagliato() : null;
  } catch (e) {
    logo = null;
  }
  if (logo) {
    _ndDisegnaLogo(doc, logo);
    y = 22;
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(140, 20, 50);
    doc.text(identita().azienda.toUpperCase(), M, y);
  }
  doc.setTextColor(51, 51, 51);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.text('Data: ' + new Date().toLocaleDateString('it-IT'), 150, y - 2);
  doc.text('Red.  ' + t('redatto'), 150, y + 2);
  doc.text('Appr. ' + t('approvato'), 150, y + 6);
  y += 6;
  doc.setFont('helvetica', 'bolditalic');
  doc.setFontSize(9);
  doc.text(t('emittente'), M, y);
  y += 4.5;
  doc.setFont('helvetica', 'italic');
  doc.text(t('codice'), M + 6, y);
  y += 9;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(34, 34, 34);
  doc.text(t('titolo'), 105, y, { align: 'center' });
  y += 5;
  doc.setFontSize(8.5);
  doc.text([t('sotto_inizio'), t('sotto_evidenza'), t('sotto_fine')].filter(Boolean).join(' '), 105, y, {
    align: 'center',
  });
  y += 9;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(t('etich_nome') + ' ' + '.'.repeat(95), M, y);
  y += 7;
  doc.text(t('etich_mese') + ' ' + '.'.repeat(92), M, y);
  y += 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  // la frase su una riga (gli a capo del modulo compilato diventano spazi); a capo se lunga
  const frase = t('frase').replace(/\s*\n\s*/g, ' ');
  const righeFrase = doc.splitTextToSize(frase, 210 - 2 * M);
  if (righeFrase.length <= 1) doc.text(frase, M, y);
  else righeFrase.slice(0, 3).forEach((r, i) => doc.text(r, M, y + i * 4.6));
  y += 8 + Math.max(0, Math.min(3, righeFrase.length) - 1) * 4.6;
  doc.setFontSize(8.5);
  doc.text(t('col_giorno'), M, y);
  doc.text(t('col_nonsaro'), M + 14, y);
  doc.text(t('col_oss'), M + 55, y);
  doc.setDrawColor(51, 51, 51);
  doc.line(M, y + 1.2, 194, y + 1.2);
  y += 5.4;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  for (let g = 1; g <= 31; g++) {
    doc.text(String(g), M + 2, y);
    doc.setLineWidth(0.3);
    doc.rect(M + 20, y - 2.6, 3.2, 3.2); // casella
    doc.setTextColor(120, 120, 120);
    doc.text('.'.repeat(118), M + 40, y);
    doc.setTextColor(34, 34, 34);
    y += 5.55;
  }
  y += 4;
  doc.setFontSize(9);
  doc.text(t('firma_collab') + ' ' + '.'.repeat(75), M, y);
  y += 8;
  doc.text(t('etich_data') + ' ' + '.'.repeat(24), M, y);
  doc.text(t('visto') + ' ' + '.'.repeat(35), 105, y);
  return doc;
}

// Modulo VUOTO di richiesta cambio turno (come cambio_turno_pdf_vuoto di Turnivo)
async function pdfCambioTurnoVuoto() {
  if (!window.jspdf) await caricaJsPDF();
  if (!window.jspdf) return;
  if (typeof modelliCarica === 'function') await modelliCarica();
  const linea = '___________________________________________';
  const doc = _pdfCambioTurno({
    tipo: 'SCAMBIO',
    data: '____/____/________',
    a: { nome: linea, settore: repartoNomeDocumento(_pianoReparto()), turno: '_____', orari: '' },
    b: { nome: linea, settore: repartoNomeDocumento(_pianoReparto()), turno: '_____', orari: '' },
    motivo: linea + '___________________',
    richiesto: '',
    restituzione: '____/____/________  con turno _________',
  });
  mostraPdfPreview(doc, 'cambio_turno_vuoto.pdf', 'Formulario cambio turno');
}

function _renderPianoGuidaTab() {
  // la guida e' una sola, in js/guida.js: qui si mostrano i capitoli del piano
  if (typeof renderGuidaHtml === 'function') return renderGuidaHtml('piano');
  return '<div class="main-card"><div style="padding:16px">Guida non disponibile.</div></div>';
}
function _renderPianoRegoleGruppoCard() {
  if (!puoGestireRegole()) return '';
  const gruppi = [
    ...new Set(
      _pianoTurniReparto()
        .map((t) => (t.gruppo || '').toUpperCase())
        .filter(Boolean),
    ),
  ].sort();
  let h =
    '<div class="main-card" style="margin-top:16px"><div class="card-header">Regole di gruppo</div><div style="padding:10px 14px">';
  h +=
    '<p style="font-size:var(--fs-sm,.8125rem);color:var(--muted);margin-bottom:6px">Chi può fare quali turni in ogni area del settore aperto, quante persone servono al giorno e come distribuirle. Le rispettano bozza, Migliora e Valida. Per vedere l’effetto su una persona o un turno: Chi può fare cosa, qui sopra.</p>';
  h +=
    '<div style="overflow-x:auto"><table class="piano-table" style="min-width:680px;font-size:var(--fs-md,.875rem)"><thead><tr><th>Area</th><th style="text-align:left">Regola</th><th>Attiva</th><th></th></tr></thead><tbody>';
  pianoRegoleGruppoCache
    .filter((r) => _repartoDi(r) === _pianoReparto())
    .sort((a, b) => (a.gruppo || '').localeCompare(b.gruppo || '') || a.id - b.id)
    .forEach((r) => {
      h +=
        '<tr data-rg-id="' +
        r.id +
        '" data-rg-gruppo="' +
        escP(String(r.gruppo || '').toUpperCase()) +
        '"><td style="font-weight:700">' +
        escP(r.gruppo === '*' ? 'tutti' : r.gruppo) +
        '</td><td style="text-align:left" title="' +
        escP(_REGOLE_GRUPPO_TIPI[r.tipo_regola] || '') +
        '"><b>' +
        escP(_REGOLE_GRUPPO_ETICHETTE[r.tipo_regola] || r.tipo_regola) +
        '</b><br><span style="font-size:var(--fs-md,.875rem)">' +
        escP(_rgFrase(r)) +
        '</span>' +
        _pianoRegolaLivelloChi(r) +
        '<details class="rg-tecnico"><summary>Valore tecnico</summary><code>' +
        escP(r.valore || '') +
        '</code></details></td><td><input type="checkbox"' +
        (r.attivo !== false ? ' checked' : '') +
        ' onchange="salvaRegolaGruppo(' +
        r.id +
        ',\'attivo\',this.checked)"></td><td style="white-space:nowrap"><button class="btn-act" onclick="pianoModificaRegolaGruppo(' +
        r.id +
        ')">Modifica</button> <button class="btn-del-tipo pericolo" onclick="eliminaRegolaGruppo(' +
        r.id +
        ')">Elimina</button></td></tr>';
    });
  if (!pianoRegoleGruppoCache.some((r) => _repartoDi(r) === _pianoReparto()))
    h +=
      '<tr><td colspan="5" style="text-align:left;color:var(--muted);padding:10px">Nessuna regola di gruppo per ' +
      escP(typeof repartoLabel === 'function' ? repartoLabel(_pianoReparto()) : _pianoReparto()) +
      ': si creano qui sotto, con i turni e le funzioni del settore.</td></tr>';
  h += '</tbody></table></div>';
  h +=
    '<details style="margin:10px 0;background:var(--paper2);border:1px solid var(--line);border-radius:3px;padding:8px 12px"><summary style="cursor:pointer;font-weight:700;font-size:var(--fs-md,.875rem)">Come si crea una regola di gruppo (esempi)</summary>' +
    '<ol style="font-size:var(--fs-md,.875rem);margin:8px 0 4px 18px;line-height:1.5">' +
    '<li>Scegli il <b>gruppo</b> di turni a cui la regola si riferisce (quello scritto nella scheda Turni, colonna Gruppo). "tutti" vale per ogni gruppo del settore.</li>' +
    '<li>Scegli il <b>tipo</b>: compaiono i campi giusti (funzione o livello, numero, tipo di turno, giorni con le caselle).</li>' +
    '<li>Compila i campi: sotto, <b>Regola</b> dice a parole cosa farà. Premi Aggiungi. Il programma controlla che gruppo, funzioni e sigle esistano in questo settore: se qualcosa non torna te lo dice. Per cambiarla dopo, <b>Modifica</b> nella tabella.</li>' +
    '<li>Esempi con i turni e le funzioni di <b>' +
    escP(typeof repartoLabel === 'function' ? repartoLabel(_pianoReparto()) : _pianoReparto()) +
    '</b>:<ul style="margin:4px 0 0 16px">' +
    _rgEsempiSettore()
      .map(
        (e) =>
          '<li><b>' +
          escP(_REGOLE_GRUPPO_ETICHETTE[e.tipo_regola] || e.tipo_regola) +
          '</b>: ' +
          escP(_rgFrase(e)) +
          ' <code style="color:var(--muted)">' +
          escP(e.valore) +
          '</code></li>',
      )
      .join('') +
    '</ul></li>' +
    '<li><b>Livelli di Formazione</b>: il livello di ognuno è quello di Formazione (L2 = tutte le competenze fino a L2 certificate). Chi deve fare un turno anche senza il livello lo trova in Preferenze collaboratori, <b>Turni consentiti</b>. Quando qualcuno sale di livello, i turni si aprono da soli; sotto la regola si vede quante persone la soddisfano.</li>' +
    '<li>Le regole valgono per il <b>settore aperto</b>: ogni settore ha le sue, con le sue sigle e le sue funzioni. Agiscono in Controlla le regole, nella bozza, nei cambi turno e nella scrittura a mano (avviso).</li>' +
    '</ol></details>' +
    '<div id="rg-modulo" style="margin-top:10px;padding:10px 12px;border:1px solid var(--line);border-radius:3px;background:var(--paper2)">' +
    '<div class="add-tipo-row" onchange="rgAggiornaAnteprima()" oninput="rgAggiornaAnteprima()"><div class="field"><label>Area</label><select id="rg-gruppo" style="padding:8px" onchange="rgGruppoCambiato()">' +
    gruppi.map((g) => '<option>' + escP(g) + '</option>').join('') +
    '<option value="*">tutti</option>' +
    '</select></div><div class="field"><label>Regola</label><select id="rg-tipo" style="padding:8px" onchange="rgTipoCambiato()">' +
    Object.keys(_REGOLE_GRUPPO_TIPI)
      .map((t) => '<option value="' + t + '">' + escP(_REGOLE_GRUPPO_ETICHETTE[t] || t) + '</option>')
      .join('') +
    '</select></div><div id="rg-campi" style="display:contents">' +
    _rgCampiHtml('richiede_funzione') +
    '</div></div>' +
    '<p id="rg-aiuto" style="font-size:var(--fs-sm,.8125rem);color:var(--muted);margin:6px 0 2px">' +
    escP(_rgAiuto('richiede_funzione')) +
    '</p><p style="font-size:var(--fs-md,.875rem);margin:4px 0 8px"><b>Regola:</b> <span id="rg-anteprima" style="color:var(--ink)"></span></p>' +
    '<button class="btn-add-tipo" id="rg-salva" onclick="aggiungiRegolaGruppo()">+ Aggiungi regola</button> ' +
    '<button class="btn-act" id="rg-annulla-mod" hidden onclick="pianoAnnullaModificaRegola()">Annulla modifica</button>' +
    '</div>';
  h += '</div></div>';
  return h;
}
// REGOLE DI LIVELLO: quante persone del settore le soddisfano oggi (livello da
// Formazione), cosi si vede subito se una regola e troppo stretta
function _pianoRegolaLivelloChi(r) {
  const tipo = String(r.tipo_regola || '').toLowerCase();
  if (tipo !== 'livello_turni' && tipo !== 'minimo_livello_giorno') return '';
  const parti = String(r.valore || '').split(':');
  const [mi, ma] = String((tipo === 'livello_turni' ? parti[1] : parti[0]) || '').split('-');
  const min = _pianoLivelloDaTesto(mi);
  const max = tipo === 'livello_turni' ? _pianoLivelloDaTesto(ma) : 0;
  const persone = collaboratoriCache.filter((c) => c.attivo !== false && _pianoAppartieneAlReparto(c));
  if (!persone.some((c) => _pianoLivelloNelSettore(c) != null))
    return '<div style="font-size:var(--fs-xs,.75rem);color:var(--c-rosso,#c0392b)">Il settore non ha livelli in Formazione: la regola non si applica</div>';
  const ok = persone.filter((c) => {
    const lv = _pianoLivelloNelSettore(c) || 0;
    return lv >= min && (!max || lv <= max);
  });
  const eccezioni =
    tipo === 'livello_turni'
      ? persone.filter(
          (c) =>
            !ok.includes(c) &&
            PianoRegole.turniConsentitiVoci(c).some((v) => parti[0].toUpperCase().split(',').includes(v.sigla)),
        ).length
      : 0;
  const nMin = tipo === 'minimo_livello_giorno' ? parseInt(parti[1]) || 1 : 1;
  const poche = ok.length < nMin;
  return (
    '<div style="font-size:var(--fs-xs,.75rem);color:' +
    (poche ? 'var(--c-rosso,#c0392b)' : 'var(--muted)') +
    '" title="' +
    escP(ok.map((c) => c.nome).join(', ')) +
    '">' +
    ok.length +
    ' persone con ' +
    (max ? 'livello L' + min + '-L' + max : 'livello L' + min + ' o più') +
    (eccezioni ? ' + ' + eccezioni + ' eccezioni' : '') +
    (poche ? ' · troppo poche' : '') +
    '</div>'
  );
}
// Il valore di una regola di gruppo deve avere il formato del suo tipo e
// parlare di gruppi, funzioni e turni che nel settore esistono davvero.
function _pianoValidaRegolaGruppo(gruppo, tipo, valore, settore) {
  const ctx = _pianoContestoSettore(settore);
  const gr = String(gruppo || '').toUpperCase();
  const v = String(valore || '')
    .trim()
    .toUpperCase();
  if (gr !== '*' && !ctx.gruppi.has(gr))
    return 'Il gruppo ' + gr + ' non esiste fra i turni di ' + ctx.label + ' (scheda Turni, colonna Gruppo)';
  const funzioniNote = new Set(_pianoFunzioniDi(String(settore || '').toLowerCase()).concat([...ctx.funzioni]));
  const fzOk = (f) => funzioniNote.has(f);
  const t = String(tipo || '').toLowerCase();
  if (t === 'richiede_funzione') {
    const ignote = v
      .split(',')
      .map((x) => x.trim())
      .filter((x) => x && !fzOk(x));
    if (!v) return 'Scrivi una o più funzioni separate da virgola (es. SUP oppure BO,SUP)';
    if (ignote.length)
      return (
        'Funzioni sconosciute in ' +
        ctx.label +
        ': ' +
        ignote.join(', ') +
        ' (Piano › Impostazioni › Funzioni del settore)'
      );
    return null;
  }
  if (t === 'blocca_tipo_turno') {
    const ignoti = v
      .split(',')
      .map((x) => x.trim())
      .filter((x) => x && x !== 'DIURNO' && x !== 'NOTTURNO');
    if (!v || ignoti.length)
      return 'Il tipo di turno può essere solo DIURNO o NOTTURNO (anche entrambi: DIURNO,NOTTURNO)';
    return null;
  }
  if (t === 'richiede_campo') {
    if (!/^[A-Z_][A-Z0-9_]*\s*(>|>=|<|<=|=|!=)\s*[A-Z0-9_.]+$/.test(v))
      return 'Scrivi campo, confronto e valore, per esempio ACCOGLIENZA>0 oppure LINGUE=EN';
    return null;
  }
  if (
    t === 'limite_funzione_giorno' ||
    t === 'limite_funzione_mese' ||
    t === 'minimo_funzione_mese' ||
    t === 'turni_persona_area_mese'
  ) {
    const m = v.match(/^([A-Z0-9_]+):(\d+)$/);
    if (!m) return 'Formato atteso FUNZIONE:NUMERO, per esempio SUP:1';
    if (!fzOk(m[1])) return 'Funzione sconosciuta in ' + ctx.label + ': ' + m[1];
    return null;
  }
  const sigleIgnote = (lista) =>
    lista.filter((m) => {
      const mm = m.toUpperCase();
      if (mm.endsWith('*')) return ![...ctx.codici].some((c) => c.startsWith(mm.slice(0, -1)));
      return !ctx.codici.has(mm);
    });
  if (t === 'turni_solo_funzioni') {
    const parti = v.split(':');
    if (parti.length !== 2) return 'Formato atteso TURNI:FUNZIONI, per esempio L1,9:BO,SUP';
    const turni = parti[0]
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);
    const funzioni = parti[1]
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);
    if (!turni.length || !funzioni.length) return 'Servono almeno un turno e una funzione (es. L1,9:BO,SUP)';
    const ign = sigleIgnote(turni);
    if (ign.length) return 'Sigle di turno che in ' + ctx.label + ' non esistono: ' + ign.join(', ');
    const fzIgn = funzioni.filter((f) => !fzOk(f));
    if (fzIgn.length) return 'Funzioni sconosciute in ' + ctx.label + ': ' + fzIgn.join(', ');
    return null;
  }
  // livelli: la scala e quella delle competenze del settore in Formazione
  const maxLv = typeof _lvMaxReparto === 'function' ? _lvMaxReparto(settore) : 9;
  const lvOk = (x) => {
    const n = _pianoLivelloDaTesto(x);
    return n >= 1 && n <= maxLv;
  };
  if (t === 'livello_turni') {
    const parti = v.split(':');
    if (parti.length !== 2) return 'Formato atteso TURNI:LIVELLO, per esempio 10,10C,9:L2 (oppure 1,21:L1-L2)';
    const turni = parti[0]
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);
    if (!turni.length) return 'Scrivi almeno un turno (es. 10,10C:L2)';
    const ign = sigleIgnote(turni);
    if (ign.length) return 'Sigle di turno che in ' + ctx.label + ' non esistono: ' + ign.join(', ');
    const [mi, ma] = parti[1].split('-');
    if (!lvOk(mi) || (ma != null && (!lvOk(ma) || _pianoLivelloDaTesto(ma) < _pianoLivelloDaTesto(mi))))
      return 'Livello non valido: in ' + ctx.label + ' la scala va da L1 a L' + maxLv + ' (Formazione, competenze)';
    return null;
  }
  if (t === 'minimo_livello_giorno') {
    const m = v.match(/^(L?\d+):(\d+)(?::(DIURNO|NOTTURNO)?)?(?::([0-6](,[0-6])*))?$/);
    if (!m)
      return 'Formato atteso LIVELLO:NUMERO[:DIURNO|NOTTURNO[:giorni]], per esempio L3:2:NOTTURNO:4,5 (0=lunedì ... 6=domenica)';
    if (!lvOk(m[1])) return 'Livello non valido: in ' + ctx.label + ' la scala va da L1 a L' + maxLv;
    return null;
  }
  if (t === 'funzione_turni_giorni') {
    const parti = v.split(':');
    if (parti.length < 2 || parti.length > 3)
      return 'Formato atteso FUNZIONE:TURNI[:giorni], per esempio SUP:Z*,L1,9:0,1,2,3';
    if (!fzOk(parti[0].trim())) return 'Funzione sconosciuta in ' + ctx.label + ': ' + parti[0];
    const modelli = parti[1]
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);
    if (!modelli.length) return 'Scrivi almeno una sigla o un modello (es. Z* per tutte le sigle che iniziano con Z)';
    const ign = sigleIgnote(modelli);
    if (ign.length) return 'Sigle o modelli senza riscontro fra i turni di ' + ctx.label + ': ' + ign.join(', ');
    if (parti[2] != null && parti[2].trim() !== '') {
      const gg = parti[2].split(',').map((x) => x.trim());
      if (gg.some((x) => !/^[0-6]$/.test(x)))
        return 'I giorni vanno scritti come numeri da 0 (lunedì) a 6 (domenica), separati da virgola';
    }
    return null;
  }
  if (t === 'massimo_weekend_liberi') {
    const parti = String(v || '')
      .split(';')
      .filter(Boolean);
    if (!parti.length || parti.some((x) => !/^\d+(-\d+)?:\d+$/.test(x)))
      return 'Scrivi le soglie come in vacanza:massimo separate da ;, per esempio 0-2:3;3:3;4:2;5-99:1';
    return null;
  }
  if (t === 'minimo_competenza_giorno' || t === 'massimo_competenza_giorno') {
    const p = v.split('|');
    const comp = (p[0] || '').toLowerCase();
    const comps = (getCompetenzeConfigAll()[String(settore || '').toLowerCase()] || []).map((k) =>
      String(k.key).toLowerCase(),
    );
    const scelte = comp.split('+').filter(Boolean);
    if (!scelte.length || scelte.some((x) => !comps.includes(x)))
      return 'Scegli una o più competenze di Formazione del settore (Formazione, Configurazione, Competenze)';
    if (t === 'massimo_competenza_giorno' ? !(parseInt(p[1]) >= 0) : !(parseInt(p[1]) >= 1))
      return t === 'massimo_competenza_giorno' ? 'Il numero massimo va da 0 in su' : 'Il numero minimo va da 1 in su';
    if (p[2] && !/^(DIURNO|NOTTURNO)$/.test(p[2])) return 'Tipo di turno: diurni, notturni o tutti';
    if (p[3] && !/^[0-6](,[0-6])*$/.test(p[3])) return 'Giorni da 0 (lunedì) a 6 (domenica)';
    if (p[4] && !_pianoFasciaDaTesto(p[4])) return 'Fascia oraria da scrivere come 22:00-02:00 oppure 22-02';
    if (p[5]) {
      const sigle = new Set(_pianoTurniReparto().map((x) => String(x.codice).toUpperCase()));
      const ignote = String(p[5])
        .split(',')
        .map((x) => x.trim())
        .filter((x) => x && !sigle.has(x.replace(/\*$/, '')) && !x.endsWith('*'));
      if (ignote.length) return 'Turni sconosciuti in questo settore: ' + ignote.join(', ');
    }
    return null;
  }
  if (t === 'equilibrio_livelli') {
    const p = v.split('|');
    const parti = (p[0] || '').split(',').filter(Boolean);
    if (!parti.length) return 'Scrivi almeno una fascia oraria, per esempio 14-18, 18-22, 22-02, 02-05';
    const sbagliate = parti.filter((x) => !_pianoFasciaDaTesto(x));
    if (sbagliate.length) return 'Fasce non valide: ' + sbagliate.join(', ') + ' (es. 22:00-02:00 oppure 22-02)';
    const maxLvE = _rgMaxLivello();
    if (!maxLvE) return 'Questo settore non ha livelli in Formazione: prima crea la scala dei livelli';
    if (p[1] && !(_pianoLivelloDaTesto(p[1]) >= 1 && _pianoLivelloDaTesto(p[1]) <= maxLvE))
      return 'Livello forte da L1 a L' + maxLvE;
    if (!(parseInt(p[2]) > 0) && !(parseFloat(p[3]) > 0))
      return 'Imposta i forti minimo per fascia oppure lo scarto massimo (o tutti e due)';
    if (parseInt(p[2]) > 0 && !p[1]) return 'Scegli da quale livello uno conta come forte';
    if (p[4] && !/^[0-6](,[0-6])*$/.test(p[4])) return 'Giorni da 0 (lunedì) a 6 (domenica)';
    return null;
  }
  if (t === 'turni_solo_collaboratori') {
    const i = v.indexOf(':');
    if (i < 0) return 'Scegli i turni e almeno un collaboratore';
    const turni = v
      .substring(0, i)
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);
    if (!turni.length) return 'Scegli almeno un turno';
    const ign = sigleIgnote(turni);
    if (ign.length) return 'Sigle di turno che in ' + ctx.label + ' non esistono: ' + ign.join(', ');
    // con un gruppo scelto i turni devono essere di quel gruppo (per turni di gruppi
    // diversi si sceglie "tutti")
    if (gr !== '*') {
      const delGruppo = pianoTurniCache
        .filter(
          (x) =>
            x.attivo !== false &&
            _repartoDi(x) === String(settore || '').toLowerCase() &&
            String(x.gruppo || '').toUpperCase() === gr,
        )
        .map((x) => String(x.codice).toUpperCase());
      const fuori = turni.filter((m) =>
        m.endsWith('*') ? !delGruppo.some((c) => c.startsWith(m.slice(0, -1))) : !delGruppo.includes(m),
      );
      if (fuori.length)
        return (
          'I turni ' +
          fuori.join(', ') +
          ' non sono del gruppo ' +
          gr +
          ': scegli i turni di ' +
          gr +
          ' oppure il gruppo "tutti"'
        );
    }
    const nomi = v
      .substring(i + 1)
      .split(';')
      .map((x) => x.trim())
      .filter(Boolean);
    if (!nomi.length) return 'Scegli almeno un collaboratore';
    const ignoti = nomi.filter(
      (n) =>
        !collaboratoriCache.some(
          (c) => c.attivo !== false && c.nome.toLowerCase() === n.toLowerCase() && _pianoAppartieneAlReparto(c),
        ),
    );
    if (ignoti.length) return 'Collaboratori che non risultano attivi in ' + ctx.label + ': ' + ignoti.join(', ');
    return null;
  }
  if (t === 'coordinatori') {
    const p = v.split('|');
    if (p.length !== 3) return 'Scegli i turni di apertura o di chiusura e almeno un coordinatore';
    const turni = (p[0] + ',' + p[1])
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);
    if (!turni.length) return 'Scegli almeno un turno di apertura o di chiusura';
    const ign = sigleIgnote(turni);
    if (ign.length) return 'Sigle di turno che in ' + ctx.label + ' non esistono: ' + ign.join(', ');
    const nomi = p[2]
      .split(';')
      .map((x) => x.trim())
      .filter(Boolean);
    if (!nomi.length) return 'Scegli almeno un coordinatore';
    const ignoti = nomi.filter(
      (n) =>
        !collaboratoriCache.some(
          (c) => c.attivo !== false && c.nome.toLowerCase() === n.toLowerCase() && _pianoAppartieneAlReparto(c),
        ),
    );
    if (ignoti.length) return 'Collaboratori che non risultano attivi in ' + ctx.label + ': ' + ignoti.join(', ');
    return null;
  }
  if (t === 'minimo_funzione_giorno') {
    const m = v.match(/^([A-Z0-9_]+):(\d+)(?::(DIURNO|NOTTURNO)?)?(?::([0-6](,[0-6])*))?$/);
    if (!m)
      return 'Formato atteso FUNZIONE:NUMERO[:DIURNO|NOTTURNO[:giorni]], per esempio SUP:1:NOTTURNO:4,5 (0=lunedì ... 6=domenica)';
    if (!fzOk(m[1])) return 'Funzione sconosciuta in ' + ctx.label + ': ' + m[1];
    return null;
  }
  return 'Tipo di regola sconosciuto';
}
async function salvaRegolaGruppo(id, campo, valore) {
  if (!isAdmin()) return;
  const rV = pianoRegoleGruppoCache.find((x) => x.id === id);
  if (campo === 'valore' && rV) {
    const errore = _pianoValidaRegolaGruppo(rV.gruppo, rV.tipo_regola, valore, rV.reparto_dip || _pianoReparto());
    if (errore) {
      toastErrore(errore + '. Il valore precedente (' + String(rV.valore) + ') resta in vigore.', 9000);
      renderPiano();
      return;
    }
  }
  try {
    const patch = {};
    patch[campo] = campo === 'attivo' ? !!valore : String(valore).trim().toUpperCase();
    await secPatch('piano_regole_gruppo', 'id=eq.' + id, patch);
    const r = pianoRegoleGruppoCache.find((x) => x.id === id);
    if (r) r[campo] = patch[campo];
    logAzione('Regola gruppo modificata', (r ? r.gruppo + ' ' + r.tipo_regola : id) + ' ' + campo);
    toast('Regola aggiornata');
  } catch (e) {
    toast('Errore salvataggio regola');
  }
}
async function aggiungiRegolaGruppo() {
  if (!isAdmin()) return;
  const tipo = (document.getElementById('rg-tipo') || {}).value;
  // i coordinatori valgono per il settore intero
  // i coordinatori valgono per il settore intero; i turni riservati tengono il gruppo scelto
  // (prima diventava "tutti" anche scegliendo ACCOGLIENZA, segnalazione del titolare)
  const gruppo = tipo === 'coordinatori' ? '*' : (document.getElementById('rg-gruppo') || {}).value;
  const valore = _rgComponi(tipo, _rgLeggiCampi()).trim().toUpperCase();
  if (
    tipo === 'coordinatori' &&
    pianoRegoleGruppoCache.some(
      (r) =>
        String(r.tipo_regola).toLowerCase() === 'coordinatori' &&
        _repartoDi(r) === _pianoReparto() &&
        r.id !== window._rgModifica,
    )
  ) {
    toastErrore('Il settore ha già una regola Coordinatori: usa Modifica per cambiarla');
    return;
  }
  if (!gruppo || !tipo || !valore) {
    toast('Compila i campi della regola');
    return;
  }
  const errore = _pianoValidaRegolaGruppo(gruppo, tipo, valore, _pianoReparto());
  if (errore) {
    toastErrore(errore, 9000);
    return;
  }
  // MODIFICA di una regola esistente (pulsante Modifica nella tabella)
  const idMod = window._rgModifica;
  if (idMod) {
    try {
      await secPatch('piano_regole_gruppo', 'id=eq.' + idMod, { gruppo: gruppo, tipo_regola: tipo, valore: valore });
      const r = pianoRegoleGruppoCache.find((x) => x.id === idMod);
      if (r) Object.assign(r, { gruppo: gruppo, tipo_regola: tipo, valore: valore });
      logAzione('Regola gruppo modificata', gruppo + ' ' + tipo + ' ' + valore);
      toast('Regola aggiornata');
      window._rgModifica = null;
      renderPiano();
    } catch (e) {
      toastErrore('Regola non salvata: ' + ((e && e.message) || e));
    }
    return;
  }
  try {
    const r = await secPost('piano_regole_gruppo', {
      gruppo: gruppo,
      tipo_regola: tipo,
      valore: valore,
      attivo: true,
      reparto_dip: _pianoReparto(),
    });
    if (r && r[0]) pianoRegoleGruppoCache.push(r[0]);
    logAzione('Regola gruppo aggiunta', gruppo + ' ' + tipo + ' ' + valore);
    toast('Regola aggiunta');
    renderPiano();
  } catch (e) {
    toast('Errore aggiunta regola');
  }
}
async function eliminaRegolaGruppo(id) {
  if (!isAdmin()) return;
  const r = pianoRegoleGruppoCache.find((x) => x.id === id);
  if (!r || !(await chiediConferma('Eliminare la regola ' + r.gruppo + ' ' + r.tipo_regola + ' = ' + r.valore + '?')))
    return;
  try {
    await secDel('piano_regole_gruppo', 'id=eq.' + id);
    pianoRegoleGruppoCache = pianoRegoleGruppoCache.filter((x) => x.id !== id);
    logAzione('Regola gruppo eliminata', r.gruppo + ' ' + r.tipo_regola);
    toast('Regola eliminata');
    renderPiano();
  } catch (e) {
    toast('Errore eliminazione regola');
  }
}

// ===== CARD CONGEDI NON PAGATI =====
function _renderPianoCongediNpCard() {
  // chi vede la scheda Congedi vede l elenco; registra ed elimina solo chi gestisce il piano
  // registrare ed eliminare i congedi non pagati: Storico HR, modificare (v348)
  const puoModCnp = typeof puoModificareStoricoHr === 'function' && puoModificareStoricoHr();
  const rep = _pianoReparto();
  const lista = _pianoCongediNp
    .filter((c) => _repartoDi(c) === rep)
    .slice()
    .sort((a, b) => String(b.dal).localeCompare(String(a.dal)));
  const sogliaGg = parseInt(_pianoRegolaVal('congedo_np_giorni_vacanze'));
  const sogliaMesi = parseInt(_pianoRegolaVal('congedo_np_mesi_anzianita'));
  const sg = isNaN(sogliaGg) ? 10 : sogliaGg;
  const sm = isNaN(sogliaMesi) ? 6 : sogliaMesi;
  const nomi = collaboratoriCache
    .filter((c) => c.attivo !== false && _pianoAppartieneAlReparto(c))
    .map((c) => c.nome)
    .sort();
  const fmt = (d) => String(d).substring(0, 10).split('-').reverse().join('.');
  let h =
    '<div class="main-card" style="margin-top:16px"><div class="card-header" style="display:flex;justify-content:space-between;align-items:center;gap:10px">Congedi non pagati · ' +
    escP(repartoLabel(rep)) +
    (lista.length
      ? '<button class="btn-export" style="font-size:var(--fs-sm,.8125rem);padding:4px 12px" onclick="esportaTabellaExcel(\'piano-congedi-table\',\'congedi_' +
        rep +
        '\')">Excel</button>'
      : '') +
    '</div><div style="padding:10px 14px">' +
    '<p style="font-size:var(--fs-sm,.8125rem);color:var(--muted);margin-bottom:8px">Regolamento aziendale 5.14: domanda scritta, concessione della Direzione. Nel piano i giorni diventano <b>CNP</b> (zero ore, non contano fra le ore dovute). ' +
    (sg
      ? 'Oltre <b>' + sg + ' giorni</b> il diritto vacanze dell’anno si riduce in proporzione; '
      : '<b>Ogni giorno</b> di congedo riduce in proporzione il diritto vacanze dell’anno; ') +
    (sm
      ? 'oltre <b>' + sm + ' mesi</b> l’anzianità di servizio si sposta in avanti di tutta la durata'
      : '<b>ogni giorno</b> di congedo sposta in avanti l’anzianità di servizio') +
    ' (giubilei e giorni di vacanza in più). Le due soglie si cambiano nella scheda Regole. Il congedo si registra anche dalla scheda del collaboratore.</p>';
  if (!puoModCnp)
    h +=
      '<p style="font-size:var(--fs-sm,.8125rem);color:var(--muted);margin:0 0 10px">Registrare o eliminare un congedo: serve il permesso Storico HR (modificare).</p>';
  if (puoModCnp)
    h +=
      '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:end;margin-bottom:10px">' +
      '<div class="field" style="margin:0"><label>Collaboratore</label><select id="cnp-nome" style="padding:6px"><option value="">Scegli…</option>' +
      nomi.map((n) => '<option value="' + escP(n) + '">' + escP(n) + '</option>').join('') +
      '</select></div>' +
      '<div class="field" style="margin:0"><label>Dal</label><input type="date" id="cnp-dal" style="padding:6px"></div>' +
      '<div class="field" style="margin:0"><label>Al</label><input type="date" id="cnp-al" style="padding:6px"></div>' +
      '<div class="field" style="margin:0;min-width:180px"><label>Motivo</label><input type="text" id="cnp-motivo" placeholder="es. viaggio, famiglia, studio" style="padding:6px"></div>' +
      '<div class="field" style="margin:0"><label>Autorizzato da</label><input type="text" id="cnp-aut" placeholder="Direzione" style="padding:6px"></div>' +
      '<button class="btn-add-tipo" onclick="aggiungiCongedoNp()">Registra congedo</button></div>';
  if (!lista.length)
    h +=
      '<p style="font-size:var(--fs-md,.875rem);color:var(--muted)">Nessun congedo registrato in questo settore.</p>';
  else {
    // riepilogo per persona: giorni di congedo per anno
    const tot = {};
    lista.forEach((c) => {
      const k = c.collaboratore + '|' + String(c.dal).substring(0, 4);
      tot[k] = (tot[k] || 0) + _pianoGiorniCongedo(c);
    });
    h +=
      '<p style="font-size:var(--fs-md,.875rem);margin:6px 0">' +
      Object.keys(tot)
        .sort()
        .map((k) => '<b>' + escP(k.split('|')[0]) + '</b> ' + k.split('|')[1] + ': ' + tot[k] + ' giorni')
        .join(' &middot; ') +
      '</p><input type="search" class="campo-cerca" placeholder="Cerca collaboratore o motivo..." oninput="pianoTabellaFiltra(this.value,\'piano-congedi-table\')" style="min-width:260px;margin-bottom:8px">';
    h +=
      '<div style="overflow-x:auto"><table id="piano-congedi-table" class="piano-table" style="min-width:700px;font-size:var(--fs-md,.875rem)"><thead><tr><th style="text-align:left">Collaboratore</th><th>Dal</th><th>Al</th><th>Giorni</th><th style="text-align:left">Motivo</th><th style="text-align:left">Autorizzato da</th><th style="text-align:left">Effetti</th><th></th></tr></thead><tbody>';
    lista.forEach((c) => {
      const gg = _pianoGiorniCongedo(c);
      const eff = [];
      if (gg > sg) {
        // per ogni anno toccato: giorni di vacanza tolti (proporzione sui 365)
        const anni = [...new Set([String(c.dal).substring(0, 4), String(c.al).substring(0, 4)])];
        anni.forEach((a) => {
          const info = _pianoCollabInfo(c.collaboratore) || {};
          const effA = _pianoCongedoNpEffetti(c.collaboratore, parseInt(a));
          const base =
            info.data_assunzione && typeof PianoRegole !== 'undefined'
              ? PianoRegole.giorniVacanzaSpettanti(
                  String(info.data_assunzione).substring(0, 10),
                  parseInt(a),
                  Object.assign({}, _pianoVacCfg(), {
                    fineRapporto: _pianoFineRapporto(info),
                    nascita: info.data_nascita,
                  }),
                )
              : null;
          const ridotte =
            info.data_assunzione && typeof PianoRegole !== 'undefined'
              ? PianoRegole.giorniVacanzaSpettanti(
                  String(info.data_assunzione).substring(0, 10),
                  parseInt(a),
                  Object.assign({}, _pianoVacCfg(), {
                    fineRapporto: _pianoFineRapporto(info),
                    nascita: info.data_nascita,
                    giorniCongedo: effA.giorniVacanze,
                    giorniAnzianita: effA.giorniAnzianita,
                  }),
                )
              : null;
          eff.push(
            base && ridotte
              ? 'vacanze ' + a + ': ' + base.giorni + ' -> ' + ridotte.giorni
              : 'vacanze ' + a + ' ridotte in proporzione',
          );
        });
      }
      if (gg > sm * 30.44) eff.push('anzianità spostata di ' + gg + ' giorni');
      if (!eff.length) eff.push('solo piano (CNP)');
      h +=
        '<tr data-nome="' +
        escP(String(c.collaboratore).toLowerCase() + ' ' + (c.motivo || '').toLowerCase()) +
        '"><td style="text-align:left;font-weight:600">' +
        escP(c.collaboratore) +
        '</td><td>' +
        fmt(c.dal) +
        '</td><td>' +
        fmt(c.al) +
        '</td><td>' +
        gg +
        '</td><td style="text-align:left">' +
        escP(c.motivo || '') +
        '</td><td style="text-align:left">' +
        escP(c.autorizzato_da || '') +
        '</td><td style="text-align:left;font-size:var(--fs-sm,.8125rem);color:var(--muted)">' +
        escP(eff.join(', ')) +
        '</td><td>' +
        (puoModCnp
          ? '<button class="btn-del-tipo pericolo" onclick="eliminaCongedoNp(' + c.id + ')">Elimina</button>'
          : '') +
        '</td></tr>';
    });
    h += '</tbody></table></div>';
  }
  h += '</div></div>';
  return h;
}
async function aggiungiCongedoNp() {
  if (!puoModificareStoricoHr()) return;
  const ok = await registraCongedoNp({
    nome: (document.getElementById('cnp-nome') || {}).value,
    dal: (document.getElementById('cnp-dal') || {}).value,
    al: (document.getElementById('cnp-al') || {}).value,
    motivo: ((document.getElementById('cnp-motivo') || {}).value || '').trim(),
    aut: ((document.getElementById('cnp-aut') || {}).value || '').trim(),
  });
  if (ok) renderPiano();
}
// dalla scheda del collaboratore: finestra con dal, al, motivo, autorizzato da
async function apriCongedoNpScheda(nome) {
  if (!puoModificareStoricoHr()) {
    toast('Serve il permesso Storico HR (modificare)');
    return;
  }
  const r = await chiediModulo(
    'Congedo non pagato di ' +
      nome +
      ': nel piano i giorni diventano CNP (zero ore) e non contano per l’anzianità (giubilei e giorni di vacanza in più).',
    [
      {
        titolo: 'Periodo',
        campi: [
          { id: 'dal', tipo: 'testo', etichetta: 'dal', segnaposto: 'gg.mm.aaaa', larghezza: 110 },
          { id: 'al', tipo: 'testo', etichetta: 'al', segnaposto: 'gg.mm.aaaa', larghezza: 110 },
        ],
      },
      {
        titolo: 'Dettagli',
        campi: [
          { id: 'motivo', tipo: 'testo', etichetta: 'motivo', segnaposto: 'es. viaggio, famiglia', larghezza: 200 },
          { id: 'aut', tipo: 'testo', etichetta: 'autorizzato da', segnaposto: 'Direzione', larghezza: 140 },
        ],
      },
    ],
    { titolo: 'Registra congedo non pagato', ok: 'Registra' },
  );
  if (!r) return;
  const iso = (t) => {
    const m = String(t || '')
      .trim()
      .match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})$/);
    if (!m) return '';
    const a = m[3].length === 2 ? '20' + m[3] : m[3];
    return a + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
  };
  const ok = await registraCongedoNp({
    nome: nome,
    dal: iso(r.dal),
    al: iso(r.al),
    motivo: (r.motivo || '').trim(),
    aut: (r.aut || '').trim(),
  });
  if (ok && typeof apriSchedaCollaboratoreSicuro === 'function') apriSchedaCollaboratoreSicuro(nome);
}
// salvataggio unico del congedo (Piano e scheda): controlli, conferma, piano CNP, storico HR
async function registraCongedoNp(x) {
  if (!puoModificareStoricoHr()) {
    toast('Serve il permesso Storico HR (modificare)');
    return false;
  }
  const nome = x.nome;
  const dal = x.dal;
  const al = x.al;
  const motivo = x.motivo;
  const aut = x.aut;
  if (!nome) {
    toastErrore('Scegli il collaboratore');
    return false;
  }
  if (!dal || !al) {
    toastErrore('Scrivi la data di inizio e quella di fine');
    return false;
  }
  if (al < dal) {
    toastErrore('La data di inizio deve venire prima della fine');
    return false;
  }
  const gg = Math.round((new Date(al + 'T12:00:00') - new Date(dal + 'T12:00:00')) / 86400000) + 1;
  if (gg > 366) {
    toastErrore('Un congedo di più di un anno non è previsto dal regolamento');
    return false;
  }
  if (!motivo) {
    toastErrore('Scrivi il motivo: serve per la scheda e per HR');
    return false;
  }
  const sovrapposto = _pianoCongediDi(nome).find(
    (c) => !(String(c.al).substring(0, 10) < dal || String(c.dal).substring(0, 10) > al),
  );
  if (sovrapposto) {
    toastErrore(
      'Si sovrappone a un congedo già registrato (' +
        String(sovrapposto.dal).substring(0, 10) +
        ' / ' +
        String(sovrapposto.al).substring(0, 10) +
        ')',
    );
    return false;
  }
  const sogliaMesi = parseInt(_pianoRegolaVal('congedo_np_mesi_anzianita'));
  const sm = isNaN(sogliaMesi) ? 6 : sogliaMesi;
  const avviso =
    gg > sm * 30.44
      ? '\n\nL anzianità di servizio si sposta in avanti di ' + gg + ' giorni (giubilei e giorni di vacanza in più).'
      : '';
  if (
    !(await chiediConferma(
      'Registro il congedo non pagato di ' +
        nome +
        ' dal ' +
        dal.split('-').reverse().join('.') +
        ' al ' +
        al.split('-').reverse().join('.') +
        ' (' +
        gg +
        ' giorni)?\n\nNel piano i giorni diventano CNP e non contano fra le ore dovute.' +
        avviso,
    ))
  )
    return false;
  const info = (typeof collaboratoriCache !== 'undefined' ? collaboratoriCache : []).find((c) => c.nome === nome) || {};
  const rep = info.reparto_dip || _pianoReparto();
  try {
    const nuovo = await secPost('collab_congedi_np', {
      collaboratore: nome,
      reparto_dip: rep,
      dal: dal,
      al: al,
      motivo: motivo,
      autorizzato_da: aut || null,
      operatore: getOperatore(),
    });
    const rec = (nuovo && nuovo[0]) || { collaboratore: nome, reparto_dip: rep, dal: dal, al: al, motivo: motivo };
    _pianoCongediNp.push(rec);
    const celle = await _pianoSincronizzaCongedoNp(rec, false);
    logAzione('Congedo non pagato registrato', nome + ' ' + dal + ' / ' + al + ' (' + gg + ' giorni): ' + motivo);
    if (typeof _insertHrEvento === 'function')
      // (nome, tipo, descrizione, data): prima riceveva un oggetto e la riga
      // nello storico HR non veniva scritta
      await _insertHrEvento(
        nome,
        'congedo_np',
        'Congedo non pagato dal ' +
          dal.split('-').reverse().join('.') +
          ' al ' +
          al.split('-').reverse().join('.') +
          ' (' +
          gg +
          ' giorni): ' +
          motivo,
        dal,
      );
    toast('Congedo registrato · ' + celle + ' giorni segnati CNP nel piano');
    return true;
  } catch (e) {
    toastErrore('Errore nel salvataggio del congedo: ' + (e.message || ''));
    return false;
  }
}
async function eliminaCongedoNp(id) {
  if (!puoModificareStoricoHr()) return;
  const c = _pianoCongediNp.find((x) => x.id === id);
  if (!c) return;
  if (
    !(await chiediConferma(
      'Eliminare il congedo di ' +
        c.collaboratore +
        ' dal ' +
        String(c.dal).substring(0, 10) +
        ' al ' +
        String(c.al).substring(0, 10) +
        '?\n\nI giorni CNP nel piano vengono tolti.',
    ))
  )
    return;
  try {
    await secDel('collab_congedi_np', 'id=eq.' + id);
    _pianoCongediNp = _pianoCongediNp.filter((x) => x.id !== id);
    const tolte = await _pianoSincronizzaCongedoNp(c, true);
    logAzione(
      'Congedo non pagato eliminato',
      c.collaboratore + ' ' + String(c.dal).substring(0, 10) + ' / ' + String(c.al).substring(0, 10),
    );
    toast('Congedo eliminato · ' + tolte + ' giorni CNP tolti dal piano');
    renderPiano();
  } catch (e) {
    toastErrore('Errore: ' + (e.message || ''));
  }
}
function _renderPianoPreferenzeSez() {
  if (!puoVedereStoricoHr()) return '';
  const collabs = collaboratoriCache
    .filter((c) => c.attivo !== false && _pianoAppartieneAlReparto(c))
    .sort((a, b) => a.nome.localeCompare(b.nome));
  let h = '';
  const conPref = collabs.filter((c) => _prefRiassunto(c).length).length;
  h +=
    '<div class="pref-barra"><input type="text" id="pref-collab-cerca" class="piano-cerca campo-cerca" placeholder="Cerca collaboratore..." oninput="_filtraPrefCollab(this.value)"><label><input type="checkbox" id="pref-solo"' +
    (window._prefSoloCon ? ' checked' : '') +
    ' onchange="window._prefSoloCon=this.checked;_filtraPrefCollab()"> <span>Solo chi ha preferenze (<span id="pref-solo-n">' +
    conPref +
    '</span> su ' +
    collabs.length +
    ')</span></label></div>';
  // Preferisce e Accoglienza: solo nei settori dove servono (prima: solo le Slots per nome)
  const colPref = _pianoColonnePreferenze();
  const prefSigle = colPref.preferiti.join(', ');
  // chi vede lo Storico HR senza poterlo modificare (e senza gestire il piano) legge le
  // preferenze ma non le cambia: campi disattivati (prima li spuntava e il salvataggio
  // veniva rifiutato con la spunta che restava a schermo)
  const prefSolaLettura = !puoGestirePiano() && !puoModificareStoricoHr();
  if (prefSolaLettura)
    h +=
      '<p style="font-size:var(--fs-sm,.8125rem);color:var(--muted);margin-bottom:6px">Sola lettura: le preferenze le cambia chi gestisce il piano o chi può modificare lo Storico HR.</p>';
  h +=
    '<fieldset' +
    (prefSolaLettura ? ' disabled' : '') +
    ' style="border:0;padding:0;margin:0;min-width:0"><div style="overflow-x:auto"><table class="piano-table" id="pref-collab-table"><thead><tr><th style="text-align:left">Collaboratore</th><th>Funzione</th><th>%</th><th style="text-align:left">Preferenze</th><th></th></tr></thead><tbody>';
  // breve: la riga che si legge sempre sotto il nome; aiuto: la spiegazione intera al passaggio
  const campo = (titolo, breve, aiuto, corpo) =>
    '<div class="pref-campo"' +
    (aiuto ? ' title="' + aiuto + '"' : '') +
    '><b>' +
    titolo +
    '</b><small>' +
    breve +
    '</small><div>' +
    corpo +
    '</div></div>';
  const gruppo = (titolo, corpo) =>
    '<div class="pref-gruppo"><h4>' + titolo + '</h4><div class="pref-griglia">' + corpo + '</div></div>';
  const nota = (c, k) => (typeof pianoSceltaNota === 'function' ? pianoSceltaNota(c, k) : '');
  const spunta = (c, k, aria) =>
    '<label class="pref-si"><input type="checkbox"' +
    (c[k] ? ' checked' : '') +
    (aria ? ' aria-label="' + aria + '"' : '') +
    ' onchange="salvaPreferenzaCollab(' +
    c.id +
    ",'" +
    k +
    '\',this.checked)"> Sì</label>' +
    (k === 'prefers_l1' ? '' : nota(c, k));
  const testo = (c, k, val, ph) =>
    '<input type="text" value="' +
    escP(val) +
    '" placeholder="' +
    ph +
    '" onchange="salvaPreferenzaCollab(' +
    c.id +
    ",'" +
    k +
    '\',this.value)">';
  collabs.forEach((c) => {
    const aperta = (window._prefAperte || new Set()).has(c.id);
    // con «Fa solo questi turni» Solo diurni, Solo notturni e Turni bloccati non servono: si
    // vedono solo se sono gia compilati (per poterli togliere)
    const soli = PianoRegole.soloTurniDi(c);
    const inutile = (k) => soli.length > 0 && !c[k];
    h +=
      '<tr class="pref-riga" data-pref-id="' +
      c.id +
      '" data-pref-nome="' +
      escP(c.nome.toLowerCase()) +
      '"><td style="text-align:left;font-weight:600">' +
      escP(c.nome) +
      _pianoSpiaPreferenze(c) +
      '</td><td>' +
      escP(c.funzione || '-') +
      '</td><td>' +
      Math.round((parseFloat(c.percentuale) || 1) * 100) +
      '%</td><td class="pref-riassunto">' +
      _prefRiassuntoHtml(c) +
      '</td><td style="text-align:right"><button type="button" class="btn-secondario" aria-expanded="' +
      aperta +
      '" onclick="prefApri(' +
      c.id +
      ')">' +
      (prefSolaLettura ? (aperta ? 'Chiudi' : 'Vedi') : aperta ? 'Chiudi' : 'Modifica') +
      '</button></td></tr><tr class="pref-det" data-pref-det="' +
      c.id +
      '"' +
      (aperta ? '' : ' hidden') +
      '><td colspan="5">' +
      gruppo(
        'Quali turni fa',
        campo(
          'Fa solo questi turni',
          soli.length ? 'Riceve solo questi, oppure riposo' : 'Se ne scegli uno o più, riceve solo quelli',
          'Il programma gli dà solo questi turni, oppure riposo: gli altri, anche quelli creati in futuro, restano fuori da soli. Nessuna scelta = tutti i turni',
          '<span class="pref-consentiti">' +
            (soli.length ? '<b>' + escP(soli.join(', ')) + '</b>' : '<span style="color:var(--muted)">tutti</span>') +
            '</span> <button type="button" class="btn-act" aria-label="Scegli i soli turni che fa" onclick="pianoSoloTurniModifica(' +
            c.id +
            ')">Scegli</button>',
        ) +
          (inutile('solo_diurni')
            ? ''
            : campo('Solo diurni', 'Mai turni di sera o di notte', '', spunta(c, 'solo_diurni'))) +
          (inutile('solo_notti') ? '' : campo('Solo notturni', 'Mai turni di giorno', '', spunta(c, 'solo_notti'))) +
          (inutile('turni_bloccati')
            ? ''
            : campo(
                'Turni bloccati',
                'Non li riceve mai; fa tutti gli altri',
                'Turni che non fa mai, separati da virgola',
                testo(c, 'turni_bloccati', c.turni_bloccati || '', 'es. S8,S7C'),
              )) +
          campo(
            'Turni vietati in certi giorni',
            'Es. S1,S3@lun-ven: niente S1 e S3 dal lunedì al venerdì',
            'Turni vietati solo in certi giorni (es. niente pomeridiani dal lunedì al venerdì a chi studia di giorno): sigle, @ e giorni; più gruppi separati da ;',
            testo(c, 'turni_vietati_giorni', _pianoVietatiTesto(c.turni_vietati_giorni), 'es. S1,S3@lun-ven'),
          ) +
          campo(
            'Turni consentiti in più',
            'Si aggiungono ai suoi: non tolgono gli altri',
            'Turni scelti per la persona: valgono più delle regole generiche di funzione e di gruppo (turni riservati a certe funzioni, turni per funzione e giorno, turni per funzione) e delle regole Turni per livello; mai più delle competenze di Formazione',
            '<span class="pref-consentiti">' +
              (escP(_pianoTurniConsentitiTesto(c)) || '<span style="color:var(--muted)">nessuno</span>') +
              '</span> <button type="button" class="btn-act" title="Turni scelti per la persona: sempre oppure solo se serve, con o senza la formazione dell’area" onclick="pianoTurniConsentitiModifica(' +
              c.id +
              ')">Modifica</button>',
          ) +
          (colPref.preferiti.length
            ? campo(
                'Preferisce ' + escP(prefSigle),
                'Lo riceve per primo, ma fa anche gli altri',
                'La bozza dà per primi a queste persone i turni ' +
                  escP(prefSigle) +
                  ' (si cambiano in Regole: Turno preferito)',
                spunta(c, 'prefers_l1', 'Preferisce ' + escP(prefSigle)),
              )
            : '') +
          campo(
            'Turni solo a mano',
            'Il programma non gli dà turni: li scrivi tu',
            'Non sta nella rotazione (es. ufficio): bozza, Migliora, coperture e cambi non le propongono mai turni e la bozza non riempie i giorni vuoti. Turni scritti a mano; le ore contano come sempre',
            spunta(c, 'turni_solo_a_mano'),
          ),
      ) +
      gruppo(
        'Quando lavora',
        campo(
          'Giorni di lavoro',
          'Nessuna spunta = tutti i giorni',
          'Giorni in cui lavora: negli altri non viene mai proposto (bozza, Migliora, generazione automatica, cerca cambio, copertura malattia, formazioni). Nessuna spunta = tutti i giorni',
          _pianoGiorniLavoroChips(c) +
            _pianoGiorniSettSelect(c) +
            nota(c, 'giorni_lavoro') +
            nota(c, 'giorni_settimana'),
        ) +
          campo(
            'Giorni garantiti',
            'In questi giorni ha la precedenza',
            'In questi giorni la persona ha la precedenza (es. un jolly sempre il venerdì, il sabato e la domenica); Controlla le regole segnala un giorno garantito senza turno',
            testo(c, 'giorni_garantiti', _pianoGiorniTesto(c.giorni_garantiti), 'es. ven,sab,dom'),
          ),
      ) +
      gruppo(
        'Aree e settori',
        campo(
          'Aree abilitate',
          'Solo lettura: si cambiano in Formazione',
          'Derivate dalle competenze certificate in Formazione',
          '<span style="color:var(--muted)">' + escP((_pianoSettoriEffettivi(c) || []).join(', ') || '-') + '</span>',
        ) +
          campo(
            'Affiancato in',
            'Aree dove lavora, ma mai da solo',
            'Aree dove lavora affiancato: può fare i turni ma mai da solo',
            testo(c, 'accompagnamento_settori', c.accompagnamento_settori || '', 'es. REC'),
          ) +
          campo(
            'Copre anche',
            'Altri settori in cui lavora',
            'Altri settori in cui lavora: appare anche nei loro piani e le ore si sommano. Si imposta qui e in Gestione collaboratori (stessa finestra)',
            typeof apriCoperturaCollab === 'function'
              ? '<button type="button" class="btn-act" onclick="apriCoperturaCollab(' +
                  c.id +
                  ')">' +
                  escP(_prefRepartiExtra(c) || 'imposta...') +
                  '</button>'
              : escP(c.reparti_extra || '-'),
          ) +
          (colPref.accoglienza
            ? campo(
                'Accoglienza',
                'Livello da 0 a 2, per i turni di accoglienza',
                'Livello accoglienza (0-2): serve per il gruppo ACCOGLIENZA',
                '<input type="number" min="0" max="2" value="' +
                  (parseInt(c.accoglienza) || 0) +
                  '" onchange="salvaPreferenzaCollab(' +
                  c.id +
                  ',\'accoglienza\',this.value)" style="width:64px">',
              )
            : ''),
      ) +
      '</td></tr>';
  });
  h += '</tbody></table></div></fieldset>';
  return _pianoSez({
    id: 'preferenze',
    gruppo: 'Persone',
    titolo: 'Preferenze collaboratori',
    desc: 'Le eccezioni di ogni persona: quali turni fa, quando lavora, in quali aree.',
    come: 'La bozza e i controlli rispettano queste scelte. Funzione e percentuale si cambiano in Impostazioni generali › Gestione collaboratori; le <b>aree abilitate</b> vengono dalle competenze certificate in <b>Formazione</b> e qui si leggono soltanto.',
    parole:
      'fa solo questi turni consentiti bloccati diurni giorni garantiti notturni vietati affiancato accoglienza reparti extra turni solo a mano preferisce',
    corpo: h,
  });
}
// turni che i collaboratori nuovi non ricevono finche non coprono certe aree
function _renderPianoBloccatiSez() {
  if (!isAdmin()) return '';
  const bc = _pianoBloccatiCfg(_pianoReparto());
  const inp = (id, campo, et, val, ph, aiuto) =>
    '<div class="field"><label for="' +
    id +
    '">' +
    et +
    '</label><input type="text" id="' +
    id +
    '" value="' +
    escP(val) +
    '" placeholder="' +
    ph +
    '" onchange="salvaBloccatiNuovi(\'' +
    campo +
    '\',this.value)"><small>' +
    aiuto +
    '</small></div>';
  return _pianoSez({
    id: 'bloccati',
    gruppo: 'Persone',
    titolo: 'Turni bloccati ai nuovi',
    desc: 'I turni che un collaboratore nuovo non riceve finché non copre certe aree.',
    come: 'I collaboratori nuovi partono con questi turni bloccati; poi si cambiano nella loro riga di Preferenze collaboratori. Importando un piano da Excel non si bloccano a chi nel file fa già tutte quelle aree. Un’area è coperta con la competenza certificata in Formazione oppure con turni di quell’area nell’ultimo anno.',
    parole: 'nuovo allievo s1 s3 applica requisiti',
    salva: true,
    corpo:
      '<div class="add-tipo-row sez-form">' +
      inp('pref-bloccati-nuovi', 'codici', 'Turni bloccati', bc.codici, 'es. S1, S3', 'Sigle separate da virgola') +
      inp(
        'pref-bloccati-gruppi',
        'gruppi',
        'A chi non copre',
        bc.gruppi,
        'es. SALA, REC, CASSA',
        'Aree separate da virgola',
      ) +
      '</div><p class="sez-sottotitolo">Collaboratori di oggi</p><p class="sez-aiuto">Mostra chi non copre ancora quelle aree e, solo dopo la conferma, gli blocca i turni.</p><button type="button" class="btn-secondario" onclick="pianoBloccaSenzaRequisiti()">Controlla e applica</button>',
  });
}
// RIASSUNTO DELLE PREFERENZE (v484): si vedono solo le eccezioni; i campi si aprono con Modifica.
// Prima 14 colonne di caselle quasi tutte vuote per ogni persona.
function _prefRepartiExtra(c) {
  return String(c.reparti_extra || '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)
    .map((k) => repartoLabel(k))
    .join(', ');
}
function _prefRiassunto(c) {
  const out = [];
  const colPref = _pianoColonnePreferenze();
  if (c.solo_diurni) out.push('solo diurni');
  if (c.solo_notti) out.push('solo notturni');
  if (c.turni_solo_a_mano) out.push('turni solo a mano');
  if (c.giorni_lavoro) out.push('lavora ' + _pianoGiorniTesto(c.giorni_lavoro).replace(/,/g, ', '));
  if (parseInt(c.giorni_settimana) > 0)
    out.push(
      parseInt(c.giorni_settimana) === 1
        ? '1 giorno a settimana'
        : 'al massimo ' + parseInt(c.giorni_settimana) + ' giorni a settimana',
    );
  if (c.giorni_garantiti) out.push('garantiti ' + _pianoGiorniTesto(c.giorni_garantiti).replace(/,/g, ', '));
  const soloT = PianoRegole.soloTurniDi(c);
  if (soloT.length) out.push('fa solo ' + soloT.join(', '));
  if (c.turni_bloccati) out.push('bloccati ' + String(c.turni_bloccati).replace(/,\s*/g, ', '));
  if (c.turni_vietati_giorni) out.push('vietati ' + _pianoVietatiTesto(c.turni_vietati_giorni));
  const cons = _pianoTurniConsentitiTesto(c);
  if (cons) out.push('in più ' + cons);
  if (c.prefers_l1 && colPref.preferiti.length) out.push('preferisce ' + colPref.preferiti.join(', '));
  if (parseInt(c.accoglienza) > 0 && colPref.accoglienza) out.push('accoglienza ' + parseInt(c.accoglienza));
  if (c.accompagnamento_settori) out.push('affiancato in ' + c.accompagnamento_settori);
  const extra = _prefRepartiExtra(c);
  if (extra) out.push('copre anche ' + extra);
  return out;
}
function _prefRiassuntoHtml(c) {
  const l = _prefRiassunto(c);
  return l.length
    ? l.map((x) => '<span class="pref-voce">' + escP(x) + '</span>').join('')
    : '<span class="pref-nessuna">nessuna</span>';
}
function prefApri(id, apri) {
  window._prefAperte = window._prefAperte || new Set();
  const det = document.querySelector('#pref-collab-table [data-pref-det="' + id + '"]');
  const riga = document.querySelector('#pref-collab-table [data-pref-id="' + id + '"]');
  if (!det || !riga) return;
  const su = apri === undefined ? det.hidden : apri;
  det.hidden = !su;
  if (su) window._prefAperte.add(id);
  else window._prefAperte.delete(id);
  const b = riga.querySelector('td:last-child button');
  if (b) {
    b.setAttribute('aria-expanded', String(su));
    b.textContent = su
      ? 'Chiudi'
      : document.querySelector('#pref-collab-table').closest('fieldset').disabled
        ? 'Vedi'
        : 'Modifica';
  }
}
// dopo un salvataggio il riassunto si aggiorna senza ridisegnare la scheda
function _prefRiassuntoAggiorna(c) {
  const riga = c && document.querySelector('#pref-collab-table [data-pref-id="' + c.id + '"]');
  if (!riga) return;
  riga.querySelector('.pref-riassunto').innerHTML = _prefRiassuntoHtml(c);
  const n = document.getElementById('pref-solo-n');
  if (n)
    n.textContent = [...document.querySelectorAll('#pref-collab-table .pref-riga')].filter((r) =>
      r.querySelector('.pref-voce'),
    ).length;
}
// filtro live della tabella preferenze (solo visivo): nome e "solo chi ha preferenze"
function _filtraPrefCollab(testo) {
  const el = document.getElementById('pref-collab-cerca');
  const q = cercaNorma(testo !== undefined ? testo : (el || {}).value).trim();
  document.querySelectorAll('#pref-collab-table .pref-riga').forEach((tr) => {
    const ok =
      (!q || cercaNorma(tr.dataset.prefNome).includes(q)) && (!window._prefSoloCon || !!tr.querySelector('.pref-voce'));
    tr.style.display = ok ? '' : 'none';
    const det = tr.nextElementSibling;
    if (det && det.classList.contains('pref-det')) det.style.display = ok ? '' : 'none';
  });
}
// TURNI BLOCCATI DI PARTENZA (v365): per settore, i turni che si possono fare solo
// coprendo alcuni reparti (Slots: S1 e S3 danno le pause in cassa e reception, quindi
// servono sala, reception e cassa). Un reparto e coperto se la competenza e
// certificata in Formazione OPPURE se nell ultimo anno (giorni gia passati) la persona
// ha lavorato turni di quel reparto (dai piani importati). All import Excel contano le
// sigle del file. Chi non li copre tutti li ha bloccati:
//  - ogni collaboratore nuovo li riceve da solo (_collabNuovoConBloccati in
//    realtime.js); all import Excel non li riceve chi nel file fa gia tutti i reparti;
//  - il pulsante li aggiunge a chi oggi non ha i requisiti (elenco prima di salvare).
// Poi si cambiano a mano nella riga del collaboratore. Responsabili esclusi.
// Impostazione piano_turni_bloccati_nuovi = { settore: { codici, gruppi } }.
const PIANO_BLOCCATI_NUOVI_BASE = { slots: { codici: 'S1, S3', gruppi: 'SALA, REC, CASSA' } };
function _pianoBloccatiCfg(rep) {
  const cfg =
    window._pianoBloccatiNuovi && typeof window._pianoBloccatiNuovi === 'object'
      ? window._pianoBloccatiNuovi
      : PIANO_BLOCCATI_NUOVI_BASE;
  const v = cfg[rep || 'slots'];
  if (!v) return { codici: '', gruppi: '' };
  if (typeof v === 'string') return { codici: v, gruppi: '' }; // forma semplice
  return { codici: String(v.codici || ''), gruppi: String(v.gruppi || '') };
}
function pianoBloccatiDiPartenza(rep) {
  return _pianoBloccatiCfg(rep).codici.trim();
}
function _pianoListaCodici(v) {
  return [
    ...new Set(
      String(v || '')
        .split(/[,\s]+/)
        .map((x) => x.trim().toUpperCase())
        .filter(Boolean),
    ),
  ];
}
// reparti dei turni (gruppo) che una lista di sigle copre, nel settore rep
function _pianoGruppiDiCodici(codici, rep) {
  const perCod = {};
  (pianoTurniCache || [])
    .filter((t) => _repartoDi(t) === rep)
    .forEach((t) => (perCod[String(t.codice).toUpperCase()] = String(t.gruppo || '').toUpperCase()));
  const out = new Set();
  codici.forEach((c) => {
    const g = perCod[String(c).toUpperCase()];
    if (g) out.add(g);
  });
  return out;
}
// requisiti mancanti per i turni bloccati di partenza: [] = li puo fare.
// codiciFatti: sigle lavorate (piano o file); c: collaboratore (competenze)
function _pianoRequisitiMancanti(c, rep, codiciFatti) {
  const cfg = _pianoBloccatiCfg(rep);
  const gruppi = _pianoListaCodici(cfg.gruppi);
  // contano solo i reparti: avere fatto un S1 o S3 non basta (puo essere stato un
  // errore del piano, es. un S3 dato a chi non ha mai fatto cassa)
  const fatti = (codiciFatti || []).map((x) => String(x).toUpperCase());
  const daTurni = _pianoGruppiDiCodici(fatti, rep);
  const sp = (c && c.competenze) || {};
  const comps = (typeof getCompetenzeConfigAll === 'function' ? getCompetenzeConfigAll() : {})[rep] || [];
  const daComp = new Set(
    comps
      .filter((k) => sp[k.key] === true)
      .map((k) => (typeof _formGruppoDi === 'function' ? _formGruppoDi(k) : null))
      .filter(Boolean),
  );
  return gruppi.filter((g) => !daTurni.has(g) && !daComp.has(g));
}
async function salvaBloccatiNuovi(campo, valore) {
  if (!isAdmin()) return;
  const rep = _pianoReparto();
  const lista = _pianoListaCodici(valore);
  const ammessi =
    campo === 'codici'
      ? new Set(_pianoTurniReparto().map((t) => String(t.codice).toUpperCase()))
      : new Set(_pianoTurniReparto().map((t) => String(t.gruppo || '').toUpperCase()));
  const sbagliati = lista.filter((c) => !ammessi.has(c));
  if (sbagliati.length) {
    toastErrore(
      (campo === 'codici' ? 'Non sono turni di ' : 'Non sono reparti dei turni di ') +
        repartoLabel(rep) +
        ': ' +
        sbagliati.join(', '),
    );
    renderPiano();
    return;
  }
  const base =
    window._pianoBloccatiNuovi && typeof window._pianoBloccatiNuovi === 'object'
      ? window._pianoBloccatiNuovi
      : PIANO_BLOCCATI_NUOVI_BASE;
  const cfg = JSON.parse(JSON.stringify(base));
  const prima = _pianoBloccatiCfg(rep);
  cfg[rep] = { codici: prima.codici, gruppi: prima.gruppi };
  cfg[rep][campo] = lista.join(', ');
  if (!(await salvaImp('piano_turni_bloccati_nuovi', JSON.stringify(cfg)))) return;
  window._pianoBloccatiNuovi = cfg;
  logAzione(
    'Piano: turni bloccati dei nuovi',
    rep + ' · ' + campo + ' ' + (prima[campo] || 'nessuno') + ' → ' + (cfg[rep][campo] || 'nessuno'),
  );
  toast('Salvato');
}
// chi oggi non ha i requisiti: elenco con le spunte e il motivo, poi si salva
async function pianoBloccaSenzaRequisiti() {
  if (!isAdmin()) return;
  const rep = _pianoReparto();
  const cfg = _pianoBloccatiCfg(rep);
  const codici = _pianoListaCodici(cfg.codici);
  if (!codici.length || !_pianoListaCodici(cfg.gruppi).length) {
    toastErrore('Scrivi prima i turni (es. S1, S3) e i reparti che servono (es. SALA, REC, CASSA)');
    return;
  }
  // turni LAVORATI nel settore nell ultimo anno: solo giorni passati (una bozza o il
  // piano dei prossimi mesi non dimostrano che la persona sa fare quel reparto)
  const da = new Date();
  da.setFullYear(da.getFullYear() - 1);
  const oggi = oggiLocale();
  let storia;
  try {
    storia =
      (await secGet(
        'piano?reparto_dip=eq.' +
          rep +
          '&data=gte.' +
          dataLocaleISO(da) +
          '&data=lt.' +
          oggi +
          '&select=collaboratore,codice&limit=60000',
      )) || [];
  } catch (e) {
    toastErrore('Lettura del piano non riuscita: ' + (e.message || e));
    return;
  }
  const fatti = {};
  storia.forEach((r) => (fatti[r.collaboratore] = fatti[r.collaboratore] || new Set()).add(r.codice));
  const ha = (c) => _pianoListaCodici(c.turni_bloccati);
  const nomi = [];
  const motivo = {};
  collaboratoriCache
    .filter((c) => c.attivo !== false && _repartoDi(c) === rep)
    .filter((c) => !['RESP', 'VICERESP'].includes(String(c.funzione || '').toUpperCase()))
    .filter((c) => !codici.every((x) => ha(c).includes(x)))
    .sort((a, b) => a.nome.localeCompare(b.nome))
    .forEach((c) => {
      const manca = _pianoRequisitiMancanti(c, rep, [...(fatti[c.nome] || [])]);
      if (!manca.length) return;
      nomi.push(c.nome);
      motivo[c.nome] = 'manca ' + manca.join(', ');
    });
  if (!nomi.length) {
    toast('Tutti quelli senza ' + cfg.gruppi + ' hanno già ' + codici.join(', ') + ' bloccati');
    return;
  }
  const velo = document.createElement('div');
  velo.className = 'finestra-velo';
  velo.innerHTML =
    '<div class="finestra-box" role="dialog" aria-modal="true" style="width:min(560px,100%)"><h3>Bloccare ' +
    escP(codici.join(', ')) +
    '</h3><p style="font-size:var(--fs-sm,.8125rem);color:var(--muted);margin:0 0 10px">Collaboratori di ' +
    escP(repartoLabel(rep)) +
    ' che non coprono ' +
    escP(cfg.gruppi) +
    ': ne la competenza certificata in Formazione, ne turni di quel reparto nel piano dell’ultimo anno. Togli la spunta a chi vuoi lasciare libero; i turni bloccati che hanno già restano.</p>' +
    _selPersHtml('blk-sel', [{ titolo: 'Da bloccare', nomi: nomi }], nomi, { dettagli: motivo }) +
    '<div class="finestra-pulsanti"><button type="button" class="finestra-no" id="blk-no">Annulla</button><button type="button" class="finestra-ok" id="blk-ok">Blocca ' +
    escP(codici.join(', ')) +
    '</button></div></div>';
  document.body.appendChild(velo);
  selPersDisegna('blk-sel');
  const scelti = await new Promise((fine) => {
    document.getElementById('blk-no').onclick = () => fine(null);
    document.getElementById('blk-ok').onclick = () => fine(selPersValori('blk-sel'));
  });
  velo.remove();
  if (!scelti || !scelti.length) return;
  let n = 0;
  try {
    for (const nome of scelti) {
      const c = collaboratoriCache.find((x) => x.nome === nome && x.attivo !== false);
      if (!c) continue;
      const val = ha(c)
        .concat(codici.filter((x) => !ha(c).includes(x)))
        .join(',');
      await secPatch('collaboratori', 'id=eq.' + c.id, { turni_bloccati: val });
      c.turni_bloccati = val;
      n++;
    }
  } catch (e) {
    toastErrore('Salvataggio interrotto dopo ' + n + ' collaboratori: ' + (e.message || e));
    renderPiano();
    return;
  }
  logAzione(
    'Piano: turni bloccati a chi non ha i requisiti',
    rep + ' · ' + codici.join(', ') + ' · ' + scelti.join(', '),
  );
  toast(codici.join(', ') + ' bloccati a ' + n + (n === 1 ? ' collaboratore' : ' collaboratori'));
  renderPiano();
}
// GIORNI DI LAVORO (preferenza): L M M G V S D, numeri di getDay (1 lunedi ... 0 domenica)
const _PIANO_GIORNI_SETT = [
  [1, 'L', 'lunedì'],
  [2, 'M', 'martedì'],
  [3, 'M', 'mercoledì'],
  [4, 'G', 'giovedì'],
  [5, 'V', 'venerdì'],
  [6, 'S', 'sabato'],
  [0, 'D', 'domenica'],
];
function _pianoGiorniLavoroTesto(v) {
  const set = String(v || '')
    .split(',')
    .map((x) => (parseInt(x) === 7 ? 0 : parseInt(x))) // domenica: 0 (o 7)
    .filter((x) => !isNaN(x));
  return _PIANO_GIORNI_SETT
    .filter((g) => set.includes(g[0]))
    .map((g) => g[2])
    .join(', ');
}
// COLONNE FACOLTATIVE delle Preferenze collaboratori per il settore aperto, decise dai dati
// e non dal nome del settore (prima: solo Slots):
// - preferiti: sigle del "turno preferito" (impostazione turno_preferito_sigle, senza: L1)
//   che esistono fra i turni del settore; vuoto = colonna "Preferisce" nascosta
// - accoglienza: il settore ha turni del gruppo ACCOGLIENZA o persone con un livello
function _pianoColonnePreferenze() {
  const turni = _pianoTurniReparto();
  const sigle = new Set(turni.map((t) => String(t.codice).toUpperCase()));
  const v = _pianoRegolaVal('turno_preferito_sigle');
  const preferiti = String(v == null ? 'L1' : v)
    .split(',')
    .map((x) => x.trim().toUpperCase())
    .filter((x) => x && sigle.has(x));
  const accoglienza =
    turni.some((t) => String(t.gruppo || '').toUpperCase() === 'ACCOGLIENZA') ||
    collaboratoriCache.some((c) => c.attivo !== false && _pianoAppartieneAlReparto(c) && parseInt(c.accoglienza) > 0);
  return { preferiti: [...new Set(preferiti)], accoglienza: accoglienza };
}
// SPIA "Preferenza non rispettabile" (titolare 23/10/2026): le preferenze esplicite valgono piu
// delle regole generiche; qui si vede quando una e davvero impossibile (competenza, campo,
// turno bloccato...), con il motivo e il rimedio (_pianoPreferenzeNonRispettabili)
function _pianoSpiaPreferenze(c) {
  let lista = [];
  try {
    lista = typeof _pianoPreferenzeNonRispettabili === 'function' ? _pianoPreferenzeNonRispettabili(c) : [];
  } catch (e) {}
  if (!lista.length) return '';
  return (
    '<div class="pref-spia" style="font-weight:400;font-size:var(--fs-xs,.75rem);color:var(--c-oro,#8b6914);margin-top:2px;max-width:340px;white-space:normal"><i class="icx icx-avviso" aria-hidden="true"></i> Preferenza non rispettabile: ' +
    lista.map((x) => escP(x.msg)).join('<br>') +
    '</div>'
  );
}
// FA SOLO QUESTI TURNI (titolare 02/01/2027): si spuntano i turni che la persona fa (es. solo C20);
// il programma non gliene da altri. Sta nella colonna turni_consentiti con il segno = (vedi
// PianoRegole.turniConsentitiVoci): nessuna spunta = nessun limite.
async function pianoSoloTurniModifica(id) {
  if (!puoGestirePiano() && !puoModificareStoricoHr()) {
    toast('Non hai il permesso');
    return;
  }
  const c = collaboratoriCache.find((x) => x.id === id);
  if (!c) return;
  const voci = PianoRegole.turniConsentitiVoci(c);
  const scelti = new Set(PianoRegole.soloTurniDi(c));
  const ora = (v) => String(v || '').substring(0, 5);
  const turni = _pianoTurniReparto()
    .slice()
    .sort(
      (a, b) => ora(a.ora_inizio).localeCompare(ora(b.ora_inizio)) || String(a.codice).localeCompare(String(b.codice)),
    );
  const campoDi = (t) => {
    const s = String(t.codice).toUpperCase();
    return {
      id: 't_' + s,
      tipo: 'spunta',
      valore: scelti.has(s),
      etichetta: s + (t.ora_inizio ? ' · ' + ora(t.ora_inizio) + '-' + ora(t.ora_fine) : ''),
    };
  };
  const notte = (t) => String(t.tipo || '').toUpperCase() === 'NOTTURNO';
  // chi lavora in due settori: i turni scelti nell altro settore si vedono e non si perdono
  const altrove = [...scelti].filter((s) => !turni.some((t) => String(t.codice).toUpperCase() === s));
  const gruppi = [
    { titolo: 'Turni di giorno', campi: turni.filter((t) => !notte(t)).map(campoDi) },
    { titolo: 'Turni di sera e notte', campi: turni.filter(notte).map(campoDi) },
    { titolo: 'Turni di altri settori', campi: altrove.map((s) => campoDi({ codice: s })) },
  ].filter((g) => g.campi.length);
  const r = await chiediModulo(
    c.nome +
      ': spunta i soli turni che fa. Il programma gli darà solo questi, oppure riposo. Nessuna spunta = può fare tutti i turni.',
    gruppi,
    { titolo: 'Fa solo questi turni', ok: 'Salva' },
  );
  if (!r) return;
  const nuovi = turni
    .map((t) => String(t.codice).toUpperCase())
    .concat(altrove)
    .filter((s) => r['t_' + s]);
  const out = voci.filter((v) => v.base).map((v) => Object.assign({}, v, { solo: false }));
  nuovi.forEach((s) => out.push({ sigla: s, solo: true, base: false }));
  await salvaPreferenzaCollab(id, 'turni_consentiti', PianoRegole.turniConsentitiScrivi(out));
  if (typeof renderPiano === 'function') await renderPiano();
  const problemi = typeof _pianoPreferenzeNonRispettabili === 'function' ? _pianoPreferenzeNonRispettabili(c) : [];
  if (nuovi.length && problemi.length)
    await mostraAvviso('Salvato, ma da controllare:\n• ' + problemi.map((x) => x.msg).join('\n• '), { titolo: c.nome });
}
// TURNI CONSENTITI CON IL LIVELLO (titolare 23/10/2026): per ogni sigla "sempre" o "solo se
// serve" (lo riceve solo se nessun altro idoneo puo coprire il posto) e, se la persona non ha
// l area del turno, "anche senza la formazione dell area" (eccezione di competenza solo per quel
// turno, anche da sola). La colonna tiene i segni ? e ! (PianoRegole.turniConsentitiVoci): qui
// non si vedono mai.
async function pianoTurniConsentitiModifica(id) {
  if (!puoGestirePiano() && !puoModificareStoricoHr()) {
    toast('Non hai il permesso');
    return;
  }
  const c = collaboratoriCache.find((x) => x.id === id);
  if (!c) return;
  const tutte = PianoRegole.turniConsentitiVoci(c);
  const voci = tutte.filter((v) => v.base);
  const gruppoDi = (sig) => {
    const t = _pianoTurniReparto().find((x) => String(x.codice).toUpperCase() === sig);
    return t ? String(t.gruppo || '').toUpperCase() : '';
  };
  const gruppi = voci.map((v) => ({
    titolo: v.sigla + (gruppoDi(v.sigla) ? ' (area ' + gruppoDi(v.sigla) + ')' : ''),
    campi: [
      {
        id: 'liv_' + v.sigla,
        tipo: 'scelta',
        valore: v.seServe ? 'serve' : 'sempre',
        opzioni: [
          { valore: 'sempre', etichetta: 'Sempre' },
          { valore: 'serve', etichetta: 'Solo se serve' },
          { valore: 'togli', etichetta: 'Togli' },
        ],
      },
      {
        id: 'area_' + v.sigla,
        tipo: 'scelta',
        valore: v.senzaArea ? 'senza' : 'con',
        opzioni: [
          { valore: 'con', etichetta: 'Serve la formazione dell’area' },
          { valore: 'senza', etichetta: 'Anche senza formazione (solo questo turno)' },
        ],
      },
    ],
  }));
  gruppi.push({
    titolo: 'Aggiungi turni',
    nota: 'Sigle separate da virgola (es. L1, 10). Poi scegli come per le altre.',
    campi: [
      { id: 'nuove', tipo: 'testo', valore: '', segnaposto: 'Es: L1', larghezza: 120 },
      {
        id: 'liv_nuove',
        tipo: 'scelta',
        valore: 'sempre',
        opzioni: [
          { valore: 'sempre', etichetta: 'Sempre' },
          { valore: 'serve', etichetta: 'Solo se serve' },
        ],
      },
      {
        id: 'area_nuove',
        tipo: 'scelta',
        valore: 'con',
        opzioni: [
          { valore: 'con', etichetta: 'Serve la formazione dell’area' },
          { valore: 'senza', etichetta: 'Anche senza formazione' },
        ],
      },
    ],
  });
  const r = await chiediModulo(
    c.nome +
      ': turni scelti per la persona. Valgono più delle regole generiche di funzione e di gruppo (turni riservati a certe funzioni, turni per funzione e giorno), mai della legge.\n' +
      '· Sempre: la bozza li dà come i suoi turni.\n· Solo se serve: li riceve solo se nessun altro idoneo può coprire il posto (bozza, Copri i buchi, Migliora, coperture).\n' +
      '· Anche senza formazione: per quel turno solo, l’area di Formazione non serve e può farlo anche da sola (Affiancato in vale per tutta l’area e mai da sola).',
    gruppi,
    { titolo: 'Turni consentiti', ok: 'Salva' },
  );
  if (!r) return;
  const out = [];
  voci.forEach((v) => {
    const liv = r['liv_' + v.sigla];
    if (liv === 'togli') return;
    out.push({ sigla: v.sigla, seServe: liv === 'serve', senzaArea: r['area_' + v.sigla] === 'senza' });
  });
  String(r.nuove || '')
    .split(/[\s,;]+/)
    .map((x) => x.replace(/[?!]/g, '').trim().toUpperCase())
    .filter((x) => x && !out.some((v) => v.sigla === x))
    .forEach((x) => out.push({ sigla: x, seServe: r.liv_nuove === 'serve', senzaArea: r.area_nuove === 'senza' }));
  const ignote = out.filter((v) => !gruppoDi(v.sigla)).map((v) => v.sigla);
  // «Fa solo questi turni» ha la sua finestra: qui resta com e
  const soli = tutte.filter((v) => v.solo).map((v) => ({ sigla: v.sigla, solo: true, base: false }));
  await salvaPreferenzaCollab(id, 'turni_consentiti', PianoRegole.turniConsentitiScrivi(out.concat(soli)));
  const nuoveSenza = out.filter((v) => v.senzaArea && !voci.some((x) => x.sigla === v.sigla && x.senzaArea));
  if (nuoveSenza.length || ignote.length)
    mostraAvviso(
      (nuoveSenza.length
        ? c.nome +
          ' potrà fare ' +
          nuoveSenza.map((v) => v.sigla).join(', ') +
          ' anche senza la formazione dell’area, anche da sola: è un’eccezione di competenza scelta da te, solo per ' +
          (nuoveSenza.length === 1 ? 'questo turno' : 'questi turni') +
          '. Resta segnata nella riga della persona; per tutta l’area serve la Formazione (o Affiancato in, mai da sola).'
        : '') +
        (ignote.length
          ? (nuoveSenza.length ? '\n\n' : '') + 'Sigle che non esistono nel settore: ' + ignote.join(', ')
          : ''),
      { titolo: 'Turni consentiti' },
    );
  if (typeof renderPiano === 'function') renderPiano();
}
function _pianoGiorniLavoroChips(c) {
  const set = String(c.giorni_lavoro || '')
    .split(',')
    .map((x) => (parseInt(x) === 7 ? 0 : parseInt(x))) // domenica: 0 (o 7)
    .filter((x) => !isNaN(x));
  return _PIANO_GIORNI_SETT
    .map(
      (g) =>
        '<label title="' +
        g[2] +
        '" style="display:inline-flex;flex-direction:column;align-items:center;margin-right:4px;font-size:var(--fs-xs,.75rem);line-height:1.1;cursor:pointer"><input type="checkbox" style="margin:0 0 2px" data-giorno="' +
        g[0] +
        '"' +
        (set.includes(g[0]) ? ' checked' : '') +
        ' onchange="salvaGiorniLavoro(' +
        c.id +
        ',this)">' +
        g[1] +
        '</label>',
    )
    .join('');
}
// quanti giorni a settimana al massimo (vuoto = nessun limite): con piu giorni
// spuntati che giorni a settimana il programma sceglie ogni settimana quali dare
function _pianoGiorniSettSelect(c) {
  const v = parseInt(c.giorni_settimana) || 0;
  let o = '<option value=""' + (v ? '' : ' selected') + '>tutti</option>';
  for (let k = 1; k <= 6; k++) o += '<option value="' + k + '"' + (v === k ? ' selected' : '') + '>' + k + '</option>';
  return (
    '<label style="margin-left:8px;font-size:var(--fs-xs,.75rem);white-space:nowrap" title="Giorni di lavoro al massimo nella settimana lunedì-domenica. Con più giorni spuntati (es. G V S D e 3) il programma sceglie ogni settimana quali, così può lasciare libere anche delle domeniche">a settimana <select onchange="salvaPreferenzaCollab(' +
    c.id +
    ',\'giorni_settimana\',this.value)" style="padding:1px 2px">' +
    o +
    '</select></label>'
  );
}
async function salvaGiorniLavoro(id, el) {
  const td = el.closest('td');
  const scelti = [...td.querySelectorAll('input[data-giorno]:checked')].map((x) => x.dataset.giorno);
  // tutti o nessuno = tutti i giorni (nessun limite)
  await salvaPreferenzaCollab(id, 'giorni_lavoro', scelti.length === 7 ? '' : scelti.join(','));
}
// DOMENICHE LIBERE: chi puo lavorare la domenica e ha tanti giorni a settimana quanti
// i giorni spuntati lavora ogni fine settimana, e le domeniche libere del
// regolamento (minimo all anno) non sono garantite. Si avvisa con la soluzione.
function _pianoAvvisoDomenicheGiorni(c) {
  if (!c || _pianoRegolaVal('domeniche_libere_anno') == null) return;
  // DOMENICHE NON CONTEGGIATE (titolare 23/10/2026): con queste preferenze una domenica valida non
  // e mai possibile (es. solo venerdi e sabato sera): si dice che il diritto non si conta
  const sosp = typeof _pianoDomSospesaMese === 'function' ? _pianoDomSospesaMese(c.nome, _pianoMeseSel) : null;
  if (sosp) {
    mostraAvviso(
      sosp.nota +
        '.\n\n' +
        c.nome +
        ' non può avere una domenica libera valida: la domenica non lavora, ma il sabato è un suo giorno di lavoro e tutti i turni che può fare finiscono dopo le 23. È una scelta del Casinò, come un contratto a parte: nei mesi con queste preferenze le sue domeniche non si contano (nessuna violazione, nessun arretrato, nessun avviso «perde la domenica»; Controlla le regole, Domeniche e Benessere mostrano una nota grigia).',
      { titolo: 'Domeniche non conteggiate' },
    );
    return;
  }
  const set = String(c.giorni_lavoro || '')
    .split(',')
    .map((x) => (parseInt(x) === 7 ? 0 : parseInt(x))) // domenica: 0 (o 7)
    .filter((x) => x >= 0 && x <= 6);
  if (!set.length || !set.includes(0)) return; // nessun limite o domenica esclusa
  const max = parseInt(c.giorni_settimana) || 0;
  if (max && max < set.length) return; // il programma puo scegliere: domeniche libere possibili
  const min = _pianoDomDirittoAnnoPieno(c.nome);
  mostraAvviso(
    c.nome +
      ' lavora solo ' +
      _pianoGiorniLavoroTesto(c.giorni_lavoro) +
      (max ? ', ' + max + ' giorni a settimana' : '') +
      '.\n\nCosi lavora tutte le domeniche: le domeniche libere del regolamento (almeno ' +
      min +
      ' all’anno, con il sabato che finisce entro le 23) non sono garantite e Controlla le regole le segnalerà.\n\nSoluzione: spunta un giorno in più (es. giovedì) e scegli "a settimana" ' +
      set.length +
      ': ogni settimana il programma sceglie quali ' +
      set.length +
      ' giorni dare e può lasciare libere alcune domeniche.',
    { titolo: 'Domeniche libere non garantite' },
  );
}
// "s8 s7c; S8" -> { testo: 'S8,S7C', ignote: [] } (sigle note = turni di tutti i settori)
function _pianoBloccatiNormalizza(valore, sigleNote) {
  const note = new Set((sigleNote || []).map((x) => String(x).toUpperCase()));
  const lista = [];
  String(valore == null ? '' : valore)
    .split(/[\s,;]+/)
    .map((x) => x.trim().toUpperCase())
    .filter(Boolean)
    .forEach((x) => !lista.includes(x) && lista.push(x));
  return { testo: lista.join(','), ignote: lista.filter((x) => !note.has(x)) };
}
// GIORNI per le preferenze nuove (Fase 2 Tavoli, 19/11/2026): si scrivono con i nomi ('ven,sab,dom',
// 'lun-ven') e si salvano come giorni JS (0 = domenica)
const _PREF_GIORNI = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'];
function _pianoGiorniDaTesto(v) {
  const out = new Set();
  const idx = (x) => {
    const s = String(x || '')
      .trim()
      .toLowerCase()
      .substring(0, 3);
    if (/^\d$/.test(s)) return parseInt(s) % 7;
    return _PREF_GIORNI.indexOf(s);
  };
  let ok = true;
  String(v || '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)
    .forEach((x) => {
      const r = x.split('-');
      if (r.length === 2) {
        const a = idx(r[0]);
        const b = idx(r[1]);
        if (a < 0 || b < 0) return (ok = false);
        // lun-ven = 1..5; ven-lun passa dalla domenica
        for (let k = a, n = 0; n < 7; k = (k + 1) % 7, n++) {
          out.add(k);
          if (k === b) break;
        }
      } else {
        const a = idx(x);
        if (a < 0) return (ok = false);
        out.add(a);
      }
    });
  return ok ? [...out].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)) : null;
}
function _pianoGiorniTesto(v) {
  return String(v || '')
    .split(',')
    .map((x) => parseInt(x))
    .filter((x) => !isNaN(x))
    .map((x) => _PREF_GIORNI[x % 7])
    .join(',');
}
// '1,2,2C@1,2,3,4,5;9@6' -> '1,2,2C@lun,mar,mer,gio,ven;9@sab'
function _pianoVietatiTesto(v) {
  return String(v || '')
    .split(';')
    .filter(Boolean)
    .map((g) => {
      const i = g.indexOf('@');
      return i < 0 ? g : g.substring(0, i) + '@' + _pianoGiorniTesto(g.substring(i + 1));
    })
    .join(';');
}
async function salvaPreferenzaCollab(id, campo, valore) {
  // preferenze del piano (es. solo diurni): chi gestisce il piano o lo Storico HR
  if (!puoGestirePiano() && !puoModificareStoricoHr()) {
    toast('Non hai il permesso');
    return;
  }
  try {
    const patch = {};
    if (campo === 'solo_diurni' || campo === 'solo_notti' || campo === 'prefers_l1' || campo === 'turni_solo_a_mano')
      patch[campo] = !!valore;
    else if (campo === 'giorni_lavoro') patch[campo] = String(valore || '').trim() || null;
    else if (campo === 'giorni_settimana') patch[campo] = parseInt(valore) > 0 ? Math.min(6, parseInt(valore)) : null;
    else if (campo === 'accoglienza') patch[campo] = Math.max(0, Math.min(2, parseInt(valore) || 0));
    else if (campo === 'giorni_garantiti') {
      const gg = _pianoGiorniDaTesto(valore);
      if (gg == null) {
        toastErrore('Giorni garantiti: scrivi i giorni come ven,sab,dom oppure lun-ven');
        if (typeof renderPiano === 'function') renderPiano();
        return;
      }
      patch[campo] = gg.length ? gg.join(',') : null;
    } else if (campo === 'turni_vietati_giorni') {
      const sigle = new Set((pianoTurniCache || []).map((x) => String(x.codice).toUpperCase()));
      const parti = [];
      let errore = '';
      String(valore || '')
        .split(';')
        .map((x) => x.trim())
        .filter(Boolean)
        .forEach((g) => {
          const i = g.indexOf('@');
          const cod = (i < 0 ? '' : g.substring(0, i))
            .split(/[,\s]+/)
            .map((x) => x.trim().toUpperCase())
            .filter(Boolean);
          const gg = i < 0 ? null : _pianoGiorniDaTesto(g.substring(i + 1));
          const ignote = cod.filter((x) => !sigle.has(x.replace(/\*$/, '')) && !x.endsWith('*'));
          if (!cod.length || !gg || !gg.length) errore = 'scrivi sigle, @ e giorni, es. 1,2,3@lun-ven';
          else if (ignote.length) errore = 'sigle che non esistono: ' + ignote.join(', ');
          else parti.push(cod.join(',') + '@' + gg.join(','));
        });
      if (errore) {
        toastErrore('Turni vietati in certi giorni: ' + errore);
        if (typeof renderPiano === 'function') renderPiano();
        return;
      }
      patch[campo] = parti.join(';') || null;
    } else if (campo === 'turni_bloccati') {
      // TURNI BLOCCATI (controllo QA 23/10/2026, D25): prima testo libero, una sigla sbagliata
      // ("S88") o separata da spazi ("S8 S7C") non bloccava niente in silenzio. Si
      // normalizza in "S8,S7C" e le sigle che non esistono si rifiutano con l elenco.
      const r = _pianoBloccatiNormalizza(
        valore,
        (pianoTurniCache || []).map((t) => t.codice),
      );
      if (r.ignote.length) {
        await mostraAvviso(
          'Turni bloccati non salvati: ' +
            (r.ignote.length === 1 ? 'la sigla ' : 'le sigle ') +
            r.ignote.join(', ') +
            (r.ignote.length === 1 ? ' non esiste' : ' non esistono') +
            ' nella scheda Turni. Correggi e riprova (sigle separate da virgola, es. S8,S7C).',
          { titolo: 'Turni bloccati' },
        );
        if (typeof renderPiano === 'function') renderPiano();
        return;
      }
      patch[campo] = r.testo || null;
    } else patch[campo] = String(valore).trim().toUpperCase() || null;
    // solo diurni e solo notti non vanno insieme: scegliendone uno si toglie l altro
    if (campo === 'solo_diurni' && patch[campo]) patch.solo_notti = false;
    if (campo === 'solo_notti' && patch[campo]) patch.solo_diurni = false;
    await secPatch('collaboratori', 'id=eq.' + id, patch);
    const c = collaboratoriCache.find((x) => x.id === id);
    if (c) Object.assign(c, patch);
    _prefRiassuntoAggiorna(c);
    if ((campo === 'solo_diurni' || campo === 'solo_notti') && patch[campo] && typeof renderPiano === 'function')
      renderPiano();
    logAzione('Piano: preferenza collaboratore', (c ? c.nome : id) + ' ' + campo);
    toast('Preferenza salvata');
    if (campo === 'giorni_lavoro' || campo === 'giorni_settimana' || (campo === 'solo_notti' && patch[campo]))
      _pianoAvvisoDomenicheGiorni(c);
  } catch (e) {
    toast('Errore salvataggio preferenza');
  }
}

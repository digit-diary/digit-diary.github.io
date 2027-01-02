/**
 * Diario Collaboratori · Casino Lugano SA
 * © 2026 Suisse Prestige Sagl, Via Rinaldo Simen 18, 6900 Lugano, Svizzera. Tutti i diritti riservati.
 * Uso consentito solo con licenza (vedi il file LICENZA).
 * File: piano-celle.js
 * PIANO · stampa singolo collaboratore, menu tasto destro, modifica rapida delle celle
 * Parte del modulo Piano: i file piano-*.js si caricano in ordine (index.html) e condividono lo stesso ambito globale.
 */
// ================================================================
// STAMPA PIANO DEL SINGOLO COLLABORATORE (icona rossa prima del nome)
// + NOTA RAPIDA con tasto destro sulla cella (come Turnivo)
// ================================================================
async function stampaPianoCollaboratore(nome) {
  // PDF IDENTICO a Turnivo (template pdf_turni.html): A4 verticale,
  // intestazione con nome, tabella Data | Turno | Commenti, righe colorate
  // (weekend verde, domenica arancio, festivo rosa, con commento azzurro)
  if (!window.jspdf) {
    toast('Caricamento PDF...');
    if (!(await caricaJsPDF())) return;
  }
  const ym = _pianoMeseSel;
  const nGiorni = _pianoUltimoGiorno(ym);
  const anno = ym.split('-')[0];
  const meseNome = MESI_FULL[parseInt(ym.split('-')[1]) - 1] || ym;
  const meseNomeLower = meseNome.toLowerCase();
  const mappa = {};
  _pianoRighe.filter((r) => r.collaboratore === nome).forEach((r) => (mappa[parseInt(r.data.split('-')[2])] = r));
  const festiviSet = {};
  pianoFestiviCache.forEach((f) => {
    if (f.data.startsWith(ym)) festiviSet[parseInt(f.data.split('-')[2])] = true;
  });
  const GG_FULL = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
  const info = _pianoCollabInfo(nome);
  const righePdf = [];
  for (let g = 1; g <= nGiorni; g++) {
    const dstr = ym + '-' + String(g).padStart(2, '0');
    const dow = new Date(dstr + 'T12:00:00').getDay();
    const r = mappa[g];
    const codice = r ? r.codice : '';
    const t = codice ? _pianoTurnoInfo(codice) : null;
    const cs = codice && !t ? _pianoCodiceInfo(codice) : null;
    let desc = '';
    if (t)
      desc =
        '(' +
        (t.gruppo || '') +
        ' ' +
        (t.ora_inizio || '').substring(0, 5) +
        '-' +
        (t.ora_fine || '').substring(0, 5) +
        ')';
    else if (cs) desc = '(' + (cs.descrizione || '') + ')';
    righePdf.push({
      data: GG_FULL[dow] + ' ' + g + ' ' + meseNomeLower + ' ' + anno,
      codice: codice || '-',
      desc: desc,
      commento: (r && r.commento) || '',
      // stampa PULITA: righe bianche per tutti i settori (niente verdi/arancio
      // weekend-festivi · richiesta utente); resta solo la zebra leggerissima
      fill: g % 2 === 0 ? [248, 249, 250] : [255, 255, 255],
      vuoto: !codice,
    });
  }
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF('portrait', 'mm', 'a4');
  let y = 16;
  // intestazione stile Turnivo
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(26, 26, 26);
  doc.text(nome, 12, y);
  y += 3;
  doc.setDrawColor(51, 51, 51);
  doc.setLineWidth(0.6);
  doc.line(12, y, 198, y);
  y += 6;
  doc.setFontSize(9);
  doc.setTextColor(85, 85, 85);
  doc.setFont('helvetica', 'bold');
  doc.text('Persona:', 12, y);
  doc.setFont('helvetica', 'normal');
  doc.text(nome, 45, y);
  y += 4.5;
  doc.setFont('helvetica', 'bold');
  doc.text('Settore/Dipartimento:', 12, y);
  doc.setFont('helvetica', 'normal');
  doc.text(repartoNomeDocumento(_pianoReparto()) + (info && info.funzione ? ' · ' + info.funzione : ''), 45, y);
  y += 4.5;
  doc.setFont('helvetica', 'bold');
  doc.text('Mese selezionato:', 12, y);
  doc.setFont('helvetica', 'normal');
  doc.text(meseNome, 45, y);
  y += 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(0, 102, 204);
  doc.text(anno, 12, y);
  doc.setTextColor(0);
  y += 4;
  doc.autoTable({
    startY: y,
    head: [['DATA', 'TURNO', 'COMMENTI']],
    body: righePdf.map((r) => [r.data, ' ', r.commento]),
    theme: 'plain',
    margin: { left: 12, right: 12 },
    styles: { fontSize: 9, cellPadding: { top: 1.8, bottom: 1.8, left: 2.5, right: 2.5 }, lineWidth: 0 },
    headStyles: { fillColor: [44, 62, 80], textColor: [255, 255, 255], fontSize: 9, fontStyle: 'bold' },
    columnStyles: { 0: { cellWidth: 65 }, 1: { cellWidth: 75 }, 2: { cellWidth: 46 } },
    didParseCell: (d) => {
      if (d.section !== 'body') return;
      const r = righePdf[d.row.index];
      d.cell.styles.fillColor = r.fill;
      if (d.column.index === 0) d.cell.styles.textColor = [80, 80, 80];
      if (d.column.index === 2) {
        d.cell.styles.textColor = [102, 102, 102];
        d.cell.styles.fontStyle = 'italic';
        d.cell.styles.fontSize = 8.5;
      }
    },
    didDrawCell: (d) => {
      // colonna Turno: codice blu grassetto + descrizione grigia (come Turnivo)
      if (d.section !== 'body' || d.column.index !== 1) return;
      const r = righePdf[d.row.index];
      const x = d.cell.x + 2.5;
      const yy = d.cell.y + d.cell.height / 2 + 1.2;
      if (r.vuoto) {
        d.doc.setTextColor(170, 170, 170);
        d.doc.setFont('helvetica', 'normal');
        d.doc.setFontSize(9);
        d.doc.text('-', x, yy);
      } else {
        d.doc.setFont('helvetica', 'bold');
        d.doc.setFontSize(9);
        d.doc.setTextColor(21, 101, 192);
        d.doc.text(r.codice, x, yy);
        if (r.desc) {
          const w = d.doc.getTextWidth(r.codice);
          d.doc.setFont('helvetica', 'normal');
          d.doc.setFontSize(8.5);
          d.doc.setTextColor(85, 85, 85);
          d.doc.text(' ' + r.desc, x + w + 1, yy);
        }
      }
      d.doc.setTextColor(0);
    },
    didDrawPage: () => {
      const ph = doc.internal.pageSize.getHeight();
      doc.setDrawColor(221, 221, 221);
      doc.setLineWidth(0.2);
      doc.line(12, ph - 12, 198, ph - 12);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(153, 153, 153);
      doc.text(
        identita().azienda +
          ' · Piano turni ' +
          meseNome +
          ' ' +
          anno +
          ' · Generato il ' +
          new Date().toLocaleDateString('it-IT') +
          ' ' +
          new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }),
        105,
        ph - 8,
        { align: 'center' },
      );
      doc.setTextColor(0);
    },
  });
  logAzione('Piano collaboratore stampato', nome + ' ' + ym);
  mostraPdfPreview(doc, 'piano_' + nome.replace(/\s+/g, '_') + '_' + ym + '.pdf', 'Piano ' + nome);
}

// Nota rapida col tasto destro (senza aprire il popup completo)
async function _pianoNotaRapida(nome, dstr) {
  // IDENTICO a Turnivo (commentCell/modifica_commento): "Commento per <codice>",
  // firma automatica "- <operatore>", il commento su cella vuota crea la riga.
  if (!puoGestirePiano()) return;
  if (!(await _pianoConsentiScrittura(dstr))) return; // giorno chiuso
  const g = parseInt(dstr.split('-')[2]);
  const r = _pianoRighe.find((x) => x.collaboratore === nome && x.data === dstr);
  const attuale = (r && r.commento) || '';
  const v = await chiediTesto('Commento per ' + (r && r.codice ? r.codice : 'giorno ' + g) + ':', attuale);
  if (v === null) return;
  let commento = v.trim();
  const op = getOperatore();
  if (commento && !commento.endsWith('- ' + op)) commento = commento + ' - ' + op;
  try {
    if (!r) {
      if (!commento) return;
      const nuovo = await _pianoInserisciCella({
        collaboratore: nome,
        data: dstr,
        codice: '',
        protetto: false,
        generato: false,
        commento: commento,
        reparto_dip: _pianoReparto(),
        operatore: op,
      });
      if (nuovo) _pianoRighe.push(Array.isArray(nuovo) ? nuovo[0] : nuovo);
    } else {
      // solo se la cella e ancora quella mostrata (e con il permesso): errore con il motivo
      await _pianoAggiornaCella(r, { commento: commento || null, operatore: op, updated_at: new Date().toISOString() });
    }
    if (commento) logAzione('Piano: commento', nome + ' ' + dstr + ': "' + commento + '"');
    renderPiano();
  } catch (e) {
    toastErrore('Nota NON salvata: ' + ((e && e.message) || e));
    if (e && e.pianoConflitto) renderPiano();
  }
}

// ================================================================
// MENU CONTESTUALE (tasto destro) · come Turnivo cap. 17.4:
// Modifica turno / Commento / Cambia turno con... / Cambio per
// esigenze / Stampa piano collaboratore
// ================================================================
let _pianoCtxSel = null; // {nome, data}

// Il menu del tasto destro e' uno solo, condiviso fra cella e nome. La
// chiusura si registra QUI, una volta sola: prima stava dentro il menu della
// cella, quindi aprendo per primo quello del nome nessuno lo chiudeva. E si
// ascolta in fase di CATTURA, perche' il clic sul nome ferma la propagazione
// (serve alla selezione delle righe) e altrimenti non arriverebbe mai.
function _pianoCtxElemento() {
  let menu = document.getElementById('piano-ctx');
  if (menu) return menu;
  menu = document.createElement('div');
  menu.id = 'piano-ctx';
  document.body.appendChild(menu);
  document.addEventListener(
    'mousedown',
    (ev) => {
      if (!ev.target.closest('#piano-ctx')) nascondiPianoCtx();
    },
    true,
  );
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') nascondiPianoCtx();
  });
  // scorrendo la pagina il menu resterebbe appeso lontano dal punto cliccato
  window.addEventListener('scroll', () => nascondiPianoCtx(), true);
  return menu;
}
function mostraPianoCtx(e, nome, dstr) {
  _pianoCtxSel = { nome: nome, data: dstr };
  const menu = _pianoCtxElemento();
  const r = _pianoRighe.find((x) => x.collaboratore === nome && x.data === dstr);
  const haTurno = r && _pianoTurnoInfo(r.codice);
  const puoMod = puoGestirePiano();
  let h = '';
  const voce = (label, icona, azione, attiva) =>
    attiva
      ? '<div class="piano-ctx-item" onclick="' + azione + '"><i class="icx ' + icona + '"></i> ' + label + '</div>'
      : '';
  h += voce('Modifica turno', 'icx-modifica', "pianoCtxAzione('modifica')", puoMod);
  // codici con orario (JG): orario di inizio e fine, anche per quelli arrivati dall Excel
  const csCtx = r && r.codice ? _pianoCodiceInfo(r.codice) : null;
  if (csCtx && csCtx.richiede_orario)
    h += voce(
      r.ora_inizio
        ? 'Orario ' + r.codice + ' (' + (_pianoFasceTesto(r) || r.ora_inizio + '-' + (r.ora_fine || '?')) + ')'
        : 'Aggiungi orario ' + r.codice,
      'icx-modifica',
      "pianoCtxAzione('orario')",
      puoMod,
    );
  if (r && (r.commento || '').trim()) {
    h += voce('Modifica commento', 'icx-penna', "pianoCtxAzione('nota')", puoMod);
    h += voce('Elimina commento', 'icx-cestino', "pianoCtxAzione('commentoElimina')", puoMod);
  } else {
    h += voce('Aggiungi commento', 'icx-penna', "pianoCtxAzione('nota')", puoMod && !!r);
  }
  h += voce(
    'Colore cella' + (r && r.colore ? ' (attivo)' : ''),
    'icx-penna',
    "pianoCtxAzione('colore')",
    puoMod && !!r,
  );
  h += voce('Cambia turno con...', 'icx-refresh', "pianoCtxAzione('scambio')", puoMod && !!haTurno);
  h += voce('Cerca cambio · giorno libero', 'icx-cerca', "pianoCtxAzione('liberogiorno')", puoMod && !!haTurno);
  // solo dove c'e' stato un cambio (commento "cambio con" o restituzione)
  const _haCambio = !!(r && /cambio con/i.test(r.commento || ''));
  if (_haCambio) h += voce('Ristampa foglio cambio', 'icx-stampa', "pianoCtxAzione('ristampaCambio')", puoMod);
  h += voce('Cambio per esigenze', 'icx-settings', "pianoCtxAzione('esigenze')", puoMod && !!haTurno);
  // BLOCCO DELLA CELLA: il contrassegno "protetto" lo metteva solo il programma
  // (vacanze, assenze, scambi). Cosi' si puo' fermare a mano un giorno che non
  // si deve toccare, scrivendo perche'.
  // "Sblocca" solo se c'e' un blocco con motivo: le celle importate sono
  // "protette" ma non bloccate, e prima mostravano "Sblocca" a vuoto
  if (r && r.motivo_blocco) h += voce('Sblocca questa cella', 'icx-lucchetto', "pianoCtxAzione('sblocca')", puoMod);
  else h += voce('Blocca questa cella (con motivo)', 'icx-lucchetto', "pianoCtxAzione('blocca')", puoMod && !!r);
  h += voce('Rimuovi cella', 'icx-cestino', "pianoCtxAzione('rimuovi')", puoMod && !!r);
  // ASS (assenza in attesa di certificato): il certificato lo registra l HR (anche senza il piano)
  h += voce(
    'Certificato ricevuto (ASS → malattia)',
    'icx-check',
    "pianoCtxAzione('certificato')",
    !!(r && r.codice === 'ASS' && typeof puoRegistrareCertificato === 'function' && puoRegistrareCertificato()),
  );
  // il certificato non arriva: l ASS resta ASS (0 ore) ma non giustificata (stesso permesso)
  h += voce(
    'Certificato non ricevuto (non giustificata)',
    'icx-check',
    "pianoCtxAzione('certificatoNo')",
    !!(r && r.codice === 'ASS' && typeof puoRegistrareCertificato === 'function' && puoRegistrareCertificato()),
  );
  h += voce('Storia della cella', 'icx-clipboard', "pianoCtxAzione('storia')", true);
  h += voce('Copia cella', 'icx-modifica', "pianoCtxAzione('copia')", !!r);
  h += voce(
    'Copia blocco selezionato',
    'icx-modifica',
    "pianoCtxAzione('copiaBlocco')",
    !!(window._pianoBlocco && window._pianoBlocco.completo),
  );
  h += voce('Incolla qui (Excel/blocco)', 'icx-refresh', "pianoCtxAzione('incolla')", puoMod);
  const nascN = _pianoNascosti();
  const conBlocco = !!(window._pianoBlocco && window._pianoBlocco.completo);
  h += voce('Nascondi riga (' + escP(nome.split(' ')[0]) + ')', 'icx-settings', "pianoCtxAzione('nascondiRiga')", true);
  h += voce(
    'Nascondi giorno ' + parseInt(dstr.split('-')[2]),
    'icx-settings',
    "pianoCtxAzione('nascondiGiorno')",
    true,
  );
  h += voce('Nascondi righe selezionate', 'icx-settings', "pianoCtxAzione('nascondiRigheSel')", conBlocco);
  h += voce('Nascondi giorni selezionati', 'icx-settings', "pianoCtxAzione('nascondiGiorniSel')", conBlocco);
  h += voce(
    'Mostra nascosti (' + (nascN.nomi.length + nascN.giorni.length) + ')',
    'icx-refresh',
    'pianoMostraNascosti()',
    nascN.nomi.length + nascN.giorni.length > 0,
  );
  h += voce('Stampa piano di ' + escP(nome.split(' ')[0]), 'icx-stampa', "pianoCtxAzione('stampa')", true);
  menu.innerHTML =
    '<div class="piano-ctx-head">' +
    escP(nome) +
    ' · ' +
    new Date(dstr + 'T12:00:00').toLocaleDateString('it-IT') +
    (r ? ' (' + escP(r.codice) + ')' : '') +
    '</div>' +
    h;
  menu.style.display = 'block';
  menu.style.left = Math.min(e.clientX, window.innerWidth - 230) + 'px';
  menu.style.top = Math.min(e.clientY, window.innerHeight - menu.offsetHeight - 10) + 'px';
}
function nascondiPianoCtx() {
  const menu = document.getElementById('piano-ctx');
  if (menu) menu.style.display = 'none';
}
// Tasto destro sul NOME del collaboratore: menu della riga (nascondi, stampa...)
function mostraPianoCtxNome(e, nome) {
  e.preventDefault();
  _pianoCtxSel = { nome: nome, data: _pianoMeseSel + '-01' };
  // stesso menu della cella, con i comandi di chiusura gia' registrati
  const menu = _pianoCtxElemento();
  const voce = (label, icona, azione, attiva) =>
    attiva
      ? '<div class="piano-ctx-item" onclick="' + azione + '"><i class="icx ' + icona + '"></i> ' + label + '</div>'
      : '';
  const nasc = _pianoNascosti();
  const conBlocco = !!(window._pianoBlocco && window._pianoBlocco.completo);
  let h = '';
  h += voce('Nascondi riga (' + escP(nome.split(' ')[0]) + ')', 'icx-settings', "pianoCtxAzione('nascondiRiga')", true);
  h += voce('Nascondi righe selezionate', 'icx-settings', "pianoCtxAzione('nascondiRigheSel')", conBlocco);
  h += voce(
    'Mostra nascosti (' + (nasc.nomi.length + nasc.giorni.length) + ')',
    'icx-refresh',
    'pianoMostraNascosti()',
    nasc.nomi.length + nasc.giorni.length > 0,
  );
  h += voce('Stampa piano di ' + escP(nome.split(' ')[0]), 'icx-stampa', "pianoCtxAzione('stampa')", true);
  menu.innerHTML = '<div class="piano-ctx-head">' + escP(nome) + '</div>' + h;
  menu.style.display = 'block';
  menu.style.left = Math.min(e.clientX, window.innerWidth - 230) + 'px';
  menu.style.top = Math.min(e.clientY, window.innerHeight - menu.offsetHeight - 10) + 'px';
}
// Blocca o sblocca UNA cella del piano. Bloccata significa: fuori dalla
// generazione della bozza, fuori da "cancella mese", non la prendono gli scambi
// turno ne' la ricerca coperture, e per cambiarla o cancellarla serve una
// conferma esplicita che mostra il motivo. Chi blocca, quando e perche' finisce
// nel Registro attivita, come per lo sblocco dei giorni chiusi.
async function pianoBloccaCella(nome, dstr, blocca) {
  if (!puoGestirePiano() && !isAdmin()) {
    toast('Non hai il permesso di modificare il piano');
    return;
  }
  if (!(await _pianoConsentiScrittura(dstr))) return;
  const r = _pianoRighe.find((x) => x.collaboratore === nome && x.data === dstr);
  if (!r && !blocca) return;
  const giorno = String(dstr).split('-').reverse().join('.');
  if (blocca) {
    // cella vuota: il blocco crea un congedo C (il giorno e' libero ma va
    // tenuto libero: visita, appuntamento). Scambi e coperture lo saltano.
    if (!r) {
      const motivoV = await chiediTesto(
        'Il giorno è vuoto: lo segno come congedo C bloccato.\n\n' +
          nome +
          ' \u00b7 ' +
          giorno +
          '\n\nPerché non si deve toccare? (es. visita medica, appuntamento)',
        '',
      );
      if (motivoV === null) return;
      const testoV = String(motivoV).trim();
      if (!testoV) {
        toast('Serve il motivo: senza, il blocco non si capisce');
        return;
      }
      try {
        const nuovo = await _pianoInserisciCella({
          collaboratore: nome,
          data: dstr,
          codice: 'C',
          protetto: true,
          generato: false,
          motivo_blocco: testoV,
          reparto_dip: _pianoReparto(),
          operatore: getOperatore(),
        });
        if (nuovo) _pianoRighe.push(Array.isArray(nuovo) ? nuovo[0] : nuovo);
        logAzione('Piano: cella bloccata', nome + ' ' + dstr + ' (C nuovo): ' + testoV);
        toast('Congedo C bloccato: ' + testoV);
        renderPiano();
      } catch (e) {
        toastErrore('Errore nel salvataggio del blocco: ' + (e.message || ''));
      }
      return;
    }
    const motivo = await chiediTesto(
      'Perché questa cella non si deve toccare?\n\n' +
        nome +
        ' \u00b7 ' +
        giorno +
        ' \u00b7 ' +
        (r.codice || '') +
        '\n\nEsempi: visita medica, appuntamento fissato, corso obbligatorio.\nIl motivo lo legge chi domani prova a cambiare il turno.',
      r.motivo_blocco || '',
    );
    if (motivo === null) return;
    const testo = String(motivo).trim();
    if (!testo) {
      toast('Serve il motivo: senza, il blocco non si capisce');
      return;
    }
    try {
      await _pianoAggiornaCella(r, {
        protetto: true,
        motivo_blocco: testo,
        operatore: getOperatore(),
        updated_at: new Date().toISOString(),
      });
      logAzione('Piano: cella bloccata', nome + ' ' + dstr + ' (' + (r.codice || '') + '): ' + testo);
      toast('Cella bloccata: ' + testo);
      renderPiano();
    } catch (e) {
      console.error('blocco cella', e);
      toastErrore('Blocco NON salvato: ' + ((e && e.message) || e));
      if (e && e.pianoConflitto) renderPiano();
    }
    return;
  }
  if (
    !(await chiediConferma(
      'Sbloccare questa cella?\n\n' +
        nome +
        ' \u00b7 ' +
        giorno +
        ' \u00b7 ' +
        (r.codice || '') +
        (r.motivo_blocco ? '\n\nEra bloccata per: ' + r.motivo_blocco : '') +
        '\n\nDa quel momento torna modificabile come le altre.',
    ))
  )
    return;
  try {
    await _pianoAggiornaCella(r, {
      protetto: false,
      motivo_blocco: null,
      operatore: getOperatore(),
      updated_at: new Date().toISOString(),
    });
    logAzione('Piano: cella sbloccata', nome + ' ' + dstr + (r.motivo_blocco ? ' (era: ' + r.motivo_blocco + ')' : ''));
    toast('Cella sbloccata');
    renderPiano();
  } catch (e) {
    console.error('sblocco cella', e);
    toastErrore('Sblocco NON salvato: ' + ((e && e.message) || e));
    if (e && e.pianoConflitto) renderPiano();
  }
}
async function pianoCtxAzione(azione) {
  nascondiPianoCtx();
  const sel = _pianoCtxSel;
  if (!sel) return;
  if (azione === 'modifica') {
    const tr = document.querySelector('#piano-content .piano-table tbody tr[data-nome="' + CSS.escape(sel.nome) + '"]');
    const cel = tr ? tr.querySelector('td[data-g="' + parseInt(sel.data.split('-')[2]) + '"]') : null;
    if (cel) pianoCellaInline(sel.nome, sel.data, cel);
    else pianoCellaPrompt(sel.nome, sel.data);
  } else if (azione === 'orario') pianoOrarioJG(sel.nome, sel.data);
  else if (azione === 'nota') _pianoNotaRapida(sel.nome, sel.data);
  else if (azione === 'commentoElimina') {
    (async () => {
      const r = _pianoRighe.find((x) => x.collaboratore === sel.nome && x.data === sel.data);
      if (!r || !(await chiediConferma('Eliminare il commento di ' + sel.nome + ' del ' + sel.data + '?'))) return;
      try {
        await _pianoAggiornaCella(r, {
          commento: null,
          operatore: getOperatore(),
          updated_at: new Date().toISOString(),
        });
        logAzione('Piano: commento eliminato', sel.nome + ' ' + sel.data);
        toast('Commento eliminato');
        renderPiano();
      } catch (e) {
        toastErrore('Commento NON eliminato: ' + ((e && e.message) || e));
        if (e && e.pianoConflitto) renderPiano();
      }
    })();
  } else if (azione === 'blocca' || azione === 'sblocca') {
    pianoBloccaCella(sel.nome, sel.data, azione === 'blocca');
  } else if (azione === 'colore') {
    // seleziona la cella e apre la palette in alto (stessa di Excel)
    const tr = document.querySelector('#piano-content .piano-table tbody tr[data-nome="' + CSS.escape(sel.nome) + '"]');
    const cel = tr ? tr.querySelector('td[data-g="' + parseInt(sel.data.split('-')[2]) + '"]') : null;
    if (cel) {
      _pianoBloccoPulisci();
      window._pianoBlocco = { tab: 'piano', t1: cel, t2: cel, completo: true };
      _pianoBloccoEvidenzia();
    }
    pianoColoriToggle();
  } else if (azione === 'nascondiRiga') pianoNascondiRighe([sel.nome]);
  else if (azione === 'nascondiGiorno') pianoNascondiGiorni([parseInt(sel.data.split('-')[2])]);
  else if (azione === 'nascondiRigheSel' || azione === 'nascondiGiorniSel') {
    const b = window._pianoBlocco;
    if (!b || !b.completo) return;
    if (azione === 'nascondiRigheSel') {
      const nomi = [
        ...new Set(
          _pianoBloccoCelle()
            .map((r) => (r[0] && r[0].closest('tr') ? r[0].closest('tr').dataset.nome : null))
            .filter(Boolean),
        ),
      ];
      if (nomi.length) pianoNascondiRighe(nomi);
      else toast('La selezione non è sulla griglia dei collaboratori');
    } else {
      // colonne non vicine (Cmd/Ctrl+clic sulle intestazioni): solo quei giorni
      let gg = typeof _pianoGiorniSelezionati === 'function' ? _pianoGiorniSelezionati() : null;
      if (!gg) {
        let g1 = parseInt(b.t1.dataset.g);
        let g2 = parseInt(b.t2.dataset.g);
        if (g1 > g2) [g1, g2] = [g2, g1];
        gg = [];
        for (let g = g1; g <= g2; g++) gg.push(g);
      }
      pianoNascondiGiorni(gg);
    }
  } else if (azione === 'stampa') stampaPianoCollaboratore(sel.nome);
  else if (azione === 'scambio') {
    _pianoCellaSel = { nome: sel.nome, data: sel.data };
    apriScambioTurno();
  } else if (azione === 'liberogiorno') {
    _pianoCellaSel = { nome: sel.nome, data: sel.data };
    apriCercaCambioLibero();
  } else if (azione === 'ristampaCambio') ristampaFoglioCambio(sel.nome, sel.data);
  else if (azione === 'esigenze') apriCambioEsigenze(sel.nome, sel.data);
  else if (azione === 'storia') pianoStoriaCella(sel.nome, sel.data);
  else if (azione === 'certificato') apriCertificatoRicevuto(sel.nome, sel.data);
  else if (azione === 'certificatoNo') apriCertificatoNonRicevuto(sel.nome, sel.data);
  else if (azione === 'copia') {
    const r2 = _pianoRighe.find((x) => x.collaboratore === sel.nome && x.data === sel.data);
    if (r2) navigator.clipboard.writeText(r2.codice).then(() => toast('Copiato: ' + r2.codice));
  } else if (azione === 'copiaBlocco') pianoCopiaBlocco();
  else if (azione === 'incolla') pianoIncollaDaClipboard(sel);
  else if (azione === 'rimuovi') {
    _pianoCellaSel = { nome: sel.nome, data: sel.data };
    if (
      await chiediConferma(
        'Rimuovere la cella di ' +
          sel.nome +
          ' del ' +
          new Date(sel.data + 'T12:00:00').toLocaleDateString('it-IT') +
          '?',
      )
    )
      rimuoviPianoCella(true);
  }
}

// Cambio per esigenze operative (come Turnivo): il turno della cella viene
// sostituito con un altro, con commento automatico "Ex <vecchio>" e PDF firma
function apriCambioEsigenze(nome, dstr) {
  const r = _pianoRighe.find((x) => x.collaboratore === nome && x.data === dstr);
  if (!r || !_pianoTurnoInfo(r.codice)) return;
  _pianoCtxSel = { nome: nome, data: dstr };
  const turni = _pianoTurniReparto().filter((t) => t.codice !== r.codice);
  const b = document.getElementById('pwd-modal-content');
  b.innerHTML =
    '<h3>Cambio per esigenze operative</h3><p style="margin-bottom:10px;font-size:var(--fs-md,.875rem)"><strong>' +
    escP(nome) +
    '</strong> · ' +
    new Date(dstr + 'T12:00:00').toLocaleDateString('it-IT') +
    ' · turno attuale: <strong>' +
    escP(r.codice) +
    '</strong></p>' +
    '<div class="field" style="text-align:left"><label>Nuovo turno</label><select id="esig-turno" style="width:100%;padding:10px">' +
    turni
      .map(
        (t) =>
          '<option value="' +
          escP(t.codice) +
          '">' +
          escP(t.codice) +
          ' (' +
          (t.ora_inizio || '').substring(0, 5) +
          '-' +
          (t.ora_fine || '').substring(0, 5) +
          ')' +
          (_pianoIdoneoAMano(nome, t) ? '' : ' · NON FORMATO') +
          '</option>',
      )
      .join('') +
    '</select></div>' +
    '<div class="field" style="text-align:left;margin-top:8px"><label>Motivazione</label><input type="text" id="esig-motivo" placeholder="Es: copertura cassa, evento speciale..."></div>' +
    '<div class="pwd-modal-btns" style="margin-top:14px"><button class="btn-modal-cancel" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">Annulla</button><button class="btn-modal-ok" onclick="confermaCambioEsigenze()">Cambia turno</button></div>';
  document.getElementById('pwd-modal').classList.remove('hidden');
}
// un cambio alla volta (il doppio click lo applicava due volte) e la generazione
// automatica aspetta finche e in corso
function confermaCambioEsigenze() {
  return unaVoltaSola('piano-cambio-esigenze', () => _pianoConScrittura(() => _confermaCambioEsigenzeEsegui()));
}
async function _confermaCambioEsigenzeEsegui() {
  const avvisoRete = !!window._sessioneScadutaAvvisata;
  const sel = _pianoCtxSel;
  const nuovo = (document.getElementById('esig-turno') || {}).value;
  const motivo = ((document.getElementById('esig-motivo') || {}).value || '').trim();
  document.getElementById('pwd-modal').classList.add('hidden');
  if (!sel || !nuovo) return;
  if (!(await _pianoConsentiScrittura(sel.data))) return; // giorno chiuso: stessa regola degli altri flussi
  const r = _pianoRighe.find((x) => x.collaboratore === sel.nome && x.data === sel.data);
  if (!r) return;
  if (r.codice === nuovo) return; // gia fatto (secondo click)
  if (
    r.motivo_blocco &&
    !(await chiediConferma('La cella è bloccata per: ' + r.motivo_blocco + '\n\nLa cambi lo stesso?'))
  )
    return;
  const vecchio = r.codice;
  // STESSE REGOLE DEL PIANO MANUALE: se il nuovo turno viola riposo 11h,
  // consecutivi o le altre regole, avviso + conferma e violazione a verbale
  let notaRegole = '';
  if (typeof _pianoAvvisaViolazioniCella === 'function') {
    const avvisi = await _pianoAvvisaViolazioniCella(sel.nome, sel.data, nuovo);
    _pianoAccompagnamentoAvviso([{ nome: sel.nome, data: sel.data, codice: nuovo }]).forEach((a) =>
      avvisi.push(a.testo),
    );
    if (avvisi.length) {
      if (
        !(await chiediConferma(
          'ATTENZIONE · ' +
            sel.nome +
            ' · ' +
            sel.data.split('-').reverse().join('.') +
            ':\n\n• ' +
            avvisi.join('\n• ') +
            '\n\nConfermi comunque il cambio per esigenze in ' +
            nuovo +
            '? La segnalazione resterà scritta nel commento della cella.',
          { titolo: 'Regole del piano', ok: 'Conferma comunque', attenzione: true },
        ))
      )
        return;
      notaRegole = 'Avviso: ' + avvisi.join(' · ') + ' · ';
    }
  }
  // la fotografia per Annulla si prende solo ora, dopo le conferme: una rinuncia non
  // lascia piu un passo vuoto
  const passo = _pianoUndoSnap('cambio per esigenze ' + sel.data);
  // SCRITTURA CONDIZIONATA: la cella deve essere ancora quella mostrata (sigla, protetta,
  // blocco). Prima si scriveva per numero di riga senza guardare: il turno messo da un
  // collega nel frattempo spariva sotto il cambio.
  let esito;
  try {
    esito = await _pianoScriviCelle([
      {
        collaboratore: sel.nome,
        data: sel.data,
        atteso: _pianoAttesoDi(r),
        dati: {
          codice: nuovo,
          protetto: true,
          commento: (
            notaRegole +
            (vecchio ? 'Ex ' + vecchio + ' - ' : '') +
            'cambio per esigenze operative - ' +
            getOperatore()
          ).substring(0, 400),
          operatore: getOperatore(),
          updated_at: new Date().toISOString(),
        },
      },
    ]);
  } catch (e) {
    _pianoUndoScarta(passo);
    console.error(e);
    _pianoErroreScrittura('Cambio per esigenze NON fatto: ', e, avvisoRete);
    return;
  }
  if (!esito.ok) {
    _pianoUndoScarta(passo);
    await _pianoAvvisaConflitti(esito.conflitti, 'Cambio per esigenze non fatto');
    return;
  }
  _pianoMemoriaDopo(esito.ops, esito.righe);
  logAzione('Piano: cambio per esigenze', sel.nome + ' ' + sel.data + ': ' + vecchio + ' -> ' + nuovo);
  toast('Turno cambiato: ' + vecchio + ' -> ' + nuovo);
  // incentivi: chi accetta il cambio prende i punti "Cambio turno
  // accettato", chi ha rifiutato si segna nello stesso popup
  if (typeof apriPopupCopertura === 'function') setTimeout(() => apriPopupCopertura(sel.nome, sel.data, 'cambio'), 400);
  // niente formulario: e' una decisione dell'operatore, basta il commento
  renderPiano();
}

// ================================================================
// MODIFICA RAPIDA STILE TURNIVO: click sulla cella = prompt in cui
// si scrive direttamente il codice (S22, V, C...). Vuoto = rimuovi.
// La finestra completa resta nel menu del tasto destro.
// ================================================================
// Salvataggio cella (regole Turnivo: vuoto elimina senza conferma, nessuna
// validazione del codice, commento conservato, cella protetta)
// CONTROLLO IMMEDIATO delle regole quando si scrive un turno A MANO:
// riposo minimo con il giorno prima e dopo, massimo di giorni consecutivi.
// Legge i giorni vicini dal database, quindi vale anche a cavallo di mese
// ACCOMPAGNAMENTO: chi e' segnato "accompagnato" in un gruppo (o copre da un
// altro settore con la spunta accompagnato) non deve restare DA SOLO in quel
// gruppo in un dato giorno. Simula uno o piu' cambi di cella insieme (override)
// e ritorna gli avvisi per il giorno. Usa il piano in memoria (_pianoRighe).
// righeGiorni (facoltativo): le celle dei giorni toccati quando sono fuori dal mese aperto
function _pianoAccompagnamentoAvviso(overrides, righeGiorni) {
  try {
    if (typeof _pianoRighe === 'undefined' || !overrides || !overrides.length) return [];
    const righe = righeGiorni || _pianoRighe;
    // solo i giorni toccati dai cambi
    const giorni = [...new Set(overrides.map((o) => o.data))];
    const avvisi = [];
    for (const dstr of giorni) {
      const g = parseInt(dstr.split('-')[2]);
      // stato del giorno dal piano, poi applico gli override
      const perNome = {};
      righe.forEach((r) => {
        if (String(r.data).substring(0, 10) === dstr) perNome[r.collaboratore] = r.codice;
      });
      overrides.forEach((o) => {
        if (o.data === dstr) perNome[o.nome] = o.codice || '';
      });
      // il conteggio per gruppo e chi resta solo lo calcola il motore puro
      const soli = PianoRegole.violazioniAccompagnamento({
        perNome: perNome,
        turnoDi: (c) => _pianoTurnoInfo(c),
        gruppoDi: (c) => {
          const t = _pianoTurnoInfo(c);
          return t ? (t.gruppo || '').toUpperCase() : '';
        },
        isAccompagnato: (nm, gr) => {
          // allievo nel giorno della sua formazione: mai da solo (controllo affiancamenti 11/12/2026);
          // la stessa regola di Controlla le regole (_pianoCellaAllievo: anche la nota FORMAZIONE
          // sulla cella; controllo 17/12/2026: prima bastava l affiancamento salvato)
          const cella = righe.find((r) => r.collaboratore === nm && r.data === dstr);
          if (cella && _pianoCellaAllievo(cella)) return true;
          const info = _pianoCollabInfo(nm);
          if (!info) return false;
          if (info.accompagnamento_settori && _pianoAccompagnamentoDi(info).includes(gr)) return true;
          const cop = _pianoCoperturaCfg(info);
          return !!(cop && cop.accompagnato);
        },
      });
      soli.forEach((a) =>
        avvisi.push({
          nome: a.nome,
          testo: 'resta da solo nel gruppo ' + a.gruppo + ' il ' + g + ' ma richiede accompagnamento',
        }),
      );
    }
    return avvisi;
  } catch (e) {
    return [];
  }
}
// orari (facoltativo): { ora_inizio, ora_fine } della cella nuova, per i codici di lavoro con
// l orario scritto sulla cella (JG, corsi): senza, il riposo e le ore non si potevano calcolare
async function _pianoAvvisaViolazioniCella(nome, dstr, codiceNuovo, orari) {
  try {
    const rigaNuova = Object.assign(
      { collaboratore: nome, data: dstr, codice: codiceNuovo },
      orari && orari.ora_inizio ? { ora_inizio: orari.ora_inizio, ora_fine: orari.ora_fine } : {},
    );
    const maxSett = _pianoOreSettimanaMax();
    const d0 = new Date(dstr + 'T12:00:00');
    const weekend = d0.getDay() === 0 || d0.getDay() === 6;
    const iso = (d) => d.toISOString().substring(0, 10);
    // dal 14 del mese prima a 14 giorni dopo la fine del mese: le regole di Valida
    // (settimane, serie, riposi) per tutto il mese della cella
    const da = new Date(dstr.substring(0, 7) + '-01T12:00:00');
    da.setDate(da.getDate() - 14);
    const fin = new Date(dstr.substring(0, 7) + '-01T12:00:00');
    fin.setMonth(fin.getMonth() + 1);
    fin.setDate(fin.getDate() + 13);
    const righe =
      (await secGet(
        'piano?collaboratore=eq.' +
          encodeURIComponent(nome) +
          '&data=gte.' +
          iso(da) +
          '&data=lte.' +
          iso(fin) +
          '&limit=200',
      )) || [];
    const mappa = {};
    const codPrec = {};
    righe.forEach((r) => {
      mappa[r.data] = r.codice;
      codPrec[r.data] = r.codice; // stato PRIMA della modifica, per i controlli sotto
    });
    if (codiceNuovo !== undefined) mappa[dstr] = codiceNuovo; // simulazione prima del salvataggio
    // CONGEDI DEDICATI ALLE VACANZE: le C (e i WD) messi prima e dopo un
    // periodo di vacanza servono al riposo previsto dalle regole. Scriverci
    // sopra un turno toglie quel riposo, quindi si avvisa.
    const avvisiExtra = [];
    // preferenze: solo diurni / solo notti / giorni di lavoro (a mano si puo, con avviso)
    const tPref = codiceNuovo ? _pianoTurnoInfo(codiceNuovo) : null;
    // le scelte valide quel giorno (anche in un mese passato: js/piano-scelte.js)
    const infoPref = (typeof pianoInfoIl === 'function' ? pianoInfoIl(nome, dstr) : _pianoCollabInfo(nome)) || {};
    if (tPref) {
      if (infoPref.solo_diurni && tPref.tipo === 'NOTTURNO') avvisiExtra.push('preferenza: solo turni diurni');
      if (infoPref.solo_notti && tPref.tipo !== 'NOTTURNO') avvisiExtra.push('preferenza: solo turni notturni');
      if (PianoRegole.fuoriDaiSoloTurni(infoPref, tPref.codice))
        avvisiExtra.push('preferenza: fa solo ' + PianoRegole.soloTurniDi(infoPref).join(', '));
      const dowP = new Date(dstr + 'T12:00:00').getDay();
      if (!PianoRegole.lavoraNelGiorno(infoPref, dowP))
        avvisiExtra.push('lavora solo ' + _pianoGiorniLavoroTesto(infoPref.giorni_lavoro) + ' (preferenza)');
      const dRel = (off) => {
        const d = new Date(dstr + 'T12:00:00');
        d.setDate(d.getDate() + off);
        return mappa[dataLocaleISO(d)];
      };
      if (!_pianoGiorniSettOk(nome, dstr, dRel))
        avvisiExtra.push(
          'oltre ' +
            _pianoMaxGiorniSettTutti(nome, dstr).max +
            ' giorni di lavoro nella settimana (' +
            (_pianoMaxGiorniSettTutti(nome, dstr).preferenza ? 'preferenza' : _PIANO_TESTO_DUE_RIPOSI) +
            ')',
        );
    }
    if (codiceNuovo && _pianoTurnoInfo(codiceNuovo) && !_pianoOperativoIl(nome, dstr))
      avvisiExtra.push(_pianoMotivoFuoriRapporto(nome, dstr) + ': quel giorno non e operativo');
    // DOMENICA LIBERA VALIDA (una delle 12): il cambio la toglie? Vale per la cella
    // di domenica e per il sabato che finirebbe oltre le 23
    if (weekend && codiceNuovo !== undefined) {
      const domPersa = _pianoDomenicaPersa(dstr, codiceNuovo, righe, nome);
      if (domPersa) avvisiExtra.push(await _pianoTestoDomenicaPersa(nome, domPersa));
    }
    const codOra = codPrec[dstr];
    if (
      codiceNuovo &&
      _pianoTurnoInfo(codiceNuovo) &&
      (codOra === 'C' || codOra === 'WD') &&
      _pianoCongediAttornoVacanze()
    ) {
      const info = _pianoCollabInfo(nome, dstr) || {};
      const pct = parseFloat(info.percentuale) || 1;
      const nPrima =
        (info.is_jolly ? parseInt(_pianoRegolaVal('c_prima_jolly')) : parseInt(_pianoRegolaVal('c_prima_fissi'))) || 1;
      const nDopo =
        parseInt(
          _pianoRegolaVal(pct >= 1 ? 'c_dopo_100' : pct >= 0.8 ? 'c_dopo_80' : pct >= 0.6 ? 'c_dopo_60' : 'c_dopo_40'),
        ) || 1;
      const nWd = parseInt(_pianoRegolaVal('wd_prima_vacanza')) || 0;
      const rel = (n) => {
        const d = new Date(dstr + 'T12:00:00');
        d.setDate(d.getDate() + n);
        return d.toISOString().substring(0, 10);
      };
      let dedicato = '';
      // vacanza che INIZIA nei giorni successivi: questo e' un congedo "prima"
      for (let k = 1; k <= nPrima + nWd && !dedicato; k++)
        if (codPrec[rel(k)] === 'V')
          dedicato = 'congedo previsto PRIMA delle vacanze (' + (codOra === 'WD' ? 'WD' : 'C') + ')';
      // vacanza che FINISCE nei giorni precedenti: congedo "dopo"
      for (let k = 1; k <= nDopo && !dedicato; k++)
        if (codPrec[rel(-k)] === 'V') dedicato = 'congedo di recupero DOPO le vacanze';
      if (dedicato)
        avvisiExtra.push(
          'questo giorno è un ' + dedicato + ': assegnandogli il turno ' + codiceNuovo + ' quel riposo viene tolto',
        );
    }
    // ore lavorate nella settimana lunedi-domenica (45.1): con la cella nuova
    if (maxSett && codiceNuovo !== undefined) {
      const lun = _pianoLunediDi(dstr);
      const sim = righe.filter((r) => String(r.data).substring(0, 10) !== dstr).concat([rigaNuova]);
      const s = _pianoSettimaneOltre(sim, maxSett).find((x) => x.lunedi === lun);
      if (s)
        avvisiExtra.push(
          'arriverebbe a ' +
            _pianoTestoOreSettimana(s) +
            ' lavorate nella settimana ' +
            _pianoGgMm(s.lunedi) +
            '-' +
            _pianoGgMm(s.domenica) +
            ' (max ' +
            maxSett +
            (_pianoSettimanaConNotturno() ? ' compreso il 10%' : ' da orologio') +
            ')',
        );
    }
    // riposo settimanale attorno alla domenica (35 / 47 ore): la settimana della cella,
    // solo se la modifica lo peggiora (una violazione gia presente non si ripete)
    if (codiceNuovo !== undefined) {
      const lun = _pianoLunediDi(dstr);
      const prima = _pianoRiposiSettimanali(righe).filter((x) => x.lunedi === lun);
      const sim2 = righe.filter((r) => String(r.data).substring(0, 10) !== dstr).concat([rigaNuova]);
      _pianoRiposiSettimanali(sim2)
        .filter((x) => x.lunedi === lun && !prima.some((y) => y.tipo === x.tipo && y.ore <= x.ore))
        .forEach((x) => avvisiExtra.push(_pianoTestoRiposo(x)));
    }
    // la logica riposo/consecutivi/idoneita' vive nel motore puro PianoRegole
    const tNuovo = codiceNuovo !== undefined ? _pianoTurnoInfo(codiceNuovo) : null;
    let vfz = null;
    if (tNuovo) {
      vfz = _pianoViolazioneFunzioneTurno(nome, tNuovo, new Date(dstr + 'T12:00:00').getDay(), false, dstr);
      if (vfz) avvisiExtra.push(vfz);
    }
    // REGOLE DI VALIDA sulla persona: le violazioni NUOVE che la scrittura creerebbe nel
    // mese (riposo con gli orari veri e JG, giorni di fila nei due sensi, riposo singolo
    // dopo 4 giorni, ore della settimana, ND del Diario, chi fa cosa). Prima qui c erano
    // riposo con l orario base del turno e giorni di fila: un JG 15-02 seguito da L1 alle 8
    // non dava avviso, Valida si. Domenica e giorni a settimana hanno gli avvisi sopra.
    if (codiceNuovo !== undefined) {
      const ymC = dstr.substring(0, 7);
      const primo = new Date(ymC + '-01T12:00:00');
      const dIdx = (k) => {
        const d = new Date(primo);
        d.setDate(d.getDate() + k - 1);
        return dataLocaleISO(d);
      };
      const perData = {};
      righe.forEach((r) => (perData[String(r.data).substring(0, 10)] = r));
      const ctxV = _pianoCtxViolazioni(ymC);
      const viol = (cod) =>
        _pianoViolazioniPersona(
          nome,
          ...(() => {
            const mese = [];
            const sett = [];
            for (let k = -13; k <= _pianoUltimoGiorno(ymC) + 14; k++) {
              const d = dIdx(k);
              const c = d === dstr ? cod : (perData[d] || {}).codice;
              if (!c) continue;
              const r = perData[d];
              // la cella nuova con il suo orario (corso, JG); le altre come sono
              const riga =
                d === dstr && cod === codiceNuovo && rigaNuova.ora_inizio
                  ? rigaNuova
                  : r && r.codice === c
                    ? r
                    : { collaboratore: nome, data: d, codice: c };
              sett.push(riga);
              if (d.startsWith(ymC)) mese.push(riga);
            }
            return [mese, sett];
          })(),
          ctxV,
        ).filter((v) => !/SOTTO il minimo|domenica|giorni di lavoro nella settimana/i.test(v.msg));
      const chiave = (v) => v.giorno + '|' + v.msg.replace(/[0-9]+([.,][0-9]+)?/g, '#');
      const prima = new Set(viol(codPrec[dstr] || '').map(chiave));
      viol(codiceNuovo || '')
        .filter((v) => !prima.has(chiave(v)))
        .forEach((v) => avvisiExtra.push(v.msg));
    }
    return avvisiExtra.concat(
      PianoRegole.violazioniCella({
        mappaGiorni: mappa,
        giorno: dstr,
        // riposo e giorni di fila li controllano ora le regole di Valida qui sopra
        minRiposo: 0,
        maxCons: 0,
        turnoDi: (c) => _pianoTurnoInfo(c),
        isLavoro: (c) => _pianoIsLavoro(c),
        // scritta a mano: un turno bloccato non da avviso, un reparto non formato si
        // con il motivo preciso gia detto sopra (riservato, livello...) niente avviso generico
        idoneo: tNuovo && !vfz ? _pianoIdoneoAMano(nome, tNuovo, dstr) : null,
        codiceNuovo: codiceNuovo,
      }),
    );
  } catch (e) {
    return [];
  }
}
// Testo dell'avviso per una sigla che non esiste: dice cosa e' stato rifiutato
// e, se c'e' una sigla del settore a una lettera di distanza, la propone.
function _pianoMessaggioSiglaSbagliata(codice) {
  const sigle = _pianoTurniReparto()
    .map((t) => t.codice)
    .concat(pianoCodiciCache.filter((c) => c.attivo !== false).map((c) => c.codice))
    .filter(Boolean);
  let vicina = '';
  if (typeof _levenshtein === 'function') {
    let best = 2;
    sigle.forEach((sg) => {
      const d = _levenshtein(String(sg).toUpperCase(), codice);
      if (d < best) {
        best = d;
        vicina = sg;
      }
    });
  }
  return (
    'Sigla o codice sbagliato: "' +
    codice +
    '" non esiste tra i turni e i codici speciali di ' +
    repartoLabel(_pianoReparto()) +
    ". La cella è rimasta com'era." +
    (vicina ? ' Forse intendevi "' + vicina + '"?' : '')
  );
}
// NON DISPONIBILITA (ND): la danno solo i JOLLY; i fissi non danno disponibilita, quindi
// per loro l ND non si scrive. Per un jolly si sceglie se e un ND normale (chiesto
// entro il 3 dal Diario o dato) o "chiamata ma non disponibile": allora la cella ha il
// commento "Ex <turno di prima> - chiamata ma non disponibile - operatore" e il modulo
// ND del mese lo riporta nelle osservazioni.
function _pianoEJolly(nome) {
  const info = _pianoCollabInfo(nome) || {};
  return !!(info.is_jolly || String(info.impiego || '').toLowerCase() === 'jolly');
}
async function pianoSalvaCella(nome, dstr, codice) {
  const cod = String(codice == null ? '' : codice)
    .trim()
    .toUpperCase();
  const prima = (_pianoRighe.find((x) => x.collaboratore === nome && x.data === dstr) || {}).codice || '';
  // FUORI DAL RAPPORTO (07.10, richiesta del titolare): dopo la fine del contratto (o prima
  // dell assunzione) la cella non si scrive piu, si puo solo svuotare; per scriverci si
  // cambia o si toglie la data (Gestione collaboratori > Disattiva, scheda > Storico HR)
  if (cod && typeof _pianoOperativoIl === 'function' && !_pianoOperativoIl(nome, dstr)) {
    toastErrore(
      nome +
        ': ' +
        _pianoMotivoFuoriRapporto(nome, dstr) +
        ', il ' +
        dstr.split('-').reverse().join('.') +
        ' non si modifica (si può solo svuotare la cella). Per cambiarlo: Gestione collaboratori > Disattiva (cambia o togli la data) o scheda > Storico HR.',
      9000,
    );
    return false;
  }
  if (cod !== 'ND' || prima === 'ND') return _pianoSalvaCellaBase(nome, dstr, codice);
  if (!_pianoEJolly(nome)) {
    toastErrore(
      nome + ' e fisso: i fissi non danno disponibilità, quindi l ND non si mette (vale solo per i jolly).',
      8000,
    );
    return false;
  }
  const sc = await chiediModulo(
    'ND a ' + nome + ' il ' + dstr.split('-').reverse().join('.') + (prima ? ' (oggi ' + prima + ')' : '') + '.',
    [
      {
        titolo: 'Tipo di non disponibilità',
        campi: [
          {
            id: 'tipo',
            tipo: 'scelta',
            valore: 'normale',
            opzioni: [
              { valore: 'normale', etichetta: 'Non disponibilità data dal collaboratore' },
              { valore: 'chiamata', etichetta: 'Chiamata ma non disponibile' },
            ],
          },
        ],
      },
    ],
    { titolo: 'Non disponibilità', ok: 'Salva' },
  );
  if (!sc) return false;
  if (sc.tipo !== 'chiamata') return _pianoSalvaCellaBase(nome, dstr, 'ND');
  return _pianoNdChiamata(nome, dstr);
}
// ND "chiamata ma non disponibile" (dal calendario o dalla Copertura malattia)
async function _pianoNdChiamata(nome, dstr) {
  if (!_pianoEJolly(nome)) {
    toastErrore(nome + ' e fisso: l ND vale solo per i jolly.');
    return false;
  }
  const r0 = _pianoRighe.find((x) => x.collaboratore === nome && x.data === dstr);
  const prima = r0 ? r0.codice : '';
  // la ND e il suo commento sono UNA operazione (un passo di Annulla)
  return _pianoOperazione(async () => {
    const ok = await _pianoSalvaCellaBase(nome, dstr, 'ND');
    if (ok === false) return false;
    return _pianoNdChiamataNota(nome, dstr, prima);
  });
}
async function _pianoNdChiamataNota(nome, dstr, prima) {
  // la cella e davvero ND? (es. sovrascrittura di una protetta annullata)
  const ora =
    (await secGet('piano?collaboratore=eq.' + encodeURIComponent(nome) + '&data=eq.' + dstr + '&codice=eq.ND')) || [];
  if (!ora.length) return false;
  const commento = 'Ex ' + (prima || '-') + ' - chiamata ma non disponibile - ' + getOperatore();
  try {
    await _pianoAggiornaCella(ora[0], { commento: commento, updated_at: new Date().toISOString() });
    logAzione('Piano: ND chiamata ma non disponibile', nome + ' ' + dstr + ' (era ' + (prima || 'vuoto') + ')');
    if (typeof ndSincronizzaPersona === 'function') await ndSincronizzaPersona(nome, dstr.substring(0, 7));
    renderPiano();
  } catch (e) {
    toastErrore('ND scritto, ma il commento non è stato salvato: ' + (e.message || e));
  }
  return true;
}
// scrittura a mano in corso: la generazione automatica aspetta che finisca (anche se e
// ferma su una conferma), cosi mese, settore e celle in memoria restano quelli giusti
function _pianoSalvaCellaBase(nome, dstr, codice) {
  return _pianoConScrittura(() => _pianoSalvaCellaBaseEsegui(nome, dstr, codice));
}
async function _pianoSalvaCellaBaseEsegui(nome, dstr, codice) {
  const avvisoRete = !!window._sessioneScadutaAvvisata;
  if (!puoGestirePiano()) return false;
  // giorno chiuso: si procede solo con lo sblocco motivato
  if (!(await _pianoConsentiScrittura(dstr))) return false;
  // le sigle si possono scrivere in minuscolo: nel piano restano sempre MAIUSCOLE
  codice = String(codice == null ? '' : codice)
    .trim()
    .toUpperCase();
  // sigla inesistente (né turno né codice speciale) = errore, niente salvataggio
  // (solo a config caricata: con le cache vuote non si blocca nulla).
  // L'avviso e' rosso, resta a lungo e propone la sigla piu' vicina: il
  // vecchio avviso scuro di due secondi in basso a destra passava inosservato
  // e l'operatore vedeva solo la cella tornare com'era.
  if (
    codice &&
    (pianoTurniCache.length || pianoCodiciCache.length) &&
    !_pianoTurnoInfo(codice) &&
    !_pianoCodiceInfo(codice)
  ) {
    toastErrore(_pianoMessaggioSiglaSbagliata(codice));
    return false;
  }
  const r = _pianoRighe.find((x) => x.collaboratore === nome && x.data === dstr);
  const attuale = r ? r.codice : '';
  // CODICE O TURNO DISATTIVATO (controllo 23/10/2026: TR disattivato si scriveva ancora a
  // mano senza avviso, mentre le Vacanze lo nascondevano): non si scrive piu. Le celle
  // che lo hanno gia restano come sono.
  if (codice && codice !== attuale) {
    const dis = _pianoSiglaDisattivata(codice);
    if (dis) {
      toastErrore(dis, 9000);
      return false;
    }
  }
  // ASS (assenza in attesa di certificato) a mano: solo sopra un turno, come dal Diario; la
  // M sopra un ASS passa da «Certificato ricevuto» (HR), che aggiorna anche Diario e Rapporto
  if (codice === 'ASS' && attuale !== 'ASS' && !_pianoTurnoInfo(attuale)) {
    toastErrore(
      'ASS (assenza in attesa di certificato) si scrive solo su un giorno con un turno: qui ' +
        (attuale || 'la cella è vuota') +
        '.',
      8000,
    );
    return false;
  }
  if (attuale === 'ASS' && (codice === 'M' || codice === 'M1')) {
    toastErrore(
      nome +
        ': l’ASS diventa malattia con «Certificato ricevuto» (tasto destro sulla cella, permesso Storico HR · modificare), che aggiorna anche Diario e Rapporto.',
      9000,
    );
    return false;
  }
  // CELLA PROTETTA: sovrascriverla e' possibile, ma si dice chiaramente cosa si
  // sta sostituendo. Le protette sono il piano consolidato, le vacanze e le
  // assenze confermate: non devono cambiare per un clic distratto.
  _pianoCellaSel = { nome: nome, data: dstr };
  // codici con orario personalizzato (es. JG): chiedi inizio e fine
  let orarioJG = null;
  const csOr = codice ? _pianoCodiceInfo(codice) : null;
  if (csOr && csOr.richiede_orario) {
    // una o piu fasce (es. 10:00-12:00 e 19:00-03:00)
    const prima = r && r.codice === codice ? _pianoFasceRiga(r) : [];
    const blF = window._pianoScritturaBlocco;
    const fasce =
      blF && blF.fasce
        ? blF.fasce
        : await _pianoChiediFasce(
            'Orario ' + codice,
            'Orario del ' + codice + ' di ' + nome + ' il ' + dstr.split('-').reverse().join('.'),
            prima.length ? prima : [{ da: '10:00', a: '18:00' }],
          );
    if (fasce === null) return;
    if (!fasce.length) {
      toast('Scrivi almeno una fascia (dalle - alle)');
      return;
    }
    if (blF) blF.fasce = fasce; // stesso orario per tutte le celle del blocco
    orarioJG = _pianoCampiFasce(fasce);
  }
  // REGOLE ANCHE A MANO: controllo prima di salvare (riposo minimo e
  // consecutivi, anche a cavallo di mese); se si conferma comunque, la
  // violazione resta scritta nel commento della cella
  let commentoRegole = '';
  if (codice) {
    // UN SOLO AVVISO con tutto quello che l'operatore deve sapere: prima le
    // regole (non formato, riposo, consecutivi, accompagnamento), poi la nota
    // sulla cella protetta. Prima erano due finestre in fila e la prima
    // copriva la seconda: si leggeva "protetto" e non si vedeva "non formato".
    // anche i codici di lavoro che non sono turni (JG, corsi, U) con il loro orario: contano
    // come lavoro per riposo, giorni di fila e ore (prima a mano passavano senza controllo)
    const avvisi =
      _pianoTurnoInfo(codice) || (_pianoIsLavoro(codice) && codice !== 'ND')
        ? await _pianoAvvisaViolazioniCella(nome, dstr, codice, orarioJG)
        : [];
    if (_pianoTurnoInfo(codice))
      _pianoAccompagnamentoAvviso([{ nome: nome, data: dstr, codice: codice }]).forEach((a) => avvisi.push(a.testo));
    // le celle scritte a mano (un turno qualunque) non chiedono conferma: protette lo sono
    // solo per la bozza. La conferma resta per piano consolidato, vacanze, assenze e blocchi
    const protetta = !!(r && r.protetto && codice !== attuale && !_pianoCellaSoloAMano(r));
    const blocco = window._pianoScritturaBlocco;
    if (blocco && (avvisi.length || protetta)) {
      // SCRITTURA SU PIU CELLE: la conferma e una sola, data prima (con le protette
      // contate); le segnalazioni restano nel commento e si elencano alla fine
      if (avvisi.length) {
        commentoRegole = 'ATTENZIONE: ' + avvisi.join(' \u00b7 ');
        blocco.avvisi.push(nome + ' ' + dstr.split('-').reverse().join('.') + ': ' + avvisi.join(' \u00b7 '));
      }
    } else if (avvisi.length || protetta) {
      const righe = avvisi.slice();
      if (protetta) righe.push(_pianoDescriviProtetta(r) + ': la stai sostituendo');
      if (
        !(await chiediConferma(
          '\u26a0 ATTENZIONE \u00b7 ' +
            nome +
            ' \u00b7 ' +
            dstr.split('-').reverse().join('.') +
            (attuale ? ' \u00b7 da ' + attuale + ' a ' + codice : ' \u00b7 ' + codice) +
            ':\n\n\u2022 ' +
            righe.join('\n\u2022 ') +
            '\n\nConfermi comunque il turno ' +
            codice +
            '?' +
            (avvisi.length ? ' La segnalazione resterà scritta nel commento della cella.' : ''),
          // avviso di regola: fuoco su Annulla e Invio non attivo subito (chi scrive in fila
          // non lo conferma senza leggerlo)
          { titolo: avvisi.length ? 'Regole del piano' : 'Cella protetta', ok: 'Conferma comunque', attenzione: true },
        ))
      )
        return false;
      if (avvisi.length) commentoRegole = 'ATTENZIONE: ' + avvisi.join(' \u00b7 ');
    }
  }
  // la fotografia per Annulla si prende solo ora, dopo le conferme: una rinuncia
  // non lascia piu un passo vuoto (che svuotava anche Ripristina)
  if (codice && codice === attuale) return;
  const passo = window._pianoScritturaBlocco
    ? null
    : _pianoUndoSnap('modifica cella ' + _cognomeDi(nome) + ' ' + dstr.substring(8));
  // SCRITTURA CONDIZIONATA: la cella deve essere ancora quella che si vedeva (sigla,
  // protetto, blocco). Se un collega l ha cambiata o svuotata non si scrive niente, si
  // dice chi e cosa e si ricarica; nessun passo di Annulla e niente nel Registro.
  // Prima la modifica per numero di riga arrivava a vuoto e il Registro diceva lo stesso
  // "Piano modificato".
  const rep0 = _pianoReparto();
  let op;
  if (!codice) {
    if (!r) {
      _pianoUndoScarta(passo);
      return;
    }
    op = { collaboratore: nome, data: dstr, atteso: _pianoAttesoDi(r), dati: null };
  } else {
    const dati = {
      codice: codice,
      protetto: true,
      generato: false,
      ora_inizio: orarioJG ? orarioJG.ora_inizio : null,
      ora_fine: orarioJG ? orarioJG.ora_fine : null,
      fasce: orarioJG ? orarioJG.fasce : null,
      operatore: getOperatore(),
    };
    if (r) {
      dati.updated_at = new Date().toISOString();
      // la malattia scioglie il blocco con motivo: il giorno non e' piu' "da tenere libero"
      if (r.motivo_blocco && (codice === 'M' || codice === 'M1' || codice === 'I' || codice === 'ASS'))
        dati.motivo_blocco = null;
      if (commentoRegole) dati.commento = (commentoRegole + (r.commento ? ' · ' + r.commento : '')).substring(0, 400);
      // malattia scritta a mano sopra una sigla: stessa nota della malattia dal Diario
      // ("Ex R23 - operatore"), cosi togliendo la malattia la sigla torna, e com era la
      // cella (bozza o a mano, protetta, nota, blocco) resta in prima_malattia
      // (anche l ASS, assenza in attesa di certificato: il turno torna togliendola)
      const eM = (c) => c === 'M' || c === 'M1' || c === 'ASS';
      if (eM(codice) && attuale && !eM(attuale)) {
        dati.commento = ('Ex ' + attuale + ' - ' + getOperatore()).substring(0, 400);
        if (r.prima_malattia !== undefined) dati.prima_malattia = _pianoPrimaMalattiaDi(r);
        // (anche la cella di chi copriva: cambiata a mano, com era prima non vale piu)
      } else if (!eM(codice) && r.prima_malattia) dati.prima_malattia = null;
    } else {
      dati.commento = commentoRegole ? commentoRegole.substring(0, 400) : null;
      dati.reparto_dip = rep0;
    }
    // chi copriva un malato e non lavora piu quel giorno: la nota lo dice
    if (r && !dati.commento) Object.assign(dati, _pianoNotaCopreFinita(r, codice, getOperatore()));
    op = { collaboratore: nome, data: dstr, atteso: _pianoAttesoDi(r), dati: dati };
  }
  // MALATTIA TOLTA CHE UN COLLEGA COPRIVA (decisione del titolare 15.10): «Rimetto il turno a
  // X e tolgo la copertura a Y?». Sì = malato e sostituti tornano come prima della malattia
  // nella STESSA scrittura (un passo di Annulla); No = si scrive solo questa cella.
  const opsCop = _pianoOpsCopertoFinito(r, codice);
  if (
    _pianoCodiceAssenteTurno(attuale) &&
    !_pianoCodiceAssenteTurno(codice) &&
    !window._pianoScritturaBlocco &&
    typeof _pianoOpsTogliCopertura === 'function'
  ) {
    let cop = { ops: [] };
    try {
      cop = await _pianoOpsTogliCopertura(nome, [dstr]);
    } catch (e) {
      /* senza lettura: si scrive solo la cella */
    }
    if (cop.ops.length) {
      const sotto = _pianoSiglaSottoMalattia(r);
      const ritorno = codice || sotto;
      const si = await chiediConferma(
        _pianoTestoTogliCopertura(nome, ritorno ? [{ data: dstr, codice: ritorno }] : [], cop),
        {
          titolo: (attuale === 'ASS' ? 'Assenza' : 'Malattia') + ' tolta: copertura',
          ok: 'Sì, rimetti com’era',
          annulla: 'No, resta la copertura',
        },
      );
      if (si) {
        // cella cancellata o riscritta con la sigla di prima: torna com era prima della malattia
        if ((!codice || codice === sotto) && sotto && r)
          op.dati = Object.assign(_pianoRitornoDaMalattia(r, sotto), {
            operatore: getOperatore(),
            updated_at: new Date().toISOString(),
          });
        cop.ops.forEach((o) => opsCop.push(o));
      }
    }
  }
  let esito;
  try {
    esito = await _pianoScriviCelle([op].concat(opsCop));
  } catch (e) {
    _pianoUndoScarta(passo);
    console.error(e);
    const blE = window._pianoScritturaBlocco;
    if (blE) blE.errori = (blE.errori || []).concat([nome + ' ' + dstr.split('-').reverse().join('.')]);
    if (!blE || !blE.erroreDetto) _pianoErroreScrittura('Piano NON salvato: ', e, avvisoRete);
    if (blE) blE.erroreDetto = true;
    return false;
  }
  if (!esito.ok) {
    _pianoUndoScarta(passo);
    const blC = window._pianoScritturaBlocco;
    if (blC) {
      blC.conflitti = (blC.conflitti || []).concat(esito.conflitti);
      return false;
    }
    await _pianoAvvisaConflitti(esito.conflitti);
    return false;
  }
  _pianoMemoriaDopo(esito.ops, esito.righe);
  try {
    if (!codice) {
      logAzione('Piano: turno rimosso', nome + ' ' + dstr + ' (era ' + attuale + ')');
      await _pianoFestiviPersiDopo(nome, [{ data: dstr, codice: attuale }]);
      // era una malattia: proposta di toglierla anche dal Diario (o l assenza ASS)
      if (attuale === 'M' || attuale === 'M1') await _pianoMalattiaViaDiario(nome, [dstr]);
      else if (attuale === 'ASS') await _pianoMalattiaViaDiario(nome, [dstr], { codice: 'ASS' });
      if (!window._pianoScritturaBlocco) renderPiano();
      return;
    }
    logAzione('Piano modificato', nome + ' ' + dstr + ' → ' + codice);
    // festivo con diritto al recupero che non si lavora piu (turno tolto): un CGF
    // anticipato nel mese non spetta piu, si propone di trasformarlo in C
    await _pianoFestiviPersiDopo(nome, [{ data: dstr, codice: attuale }], codice);
    const bloccoFine = window._pianoScritturaBlocco;
    if (bloccoFine) {
      // scrittura su piu celle: Diario, ridisegno e formazione una volta sola alla fine
      if (codice === 'M' || codice === 'M1' || codice === 'ASS') {
        if (attuale === 'CGF' && typeof _pianoRimettiCgf === 'function') await _pianoRimettiCgf(nome, dstr);
        (bloccoFine.malattie[nome] = bloccoFine.malattie[nome] || []).push({ data: dstr, prima: attuale });
      } else if (attuale === 'M' || attuale === 'M1')
        (bloccoFine.viaMalattia[nome] = bloccoFine.viaMalattia[nome] || []).push(dstr);
      else if (attuale === 'ASS') {
        bloccoFine.viaAss = bloccoFine.viaAss || {};
        (bloccoFine.viaAss[nome] = bloccoFine.viaAss[nome] || []).push(dstr);
      }
      const gNFb = _pianoGruppoNonFormato(nome, codice, '');
      if (gNFb) bloccoFine.nonFormati.push(nome + ' (' + gNFb + ')');
      bloccoFine.scritte++;
      return;
    }
    // M scritta a mano nel piano: proposta di registrarla nel Rapporto e nel Diario,
    // cosi' piano, Rapporto, Diario e scheda collaboratore restano allineati
    if (codice === 'M' || codice === 'M1') {
      // il giorno era un CGF: il recupero non e goduto, si propone un giorno sostitutivo
      if (attuale === 'CGF' && typeof _pianoRimettiCgf === 'function') await _pianoRimettiCgf(nome, dstr);
      const nDia = await _pianoMalattiaNelDiario(nome, dstr, dstr, true, attuale);
      if (nDia) toast('Malattia registrata anche nel Rapporto e nel Diario: conta nella scheda di ' + nome);
    } else if (codice === 'ASS') {
      // ASS a mano: l assenza (attesa certificato) anche nel Rapporto e nel Diario
      const nDiaA = await _pianoMalattiaNelDiario(nome, dstr, dstr, true, attuale, 'ASS');
      if (nDiaA) toast('Assenza (attesa certificato) registrata anche nel Rapporto e nel Diario di ' + nome);
    } else if (attuale === 'M' || attuale === 'M1') {
      // la M e' stata sovrascritta con un turno: il giorno non e' piu' malattia
      await _pianoMalattiaViaDiario(nome, [dstr]);
    } else if (attuale === 'ASS') {
      await _pianoMalattiaViaDiario(nome, [dstr], { codice: 'ASS' });
    }
    await renderPiano();
    // M SOPRA UN TURNO: il turno resta scoperto. Si propone subito chi lo copre (segnalazione
    // del titolare 15.10: la M arrivava al malato, al sostituto niente)
    if ((codice === 'M' || codice === 'M1' || codice === 'ASS') && _pianoTurnoInfo(attuale))
      _pianoAvvisoCopertura(nome, dstr, dstr);
    else if (window._copAvvisi && window._copAvvisi[nome]) _pianoAvvisoCoperturaAggiorna(nome);
    // rivalidazione del mese se era attiva (tutte le altre regole)
    if (_pianoViolLista !== null) {
      const rv = _pianoCalcolaViolazioni();
      _pianoViolCelle = rv.celle;
      _pianoViolLista = rv.lista.sort((a, b) => a.nome.localeCompare(b.nome) || a.giorno - b.giorno);
      _pianoRenderViolazioni();
    }
    // formazione: avvisa se il collaboratore non risulta formato per il settore
    const gNF = _pianoGruppoNonFormato(nome, codice, '');
    if (gNF) setTimeout(() => _pianoProponiCertificazione(nome, gNF), 300);
  } catch (e) {
    // la cella e scritta: qui si ferma solo il seguito (Diario, festivi, formazione)
    console.error(e);
    toastErrore('Turno salvato, ma il seguito non è riuscito: ' + ((e && e.message) || e));
  }
}
async function pianoCellaPrompt(nome, dstr) {
  // usato dal menu contestuale quando la cella non è raggiungibile
  if (!puoGestirePiano()) return;
  const g = parseInt(dstr.split('-')[2]);
  const r = _pianoRighe.find((x) => x.collaboratore === nome && x.data === dstr);
  const v = await chiediTesto('Turno per giorno ' + g + ' (vuoto per rimuovere):', r ? r.codice : '');
  if (v === null) return;
  await pianoSalvaCella(nome, dstr, v.trim().toUpperCase());
}
// ORARIO DI UN JG (o di un altro codice con orario): dal piano importato dall Excel
// il JG arriva senza orario, con la nota della cella ("CORSO CONCIERGE DALLE 14:30
// ALLE 21:30", "INIZIO 9:45 C4"). Qui si aggiunge o corregge l orario; la sigla e
// la nota restano come sono. La nota si usa per proporre l orario.
// FASCE DEL JG (v409): fino a tre fasce nello stesso giorno (es. 10:00-12:00 e
// 19:00-03:00). Ritorna [{da, a}] in ordine, [] per togliere l orario, null se si annulla.
// Le fasce non si sovrappongono e stanno in 24 ore dall inizio della prima.
async function _pianoChiediFasce(titolo, testo, iniziali, nota) {
  const f = (iniziali || []).slice(0, 3);
  const gruppo = (i) => ({
    titolo: i === 0 ? 'Fascia 1' : 'Fascia ' + (i + 1) + ' (facoltativa)',
    nota: i === 0 ? nota || '' : i === 1 ? 'Se il JG esce e rientra (es. 19:00 - 03:00)' : '',
    campi: [
      {
        id: 'da' + i,
        etichetta: 'Dalle',
        valore: (f[i] && f[i].da) || '',
        segnaposto: i === 0 ? '10:00' : '',
        larghezza: 70,
      },
      {
        id: 'a' + i,
        etichetta: 'Alle',
        valore: (f[i] && f[i].a) || '',
        segnaposto: i === 0 ? '18:00' : '',
        larghezza: 70,
      },
    ],
  });
  const v = await chiediModulo(testo, [gruppo(0), gruppo(1), gruppo(2)], { titolo: titolo, ok: 'Salva' });
  if (!v) return null;
  const norma = (x) => {
    const t = String(x || '')
      .trim()
      .replace('.', ':');
    if (!t) return '';
    const m = t.match(/^(\d{1,2})(?::(\d{2}))?$/);
    if (!m || parseInt(m[1]) > 24 || parseInt(m[2] || '0') > 59) return null;
    return String(parseInt(m[1]) % 24).padStart(2, '0') + ':' + (m[2] || '00');
  };
  const out = [];
  for (let i = 0; i < 3; i++) {
    const da = norma(v['da' + i]);
    const a = norma(v['a' + i]);
    if (da === null || a === null) {
      toast('Fascia ' + (i + 1) + ': orario non valido (usa hh:mm, es. 09:45)');
      return null;
    }
    if (!da && !a) continue;
    if (!da || !a || da === a) {
      toast('Fascia ' + (i + 1) + ': servono "dalle" e "alle" diversi');
      return null;
    }
    out.push({ da: da, a: a });
  }
  // in ordine e senza sovrapposizioni, entro 24 ore dall inizio della prima
  const min = (h) => parseInt(h.substring(0, 2)) * 60 + parseInt(h.substring(3, 5));
  let fine = null;
  let base = null;
  for (const x of out) {
    let s = min(x.da);
    if (base == null) base = s;
    while (fine != null && s < fine) s += 1440;
    let e = min(x.a);
    while (e <= s) e += 1440;
    // una fascia che comincia prima della fine della precedente passa al giorno dopo:
    // se cosi si va oltre le 24 ore, le fasce si sovrappongono o non sono in ordine
    if (e - base > 1440) {
      toast('Fasce non valide: in ordine, senza sovrapporsi, entro 24 ore (es. 10:00-12:00 e poi 19:00-03:00)');
      return null;
    }
    fine = e;
  }
  return out;
}
// campi della cella dalle fasce: inizio della prima, fine dell ultima, fasce se piu di una
function _pianoCampiFasce(fasce) {
  if (!fasce || !fasce.length) return { ora_inizio: null, ora_fine: null, fasce: null };
  return {
    ora_inizio: fasce[0].da,
    ora_fine: fasce[fasce.length - 1].a,
    fasce: fasce.length > 1 ? fasce : null,
  };
}
function _pianoOrarioDaNota(testo) {
  const t = String(testo || '').replace(/(\d)\.(\d{2})/g, '$1:$2');
  // ora con o senza minuti ("12" = 12:00), parole intere ("alle" non dentro "dalle")
  const ora = '(\\d{1,2}(?::\\d{2})?)';
  const piena = (x) => {
    if (!x) return '';
    const [h, m] = x.split(':');
    const hh = parseInt(h);
    return hh >= 0 && hh <= 24 ? String(hh).padStart(2, '0') + ':' + (m || '00') : '';
  };
  // piu fasce nella nota ("dalle 10 alle 12 e dalle 19 alle 3", "10:00-12:00 / 19:00-03:00")
  const tutte = [
    ...t.matchAll(new RegExp('\\bdalle\\s+(?:ore\\s+)?' + ora + '\\s+alle\\s+(?:ore\\s+)?' + ora + '\\b', 'gi')),
  ];
  const tutte2 = tutte.length > 1 ? tutte : [...t.matchAll(/(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})/g)];
  if (tutte2.length > 1) {
    const fasce = tutte2
      .slice(0, 3)
      .map((m) => ({ da: piena(m[1]), a: piena(m[2]) }))
      .filter((x) => x.da && x.a && x.da !== x.a);
    if (fasce.length > 1) return { ini: fasce[0].da, fin: fasce[fasce.length - 1].a, fasce: fasce };
  }
  const due =
    t.match(new RegExp('\\bdalle\\s+(?:ore\\s+)?' + ora + '\\s+alle\\s+(?:ore\\s+)?' + ora + '\\b', 'i')) ||
    t.match(/(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})/);
  if (due) {
    const a = piena(due[1]);
    const b = piena(due[2]);
    if (a && b && a !== b) return { ini: a, fin: b };
  }
  const ini = t.match(new RegExp('\\b(?:inizio|dalle)\\s+(?:ore\\s+)?' + ora + '\\b', 'i'));
  const fin = t.match(new RegExp('\\b(?:fine|alle|fino alle)\\s+(?:ore\\s+)?' + ora + '\\b', 'i'));
  const a = ini ? piena(ini[1]) : '';
  const b = fin ? piena(fin[1]) : '';
  return { ini: a, fin: b && b !== a ? b : '' };
}
async function pianoOrarioJG(nome, dstr) {
  if (!puoGestirePiano()) return;
  const r = _pianoRighe.find((x) => x.collaboratore === nome && x.data === dstr);
  if (!r) return;
  if (!(await _pianoConsentiScrittura(dstr))) return;
  const dalla = _pianoOrarioDaNota(r.commento);
  const attuali = _pianoFasceRiga(r);
  const proposte = attuali.length
    ? attuali
    : dalla.fasce || (dalla.ini || dalla.fin ? [{ da: dalla.ini || '', a: dalla.fin || '' }] : []);
  // una o piu fasce; tutte vuote = orario tolto
  const fasce = await _pianoChiediFasce(
    'Orario ' + r.codice,
    'Orario del ' +
      r.codice +
      ' di ' +
      nome +
      ' il ' +
      dstr.split('-').reverse().join('.') +
      (r.commento ? '\n\nNota: ' + r.commento : ''),
    proposte,
    !attuali.length && proposte.length ? 'Proposto dalla nota della cella' : '',
  );
  if (fasce === null) return;
  const campi = _pianoCampiFasce(fasce);
  try {
    // solo se la cella e ancora quella che si vede, sigla e orario (controllo 22/12/2026):
    // prima si scriveva per numero di riga, anche sopra il turno messo intanto da un collega
    const es = await _pianoScriviCelle([
      {
        collaboratore: nome,
        data: dstr,
        atteso: Object.assign(_pianoAttesoDi(r), { ora_inizio: r.ora_inizio || null, ora_fine: r.ora_fine || null }),
        dati: Object.assign({}, campi, { operatore: getOperatore(), updated_at: new Date().toISOString() }),
      },
    ]);
    if (!es.ok) {
      await _pianoAvvisaConflitti(es.conflitti, 'Orario non salvato');
      return;
    }
    _pianoMemoriaDopo(es.ops, es.righe);
    const testo = fasce.length ? _pianoFasceTesto(Object.assign({}, r, campi)) : '';
    logAzione('Piano: orario ' + r.codice, nome + ' ' + dstr + ' · ' + (testo || 'tolto'));
    toast(testo ? 'Orario salvato: ' + testo : 'Orario tolto');
    renderPiano();
  } catch (e) {
    toastErrore('Orario non salvato: ' + (e.message || ''));
  }
}
// Modifica INLINE (doppio clic, Invio/F2 o una sigla scritta sulla cella selezionata).
// opz.iniziale: il tasto premuto, che sostituisce la sigla (come Excel). In quel caso
// anche le frecce destra/sinistra confermano e spostano; con doppio clic o F2
// destra/sinistra muovono il cursore nel testo. Su/giu, Invio e Tab confermano sempre
// e passano alla cella vicina.
function pianoCellaInline(nome, dstr, el, opz) {
  opz = opz || {};
  if (window.event && window.event.shiftKey && window.event.type === 'dblclick') {
    pianoBloccoClick('piano', el);
    return;
  }
  if (!el) return;
  if (!puoGestirePiano()) {
    _pianoAvvisaSenzaPermesso();
    return;
  }
  // la cella sta ancora salvando la sigla di prima: si seleziona, e quello che si scrive
  // adesso va in coda e la riscrive appena il salvataggio e finito (prima si perdeva)
  if (el.querySelector('input[data-chiuso]')) {
    if (typeof _pianoSelezionaCella === 'function') _pianoSelezionaCella(el);
    return;
  }
  if (el.querySelector('input')) return;
  // JG senza orario (arrivato dall Excel): doppio clic o Invio = orario, la sigla resta.
  // Scrivendo una sigla invece si cambia il turno come sempre.
  if (!opz.iniziale) {
    const rJ = _pianoRighe.find((x) => x.collaboratore === nome && x.data === dstr);
    const csJ = rJ && rJ.codice ? _pianoCodiceInfo(rJ.codice) : null;
    if (csJ && csJ.richiede_orario && !rJ.ora_inizio) {
      if (typeof _pianoSelezionaCella === 'function') _pianoSelezionaCella(el);
      pianoOrarioJG(nome, dstr);
      return;
    }
  }
  // piu celle selezionate (opz.blocco): la selezione resta evidenziata mentre si scrive
  if (opz.blocco) {
  } else if (typeof _pianoSelezionaCella === 'function') _pianoSelezionaCella(el);
  else {
    _pianoBloccoPulisci();
    window._pianoBlocco = { tab: 'piano', t1: el, t2: el, completo: true };
  }
  const r = _pianoRighe.find((x) => x.collaboratore === nome && x.data === dstr);
  const attuale = r ? r.codice : '';
  const vecchio = el.innerHTML;
  el.innerHTML =
    '<input type="text" value="' +
    escP(attuale) +
    '" size="1" maxlength="' +
    _pianoLunghezzaSigla() +
    '" style="width:100%;min-width:0;box-sizing:border-box;border:1px solid #1a4a7a;border-radius:0;padding:0;margin:0;font:inherit;font-weight:700;text-transform:uppercase;text-align:center;background:transparent;color:inherit">';
  const inp = el.querySelector('input');
  inp.focus();
  if (opz.iniziale) {
    inp.value = opz.iniziale;
    inp.setSelectionRange(inp.value.length, inp.value.length);
  } else inp.select();
  const digitato = !!opz.iniziale;
  let chiuso = false;
  let dopo = null; // cella su cui spostarsi dopo la conferma
  const conferma = async () => {
    if (chiuso) return;
    chiuso = true;
    inp.dataset.chiuso = '1'; // campo finito: i tasti dopo vanno in coda, non qui dentro
    window._pianoCelleInSalvataggio = (window._pianoCelleInSalvataggio || 0) + 1;
    try {
      await _pianoCellaInlineConferma();
    } finally {
      window._pianoCelleInSalvataggio = Math.max(0, (window._pianoCelleInSalvataggio || 1) - 1);
      _pianoRiproduciTasti();
    }
  };
  const _pianoCellaInlineConferma = async () => {
    const v = inp.value.trim().toUpperCase();
    // SELEZIONE DI PIU CELLE (come Excel): la sigla va su tutte le celle selezionate
    if (opz.blocco) {
      el.innerHTML = vecchio;
      if (v) await pianoScriviSuSelezione(v, opz.blocco);
      return;
    }
    // la cella attiva passa subito alla destinazione: dopo il salvataggio il
    // ridisegno la ritrova (persona + giorno)
    if (dopo) {
      const trD = dopo.closest('tr[data-nome]');
      window._pianoCellaAttiva = {
        nome: trD ? trD.dataset.nome : '',
        g: dopo.dataset.g,
        ym: _pianoMeseSel,
        rep: _pianoReparto(),
      };
    }
    if (v === attuale) {
      el.innerHTML = vecchio;
      if (dopo && typeof _pianoVaiACella === 'function') _pianoVaiACella(dopo);
      return;
    }
    const ok = await pianoSalvaCella(nome, dstr, v);
    if (ok === false || el.querySelector('input')) {
      // rifiutata (o annullata): la cella torna com era e si va comunque sulla cella
      // scelta con Invio/Tab, cosi le sigle scritte in fila dopo finiscono sulla persona
      // giusta (prima restavano sulla cella di prima o andavano perse)
      if (el.querySelector('input')) el.innerHTML = vecchio;
      if (ok === false) {
        // la cella rifiutata lampeggia in rosso: si vede QUALE cella e' tornata indietro
        el.classList.remove('piano-cella-rifiutata');
        void el.offsetWidth;
        el.classList.add('piano-cella-rifiutata');
        setTimeout(() => el.classList.remove('piano-cella-rifiutata'), 1700);
      }
      if (dopo && dopo !== el && document.body.contains(dopo) && typeof _pianoVaiACella === 'function')
        _pianoVaiACella(dopo);
    }
  };
  const vicina = (dx, dy) => (typeof _pianoCellaVicina === 'function' ? _pianoCellaVicina(el, dx, dy) : null);
  inp.addEventListener('keydown', (e) => {
    e.stopPropagation();
    let mossa = null;
    if (e.key === 'Enter') mossa = [0, e.shiftKey ? -1 : 1];
    else if (e.key === 'Tab') mossa = [e.shiftKey ? -1 : 1, 0];
    else if (e.key === 'ArrowDown') mossa = [0, 1];
    else if (e.key === 'ArrowUp') mossa = [0, -1];
    else if (digitato && e.key === 'ArrowRight') mossa = [1, 0];
    else if (digitato && e.key === 'ArrowLeft') mossa = [-1, 0];
    if (mossa) {
      e.preventDefault();
      dopo = vicina(mossa[0], mossa[1]) || el;
      conferma();
    } else if (e.key === 'Escape') {
      chiuso = true;
      el.innerHTML = vecchio;
      if (typeof _pianoSelezionaCella === 'function') _pianoSelezionaCella(el);
    }
  });
  inp.addEventListener('click', (e) => e.stopPropagation());
  inp.addEventListener('blur', conferma);
}

// STORIA DELLA CELLA (menu del tasto destro): com e oggi la cella e, per chi vede
// lo Storico del Piano, tutte le modifiche registrate per quella persona e quel
// giorno (stessa regola di accesso della scheda Storico)
async function pianoStoriaCella(nome, dstr) {
  const dataIt = dstr.split('-').reverse().join('.');
  let r = null;
  try {
    r = ((await secGet('piano?collaboratore=eq.' + encodeURIComponent(nome) + '&data=eq.' + dstr + '&limit=1')) ||
      [])[0];
  } catch (e) {}
  const righe = [];
  if (r) {
    righe.push('Oggi: ' + r.codice + (r.ora_inizio && r.ora_fine ? ' ' + _pianoFasceTesto(r) : ''));
    if (r.updated_at || r.created_at)
      righe.push(
        'Ultima modifica: ' +
          new Date(r.updated_at || r.created_at).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }) +
          (r.operatore ? ' da ' + r.operatore : ''),
      );
    if (r.commento) righe.push('Nota: ' + r.commento);
    if (r.motivo_blocco) righe.push('Bloccata: ' + r.motivo_blocco);
    righe.push(
      r.generato ? 'Messa dalla bozza' : r.protetto ? 'Scritta a mano o confermata (protetta)' : 'Scritta a mano',
    );
  } else righe.push('Oggi: cella vuota');
  // STORICO DELLA CELLA (v408): ogni cambio registrato dal database, com era e com e
  // diventata, chi e quando (anche bozza, import, vacanze, Annulla)
  let esatte = null;
  try {
    esatte = await _rpcSicura('piano_storico_cella', { p_token: getOpToken(), p_collaboratore: nome, p_data: dstr });
  } catch (e) {
    esatte = null; // database senza la migrazione 20260901: resta il registro
  }
  if (esatte && esatte.length) {
    // il ripristino (Annulla, versioni) cancella e riscrive: le due righe dello stesso
    // operatore nello stesso momento sono un cambio solo ("S7 -> S1")
    const uniti = [];
    for (let i = 0; i < esatte.length; i++) {
      const x = esatte[i];
      const y = esatte[i + 1];
      if (
        y &&
        x.azione === 'nuova' &&
        y.azione === 'cancellata' &&
        (x.operatore || '') === (y.operatore || '') &&
        Math.abs(new Date(x.quando) - new Date(y.quando)) < 5000
      ) {
        uniti.push(Object.assign({}, x, { da: y.da }));
        i++;
      } else uniti.push(x);
    }
    esatte = uniti.filter((x) => (x.da || '') !== (x.a || '') || x.azione === 'modifica');
    righe.push('');
    righe.push('Cambi registrati (' + esatte.length + '):');
    esatte.forEach((x) =>
      righe.push(
        '\u2022 ' +
          new Date(x.quando).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }) +
          ' · ' +
          (x.operatore || '') +
          ' · ' +
          (x.da || 'vuota') +
          ' \u2192 ' +
          (x.a || 'vuota') +
          (x.ora_inizio && x.ora_fine
            ? ' ' + String(x.ora_inizio).substring(0, 5) + '-' + String(x.ora_fine).substring(0, 5)
            : '') +
          (x.motivo_blocco
            ? ' · lucchetto: ' + x.motivo_blocco
            : x.commento
              ? ' · ' + String(x.commento).substring(0, 80)
              : ''),
      ),
    );
  }
  if (
    !(esatte && esatte.length) &&
    (typeof pianoTabVisibile !== 'function' || pianoTabVisibile('storico') || isAdmin())
  ) {
    let log = [];
    try {
      log =
        (await secGet(
          'log_attivita?dettaglio=ilike.' +
            encodeURIComponent('*' + nome + '*') +
            '&dettaglio=ilike.' +
            encodeURIComponent('*' + dstr + '*') +
            '&order=created_at.desc&limit=60',
        )) || [];
    } catch (e) {}
    righe.push('');
    righe.push(
      log.length
        ? 'Modifiche registrate (' + log.length + '):'
        : 'Nessuna modifica registrata a mano per questo giorno.',
    );
    log.forEach((l) =>
      righe.push(
        '\u2022 ' +
          new Date(l.created_at).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }) +
          ' · ' +
          (l.operatore || '') +
          ' · ' +
          (l.azione || '') +
          ': ' +
          String(l.dettaglio || '').substring(0, 160),
      ),
    );
    righe.push('');
    righe.push('Le operazioni su tutto il mese (bozza, importazione, vacanze) sono nella scheda Storico.');
  }
  await mostraAvviso(righe.join('\n'), { titolo: 'Storia della cella · ' + nome + ' · ' + dataIt });
}

// PERCHE UNA CELLA E PROTETTA, in parole (controllo 23/10/2026: ogni cella scritta a mano
// diceva «piano consolidato, vacanza o assenza confermata», anche un turno qualunque)
const _PIANO_SIGLE_ASSENZA = ['M', 'M1', 'I', 'I1', 'ASS'];
function _pianoDescriviProtetta(r) {
  if (!r) return '';
  const c = String(r.codice || '').toUpperCase();
  if (r.motivo_blocco) return 'cella BLOCCATA per: ' + r.motivo_blocco;
  if (c === 'V' || String(r.commento || '').startsWith('Piano vacanze: ')) return 'vacanza (' + c + ')';
  if (_PIANO_SIGLE_ASSENZA.includes(c)) return 'assenza registrata (' + c + ')';
  if (r.generato) return 'congedo protetto messo dal programma (' + c + ')';
  if (!r.operatore) return 'piano consolidato (importato, ' + c + ')';
  return 'scritta a mano da ' + r.operatore + ' (' + c + ')';
}
// cella protetta solo perche scritta a mano: un turno o un congedo normale, senza blocco,
// che non e vacanza ne assenza ne importato (le altre chiedono conferma prima di cambiarle)
function _pianoCellaSoloAMano(r) {
  if (!r || !r.protetto || r.motivo_blocco || r.generato || !r.operatore) return false;
  const c = String(r.codice || '').toUpperCase();
  if (c === 'V' || c === 'ND' || _PIANO_SIGLE_ASSENZA.includes(c)) return false;
  if (String(r.commento || '').startsWith('Piano vacanze: ')) return false;
  return true;
}
// sigla disattivata: testo dell errore, '' se si puo scrivere. Un turno attivo di un altro
// settore resta valido (coperture: R22 delle Slots scritto nel Valet)
function _pianoSiglaDisattivata(codice) {
  const c = String(codice || '').toUpperCase();
  if (!c) return '';
  const turni = (typeof pianoTurniCache !== 'undefined' && pianoTurniCache) || [];
  const codici = (typeof pianoCodiciCache !== 'undefined' && pianoCodiciCache) || [];
  const tSi = turni.some((t) => String(t.codice).toUpperCase() === c && t.attivo !== false);
  const kSi = codici.some((k) => String(k.codice).toUpperCase() === c && k.attivo !== false);
  if (tSi || kSi) return '';
  if (codici.some((k) => String(k.codice).toUpperCase() === c))
    return (
      '«' +
      c +
      '» è un codice disattivato: non si scrive più nel piano. Per usarlo di nuovo riattivalo nella scheda Turni, codici speciali.'
    );
  if (turni.some((t) => String(t.codice).toUpperCase() === c))
    return (
      '«' +
      c +
      '» è un turno disattivato: non si scrive più nel piano. Per usarlo di nuovo riattivalo nella scheda Turni.'
    );
  return '';
}
// lunghezza massima del campo della cella: la sigla piu lunga fra turni e codici (prima 6
// fisso: ANTINCENDIO, 11 lettere, non si poteva scrivere)
function _pianoLunghezzaSigla() {
  let n = 6;
  ((typeof pianoTurniCache !== 'undefined' && pianoTurniCache) || [])
    .concat((typeof pianoCodiciCache !== 'undefined' && pianoCodiciCache) || [])
    .forEach((x) => (n = Math.max(n, String((x && x.codice) || '').length)));
  return n;
}

// SIGLE SCRITTE IN FILA (controllo 23/10/2026, D3 e D26): sigla, Invio, sigla, Invio...
// Mentre una cella si salva (rete, controllo delle regole) i tasti premuti NON vanno nel
// campo appena chiuso ne in una finestra comparsa nel frattempo: si mettono in coda e si
// ripetono, nello stesso ordine, quando il salvataggio e finito (sulla cella scelta con
// Invio o Tab). Prima finivano persi o sulla persona sbagliata.
const _pianoTastiCoda = [];
const _PIANO_TASTI_CODA = ['Enter', 'Tab', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Backspace', 'F2'];
function _pianoTastoDaAccodare(e) {
  if (!window._pianoCelleInSalvataggio) return false;
  if (e.ctrlKey || e.metaKey || e.altKey) return false;
  if (typeof _pianoTab !== 'undefined' && _pianoTab !== 'calendario') return false;
  if (document.querySelector('.finestra-velo')) return false; // la finestra ha i suoi tasti
  const t = e.target;
  // un campo vero aperto (ricerca, nota...): i tasti sono suoi
  if (t && t.closest && t.closest('input,textarea,select,[contenteditable="true"]') && !(t.dataset && t.dataset.chiuso))
    return false;
  return (e.key.length === 1 && /[0-9A-Za-z]/.test(e.key)) || _PIANO_TASTI_CODA.includes(e.key);
}
document.addEventListener(
  'keydown',
  (e) => {
    if (!e.isTrusted || !_pianoTastoDaAccodare(e)) return;
    e.preventDefault();
    e.stopPropagation();
    _pianoTastiCoda.push({ key: e.key, shiftKey: e.shiftKey });
  },
  true,
);
// avviso di regola aperto mentre la cella si salva (finestre.js): le sigle e gli Invio
// scritti nel frattempo vanno in coda e si scrivono dopo la risposta, nelle celle successive
window._finestraPassaTasto = (e) => {
  if (!window._pianoCelleInSalvataggio || e.ctrlKey || e.metaKey || e.altKey) return false;
  if (typeof _pianoTab !== 'undefined' && _pianoTab !== 'calendario') return false;
  if (!((e.key.length === 1 && /[0-9A-Za-z]/.test(e.key)) || e.key === 'Enter')) return false;
  _pianoTastiCoda.push({ key: e.key, shiftKey: e.shiftKey });
  return true;
};
// un clic su una cella mentre la cella di prima si salva: e una mossa come i tasti, entra in
// coda nello stesso ordine (prima il ridisegno dopo il salvataggio la riportava sulla cella
// scelta con Invio e la sigla scritta subito dopo finiva sulla persona sotto)
document.addEventListener(
  'mousedown',
  (e) => {
    if (!e.isTrusted || e.button !== 0 || !window._pianoCelleInSalvataggio) return;
    const td =
      e.target && e.target.closest
        ? e.target.closest('#piano-content table[data-seltab="piano"] td.piano-cella[data-g]')
        : null;
    const tr = td && td.closest('tr[data-nome]');
    if (!tr) return;
    _pianoTastiCoda.push({ cella: { nome: tr.dataset.nome, g: td.dataset.g } });
  },
  true,
);
let _pianoRiproduzioneTasti = false;
async function _pianoRiproduciTasti() {
  if (_pianoRiproduzioneTasti) return;
  _pianoRiproduzioneTasti = true;
  try {
    while (_pianoTastiCoda.length && !window._pianoCelleInSalvataggio) {
      if (document.querySelector('.finestra-velo')) {
        // una finestra si e aperta (es. dopo il salvataggio): la coda aspetta che si chiuda
        await new Promise((ok) => setTimeout(ok, 150));
        continue;
      }
      if (typeof _pianoTab !== 'undefined' && _pianoTab !== 'calendario') {
        // si e cambiata scheda: i tasti non si scrivono altrove, ma si dice quali erano
        const persi = _pianoTastiCoda
          .splice(0)
          .filter((x) => x.key)
          .map((x) => (x.key.length === 1 ? x.key.toUpperCase() : '⏎'));
        if (persi.some((k) => k !== '⏎'))
          toastErrore('Tasti non scritti (hai cambiato scheda prima che il piano li salvasse): ' + persi.join(' '));
        break;
      }
      const t = _pianoTastiCoda.shift();
      if (t.cella) {
        const td = typeof _pianoCellaDi === 'function' ? _pianoCellaDi(t.cella.nome, t.cella.g) : null;
        if (td && typeof _pianoVaiACella === 'function') _pianoVaiACella(td);
        continue;
      }
      const a = document.activeElement;
      const campo =
        a && a.tagName === 'INPUT' && a.closest && a.closest('td.piano-cella') && !(a.dataset && a.dataset.chiuso)
          ? a
          : null;
      if (campo && t.key.length === 1) {
        if (!campo.maxLength || campo.maxLength < 0 || campo.value.length < campo.maxLength)
          campo.value += t.key.toUpperCase();
        continue;
      }
      if (campo && t.key === 'Backspace') {
        campo.value = campo.value.slice(0, -1);
        continue;
      }
      const ev = new KeyboardEvent('keydown', { key: t.key, shiftKey: t.shiftKey, bubbles: true, cancelable: true });
      (campo || document.body).dispatchEvent(ev);
      await new Promise((ok) => setTimeout(ok, 0));
    }
  } finally {
    _pianoRiproduzioneTasti = false;
  }
}

// OPERATORE SENZA PERMESSO (controllo 23/10/2026): scrivere una sigla o fare doppio clic
// su una cella non faceva niente, senza una parola. Ora lo si dice (una volta ogni tanto).
let _pianoSenzaPermessoDetto = 0;
function _pianoAvvisaSenzaPermesso() {
  if (typeof puoGestirePiano !== 'function' || puoGestirePiano()) return false;
  if (Date.now() - _pianoSenzaPermessoDetto < 4000) return true;
  _pianoSenzaPermessoDetto = Date.now();
  toast(
    'Puoi solo vedere il piano: per scrivere nelle celle serve il permesso «Gestione piano» (Impostazioni › Visibilità e permessi).',
    6000,
  );
  return true;
}
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
  if (!(e.key.length === 1 && /[0-9A-Za-z]/.test(e.key)) && e.key !== 'Enter' && e.key !== 'F2' && e.key !== 'Delete')
    return;
  if (typeof _pianoTab === 'undefined' || _pianoTab !== 'calendario') return;
  if (e.target && e.target.closest && e.target.closest('input,textarea,select,[contenteditable="true"]')) return;
  if (document.querySelector('.finestra-velo')) return;
  const b = window._pianoBlocco;
  // una cella del calendario selezionata (anche se il ridisegno ha rifatto la tabella)
  if (!(b && b.tab === 'piano' && b.t1) && !window._pianoCellaAttiva) return;
  _pianoAvvisaSenzaPermesso();
});
document.addEventListener('dblclick', (e) => {
  const td = e.target && e.target.closest ? e.target.closest('#piano-content td.piano-cella[data-g]') : null;
  if (!td || td.hasAttribute('ondblclick') || !td.closest('tr[data-nome]')) return;
  _pianoAvvisaSenzaPermesso();
});

// CANC SU GIORNI CHIUSI (controllo 23/10/2026: prima «Cancellare?» e poi, per ogni giorno
// chiuso, il motivo): UNA finestra che dice cosa si cancella e chiede il motivo. Ritorna
// true se si procede (giorni sbloccati per dieci minuti, motivo nel registro).
async function _pianoCancellaConMotivo(testoDomanda, giorni) {
  const chiusi = [...new Set(giorni)].filter((d) => !_pianoGiornoScrivibile(d)).sort();
  if (!chiusi.length) return chiediConferma(testoDomanda);
  const it = (d) => String(d).split('-').reverse().join('.');
  if (!puoSbloccareGiorniChiusi()) {
    toast(
      'Giornate chiuse (' + chiusi.map(it).join(', ') + '): per correggerle serve il permesso "Giorni chiusi"',
      7000,
    );
    return false;
  }
  const motivo = await chiediTesto(
    testoDomanda +
      '\n\nGIORNATE CHIUSE: ' +
      chiusi.map(it).join(', ') +
      '\nIl piano dei giorni passati è un documento: scrivi il MOTIVO della correzione (obbligatorio, resta nel registro). I giorni resteranno sbloccati per dieci minuti.',
    '',
    { titolo: 'Cancellare celle di giorni chiusi', ok: 'Cancella' },
  );
  if (motivo === null || !String(motivo).trim()) {
    if (motivo !== null) toast('Cancellazione annullata: senza motivo il giorno resta chiuso');
    return false;
  }
  chiusi.forEach((d) => {
    _pianoSbloccati[d] = Date.now() + 10 * 60 * 1000;
    logAzione('Giorno chiuso sbloccato', d + ': ' + String(motivo).trim().substring(0, 200));
  });
  return true;
}

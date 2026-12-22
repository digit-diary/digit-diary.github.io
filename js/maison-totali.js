/**
 * Diario Collaboratori · Casino Lugano SA
 * © 2026 Suisse Prestige Sagl, Via Rinaldo Simen 18, 6900 Lugano, Svizzera. Tutti i diritti riservati.
 * Uso consentito solo con licenza (vedi il file LICENZA).
 * File: maison-totali.js
 * Maison: Totali del mese senza nomi (09/12/2026)
 */

// TOTALI DEL MESE SENZA NOMI (decisione del titolare 09/12/2026). La responsabile stampa ogni
// giorno la Maison (franchi, persone, buoni) e le serve il conto del mese; per privacy la
// cancellazione automatica toglie i nomi dei clienti dalle righe vecchie. Qui si sommano le
// righe con il nome e quelle senza (che hanno ancora data, franchi, persone, buoni e la
// categoria del cliente copiata quando il nome e stato tolto): giorno per giorno e per
// categoria, mai per cliente. Si vede nella pagina Maison e si stampa in PDF.
// Anche le Spese extra (ristoranti fuori, Seven...) hanno la stessa regola: a parte, per tipo
// (numero, persone scritte come «(N px)» nella descrizione, franchi), con e senza beneficiario.

// categoria della riga: quella del cliente (scheda clienti) finche c e il nome, poi quella
// copiata; senza scheda, la categoria del tipo di buono (Maison Unico, Buono Lounge...)
function _mtCategoria(r) {
  let cat = '';
  if (r.nome) {
    const b = typeof maisonClienteDi === 'function' ? maisonClienteDi(r.nome) : null;
    cat = b && b.categoria ? String(b.categoria).toLowerCase() : '';
  } else cat = String(r.categoria_cliente || '').toLowerCase();
  if (!cat && r.tipo_buono) cat = String(r.tipo_buono).toLowerCase();
  return cat;
}
function _mtVuoto() {
  return { righe: 0, px: 0, chf: 0, buoni: {} };
}
function _mtAggiungi(acc, r) {
  acc.righe++;
  acc.px += parseInt(r.px) || 0;
  acc.chf += parseFloat(r.costo || 0);
  if (r.tipo_buono) acc.buoni[r.tipo_buono] = (acc.buoni[r.tipo_buono] || 0) + _contaBuoniFromNote(r);
}
function _mtSpese() {
  const anon = typeof getSpeseAnonReparto === 'function' ? getSpeseAnonReparto() : [];
  return getSpeseReparto().concat(anon);
}
function _mtSpesaPx(r) {
  const m = String(r.descrizione || '').match(/\((\d+) px\)/);
  return m ? parseInt(m[1]) : 1;
}
// mesi con dati nel settore aperto (Maison e Spese extra, con e senza nomi), il piu recente primo
function maisonTotaliMesi() {
  const mesi = getMaisonReparto()
    .concat(getMaisonAnonReparto())
    .map((r) => String(r.data_giornata || '').substring(0, 7))
    .concat(_mtSpese().map((r) => String(r.data_spesa || '').substring(0, 7)));
  return [...new Set(mesi.filter(Boolean))].sort().reverse();
}
// Spese extra del mese per tipo: { tipi: [{ key, label, righe, px, chf }], totale, senzaNome }
function maisonTotaliSpeseMese(mese) {
  const perTipo = {};
  const totale = { righe: 0, px: 0, chf: 0 };
  let senzaNome = 0;
  _mtSpese()
    .filter((r) => String(r.data_spesa || '').startsWith(mese))
    .forEach((r) => {
      const k = r.tipo || 'altro';
      if (!perTipo[k]) perTipo[k] = { righe: 0, px: 0, chf: 0 };
      [perTipo[k], totale].forEach((a) => {
        a.righe++;
        a.px += _mtSpesaPx(r);
        a.chf += parseFloat(r.importo || 0);
      });
      if (!r.beneficiario) senzaNome++;
    });
  const etich = typeof SE_TIPI_LABEL !== 'undefined' ? SE_TIPI_LABEL : {};
  const ordine = Object.keys(etich);
  const pos = (k) => (ordine.indexOf(k) < 0 ? 99 : ordine.indexOf(k));
  const tipi = Object.keys(perTipo)
    .sort((a, b) => pos(a) - pos(b))
    .map((k) => Object.assign({ key: k, label: etich[k] || k }, perTipo[k]));
  return { tipi: tipi, totale: totale, senzaNome: senzaNome };
}
// { mese, giorni: [{ data, righe, px, chf, buoni }], categorie: [{ key, label, ... }], totale, colonne }
function maisonTotaliMese(mese) {
  const righe = getMaisonReparto()
    .concat(getMaisonAnonReparto())
    .filter((r) => String(r.data_giornata || '').startsWith(mese));
  const perGiorno = {};
  const perCat = {};
  const totale = _mtVuoto();
  let senzaNome = 0;
  righe.forEach((r) => {
    const d = r.data_giornata;
    if (!perGiorno[d]) perGiorno[d] = _mtVuoto();
    _mtAggiungi(perGiorno[d], r);
    const c = _mtCategoria(r);
    if (!perCat[c]) perCat[c] = _mtVuoto();
    _mtAggiungi(perCat[c], r);
    _mtAggiungi(totale, r);
    if (!r.nome) senzaNome++;
  });
  const ordineCat = maisonCategorie([]).map((c) => c.key);
  const categorie = Object.keys(perCat)
    .sort((a, b) => {
      const ia = a ? ordineCat.indexOf(a) : 999,
        ib = b ? ordineCat.indexOf(b) : 999;
      return (ia < 0 ? 500 : ia) - (ib < 0 ? 500 : ib) || a.localeCompare(b);
    })
    .map((k) => Object.assign({ key: k, label: k ? maisonCatLabel(k) : 'Senza categoria' }, perCat[k]));
  return {
    mese: mese,
    giorni: Object.keys(perGiorno)
      .sort()
      .map((d) => Object.assign({ data: d }, perGiorno[d])),
    categorie: categorie,
    totale: totale,
    colonne: buoniColonne(righe),
    senzaNome: senzaNome,
    spese: maisonTotaliSpeseMese(mese),
  };
}
function _mtMeseLabel(mese) {
  const p = String(mese || '').split('-');
  return p.length === 2 ? MESI_FULL[parseInt(p[1]) - 1] + ' ' + p[0] : '';
}
function _mtGiornoLabel(d) {
  return new Date(d + 'T12:00:00').toLocaleDateString('it-IT', { weekday: 'short', day: '2-digit', month: '2-digit' });
}
function renderMaisonTotaliMese() {
  const box = document.getElementById('maison-totali-mese');
  if (!box) return;
  const mesi = maisonTotaliMesi();
  const sel = document.getElementById('maison-totali-mese-sel');
  const scelto = sel && sel.value && mesi.includes(sel.value) ? sel.value : mesi[0] || '';
  if (!scelto) {
    box.innerHTML =
      '<p style="color:var(--muted);font-size:var(--fs-md,.875rem);margin:0">Nessuna registrazione Maison in questo settore.</p>';
    return;
  }
  const t = maisonTotaliMese(scelto);
  const th = (x, a) => '<th style="text-align:' + (a || 'center') + '">' + x + '</th>';
  const td = (x, a) => '<td style="text-align:' + (a || 'center') + '">' + x + '</td>';
  const riga = (nome, v, grassetto) =>
    '<tr' +
    (grassetto ? ' style="font-weight:700;background:var(--paper2,rgba(0,0,0,.03))"' : '') +
    '>' +
    td(nome, 'left') +
    td(v.righe) +
    td(v.px) +
    t.colonne.map((c) => td(v.buoni[c] || '')).join('') +
    td(fmtCHF(v.chf), 'right') +
    '</tr>';
  const testa = (prima) =>
    '<thead><tr>' +
    th(prima, 'left') +
    th('Registrazioni') +
    th('Persone') +
    t.colonne.map((c) => th(escP(c), 'center')).join('') +
    th('CHF', 'right') +
    '</tr></thead>';
  const tabella = (prima, righeHtml) =>
    '<div style="overflow:auto;margin-top:10px"><table class="piano-table" style="font-size:var(--fs-md,.875rem);min-width:520px;width:100%">' +
    testa(prima) +
    '<tbody>' +
    righeHtml +
    riga('Totale del mese', t.totale, true) +
    '</tbody></table></div>';
  box.innerHTML =
    '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">' +
    '<select id="maison-totali-mese-sel" aria-label="Mese dei totali" onchange="renderMaisonTotaliMese()" style="padding:6px 10px;border:1px solid var(--line);border-radius:2px;background:var(--paper);color:var(--ink)">' +
    mesi
      .map((m) => '<option value="' + m + '"' + (m === scelto ? ' selected' : '') + '>' + _mtMeseLabel(m) + '</option>')
      .join('') +
    '</select>' +
    '<button class="btn-export btn-export-pdf" onclick="esportaMaisonTotaliPDF()">PDF / Stampa</button>' +
    '<span style="color:var(--muted);font-size:var(--fs-sm,.8125rem)">' +
    fmtCHF(t.totale.chf) +
    ' CHF · ' +
    t.totale.px +
    ' persone · ' +
    t.colonne
      .filter((c) => t.totale.buoni[c])
      .map((c) => t.totale.buoni[c] + ' ' + escP(c))
      .join(' · ') +
    (t.senzaNome ? ' · ' + t.senzaNome + ' registrazioni con il nome già tolto' : '') +
    (t.spese.totale.righe ? ' · Spese extra ' + fmtCHF(t.spese.totale.chf) + ' CHF' : '') +
    '</span></div>' +
    '<h5 style="margin:14px 0 0">Per categoria</h5>' +
    tabella('Categoria', t.categorie.map((c) => riga(escP(c.label), c)).join('')) +
    '<h5 style="margin:14px 0 0">Giorno per giorno</h5>' +
    tabella('Giorno di gioco', t.giorni.map((g) => riga(_mtGiornoLabel(g.data), g)).join('')) +
    _mtSpeseHtml(t, th, td);
}
function _mtSpeseHtml(t, th, td) {
  const sp = t.spese;
  if (!sp.totale.righe) return '';
  const riga = (nome, v, grassetto) =>
    '<tr' +
    (grassetto ? ' style="font-weight:700;background:var(--paper2,rgba(0,0,0,.03))"' : '') +
    '>' +
    td(nome, 'left') +
    td(v.righe) +
    td(v.px) +
    td(fmtCHF(v.chf), 'right') +
    '</tr>';
  return (
    '<h5 style="margin:14px 0 0">Spese extra</h5>' +
    '<div style="overflow:auto;margin-top:10px"><table class="piano-table" style="font-size:var(--fs-md,.875rem);min-width:420px;width:100%">' +
    '<thead><tr>' +
    th('Tipo', 'left') +
    th('Registrazioni') +
    th('Persone') +
    th('CHF', 'right') +
    '</tr></thead><tbody>' +
    sp.tipi.map((x) => riga(escP(x.label), x)).join('') +
    riga('Totale spese extra', sp.totale, true) +
    '</tbody></table></div>' +
    '<p style="margin:10px 0 0;font-weight:700">Totale del mese, Maison e Spese extra: ' +
    fmtCHF(t.totale.chf + sp.totale.chf) +
    ' CHF</p>' +
    (sp.senzaNome
      ? '<p style="margin:4px 0 0;color:var(--muted);font-size:var(--fs-sm,.8125rem)">' +
        sp.senzaNome +
        ' spese extra con il nome già tolto</p>'
      : '')
  );
}
async function esportaMaisonTotaliPDF() {
  const sel = document.getElementById('maison-totali-mese-sel');
  const mese = (sel && sel.value) || maisonTotaliMesi()[0];
  if (!mese) {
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
  const t = maisonTotaliMese(mese);
  try {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF('portrait', 'mm', 'a4');
    const pw = doc.internal.pageSize.getWidth();
    let y = 14;
    identitaLogoPdf(doc, pw / 2, y, 40, 22.5, true);
    y += 28;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text('Costi Maison · Totali del mese', pw / 2, y, { align: 'center' });
    y += 7;
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100);
    doc.text(_mtMeseLabel(mese) + ' · ' + repartoLabel(currentReparto) + ' · ' + identita().azienda, pw / 2, y, {
      align: 'center',
    });
    y += 5;
    doc.setFontSize(8);
    doc.text(
      'Senza nomi: comprende anche i giorni a cui i nomi sono già stati tolti (Costi Maison e Spese extra).',
      pw / 2,
      y,
      {
        align: 'center',
      },
    );
    y += 7;
    doc.setTextColor(0);
    const testa = (prima) => [[prima, 'Registrazioni', 'Persone'].concat(t.colonne, ['CHF'])];
    const corpo = (v, nome) => [nome, v.righe, v.px, ...t.colonne.map((c) => v.buoni[c] || ''), fmtCHF(v.chf)];
    const piede = [corpo(t.totale, 'TOTALE')];
    const stile = {
      theme: 'grid',
      margin: { left: 16, right: 16 },
      showFoot: 'lastPage',
      headStyles: { fillColor: [26, 18, 8], halign: 'center' },
      footStyles: { fillColor: [245, 243, 238], textColor: [0, 0, 0], fontStyle: 'bold' },
      styles: { lineColor: [220, 215, 205], lineWidth: 0.15, fontSize: 8, cellPadding: 2.2, halign: 'center' },
      columnStyles: { 0: { halign: 'left', cellWidth: 44 }, [3 + t.colonne.length]: { halign: 'right' } },
      alternateRowStyles: { fillColor: [250, 247, 242] },
    };
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Per categoria', 16, y);
    doc.autoTable(
      Object.assign({}, stile, {
        startY: y + 2,
        head: testa('Categoria'),
        body: t.categorie.map((c) => corpo(c, c.label)),
        foot: piede,
      }),
    );
    y = doc.lastAutoTable.finalY + 9;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Giorno per giorno', 16, y);
    doc.autoTable(
      Object.assign({}, stile, {
        startY: y + 2,
        head: testa('Giorno di gioco'),
        body: t.giorni.map((g) => corpo(g, _mtGiornoLabel(g.data))),
        foot: piede,
      }),
    );
    if (t.spese.totale.righe) {
      y = doc.lastAutoTable.finalY + 9;
      if (y > doc.internal.pageSize.getHeight() - 40) {
        doc.addPage();
        y = 16;
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text('Spese extra', 16, y);
      const cs = (v, nome) => [nome, v.righe, v.px, fmtCHF(v.chf)];
      doc.autoTable(
        Object.assign({}, stile, {
          startY: y + 2,
          head: [['Tipo', 'Registrazioni', 'Persone', 'CHF']],
          body: t.spese.tipi.map((x) => cs(x, x.label)),
          foot: [cs(t.spese.totale, 'TOTALE SPESE EXTRA')],
          columnStyles: { 0: { halign: 'left', cellWidth: 44 }, 3: { halign: 'right' } },
        }),
      );
      y = doc.lastAutoTable.finalY + 7;
      if (y > doc.internal.pageSize.getHeight() - 14) {
        doc.addPage();
        y = 16;
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text('Totale del mese, Maison e Spese extra: ' + fmtCHF(t.totale.chf + t.spese.totale.chf) + ' CHF', 16, y);
    }
    const tp = doc.internal.getNumberOfPages();
    for (let i = 1; i <= tp; i++) {
      doc.setPage(i);
      doc.setFontSize(7);
      doc.setTextColor(150);
      doc.text(
        identita().azienda + ' · Costi Maison, totali del mese · Pag. ' + i + '/' + tp,
        16,
        doc.internal.pageSize.getHeight() - 8,
      );
    }
    logAzione('Maison: totali del mese PDF', _mtMeseLabel(mese) + ' (' + currentReparto + ')');
    mostraPdfPreview(doc, 'maison_totali_' + mese + '_' + currentReparto + '.pdf', 'Costi Maison · Totali del mese');
  } catch (e) {
    console.error(e);
    toast('Errore PDF: ' + e.message);
  }
}

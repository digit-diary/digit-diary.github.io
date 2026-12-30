/**
 * Diario Collaboratori · Casino Lugano SA
 * © 2026 Suisse Prestige Sagl, Via Rinaldo Simen 18, 6900 Lugano, Svizzera. Tutti i diritti riservati.
 * Uso consentito solo con licenza (vedi il file LICENZA).
 * File: stats.js
 */

// ================================================================
// SEZIONE 10: STATISTICHE E GRAFICI
// Chart.js, trend mensili, report PDF
// ================================================================
// STATISTICHE
function initStatsFlatpickr() {
  if (
    document.getElementById('stats-filt-dal') &&
    !document.getElementById('stats-filt-dal')._flatpickr &&
    window.flatpickr
  ) {
    const o = {
      locale: 'it',
      dateFormat: 'Y-m-d',
      altInput: true,
      altFormat: 'd/m/Y',
      allowInput: false,
      onChange: () => renderStatistiche(),
    };
    flatpickr('#stats-filt-dal', o);
    flatpickr('#stats-filt-al', o);
  }
}
function resetStatsFiltri() {
  ['stats-filt-dal', 'stats-filt-al'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.value = '';
      if (el._flatpickr) el._flatpickr.clear();
    }
  });
  renderStatistiche();
}
function renderStatistiche() {
  // andamento della settimana (dalla Home): segue settore e archivio, anche senza dati nel periodo
  const pagS = document.getElementById('page-statistiche');
  if (pagS && pagS.classList.contains('active') && typeof renderDashSettimanaOnly === 'function')
    renderDashSettimanaOnly();
  const _dsAll = getDatiReparto();
  const _sfDal = (document.getElementById('stats-filt-dal') || {}).value || '';
  const _sfAl = (document.getElementById('stats-filt-al') || {}).value || '';
  const _ds = _dsAll.filter((e) => {
    const d = giornoDi(e.data);
    if (_sfDal && d < _sfDal) return false;
    if (_sfAl && d > _sfAl) return false;
    return true;
  });
  if (!_ds.length) {
    document.getElementById('stats-summary').innerHTML =
      '<p style="color:var(--muted);text-align:center;padding:40px">Nessun dato da analizzare</p>';
    ['chart-mesi', 'chart-tipi', 'chart-giorni', 'chart-collab'].forEach(function (id) {
      if (charts[id]) {
        charts[id].destroy();
        delete charts[id];
      }
    });
    // anche le tabelle: prima restavano i nomi del periodo o del settore di prima
    ['collab-table-wrap', 'errori-table-wrap'].forEach((id) => (document.getElementById(id).innerHTML = ''));
    return;
  }
  // Summary with month-over-month trends
  const nCollab = new Set(_ds.map((e) => e.nome)).size;
  const nErr = _ds.filter((e) => e.tipo === nomeCorrente('Errore')).length;
  const totImp = _ds.reduce((s, e) => s + (parseFloat(e.importo) || 0), 0);
  // (da tutte le registrazioni: una malattia iniziata prima del periodo ci conta i suoi giorni)
  const _nMalStat = _contaTotaleMalattie(_dsAll, nomeCorrente('Malattia'), _sfDal, _sfAl);
  // Trend: current month vs previous month
  const _tNow = new Date(),
    _tCurrM = _tNow.getFullYear() + '-' + String(_tNow.getMonth() + 1).padStart(2, '0');
  const _tPrevD = new Date(_tNow.getFullYear(), _tNow.getMonth() - 1, 1);
  const _tPrevM = _tPrevD.getFullYear() + '-' + String(_tPrevD.getMonth() + 1).padStart(2, '0');
  const _tPrevName = MESI[_tPrevD.getMonth()].toLowerCase();
  const _errMese = (ym) =>
    _dsAll.filter((e) => e.tipo === nomeCorrente('Errore') && giornoDi(e.data).startsWith(ym)).length;
  const _errCurr = _errMese(_tCurrM);
  const _errPrev = _errMese(_tPrevM);
  const _malCurr = _rdGiorniMalattia(_dsAll, _tCurrM, _tCurrM);
  const _malPrev = _rdGiorniMalattia(_dsAll, _tPrevM, _tPrevM);
  function _trendBadge(curr, prev, label) {
    const d = curr - prev;
    if (d === 0) return '';
    const col = d > 0 ? 'var(--accent)' : 'var(--c-verde,#2c6e49)';
    const sign = d > 0 ? '+' : '';
    return (
      ' <span style="font-size:var(--fs-sm,.8125rem);font-weight:600;color:' +
      col +
      ';background:color-mix(in srgb, ' +
      col +
      ' 9%, transparent);padding:1px 6px;border-radius:8px">' +
      sign +
      d +
      ' vs ' +
      label +
      '</span>'
    );
  }
  document.getElementById('stats-summary').innerHTML =
    '<div class="stats-bar" style="margin-bottom:0"><div class="stat"><div class="stat-num">' +
    _ds.length +
    '</div><div class="stat-label">Registrazioni totali</div></div><div class="stat"><div class="stat-num blue">' +
    nCollab +
    '</div><div class="stat-label">Collaboratori</div></div><div class="stat"><div class="stat-num red">' +
    nErr +
    '</div><div class="stat-label">' +
    _plurale(nomeCorrente('Errore')) +
    _trendBadge(_errCurr, _errPrev, _tPrevName) +
    '</div></div><div class="stat"><div class="stat-num teal">' +
    _nMalStat +
    '</div><div class="stat-label">' +
    nomeCorrente('Malattia') +
    ' (giorni)' +
    _trendBadge(_malCurr, _malPrev, _tPrevName) +
    '</div></div>' +
    // ASSENZE NON GIUSTIFICATE (Certificato non ricevuto): separate dalla malattia, solo per
    // chi vede lo Storico HR
    (typeof assNonGiustificateGiorni === 'function' && typeof puoVedereStoricoHr === 'function' && puoVedereStoricoHr()
      ? '<div class="stat"><div class="stat-num" style="color:#8e5bb5">' +
        assNonGiustificateGiorni(_ds) +
        '</div><div class="stat-label">Assenze non giustificate (giorni)</div></div>'
      : '') +
    '<div class="stat"><div class="stat-num gold">' +
    (totImp ? fmtCHF(totImp) : '0') +
    '</div><div class="stat-label" title="Somma degli importi di ammanchi ed eccedenze, senza segno">Totale differenze (ammanchi ed eccedenze)</div></div></div>';
  // Grafico mensile (full width, primo)
  const tipiCount = {};
  _ds.forEach((e) => {
    tipiCount[e.tipo] = (tipiCount[e.tipo] || 0) + 1;
  });
  const tl = Object.keys(tipiCount).sort((a, b) => tipiCount[b] - tipiCount[a]);
  const now = new Date(),
    ml = [],
    md = [],
    me = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    ml.push(MESI[d.getMonth()] + ' ' + d.getFullYear());
    md.push(
      _ds.filter((e) => {
        const ed = new Date(e.data);
        return ed.getMonth() === d.getMonth() && ed.getFullYear() === d.getFullYear();
      }).length,
    );
    me.push(
      _ds.filter((e) => {
        const ed = new Date(e.data);
        return (
          e.tipo === nomeCorrente('Errore') && ed.getMonth() === d.getMonth() && ed.getFullYear() === d.getFullYear()
        );
      }).length,
    );
  }
  // si parte dal primo mese con registrazioni (almeno gli ultimi 3 mesi): niente
  // mesi vuoti in testa al grafico quando i dati iniziano da poco
  let _mDa = md.findIndex((n) => n > 0);
  _mDa = _mDa < 0 ? 9 : Math.min(_mDa, 9);
  [ml, md, me].forEach((arr) => arr.splice(0, _mDa));
  const _mTitolo = document.getElementById('chart-mesi');
  const _mH4 = _mTitolo && _mTitolo.closest('.chart-card') && _mTitolo.closest('.chart-card').querySelector('h4');
  if (_mH4) _mH4.textContent = 'Registrazioni negli ultimi ' + ml.length + ' mesi';
  renderChart(
    'chart-mesi',
    'bar',
    {
      labels: ml,
      datasets: [
        {
          label: 'Tutte le registrazioni',
          data: md,
          backgroundColor: 'rgba(26,74,122,0.7)',
          borderRadius: 4,
        },
        {
          label: 'Di cui errori',
          data: me,
          backgroundColor: 'rgba(192,57,43,0.7)',
          borderRadius: 4,
        },
      ],
    },
    {
      plugins: {
        legend: {
          position: 'top',
          labels: { font: { size: 13 }, padding: 16 },
        },
      },
      scales: {
        y: { beginAtZero: true, ticks: { stepSize: 1, font: { size: 12 } } },
        x: { ticks: { font: { size: 12 } } },
      },
    },
  );
  // Doughnut tipi
  renderChart(
    'chart-tipi',
    'doughnut',
    {
      labels: tl.map((t) => t + ' (' + tipiCount[t] + ')'),
      datasets: [
        {
          data: tl.map((t) => tipiCount[t]),
          backgroundColor: tl.map((t) => getColore(t)),
          borderWidth: 2,
          borderColor: 'white',
        },
      ],
    },
    {
      plugins: {
        legend: {
          position: 'bottom',
          labels: { font: { size: 12 }, padding: 12, usePointStyle: true },
        },
      },
    },
  );
  // Giorni settimana
  const gc = [0, 0, 0, 0, 0, 0, 0];
  _ds.forEach((e) => {
    gc[new Date(e.data).getDay()]++;
  });
  const go = [1, 2, 3, 4, 5, 6, 0];
  renderChart(
    'chart-giorni',
    'bar',
    {
      labels: go.map((i) => GIORNI[i]),
      datasets: [
        {
          label: 'Eventi',
          data: go.map((i) => gc[i]),
          backgroundColor: go.map((i) => (i === 0 || i === 6 ? 'rgba(192,57,43,0.7)' : 'rgba(44,110,73,0.7)')),
          borderRadius: 4,
        },
      ],
    },
    {
      plugins: { legend: { display: false } },
      scales: {
        y: { beginAtZero: true, ticks: { stepSize: 1, font: { size: 12 } } },
        x: { ticks: { font: { size: 12 } } },
      },
    },
  );
  // Top collaboratori
  const cc = {};
  _ds.forEach((e) => {
    cc[e.nome] = (cc[e.nome] || 0) + 1;
  });
  const cs = Object.entries(cc)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 15);
  renderChart(
    'chart-collab',
    'bar',
    {
      labels: cs.map((c) => c[0]),
      datasets: [
        {
          label: 'Registrazioni',
          data: cs.map((c) => c[1]),
          backgroundColor: 'rgba(139,105,20,0.7)',
          borderRadius: 4,
        },
      ],
    },
    {
      indexAxis: 'y',
      plugins: { legend: { display: false } },
      scales: {
        x: { beginAtZero: true, ticks: { stepSize: 1, font: { size: 12 } } },
        y: { ticks: { font: { size: 13 } } },
      },
    },
  );
  const _tipoMalStat = nomeCorrente('Malattia');
  const tutti = getTuttiTipi(),
    cd = {};
  _ds.forEach((e) => {
    if (!cd[e.nome]) cd[e.nome] = { tot: 0 };
    cd[e.nome].tot++;
    if (e.tipo !== _tipoMalStat) cd[e.nome][e.tipo] = (cd[e.nome][e.tipo] || 0) + 1;
  });
  const _malPers = {};
  _dsAll.forEach((e) => e.tipo === _tipoMalStat && (_malPers[e.nome] = _malPers[e.nome] || []).push(e));
  Object.keys(_malPers).forEach((n) => {
    const g = _contaTotaleMalattie(_malPers[n], _tipoMalStat, _sfDal, _sfAl);
    if (g) (cd[n] = cd[n] || { tot: 0 })[_tipoMalStat] = g;
  });
  const cr = Object.entries(cd).sort((a, b) => b[1].tot - a[1].tot),
    tp = tutti.filter((t) => _ds.some((e) => e.tipo === t.nome) || (t.nome === _tipoMalStat && _nMalStat));
  let th =
    '<table class="collab-table"><thead><tr><th>Collaboratore</th><th class="num" title="Numero di registrazioni (la malattia è contata in giorni nella sua colonna)">Registrazioni</th>' +
    tp.map((t) => '<th class="num">' + escP(t.nome) + (t.nome === _tipoMalStat ? ' (giorni)' : '') + '</th>').join('') +
    '</tr></thead><tbody>';
  cr.forEach(([n, d]) => {
    const ne = _jsArg(n);
    th +=
      '<tr><td><span class="entry-name" onclick="apriSchedaCollaboratore(\'' +
      ne +
      '\')"><strong>' +
      escP(n) +
      '</strong></span></td><td class="num"><strong>' +
      d.tot +
      '</strong></td>' +
      tp
        .map((t) => {
          const v = d[t.nome] || 0;
          return (
            '<td class="num">' +
            (v ? '<span class="mini-badge" style="background:' + t.colore + '">' + v + '</span>' : '-') +
            '</td>'
          );
        })
        .join('') +
      '</tr>';
  });
  const totGen = cr.reduce((s, c) => s + c[1].tot, 0);
  th +=
    '<tr style="border-top:2px solid var(--ink);background:var(--paper2)"><td><strong>TOTALE</strong></td><td class="num"><strong>' +
    totGen +
    '</strong></td>' +
    tp
      .map((t) => {
        const v = cr.reduce((s, c) => s + (c[1][t.nome] || 0), 0);
        return (
          '<td class="num"><strong>' +
          (v ? '<span class="mini-badge" style="background:' + t.colore + '">' + v + '</span>' : '-') +
          '</strong></td>'
        );
      })
      .join('') +
    '</tr>';
  th += '</tbody></table>';
  document.getElementById('collab-table-wrap').innerHTML = th;
  // Tabella errori con importi e reparto
  const errori = _ds.filter((e) => e.tipo === nomeCorrente('Errore'));
  const errMap = {};
  errori.forEach((e) => {
    if (!errMap[e.nome])
      errMap[e.nome] = {
        count: 0,
        totCHF: 0,
        totEUR: 0,
        amm: 0,
        ecc: 0,
        reparti: {},
      };
    errMap[e.nome].count++;
    const imp = parseFloat(e.importo) || 0;
    if (imp) {
      if (e.valuta === 'EUR') errMap[e.nome].totEUR += imp;
      else {
        errMap[e.nome].totCHF += imp;
        if (/ammanco/i.test(e.testo || '')) errMap[e.nome].amm += imp;
        else if (/eccedenza/i.test(e.testo || '')) errMap[e.nome].ecc += imp;
      }
    }
    const rep = e.reparto || 'N/D';
    errMap[e.nome].reparti[rep] = (errMap[e.nome].reparti[rep] || 0) + 1;
  });
  const errSorted = Object.entries(errMap).sort((a, b) => b[1].count - a[1].count);
  if (errSorted.length) {
    let et =
      '<table class="collab-table"><thead><tr><th>Collaboratore</th><th class="num">N. Errori</th><th>Reparti</th><th class="num">Totale CHF</th><th class="num">Totale EUR</th></tr></thead><tbody>';
    let gCHF = 0,
      gEUR = 0,
      gCount = 0,
      gAmm = 0,
      gEcc = 0;
    errSorted.forEach(([n, d]) => {
      gCHF += d.totCHF;
      gEUR += d.totEUR;
      gCount += d.count;
      gAmm += d.amm;
      gEcc += d.ecc;
      const reps = Object.entries(d.reparti)
        .map(([r, c]) => '<span class="mini-badge" style="background:var(--muted)">' + r + ': ' + c + '</span>')
        .join(' ');
      const ne = _jsArg(n);
      et +=
        '<tr><td><span class="entry-name" onclick="apriSchedaCollaboratore(\'' +
        ne +
        '\')"><strong>' +
        escP(n) +
        '</strong></span></td><td class="num"><span class="mini-badge" style="background:var(--accent)">' +
        d.count +
        '</span></td><td>' +
        reps +
        '</td><td class="num">' +
        (d.totCHF
          ? fmtCHF(d.totCHF) +
            (d.amm || d.ecc
              ? '<br><span style="font-size:var(--fs-sm,.8125rem)"><span style="color:var(--c-rosso,#c0392b)">-' +
                fmtCHF(d.amm) +
                '</span> / <span style="color:var(--c-verde,#2c6e49)">+' +
                fmtCHF(d.ecc) +
                '</span></span>'
              : '')
          : '-') +
        '</td><td class="num">' +
        (d.totEUR ? d.totEUR.toFixed(2) : '-') +
        '</td></tr>';
    });
    et +=
      '<tr style="border-top:2px solid var(--ink)"><td><strong>TOTALE</strong></td><td class="num"><strong>' +
      gCount +
      '</strong></td><td></td><td class="num"><strong>' +
      (gCHF ? fmtCHF(gCHF) + ' CHF' : '-') +
      (gAmm || gEcc
        ? '<br><span style="font-size:var(--fs-sm,.8125rem);font-weight:400"><span style="color:var(--c-rosso,#c0392b)">-' +
          fmtCHF(gAmm) +
          '</span> / <span style="color:var(--c-verde,#2c6e49)">+' +
          fmtCHF(gEcc) +
          '</span></span>'
        : '') +
      '</strong></td><td class="num"><strong>' +
      (gEUR ? gEUR.toFixed(2) + ' EUR' : '-') +
      '</strong></td></tr>';
    et += '</tbody></table>';
    document.getElementById('errori-table-wrap').innerHTML = et;
  } else
    document.getElementById('errori-table-wrap').innerHTML =
      '<p style="color:var(--muted)">Nessun errore registrato</p>';
}
function renderChart(id, type, data, opts) {
  // AGGIORNAMENTO SENZA SFARFALLIO: se il grafico c'e' gia' ed e' dello stesso
  // tipo, si sostituiscono solo i dati. Distruggerlo e ricrearlo faceva sparire
  // tutto per un istante a ogni cambio di filtro.
  const el = document.getElementById(id);
  if (!el) return;
  const esistente = charts[id];
  if (esistente && esistente.config && esistente.config.type === type && esistente.canvas === el) {
    esistente.data.labels = data.labels;
    // riuso i dataset gia' disegnati quando sono nello stesso numero
    if (esistente.data.datasets.length === data.datasets.length) {
      data.datasets.forEach((ds, i) => Object.assign(esistente.data.datasets[i], ds));
    } else {
      esistente.data.datasets = data.datasets;
    }
    // le opzioni NON si toccano: sono gia' state elaborate da Chart.js e
    // rifonderle grezze le corrompe. Cambiano solo i dati, che e' quello che
    // serve quando si cambia il filtro.
    esistente.update();
    return;
  }
  if (esistente) esistente.destroy();
  charts[id] = new Chart(el, {
    type,
    data,
    options: Object.assign(
      {
        responsive: true,
        // l altezza la decide il riquadro (.chart-wrap): il grafico usa tutta la larghezza
        // (prima, con le proporzioni fisse, occupava meta riquadro)
        maintainAspectRatio: false,
        animation: { duration: 600 },
      },
      opts || {},
    ),
  });
}

// EXPORT CSV
// CELLA DEL CSV DEL DIARIO: tutto tra virgolette (nomi, tipi e testi con «;» o virgolette
// restano nella loro colonna) e un testo che inizia con = + - @ non diventa una formula
// nell Excel (A32: prima solo la descrizione era tra virgolette e «=..» si eseguiva)
function _csvCellaDiario(v) {
  let t = String(v == null ? '' : v);
  if (/^[=+\-@\t\r]/.test(t) && !/^-?\d+(,\d+)?$/.test(t)) t = "'" + t;
  return '"' + t.replace(/"/g, '""') + '"';
}
function esportaCSV() {
  const f = getFiltrati();
  if (!f.length) {
    toast('Nessun dato');
    return;
  }
  const rows = [['Data', 'Ora', 'Collaboratore', 'Tipo', 'Reparto', 'Descrizione', 'Importo', 'Valuta', 'Operatore']];
  f.forEach((e) => {
    const d = new Date(e.data);
    rows.push([
      d.toLocaleDateString('it-IT'),
      d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }),
      e.nome,
      e.tipo,
      e.reparto || '',
      String(e.testo || '').replace(/\n/g, ' '),
      // virgola dei decimali: con il «;» l Excel italiano leggeva 12.50 come testo (A32)
      e.importo ? String(e.importo).replace('.', ',') : '',
      e.valuta || '',
      e.operatore || '',
    ]);
  });
  const blob = new Blob(['\uFEFF' + rows.map((r) => r.map(_csvCellaDiario).join(';')).join('\n')], {
    type: 'text/csv;charset=utf-8',
  });
  Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(blob),
    download: 'diario_' + new Date().toLocaleDateString('it-IT').replace(/\//g, '-') + '.csv',
  }).click();
  toast('CSV esportato!');
}

// EXPORT PDF
async function caricaJsPDF() {
  if (window.jspdf) return true;
  return assicuraLibreria('jspdf');
}
async function esportaPDF() {
  const f = getFiltrati();
  if (!f.length) {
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
  try {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF('landscape', 'mm', 'a4');
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.text(identita().programma + ' - ' + identita().azienda, 14, 15);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(120);
    doc.text('Generato il ' + new Date().toLocaleDateString('it-IT') + ' - ' + f.length + ' registrazioni', 14, 21);
    doc.setTextColor(0);
    doc.autoTable({
      theme: 'grid',
      startY: 26,
      head: [['Data', 'Ora', 'Collaboratore', 'Tipo', 'Reparto', 'Descrizione', 'Importo']],
      body: f.map((e) => {
        const d = new Date(e.data);
        return [
          d.toLocaleDateString('it-IT'),
          d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }),
          e.nome,
          e.tipo,
          e.reparto || '',
          e.testo.replace(/\n/g, ' '),
          importoConSegno(e) ? importoConSegno(e).txt + ' ' + (e.valuta || 'CHF') : '',
        ];
      }),
      styles: {
        lineColor: [220, 215, 205],
        lineWidth: 0.15,
        fontSize: 8,
        cellPadding: 2,
        overflow: 'linebreak',
      },
      headStyles: {
        fillColor: [26, 18, 8],
        textColor: [250, 247, 242],
        fontStyle: 'bold',
      },
      columnStyles: {
        0: { cellWidth: 22 },
        1: { cellWidth: 15 },
        2: { cellWidth: 30 },
        3: { cellWidth: 25 },
        4: { cellWidth: 18 },
        5: { cellWidth: 'auto' },
        6: { cellWidth: 22 },
      },
      alternateRowStyles: { fillColor: [250, 247, 242] },
      didParseCell: function (d) {
        if (d.section === 'body' && d.column.index === 3) {
          var c = getColore(d.cell.raw);
          if (c) {
            var r = parseInt(c.slice(1, 3), 16),
              g = parseInt(c.slice(3, 5), 16),
              b = parseInt(c.slice(5, 7), 16);
            d.cell.styles.textColor = [r, g, b];
          }
          d.cell.styles.fontStyle = 'bold';
        }
      },
      margin: { top: 26, left: 14, right: 14 },
      didDrawPage: function () {
        doc.setFontSize(7);
        doc.setTextColor(150);
        doc.text(
          identita().azienda + ' - Pag. ' + doc.internal.getNumberOfPages(),
          14,
          doc.internal.pageSize.height - 8,
        );
      },
    });
    mostraPdfPreview(
      doc,
      'diario_' + new Date().toLocaleDateString('it-IT').replace(/\//g, '-') + '.pdf',
      identita().programma,
    );
  } catch (e) {
    console.error('PDF error:', e);
    toast('Errore generazione PDF: ' + e.message);
  }
}

// ========================

// ================================================================
// REPORT DIREZIONE (admin): sintesi mensile di TUTTI i settori,
// pensata per il Direttore/CEO · organico, andamento operativo,
// disciplinare, sviluppo multidisciplinare, incentivi e spese HR
// ================================================================
const _RD_MESI_FULL = [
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
];
function _rdInPeriodo(campo, da, a) {
  // giorno in ora locale: una registrazione dell 1.1 alle 00:30 (in UTC il 31.12) e di gennaio
  const ym = giornoDi(campo).substring(0, 7);
  return ym >= da && ym <= a;
}
// Mostra/nasconde i controlli periodo in base al tipo scelto (Mese/Anno/Periodo)
// e scrive accanto ai menu quale periodo finira' nel PDF: prima cambiare mese
// non produceva nessun segno visibile e sembrava che il comando non funzionasse.
function _rdMostraPeriodoScelto() {
  const el = document.getElementById('rd-periodo-scelto');
  if (!el || typeof _rdPeriodo !== 'function') return;
  try {
    el.textContent = 'PDF su: ' + _rdPeriodo().label;
  } catch (e) {
    el.textContent = '';
  }
}
function aggiornaRdPeriodo() {
  setTimeout(_rdMostraPeriodoScelto, 0);
  const tipo = (document.getElementById('rd-tipo') || {}).value || 'mese';
  const m = document.getElementById('rd-mese');
  const aW = document.getElementById('rd-mese-a-wrap');
  const an = document.getElementById('rd-anno');
  if (m) m.style.display = tipo === 'anno' ? 'none' : '';
  if (aW) aW.style.display = tipo === 'periodo' ? 'inline-flex' : 'none';
  if (an) an.style.display = tipo === 'anno' ? '' : 'none';
}
// Periodo selezionato → intervallo di mesi + periodo equivalente precedente per il confronto
function _rdPeriodo() {
  const tipo = (document.getElementById('rd-tipo') || {}).value || 'mese';
  const val = (id, fb) => (document.getElementById(id) || {}).value || fb;
  const oggiYm = oggiLocale().substring(0, 7); // mese in ora locale (in UTC il 1° alle 00.30 era ancora il mese prima)
  const addMesi = (ym, n) => {
    const d = new Date(ym + '-15T12:00:00');
    d.setMonth(d.getMonth() + n);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  };
  const lbl = (ym) => {
    const d = new Date(ym + '-15T12:00:00');
    return _RD_MESI_FULL[d.getMonth()] + ' ' + d.getFullYear();
  };
  if (tipo === 'anno') {
    const anno = val('rd-anno', String(new Date().getFullYear()));
    const prec = String(parseInt(anno) - 1);
    return {
      da: anno + '-01',
      a: anno + '-12',
      label: 'Anno ' + anno,
      daPrec: prec + '-01',
      aPrec: prec + '-12',
      labelPrec: 'anno ' + prec,
    };
  }
  if (tipo === 'periodo') {
    let da = val('rd-mese', oggiYm);
    let a = val('rd-mese-a', oggiYm);
    if (da > a) {
      const t = da;
      da = a;
      a = t;
    }
    const d1 = new Date(da + '-15T12:00:00');
    const d2 = new Date(a + '-15T12:00:00');
    const n = (d2.getFullYear() - d1.getFullYear()) * 12 + (d2.getMonth() - d1.getMonth()) + 1;
    return {
      da,
      a,
      label: da === a ? lbl(da) : lbl(da) + ' – ' + lbl(a),
      daPrec: addMesi(da, -n),
      aPrec: addMesi(da, -1),
      labelPrec: 'periodo precedente',
    };
  }
  const ym = val('rd-mese', oggiYm);
  const prec = addMesi(ym, -1);
  return {
    da: ym,
    a: ym,
    label: lbl(ym),
    daPrec: prec,
    aPrec: prec,
    labelPrec: 'mese precedente',
  };
}
// plurale semplice del nome di un tipo per le etichette ("Errore" -> "Errori"; solo la prima
// parola: "Errore cassa" -> "Errori cassa")
function _plurale(nome) {
  return String(nome || '').replace(/^(\S+)/, (w) =>
    /[eo]$/i.test(w) ? w.slice(0, -1) + 'i' : /a$/i.test(w) ? w.slice(0, -1) + 'e' : w,
  );
}
// giorni di malattia dei mesi da..a ('YYYY-MM'), contati come a schermo e nella scheda (js/utils.js)
function _rdGiorniMalattia(entries, da, a) {
  return _contaTotaleMalattie(entries, nomeCorrente('Malattia'), da + '-01', a + '-31');
}
async function esportaReportDirezionePDF() {
  if (!isAdmin()) {
    toastErrore("Il report della direzione lo crea l'amministratore");
    return;
  }
  if (!window.jspdf) {
    toast('Caricamento PDF...');
    if (!(await caricaJsPDF())) {
      toastErrore('Non riesco a preparare il PDF: controlla la connessione internet e riprova');
      return;
    }
  }
  const per = _rdPeriodo();
  const sezOrg = (document.getElementById('rd-cb-org') || { checked: true }).checked;
  const sezOpe = (document.getElementById('rd-cb-ope') || { checked: true }).checked;
  const sezSvi = (document.getElementById('rd-cb-svi') || { checked: true }).checked;
  if (!sezOrg && !sezOpe && !sezSvi) {
    toast('Seleziona almeno una sezione');
    return;
  }
  const annoDa = parseInt(per.da);
  const annoA = parseInt(per.a);
  const tipoErr = nomeCorrente('Errore');
  const tipoMal = nomeCorrente('Malattia');
  const tipoAmm = nomeCorrente('Ammonimento Verbale');

  const reparti = getReparti();
  const curSave = currentReparto;
  const righeOrganico = [];
  const righeMese = [];
  const righeSviluppo = [];
  const tot = {
    collab: 0,
    mal: 0,
    malG: 0,
    err: 0,
    errChf: 0,
    errAmm: 0,
    errEcc: 0,
    amm: 0,
    allin: 0,
    rdi: 0,
    appr: 0,
    form: 0,
    punti: 0,
    premi: 0,
    giub: 0,
  };
  let malPrecTot = 0;
  let errPrecTot = 0;
  reparti.forEach((r) => {
    currentReparto = r.key;
    const collabs = getCollaboratoriReparto().filter((c) => c.attivo !== false);
    const fissi = collabs.filter((c) => c.impiego === 'fisso').length;
    const jolly = collabs.filter((c) => c.impiego === 'jolly').length;
    // chi non ha l'impiego impostato (prima non compariva: 0 fissi + 1 jolly su 63)
    const senzaImpiego = collabs.filter((c) => !c.impiego).length;
    const partTime = collabs.filter((c) => c.percentuale != null && parseFloat(c.percentuale) < 1).length;
    // persone per gradino piu alto certificato (livello effettivo, come in Formazione e nel
    // Piano), su tutta la scala del settore: prima tre colonne fisse L1-L3 perdevano L4-L6
    const liv = {};
    let parziali = 0;
    collabs.forEach((c) => {
      const sc = typeof livelloScalaDi === 'function' ? livelloScalaDi(c, r.key) : null;
      if (sc && sc.effettivo) liv[sc.effettivo] = (liv[sc.effettivo] || 0) + 1;
      if (sc && sc.parziale) parziali++;
    });
    const livTesto =
      Object.keys(liv)
        .map(Number)
        .sort((a, b) => a - b)
        .map((n) => livelloSigla(n, r.key) + ': ' + liv[n])
        .join(', ') + (parziali ? ' (manca un livello sotto: ' + parziali + ')' : '');
    righeOrganico.push([r.label, collabs.length, fissi, jolly, senzaImpiego || '-', partTime, livTesto || '-']);
    tot.collab += collabs.length;

    const dati = getDatiReparto();
    // registrazioni con almeno un giorno nel periodo
    const mal = dati.filter((e) => e.tipo === tipoMal && _contaGiorniMalattia(e, per.da + '-01', per.a + '-31'));
    const malG = _rdGiorniMalattia(mal, per.da, per.a);
    const err = dati.filter((e) => e.tipo === tipoErr && _rdInPeriodo(e.data, per.da, per.a));
    const errChf = err.reduce((s2, e) => s2 + (parseFloat(e.importo) || 0), 0);
    // dettaglio differenze cassa: la direzione vede ammanchi ed eccedenze separati
    const errAmm = err.reduce((s2, e) => s2 + (/ammanco/i.test(e.testo || '') ? parseFloat(e.importo) || 0 : 0), 0);
    const errEcc = err.reduce((s2, e) => s2 + (/eccedenza/i.test(e.testo || '') ? parseFloat(e.importo) || 0 : 0), 0);
    const amm = dati.filter((e) => e.tipo === tipoAmm && _rdInPeriodo(e.data, per.da, per.a)).length;
    malPrecTot += _rdGiorniMalattia(dati, per.daPrec, per.aPrec);
    errPrecTot += dati.filter((e) => e.tipo === tipoErr && _rdInPeriodo(e.data, per.daPrec, per.aPrec)).length;
    const mods = getModuliReparto().filter((m) => _rdInPeriodo(m.created_at || m.data_modulo, per.da, per.a));
    const allin = mods.filter((m) => m.tipo === 'allineamento').length;
    const rdi = mods.filter((m) => m.tipo === 'rdi').length;
    const appr = mods.filter((m) => m.tipo === 'apprezzamento').length;
    righeMese.push([
      r.label,
      malG + (mal.length ? ' (' + mal.length + ' reg.)' : ''),
      err.length,
      fmtCHF(errChf) + (errAmm || errEcc ? ' (-' + fmtCHF(errAmm) + ' / +' + fmtCHF(errEcc) + ')' : ''),
      amm,
      allin,
      rdi,
      appr,
    ]);
    tot.mal += mal.length;
    tot.malG += malG;
    tot.err += err.length;
    tot.errChf += errChf;
    tot.errAmm += errAmm;
    tot.errEcc += errEcc;
    tot.amm += amm;
    tot.allin += allin;
    tot.rdi += rdi;
    tot.appr += appr;

    const hrEv = getHrEventiReparto().filter((e) => _rdInPeriodo(e.data_evento, per.da, per.a));
    const form = hrEv.filter((e) => e.tipo === 'formazione').length;
    const giubChf = hrEv.filter((e) => e.tipo === 'giubileo').reduce((s2, e) => s2 + _estraiChf(e.descrizione), 0);
    const puntiM = getPuntiReparto().filter((p) => _rdInPeriodo(p.data_evento, per.da, per.a));
    const puntiTot = puntiM.filter((p) => p.punti > 0).reduce((s2, p) => s2 + p.punti, 0);
    const premi = puntiM.filter((p) => p.azione === 'premio').length;
    const valAnno = getValutazioniReparto().filter(
      (v) => parseInt(v.anno) >= annoDa && parseInt(v.anno) <= annoA,
    ).length;
    // giubilei e valutazioni: dati riservati (v348), senza permesso si scrive "riservato"
    righeSviluppo.push([
      r.label,
      form,
      puntiTot,
      premi,
      !puoVedereStoricoHr() ? 'riservato' : giubChf ? fmtCHF(giubChf) : '-',
      !puoVedereValutazioni() ? 'riservato' : valAnno,
    ]);
    tot.form += form;
    tot.punti += puntiTot;
    tot.premi += premi;
    tot.giub += giubChf;
  });
  currentReparto = curSave;

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF('portrait', 'mm', 'a4');
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  let y = 14;
  identitaLogoPdf(doc, pw / 2, y, 40, 22.5, true);
  y += 28;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('Report Direzione · ' + per.label, pw / 2, y, { align: 'center' });
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100);
  doc.text(
    identita().programma + ' · generato il ' + new Date().toLocaleDateString('it-IT') + ' · Riservato alla Direzione',
    pw / 2,
    y,
    { align: 'center' },
  );
  doc.setTextColor(0);
  y += 8;
  const stile = {
    theme: 'grid',
    margin: { left: 14, right: 14 },
    headStyles: {
      fillColor: [26, 18, 8],
      textColor: [250, 247, 242],
      fontSize: 8,
    },
    styles: {
      lineColor: [220, 215, 205],
      lineWidth: 0.15,
      fontSize: 8.5,
      cellPadding: 2,
      halign: 'center',
    },
    columnStyles: { 0: { halign: 'left', fontStyle: 'bold' } },
    alternateRowStyles: { fillColor: [250, 247, 242] },
  };
  const sezioneRd = (titolo) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(titolo, 14, y);
    y += 4;
  };
  if (sezOrg) {
    sezioneRd('Organico e progetto multidisciplinarità');
    doc.autoTable(
      Object.assign({}, stile, {
        startY: y,
        head: [
          ['Settore', 'Collaboratori', 'Fissi', 'Jolly', 'Impiego da impostare', 'Part-time', 'Persone per livello'],
        ],
        body: righeOrganico,
        showFoot: 'lastPage',
        foot: [['Totale', tot.collab, '', '', '', '', '']],
        columnStyles: Object.assign({}, stile.columnStyles, { 6: { halign: 'left' } }),
        footStyles: {
          fillColor: [240, 236, 228],
          textColor: [26, 18, 8],
          fontStyle: 'bold',
          fontSize: 8.5,
        },
      }),
    );
    y = doc.lastAutoTable.finalY + 8;
  }
  if (sezOpe) {
    sezioneRd(
      per.da === per.a
        ? 'Andamento operativo del mese'
        : per.label.startsWith('Anno')
          ? "Andamento operativo dell'anno"
          : 'Andamento operativo del periodo',
    );
    doc.autoTable(
      Object.assign({}, stile, {
        startY: y,
        head: [
          [
            'Settore',
            'Malattia (giorni)',
            'Errori',
            'Errori CHF',
            'Amm. verbali',
            'Allineamenti',
            'RDI',
            'Apprezzamenti',
          ],
        ],
        body: righeMese,
        showFoot: 'lastPage',
        foot: [
          [
            'Totale',
            tot.malG + (tot.mal ? ' (' + tot.mal + ' reg.)' : ''),
            tot.err,
            fmtCHF(tot.errChf) +
              (tot.errAmm || tot.errEcc ? ' (-' + fmtCHF(tot.errAmm) + ' / +' + fmtCHF(tot.errEcc) + ')' : ''),
            tot.amm,
            tot.allin,
            tot.rdi,
            tot.appr,
          ],
        ],
        footStyles: {
          fillColor: [240, 236, 228],
          textColor: [26, 18, 8],
          fontStyle: 'bold',
          fontSize: 8.5,
        },
      }),
    );
    y = doc.lastAutoTable.finalY + 4;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100);
    const trend = (cur, prec, label) => label + ': ' + cur + ' (' + per.labelPrec + ': ' + (prec || 0) + ')';
    doc.text(
      trend(tot.malG, malPrecTot, 'Malattia (giorni)') + '   ·   ' + trend(tot.err, errPrecTot, 'Errori cassa'),
      14,
      y + 2,
    );
    doc.setTextColor(0);
    y += 10;
  }
  if (sezSvi) {
    // incentivi spenti (incentiviVisibili, formazione.js): niente colonne Punti e Premi
    const incR = typeof incentiviVisibili !== 'function' || incentiviVisibili();
    const senzaInc = (riga) => (incR ? riga : riga.filter((_, i) => i !== 2 && i !== 3));
    sezioneRd(incR ? 'Sviluppo del personale e incentivi' : 'Sviluppo del personale');
    doc.autoTable(
      Object.assign({}, stile, {
        startY: y,
        head: [
          senzaInc([
            'Settore',
            'Formazioni svolte',
            'Punti assegnati',
            'Premi consegnati',
            'Giubilei CHF',
            'Valutazioni ' + (annoDa === annoA ? annoDa : annoDa + '-' + annoA),
          ]),
        ],
        body: righeSviluppo.map(senzaInc),
        showFoot: 'lastPage',
        foot: [
          senzaInc([
            'Totale',
            tot.form,
            tot.punti,
            tot.premi,
            !puoVedereStoricoHr() ? 'riservato' : tot.giub ? fmtCHF(tot.giub) : '-',
            '',
          ]),
        ],
        footStyles: {
          fillColor: [240, 236, 228],
          textColor: [26, 18, 8],
          fontStyle: 'bold',
          fontSize: 8.5,
        },
      }),
    );
  }
  doc.setFontSize(6.5);
  doc.setTextColor(150);
  doc.text(identita().azienda + ' · Report Direzione · Documento riservato', 14, ph - 8);
  logAzione('Report Direzione', 'PDF esportato · ' + per.label);
  mostraPdfPreview(
    doc,
    'report_direzione_' + per.da + (per.a !== per.da ? '_' + per.a : '') + '.pdf',
    'Report Direzione ' + per.label,
  );
}

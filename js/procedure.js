/**
 * Diario Collaboratori · Casino Lugano SA
 * © 2026 Suisse Prestige Sagl, Via Rinaldo Simen 18, 6900 Lugano, Svizzera. Tutti i diritti riservati.
 * Uso consentito solo con licenza (vedi il file LICENZA).
 * File: procedure.js
 * Pagina Procedure (Strumenti): una domanda con parole proprie -> la procedura giusta con il punto
 * esatto. Ricerca nel browser (procedure-cerca.js), senza intelligenza artificiale e senza crediti.
 * La vedono tutti (decisione del titolare 30/12/2026). L amministratore carica e aggiorna le
 * procedure da qui, trascinando i file: numero, versione e data si riconoscono da soli.
 * I testi stanno nel database (tabella procedure_testi, migrazione 20260939_a) e nella memoria della
 * pagina: mai nel codice pubblico, mai salvati sul PC.
 */
let _procDocs = null; // procedure in vigore
let _procIndice = null;
let _procStato = '';
let _procCarica = null; // lettura in corso
let _procTimer = null;
let _procAperta = null; // { id, par } la procedura che si sta leggendo
let _procVista = 'cerca'; // 'cerca' | 'leggi' | 'gestione'
let _procImport = null; // file letti, in attesa di conferma

const _PROC_AREE = {
  1: 'Basi e qualità',
  2: 'Concezione sociale',
  3: 'LRD',
  4: 'Reception e guardaroba',
  5: 'Casse',
  6: 'Back office, caveau e conteggio',
  7: 'Slots',
  8: 'Tavoli',
  9: 'Manutenzione giochi',
  10: 'Stabile e pulizie',
  11: 'SECC',
  12: 'Informatica',
  13: 'Sicurezza',
  14: 'Sorveglianza',
  15: 'Finanze e controlling',
  16: 'Risorse umane',
  17: 'Marketing',
  18: 'Pulizie',
  21: 'Online',
  23: 'Online',
  26: 'Online',
  27: 'Online',
};
function _procArea(d) {
  if (/^DL/i.test(d.codice)) return 'Concezione sociale';
  const n = parseInt(d.codice);
  if (n) return _PROC_AREE[n] || 'Altre';
  if (/evacuaz|fuga|soccorso|misure di sicurezza/i.test(d.titolo)) return 'Evacuazione ed emergenze';
  return 'Regolamenti e direttive';
}
function _procData(x) {
  const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(String(x || ''));
  return m ? m[3] + '.' + m[2] + '.' + m[1] : '';
}
function _procVersione(d) {
  return [d.versione ? 'versione ' + d.versione : '', d.data_documento ? 'del ' + _procData(d.data_documento) : '']
    .filter(Boolean)
    .join(' ');
}
// aggiornata da poco: la versione di prima e nello storico e il cambio e degli ultimi due mesi
function _procFresca(d) {
  return !!d.aggiornata && Date.now() - new Date(d.caricata_il).getTime() < 62 * 86400000;
}
function _procRpc(nome, dati) {
  return _conSessione((t) => _rpcSicura(nome, Object.assign({ p_token: t }, dati)), getOpToken());
}
// procedure pronte: si rileggono solo se sul server sono cambiate
async function _procPronte(forza) {
  if (_procCarica) return _procCarica;
  _procCarica = (async () => {
    const st = JSON.stringify(await _procRpc('procedure_stato', {}));
    if (!forza && _procDocs && st === _procStato) return;
    const l = (await _procRpc('procedure_leggi', {})) || [];
    _procDocs = l.map((d) => Object.assign(d, { priorita: parseFloat(d.priorita) || 1, temi: d.temi || [] }));
    _procIndice = ProcedureCerca.costruisci(_procDocs);
    _procStato = st;
    _procDizionario();
  })();
  try {
    await _procCarica;
  } finally {
    _procCarica = null;
  }
}
// dizionario dei significati vicini (4,5 MB): si legge dopo, la ricerca funziona gia senza
async function _procDizionario() {
  if (window._procVet) return;
  window._procVet = true;
  try {
    const r = await fetch('libs/parole-it.json');
    if (!r.ok) throw new Error('HTTP ' + r.status);
    ProcedureCerca.vettori(await r.json());
    _procIndice = ProcedureCerca.costruisci(_procDocs);
    const i = document.getElementById('proc-q');
    if (i && i.value.trim().length > 1) procedureCerca(i.value, true);
  } catch (e) {
    window._procVet = false; // si riprova alla prossima apertura
    console.warn('Dizionario dei significati non letto', e);
  }
}
// ---------- PAGINA ----------
async function renderProcedure() {
  const box = document.getElementById('procedure-content');
  if (!box) return;
  if (!_procDocs) box.innerHTML = '<p class="proc-nota">Carico le procedure…</p>';
  try {
    await _procPronte();
  } catch (e) {
    console.error(e);
    box.innerHTML =
      '<p class="proc-nota">Procedure non lette: ' +
      escP(erroreInChiaro((e && e.message) || e)) +
      '</p><button class="btn-secondario" onclick="renderProcedure()">Riprova</button>';
    return;
  }
  if (_procVista === 'gestione' && !isAdmin()) _procVista = 'cerca';
  if (_procVista === 'leggi' && _procAperta) return _procDisegnaLettura();
  if (_procVista === 'gestione') return _procDisegnaGestione();
  _procVista = 'cerca';
  const q = window._procDomanda || '';
  box.innerHTML =
    '<div class="proc-testa"><label class="proc-etichetta" for="proc-q">Che cosa devi sapere?</label>' +
    '<div class="proc-campo"><i class="icx icx-cerca" aria-hidden="true"></i><input id="proc-q" type="search" autocomplete="off" spellcheck="false" placeholder="Scrivi con parole tue, anche una domanda intera" value="' +
    escP(q) +
    '" oninput="_procScritto(this.value)" onkeydown="if(event.key===\'Enter\'){clearTimeout(_procTimer);procedureCerca(this.value)}"></div>' +
    (isAdmin()
      ? '<button class="btn-secondario proc-gestisci" onclick="procedureGestione()">Aggiorna le procedure</button>'
      : '') +
    '</div><div id="proc-ris" aria-live="polite"></div>';
  procedureCerca(q, true);
  const i = document.getElementById('proc-q');
  if (i && window.matchMedia('(min-width: 800px)').matches) {
    i.focus();
    i.setSelectionRange(i.value.length, i.value.length);
  }
}
function _procScritto(v) {
  clearTimeout(_procTimer);
  _procTimer = setTimeout(() => procedureCerca(v), 160);
}
// parole trovate in evidenza: si lavora sul testo prima di metterlo nella pagina
function _procEvidenzia(testo, radici) {
  let out = '';
  let da = 0;
  const re = /[A-Za-zÀ-ÿ0-9]+(?:[_&][A-Za-zÀ-ÿ0-9]+)*/g;
  let m;
  while ((m = re.exec(testo))) {
    const w = ProcedureCerca.parole(m[0])[0];
    if (!w || ProcedureCerca.VUOTE.has(w) || !radici || !radici.has(ProcedureCerca.radice(w))) continue;
    out += escP(testo.slice(da, m.index)) + '<mark>' + escP(m[0]) + '</mark>';
    da = m.index + m[0].length;
  }
  return out + escP(testo.slice(da));
}
function _procTestoHtml(testo, radici) {
  let h = '';
  let lista = false;
  String(testo || '')
    .split('\n')
    .forEach((r) => {
      const t = r.trim();
      if (!t) return;
      // riga di tabella: i valori restano nella loro riga
      if (t.includes(' | ')) {
        if (lista) h += '</ul>';
        lista = false;
        h +=
          '<div class="proc-riga">' +
          t
            .split(' | ')
            .filter((x) => !/^[.•]$/.test(x.trim()))
            .map((x) => '<span>' + _procEvidenzia(x, radici) + '</span>')
            .join('') +
          '</div>';
        return;
      }
      const punto = /^[•\-–]\s*(.+)$/.exec(t);
      if (punto) {
        h += (lista ? '' : '<ul>') + '<li>' + _procEvidenzia(punto[1], radici) + '</li>';
        lista = true;
        return;
      }
      if (lista) h += '</ul>';
      lista = false;
      h += '<p>' + _procEvidenzia(t, radici) + '</p>';
    });
  return h + (lista ? '</ul>' : '');
}
// colonna di destra della tabella del processo e avviso sulle tabelle
function _procNoteHtml(p, d) {
  return (
    (p.chi && p.chi.length
      ? '<p class="proc-chi">Nella tabella, a fianco: ' + escP(p.chi.slice(0, 14).join(', ')) + '</p>'
      : '') +
    (/ \| /.test(p.testo)
      ? '<p class="proc-chi">Tabella letta dal documento: ' +
        (d.originale ? 'per i valori fa fede l’originale.' : 'per i valori fa fede il documento ufficiale.') +
        '</p>'
      : '')
  );
}
function _procTarga(d) {
  return (
    (d.codice ? '<span class="proc-codice">' + escP(d.codice.replace('_', ' ')) + '</span>' : '') +
    '<span class="proc-titolo">' +
    escP(d.titolo) +
    '</span>'
  );
}
function _procSotto(d) {
  return (
    '<span class="proc-sotto">' +
    escP([_procArea(d), _procVersione(d)].filter(Boolean).join(' · ')) +
    (_procFresca(d) ? ' <span class="proc-nuova">Aggiornata il ' + _procData(d.caricata_il) + '</span>' : '') +
    '</span>'
  );
}
function procedureCerca(testo, iniziale) {
  const out = document.getElementById('proc-ris');
  if (!out || !_procIndice) return;
  window._procDomanda = testo;
  const q = String(testo || '').trim();
  if (!_procDocs.length) {
    out.innerHTML =
      '<p class="proc-nota">Le procedure non sono ancora state caricate.' +
      (isAdmin() ? ' Premi <b>Aggiorna le procedure</b> e trascina i file.' : ' Le carica l’amministratore.') +
      '</p>';
    return;
  }
  if (q.length < 2) {
    out.innerHTML = _procElenco();
    return;
  }
  const r = ProcedureCerca.cerca(_procIndice, q);
  window._procRadici = r.radici;
  if (!r.risultati.length) {
    out.innerHTML =
      '<p class="proc-nota"><b>Nessuna procedura parla di questo.</b> Prova con altre parole, o chiedi al tuo responsabile.</p>';
    return;
  }
  const corr = r.corrette.length
    ? '<p class="proc-nota">Cerco anche «' + r.corrette.map((x) => escP(x[1])).join('», «') + '».</p>'
    : '';
  // LA RISPOSTA: solo il punto che serve, con le parole della procedura e senza evidenziature; se fa
  // parte di una serie di passi numerati si vedono anche quelli dopo
  const nume = (t) => {
    const m = /^(\d{1,2})[.)]\s*\D/.exec(t || '');
    return m ? parseInt(m[1]) : 0;
  };
  const risposta = (x) => {
    const p = x.passi[0];
    const par = ProcedureCerca.paragrafi(x.doc.testo);
    const dopo = [];
    let n = p ? nume(p.tit.split(' › ').pop()) : 0;
    for (let k = p ? p.indice + 1 : 0; n && k < par.length && dopo.length < 8; k++) {
      const q = nume(par[k].tit.split(' › ').pop());
      if (!q) continue;
      if (q !== n + 1) break;
      dopo.push([k, par[k].tit.split(' › ').pop()]);
      n = q;
    }
    return (
      '<article class="proc-card proc-prima"><header>' +
      _procTarga(x.doc) +
      _procSotto(x.doc) +
      '</header>' +
      (p
        ? '<div class="proc-passo">' +
          (p.tit ? '<h4>' + escP(p.tit.split(' › ').pop().replace(/:$/, '')) + '</h4>' : '') +
          '<div class="proc-testo">' +
          _procTestoHtml(p.testo, null) +
          _procNoteHtml(p, x.doc) +
          '</div></div>'
        : '') +
      (dopo.length
        ? '<div class="proc-poi"><b>Poi</b>' +
          dopo
            .map(
              ([k, t]) =>
                '<button class="proc-link" onclick="procedureApri(' +
                x.doc.id +
                ',' +
                k +
                ')">' +
                escP(t.replace(/:$/, '')) +
                '</button>',
            )
            .join('') +
          '</div>'
        : '') +
      '<footer><button class="btn-secondario" onclick="procedureApri(' +
      x.doc.id +
      ',' +
      (p ? p.indice : 0) +
      ')">Apri la procedura completa</button></footer></article>'
    );
  };
  const breve = (x) => {
    const p = x.passi[0];
    const t = p ? p.testo.replace(/\s*\n\s*/g, ' ').replace(/^[•\-–]\s*/, '') : '';
    return (
      '<button class="proc-breve" onclick="procedureApri(' +
      x.doc.id +
      ',' +
      (p ? p.indice : 0) +
      ')">' +
      _procTarga(x.doc) +
      '<span class="proc-anteprima">' +
      (p && p.tit ? '<b>' + escP(p.tit.split(' › ').pop().replace(/:$/, '')) + '.</b> ' : '') +
      escP(t.length > 170 ? t.slice(0, 168).replace(/\s+\S*$/, '') + '…' : t) +
      '</span></button>'
    );
  };
  out.innerHTML =
    corr +
    (r.sicuro
      ? ''
      : '<p class="proc-nota"><b>Non trovo una procedura che risponda in pieno.</b> Queste sono le più vicine: leggi bene prima di decidere.</p>') +
    risposta(r.risultati[0]) +
    (r.risultati.length > 1
      ? '<h3 class="proc-altre">Ne parlano anche</h3>' + r.risultati.slice(1, 6).map(breve).join('')
      : '');
  if (!iniziale) window.scrollTo({ top: 0 });
}
// senza domanda: tutte le procedure per area
function _procElenco() {
  const fresche = _procDocs.filter(_procFresca).sort((a, b) => (a.caricata_il < b.caricata_il ? 1 : -1));
  const aree = {};
  const ordine = (d) => {
    const m = /^(\d+)-(\d+)/.exec(d.codice);
    return m ? parseInt(m[1]) * 1000 + parseInt(m[2]) : /^DL/i.test(d.codice) ? 2900 : 99000;
  };
  _procDocs
    .slice()
    .sort((a, b) => ordine(a) - ordine(b) || a.titolo.localeCompare(b.titolo))
    .forEach((d) => (aree[_procArea(d)] = aree[_procArea(d)] || []).push(d));
  const riga = (d) =>
    '<li><button class="proc-apri" onclick="procedureApri(' + d.id + ',0)">' + _procTarga(d) + '</button></li>';
  return (
    (fresche.length
      ? '<section class="proc-fresche"><h3>Aggiornate di recente</h3><ul>' +
        fresche
          .slice(0, 12)
          .map((d) => riga(d))
          .join('') +
        '</ul></section>'
      : '') +
    '<p class="proc-nota">' +
    _procDocs.length +
    ' documenti. Scrivi una domanda qui sopra, oppure apri un’area.</p><div class="proc-aree">' +
    Object.keys(aree)
      .map(
        (a) =>
          '<details><summary>' +
          escP(a) +
          ' <span>' +
          aree[a].length +
          '</span></summary><ul>' +
          aree[a].map(riga).join('') +
          '</ul></details>',
      )
      .join('') +
    '</div>'
  );
}
// ---------- LETTURA ----------
function procedureApri(id, par) {
  _procAperta = { id: id, par: par || 0 };
  _procVista = 'leggi';
  renderProcedure();
}
function procedureIndietro() {
  _procVista = 'cerca';
  _procAperta = null;
  renderProcedure();
}
function _procDisegnaLettura() {
  const box = document.getElementById('procedure-content');
  const d = _procDocs.find((x) => x.id === _procAperta.id);
  if (!d) return procedureIndietro();
  const par = ProcedureCerca.paragrafi(d.testo);
  const rad = (window._procDomanda || '').trim().length > 1 ? window._procRadici : null;
  let grande = '';
  const sezioni = par
    .map((p, i) => {
      const testaG = p.sopra && p.sopra !== grande ? '<h3>' + escP(p.sopra) + '</h3>' : '';
      if (p.sopra) grande = p.sopra;
      return (
        testaG +
        '<section class="proc-par' +
        (i === _procAperta.par && rad ? ' proc-qui' : '') +
        '" id="proc-p' +
        i +
        '">' +
        (p.tit ? '<h4>' + escP(p.tit.replace(/:$/, '')) + '</h4>' : '') +
        _procTestoHtml(p.testo, rad) +
        _procNoteHtml(p, d) +
        '</section>'
      );
    })
    .join('');
  box.innerHTML =
    '<div class="proc-lettura-testa"><button class="btn-secondario" onclick="procedureIndietro()">← Torna alla ricerca</button></div>' +
    '<div class="proc-lettura"><header><h2>' +
    _procTarga(d) +
    '</h2>' +
    _procSotto(d) +
    (d.originale
      ? '<button class="btn-secondario proc-orig" onclick="procedureOriginale(' +
        d.id +
        ')">Apri il documento originale</button>'
      : '') +
    '</header>' +
    sezioni +
    '<p class="proc-nota proc-fine">Testo preso dal documento ufficiale' +
    (_procVersione(d) ? ' (' + escP(_procVersione(d)) + ')' : '') +
    '. Tabelle e immagini possono mancare: in caso di dubbio vale il documento originale.</p></div>';
  const el = _procAperta.par ? document.getElementById('proc-p' + _procAperta.par) : null;
  if (el) el.scrollIntoView({ block: 'start' });
  else window.scrollTo({ top: 0 });
}
// il documento vero (PDF nella finestra di anteprima del programma, Word da scaricare)
async function procedureOriginale(id) {
  const d0 = _procDocs.find((x) => x.id === id);
  // aperta subito, dentro il clic: dopo un attesa di rete il telefono la blocca
  const fin = d0 && d0.originale ? window.open('', '_blank') : null;
  await unaVoltaSola('procedure-originale', async () => {
    try {
      toast('Apro il documento…');
      const o = await _procRpc('procedure_originale', { p_id: id });
      if (!o || !o.dati) throw new Error('documento non trovato');
      const bin = atob(o.dati);
      const b = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
      const pdf = /\.pdf$/i.test(o.nome);
      const url = URL.createObjectURL(new Blob([b], { type: pdf ? 'application/pdf' : 'application/octet-stream' }));
      if (pdf && fin) fin.location = url;
      else {
        if (fin) fin.close();
        const a = document.createElement('a');
        a.href = url;
        a.download = o.nome;
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
      setTimeout(() => URL.revokeObjectURL(url), 120000);
    } catch (e) {
      if (fin) fin.close();
      console.error(e);
      toastNonRiuscito('Documento non aperto', e);
    }
  });
}
function _procBase64(buf) {
  const b = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode.apply(null, b.subarray(i, i + 32768));
  return btoa(s);
}
// ---------- GESTIONE (solo amministratore) ----------
function procedureGestione() {
  if (!isAdmin()) return;
  _procVista = 'gestione';
  renderProcedure();
}
async function _procDisegnaGestione() {
  const box = document.getElementById('procedure-content');
  box.innerHTML =
    '<div class="proc-lettura-testa"><button class="btn-secondario" onclick="procedureIndietro()">← Torna alla ricerca</button></div>' +
    '<h2 class="proc-h2">Aggiorna le procedure</h2>' +
    '<div class="proc-zona" id="proc-zona" ondragover="event.preventDefault();this.classList.add(\'sopra\')" ondragleave="this.classList.remove(\'sopra\')" ondrop="event.preventDefault();this.classList.remove(\'sopra\');procedureFile(event.dataTransfer.files)">' +
    '<p><b>Trascina qui i file nuovi</b>, anche tutti insieme (PDF o Word).</p>' +
    '<p>Numero, versione e data si riconoscono da soli. Prima di salvare vedi che cosa cambia.</p>' +
    '<label class="btn-secondario">Scegli i file<input type="file" multiple accept=".pdf,.docx,.txt,.json" hidden onchange="procedureFile(this.files);this.value=\'\'"></label></div>' +
    '<div id="proc-import"></div><h3 class="proc-altre">In vigore</h3><div id="proc-vigore"></div>' +
    '<h3 class="proc-altre">Versioni precedenti e tolte</h3><div id="proc-storico"><p class="proc-nota">Carico…</p></div>';
  _procDisegnaImport();
  const vig = document.getElementById('proc-vigore');
  vig.innerHTML = _procDocs.length
    ? '<div class="proc-scorri"><table class="proc-tab"><thead><tr><th>Procedura</th><th>Versione</th><th>Caricata</th><th></th></tr></thead><tbody>' +
      _procDocs
        .map(
          (d) =>
            '<tr><td>' +
            _procTarga(d) +
            '</td><td>' +
            escP(_procVersione(d) || 'senza data') +
            '</td><td>' +
            _procData(d.caricata_il) +
            '</td><td class="proc-azioni"><button class="btn-secondario" onclick="procedureParole(' +
            d.id +
            ')">Parole di ricerca</button><button class="btn-secondario" onclick="procedureTogli(' +
            d.id +
            ')">Togli</button></td></tr>',
        )
        .join('') +
      '</tbody></table></div>'
    : '<p class="proc-nota">Nessuna procedura caricata.</p>';
  let sto = [];
  try {
    sto = (await _procRpc('procedure_storico', {})) || [];
  } catch (e) {
    console.error(e);
  }
  const el = document.getElementById('proc-storico');
  if (!el) return;
  el.innerHTML = sto.length
    ? '<div class="proc-scorri"><table class="proc-tab"><tbody>' +
      sto
        .slice(0, 200)
        .map(
          (d) =>
            '<tr><td>' +
            _procTarga(d) +
            '</td><td>' +
            escP(_procVersione(d) || 'senza data') +
            '</td><td>' +
            (d.tolta ? 'Tolta' : 'Sostituita') +
            ' il ' +
            _procData(d.sostituita_il) +
            (d.sostituita_da ? ' da ' + escP(d.sostituita_da) : '') +
            '</td><td class="proc-azioni"><button class="btn-secondario" onclick="procedureRipristina(' +
            d.id +
            ')">Rimetti in vigore</button></td></tr>',
        )
        .join('') +
      '</tbody></table></div>'
    : '<p class="proc-nota">Ancora nessuna.</p>';
}
// ---------- LETTURA DEI FILE ----------
// PDF -> testo con le colonne al loro posto (come sulla pagina): serve a non mischiare la colonna
// «Resp.» con le frasi
async function _procPdfTesto(buf) {
  const lib = await _pdfJsPronto();
  const pdf = await lib.getDocument({ data: buf, isEvalSupported: false }).promise;
  const pagine = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const pag = await pdf.getPage(i);
    const largo = pag.getViewport({ scale: 1 }).width;
    const tc = await pag.getTextContent();
    const righe = [];
    tc.items.forEach((it) => {
      if (!it.str || !it.str.trim()) return;
      const x = it.transform[4];
      const y = it.transform[5];
      const alt = Math.abs(it.transform[3]) || 10;
      let r = righe.find((q) => Math.abs(q.y - y) < alt * 0.45);
      if (!r) righe.push((r = { y: y, alt: alt, pezzi: [] }));
      r.pezzi.push({ x: x, fine: x + (it.width || 0), s: it.str });
    });
    righe.sort((a, b) => b.y - a.y);
    const passo = largo / 108;
    let prima = null;
    const out = [];
    righe.forEach((r) => {
      if (prima && prima.y - r.y > Math.max(prima.alt, r.alt) * 1.75) out.push('');
      let s = '';
      let fine = null;
      r.pezzi
        .sort((a, b) => a.x - b.x)
        .forEach((p) => {
          const vuoto = fine == null ? 99 : p.x - fine;
          const col = Math.round(p.x / passo);
          if (fine == null || vuoto > passo * 2.2) s = s.padEnd(Math.max(col, s.length + (s ? 3 : 0)));
          else if (vuoto > passo * 0.18 && !/\s$/.test(s) && !/^\s/.test(p.s)) s += ' ';
          s += p.s;
          fine = p.fine;
        });
      out.push(s.trimEnd());
      prima = r;
    });
    pagine.push(out.join('\n'));
  }
  return pagine.join('\n\f');
}
// intestazioni di un Word (word/header*.xml): il file e uno zip
async function _procWordTestata(buf) {
  try {
    const v = new DataView(buf);
    const b = new Uint8Array(buf);
    let f = buf.byteLength - 22;
    while (f >= 0 && v.getUint32(f, true) !== 0x06054b50) f--;
    if (f < 0) return '';
    let p = v.getUint32(f + 16, true);
    let out = '';
    for (let n = v.getUint16(f + 10, true); n > 0; n--) {
      const met = v.getUint16(p + 10, true);
      const lung = v.getUint32(p + 20, true);
      const nl = v.getUint16(p + 28, true);
      const nome = new TextDecoder().decode(b.subarray(p + 46, p + 46 + nl));
      const loc = v.getUint32(p + 42, true);
      if (/^word\/header\d*\.xml$/.test(nome)) {
        const da = loc + 30 + v.getUint16(loc + 26, true) + v.getUint16(loc + 28, true);
        const dati = b.subarray(da, da + lung);
        const xml =
          met === 0
            ? new TextDecoder().decode(dati)
            : await new Response(new Blob([dati]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
        out +=
          xml
            .replace(/<\/w:p>/g, '\n')
            .replace(/<w:tab\/>/g, ' ')
            .replace(/<[^>]+>/g, '') + '\n';
      }
      p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    const d = document.createElement('textarea');
    d.innerHTML = [...new Set(out.split('\n').map((x) => x.trim()))].filter(Boolean).join('\n');
    return d.value ? d.value + '\n\n' : '';
  } catch (e) {
    console.warn('Intestazione del Word non letta', e);
    return '';
  }
}
// numero, versione, data e titolo dal nome del file e dalla prima pagina
function _procRiconosci(file, testo) {
  const nome = String(file || '')
    .normalize('NFC')
    .replace(/\.(pdf|docx?|txt)$/i, '')
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const testa = String(testo || '').slice(0, 2500);
  const cod = (s) => {
    const a = /(?:^|\s)(\d{1,2})\s?[-–]\s?(\d{3})(?!\d)/.exec(s);
    if (a) return parseInt(a[1]) + '-' + a[2];
    const b = /(?:^|\s)DL[ _]?(\d{2})(?!\d)/i.exec(s);
    return b ? 'DL_' + b[1] : '';
  };
  // dal testo solo se e l intestazione del documento (una riga che comincia con il numero), mai una
  // citazione («vedi direttiva 16-007»)
  const intesta = testa
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 12)
    .find((x) => /^(\d{1,2}\s?[-–]\s?\d{3}|DL[ _]?\d{2})[\s_]/i.test(x));
  const codice = cod(nome) || (intesta ? cod(' ' + intesta.replace(/_/g, ' ')) : '');
  const v = /Versione\s*:?\s*(\d+(?:\.\d+)*)/i.exec(testa);
  const d = /Data\s*:?\s*(\d{1,2})[./](\d{1,2})[./](\d{4})/i.exec(testa);
  let titolo = nome
    .replace(/^\d{1,2}\s?[-–]\s?\d{3}\s*[-–]?\s*/, '')
    .replace(/^DL[ _]?\d{2}\s*/i, '')
    .replace(/\s*(dal|v\.?|vers\.?)\s*[\d.]+$/i, '')
    .trim();
  if (titolo.length < 4) titolo = nome || 'Senza titolo';
  const g = d ? new Date(Date.UTC(+d[3], +d[2] - 1, +d[1])) : null;
  const buona = g && g.getUTCDate() === +d[1] && g.getUTCMonth() === +d[2] - 1; // 31.02 non e una data
  return {
    codice: codice,
    allegato: /\ballegat|\bannex|\bmodulo\b|\bformular|[_ ]F\d+\b/i.test(file),
    titolo: titolo.charAt(0).toUpperCase() + titolo.slice(1),
    versione: v ? v[1] : '',
    data_documento: buona ? d[3] + '-' + d[2].padStart(2, '0') + '-' + d[1].padStart(2, '0') : '',
  };
}
function _procChiave(x) {
  // un allegato o un formulario non e la procedura: ha la sua riga
  const t = ProcedureCerca.parole(x.titolo).join(' ');
  return (x.codice && x.allegato ? x.codice + ' ' + t : x.codice || t).toUpperCase().slice(0, 120);
}
// che cosa succede con questo file rispetto a quella in vigore
function _procConfronta(x) {
  const c = _procDocs.find((d) => d.chiave === x.chiave);
  const liscio = (s) =>
    String(s || '')
      .replace(/\s+/g, ' ')
      .trim();
  if (!c) return { stato: 'nuova', testo: 'Nuova', si: true };
  const stesso = liscio(c.testo) === liscio(x.testo);
  const temi = (l) => JSON.stringify((l || []).filter((t) => !t.mano).map((t) => [t.p == null ? null : t.p, t.f]));
  const stessiTemi = !x.temi || temi(x.temi) === temi(c.temi);
  if (stesso && stessiTemi && c.versione === x.versione && !c.originale && x.originale)
    return { stato: 'diversa', testo: 'Uguale: aggiunge il documento originale', si: true, prima: c, solo: true };
  if (stesso && stessiTemi && c.versione === x.versione)
    return { stato: 'uguale', testo: 'Uguale a quella in vigore', si: false };
  const a = c.data_documento || '';
  const b = x.data_documento || '';
  const num = (v) =>
    String(v || '')
      .split('.')
      .map((n) => parseInt(n) || 0);
  const piuNuova = () => {
    if (a && b && a !== b) return b > a ? 1 : -1;
    const p = num(c.versione);
    const q = num(x.versione);
    for (let i = 0; i < Math.max(p.length, q.length); i++)
      if ((q[i] || 0) !== (p[i] || 0)) return (q[i] || 0) > (p[i] || 0) ? 1 : -1;
    return 0;
  };
  const prima = _procVersione(c) || 'senza data';
  // titolo che non c entra: probabilmente e un altro documento con lo stesso numero
  const pw = (z) =>
    new Set(
      ProcedureCerca.parole(z)
        .filter((w) => w.length > 3 && !ProcedureCerca.VUOTE.has(w))
        .map(ProcedureCerca.radice),
    );
  const a1 = pw(c.titolo);
  const b1 = pw(x.titolo);
  if (!stesso && a1.size && b1.size && ![...a1].some((w) => b1.has(w)))
    return {
      stato: 'incerta',
      testo: 'Titolo diverso da quello in vigore («' + c.titolo + '»): controlla tu',
      si: false,
      prima: c,
    };
  if (!stesso && !b && (!x.versione || !c.versione))
    return {
      stato: 'incerta',
      testo: 'Versione o data non trovata: controlla tu (in vigore: ' + prima + ')',
      si: false,
      prima: c,
    };
  if (stesso)
    return { stato: 'diversa', testo: 'Stesso testo: aggiorna versione o argomenti di ricerca', si: true, prima: c };
  const g = piuNuova();
  if (g > 0) return { stato: 'aggiorna', testo: 'Più recente: sostituisce la ' + prima, si: true, prima: c };
  if (g < 0)
    return { stato: 'vecchia', testo: 'Più vecchia della ' + prima + ' in vigore: non la tocco', si: false, prima: c };
  return { stato: 'diversa', testo: 'Stessa versione e data, ma il testo è diverso', si: true, prima: c };
}
async function procedureFile(lista) {
  if (!isAdmin()) return;
  const files = [...(lista || [])];
  if (!files.length) return;
  const el = document.getElementById('proc-import');
  const righe = [];
  const errori = [];
  await _procPronte(true).catch(() => {}); // il confronto e con quello che c e adesso sul server
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    if (el)
      el.innerHTML = '<p class="proc-nota">Leggo ' + (i + 1) + ' di ' + files.length + ': ' + escP(f.name) + '…</p>';
    try {
      const est = f.name.split('.').pop().toLowerCase();
      if (est === 'json') {
        // raccolta gia pronta (esportata da qui o preparata)
        const j = JSON.parse(await f.text());
        if (!j || j.formato !== 'procedure' || !Array.isArray(j.procedure))
          throw new Error('non è una raccolta di procedure');
        j.procedure.forEach((p) => righe.push(Object.assign({ file: p.file || f.name }, p)));
        continue;
      }
      let testo = '';
      let orig = '';
      if (est === 'pdf' || est === 'docx') orig = _procBase64(await f.arrayBuffer());
      if (est === 'pdf') testo = await _procPdfTesto(await f.arrayBuffer());
      else if (est === 'docx') {
        await libreria('mammoth');
        const bufD = await f.arrayBuffer();
        // versione e data nei Word stanno di solito nell intestazione
        testo = (await _procWordTestata(bufD)) + (await mammoth.extractRawText({ arrayBuffer: bufD })).value;
      } else if (est === 'txt') testo = await f.text();
      else throw new Error('formato non letto: servono PDF o Word (.docx)');
      testo = testo.replace(/\u0000/g, '');
      if (testo.replace(/\s/g, '').length < 100) throw new Error('non contiene testo (è una scansione?)');
      righe.push(Object.assign(_procRiconosci(f.name, testo), { testo: testo, file: f.name, originale: orig }));
    } catch (e) {
      errori.push(f.name + ': ' + ((e && e.message) || e));
    }
  }
  // stesso documento due volte: resta il piu recente
  const per = {};
  righe.forEach((x) => {
    x.chiave = String(x.chiave || _procChiave(x)).toUpperCase();
    const y = per[x.chiave];
    const tieni = !y || (x.data_documento || '') >= (y.data_documento || '');
    if (y)
      errori.push((tieni ? y : x).file + ': stesso documento di ' + (tieni ? x : y).file + ', tenuto il più recente');
    if (tieni) per[x.chiave] = x;
  });
  _procImport = { righe: Object.values(per), errori: errori };
  _procImport.righe.forEach((x) => Object.assign(x, { esito: _procConfronta(x) }));
  const peso = { incerta: -1, aggiorna: 0, nuova: 1, diversa: 2, vecchia: 3, uguale: 4 };
  _procImport.righe.sort((a, b) => peso[a.esito.stato] - peso[b.esito.stato] || a.chiave.localeCompare(b.chiave));
  _procDisegnaImport();
}
function _procDisegnaImport() {
  const el = document.getElementById('proc-import');
  if (!el) return;
  if (!_procImport) {
    el.innerHTML = '';
    return;
  }
  const r = _procImport.righe;
  const conta = (s) => r.filter((x) => x.esito.stato === s).length;
  el.innerHTML =
    '<div class="proc-esito"><p><b>' +
    r.length +
    (r.length === 1 ? ' documento letto' : ' documenti letti') +
    '</b>: ' +
    [
      [conta('aggiorna') + conta('diversa'), 'da aggiornare'],
      [conta('nuova'), 'nuovi'],
      [conta('incerta'), 'da controllare (senza spunta)'],
      [conta('uguale'), 'già uguali'],
      [conta('vecchia'), 'più vecchi (non toccati)'],
    ]
      .filter((x) => x[0])
      .map((x) => x[0] + ' ' + x[1])
      .join(', ') +
    '.</p>' +
    (_procImport.errori.length
      ? '<p class="proc-err">Lasciati fuori: ' + _procImport.errori.map(escP).join('; ') + '</p>'
      : '') +
    '<div class="proc-scorri"><table class="proc-tab"><thead><tr><th></th><th>Numero e titolo</th><th>Versione</th><th>Che cosa succede</th></tr></thead><tbody>' +
    r
      .map(
        (x, i) =>
          '<tr class="proc-st-' +
          x.esito.stato +
          '"><td><input type="checkbox" class="proc-si" data-i="' +
          i +
          '"' +
          (x.esito.si ? ' checked' : '') +
          (x.esito.stato === 'uguale' ? ' disabled' : '') +
          ' aria-label="Salva ' +
          escP(x.titolo) +
          '"></td><td>' +
          _procTarga(x) +
          '</td><td>' +
          escP(_procVersione(x) || 'non trovata') +
          '</td><td>' +
          escP(x.esito.testo) +
          '</td></tr>',
      )
      .join('') +
    '</tbody></table></div><p><button class="btn-salva" onclick="procedureSalva()">Salva quelle con la spunta</button> <button class="btn-secondario" onclick="_procImport=null;_procDisegnaImport()">Annulla</button></p></div>';
}
// gli argomenti restano legati al loro paragrafo: nella versione nuova si ritrova dal titolo
function _procTemiNuovi(vecchio, testo) {
  if (!vecchio || !(vecchio.temi || []).length) return { temi: [], persi: 0 };
  const liscio = (s) => ProcedureCerca.parole(s).join(' ');
  const pv = ProcedureCerca.paragrafi(vecchio.testo);
  const pn = ProcedureCerca.paragrafi(testo);
  let persi = 0;
  const temi = vecchio.temi.map((t) => {
    if (t.p == null || !pv[t.p]) return t;
    const tit = liscio(pv[t.p].tit);
    const corpo = new Set(ProcedureCerca.parole(pv[t.p].testo));
    let meglio = -1;
    let voto = 0;
    pn.forEach((p, i) => {
      const w = ProcedureCerca.parole(p.testo);
      const com = w.filter((x) => corpo.has(x)).length / Math.max(8, w.length, corpo.size);
      const v = com + (tit && liscio(p.tit) === tit ? 0.5 : 0) - Math.abs(i - t.p) * 0.001;
      if (v > voto) {
        voto = v;
        meglio = i;
      }
    });
    if (voto < 0.35) persi++;
    return Object.assign({}, t, { p: voto < 0.35 ? null : meglio });
  });
  return { temi: temi, persi: persi };
}
async function procedureSalva() {
  if (!isAdmin() || !_procImport) return;
  const scelte = [...document.querySelectorAll('.proc-si:checked')].map(
    (c) => _procImport.righe[parseInt(c.dataset.i)],
  );
  if (!scelte.length) {
    toast('Nessuna procedura con la spunta');
    return;
  }
  const vecchie = scelte.filter((x) => x.esito.stato === 'vecchia');
  if (
    vecchie.length &&
    !(await chiediConferma(
      'Attenzione: ' +
        vecchie.map((x) => x.codice || x.titolo).join(', ') +
        ' sono più VECCHIE di quelle in vigore.\n\nLe metto in vigore lo stesso?',
    ))
  )
    return;
  let persi = 0;
  const dati = scelte.map((x) => {
    const o = {
      chiave: x.chiave,
      codice: x.codice || '',
      titolo: x.titolo,
      versione: x.versione || '',
      data_documento: x.data_documento || '',
      testo: x.testo,
      file: x.file || '',
    };
    if (x.originale) o.originale = x.originale;
    if (x.priorita) o.priorita = x.priorita;
    // chi era in vigore quando si e confrontato: se nel frattempo e cambiata il server rifiuta
    const inV = _procDocs.find((d) => d.chiave === x.chiave);
    o.atteso = inV ? inV.id : 0;
    const aMano = ((inV && inV.temi) || []).filter((t) => t.mano);
    if (x.temi && !x.esito.solo) o.temi = x.temi.filter((t) => !t.mano).concat(aMano);
    else if (x.esito.solo) {
      // stesso testo: resta quello in vigore, si aggiunge solo il file
      o.testo = x.esito.prima.testo;
      o.titolo = x.esito.prima.titolo;
    } else if (x.esito.prima) {
      const t = _procTemiNuovi(x.esito.prima, x.testo);
      o.temi = t.temi;
      persi += t.persi;
      // il titolo gia sistemato resta (quello del file spesso e abbreviato)
      o.titolo = x.esito.prima.titolo;
    }
    return o;
  });
  await unaVoltaSola('procedure-salva', async () => {
    try {
      // a gruppi di qualche mega: con i documenti originali un invio solo sarebbe troppo grande
      const r = { nuove: 0, aggiornate: 0, uguali: 0 };
      let gruppo = [];
      let peso = 0;
      const falliti = [];
      const manda = async (l) => {
        const x = await _procRpc('procedure_salva', { p_righe: l });
        ['nuove', 'aggiornate', 'uguali'].forEach((k) => (r[k] += x[k] || 0));
      };
      const invia = async () => {
        if (!gruppo.length) return;
        try {
          await manda(gruppo);
        } catch (e) {
          // uno difettoso non ferma gli altri: si riprova uno per uno
          for (const x of gruppo)
            try {
              await manda([x]);
            } catch (e2) {
              falliti.push((x.codice || x.titolo) + ': ' + erroreInChiaro((e2 && e2.message) || e2));
            }
        }
        gruppo = [];
        peso = 0;
      };
      for (let i = 0; i < dati.length; i++) {
        const q = dati[i].testo.length + (dati[i].originale || '').length;
        if (gruppo.length && peso + q > 3e6) {
          await invia();
          toast('Salvo le procedure… ' + i + ' di ' + dati.length);
        }
        gruppo.push(dati[i]);
        peso += q;
      }
      await invia();
      if (falliti.length)
        await mostraAvviso('Non salvate:\n\n• ' + falliti.join('\n• ') + '\n\nTutte le altre sono a posto.');
      _procImport = null;
      toast(
        'Procedure salvate: ' +
          r.aggiornate +
          ' aggiornate, ' +
          r.nuove +
          ' nuove' +
          (r.uguali ? ', ' + r.uguali + ' già uguali' : '') +
          (persi
            ? '. ' + persi + ' argomenti di ricerca hanno perso il loro punto: valgono per tutta la procedura'
            : ''),
      );
      await _procPronte(true);
      renderProcedure();
    } catch (e) {
      console.error(e);
      toastNonRiuscito('Procedure non salvate tutte: riprova, quelle già salvate risultano uguali', e);
      await _procPronte(true).catch(() => {});
    }
  });
}
async function procedureTogli(id) {
  const d = _procDocs.find((x) => x.id === id);
  if (!d || !isAdmin()) return;
  if (
    !(await chiediConferma(
      'Tolgo ' +
        (d.codice || d.titolo) +
        ' dalla ricerca?\n\nResta fra le versioni precedenti: si può rimettere in vigore.',
    ))
  )
    return;
  try {
    await _procRpc('procedure_togli', { p_id: id });
    toast('Procedura tolta');
    await _procPronte(true);
    renderProcedure();
  } catch (e) {
    toastNonRiuscito('Procedura non tolta', e);
  }
}
async function procedureRipristina(id) {
  if (
    !isAdmin() ||
    !(await chiediConferma('Rimetto in vigore questa versione?\n\nQuella di adesso passa fra le precedenti.'))
  )
    return;
  try {
    await _procRpc('procedure_ripristina', { p_id: id });
    toast('Versione rimessa in vigore');
    await _procPronte(true);
    renderProcedure();
  } catch (e) {
    toastNonRiuscito('Versione non ripristinata', e);
  }
}
// parole con cui cercarla: utili quando in sala una cosa si chiama in un altro modo
async function procedureParole(id) {
  const d = _procDocs.find((x) => x.id === id);
  if (!d || !isAdmin()) return;
  const mie = (d.temi || []).filter((t) => t.p == null && t.mano).flatMap((t) => t.f || []);
  const v = await chiediTesto(
    'Come si cerca ' +
      (d.codice || d.titolo) +
      ' con le vostre parole? Separa con una virgola (es. «soldi per terra, portafoglio trovato»).',
    mie.join(', '),
    { titolo: 'Parole di ricerca' },
  );
  if (v === null) return;
  const f = String(v)
    .split(/[,;\n]/)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 60);
  const temi = (d.temi || []).filter((t) => !(t.p == null && t.mano));
  if (f.length) temi.push({ p: null, mano: true, f: f });
  try {
    await _procRpc('procedure_modifica', { p_id: id, p_dati: { temi: temi, atteso: d.modificata_il } });
    toast('Parole di ricerca salvate');
    await _procPronte(true);
    renderProcedure();
  } catch (e) {
    toastNonRiuscito('Parole non salvate', e);
  }
}

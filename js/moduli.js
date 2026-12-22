/**
 * Diario Collaboratori · Casino Lugano SA
 * © 2026 Suisse Prestige Sagl, Via Rinaldo Simen 18, 6900 Lugano, Svizzera. Tutti i diritti riservati.
 * Uso consentito solo con licenza (vedi il file LICENZA).
 * File: moduli.js
 */

// ================================================================
// SEZIONE 8: MODULI DISCIPLINARI
// Allineamento, Apprezzamento, RDI · form e PDF
// ================================================================
// MODULI DISCIPLINARI
// TESTO SCRITTO NON SI BUTTA VIA (22/12/2026): aprire un altro modulo, un testo pronto o un
// file svuotava senza chiedere i campi gia compilati. I valori di partenza si annotano quando
// il modulo e pronto: si chiede solo se la persona ha cambiato qualcosa.
let _moduloPartenza = null;
function moduloSegnaPartenza() {
  _moduloPartenza = _finestraFoto(document.getElementById('modulo-form-area'));
}
function moduloHaTestoScritto() {
  const area = document.getElementById('modulo-form-area');
  if (!area || area.style.display === 'none' || !area.innerHTML.trim() || !_moduloPartenza) return false;
  return [..._moduloPartenza.keys()].some((el) => area.contains(el)) && _finestraCambiata(_moduloPartenza);
}
async function moduloPuoSostituire() {
  if (!moduloHaTestoScritto()) return true;
  return chiediConferma('Il modulo aperto ha del testo scritto e non ancora salvato. Sostituirlo?', {
    titolo: 'Testo non salvato',
    ok: 'Sostituisci il testo',
    annulla: 'Tieni il mio testo',
    pericolo: true,
    attenzione: true,
  });
}
// scelta dalla pagina: Allineamento, Apprezzamento, RDI
async function apriModuloNuovo(tipo) {
  if (await moduloPuoSostituire()) apriModulo(tipo);
}
// il modulo si apre sotto i riquadri: si porta in vista e il cursore va sul primo campo
// (prima il ridisegno della barra riportava la pagina in alto e sembrava non succedere niente)
function _moduloInVista(area) {
  area.scrollIntoView({ behavior: 'smooth', block: 'start' });
  if (window.matchMedia && matchMedia('(pointer: coarse)').matches) return;
  const el = document.getElementById('mod-collaboratore');
  if (el) el.focus({ preventScroll: true });
  const drop = document.getElementById('ac-mod-nomi');
  if (drop) drop.classList.remove('show'); // l elenco si apre quando si scrive
}
function apriModulo(tipo) {
  // Modulo NUOVO = stato pulito. Prima, se era aperto un modulo salvato (per
  // esempio un allineamento) e si premeva "Nuovo RDI" senza Annulla, il
  // programma restava in modifica e salvava il contenuto del nuovo modulo
  // SOPRA quello aperto prima. apriModuloSalvato imposta l id DOPO questa chiamata.
  window._editModuloId = null;
  window._editModuloOrig = null;
  window._importedFileData = null;
  _moduloFotoB64 = null;
  const area = document.getElementById('modulo-form-area');
  area.style.display = 'block';
  const op = getOperatore() || '';
  const oggi = new Date().toLocaleDateString('it-IT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  let html = '<div class="main-card" style="margin-top:18px"><div class="card-header">';
  const aiBox =
    '<div class="ai-gen-box"><div style="display:flex;align-items:center;gap:8px;margin-bottom:8px"><span style="font-size:var(--fs-lg,1.0625rem)"><i class="icx icx-stella-piena"></i></span><strong style="font-size:var(--fs-base,.9375rem)">Genera con AI</strong><span style="font-size:var(--fs-sm,.8125rem);color:var(--muted)">Descrivi la situazione e l\'AI compila tutti i campi</span></div><textarea id="ai-gen-prompt" placeholder="Es: Cognome Nome – cassa – acquisto crediti senza documento – cliente non identificato – 22:45 – 08.03.2026 – 2000 CHF – LOG 7834&#10;&#10;Oppure: Cognome Nome – valet – alle 23:10 ha consegnato il veicolo sbagliato al cliente – 05.03.2026 – IR 4521" style="width:100%;min-height:70px;padding:10px;border:1px solid var(--line);border-radius:4px;font-size:var(--fs-md,.875rem);background:var(--paper);color:var(--ink);resize:vertical"></textarea><div style="margin-top:8px;display:flex;gap:8px;align-items:center;flex-wrap:wrap"><button class="btn-ai" id="btn-ai-gen" onclick="generaModuloAI(\'' +
    tipo +
    '\')">Genera tutti i campi</button><button class="btn-ai btn-ai-oro" onclick="document.getElementById(\'modulo-foto-input\').click()" title="La foto resta sul tuo computer come riferimento: per riservatezza non viene inviata all\'AI">Allega foto (resta locale)</button><input type="file" id="modulo-foto-input" accept="image/*" style="display:none" onchange="moduloFotoPreview(this)"><span id="modulo-foto-name" style="font-size:var(--fs-sm,.8125rem);color:var(--muted)"></span><button id="modulo-foto-remove" onclick="moduloFotoRimuovi()" style="display:none;background:none;border:1px solid var(--accent);color:var(--accent);padding:2px 8px;border-radius:2px;font-size:var(--fs-sm,.8125rem);font-weight:700;cursor:pointer;font-family:Source Sans 3,sans-serif">X</button><span id="ai-gen-status" style="font-size:var(--fs-sm,.8125rem);color:var(--muted)"></span></div><div id="modulo-foto-preview" style="display:none;margin-top:8px"><img id="modulo-foto-img" style="max-width:200px;max-height:140px;border-radius:3px;border:1px solid var(--line)"></div></div>';
  if (tipo === 'allineamento') {
    html += 'Rilevamento di non conformità e colloquio di allineamento</div><div style="padding:18px">';
    html += aiBox;
    html +=
      '<div class="modulo-field"><label>Collaboratore</label><div class="ac-wrap"><input type="text" id="mod-collaboratore" placeholder="Nome collaboratore..." oninput="acFiltra(\'mod-collaboratore\',\'ac-mod-nomi\')" onfocus="acFiltra(\'mod-collaboratore\',\'ac-mod-nomi\')"><div class="ac-drop" id="ac-mod-nomi"></div></div></div>';
    html +=
      '<div class="modulo-field"><label>Resp. Settore</label><input type="text" id="mod-resp" value="' +
      escP(moduloRespSettore()) +
      '"></div>';
    html += '<div class="modulo-field"><label>Data</label><input type="text" id="mod-data" value="' + oggi + '"></div>';
    html +=
      '<div class="modulo-field"><label>Non conformità rilevata (descrizione)</label><textarea id="mod-non-conf" placeholder="Descrizione della non conformità..."></textarea><div class="btn-ai-wrap"><button class="btn-ai" onclick="miglioraTesto(\'mod-non-conf\',\'non conformità\')">Migliora testo con AI</button></div></div>';
    html +=
      '<div class="modulo-field"><label>Obiettivo concordato onde evitare il ripetersi della non conformità</label><textarea id="mod-obiettivo" placeholder="Obiettivo concordato..."></textarea><div class="btn-ai-wrap"><button class="btn-ai" onclick="miglioraTesto(\'mod-obiettivo\',\'obiettivo concordato\')">Migliora testo con AI</button></div></div>';
    html +=
      '<div class="modulo-field"><label>Scadenza</label><input type="text" id="mod-scadenza" placeholder="' +
      escP(_moduloScadenzaVuota(tipo)) +
      '">' +
      _moduloScadenzaAiuti(tipo) +
      '</div>';
  } else if (tipo === 'apprezzamento') {
    html += 'Colloquio di apprezzamento</div><div style="padding:18px">';
    html += aiBox;
    html +=
      '<div class="modulo-field"><label>Collaboratore</label><div class="ac-wrap"><input type="text" id="mod-collaboratore" placeholder="Nome collaboratore..." oninput="acFiltra(\'mod-collaboratore\',\'ac-mod-nomi\')" onfocus="acFiltra(\'mod-collaboratore\',\'ac-mod-nomi\')"><div class="ac-drop" id="ac-mod-nomi"></div></div></div>';
    html +=
      '<div class="modulo-field"><label>Resp. Settore</label><input type="text" id="mod-resp" value="' +
      escP(moduloRespSettore()) +
      '"></div>';
    html += '<div class="modulo-field"><label>Data</label><input type="text" id="mod-data" value="' + oggi + '"></div>';
    html +=
      '<div class="modulo-field"><label>Descrizione</label><textarea id="mod-descrizione" placeholder="Descrizione dell\'apprezzamento..."></textarea><div class="btn-ai-wrap"><button class="btn-ai" onclick="miglioraTesto(\'mod-descrizione\',\'apprezzamento\')">Migliora testo con AI</button></div></div>';
    html +=
      '<div class="modulo-field"><label>Osservazioni da parte del Resp. Settore</label><textarea id="mod-osservazioni" placeholder="Osservazioni..."></textarea><div class="btn-ai-wrap"><button class="btn-ai" onclick="miglioraTesto(\'mod-osservazioni\',\'osservazioni\')">Migliora testo con AI</button></div></div>';
  } else if (tipo === 'rdi') {
    html += 'Rapporto disciplinare interno (RDI)</div><div style="padding:18px">';
    html += aiBox;
    html +=
      '<div class="modulo-field"><label>Collaboratore</label><div class="ac-wrap"><input type="text" id="mod-collaboratore" placeholder="Nome collaboratore..." oninput="acFiltra(\'mod-collaboratore\',\'ac-mod-nomi\')" onfocus="acFiltra(\'mod-collaboratore\',\'ac-mod-nomi\')"><div class="ac-drop" id="ac-mod-nomi"></div></div></div>';
    html +=
      '<div class="modulo-field"><label>Resp. Settore</label><input type="text" id="mod-resp" value="' +
      escP(moduloRespSettore()) +
      '"></div>';
    html += '<div class="modulo-field"><label>Data</label><input type="text" id="mod-data" value="' + oggi + '"></div>';
    html +=
      '<div class="modulo-field"><label>Non conformità rilevata</label><textarea id="mod-non-conf" placeholder="Descrizione della non conformità..."></textarea><div class="btn-ai-wrap"><button class="btn-ai" onclick="miglioraTesto(\'mod-non-conf\',\'non conformità\')">Migliora testo con AI</button></div></div>';
    html +=
      '<div class="modulo-field"><label>Obiettivo concordato onde evitare il ripetersi della non conformità</label><textarea id="mod-obiettivo" placeholder="Obiettivo concordato..."></textarea><div class="btn-ai-wrap"><button class="btn-ai" onclick="miglioraTesto(\'mod-obiettivo\',\'obiettivo concordato\')">Migliora testo con AI</button></div></div>';
    html +=
      '<div class="modulo-field"><label>Scadenza (termine di verifica)</label><input type="text" id="mod-scadenza" placeholder="' +
      escP(_moduloScadenzaVuota(tipo)) +
      '">' +
      _moduloScadenzaAiuti(tipo) +
      '</div>';
    html +=
      '<div class="modulo-field"><label>Livello RDI</label><select id="mod-livello"><option value="I">I° livello</option><option value="II">II° livello (grave)</option></select></div>';
  }
  html +=
    '<div class="modulo-field" style="margin-top:16px;padding-top:14px;border-top:1px solid var(--line)"><label>Modalit\u00E0 firma</label><div style="display:flex;flex-wrap:wrap;gap:8px 18px;margin-bottom:8px"><label style="display:inline-flex;align-items:center;gap:6px;font-size:var(--fs-md,.875rem);font-weight:400;cursor:pointer;width:auto;margin:0"><input type="radio" name="firma-tipo" value="cartacea" checked onchange="toggleFirmaDigitale()" style="width:auto;flex:0 0 auto;margin:0;padding:0"> <i class="icx icx-penna"></i> Cartacea (stampa e firma a mano)</label><label style="display:inline-flex;align-items:center;gap:6px;font-size:var(--fs-md,.875rem);font-weight:400;cursor:pointer;width:auto;margin:0"><input type="radio" name="firma-tipo" value="digitale" onchange="toggleFirmaDigitale()" style="width:auto;flex:0 0 auto;margin:0;padding:0"> <i class="icx icx-modifica"></i> Digitale (firma sullo schermo)</label></div><div id="firma-digitale-box" style="display:none"><div class="firma-canvas-wrap"><div class="firma-canvas-box"><small>Firma Resp. Settore</small><canvas id="firma-resp-canvas" class="firma-canvas" width="560" height="200"></canvas><button onclick="clearFirma(\'firma-resp-canvas\')">Cancella</button></div><div class="firma-canvas-box"><small>Firma Collaboratore</small><canvas id="firma-collab-canvas" class="firma-canvas" width="560" height="200"></canvas><button onclick="clearFirma(\'firma-collab-canvas\')">Cancella</button></div></div></div></div>';
  html +=
    '<div style="display:flex;gap:12px;margin-top:18px"><button class="btn-salva" onclick="generaModuloPDF(\'' +
    tipo +
    '\')">Genera PDF</button><button class="btn-secondario" onclick="chiudiModulo()">Annulla</button></div>';
  html += '</div></div>';
  area.innerHTML = html;
  applicaVisibilita();
  _moduloInVista(area);
  moduloSegnaPartenza();
  // Auto-resize textarea in base al contenuto
  setTimeout(() => {
    area.querySelectorAll('textarea').forEach((ta) => {
      ta.addEventListener('input', function () {
        this.style.height = 'auto';
        this.style.height = Math.max(80, this.scrollHeight) + 'px';
      });
      // Resize iniziale se ha già contenuto
      if (ta.value) {
        ta.style.height = 'auto';
        ta.style.height = Math.max(80, ta.scrollHeight) + 'px';
      }
    });
  }, 100);
}
function chiudiModulo() {
  document.getElementById('modulo-form-area').style.display = 'none';
  document.getElementById('modulo-form-area').innerHTML = '';
  _moduloPartenza = null;
  window._editModuloId = null;
}
// FIRMA DIGITALE
function toggleFirmaDigitale() {
  const d = document.querySelector('input[name="firma-tipo"][value="digitale"]');
  const box = document.getElementById('firma-digitale-box');
  if (!d || !box) return;
  box.style.display = d.checked ? '' : 'none';
  if (d.checked)
    setTimeout(() => {
      initFirmaCanvas('firma-resp-canvas');
      initFirmaCanvas('firma-collab-canvas');
    }, 50);
}
function initFirmaCanvas(canvasId) {
  const c = document.getElementById(canvasId);
  if (!c || c._firmInit) return;
  c._firmInit = true;
  const ctx = c.getContext('2d');
  ctx.strokeStyle = '#1a1208';
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  let drawing = false,
    lx = 0,
    ly = 0;
  function gp(e) {
    const r = c.getBoundingClientRect();
    const sx = c.width / r.width,
      sy = c.height / r.height;
    if (e.touches) {
      const t = e.touches[0];
      return [(t.clientX - r.left) * sx, (t.clientY - r.top) * sy];
    }
    return [e.offsetX * sx, e.offsetY * sy];
  }
  c.addEventListener('mousedown', (e) => {
    drawing = true;
    c._firmaToccata = true;
    [lx, ly] = gp(e);
  });
  c.addEventListener('mousemove', (e) => {
    if (!drawing) return;
    const [x, y] = gp(e);
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.lineTo(x, y);
    ctx.stroke();
    [lx, ly] = [x, y];
  });
  c.addEventListener('mouseup', () => (drawing = false));
  c.addEventListener('mouseleave', () => (drawing = false));
  c.addEventListener(
    'touchstart',
    (e) => {
      e.preventDefault();
      drawing = true;
      c._firmaToccata = true;
      [lx, ly] = gp(e);
    },
    { passive: false },
  );
  c.addEventListener(
    'touchmove',
    (e) => {
      e.preventDefault();
      if (!drawing) return;
      const [x, y] = gp(e);
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(x, y);
      ctx.stroke();
      [lx, ly] = [x, y];
    },
    { passive: false },
  );
  c.addEventListener(
    'touchend',
    (e) => {
      e.preventDefault();
      drawing = false;
    },
    { passive: false },
  );
}
function clearFirma(canvasId) {
  const c = document.getElementById(canvasId);
  if (!c) return;
  c.getContext('2d').clearRect(0, 0, c.width, c.height);
  c._firmaToccata = true;
}
function getFirmaB64(canvasId) {
  const c = document.getElementById(canvasId);
  if (!c) return null;
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  for (let i = 3; i < d.length; i += 4) {
    if (d[i] > 0) return c.toDataURL('image/png');
  }
  return null;
}
// Ritorna una Promise risolta a firma disegnata: chi ristampa il PDF la
// attende, altrimenti il documento usciva prima del caricamento dell'immagine.
function loadFirmaToCanvas(canvasId, b64) {
  const c = document.getElementById(canvasId);
  if (!c || !b64) return Promise.resolve(false);
  return new Promise((res) => {
    const ctx = c.getContext('2d');
    const img = new Image();
    img.onload = () => {
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      // firma caricata dal modulo salvato: finche' non si ridisegna resta l'immagine originale
      c._firmaToccata = false;
      res(true);
    };
    img.onerror = () => res(false);
    img.src = b64;
  });
}
// logo dei PDF (_logoB64, _loadLogo, identitaLogoPdf): js/identita.js
// nome dell azienda nelle richieste all intelligenza artificiale, con la sigla se c e
function _idAziendaPrompt() {
  const id = identita();
  return id.azienda + (id.sigla ? ' (' + id.sigla + ')' : '');
}
// Esempi pronti sotto il campo: e' un TERMINE, non una frase. Senza un aiuto
// chiaro ci si scriveva dentro l'obiettivo, e sul documento ufficiale non ci
// stava bene.
function _moduloScadenzaAiuti(tipo) {
  const oggi = new Date();
  oggi.setDate(oggi.getDate() + 30);
  const fra30 = 'Entro il ' + oggi.toLocaleDateString('it-IT');
  const vuota = _moduloScadenzaVuota(tipo);
  const voci = [vuota, 'Entro 30 giorni', fra30];
  return (
    '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:5px;align-items:center">' +
    '<span style="font-size:var(--fs-sm,.8125rem);color:var(--muted)">E un termine, non una frase. Vuoto = "' +
    escP(vuota) +
    '". Esempi:</span>' +
    voci
      .map(
        (v) =>
          '<button type="button" onclick="_moduloScadenzaMetti(\'' +
          _jsArg(v) +
          '\')" style="font-size:var(--fs-sm,.8125rem);padding:2px 8px;border:1px solid var(--line);border-radius:10px;background:var(--paper2);color:var(--ink);cursor:pointer">' +
          escP(v) +
          '</button>',
      )
      .join('') +
    '</div>'
  );
}
function _moduloScadenzaMetti(v) {
  const el = document.getElementById('mod-scadenza');
  if (!el) return;
  el.value = v;
  el.focus();
}
// SCADENZA DEI MODULI DISCIPLINARI
// Il campo e' il TERMINE entro cui va raggiunto l'obiettivo, non una frase.
// Lasciandolo vuoto vale la formula standard; scrivendoci qualcosa vale quello
// che ha scritto l'operatore. Il valore finisce in UN SOLO punto del PDF: prima
// veniva stampato sia sotto il titolo "Scadenza" sia dentro la frase di
// chiusura, e chi ci scriveva una frase se la ritrovava ripetuta due volte.
// La formula standard e un testo del modello del documento (Modelli dei documenti,
// js/modelli-documenti.js); questa costante e il testo originale.
const MODULI_SCADENZA_DEFAULT = 'A partire da subito';
function _moduloScadenzaVuota(tipo, testi) {
  if (typeof modelloTesti !== 'function' || !MODELLI_DOC[tipo]) return MODULI_SCADENZA_DEFAULT;
  return modelloSostituisci((testi || modelloTesti(tipo)).scad_vuota, modelloValori({}));
}
function _moduloScadenza(valore, tipo, testi) {
  const v = String(valore == null ? '' : valore).trim();
  return v || (tipo ? _moduloScadenzaVuota(tipo, testi) : MODULI_SCADENZA_DEFAULT);
}
// Responsabile di settore proposto nei moduli: personalizzabile per reparto in
// Impostazioni. Prima il nome era scritto fisso dentro il programma, quindi
// ogni settore si trovava davanti il responsabile di un altro.
const MODULI_RESP_DEFAULT = { slots: 'Sig.ra Fertitta Lara' };
function moduloRespSettore(rep) {
  const cfg = (typeof moduliRespCfg !== 'undefined' && moduliRespCfg) || {};
  const k = rep || (typeof currentReparto !== 'undefined' ? currentReparto : 'slots');
  const v = cfg[k];
  if (v != null && String(v).trim()) return String(v).trim();
  return MODULI_RESP_DEFAULT[k] || '';
}
// UN CLIC ALLA VOLTA (controllo moduli 11/12/2026): il doppio clic su Genera PDF salvava il
// modulo due volte (due righe, due voci nel registro, conteggi e avvisi doppi)
function generaModuloPDF(tipo) {
  return unaVoltaSola('moduli-genera', () => _generaModuloPDFEsegui(tipo));
}
// data del modulo: gg/mm/aaaa vera (anche con . o -, anno a due cifre); '' se non valida
function _moduloDataValida(v) {
  const m = String(v || '')
    .trim()
    .match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2}|\d{4})$/);
  if (!m) return '';
  const g = parseInt(m[1]);
  const me = parseInt(m[2]);
  const a = m[3].length === 2 ? 2000 + parseInt(m[3]) : parseInt(m[3]);
  const d = new Date(a, me - 1, g, 12);
  if (d.getFullYear() !== a || d.getMonth() !== me - 1 || d.getDate() !== g) return '';
  return String(g).padStart(2, '0') + '/' + String(me).padStart(2, '0') + '/' + a;
}
async function _generaModuloPDFEsegui(tipo) {
  if (!(await assicuraLibreria('jspdf'))) return;
  if (!(await assicuraLibreria('qrcode'))) return;
  // Cattura SUBITO i flag, prima di qualsiasi await (race condition con ristampaModuloPDF)
  const _isRistampaSnap = !!window._isRistampa;
  let _isEditSnap = !!window._editModuloId;
  // seconda barriera: si aggiorna un modulo esistente solo se e dello stesso
  // tipo del modulo a video; altrimenti si crea un modulo nuovo
  if (_isEditSnap) {
    const m0 = moduliCache.find((x) => x.id === window._editModuloId);
    if (!m0 || m0.tipo !== tipo) {
      window._editModuloId = null;
      window._editModuloOrig = null;
      _isEditSnap = false;
    }
  }
  // la ristampa non scrive nulla; creare o modificare si'
  if (!_isRistampaSnap && !_puoScrivereModuli()) {
    toastErrore(
      'Non puoi creare o modificare moduli in questo settore (pagina Moduli non tua o settore in sola lettura): chiedi all’amministratore',
    );
    return;
  }
  let collab = capitalizzaNome((document.getElementById('mod-collaboratore') || {}).value || '');
  const resp = ((document.getElementById('mod-resp') || {}).value || '').trim();
  let data = ((document.getElementById('mod-data') || {}).value || '').trim();
  if (!collab) {
    toast('Inserisci il nome del collaboratore');
    _highlightField('mod-collaboratore');
    return;
  }
  // DATA E RESPONSABILE (controllo moduli 11/12/2026): prima un modulo usciva con la data e il
  // responsabile vuoti, o con una data impossibile come 32/13/2026. La ristampa di un modulo
  // vecchio resta com e.
  if (!_isRistampaSnap) {
    const dv = _moduloDataValida(data);
    if (!dv) {
      toastErrore(
        'Data non valida: scrivila come giorno/mese/anno, per esempio ' + new Date().toLocaleDateString('it-IT'),
      );
      _highlightField('mod-data');
      return;
    }
    data = dv;
    document.getElementById('mod-data').value = dv;
    if (!resp) {
      toastErrore('Scrivi il nome del responsabile di settore');
      _highlightField('mod-resp');
      return;
    }
  }
  // finestra "Nome simile" chiusa (clic fuori o Esc): il modulo non si genera. La RISTAMPA
  // non chiede: il nome e quello del modulo salvato (anche di chi non e piu nella lista)
  if (!_isRistampaSnap) collab = await _verificaNome(collab, true);
  if (!collab) return;
  document.getElementById('mod-collaboratore').value = collab;
  // ALLINEAMENTO e RDI finiscono nel fascicolo personale: se mancano la non
  // conformita' o l'obiettivo il documento esce ufficiale ma vuoto, quindi si
  // chiede conferma invece di stamparlo in silenzio.
  if (!_isRistampaSnap && (tipo === 'allineamento' || tipo === 'rdi')) {
    const vuoti = [];
    if (!((document.getElementById('mod-non-conf') || {}).value || '').trim()) vuoti.push('Non conformità rilevata');
    if (!((document.getElementById('mod-obiettivo') || {}).value || '').trim()) vuoti.push('Obiettivo concordato');
    if (vuoti.length) {
      if (
        !(await chiediConferma(
          'Questo documento va nel fascicolo personale di ' +
            collab +
            ' e manca:\n\n• ' +
            vuoti.join('\n• ') +
            '\n\nGenerarlo comunque?',
        ))
      ) {
        _highlightField(
          vuoti.length === 2 || vuoti[0].indexOf('Non conformità') === 0 ? 'mod-non-conf' : 'mod-obiettivo',
        );
        return;
      }
    }
  }
  // APPREZZAMENTO senza descrizione e senza osservazioni: usciva con le sole intestazioni
  if (!_isRistampaSnap && tipo === 'apprezzamento') {
    const vuoto =
      !((document.getElementById('mod-descrizione') || {}).value || '').trim() &&
      !((document.getElementById('mod-osservazioni') || {}).value || '').trim();
    if (
      vuoto &&
      !(await chiediConferma(
        'Il colloquio di apprezzamento di ' + collab + ' non ha né descrizione né osservazioni.\n\nGenerarlo comunque?',
      ))
    ) {
      _highlightField('mod-descrizione');
      return;
    }
  }
  // Firma digitale
  const isDigFirma = document.querySelector('input[name="firma-tipo"][value="digitale"]');
  // QR code ID
  const existingQr = window._editModuloId && moduliCache.find((x) => x.id === window._editModuloId);
  const _datiOrig = (existingQr && existingQr.dati) || {};
  // una firma ricaricata dal modulo salvato e non ridisegnata resta l'immagine originale: rileggerla
  // dal canvas la ricodificava e il modulo risultava "modificato" senza che nessuno l'avesse toccato
  const _firmaDi = (canvasId, orig) => {
    const el = document.getElementById(canvasId);
    if (orig && el && el._firmaToccata === false) return orig;
    return getFirmaB64(canvasId);
  };
  const _fResp = isDigFirma && isDigFirma.checked ? _firmaDi('firma-resp-canvas', _datiOrig.firma_resp) : null;
  const _fCollab = isDigFirma && isDigFirma.checked ? _firmaDi('firma-collab-canvas', _datiOrig.firma_collab) : null;
  const moduloQrId =
    existingQr && existingQr.dati && existingQr.dati.qr_code
      ? existingQr.dati.qr_code
      : Date.now().toString(36) + Math.random().toString(36).substr(2, 4);
  // MODELLO DEL DOCUMENTO (testi fissi): quello in uso; la RISTAMPA di un modulo salvato usa
  // i testi di quando e stato fatto (salvati nel modulo solo se diversi dagli originali):
  // senza modello_testi il modulo e stato fatto con i testi ORIGINALI ({}), non con quelli
  // cambiati dopo
  if (typeof modelliCarica === 'function') await modelliCarica();
  // 23/10/2026: anche la MODIFICA di un modulo salvato tiene i testi di allora (correggere un refuso
  // non deve cambiare titolo, frasi e distribuzione con quelli del modello di oggi)
  const testiSalvati =
    (_isRistampaSnap || _isEditSnap) && existingQr
      ? (existingQr.dati && existingQr.dati.modello_testi) || {}
      : undefined;
  const doc = _pdfModuloDisciplinare(
    tipo,
    {
      collab: collab,
      resp: resp,
      data: data,
      settore: repartoNomeDocumento((existingQr && existingQr.reparto_dip) || currentReparto),
      nonConf: (document.getElementById('mod-non-conf') || {}).value || '',
      obiettivo: (document.getElementById('mod-obiettivo') || {}).value || '',
      scadenza: (document.getElementById('mod-scadenza') || {}).value,
      livello: (document.getElementById('mod-livello') || {}).value || 'I',
      desc: (document.getElementById('mod-descrizione') || {}).value || '',
      oss: (document.getElementById('mod-osservazioni') || {}).value || '',
      fResp: _fResp,
      fCollab: _fCollab,
      qrId: moduloQrId,
    },
    testiSalvati,
  );
  mostraPdfPreview(
    doc,
    'Modulo_' +
      moduloTipoEtichetta(tipo).replace(/\s+/g, '_') +
      '_' +
      collab.replace(/\s+/g, '_') +
      '_' +
      data.replace(/\//g, '-') +
      '.pdf',
    'Modulo ' + moduloTipoEtichetta(tipo) + ' · ' + collab,
  );
  // Salva/aggiorna nel database. In modifica si parte dai dati salvati: le voci che il modulo non
  // mostra (testi di allora, campi di versioni vecchie) restano come sono
  const dati = _isEditSnap ? JSON.parse(JSON.stringify(_datiOrig)) : {};
  dati.qr_code = moduloQrId;
  delete dati.firma_resp;
  delete dati.firma_collab;
  if (_fResp) dati.firma_resp = _fResp;
  if (_fCollab) dati.firma_collab = _fCollab;
  dati.firma_digitale = !!(isDigFirma && isDigFirma.checked);
  if (tipo === 'allineamento' || tipo === 'rdi') {
    dati.non_conformita = (document.getElementById('mod-non-conf') || {}).value || '';
    dati.obiettivo = (document.getElementById('mod-obiettivo') || {}).value || '';
    dati.scadenza = (document.getElementById('mod-scadenza') || {}).value || '';
    if (tipo === 'rdi') dati.livello = (document.getElementById('mod-livello') || {}).value || 'I';
  } else if (tipo === 'apprezzamento') {
    dati.descrizione = (document.getElementById('mod-descrizione') || {}).value || '';
    dati.osservazioni = (document.getElementById('mod-osservazioni') || {}).value || '';
  }
  // testi del modello cambiati rispetto agli originali (con i testi originali non si salva niente);
  // un modulo modificato tiene quelli con cui e' stato fatto (gia' in dati)
  if (!_isEditSnap) {
    const testiUsati = typeof modelloTestiCambiati === 'function' ? modelloTestiCambiati(tipo) : {};
    if (Object.keys(testiUsati).length) dati.modello_testi = testiUsati;
  }
  const isEdit = _isEditSnap;
  const isRistampa = _isRistampaSnap;
  let _ultimoEditCambiato = false;
  // Ristampa: solo PDF, non salva nel DB; nel registro resta traccia della stampa
  if (isRistampa) {
    window._editModuloId = null;
    logAzione('Ristampato modulo ' + tipo, collab + ' - ' + data);
    chiudiModulo();
    return;
  }
  try {
    if (isEdit) {
      const origMod = moduliCache.find((x) => x.id === window._editModuloId);
      const origOp = origMod ? origMod.operatore : getOperatore();
      // Confronta con originale per capire se c'è stata una modifica reale (campo per campo,
      // indipendente dall'ordine delle chiavi che il database restituisce)
      const orig = window._editModuloOrig || {};
      const hasChanged = _moduloCambiato(orig, { collaboratore: collab, resp_settore: resp, data_modulo: data, dati });
      const modBy = hasChanged && origOp !== getOperatore() ? getOperatore() : origMod ? origMod.modificato_da : null;
      if (hasChanged) {
        await secPatch('moduli', 'id=eq.' + window._editModuloId, {
          collaboratore: collab,
          resp_settore: resp,
          data_modulo: data,
          dati,
          operatore: origOp,
          modificato_da: modBy,
        });
        const idx = moduliCache.findIndex((x) => x.id === window._editModuloId);
        if (idx !== -1)
          Object.assign(moduliCache[idx], {
            collaboratore: collab,
            resp_settore: resp,
            data_modulo: data,
            dati,
            modificato_da: modBy,
          });
      }
      window._editModuloId = null;
      window._editModuloOrig = null;
      _ultimoEditCambiato = hasChanged;
      toast(hasChanged ? 'Modulo aggiornato e PDF generato!' : 'PDF rigenerato (nessuna modifica)');
    } else {
      const rec = {
        tipo,
        collaboratore: collab,
        resp_settore: resp,
        data_modulo: data,
        dati,
        operatore: getOperatore(),
        reparto_dip: currentReparto,
      };
      const saved = await secPost('moduli', rec);
      moduliCache.unshift(saved[0]);
      toast('PDF generato e modulo salvato!');
    }
    window._importedFileData = null;
    // nel registro: "Modificato" solo se e cambiato qualcosa; aprire e
    // rigenerare il PDF senza toccare nulla non deve risultare una modifica
    if (isEdit && !_ultimoEditCambiato)
      logAzione('Rigenerato PDF modulo ' + tipo + ' (senza modifiche)', collab + ' - ' + data);
    else logAzione((isEdit ? 'Modificato' : 'Creato') + ' modulo ' + tipo, collab + ' - ' + data);
    aggiornaModuliLista();
    const _cnt = document.getElementById('mod-list-count');
    if (_cnt) _cnt.textContent = getModuliReparto().length;
    renderCassaAlerts();
    renderRischioAlerts();
    renderAmmonimentiAlerts();
    chiudiModulo();
  } catch (e) {
    console.error(e);
    toastErrore(
      'Il PDF è pronto, ma il modulo NON è stato salvato: premi di nuovo Salva (' + ((e && e.message) || e) + ')',
      10000,
    );
  }
}
// indirizzo del codice QR di un modulo: il sito del programma (Identita, js/identita.js)
function _moduloQrUrl(qrId) {
  const base = typeof identitaIndirizzo === 'function' ? identitaIndirizzo() : 'https://digit-diary.github.io';
  return base + '/#modulo/' + qrId;
}
// PDF DI ALLINEAMENTO, APPREZZAMENTO E RDI (impaginazione di sempre, "come Word").
// c = campi del modulo { collab, resp, data, settore, nonConf, obiettivo, scadenza, livello,
// desc, oss, fResp, fCollab, qrId, senzaQr }; testiSovra = testi del modello da usare al
// posto di quelli salvati (anteprima dei Modelli dei documenti, ristampa). I testi fissi
// vengono dal modello del documento (js/modelli-documenti.js): con i testi originali il PDF
// e identico a prima.
function _pdfModuloDisciplinare(tipo, c, testiSovra) {
  const T = modelloTesti(tipo, testiSovra);
  const t = modelloTestoDi(
    T,
    modelloValori({ nome: c.collab, data: c.data, responsabile: c.resp, settore: c.settore || '' }),
  );
  const collab = c.collab;
  const resp = c.resp;
  const data = c.data;
  const _fResp = c.fResp || null;
  const _fCollab = c.fCollab || null;
  const doc = new jspdf.jsPDF({ unit: 'mm', format: 'a4' });
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const mx = 20;
  let y = 12;
  // logo dell azienda (js/identita.js), riquadro 40 x 22,5 mm
  identitaLogoPdf(doc, pw / 2, y, 40, 40 / 1.78, true);
  y += 28;
  function checkPage(need) {
    if (y + need > ph - 25) {
      doc.addPage();
      y = 20;
      return true;
    }
    return false;
  }
  // testo su una riga come sempre; se il modello lo allunga oltre il foglio va a capo
  function scriviRighe(testo, x, maxW, passo) {
    const righe = doc.splitTextToSize(testo, maxW);
    if (righe.length <= 1) {
      doc.text(testo, x, y);
      return 0;
    }
    righe.forEach((r, i) => doc.text(r, x, y + i * passo));
    return (righe.length - 1) * passo;
  }
  // titolo del documento (stile gia impostato)
  function scriviTitolo(testo) {
    y += scriviRighe(testo, mx, pw - mx * 2, 5.6);
    y += 8;
  }
  // spiegazione accanto a un titolo sottolineato (" (termine di verifica...)"): sulla
  // stessa riga se ci sta, altrimenti sotto
  function scriviAccanto(nota, xTitolo, wTitolo) {
    if (!nota) return;
    const maxW = pw - mx * 2;
    const s = ' ' + nota;
    if (doc.getTextWidth(s) <= maxW - wTitolo) {
      doc.text(s, xTitolo + wTitolo, y);
      return;
    }
    const righe = doc.splitTextToSize(nota, maxW);
    righe.forEach((r, i) => doc.text(r, mx, y + 4.5 + i * 4));
    y += 4.5 + (righe.length - 1) * 4;
  }
  // Tabella intestazione (come Word)
  function drawHeaderTable() {
    const tw = pw - mx * 2,
      col1 = 42;
    doc.autoTable({
      theme: 'grid',
      startY: y,
      margin: { left: mx, right: mx },
      tableWidth: tw,
      body: [
        [t('etich_collab'), collab],
        [t('etich_resp'), resp],
        [t('etich_data'), data],
      ],
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 9.5,
        cellPadding: { top: 2, bottom: 2, left: 4, right: 4 },
        textColor: [0, 0, 0],
        lineColor: [0, 0, 0],
        lineWidth: 0.3,
      },
      columnStyles: {
        0: { fontStyle: 'bold', cellWidth: col1 },
        1: { fontStyle: 'normal' },
      },
      didDrawPage: function () {},
    });
    y = doc.lastAutoTable.finalY + 6;
  }
  // Sezione con titolo sottolineato (come Word)
  function drawSection(title, text) {
    const maxW = pw - mx * 2;
    checkPage(25);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(0);
    const titleLines = doc.splitTextToSize(title, maxW);
    doc.text(titleLines, mx, y);
    doc.setDrawColor(0);
    doc.setLineWidth(0.3);
    titleLines.forEach(function (line, i) {
      const lw2 = doc.getTextWidth(line);
      doc.line(mx, y + 1.2 + i * 4.5, mx + lw2, y + 1.2 + i * 4.5);
    });
    y += titleLines.length * 4.5 + 4;
    if (text) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(0);
      const lines = doc.splitTextToSize(text, maxW);
      lines.forEach(function (line) {
        checkPage(5);
        doc.text(line, mx, y);
        y += 4;
      });
      y += 2;
    } else {
      y += 4;
    }
    y += 2;
  }
  // Riquadro "Scadenza": titolo sottolineato, nota esplicativa e valore. Il
  // valore va a capo se e' lungo (prima usciva dal bordo destro e si perdeva) ed
  // e' scritto una volta sola.
  function drawScadenza(valore) {
    const maxW = pw - mx * 2;
    checkPage(18);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(0);
    const lbl = t('scad_titolo');
    doc.text(lbl, mx, y);
    const lw = doc.getTextWidth(lbl);
    doc.setDrawColor(0);
    doc.setLineWidth(0.3);
    doc.line(mx, y + 1.2, mx + lw, y + 1.2);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    scriviAccanto(t('scad_nota'), mx, lw);
    y += 6;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(0);
    doc.splitTextToSize(_moduloScadenza(valore, tipo, T), maxW).forEach(function (riga) {
      checkPage(5);
      doc.text(riga, mx, y);
      y += 4.5;
    });
    y += 3;
  }
  // destinatari della distribuzione: una riga del modello per destinatario
  const distribuzione = () =>
    t('distribuzione')
      .split('\n')
      .map((x) => x.trim())
      .filter(Boolean);
  // FIRME E DISTRIBUZIONE INSIEME (controllo moduli 11/12/2026): prima potevano dividersi fra due
  // pagine ("Distribuzione" da sola sulla seconda). Altezze come le disegnano drawFirmePro e
  // drawDistribuzionePro: se il blocco non ci sta va tutto sulla pagina dopo.
  const altFirme = 4 + (_fResp || _fCollab ? 20 : 8);
  const altDistrib = () => 6 + distribuzione().length * 5;
  if (tipo === 'allineamento') {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(0);
    scriviTitolo(t('titolo'));
    drawHeaderTable();
    drawSection(t('sez_nonconf'), c.nonConf || '');
    drawSection(t('sez_obiettivo'), c.obiettivo || '');
    drawScadenza(c.scadenza);
    checkPage(10);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'italic');
    doc.setTextColor(60);
    // frase di chiusura, firme e distribuzione sulla stessa pagina
    checkPage(doc.splitTextToSize(t('chiusura'), pw - mx * 2).length * 4 + 6 + altFirme + 14 + altDistrib());
    // la frase NON ripete il termine: sta gia' scritto qui sopra
    doc.splitTextToSize(t('chiusura'), pw - mx * 2).forEach(function (riga) {
      checkPage(5);
      doc.text(riga, mx, y);
      y += 4;
    });
    y -= 4;
    y += 10;
    checkPage(25);
    const fy1 = drawFirmePro(doc, mx, y, pw, false, _fResp, _fCollab, t('firma_resp'), t('firma_collab'));
    y = fy1 + 14;
    checkPage(15);
    drawDistribuzionePro(doc, mx, y, distribuzione(), t('distrib_titolo'));
  } else if (tipo === 'apprezzamento') {
    doc.setFont('helvetica', 'bolditalic');
    doc.setFontSize(13);
    doc.setTextColor(0);
    scriviTitolo(t('titolo'));
    drawHeaderTable();
    drawSection(t('sez_descrizione'), c.desc || '');
    drawSection(t('sez_osservazioni'), c.oss || '');
    y += 6;
    checkPage(Math.max(30, altFirme + 20 + altDistrib()));
    const fy2 = drawFirmePro(doc, mx, y, pw, false, _fResp, _fCollab, t('firma_resp'), t('firma_collab'));
    y = fy2 + 20;
    checkPage(15);
    drawDistribuzionePro(doc, mx, y, distribuzione(), t('distrib_titolo'));
  } else if (tipo === 'rdi') {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(0);
    scriviTitolo(t('titolo'));
    drawHeaderTable();
    drawSection(t('sez_nonconf'), c.nonConf || '');
    drawSection(t('sez_obiettivo'), c.obiettivo || '');
    drawScadenza(c.scadenza);
    const livello = c.livello || 'I';
    // livello, firme con la nota e distribuzione sulla stessa pagina
    doc.setFontSize(7);
    const altNota = doc.splitTextToSize(t('nota_firma'), pw - pw / 2 - 10 - mx).length * 3 + 8;
    checkPage(Math.max(20, 7 + 4.5 + 6 + 4.5 + 10 + altFirme + 6 + altNota + altDistrib()));
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(0);
    const rdiLabel = t('vale_titolo');
    doc.text(rdiLabel, mx, y);
    const rdiLW = doc.getTextWidth(rdiLabel);
    doc.setDrawColor(0);
    doc.setLineWidth(0.3);
    doc.line(mx, y + 1.2, mx + rdiLW, y + 1.2);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    scriviAccanto(t('vale_nota'), mx, rdiLW);
    y += 7;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    const rb = 1.8;
    const cx1 = mx + rb;
    const txtX = mx + 9;
    doc.setDrawColor(0);
    doc.setLineWidth(0.3);
    doc.setFillColor(0);
    doc.circle(cx1, y - 1, rb, 'S');
    if (livello === 'I') {
      doc.circle(cx1, y - 1, rb * 0.55, 'F');
    }
    y += scriviRighe(t('livello1'), txtX, pw - mx - txtX, 4.5);
    y += 6;
    doc.circle(cx1, y - 1, rb, 'S');
    if (livello === 'II') {
      doc.circle(cx1, y - 1, rb * 0.55, 'F');
    }
    y += scriviRighe(t('livello2'), txtX, pw - mx - txtX, 4.5);
    y += 10;
    checkPage(35);
    const firmaY = drawFirmePro(doc, mx, y, pw, true, _fResp, _fCollab, t('firma_resp'), t('firma_collab'));
    y = firmaY + 6;
    const mid = pw / 2;
    doc.setFontSize(7);
    doc.setFont('helvetica', 'italic');
    doc.setTextColor(80);
    const notaLines = doc.splitTextToSize(t('nota_firma'), pw - mid - 10 - mx);
    doc.text(notaLines, mid + 10, y);
    y += notaLines.length * 3 + 8;
    checkPage(15);
    drawDistribuzionePro(doc, mx, y, distribuzione(), t('distrib_titolo'));
  }
  // PIE DI PAGINA con piu pagine (controllo moduli 11/12/2026): le pagine dopo la prima non
  // dicevano di chi era il documento; un foglio di firme si poteva staccare dal contenuto.
  // Con una pagina sola il PDF resta come prima.
  const nPag = doc.internal.getNumberOfPages();
  if (nPag > 1) {
    for (let i = 1; i <= nPag; i++) {
      doc.setPage(i);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(110);
      const piede =
        moduloTipoEtichetta(tipo) +
        ' · ' +
        (collab || '') +
        (data ? ' · ' + data : '') +
        ' · pagina ' +
        i +
        ' di ' +
        nPag;
      doc.text(doc.splitTextToSize(piede, pw - mx * 2 - 32)[0], mx, ph - 8);
    }
    doc.setTextColor(0);
  }
  // QR Code in basso a destra dell'ultima pagina
  try {
    if (!c.senzaQr && isVis('qr_code') && typeof qrcode === 'function') {
      const qr = qrcode(0, 'M');
      qr.addData(_moduloQrUrl(c.qrId));
      qr.make();
      const qrImg = qr.createDataURL(4, 0);
      const qrSz = 22;
      const tp = doc.internal.getNumberOfPages();
      doc.setPage(tp);
      doc.addImage(qrImg, 'PNG', pw - mx - qrSz, ph - 14 - qrSz, qrSz, qrSz);
      doc.setFontSize(5.5);
      doc.setTextColor(130);
      doc.setFont('helvetica', 'normal');
      doc.text('Scansiona per verificare', pw - mx - qrSz, ph - 11);
      // indirizzo lungo (server interno con cartella): va a capo invece di uscire dal foglio
      const qrRighe = doc.splitTextToSize(_moduloQrUrl(c.qrId).replace(/^https?:\/\//, ''), qrSz + mx - 4).slice(0, 2);
      doc.text(qrRighe, pw - mx - qrSz, ph - 8);
    }
  } catch (e) {}
  return doc;
}
// lbl1 / lbl2: firme del modello del documento (senza: i testi originali)
function drawFirmePro(doc, x, y, pw, isRdi, firmaRespB64, firmaCollabB64, lbl1, lbl2) {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(0);
  const mid = pw / 2;
  if (lbl1 == null) lbl1 = 'Firma del Resp. Settore';
  if (lbl2 == null) lbl2 = isRdi ? 'Firma del collaboratore*' : 'Firma del collaboratore';
  doc.text(lbl1, x, y);
  doc.text(lbl2, mid + 10, y);
  doc.setDrawColor(0);
  doc.setLineWidth(0.3);
  const w1 = doc.getTextWidth(lbl1);
  const w2 = doc.getTextWidth(lbl2);
  doc.line(x, y + 1.2, x + w1, y + 1.2);
  doc.line(mid + 10, y + 1.2, mid + 10 + w2, y + 1.2);
  y += 4;
  if (firmaRespB64) {
    try {
      doc.addImage(firmaRespB64, 'PNG', x, y, 52, 18);
    } catch (e) {}
  }
  if (firmaCollabB64) {
    try {
      doc.addImage(firmaCollabB64, 'PNG', mid + 10, y, 52, 18);
    } catch (e) {}
  }
  y += firmaRespB64 || firmaCollabB64 ? 20 : 8;
  doc.setDrawColor(150);
  const dots = '....................................................';
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  if (!firmaRespB64) doc.text(dots, x, y);
  if (!firmaCollabB64) doc.text(dots, mid + 10, y);
  return y;
}
// titolo: dal modello del documento (senza: "Distribuzione:")
function drawDistribuzionePro(doc, x, y, items, titolo) {
  if (titolo == null) titolo = 'Distribuzione:';
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(0);
  doc.text(titolo, x, y);
  const dw = doc.getTextWidth(titolo);
  doc.setDrawColor(0);
  doc.setLineWidth(0.3);
  doc.line(x, y + 1.5, x + dw, y + 1.5);
  y += 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(0);
  items.forEach((it) => {
    doc.text('>       ' + it, x, y);
    y += 5;
  });
}
let _modFiltInit = false;
function renderModuliList() {
  let c = document.getElementById('moduli-list-section');
  if (!c) {
    c = document.createElement('div');
    c.id = 'moduli-list-section';
    c.className = 'main-card';
    c.style.marginTop = '20px';
    document.getElementById('page-moduli').appendChild(c);
  }
  if (!_modFiltInit) {
    let hdr =
      '<div class="card-header">Moduli generati (<span id="mod-list-count">' +
      getModuliReparto().length +
      '</span>)</div>';
    hdr += '<div class="filters">';
    hdr +=
      '<div class="filter-group filter-cerca"><span class="filter-label">Collaboratore</span><div class="ac-wrap"><input type="text" id="mod-filt-nome" class="campo-cerca" placeholder="Cerca collaboratore..." oninput="acFiltraModuli(\'mod-filt-nome\',\'ac-mod-filt-nomi\')" onfocus="acFiltraModuli(\'mod-filt-nome\',\'ac-mod-filt-nomi\')"><div class="ac-drop" id="ac-mod-filt-nomi"></div></div></div>';
    hdr +=
      '<div class="filter-group"><span class="filter-label">Tipo</span><select id="mod-filt-tipo" onchange="aggiornaModuliLista()"><option value="">Tutti</option><option value="allineamento">Allineamento</option><option value="apprezzamento">Apprezzamento</option><option value="rdi">RDI</option></select></div>';
    hdr +=
      '<div class="filter-group"><span class="filter-label">Dal</span><input type="text" id="mod-filt-dal" placeholder="Seleziona..." readonly style="cursor:pointer;min-width:150px"></div>';
    hdr +=
      '<div class="filter-group"><span class="filter-label">Al</span><input type="text" id="mod-filt-al" placeholder="Seleziona..." readonly style="cursor:pointer;min-width:150px"></div>';
    hdr += '<button class="btn-reset" onclick="resetModuliFiltri()">Azzera filtri</button></div>';
    hdr += '<div id="mod-list-results" style="padding:10px"></div>';
    c.innerHTML = hdr;
    if (window.flatpickr) {
      const fpOpts = {
        locale: 'it',
        dateFormat: 'Y-m-d',
        altInput: true,
        altFormat: 'd/m/Y',
        allowInput: false,
        onChange: () => aggiornaModuliLista(),
      };
      flatpickr('#mod-filt-dal', fpOpts);
      flatpickr('#mod-filt-al', fpOpts);
    }
    _modFiltInit = true;
  }
  const cnt = document.getElementById('mod-list-count');
  if (cnt) cnt.textContent = getModuliReparto().length;
  aggiornaModuliLista();
}
function resetModuliFiltri() {
  const n = document.getElementById('mod-filt-nome');
  if (n) n.value = '';
  const t = document.getElementById('mod-filt-tipo');
  if (t) t.value = '';
  ['mod-filt-dal', 'mod-filt-al'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.value = '';
      if (el._flatpickr) el._flatpickr.clear();
    }
  });
  aggiornaModuliLista();
}
// NOMI DEI TIPI DI MODULO, uguali in lista, riepilogo mensile e scheda
const MODULI_TIPO_ETICHETTE = {
  allineamento: 'Allineamento',
  apprezzamento: 'Apprezzamento',
  rdi: 'RDI',
  cambio_turno: 'Cambio turno',
  non_disponibilita: 'Non disponibilità',
};
function moduloTipoEtichetta(tipo) {
  return MODULI_TIPO_ETICHETTE[tipo] || (tipo ? tipo.charAt(0).toUpperCase() + tipo.slice(1) : 'Modulo');
}
// righe del riepilogo mensile (Statistiche): [tipo, collaboratore, quantita'] per tipo
// (allineamento, RDI, apprezzamento, poi gli altri) e collaboratore, i piu' frequenti prima
function moduliRiepilogoRighe(lista) {
  const ordine = ['allineamento', 'rdi', 'apprezzamento'];
  const tipi = [...new Set((lista || []).map((m) => m.tipo).filter(Boolean))].sort(
    (a, b) => (ordine.indexOf(a) + 1 || 99) - (ordine.indexOf(b) + 1 || 99) || a.localeCompare(b),
  );
  const out = [];
  tipi.forEach((tipo) => {
    const conta = {};
    lista
      .filter((m) => m.tipo === tipo)
      .forEach((m) => {
        const n = String(m.collaboratore || '').trim() || '(senza nome)';
        conta[n] = (conta[n] || 0) + 1;
      });
    Object.entries(conta)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'it'))
      .forEach(([n, c]) => out.push([moduloTipoEtichetta(tipo), n, String(c)]));
  });
  return out;
}
// giorno locale (aaaa-mm-gg) di un istante salvato in UTC: un modulo creato fra mezzanotte e le 2
// e' del giorno in cui e' stato fatto, non di quello prima
function _moduloGiorno(m) {
  const v = m.created_at || m.data_modulo || '';
  if (typeof giornoDi === 'function') return giornoDi(v);
  const d = new Date(v);
  if (isNaN(d)) return String(v).substring(0, 10);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
const MODULI_LISTA_MAX = 50;
function aggiornaModuliLista() {
  const fn = (document.getElementById('mod-filt-nome') || {}).value || '';
  const ft = (document.getElementById('mod-filt-tipo') || {}).value || '';
  const fd = (document.getElementById('mod-filt-dal') || {}).value || '';
  const fa = (document.getElementById('mod-filt-al') || {}).value || '';
  let filtered = getModuliReparto().filter((m) => {
    if (fn && !m.collaboratore.toLowerCase().includes(fn.toLowerCase())) return false;
    if (ft && m.tipo !== ft) return false;
    if (fd && _moduloGiorno(m) < fd) return false;
    if (fa && _moduloGiorno(m) > fa) return false;
    return true;
  });
  const tl = MODULI_TIPO_ETICHETTE;
  const tc = {
    allineamento: '#1a4a7a',
    apprezzamento: '#b8860b',
    rdi: '#c0392b',
    cambio_turno: '#5a6b7a',
    non_disponibilita: '#5d6d7e',
  };
  const box = document.getElementById('mod-list-results');
  if (!box) return;
  if (!filtered.length) {
    box.innerHTML = '<div style="padding:14px;text-align:center;color:var(--muted)">Nessun modulo trovato</div>';
    return;
  }
  // oltre il limite si dice quanti sono e come restringere (prima il resto spariva in silenzio)
  const oltre =
    filtered.length > MODULI_LISTA_MAX
      ? '<div style="padding:10px 0;color:var(--muted);font-size:var(--fs-sm,.8125rem)">Mostrati i ' +
        MODULI_LISTA_MAX +
        ' più recenti di ' +
        filtered.length +
        ': usa i filtri per nome, tipo o date per vedere gli altri.</div>'
      : '';
  box.innerHTML =
    oltre +
    filtered
      .slice(0, MODULI_LISTA_MAX)
      .map((m) => {
        const d = new Date(m.created_at);
        const me = _jsArg(m.collaboratore);
        return (
          '<div class="scad-item" style="flex-wrap:wrap;padding:12px 0"><div style="display:flex;align-items:center;gap:10px;width:100%;flex-wrap:wrap"><span class="scad-date">' +
          d.toLocaleDateString('it-IT') +
          '</span><span class="entry-name" onclick="apriSchedaCollaboratore(\'' +
          me +
          '\')"><strong>' +
          escP(m.collaboratore) +
          '</strong></span><span class="badge" style="background:' +
          (tc[m.tipo] || '#888') +
          ';color:white;padding:2px 10px;border-radius:2px;font-size:var(--fs-sm,.8125rem)">' +
          (tl[m.tipo] || escP(m.tipo || 'Modulo')) +
          '</span><span style="font-size:var(--fs-sm,.8125rem);color:var(--muted)">' +
          (m.tipo === 'cambio_turno'
            ? 'Cambio del ' +
              escP(
                String(m.data_modulo || '')
                  .split('-')
                  .reverse()
                  .join('.'),
              )
            : 'Resp: ' +
              escP(m.resp_settore || '-') +
              // data scritta nel documento, se diversa dal giorno in cui e stato creato
              (m.data_modulo &&
              String(m.data_modulo) !==
                d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' })
                ? ' · Documento del ' + escP(String(m.data_modulo))
                : '')) +
          (m.operatore ? ' · Creato da ' + escP(m.operatore) : '') +
          (m.modificato_da ? ' · Modificato da ' + escP(m.modificato_da) : '') +
          '</span><div style="margin-left:auto;display:flex;gap:6px">' +
          (m.tipo === 'cambio_turno'
            ? '<button class="btn-act tipo" onclick="ristampaModuloPDF(' + m.id + ')">Apri PDF</button>'
            : '<button class="btn-act edit" onclick="apriModuloSalvato(' +
              m.id +
              ')">Apri</button><button class="btn-act tipo" onclick="ristampaModuloPDF(' +
              m.id +
              ')">PDF</button>') +
          '<button class="btn-act del" onclick="eliminaModulo(' +
          m.id +
          ')">Elimina</button></div></div></div>'
        );
      })
      .join('');
}
// Forma canonica dei dati di un modulo per il confronto: chiavi in ordine (il jsonb del database
// le restituisce in un altro ordine) e voci vuote tolte ('' / null / false valgono come assenti,
// cosi' un modulo vecchio senza "scadenza" non risulta cambiato perche' ora la casella e vuota)
function _moduloDatiNorm(v) {
  if (Array.isArray(v)) return v.map(_moduloDatiNorm);
  if (v && typeof v === 'object') {
    const o = {};
    Object.keys(v)
      .sort()
      .forEach((k) => {
        const x = v[k];
        if (x === null || x === undefined || x === false || (typeof x === 'string' && x.trim() === '')) return;
        o[k] = _moduloDatiNorm(x);
      });
    return o;
  }
  // uno spazio in fondo a un campo non e una modifica (riverifica B-N2)
  return typeof v === 'string' ? v.trim() : v;
}
// true se il modulo riaperto e' davvero cambiato (23/10/2026: prima JSON.stringify(dati) contro
// i dati del database dava sempre "cambiato" e ogni ristampa scriveva "Modificato da")
function _moduloCambiato(orig, cur) {
  orig = orig || {};
  const s = (x) => String(x == null ? '' : x).trim();
  if (s(orig.collaboratore) !== s(cur.collaboratore)) return true;
  if (s(orig.resp_settore) !== s(cur.resp_settore)) return true;
  if (s(orig.data_modulo) !== s(cur.data_modulo)) return true;
  const od = typeof orig.dati === 'string' ? JSON.parse(orig.dati || '{}') : orig.dati || {};
  return JSON.stringify(_moduloDatiNorm(od)) !== JSON.stringify(_moduloDatiNorm(cur.dati || {}));
}
async function apriModuloSalvato(id) {
  const m = moduliCache.find((x) => x.id === id);
  if (!m) return false;
  // il foglio di cambio turno non ha un modulo di modifica: si apre il PDF archiviato
  if (m.tipo === 'cambio_turno' || m.tipo === 'non_disponibilita') return ristampaModuloPDF(id).then(() => false);
  if (!(await moduloPuoSostituire())) return false;
  apriModulo(m.tipo);
  window._editModuloId = id;
  // Salva snapshot originale per confronto
  window._editModuloOrig = {
    collaboratore: m.collaboratore,
    resp_settore: m.resp_settore,
    data_modulo: m.data_modulo,
    dati: JSON.parse(JSON.stringify(m.dati || {})),
  };
  // Il form e' gia' nel DOM (apriModulo lo scrive in modo sincrono): si
  // compila subito, senza timer a occhio. Le firme arrivano da immagini
  // caricate in modo asincrono: la Promise si risolve quando sono sui canvas,
  // cosi' la ristampa del PDF le trova davvero.
  const ce = document.getElementById('mod-collaboratore');
  if (ce) ce.value = m.collaboratore;
  const re = document.getElementById('mod-resp');
  if (re) re.value = m.resp_settore;
  const de = document.getElementById('mod-data');
  if (de) de.value = m.data_modulo;
  const dt = m.dati || {};
  if (m.tipo === 'allineamento' || m.tipo === 'rdi') {
    const nc = document.getElementById('mod-non-conf');
    if (nc) nc.value = dt.non_conformita || '';
    const ob = document.getElementById('mod-obiettivo');
    if (ob) ob.value = dt.obiettivo || '';
    const sc = document.getElementById('mod-scadenza');
    if (sc) sc.value = dt.scadenza || '';
    if (m.tipo === 'rdi') {
      const lv = document.getElementById('mod-livello');
      if (lv) lv.value = dt.livello || 'I';
    }
  } else if (m.tipo === 'apprezzamento') {
    const ds = document.getElementById('mod-descrizione');
    if (ds) ds.value = dt.descrizione || '';
    const os = document.getElementById('mod-osservazioni');
    if (os) os.value = dt.osservazioni || '';
  }
  // Ripristina firma digitale se presente
  const attese = [];
  if (dt.firma_digitale) {
    const radio = document.querySelector('input[name="firma-tipo"][value="digitale"]');
    if (radio) {
      radio.checked = true;
      toggleFirmaDigitale();
      if (dt.firma_resp) attese.push(loadFirmaToCanvas('firma-resp-canvas', dt.firma_resp));
      if (dt.firma_collab) attese.push(loadFirmaToCanvas('firma-collab-canvas', dt.firma_collab));
    }
  }
  // Auto-resize textarea dopo populate
  document.querySelectorAll('#modulo-form-area textarea').forEach((ta) => {
    if (ta.value) {
      ta.style.height = 'auto';
      ta.style.height = Math.max(80, ta.scrollHeight) + 'px';
    }
  });
  moduloSegnaPartenza();
  return Promise.all(attese).then(() => true);
}
function checkQrHash() {
  const h = window.location.hash;
  if (!h.startsWith('#modulo/')) return;
  const code = h.split('/')[1];
  const mod = moduliCache.find((m) => m.dati && m.dati.qr_code === code);
  if (mod) {
    switchPage('moduli');
    setTimeout(() => apriModuloSalvato(mod.id), 300);
  } else {
    toast('Modulo non trovato');
  }
  history.replaceState(null, '', window.location.pathname);
}
async function ristampaModuloPDF(id) {
  const m = moduliCache.find((x) => x.id === id);
  if (m && m.tipo === 'non_disponibilita' && typeof ndApriModulo === 'function') return ndApriModulo(id);
  if (m && m.tipo === 'cambio_turno') {
    try {
      if (!window.jspdf) await caricaJsPDF();
      if (typeof modelliCarica === 'function') await modelliCarica();
      // la data di quando il foglio e stato fatto, non quella di oggi (B16)
      const doc = _pdfCambioTurno(Object.assign({ generato_il: m.created_at }, m.dati || {}));
      mostraPdfPreview(doc, 'cambio_turno_' + (m.data_modulo || '') + '.pdf', 'Cambio turno ' + (m.data_modulo || ''));
      logAzione('Ristampato foglio cambio turno', m.collaboratore + ' - ' + (m.data_modulo || ''));
    } catch (e) {
      console.error(e);
      toastErrore('Foglio cambio non leggibile');
    }
    return;
  }
  window._isRistampa = true;
  try {
    // si attende che campi, radio firma e canvas siano davvero pronti
    if (m && (await apriModuloSalvato(id))) await generaModuloPDF(m.tipo);
  } finally {
    window._isRistampa = false;
  }
}
// Chi puo' scrivere sui moduli: admin, oppure chi vede la pagina nel proprio
// settore. In un settore extra concesso in sola lettura non si scrive. Il
// controllo sta qui e non solo nei pulsanti, perche' le funzioni sono globali.
function _puoScrivereModuli() {
  if (isAdmin()) return true;
  if (typeof isVis === 'function' && !isVis('moduli')) return false;
  if (typeof _inRepartoExtra === 'function' && _inRepartoExtra() && !_extraPuoModificare()) return false;
  return true;
}
function _moduloNomeTipo(t) {
  return { allineamento: 'Allineamento', apprezzamento: 'Apprezzamento', rdi: 'RDI' }[t] || t;
}
async function eliminaModulo(id) {
  if (!_puoScrivereModuli()) {
    toastErrore(
      'Non puoi eliminare moduli in questo settore (pagina Moduli non tua o settore in sola lettura): chiedi all’amministratore',
    );
    return;
  }
  const _m = moduliCache.find((x) => x.id === id);
  if (
    !(await chiediConferma(
      (_m
        ? 'Eliminare il modulo «' + _moduloNomeTipo(_m.tipo) + '» di ' + _m.collaboratore + '?'
        : 'Eliminare questo modulo?') + ' Sarà spostato nel Cestino.',
    ))
  )
    return;
  const op = getOperatore();
  const now = new Date().toISOString();
  try {
    await secPatch('moduli', 'id=eq.' + id, {
      eliminato: true,
      eliminato_da: op,
      eliminato_at: now,
    });
    if (_m) {
      _m.eliminato = true;
      _m.eliminato_da = op;
      _m.eliminato_at = now;
    }
    moduliCache = moduliCache.filter((x) => !x.eliminato);
    if (_m) logAzione('Modulo nel cestino', _m.tipo + ' - ' + _m.collaboratore + ' (da ' + op + ')');
    aggiornaModuliLista();
    const cnt = document.getElementById('mod-list-count');
    if (cnt) cnt.textContent = getModuliReparto().length;
    renderCassaAlerts();
    renderRischioAlerts();
    renderAmmonimentiAlerts();
    toast('Modulo spostato nel cestino');
  } catch (e) {
    toastNonRiuscito('Modulo NON eliminato', e);
  }
}

// GESTIONE COLLABORATORI
// Salva data di nascita o inizio contratto dalla riga di Gestione collaboratori.
// Sono i due dati da cui dipendono compleanni, anzianita, giubilei e giorni di
// vacanza: si correggono qui, dove sta l'anagrafica, e si leggono nella scheda.
// SCHEDA DI GESTIONE COLLABORATORI (gcSalvaScheda in settings.js): le funzioni cambia...
// ricevono opz = { scheda: true }; allora non mostrano messaggi e non ridisegnano l elenco,
// ritornano true (salvato) o false e lasciano il motivo in opz.errore. Il messaggio unico,
// con l esito vero, lo da la scheda. Senza opz si comportano come sempre.
function _collabEsito(opz, errore, testo) {
  if (opz) opz.errore = errore;
  if (!(opz && opz.scheda) && testo) {
    if (errore === 'permesso') toastErrore(testo);
    else toastNonRiuscito(testo, errore);
  }
  return false;
}
// rifiuto del database per permessi (riga di un altro settore, permesso mancante)
function collabErrorePermesso(e) {
  const m = String((e && e.message) || e || '');
  return e === 'permesso' || /permess|non tuo|non autorizzat|permission|denied|42501|esclus/i.test(m);
}
async function cambiaDataCollaboratore(id, campo, valore, opz) {
  if (campo !== 'data_nascita' && campo !== 'data_assunzione') return false;
  const muto = !!(opz && opz.scheda);
  if (!puoModificareStoricoHr()) {
    _collabEsito(opz, 'permesso', 'Non hai il permesso');
    if (!muto) renderCollaboratoriUI();
    return false;
  }
  const c = (collaboratoriCache || []).find((x) => x.id === id);
  const etichetta = campo === 'data_nascita' ? 'Data di nascita' : 'Inizio attività';
  const testo = String(valore == null ? '' : valore).trim();
  // si accetta 12.01.1997, 12/01/1997, 1997-01-12 e, per la nascita, anche
  // solo 12.01 (anno non noto). Per l'inizio attivita l'anno serve sempre.
  const val = testo ? _parseDataNascita(testo) : null;
  if (testo && !val) {
    // anche dalla scheda: dice cosa scrivere
    toast('Data non valida: scrivi 12.01.1997' + (campo === 'data_nascita' ? ' oppure solo 12.01' : ''));
    if (opz) opz.errore = 'data';
    if (!muto) renderCollaboratoriUI();
    return false;
  }
  if (campo === 'data_assunzione' && val && val.startsWith('1900-')) {
    toast("Per l'inizio attività serve anche l'anno (es. 01.05.2024)");
    if (opz) opz.errore = 'data';
    if (!muto) renderCollaboratoriUI();
    return false;
  }
  if (
    c &&
    c[campo] &&
    !(await chiediConferma(
      etichetta +
        ' di ' +
        c.nome +
        ':\n\nda ' +
        (campo === 'data_nascita'
          ? dataNascitaLabel(String(c[campo]).substring(0, 10))
          : String(c[campo]).substring(0, 10).split('-').reverse().join('.')) +
        '\na ' +
        (val
          ? campo === 'data_nascita'
            ? dataNascitaLabel(val)
            : val.split('-').reverse().join('.')
          : 'nessuna data') +
        '\n\nConfermi la modifica?',
    ))
  ) {
    if (opz) opz.errore = 'annullato';
    if (!muto) renderCollaboratoriUI();
    return false;
  }
  try {
    const patch = {};
    patch[campo] = val;
    await secPatch('collaboratori', 'id=eq.' + id, patch);
    if (c) c[campo] = val;
    logAzione(etichetta + ' modificata', (c ? c.nome : id) + ': ' + (val || 'tolta'));
    if (!muto) toast(etichetta + ' aggiornata');
    return true;
  } catch (e) {
    _collabEsito(opz, e, 'Data NON salvata');
    if (!muto) renderCollaboratoriUI();
    return false;
  }
}
async function renderCollaboratoriUI() {
  const section = document.getElementById('collab-section');
  if (!section) return;
  // funzioni disponibili per settore: se il Piano non e ancora stato aperto non sono
  // caricate e il menu mostrerebbe solo quelle gia assegnate
  if (window._pianoFunzioni === undefined && typeof getImp === 'function') {
    try {
      const v = await getImp('piano_funzioni');
      window._pianoFunzioni = v ? JSON.parse(v) : null;
    } catch (e) {}
  }
  // Admin: gestione completa. Operatore con permesso 'gestione_categorie' (es. HR):
  // vede la lista e può assegnare solo impiego e categoria.
  const adminFull = isAdmin();
  const puoImp = adminFull || (typeof puoModificare === 'function' && puoModificare('gestione_impiego'));
  const puoCat = adminFull || (typeof puoModificare === 'function' && puoModificare('gestione_categorie'));
  // funzione, percentuale e lingue: chi gestisce l impiego; date: chi modifica lo Storico HR
  const puoImpiegoDati =
    adminFull ||
    (typeof puoModificare === 'function' && puoModificare('gestione_impiego')) ||
    (typeof puoModificareStoricoHr === 'function' && puoModificareStoricoHr());
  const puoHrMod = adminFull || (typeof puoModificareStoricoHr === 'function' && puoModificareStoricoHr());
  const accesso = adminFull || puoImp || puoCat || puoHrMod;
  section.style.display = accesso ? '' : 'none';
  const addRow = section.querySelector('.add-tipo-row');
  if (addRow) addRow.style.display = adminFull ? '' : 'none';
  if (!accesso) return;
  const tutti = await secGet('collaboratori?order=nome.asc');
  // Mostra solo i collaboratori del reparto corrente (o 'entrambi')
  const delReparto = tutti.filter((c) => {
    const rep = c.reparto_dip || 'slots';
    return rep === currentReparto || rep === 'entrambi';
  });
  const attivi = delReparto.filter((c) => c.attivo !== false);
  const inattivi = delReparto.filter((c) => c.attivo === false);
  const el = document.getElementById('collaboratori-list');
  // ELENCO IN SOLA LETTURA + SCHEDA CON SALVA (ondata 3, in settings.js: _gcElencoHtml,
  // gcApriScheda). I salvataggi della scheda passano dalle funzioni qui sotto
  // (cambiaImpiegoCollaboratore, cambiaCategoriaCollaboratore, ...), come prima.
  window._gcPerm = { adminFull, puoImp, puoCat, puoImpiegoDati, puoHrMod };
  window._gcRecords = delReparto;
  el.innerHTML = _gcElencoHtml(attivi, inattivi, window._gcPerm);
}
// filtro live della lista collaboratori (solo visivo, non tocca i dati)
function filtraCollaboratoriUI(testo) {
  const q = (testo || '').trim().toLowerCase();
  document.querySelectorAll('#collaboratori-list .collab-riga').forEach((r) => {
    r.style.display = !q || (r.dataset.nome || '').includes(q) ? '' : 'none';
  });
}
// Anagrafica (aggiungere, rinominare, disattivare, settore, copertura,
// importare): solo admin, come i pulsanti che la mostrano. Il controllo si
// ripete qui perche' le funzioni sono globali e richiamabili anche da console.
function _soloAdminAnagrafica() {
  if (isAdmin()) return true;
  toastErrore("Anagrafica dei collaboratori: la modifica solo l'amministratore");
  return false;
}
// un salvataggio alla volta: il doppio click creava il collaboratore e poi dava
// "Nome già esistente" (errore 409 dal database) dopo "Collaboratore aggiunto"
function aggiungiCollaboratore() {
  return unaVoltaSola('collab-aggiungi', () => _aggiungiCollaboratoreEsegui());
}
async function _aggiungiCollaboratoreEsegui() {
  if (!_soloAdminAnagrafica()) return;
  const nome = capitalizzaNome(document.getElementById('new-collab-nome').value.trim());
  if (!nome) {
    toast('Inserisci un nome');
    return;
  }
  if (collaboratoriCache.find((c) => c.nome.toLowerCase() === nome.toLowerCase())) {
    toast('Collaboratore già esistente');
    return;
  }
  try {
    const r = await secPost('collaboratori', {
      nome,
      attivo: true,
      reparto_dip: currentReparto,
    });
    collaboratoriCache.push(r[0]);
    collaboratoriCache.sort((a, b) => a.nome.localeCompare(b.nome));
    logAzione('Collaboratore aggiunto', nome);
    document.getElementById('new-collab-nome').value = '';
    renderCollaboratoriUI();
    aggiornaNomi();
    toast('Collaboratore aggiunto');
  } catch (e) {
    if (e.message && e.message.includes('duplicate')) toast('Nome già esistente');
    else toastNonRiuscito('Collaboratore NON aggiunto', e);
  }
}
function rinominaCollaboratore(nome) {
  const b = document.getElementById('pwd-modal-content');
  b.innerHTML =
    '<h3>Rinomina collaboratore</h3><div class="pwd-field"><label>Nome attuale</label><input type="text" value="' +
    escP(nome) +
    '" readonly style="background:var(--paper2);color:var(--muted)"></div><div class="pwd-field"><label>Nuovo nome</label><input type="text" id="rin-collab-nuovo" value="' +
    escP(nome) +
    '"></div><div class="pwd-modal-btns"><button class="btn-modal-cancel" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">Annulla</button><button class="btn-modal-ok" onclick="salvaRinominaCollaboratore(\'' +
    _jsArg(nome) +
    '\')">Salva</button></div>';
  document.getElementById('pwd-modal').classList.remove('hidden');
  setTimeout(() => {
    const i = document.getElementById('rin-collab-nuovo');
    if (i) {
      i.focus();
      i.select();
    }
  }, 100);
}
// Chat e note colleghi di un nome (usata solo quando la persona NON e un
// operatore: allora i messaggi a suo nome non sono legati a un accesso)
// BRIEFING DA OGGI IN POI: il nome nelle righe gia preparate segue la rinomina
// (quelli passati restano documenti con il nome di allora)
async function _rinominaBriefingFuturi(vecchio, nuovo) {
  const breve = (n) => {
    const p = String(n).trim().split(/\s+/);
    return (p.length > 1 ? p.slice(0, -1).join(' ') : p[0]).toUpperCase();
  };
  const righe = (await secGet('piano_briefing?data=gte.' + oggiLocale() + '&limit=500')) || [];
  let n = 0;
  for (const b of righe) {
    const c = b.contenuto || {};
    let cambiato = false;
    (c.righe || []).forEach((r) => {
      if (r && r.nomeFull === vecchio) {
        r.nomeFull = nuovo;
        if (r.nome === breve(vecchio)) r.nome = breve(nuovo);
        cambiato = true;
      }
    });
    if (cambiato) {
      await secPatch('piano_briefing', 'id=eq.' + b.id, { contenuto: c });
      n++;
    }
  }
  return n;
}
// RINOMINA DI UN COLLABORATORE IN TUTTO IL PROGRAMMA (v407). Il database rinomina tutte
// le tabelle in una sola transazione (rinomina_collaboratore: o tutto o niente; prima il
// programma lo faceva tabella per tabella e un errore a meta lasciava i dati divisi); qui
// si aggiornano le impostazioni con il nome dentro (ordine del piano, giubilei avvisati,
// vacanze confermate), i briefing da oggi in poi e la memoria. La usano la finestra
// Rinomina e Annulla / Ripristina (che la chiamano al contrario). Ritorna
// { eOperatore, nonRiuscite } o lancia l errore del database.
async function _rinominaCollaboratoreTutto(vecchio, nuovo) {
  // CHAT: e legata al NOME DI ACCESSO dell operatore, non all anagrafica. Se chi si
  // rinomina è anche un operatore del programma, la chat resta al nome di accesso.
  let eOperatore = false;
  try {
    eOperatore = (JSON.parse((await getImp('operatori_lista')) || '[]') || []).includes(vecchio);
  } catch (_) {}
  await _rpcSicura('rinomina_collaboratore', {
    p_token: getOpToken(),
    p_vecchio: vecchio,
    p_nuovo: nuovo,
    p_chat: !eOperatore,
  });
  const nonRiuscite = [];
  // impostazioni con il nome dentro: ordine manuale del piano, avvisi di giubileo gia
  // inviati ("nome|anni"), vacanze confermate giuste ("nome|data")
  const rinominaImp = async (chiave, fn) => {
    try {
      const v = JSON.parse((await getImp(chiave)) || 'null');
      if (v == null) return null;
      const v2 = fn(v);
      if (JSON.stringify(v) !== JSON.stringify(v2)) await setImp(chiave, JSON.stringify(v2));
      return v2;
    } catch (_) {
      nonRiuscite.push(chiave);
      return null;
    }
  };
  const ord = await rinominaImp('piano_ordine_collab', (o) => {
    Object.keys(o).forEach((rep) => {
      if (Array.isArray(o[rep])) o[rep] = o[rep].map((n) => (n === vecchio ? nuovo : n));
    });
    return o;
  });
  if (ord) window._pianoOrdineCollab = ord;
  await rinominaImp('giubileo_notificati', (gn) =>
    (Array.isArray(gn) ? gn : []).map((k) =>
      String(k).startsWith(vecchio + '|') ? nuovo + String(k).substring(vecchio.length) : k,
    ),
  );
  await rinominaImp('piano_vacanze_ok', (ok) => {
    const out = {};
    Object.keys(ok || {}).forEach(
      (k) => (out[k.startsWith(vecchio + '|') ? nuovo + k.substring(vecchio.length) : k] = ok[k]),
    );
    return out;
  });
  try {
    await _rinominaBriefingFuturi(vecchio, nuovo);
  } catch (_) {
    nonRiuscite.push('briefing futuri');
  }
  // regole COORDINATORI del piano: i nomi scelti sono nel valore della regola
  try {
    for (const r of (typeof pianoRegoleGruppoCache !== 'undefined' ? pianoRegoleGruppoCache : []).filter(
      (x) => String(x.tipo_regola || '').toLowerCase() === 'coordinatori',
    )) {
      const p = String(r.valore || '').split('|');
      if (p.length !== 3) continue;
      const nomi = p[2]
        .split(';')
        .map((n) => (n.trim().toLowerCase() === vecchio.toLowerCase() ? nuovo.toUpperCase() : n));
      const v2 = p[0] + '|' + p[1] + '|' + nomi.join(';');
      if (v2 !== r.valore) {
        await secPatch('piano_regole_gruppo', 'id=eq.' + r.id, { valore: v2 });
        r.valore = v2;
      }
    }
  } catch (_) {
    nonRiuscite.push('regole coordinatori');
  }
  // regole TURNI RISERVATI A COLLABORATORI: i nomi scelti sono dopo i due punti
  try {
    for (const r of (typeof pianoRegoleGruppoCache !== 'undefined' ? pianoRegoleGruppoCache : []).filter(
      (x) => String(x.tipo_regola || '').toLowerCase() === 'turni_solo_collaboratori',
    )) {
      const i = String(r.valore || '').indexOf(':');
      if (i < 0) continue;
      const nomi = r.valore
        .substring(i + 1)
        .split(';')
        .map((n) => (n.trim().toLowerCase() === vecchio.toLowerCase() ? nuovo.toUpperCase() : n));
      const v2 = r.valore.substring(0, i + 1) + nomi.join(';');
      if (v2 !== r.valore) {
        await secPatch('piano_regole_gruppo', 'id=eq.' + r.id, { valore: v2 });
        r.valore = v2;
      }
    }
  } catch (_) {
    nonRiuscite.push('regole turni riservati');
  }
  // memoria
  const ci = collaboratoriCache.findIndex((c) => c.nome === vecchio);
  if (ci !== -1) collaboratoriCache[ci].nome = nuovo;
  (typeof moduliCache !== 'undefined' ? moduliCache : []).forEach((m) => {
    if (m.collaboratore === vecchio) m.collaboratore = nuovo;
  });
  datiCache.forEach((e) => {
    if (e.nome === vecchio) e.nome = nuovo;
  });
  [
    typeof valutazioniCache !== 'undefined' ? valutazioniCache : [],
    typeof puntiEventiCache !== 'undefined' ? puntiEventiCache : [],
    typeof hrEventiCache !== 'undefined' ? hrEventiCache : [],
    typeof _pianoRighe !== 'undefined' ? _pianoRighe : [],
    typeof _pianoCongediNp !== 'undefined' ? _pianoCongediNp : [],
  ].forEach((cache) => {
    cache.forEach((r) => {
      if (r.collaboratore === vecchio) r.collaboratore = nuovo;
    });
  });
  collaboratoriCache.sort((a, b) => a.nome.localeCompare(b.nome));
  return { eOperatore: eOperatore, nonRiuscite: nonRiuscite };
}
async function salvaRinominaCollaboratore(vecchio) {
  if (!_soloAdminAnagrafica()) return;
  const nuovo = document.getElementById('rin-collab-nuovo').value.trim();
  if (!nuovo) {
    toast('Inserisci un nome');
    return;
  }
  if (nuovo === vecchio) {
    document.getElementById('pwd-modal').classList.add('hidden');
    return;
  }
  let esito;
  try {
    // le scritture interne (impostazioni) non sono azioni separate per Annulla
    esito =
      window.Annulla && typeof window.Annulla.senzaTraccia === 'function'
        ? await window.Annulla.senzaTraccia(() => _rinominaCollaboratoreTutto(vecchio, nuovo))
        : await _rinominaCollaboratoreTutto(vecchio, nuovo);
  } catch (e) {
    // il database non ha cambiato niente (una sola transazione): il messaggio dice perche
    toastErrore('Rinomina non fatta: ' + ((e && e.message) || e), 9000);
    return;
  }
  // una sola azione per Annulla: si annulla rinominando al contrario, ovunque
  if (window.Annulla && typeof window.Annulla.azione === 'function')
    window.Annulla.azione({ tipo: 'rinomina', da: vecchio, a: nuovo }, 'Rinomina ' + vecchio + ' → ' + nuovo);
  logAzione(
    'Rinomina collaboratore',
    vecchio + ' → ' + nuovo + (esito.nonRiuscite.length ? ' · non aggiornate: ' + esito.nonRiuscite.join(', ') : ''),
  );
  if (esito.nonRiuscite.length) toast('Rinominato, ma non aggiornate: ' + esito.nonRiuscite.join(', '));
  document.getElementById('pwd-modal').classList.add('hidden');
  renderCollaboratoriUI();
  aggiornaNomi();
  render();
  toast('Collaboratore rinominato');
  if (esito.eOperatore)
    await mostraAvviso(
      vecchio +
        ' è anche un operatore del programma. Anagrafica, Diario, Piano e schede sono passati a "' +
        nuovo +
        '"; il nome di ACCESSO e la chat restano "' +
        vecchio +
        '", così al login ritrova i suoi messaggi. Il nome di accesso per ora non si cambia dal programma.',
      { titolo: 'Anche operatore' },
    );
}
// ===== COPERTURA ALTRI SETTORI =====
// Il collaboratore appartiene al SUO settore; se serve puo' coprire i buchi
// in altri settori (es. Balliu Foboslot che copre al Valet). Non si divide la
// percentuale del contratto: si dichiara solo dove puo' andare, con che
// limiti e se lavora accompagnato.
function _coperturaDi(c) {
  let o = c && c.copertura_reparti;
  if (typeof o === 'string') {
    try {
      o = JSON.parse(o);
    } catch (e) {
      o = null;
    }
  }
  return o && typeof o === 'object' ? o : {};
}
function _coperturaSettori(c) {
  return String((c && c.reparti_extra) || '')
    .split(',')
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);
}
function apriCoperturaCollab(id) {
  const c = collaboratoriCache.find((x) => x.id === id) || {};
  const principale = c.reparto_dip || 'slots';
  const sett = _coperturaSettori(c);
  const cfg = _coperturaDi(c);
  const gruppiDi = (key) =>
    [
      ...new Set(
        (typeof pianoTurniCache !== 'undefined' ? pianoTurniCache : [])
          .filter((t) => (t.reparto_dip || 'slots') === key && t.attivo !== false)
          .map((t) => (t.gruppo || '').toUpperCase())
          .filter(Boolean),
      ),
    ].sort();
  let h =
    '<h3>Copertura altri settori</h3>' +
    '<p style="font-size:var(--fs-md,.875rem);color:var(--muted);margin-bottom:4px"><b>' +
    escP(c.nome || '') +
    '</b> &middot; settore: <b>' +
    escP(repartoLabel(principale)) +
    '</b></p>' +
    '<p style="font-size:var(--fs-sm,.8125rem);color:var(--muted);margin-bottom:12px">Il contratto e le ore dovute restano nel suo settore. Qui indichi dove può andare a coprire i buchi: comparirà anche in quei piani e la generazione automatica potrà usarlo, entro i limiti che imposti.</p>';
  getReparti()
    .filter((r) => r.key !== principale)
    .forEach((r) => {
      const on = sett.includes(r.key);
      const d = cfg[r.key] || {};
      const gg = gruppiDi(r.key);
      h +=
        '<div style="border:1px solid var(--line);border-radius:4px;padding:8px 10px;margin-bottom:8px;background:var(--paper2)">' +
        '<label style="display:flex;align-items:center;gap:8px;font-weight:600;font-size:var(--fs-md,.875rem);cursor:pointer">' +
        '<input type="checkbox" id="cop-on-' +
        r.key +
        '"' +
        (on ? ' checked' : '') +
        ' onchange="document.getElementById(\'cop-det-' +
        r.key +
        "').style.display=this.checked?'block':'none'\">" +
        escP(r.label) +
        '</label>' +
        '<div id="cop-det-' +
        r.key +
        '" style="display:' +
        (on ? 'block' : 'none') +
        ';margin-top:8px;padding-left:24px;display:' +
        (on ? 'block' : 'none') +
        '">' +
        '<label style="font-size:var(--fs-sm,.8125rem);display:block;margin-bottom:6px">Massimo turni al mese <input type="number" min="0" max="31" id="cop-max-' +
        r.key +
        '" value="' +
        (d.max_turni || '') +
        '" placeholder="nessun limite" style="width:110px;padding:3px 6px;border:1px solid var(--line);border-radius:2px;background:var(--paper);color:var(--ink)"></label>' +
        (gg.length
          ? '<label style="font-size:var(--fs-sm,.8125rem);display:block;margin-bottom:6px">Solo questi gruppi di turni <select id="cop-gr-' +
            r.key +
            '" style="padding:3px 6px;border:1px solid var(--line);border-radius:2px;background:var(--paper);color:var(--ink)"><option value="">tutti</option>' +
            gg
              .map(
                (g) =>
                  '<option value="' +
                  g +
                  '"' +
                  (String(d.gruppi || '').toUpperCase() === g ? ' selected' : '') +
                  '>' +
                  g +
                  '</option>',
              )
              .join('') +
            '</select></label>'
          : '') +
        '<label style="font-size:var(--fs-sm,.8125rem);display:flex;align-items:center;gap:6px"><input type="checkbox" id="cop-acc-' +
        r.key +
        '"' +
        (d.accompagnato ? ' checked' : '') +
        '>Lavora accompagnato in questo settore</label>' +
        '</div></div>';
    });
  h +=
    '<div class="pwd-modal-btns"><button class="btn-modal-cancel" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">Annulla</button>' +
    '<button class="btn-modal-ok" onclick="salvaCoperturaCollab(' +
    id +
    ')">Salva</button></div>';
  document.getElementById('pwd-modal-content').innerHTML = h;
  document.getElementById('pwd-modal').classList.remove('hidden');
}
async function salvaCoperturaCollab(id) {
  if (!_soloAdminAnagrafica()) return;
  const c = collaboratoriCache.find((x) => x.id === id);
  if (!c) return;
  const principale = c.reparto_dip || 'slots';
  const scelti = [];
  const cfg = {};
  getReparti()
    .filter((r) => r.key !== principale)
    .forEach((r) => {
      const on = document.getElementById('cop-on-' + r.key);
      if (!on || !on.checked) return;
      scelti.push(r.key);
      const max = parseInt((document.getElementById('cop-max-' + r.key) || {}).value || '') || 0;
      const gr = ((document.getElementById('cop-gr-' + r.key) || {}).value || '').trim();
      const acc = !!(document.getElementById('cop-acc-' + r.key) || {}).checked;
      const d = {};
      if (max > 0) d.max_turni = max;
      if (gr) d.gruppi = gr;
      if (acc) d.accompagnato = true;
      cfg[r.key] = d;
    });
  try {
    const patch = {
      reparti_extra: scelti.join(','),
      copertura_reparti: scelti.length ? cfg : null,
    };
    await secPatch('collaboratori', 'id=eq.' + id, patch);
    c.reparti_extra = patch.reparti_extra;
    c.copertura_reparti = patch.copertura_reparti;
    logAzione(
      'Copertura settori',
      c.nome + ' → ' + (scelti.length ? scelti.map((k) => repartoLabel(k)).join(', ') : 'nessuna'),
    );
    document.getElementById('pwd-modal').classList.add('hidden');
    toast(scelti.length ? 'Copertura aggiornata' : 'Copertura rimossa');
    renderCollaboratoriUI();
  } catch (e) {
    toastNonRiuscito('Copertura NON salvata', e);
  }
}
async function cambiaRepartoCollaboratore(id, rep, opz) {
  const muto = !!(opz && opz.scheda);
  if (!isAdmin()) {
    _collabEsito(opz, 'permesso', 'Non hai il permesso');
    if (!muto) renderCollaboratoriUI();
    return false;
  }
  try {
    await secPatch('collaboratori', 'id=eq.' + id, { reparto_dip: rep });
    const c = collaboratoriCache.find((x) => x.id === id);
    if (c) c.reparto_dip = rep;
    logAzione('Reparto collaboratore', (c ? c.nome : 'ID ' + id) + ' → ' + rep);
    aggiornaNomi();
    if (!muto) {
      renderCollaboratoriUI();
      toast('Settore aggiornato: ' + repartoLabel(rep));
    }
    return true;
  } catch (e) {
    return _collabEsito(opz, e, 'Settore NON cambiato');
  }
}
async function cambiaImpiegoCollaboratore(id, imp, opz) {
  const muto = !!(opz && opz.scheda);
  if (typeof puoModificare === 'function' && !puoModificare('gestione_impiego')) {
    _collabEsito(opz, 'permesso', "Non hai il permesso di modificare l'impiego");
    if (!muto) renderCollaboratoriUI();
    return false;
  }
  try {
    const c = collaboratoriCache.find((x) => x.id === id);
    const prima = c ? c.impiego : null;
    // is_jolly segue l impiego (come in Cestino > Impiego): il piano, le ore dovute, le C attorno
    // alle vacanze e i CGF leggono ancora is_jolly. Prima restava il valore vecchio: chi passava a
    // Jolly da qui restava "CR 100%" con le ore dovute di un fisso
    const patch = { impiego: imp || null };
    if (imp === 'jolly' || imp === 'fisso') patch.is_jolly = imp === 'jolly';
    await secPatch('collaboratori', 'id=eq.' + id, patch);
    if (c) {
      c.impiego = imp || null;
      if ('is_jolly' in patch) c.is_jolly = patch.is_jolly;
    }
    const lbl = (v) => (v === 'fisso' ? 'Fisso' : v === 'jolly' ? 'Jolly' : 'nessuno');
    logAzione('Impiego collaboratore', (c ? c.nome : 'ID ' + id) + ' → ' + lbl(imp));
    if (c && imp && imp !== prima && typeof _insertHrEvento === 'function')
      _insertHrEvento(c.nome, 'impiego', 'Impiego: ' + lbl(imp) + (prima ? ' (era ' + lbl(prima) + ')' : ''));
    if (!muto) {
      renderCollaboratoriUI();
      toast('Impiego aggiornato');
    }
    return true;
  } catch (e) {
    return _collabEsito(opz, e, 'Impiego NON cambiato');
  }
}
async function cambiaCategoriaCollaboratore(id, cat, opz) {
  const muto = !!(opz && opz.scheda);
  if (typeof puoModificare === 'function' && !puoModificare('gestione_categorie')) {
    _collabEsito(opz, 'permesso', 'Non hai il permesso di modificare la categoria');
    if (!muto) renderCollaboratoriUI();
    return false;
  }
  try {
    const n = parseInt(cat) || null;
    const c = collaboratoriCache.find((x) => x.id === id);
    const prima = c ? c.categoria : null;
    await secPatch('collaboratori', 'id=eq.' + id, { categoria: n });
    if (c) c.categoria = n;
    logAzione('Categoria collaboratore', (c ? c.nome : 'ID ' + id) + ' → ' + (n ? n + 'ª' : 'nessuna'));
    if (c && n && n !== prima && typeof _insertHrEvento === 'function')
      _insertHrEvento(
        c.nome,
        'categoria',
        'Categoria assegnata: ' + n + 'ª' + (prima ? ' (era ' + prima + 'ª)' : ' (prima assegnazione)'),
      );
    if (!muto) {
      renderCollaboratoriUI();
      toast('Categoria aggiornata');
    }
    return true;
  } catch (e) {
    return _collabEsito(opz, e, 'Categoria NON cambiata');
  }
}
// DISATTIVA (07.10, richiesta del titolare): chi lascia si ferma DA UNA DATA, non sparisce.
// Scelta consigliata = fine contratto (ultimo giorno di lavoro): la storia resta, dal giorno
// dopo non e piu nel piano, nella bozza e nelle ore dovute. "Rimuovi del tutto" solo per
// chi non e mai entrato o e stato inserito per errore (sparisce da elenchi e calendario).
async function disattivaCollaboratore(nome) {
  if (!_soloAdminAnagrafica()) return;
  const c = collaboratoriCache.find((x) => x.nome === nome) || {};
  const r = await chiediModulo(
    nome,
    [
      {
        titolo: 'Ultimo giorno di lavoro',
        campi: [
          {
            id: 'data',
            tipo: 'data',
            valore: c.data_fine_rapporto ? String(c.data_fine_rapporto).substring(0, 10) : oggiLocale(),
            larghezza: 160,
          },
        ],
      },
      {
        titolo: 'Come',
        campi: [
          {
            id: 'modo',
            tipo: 'scelta',
            valore: 'fine',
            opzioni: [
              {
                valore: 'fine',
                etichetta:
                  'Fine contratto da questa data (consigliato): fino a quel giorno resta tutto (piano, ore, Diario, storico); dal giorno dopo non è più nel piano, nella bozza e nelle ore dovute',
              },
              {
                valore: 'tutto',
                etichetta: 'Rimuovi del tutto: solo per chi non è mai entrato o è stato inserito per errore',
              },
            ].concat(
              // la data si cambia qui (scegli un altro giorno e Avanti) o si toglie
              c.data_fine_rapporto
                ? [{ valore: 'togli', etichetta: 'Torna operativo: togli la fine del contratto' }]
                : [],
            ),
          },
        ],
      },
    ],
    {
      titolo: c.data_fine_rapporto ? 'Fine contratto: cambia la data o togli' : 'Disattiva collaboratore',
      ok: 'Avanti',
    },
  );
  if (!r) return;
  if (r.modo === 'togli') {
    if (typeof _salvaFineContratto === 'function' && (await _salvaFineContratto(nome, null, true))) {
      renderCollaboratoriUI();
      aggiornaNomi();
    }
    return;
  }
  if (r.modo !== 'tutto') {
    if (!r.data) return toast("Scegli l'ultimo giorno di lavoro");
    if (typeof _salvaFineContratto === 'function' && (await _salvaFineContratto(nome, r.data, false))) {
      renderCollaboratoriUI();
      aggiornaNomi();
    }
    return;
  }
  // celle del piano da domani in poi: con la persona tolta del tutto restavano nel piano
  // (posti che sembravano coperti); il passato resta come documento
  const domani = new Date();
  domani.setDate(domani.getDate() + 1);
  const daDomani = dataLocaleISO(domani);
  let futuri = [];
  try {
    futuri =
      (await secGet('piano?collaboratore=eq.' + encodeURIComponent(nome) + '&data=gte.' + daDomani + '&limit=2000')) ||
      [];
  } catch (e) {}
  const turniFuturi = futuri.filter((r) => typeof _pianoTurnoInfo === 'function' && _pianoTurnoInfo(r.codice)).length;
  if (
    !(await chiediConferma(
      'Rimuovere del tutto "' +
        nome +
        '"? Sparisce da elenchi, autocompletamento e calendario.' +
        (futuri.length
          ? '\n\nNel piano da domani in poi ha ' +
            futuri.length +
            ' celle (' +
            turniFuturi +
            ' turni): vengono tolte, i posti tornano scoperti. Il passato resta.'
          : ''),
    ))
  )
    return;
  try {
    for (const r of futuri) await secDel('piano', 'id=eq.' + r.id);
    await secPatch('collaboratori', 'nome=eq.' + encodeURIComponent(nome), {
      attivo: false,
    });
    collaboratoriCache = collaboratoriCache.filter((c) => c.nome !== nome);
    logAzione(
      'Collaboratore disattivato',
      nome + (futuri.length ? ' · ' + futuri.length + ' celle future tolte dal piano' : ''),
    );
    renderCollaboratoriUI();
    aggiornaNomi();
    toast('Collaboratore disattivato');
  } catch (e) {
    toastNonRiuscito('Collaboratore NON disattivato', e);
  }
}
async function riattivaCollaboratore(nome) {
  if (!_soloAdminAnagrafica()) return;
  try {
    await secPatch('collaboratori', 'nome=eq.' + encodeURIComponent(nome), {
      attivo: true,
    });
    // in cache va il record vero (id, settore, impiego...): un oggetto con
    // solo il nome rompeva select e modifiche finche' non si ricaricava
    const r = await secGet('collaboratori?nome=eq.' + encodeURIComponent(nome) + '&limit=1');
    const rec = Array.isArray(r) && r[0] ? r[0] : null;
    const idx = collaboratoriCache.findIndex((c) => c.nome === nome);
    if (idx !== -1) Object.assign(collaboratoriCache[idx], rec || { attivo: true });
    else if (rec) collaboratoriCache.push(rec);
    collaboratoriCache.sort((a, b) => a.nome.localeCompare(b.nome));
    logAzione('Collaboratore riattivato', nome);
    renderCollaboratoriUI();
    aggiornaNomi();
    toast('Collaboratore riattivato');
  } catch (e) {
    toastNonRiuscito('Collaboratore NON riattivato', e);
  }
}

// testo accorciato a parola intera con «…» (prima tagliato a 80 caratteri a meta parola:
// «(2 giorni) ricev», controllo 23/10 D13)
function _etichettaCorta(t, max) {
  t = String(t || '');
  if (t.length <= max) return t;
  const c = t.substring(0, max);
  const sp = c.lastIndexOf(' ');
  return (sp > max * 0.6 ? c.substring(0, sp) : c).replace(/[\s,;:·-]+$/, '') + '\u2026';
}
// LOG ATTIVITA
async function logAzione(azione, dettaglio) {
  // il registro segna la fine di un azione: le scritture fatte finora
  // diventano UN gruppo di Annulla con questa etichetta
  if (window.Annulla && !/^(Annullata|Ripristinata) azione/.test(azione))
    window.Annulla.chiudiGruppo(
      azione + (dettaglio ? ' \u00b7 ' + _etichettaCorta(String(dettaglio), 110) : ''),
      azione + (dettaglio ? ' \u00b7 ' + String(dettaglio) : ''),
    );
  try {
    const rec = {
      operatore: getOperatore() || 'Admin',
      azione,
      dettaglio: dettaglio || '',
      // settore dell'azione: lo storico del piano mostra a ognuno il suo.
      // Per le azioni del piano vale il reparto SELEZIONATO nel piano
      reparto_dip:
        (typeof _pianoReparto === 'function' && /piano|vacanz|pause|briefing|fabbisogno|turn/i.test(azione)
          ? _pianoReparto()
          : typeof currentReparto !== 'undefined' && currentReparto) || null,
    };
    await secPost('log_attivita', rec);
    logCache.unshift(Object.assign(rec, { created_at: new Date().toISOString() }));
  } catch (e) {}
}
// REGISTRO ATTIVITA (controllo C, C11): periodo, operatore, categoria e ricerca si leggono
// dal database (registro_leggi, migrazione 20260929_c_registro_attivita), a pagine, con il
// totale. Prima si filtravano le ultime 500 righe caricate all avvio (logCache) e se ne
// mostravano 200: settembre risultava vuoto con 599 righe nel database, il filtro Operatore
// aveva solo i nomi di quelle righe e "Collaboratori" riconosceva 4 azioni. Le categorie
// arrivano dal database insieme ai dati (una sola definizione).
const _REG_PAGINA = 200;
let _regStato = { righe: [], totale: 0, seq: 0, timer: null };
function _registroFiltri() {
  const v = (id) => ((document.getElementById(id) || {}).value || '').trim();
  return {
    p_dal: v('log-filt-dal') || null,
    p_al: v('log-filt-al') || null,
    p_operatore: v('log-filt-op'),
    p_categoria: v('log-filt-cat'),
    p_cerca: v('log-filt-cerca'),
  };
}
async function _registroLeggi(filtri, limit, offset) {
  const tk = typeof getOpToken === 'function' ? getOpToken() : null;
  if (!tk) throw new Error('sessione scaduta: accedi di nuovo');
  return _conSessione(
    (t) => _rpcSicura('registro_leggi', Object.assign({ p_token: t, p_limit: limit, p_offset: offset }, filtri)),
    tk,
  );
}
// menu Operatore e Categoria dai dati del database, tenendo la scelta fatta
function _registroMenu(r) {
  const selOp = document.getElementById('log-filt-op');
  if (selOp && Array.isArray(r.operatori)) {
    const cv = selOp.value;
    const ops = r.operatori.slice();
    if (cv && !ops.includes(cv)) ops.push(cv);
    selOp.innerHTML =
      '<option value="">Tutti</option>' +
      ops
        .map(
          (n) =>
            '<option value="' +
            escP(n) +
            '"' +
            (n === cv ? ' selected' : '') +
            '>' +
            escP(n || '(senza nome)') +
            '</option>',
        )
        .join('');
  }
  const selCat = document.getElementById('log-filt-cat');
  if (selCat && Array.isArray(r.categorie) && !selCat.dataset.dalDb) {
    const cv = selCat.value;
    selCat.innerHTML =
      '<option value="">Tutte</option>' +
      r.categorie
        .concat([{ chiave: 'altro', etichetta: 'Altro' }])
        .map(
          (c) =>
            '<option value="' +
            escP(c.chiave) +
            '"' +
            (c.chiave === cv ? ' selected' : '') +
            '>' +
            escP(
              typeof incentiviVisibili === 'function' && !incentiviVisibili() && c.chiave === 'formazione'
                ? 'Formazione'
                : c.etichetta,
            ) +
            '</option>',
        )
        .join('');
    selCat.dataset.dalDb = '1';
  }
}
function _registroRigaHtml(l) {
  const d = new Date(l.created_at);
  return (
    '<tr' +
    (typeof _attrCellaDaTesto === 'function' ? _attrCellaDaTesto(l.dettaglio) : '') +
    '><td class="reg-quando">' +
    d.toLocaleDateString('it-IT') +
    ' ' +
    d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) +
    '</td><td class="reg-chi">' +
    escP(l.operatore) +
    '</td><td>' +
    escP(l.azione) +
    '</td><td class="reg-dettaglio">' +
    escP(l.dettaglio) +
    '</td></tr>'
  );
}
// INCENTIVI SPENTI (incentiviVisibili, formazione.js): le righe di punti e premi non si
// mostrano (restano nel database e tornano quando gli incentivi si riaccendono)
const _REG_INCENTIVI_RE = /^(punti|premio|azione punti|notifiche incentivi|report incentivi|copertura rimossa)/i;
function _registroSenzaIncentivi(righe) {
  if (typeof incentiviVisibili !== 'function' || incentiviVisibili()) return righe;
  return righe.filter((l) => !_REG_INCENTIVI_RE.test(String(l.azione || '')));
}
function _registroDisegna() {
  const el = document.getElementById('registro-list');
  if (!el) return;
  const st = _regStato;
  const vis = _registroSenzaIncentivi(st.righe);
  const nascoste = st.righe.length - vis.length;
  if (!st.righe.length) {
    el.innerHTML = '<p style="color:var(--muted);padding:10px">Nessuna attività registrata con questi filtri</p>';
    return;
  }
  el.innerHTML =
    '<p class="reg-conta">Mostrate <b>' +
    vis.length +
    '</b> di <b>' +
    (st.totale - nascoste) +
    '</b>' +
    (st.totale > st.righe.length ? ' (le più recenti prima)' : '') +
    '</p><div class="reg-scorre"><table class="reg-tab"><thead><tr><th>Data/Ora</th><th>Operatore</th><th>Azione</th><th>Dettaglio</th></tr></thead><tbody>' +
    vis.map(_registroRigaHtml).join('') +
    '</tbody></table></div>' +
    (st.totale > st.righe.length
      ? '<p style="text-align:center;margin-top:10px"><button type="button" class="btn-export" onclick="registroAltre()">Mostra altre ' +
        Math.min(_REG_PAGINA, st.totale - st.righe.length) +
        '</button></p>'
      : '');
}
// rilegge dalla prima pagina (filtri cambiati); la ricerca aspetta che si smetta di scrivere
function renderRegistro(subito) {
  clearTimeout(_regStato.timer);
  const attiva = document.activeElement && document.activeElement.id === 'log-filt-cerca';
  if (!subito && attiva) {
    _regStato.timer = setTimeout(() => renderRegistro(true), 300);
    return;
  }
  return _registroCarica();
}
async function _registroCarica() {
  const el = document.getElementById('registro-list');
  if (!el) return;
  const seq = ++_regStato.seq;
  el.innerHTML = '<p style="color:var(--muted);padding:10px">Caricamento...</p>';
  try {
    const r = await _registroLeggi(_registroFiltri(), _REG_PAGINA, 0);
    if (seq !== _regStato.seq) return; // nel frattempo sono cambiati i filtri
    _registroMenu(r || {});
    _regStato.righe = (r && r.righe) || [];
    _regStato.totale = (r && r.totale) || 0;
    _registroDisegna();
  } catch (e) {
    if (seq !== _regStato.seq) return;
    el.innerHTML =
      '<p style="color:var(--accent);padding:10px">Registro non letto: ' + escP((e && e.message) || String(e)) + '</p>';
  }
}
// una lettura alla volta (riverifica C-N2): il doppio clic leggeva due volte la stessa pagina
// e la lista mostrava 600 righe di cui 400 diverse
let _regAltreInCorso = false;
async function registroAltre() {
  if (_regAltreInCorso) return;
  _regAltreInCorso = true;
  const seq = _regStato.seq;
  const btn =
    typeof event !== 'undefined' && event && event.target && event.target.closest
      ? event.target.closest('button')
      : null;
  if (btn) btn.disabled = true;
  try {
    const r = await _registroLeggi(_registroFiltri(), _REG_PAGINA, _regStato.righe.length);
    if (seq !== _regStato.seq) return;
    _regStato.righe = _regStato.righe.concat((r && r.righe) || []);
    _regStato.totale = (r && r.totale) || _regStato.totale;
    _registroDisegna();
  } catch (e) {
    toastErrore('Altre righe non lette: ' + ((e && e.message) || e));
    if (btn) btn.disabled = false;
  } finally {
    _regAltreInCorso = false;
  }
}
// CSV: TUTTE le righe dei filtri scelti (a pagine dal database), non solo quelle a schermo
async function esportaRegistroCSV() {
  const filtri = _registroFiltri();
  let righe = [];
  try {
    for (let pag = 0; pag < 200; pag++) {
      const r = await _registroLeggi(filtri, 5000, righe.length);
      const nuove = (r && r.righe) || [];
      righe = righe.concat(nuove);
      if (nuove.length < 5000 || righe.length >= ((r && r.totale) || 0)) break;
    }
  } catch (e) {
    toastErrore('CSV non creato: ' + ((e && e.message) || e));
    return;
  }
  if (!righe.length) {
    toast('Nessun dato da esportare');
    return;
  }
  const rows = [['Data', 'Ora', 'Operatore', 'Azione', 'Dettaglio']];
  _registroSenzaIncentivi(righe).forEach((l) => {
    const d = new Date(l.created_at);
    rows.push([
      d.toLocaleDateString('it-IT'),
      d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }),
      l.operatore,
      l.azione,
      '"' + (l.dettaglio || '').replace(/"/g, '""').replace(/\n/g, ' ') + '"',
    ]);
  });
  const blob = new Blob(['﻿' + rows.map((r) => r.join(';')).join('\n')], {
    type: 'text/csv;charset=utf-8',
  });
  Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(blob),
    download: 'registro_' + new Date().toLocaleDateString('it-IT').replace(/\//g, '-') + '.csv',
  }).click();
  toast('CSV registro esportato: ' + righe.length + ' righe');
}

// IMPORTA COLLABORATORI DA FILE
async function importaCollaboratori(input) {
  if (!(await assicuraLibreria('xlsx'))) return;
  const file = input.files[0];
  if (!file) return;
  if (!_soloAdminAnagrafica()) {
    input.value = '';
    return;
  }
  const ext = file.name.split('.').pop().toLowerCase();
  let nomi = [];
  if (ext === 'csv' || ext === 'txt') {
    const text = await file.text();
    nomi = text
      .split(/[\r\n]+/)
      .map((l) => l.replace(/[";]/g, '').trim())
      .filter(Boolean);
  } else if (ext === 'xlsx' || ext === 'xls') {
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf);
    const ws = wb.Sheets[wb.SheetNames[0]];
    const data = XLSX.utils.sheet_to_json(ws, { header: 1 });
    data.forEach((row) => {
      if (row[0] && typeof row[0] === 'string') {
        const n = row[0].trim();
        if (n && n.length > 1) nomi.push(n);
      }
    });
  } else {
    toast('Formato non supportato');
    input.value = '';
    return;
  }
  nomi = nomi.map((n) => capitalizzaNome(n));
  if (!nomi.length) {
    toast('Nessun nome trovato nel file');
    input.value = '';
    return;
  }
  let aggiunti = 0,
    duplicati = 0;
  const errori = []; // rete, permesso, sessione: non sono doppioni (prima si contavano cosi)
  for (const nome of nomi) {
    if (collaboratoriCache.find((c) => c.nome.toLowerCase() === nome.toLowerCase())) {
      duplicati++;
      continue;
    }
    try {
      const r = await secPost('collaboratori', {
        nome,
        attivo: true,
        reparto_dip: currentReparto,
      });
      if (r && r[0]) collaboratoriCache.push(r[0]);
      aggiunti++;
    } catch (e) {
      // un nome gia presente fra i disattivati e un doppione; il resto e un errore vero
      if (/duplicate|unique|23505|gia|già/i.test((e && e.message) || '')) duplicati++;
      else errori.push(nome + ': ' + ((e && e.message) || e));
    }
  }
  collaboratoriCache.sort((a, b) => a.nome.localeCompare(b.nome));
  renderCollaboratoriUI();
  aggiornaNomi();
  input.value = '';
  toast(aggiunti + ' collaboratori importati' + (duplicati ? ' (' + duplicati + ' già esistenti)' : ''));
  if (errori.length)
    await mostraAvviso(
      errori.length +
        (errori.length === 1 ? ' nome non importato per un errore:\n' : ' nomi non importati per un errore:\n') +
        errori.slice(0, 15).join('\n'),
      {
        titolo: 'Import collaboratori',
      },
    );
  if (aggiunti) logAzione('Importa collaboratori', aggiunti + ' nomi importati da ' + file.name);
}

// ASSISTENTE AI: fornitori, modelli e chiamate in js/ai.js (aiChat, aiModello, aiPronta)
// PRIVACY: i dati personali dei collaboratori non escono mai verso l'AI
// esterna (regola aziendale). Prima dell'invio ogni nome in anagrafica, anche
// scritto al contrario o con il solo cognome/nome, diventa un segnaposto
// [COLLABORATORE], [COLLABORATORE 2]...; la risposta viene rimessa a posto con
// _aiRipristina. La mappa vale per una sola chiamata. Le foto non partono piu'.
const _AI_SEGNAPOSTO_RE = /\[\s*COLLABORATORE(?:\s*(\d+))?\s*\]/gi;
let _aiNomiMappa = [];
function _aiNomeRe(parte) {
  const esc = parte.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp('(^|[^\\p{L}])' + esc + '(?![\\p{L}])', 'giu');
}
function _aiAnonimizza(testo, nomi) {
  _aiNomiMappa = [];
  let out = String(testo || '');
  if (!out.trim()) return out;
  const visti = {};
  const tutti = [];
  (nomi || []).concat((collaboratoriCache || []).map((c) => c.nome)).forEach((n) => {
    const k = String(n || '').trim();
    if (k.length < 3 || visti[k.toLowerCase()]) return;
    visti[k.toLowerCase()] = true;
    tutti.push(k);
  });
  tutti.forEach((nome) => {
    // pezzi corti (es. "Di", "Lo") da soli non si toccano: troppi falsi positivi
    const parti = nome.split(/\s+/).filter((p) => p.length >= 3);
    const varianti = [nome];
    if (parti.length > 1) varianti.push(parti.slice().reverse().join(' '));
    parti
      .slice()
      .sort((a, b) => b.length - a.length)
      .forEach((p) => varianti.push(p));
    let seg = null;
    varianti.forEach((v) => {
      if (!_aiNomeRe(v).test(out)) return;
      if (!seg) {
        seg = _aiNomiMappa.length ? '[COLLABORATORE ' + (_aiNomiMappa.length + 1) + ']' : '[COLLABORATORE]';
        _aiNomiMappa.push({ seg, nome });
      }
      out = out.replace(_aiNomeRe(v), '$1' + seg);
    });
  });
  return out;
}
function _aiRipristina(testo) {
  return String(testo || '').replace(_AI_SEGNAPOSTO_RE, (tutto, n) => {
    const seg = n ? '[COLLABORATORE ' + parseInt(n) + ']' : '[COLLABORATORE]';
    const m = _aiNomiMappa.find((x) => x.seg === seg);
    return m ? m.nome : tutto;
  });
}
const _AI_REGOLA_SEGNAPOSTO =
  '\n- I nomi dei collaboratori compaiono come segnaposto [COLLABORATORE], [COLLABORATORE 2]...: lasciali ESATTAMENTE così, non inventare nomi. Il genere si ricava solo dal testo (es. "la collaboratrice"); se non è indicato usa "il/la collaboratore/trice"';
async function miglioraTesto(fieldId, contesto) {
  const el = document.getElementById(fieldId);
  if (!el) return;
  const testo = el.value.trim();
  if (!testo) {
    toast('Scrivi prima un testo da migliorare');
    return;
  }
  if (!aiPronta()) {
    toast('Intelligenza artificiale non configurata: Impostazioni > Settori e moduli > Intelligenza artificiale');
    return;
  }
  const btn = el.parentElement.querySelector('.btn-ai');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Elaborazione...';
  }
  try {
    const testoAnon = _aiAnonimizza(testo, [(document.getElementById('mod-collaboratore') || {}).value || '']);
    const prompt =
      'Sei il Responsabile del Settore del ' +
      _idAziendaPrompt() +
      ', casa da gioco regolata dalla CFCG. Devi riscrivere il seguente testo per un documento formale di ' +
      contesto +
      '.\n\nSTILE RICHIESTO:\n- Italiano formale e professionale, tipico di documenti di un casinò svizzero\n- Terza persona: "il/la collaboratore/trice", "il Sig./la Sig.ra [COLLABORATORE]"' +
      _AI_REGOLA_SEGNAPOSTO +
      '\n- MANTIENI tutti i dettagli specifici: date, orari, luoghi, importi, circostanze\n- Per fatti: "In data [data], durante il turno [turno], presso [luogo]..." → "si è verificato quanto segue:"\n- Per telecamere: "dalla revisione delle immagini del sistema CCTV risulta che..."\n- Per violazioni: "Tale comportamento costituisce una violazione della procedura QM [codice]" citando la procedura specifica\n- Per soglie: usa SEMPRE "pari o superiore a" (NON "superiore a")\n- Per obiettivi: "Si invita formalmente il/la collaboratore/trice a:" seguito da elenco puntato con -\n- Chiudi con: "consapevole che il ripetersi di tale comportamento potrà comportare l\'adozione di provvedimenti disciplinari più severi"\n- NON inventare fatti, migliora SOLO la forma professionale del testo esistente\n- Scrivi come un RESPONSABILE DI SETTORE esperto, NON come un\'intelligenza artificiale. Il testo deve sembrare scritto da una persona reale con esperienza nel settore. Evita frasi generiche, template o formule troppo perfette. Usa il linguaggio naturale di chi lavora in un casinò svizzero ogni giorno.\n- Rispondi SOLO con il testo migliorato, senza commenti o spiegazioni\n\nABBREVIAZIONI E TERMINOLOGIA CASINO:\nDIR=Direttore, CdA=Consiglio Amministrazione, CdD=Collegio Direzione, MgrTeam=Management Team, CO=Compliance, RLRD=Resp.LRD, RCS=Resp.Concezione Sociale, RSS=Resp.Sicurezza&Sorveglianza, R_FBS=Resp.FoBoSlot, SUP_FBS=Supervisor FoBoSlot, R_LG=Resp.Live Game, SUP_LG=Supervisor Live Game, CAS=Cassiere, REC=Receptionist, SA=Slot Attendant, GUARD=Guardaroba, BOK=Back Office, CT=Counting Team, CR=Croupier, ISP=Ispettore tavolo, SIC=Sicurezza, SURV=Sorveglianza, SECC=Sistema elettronico conteggio/controllo, AAGA=Apparecchi automatici da gioco, IR=Incident Report, SOL=Surveillance Operator Log, TRAKA=sistema gestione chiavi, GD=giornata di gioco, PLG=prodotto lordo giochi, RDI=Rapporto Disciplinare Interno, LRD=Legge riciclaggio denaro, CFCG=Commissione federale case da gioco, QM=Quality Management, VP=Valet Parking, MG=Manutenzione Giochi, FAC=Facility, PUL=Pulizie, F&C=Finanze&Controlling, F&B=Food&Beverage, MKTG=Marketing, VC=gettoni valore, NN=fiches non negoziabili, CLI/CLO=Cashless In/Out, NRT=Note Recycler Terminal, JP=Jackpot, CD=Cassa.\n\nPRINCIPI TRASVERSALI:\n- Pulizia delle mani: sfregamento palmi verso alto verso CCTV\n- Principio dei quattro occhi: un funzionario esegue, uno+ indipendenti attestano\n- Percorso più breve: rientro immediato alla postazione senza soste\n- Tutte le operazioni sotto copertura CCTV (art.33 OCG-DFGP)\n\nSOGLIE CHF:\n- CHF 3\'000: identificazione LRD obbligatoria (pari o superiore)\n- CHF 4\'000: registrazione Form III (pari o superiore)\n- CHF 10: discrepanza cassa → verifica con SUP_FBS\n- CHF 100: discrepanza cassa → indagine formale + IR\n- CHF 15\'000: pagamento → notifica preventiva SURV + verifica KYC/PEP immediata\n- CHF 30\'000: acquisto gettoni → chiarimento speciale con SUP_FBS\n- CHF 50\'000: riscossione/jackpot → chiarimento speciale + fax CFCG entro fine GD\n\nLIVELLI DISCIPLINARI: 1)Allineamento verbale 2)Allineamento scritto 3)RDI 1°grado 4)RDI 2°grado (può portare a disdetta). Dal 3° allineamento scritto stesso motivo → scatta RDI.\n\nTesto originale:\n' +
      testoAnon;
    const migliorato = await aiChat({
      model: aiModello('testo'),
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.3,
      max_tokens: 2000,
    });
    el.value = _aiRipristina(migliorato).trim();
    el.style.height = 'auto';
    el.style.height = Math.max(80, el.scrollHeight) + 'px';
    toast('Testo migliorato!');
  } catch (e) {
    console.error(e);
    toast(e && e.message ? e.message : 'Errore AI');
  }
  if (btn) {
    btn.disabled = false;
    btn.textContent = 'Migliora testo con AI';
  }
}
let _moduloFotoB64 = null;
function moduloFotoPreview(inp) {
  const file = inp.files[0];
  if (!file) return;
  if (file.size > 20 * 1024 * 1024) {
    toast('Foto troppo grande (max 20MB)');
    inp.value = '';
    return;
  }
  const reader = new FileReader();
  reader.onload = function (e) {
    _moduloFotoB64 = e.target.result;
    document.getElementById('modulo-foto-img').src = _moduloFotoB64;
    document.getElementById('modulo-foto-preview').style.display = 'block';
    document.getElementById('modulo-foto-name').textContent = file.name + " (resta locale, non inviata all'AI)";
    document.getElementById('modulo-foto-remove').style.display = 'inline-block';
  };
  reader.readAsDataURL(file);
}
function moduloFotoRimuovi() {
  _moduloFotoB64 = null;
  document.getElementById('modulo-foto-input').value = '';
  document.getElementById('modulo-foto-preview').style.display = 'none';
  document.getElementById('modulo-foto-name').textContent = '';
  document.getElementById('modulo-foto-remove').style.display = 'none';
}
async function generaModuloAI(tipo) {
  const promptRaw = (document.getElementById('ai-gen-prompt') || {}).value || '';
  if (!promptRaw.trim()) {
    toast("Scrivi una descrizione: la foto resta locale e non viene inviata all'AI");
    return;
  }
  if (!aiPronta()) {
    toast('Intelligenza artificiale non configurata: Impostazioni > Settori e moduli > Intelligenza artificiale');
    return;
  }
  // l AI riscrive tutti i campi: quelli compilati a mano si perderebbero
  const scritti = ['mod-non-conf', 'mod-obiettivo', 'mod-descrizione', 'mod-osservazioni'].some((k) => {
    const el = document.getElementById(k);
    return el && el.value.trim() && _moduloPartenza && _moduloPartenza.get(el) !== el.value;
  });
  if (
    scritti &&
    !(await chiediConferma('I campi hanno già del testo scritto: l’AI lo sostituisce. Continuare?', {
      titolo: 'Testo già scritto',
      ok: 'Sostituisci il testo',
      annulla: 'Tieni il mio testo',
      pericolo: true,
      attenzione: true,
    }))
  )
    return;
  const btn = document.getElementById('btn-ai-gen');
  const status = document.getElementById('ai-gen-status');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Generazione in corso...';
  }
  if (status)
    status.textContent =
      "L'AI sta compilando i campi..." + (_moduloFotoB64 ? ' (la foto resta locale, non viene inviata)' : '');
  // nomi in anagrafica -> segnaposto; il nome gia' scritto nel campo ha la priorita'
  const prompt = _aiAnonimizza(promptRaw, [(document.getElementById('mod-collaboratore') || {}).value || '']);
  let sysPrompt = '';
  if (tipo === 'allineamento' || tipo === 'rdi') {
    sysPrompt =
      'Sei un assistente aziendale esperto per ' +
      identita().azienda +
      " (casa da gioco in Svizzera, regolata dalla CFCG - Commissione Federale delle Case da Gioco). Genera un \"Rilevamento di non conformità e colloquio di allineamento\".\nTesto: formale, chiaro, oggettivo, solo fatti.\n\nABBREVIAZIONI: DIR=Direttore, CO=Compliance, RLRD=Resp.LRD, RCS=Resp.Concezione Sociale, RSS=Resp.Sicurezza&Sorveglianza, R_FBS=Resp.FoBoSlot, SUP_FBS=Supervisor FoBoSlot, SUP_LG=Supervisor Live Game, R_LG=Resp.Live Game, CAS=Cassiere, REC=Receptionist, SA=Slot Attendant, GUARD=Guardaroba, BOK=Back Office, CR=Croupier, ISP=Ispettore tavolo, SIC=Sicurezza, SURV=Sorveglianza, CT=Counting Team, VP=Valet Parking, SECC=Sistema elettronico conteggio/controllo, AAGA=Apparecchi automatici da gioco, IR=Incident Report, SOL=Surveillance Operator Log, TRAKA=sistema gestione chiavi, QM=Quality Management, GD=giornata di gioco, CD=Cassa/Differenza cassa, PLG=prodotto lordo giochi, RDI=Rapporto Disciplinare Interno. Il programma cassa si chiama Asterix. Il programma controllo documenti alla reception si chiama Reception. Le postazioni NRT si chiamano Kiosk.\n\nCONTESTO NORMATIVO E PROCEDURALE DEL CASINÒ (usa per spiegare PERCHÉ una condotta è non conforme, citando la procedura QM specifica):\n\n• LRD - IDENTIFICAZIONE (QM 3-002): obbligo documento identità valido per transazioni a partire da CHF 3'000 (da CHF 3'000 in su, sotto i CHF 3'000 non si identifica), apertura deposito gettoni e carta Lugano Class (senza soglia). CAS deve verificare se cliente già identificato nel programma LRD, richiedere documento, registrare dati anagrafici completi, scansionare documento, far firmare Form I/II per avente economicamente diritto, chiedere esplicitamente se è PEP. Se transazione ≥CHF 15'000: SIC verifica KYC/PEP immediata. Se acquisto crediti/cambio valuta ≥CHF 30'000: chiarimento speciale con SUP_FBS prima di procedere. Se riscossione ≥CHF 50'000: idem. Smurfing (frazionamento per aggirare soglia) VIETATO. Al tavolo: CR deve avvisare ISP se importo da CHF 3'000 in su; se ≥CHF 30'000 rifiutare e indirizzare a cassa.\n\n• LRD - REGISTRAZIONE (QM 3-003): Form III obbligatorio per riscossioni ≥CHF 4'000, acquisti gettoni/cashless ≥CHF 30'000, movimenti deposito (senza soglia). Tutti i collaboratori devono segnalare comportamenti sospetti (Red Flags LRD) a SUP_FBS e RLRD.\n\n• CASSA (QM 5-001/5-002/5-003/5-004): CAS deve timbrare in divisa, recarsi alla postazione per via più breve senza soste. Pulizia mani obbligatoria (sfregamento palmi verso alto) ogni volta che tocca valori/corpo/entra-esce postazione. Valori sempre nel carrello quando si allontana. Apertura cassa con doppia chiave (CAS+SUP_FBS), conteggio fisico obbligatorio, confronto con formulario chiusura precedente. Discrepanza >CHF 10: contatta SUP_FBS. Transazioni sotto copertura CCTV (art.33 OCG-DFGP). Principio quattro occhi per transazioni interne. Verifica autenticità banconote con lampada UV. Carte credito: verificare autenticità, firma, documento; rifiutare carte aziendali. Hand Pay/Jackpot: documento identità obbligatorio, ricevuta firmata da cliente+CAS+SUP_FBS. Deposito gettoni: procedura LRD senza soglia, avvisare SURV e SUP_FBS.\n\n• RECEPTION (QM 4-001/4-002/4-004): REC deve verificare volto visibile, stato di decoro, no alterazione. Documento identità valido obbligatorio (≥18 anni). Inserimento dati nel sistema Reception (VETO). Divieto accesso assoluto: negare ingresso, informare SUP_FBS e SIC. Accesso con divieto gioco: compilare registro visitatori, targhetta Visitor, informare SUP_FBS e SURV. Carta Lugano Class: verifica periodica annuale obbligatoria, disabilitazione immediata se esclusione.\n\n• GUARDAROBA (QM 4-003): targhetta numerata per ogni capo, mostrare al cliente cosa si inserisce nel sacchetto. Convalida autosilo: verificare coincidenza orario ingresso autosilo/CLSA, importi >CHF 30: avvisare SUP_FBS. VIETATO convalidare biglietto autosilo per uso personale (nessun collaboratore). Cassa Ward: cassetta trasferita sempre chiusa.\n\n• CROUPIER/LIVE GAME (QM 8-001/8-002/8-003/8-014): CR deve presentarsi in divisa, pulizia mani obbligatoria (entrata/uscita tavolo, prima di toccare dolly, prima di scalinare numero, dopo prelevare gettoni da chipping machine, dopo aver toccato corpo). Apertura/chiusura tavolo: autorizzazione SURV, conta fisica ad alta voce, formulario firmato da ISP+CR, copia nel Drop Box. Principio quattro occhi (Gaming+SURV). Fill/Credit: conteggio ad alta voce, formulario firmato, corrispondenza sistema. Banconote CHF 200/1'000 e TUTTE le EUR: controllo UV una a una. Gettoni mai passati mano a mano al cliente. Cambio gettoni colore ≥CHF 20: controllo chipping machine; ≥CHF 50: taglio stecche da 5. Errori pagamento/dispute: notifica SUP_LG e SURV, decisione solo dopo verifica CCTV. Circostanze particolari: SURV redige IR e salva immagini.\n\n• MATERIALE DI GIOCO (QM 8-011): accesso locale carte con doppio badge, SURV informata. Trasporto carte sotto CCTV con almeno 2 membri staff. Controllo carte prima del gioco: completezza, danni, lampada UV, marchio sicurezza. Carta danneggiata: SUP_LG taglia a metà, avvisa SURV. Distruzione carte: SIC+SUP_LG presenti, monitoraggio SURV. Gettoni colore: verifica giornaliera, differenza >10 pezzi: avviso SURV, indagine. Caduta materiale: annuncio ad alta voce, ISP chiama SURV.\n\n• SLOTS/AAGA (QM 7-001/7-002/7-003): SA deve mantenersi in movimento nell'area assegnata, no soste non autorizzate. Mance: mostrare platealmente palmo verso alto verso CCTV, recarsi immediatamente al box raccolta, pulizia mani dopo. Hand Pay: verificare display AAGA, informare SURV e SUP_FBS per ≥CHF 15'000. Jackpot: comunicare tipologia/numero AAGA/importo a SUP_FBS, richiedere documento identità. Swiss Jackpot: SURV e CFCG da avvisare, AAGA sigillata. Carte cashless: autorizzazione SUP_FBS per raccolta, separare con/senza credito. Contestazioni Kiosk: trattenere carta cashless, chiedere ricevuta failed, contattare SUP_FBS. Rimborso >CHF 2'000: conferma collega/R_FBS. Jackpot >CHF 50'000: modulo fax CFCG entro fine giornata.\n\n• CONCEZIONE SOCIALE (QM 2-001/2-002) - LGD 2017: Art.52: vietato giocare a minorenni, esclusi, impiegati, CDA/CFCG. Ingresso minorenne/escluso: notifica immediata SUP_FBS, SURV verifica video, IR dettagliato, comunicazione CFCG obbligatoria (art.43 LGD). Opuscoli: generici (≥26 residenti TI=Progetto Residenti), giovani (<25=Progetto Giovani). Riconoscimento precoce: notifica per criteri A (gravi: problemi finanziari, richiesta prestiti) e B (frequenza, recupero). Cassetta piano 0/spogliatoi o ufficio CS. Coinvolgere Supervisor per criteri A. Ogni notifica va fatta anche se cliente già segnalato. Monitoraggio: 8 settimane (max 16), osservazione mirata, REC avvisa colleghi ingresso monitorato. Colloqui: prevenzione (Supervisor) e comportamento (RCS/SRCS). Esclusione imposta (art.80 cpv 1/2): debiti, poste sproporzionate, servizi sociali. Esclusione volontaria (art.80 cpv 5): revoca dopo 3 mesi. Revoca (art.81): documentazione finanziaria+IRGA+Direzione, monitoraggio 8 sett. post-revoca. Allarme TI 50K: identificare possessore cashcard anonima.\n\n• SICUREZZA (QM 13-001/13-003/13-006/13-007/13-008): SIC in divisa, badge, chiavi TRAKA. Ronde regolari. Accesso locali solo con autorizzazione e badge personale. Chiavi: registrazione ogni transazione, restituzione TRAKA fine turno, perdita chiave=informare RSS immediatamente. Personale esterno: solo con comunicazione scritta del Resp.settore. Esclusioni: inserimento VETO immediato con motivo e articolo di legge. Gestione conflitti: CR resta concentrato sul gioco, SUP_LG/SUP_FBS informano SURV e SIC prima di intervenire, colloquio in VIP Room. Denaro falso: segnalare immediatamente a SIC, trattenere banconota e cliente, chiamare Polizia, VIETATO restituire banconota falsa.\n\n• SORVEGLIANZA/CCTV (QM 14-001/14-002/14-003/14-004): SURV deve monitorare attività di gioco, redigere IR per ogni irregolarità/mancanza procedurale, salvare filmati CCTV. Camera check obbligatorio ogni turno. Guasto CCTV prima apertura: tavoli/AAGA NON in esercizio. Guasto durante giornata: interrompere esercizio fine unità di gioco. Guasto CCTV: comunicazione CFCG il giorno stesso. Accesso locale CCTV solo SURV/SIC. Registrazioni conservate minimo 4 settimane, VIETATO cancellare senza autorizzazione CFCG. Mancata segnalazione anomalie=negligenza/coinvolgimento diretto=procedimento disciplinare.\n\n• PRESENZE/HR (QM 16-003/16-005): timbratura entrata/uscita obbligatoria. Malattia: informare tempestivamente + certificato medico. Corsi aggiornamento obbligatori. Sistema disciplinare: allineamento verbale → allineamento scritto → RDI 1° → RDI 2° (può portare a disdetta). Dal 3° allineamento stesso motivo scatta RDI automatico.\n\n• CAVEAU/BACKOFFICE (QM 6-002): apertura sempre con principio quattro occhi (BOK+SIC). Conteggio fisico, confronto formulario chiusura precedente. Trapasso straordinario: avvisare SURV e SIC prima, registrare nel sistema. Assegni pre-firmati: accesso solo a 2 persone delegate. Chiavi nel TRAKA prima di uscire.\n\n• VALET PARKING: verifica tagliando/numero prima della consegna veicolo. Errore=rischio patrimoniale/sicurezza cliente.\n\n• REGOLE GENERALI: tutte le operazioni sotto CCTV. Obblighi comunicazione (art.43 LGD): segnalare immediatamente eventi che pregiudicano sicurezza/trasparenza giochi. Nuovi dipendenti: formazione LRD prima dell'impiego, refresh biennale. Dati personali (QM 1-002): documentazione buona reputazione obbligatoria, mancata presentazione=disdetta contratto.\n\nCAMPO non_conformita (STRINGA):\n- PIÙ PARAGRAFI separati da \\n\\n\n- Par 1: Descrizione del FATTO (cosa, quando, dove, chi)\n- Par 2: Spiega PERCHÉ è una non conformità, citando il regolamento/procedura/legge specifica violata (LRD, procedure interne, organigramma, ecc.)\n- Par 3 (SOLO se LOG/IR nei dati): \"Per i dettagli operativi si faccia riferimento al LOG / IR {numero}.\" Se NON c'è LOG/IR: ometti questo paragrafo, NON scrivere \"non disponibile\"\n- NON inventare fatti non presenti nei dati\n- Se CCTV nei dati: \"Dalla revisione delle immagini CCTV risulta che...\"\n\nCAMPO obiettivo (STRINGA):\n- Inizia con \"Si invita formalmente il collaboratore a:\"\n- Elenco puntato con \\n- per ogni punto\n- Minimo 3 punti SPECIFICI alla situazione\n- RIPRENDI OGNI dettaglio/indicazione dell'operatore come punto\n\nCAMPO scadenza: SEMPRE \"A partire da subito\"\nCAMPO collaboratore: Sig./Sig.ra + il segnaposto [COLLABORATORE] così com'è (il nome vero lo rimette il programma)" +
      _AI_REGOLA_SEGNAPOSTO +
      '\n\nREGOLE: donna→la collaboratrice/l\'impiegata, uomo→il collaboratore/l\'impiegato. Menziona reparto. Importi: CHF X\'XXX.·\nScrivi come un RESPONSABILE DI SETTORE esperto che lavora nel casinò ogni giorno, NON come un\'intelligenza artificiale. Il testo deve sembrare scritto da una persona reale. Evita frasi generiche o troppo perfette. Usa il linguaggio naturale e diretto di chi conosce le procedure. Per le soglie usa SEMPRE "pari o superiore a" (MAI "superiore a")\n\nFORMATO: JSON con 4 campi STRINGA: {"collaboratore":"...","non_conformita":"...","obiettivo":"...","scadenza":"..."}\n\nDATI:\n' +
      prompt;
  } else if (tipo === 'apprezzamento') {
    sysPrompt =
      'Sei un responsabile di settore esperto del ' +
      _idAziendaPrompt() +
      '. Scrivi come una persona REALE, NON come un\'AI. Genera un "Colloquio di apprezzamento" (procedura QM 16-005).\nTono: formale ma naturale, sintetico, professionale. Evidenzia il contributo positivo con fatti concreti. Frasi brevi e dirette come le scriverebbe un responsabile di settore.\n\nAbbreviazioni: DIR=Direttore, SUP_FBS=Supervisor FoBoSlot, SUP_LG=Supervisor Live Game, CAS=Cassiere, REC=Receptionist, SA=Slot Attendant, CR=Croupier, ISP=Ispettore, SIC=Sicurezza, SURV=Sorveglianza, AAGA=Apparecchi automatici da gioco.\n\nRispondi SOLO con un JSON valido con questi campi:\n- collaboratore: Sig./Sig.ra + il segnaposto [COLLABORATORE] così com\'è (il nome vero lo rimette il programma)\n- descrizione: testo del merito/apprezzamento\n- osservazioni: breve nota di apprezzamento del Resp. Settore' +
      _AI_REGOLA_SEGNAPOSTO +
      '\n\nDATI DA ELABORARE:\n' +
      prompt;
  }
  try {
    // solo testo anonimizzato: la foto resta sul dispositivo
    const model = aiModello('json');
    const messages = [{ role: 'user', content: sysPrompt }];
    const bodyOpts = { temperature: 0.2, top_p: 0.9, max_tokens: 1500, response_format: { type: 'json_object' } };
    let txt = await aiChat(Object.assign({ model: model, messages: messages }, bodyOpts));
    txt = txt
      .replace(/```json\s*/g, '')
      .replace(/```\s*/g, '')
      .trim();
    const jsonMatch = txt.match(/\{[\s\S]*\}/);
    if (jsonMatch) txt = jsonMatch[0];
    let parsed;
    try {
      parsed = JSON.parse(txt);
    } catch (pe) {
      console.error('JSON parse error:', txt);
      throw new Error('Risposta AI non valida');
    }
    // i segnaposto tornano nomi veri solo qui, in locale
    Object.keys(parsed).forEach((k) => {
      if (typeof parsed[k] === 'string') parsed[k] = _aiRipristina(parsed[k]);
    });
    if (parsed.collaboratore) {
      const el = document.getElementById('mod-collaboratore');
      if (el) el.value = parsed.collaboratore;
    }
    if (tipo === 'allineamento' || tipo === 'rdi') {
      if (parsed.non_conformita) {
        const el = document.getElementById('mod-non-conf');
        if (el) el.value = parsed.non_conformita;
      }
      if (parsed.obiettivo) {
        const el = document.getElementById('mod-obiettivo');
        if (el) el.value = parsed.obiettivo;
      }
      if (parsed.scadenza) {
        const el = document.getElementById('mod-scadenza');
        if (el) el.value = parsed.scadenza;
      }
    } else if (tipo === 'apprezzamento') {
      if (parsed.descrizione) {
        const el = document.getElementById('mod-descrizione');
        if (el) el.value = parsed.descrizione;
      }
      if (parsed.osservazioni) {
        const el = document.getElementById('mod-osservazioni');
        if (el) el.value = parsed.osservazioni;
      }
    }
    if (status)
      status.innerHTML =
        '<span style="color:var(--c-verde,#2c6e49)">Campi compilati! Verifica e modifica se necessario.</span>';
    // Auto-resize textarea dopo AI
    document.querySelectorAll('#modulo-form-area textarea').forEach((ta) => {
      if (ta.value) {
        ta.style.height = 'auto';
        ta.style.height = Math.max(80, ta.scrollHeight) + 'px';
      }
    });
    toast("Campi compilati dall'AI!");
  } catch (e) {
    console.error(e);
    const msg = e.message || 'Errore AI';
    if (status) status.innerHTML = '<span style="color:var(--c-rosso,#c0392b)">' + escP(msg) + '</span>';
    toast(msg);
  }
  if (btn) {
    btn.disabled = false;
    btn.textContent = 'Genera tutti i campi';
  }
}

// ASSISTENTE TESTO
let _assistFotoB64 = null;
function assistenteFotoPreview(inp) {
  const file = inp.files[0];
  if (!file) return;
  if (file.size > 20 * 1024 * 1024) {
    toast('Foto troppo grande (max 20MB)');
    inp.value = '';
    return;
  }
  const reader = new FileReader();
  reader.onload = function (e) {
    _assistFotoB64 = e.target.result;
    document.getElementById('assist-foto-img').src = _assistFotoB64;
    document.getElementById('assist-foto-preview').style.display = 'block';
    document.getElementById('assist-foto-name').textContent = file.name + " (resta locale, non inviata all'AI)";
    document.getElementById('assist-foto-remove').style.display = 'inline-block';
  };
  reader.readAsDataURL(file);
}
function assistenteFotoRimuovi() {
  _assistFotoB64 = null;
  document.getElementById('assist-foto-input').value = '';
  document.getElementById('assist-foto-preview').style.display = 'none';
  document.getElementById('assist-foto-name').textContent = 'Nessuna foto';
  document.getElementById('assist-foto-remove').style.display = 'none';
}
async function assistenteGenera() {
  const input = document.getElementById('assist-input').value.trim();
  if (!input) {
    toast("Scrivi il testo: la foto resta locale e non viene inviata all'AI");
    return;
  }
  if (!aiPronta()) {
    toast('Intelligenza artificiale non configurata: Impostazioni > Settori e moduli > Intelligenza artificiale');
    return;
  }
  const tipo = document.getElementById('assist-tipo').value;
  const tono = document.getElementById('assist-tono').value;
  const lunghezza = (document.getElementById('assist-lunghezza') || {}).value || 'auto';
  const lingua = (document.getElementById('assist-lingua') || {}).value || 'it';
  const btn = document.getElementById('btn-assist-gen');
  const status = document.getElementById('assist-status');
  btn.disabled = true;
  btn.textContent = 'Elaborazione...';
  if (status)
    status.textContent =
      "L'AI sta riscrivendo il testo..." + (_assistFotoB64 ? ' (la foto resta locale, non viene inviata)' : '');
  const tipoLabels = {
    mail_formale: 'una mail formale (destinatario: Direzione, HR, CFCG o ente esterno)',
    mail_colleghi: 'una comunicazione interna tra colleghi',
    nota_collaboratore: 'una nota indirizzata a un collaboratore',
    comunicazione_servizio: 'una comunicazione di servizio per il reparto',
    segnalazione: 'una segnalazione o un rapporto interno',
    risposta: 'una risposta formale a una richiesta o reclamo',
    libero: 'un testo professionale (migliora solo la forma)',
    correzione: 'lo stesso identico testo, SOLO corretto',
  };
  const tonoLabels = {
    formale: 'Tono formale e istituzionale, tipico di documenti ufficiali.',
    cordiale: 'Tono cordiale ma professionale, adatto a comunicazioni tra colleghi.',
    diretto: 'Tono diretto e conciso, vai al punto senza giri di parole.',
  };
  const lunghLabels = {
    auto: '',
    breve: '\n- Il testo deve essere BREVE: massimo 3-5 righe, vai dritto al punto.',
    media: '\n- Lunghezza MEDIA: copri tutti i punti ma senza dilungarti.',
    lunga: '\n- Testo DETTAGLIATO: sviluppa ogni punto in modo completo e articolato.',
  };
  const linguaLabels = {
    it: '',
    de: "\n- IMPORTANTE: il testo finale deve essere in TEDESCO (Hochdeutsch formale, standard svizzero: usa 'ss' al posto di 'ß'). Mantieni nomi propri, sigle e importi CHF invariati.",
    fr: '\n- IMPORTANTE: il testo finale deve essere in FRANCESE formale (standard svizzero). Mantieni nomi propri, sigle e importi CHF invariati.',
    en: '\n- IMPORTANTE: il testo finale deve essere in INGLESE professionale. Mantieni nomi propri, sigle e importi CHF invariati.',
  };
  let promptText =
    'Sei un responsabile di settore esperto del ' +
    _idAziendaPrompt() +
    ", casa da gioco svizzera regolata dalla CFCG. Scrivi come una persona REALE che lavora nel casinò ogni giorno, NON come un'intelligenza artificiale.\n\nRiscrivi il seguente testo come " +
    tipoLabels[tipo] +
    '.\n\n' +
    tonoLabels[tono] +
    "\n\nREGOLE:\n- Italiano corretto e professionale, linguaggio naturale e diretto\n- Il testo deve sembrare scritto da un essere umano esperto del settore\n- Mantieni TUTTI i dettagli specifici (nomi, date, orari, importi, circostanze)\n- Usa le abbreviazioni ufficiali del casinò quando pertinente\n- Per le soglie usa SEMPRE \"pari o superiore a\" (MAI \"superiore a\")\n- NON inventare fatti non presenti nel testo originale\n- NON aggiungere saluti/chiusure se non richiesto\n- Rispondi SOLO con il testo riscritto, senza commenti o spiegazioni\n\nABBREVIAZIONI CASINO LUGANO:\nDIR=Direttore, CdA=Consiglio Amministrazione, CdD=Collegio Direzione, MgrTeam=Management Team, CO=Compliance, RLRD=Resp.LRD, RCS=Resp.Concezione Sociale, RSS=Resp.Sicurezza&Sorveglianza, R_FBS=Resp.FoBoSlot, SUP_FBS=Supervisor FoBoSlot, R_LG=Resp.Live Game, SUP_LG=Supervisor Live Game, CAS=Cassiere, REC=Receptionist, SA=Slot Attendant, GUARD=Guardaroba, BOK=Back Office, CT=Counting Team, CR=Croupier, ISP=Ispettore tavolo, SIC=Sicurezza, SURV=Sorveglianza, SECC=Sistema elettronico conteggio/controllo, AAGA=Apparecchi automatici da gioco, IR=Incident Report, SOL=Surveillance Operator Log, TRAKA=sistema gestione chiavi, GD=giornata di gioco, PLG=prodotto lordo giochi, RDI=Rapporto Disciplinare Interno, LRD=Legge riciclaggio denaro, CFCG=Commissione federale case da gioco, QM=Quality Management, VP=Valet Parking, MG=Manutenzione Giochi, FAC=Facility, PUL=Pulizie, F&C=Finanze&Controlling, F&B=Food&Beverage, MKTG=Marketing, VC=gettoni valore, NN=fiches non negoziabili, CLI/CLO=Cashless In/Out, NRT=Note Recycler Terminal, JP=Jackpot, CD=Cassa, CS=Concezione Sociale, RAP=Regolamento aziendale e del personale.\n\nPRINCIPI: Pulizia delle mani (palmi verso CCTV), Principio dei quattro occhi, Percorso più breve, Copertura CCTV (art.33 OCG-DFGP).\nSOGLIE: CHF 3'000 identificazione LRD, CHF 4'000 registrazione, CHF 15'000 notifica SURV, CHF 30'000 chiarimento speciale, CHF 50'000 fax CFCG.\nDISCIPLINARE: allineamento verbale → scritto → RDI 1° → RDI 2° (disdetta). 3° allineamento stesso motivo → RDI" +
    (lunghLabels[lunghezza] || '') +
    (linguaLabels[lingua] || '');
  // Modalità "solo correzione": niente riscrittura, il testo resta com'è
  if (tipo === 'correzione')
    promptText =
      'Sei un correttore di bozze professionale. Correggi SOLO grammatica, ortografia, punteggiatura e refusi del testo seguente. NON riformulare le frasi, NON cambiare stile o tono, NON aggiungere né togliere contenuti. Rispondi SOLO con il testo corretto, senza commenti.' +
      (linguaLabels[lingua] || '');
  // solo testo anonimizzato: nomi in anagrafica -> segnaposto, foto mai inviata
  promptText += _AI_REGOLA_SEGNAPOSTO + '\n\nTesto originale:\n' + _aiAnonimizza(input, []);
  const model = aiModello('testo');
  const messages = [{ role: 'user', content: promptText }];
  try {
    const result = await aiChat({
      model: model,
      messages: messages,
      temperature: 0.3,
      max_tokens: 2000,
    });
    document.getElementById('assist-output').value = _aiRipristina(result).trim();
    document.getElementById('assist-output-wrap').style.display = 'block';
    if (status) status.innerHTML = '<span style="color:var(--c-verde,#2c6e49)">Testo riscritto!</span>';
    toast('Testo riscritto!');
  } catch (e) {
    console.error(e);
    if (status)
      status.innerHTML = '<span style="color:var(--c-rosso,#c0392b)">' + escP(e.message || 'Errore AI') + '</span>';
    toast(e.message || 'Errore AI');
  }
  btn.disabled = false;
  btn.textContent = 'Riscrivi con AI';
}
function assistenteCopia() {
  const t = document.getElementById('assist-output').value;
  if (t) {
    navigator.clipboard
      .writeText(t)
      .then(() => toast('Copiato negli appunti!'))
      .catch(() => {
        const ta = document.createElement('textarea');
        ta.value = t;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        toast('Copiato!');
      });
  }
}
function assistenteReset() {
  document.getElementById('assist-input').value = '';
  document.getElementById('assist-output').value = '';
  document.getElementById('assist-output-wrap').style.display = 'none';
  document.getElementById('assist-status').textContent = '';
  assistenteFotoRimuovi();
  toast('Pulito');
}

// IMPORTA MODULO DA WORD/PDF
async function importaModuloFile(input) {
  if (!(await assicuraLibreria('xlsx'))) return;
  if (!(await assicuraLibreria('mammoth'))) return;
  if (!(await assicuraLibreria('pdf'))) return;
  const file = input.files[0];
  if (!file) return;
  const ext = file.name.split('.').pop().toLowerCase();
  let testo = '';
  toast('Lettura file in corso...');
  try {
    if (ext === 'docx') {
      const buf = await file.arrayBuffer();
      const result = await mammoth.extractRawText({ arrayBuffer: buf });
      testo = result.value;
    } else if (ext === 'doc') {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let raw = '';
      for (let i = 0; i < bytes.length; i++) {
        const c = bytes[i];
        if ((c >= 32 && c < 127) || c === 10 || c === 13) raw += String.fromCharCode(c);
      }
      testo = raw.replace(/[^\x20-\x7E\xC0-\xFF\n]/g, ' ').replace(/\s{3,}/g, ' ');
    } else if (ext === 'pdf') {
      if (typeof pdfjsLib === 'undefined') {
        toast('Libreria PDF non caricata');
        input.value = '';
        return;
      }
      pdfjsLib.GlobalWorkerOptions.workerSrc = 'libs/pdf.worker.min.js';
      const buf = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const tc = await page.getTextContent();
        testo += tc.items.map((it) => it.str).join(' ') + '\n';
      }
    } else {
      toast('Formato non supportato');
      input.value = '';
      return;
    }
  } catch (e) {
    console.error(e);
    toastNonRiuscito('File non letto', e);
    input.value = '';
    return;
  }
  input.value = '';
  // Rileva tipo dal contenuto
  const lower = testo.toLowerCase();
  let tipo = 'allineamento';
  if (lower.includes('apprezzamento')) tipo = 'apprezzamento';
  // \brdi\b: prima bastava "ordine", "giardino" o "Verdi" per farlo diventare un RDI
  else if (lower.includes('rapporto disciplinare') || /\brdi\b/.test(lower)) tipo = 'rdi';
  // Estrai campi
  const parsed = parseModuloTesto(testo, tipo);
  // Apri form pre-compilato
  if (!(await moduloPuoSostituire())) return;
  apriModulo(tipo);
  setTimeout(() => {
    const ce = document.getElementById('mod-collaboratore');
    if (ce && parsed.collaboratore) ce.value = parsed.collaboratore;
    const re = document.getElementById('mod-resp');
    if (re && parsed.resp) re.value = parsed.resp;
    const de = document.getElementById('mod-data');
    if (de && parsed.data) de.value = parsed.data;
    if (tipo === 'allineamento' || tipo === 'rdi') {
      const nc = document.getElementById('mod-non-conf');
      if (nc && parsed.non_conformita) nc.value = parsed.non_conformita;
      const ob = document.getElementById('mod-obiettivo');
      if (ob && parsed.obiettivo) ob.value = parsed.obiettivo;
      const sc = document.getElementById('mod-scadenza');
      if (sc && parsed.scadenza) sc.value = parsed.scadenza;
      if (tipo === 'rdi') {
        const lv = document.getElementById('mod-livello');
        if (lv && parsed.livello) lv.value = parsed.livello;
      }
    } else if (tipo === 'apprezzamento') {
      const ds = document.getElementById('mod-descrizione');
      if (ds && parsed.descrizione) ds.value = parsed.descrizione;
      const os = document.getElementById('mod-osservazioni');
      if (os && parsed.osservazioni) os.value = parsed.osservazioni;
    }
    const mancano = [];
    if (!parsed.collaboratore) mancano.push('collaboratore');
    if (!parsed.data) mancano.push('data');
    mostraAvviso(
      'Ho riempito i campi con il testo del file. Ricontrolla tutti i campi prima di generare il PDF: la lettura di un file non è mai sicura al 100%.' +
        (mancano.length ? '\n\nNon trovati: ' + mancano.join(', ') + '.' : '') +
        (tipo === 'rdi' ? '\n\nControlla anche il livello del rapporto (I o II): dal file non si può leggere.' : ''),
      { titolo: 'Modulo importato' },
    );
  }, 100);
}
// LETTURA DI UN MODULO DA FILE (controllo moduli 11/12/2026): si cercano le ETICHETTE nel
// testo intero, non riga per riga. Dai PDF arriva una riga sola per pagina: prima il campo
// Collaboratore riceveva tutto il documento, "Sig.ra" diventava "ra", la non conformita
// cominciava dal titolo del documento e i testi erano tagliati a 500 caratteri.
function parseModuloTesto(testo, tipo) {
  const r = {};
  const tx = String(testo || '')
    .replace(/ /g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim();
  // piè di pagina dei PDF di piu pagine ("RDI · Nome · data · pagina 1 di 2") e QR: fuori
  const piatto = tx
    .replace(/\n/g, ' ')
    .replace(/[^·\n]{0,40} · [^·]{0,80}?(?: · [^·]{0,20}?)? · pagina \d+ di \d+/gi, ' ')
    .replace(/Scansiona per verificare.*$/i, '')
    .replace(/ {2,}/g, ' ');
  // testi del modello in uso (titoli cambiati dalle schermate) piu quelli di sempre
  let T = {};
  try {
    T = typeof modelloTesti === 'function' ? modelloTesti(tipo) : {};
  } catch (e) {
    T = {};
  }
  const esc = (x) =>
    String(x || '')
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      .replace(/\s+/g, '\\s*');
  const etichetta = (generica, k) => {
    const alt = [generica];
    if (T[k] && !/[{}]/.test(T[k])) alt.unshift(esc(T[k]));
    return new RegExp('(?:' + alt.join('|') + ')\\s*:?\\s*', 'i');
  };
  const E = {
    collab: etichetta('\\bCollaboratore\\b', 'etich_collab'),
    resp: etichetta('\\bResp(?:onsabile)?\\.?\\s*(?:di\\s*)?settore\\b', 'etich_resp'),
    data: etichetta('\\bData\\b', 'etich_data'),
    nonconf: etichetta('\\bnon\\s+conformit[àa]\\s+rilevata(?:\\s*\\(descrizione\\))?', 'sez_nonconf'),
    obiettivo: etichetta('\\bObiettivo\\s+concordato(?:[^.:]{0,120}?non\\s+conformit[àa])?', 'sez_obiettivo'),
    scadenza: etichetta('\\bScadenza\\b(?:\\s*\\([^)]*\\))?', 'scad_titolo'),
    chiusura: /\bChiediamo che\b/i,
    vale: etichetta('\\bIl presente RDI vale\\b', 'vale_titolo'),
    firma: /\bFirma\s+del\b/i,
    distrib: /\bDistribuzione\b/i,
    desc: etichetta('\\bDescrizione\\b', 'sez_descrizione'),
    oss: etichetta('\\bOsservazioni(?:\\s+da\\s+parte\\s+del\\s+Resp\\.?\\s*Settore)?', 'sez_osservazioni'),
  };
  // posizione (inizio e fine) della prima etichetta dopo "da"
  const trova = (re, da) => {
    const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');
    g.lastIndex = da || 0;
    const m = g.exec(piatto);
    return m ? { i: m.index, f: m.index + m[0].length } : null;
  };
  // testo fra un etichetta e la prima delle successive
  const fra = (da, fine) => {
    if (!da) return '';
    const stop = fine
      .map((re) => trova(re, da.f))
      .filter(Boolean)
      .map((x) => x.i);
    const a = stop.length ? Math.min(...stop) : piatto.length;
    return piatto.substring(da.f, a).trim();
  };
  const togliSig = (x) =>
    String(x || '')
      .replace(/^(sig\.ra|sig\.|sig\b|sigra)\s*/i, '')
      .trim();
  const pCollab = trova(E.collab, 0);
  const pResp = pCollab ? trova(E.resp, pCollab.f) : trova(E.resp, 0);
  const pData = trova(E.data, (pResp || pCollab || { f: 0 }).f);
  const c = togliSig(fra(pCollab, [E.resp, E.data, E.nonconf, E.desc]));
  if (c && c.length <= 80) r.collaboratore = c;
  const rs = togliSig(fra(pResp, [E.data, E.nonconf, E.desc]));
  if (rs && rs.length <= 80) r.resp = rs;
  const dm = (pData ? piatto.substring(pData.f, pData.f + 40) : piatto).match(/(\d{1,2}[./-]\d{1,2}[./-]\d{2,4})/);
  if (dm) r.data = dm[1];
  const dopoTab = (pData || pResp || pCollab || { f: 0 }).f;
  if (tipo === 'allineamento' || tipo === 'rdi') {
    const pNc = trova(E.nonconf, dopoTab);
    const pOb = trova(E.obiettivo, pNc ? pNc.f : dopoTab);
    const nc = fra(pNc, [E.obiettivo, E.scadenza, E.chiusura, E.vale, E.firma]);
    if (nc.length > 3) r.non_conformita = nc;
    const ob = fra(pOb, [E.scadenza, E.chiusura, E.vale, E.firma]);
    if (ob.length > 3) r.obiettivo = ob;
    // la spiegazione fra parentesi accanto al titolo non fa parte della scadenza
    let sc = fra(trova(E.scadenza, pOb ? pOb.f : dopoTab), [E.chiusura, E.vale, E.firma, E.distrib])
      .replace(/^\([^)]*\)\s*/, '')
      .trim();
    if (sc && T.scad_vuota && sc.toLowerCase() === String(T.scad_vuota).toLowerCase()) sc = '';
    if (sc) r.scadenza = sc;
    // il livello I o II nel PDF e un pallino: dal testo non si legge (prima "grave" del testo
    // fisso dava sempre II). Si propone I e si chiede di controllare.
    if (tipo === 'rdi') r.livello = 'I';
  } else if (tipo === 'apprezzamento') {
    const pDs = trova(E.desc, dopoTab);
    const pOs = trova(E.oss, pDs ? pDs.f : dopoTab);
    const ds = fra(pDs, [E.oss, E.firma, E.distrib]);
    if (ds.length > 3) r.descrizione = ds;
    const os = fra(pOs, [E.firma, E.distrib]);
    if (os.length > 3) r.osservazioni = os;
  }
  return r;
}

// PROFILO COLLABORATORE
function apriProfilo(nome) {
  // punto di ingresso storico (diario, statistiche, moduli): passa dalla
  // versione protetta, cosi' un errore si vede invece di sembrare un clic perso
  if (typeof apriSchedaCollaboratoreSicuro === 'function') apriSchedaCollaboratoreSicuro(nome);
  else apriSchedaCollaboratore(nome);
}

// FILTER & RENDER
// Dal/Al del Diario sul giorno LOCALE della registrazione (23/10/2026, controllo A23): prima
// new Date('aaaa-mm-gg') era la mezzanotte UTC, e una voce delle 00:30 di quel giorno restava
// fuori con Dal = Al = quel giorno
function _diarioNelPeriodo(data, dal, al) {
  const g = giornoDi(data);
  if (dal && g < dal) return false;
  if (al && g > al) return false;
  return true;
}
function getFiltrati() {
  const p = document.getElementById('filt-persona').value,
    t = document.getElementById('filt-tipo').value,
    dal = document.getElementById('filt-dal').value,
    al = document.getElementById('filt-al').value,
    c = document.getElementById('filt-cerca').value.toLowerCase();
  let list = getDatiReparto().filter((e) => {
    if (p && e.nome !== p) return false;
    if (t && e.tipo !== t) return false;
    if (!_diarioNelPeriodo(e.data, dal, al)) return false;
    if (c && !e.nome.toLowerCase().includes(c) && !e.testo.toLowerCase().includes(c)) return false;
    return true;
  });
  // Pinned first
  list.sort((a, b) => {
    const pa = pinnedIds.has(a.id) ? 0 : 1,
      pb = pinnedIds.has(b.id) ? 0 : 1;
    return pa - pb || new Date(b.data) - new Date(a.data);
  });
  return list;
}
// fondo dell elenco: da che data sono in memoria le registrazioni e come vedere le altre
function _diarioPiedeArchivio() {
  if (typeof diarioFinestraDa === 'undefined' || !diarioFinestraDa) return '';
  return (
    '<div class="diario-archivio">Registrazioni dal ' +
    diarioFinestraDa.split('-').reverse().join('.') +
    ' (più gli ammonimenti e le differenze di cassa di sempre). <button class="btn-act" onclick="diarioMostraArchivio()">Mostra registrazioni più vecchie</button></div>'
  );
}
async function diarioMostraArchivio() {
  try {
    const n = await diarioCaricaTutto();
    render();
    updateStats();
    toast(
      n
        ? n + (n === 1 ? " registrazione dall'archivio" : " registrazioni dall'archivio")
        : 'Nessuna registrazione più vecchia',
    );
  } catch (e) {
    toastErrore('Archivio non caricato: ' + ((e && e.message) || e));
  }
}
function render() {
  // ARCHIVIO A RICHIESTA: filtro "dal" piu vecchio della finestra, una persona
  // scelta (tutta la sua storia) o una parola cercata: si legge dal database
  // quello che manca e si ridisegna una volta
  if (typeof diarioFinestraDa !== 'undefined' && diarioFinestraDa && !window._diarioArchInCorso) {
    const _dal = (document.getElementById('filt-dal') || {}).value || '';
    const _per = (document.getElementById('filt-persona') || {}).value || '';
    const _cerca = ((document.getElementById('filt-cerca') || {}).value || '').trim().toLowerCase();
    window._diarioArchFatto = window._diarioArchFatto || {};
    let lavoro = null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(_dal) && _dal < diarioFinestraDa) lavoro = () => diarioCaricaDal(_dal);
    else if (_per && !window._diarioArchFatto['p|' + _per]) {
      window._diarioArchFatto['p|' + _per] = true;
      lavoro = () => diarioCaricaPersona(_per);
    } else if (_cerca.length >= 3 && !window._diarioArchFatto['c|' + _cerca]) {
      // si cerca nell archivio solo quando si smette di scrivere (300 ms):
      // prima ogni tasto faceva due letture sull intero archivio
      const u = window._diarioCercaUltimo;
      if (!u || u.q !== _cerca) {
        window._diarioCercaUltimo = { q: _cerca, t: Date.now() };
        clearTimeout(window._diarioCercaTimer);
        window._diarioCercaTimer = setTimeout(render, 320);
      } else if (Date.now() - u.t >= 300) {
        window._diarioArchFatto['c|' + _cerca] = true;
        lavoro = () => diarioCercaArchivio(_cerca);
      }
    }
    if (lavoro) {
      window._diarioArchInCorso = true;
      lavoro()
        .then((n) => {
          window._diarioArchInCorso = false;
          // ridisegno sempre: se nel frattempo e cambiato un altro filtro, riparte da qui
          render();
          if (n) updateStats();
        })
        .catch((e) => {
          window._diarioArchInCorso = false;
          toastErrore('Archivio non caricato: ' + ((e && e.message) || e));
        });
    }
  }
  const f = getFiltrati(),
    el = document.getElementById('entries-list');
  if (!f.length) {
    el.innerHTML =
      '<div class="empty-state"><p>Nessuna registrazione</p><small>Modifica i filtri o aggiungi voci</small></div>' +
      _diarioPiedeArchivio();
    return;
  }
  el.innerHTML =
    f
      .map((e) => {
        const d = new Date(e.data),
          bc = 'badge-' + e.tipo.replace(/ /g, '-'),
          te = _jsArg(e.tipo),
          pin = pinnedIds.has(e.id);
        const rep = e.reparto
          ? '<span style="display:inline-block;margin-left:6px;padding:2px 8px;background:var(--muted);color:white;border-radius:2px;font-size:var(--fs-sm,.8125rem);font-weight:600">' +
            escP(e.reparto) +
            '</span>'
          : '';
        const _impS = importoConSegno(e);
        const imp = _impS
          ? '<span style="display:inline-block;margin-left:6px;padding:2px 8px;background:' +
            (_impS.colore || 'var(--accent)') +
            ';color:white;border-radius:2px;font-size:var(--fs-sm,.8125rem);font-weight:700">' +
            _impS.txt +
            ' ' +
            (e.valuta || 'CHF') +
            '</span>'
          : '';
        const metaLines = [];
        if (e.operatore) metaLines.push('Inserita da ' + escP(e.operatore));
        if (e.modificato_da) metaLines.push('Modificata da ' + escP(e.modificato_da));
        const gdDiff = d.getHours() < 6;
        const gdDate = gdDiff ? new Date(d.getTime() - 86400000) : d;
        const gdBadge = gdDiff
          ? '<span style="font-size:var(--fs-sm,.8125rem);padding:2px 7px;border-radius:2px;background:var(--accent2);color:white;font-weight:700">GD ' +
            gdDate.getDate() +
            '.' +
            String(gdDate.getMonth() + 1).padStart(2, '0') +
            '</span>'
          : '';
        return (
          '<div class="entry' +
          (pin ? ' pinned' : '') +
          '" data-id="' +
          escP(String(e.id)) +
          '"><div class="entry-date"><div class="entry-day">' +
          d.getDate() +
          '</div><div class="entry-month">' +
          MESI[d.getMonth()] +
          ' ' +
          d.getFullYear() +
          '</div><div class="entry-time">' +
          d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) +
          '</div></div><div class="entry-body"><div class="entry-top"><span class="entry-name" onclick="apriProfilo(\'' +
          _jsArg(e.nome) +
          '\')">' +
          esc(e.nome) +
          '</span><span class="badge ' +
          bc +
          '">' +
          escP(e.tipo) +
          '</span>' +
          gdBadge +
          rep +
          imp +
          // Malattia e Assenza: i punti della copertura (incentivi) e, sotto il testo, i turni da
          // coprire giorno per giorno (diario.js)
          (typeof _diarioBadgePunti === 'function' ? _diarioBadgePunti(e) : '') +
          '</div><div class="entry-text">' +
          esc(e.testo) +
          '</div>' +
          (typeof _diarioCopTurniSegnaposto === 'function' ? _diarioCopTurniSegnaposto(e) : '') +
          (metaLines.length ? '<div class="entry-meta">' + metaLines.join(' · ') + '</div>' : '') +
          '</div><div class="entry-actions"><button class="btn-act pin" onclick="togglePin(' +
          e.id +
          ')">' +
          (pin ? 'Rimuovi pin' : 'Fissa') +
          '</button><button class="btn-act tipo" onclick="apriModal(' +
          e.id +
          ",'" +
          te +
          '\')">Tipo</button><button class="btn-act edit" onclick="modificaRegistrazione(' +
          e.id +
          ')">Modifica</button>' +
          (typeof _diarioConPunti === 'function' && _diarioConPunti(e)
            ? '<button class="btn-act" onclick="apriPopupCopertura(\'' +
              _jsArg(e.nome) +
              "','" +
              _dataRifCopertura(e) +
              '\')" title="Segna chi ha coperto o rifiutato (punti degli incentivi). I turni si coprono con «Copri i turni»">Punti</button>'
            : '') +
          (typeof isVis !== 'function' || isVis('promemoria')
            ? '<button class="btn-act" onclick="promemoriaDaRegistrazione(' +
              e.id +
              ')" title="Crea un promemoria di verifica già compilato">Promemoria</button>'
            : '') +
          '<button class="btn-act del" onclick="elimina(' +
          e.id +
          ')">Elimina</button></div></div>'
        );
      })
      .join('') + _diarioPiedeArchivio();
  if (typeof _diarioCopTurniRiempi === 'function') _diarioCopTurniRiempi();
  _saveFiltri();
}
function getNomiLista() {
  // Solo collaboratori del reparto corrente (Tavoli non vede i nomi Slots e viceversa)
  return [
    ...new Set(
      [...getCollaboratoriReparto().map((c) => c.nome.trim()), ...getDatiReparto().map((e) => (e.nome || '').trim())]
        .filter(Boolean)
        .map((n) => n.replace(/\s+/g, ' ')),
    ),
  ].sort();
}
function aggiornaNomi() {
  const nomi = getNomiLista();
  const sel = document.getElementById('filt-persona'),
    cur = sel.value;
  sel.innerHTML =
    '<option value="">Tutte</option>' +
    nomi.map((n) => '<option' + (n === cur ? ' selected' : '') + '>' + escP(n) + '</option>').join('');
}
function acFiltra(inputId, dropId) {
  const inp = document.getElementById(inputId),
    drop = document.getElementById(dropId);
  if (!inp || !drop) return;
  const v = inp.value.toLowerCase(),
    nomi = getNomiLista();
  const filtrati = v ? nomi.filter((n) => n.toLowerCase().includes(v)) : nomi;
  if (!filtrati.length) {
    drop.classList.remove('show');
    return;
  }
  drop.innerHTML = filtrati
    .slice(0, 15)
    .map(
      (n) =>
        '<div onmousedown="acScegli(\'' + inputId + "','" + dropId + "','" + _jsArg(n) + '\')">' + escP(n) + '</div>',
    )
    .join('');
  drop.classList.add('show');
}
function acScegli(inputId, dropId, nome) {
  const inp = document.getElementById(inputId),
    drop = document.getElementById(dropId);
  if (inp) inp.value = nome;
  if (drop) drop.classList.remove('show');
}
function acFiltraModuli(inputId, dropId) {
  const inp = document.getElementById(inputId),
    drop = document.getElementById(dropId);
  if (!inp || !drop) return;
  const v = inp.value.toLowerCase();
  const nomiSet = new Set();
  getModuliReparto().forEach((m) => {
    if (m.collaboratore) nomiSet.add(m.collaboratore);
  });
  const nomi = Array.from(nomiSet).sort();
  const filtrati = v ? nomi.filter((n) => n.toLowerCase().includes(v)) : nomi;
  if (!filtrati.length) {
    drop.classList.remove('show');
    return;
  }
  drop.innerHTML = filtrati
    .slice(0, 15)
    .map(
      (n) =>
        '<div onmousedown="acScegliModuli(\'' +
        inputId +
        "','" +
        dropId +
        "','" +
        _jsArg(n) +
        '\')">' +
        escP(n) +
        '</div>',
    )
    .join('');
  drop.classList.add('show');
}
function acScegliModuli(inputId, dropId, nome) {
  const inp = document.getElementById(inputId),
    drop = document.getElementById(dropId);
  if (inp) inp.value = nome;
  if (drop) drop.classList.remove('show');
  aggiornaModuliLista();
}
document.addEventListener('click', function (e) {
  document.querySelectorAll('.ac-drop.show').forEach((d) => {
    if (!d.parentElement.contains(e.target)) d.classList.remove('show');
  });
});
function _saveFiltri() {
  try {
    localStorage.setItem(
      'diario_filtri',
      JSON.stringify({
        persona: (document.getElementById('filt-persona') || {}).value || '',
        tipo: (document.getElementById('filt-tipo') || {}).value || '',
        cerca: (document.getElementById('filt-cerca') || {}).value || '',
        dal: (document.getElementById('filt-dal') || {}).value || '',
        al: (document.getElementById('filt-al') || {}).value || '',
      }),
    );
  } catch (e) {}
}
function _restoreFiltri() {
  try {
    const f = JSON.parse(localStorage.getItem('diario_filtri') || '{}');
    if (f.persona) {
      const s = document.getElementById('filt-persona');
      if (s) s.value = f.persona;
    }
    if (f.tipo) {
      const s = document.getElementById('filt-tipo');
      if (s) s.value = f.tipo;
    }
    if (f.cerca) {
      const s = document.getElementById('filt-cerca');
      if (s) s.value = f.cerca;
    }
    if (f.dal) {
      const s = document.getElementById('filt-dal');
      if (s) {
        s.value = f.dal;
        if (s._flatpickr) s._flatpickr.setDate(f.dal);
      }
    }
    if (f.al) {
      const s = document.getElementById('filt-al');
      if (s) {
        s.value = f.al;
        if (s._flatpickr) s._flatpickr.setDate(f.al);
      }
    }
  } catch (e) {}
}
function resetFiltri() {
  ['filt-persona', 'filt-tipo'].forEach((id) => (document.getElementById(id).value = ''));
  ['filt-cerca'].forEach((id) => (document.getElementById(id).value = ''));
  const fd = document.getElementById('filt-dal'),
    fa = document.getElementById('filt-al');
  if (fd._flatpickr) fd._flatpickr.clear();
  else fd.value = '';
  if (fa._flatpickr) fa._flatpickr.clear();
  else fa.value = '';
  _saveFiltri();
  render();
}
function updateStats() {
  // intero archivio del settore: le righe in memoria (aggiornate al momento)
  // piu nome e tipo di quelle piu vecchie della finestra, contate una volta sola.
  // Una riga vecchia eliminata in questa sessione resta in memoria come eliminata.
  const rd = getDatiReparto();
  const visti = new Set(rd.map((e) => e.id));
  const tolti = new Set((typeof cestinoCache !== 'undefined' ? cestinoCache : []).map((e) => e.id));
  (window._diarioArchivioLeggero || []).forEach((r) => {
    if ((r.reparto_dip || 'slots') !== currentReparto || visti.has(r.id) || tolti.has(r.id)) return;
    visti.add(r.id);
    rd.push(r);
  });
  document.getElementById('stats-bar').innerHTML =
    '<div class="stat"><div class="stat-num">' +
    rd.length +
    '</div><div class="stat-label">Totale</div></div><div class="stat"><div class="stat-num blue">' +
    new Set(rd.map((e) => e.nome)).size +
    '</div><div class="stat-label">Collaboratori</div></div><div class="stat"><div class="stat-num red">' +
    rd.filter((e) => e.tipo === nomeCorrente('Errore')).length +
    '</div><div class="stat-label">' +
    nomeCorrente('Errore') +
    '</div></div><div class="stat"><div class="stat-num teal">' +
    rd.filter((e) => e.tipo === nomeCorrente('Malattia')).length +
    '</div><div class="stat-label">' +
    nomeCorrente('Malattia') +
    '</div></div>';
}

// Funzione e percentuale d'impiego (per il Piano di lavoro e il saldo ore)
async function cambiaFunzioneCollaboratore(id, funzione, opz) {
  if (
    !isAdmin() &&
    !(typeof puoModificare === 'function' && puoModificare('gestione_impiego')) &&
    !puoModificareStoricoHr()
  ) {
    return _collabEsito(opz, 'permesso', 'Non hai il permesso');
  }
  try {
    await secPatch('collaboratori', 'id=eq.' + id, { funzione: funzione || null });
    const c = collaboratoriCache.find((x) => x.id === id);
    if (c) c.funzione = funzione || null;
    logAzione('Funzione collaboratore', (c ? c.nome : id) + ' -> ' + (funzione || 'nessuna'));
    if (!(opz && opz.scheda)) toast('Funzione aggiornata');
    return true;
  } catch (e) {
    return _collabEsito(opz, e, 'Funzione NON salvata');
  }
}
async function cambiaLingueCollaboratore(id, lingue, opz) {
  if (
    !isAdmin() &&
    !(typeof puoModificare === 'function' && puoModificare('gestione_impiego')) &&
    !puoModificareStoricoHr()
  ) {
    return _collabEsito(opz, 'permesso', 'Non hai il permesso');
  }
  try {
    // normalizza: bandierine emoji -> lettere, tutto in sigle maiuscole
    let v = String(lingue || '')
      .replace(/[\u{1F1E6}-\u{1F1FF}]/gu, (ch) => String.fromCharCode(ch.codePointAt(0) - 0x1f1e6 + 65))
      .toUpperCase()
      .replace(/[^A-Z]+/g, ' ')
      .trim();
    await secPatch('collaboratori', 'id=eq.' + id, { lingue: v || null });
    const c = collaboratoriCache.find((x) => x.id === id);
    if (c) c.lingue = v;
    logAzione('Lingue collaboratore', (c ? c.nome : id) + ' -> ' + v);
    if (!(opz && opz.scheda)) toast('Lingue aggiornate');
    return true;
  } catch (e) {
    return _collabEsito(opz, e, 'Lingue NON salvate');
  }
}
async function cambiaPercentualeCollaboratore(id, perc, opz) {
  if (
    !isAdmin() &&
    !(typeof puoModificare === 'function' && puoModificare('gestione_impiego')) &&
    !puoModificareStoricoHr()
  ) {
    return _collabEsito(opz, 'permesso', 'Non hai il permesso');
  }
  try {
    const p = parseFloat(perc) || 1;
    const c = collaboratoriCache.find((x) => x.id === id);
    const prima = c ? parseFloat(c.percentuale) || 1 : null;
    // stessa percentuale: niente da scrivere e niente evento nello Storico HR
    if (prima !== null && Math.abs(prima - p) < 1e-9) return true;
    await secPatch('collaboratori', 'id=eq.' + id, { percentuale: p });
    if (c) c.percentuale = p;
    const pct = (v) => String(Math.round(v * 1000) / 10).replace('.', ',') + '%';
    if (typeof _insertHrEvento === 'function' && c)
      _insertHrEvento(
        c.nome,
        'nota',
        'Percentuale impiego: ' + pct(p) + (prima !== null ? ' (era ' + pct(prima) + ')' : ''),
      );
    logAzione('Percentuale collaboratore', (c ? c.nome : id) + ' -> ' + pct(p));
    if (!(opz && opz.scheda)) toast('Percentuale aggiornata');
    return true;
  } catch (e) {
    return _collabEsito(opz, e, 'Percentuale NON salvata');
  }
}

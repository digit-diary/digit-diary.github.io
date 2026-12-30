/**
 * Diario Collaboratori · Casino Lugano SA
 * © 2026 Suisse Prestige Sagl, Via Rinaldo Simen 18, 6900 Lugano, Svizzera. Tutti i diritti riservati.
 * Uso consentito solo con licenza (vedi il file LICENZA).
 * File: app.js
 * App: routing, init, renderPostLogin, tipi
 */

// SCHEDA PROFILO (#profilo-modal: collaboratore con Panoramica/Diario/HR, cliente Maison):
// si chiude con Esc e cambiando pagina. Prima restava aperta sopra le altre pagine.
function chiudiSchedaProfilo() {
  const pm = document.getElementById('profilo-modal');
  if (!pm || pm.classList.contains('hidden')) return false;
  pm.classList.add('hidden');
  if (typeof _destroySchedaCharts === 'function') _destroySchedaCharts();
  return true;
}
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.defaultPrevented) return;
  const pm = document.getElementById('profilo-modal');
  if (!pm || pm.classList.contains('hidden')) return;
  // sopra la scheda c e un altra finestra (domanda, anteprima, modifica): Esc chiude quella
  const pwd = document.getElementById('pwd-modal');
  if (pwd && !pwd.classList.contains('hidden')) return;
  if (
    document.querySelector(
      '.finestra-velo:not([hidden]), .fz-velo, #modal-overlay:not(.hidden), #note-modal:not(.hidden), #operatore-modal:not(.hidden)',
    )
  )
    return;
  e.preventDefault();
  chiudiSchedaProfilo();
});

function switchPage(name) {
  flushRapportoSave();
  if (typeof _pianoFlushSalva === 'function') _pianoFlushSalva();
  // Controllo visibilità: blocca accesso a pagine nascoste (dashboard/diario/impostazioni sempre accessibili)
  const _pagesAlwaysVisible = ['dashboard', 'diario', 'impostazioni', 'guida', 'procedure'];
  const _visKey = name.replace(/-/g, '_');
  if (!_pagesAlwaysVisible.includes(name) && typeof isVis === 'function' && !isVis(_visKey)) {
    name = 'dashboard';
  }
  const _primaPg = document.querySelector('.page.active');
  const _cambia = !_primaPg || _primaPg.id !== 'page-' + name;
  // dalla freccia Indietro la posizione e gia stata annotata (con la scheda di partenza)
  if (_cambia && typeof navLasciaPagina === 'function' && !_navDaStoria) navLasciaPagina();
  // la scheda del collaboratore (o di un cliente Maison) non resta aperta sopra la pagina nuova
  chiudiSchedaProfilo();
  var _epf = document.getElementById('early-page-fix');
  if (_epf) _epf.remove();
  document.querySelectorAll('.page').forEach((p) => p.classList.remove('active'));
  document.querySelectorAll('.nav-tab').forEach((t) => t.classList.remove('active'));
  const pg = document.getElementById('page-' + name);
  if (pg) pg.classList.add('active');
  const tb = document.querySelector('.nav-tab[data-page="' + name + '"]');
  if (tb) tb.classList.add('active');
  localStorage.setItem('pagina_corrente', name);
  if (_cambia && typeof navArrivoPagina === 'function') navArrivoPagina();
  // freccia Indietro: la pagina entra nella cronologia (il Piano la registra con la sua scheda)
  if (name !== 'piano' && typeof navRegistra === 'function') navRegistra();
  if (typeof aggiornaMenuMobile === 'function') aggiornaMenuMobile();
  if (name === 'diario') {
    aggiornaNomi();
    _restoreFiltri();
    render();
    updateStats();
  }
  if (name === 'statistiche') {
    initStatsFlatpickr();
    renderStatistiche();
    if (typeof renderDashSettimanaOnly === 'function') renderDashSettimanaOnly();
    // le statistiche contano su tutto l archivio: si completa e si ridisegna
    if (typeof diarioFinestraDa !== 'undefined' && diarioFinestraDa)
      diarioCaricaTutto()
        .then((n) => n && renderStatistiche())
        .catch((e) => toastErrore('Archivio del Diario non caricato: ' + ((e && e.message) || e)));
    const rdWrap = document.getElementById('report-direzione-wrap');
    if (rdWrap) {
      rdWrap.style.display = isAdmin() ? 'flex' : 'none';
      const sel = document.getElementById('rd-mese');
      if (sel && !sel.options.length) {
        const MESI_L = ['Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic'];
        let h = '';
        for (let i = 0; i < 12; i++) {
          const d = new Date();
          d.setDate(1);
          d.setMonth(d.getMonth() - i);
          const val = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
          h += '<option value="' + val + '">' + MESI_L[d.getMonth()] + ' ' + d.getFullYear() + '</option>';
        }
        sel.innerHTML = h;
        if (sel.options.length > 1) sel.selectedIndex = 1; // default: mese scorso
        const selA = document.getElementById('rd-mese-a');
        if (selA) selA.innerHTML = h; // default: mese corrente (indice 0)
        const selAnno = document.getElementById('rd-anno');
        if (selAnno) {
          let ha = '';
          for (let a = new Date().getFullYear(); a >= 2026; a--) ha += '<option value="' + a + '">' + a + '</option>';
          selAnno.innerHTML = ha;
        }
      }
    }
  }
  if (name === 'rapporto') {
    if (!rapportoGiornoAperto) {
      const gc = getGiornataCasino();
      const d = new Date(gc + 'T12:00:00');
      rapportoMese = d.getMonth();
      rapportoAnno = d.getFullYear();
      rapportoGiornoAperto = gc;
    }
    renderRapporto();
  }
  if (name === 'note-collega') {
    initNoteFlatpickr();
    renderNoteCollega();
  }
  if (name === 'impostazioni') {
    renderTipiUI();
    renderOperatoriUI();
    renderCampiRapportoUI();
    const sb = document.getElementById('sicurezza-btns');
    if (sb) {
      sb.innerHTML = isAdmin()
        ? '<button class="btn-settings" onclick="cambiaPassword()">Cambia password principale</button>'
        : '<button class="btn-settings" onclick="cambiaPasswordOperatore()">Cambia la mia password</button>';
    }
    renderCollaboratoriUI();
    renderBiometricSettings();
    const idSec = document.getElementById('identita-section');
    if (idSec) {
      idSec.style.display = isAdmin() ? '' : 'none';
      if (isAdmin() && typeof renderIdentitaUI === 'function') renderIdentitaUI();
    }
    if (typeof renderModelliUI === 'function') renderModelliUI();
    if (typeof renderModuliRegoleUI === 'function') renderModuliRegoleUI();
    const ai = document.getElementById('ai-section');
    if (ai) ai.style.display = isAdmin() ? '' : 'none';
    const dbSec = document.getElementById('db-stats-section');
    if (dbSec) dbSec.style.display = isAdmin() ? '' : 'none';
    const mpSec = document.getElementById('maison-privacy-section');
    if (mpSec) {
      mpSec.style.display = isAdmin() ? '' : 'none';
      const sel = document.getElementById('maison-autodelete-sel');
      if (sel) sel.value = String(maisonAutoDeleteGiorni || 0);
      const ct = document.getElementById('maison-conserva-totali');
      if (ct) ct.checked = maisonConservaTotali !== false;
    }
    const saSec = document.getElementById('soglie-alert-section');
    if (saSec) {
      saSec.style.display = isAdmin() ? '' : 'none';
      if (isAdmin() && typeof getSoglieAlert === 'function') {
        const sa = getSoglieAlert();
        const iA = document.getElementById('soglia-allin-input');
        const iR = document.getElementById('soglia-rdi-input');
        if (iA) iA.value = sa.allineamento;
        if (iR) iR.value = sa.rdi;
      }
      if (isAdmin() && typeof getSoglieDisciplinari === 'function') {
        const sd = getSoglieDisciplinari();
        const iAm = document.getElementById('soglia-amm-input');
        const iRe = document.getElementById('soglia-recidiva-input');
        const iAc = document.getElementById('soglia-accumulo-input');
        if (iAm) iAm.value = sd.amm;
        if (iRe) iRe.value = sd.recidiva;
        if (iAc) iAc.value = sd.accumulo;
      }
    }
    const bvSec = document.getElementById('buoni-valori-section');
    if (bvSec) {
      bvSec.style.display = isAdmin() ? '' : 'none';
      if (isAdmin() && typeof renderBuoniTipiUI === 'function') renderBuoniTipiUI();
    }
    const gbSec = document.getElementById('giubileo-section');
    if (gbSec) {
      gbSec.style.display = isAdmin() ? '' : 'none';
      if (isAdmin() && typeof renderGiubileoUI === 'function') renderGiubileoUI();
      const gbPre = document.getElementById('giubileo-preavviso-sel');
      if (gbPre) gbPre.value = String(typeof giubileoPreavviso !== 'undefined' ? giubileoPreavviso : 60);
    }
    const bkSec = document.getElementById('backup-section');
    if (bkSec) bkSec.style.display = isAdmin() ? '' : 'none';
    const consSec = document.getElementById('conservazione-section');
    if (consSec) {
      consSec.style.display = isAdmin() ? '' : 'none';
      if (isAdmin() && typeof renderConservazioneUI === 'function') renderConservazioneUI();
    }
    // CESTINO anche per gli operatori (decisione del titolare: chi cestina deve poter
    // ripristinare). Vedono le voci del loro settore; "Elimina definitivamente" e "Svuota"
    // restano all amministratore (lo impone anche il database).
    const cestSec = document.getElementById('cestino-section');
    if (cestSec) cestSec.style.display = '';
    if (typeof cestinoPreparaFiltri === 'function') cestinoPreparaFiltri();
    const setSec = document.getElementById('settori-section');
    if (setSec) {
      setSec.style.display = isAdmin() ? '' : 'none';
      if (isAdmin() && typeof renderSettoriUI === 'function') renderSettoriUI();
    }
    const mrSec = document.getElementById('moduli-resp-section');
    if (mrSec) {
      mrSec.style.display = isAdmin() ? '' : 'none';
      if (isAdmin() && typeof renderModuliRespUI === 'function') renderModuliRespUI();
    }
    const nuovoOpRep = document.getElementById('new-operatore-rep');
    // nessun settore scelto in partenza: si indica per forza (prima era "Tutti i settori", C25)
    if (nuovoOpRep && typeof opzioniRepartoHtml === 'function')
      nuovoOpRep.innerHTML =
        '<option value="">Scegli il settore</option>' + opzioniRepartoHtml(nuovoOpRep.value || '', true);
    const visSec = document.getElementById('visibilita-section');
    if (visSec) {
      visSec.style.display = isAdmin() ? '' : 'none';
      if (isAdmin()) renderVisibilitaUI();
    }
    // indice in cima alla pagina, dopo che le sezioni sanno se sono visibili
    if (typeof _settingsAggiornaIndice === 'function') setTimeout(_settingsAggiornaIndice, 0);
    if (isAdmin() && typeof renderAiFornitoriUI === 'function') renderAiFornitoriUI();
    if (typeof initSezioniRichiudibili === 'function') initSezioniRichiudibili('page-impostazioni');
  }
  if (name === 'moduli') {
    if (!document.getElementById('mod-list-results')) _modFiltInit = false;
    renderModuliList();
    if (typeof modelliPulsanteModuli === 'function') modelliPulsanteModuli();
    if (typeof modelliCarica === 'function') modelliCarica().catch(() => {});
  }
  if (name === 'formazione') {
    renderFormazione();
    // proposte di punti aggiornate (anche quelle arrivate da un altro PC)
    if (typeof puntiProposteCarica === 'function')
      puntiProposteCarica()
        .then(() => typeof _ppRidisegna === 'function' && _ppRidisegna())
        .catch(() => {});
  }
  if (name === 'piano' && typeof renderPiano === 'function') renderPiano();
  if (name === 'procedure' && typeof renderProcedure === 'function') renderProcedure();
  if (name === 'guida' && typeof renderGuida === 'function') renderGuida();
  if (name === 'registro') renderRegistro();
  if (name === 'maison') {
    if (typeof _maisonAutoCleanup === 'function') _maisonAutoCleanup().catch(() => {});
    maisonScheda(localStorage.getItem('maison_scheda') || 'costi', true);
    renderMaisonDashboard();
    renderMaisonBudgetUI();
    renderMaisonBudgetAlerts();
    initMaisonFlatpickr();
    renderSpeseExtra();
    initSpeseExtraFP();
    renderRegali();
    // blocco Budget richiudibile (si apre raramente)
    if (typeof initSezioniRichiudibili === 'function') initSezioniRichiudibili('page-maison');
  }
  if (name === 'promemoria') {
    renderPromemoria();
    initPromemoriaUI();
    // subito l elenco che c e, poi quello aggiornato dal database
    if (typeof aggiornaPromemoriaDalServer === 'function') aggiornaPromemoriaDalServer();
  }
  if (name === 'dashboard') renderDashboard();
  if (name === 'consegna') {
    initConsFlatpickr();
    renderConsegne();
    initConsegnaUI();
  }
  if (name === 'inventario') {
    renderInventario();
    initInventarioFP();
  }
  // dati rimasti vecchi mentre si guardava un altra finestra (api.js)
  if (typeof datiRileggiSeServe === 'function') datiRileggiSeServe();
}

// TIPI
// Tornano false se il salvataggio e' rifiutato (errore gia' mostrato)
async function saveTipiP() {
  return salvaImp('tipi_personalizzati', JSON.stringify(tipiPersonalizzati));
}
async function saveColoriOverride() {
  return salvaImp('colori_override', JSON.stringify(coloriOverride));
}
async function saveOperatori() {
  return salvaImp('operatori_lista', JSON.stringify(operatoriSalvati));
}
async function cambiaColoreTipo(nome, colore) {
  coloriOverride[nome] = colore;
  const tp = tipiPersonalizzati.find((t) => t.nome === nome);
  if (tp) tp.colore = colore;
  if (!(await saveColoriOverride())) return;
  if (tp && !(await saveTipiP())) return;
  renderTipiUI();
}
async function aggiungiTipoPersonalizzato() {
  const n = document.getElementById('new-tipo-nome').value.trim(),
    c = document.getElementById('new-tipo-colore').value;
  if (!n) {
    toast('Inserisci un nome');
    return;
  }
  if (getTuttiTipi().find((t) => t.nome.toLowerCase() === n.toLowerCase())) {
    toast('Già esistente');
    return;
  }
  tipiPersonalizzati.push({ nome: n, colore: c });
  if (!(await saveTipiP())) return;
  logAzione('Tipo aggiunto', n);
  document.getElementById('new-tipo-nome').value = '';
  renderTipiUI();
  toast('Tipo aggiunto');
}
async function rimuoviTipo(n) {
  if (!(await chiediConferma('Rimuovere "' + n + '"?'))) return;
  tipiPersonalizzati = tipiPersonalizzati.filter((t) => t.nome !== n);
  delete coloriOverride[n];
  if (!(await saveTipiP())) return;
  if (!(await saveColoriOverride())) return;
  renderTipiUI();
  toast('Rimosso');
}
async function nascondiTipoDefault(n) {
  if (!(await chiediConferma('Nascondere il tipo "' + n + '"? Le registrazioni esistenti non verranno eliminate.')))
    return;
  tipiNascosti.push(n);
  if (!(await salvaImp('tipi_nascosti', JSON.stringify(tipiNascosti)))) return;
  renderTipiUI();
  toast('Tipo "' + n + '" nascosto');
}
async function ripristinaTipoDefault(n) {
  tipiNascosti = tipiNascosti.filter((t) => t !== n);
  if (!(await salvaImp('tipi_nascosti', JSON.stringify(tipiNascosti)))) return;
  renderTipiUI();
  toast('Tipo "' + n + '" ripristinato');
}
function _renderPostLogin() {
  try {
    renderTipiUI();
    aggiornaNomi();
    render();
    updateStats();
    renderCassaAlerts();
    renderRischioAlerts();
    renderAmmonimentiAlerts();
    aggiornaNoteBadge();
    aggiornaPromemoriaBadge();
    aggiornaConsegnaBadge();
    renderDashboard();
    checkCompleanniBanner();
    _avviaAutoDisconnessione();
  } catch (e) {
    console.error('Render error:', e);
  }
  // Auto-disconnessione dopo 8 ore di sessione aperta (anche con app in primo piano)
  function _avviaAutoDisconnessione() {
    if (window._autoDisconnTimer) clearInterval(window._autoDisconnTimer);
    window._autoDisconnTimer = setInterval(function () {
      var ts = parseInt(localStorage.getItem('diario_auth_ts') || '0');
      if (!ts) return;
      var ore = (Date.now() - ts) / 3600000;
      if (ore >= 8) {
        clearInterval(window._autoDisconnTimer);
        toast('Sessione scaduta dopo 8 ore. Disconnessione automatica.');
        setTimeout(function () {
          esci();
        }, 2000);
      } else if (ore >= 7.5) {
        // Warning 30 minuti prima della scadenza (mostrato una sola volta)
        if (!window._disconnWarningShown) {
          window._disconnWarningShown = true;
          toast("La sessione scadra' tra 30 minuti. Salva il tuo lavoro.");
        }
      }
    }, 60000); // check ogni 60 secondi
  }
  // Fallback: se dopo 600ms i tipi non ci sono, ri-renderizza
  setTimeout(() => {
    const ft = document.getElementById('form-tipo-tags');
    if (ft && !ft.children.length) {
      console.warn('Fallback render tipi+alerts');
      try {
        renderTipiUI();
        render();
        updateStats();
        renderCassaAlerts();
        renderRischioAlerts();
        renderAmmonimentiAlerts();
      } catch (e2) {
        console.error('Fallback error:', e2);
      }
    }
  }, 600);
}
function renderTipiUI() {
  const tutti = getTuttiTipi();
  document.getElementById('form-tipo-tags').innerHTML = tutti
    .map(
      (t) =>
        '<button class="tipo-tag' +
        (tipoSelezionato === t.nome ? ' active' : '') +
        '" data-tipo="' +
        escP(t.nome) +
        '" style="' +
        (tipoSelezionato === t.nome ? 'background:' + t.colore + ';border-color:' + t.colore : '') +
        '">' +
        esc(t.nome) +
        '</button>',
    )
    .join('');
  document
    .getElementById('form-tipo-tags')
    .querySelectorAll('.tipo-tag')
    .forEach((b) => {
      b.onclick = () => {
        tipoSelezionato = b.dataset.tipo;
        renderTipiUI();
      };
    });
  const errRow = document.getElementById('errore-extra-row');
  if (errRow) errRow.style.display = tipoSelezionato === nomeCorrente('Errore') ? 'block' : 'none';
  const malRow = document.getElementById('malattia-extra-row');
  if (malRow) {
    // Dal / Al anche per l Assenza (attesa certificato): stesso periodo, nel Piano ASS sui turni
    const conPeriodo = tipoSelezionato === nomeCorrente('Malattia') || tipoSelezionato === nomeCorrente('Assenza');
    malRow.style.display = conPeriodo ? 'block' : 'none';
    let nota = document.getElementById('malattia-extra-nota');
    if (!nota) {
      nota = document.createElement('div');
      nota.id = 'malattia-extra-nota';
      nota.style.cssText = 'font-size:var(--fs-sm,.8125rem);color:var(--muted);margin-top:6px';
      malRow.appendChild(nota);
    }
    nota.textContent =
      tipoSelezionato === nomeCorrente('Assenza')
        ? 'Assenza in attesa di certificato: nel Piano ASS solo nei giorni con un turno (0 ore, il turno resta da coprire). Quando arriva il certificato, chi ha lo Storico HR usa «Certificato ricevuto».'
        : tipoSelezionato === nomeCorrente('Malattia')
          ? 'Malattia con il certificato già presente. Se il certificato non c’è ancora, scegli «Assenza».'
          : '';
    _initMalFlatpickr();
  }
  const ndRow = document.getElementById('nd-extra-row');
  if (ndRow) {
    const showNd = tipoSelezionato === nomeCorrente('Non Disponibilità');
    ndRow.style.display = showNd ? 'block' : 'none';
    if (showNd) _initNdCal();
  }
  const fs = document.getElementById('filt-tipo');
  if (fs) {
    const cv = fs.value;
    fs.innerHTML =
      '<option value="">Tutti</option>' +
      tutti.map((t) => '<option' + (t.nome === cv ? ' selected' : '') + '>' + esc(t.nome) + '</option>').join('');
  }
  document.getElementById('modal-tipo-tags').innerHTML = tutti
    .map(
      (t) =>
        '<button class="modal-tipo-tag' +
        (modalTipoSel === t.nome ? ' selected' : '') +
        '" data-tipo="' +
        escP(t.nome) +
        '" style="' +
        (modalTipoSel === t.nome ? 'background:' + t.colore + ';border-color:' + t.colore : '') +
        '">' +
        esc(t.nome) +
        '</button>',
    )
    .join('');
  document
    .getElementById('modal-tipo-tags')
    .querySelectorAll('.modal-tipo-tag')
    .forEach((b) => {
      b.onclick = () => {
        modalTipoSel = b.dataset.tipo;
        renderTipiUI();
      };
    });
  const tl = document.getElementById('tipo-list');
  if (tl) {
    const adm = isAdmin();
    let tlHtml = tutti
      .map((t, idx) => {
        const d = t._orig ? TIPI_DEFAULT.find((x) => x.nome === t._orig) : null;
        const ne = _jsArg(t.nome);
        const origNe = t._orig ? _jsArg(t._orig) : ne;
        return (
          '<div class="tipo-item">' +
          (adm
            ? '<input type="color" class="tipo-color-picker" value="' +
              t.colore +
              '" onchange="cambiaColoreTipo(\'' +
              origNe +
              '\',this.value)">'
            : '<div class="tipo-color" style="background:' + t.colore + '"></div>') +
          '<div class="tipo-item-name">' +
          esc(t.nome) +
          (d ? ' <span class="tipo-item-default">(predefinito)</span>' : '') +
          '</div>' +
          (adm
            ? '<div style="display:flex;gap:3px;margin-left:auto"><button class="btn-ord" onclick="spostaTipo(\'' +
              ne +
              '\',-1)"' +
              (idx === 0 ? ' disabled' : '') +
              '>&#9650;</button><button class="btn-ord" onclick="spostaTipo(\'' +
              ne +
              '\',1)"' +
              (idx === tutti.length - 1 ? ' disabled' : '') +
              '>&#9660;</button></div><button class="btn-del-tipo" style="margin-left:6px" onclick="rinominaTipo(\'' +
              ne +
              '\')">Rinomina</button><button class="btn-del-tipo pericolo" style="margin-left:4px" onclick="' +
              (d ? "nascondiTipoDefault('" + origNe + "')" : "rimuoviTipo('" + ne + "')") +
              '">' +
              (d ? 'Nascondi' : 'Rimuovi') +
              '</button>'
            : '') +
          '</div>'
        );
      })
      .join('');
    if (adm && tipiNascosti.length) {
      tlHtml +=
        '<div style="margin-top:12px;padding:10px;background:var(--paper2);border-radius:3px"><small style="color:var(--muted);display:block;margin-bottom:6px">Tipi nascosti:</small>' +
        tipiNascosti
          .map(
            (n) =>
              '<button style="margin:2px 4px;padding:3px 10px;font-size:var(--fs-sm,.8125rem);cursor:pointer;border:1px dashed var(--accent2);color:var(--accent2);background:none;border-radius:2px;font-family:Source Sans 3,sans-serif" onclick="ripristinaTipoDefault(\'' +
              _jsArg(n) +
              '\')">+ ' +
              escP(n) +
              '</button>',
          )
          .join('') +
        '</div>';
    }
    tl.innerHTML = tlHtml;
    const addTipo = tl.parentElement.querySelector('.add-tipo-row');
    if (addTipo) addTipo.style.display = adm ? '' : 'none';
  }
  let s = document.getElementById('dyn-styles');
  if (!s) {
    s = document.createElement('style');
    s.id = 'dyn-styles';
    document.head.appendChild(s);
  }
  // Selettore e colore vanno protetti: un nome con "}" o un colore non valido
  // rompevano l'intero foglio di stile dinamico (tutti i badge senza colore).
  // CSS.escape tiene la classe identica a quella applicata in moduli.js
  // ('badge-' + nome con trattini), anche con accenti o maiuscole
  s.textContent = tutti
    .map(
      (t) =>
        '.' +
        CSS.escape('badge-' + t.nome.replace(/ /g, '-')) +
        '{background:' +
        String(t.colore || '').replace(/[^#a-zA-Z0-9(),.%\s-]/g, '') +
        '}',
    )
    .join('\n');
}

// CAPITALIZZAZIONE NOMI

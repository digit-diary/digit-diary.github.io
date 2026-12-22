/**
 * Diario Collaboratori · Casino Lugano SA
 * © 2026 Suisse Prestige Sagl, Via Rinaldo Simen 18, 6900 Lugano, Svizzera. Tutti i diritti riservati.
 * Uso consentito solo con licenza (vedi il file LICENZA).
 * File: finestre.js
 *
 * FINESTRE DEL PROGRAMMA al posto di quelle del browser (confirm, prompt, alert):
 * stesso stile del resto, titolo, testo su piu righe, pulsanti chiari.
 *   await chiediConferma(testo, { titolo, ok, annulla, pericolo })  -> true / false
 *   await chiediTesto(testo, predefinito, { titolo, ok })            -> testo / null
 *   await mostraAvviso(testo, { titolo })                            -> dopo OK
 *   await chiediModulo(testo, gruppi, { titolo, ok, controlla })     -> { id: valore } / null
 *   await chiediScelta(testo, [{ valore, etichetta }], { titolo, annulla }) -> valore / null
 * Invio conferma, Esc annulla. Se ne arrivano due insieme, la seconda aspetta
 * la prima (come facevano quelle del browser).
 * Avvisi di regola o di legge (testo che comincia con il segnale di attenzione, o
 * opz.attenzione: true): fuoco su Annulla e Invio non risponde finche non si sceglie il
 * pulsante (clic, o Tab e Invio); i tasti scritti nel frattempo non si perdono.
 */
let _finestraCoda = Promise.resolve();

function _finestraApri(tipo, testo, predefinito, opz) {
  const turno = _finestraCoda.then(() => _finestraMostra(tipo, testo, predefinito, opz || {}));
  _finestraCoda = turno.catch(() => {});
  return turno;
}

function _finestraMostra(tipo, testo, predefinito, opz) {
  return new Promise((risolvi) => {
    const t = String(testo == null ? '' : testo);
    // pulsante rosso SOLO quando la domanda stessa e un eliminazione ("Eliminare...?",
    // "Svuotare...?"), con il suo verbo sul pulsante. Prima bastava la parola in qualsiasi
    // punto del testo: "Annullare la cancellazione?" o "il tipo NON verra eliminato"
    // mostravano un pulsante rosso "Elimina" per azioni che non eliminavano niente.
    const VERBI = {
      eliminare: 'Elimina',
      cancellare: 'Cancella',
      svuotare: 'Svuota',
      rimuovere: 'Rimuovi',
      togliere: 'Togli',
      sovrascrivere: 'Sovrascrivi',
      elimino: 'Elimina',
      cancello: 'Cancella',
      svuoto: 'Svuota',
      rimuovo: 'Rimuovi',
      tolgo: 'Togli',
      sovrascrivo: 'Sovrascrivi',
    };
    const mV = t
      .trim()
      .match(
        /^(?:(?:sei\s+)?sicur[oa]\s+di\s+voler\s+)?(eliminare|cancellare|svuotare|rimuovere|togliere|sovrascrivere|elimino|cancello|svuoto|rimuovo|tolgo|sovrascrivo)\b/i,
      );
    const pericolo = opz.pericolo != null ? opz.pericolo : !!mV;
    const titolo = opz.titolo || (tipo === 'avviso' ? 'Avviso' : tipo === 'testo' ? 'Inserisci' : 'Conferma');
    const okLbl =
      opz.ok ||
      (tipo === 'avviso'
        ? 'OK'
        : tipo === 'testo'
          ? 'Conferma'
          : pericolo
            ? (mV && VERBI[mV[1].toLowerCase()]) || 'Elimina'
            : 'Conferma');
    const noLbl = opz.annulla || 'Annulla';

    const velo = document.createElement('div');
    velo.className = 'finestra-velo';
    velo.innerHTML =
      '<div class="finestra-box" role="dialog" aria-modal="true" aria-labelledby="finestra-titolo">' +
      '<h3 id="finestra-titolo"></h3><div class="finestra-testo"></div>' +
      (tipo === 'testo' ? '<input type="text" class="finestra-campo" autocomplete="off">' : '') +
      '<div class="finestra-pulsanti' +
      (tipo === 'scelta' ? ' finestra-scelte' : '') +
      '">' +
      (tipo === 'avviso' ? '' : '<button type="button" class="finestra-no"></button>') +
      (tipo === 'scelta'
        ? // SCELTA: un pulsante per risposta, il primo e quello pieno; Annulla ed Esc = null
          (opz.scelte || [])
            .map(
              (x, i) =>
                '<button type="button" class="' +
                (i ? 'finestra-alt' : 'finestra-ok') +
                '" data-i="' +
                i +
                '"></button>',
            )
            .join('')
        : '<button type="button" class="finestra-ok' +
          (pericolo && tipo === 'conferma' ? ' finestra-pericolo' : '') +
          '"></button>') +
      '</div></div>';
    // testi inseriti come testo, mai come HTML
    velo.querySelector('h3').textContent = titolo;
    // il segnale di attenzione resta nel testo (decide il comportamento), a schermo e un icona
    const corpo = velo.querySelector('.finestra-testo');
    t.split(/\u26a0\ufe0f?\s?/).forEach((pezzo, i) => {
      if (i) {
        const ic = document.createElement('i');
        ic.className = 'icx icx-avviso';
        corpo.append(ic, ' ');
      }
      corpo.append(pezzo);
    });
    if (tipo === 'scelta')
      velo.querySelectorAll('[data-i]').forEach((b) => (b.textContent = opz.scelte[b.dataset.i].etichetta));
    else velo.querySelector('.finestra-ok').textContent = okLbl;
    const bNo = velo.querySelector('.finestra-no');
    if (bNo) bNo.textContent = noLbl;
    const campo = velo.querySelector('.finestra-campo');
    if (campo) campo.value = predefinito == null ? '' : String(predefinito);

    // AVVISO DI REGOLA O DI LEGGE (testo che comincia con il segnale di attenzione, o
    // opz.attenzione): chi scrive in fila nel calendario (sigla, Invio, sigla, Invio...)
    // non deve confermarlo senza leggerlo (controllo 23/10/2026: l Invio successivo lo
    // confermava e le sigle dopo finivano sulle persone sbagliate o si perdevano).
    // Il fuoco va su Annulla e Invio NON risponde finche non si sceglie un pulsante in modo
    // esplicito: clic, oppure Tab (o freccia) e poi Invio. Esc annulla sempre.
    // Le sigle e gli Invio scritti nel frattempo non si perdono: se il calendario li sa
    // tenere (window._finestraPassaTasto) vanno in coda e si scrivono dopo, nelle celle
    // successive; altrimenti si mostrano nella finestra come non scritti.
    const attenzione =
      tipo === 'conferma' && (opz.attenzione != null ? !!opz.attenzione : /^\s*\u26a0/.test(t)) && !!bNo;
    let scelto = false; // l utente ha spostato il fuoco sui pulsanti (Tab, frecce)
    const ignorati = [];
    const passati = [];
    let notaTasti = null;
    if (attenzione) {
      const n = document.createElement('div');
      n.className = 'finestra-nota';
      n.textContent =
        'Invio non risponde a questo avviso: scegli con un clic, oppure con Tab e poi Invio (Esc = Annulla).';
      velo.querySelector('.finestra-pulsanti').before(n);
    }
    const mostraTasti = () => {
      if (!notaTasti) {
        notaTasti = document.createElement('div');
        notaTasti.className = 'finestra-nota finestra-nota-tasti';
        velo.querySelector('.finestra-pulsanti').before(notaTasti);
      }
      notaTasti.textContent =
        (passati.length ? 'Scritti dopo la risposta, nelle celle successive: ' + passati.slice(-20).join(' ') : '') +
        (passati.length && ignorati.length ? ' \u00b7 ' : '') +
        (ignorati.length ? 'Tasti NON scritti: ' + ignorati.slice(-20).join(' ') : '');
    };
    // tasto di chi sta scrivendo (non rivolto alla finestra): in coda al calendario o mostrato
    const tastoScritto = (e) => {
      const nome = e.key === 'Enter' ? '\u23ce' : e.key.toUpperCase();
      if (typeof window._finestraPassaTasto === 'function' && window._finestraPassaTasto(e)) passati.push(nome);
      else ignorati.push(nome);
      mostraTasti();
    };
    const primaFocus = document.activeElement;
    const chiudi = (esito) => {
      document.removeEventListener('keydown', tasti, true);
      velo.remove();
      try {
        if (primaFocus && primaFocus.focus) primaFocus.focus();
      } catch (e) {}
      risolvi(esito);
    };
    const conferma = () =>
      tipo === 'scelta'
        ? document.activeElement && velo.contains(document.activeElement) && document.activeElement.click()
        : chiudi(tipo === 'testo' ? campo.value : tipo === 'avviso' ? undefined : true);
    const annulla = () => chiudi(tipo === 'testo' || tipo === 'scelta' ? null : tipo === 'avviso' ? undefined : false);
    const tasti = (e) => {
      const lettera = e.key.length === 1 && /[0-9A-Za-z]/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        annulla();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        if (attenzione) {
          // Invio = il pulsante scelto con Tab o le frecce; prima nessuna risposta
          const a = document.activeElement;
          if (scelto && a && velo.contains(a) && a.tagName === 'BUTTON') a.click();
          else tastoScritto(e);
        } else conferma();
      } else if (e.key === ' ' && attenzione && !scelto) {
        e.preventDefault();
        e.stopPropagation();
      } else if (e.key === 'Tab' || (attenzione && (e.key === 'ArrowLeft' || e.key === 'ArrowRight'))) {
        // il tasto Tab resta dentro la finestra
        const el = [...velo.querySelectorAll('input,button')];
        const i = el.indexOf(document.activeElement);
        e.preventDefault();
        e.stopPropagation();
        scelto = true;
        const indietro = e.shiftKey || e.key === 'ArrowLeft';
        el[(i + (indietro ? -1 : 1) + el.length) % el.length].focus();
      } else if (!campo && lettera) {
        e.preventDefault();
        e.stopPropagation();
        tastoScritto(e);
      }
    };
    if (tipo === 'scelta')
      velo
        .querySelectorAll('[data-i]')
        .forEach((b) => b.addEventListener('click', () => chiudi(opz.scelte[b.dataset.i].valore)));
    else velo.querySelector('.finestra-ok').addEventListener('click', conferma);
    if (bNo) bNo.addEventListener('click', annulla);
    document.addEventListener('keydown', tasti, true);
    document.body.appendChild(velo);
    if (campo) {
      campo.focus();
      campo.select();
    } else if (attenzione) bNo.focus();
    else velo.querySelector('.finestra-ok').focus();
  });
}

function chiediConferma(testo, opz) {
  return _finestraApri('conferma', testo, null, opz);
}
// piu risposte possibili (es. "Si, formazione completa" / "No, solo Cassa"): restituisce il
// valore della scelta, null con Annulla o Esc (niente deve cambiare)
function chiediScelta(testo, scelte, opz) {
  return _finestraApri('scelta', testo, null, Object.assign({}, opz || {}, { scelte: scelte || [] }));
}
function chiediTesto(testo, predefinito, opz) {
  return _finestraApri('testo', testo, predefinito, opz);
}
function mostraAvviso(testo, opz) {
  return _finestraApri('avviso', testo, null, opz);
}

// FINESTRA CON PIU CAMPI (es. orari dei JG): un gruppo per riga con titolo,
// scelte a pulsante, caselle di testo e spunte (tipo 'spunta': true/false). Restituisce { id: valore } oppure null.
//   await chiediModulo(testo, [{ titolo, campi: [{ id, tipo: 'scelta'|'testo',
//     opzioni: [{ valore, etichetta }], valore, etichetta, segnaposto, larghezza }] }], { titolo, ok })
function chiediModulo(testo, gruppi, opz) {
  const turno = _finestraCoda.then(() => _finestraModulo(testo, gruppi || [], opz || {}));
  _finestraCoda = turno.catch(() => {});
  return turno;
}
function _finestraModulo(testo, gruppi, opz) {
  return new Promise((risolvi) => {
    const velo = document.createElement('div');
    velo.className = 'finestra-velo';
    const box = document.createElement('div');
    box.className = 'finestra-box';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.style.maxWidth = '640px';
    const h = document.createElement('h3');
    h.textContent = opz.titolo || 'Inserisci';
    const t = document.createElement('div');
    t.className = 'finestra-testo';
    t.textContent = String(testo || '');
    box.appendChild(h);
    box.appendChild(t);
    const elenco = document.createElement('div');
    elenco.style.cssText = 'display:flex;flex-direction:column;gap:10px;max-height:55vh;overflow:auto;margin:6px 0';
    const leggi = [];
    gruppi.forEach((g, gi) => {
      const riq = document.createElement('fieldset');
      riq.style.cssText =
        'border:1px solid var(--line,#ccc);border-radius:4px;padding:8px 10px;margin:0;display:flex;flex-direction:column;gap:6px';
      const leg = document.createElement('legend');
      leg.style.cssText = 'font-weight:bold;padding:0 4px';
      leg.textContent = g.titolo || '';
      riq.appendChild(leg);
      if (g.nota) {
        const n = document.createElement('div');
        n.style.cssText = 'color:var(--muted,#666);font-size:.9em';
        n.textContent = g.nota;
        riq.appendChild(n);
      }
      const riga = document.createElement('div');
      riga.style.cssText = 'display:flex;align-items:center;gap:8px;flex-wrap:wrap';
      (g.campi || []).forEach((cp) => {
        if (cp.tipo === 'scelta') {
          (cp.opzioni || []).forEach((o) => {
            const l = document.createElement('label');
            l.style.cssText = 'display:inline-flex;align-items:center;gap:4px;cursor:pointer';
            const r = document.createElement('input');
            r.type = 'radio';
            r.name = 'fm-' + gi + '-' + cp.id;
            r.value = o.valore;
            if (o.valore === cp.valore) r.checked = true;
            l.appendChild(r);
            l.appendChild(document.createTextNode(o.etichetta));
            riga.appendChild(l);
          });
          leggi.push(() => {
            const x = riq.querySelector('input[name="fm-' + gi + '-' + cp.id + '"]:checked');
            return [cp.id, x ? x.value : ''];
          });
        } else if (cp.tipo === 'spunta') {
          // casella da spuntare: restituisce true o false
          const l = document.createElement('label');
          l.style.cssText = 'display:inline-flex;align-items:center;gap:6px;cursor:pointer;min-width:220px';
          const r = document.createElement('input');
          r.type = 'checkbox';
          r.checked = !!cp.valore;
          l.appendChild(r);
          l.appendChild(document.createTextNode(cp.etichetta || ''));
          riga.appendChild(l);
          leggi.push(() => [cp.id, r.checked]);
        } else {
          if (cp.etichetta) riga.appendChild(document.createTextNode(cp.etichetta));
          const inp = document.createElement('input');
          inp.type = cp.tipo === 'data' ? 'date' : 'text';
          inp.className = 'finestra-campo';
          inp.style.cssText = 'width:' + (cp.larghezza || 80) + 'px;margin:0';
          inp.placeholder = cp.segnaposto || '';
          inp.value = cp.valore == null ? '' : String(cp.valore);
          inp.autocomplete = 'off';
          riga.appendChild(inp);
          leggi.push(() => [cp.id, inp.value]);
        }
      });
      riq.appendChild(riga);
      elenco.appendChild(riq);
    });
    box.appendChild(elenco);
    const errore = document.createElement('div');
    errore.style.cssText = 'color:var(--c-rosso,#c0392b);font-weight:bold;min-height:1.2em';
    box.appendChild(errore);
    const puls = document.createElement('div');
    puls.className = 'finestra-pulsanti';
    const bNo = document.createElement('button');
    bNo.type = 'button';
    bNo.className = 'finestra-no';
    bNo.textContent = opz.annulla || 'Annulla';
    const bOk = document.createElement('button');
    bOk.type = 'button';
    bOk.className = 'finestra-ok';
    bOk.textContent = opz.ok || 'Conferma';
    puls.appendChild(bNo);
    puls.appendChild(bOk);
    box.appendChild(puls);
    velo.appendChild(box);
    const primaFocus = document.activeElement;
    const chiudi = (esito) => {
      document.removeEventListener('keydown', tasti, true);
      velo.remove();
      try {
        if (primaFocus && primaFocus.focus) primaFocus.focus();
      } catch (e) {}
      risolvi(esito);
    };
    const conferma = () => {
      const v = Object.fromEntries(leggi.map((f) => f()));
      // controllo facoltativo: restituisce il testo dell errore o ''
      const err = opz.controlla ? opz.controlla(v) : '';
      if (err) {
        errore.textContent = err;
        return;
      }
      chiudi(v);
    };
    const tasti = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        chiudi(null);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        conferma();
      } else if (e.key === 'Tab') {
        const el = [...velo.querySelectorAll('input,button')];
        const i = el.indexOf(document.activeElement);
        e.preventDefault();
        el[(i + (e.shiftKey ? -1 : 1) + el.length) % el.length].focus();
      }
    };
    bOk.addEventListener('click', conferma);
    bNo.addEventListener('click', () => chiudi(null));
    document.addEventListener('keydown', tasti, true);
    document.body.appendChild(velo);
    const primo = velo.querySelector('input[type="text"]') || bOk;
    primo.focus();
  });
}

// FINESTRE GRANDI DELLA PAGINA (modifica, coperture, report, cambio tipo...): stesso
// comportamento delle altre (controllo del 22/12/2026). All apertura il fuoco entra nella
// finestra e Tab ci resta dentro; Esc e il clic fuori valgono come Annulla, ma se qualcosa e
// cambiato prima si chiede: un clic fuori posto buttava via tutto il testo scritto.
const FINESTRE_PAGINA = ['pwd-modal', 'modal-overlay', 'operatore-modal', 'note-modal', 'profilo-modal'];
// valori dei campi e pulsanti a scelta (tipo evento, giorni...), per sapere se e cambiato qualcosa
function _finestraFoto(radice) {
  const out = new Map();
  if (!radice) return out;
  radice.querySelectorAll('input,select,textarea,.tipo-tag,[aria-pressed]').forEach((el) => {
    if (el.type === 'search' || el.type === 'file' || el.closest('[data-solo-filtro]')) return;
    out.set(el, _finestraValore(el));
  });
  return out;
}
function _finestraValore(el) {
  if (el.type === 'checkbox' || el.type === 'radio') return el.checked ? '1' : '0';
  if (el.matches('input,select,textarea')) return String(el.value);
  return el.className + '|' + (el.getAttribute('aria-pressed') || '');
}
function _finestraCambiata(foto) {
  if (!foto) return false;
  for (const [el, v] of foto) if (_finestraValore(el) !== v) return true;
  return false;
}
// finestre da cui non si esce senza rispondere: la prima password, un codice da salvare
function _finestraObbligatoria(box) {
  if (!box) return false;
  if (box.querySelector('.recovery-code-box')) return true;
  const t = box.textContent || '';
  return ['predefinita', 'Password impostata', 'Reimpostata', 'Benvenuto', 'scegli una nuova'].some((x) =>
    t.includes(x),
  );
}
(function () {
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
  const stato = {}; // id -> { foto, titolo, sporca, prima }
  const aperta = (el) => !!el && !el.classList.contains('hidden');
  const contenuto = (el) => el.querySelector('.pwd-modal-box,.modal-box,.profilo-box') || el.firstElementChild;
  // quella piu in alto fra quelle aperte (la modifica si apre anche sopra la scheda)
  const inCima = () => {
    const ap = FINESTRE_PAGINA.map((id) => document.getElementById(id)).filter(aperta);
    return ap.sort((a, b) => (+getComputedStyle(b).zIndex || 0) - (+getComputedStyle(a).zIndex || 0))[0] || null;
  };
  const altraSopra = () =>
    [...document.querySelectorAll('.finestra-velo, .fz-velo, .flatpickr-calendar.open, #pdf-preview-modal')].some(
      (x) => !x.hidden && !x.classList.contains('hidden') && x.getClientRects().length,
    );
  const titoloDi = (box) => ((box.querySelector('h3,h2') || {}).textContent || '').trim();
  // fotografia al primo gesto: i valori di partenza sono gia tutti a posto
  const controlla = (el) => {
    const box = contenuto(el);
    const s = (stato[el.id] = stato[el.id] || {});
    if (!box) return s;
    const campi = s.foto ? [...s.foto.keys()] : [];
    const ridisegnata = !s.foto || (campi.length && !campi.some((c) => box.contains(c)));
    if (ridisegnata) {
      // stesso titolo = la finestra si e ridisegnata mentre si lavorava: cio che era cambiato resta cambiato
      s.sporca = !!s.foto && s.titolo === titoloDi(box) && (s.sporca || _finestraCambiata(s.foto));
      s.foto = _finestraFoto(box);
      s.titolo = titoloDi(box);
    }
    return s;
  };
  const annulla = (el) => {
    const box = contenuto(el);
    // il pulsante Annulla (o Chiudi) della finestra: cosi si chiude sempre nello stesso modo
    const b = [...box.querySelectorAll('.btn-modal-cancel,.pwd-modal-btns button,.modal-btns button')].find(
      (x) => /^(annulla|chiudi)$/i.test(x.textContent.trim()) && !x.disabled && x.getClientRects().length,
    );
    if (b) b.click();
    if (!aperta(el)) return;
    if (b) return; // il suo Annulla ha chiesto conferma o torna a un passo prima
    if (el.id === 'pwd-modal' && typeof pwdModalAnnulla === 'function') pwdModalAnnulla();
    else if (el.id === 'modal-overlay' && typeof chiudiModal === 'function') chiudiModal();
    else if (el.id === 'profilo-modal' && typeof chiudiSchedaProfilo === 'function') chiudiSchedaProfilo();
    else el.classList.add('hidden');
  };
  let chiedo = false;
  const _domandaCambi = () =>
    chiediConferma('Hai cambiato qualcosa in questa finestra: chiudere senza salvare?', {
      titolo: 'Modifiche non salvate',
      ok: 'Chiudi senza salvare',
      annulla: 'Continua a scrivere',
      pericolo: true,
      attenzione: true, // un Invio dato per abitudine non deve buttare via il testo
    });
  const chiudi = async (el) => {
    if (chiedo || _finestraObbligatoria(contenuto(el))) return;
    const s = controlla(el);
    if (el.id !== 'profilo-modal' && (s.sporca || _finestraCambiata(s.foto))) {
      chiedo = true;
      const si = await _domandaCambi().finally(() => (chiedo = false));
      if (!si || !aperta(el)) return;
    }
    annulla(el);
  };
  FINESTRE_PAGINA.forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    // si chiude solo se il clic comincia e finisce fuori: selezionando un testo e lasciando
    // il mouse oltre il bordo la finestra spariva
    let giuFuori = false;
    el.addEventListener('mousedown', (e) => (giuFuori = e.target === el));
    el.addEventListener('click', (e) => {
      if (e.target === el && giuFuori && id !== 'operatore-modal') chiudi(el);
    });
    let era = aperta(el);
    new MutationObserver(() => {
      const ora = aperta(el);
      if (ora === era) return;
      era = ora;
      if (!ora) {
        const p = stato[id] && stato[id].prima;
        delete stato[id];
        // il fuoco torna dove era, se nel frattempo non e gia andato altrove
        if (p && p.isConnected && (!document.activeElement || document.activeElement === document.body)) {
          try {
            p.focus({ preventScroll: true });
          } catch (e) {}
        }
        return;
      }
      stato[id] = { prima: document.activeElement };
      const box = contenuto(el);
      if (!box) return;
      el.setAttribute('aria-label', titoloDi(box) || 'Finestra');
      if (el.contains(document.activeElement)) return;
      // col dito niente tastiera che si apre da sola: il fuoco va al riquadro
      const dito = window.matchMedia && matchMedia('(pointer: coarse)').matches;
      const campo =
        !dito &&
        id !== 'profilo-modal' &&
        [...box.querySelectorAll('input,select,textarea')].find(
          (x) => !x.disabled && !x.readOnly && x.type !== 'hidden' && x.getClientRects().length,
        );
      if (!campo) box.tabIndex = -1;
      (campo || box).focus({ preventScroll: true });
      // l elenco dei nomi si apre quando si scrive, non da solo sopra il resto
      box.querySelectorAll('.ac-drop.show').forEach((x) => x.classList.remove('show'));
    }).observe(el, { attributes: true, attributeFilter: ['class'] });
  });
  ['pointerdown', 'keydown'].forEach((ev) =>
    document.addEventListener(
      ev,
      () => {
        const el = inCima();
        if (el) controlla(el);
      },
      true,
    ),
  );
  // LE ALTRE FINESTRE (.finestra-velo fatte dalle singole schede: Nuovo affiancamento,
  // incolla, blocchi...): il fuoco entra e Esc preme il loro Annulla o Chiudi. Quelle che
  // gestiscono gia Esc da sole fanno prima: qui si guarda se sono rimaste aperte. Le finestre
  // di avanzamento (solo «Ferma») non si toccano.
  const fotoVeli = new WeakMap();
  const veloInCima = () => [...document.querySelectorAll('.finestra-velo')].filter((v) => !v.hidden).pop();
  const annullaDi = (velo) =>
    [...velo.querySelectorAll('.finestra-pulsanti button, .finestra-no')].find(
      (b) => /^(annulla|chiudi)$/i.test(b.textContent.trim()) && !b.disabled,
    );
  const fotografa = () => {
    const v = veloInCima();
    if (v && !fotoVeli.has(v)) fotoVeli.set(v, _finestraFoto(v));
  };
  document.addEventListener('pointerdown', fotografa, true);
  document.addEventListener('keydown', fotografa, true);
  new MutationObserver((mm) => {
    mm.forEach((m) =>
      m.addedNodes.forEach((v) => {
        if (!v.classList || !v.classList.contains('finestra-velo') || v.contains(document.activeElement)) return;
        const box = v.firstElementChild;
        if (!box || !annullaDi(v)) return;
        if (!v.querySelector('[role="dialog"]')) {
          box.setAttribute('role', 'dialog');
          box.setAttribute('aria-modal', 'true');
        }
        box.tabIndex = -1;
        box.focus({ preventScroll: true });
      }),
    );
  }).observe(document.body, { childList: true });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented || chiedo) return;
    const velo = veloInCima();
    if (!velo || document.querySelector('.flatpickr-calendar.open')) return;
    setTimeout(async () => {
      if (!velo.isConnected || velo !== veloInCima() || e.defaultPrevented) return;
      const b = annullaDi(velo);
      if (!b) return;
      if (_finestraCambiata(fotoVeli.get(velo))) {
        chiedo = true;
        const si = await _domandaCambi().finally(() => (chiedo = false));
        if (!si || !velo.isConnected) return;
      }
      b.click();
    }, 0);
  });
  document.addEventListener('keydown', (e) => {
    if ((e.key !== 'Escape' && e.key !== 'Tab') || e.defaultPrevented) return;
    const el = inCima();
    if (!el || altraSopra()) return;
    if (e.key === 'Escape') {
      // Esc chiude una finestra sola: quelle sotto non lo ricevono
      e.preventDefault();
      e.stopImmediatePropagation();
      const elenco = el.querySelector('.ac-drop.show');
      if (elenco) elenco.classList.remove('show');
      else chiudi(el);
      return;
    }
    const f = [...el.querySelectorAll('a[href],button,input,select,textarea,[tabindex]:not([tabindex="-1"])')].filter(
      (x) => !x.disabled && x.getClientRects().length,
    );
    if (!f.length) return;
    const dentro = el.contains(document.activeElement);
    const ultimo = f[f.length - 1];
    if (!dentro || (!e.shiftKey && document.activeElement === ultimo)) {
      e.preventDefault();
      f[0].focus();
    } else if (e.shiftKey && (document.activeElement === f[0] || document.activeElement === contenuto(el))) {
      e.preventDefault();
      ultimo.focus();
    }
  });
})();

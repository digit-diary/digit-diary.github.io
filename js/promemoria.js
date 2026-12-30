/**
 * Diario Collaboratori · Casino Lugano SA
 * © 2026 Suisse Prestige Sagl, Via Rinaldo Simen 18, 6900 Lugano, Svizzera. Tutti i diritti riservati.
 * Uso consentito solo con licenza (vedi il file LICENZA).
 * File: promemoria.js
 */

// ================================================================
// SEZIONE 12: PROMEMORIA E SCADENZE
// Promemoria, assegnazione operatori, notifiche push
// ================================================================
// PROMEMORIA OPERATORI
// ========================
let _pmFpInit = false;
function initPromemoriaUI() {
  // Flatpickr scadenza
  if (!_pmFpInit && window.flatpickr) {
    _pmFpInit = true;
    flatpickr('#pm-scadenza', {
      locale: 'it',
      dateFormat: 'Y-m-d',
      altInput: true,
      altFormat: 'd/m/Y',
      allowInput: false,
      minDate: 'today',
    });
  }
  // Default assegnatario "tutti" (il widget custom multi-select gestisce il resto)
  const hidden = document.getElementById('pm-assegnato');
  if (hidden && !hidden.value) hidden.value = 'tutti';
  const btn = document.getElementById('pm-assegnato-btn');
  if (btn && hidden.value === 'tutti') btn.textContent = 'Tutti gli operatori';
  // Filtro operatori (questo resta un select normale)
  const ops = operatoriAuthCache
    .map((o) => o.nome)
    .filter((n) => {
      const rep = operatoriRepartoMap[n] || 'entrambi';
      return rep === currentReparto || rep === 'entrambi';
    })
    .sort();
  const fSel = document.getElementById('pm-filt-op');
  if (fSel) {
    const fcv = fSel.value;
    fSel.innerHTML =
      '<option value="">Tutti</option>' +
      ops.map((n) => '<option' + (n === fcv ? ' selected' : '') + '>' + escP(n) + '</option>').join('');
  }
}
// FOLLOW-UP DI UNA REGISTRAZIONE DEL DIARIO: apre il promemoria gia compilato
// (titolo e descrizione); resta da scegliere la data. Sostituisce le vecchie
// "scadenze" del Diario, che nessun pulsante apriva e facevano lo stesso lavoro.
function promemoriaDaRegistrazione(id) {
  const e = (typeof datiCache !== 'undefined' ? datiCache : []).find((x) => x.id === id);
  if (!e) return;
  switchPage('promemoria');
  setTimeout(() => {
    initPromemoriaUI();
    const t = document.getElementById('pm-titolo');
    const d = document.getElementById('pm-descrizione');
    if (t) t.value = ('Follow-up: ' + e.nome + ' \u00b7 ' + e.tipo).substring(0, 120);
    if (d)
      d.value = (
        String(e.testo || '').substring(0, 300) +
        ' (Diario del ' +
        new Date(e.data).toLocaleDateString('it-IT') +
        ')'
      ).trim();
    const sc = document.getElementById('pm-scadenza');
    if (sc && sc._flatpickr) sc._flatpickr.open();
    if (t) t.scrollIntoView({ block: 'center' });
    toast('Promemoria compilato: scegli la data e salva');
  }, 150);
}
// un salvataggio alla volta: il doppio click creava righe doppie (unaVoltaSola in utils.js)
function salvaPromemoria() {
  return unaVoltaSola('promemoria-salva', () => _salvaPromemoriaEsegui());
}
async function _salvaPromemoriaEsegui() {
  const titolo = document.getElementById('pm-titolo').value.trim();
  const scadenza = document.getElementById('pm-scadenza').value;
  const descrizione = document.getElementById('pm-descrizione').value.trim();
  const assegnato = document.getElementById('pm-assegnato').value;
  const remindGiorni = parseInt((document.getElementById('pm-remind') || {}).value) || 0;
  const remindOra = (document.getElementById('pm-remind-ora') || {}).value || '08:00';
  if (!titolo) {
    toast('Inserisci un titolo');
    _highlightField('pm-titolo');
    return;
  }
  if (!scadenza) {
    toast('Seleziona una data di scadenza');
    _highlightField('pm-scadenza');
    return;
  }
  // Calcola data promemoria effettiva
  const dScad = new Date(scadenza + 'T12:00:00');
  dScad.setDate(dScad.getDate() - remindGiorni);
  const dataRemind =
    dScad.getFullYear() +
    '-' +
    String(dScad.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(dScad.getDate()).padStart(2, '0');
  const ripetizione = (document.getElementById('pm-ripetizione') || {}).value || null;
  const remindLabel =
    remindGiorni === 0
      ? 'il giorno stesso alle ' + remindOra
      : remindGiorni + (remindGiorni === 1 ? ' giorno' : ' giorni') + ' prima alle ' + remindOra;
  const ripLabel = ripetizione
    ? {
        giornaliero: 'ogni giorno',
        settimanale: 'ogni settimana',
        mensile: 'ogni mese',
        semestrale: 'ogni 6 mesi',
        annuale: 'ogni anno',
      }[ripetizione]
    : '';
  const descFull =
    descrizione + (descrizione ? '\n' : '') + 'Promemoria: ' + remindLabel + (ripLabel ? '\nRipeti: ' + ripLabel : '');
  try {
    const rec = {
      titolo,
      descrizione: descFull,
      data_scadenza: scadenza,
      assegnato_a: assegnato,
      creato_da: getOperatore(),
      ripetizione,
      reparto_dip: currentReparto,
    };
    const r = await secPost('promemoria', rec);
    promemoriaCache.push(r[0]);
    promemoriaCache.sort((a, b) => a.data_scadenza.localeCompare(b.data_scadenza));
    document.getElementById('pm-titolo').value = '';
    document.getElementById('pm-descrizione').value = '';
    const fp = document.getElementById('pm-scadenza');
    if (fp && fp._flatpickr) fp._flatpickr.clear();
    else fp.value = '';
    logAzione('Promemoria creato', titolo + ' → ' + assegnato + ' (' + scadenza + ')');
    renderPromemoria();
    aggiornaPromemoriaBadge();
    toast('Promemoria creato');
    // Push: gestisci CSV multi-destinatario
    const pushDests =
      assegnato === 'tutti'
        ? ['tutti']
        : assegnato
            .split(',')
            .map((s) => s.trim())
            .filter((s) => s);
    inviaPush(pushDests, 'Promemoria: ' + titolo, (descrizione || titolo).substring(0, 120), 'promemoria', true);
  } catch (e) {
    toastErrore('Promemoria non creato: ' + ((e && e.message) || e));
  }
}
// Somma n mesi tenendo l'ultimo giorno del mese se il giorno non esiste
// (31/01 + 1 mese = 28/02, non 03/03 come faceva setMonth)
function _aggiungiMesi(data, n) {
  const d = new Date(data.getTime());
  const giorno = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  const ultimo = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(giorno, ultimo));
  return d;
}
const _pmCompletaInCorso = new Set();
// PROSSIMA DATA di un promemoria che si ripete: la prima della serie DOPO oggi. Prima si
// partiva dalla scadenza: un giornaliero scaduto da 5 giorni, segnato Fatto, ne creava uno
// scaduto da 4 giorni che ricompariva subito come SCADUTO (sembrava che Fatto non funzionasse).
function _pmProssimaData(p, oggi) {
  const passo = (d) => {
    if (p.ripetizione === 'giornaliero') d.setDate(d.getDate() + 1);
    else if (p.ripetizione === 'settimanale') d.setDate(d.getDate() + 7);
    else if (p.ripetizione === 'mensile') d = _aggiungiMesi(d, 1);
    else if (p.ripetizione === 'semestrale') d = _aggiungiMesi(d, 6);
    else if (p.ripetizione === 'annuale') d = _aggiungiMesi(d, 12);
    return d;
  };
  // i mesi si contano sempre dalla scadenza originale (31.01 -> 28.02 -> 31.03, non 28.03)
  const base = new Date(p.data_scadenza + 'T12:00:00');
  // FINE MESE (31/12/2026): ogni volta nasce un promemoria nuovo dalla scadenza dell ultimo, e
  // 31.01 -> 28.02 -> 28.03. Se la scadenza e l ultimo giorno del mese, il giorno giusto e quello
  // piu alto della stessa serie gia completata
  let giorno = base.getDate();
  if (giorno === new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate())
    (typeof promemoriaCache !== 'undefined' ? promemoriaCache : []).forEach((x) => {
      if (x.titolo === p.titolo && x.ripetizione === p.ripetizione && (x.reparto_dip || '') === (p.reparto_dip || ''))
        giorno = Math.max(giorno, parseInt(String(x.data_scadenza || '').substring(8, 10)) || 0);
    });
  let d = new Date(base.getTime());
  for (let n = 1; n <= 2000; n++) {
    if (/mensile|semestrale|annuale/.test(p.ripetizione)) {
      const mesi = { mensile: 1, semestrale: 6, annuale: 12 }[p.ripetizione] * n;
      d = _aggiungiMesi(base, mesi);
      d.setDate(Math.min(giorno, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
    } else d = passo(d);
    if (dataLocaleISO(d) > oggi) break;
  }
  return dataLocaleISO(d);
}
// un salvataggio alla volta: il doppio click creava righe doppie (unaVoltaSola in utils.js)
function completaPromemoria(id) {
  return unaVoltaSola('promemoria-completa|' + id, () => _completaPromemoriaEsegui(id));
}
async function _completaPromemoriaEsegui(id) {
  const op = getOperatore();
  let p = promemoriaCache.find((x) => x.id === id);
  // Guardia: un secondo click (o un doppio click) creava un'altra occorrenza del ripetitivo
  if ((p && p.completata) || _pmCompletaInCorso.has(id)) return;
  _pmCompletaInCorso.add(id);
  try {
    // STATO VERO dal database: un altro PC (o un collega) puo averlo gia segnato fatto o
    // eliminato. Prima si rifaceva e per i ripetitivi nasceva un secondo "prossimo".
    const ora = (await secGet('promemoria?id=eq.' + id)) || [];
    if (!ora.length) {
      promemoriaCache = promemoriaCache.filter((x) => x.id !== id);
      renderPromemoria();
      aggiornaPromemoriaBadge();
      toast("Questo promemoria non c'è più: eliminato da un altro operatore");
      return;
    }
    if (ora[0].completata) {
      if (p) Object.assign(p, ora[0]);
      await aggiornaPromemoriaDalServer();
      toast(
        'Era già fatto: ' +
          (ora[0].completata_da || '?') +
          (ora[0].completata_at ? ' il ' + new Date(ora[0].completata_at).toLocaleDateString('it-IT') : ''),
      );
      return;
    }
    p = p || ora[0];
    // Si segna fatto SOLO se e ancora aperto (completata=eq.false): fra la lettura sopra e
    // questa scrittura un altro PC puo averlo gia fatto. secure_update non dice quante righe
    // ha cambiato: si rilegge e si guarda se l istante salvato e il nostro.
    const quando = new Date().toISOString();
    await secPatch('promemoria', 'id=eq.' + id + '&completata=eq.false', {
      completata: true,
      completata_da: op,
      completata_at: quando,
    });
    const dopo = (await secGet('promemoria?id=eq.' + id)) || [];
    const mio =
      dopo.length &&
      dopo[0].completata &&
      dopo[0].completata_da === op &&
      new Date(dopo[0].completata_at).getTime() === new Date(quando).getTime();
    if (!mio) {
      if (dopo.length) Object.assign(p, dopo[0]);
      await aggiornaPromemoriaDalServer();
      toast(
        'Era già fatto' +
          (dopo.length && dopo[0].completata
            ? ': ' +
              (dopo[0].completata_da || '?') +
              (dopo[0].completata_at ? ' il ' + new Date(dopo[0].completata_at).toLocaleDateString('it-IT') : '')
            : ''),
      );
      return;
    }
    p.completata = true;
    p.completata_da = op;
    p.completata_at = quando;
    // confronto per id: l oggetto in cache e quello letto dal DB sono due oggetti diversi
    if (!promemoriaCache.some((x) => x.id === p.id)) promemoriaCache.push(p);
    // Se ripetitivo → crea la prossima occorrenza (dopo oggi, una sola)
    if (p.ripetizione) {
      const nuovaData = _pmProssimaData(p, oggiLocale());
      try {
        // LA RIPETIZIONE LA CREA IL DATABASE (riverifica 4 N1): con l autore della volta prima
        // (prima nasceva a nome di chi lo segnava fatto); se il prossimo c e gia, non lo rifa
        const x = await _conSessione(
          (t) => _rpcSicura('promemoria_ripeti', { p_token: t, p_id: p.id, p_data: nuovaData, p_azione: 'crea' }),
          getOpToken(),
          true,
        );
        if (x && x.gia) {
          toast("Fatto. Il prossimo c'è già: " + String(x.gia.data_scadenza).split('-').reverse().join('.'));
        } else if (x && x.nuovo) {
          promemoriaCache.push(x.nuovo);
          // nello stesso passo di Annulla del Fatto: Annulla toglie anche il prossimo
          if (typeof _annullaPronto === 'function' && _annullaPronto() && window.Annulla.dopoRpc)
            window.Annulla.dopoRpc({
              tipo: 'rpc',
              annulla: { fn: 'promemoria_ripeti', params: { p_id: p.id, p_data: nuovaData, p_azione: 'togli' } },
              ripristina: { fn: 'promemoria_ripeti', params: { p_id: p.id, p_data: nuovaData, p_azione: 'crea' } },
            });
          toast('Fatto. Prossimo: ' + nuovaData.split('-').reverse().join('.'));
        }
      } catch (e) {
        // la serie si fermerebbe senza dirlo: si avvisa con la data da ricreare
        toastErrore(
          'Completato, ma il prossimo promemoria (' +
            nuovaData.split('-').reverse().join('.') +
            ') non è stato creato: ' +
            ((e && e.message) || e) +
            '. Crealo a mano.',
          10000,
        );
      }
    } else toast('Fatto');
    promemoriaCache.sort((a, b) => a.data_scadenza.localeCompare(b.data_scadenza));
    logAzione('Promemoria completato', p.titolo || '');
    renderPromemoria();
    aggiornaPromemoriaBadge();
  } catch (e) {
    toastErrore('Promemoria non segnato come fatto: ' + ((e && e.message) || e));
  } finally {
    _pmCompletaInCorso.delete(id);
  }
}
async function riattivaPromemoria(id) {
  const p = promemoriaCache.find((x) => x.id === id);
  // ripetitivo: segnandolo fatto e nato il prossimo; riattivandolo ce ne sarebbero due
  if (p && p.ripetizione) {
    const prossimo = promemoriaCache.find(
      (x) =>
        x.id !== id &&
        !x.completata &&
        x.titolo === p.titolo &&
        x.ripetizione === p.ripetizione &&
        (x.assegnato_a || '') === (p.assegnato_a || '') &&
        (x.reparto_dip || '') === (p.reparto_dip || '') &&
        x.data_scadenza > p.data_scadenza,
    );
    if (
      prossimo &&
      !(await chiediConferma(
        "Di questo promemoria c'è già il prossimo, del " +
          prossimo.data_scadenza.split('-').reverse().join('.') +
          '. Riattivandolo ne avrai due aperti. Riattivare comunque?',
      ))
    )
      return;
  }
  try {
    // push_sent_at vuoto: la notifica parte di nuovo
    await secPatch('promemoria', 'id=eq.' + id, {
      completata: false,
      completata_da: null,
      completata_at: null,
      push_sent_at: null,
    });
    if (p) {
      p.completata = false;
      p.completata_da = null;
      p.completata_at = null;
      p.push_sent_at = null;
    }
    logAzione('Promemoria riattivato', p ? p.titolo : 'ID ' + id);
    renderPromemoria();
    aggiornaPromemoriaBadge();
    toast('Promemoria riattivato');
  } catch (e) {
    toastErrore('Promemoria non riattivato: ' + ((e && e.message) || e));
  }
}
// ELENCO SEMPRE FRESCO: l elenco si caricava solo all accesso. Su un PC acceso tutto il
// giorno un promemoria fatto da un collega su un altro PC restava aperto: ripremendo Fatto
// i ripetitivi ne creavano un altro. Si rilegge aprendo la pagina, tornando sulla finestra
// e ogni 5 minuti.
async function aggiornaPromemoriaDalServer() {
  if (typeof getOperatore !== 'function' || !getOperatore()) return;
  try {
    const righe = await secGet('promemoria?order=data_scadenza.asc');
    if (!Array.isArray(righe)) return;
    promemoriaCache = righe;
    if (localStorage.getItem('pagina_corrente') === 'promemoria') renderPromemoria();
    aggiornaPromemoriaBadge();
  } catch (e) {
    /* rete assente: resta l elenco che c e, al prossimo giro si riprova */
  }
}
setInterval(
  () => {
    if (document.visibilityState === 'visible') aggiornaPromemoriaDalServer();
  },
  5 * 60 * 1000,
);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') aggiornaPromemoriaDalServer();
});
async function eliminaPromemoria(id) {
  // Il bottone e' solo per admin, ma il controllo va anche qui (chiamata diretta)
  if (!isAdmin()) {
    toast('Solo un amministratore può eliminare i promemoria');
    return;
  }
  const _p = promemoriaCache.find((x) => x.id === id);
  if (
    !(await chiediConferma(
      'Eliminare per sempre il promemoria' + (_p ? ' «' + _p.titolo + '»' : '') + '? Non va nel Cestino.',
    ))
  )
    return;
  try {
    await secDel('promemoria', 'id=eq.' + id);
    promemoriaCache = promemoriaCache.filter((x) => x.id !== id);
    logAzione('Promemoria eliminato', 'ID ' + id);
    renderPromemoria();
    aggiornaPromemoriaBadge();
    toast('Eliminato');
  } catch (e) {
    toastErrore('Promemoria non eliminato: ' + ((e && e.message) || e));
  }
}
// Visibilità promemoria: settore corrente (i vecchi senza settore restano visibili ovunque)
// + assegnazione ('tutti' del settore, o gli operatori indicati; admin vede tutto il settore)
function _promemoriaNelReparto(p) {
  return !p.reparto_dip || p.reparto_dip === currentReparto;
}
function _promemoriaVisibile(p) {
  if (!_promemoriaNelReparto(p)) return false;
  if (isAdmin()) return true;
  return _includeOpInCsv(p.assegnato_a, getOperatore());
}
function getPromemoriaFiltrati() {
  const op = getOperatore();
  const admin = isAdmin();
  const stato = (document.getElementById('pm-filt-stato') || {}).value || 'attivi';
  const filtOp = (document.getElementById('pm-filt-op') || {}).value || '';
  const cerca = ((document.getElementById('pm-filt-cerca') || {}).value || '').trim().toLowerCase();
  return promemoriaCache.filter((p) => {
    if (cerca && ![p.titolo, p.descrizione, p.assegnato_a, p.creato_da].join(' ').toLowerCase().includes(cerca))
      return false;
    if (stato === 'attivi' && p.completata) return false;
    if (stato === 'completati' && !p.completata) return false;
    if (filtOp && !_includeOpInCsv(p.assegnato_a, filtOp)) return false;
    if (!_promemoriaVisibile(p)) return false;
    return true;
  });
}
// TESTO DI UN PROMEMORIA come si legge: i vecchi salvati dicono "1 giorno/i prima", qui
// diventano "1 giorno prima" / "3 giorni prima". Solo lettura: nel database resta tutto com e
// (promemoriaDataAvviso accetta entrambe le scritture).
function promemoriaTestoLeggibile(t) {
  return String(t || '').replace(/(\d+) giorno\/i prima/g, (m, n) =>
    n === '1' ? '1 giorno prima' : n + ' giorni prima',
  );
}
// La descrizione salvata ha in coda "Promemoria: ..." e "Ripeti: ...": nell elenco diventano
// righe di dettaglio ("Avviso 1 giorno prima alle 08:00 · Si ripete ogni mese") e resta il testo libero.
function _pmDividiDescrizione(d) {
  const righe = promemoriaTestoLeggibile(d).split('\n');
  const testo = [];
  let avviso = '';
  let ripeti = '';
  righe.forEach((r) => {
    if (/^Promemoria: /.test(r)) avviso = r.replace(/^Promemoria: /, '');
    else if (/^Ripeti: /.test(r)) ripeti = r.replace(/^Ripeti: /, '');
    else testo.push(r);
  });
  return { testo: testo.join('\n').trim(), avviso, ripeti };
}
// spunta "Fatto": conferma subito a vista (riga barrata), poi salva; se il salvataggio non
// riesce l elenco si ridisegna com era. Togliere la spunta riattiva il promemoria.
function _pmSpunta(inp, id) {
  const riga = inp.closest('.pm-item');
  if (inp.checked) {
    if (riga) riga.classList.add('pm-fatto', 'pm-appena-fatto');
    Promise.resolve(completaPromemoria(id)).finally(() => renderPromemoria());
  } else {
    if (riga) riga.classList.remove('pm-fatto');
    Promise.resolve(riattivaPromemoria(id)).finally(() => renderPromemoria());
  }
}
document.addEventListener('click', (e) => {
  // il menu "..." si chiude cliccando altrove
  document.querySelectorAll('details.pm-menu[open]').forEach((d) => {
    if (!d.contains(e.target)) d.removeAttribute('open');
  });
});
function renderPromemoria() {
  const data = getPromemoriaFiltrati();
  const el = document.getElementById('promemoria-list');
  if (!el) return;
  const oggi = oggiLocale();
  const admin = isAdmin();
  if (!data.length) {
    el.innerHTML =
      '<div class="empty-state"><p>Nessun promemoria</p><small>Crea un nuovo promemoria per assegnare compiti agli operatori</small></div>';
    return;
  }
  const dataIt = (d) => new Date(d + 'T12:00:00').toLocaleDateString('it-IT');
  el.innerHTML = data
    .map((p) => {
      const scaduto = !p.completata && p.data_scadenza < oggi;
      const prossimo =
        !p.completata && !scaduto && p.data_scadenza <= dataLocaleISO(new Date(Date.now() + 3 * 86400000));
      const stato = p.completata ? ' pm-fatto' : scaduto ? ' pm-scaduto' : prossimo ? ' pm-prossimo' : '';
      const chi =
        p.assegnato_a === 'tutti'
          ? 'Tutti'
          : (() => {
              // tanti destinatari: "7 persone" (elenco completo al passaggio del mouse)
              const l = String(p.assegnato_a || '')
                .split(',')
                .map((x) => x.trim())
                .filter(Boolean);
              return l.length > 3 ? l.length + ' persone' : l.join(', ');
            })();
      const desc = _pmDividiDescrizione(p.descrizione);
      const meta = [
        (scaduto ? 'Scaduto il ' : 'Scadenza ') + dataIt(p.data_scadenza),
        desc.avviso ? 'Avviso ' + desc.avviso : '',
        desc.ripeti ? 'Si ripete ' + desc.ripeti : '',
        'Creato da ' + (p.creato_da || 'Admin'),
      ].filter(Boolean);
      const titoloJs = escP(p.titolo);
      return (
        '<div class="scad-item pm-item' +
        stato +
        '" data-id="' +
        p.id +
        '"><label class="pm-spunta" title="' +
        (p.completata ? 'Fatto: togli la spunta per riattivarlo' : 'Segna come fatto') +
        '"><input type="checkbox"' +
        (p.completata ? ' checked' : '') +
        ' onchange="_pmSpunta(this,' +
        p.id +
        ')" aria-label="' +
        (p.completata ? 'Fatto, togli la spunta per riattivare: ' : 'Segna come fatto: ') +
        titoloJs +
        '"></label><div class="pm-corpo"><div class="pm-riga1"><strong class="pm-titolo">' +
        titoloJs +
        '</strong><span class="pm-chi' +
        (p.assegnato_a === 'tutti' ? ' pm-chi-tutti' : '') +
        '" title="' +
        escP(String(p.assegnato_a || '').replace(/,\s*/g, ', ')) +
        '">' +
        escP(chi) +
        '</span>' +
        (scaduto ? '<span class="pm-stato">Scaduto</span>' : '') +
        (p.completata
          ? '<span class="pm-fatto-da"><i class="icx icx-check"></i> Fatto da ' +
            escP(p.completata_da || '?') +
            (p.completata_at ? ' il ' + new Date(p.completata_at).toLocaleDateString('it-IT') : '') +
            '</span>'
          : '') +
        '</div>' +
        (desc.testo ? '<div class="pm-desc">' + esc(desc.testo) + '</div>' : '') +
        '<div class="pm-meta">' +
        meta.map(escP).join(' · ') +
        '</div></div><div class="pm-azioni">' +
        (p.completata
          ? '<button type="button" class="btn-act tipo" onclick="riattivaPromemoria(' + p.id + ')">Riattiva</button>'
          : '') +
        (admin
          ? '<details class="pm-menu"><summary class="btn-act" aria-label="Altre azioni: ' +
            titoloJs +
            '" title="Altre azioni"><i class="icx icx-altro"></i></summary><div class="pm-menu-lista" role="menu"><button type="button" role="menuitem" class="pm-menu-elimina" onclick="this.closest(\'details\').removeAttribute(\'open\');eliminaPromemoria(' +
            p.id +
            ')"><i class="icx icx-cestino"></i> Elimina promemoria</button></div></details>'
          : '') +
        '</div></div>'
      );
    })
    .join('');
}
function aggiornaPromemoriaBadge() {
  const op = getOperatore();
  const oggi = oggiLocale();
  const miei = promemoriaCache.filter(
    (p) => !p.completata && _promemoriaNelReparto(p) && _includeOpInCsv(p.assegnato_a, op),
  );
  const scaduti = miei.filter((p) => p.data_scadenza < oggi);
  const badge = document.getElementById('promemoria-badge');
  if (!badge) return;
  if (miei.length) {
    badge.style.display = 'inline';
    badge.textContent = miei.length;
    badge.style.background = scaduti.length ? 'var(--accent)' : 'var(--accent2)';
  } else {
    badge.style.display = 'none';
  }
}
// GIORNO DELL AVVISO di un promemoria (unica regola, usata anche dalla Home in consegna.js).
// La descrizione dice "Promemoria: 3 giorni prima alle 08:00" (dal 09/10), "1 giorno prima",
// la vecchia scrittura "3 giorno/i prima" oppure "il giorno stesso". Date locali, mai UTC.
function promemoriaDataAvviso(p) {
  const scad = (p && p.data_scadenza) || '';
  const m = ((p && p.descrizione) || '').match(/Promemoria: (\d+) giorn[oi](?:\/i)? prima/);
  if (m && /^\d{4}-\d{2}-\d{2}$/.test(scad)) {
    const d = new Date(scad + 'T12:00:00');
    d.setDate(d.getDate() - parseInt(m[1], 10));
    return dataLocaleISO(d);
  }
  // "il giorno stesso" o nessuna indicazione: il giorno della scadenza
  return scad;
}
function _getDataRemindGlobal(p) {
  return promemoriaDataAvviso(p);
}
function mostraPromemoriaLogin() {
  const op = getOperatore();
  if (!op) return;
  const oggi = oggiLocale();
  const miei = promemoriaCache.filter(
    (p) => !p.completata && _promemoriaNelReparto(p) && _includeOpInCsv(p.assegnato_a, op),
  );
  // Solo scaduti (data passata) + quelli il cui reminder è per oggi
  const scaduti = miei.filter((p) => p.data_scadenza < oggi);
  const reminderOggi = miei.filter((p) => {
    const dr = _getDataRemindGlobal(p);
    return dr <= oggi && p.data_scadenza >= oggi;
  });
  const lista = [...scaduti, ...reminderOggi];
  if (!lista.length) return;
  if (scaduti.length) {
    mostraNotifBanner(
      'promemoria',
      scaduti.length === 1 ? 'Promemoria scaduto' : 'Promemoria scaduti',
      scaduti.length +
        ' scadut' +
        (scaduti.length === 1 ? 'o' : 'i') +
        ': ' +
        scaduti
          .map((p) => p.titolo)
          .join(', ')
          .substring(0, 60),
      () => switchPage('promemoria'),
    );
    inviaNotifica(
      scaduti.length === 1 ? 'Promemoria scaduto' : 'Promemoria scaduti',
      scaduti.length +
        ' promemoria scadut' +
        (scaduti.length === 1 ? 'o' : 'i') +
        ': ' +
        scaduti
          .map((p) => p.titolo)
          .join(', ')
          .substring(0, 80),
    );
  } else if (reminderOggi.length) {
    mostraNotifBanner(
      'promemoria',
      'Promemoria',
      reminderOggi
        .map((p) => p.titolo)
        .join(', ')
        .substring(0, 60),
      () => switchPage('promemoria'),
    );
  }
  const mc = document.getElementById('note-modal-content');
  let html = '<h3 style="margin-bottom:4px">Promemoria</h3>';
  if (scaduti.length)
    html +=
      '<p style="color:var(--accent);font-size:var(--fs-md,.875rem);margin-bottom:12px;font-weight:600">' +
      scaduti.length +
      ' promemoria scadut' +
      (scaduti.length === 1 ? 'o' : 'i') +
      '!</p>';
  else
    html += '<p style="color:var(--muted);font-size:var(--fs-sm,.8125rem);margin-bottom:12px">Promemoria per oggi</p>';
  html += lista
    .map((p) => {
      const scaduto = p.data_scadenza < oggi;
      return (
        '<div style="background:var(--paper2);border-radius:3px;padding:12px;margin-bottom:8px;border-left:3px solid ' +
        (scaduto ? 'var(--accent)' : '#e67e22') +
        '"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:12px;margin-bottom:4px"><strong>' +
        escP(p.titolo) +
        '</strong><span style="font-size:var(--fs-sm,.8125rem);color:' +
        (scaduto ? 'var(--accent)' : 'var(--c-arancio,#e67e22)') +
        ';font-weight:600">' +
        new Date(p.data_scadenza + 'T12:00:00').toLocaleDateString('it-IT') +
        '</span></div>' +
        (p.descrizione
          ? '<div style="font-size:var(--fs-md,.875rem);color:var(--muted)">' +
            esc(promemoriaTestoLeggibile(p.descrizione)) +
            '</div>'
          : '') +
        '</div>'
      );
    })
    .join('');
  html +=
    '<div class="pwd-modal-btns"><button class="btn-modal-ok" onclick="document.getElementById(\'note-modal\').classList.add(\'hidden\');switchPage(\'promemoria\')">Vedi tutti</button><button class="btn-modal-cancel" onclick="document.getElementById(\'note-modal\').classList.add(\'hidden\')">Chiudi</button></div>';
  mc.innerHTML = html;
  document.getElementById('note-modal').classList.remove('hidden');
}

// ========================
// COSTI MAISON
// ========================
let _maisonFpInit = false;
function initMaisonFlatpickr() {
  if (_maisonFpInit || !window.flatpickr) return;
  _maisonFpInit = true;
  const o = {
    locale: 'it',
    dateFormat: 'Y-m-d',
    altInput: true,
    altFormat: 'd/m/Y',
    allowInput: false,
    onChange: () => renderMaisonDashboard(),
  };
  flatpickr('#maison-filt-dal', o);
  flatpickr('#maison-filt-al', o);
  _initNascitaInput('maison-budget-nascita');
  flatpickr('#maison-man-data', {
    locale: 'it',
    dateFormat: 'Y-m-d',
    altInput: true,
    altFormat: 'd/m/Y',
    allowInput: false,
    defaultDate: getGiornataCasino(),
  });
  flatpickr('#regalo-data', {
    locale: 'it',
    dateFormat: 'Y-m-d',
    altInput: true,
    altFormat: 'd/m/Y',
    allowInput: false,
  });
}
function _trovaNomeSimileMaison(nome) {
  const nomi = [
    ...new Set(
      getMaisonReparto()
        .map((r) => r.nome)
        .concat(getBudgetReparto().map((b) => b.nome)),
    ),
  ];
  const nl = nome.toLowerCase();
  const nlNoSp = nl.replace(/\s/g, '');
  const exact = nomi.find((n) => n.toLowerCase() === nl);
  if (exact) return { nome: exact, tipo: 'esatto' };
  // Match senza spazi (Delledonne = Delle Donne)
  for (const n of nomi) {
    if (n.toLowerCase().replace(/\s/g, '') === nlNoSp) return { nome: n, tipo: 'simile' };
  }
  // Levenshtein RIMOSSO su richiesta utente: causava falsi positivi tipo Sala→Sula, Erba→Urba.
  // Cognomi corti non possono essere corretti via fuzzy senza errori.
  // Restano: match esatto, senza spazi, contenuto parziale, cognome, any-token.
  // Contenuto parziale
  for (const n of nomi) {
    if (
      nl.length >= 4 &&
      (n.toLowerCase().includes(nl) || nl.includes(n.toLowerCase())) &&
      Math.abs(n.length - nome.length) <= 3
    )
      return { nome: n, tipo: 'simile' };
  }
  // Match cognome (primo token): "Leccese" → "Leccese Pietro". Solo se e' stata scritta UNA
  // parola (23/10/2026): con piu parole il primo cognome uguale non basta ("Qa-B D'Angelo Spesa"
  // proponeva "Qa-B Tre", "Porcello Bruno" proponeva "Porcello Angelo")
  // Si propone solo un cliente UNICO (riverifica B-N1): «Porcello» con Porcello Angelo e
  // Porcello Bruno proponeva il primo trovato; ora risponde 'ambiguo' con l elenco
  const _cognome = nl.trim().split(/\s+/)[0];
  const _unaParola = nl.trim().split(/\s+/).length === 1;
  const _unico = (trovati) =>
    trovati.length === 1
      ? { nome: trovati[0], tipo: 'simile' }
      : trovati.length
        ? { nome: null, tipo: 'ambiguo', nomi: trovati }
        : null;
  if (_unaParola && _cognome.length >= 3) {
    const r = _unico(nomi.filter((n) => n.toLowerCase().split(/\s+/)[0] === _cognome));
    if (r) return r;
  }
  // Match su qualsiasi token: "Baroni" → "Micheli Baroni Cristina"
  if (_unaParola && _cognome.length >= 3) {
    const r = _unico(nomi.filter((n) => n.toLowerCase().split(/\s+/).includes(_cognome)));
    if (r) return r;
  }
  return null;
}
// nome scritto che corrisponde a piu clienti: si sceglie dall elenco o si lascia com e scritto
// (null = annullato)
async function _maisonScegliTraSimili(scritto, nomi) {
  const r = await chiediModulo(
    '"' + scritto + '" corrisponde a più clienti. Quale?',
    [
      {
        titolo: 'Cliente',
        campi: [
          {
            id: 'n',
            tipo: 'scelta',
            opzioni: nomi
              .map((n) => ({ valore: n, etichetta: n }))
              .concat([{ valore: '__come_scritto__', etichetta: 'Nessuno: lascia "' + scritto + '" come scritto' }]),
          },
        ],
      },
    ],
    { titolo: 'Nome da chiarire', ok: 'Conferma' },
  );
  if (!r || !r.n) return null;
  return r.n === '__come_scritto__' ? scritto : r.n;
}
// Valori CHF dei buoni Maison · personalizzabili da admin in Impostazioni (chiave 'buono_valori')
let BUONO_VALORI = { BU: 15, BL: 40, CG: 80, WL: 40 };
// TIPI DI BUONO personalizzabili (admin, Impostazioni > Maison): sigla, nome, valore,
// attivo, parole chiave per riconoscerlo nel file importato. La SIGLA non si cambia
// dopo l uso (e scritta nelle registrazioni passate); il nome si puo rinominare; un
// tipo non piu usato si disattiva (resta leggibile nello storico).
const BUONI_TIPI_BASE = [
  { codice: 'BU', nome: 'Buono Unico', valore: 15 },
  { codice: 'BL', nome: 'Buono Lounge', valore: 40 },
  { codice: 'CG', nome: 'Coupon Gourmet', valore: 80 },
  { codice: 'WL', nome: 'Welcome Lounge', valore: 40 },
];
let BUONI_TIPI = BUONI_TIPI_BASE.map((t) => Object.assign({ attivo: true, parole: '', inventario: true }, t));
// TOGLI DALL INVENTARIO (09/12/2026): i buoni veri (BU, BL, CG, WL...) escono dall inventario
// quando si danno; le voci senza buono di carta (Maison Unico, Maison Lounge e quelle che
// l amministratore aggiunge con la spunta spenta) hanno un valore ma non toccano l inventario
function buonoInInventario(cod) {
  const t = BUONI_TIPI.find((x) => x.codice === cod);
  return !t || t.inventario !== false;
}
// tutti = anche i disattivati (servono per leggere lo storico). I tipi attivi si
// possono limitare ad alcuni settori (t.settori, es. ['tavoli']; vuoto = tutti):
// nei menu del settore aperto compaiono solo i suoi (v368)
function buonoNelSettore(t, rep) {
  const r = rep || (typeof currentReparto !== 'undefined' ? currentReparto : 'slots');
  return !Array.isArray(t.settori) || !t.settori.length || t.settori.includes(r);
}
function buoniTipi(tutti) {
  return tutti ? BUONI_TIPI : BUONI_TIPI.filter((t) => t.attivo !== false && buonoNelSettore(t));
}
function buoniCodici(tutti) {
  return buoniTipi(tutti).map((t) => t.codice);
}
function buonoNome(cod) {
  const t = BUONI_TIPI.find((x) => x.codice === cod);
  return t ? t.nome : cod || '';
}
// "2 BU", "3BL", "1 XX" nelle note: quantita e sigla (tutte le sigle, anche disattivate)
function _buoniEsc(x) {
  return String(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
function buonoRegexQta(globale) {
  const cod = buoniCodici(true)
    .slice()
    .sort((a, b) => b.length - a.length)
    .map(_buoniEsc)
    .join('|');
  return new RegExp('(\\d+)\\s*(' + cod + ')' + (globale ? '\\b' : ''), globale ? 'gi' : 'i');
}
// colore del distintivo del buono: i quattro storici come prima, gli altri da una tavolozza
function buonoColore(cod) {
  const base = { BU: '#e67e22', BL: '#2c6e49', CG: '#8e44ad', WL: '#2980b9' };
  if (base[cod]) return base[cod];
  const extra = ['#b5651d', '#1a7a6d', '#7b2d8b', '#c0392b', '#5a6b7a', '#8b6914'];
  const i = BUONI_TIPI.findIndex((t) => t.codice === cod);
  return i >= 0 ? extra[i % extra.length] : 'var(--muted)';
}
// la quantita con la sigla, per toglierla da una nota ("2 BU")
function buonoRegexTogli() {
  const cod = buoniCodici(true)
    .slice()
    .sort((a, b) => b.length - a.length)
    .map(_buoniEsc)
    .join('|');
  return new RegExp('\\d*\\s*(' + cod + ')\\b', 'gi');
}
// colonne dei buoni in tabelle ed export: i tipi attivi, piu quelli disattivati (o
// sconosciuti) che compaiono nelle righe, cosi lo storico resta leggibile
function buoniColonne(righe) {
  const presenti = new Set((righe || []).map((r) => r.tipo_buono).filter(Boolean));
  return buoniTipi(true)
    .filter((t) => t.attivo !== false || presenti.has(t.codice))
    .map((t) => t.codice)
    .concat([...presenti].filter((c) => !BUONI_TIPI.some((t) => t.codice === c)));
}
// configurazione salvata (chiave buono_valori): { BU: 15, ..., _tipi: [{codice, nome, attivo, parole,
// settori, inventario}] }
function _buoniDaImpostazione(bv) {
  if (!bv || typeof bv !== 'object') return;
  const meta = Array.isArray(bv._tipi) ? bv._tipi : null;
  if (meta) {
    BUONI_TIPI = meta
      .filter((t) => t && t.codice)
      .map((t) => ({
        codice: String(t.codice).toUpperCase(),
        nome: t.nome || t.codice,
        valore: parseFloat(bv[String(t.codice).toUpperCase()]) || 0,
        attivo: t.attivo !== false,
        parole: t.parole || '',
        settori: Array.isArray(t.settori) && t.settori.length ? t.settori.slice() : null,
        inventario: t.inventario !== false,
      }));
  } else {
    BUONI_TIPI.forEach((t) => {
      if (bv[t.codice] != null) t.valore = parseFloat(bv[t.codice]) || t.valore;
    });
  }
  BUONO_VALORI = {};
  BUONI_TIPI.forEach((t) => (BUONO_VALORI[t.codice] = t.valore));
  if (typeof buoniRiempiSelect === 'function') buoniRiempiSelect();
}
// <option> dei buoni: formato 'codice' (BU), 'nome' (Buono Unico) o 'entrambi' (BU · Buono Unico);
// soloInventario: solo i buoni veri (menu dell Inventario: Maison Unico/Lounge non ci sono)
function buoniOpzioniHtml(selezionato, formato, soloInventario) {
  const tipi = buoniTipi(false).filter((t) => !soloInventario || t.inventario !== false);
  // un valore gia salvato con un tipo disattivato resta selezionabile
  if (selezionato && !tipi.some((t) => t.codice === selezionato)) {
    const t = BUONI_TIPI.find((x) => x.codice === selezionato);
    tipi.push(t || { codice: selezionato, nome: selezionato });
  }
  return tipi
    .map(
      (t) =>
        '<option value="' +
        escP(t.codice) +
        '"' +
        (t.codice === selezionato ? ' selected' : '') +
        '>' +
        escP(formato === 'nome' ? t.nome : formato === 'entrambi' ? t.codice + ' · ' + t.nome : t.codice) +
        '</option>',
    )
    .join('');
}
// riempie i menu dei buoni della pagina (select.sel-buono): la prima opzione (Normale,
// Tutti, Seleziona...) resta, il resto si rifa dalla configurazione
function buoniRiempiSelect() {
  if (typeof document === 'undefined') return;
  document.querySelectorAll('select.sel-buono').forEach((sel) => {
    const val = sel.value;
    const prime = [...sel.options]
      .filter((o) => o.dataset.fissa === '1')
      .map((o) => o.outerHTML)
      .join('');
    sel.innerHTML = prime + buoniOpzioniHtml(val, sel.dataset.formato || 'codice', sel.dataset.inventario === '1');
    sel.value = val;
  });
  // le categorie dei clienti Maison seguono i tipi di buono del settore (maison-budget.js)
  if (typeof maisonCatRiempiSelect === 'function') maisonCatRiempiSelect();
}
buoniRiempiSelect();
// Ripartisce il costo di una riga Maison fra piu' nomi. Regola unica per import Excel,
// form manuale e righe vecchie "A / B": chi ha un buono paga qty x valore (mai oltre il costo
// della riga), il resto va a chi non ha buono; se tutti hanno un buono il resto si divide fra
// tutti. Le quote sono in centesimi e l'ultima prende la differenza, cosi' la somma e' ESATTA.
// Prima la quantita' veniva ricavata dal costo dell'intera riga (ceil(costo/valore)) e chi
// aveva il buono si prendeva tutto: "Aili BL / Bertaggia" 360 CHF dava Aili 9 BL e 360, Bertaggia 0.
// nomi: [{nome, tipoBuono, qty, tipi?:[{tipo, qty}]}] · valoreBuono(tipo) ritorna il CHF del buono
function _ripartisciCostoBuoni(costoRiga, nomi, valoreBuono) {
  if (!nomi || !nomi.length) return [];
  const totale = Math.round((parseFloat(costoRiga) || 0) * 100);
  let residuo = totale;
  const quote = nomi.map((n) => {
    const tipi =
      n.tipi && n.tipi.length
        ? n.tipi
        : n.tipoBuono
          ? [{ tipo: n.tipoBuono, qty: Math.max(1, parseInt(n.qty) || 1) }]
          : [];
    let costoBuoni = 0;
    tipi.forEach((t) => {
      const val = Math.round((parseFloat(valoreBuono(t.tipo)) || 0) * 100);
      const c = Math.min(val * Math.max(1, parseInt(t.qty) || 1), residuo);
      costoBuoni += c;
      residuo -= c;
    });
    const haBuono = tipi.some((t) => (parseFloat(valoreBuono(t.tipo)) || 0) > 0);
    return {
      nome: n.nome,
      tipoBuono: n.tipoBuono || (tipi[0] && tipi[0].tipo) || null,
      qty: tipi.length ? tipi.reduce((s, t) => s + Math.max(1, parseInt(t.qty) || 1), 0) : 0,
      tipi,
      haBuono,
      costo: costoBuoni,
    };
  });
  const destinatari = quote.filter((q) => !q.haBuono);
  const beneficiari = destinatari.length ? destinatari : quote;
  const base = Math.floor(residuo / beneficiari.length);
  beneficiari.forEach((q) => {
    q.costo += base;
  });
  beneficiari[beneficiari.length - 1].costo += residuo - base * beneficiari.length;
  return quote.map((q) => Object.assign({}, q, { costo: q.costo / 100 }));
}
// Persone (px) divise fra n nomi: parte intera a tutti, resto all'ultimo, mai meno di 1 a testa
// (prima Math.round(px/n) per ognuno gonfiava il totale: 3 px su 2 nomi diventavano 4)
function _ripartisciPx(px, n) {
  const tot = parseInt(px) || 0;
  if (n <= 0) return [];
  if (tot < n) return Array(n).fill(1);
  const base = Math.floor(tot / n);
  const out = Array(n).fill(base);
  out[n - 1] += tot - base * n;
  return out;
}
// NUMERO DI BUONI PROPOSTO DA SOLO (come fino a settembre 2026, richiesta del titolare 16/10):
// importo diviso il valore del buono, arrotondato in su (si supera il valore = un buono in
// piu': 30 CHF con BU da 15 = 2, 31 = 3). Calcolo in centesimi, cosi' 45/15 resta 3.
// Riga con piu' nomi ("A / B"): il buono e' del primo nome e non puo' superare le sue persone,
// altrimenti "Aili BL / Bertaggia" 360 CHF darebbe 9 BL ad Aili e 0 CHF a Bertaggia (il motivo
// per cui il 24/09 il calcolo era stato tolto del tutto). null = niente da proporre.
function _buoniAutoQty(importo, valore, nNomi, pxPrimo) {
  const imp = Math.round((parseFloat(importo) || 0) * 100);
  const val = Math.round((parseFloat(valore) || 0) * 100);
  if (imp <= 0 || val <= 0) return null;
  let q = Math.ceil(imp / val);
  if ((parseInt(nNomi) || 1) > 1) q = Math.min(q, Math.max(1, parseInt(pxPrimo) || 1));
  return Math.max(1, q);
}
// Il budget Maison e' mensile ("CHF/mese"): lo speso si confronta con il MESE CORRENTE
// (o con l'anno corrente dove l'utente lo sceglie, budget x12). Un'unica funzione per lista
// Budget, alert, Home e dashboard: prima ogni schermata usava un periodo diverso.
function _righePerBudget(nome, periodo) {
  const now = new Date();
  const prefisso =
    periodo === 'anno'
      ? String(now.getFullYear())
      : now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
  const nl = (nome || '').toLowerCase();
  return getMaisonRepartoExpanded().filter(
    (r) => r.nome.toLowerCase() === nl && (r.data_giornata || '').startsWith(prefisso),
  );
}
function _spesoPerBudget(nome, periodo) {
  return _righePerBudget(nome, periodo).reduce((s, r) => s + parseFloat(r.costo || 0), 0);
}
// Cancellazioni/aggiornamenti per settore sul DB: le righe vecchie hanno reparto_dip NULL e
// l'app le considera 'slots' (vedi getMaisonReparto), quindi per slots vanno toccate anche quelle
function _filtriReparto(filtro) {
  const base = filtro ? filtro + '&' : '';
  const out = [base + 'reparto_dip=eq.' + currentReparto];
  if (currentReparto === 'slots') out.push(base + 'reparto_dip=is.null');
  return out;
}
async function _secDelReparto(table, filtro) {
  for (const f of _filtriReparto(filtro)) await secDel(table, f);
}
async function _secPatchReparto(table, filtro, data) {
  for (const f of _filtriReparto(filtro)) await secPatch(table, f, data);
}
function _contaBuoni(righe, tipo) {
  return righe.filter((r) => r.tipo_buono === tipo).reduce((s, r) => s + _contaBuoniFromNote(r), 0);
}
function _parseMaisonNome(raw) {
  let nome = raw.trim(),
    tipoBuono = null,
    note = '',
    isSeven = false;
  const tipiBuono = []; // Array di {tipo, qty} per righe con più tipi
  // 0. Rimuovi info prezzo tra parentesi: (CHF 202.15 + CHF 50.40), (chf..), ecc.
  nome = nome.replace(/\([^)]*(?:chf|fr\.?)[^)]*\)/gi, '').trim();
  // 0b. Rimuovi "del DD.MM.YYYY" o "del DD/MM" alla fine (es. "Degustazione Giapponese del 14.02.2026")
  nome = nome.replace(/\s+del\s+\d{1,2}[.\/]\d{1,2}(?:[.\/]\d{2,4})?\s*$/i, '').trim();
  // 1. Estrai note tra parentesi (quelle rimaste dopo step 0)
  const pMatch = nome.match(/\(([^)]+)\)/);
  if (pMatch) {
    note = pMatch[1].trim();
    nome = nome.replace(pMatch[0], '').trim();
  }
  // 2. SEVEN · qualsiasi variante (seven, Seven, SEVEN, attaccato, separato) · cerca anche in note
  if (/seven/i.test(nome) || /seven/i.test(note) || /\(se\b/i.test(raw)) {
    isSeven = true;
    nome = nome.replace(/seven/gi, '').trim();
  }
  // 3. WELCOME LOUNGE · cerca in nome, note e raw
  const _checkWL = nome + ' ' + note + ' ' + raw;
  const _wlM = (nome + ' ' + note).match(/(\d*)\s*(?:welcome\s*lounge|w\.?\s*lounge|\bw\.?\s*l\.?\b)/i);
  if (_wlM || /welcome\s*lounge|w\.?\s*lounge|\bw\.?\s*l\.?\b/i.test(_checkWL)) {
    const _wlQty = _wlM && _wlM[1] ? parseInt(_wlM[1]) : 1;
    tipiBuono.push({ tipo: 'WL', qty: _wlQty, scritta: !!(_wlM && _wlM[1]) });
    if (!tipoBuono) tipoBuono = 'WL';
    note = (note ? note + ', ' : '') + 'Welcome Lounge';
    nome = nome.replace(/\d*\s*(?:welcome\s*lounge|w\.?\s*lounge|\bw\.?\s*l\.?\b)/gi, '').trim();
  }
  // 4. COUPON GOURMET · cerca in nome, note e raw
  const _checkCG = nome + ' ' + note;
  const _cgM = (nome + ' ' + note).match(
    /(\d*)\s*(?:\b(?:coupon[ea]?|cpupon|cupon|coup|cena|buono|b\.?)\s*)*(?:gou?r?met|gouret|gourme\w?t?)\b/i,
  );
  if (_cgM || /gou?r?met|gouret|gourme\w?t?\b/i.test(_checkCG)) {
    const _cgQty = _cgM && _cgM[1] ? parseInt(_cgM[1]) : 1;
    tipiBuono.push({ tipo: 'CG', qty: _cgQty || 1, scritta: !!(_cgM && _cgM[1]) });
    if (!tipoBuono) tipoBuono = 'CG';
    note = (note ? note + ', ' : '') + 'C. Gourmet';
    nome = nome
      .replace(
        /\d*\s*(?:\b(?:coupon[ea]?|cpupon|cupon|coup|cena|buono|b\.?)\s*)*(?:gou?r?met|gouret|gourme\w?t?)\b/gi,
        '',
      )
      .trim();
  }
  // 5. COUPON (senza gourmet) · coupon omaggio, coup, ecc.
  if (!tipoBuono) {
    const coupM = nome.match(/\b(coupon\s*\S*|coup)\b/gi);
    if (coupM) {
      note = (note ? note + ', ' : '') + coupM[0].trim();
      nome = nome.replace(coupM[0], '').trim();
    }
  }
  // 6. BU · qualsiasi variante
  const buM = nome.match(/\s*\+?\s*(\d*)\s*b\.?\s*u(?:nico)?\b/i);
  if (buM) {
    const _buQty = buM[1] ? parseInt(buM[1]) : 1;
    tipiBuono.push({ tipo: 'BU', qty: _buQty || 1, scritta: !!buM[1] });
    if (!tipoBuono) tipoBuono = 'BU';
    note = (note ? note + ', ' : '') + (_buQty || 1) + 'BU';
    nome = nome.replace(buM[0], '').trim();
  }
  // 7. BL · qualsiasi variante
  const blM = nome.match(/\s*\+?\s*(\d*)\s*b\.?\s*l+(?:ounge)?\b/i);
  if (blM) {
    const _blQty = blM[1] ? parseInt(blM[1]) : 1;
    tipiBuono.push({ tipo: 'BL', qty: _blQty || 1, scritta: !!blM[1] });
    if (!tipoBuono) tipoBuono = 'BL';
    note = (note ? note + ', ' : '') + (_blQty || 1) + 'BL';
    nome = nome.replace(blM[0], '').trim();
  }
  // 7b. TIPI DI BUONO AGGIUNTI in Impostazioni: la sigla con la quantita ("2 XX") o
  //     una delle parole chiave scritte per quel tipo
  buoniTipi(true)
    .filter((t) => !BUONI_TIPI_BASE.some((b) => b.codice === t.codice))
    .forEach((t) => {
      const parole = [t.codice]
        .concat(
          String(t.parole || '')
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean),
        )
        .map(_buoniEsc)
        .join('|');
      const re = new RegExp('\\s*\\+?\\s*(\\d*)\\s*\\b(?:' + parole + ')\\b', 'i');
      const mNome = nome.match(re);
      const mT = mNome || note.match(re);
      if (!mT) return;
      const q = mT[1] ? parseInt(mT[1]) : 1;
      tipiBuono.push({ tipo: t.codice, qty: q || 1, scritta: !!mT[1] });
      if (!tipoBuono) tipoBuono = t.codice;
      // trovato nel nome: si toglie da li e si scrive nella nota; gia nella nota: resta com e
      if (mNome) {
        note = (note ? note + ', ' : '') + (q || 1) + t.codice;
        nome = nome.replace(mNome[0], '').trim();
      }
    });
  // 8. Note aggiuntive: direzione, pranzo, GD
  const noteM = nome.match(/\b(direzione|pranzo\s*\w*|GD)\b/gi);
  if (noteM) {
    note = (note ? note + ', ' : '') + noteM.join(', ');
    noteM.forEach((m) => {
      nome = nome.replace(new RegExp(m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '');
    });
    nome = nome.trim();
  }
  // 9. Pulizia: numeri isolati, +, virgolette, punti finali, "gruppo", e keyword buono rimaste
  nome = nome
    .replace(/\b\d+\b/g, '')
    .replace(/\+/g, '')
    .replace(/["''""«»]/g, '')
    .replace(/\.{2,}/g, '')
    .replace(/\.\s*$/, '')
    .trim();
  // Rimuovi keyword tipo buono rimaste nel nome (coupon, cena, gourmet, welcome, lounge, bl, bu, ecc.) incluso numeri attaccati
  nome = nome
    .replace(
      /\d*(coupon[ea]?|cpupon|cupon|coup|cena|gourmet|gouret|gourme\w*|welcome|lounge|buono|b\.?u\.?|b\.?l\.?)\b/gi,
      '',
    )
    .trim();
  nome = nome.replace(/^gruppo\s+/i, '').trim();
  nome = nome.replace(/\s{2,}/g, ' ').trim();
  // 10. Se resta solo keyword → vuoto
  if (
    /^(coupon|gourmet|cena|pranzo|coup|direzione|gd|cupon|cpupon|welcome|lounge|gruppo|seven|buono|unico)$/i.test(nome)
  )
    nome = '';
  return { nome: nome ? capitalizzaNome(nome) : '', tipoBuono, tipiBuono, note, isSeven };
}
async function caricaMaisonFile(input, forzaSostituisci) {
  if (!(await assicuraLibreria('xlsx'))) return;
  const file = input.files[0];
  if (!file && !forzaSostituisci) return;
  if (forzaSostituisci && window._maisonPendingFile) {
    /* usa file pendente */
  } else {
    window._maisonPendingFile = file;
  }
  const f = window._maisonPendingFile;
  if (!f) return;
  const status = document.getElementById('maison-upload-status');
  status.textContent = 'Lettura file...';
  try {
    const XLSX = window.XLSX;
    if (!XLSX) {
      toast('Libreria XLSX non caricata');
      status.textContent = '';
      return;
    }
    const buf = await f.arrayBuffer();
    const wb = XLSX.read(buf);
    // --- Pre-scan: disambiguazione nomi con cognome multiplo ---
    if (!window._maisonDisambigua) window._maisonDisambigua = {};
    if (!forzaSostituisci || !window._maisonDisambiguaDone) {
      const _budgetList = getBudgetReparto();
      const _cognomeBudgetMap = {};
      _budgetList.forEach((b) => {
        const cog = b.nome.toLowerCase().split(/\s+/)[0];
        if (!_cognomeBudgetMap[cog]) _cognomeBudgetMap[cog] = [];
        _cognomeBudgetMap[cog].push(b);
      });
      // Raccogli tutti i nomi dal file
      const _allFileNames = new Set();
      for (const sheetName of wb.SheetNames) {
        const dm = sheetName.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/);
        if (!dm) continue;
        const sdata = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: '' });
        let sRow = -1;
        for (let i = 0; i < Math.min(sdata.length, 5); i++) {
          const row = sdata[i];
          if (
            row.some((c) => String(c).toLowerCase().includes('cognome') || String(c).toLowerCase().includes('costo'))
          ) {
            sRow = i + 1;
            break;
          }
        }
        if (sRow === -1) sRow = 3;
        for (let i = sRow; i < sdata.length; i++) {
          const rn = String(sdata[i][0] || '').trim();
          if (!rn) continue;
          rn.split(/\s*\/\s*/).forEach((nr) => {
            const p = _parseMaisonNome(nr);
            if (p.nome && !p.isSeven) _allFileNames.add(p.nome);
          });
        }
      }
      // Controlla ambiguità
      const _ambigui = {};
      _allFileNames.forEach((nome) => {
        const nl = nome.toLowerCase();
        const cog = nl.split(/\s+/)[0];
        if (cog.length < 3) return;
        // Già nome completo che matcha esattamente? No disambigua
        if (_budgetList.find((b) => b.nome.toLowerCase() === nl)) return;
        // Già disambiguato in precedenza? Skip
        if (window._maisonDisambigua[cog]) return;
        const matches = _cognomeBudgetMap[cog];
        if (matches && matches.length > 1) {
          _ambigui[cog] = { fileName: nome, matches: matches };
        }
      });
      if (Object.keys(_ambigui).length > 0) {
        // Mostra modal disambiguazione
        const _catLabelsD = maisonCatMappa('label');
        const _catColorsD = maisonCatMappa('colore');
        let mHtml = '<h3>Nomi ambigui trovati</h3><div style="max-height:60vh;overflow-y:auto;text-align:left">';
        Object.entries(_ambigui).forEach(([cog, info]) => {
          mHtml += '<div style="margin-bottom:16px;padding:10px;background:var(--paper2);border-radius:4px">';
          mHtml +=
            '<div style="font-weight:600;margin-bottom:8px">&laquo;' +
            escP(info.fileName) +
            '&raquo; &rarr; ' +
            info.matches.length +
            ' clienti:</div>';
          info.matches.forEach((b, idx) => {
            const catLabel = b.categoria ? _catLabelsD[b.categoria] || '' : '-';
            const catColor = b.categoria ? _catColorsD[b.categoria] || 'var(--muted)' : 'var(--muted)';
            const badge =
              '<span class="mini-badge" style="background:' +
              catColor +
              ';margin-left:6px;font-size:var(--fs-sm,.8125rem)">' +
              escP(catLabel) +
              '</span>';
            mHtml +=
              '<label style="display:block;padding:4px 0 4px 8px;cursor:pointer"><input type="radio" name="disamb_' +
              escP(cog) +
              '" value="' +
              escP(b.nome) +
              '" ' +
              (idx === 0 ? 'checked' : '') +
              ' style="margin-right:8px">' +
              escP(b.nome) +
              badge +
              '</label>';
          });
          mHtml += '</div>';
        });
        mHtml +=
          '</div><div class="pwd-modal-btns" style="margin-top:12px"><button class="btn-modal-ok" id="disamb-continua-btn">Continua importazione</button></div>';
        const modalBox = document.getElementById('pwd-modal-content');
        modalBox.innerHTML = mHtml;
        document.getElementById('pwd-modal').classList.remove('hidden');
        // Aspetta click su "Continua importazione"
        const continua = await new Promise((resolve) => {
          // chiusa senza "Continua" (clic fuori, Esc): l importazione si ferma
          pwdModalSeAnnullata(() => resolve(false));
          document.getElementById('disamb-continua-btn').onclick = function () {
            // Salva selezioni
            Object.keys(_ambigui).forEach((cog) => {
              const sel = document.querySelector('input[name="disamb_' + cog + '"]:checked');
              if (sel) window._maisonDisambigua[cog] = sel.value;
            });
            document.getElementById('pwd-modal').classList.add('hidden');
            resolve(true);
          };
        });
        if (!continua) {
          status.textContent = '';
          toast('Importazione annullata');
          return;
        }
        window._maisonDisambiguaDone = true;
      }
    }
    // --- Fine pre-scan disambiguazione ---
    let totalRows = 0,
      warnings = [],
      giorniNuovi = 0,
      giorniSaltati = [],
      giorniFalliti = [],
      giorniSostituiti = 0,
      sevenCount = 0,
      dupCount = 0;
    // Rileva giorni già presenti nel DB
    const giorniEsistenti = new Set(getMaisonReparto().map((r) => r.data_giornata));
    // giorni a cui la cancellazione automatica ha gia tolto i nomi (09/12/2026): non si
    // reimportano mai, neanche con «sostituisci». I loro buoni sono gia contati nella scheda
    // dei clienti e nei Totali del mese: reimportati, i buoni del mese conterebbero due volte
    // e i nomi tornerebbero dopo la cancellazione per privacy
    // giorni gia senza nomi (Costi Maison o Seven nelle Spese extra): non si reimportano
    const giorniSenzaNomi = new Set(
      getMaisonAnonReparto()
        .map((r) => r.data_giornata)
        .concat(
          getSpeseAnonReparto()
            .filter((r) => r.luogo === 'Ristorante Seven')
            .map((r) => r.data_spesa),
        ),
    );
    const giorniChiusiPrivacy = [];
    for (const sheetName of wb.SheetNames) {
      const dm = sheetName.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/);
      if (!dm) continue;
      const dataGiornata = dm[3] + '-' + dm[2].padStart(2, '0') + '-' + dm[1].padStart(2, '0');
      const data = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: '' });
      // Controlla se ci sono dati nel foglio
      let startRow = -1;
      for (let i = 0; i < Math.min(data.length, 5); i++) {
        const row = data[i];
        if (row.some((c) => String(c).toLowerCase().includes('cognome') || String(c).toLowerCase().includes('costo'))) {
          startRow = i + 1;
          break;
        }
      }
      if (startRow === -1) startRow = 3;
      let hasDati = false;
      for (let i = startRow; i < data.length; i++) {
        const rn = String(data[i][0] || '').trim();
        const px = parseInt(data[i][1]) || 0;
        const co = parseFloat(String(data[i][2]).replace(',', '.')) || 0;
        if (rn && (px || co)) {
          hasDati = true;
          break;
        }
      }
      if (!hasDati) continue;
      if (giorniSenzaNomi.has(dataGiornata)) {
        giorniChiusiPrivacy.push(new Date(dataGiornata + 'T12:00:00').toLocaleDateString('it-IT'));
        continue;
      }
      // Se giorno già esiste e non forzato → salta
      if (giorniEsistenti.has(dataGiornata) && !forzaSostituisci) {
        giorniSaltati.push(new Date(dataGiornata + 'T12:00:00').toLocaleDateString('it-IT'));
        continue;
      }
      if (giorniEsistenti.has(dataGiornata)) {
        giorniSostituiti++;
      } else {
        giorniNuovi++;
      }
      // Le righe del giorno si raccolgono e poi SOSTITUISCONO quelle del giorno in un colpo
      // solo (secSostituisci): prima si cancellava il giorno e si inseriva riga per riga, e
      // con la rete caduta a meta il giorno restava vuoto o a meta con "N righe importate"
      const righeCosti = [];
      const righeSeven = [];
      // Parsing righe
      const _giornoDuplicati = new Set();
      for (let i = startRow; i < data.length; i++) {
        const row = data[i];
        const rawNome = String(row[0] || '').trim();
        if (!rawNome) continue;
        const px = parseInt(row[1]) || 0;
        const costo = parseFloat(String(row[2]).replace(',', '.')) || 0;
        if (!px && !costo) continue;
        if (!rawNome && costo) continue;
        const nomiRaw = rawNome.split(/\s*\/\s*/);
        // Parsa tutti i nomi e conta quelli non-Seven
        const parsedAll = nomiRaw.map((nr) => _parseMaisonNome(nr));
        const nNomiNoSeven = parsedAll.filter((p) => !p.isSeven && p.nome).length;
        const nNomi = nNomiNoSeven || 1;
        const rigaHaSeven = parsedAll.some((p) => p.isSeven);
        // Numero di buoni non scritto nel file ("Rossi BL" e non "Rossi 2BL"), riga con un solo
        // nome e un solo tipo: si ricava dal costo come fino al 24/09 (_buoniAutoQty, 80 CHF con
        // BL da 40 = 2BL). Un numero scritto nel file vale sempre, anche 1. Con piu' nomi resta
        // quello scritto (default 1): ricavarlo dal costo dell intera riga dava 9 BL a chi ne
        // aveva usato uno solo (vedi _ripartisciCostoBuoni).
        if (nNomiNoSeven === 1 && !rigaHaSeven)
          parsedAll.forEach((p) => {
            if (!p.nome || p.isSeven || !p.tipiBuono || p.tipiBuono.length !== 1 || p.tipiBuono[0].scritta) return;
            const tb = p.tipiBuono[0];
            const q = _buoniAutoQty(costo, BUONO_VALORI[tb.tipo], 1, px);
            if (!q || q === tb.qty) return;
            const prima = tb.qty + tb.tipo;
            tb.qty = q;
            // la nota porta il numero ("2BL") letto da conteggi e pareggio buoni
            const reN = new RegExp('(^|[\\s,])' + _buoniEsc(prima) + '(?![A-Za-z0-9])', 'i');
            p.note = reN.test(p.note || '')
              ? p.note.replace(reN, (m, a) => a + q + tb.tipo)
              : q + tb.tipo + (p.note ? ', ' + p.note : '');
          });
        // Quote di costo e persone per i nomi non-Seven della riga (vedi _ripartisciCostoBuoni)
        const _idxNoSeven = parsedAll.map((p, i) => i).filter((i) => !parsedAll[i].isSeven && parsedAll[i].nome);
        const _quote = _ripartisciCostoBuoni(
          costo,
          _idxNoSeven.map((i) => ({
            nome: parsedAll[i].nome,
            tipoBuono: parsedAll[i].tipoBuono,
            tipi: parsedAll[i].tipiBuono,
          })),
          (t) => BUONO_VALORI[t],
        );
        const _pxQuote = _ripartisciPx(px, _idxNoSeven.length || 1);
        for (let _ni = 0; _ni < nomiRaw.length; _ni++) {
          const parsed = parsedAll[_ni];
          if (!parsed.nome) continue;
          // Se questo nome è Seven stesso (solo "Seven" senza cognome) → skip
          if (parsed.isSeven && !parsed.nome) continue;
          // Se la riga contiene Seven → tutti i nomi vanno in spese_extra
          if (rigaHaSeven) {
            const _isPranzo = /pranzo/i.test(rawNome) || /pranzo/i.test(parsed.note);
            const seRec = {
              beneficiario: parsed.nome,
              tipo: _isPranzo ? 'pranzo_esterno' : 'cena_esterna',
              descrizione:
                'Ristorante Seven' +
                (_isPranzo ? ' (pranzo)' : '') +
                ' (da formulario)' +
                (parsed.note ? ', ' + parsed.note : ''),
              importo: Math.round((costo / nNomi) * 100) / 100,
              data_spesa: dataGiornata,
              luogo: 'Ristorante Seven',
              operatore: getOperatore(),
              reparto_dip: currentReparto,
            };
            righeSeven.push(seRec);
            continue;
          }
          // Disambiguazione: se il cognome è stato scelto dall'utente, usa quello
          if (window._maisonDisambigua) {
            const _dCog = parsed.nome.toLowerCase().split(/\s+/)[0];
            if (_dCog.length >= 3 && window._maisonDisambigua[_dCog]) {
              const _chosenName = window._maisonDisambigua[_dCog];
              if (parsed.nome.toLowerCase() !== _chosenName.toLowerCase()) {
                warnings.push(parsed.nome + ' → disambiguato in "' + _chosenName + '"');
                parsed.nome = _chosenName;
              }
            }
          }
          const simile = _trovaNomeSimileMaison(parsed.nome);
          if (simile && simile.tipo === 'simile') {
            // Correggi solo il cognome, non aggiungere il nome di battesimo
            const _corretto = _soloCorrezioneCognome(parsed.nome, simile.nome);
            if (_corretto.toLowerCase() !== parsed.nome.toLowerCase()) {
              warnings.push(parsed.nome + ' → corretto in "' + _corretto + '"');
              parsed.nome = _corretto;
            }
          }
          const _dupKey = parsed.nome.toLowerCase() + '|' + dataGiornata;
          if (_giornoDuplicati.has(_dupKey)) {
            dupCount++;
            warnings.push(
              'Duplicato: ' +
                parsed.nome +
                ' (' +
                new Date(dataGiornata + 'T12:00:00').toLocaleDateString('it-IT') +
                ')',
            );
          } else {
            _giornoDuplicati.add(_dupKey);
          }
          // Quota di costo e persone di questo nome (calcolate sopra per tutta la riga)
          const _qi = _idxNoSeven.indexOf(_ni);
          const _nomeCosto = _qi === -1 ? 0 : _quote[_qi].costo;
          const _nomePx = _qi === -1 ? 1 : _pxQuote[_qi];
          // Se ha più tipi buono (es. 1BL + 2CG), crea righe separate: ogni riga vale i suoi
          // buoni, l'ultima prende il resto della quota del nome (somma esatta)
          if (parsed.tipiBuono && parsed.tipiBuono.length > 1) {
            let _residuoNome = Math.round(_nomeCosto * 100);
            const _pxTipi = _ripartisciPx(_nomePx, parsed.tipiBuono.length);
            for (let _ti = 0; _ti < parsed.tipiBuono.length; _ti++) {
              const tb = parsed.tipiBuono[_ti];
              let _centesimi = Math.min(Math.round((BUONO_VALORI[tb.tipo] || 0) * tb.qty * 100), _residuoNome);
              if (_ti === parsed.tipiBuono.length - 1) _centesimi = _residuoNome;
              _residuoNome -= _centesimi;
              const quotaCosto = _centesimi / 100;
              const rec = {
                data_giornata: dataGiornata,
                nome: parsed.nome,
                px: _pxTipi[_ti],
                costo: quotaCosto,
                tipo_buono: tb.tipo,
                note:
                  tb.qty +
                  tb.tipo +
                  (parsed.tipiBuono.length > 1
                    ? ' (da ' + parsed.tipiBuono.map((t) => t.qty + t.tipo).join('+') + ')'
                    : ''),
                gruppo: nNomi > 1 ? capitalizzaNome(rawNome) : '',
                operatore: getOperatore(),
                reparto_dip: currentReparto,
              };
              righeCosti.push(rec);
            }
          } else {
            const rec = {
              data_giornata: dataGiornata,
              nome: parsed.nome,
              px: _nomePx,
              costo: _nomeCosto,
              tipo_buono: parsed.tipoBuono,
              note: parsed.note,
              gruppo: nNomi > 1 ? capitalizzaNome(rawNome) : '',
              operatore: getOperatore(),
              reparto_dip: currentReparto,
            };
            righeCosti.push(rec);
          }
        }
      }
      try {
        // «Sostituisci»: i pre-assegnati collegati alle righe vecchie si ricollegano dopo l import
        await _invRiapriPareggi('data_giornata=eq.' + dataGiornata + '&reparto_dip=eq.' + currentReparto);
        const fatti = await secSostituisci(
          'costi_maison',
          'data_giornata=eq.' + dataGiornata + '&reparto_dip=eq.' + currentReparto,
          righeCosti,
        );
        const seven = await secSostituisci(
          'spese_extra',
          'data_spesa=eq.' + dataGiornata + '&luogo=eq.Ristorante%20Seven&reparto_dip=eq.' + currentReparto,
          righeSeven,
        );
        // righe vecchie senza settore (prima del settore nelle Slots): tolte dopo
        if (currentReparto === 'slots') {
          await secDel('costi_maison', 'data_giornata=eq.' + dataGiornata + '&reparto_dip=is.null');
          await secDel(
            'spese_extra',
            'data_spesa=eq.' + dataGiornata + '&luogo=eq.Ristorante%20Seven&reparto_dip=is.null',
          );
        }
        totalRows += fatti.length + seven.length;
        sevenCount += seven.length;
      } catch (e) {
        console.error('import Maison ' + dataGiornata, e);
        giorniFalliti.push(
          new Date(dataGiornata + 'T12:00:00').toLocaleDateString('it-IT') + ' (' + ((e && e.message) || e) + ')',
        );
      }
    }
    _maisonImpostaCache(await secGet('costi_maison?order=data_giornata.desc'));
    await sincronizzaPareggioBuoni();
    if (sevenCount) _speseImpostaCache(await secGet('spese_extra?order=data_spesa.desc'));
    // Riepilogo
    let msg = '';
    if (totalRows)
      msg +=
        '<span style="color:var(--c-verde,#2c6e49);font-weight:600">' +
        totalRows +
        ' righe importate' +
        (giorniNuovi ? ' (' + giorniNuovi + ' giorni nuovi)' : '') +
        (giorniSostituiti ? ' (' + giorniSostituiti + ' giorni aggiornati)' : '') +
        '</span>';
    if (giorniSaltati.length) {
      msg +=
        '<br><span style="color:var(--accent2);font-size:var(--fs-sm,.8125rem)">Giorni già presenti (saltati): ' +
        giorniSaltati.join(', ') +
        '</span>';
      msg +=
        ' <button onclick="caricaMaisonFile(document.getElementById(\'maison-file-input\'),true)" style="font-size:var(--fs-sm,.8125rem);padding:3px 10px;cursor:pointer;border:1px solid var(--accent);color:var(--accent);background:none;border-radius:2px;font-family:Source Sans 3,sans-serif;font-weight:600;margin-left:6px">Sostituisci tutto</button>';
    }
    if (giorniChiusiPrivacy.length)
      msg +=
        '<br><span style="color:var(--accent2);font-size:var(--fs-sm,.8125rem)">Giorni con i nomi già tolti per privacy (non reimportati, i loro totali e buoni sono già contati): ' +
        escP(giorniChiusiPrivacy.join(', ')) +
        '</span>';
    if (!totalRows && !giorniSaltati.length && !giorniFalliti.length && !giorniChiusiPrivacy.length)
      msg = '<span style="color:var(--muted)">Nessun dato nuovo trovato</span>';
    if (giorniFalliti.length)
      msg +=
        '<br><span style="color:var(--c-rosso,#c0392b);font-weight:600"><i class="icx icx-avviso"></i> Giorni NON importati (restano com\'erano): ' +
        escP(giorniFalliti.join(', ')) +
        '</span>';
    if (dupCount) {
      msg +=
        '<br><span style="color:var(--c-rosso,#c0392b);font-size:var(--fs-sm,.8125rem);font-weight:600"><i class="icx icx-avviso"></i> ' +
        dupCount +
        ' duplicati trovati nello stesso giorno (inseriti comunque)</span>';
    }
    const warnSimili = warnings.filter((w) => !w.startsWith('Duplicato:'));
    if (warnSimili.length) {
      const uniq = [...new Set(warnSimili)];
      msg +=
        '<br><span style="color:var(--accent);font-size:var(--fs-sm,.8125rem)">Nomi simili: ' +
        uniq.slice(0, 5).join('; ') +
        '</span>';
    }
    if (sevenCount)
      msg +=
        '<br><span style="color:var(--c-viola,#7b2d8b);font-size:var(--fs-sm,.8125rem)">' +
        sevenCount +
        ' righe "Seven" spostate in Spese Extra</span>';
    status.innerHTML = msg;
    if (totalRows) {
      toast(totalRows + ' righe importate');
      logAzione('Import Maison', totalRows + ' righe da ' + f.name);
    } else if (giorniSaltati.length)
      toast(
        giorniSaltati.length +
          (giorniSaltati.length === 1 ? ' giorno già presente (saltato)' : ' giorni già presenti (saltati)'),
      );
    renderMaisonDashboard();
    renderMaisonBudgetUI();
    renderMaisonBudgetAlerts();
    renderSpeseExtra();
    if (totalRows)
      getBudgetReparto().forEach(function (b) {
        checkBudgetPushAfterInsert(b.nome);
      });
    if (forzaSostituisci || !giorniSaltati.length) {
      window._maisonPendingFile = null;
      window._maisonDisambigua = {};
      window._maisonDisambiguaDone = false;
    }
  } catch (e) {
    console.error(e);
    status.textContent = 'Errore: ' + erroreInChiaro((e && e.message) || e);
    toastNonRiuscito('File NON importato', e);
  }
  input.value = '';
}
// TOGGLE SEZIONI
function toggleSezione(id, btn) {
  var el = document.getElementById(id);
  if (!el) return;
  var hidden = el.style.display === 'none';
  el.style.display = hidden ? '' : 'none';
  if (btn) btn.innerHTML = hidden ? '&#9650; Nascondi' : '&#9660; Mostra';
}

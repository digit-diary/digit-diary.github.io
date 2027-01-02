/**
 * Diario Collaboratori · Casino Lugano SA
 * © 2026 Suisse Prestige Sagl, Via Rinaldo Simen 18, 6900 Lugano, Svizzera. Tutti i diritti riservati.
 * Uso consentito solo con licenza (vedi il file LICENZA).
 * File: piano-extra.js
 * PIANO · copia/incolla a blocchi, annulla/ripristina, selezione sparsa, trova, migliora ore, formazione, scheda Riepilogo saldi
 * Parte del modulo Piano: i file piano-*.js si caricano in ordine (index.html) e condividono lo stesso ambito globale.
 */
// ============================================================
// COPIA / INCOLLA a blocchi · Shift+click su due celle = blocco
// (piano o fabbisogno), tasto destro = Copia / Incolla. L'incolla
// accetta anche celle copiate da Excel (formato tab-separato).
// ============================================================
window._pianoBlocco = null; // {tab, t1, t2, completo}
// BARRA DI CALCOLO (come la barra di stato di Excel): con una selezione
// attiva mostra in basso Conteggio, Somma e Media dei valori selezionati;
// per le celle coi turni la somma usa le ORE del turno
// COLLABORATORE IN EVIDENZA (07.10, richiesta del titolare): selezionando una cella del
// calendario (turno) o delle colonne delle ore, il nome della sua riga si colora, cosi
// si vede subito di chi e. Vale per ogni selezione (click, trascinamento, Ctrl+click).
function _pianoNomiInEvidenza() {
  document.querySelectorAll('#piano-content .nome-focus').forEach((x) => x.classList.remove('nome-focus'));
  document.querySelectorAll('#piano-content .blocco-sel, #piano-content .tot-sel').forEach((c) => {
    const tr = c.closest('tr');
    const nome = tr && tr.querySelector('td.piano-nome');
    if (nome) nome.classList.add('nome-focus');
  });
}
function _pianoStatSelezione() {
  _pianoNomiInEvidenza();
  let box = document.getElementById('piano-statbar');
  const sel = [
    ...document.querySelectorAll('#piano-content .blocco-sel, #piano-content .col-selected, #piano-content .tot-sel'),
  ];
  // TRE TIPI DI CELLE (controllo 23/10/2026: con una colonna selezionata la barra sommava
  // ore dei turni, posti del fabbisogno e righe dei totali, «Min -1»): le celle delle
  // persone (ore dei turni), quelle del fabbisogno (posti) e le righe di riepilogo (numeri
  // gia calcolati). Ogni tipo ha la sua somma; con un tipo solo la barra resta come prima.
  const gruppi = { turni: [], fabb: [], altri: [] };
  let piene = 0;
  let coperti = 0;
  let richiesti = 0;
  let conCoperti = false;
  sel.forEach((td) => {
    const txt = (td.textContent || '').trim();
    if (!txt) return;
    piene++;
    const tipo = td.closest('table[data-seltab="fabb"]') ? 'fabb' : td.closest('tr[data-nome]') ? 'turni' : 'altri';
    const numerico = /^[-+]?[0-9.,]+$/.test(txt);
    const num = parseFloat(txt.replace(',', '.'));
    if (tipo === 'turni') {
      // nelle celle delle persone c e una sigla (anche numerica: «1», «21» dei Tavoli): ore del turno
      const t = _pianoTurnoInfo(txt.toUpperCase());
      if (t) {
        if (parseFloat(t.durata_ore)) gruppi.turni.push(parseFloat(t.durata_ore));
      } else if (numerico && !isNaN(num)) gruppi.turni.push(num);
    } else if (tipo === 'fabb') {
      // fabbisogno: «coperti/richiesti» oppure solo il numero richiesto
      const m = txt.match(/^(\d+)\s*\/\s*(\d+)$/);
      if (m) {
        conCoperti = true;
        coperti += parseInt(m[1]);
        richiesti += parseInt(m[2]);
        gruppi.fabb.push(parseInt(m[2]));
      } else if (numerico && !isNaN(num)) {
        richiesti += num;
        gruppi.fabb.push(num);
      }
    } else if (numerico && !isNaN(num)) gruppi.altri.push(num);
  });
  if (!sel.length) {
    if (box) box.style.display = 'none';
    return;
  }
  if (!box) {
    box = document.createElement('div');
    box.id = 'piano-statbar';
    document.body.appendChild(box);
  }
  const arr = (x) => Math.round(x * 100) / 100;
  const stat = (v, pieno) => {
    const somma = arr(v.reduce((a, b) => a + b, 0));
    if (!pieno) return 'Somma <b>' + somma + '</b>';
    return (
      'Somma <b>' +
      somma +
      '</b> &nbsp;&middot;&nbsp; Media <b>' +
      arr(somma / v.length) +
      '</b>' +
      (v.length > 1
        ? ' &nbsp;&middot;&nbsp; Min <b>' +
          Math.min.apply(null, v) +
          '</b> &nbsp;&middot;&nbsp; Max <b>' +
          Math.max.apply(null, v) +
          '</b>'
        : '')
    );
  };
  const tipi = Object.keys(gruppi).filter((k) => gruppi[k].length);
  const NOMI = { turni: 'Ore dei turni', fabb: 'Fabbisogno', altri: 'Righe di riepilogo' };
  const testoFabb = () =>
    conCoperti ? 'coperti <b>' + coperti + '</b> su <b>' + arr(richiesti) + '</b> posti' : stat(gruppi.fabb, false);
  box.innerHTML =
    '<b>' +
    sel.length +
    '</b> celle (' +
    piene +
    ' piene)' +
    (tipi.length === 1 && tipi[0] !== 'fabb'
      ? ' &nbsp;&middot;&nbsp; ' + stat(gruppi[tipi[0]], true)
      : tipi
          .map((k) => ' &nbsp;&middot;&nbsp; ' + NOMI[k] + ': ' + (k === 'fabb' ? testoFabb() : stat(gruppi[k], false)))
          .join(''));
  box.style.display = 'block';
}
// ================= ANNULLA / RIPRISTINA (stile Excel) =================
// Prima di ogni modifica al piano si salva una copia del mese (dalla memoria,
// costo zero): le frecce nella barra riportano il mese a com'era, avanti e
// indietro fino a 15 passi. Vale per il mese e il settore correnti.
function _pianoStatoMese() {
  const rep = _pianoReparto();
  // tutti i campi della cella, compresi motivo del blocco e operatore
  // (prima si perdevano: dopo un Annulla i lucchetti restavano senza motivo)
  return {
    ym: _pianoMeseSel,
    rep: rep,
    righe: _pianoMappaRighe(
      (_pianoRighe || []).filter((r) => _repartoDi(r) === rep),
      rep,
    ),
  };
}
function _pianoUndoSnap(label) {
  try {
    const st = _pianoStatoMese();
    st.label = label;
    st.quando = new Date().toISOString(); // per l Annulla unico (l azione piu recente)
    // FINESTRA DELL OPERAZIONE nell ora del database (migrazione 20260912): Annulla rimette
    // le celle che QUESTO PC ha scritto da qui alla fine dell operazione, dallo storico del
    // database. La fotografia del mese (righe) resta per i database non aggiornati.
    if (typeof _pianoOraScarto === 'number') st.t0 = _pianoOraServer();
    else _pianoCalibraOra();
    // le celle scritte dall operazione (dalla scrittura sicura): Annulla rimette queste e,
    // per le scritture fatte in altro modo, solo quelle del mese e del settore del passo
    st.celle = new Set();
    window._pianoUndo = window._pianoUndo || [];
    // il passo prima, se e ancora aperto, finisce qui
    const prec = window._pianoPassoAperto;
    if (prec && prec !== st) _pianoUndoChiudi(prec, st.t0);
    window._pianoPassoAperto = st;
    window._pianoUndo.push(st);
    if (window._pianoUndo.length > 15) st.tolto = window._pianoUndo.shift();
    st.redoPrima = window._pianoRedo || [];
    window._pianoRedo = [];
    if (window._annullaAggiornaBarra) setTimeout(window._annullaAggiornaBarra, 0);
    // prima modifica di questo mese+settore nella sessione: si conserva lo
    // stato di partenza per "Annulla tutto" (non limitato ai 15 passi)
    window._pianoSessSnap = window._pianoSessSnap || {};
    const k = st.ym + '|' + st.rep;
    if (!window._pianoSessSnap[k]) {
      window._pianoSessSnap[k] = {
        ym: st.ym,
        rep: st.rep,
        righe: st.righe,
        label: 'inizio sessione',
        n: 0,
        t0: st.t0,
        finestre: [],
      };
      st.sessNuovo = true;
    }
    window._pianoSessSnap[k].n++;
    // un operazione senza finestra (ora del database non ancora letta): "Annulla tutto"
    // torna alla finestra unica da inizio sessione, come prima
    if (!st.t0) window._pianoSessSnap[k].senzaFinestra = true;
    _pianoSessFinestra(st.ym, st.rep, st);
    _pianoSalvatoFlash();
    return st;
  } catch (e) {
    return null;
  }
}
// FINE DELL OPERAZIONE: la finestra del passo si chiude subito dopo l ultima scrittura
// (ora del database restituita dalla scrittura sicura, o ora stimata adesso). Le
// scritture successive di questa sessione (malattia dal Diario, generazione
// automatica, altre schede) non entrano piu nel suo Annulla.
function _pianoUndoChiudi(st, t) {
  if (!st) return;
  if (st.t0 && !st.t1) {
    let fine = t || _pianoOraServer();
    if (st.tUltima && Date.parse(st.tUltima) >= Date.parse(fine))
      fine = new Date(Date.parse(st.tUltima) + 1).toISOString();
    st.t1 = fine;
  }
  if (window._pianoPassoAperto === st) window._pianoPassoAperto = null;
}
function _pianoUndoChiudiAperto() {
  if (window._pianoPassoAperto) _pianoUndoChiudi(window._pianoPassoAperto);
}
// scrittura riuscita (piano-core.js): le celle e l ora di fine entrano nel passo aperto
function _pianoPassoRegistra(ops, fine) {
  const st = window._pianoPassoAperto;
  if (!st || st.t1) return;
  st.celle = st.celle || new Set();
  (ops || []).forEach((o) => st.celle.add(o.collaboratore + '|' + String(o.data).substring(0, 10)));
  if (fine && (!st.tUltima || Date.parse(fine) > Date.parse(st.tUltima))) st.tUltima = fine;
}
// finestre di tempo per "Annulla tutto" del mese e settore: ogni operazione, ogni
// Annulla e ogni Ripristina di questa sessione (non la generazione automatica, che
// non e un operazione di chi lavora)
function _pianoSessFinestra(ym, rep, f) {
  const s = (window._pianoSessSnap || {})[ym + '|' + rep];
  if (!s || !f || !f.t0) return;
  s.finestre = s.finestre || [];
  if (!s.finestre.includes(f)) s.finestre.push(f);
}
// quali celle annullare di un passo: quelle scritte dall operazione; per le scritture
// fatte senza la scrittura sicura (altre schede), quelle del mese e del settore del passo
function _pianoFiltroPasso(st) {
  const celle = st.celle instanceof Set ? st.celle : new Set(st.celle || []);
  const fineM = st.ym + '-' + String(_pianoUltimoGiorno(st.ym)).padStart(2, '0');
  return (c) => {
    const d = String(c.data).substring(0, 10);
    if (celle.has(c.collaboratore + '|' + d)) return true;
    const r = c.dopo || c.prima || {};
    return d >= st.ym + '-01' && d <= fineM && (r.reparto_dip || 'slots') === st.rep;
  };
}
// PASSO DI ANNULLA SENZA SCRITTURA (rete caduta, cella cambiata da un collega, niente da
// fare): si toglie, e tutto torna come prima della fotografia. Prima restava un passo
// per una scrittura mai avvenuta.
function _pianoUndoScarta(st) {
  if (!st) return;
  if (window._pianoPassoAperto === st) window._pianoPassoAperto = null;
  const u = window._pianoUndo || [];
  const i = u.lastIndexOf(st);
  if (i < 0) return;
  u.splice(i, 1);
  if (st.tolto) u.unshift(st.tolto);
  if (st.redoPrima && !(window._pianoRedo || []).length) window._pianoRedo = st.redoPrima;
  const k = st.ym + '|' + st.rep;
  const s = (window._pianoSessSnap || {})[k];
  if (s) {
    s.n--;
    if (s.finestre) s.finestre = s.finestre.filter((f) => f !== st);
    if (st.sessNuovo && s.n <= 0) delete window._pianoSessSnap[k];
  }
  if (window._annullaAggiornaBarra) setTimeout(window._annullaAggiornaBarra, 0);
}
// ORA DEL DATABASE: le finestre delle operazioni si misurano con l orologio del database
// (lo storico registra quell ora), non con quello del PC che puo essere avanti o indietro
let _pianoOraScarto = null; // ms (ora del database - ora del PC); false = funzione assente
let _pianoOraCalibrando = null;
async function _pianoCalibraOra() {
  if (typeof _pianoOraScarto === 'number') return true;
  // funzione assente: si ricontrolla dopo 5 minuti (piano-core.js)
  if (_pianoOraScarto === false && _pianoFunzioneAssente('ora')) return false;
  if (!getOpToken()) return false;
  if (!_pianoOraCalibrando)
    _pianoOraCalibrando = (async () => {
      // un 404 passeggero (il database rilegge le funzioni dopo un aggiornamento) si
      // riprova dopo un attimo: prima spegneva le finestre per tutta la sessione
      for (let tentativo = 0; ; tentativo++) {
        try {
          const c0 = Date.now();
          const s = await _rpcSicura('piano_ora', {});
          const c1 = Date.now();
          const t = Date.parse(s);
          if (!s || isNaN(t)) throw new Error('ora del database non letta');
          _pianoOraScarto = t - (c0 + c1) / 2;
          _pianoFunzionePresente('ora');
          return;
        } catch (e) {
          if (!_pianoErroreFunzioneAssente(e)) return; // rete: si riprova alla prossima operazione
          if (tentativo < PIANO_RIPROVE_FUNZIONE.length) {
            await new Promise((x) => setTimeout(x, PIANO_RIPROVE_FUNZIONE[tentativo]));
            continue;
          }
          _pianoOraScarto = false;
          _pianoFunzioneMancante('ora');
          return;
        }
      }
    })().finally(() => {
      _pianoOraCalibrando = null;
    });
  await _pianoOraCalibrando;
  return typeof _pianoOraScarto === 'number';
}
function _pianoOraServer() {
  return new Date(Date.now() + (typeof _pianoOraScarto === 'number' ? _pianoOraScarto : 0)).toISOString();
}
// ANNULLA DI UNA FINESTRA: le celle che QUESTA sessione ha scritto fra t0 e t1 tornano
// com erano prima della prima modifica, in UNA scrittura (tutto o niente), e solo se sono
// ancora come le aveva lasciate l operazione. Le celle cambiate poi da altri si mostrano
// e si sceglie (riportarle indietro comunque o lasciarle). I giorni chiusi non si toccano.
// opz: { reparto, da, a } per limitare (Annulla tutto del mese).
// Ritorna { cambiate, chiusi, altri, inizio, fine } (inizio/fine: la finestra delle
// scritture dell annullamento, per Ripristina).
async function _pianoAnnullaFinestra(st, opz) {
  opz = opz || {};
  const mod = await _pianoMieModifiche(st.finestre || [st], opz);
  const chiave = (c) => c.collaboratore + '|' + String(c.data).substring(0, 10);
  let celle = mod.filter((c) => !_pianoCelleUguali(c.prima, c.dopo) && (!opz.tieni || opz.tieni(c)));
  let chiusi = celle.filter((c) => !_pianoGiornoScrivibile(String(c.data).substring(0, 10))).map(chiave);
  // GIORNI CHIUSI (16/10/2026): Annulla riporta a uno stato di prima, come il ripristino di
  // una versione (v455). Le celle dei giorni chiusi che l operazione ha cambiato (es. Svuota
  // il mese) tornano anche loro, con il permesso "Giorni chiusi" e il motivo; senza, restano
  // e l avviso dice perche e come rimetterle. Prima restavano sempre: l Annulla di uno
  // Svuota lasciava vuoti i giorni passati.
  if (chiusi.length && (await _pianoRiapriChiusi(chiusi, opz.etichetta || st.label))) chiusi = [];
  celle = celle.filter((c) => !chiusi.includes(chiave(c)));
  const ora = new Date().toISOString();
  let ops = celle.map((c) => ({
    collaboratore: c.collaboratore,
    data: String(c.data).substring(0, 10),
    atteso: c.dopo ? _pianoCampiDi(c.dopo) : null,
    dati: c.prima ? Object.assign(_pianoCampiDi(c.prima), { operatore: getOperatore(), updated_at: ora }) : null,
  }));
  let altri = [];
  let es = await _pianoScriviCelle(ops);
  if (!es.ok) {
    altri = es.conflitti || [];
    const per = new Map(altri.map((c) => [chiave(c), c]));
    const forza = await chiediConferma(
      altri.length +
        (altri.length === 1 ? ' cella è stata cambiata' : ' celle sono state cambiate') +
        ' da un altro operatore dopo la tua operazione:\n\n' +
        altri
          .slice(0, 12)
          .map((c) => '\u2022 ' + _pianoConflittoTesto(c))
          .join('\n') +
        (altri.length > 12 ? '\n... e altre ' + (altri.length - 12) : '') +
        '\n\nConferma = le riporto comunque indietro. Annulla = lascio le sue modifiche e annullo solo il resto.',
      { titolo: 'Modifiche di altri operatori' },
    );
    ops = ops
      .map((o) => {
        const c = per.get(chiave(o));
        if (!c) return o;
        return forza ? Object.assign({}, o, { atteso: c.attuale ? _pianoCampiDi(c.attuale) : null }) : null;
      })
      .filter(Boolean);
    es = await _pianoScriviCelle(ops);
    if (!es.ok) throw _pianoErroreConflitto(es.conflitti);
  }
  if (chiusi.length) await _pianoAvvisoGiorniChiusi(chiusi);
  return {
    cambiate: ops.length,
    celle: new Set(ops.map(chiave)),
    chiusi: chiusi,
    altri: altri,
    lasciate: altri.filter((c) => !ops.some((o) => chiave(o) === chiave(c))).length,
    inizio: es.inizio || null,
    fine: es.fine || null,
  };
}
// LE MIE MODIFICHE in una o piu finestre di tempo (Annulla tutto: ogni operazione,
// Annulla e Ripristina della sessione, senza quello che sta in mezzo, come la
// generazione automatica o la malattia dal Diario). Per cella: com era prima della
// prima finestra e come l ha lasciata l ultima.
async function _pianoMieModifiche(finestre, opz) {
  const fin = (finestre || [])
    .filter((f) => f && f.t0)
    .map((f) => ({ t0: f.t0, t1: f.t1 || null }))
    .sort((a, b) => Date.parse(a.t0) - Date.parse(b.t0));
  // finestre attaccate (una finisce dove inizia l altra): una sola lettura
  const unite = [];
  fin.forEach((f) => {
    const u = unite[unite.length - 1];
    if (u && u.t1 && Date.parse(f.t0) <= Date.parse(u.t1)) {
      if (!f.t1 || Date.parse(f.t1) > Date.parse(u.t1)) u.t1 = f.t1;
    } else unite.push(Object.assign({}, f));
  });
  const liste = await Promise.all(
    unite.map(
      async (f) =>
        (await _conSessione(
          (t) =>
            _rpcSicura('piano_mie_modifiche', {
              p_token: t,
              p_dal: f.t0,
              p_al: f.t1,
              p_reparto: opz.reparto || null,
              p_da: opz.da || null,
              p_a: opz.a || null,
            }),
          getOpToken(),
        )) || [],
    ),
  );
  if (liste.length === 1) return liste[0];
  const per = new Map();
  liste.forEach((l) =>
    l.forEach((c) => {
      const k = c.collaboratore + '|' + String(c.data).substring(0, 10);
      const g = per.get(k);
      if (!g) per.set(k, Object.assign({}, c));
      else g.dopo = c.dopo;
    }),
  );
  return [...per.values()];
}
// le celle dei giorni chiusi di un Annulla / Ripristina: con il permesso "Giorni chiusi" si
// riaprono i giorni con il motivo (registro) e tornano anche loro. Ritorna true se aperti.
async function _pianoRiapriChiusi(chiusi, etichetta) {
  if (!chiusi.length) return true;
  if (!puoSbloccareGiorniChiusi()) return false;
  return _pianoSbloccaGiorni(
    [...new Set(chiusi.map((k) => k.split('|')[1]))].sort(),
    'Annulla / Ripristina di "' +
      (etichetta || 'operazione') +
      '": ' +
      chiusi.length +
      (chiusi.length === 1 ? ' cella di un giorno passato torna' : ' celle di giorni passati tornano') +
      ' com’era prima (ripristino di uno stato precedente).',
  );
}
async function _pianoAvvisoGiorniChiusi(chiusi) {
  const permesso = puoSbloccareGiorniChiusi();
  await mostraAvviso(
    chiusi.length +
      (chiusi.length === 1 ? ' cella di un giorno chiuso non è stata' : ' celle di giorni chiusi non sono state') +
      ' riportate indietro:\n\n' +
      chiusi
        .slice(0, 15)
        .map((k) => '\u2022 ' + k.split('|')[0] + ' ' + k.split('|')[1].split('-').reverse().join('.'))
        .join('\n') +
      (chiusi.length > 15 ? '\n... e altre ' + (chiusi.length - 15) : '') +
      (permesso
        ? '\n\nSenza motivo i giorni passati restano chiusi.'
        : '\n\nI giorni passati sono chiusi e per riaprirli serve il permesso "Giorni chiusi" (o l’amministratore).') +
      ' Si rimettono com’erano da Piano \u203a Storico \u203a Versioni del mese: "Riporta a prima" del momento della modifica, poi "Rimetti tutto" con il motivo' +
      (permesso ? '.' : ' (lo fa chi ha il permesso).'),
    { titolo: 'Giorni chiusi' },
  );
}
// il passo si annulla dallo storico del database (finestra) o, su un database non
// aggiornato, dalla fotografia del mese
async function _pianoPassoConFinestra(st) {
  return !!(st && st.t0 && (await _pianoCalibraOra()));
}
// Feedback visivo del salvataggio automatico: "Salvato" per qualche secondo
function _pianoSalvatoFlash() {
  clearTimeout(window._pasT);
  window._pasT = setTimeout(() => {
    const el = document.getElementById('piano-autosave');
    if (!el) return;
    el.textContent = 'Salvato \u2713';
    el.classList.add('pas-on');
    clearTimeout(window._pasT2);
    window._pasT2 = setTimeout(() => {
      const el2 = document.getElementById('piano-autosave');
      if (!el2) return;
      el2.textContent = 'Salvataggio automatico';
      el2.classList.remove('pas-on');
    }, 2600);
  }, 900);
}
// RIPRISTINO MIRATO A UNA FOTOGRAFIA DEL MESE (database non aggiornato e "torna al
// momento" dello storico): si rimettono SOLO le celle diverse dallo stato salvato.
//  - giorni chiusi: non si toccano, si elencano; tranne il ripristino di una versione
//    confermato per il passato (opz.passato) e il suo Annulla/Ripristina (st.passato);
//  - opz.solo: Set di 'nome|data', solo queste celle;
//  - celle cambiate da un altro operatore dopo la tua operazione (il database
//    e diverso da quello che mostrava il tuo schermo, opz.memoria): si chiede.
// Le celle si scrivono in UNA scrittura (tutto o niente) e solo se sono ancora come
// appena lette: prima si cancellava e poi si reinseriva in due chiamate, e se la
// seconda falliva le celle restavano cancellate.
// Ritorna { cambiate, chiusi: [chiavi], altri: [chiavi] }.
async function _pianoRipristinaStato(st, opz) {
  opz = opz || {};
  const fine = st.ym + '-' + String(_pianoUltimoGiorno(st.ym)).padStart(2, '0');
  const cur =
    (await secGet('piano?data=gte.' + st.ym + '-01&data=lte.' + fine + '&reparto_dip=eq.' + st.rep + '')) || [];
  const chiave = (r) => r.collaboratore + '|' + String(r.data).substring(0, 10);
  const salvato = new Map(st.righe.map((r) => [chiave(r), r]));
  const ora = new Map(cur.map((r) => [chiave(r), r]));
  const diversa = (a, b) => !_pianoCelleUguali(a, b);
  let cambi = [...new Set([...salvato.keys(), ...ora.keys()])].filter((k) => diversa(salvato.get(k), ora.get(k)));
  // solo le celle scelte nell anteprima (Versioni del mese)
  if (opz.solo) cambi = cambi.filter((k) => opz.solo.has(k));
  let chiusi = cambi.filter((k) => !_pianoGiornoScrivibile(k.split('|')[1]));
  // GIORNI PASSATI VOLUTI: il ripristino di una versione confermato anche per il passato
  // (opz.passato: giorni gia aperti con il motivo) e il suo Annulla / Ripristina
  // (st.passato: i giorni si riaprono con il motivo, solo con il permesso "Giorni chiusi")
  if (chiusi.length && opz.passato) chiusi = [];
  else if (
    chiusi.length &&
    (st.passato || opz.riapri) &&
    (await _pianoSbloccaGiorni(
      [...new Set(chiusi.map((k) => k.split('|')[1]))].sort(),
      'Il passo "' + (st.label || 'ripristino') + '" aveva cambiato anche i giorni passati: li riporto com’erano.',
    ))
  )
    chiusi = [];
  cambi = cambi.filter((k) => !chiusi.includes(k));
  let altri = [];
  if (opz.memoria) {
    const mem = new Map(opz.memoria.map((r) => [chiave(r), r]));
    altri = cambi.filter((k) => diversa(mem.get(k), ora.get(k)));
    if (altri.length) {
      const desc = (k) => {
        const [n, d] = k.split('|');
        const r = ora.get(k);
        return n + ' ' + d.split('-').reverse().join('.') + ': oggi ' + ((r && r.codice) || 'vuota');
      };
      const tieni = await chiediConferma(
        altri.length +
          (altri.length === 1 ? ' cella è stata cambiata' : ' celle sono state cambiate') +
          ' da un altro operatore dopo la tua operazione:\n\n' +
          altri
            .slice(0, 12)
            .map((k) => '• ' + desc(k))
            .join('\n') +
          (altri.length > 12 ? '\n... e altre ' + (altri.length - 12) : '') +
          '\n\nConferma = le riporto comunque indietro. Annulla = lascio le sue modifiche e annullo solo il resto.',
        { titolo: 'Modifiche di altri operatori' },
      );
      if (!tieni) cambi = cambi.filter((k) => !altri.includes(k));
    }
  }
  if (cambi.length) {
    if (cambi.length > 3000) throw new Error('troppe celle da ripristinare in una volta (' + cambi.length + ')');
    const adesso = new Date().toISOString();
    const ops = cambi.map((k) => {
      const [n, d] = k.split('|');
      const att = ora.get(k);
      const sal = salvato.get(k);
      return {
        collaboratore: n,
        data: d,
        atteso: att ? _pianoCampiDi(att) : null,
        dati: sal
          ? Object.assign(_pianoCampiDi(sal), { operatore: sal.operatore || getOperatore(), updated_at: adesso })
          : null,
      };
    });
    const es = await _pianoScriviCelle(ops);
    if (!es.ok)
      throw new Error(
        'il mese è cambiato mentre ripristinavo (' +
          es.conflitti.slice(0, 3).map(_pianoConflittoTesto).join('; ') +
          '): niente è stato scritto, riprova',
      );
  }
  if (chiusi.length) await _pianoAvvisoGiorniChiusi(chiusi);
  return { cambiate: cambi.length, chiusi: chiusi, altri: altri };
}
// stato che il TUO schermo mostra ora (per riconoscere le modifiche di altri)
function _pianoMemoriaDi(st) {
  if (_pianoMeseSel !== st.ym || _pianoReparto() !== st.rep) return null;
  return _pianoStatoMese().righe;
}
// Annulla l'ultima operazione registrata (usato da chi rinuncia a meta' di
// un'operazione che ha gia' scritto qualcosa, per esempio la bozza): dallo storico del
// database, solo le celle che l operazione ha scritto e con il controllo delle modifiche
// di altri (prima riportava indietro tutto il mese dalla fotografia, senza controlli)
async function _pianoRipristinaUltimoSnapshot(messaggio) {
  const u = window._pianoUndo || [];
  const st = u.pop();
  if (!st) return;
  _pianoUndoChiudi(st);
  try {
    if (await _pianoPassoConFinestra(st)) {
      const esito = await _pianoAnnullaFinestra(st, { tieni: _pianoFiltroPasso(st) });
      if (esito.inizio) _pianoSessFinestra(st.ym, st.rep, { t0: esito.inizio, t1: esito.fine });
    } else await _pianoRipristinaStato(st, { memoria: _pianoMemoriaDi(st), riapri: true });
    toast(messaggio || 'Operazione annullata');
  } catch (e) {
    toastErrore('Ripristino non riuscito: ' + (e.message || '') + '. Usa "Annulla" dal piano.');
    u.push(st);
  }
  renderPiano();
}
function _pianoMappaRighe(rows, rep) {
  return rows.map((r) => ({
    collaboratore: r.collaboratore,
    data: r.data,
    codice: r.codice,
    protetto: r.protetto,
    generato: r.generato,
    ora_inizio: r.ora_inizio,
    ora_fine: r.ora_fine,
    fasce: r.fasce || null,
    commento: r.commento,
    colore: r.colore,
    motivo_blocco: r.motivo_blocco,
    prima_malattia: r.prima_malattia, // undefined su un database senza la colonna
    operatore: r.operatore,
    reparto_dip: rep,
  }));
}
// ANNULLA E RIPRISTINA DI UN RIPRISTINO DI VERSIONE (Versioni del mese): solo con il permesso
// "Ripristinare una versione" (anche se il ripristino l ha fatto un altro operatore su
// questo PC). Il passo resta sulla pila.
function _pianoPassoVersioneConsentito(st) {
  if (!st || !st.versione || typeof puoRipristinareVersioni !== 'function' || puoRipristinareVersioni()) return true;
  toast(PIANO_PERMESSO_VERSIONI + ': il passo "' + (st.label || 'ripristino') + '" resta com’è');
  return false;
}
// LE PILE CAMBIANO SOLO A SCRITTURA CONFERMATA (15/10/2026): il passo resta in cima alla
// sua pila finche il database non ha scritto, poi passa nell altra. Prima si toglieva
// subito e si rimetteva in caso di errore: un secondo Annulla partito nel frattempo
// prendeva il passo sotto, i due si sovrapponevano (celle miste, pila che non
// corrispondeva piu al piano) e l errore rimetteva il passo sopra quelli nuovi.
// Ritornano true se il passo e fatto, false se no: la coda di Annulla e Ripristina
// (annulla.js, un passo alla volta) ferma i passi che seguono.
function _pianoTogliDallaPila(pila, st) {
  const i = pila.lastIndexOf(st);
  if (i >= 0) pila.splice(i, 1);
}
async function pianoAnnulla() {
  // generazione in corso su questo PC (automatica o Prepara più mesi): mese, settore e
  // celle in memoria sono i suoi, un Annulla adesso cambierebbe mese a meta lavoro
  if (window._pianoAutoInCorso) {
    toast('Preparazione del piano in corso su questo PC: Annulla e Ripristina alla fine');
    return false;
  }
  // operazione lunga in corso (Prepara il mese, Migliora, Svuota...: D2/D6 23/10/2026): il
  // suo passo di Annulla e ancora aperto, si annulla alla fine
  if (typeof pianoLungaOccupato === 'function' && pianoLungaOccupato()) {
    toast(pianoLungaOccupato() + ' in corso su questo PC: Annulla e Ripristina alla fine');
    return false;
  }
  const u = window._pianoUndo || (window._pianoUndo = []);
  if (!u.length) {
    toast('Niente da annullare');
    return false;
  }
  if (!puoGestirePiano()) return false;
  const st = u[u.length - 1];
  if (!_pianoPassoVersioneConsentito(st)) return false;
  // il passo finisce qui se era ancora aperto (operazione di un altra scheda)
  _pianoUndoChiudi(st);
  // torna al mese/settore dell'operazione se nel frattempo sei altrove
  const memoria = _pianoMemoriaDi(st);
  _pianoMeseSel = st.ym;
  _pianoVaiAlSettore(st.rep);
  let ok = false;
  let rdNuovo = null; // il passo che va in Ripristina (riceve cio che il seguito ha tolto)
  // DALLO STORICO DEL DATABASE: solo le celle che questo PC ha scritto nell operazione,
  // in una scrittura sola, con il controllo delle modifiche di altri
  if (await _pianoPassoConFinestra(st)) {
    try {
      // solo le celle dell operazione (e del suo mese e settore): non le scritture fatte
      // da questa sessione fuori dall operazione (malattia dal Diario, generazione)
      const esito = await _pianoAnnullaFinestra(st, { tieni: _pianoFiltroPasso(st) });
      _pianoTogliDallaPila(u, st);
      ok = true;
      if (esito.inizio) {
        const rd = {
          ym: st.ym,
          rep: st.rep,
          label: st.label,
          quando: new Date().toISOString(),
          t0: esito.inizio,
          t1: esito.fine,
          celle: esito.celle,
          seguito: st.seguito || null,
          seguitoImport: st.seguitoImport || null,
        };
        window._pianoRedo = window._pianoRedo || [];
        window._pianoRedo.push(rd);
        _pianoSessFinestra(st.ym, st.rep, rd);
        rdNuovo = rd;
      }
      logAzione('Piano: annullato', st.label + ' (' + st.ym + ') · ' + esito.cambiate + ' celle');
      toast(
        'Annullato: ' +
          st.label +
          ' (' +
          esito.cambiate +
          ' celle' +
          (esito.lasciate ? ', ' + esito.lasciate + ' lasciate come le ha messe il collega' : '') +
          ')',
      );
    } catch (e) {
      toastErrore('Annulla non riuscito: ' + ((e && e.message) || e));
    }
  } else {
    // DATABASE NON AGGIORNATO: dalla fotografia del mese. Lo stato corrente (dal database)
    // diventa il "Ripristina", ma solo se l annullamento riesce
    let redo = null;
    try {
      const fine = st.ym + '-' + String(_pianoUltimoGiorno(st.ym)).padStart(2, '0');
      const cur =
        (await secGet('piano?data=gte.' + st.ym + '-01&data=lte.' + fine + '&reparto_dip=eq.' + st.rep + '')) || [];
      redo = {
        ym: st.ym,
        rep: st.rep,
        label: st.label,
        quando: new Date().toISOString(),
        righe: _pianoMappaRighe(cur, st.rep),
        seguito: st.seguito || null,
        seguitoImport: st.seguitoImport || null,
        passato: !!st.passato,
        versione: !!st.versione,
      };
    } catch (e) {}
    try {
      const esito = await _pianoRipristinaStato(st, { memoria: memoria, riapri: true });
      _pianoTogliDallaPila(u, st);
      ok = true;
      if (redo) (window._pianoRedo = window._pianoRedo || []).push(redo);
      rdNuovo = redo;
      logAzione('Piano: annullato', st.label + ' (' + st.ym + ') · ' + esito.cambiate + ' celle');
      toast('Annullato: ' + st.label + ' (' + esito.cambiate + ' celle)');
    } catch (e) {
      toastErrore('Annulla non riuscito: ' + ((e && e.message) || e));
    }
  }
  // il seguito (malattia nel Diario, punti, foglio dello scambio) solo dopo le celle; un
  // suo errore non rimette il passo in Annulla: le celle sono gia tornate indietro
  if (ok) {
    try {
      const tolto = await _pianoAnnullaSeguito(st);
      // la malattia tolta dal Diario torna con il Ripristina (simmetrico)
      if (rdNuovo && tolto && tolto.malattia) rdNuovo.malattiaRimetti = tolto.malattia;
    } catch (e) {
      toastErrore('Annullato, ma non del tutto: ' + ((e && e.message) || e));
    }
  }
  await renderPiano();
  return ok;
}
// dopo l annullamento di una copertura: la malattia registrata anche nel Diario e i punti
// Ritorna { malattia: { nome, giorni, ids } } con le registrazioni messe nel Cestino, per il
// Ripristina.
async function _pianoAnnullaSeguito(st) {
  const out = { malattia: null };
  // la copertura aveva registrato la malattia anche nel Diario: si propone di toglierla
  // (le registrazioni scritte dalla copertura, se il passo le conosce)
  if (st.malattiaDiario && typeof _pianoMalattiaViaDiario === 'function') {
    const tolte = [];
    await _pianoMalattiaViaDiario(st.malattiaDiario.nome, st.malattiaDiario.giorni, {
      ids: st.malattiaDiario.ids,
      tolte: tolte,
      codice: st.malattiaDiario.codice || '', // 'ASS': registrazioni Assenza
    });
    if (tolte.length)
      out.malattia = {
        nome: st.malattiaDiario.nome,
        giorni: st.malattiaDiario.giorni,
        ids: tolte,
        codice: st.malattiaDiario.codice || '',
      };
  }
  // e i punti incentivo dati per la stessa copertura
  if (st.malattiaDiario && typeof _pianoPuntiCoperturaVia === 'function')
    await _pianoPuntiCoperturaVia(st.malattiaDiario.nome, st.malattiaDiario.giorni);
  // copertura di una M gia scritta prima (a mano, dal Diario): la M resta, i punti no
  else if (st.puntiCopertura && typeof _pianoPuntiCoperturaVia === 'function')
    await _pianoPuntiCoperturaVia(st.puntiCopertura.nome, st.puntiCopertura.giorni);
  // SCAMBIO ANNULLATO: il foglio cambio turno archiviato va nel cestino e lo scambio non
  // conta piu nel limite mensile dei cambi (prima restavano: il foglio si ristampava per
  // uno scambio mai avvenuto e il cambio contava)
  if (st.seguito) await _pianoSeguitoCambio(st.seguito, true);
  // import del piano: fine contratto, colore dei turni e ordine tornano com erano
  if (st.seguitoImport) await _pianoSeguitoImport(st.seguitoImport, true);
  return out;
}
// dopo Ripristina: foglio e conteggio dello scambio tornano; la malattia della copertura
// tolta dall Annulla torna nel Diario e nel Rapporto, e il passo di Annulla nuovo (un) la
// conosce, cosi un altro Annulla la toglie di nuovo
async function _pianoRipristinaSeguito(st, un) {
  if (st && st.seguito) await _pianoSeguitoCambio(st.seguito, false);
  if (st && st.seguitoImport) await _pianoSeguitoImport(st.seguitoImport, false);
  if (st && st.malattiaRimetti && typeof _pianoMalattiaRimettiDiario === 'function') {
    const mr = st.malattiaRimetti;
    const rimessi = await _pianoMalattiaRimettiDiario(mr.nome, mr.ids);
    if (un && rimessi.length)
      un.malattiaDiario = { nome: mr.nome, giorni: mr.giorni, ids: rimessi, codice: mr.codice || '' };
  }
}
async function _pianoSeguitoCambio(sg, annulla) {
  try {
    if (sg.foglio) {
      const dati = annulla
        ? { eliminato: true, eliminato_da: getOperatore(), eliminato_at: new Date().toISOString() }
        : { eliminato: false, eliminato_da: null, eliminato_at: null };
      await secPatch('moduli', 'id=eq.' + sg.foglio, dati);
      const m = typeof moduliCache !== 'undefined' ? moduliCache.find((x) => x.id === sg.foglio) : null;
      if (m) Object.assign(m, dati);
    }
    // il limite dei cambi conta "Piano: scambio turno" meno "Piano: scambio turno annullato"
    if (sg.log) logAzione(annulla ? 'Piano: scambio turno annullato' : 'Piano: scambio turno', sg.log);
  } catch (e) {
    toastErrore(
      (annulla
        ? 'Scambio annullato, ma il foglio cambio turno resta archiviato: '
        : 'Foglio cambio turno non ripristinato: ') + ((e && e.message) || e),
    );
  }
}
// ANNULLA TUTTO: riporta il mese visualizzato a com'era all'inizio della
// sessione. Il bottone appare SOLO a chi ha fatto modifiche qui (lo stato
// vive nel browser di chi le ha fatte) e sparisce dopo l'uso o al rientro.
// Passa dalla coda di Annulla (annullaTuttoPiano in annulla.js): parte solo dopo i passi
// gia chiesti, mai insieme. Ritorna true se fatto.
async function pianoAnnullaTutto() {
  if (!puoGestirePiano()) return false;
  if (window._pianoAutoInCorso) {
    toast('Preparazione del piano in corso su questo PC: Annulla e Ripristina alla fine');
    return false;
  }
  const k = _pianoMeseSel + '|' + _pianoReparto();
  const snap = (window._pianoSessSnap || {})[k];
  if (!snap) return false;
  const memoria = _pianoMemoriaDi(snap);
  if (
    !(await chiediConferma(
      'Riporto il piano di ' +
        snap.ym +
        ' (' +
        repartoLabel(snap.rep) +
        ") a com'era all'inizio di questa sessione, annullando le tue " +
        snap.n +
        ' operazioni.\n\nSe un altro operatore ha cambiato qualche cella nel frattempo, il programma te le mostra prima di toccarle.\n\nConfermare?',
    ))
  )
    return false;
  _pianoUndoChiudiAperto();
  let redo = null;
  if (await _pianoPassoConFinestra(snap)) {
    // le celle di questo mese e settore scritte da questo PC nelle SUE operazioni della
    // sessione (e nei suoi Annulla e Ripristina): prima tutto da inizio sessione a
    // adesso, compresa la bozza della generazione automatica e le malattie dal Diario
    const fineM = snap.ym + '-' + String(_pianoUltimoGiorno(snap.ym)).padStart(2, '0');
    let esito;
    try {
      esito = await _pianoAnnullaFinestra(
        {
          t0: snap.t0,
          finestre:
            (snap.finestre || []).length && !snap.senzaFinestra
              ? snap.finestre
              : [{ t0: snap.t0, t1: _pianoOraServer() }],
        },
        { reparto: snap.rep, da: snap.ym + '-01', a: fineM, etichetta: 'Annulla tutto (' + snap.n + ' operazioni)' },
      );
    } catch (e) {
      await _pianoAvvisoErroreGrande('Annulla tutto', 'Annulla tutto', e);
      await renderPiano();
      return false;
    }
    if (esito.inizio)
      redo = {
        ym: snap.ym,
        rep: snap.rep,
        label: 'annulla tutte le modifiche',
        quando: new Date().toISOString(),
        t0: esito.inizio,
        t1: esito.fine,
      };
  } else {
    // lo stato attuale (dal DB) finisce sulla freccia Ripristina: si puo' tornare avanti
    // (solo se il ripristino riesce: prima restava anche dopo un errore)
    try {
      const fine = snap.ym + '-' + String(_pianoUltimoGiorno(snap.ym)).padStart(2, '0');
      const cur =
        (await secGet('piano?data=gte.' + snap.ym + '-01&data=lte.' + fine + '&reparto_dip=eq.' + snap.rep + '')) || [];
      redo = {
        ym: snap.ym,
        rep: snap.rep,
        label: 'annulla tutte le modifiche',
        quando: new Date().toISOString(),
        righe: _pianoMappaRighe(cur, snap.rep),
      };
    } catch (e) {}
    try {
      await _pianoRipristinaStato(snap, { memoria: memoria, riapri: true });
    } catch (e) {
      await _pianoAvvisoErroreGrande('Annulla tutto', 'Annulla tutto', e);
      await renderPiano();
      return false;
    }
  }
  if (redo) (window._pianoRedo = window._pianoRedo || []).push(redo);
  // anche fine contratto, colore dei turni e ordine messi da un import (dal piu recente)
  for (const p of (window._pianoUndo || []).slice().reverse())
    if (p.seguitoImport && p.ym === snap.ym && p.rep === snap.rep) {
      try {
        await _pianoSeguitoImport(p.seguitoImport, true);
      } catch (e) {
        toastErrore('Annullato, ma non del tutto: ' + ((e && e.message) || e));
      }
    }
  window._pianoUndo = (window._pianoUndo || []).filter((s) => !(s.ym === snap.ym && s.rep === snap.rep));
  delete window._pianoSessSnap[k];
  logAzione('Piano: annullate tutte le modifiche della sessione', snap.ym + ' · ' + snap.n + ' operazioni');
  toast('Piano riportato a inizio sessione (' + snap.n + ' operazioni annullate)');
  await renderPiano();
  return true;
}
async function pianoRipristina() {
  if (window._pianoAutoInCorso) {
    toast('Preparazione del piano in corso su questo PC: Annulla e Ripristina alla fine');
    return false;
  }
  if (typeof pianoLungaOccupato === 'function' && pianoLungaOccupato()) {
    toast(pianoLungaOccupato() + ' in corso su questo PC: Annulla e Ripristina alla fine');
    return false;
  }
  const rd = window._pianoRedo || (window._pianoRedo = []);
  if (!rd.length) {
    toast('Niente da ripristinare');
    return false;
  }
  if (!puoGestirePiano()) return false;
  // resta in Ripristina finche la scrittura non e confermata (vedi pianoAnnulla)
  const st = rd[rd.length - 1];
  if (!_pianoPassoVersioneConsentito(st)) return false;
  _pianoUndoChiudiAperto();
  const memoria = _pianoMemoriaDi(st);
  _pianoMeseSel = st.ym;
  _pianoVaiAlSettore(st.rep);
  // RIPRISTINA DALLO STORICO: le scritture dell annullamento tornano indietro, con lo
  // stesso controllo delle modifiche di altri
  if (await _pianoPassoConFinestra(st)) {
    let un = null;
    try {
      const esito = await _pianoAnnullaFinestra(st, { tieni: _pianoFiltroPasso(st) });
      _pianoTogliDallaPila(rd, st);
      if (esito.inizio) {
        un = {
          ym: st.ym,
          rep: st.rep,
          label: st.label,
          quando: new Date().toISOString(),
          righe: [],
          t0: esito.inizio,
          t1: esito.fine,
          celle: esito.celle,
          seguito: st.seguito || null,
          seguitoImport: st.seguitoImport || null,
        };
        window._pianoUndo = window._pianoUndo || [];
        window._pianoUndo.push(un);
        _pianoSessFinestra(st.ym, st.rep, un);
      }
    } catch (e) {
      toastErrore('Ripristina non riuscito: ' + ((e && e.message) || e));
      await renderPiano();
      return false;
    }
    if (un) {
      try {
        await _pianoRipristinaSeguito(st, un);
      } catch (e) {
        toastErrore('Ripristinato, ma non del tutto: ' + ((e && e.message) || e));
      }
    }
    logAzione('Piano: ripristinato', st.label + ' (' + st.ym + ')');
    toast('Ripristinato: ' + st.label);
    await renderPiano();
    return true;
  }
  // lo stato corrente del MESE DA RIPRISTINARE torna sull'Annulla (senza svuotare il
  // redo), letto dal database come fa Annulla. Prima si fotografava _pianoRighe, cioe
  // il mese sullo schermo: con Ripristina premuto da un altro mese la fotografia aveva
  // le righe sbagliate e un Annulla successivo cancellava il mese intero.
  let un;
  try {
    const fine = st.ym + '-' + String(_pianoUltimoGiorno(st.ym)).padStart(2, '0');
    const cur =
      (await secGet('piano?data=gte.' + st.ym + '-01&data=lte.' + fine + '&reparto_dip=eq.' + st.rep + '')) || [];
    un = {
      ym: st.ym,
      rep: st.rep,
      label: st.label,
      quando: new Date().toISOString(),
      righe: _pianoMappaRighe(cur, st.rep),
      seguito: st.seguito || null,
      seguitoImport: st.seguitoImport || null,
      passato: !!st.passato,
      versione: !!st.versione,
    };
  } catch (e) {
    toastErrore('Ripristina non riuscito: lettura del mese non riuscita');
    return false;
  }
  try {
    await _pianoRipristinaStato(st, { memoria: memoria, riapri: true });
  } catch (e) {
    toastErrore('Ripristina non riuscito: ' + ((e && e.message) || e));
    await renderPiano();
    return false;
  }
  _pianoTogliDallaPila(rd, st);
  (window._pianoUndo = window._pianoUndo || []).push(un);
  try {
    await _pianoRipristinaSeguito(st, un);
  } catch (e) {
    toastErrore('Ripristinato, ma non del tutto: ' + ((e && e.message) || e));
  }
  logAzione('Piano: ripristinato', st.label + ' (' + st.ym + ')');
  toast('Ripristinato: ' + st.label);
  await renderPiano();
  return true;
}
// CANC sulla selezione: cancella tutte le celle del blocco (con conferma)
// un operazione del Piano: alla fine il suo passo di Annulla si chiude
function pianoCancellaSelezione() {
  return _pianoOperazione(() => _pianoCancellaSelezioneEsegui());
}
async function _pianoCancellaSelezioneEsegui() {
  const avvisoRete = !!window._sessioneScadutaAvvisata;
  const b = window._pianoBlocco;
  if (!b || !b.completo || b.tab !== 'piano' || !puoGestirePiano()) return;
  const celle = _pianoBloccoCelle();
  const daCanc = [];
  celle.forEach((rigaC) =>
    rigaC.forEach((td) => {
      const tr = td.closest('tr');
      const g = parseInt(td.dataset.g);
      if (!tr || !tr.dataset.nome || !g) return;
      const dstr = _pianoMeseSel + '-' + String(g).padStart(2, '0');
      const r = _pianoRighe.find((x) => x.collaboratore === tr.dataset.nome && x.data === dstr);
      if (r) daCanc.push(r);
    }),
  );
  if (!daCanc.length) {
    toast('Nessuna cella piena nella selezione');
    return;
  }
  const it = (d) => String(d).split('-').reverse().join('.');
  const prot = daCanc.filter((r) => r.protetto).length;
  const domanda =
    'Cancellare ' +
    (daCanc.length === 1
      ? 'la cella ' + daCanc[0].codice + ' di ' + daCanc[0].collaboratore + ' del ' + it(daCanc[0].data)
      : daCanc.length + ' celle selezionate') +
    (prot ? (daCanc.length === 1 ? ' (protetta)' : ' (di cui ' + prot + ' protette)') : '') +
    '?';
  // giorni chiusi: UNA finestra con la domanda e il motivo (prima «Cancellare?» e poi il
  // motivo per ogni giorno chiuso); senza giorni chiusi la conferma di sempre
  if (typeof _pianoCancellaConMotivo === 'function') {
    if (
      !(await _pianoCancellaConMotivo(
        domanda,
        daCanc.map((x) => x.data),
      ))
    )
      return;
  } else {
    if (!(await chiediConferma(domanda))) return;
    for (const d of [...new Set(daCanc.map((x) => x.data))].sort()) if (!(await _pianoConsentiScrittura(d))) return;
  }
  const passo = _pianoUndoSnap('cancellazione di ' + daCanc.length + ' celle');
  // in UNA scrittura e solo se le celle sono ancora quelle mostrate (un collega puo
  // averle cambiate nel frattempo): altrimenti niente e cancellato e si ricarica
  let es;
  try {
    es = await _pianoScriviCelle(
      daCanc.map((r) => ({ collaboratore: r.collaboratore, data: r.data, atteso: _pianoAttesoDi(r), dati: null })),
    );
  } catch (e) {
    _pianoUndoScarta(passo);
    _pianoErroreScrittura('Celle NON cancellate: ', e, avvisoRete);
    return;
  }
  if (!es.ok) {
    _pianoUndoScarta(passo);
    await _pianoAvvisaConflitti(es.conflitti, 'Cancellazione non fatta');
    return;
  }
  try {
    _pianoMemoriaDopo(es.ops, es.righe);
    logAzione('Piano: celle cancellate da selezione', daCanc.length + ' celle (' + _pianoMeseSel + ')');
    toast('Cancellate ' + daCanc.length + ' celle');
    // tra le celle cancellate c'erano malattie: proposta di aggiornare il
    // Diario, una domanda per collaboratore con l'elenco dei giorni
    const perNomeM = {};
    daCanc.forEach((r) => {
      if (r.codice === 'M' || r.codice === 'M1')
        (perNomeM[r.collaboratore] = perNomeM[r.collaboratore] || []).push(r.data);
    });
    for (const nomeM of Object.keys(perNomeM)) await _pianoMalattiaViaDiario(nomeM, perNomeM[nomeM]);
    // lo stesso per le assenze in attesa di certificato (ASS), come per la cella singola
    const perNomeA = {};
    daCanc.forEach((r) => {
      if (r.codice === 'ASS') (perNomeA[r.collaboratore] = perNomeA[r.collaboratore] || []).push(r.data);
    });
    for (const nomeA of Object.keys(perNomeA)) await _pianoMalattiaViaDiario(nomeA, perNomeA[nomeA], { codice: 'ASS' });
    // turni tolti su festivi con diritto al recupero: si ricontrolla il conto CGF
    const perNomeF = {};
    daCanc.forEach((r) => (perNomeF[r.collaboratore] = (perNomeF[r.collaboratore] || []).concat([r])));
    for (const nomeF of Object.keys(perNomeF)) await _pianoFestiviPersiDopo(nomeF, perNomeF[nomeF]);
    renderPiano();
  } catch (e) {
    toastErrore('Celle cancellate, ma il seguito non è riuscito: ' + ((e && e.message) || e));
  }
}
// SCRIVERE UNA SIGLA SU PIU CELLE (richiesta del titolare 08/10/2026, come Excel): si
// selezionano le celle trascinando o con Maiusc+clic, si scrive la sigla (es. M) e Invio.
// Ogni cella passa dalle stesse regole della cella singola (sigla esistente, giorni chiusi,
// fuori rapporto, nota "Ex <sigla>" sotto la M, regole scritte nel commento), con UNA
// conferma, UN passo di Annulla e, per la malattia, una registrazione nel Diario per
// persona e periodo (non una domanda per giorno)
// un operazione del Piano (UN passo di Annulla anche se ogni cella passa da pianoSalvaCella)
function pianoScriviSuSelezione(codice, celle) {
  return _pianoOperazione(() => _pianoScriviSuSelezioneEsegui(codice, celle));
}
async function _pianoScriviSuSelezioneEsegui(codice, celle) {
  if (!puoGestirePiano()) return;
  codice = String(codice || '')
    .trim()
    .toUpperCase();
  if (!codice) return;
  if (!_pianoTurnoInfo(codice) && !_pianoCodiceInfo(codice)) {
    toastErrore(_pianoMessaggioSiglaSbagliata(codice));
    return;
  }
  if (codice === 'ND') {
    toastErrore('La ND si scrive una cella alla volta (chiede il tipo di non disponibilità)');
    return;
  }
  const lista = [];
  (celle || []).forEach((td) => {
    const tr = td && td.closest ? td.closest('tr[data-nome]') : null;
    const g = parseInt(td && td.dataset ? td.dataset.g : '');
    if (!tr || !g || !td.hasAttribute('ondblclick')) return; // solo celle modificabili
    const dstr = _pianoMeseSel + '-' + String(g).padStart(2, '0');
    const r = _pianoRighe.find((x) => x.collaboratore === tr.dataset.nome && x.data === dstr);
    if (r && r.codice === codice) return;
    lista.push({ nome: tr.dataset.nome, dstr: dstr, r: r });
  });
  if (!lista.length) {
    toast('Nelle celle selezionate c’è già ' + codice);
    return;
  }
  const persone = [...new Set(lista.map((x) => x.nome))];
  const prot = lista.filter((x) => x.r && x.r.protetto).length;
  if (
    !(await chiediConferma(
      'Scrivere ' +
        codice +
        ' su ' +
        lista.length +
        (lista.length === 1 ? ' cella' : ' celle') +
        ' (' +
        persone.length +
        (persone.length === 1 ? ' persona' : ' persone') +
        ')?' +
        (prot ? '\n\n' + prot + ' celle protette vengono sostituite.' : '') +
        (_pianoTurnoInfo(codice)
          ? '\n\nLe regole non rispettate (riposi, giorni di fila...) restano scritte nel commento delle celle e si elencano alla fine.'
          : ''),
    ))
  )
    return;
  // giorni chiusi: lo sblocco con motivo si chiede una volta per giorno, prima di scrivere
  for (const d of [...new Set(lista.map((x) => x.dstr))].sort()) if (!(await _pianoConsentiScrittura(d))) return;
  const passo = _pianoUndoSnap(codice + ' su ' + lista.length + ' celle');
  const blocco = { avvisi: [], malattie: {}, viaMalattia: {}, nonFormati: [], scritte: 0, fasce: null, conflitti: [] };
  window._pianoScritturaBlocco = blocco;
  const nonScritte = [];
  try {
    for (const x of lista) {
      const ok = await pianoSalvaCella(x.nome, x.dstr, codice);
      if (ok === false) nonScritte.push(x.nome + ' ' + x.dstr.split('-').reverse().join('.'));
    }
  } finally {
    window._pianoScritturaBlocco = null;
  }
  // nessuna cella scritta (rete, celle cambiate da un collega): nessun passo di Annulla
  if (!blocco.scritte) _pianoUndoScarta(passo);
  if (blocco.scritte)
    logAzione('Piano: ' + codice + ' su più celle', blocco.scritte + ' celle (' + _pianoMeseSel + ')');
  // MALATTIA: Rapporto e Diario una volta per persona e per periodo di giorni di fila
  for (const nome of Object.keys(blocco.malattie)) {
    const giorni = blocco.malattie[nome].sort((a, b) => (a.data < b.data ? -1 : 1));
    let ini = 0;
    for (let i = 1; i <= giorni.length; i++) {
      const fila =
        i < giorni.length &&
        new Date(giorni[i].data + 'T12:00:00') - new Date(giorni[i - 1].data + 'T12:00:00') === 86400000;
      if (fila) continue;
      const nDia = await _pianoMalattiaNelDiario(
        nome,
        giorni[ini].data,
        giorni[i - 1].data,
        true,
        giorni[ini].prima,
        codice === 'ASS' ? 'ASS' : '',
      );
      if (nDia)
        toast(
          nome +
            (codice === 'ASS' ? ': assenza (attesa certificato)' : ': malattia') +
            ' registrata anche nel Rapporto e nel Diario (' +
            nDia +
            ' giorni)',
        );
      ini = i;
    }
  }
  // M sostituite con altro: proposta di togliere quei giorni dal Diario (una per persona)
  for (const nome of Object.keys(blocco.viaMalattia)) await _pianoMalattiaViaDiario(nome, blocco.viaMalattia[nome]);
  for (const nome of Object.keys(blocco.viaAss || {}))
    await _pianoMalattiaViaDiario(nome, blocco.viaAss[nome], { codice: 'ASS' });
  renderPiano();
  if (_pianoViolLista !== null) {
    const rv = _pianoCalcolaViolazioni();
    _pianoViolCelle = rv.celle;
    _pianoViolLista = rv.lista.sort((a, b) => a.nome.localeCompare(b.nome) || a.giorno - b.giorno);
    _pianoRenderViolazioni();
  }
  toast(codice + ' scritto su ' + blocco.scritte + (blocco.scritte === 1 ? ' cella' : ' celle'));
  const righe = [];
  if (blocco.conflitti.length)
    righe.push(
      'Non scritte, cambiate da un collega mentre lavoravi (ricaricate):\n\u2022 ' +
        blocco.conflitti.map(_pianoConflittoTesto).join('\n\u2022 '),
    );
  else if (nonScritte.length) righe.push('Non scritte (vedi avviso): ' + nonScritte.join(', '));
  if (blocco.avvisi.length) righe.push('Regole da controllare:\n\u2022 ' + blocco.avvisi.join('\n\u2022 '));
  if (blocco.nonFormati.length) righe.push('Non formati per il turno: ' + [...new Set(blocco.nonFormati)].join(', '));
  if (righe.length) await mostraAvviso(righe.join('\n\n'), { titolo: codice + ' su più celle' });
  // MALATTIA SOPRA DEI TURNI: si propone chi li copre (una persona alla volta, la copertura
  // si apre nella sua finestra)
  for (const nome of Object.keys(blocco.malattie)) {
    const gg = blocco.malattie[nome].map((x) => x.data).sort();
    if (!blocco.malattie[nome].some((x) => _pianoTurnoInfo(x.prima))) continue;
    _pianoAvvisoCopertura(nome, gg[0], gg[gg.length - 1]);
  }
}
async function _pianoIncollaSuSelezione(tab, testo) {
  const celle = _pianoBloccoCelle();
  if (!celle.length) return;
  const grid = _pianoParseTsv(testo).filter((r) => r.some((x) => x !== ''));
  const singolo = grid.length === 1 && grid[0].length === 1;
  // colonne non vicine: un valore solo va su tutte le celle; un blocco no (come Excel)
  if (!singolo && window._pianoBlocco && Array.isArray(window._pianoBlocco.giorni)) {
    toast('Sulle colonne non vicine si incolla un valore solo (va su tutte le celle selezionate)');
    return;
  }
  const tutte = celle.flat();
  const primo = celle[0][0];
  const g0 = String(primo.dataset.g).padStart(2, '0');
  if (tab === 'piano') {
    if (singolo && tutte.length > 1) return pianoScriviSuSelezione(grid[0][0], tutte);
    const tr = primo.closest('tr[data-nome]');
    if (tr) return pianoIncollaDaClipboard({ nome: tr.dataset.nome, data: _pianoMeseSel + '-' + g0 }, testo);
    return;
  }
  if (singolo && tutte.length > 1) {
    const q = parseInt(grid[0][0]);
    if (isNaN(q) || q < 0 || q > 99) {
      toast('Nel fabbisogno si incollano numeri tra 0 e 99');
      return;
    }
    return fabbScriviSuSelezione(q, tutte);
  }
  const tr = primo.closest('tr[data-cod]');
  if (tr) return fabbIncollaDaClipboard({ codice: tr.dataset.cod, dstr: _pianoMeseSel + '-' + g0 }, testo);
}
function pianoBloccoClick(tab, el) {
  const b = window._pianoBlocco;
  if (b && b.tab === tab && b.t1.closest('table') === el.closest('table')) {
    // Shift+click: estende dalla cella àncora (come Excel)
    const t1 = b.t1;
    _pianoBloccoPulisci();
    window._pianoBlocco = { tab: tab, t1: t1, t2: el, completo: true };
    _pianoBloccoEvidenzia();
  } else {
    _pianoBloccoPulisci();
    window._pianoBlocco = { tab: tab, t1: el, t2: el, completo: true };
    _pianoBloccoEvidenzia();
  }
}
// === COLORI CELLE (come il secchiello di Excel): palette in alto, si
// applica alle celle SELEZIONATE; solo visivo per quella cella del piano,
// il colore predefinito del turno non cambia mai ===
// Stile di una cella in un'unica stringa ("#RRGGBB|bi": colore + flag
// b=grassetto i=corsivo), salvata dov'era il solo colore: nessun campo nuovo
function _stileCella(s) {
  const out = { c: '', b: false, i: false, t: '' };
  if (!s) return out;
  const parti = String(s).split('|');
  if (parti[0] && parti[0][0] === '#') out.c = _coloreExcel(parti[0]);
  const f = parti[1] || '';
  out.b = f.indexOf('b') >= 0;
  out.i = f.indexOf('i') >= 0;
  if (parti[2] && parti[2][0] === '#') out.t = parti[2];
  return out;
}
function _stileStr(st) {
  const f = (st.b ? 'b' : '') + (st.i ? 'i' : '');
  if (!st.c && !f && !st.t) return null;
  return (st.c || '') + '|' + f + (st.t ? '|' + st.t : '');
}
// Ultimo colore usato (secchiello stile Excel, condiviso piano+briefing).
// Ricorda anche "nessuno" ('' = barretta bianca barrata, il bottone toglie il colore)
function _colUltimo() {
  const v = localStorage.getItem('piano_col_ult');
  return v === null ? PIANO_COLORI_CELLA[0] : _coloreExcel(v);
}
function _colChipPaint(el, c) {
  el.style.background = c || '#fff';
  el.style.backgroundImage = c ? 'none' : 'linear-gradient(to top right, #fff 44%, #c0392b 47%, #c0392b 53%, #fff 56%)';
}
function _colUltimoSet(c) {
  localStorage.setItem('piano_col_ult', c || '');
  document.querySelectorAll('.col-ultimo-chip').forEach((el) => _colChipPaint(el, c));
}
function _colChipHtml() {
  const c = _colUltimo();
  return (
    '<span class="col-ultimo-chip" style="display:block;width:100%;height:4px;border:1px solid #999;border-radius:2px;background:' +
    (c || '#fff') +
    (c ? '' : ';background-image:linear-gradient(to top right, #fff 44%, #c0392b 47%, #c0392b 53%, #fff 56%)') +
    '"></span>'
  );
}
// GLI STESSI COLORI DEI FILE EXCEL DEL PIANO (22/12/2026, richiesta del titolare): prima erano
// tinte piu chiare, e un rosso scelto qui era diverso dal rosso importato
const PIANO_COLORI_CELLA = [
  '#FF0000',
  '#FFC000',
  '#FFFF00',
  '#92D050',
  '#00B0F0',
  '#CC99FF',
  '#FF99CC',
  '#D9D9D9',
  '#00B050',
  '#B9CDE5',
  '#FCD5B5',
  '#C3D69B',
];
// tavolozza di prima -> colore di adesso: le celle gia colorate, i briefing salvati e le
// evidenziazioni si vedono con il colore nuovo senza riscrivere i dati
const PIANO_COLORI_VECCHI = {
  '#FF6B6B': '#FF0000',
  '#FFB86B': '#FFC000',
  '#FFF06B': '#FFFF00',
  '#95E06C': '#92D050',
  '#6BCBFF': '#00B0F0',
  '#B39DDB': '#CC99FF',
  '#F48FB1': '#FF99CC',
  '#D7CCC8': '#D9D9D9',
};
const PIANO_COLORI_NOMI = {
  '#FF0000': 'Rosso',
  '#FFC000': 'Arancione',
  '#FFFF00': 'Giallo',
  '#92D050': 'Verde chiaro',
  '#00B0F0': 'Azzurro',
  '#CC99FF': 'Viola',
  '#FF99CC': 'Rosa',
  '#D9D9D9': 'Grigio',
  '#00B050': 'Verde',
  '#B9CDE5': 'Celeste',
  '#FCD5B5': 'Pesca',
  '#C3D69B': 'Verde oliva',
};
function _coloreExcel(c) {
  return (c && PIANO_COLORI_VECCHI[String(c).toUpperCase()]) || c || '';
}
function _pianoColoriBarHtml() {
  // secchiello stile Excel: il bottone applica subito l'ultimo colore usato
  // (chip colorata), la freccia apre la palette con formato G/C
  return (
    '<span style="position:relative;display:inline-flex;align-items:center">' +
    '<button class="btn-export pbar-btn pbar-color" title="Applica alle celle selezionate il colore mostrato nella barretta (per cambiarlo usa la freccia accanto)" onclick="event.stopPropagation();pianoApplicaColore(_colUltimo() || null)"><span style="display:flex;flex-direction:column;gap:3px;min-width:44px">Colora' +
    _colChipHtml() +
    '</span></button>' +
    '<button class="btn-export pbar-btn pbar-color" style="padding-left:6px;padding-right:6px" title="Scegli un altro colore o il formato (grassetto, corsivo)" onclick="event.stopPropagation();pianoColoriToggle()">&#9662;</button>' +
    '<div id="piano-colori-pop" style="display:none;position:absolute;top:110%;left:0;z-index:1000;background:var(--paper);border:1px solid var(--line);border-radius:4px;padding:8px;box-shadow:0 4px 14px rgba(0,0,0,.25);white-space:nowrap">' +
    PIANO_COLORI_CELLA.concat(_pianoColoriUsati())
      .map(
        (c) =>
          '<span data-c="' +
          c +
          '" onclick="pianoApplicaColore(\'' +
          c +
          '\')" style="display:inline-block;width:22px;height:22px;background:' +
          c +
          ';border:1px solid #999;border-radius:3px;margin:2px;cursor:pointer;vertical-align:middle"></span>',
      )
      .join('') +
    '<button data-c="" class="btn-export" style="font-size:var(--fs-sm,.8125rem);padding:2px 8px;margin-left:6px;vertical-align:middle" onclick="pianoApplicaColore(null)">Colore del turno</button>' +
    '<span style="display:inline-block;width:1px;height:20px;background:var(--line);margin:0 8px;vertical-align:middle"></span>' +
    '<button class="btn-export" style="font-size:var(--fs-sm,.8125rem);font-weight:700;padding:2px 10px;vertical-align:middle" title="Grassetto sulle celle selezionate (vista e stampa)" onclick="pianoApplicaFormato(\'b\')">G</button> ' +
    '<button class="btn-export" style="font-size:var(--fs-sm,.8125rem);font-style:italic;padding:2px 10px;vertical-align:middle" title="Corsivo sulle celle selezionate (vista e stampa)" onclick="pianoApplicaFormato(\'i\')">C</button>' +
    '<div style="margin-top:7px;padding-top:6px;border-top:1px solid var(--line)">' +
    '<span style="font-size:var(--fs-sm,.8125rem);color:var(--muted);vertical-align:middle;margin-right:4px">Testo:</span>' +
    PIANO_COLORI_TESTO.map(
      (c) =>
        '<span title="Colore del testo" onclick="pianoApplicaColoreTesto(\'' +
        c +
        '\')" style="display:inline-block;width:18px;height:18px;background:' +
        c +
        ';border:1px solid #999;border-radius:3px;margin:2px;cursor:pointer;vertical-align:middle"></span>',
    ).join('') +
    '<button class="btn-export" style="font-size:var(--fs-sm,.8125rem);padding:2px 8px;margin-left:4px;vertical-align:middle" onclick="pianoApplicaColoreTesto(null)">Auto</button>' +
    '</div>' +
    '<div style="margin-top:7px;padding-top:6px;border-top:1px solid var(--line)">' +
    '<button class="btn-export" style="font-size:var(--fs-sm,.8125rem);padding:2px 10px;vertical-align:middle" title="Memorizza colore e formato della prima cella selezionata" onclick="pianoCopiaFormato()">Copia formato</button> ' +
    '<button class="btn-export" style="font-size:var(--fs-sm,.8125rem);padding:2px 10px;vertical-align:middle" title="Applica il formato memorizzato alle celle selezionate" onclick="pianoIncollaFormato()">Incolla formato</button> ' +
    '<button class="btn-export btn-pericolo" style="font-size:var(--fs-sm,.8125rem);padding:2px 10px;vertical-align:middle" title="Toglie colori, grassetto e corsivo dalle celle selezionate (i turni non cambiano)" onclick="pianoCancellaFormato()">Cancella formato</button>' +
    '</div>' +
    '</div></span>'
  );
}
// colori gia usati nelle celle del mese (es. il rosso dei coordinatori preso dal
// file Excel): si mettono nella tavolozza per poterli dare uguali ad altre celle
function _pianoColoriUsati() {
  const conti = {};
  (typeof _pianoRighe !== 'undefined' ? _pianoRighe : []).forEach((r) => {
    const c = _stileCella(r.colore).c.toUpperCase();
    if (c) conti[c] = (conti[c] || 0) + 1;
  });
  const base = PIANO_COLORI_CELLA.map((c) => c.toUpperCase());
  return Object.keys(conti)
    .filter((c) => !base.includes(c))
    .sort((a, b) => conti[b] - conti[a])
    .slice(0, 8);
}
const PIANO_COLORI_TESTO = ['#000000', '#FF0000', '#0070C0', '#00B050', '#FF6600', '#7030A0', '#ffffff'];
// helper comune: righe del piano dentro la selezione corrente della griglia
function _pianoRigheSelezione() {
  const b = window._pianoBlocco;
  if (!b || !b.completo || b.tab !== 'piano') return null;
  const righe = [];
  _pianoBloccoCelle().forEach((rigaC) =>
    rigaC.forEach((td) => {
      const tr = td.closest('tr');
      const g = parseInt(td.dataset.g);
      if (!tr || !g) return;
      const dstr = _pianoMeseSel + '-' + String(g).padStart(2, '0');
      const r = _pianoRighe.find((x) => x.collaboratore === tr.dataset.nome && x.data === dstr);
      if (r) righe.push(r);
    }),
  );
  return righe;
}
// COLORI E FORMATO DELLE CELLE in UNA scrittura (tutto o niente) e solo se le celle sono
// ancora quelle mostrate. Prima una scrittura per cella senza controllo: un errore a
// meta lasciava meta selezione colorata e una cella fuori dai permessi risultava
// "salvata". lista: [{ r, colore }]. Ritorna il numero di celle scritte o null.
async function _pianoScriviColori(lista, label, avvisoRete) {
  const cambi = lista.filter((x) => (x.r.colore || null) !== (x.colore || null));
  if (!cambi.length) return 0;
  const passo = _pianoUndoSnap(label);
  const ora = new Date().toISOString();
  let es;
  try {
    es = await _pianoScriviCelle(
      cambi.map((x) => ({
        collaboratore: x.r.collaboratore,
        data: x.r.data,
        atteso: _pianoAttesoDi(x.r),
        dati: { colore: x.colore || null, operatore: getOperatore(), updated_at: ora },
      })),
    );
  } catch (e) {
    _pianoUndoScarta(passo);
    _pianoErroreScrittura('Formato NON salvato: ', e, avvisoRete);
    return null;
  }
  if (!es.ok) {
    _pianoUndoScarta(passo);
    await _pianoAvvisaConflitti(es.conflitti, 'Formato non salvato');
    return null;
  }
  _pianoMemoriaDopo(es.ops, es.righe);
  return cambi.length;
}
function _pianoScriviStili(righe, trasforma, label, msg) {
  return _pianoOperazione(async () => {
    const avvisoRete = !!window._sessioneScadutaAvvisata;
    const fatte = await _pianoScriviColori(
      righe.map((r) => ({ r: r, colore: trasforma(_stileCella(r.colore)) })),
      label,
      avvisoRete,
    );
    if (fatte === null) return;
    logAzione('Piano: ' + label, fatte + ' celle');
    toast(msg.replace('{n}', fatte));
    renderPiano();
  });
}
async function pianoApplicaColoreTesto(colore) {
  const p2 = document.getElementById('piano-colori-pop');
  if (p2) p2.style.display = 'none';
  if (!puoGestirePiano()) return;
  const righe = _pianoRigheSelezione();
  if (!righe || !righe.length) {
    toast('Seleziona prima le celle nella griglia');
    return;
  }
  await _pianoScriviStili(
    righe,
    (st) => {
      st.t = colore || '';
      return _stileStr(st);
    },
    colore ? 'colore testo' : 'colore testo tolto',
    colore ? 'Testo colorato su {n} celle' : 'Colore del testo tolto da {n} celle',
  );
}
function pianoCopiaFormato() {
  const p2 = document.getElementById('piano-colori-pop');
  if (p2) p2.style.display = 'none';
  const righe = _pianoRigheSelezione();
  if (!righe || !righe.length) {
    toast('Seleziona prima la cella da cui copiare il formato');
    return;
  }
  window._pianoFormatoCopiato = righe[0].colore || null;
  const st = _stileCella(window._pianoFormatoCopiato);
  toast(
    'Formato copiato' +
      (st.c || st.b || st.i || st.t
        ? ' (' +
          [st.c ? 'sfondo' : '', st.t ? 'testo' : '', st.b ? 'grassetto' : '', st.i ? 'corsivo' : '']
            .filter(Boolean)
            .join(', ') +
          ')'
        : ' (nessuno: incollandolo si pulisce)'),
  );
}
async function pianoIncollaFormato() {
  const p2 = document.getElementById('piano-colori-pop');
  if (p2) p2.style.display = 'none';
  if (!puoGestirePiano()) return;
  if (window._pianoFormatoCopiato === undefined) {
    toast('Prima usa "Copia formato" su una cella');
    return;
  }
  const righe = _pianoRigheSelezione();
  if (!righe || !righe.length) {
    toast('Seleziona le celle a cui applicare il formato');
    return;
  }
  const f = window._pianoFormatoCopiato;
  await _pianoScriviStili(righe, () => f, 'incolla formato', 'Formato applicato a {n} celle');
}
async function pianoCancellaFormato() {
  const p2 = document.getElementById('piano-colori-pop');
  if (p2) p2.style.display = 'none';
  if (!puoGestirePiano()) return;
  const righe = _pianoRigheSelezione();
  if (!righe || !righe.length) {
    toast('Seleziona prima le celle nella griglia');
    return;
  }
  await _pianoScriviStili(righe, () => null, 'cancella formato', 'Formato tolto da {n} celle');
}
// i pannelli a comparsa (palette colori del piano e del briefing) si
// chiudono cliccando in un punto qualsiasi fuori dal pannello
if (!window._popupCloseBound) {
  window._popupCloseBound = true;
  document.addEventListener('click', (e) => {
    const pop = document.getElementById('piano-colori-pop');
    if (
      pop &&
      pop.style.display !== 'none' &&
      !e.target.closest('#piano-colori-pop') &&
      !e.target.closest('.pbar-color')
    )
      pop.style.display = 'none';
    const bb = document.getElementById('brief-colori-bar');
    if (
      bb &&
      bb.style.display !== 'none' &&
      !e.target.closest('#brief-colori-bar') &&
      !e.target.closest('[onclick*="briefColoriToggle"], [onclick*="briefColoreApplica(_colUltimo"]')
    )
      bb.style.display = 'none';
  });
}
// La tavolozza sta SOPRA la pagina, agganciata al suo bottone e sempre intera nello schermo:
// dentro il riquadro (che taglia quello che esce) a destra se ne vedeva solo un pezzo
function _popColoriPosiziona(pop) {
  if (!pop || pop.style.display === 'none' || !pop.parentElement) return;
  const a = pop.parentElement.getBoundingClientRect();
  const W = document.documentElement.clientWidth;
  const H = window.innerHeight;
  pop.style.position = 'fixed';
  pop.style.maxWidth = W - 16 + 'px';
  pop.style.boxSizing = 'border-box';
  pop.style.whiteSpace = 'normal';
  pop.style.width = 'max-content';
  pop.style.left = Math.max(8, Math.min(a.left, W - 8 - pop.offsetWidth)) + 'px';
  const sotto = a.bottom + 4;
  const sopra = a.top - 4 - pop.offsetHeight;
  pop.style.top = (sotto + pop.offsetHeight > H - 8 && sopra >= 8 ? sopra : sotto) + 'px';
}
if (!window._popColoriBound) {
  window._popColoriBound = true;
  const segui = () =>
    ['piano-colori-pop', 'brief-colori-bar'].forEach((id) => _popColoriPosiziona(document.getElementById(id)));
  window.addEventListener('scroll', segui, true);
  window.addEventListener('resize', segui);
}
function pianoColoriToggle() {
  const p = document.getElementById('piano-colori-pop');
  if (!p) return;
  if (p.style.display !== 'none') {
    p.style.display = 'none';
    return;
  }
  // all'apertura si evidenzia il colore che le celle selezionate hanno adesso
  const cc = [];
  const b = window._pianoBlocco;
  if (b && b.completo && b.tab === 'piano') {
    _pianoBloccoCelle().forEach((rigaC) =>
      rigaC.forEach((td) => {
        const tr = td.closest('tr');
        const g = parseInt(td.dataset.g);
        if (!tr || !g) return;
        const dstr = _pianoMeseSel + '-' + String(g).padStart(2, '0');
        const r = _pianoRighe.find((x) => x.collaboratore === tr.dataset.nome && x.data === dstr);
        cc.push(r ? _stileCella(r.colore).c : '');
      }),
    );
  }
  const cur = cc.length && cc.every((x) => x === cc[0]) ? cc[0] : '__misto__';
  p.querySelectorAll('[data-c]').forEach((s) => {
    const on = s.dataset.c === cur;
    s.style.outline = on ? '2.5px solid #1a4a7a' : 'none';
    s.style.outlineOffset = on ? '1px' : '0';
  });
  p.style.display = 'block';
  _popColoriPosiziona(p);
}
async function pianoApplicaColore(colore) {
  const p = document.getElementById('piano-colori-pop');
  if (p) p.style.display = 'none';
  if (!puoGestirePiano()) return;
  const b = window._pianoBlocco;
  if (!b || !b.completo || b.tab !== 'piano') {
    toast('Seleziona prima le celle nella griglia (click o trascinamento)');
    return;
  }
  const celle = _pianoBloccoCelle();
  const lista = [];
  let senza = 0;
  for (const rigaC of celle) {
    for (const td of rigaC) {
      const tr = td.closest('tr');
      const nome = tr ? tr.dataset.nome : null;
      const g = parseInt(td.dataset.g);
      if (!nome || !g) continue;
      const dstr = _pianoMeseSel + '-' + String(g).padStart(2, '0');
      const r = _pianoRighe.find((x) => x.collaboratore === nome && x.data === dstr);
      if (!r) {
        senza++;
        continue;
      }
      const stC = _stileCella(r.colore);
      stC.c = colore || '';
      lista.push({ r: r, colore: _stileStr(stC) });
    }
  }
  await _pianoOperazione(async () => {
    const fatte = await _pianoScriviColori(
      lista,
      colore ? 'colore celle' : 'rimozione colore',
      !!window._sessioneScadutaAvvisata,
    );
    if (fatte === null) return;
    _colUltimoSet(colore || '');
    logAzione('Piano: colore celle', (colore || 'rimosso') + ' su ' + fatte + ' celle');
    toast(
      colore
        ? 'Colorate ' + fatte + ' celle' + (senza ? ' (' + senza + ' vuote saltate)' : '')
        : 'Colore rimosso da ' + fatte + ' celle',
    );
    renderPiano();
  });
}
// GRASSETTO / CORSIVO sulle celle selezionate (come Excel: se tutte le
// celle piene hanno gia' il formato lo toglie, altrimenti lo applica)
async function pianoApplicaFormato(f) {
  const p2 = document.getElementById('piano-colori-pop');
  if (p2) p2.style.display = 'none';
  if (!puoGestirePiano()) return;
  const b = window._pianoBlocco;
  if (!b || !b.completo || b.tab !== 'piano') {
    toast('Seleziona prima le celle nella griglia (click o trascinamento)');
    return;
  }
  const righeSel = [];
  _pianoBloccoCelle().forEach((rigaC) =>
    rigaC.forEach((td) => {
      const tr = td.closest('tr');
      const g = parseInt(td.dataset.g);
      if (!tr || !g) return;
      const dstr = _pianoMeseSel + '-' + String(g).padStart(2, '0');
      const r = _pianoRighe.find((x) => x.collaboratore === tr.dataset.nome && x.data === dstr);
      if (r) righeSel.push(r);
    }),
  );
  if (!righeSel.length) {
    toast('Nessuna cella piena nella selezione');
    return;
  }
  const on = !righeSel.every((r) => _stileCella(r.colore)[f]);
  await _pianoOperazione(async () => {
    const fatte = await _pianoScriviColori(
      righeSel.map((r) => {
        const stC = _stileCella(r.colore);
        stC[f] = on;
        return { r: r, colore: _stileStr(stC) };
      }),
      f === 'b' ? 'grassetto celle' : 'corsivo celle',
      !!window._sessioneScadutaAvvisata,
    );
    if (fatte === null) return;
    logAzione(
      'Piano: formato celle',
      (f === 'b' ? 'grassetto ' : 'corsivo ') + (on ? 'applicato' : 'tolto') + ' su ' + righeSel.length + ' celle',
    );
    toast((f === 'b' ? 'Grassetto' : 'Corsivo') + (on ? ' su ' : ' tolto da ') + righeSel.length + ' celle');
    renderPiano();
  });
}
// Click SINGOLO sulla cella della griglia: la SELEZIONA soltanto (come Excel);
// la modifica parte col DOPPIO click, con Invio/F2 o scrivendo una sigla.
// Le frecce spostano la cella attiva (vedi _pianoTastiCalendario).
function pianoCellaClick(nome, dstr, el) {
  if (window.event && window.event.shiftKey) {
    pianoBloccoClick('piano', el);
    return;
  }
  if (el && el.querySelector('input')) return; // gia in modifica
  _pianoSelezionaCella(el);
}
// cella attiva: si ricorda per persona e giorno, cosi sopravvive al ridisegno
function _pianoSelezionaCella(el, estendi) {
  if (!el) return;
  const tr = el.closest('tr[data-nome]');
  if (estendi && window._pianoBlocco && window._pianoBlocco.tab === 'piano') {
    window._pianoBlocco.t2 = el;
  } else {
    _pianoBloccoPulisci();
    window._pianoBlocco = { tab: 'piano', t1: el, t2: el, completo: true };
  }
  window._pianoCellaAttiva = {
    nome: tr ? tr.dataset.nome : '',
    g: el.dataset.g,
    ym: _pianoMeseSel,
    rep: _pianoReparto(),
  };
  window._fabbCellaAttiva = null; // una sola cella attiva: si lavora nel calendario
  window._pianoCellaAttivaEl = el;
  _pianoBloccoEvidenzia();
  // niente focus rimasto in un campo: i tasti vanno alla griglia
  const att = document.activeElement;
  if (att && att !== document.body && att.closest && att.closest('#piano-content') && att.tagName === 'INPUT')
    att.blur();
}
function _pianoCellaDi(nome, g) {
  const tr = document.querySelector(
    '#piano-content table[data-seltab="piano"] tr[data-nome="' + CSS.escape(nome) + '"]',
  );
  return tr ? tr.querySelector('td.piano-cella[data-g="' + g + '"]') : null;
}
function _pianoRipristinaCellaAttiva() {
  // c era una selezione di colonne: torna quella (dopo Canc, colore, incolla... come Excel)
  if (window._pianoColonneSel) {
    _pianoRipristinaColonne();
    return;
  }
  const a = window._pianoCellaAttiva;
  if (!a || _pianoTab !== 'calendario' || a.ym !== _pianoMeseSel || a.rep !== _pianoReparto()) return;
  const el = _pianoCellaDi(a.nome, a.g);
  if (!el) return;
  window._pianoBlocco = { tab: 'piano', t1: el, t2: el, completo: true };
  window._pianoCellaAttivaEl = el;
  _pianoBloccoEvidenzia();
}
// cella vicina: dx = colonne (giorni), dy = righe (collaboratori)
function _pianoCellaVicina(el, dx, dy) {
  if (!el) return null;
  const tr = el.closest('tr[data-nome]');
  if (!tr) return null;
  if (dx) {
    let td = el;
    do td = dx > 0 ? td.nextElementSibling : td.previousElementSibling;
    while (td && !(td.classList.contains('piano-cella') && td.dataset.g));
    return td;
  }
  let riga = tr;
  do riga = dy > 0 ? riga.nextElementSibling : riga.previousElementSibling;
  while (riga && !(riga.dataset && riga.dataset.nome && riga.offsetParent !== null));
  return riga ? riga.querySelector('td.piano-cella[data-g="' + el.dataset.g + '"]') : null;
}
function _pianoVaiACella(el, estendi) {
  if (!el) return;
  _pianoSelezionaCella(el, estendi);
  el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
// TASTIERA DEL CALENDARIO (come Excel), con una cella selezionata e nessun campo aperto:
// frecce = sposta (Maiusc = allarga la selezione), Tab = destra/sinistra,
// Invio o F2 = modifica, una lettera o un numero = modifica partendo da quel tasto
function _pianoTastiCalendario(e) {
  if (_pianoTab !== 'calendario' || typeof switchPage === 'undefined') return false;
  const b = window._pianoBlocco;
  if (!b || b.tab !== 'piano' || !b.t1 || !document.body.contains(b.t1)) return false;
  if (e.target && e.target.closest && e.target.closest('input,textarea,select,[contenteditable="true"]')) return false;
  if (document.querySelector('.finestra-velo:not([hidden]), #pwd-modal:not(.hidden), #profilo-modal:not(.hidden)'))
    return false;
  if (e.ctrlKey || e.metaKey || e.altKey) return false;
  const attiva =
    window._pianoCellaAttivaEl && document.body.contains(window._pianoCellaAttivaEl)
      ? window._pianoCellaAttivaEl
      : b.t1;
  const mosse = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] };
  if (mosse[e.key] && e.shiftKey && b.colonne) {
    e.preventDefault();
    _pianoAllargaColonne(b, mosse[e.key][0]);
    return true;
  }
  if (mosse[e.key]) {
    e.preventDefault();
    const base = e.shiftKey ? b.t2 || attiva : attiva;
    const dest = _pianoCellaVicina(base, mosse[e.key][0], mosse[e.key][1]);
    if (!dest) return true;
    if (e.shiftKey) {
      window._pianoBlocco.t2 = dest;
      _pianoBloccoEvidenzia();
      dest.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } else _pianoVaiACella(dest);
    return true;
  }
  if (e.key === 'Tab') {
    e.preventDefault();
    _pianoVaiACella(_pianoCellaVicina(attiva, e.shiftKey ? -1 : 1, 0));
    return true;
  }
  const editabile = attiva.hasAttribute('ondblclick');
  if (!editabile) return false;
  const tr = attiva.closest('tr[data-nome]');
  const dstr = _pianoMeseSel + '-' + String(attiva.dataset.g).padStart(2, '0');
  if (e.key === 'Enter' || e.key === 'F2') {
    e.preventDefault();
    pianoCellaInline(tr.dataset.nome, dstr, attiva);
    return true;
  }
  if (e.key.length === 1 && /[0-9A-Za-z]/.test(e.key)) {
    e.preventDefault();
    // piu celle selezionate: la sigla scritta va su tutte (pianoScriviSuSelezione)
    const celleSel = _pianoBloccoCelle().flat();
    pianoCellaInline(
      tr.dataset.nome,
      dstr,
      attiva,
      celleSel.length > 1 ? { iniziale: e.key.toUpperCase(), blocco: celleSel } : { iniziale: e.key.toUpperCase() },
    );
    return true;
  }
  return false;
}
function fabbCellaClick(codice, dstr, el) {
  if (window.event && window.event.shiftKey) {
    pianoBloccoClick('fabb', el);
    return;
  }
  if (el && el.querySelector('input')) return; // gia in modifica
  _fabbSelezionaCella(el);
}
// FABBISOGNO CON LA TASTIERA, come il calendario (richiesta del titolare 08/10/2026):
// la cella attiva si ricorda per turno e giorno, cosi sopravvive al ridisegno
function _fabbRicordaCella(el) {
  const tr = el && el.closest ? el.closest('tr[data-cod]') : null;
  if (!tr) return;
  window._fabbCellaAttiva = { cod: tr.dataset.cod, g: el.dataset.g, ym: _pianoMeseSel, rep: _pianoReparto() };
  window._pianoCellaAttiva = null; // una sola cella attiva: si lavora nel fabbisogno
}
function _fabbSelezionaCella(el, estendi) {
  if (!el) return;
  if (estendi && window._pianoBlocco && window._pianoBlocco.tab === 'fabb') window._pianoBlocco.t2 = el;
  else {
    _pianoBloccoPulisci();
    window._pianoBlocco = { tab: 'fabb', t1: el, t2: el, completo: true };
  }
  _fabbRicordaCella(el);
  window._fabbCellaAttivaEl = el;
  _pianoBloccoEvidenzia();
  el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
function _fabbCellaDi(cod, g) {
  const tr = document.querySelector(
    '#piano-content table[data-seltab="fabb"] tr[data-cod="' + CSS.escape(String(cod)) + '"]',
  );
  return tr ? tr.querySelector('td[data-g="' + g + '"]') : null;
}
function _fabbRipristinaCellaAttiva() {
  const a = window._fabbCellaAttiva;
  if (!a || _pianoTab !== 'calendario' || a.ym !== _pianoMeseSel || a.rep !== _pianoReparto()) return;
  const el = _fabbCellaDi(a.cod, a.g);
  if (!el) return;
  window._pianoBlocco = { tab: 'fabb', t1: el, t2: el, completo: true };
  window._fabbCellaAttivaEl = el;
  _pianoBloccoEvidenzia();
}
// cella vicina nel fabbisogno: dx = giorni, dy = turni
function _fabbCellaVicina(el, dx, dy) {
  if (!el) return null;
  const tr = el.closest('tr[data-cod]');
  if (!tr) return null;
  if (dx) {
    let td = el;
    do td = dx > 0 ? td.nextElementSibling : td.previousElementSibling;
    while (td && !td.dataset.g);
    return td;
  }
  let riga = tr;
  do riga = dy > 0 ? riga.nextElementSibling : riga.previousElementSibling;
  while (riga && !(riga.dataset && riga.dataset.cod));
  return riga ? riga.querySelector('td[data-g="' + el.dataset.g + '"]') : null;
}
function _fabbTasti(e) {
  if (_pianoTab !== 'calendario') return false;
  const b = window._pianoBlocco;
  if (!b || b.tab !== 'fabb' || !b.t1 || !document.body.contains(b.t1)) return false;
  if (e.target && e.target.closest && e.target.closest('input,textarea,select,[contenteditable="true"]')) return false;
  if (document.querySelector('.finestra-velo:not([hidden]), #pwd-modal:not(.hidden), #profilo-modal:not(.hidden)'))
    return false;
  if (e.ctrlKey || e.metaKey || e.altKey) return false;
  const attiva =
    window._fabbCellaAttivaEl && document.body.contains(window._fabbCellaAttivaEl) ? window._fabbCellaAttivaEl : b.t1;
  const mosse = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] };
  if (mosse[e.key] && e.shiftKey && b.colonne) {
    e.preventDefault();
    _pianoAllargaColonne(b, mosse[e.key][0]);
    return true;
  }
  if (mosse[e.key]) {
    e.preventDefault();
    const base = e.shiftKey ? b.t2 || attiva : attiva;
    const dest = _fabbCellaVicina(base, mosse[e.key][0], mosse[e.key][1]);
    if (!dest) return true;
    if (e.shiftKey) {
      window._pianoBlocco.t2 = dest;
      _pianoBloccoEvidenzia();
      dest.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } else _fabbSelezionaCella(dest);
    return true;
  }
  if (e.key === 'Tab') {
    e.preventDefault();
    _fabbSelezionaCella(_fabbCellaVicina(attiva, e.shiftKey ? -1 : 1, 0) || attiva);
    return true;
  }
  if (!attiva.hasAttribute('ondblclick')) return false; // senza il permesso: solo selezione
  const tr = attiva.closest('tr[data-cod]');
  const dstr = _pianoMeseSel + '-' + String(attiva.dataset.g).padStart(2, '0');
  const celleSel = _pianoBloccoCelle().flat();
  if (e.key === 'Enter' || e.key === 'F2') {
    e.preventDefault();
    fabbisognoInline(tr.dataset.cod, dstr, attiva);
    return true;
  }
  if (/^[0-9]$/.test(e.key)) {
    e.preventDefault();
    fabbisognoInline(
      tr.dataset.cod,
      dstr,
      attiva,
      celleSel.length > 1 ? { iniziale: e.key, blocco: celleSel } : { iniziale: e.key },
    );
    return true;
  }
  if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault();
    fabbScriviSuSelezione(0, celleSel.length ? celleSel : [attiva]);
    return true;
  }
  return false;
}
// stesso numero su piu celle del fabbisogno (0 = svuota), una conferma, un ridisegno
// qx = posti SE POSSIBILE (Fase 2): numero, oppure null = quelli di ogni cella restano come sono
async function fabbScriviSuSelezione(q, celle, qx) {
  if (!puoGestirePiano() || !_pianoAzioneAutoConsentita('fabbisogno')) return;
  const lista = [];
  (celle || []).forEach((td) => {
    const tr = td && td.closest ? td.closest('tr[data-cod]') : null;
    if (!tr || !td.dataset.g || !td.hasAttribute('ondblclick')) return;
    const dstr = _pianoMeseSel + '-' + String(td.dataset.g).padStart(2, '0');
    const es = _pianoFabbCache.find(
      (f) => f.turno_codice === tr.dataset.cod && f.data === dstr && _repartoDi(f) === _pianoReparto(),
    );
    const xEs = es ? parseInt(es.quantita_extra) || 0 : 0;
    const xNuovo = qx == null ? xEs : qx;
    if ((es ? es.quantita : 0) !== q || xEs !== xNuovo)
      lista.push({ cod: tr.dataset.cod, dstr: dstr, es: es, x: xNuovo });
  });
  if (!lista.length) return;
  const testoQ = q + (qx ? '+' + qx : '');
  if (
    lista.length > 1 &&
    !(await chiediConferma(
      (q || qx ? 'Mettere ' + testoQ + ' persone' : 'Svuotare il fabbisogno') +
        ' su ' +
        lista.length +
        ' celle del fabbisogno?',
    ))
  )
    return;
  try {
    for (const x of lista) {
      if (x.es && q === 0 && !x.x) await secDel('piano_fabbisogni', 'id=eq.' + x.es.id);
      else if (x.es) await secPatch('piano_fabbisogni', 'id=eq.' + x.es.id, { quantita: q, quantita_extra: x.x });
      else if (q > 0 || x.x > 0)
        await secPost('piano_fabbisogni', {
          data: x.dstr,
          turno_codice: x.cod,
          quantita: q,
          quantita_extra: x.x || 0,
          reparto_dip: _pianoReparto(),
        });
    }
    logAzione('Piano: fabbisogno', lista.length + ' celle → ' + testoQ + ' (' + _pianoMeseSel + ')');
  } catch (e) {
    toastErrore('Fabbisogno non salvato: ' + ((e && e.message) || e));
  }
  renderPiano();
}
function _pianoBloccoCelle() {
  const b = window._pianoBlocco;
  if (!b || !b.completo) return [];
  const tbody = b.t1.closest('tbody');
  const righe = [...tbody.rows];
  let r1 = righe.indexOf(b.t1.closest('tr'));
  let r2 = righe.indexOf(b.t2.closest('tr'));
  if (r1 > r2) [r1, r2] = [r2, r1];
  let g1 = parseInt(b.t1.dataset.g);
  let g2 = parseInt(b.t2.dataset.g);
  if (g1 > g2) [g1, g2] = [g2, g1];
  // colonne non vicine (Cmd/Ctrl+clic sulle intestazioni dei giorni): solo quei giorni
  const soloGiorni = Array.isArray(b.giorni) ? new Set(b.giorni) : null;
  const out = [];
  for (let ri = r1; ri <= r2; ri++) {
    // righe e giorni nascosti (o filtrati da Trova) non si toccano: come in Excel con il filtro
    if (righe[ri].style.display === 'none') continue;
    const riga = [];
    for (let g = g1; g <= g2; g++) {
      if (soloGiorni && !soloGiorni.has(g)) continue;
      const cel = righe[ri].querySelector('td[data-g="' + g + '"]');
      if (cel && !cel.classList.contains('col-nascosta')) riga.push(cel);
    }
    if (riga.length) out.push(riga);
  }
  return out;
}
// ===== SELEZIONE DI COLONNE INTERE (giorni), come Excel (richiesta del titolare 21/10/2026) =====
// Clic sull intestazione del giorno = tutta la colonna; trascinando sulle intestazioni (o
// scendendo nella griglia mentre si trascina) o con Maiusc+clic = piu colonne vicine;
// Cmd/Ctrl+clic = aggiunge o toglie una colonna anche non vicina, se la selezione attuale e
// gia di colonne (altrimenti ne comincia una nuova). Maiusc+frecce destra/sinistra allargano.
// La selezione e un BLOCCO come quello delle celle (window._pianoBlocco con l elenco dei
// giorni): copia, incolla, Canc, colore, formato e sigla scritta passano dalle stesse
// funzioni della selezione di celle, quindi dalle stesse protezioni (giorni chiusi con
// sblocco e motivo, celle bloccate e protette contate nella conferma, regole del turno).
// Le colonne sono collegate su tutte le tabelle del calendario (griglia, fabbisogno...).
function _pianoEvidenziaGiorni(gg) {
  document
    .querySelectorAll('#piano-content .col-selected, #piano-content .col-selected-header')
    .forEach((el) => el.classList.remove('col-selected', 'col-selected-header'));
  document.querySelectorAll('#piano-content table[data-seltab]').forEach((t) =>
    gg.forEach((g) => {
      const th = t.querySelector('thead th[data-g="' + g + '"]');
      if (th) th.classList.add('col-selected-header');
      t.querySelectorAll('tbody td[data-g="' + g + '"]').forEach((c) => c.classList.add('col-selected'));
    }),
  );
}
function _pianoSelezionaGiorni(tabEl, giorni, ancora) {
  if (!tabEl || !tabEl.dataset.seltab) return false;
  const gg = [...new Set((giorni || []).map((g) => parseInt(g)).filter((g) => g > 0))].sort((a, b) => a - b);
  _pianoBloccoPulisci();
  _pianoPulisciSelezioneRighe();
  if (!gg.length) return false;
  const rows = [...tabEl.querySelectorAll('tbody tr')].filter((r) => r.querySelector('td[data-g]'));
  const cella = (g, dalFondo) => {
    const lista = dalFondo ? rows.slice().reverse() : rows;
    for (const tr of lista) {
      const c = tr.querySelector('td[data-g="' + g + '"]');
      if (c) return c;
    }
    return null;
  };
  const t1 = cella(gg[0], false);
  const t2 = cella(gg[gg.length - 1], true);
  if (!t1 || !t2) return false;
  const vicini = gg[gg.length - 1] - gg[0] + 1 === gg.length;
  const tab = tabEl.dataset.seltab;
  window._pianoBlocco = {
    tab: tab,
    t1: t1,
    t2: t2,
    completo: true,
    colonne: true,
    giorni: vicini ? null : gg,
    ancora: parseInt(ancora) || gg[0],
  };
  // si ricorda per mese e settore: dopo un operazione (ridisegno) la selezione resta
  window._pianoColonneSel = {
    tab: tab,
    giorni: gg,
    ancora: parseInt(ancora) || gg[0],
    ym: _pianoMeseSel,
    rep: _pianoReparto(),
  };
  // cella attiva = la prima in alto della colonna (come Excel): Invio/una sigla partono da li
  window._pianoCellaAttiva = null;
  window._fabbCellaAttiva = null;
  if (tab === 'piano') window._pianoCellaAttivaEl = t1;
  if (tab === 'fabb') window._fabbCellaAttivaEl = t1;
  _pianoEvidenziaGiorni(gg);
  setTimeout(_pianoStatSelezione, 30);
  return true;
}
// Maiusc + destra/sinistra su una selezione di colonne: allarga o stringe dall ancora
// (su e giu non cambiano niente: le colonne sono gia intere)
function _pianoAllargaColonne(b, dx) {
  if (!dx) return;
  const tabEl = b.t1.closest('table');
  const gg = _pianoGiorniSelezionati(tabEl) || [];
  if (!gg.length) return;
  const ancora = b.ancora || gg[0];
  // l estremo che si muove e quello lontano dall ancora
  let fine = ancora === gg[0] ? gg[gg.length - 1] : gg[0];
  const visibile = (g) => {
    const th = tabEl.querySelector('thead th[data-g="' + g + '"]');
    return th && !th.classList.contains('col-nascosta');
  };
  let g = fine + dx;
  while (tabEl.querySelector('thead th[data-g="' + g + '"]') && !visibile(g)) g += dx;
  if (!visibile(g)) return;
  fine = g;
  const out = [];
  for (let x = Math.min(ancora, fine); x <= Math.max(ancora, fine); x++) out.push(x);
  _pianoSelezionaGiorni(tabEl, out, ancora);
  const th = tabEl.querySelector('thead th[data-g="' + fine + '"]');
  if (th) th.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
// TRASCINAMENTO SULLE INTESTAZIONI DEI GIORNI (mouse): premi su un giorno e trascina
// verso destra o sinistra (anche scendendo nella griglia); verso il bordo la griglia
// scorre da sola. Con Cmd/Ctrl l intervallo trascinato si aggiunge alle colonne gia scelte.
function _pianoColDragBind() {
  if (window._pianoColDragBound) return;
  window._pianoColDragBound = true;
  let cd = null; // { table, base, ancora, ultimo, mosso, togliUnica, cx, cy }
  let timer = null;
  const intervallo = (a, b) => {
    const out = [];
    for (let g = Math.min(a, b); g <= Math.max(a, b); g++) out.push(g);
    return out;
  };
  const applica = (g) => {
    if (!cd || !g || g === cd.ultimo) return;
    cd.ultimo = g;
    _pianoSelezionaGiorni(cd.table, cd.base.concat(intervallo(cd.ancora, g)), cd.ancora);
  };
  const giornoSotto = (x, y) => {
    const sotto = document.elementFromPoint(x, y);
    const c = sotto && sotto.closest ? sotto.closest('th[data-g], td[data-g]') : null;
    return c && cd && c.closest('table') === cd.table ? parseInt(c.dataset.g) || 0 : 0;
  };
  const fermaTimer = () => {
    if (timer) clearInterval(timer);
    timer = null;
  };
  document.addEventListener('mousedown', (e) => {
    if (e.button !== 0 || !e.target.closest) return;
    const th = e.target.closest('#piano-content table[data-seltab] thead th[data-g]');
    if (!th || e.target.closest('input,button,a,select,.chip-giorni-nascosti')) return;
    const table = th.closest('table');
    const g = parseInt(th.dataset.g);
    if (!g) return;
    e.preventDefault(); // niente selezione del testo delle intestazioni
    const att = document.activeElement;
    if (att && att.tagName === 'INPUT' && att.closest('#piano-content')) att.blur(); // chiude una modifica in corso
    nascondiPianoCtx();
    const giaSel = _pianoGiorniSelezionati(table);
    const b = window._pianoBlocco;
    if (e.shiftKey) {
      // Maiusc+clic: dall ancora (colonna di partenza o colonna della cella attiva) fino a qui
      const ancora =
        giaSel && b.ancora
          ? b.ancora
          : b && b.t1 && b.t1.closest('table') === table && parseInt(b.t1.dataset.g)
            ? parseInt(b.t1.dataset.g)
            : g;
      cd = { table, base: [], ancora, ultimo: null, mosso: true };
      applica(g);
      return;
    }
    if ((e.ctrlKey || e.metaKey) && giaSel) {
      // Cmd/Ctrl+clic su una colonna gia scelta la toglie; su un altra la aggiunge
      if (giaSel.includes(g)) {
        const resto = giaSel.filter((x) => x !== g);
        if (resto.length) _pianoSelezionaGiorni(table, resto, resto[0]);
        else _pianoBloccoPulisci();
        cd = null;
        return;
      }
      cd = { table, base: giaSel, ancora: g, ultimo: null, mosso: false };
      applica(g);
      return;
    }
    // clic semplice (o Cmd/Ctrl con una selezione di celle o righe: non si mescolano)
    const unica = !!(giaSel && giaSel.length === 1 && giaSel[0] === g && !(e.ctrlKey || e.metaKey));
    cd = { table, base: [], ancora: g, ultimo: null, mosso: false, togliUnica: unica };
    applica(g);
  });
  document.addEventListener('mousemove', (e) => {
    if (!cd) return;
    cd.cx = e.clientX;
    cd.cy = e.clientY;
    const g = giornoSotto(e.clientX, e.clientY);
    if (g && g !== cd.ultimo) {
      cd.mosso = true;
      cd.table.classList.add('sel-noselect');
      applica(g);
    }
    if (!timer)
      timer = setInterval(() => {
        if (!cd) return fermaTimer();
        const wrap = cd.table.closest('.piano-wrap');
        const M = 60;
        let dx = 0;
        if (cd.cx > window.innerWidth - M) dx = 24;
        else if (cd.cx < M) dx = -24;
        if (wrap) {
          const wr = wrap.getBoundingClientRect();
          if (cd.cx > wr.right - 30) dx = 24;
          else if (cd.cx < wr.left + 30 && wrap.scrollLeft > 0) dx = -24;
        }
        if (dx && wrap) {
          wrap.scrollLeft += dx;
          applica(giornoSotto(Math.max(1, Math.min(window.innerWidth - 1, cd.cx - Math.sign(dx) * 40)), cd.cy));
        }
      }, 60);
  });
  document.addEventListener('mouseup', () => {
    fermaTimer();
    if (!cd) return;
    // ri-clic sulla sola colonna gia selezionata: la toglie (come prima)
    if (cd.togliUnica && !cd.mosso) _pianoBloccoPulisci();
    cd.table.classList.remove('sel-noselect');
    cd = null;
  });
}
// giorni della selezione di colonne attuale (null se la selezione non e di colonne)
function _pianoGiorniSelezionati(tabEl) {
  const b = window._pianoBlocco;
  if (!b || !b.colonne || !b.t1 || (tabEl && b.t1.closest('table') !== tabEl)) return null;
  if (Array.isArray(b.giorni)) return b.giorni.slice();
  let g1 = parseInt(b.t1.dataset.g);
  let g2 = parseInt(b.t2.dataset.g);
  if (g1 > g2) [g1, g2] = [g2, g1];
  const out = [];
  for (let g = g1; g <= g2; g++) out.push(g);
  return out;
}
function _pianoRipristinaColonne() {
  const s = window._pianoColonneSel;
  if (!s || _pianoTab !== 'calendario' || s.ym !== _pianoMeseSel || s.rep !== _pianoReparto()) return;
  const t = document.querySelector('#piano-content table[data-seltab="' + s.tab + '"]');
  if (t) _pianoSelezionaGiorni(t, s.giorni, s.ancora);
}
// tasto destro sull intestazione di un giorno: i comandi della selezione di colonne
function mostraPianoCtxGiorni(e, tabEl, g) {
  e.preventDefault();
  const sel = _pianoGiorniSelezionati(tabEl);
  if (!sel || !sel.includes(g)) _pianoSelezionaGiorni(tabEl, [g], g);
  const gg = _pianoGiorniSelezionati(tabEl) || [g];
  const menu = _pianoCtxElemento();
  const tab = tabEl.dataset.seltab;
  const puoMod = (tab === 'piano' || tab === 'fabb') && puoGestirePiano();
  const voce = (label, icona, azione, attiva) =>
    attiva
      ? '<div class="piano-ctx-item" onclick="nascondiPianoCtx();' +
        azione +
        '"><i class="icx ' +
        icona +
        '"></i> ' +
        label +
        '</div>'
      : '';
  let h = '';
  h += voce('Copia', 'icx-modifica', 'pianoCopiaBlocco()', true);
  h += voce('Incolla (Excel/blocco)', 'icx-refresh', 'pianoIncollaSuColonne()', puoMod);
  h += voce('Cancella contenuto', 'icx-cestino', 'pianoCancellaSelezione()', puoMod && tab === 'piano');
  h += voce('Colore celle', 'icx-penna', 'pianoColoriToggle()', puoMod && tab === 'piano');
  h += voce(
    gg.length === 1 ? 'Nascondi giorno ' + gg[0] : 'Nascondi giorni selezionati',
    'icx-settings',
    'pianoNascondiGiorni(' + JSON.stringify(gg) + ')',
    true,
  );
  menu.innerHTML =
    '<div class="piano-ctx-head">' +
    (gg.length === 1 ? 'Giorno ' + gg[0] : gg.length + ' giorni (' + gg.join(', ') + ')') +
    '</div>' +
    h;
  menu.style.display = 'block';
  menu.style.left = Math.min(e.clientX, window.innerWidth - 230) + 'px';
  menu.style.top = Math.min(e.clientY, window.innerHeight - menu.offsetHeight - 10) + 'px';
}
// incolla dal menu: gli appunti del browser (o il riquadro per incollare a mano)
async function pianoIncollaSuColonne() {
  const b = window._pianoBlocco;
  if (!b || !b.completo) return;
  const testo = await _pianoTestoAppunti();
  if (testo && testo.trim()) _pianoIncollaSuSelezione(b.tab, testo);
}
// Toglie le marcature di riga e colonna: quando parte una selezione a
// trascinamento, quella precedente deve sparire (e viceversa).
function _pianoPulisciSelezioneRighe() {
  const s = typeof _pianoSparse === 'function' ? _pianoSparse() : null;
  if (s) {
    s.nomi.length = 0;
    s.giorni.length = 0;
  }
  document
    .querySelectorAll('#piano-content .row-selected, #piano-content .col-selected, #piano-content .col-selected-header')
    .forEach((el) => el.classList.remove('row-selected', 'col-selected', 'col-selected-header'));
  const bar = document.getElementById('piano-multibar');
  if (bar) bar.remove();
}
function _pianoBloccoEvidenzia() {
  _pianoPulisciSelezioneRighe();
  const celle = _pianoBloccoCelle();
  celle.forEach((riga, ri) =>
    riga.forEach((c, ci) => {
      c.classList.add('blocco-sel');
      // quadrante in grassetto: bordi marcati sul perimetro della selezione
      if (ri === 0) c.classList.add('bs-t');
      if (ri === celle.length - 1) c.classList.add('bs-b');
      if (ci === 0) c.classList.add('bs-l');
      if (ci === riga.length - 1) c.classList.add('bs-r');
    }),
  );
  // intestazioni della selezione in evidenza (giorni sopra, nome a sinistra)
  const b = window._pianoBlocco;
  if (!b || !celle.length) return;
  const table = b.t1.closest('table');
  let g1 = parseInt(b.t1.dataset.g);
  let g2 = parseInt(b.t2.dataset.g);
  if (g1 > g2) [g1, g2] = [g2, g1];
  for (let g = g1; g <= g2; g++) {
    const th = table.querySelector('thead th[data-g="' + g + '"]');
    if (th) th.classList.add('blocco-sel-head');
  }
  celle.forEach((riga) => {
    const primo = riga[0] && riga[0].closest('tr') && riga[0].closest('tr').firstElementChild;
    if (primo && !primo.dataset.g) primo.classList.add('blocco-sel-head');
  });
  setTimeout(_pianoStatSelezione, 30);
}
function _pianoBloccoPulisci() {
  document.querySelectorAll('#piano-content .tot-sel').forEach((el) => el.classList.remove('tot-sel'));
  // selezione di colonne: via anche il velo delle colonne (Esc, clic fuori)
  if (window._pianoBlocco && window._pianoBlocco.colonne)
    document
      .querySelectorAll('#piano-content .col-selected, #piano-content .col-selected-header')
      .forEach((el) => el.classList.remove('col-selected', 'col-selected-header'));
  window._pianoColonneSel = null;
  document
    .querySelectorAll('.blocco-sel, .bs-t, .bs-b, .bs-l, .bs-r, .blocco-sel-head')
    .forEach((c) => c.classList.remove('blocco-sel', 'bs-t', 'bs-b', 'bs-l', 'bs-r', 'blocco-sel-head'));
  window._pianoBlocco = null;
  setTimeout(_pianoStatSelezione, 30);
}
// === SELEZIONE COL TRASCINAMENTO (come Excel): mousedown su una cella e
// trascina; il click semplice continua ad aprire l'editor della cella ===
function _pianoDragBind() {
  if (window._pianoDragBound) return;
  window._pianoDragBound = true;
  let drag = null; // {tab, table, start, moved}
  const swallow = (e) => {
    e.stopPropagation();
    e.preventDefault();
    document.removeEventListener('click', swallow, true);
  };
  document.addEventListener('mousedown', (e) => {
    if (e.button !== 0 || e.shiftKey) return;
    if (e.target.closest('input,select,textarea,button,a')) return;
    const td = e.target.closest('td[data-g]');
    const tabEl = e.target.closest('table[data-seltab]');
    if (!td || !tabEl) return;
    // niente selezione del TESTO del browser (prenderebbe anche i nomi):
    // si copia solo il blocco marcato. Se c'è un editor aperto, lasciamo
    // partire il blur (il preventDefault bloccherebbe il cambio di focus)
    const att = document.activeElement;
    if (!att || att.tagName !== 'INPUT' || !att.closest('td')) e.preventDefault();
    drag = { tab: tabEl.dataset.seltab, table: tabEl, start: td, moved: false };
  });
  // click fuori dalle tabelle = deseleziona (come Excel); Esc idem
  document.addEventListener('click', (e) => {
    if (!e.target.closest('table[data-seltab], #piano-ctx, #piano-colori-pop')) {
      if (window._pianoBlocco) _pianoBloccoPulisci();
    }
    setTimeout(_pianoStatSelezione, 60);
  });
  document.addEventListener('keydown', (e) => {
    if (_pianoTastiCalendario(e)) return;
    if (_fabbTasti(e)) return;
    if (e.key === 'Escape' && window._pianoBlocco) _pianoBloccoPulisci();
    // CANC/Backspace: cancella le celle selezionate (con conferma)
    if (
      (e.key === 'Delete' || e.key === 'Backspace') &&
      window._pianoBlocco &&
      window._pianoBlocco.completo &&
      window._pianoBlocco.tab === 'piano' &&
      !e.target.closest('input,textarea,select')
    ) {
      e.preventDefault();
      pianoCancellaSelezione();
    }
    // Ctrl/Cmd+C copia il blocco marcato (solo le celle, mai i nomi); Ctrl/Cmd+V: evento paste sotto
    if (
      (e.ctrlKey || e.metaKey) &&
      (e.key === 'c' || e.key === 'C') &&
      window._pianoBlocco &&
      window._pianoBlocco.completo &&
      !e.target.closest('input,textarea,select') &&
      String(window.getSelection ? window.getSelection() : '') === ''
    ) {
      e.preventDefault();
      pianoCopiaBlocco();
    }
  });
  // CTRL/CMD+V sulla selezione, nel calendario e nel fabbisogno (come Excel): un solo
  // valore copiato va su tutte le celle selezionate; un blocco si incolla dalla prima
  document.addEventListener('paste', (e) => {
    if (typeof _pianoTab === 'undefined' || _pianoTab !== 'calendario') return;
    const b = window._pianoBlocco;
    if (!b || !b.completo || !b.t1 || !document.body.contains(b.t1)) return;
    if (b.tab !== 'piano' && b.tab !== 'fabb') return;
    if (e.target && e.target.closest && e.target.closest('input,textarea,select,[contenteditable="true"]')) return;
    const testo = (e.clipboardData && e.clipboardData.getData('text/plain')) || '';
    if (!testo.trim()) return;
    e.preventDefault();
    _pianoIncollaSuSelezione(b.tab, testo);
  });
  const estendi = (td) => {
    if (!drag || !td || td.closest('table') !== drag.table) return;
    if (td === drag.start && !drag.moved) return;
    drag.moved = true;
    drag.table.classList.add('sel-noselect');
    _pianoBloccoPulisci();
    window._pianoBlocco = { tab: drag.tab, t1: drag.start, t2: td, completo: true };
    _pianoBloccoEvidenzia();
  };
  document.addEventListener('mouseover', (e) => {
    if (!drag) return;
    estendi(e.target.closest('td[data-g]'));
  });
  // AUTO-SCROLL: trascinando verso il bordo la pagina scorre da sola e la
  // selezione continua (in basso/alto la finestra, a destra/sinistra la griglia)
  let scrollTimer = null;
  document.addEventListener('mousemove', (e) => {
    if (!drag) return;
    drag.cx = e.clientX;
    drag.cy = e.clientY;
    if (!scrollTimer) {
      scrollTimer = setInterval(() => {
        if (!drag || !drag.moved) return;
        const M = 70;
        let dy = 0;
        if (drag.cy > window.innerHeight - M) dy = 24;
        else if (drag.cy < 130) dy = -24;
        if (dy) window.scrollBy(0, dy);
        const wrap = drag.table.closest('.piano-wrap');
        let dx = 0;
        if (drag.cx > window.innerWidth - M) dx = 24;
        else if (drag.cx < M) dx = -24;
        if (dx && wrap) wrap.scrollLeft += dx;
        if (dy || dx) {
          const sotto = document.elementFromPoint(drag.cx, drag.cy);
          if (sotto) estendi(sotto.closest && sotto.closest('td[data-g]'));
        }
      }, 60);
    }
  });
  // TOTALI (Ore, D, N, OD, OP, SM, YTD): selezione a trascinamento come
  // nella griglia, oltre a click e Ctrl+click. Rettangolo righe x colonne.
  let dragT = null;
  const totCelle = (t) => [...t.querySelectorAll('tbody td[data-tot]')];
  const estendiTot = (td) => {
    if (!dragT || !td || td.closest('table') !== dragT.table) return;
    if (td === dragT.start && !dragT.moved) return;
    dragT.moved = true;
    dragT.table.classList.add('sel-noselect');
    const rIdx = (x) => [...dragT.table.querySelectorAll('tbody tr')].indexOf(x.closest('tr'));
    const r1 = rIdx(dragT.start);
    const r2 = rIdx(td);
    const c1 = parseInt(dragT.start.dataset.tot);
    const c2 = parseInt(td.dataset.tot);
    document.querySelectorAll('#piano-content .tot-sel').forEach((x) => x.classList.remove('tot-sel'));
    totCelle(dragT.table).forEach((x) => {
      const ri = rIdx(x);
      const ci = parseInt(x.dataset.tot);
      if (ri >= Math.min(r1, r2) && ri <= Math.max(r1, r2) && ci >= Math.min(c1, c2) && ci <= Math.max(c1, c2))
        x.classList.add('tot-sel');
    });
    _pianoStatSelezione();
  };
  document.addEventListener('mousedown', (e) => {
    window._pianoTotDragged = false;
    if (e.button !== 0 || e.shiftKey || e.ctrlKey || e.metaKey) return;
    const td = e.target.closest('td[data-tot]');
    if (!td) return;
    e.preventDefault();
    dragT = { table: td.closest('table'), start: td, moved: false };
  });
  document.addEventListener('mouseover', (e) => {
    if (!dragT) return;
    estendiTot(e.target.closest('td[data-tot]'));
  });
  // trascinando verso il bordo la pagina scorre da sola, come nella griglia
  let scrollTimerT = null;
  document.addEventListener('mousemove', (e) => {
    if (!dragT) return;
    dragT.cx = e.clientX;
    dragT.cy = e.clientY;
    if (!scrollTimerT) {
      scrollTimerT = setInterval(() => {
        if (!dragT || !dragT.moved) return;
        const M = 70;
        let dy = 0;
        if (dragT.cy > window.innerHeight - M) dy = 24;
        else if (dragT.cy < 130) dy = -24;
        if (dy) window.scrollBy(0, dy);
        const wrap = dragT.table.closest('.piano-wrap');
        let dx = 0;
        if (dragT.cx > window.innerWidth - M) dx = 24;
        else if (dragT.cx < M) dx = -24;
        if (dx && wrap) wrap.scrollLeft += dx;
        if (dy || dx) {
          const sotto = document.elementFromPoint(dragT.cx, dragT.cy);
          if (sotto && sotto.closest) estendiTot(sotto.closest('td[data-tot]'));
        }
      }, 60);
    }
  });
  document.addEventListener('mouseup', () => {
    if (scrollTimerT) {
      clearInterval(scrollTimerT);
      scrollTimerT = null;
    }
    if (!dragT) return;
    if (dragT.moved) {
      dragT.table.classList.remove('sel-noselect');
      // il click di rilascio non deve ridurre la selezione a una sola cella
      window._pianoTotDragged = true;
    }
    dragT = null;
  });
  document.addEventListener('mouseup', () => {
    if (scrollTimer) {
      clearInterval(scrollTimer);
      scrollTimer = null;
    }
    if (!drag) return;
    if (drag.moved) {
      drag.table.classList.remove('sel-noselect');
      // il click che segue il rilascio NON deve aprire l'editor della cella
      document.addEventListener('click', swallow, true);
      setTimeout(() => document.removeEventListener('click', swallow, true), 300);
    }
    drag = null;
  });
}
// Selezione "riga intera" / "colonne intere" impostata come blocco: così
// il tasto destro → Copia blocco funziona anche da qui (come Excel)
function _pianoBloccoDaColonne(tabEl, g1, g2) {
  if (!tabEl || !tabEl.dataset.seltab) return;
  const rows = [...tabEl.querySelectorAll('tbody tr')].filter((r) => r.querySelector('td[data-g]'));
  if (!rows.length) return;
  const t1 = rows[0].querySelector('td[data-g="' + g1 + '"]');
  const t2 = rows[rows.length - 1].querySelector('td[data-g="' + g2 + '"]');
  if (t1 && t2) window._pianoBlocco = { tab: tabEl.dataset.seltab, t1: t1, t2: t2, completo: true };
}
function _pianoBloccoDaRighe(tabEl, tr1, tr2) {
  if (!tabEl || !tabEl.dataset.seltab) return;
  const c1 = tr1.querySelectorAll('td[data-g]');
  const c2 = tr2.querySelectorAll('td[data-g]');
  if (!c1.length || !c2.length) return;
  window._pianoBlocco = { tab: tabEl.dataset.seltab, t1: c1[0], t2: c2[c2.length - 1], completo: true };
}
// === ANTEPRIMA IMMEDIATA DEI COMMENTI: al passaggio del mouse su una cella
// con commento la nota appare SUBITO (il tooltip del browser tarda secondi) ===
function _pianoTipBind() {
  if (window._pianoTipBound) return;
  window._pianoTipBound = true;
  let tip = null;
  const nascondi = () => {
    if (tip) tip.style.display = 'none';
  };
  document.addEventListener('mouseover', (e) => {
    const td = e.target.closest('td[data-commento]');
    if (!td) {
      nascondi();
      return;
    }
    if (!tip) {
      tip = document.createElement('div');
      tip.id = 'piano-tip';
      document.body.appendChild(tip);
    }
    tip.textContent = td.dataset.commento;
    tip.style.display = 'block';
    const rc = td.getBoundingClientRect();
    tip.style.left = Math.max(4, Math.min(rc.left, window.innerWidth - 264)) + 'px';
    tip.style.top = rc.bottom + 4 + 'px';
    // sospende il tooltip nativo (doppione): torna al mouseout
    if (td.title) {
      td.dataset.titSalvo = td.title;
      td.removeAttribute('title');
    }
  });
  document.addEventListener('mouseout', (e) => {
    const td = e.target.closest('td[data-commento]');
    if (td && td.dataset.titSalvo) {
      td.title = td.dataset.titSalvo;
      delete td.dataset.titSalvo;
    }
  });
  document.addEventListener('scroll', nascondi, true);
}
// === RIGHE E GIORNI NASCOSTI (come nascondere righe/colonne in Excel):
// solo visivo e per questo browser, i dati non si toccano mai ===
function _pianoNascostiKey() {
  return 'piano_nascosti_' + _pianoReparto();
}
function _pianoNascosti() {
  try {
    const o = JSON.parse(localStorage.getItem(_pianoNascostiKey()) || '{}');
    return { nomi: Array.isArray(o.nomi) ? o.nomi : [], giorni: Array.isArray(o.giorni) ? o.giorni : [] };
  } catch (e) {
    return { nomi: [], giorni: [] };
  }
}
function _pianoSalvaNascosti(o) {
  localStorage.setItem(_pianoNascostiKey(), JSON.stringify(o));
}
// ===== SELEZIONE MULTIPLA SPARSA (Ctrl+click su nomi e giorni) =====
// Shift+click prende un intervallo (gia' presente); Ctrl/Cmd+click aggiunge
// righe o giorni anche non vicini, e compare la barra con le azioni in blocco.
function _pianoSparse() {
  if (!window._pianoSparseSel) window._pianoSparseSel = { nomi: [], giorni: [] };
  return window._pianoSparseSel;
}
function _pianoSparseToggleNome(nome, riga) {
  // una selezione alla volta: quella a trascinamento sparisce, come in Excel
  if (window._pianoBlocco) _pianoBloccoPulisci();
  const s = _pianoSparse();
  const i = s.nomi.indexOf(nome);
  if (i >= 0) {
    s.nomi.splice(i, 1);
    if (riga) riga.classList.remove('row-selected');
  } else {
    s.nomi.push(nome);
    if (riga) riga.classList.add('row-selected');
  }
  _pianoSparseBar();
}
function _pianoSparseToggleGiorno(g) {
  if (window._pianoBlocco) _pianoBloccoPulisci();
  const s = _pianoSparse();
  const i = s.giorni.indexOf(g);
  if (i >= 0) s.giorni.splice(i, 1);
  else s.giorni.push(g);
  document.querySelectorAll('#piano-content table[data-seltab]').forEach((t) => {
    const th = t.querySelector('thead th[data-g="' + g + '"]');
    if (th) th.classList.toggle('col-selected-header', i < 0);
    t.querySelectorAll('tbody td[data-g="' + g + '"]').forEach((c) => c.classList.toggle('col-selected', i < 0));
  });
  _pianoSparseBar();
}
function _pianoSparseBar() {
  const s = _pianoSparse();
  let bar = document.getElementById('piano-multibar');
  if (!s.nomi.length && !s.giorni.length) {
    if (bar) bar.remove();
    return;
  }
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'piano-multibar';
    document.body.appendChild(bar);
  }
  const b = (label, onclick, rosso) =>
    '<button class="btn-export' +
    (rosso ? ' btn-pericolo' : '') +
    '" style="font-size:var(--fs-sm,.8125rem);padding:4px 12px" onclick="' +
    onclick +
    '">' +
    label +
    '</button>';
  let h = '';
  if (s.nomi.length) {
    h +=
      '<b>' +
      s.nomi.length +
      (s.nomi.length === 1 ? ' collaboratore' : ' collaboratori') +
      '</b> ' +
      b('Nascondi', 'pianoSparseNascondi()') +
      b('Stampa PDF', 'pianoSparseStampa()') +
      b('Colora celle', 'pianoSparseColora()');
  }
  if (s.giorni.length) {
    h +=
      (s.nomi.length ? ' &nbsp;&middot;&nbsp; ' : '') +
      '<b>' +
      s.giorni.length +
      (s.giorni.length === 1 ? ' giorno' : ' giorni') +
      '</b> ' +
      b('Nascondi giorni', 'pianoSparseNascondiGiorni()');
  }
  h += b('&#10005;', 'pianoSparsePulisci()', true);
  bar.innerHTML = h;
}
// ===== TROVA NEL PIANO =====
// Filtra le righe per nome oppure per sigla presente nel mese (es. "C8"):
// le celle che corrispondono alla sigla vengono evidenziate
// Ricerca dentro le tabelle riepilogo (Saldo, Statistiche): mostra solo le
// righe del collaboratore cercato; le righe senza data-nome (totali) restano
function pianoTabellaFiltra(q, tableId) {
  const testo = (q || '').trim().toLowerCase();
  const tab = document.getElementById(tableId);
  if (!tab) return;
  tab.querySelectorAll('tbody tr[data-nome]').forEach((tr) => {
    tr.style.display = !testo || tr.dataset.nome.toLowerCase().includes(testo) ? '' : 'none';
  });
}
function pianoCercaFiltra(q) {
  window._pianoCercaTesto = q || '';
  const testo = (q || '').trim().toLowerCase();
  const tab = document.querySelector('#piano-content table[data-seltab="piano"]');
  if (!tab) return;
  tab.querySelectorAll('td.cerca-hit').forEach((c) => c.classList.remove('cerca-hit'));
  tab.querySelectorAll('tbody tr[data-nome]').forEach((tr) => {
    if (!testo) {
      tr.style.display = '';
      return;
    }
    const nomeOk = tr.dataset.nome.toLowerCase().includes(testo);
    let siglaOk = false;
    if (!nomeOk) {
      tr.querySelectorAll('td[data-g]').forEach((td) => {
        if (td.textContent.trim().toLowerCase() === testo) {
          siglaOk = true;
          td.classList.add('cerca-hit');
        }
      });
    }
    tr.style.display = nomeOk || siglaOk ? '' : 'none';
  });
}
function pianoSparsePulisci() {
  const s = _pianoSparse();
  s.nomi = [];
  s.giorni = [];
  document.querySelectorAll('#piano-content .row-selected').forEach((el) => el.classList.remove('row-selected'));
  document
    .querySelectorAll('#piano-content .col-selected, #piano-content .col-selected-header')
    .forEach((el) => el.classList.remove('col-selected', 'col-selected-header'));
  _pianoSparseBar();
}
function pianoSparseNascondi() {
  const s = _pianoSparse();
  if (s.nomi.length) pianoNascondiRighe(s.nomi.slice());
  pianoSparsePulisci();
}
function pianoSparseNascondiGiorni() {
  const s = _pianoSparse();
  if (s.giorni.length) pianoNascondiGiorni(s.giorni.slice());
  pianoSparsePulisci();
}
function pianoSparseStampa() {
  const s = _pianoSparse();
  if (s.nomi.length) stampaPianoPDF(s.nomi.slice());
}
async function pianoSparseColora() {
  const s = _pianoSparse();
  if (!s.nomi.length || !puoGestirePiano()) return;
  const colore = _colUltimo() || null;
  const righe = _pianoRighe.filter((r) => s.nomi.includes(r.collaboratore));
  if (!righe.length) {
    toast('Nessuna cella piena per i collaboratori selezionati');
    return;
  }
  if (
    !(await chiediConferma(
      (colore ? 'Applico il colore del secchiello a ' : 'Tolgo il colore da ') +
        righe.length +
        ' celle di ' +
        s.nomi.length +
        ' collaboratori (mese ' +
        meseInParole(_pianoMeseSel, true) +
        ')?',
    ))
  )
    return;
  await _pianoOperazione(async () => {
    const fatte = await _pianoScriviColori(
      righe.map((r) => {
        const stC = _stileCella(r.colore);
        stC.c = colore || '';
        return { r: r, colore: _stileStr(stC) };
      }),
      'colore righe selezionate',
      !!window._sessioneScadutaAvvisata,
    );
    if (fatte === null) return;
    logAzione('Piano: colore righe multiple', s.nomi.length + ' collaboratori · ' + fatte + ' celle');
    toast('Colorate ' + fatte + ' celle');
    pianoSparsePulisci();
    renderPiano();
  });
}
function pianoNascondiRighe(nomi) {
  const o = _pianoNascosti();
  nomi.forEach((n) => {
    if (!o.nomi.includes(n)) o.nomi.push(n);
  });
  _pianoSalvaNascosti(o);
  _pianoApplicaNascosti();
  toast(nomi.length + (nomi.length === 1 ? ' riga nascosta' : ' righe nascoste'));
}
function pianoNascondiGiorni(gg) {
  window._pianoColonneSel = null; // i giorni nascosti escono dalla selezione
  const o = _pianoNascosti();
  gg.forEach((g) => {
    if (!o.giorni.includes(g)) o.giorni.push(g);
  });
  _pianoSalvaNascosti(o);
  _pianoApplicaNascosti();
  toast(gg.length + (gg.length === 1 ? ' giorno nascosto' : ' giorni nascosti'));
}
// rimostra SOLO alcune righe (dal chip sul confine, come Excel)
function pianoMostraRighe(nomi) {
  const o = _pianoNascosti();
  o.nomi = o.nomi.filter((n) => !nomi.includes(n));
  _pianoSalvaNascosti(o);
  _pianoApplicaNascosti();
  toast('Mostrate: ' + nomi.join(', '));
}
function pianoMostraGiorni(gg) {
  const o = _pianoNascosti();
  o.giorni = o.giorni.filter((g) => !gg.includes(g));
  _pianoSalvaNascosti(o);
  _pianoApplicaNascosti();
  toast('Giorni rimostrati: ' + gg.join(', '));
}
function pianoMostraNascosti() {
  _pianoSalvaNascosti({ nomi: [], giorni: [] });
  _pianoApplicaNascosti();
  toast('Righe e giorni di nuovo tutti visibili');
}
function _pianoApplicaNascosti() {
  const o = _pianoNascosti();
  // al ridisegno la selezione di colonne si rimette subito dopo (_pianoRipristinaCellaAttiva)
  const colSel = window._pianoColonneSel;
  _pianoBloccoPulisci();
  window._pianoColonneSel = colSel;
  // giorni: colonne collegate su TUTTE le tabelle (griglia, differenze, effettivi, pianificazione);
  // con table-layout:fixed va azzerata anche la <col> e ridotta la larghezza tabella
  document.querySelectorAll('#piano-content table[data-seltab]').forEach((t) => {
    t.querySelectorAll('th[data-g], td[data-g]').forEach((c) => {
      c.classList.toggle('col-nascosta', o.giorni.includes(parseInt(c.dataset.g)));
    });
    const offset = t.dataset.seltab === 'piano' ? 2 : 1;
    const cols = t.querySelectorAll('colgroup col');
    if (!t.dataset.wOrig) t.dataset.wOrig = parseInt(t.style.width) || t.offsetWidth;
    let tolti = 0;
    cols.forEach((col, i) => {
      const g = i - offset + 1;
      if (g < 1) return;
      if (!col.dataset.wOrig) col.dataset.wOrig = col.style.width || '37px';
      if (o.giorni.includes(g) && parseInt(col.dataset.wOrig)) {
        col.style.width = '0px';
        tolti += parseInt(col.dataset.wOrig) || 37;
      } else if (col.style.width === '0px') {
        col.style.width = col.dataset.wOrig;
      }
    });
    t.style.width = parseInt(t.dataset.wOrig) - tolti + 'px';
  });
  // GIORNI nascosti: chip sull'intestazione (come per le righe), cosi' si
  // vede subito che mancano colonne e si rimostrano con un click
  document.querySelectorAll('.chip-giorni-nascosti').forEach((c) => c.remove());
  const tabG = document.querySelector('#piano-content table[data-seltab="piano"]');
  if (tabG && o.giorni.length) {
    const ordinati = [...o.giorni].sort((a, b) => a - b);
    // gruppi contigui
    const gruppi = [];
    let cur = [ordinati[0]];
    ordinati.slice(1).forEach((g) => {
      if (g === cur[cur.length - 1] + 1) cur.push(g);
      else {
        gruppi.push(cur);
        cur = [g];
      }
    });
    gruppi.push(cur);
    gruppi.forEach((gr) => {
      // aggancio: il primo giorno visibile dopo il gruppo (o prima, se in coda)
      let th = null;
      for (let g = gr[gr.length - 1] + 1; g <= 31 && !th; g++)
        if (!o.giorni.includes(g)) th = tabG.querySelector('thead th[data-g="' + g + '"]');
      let inCoda = false;
      if (!th) {
        inCoda = true;
        for (let g = gr[0] - 1; g >= 1 && !th; g--)
          if (!o.giorni.includes(g)) th = tabG.querySelector('thead th[data-g="' + g + '"]');
      }
      if (!th) return;
      const chip = document.createElement('span');
      chip.className = 'chip-giorni-nascosti';
      chip.textContent = (inCoda ? '\u25c2' : '\u25b8') + gr.length;
      chip.title = 'Giorni nascosti: ' + gr.join(', ') + ' \u00b7 clicca per rimostrarli';
      const gr2 = gr.slice();
      chip.onclick = (e) => {
        e.stopPropagation();
        pianoMostraGiorni(gr2);
      };
      th.style.position = 'relative';
      th.prepend(chip);
    });
  }
  // righe: solo la griglia collaboratori
  document.querySelectorAll('#piano-content table[data-seltab="piano"] tbody tr[data-nome]').forEach((tr) => {
    tr.style.display = o.nomi.includes(tr.dataset.nome) ? 'none' : '';
  });
  // confine visibile come Excel: linea marcata + chip a sinistra del nome
  // che al passaggio dice chi c'è sotto ("Mostra: Andrada...") e al click li rimostra
  document.querySelectorAll('.chip-nascoste').forEach((c) => c.remove());
  document.querySelectorAll('.riga-dopo-nascoste').forEach((r) => r.classList.remove('riga-dopo-nascoste'));
  document.querySelectorAll('.riga-prima-nascoste').forEach((r) => r.classList.remove('riga-prima-nascoste'));
  const tbodyG = document.querySelector('#piano-content table[data-seltab="piano"] tbody');
  if (tbodyG && o.nomi.length) {
    const mettiChip = (tr, gruppo, inCoda) => {
      tr.classList.add(inCoda ? 'riga-prima-nascoste' : 'riga-dopo-nascoste');
      const cel = tr.querySelector('.piano-nome');
      if (!cel) return;
      const chip = document.createElement('span');
      chip.className = 'chip-nascoste';
      chip.textContent = (inCoda ? '▾' : '▸') + gruppo.length;
      chip.title = 'Mostra: ' + gruppo.join(', ');
      const g2 = gruppo.slice();
      chip.onclick = (e) => {
        e.stopPropagation();
        pianoMostraRighe(g2);
      };
      cel.prepend(chip);
    };
    const rows = [...tbodyG.querySelectorAll('tr[data-nome]')];
    let gruppo = [];
    let ultimaVisibile = null;
    rows.forEach((tr) => {
      if (o.nomi.includes(tr.dataset.nome)) {
        gruppo.push(tr.dataset.nome);
        return;
      }
      if (gruppo.length) {
        mettiChip(tr, gruppo, false);
        gruppo = [];
      }
      ultimaVisibile = tr;
    });
    if (gruppo.length && ultimaVisibile) mettiChip(ultimaVisibile, gruppo, true);
  }
  // barra "mostra tutto"
  const n = o.nomi.length + o.giorni.length;
  let bar = document.getElementById('piano-nascosti-bar');
  if (!n) {
    if (bar) bar.remove();
    return;
  }
  if (!bar) {
    const wrap = document.querySelector('#piano-content table[data-seltab="piano"]');
    if (!wrap) return;
    bar = document.createElement('div');
    bar.id = 'piano-nascosti-bar';
    wrap.closest('.piano-wrap').parentNode.insertBefore(bar, wrap.closest('.piano-wrap'));
  }
  bar.innerHTML =
    '<span style="font-size:var(--fs-sm,.8125rem);color:var(--muted)">Nascosti: ' +
    (o.nomi.length ? o.nomi.length + ' righe' : '') +
    (o.nomi.length && o.giorni.length ? ' + ' : '') +
    (o.giorni.length ? o.giorni.length + ' giorni (' + o.giorni.sort((a, b) => a - b).join(', ') + ')' : '') +
    '</span> <button class="btn-export" style="font-size:var(--fs-sm,.8125rem);padding:2px 10px;margin-left:8px" onclick="pianoMostraNascosti()">Mostra tutto</button>';
  bar.style.cssText = 'padding:4px 2px 6px';
}
function pianoCopiaBlocco() {
  const celle = _pianoBloccoCelle();
  if (!celle.length) {
    toast('Nessun blocco: Shift+click su due celle per selezionarlo');
    return;
  }
  const tab = window._pianoBlocco.tab;
  const tsv = celle
    .map((riga) =>
      riga
        .map((c) => {
          let t = (c.textContent || '').trim();
          if (tab === 'fabb' && t.includes('/')) t = t.split('/').pop();
          return t;
        })
        .join('\t'),
    )
    .join('\n');
  navigator.clipboard.writeText(tsv).then(
    () => toast('Copiate ' + celle.length * celle[0].length + ' celle (incollabili anche in Excel)'),
    () => toast('Clipboard non disponibile'),
  );
}
// testo dagli appunti, con ripiego manuale se il browser nega la lettura
async function _pianoTestoAppunti() {
  try {
    const t = await navigator.clipboard.readText();
    if (t && t.trim()) return t;
  } catch (e) {}
  return new Promise((res) => {
    const m = document.getElementById('pwd-modal');
    const mc = document.getElementById('pwd-modal-content');
    if (!m || !mc) {
      chiediTesto('Incolla qui il contenuto copiato (una riga per collaboratore, celle separate da TAB):', '', {
        titolo: 'Incolla',
      }).then((v) => res(v || ''));
      return;
    }
    mc.innerHTML =
      '<h3 style="margin-bottom:8px">Incolla</h3><p style="font-size:var(--fs-sm,.8125rem);color:var(--muted);margin-bottom:8px">Premi Ctrl+V (Cmd+V su Mac) nel riquadro: puoi incollare celle copiate da Excel o dal Diario.</p>' +
      '<textarea id="incolla-txt" style="width:100%;height:140px;font-family:monospace;font-size:var(--fs-md,.875rem);padding:8px"></textarea>' +
      '<div style="margin-top:10px;display:flex;gap:10px"><button class="btn-export" onclick="window._incollaOk()">Incolla</button><button class="btn-export" onclick="window._incollaAnnulla()">Annulla</button></div>';
    m.classList.remove('hidden');
    setTimeout(() => document.getElementById('incolla-txt').focus(), 100);
    window._incollaOk = () => {
      const v = document.getElementById('incolla-txt').value;
      m.classList.add('hidden');
      res(v);
    };
    window._incollaAnnulla = () => {
      m.classList.add('hidden');
      res('');
    };
  });
}
function _pianoParseTsv(testo) {
  return testo
    .replace(/\r/g, '')
    .split('\n')
    .map((r) => r.split('\t').map((x) => x.trim()));
}
// incolla nel PIANO a partire dalla cella target (righe = collaboratori in
// ordine visivo, colonne = giorni)
// un operazione del Piano: alla fine il suo passo di Annulla si chiude
function pianoIncollaDaClipboard(target, testoDato) {
  return _pianoOperazione(() => _pianoIncollaDaClipboardEsegui(target, testoDato));
}
async function _pianoIncollaDaClipboardEsegui(target, testoDato) {
  if (!puoGestirePiano()) return;
  const testo = testoDato != null ? testoDato : await _pianoTestoAppunti();
  if (!testo.trim()) return;
  const grid = _pianoParseTsv(testo);
  const nomiVis = [...document.querySelectorAll('#piano-content .piano-table tbody tr[data-nome]')].map(
    (tr) => tr.dataset.nome,
  );
  const start = nomiVis.indexOf(target.nome);
  if (start < 0) {
    toast('Cella di partenza non trovata');
    return;
  }
  const ym = _pianoMeseSel;
  const nGiorni = _pianoUltimoGiorno(ym);
  const g0 = parseInt(target.data.split('-')[2]);
  const daPatch = [];
  const daInserire = [];
  let scartate = 0;
  let fuori = 0;
  let fuoriContratto = 0;
  const riservate = []; // celle con lucchetto (motivo) o compleanno: come a mano, non si sovrascrivono
  const ndFissi = []; // ND solo ai jolly (come a mano)
  grid.forEach((riga, i) => {
    const nome = nomiVis[start + i];
    if (!nome) {
      fuori += riga.filter((x) => x).length;
      return;
    }
    riga.forEach((val, j) => {
      const g = g0 + j;
      const cod = String(val || '')
        .trim()
        .toUpperCase();
      if (!cod) return;
      if (g > nGiorni) {
        fuori++;
        return;
      }
      if (!_pianoTurnoInfo(cod) && !_pianoCodiceInfo(cod)) {
        scartate++;
        return;
      }
      const dstr = ym + '-' + String(g).padStart(2, '0');
      // dopo la fine del contratto (o prima dell assunzione) non si incolla
      if (typeof _pianoOperativoIl === 'function' && !_pianoOperativoIl(nome, dstr)) {
        fuoriContratto++;
        return;
      }
      const ex = _pianoRighe.find((x) => x.collaboratore === nome && x.data === dstr);
      if (ex && ex.codice !== cod && _pianoCellaRiservata(ex)) {
        riservate.push(nome + ' ' + dstr.substring(8, 10) + ' (' + _pianoCellaRiservata(ex) + ')');
        return;
      }
      if (cod === 'ND' && !(ex && ex.codice === 'ND') && !_pianoEJolly(nome)) {
        ndFissi.push(nome + ' ' + dstr.substring(8, 10));
        return;
      }
      if (ex) {
        if (ex.codice !== cod)
          daPatch.push({ id: ex.id, codice: cod, nomeRef: nome, data: dstr, prima: ex.codice, riga: ex });
      } else {
        daInserire.push({
          collaboratore: nome,
          data: dstr,
          codice: cod,
          protetto: true,
          generato: false,
          reparto_dip: _pianoReparto(),
        });
      }
    });
  });
  if (!daPatch.length && !daInserire.length) {
    toast(
      'Niente da incollare' +
        (scartate ? ' (' + scartate + ' sigle sconosciute)' : '') +
        (riservate.length ? ' · ' + riservate.length + ' celle bloccate con motivo' : '') +
        (ndFissi.length ? ' · ND ai fissi non ammessa' : ''),
    );
    return;
  }
  // REGOLE PRIMA DI SCRIVERE (come la cella scritta a mano): le violazioni NUOVE che le celle
  // incollate creerebbero, per persona (riposo 11 ore, giorni di fila, riposo settimanale, ore
  // della settimana...). Prima si avvisava solo dopo aver scritto.
  let regoleInc = null;
  try {
    const mosseInc = daPatch
      .map((x) => ({ nome: x.nomeRef, data: x.data, codice: x.codice }))
      .concat(daInserire.map((x) => ({ nome: x.collaboratore, data: x.data, codice: x.codice })));
    const vi = await _pianoViolazioniMosse(mosseInc);
    regoleInc = Object.keys(vi)
      .map((n) => ({ nome: n, msg: vi[n].filter((v) => !v.ore) }))
      .filter((x) => x.msg.length);
  } catch (e) {
    regoleInc = null; // senza controllo resta l avviso dopo la scrittura
  }
  const testoRegoleInc =
    regoleInc && regoleInc.length
      ? '\n\n\u26a0 REGOLE: ' +
        regoleInc.length +
        (regoleInc.length === 1 ? ' persona violerebbe' : ' persone violerebbero') +
        ' le regole:\n' +
        regoleInc
          .slice(0, 10)
          .map(
            (x) =>
              '   – ' +
              x.nome +
              ': ' +
              x.msg
                .slice(0, 3)
                .map((v) => v.data.split('-').reverse().join('.').substring(0, 5) + ' ' + v.msg)
                .join('; '),
          )
          .join('\n') +
        (regoleInc.length > 10 ? '\n   ... e altre ' + (regoleInc.length - 10) : '') +
        '\nConfermando, le celle si incollano comunque e la violazione resta segnata in Valida.'
      : '';
  if (
    !(await chiediConferma(
      'Incollo a partire da ' +
        target.nome +
        ' / giorno ' +
        g0 +
        '?\n\n• ' +
        daInserire.length +
        ' celle nuove\n• ' +
        daPatch.length +
        ' celle sovrascritte' +
        (scartate ? '\n• ' + scartate + ' sigle sconosciute scartate' : '') +
        (fuori ? '\n• ' + fuori + ' celle oltre i bordi del mese/lista (ignorate)' : '') +
        (fuoriContratto
          ? '\n• ' + fuoriContratto + ' celle fuori dal contratto (dopo la fine o prima dell’assunzione: ignorate)'
          : '') +
        (riservate.length
          ? '\n• ' +
            riservate.length +
            ' celle bloccate con motivo, non toccate: ' +
            riservate.slice(0, 6).join('; ') +
            (riservate.length > 6 ? ' e altre' : '')
          : '') +
        (ndFissi.length
          ? '\n• ND ai fissi non incollata (vale solo per i jolly): ' + ndFissi.slice(0, 6).join('; ')
          : '') +
        testoRegoleInc,
    ))
  )
    return;
  if (regoleInc && regoleInc.length)
    logAzione(
      'Incolla: regole confermate',
      regoleInc.map((x) => x.nome + ': ' + x.msg.map((v) => v.data + ' ' + v.msg).join('; ')).join(' | '),
    );
  // giorni chiusi: ogni giorno toccato va sbloccato con motivo, come per la singola cella
  const dateIncolla = new Set(daInserire.map((x) => x.data));
  daPatch.forEach((p) => {
    const rr = _pianoRighe.find((x) => x.id === p.id);
    if (rr) dateIncolla.add(rr.data);
  });
  for (const d of [...dateIncolla].sort()) if (!(await _pianoConsentiScrittura(d))) return;
  if (daPatch.length + daInserire.length > 3000) {
    toastErrore('Troppe celle da incollare in una volta (' + (daPatch.length + daInserire.length) + ', massimo 3000)');
    return;
  }
  const avvisoRete = !!window._sessioneScadutaAvvisata;
  const passo = _pianoUndoSnap('incolla nel piano');
  // TUTTE LE CELLE IN UNA SCRITTURA (tutto o niente) e solo se sono ancora quelle
  // mostrate: prima scritture a gruppi di 10 e un inserimento che sovrascriveva la cella
  // messa nel frattempo da un collega; un errore a meta lasciava l incolla a meta
  const adesso = new Date().toISOString();
  const opsInc = daPatch
    .map((p) => ({
      collaboratore: p.nomeRef,
      data: p.data,
      atteso: _pianoAttesoDi(p.riga),
      dati: Object.assign(
        { codice: p.codice, protetto: true, generato: false, operatore: getOperatore(), updated_at: adesso },
        // M incollata sopra una sigla: stessa nota della M scritta a mano
        (p.codice === 'M' || p.codice === 'M1') && p.prima
          ? { commento: ('Ex ' + p.prima + ' - ' + getOperatore()).substring(0, 400) }
          : _pianoNotaCopreFinita(p.riga, p.codice, getOperatore()),
      ),
    }))
    .concat(
      daInserire.map((x) => {
        const dati = Object.assign({ operatore: getOperatore() }, x);
        delete dati.collaboratore;
        delete dati.data;
        return {
          collaboratore: x.collaboratore,
          data: x.data,
          atteso: _pianoAttesoVisto(x.collaboratore, x.data, null),
          dati,
        };
      }),
    );
  let esInc;
  try {
    esInc = await _pianoScriviCelle(opsInc);
  } catch (e) {
    _pianoUndoScarta(passo);
    _pianoErroreScrittura('Incolla NON fatto: ', e, avvisoRete);
    return;
  }
  if (!esInc.ok) {
    _pianoUndoScarta(passo);
    await _pianoAvvisaConflitti(esInc.conflitti, 'Incolla non fatto');
    return;
  }
  _pianoMemoriaDopo(esInc.ops, esInc.righe);
  try {
    logAzione('Incolla nel piano', target.nome + ' g' + g0 + ' · ' + (daPatch.length + daInserire.length) + ' celle');
    toast('Incollate ' + (daPatch.length + daInserire.length) + ' celle');
    _pianoBloccoPulisci();
    _pianoViolCelle = {};
    _pianoViolLista = null;
    // STESSI COLLEGAMENTI della cella scritta a mano (prima l incolla li saltava):
    // M -> Rapporto e Diario, M tolta -> Diario, CGF caduto in malattia, festivi persi
    const cambiIncolla = daPatch
      .map((p) => ({ nome: p.nomeRef, data: p.data, prima: p.prima, dopo: p.codice }))
      .concat(daInserire.map((x) => ({ nome: x.collaboratore, data: x.data, prima: '', dopo: x.codice })));
    const perNomeInc = {};
    cambiIncolla.forEach((c) => (perNomeInc[c.nome] = (perNomeInc[c.nome] || []).concat([c])));
    for (const nomeI of Object.keys(perNomeInc)) {
      const lista = perNomeInc[nomeI].sort((x, y) => (x.data < y.data ? -1 : 1));
      const isM = (c) => c === 'M' || c === 'M1';
      // periodi consecutivi di M nuove: una registrazione per periodo
      const nuoveM = lista.filter((c) => isM(c.dopo) && !isM(c.prima));
      let i0 = 0;
      while (i0 < nuoveM.length) {
        let i1 = i0;
        while (i1 + 1 < nuoveM.length && _pianoGiornoPrima(nuoveM[i1 + 1].data) === nuoveM[i1].data) i1++;
        for (let k = i0; k <= i1; k++)
          if (nuoveM[k].prima === 'CGF' && typeof _pianoRimettiCgf === 'function')
            await _pianoRimettiCgf(nomeI, nuoveM[k].data);
        await _pianoMalattiaNelDiario(nomeI, nuoveM[i0].data, nuoveM[i1].data, true, nuoveM[i0].prima);
        i0 = i1 + 1;
      }
      const tolteM = lista.filter((c) => isM(c.prima) && !isM(c.dopo)).map((c) => c.data);
      if (tolteM.length) await _pianoMalattiaViaDiario(nomeI, tolteM);
      await _pianoFestiviPersiDopo(
        nomeI,
        lista.filter((c) => c.prima && !_pianoTurnoInfo(c.dopo)).map((c) => ({ data: c.data, codice: c.prima })),
      );
    }
    await renderPiano();
    // regole (riposo, consecutivi, ore settimanali...) sulle celle incollate:
    // la tabella si ricalcola e le violazioni nuove si elencano (prima nessun avviso)
    try {
      const esitoV = _pianoCalcolaViolazioni();
      const vc = (esitoV && esitoV.celle) || {};
      const violInc = cambiIncolla
        .map((c) => ({ c: c, v: vc[c.nome + '|' + c.data] || vc[c.nome + '|' + parseInt(c.data.substring(8, 10))] }))
        .filter((x) => x.v && x.v.length);
      if (violInc.length) {
        // le celle con regole da controllare si bordano di rosso nel calendario
        _pianoViolCelle = vc;
        _pianoViolLista = esitoV.lista;
        renderPiano();
      }
      // gia detto prima di scrivere: qui solo se il controllo di prima non e riuscito
      if (violInc.length && !regoleInc)
        await mostraAvviso(
          'Regole da controllare nelle celle incollate:\n\n' +
            violInc
              .slice(0, 15)
              .map(
                (x) =>
                  '\u2022 ' +
                  x.c.nome +
                  ' ' +
                  x.c.data.split('-').reverse().join('.') +
                  ' (' +
                  x.c.dopo +
                  '): ' +
                  x.v.join(' | '),
              )
              .join('\n') +
            (violInc.length > 15 ? '\n... e altre ' + (violInc.length - 15) : '') +
            '\n\nLe celle sono bordate di rosso nel calendario.',
          { titolo: 'Incolla: regole' },
        );
    } catch (e) {}
    // M incollata sopra dei turni: si propone chi li copre (una persona alla volta)
    for (const nomeI of Object.keys(perNomeInc)) {
      const mT = perNomeInc[nomeI].filter((c) => (c.dopo === 'M' || c.dopo === 'M1') && _pianoTurnoInfo(c.prima));
      if (!mT.length) continue;
      const dd = mT.map((c) => c.data).sort();
      _pianoAvvisoCopertura(nomeI, dd[0], dd[dd.length - 1]);
    }
    const coppieNF = daInserire
      .map((x) => ({ nome: x.collaboratore, codice: x.codice, commento: '' }))
      .concat(daPatch.map((p) => ({ nome: p.nomeRef || '', codice: p.codice, commento: '' })));
    setTimeout(async () => {
      await _pianoProponiCertificazioniBulk(coppieNF);
      await controllaFormazioniCompletate(true);
    }, 400);
  } catch (e) {
    // le celle sono scritte: qui si ferma solo il seguito (Diario, CGF, regole)
    console.error(e);
    toastErrore('Celle incollate, ma il seguito non è riuscito: ' + ((e && e.message) || e));
  }
}
// menu contestuale sul FABBISOGNO: copia blocco / incolla numeri
function fabbCtxMenu(e, codice, dstr) {
  e.preventDefault();
  let menu = document.getElementById('piano-ctx');
  if (!menu) return;
  window._fabbCtxSel = { codice: codice, dstr: dstr };
  const puoMod = puoGestirePiano() && puoAzioniAutoPiano('fabbisogno');
  let h =
    '<div class="piano-ctx-head">Fabbisogno ' +
    escP(codice) +
    ' · ' +
    new Date(dstr + 'T12:00:00').toLocaleDateString('it-IT') +
    '</div>';
  if (window._pianoBlocco && window._pianoBlocco.completo)
    h +=
      '<div class="piano-ctx-item" onclick="nascondiPianoCtx();pianoCopiaBlocco()"><i class="icx icx-modifica"></i> Copia blocco selezionato</div>';
  if (puoMod)
    h +=
      '<div class="piano-ctx-item" onclick="nascondiPianoCtx();fabbIncollaDaClipboard()"><i class="icx icx-refresh"></i> Incolla numeri qui (Excel/blocco)</div>';
  menu.innerHTML = h;
  menu.style.display = 'block';
  menu.style.left = Math.min(e.clientX, window.innerWidth - 230) + 'px';
  menu.style.top = Math.min(e.clientY, window.innerHeight - 120) + 'px';
}
async function fabbIncollaDaClipboard(targetDato, testoDato) {
  // il fabbisogno si modifica solo con il permesso Modificare il fabbisogno (v359)
  if (!_pianoAzioneAutoConsentita('fabbisogno')) return;
  const target = targetDato || window._fabbCtxSel;
  if (!puoGestirePiano() || !target) return;
  const testo = testoDato != null ? testoDato : await _pianoTestoAppunti();
  if (!testo.trim()) return;
  const grid = _pianoParseTsv(testo);
  // ordine dei turni come mostrati nella tabella fabbisogno (righe con data-cod: prima
  // si cercava la tabella dal clic delle celle, che dalla v421 apre con il doppio clic)
  const tavFabb = document.querySelector('#piano-content table[data-seltab="fabb"]');
  if (!tavFabb) return;
  const codiciVis = [...tavFabb.querySelectorAll('tbody tr[data-cod]')].map((tr) => tr.dataset.cod);
  const start = codiciVis.indexOf(target.codice);
  if (start < 0) return;
  const ym = _pianoMeseSel;
  const nGiorni = _pianoUltimoGiorno(ym);
  const g0 = parseInt(target.dstr.split('-')[2]);
  const ops = [];
  let scartate = 0;
  grid.forEach((riga, i) => {
    const cod = codiciVis[start + i];
    if (!cod) return;
    riga.forEach((val, j) => {
      const g = g0 + j;
      if (g > nGiorni) return;
      const v = String(val || '').trim();
      if (v === '') return;
      const q = parseInt(v);
      if (isNaN(q) || q < 0) {
        scartate++;
        return;
      }
      ops.push({ codice: cod, data: ym + '-' + String(g).padStart(2, '0'), q: q });
    });
  });
  if (!ops.length) {
    toast('Nessun numero da incollare');
    return;
  }
  if (
    !(await chiediConferma(
      'Incollo il fabbisogno da ' +
        target.codice +
        ' / giorno ' +
        g0 +
        '?\n\n• ' +
        ops.length +
        ' celle (0 = rimuove)' +
        (scartate ? '\n• ' + scartate + ' valori non numerici scartati' : ''),
    ))
  )
    return;
  try {
    for (let i = 0; i < ops.length; i += 10)
      await Promise.all(
        ops.slice(i, i + 10).map(async (op) => {
          // cella per cella in un colpo solo (vecchio valore tolto e nuovo scritto insieme)
          await secSostituisci(
            'piano_fabbisogni',
            'data=eq.' +
              op.data +
              '&turno_codice=eq.' +
              encodeURIComponent(op.codice) +
              '&reparto_dip=eq.' +
              _pianoReparto(),
            op.q > 0 ? [{ data: op.data, turno_codice: op.codice, quantita: op.q, reparto_dip: _pianoReparto() }] : [],
          );
        }),
      );
    logAzione('Incolla fabbisogno', target.codice + ' g' + g0 + ' · ' + ops.length + ' celle');
    toast('Fabbisogno incollato: ' + ops.length + ' celle');
    _pianoBloccoPulisci();
    renderPiano();
  } catch (e) {
    console.error(e);
    toast('Errore incolla fabbisogno');
  }
}

// ============================================================
// MIGLIORA ORE · secondo passaggio dopo la bozza: sposta turni
// GENERATI (non protetti) da chi è sopra le ore dovute a chi è
// sotto, stesso giorno e stesse regole (idoneità, consecutivi,
// riposo 11h, tolleranza). La copertura del fabbisogno non cambia.
// ============================================================
// un operazione del Piano: alla fine il suo passo di Annulla si chiude
function miglioraOrePiano() {
  return _pianoOperazione(() => _miglioraOrePianoEsegui());
}
async function _miglioraOrePianoEsegui() {
  if (!_pianoAzioneAutoConsentita('genera')) return; // azione automatica: permesso apposito
  if (!puoGestirePiano()) return;
  await _pianoCaricaStoriaGruppi(_pianoReparto()).catch(() => {}); // idoneita come la bozza
  const ym = _pianoMeseSel;
  const nGiorni = _pianoUltimoGiorno(ym);
  const da = ym + '-01';
  const a = ym + '-' + String(nGiorni).padStart(2, '0');
  let righe;
  {
    const tutteRighe = (await secGet('piano?data=gte.' + da + '&data=lte.' + a + '')) || [];
    const repM = _pianoReparto();
    righe = tutteRighe.filter((r) => {
      if (_repartoDi(r) === repM) return true;
      const infoM = _pianoCollabInfo(r.collaboratore);
      return !!(infoM && String(infoM.reparti_extra || '').trim() && _pianoAppartieneAlReparto(infoM));
    });
  }
  const nomi = collaboratoriCache.filter((c) => c.attivo !== false && _pianoAppartieneAlReparto(c)).map((c) => c.nome);
  const cella = {};
  const rigaDi = {};
  righe.forEach((r) => {
    const k = r.collaboratore + '|' + parseInt(r.data.split('-')[2]);
    cella[k] = r.codice;
    rigaDi[k] = r;
  });
  // CONFINE DEL MESE: le due settimane prima e dopo con indice continuo (0, -1... e
  // oltre l ultimo giorno), cosi giorni di fila, riposo e giorni a settimana contano
  // anche a cavallo del mese (come bozza e copertura malattia)
  try {
    const primo = new Date(da + 'T12:00:00');
    const bDa = new Date(primo);
    bDa.setDate(bDa.getDate() - 14);
    const bAl = new Date(primo);
    bAl.setDate(bAl.getDate() + nGiorni + 13);
    const bordo = (await secGet('piano?data=gte.' + dataLocaleISO(bDa) + '&data=lt.' + da + '')) || [];
    const bordo2 = (await secGet('piano?data=gt.' + a + '&data=lte.' + dataLocaleISO(bAl) + '')) || [];
    [...bordo, ...bordo2].forEach((r) => {
      const idx = Math.round((new Date(String(r.data).substring(0, 10) + 'T12:00:00') - primo) / 86400000) + 1;
      if (_pianoTurnoInfo(r.codice) || !cella[r.collaboratore + '|' + idx])
        cella[r.collaboratore + '|' + idx] = r.codice;
    });
  } catch (e) {
    // senza i giorni a cavallo del mese i riposi e i giorni di fila non si controllano:
    // meglio fermarsi che proporre spostamenti sbagliati
    toastErrore('Sistema le ore fermato: non riesco a leggere i giorni prima e dopo il mese. Riprova.', 8000);
    return;
  }
  const infoDi = {};
  nomi.forEach((n) => (infoDi[n] = _pianoCollabInfo(n, ym) || {}));
  const ore = {};
  righe.forEach((r) => {
    if (!nomi.includes(r.collaboratore)) return;
    const pct = parseFloat((infoDi[r.collaboratore] || {}).percentuale) || 1;
    ore[r.collaboratore] = (ore[r.collaboratore] || 0) + _pianoOreDiRiga(r, pct);
  });
  await _pianoAggiornaYtd(nomi);
  await _pianoCaricaOreMese(_pianoMeseSel);
  const saldo = {};
  const fissi = nomi.filter((n) => !infoDi[n].is_jolly);
  fissi.forEach((n) => {
    const pct = parseFloat(infoDi[n].percentuale) || 1;
    const obiettivo = _pianoObiettivoConSaldo(
      n,
      (_pianoGgDovuti(n, ym) / 7) * _pianoOreSett * pct,
      _pianoUltimoGiorno(ym),
    );
    saldo[n] = (ore[n] || 0) - obiettivo;
  });
  const maxCons = parseInt(_pianoRegolaVal('max_consecutivi')) || 5;
  const minRiposo = parseFloat(_pianoRegolaVal('min_riposo_ore')) || 11;
  // lavoro: turni e codici di lavoro (JG, U, corsi...), come in Valida
  const lavora = (cod) => _pianoIsLavoro(cod);
  const consecOk = (nome, g) => {
    // catena consecutiva risultante aggiungendo un turno il giorno g (anche a cavallo
    // del mese: indici 0, -1... e oltre l ultimo giorno)
    let n = 1;
    for (let k = g - 1; k >= g - 20 && lavora(cella[nome + '|' + k] || ''); k--) n++;
    for (let k = g + 1; k <= g + 20 && lavora(cella[nome + '|' + k] || ''); k++) n++;
    return n <= maxCons;
  };
  const riposoOk = (nome, g, t) => {
    const prev = _pianoTurnoInfo(cella[nome + '|' + (g - 1)] || '');
    if (prev && prev.ora_fine && t.ora_inizio) {
      const finePrev = _pianoOra(prev.ora_fine);
      const fineAbs = finePrev <= _pianoOra(prev.ora_inizio) ? 24 + finePrev : finePrev;
      if (24 + _pianoOra(t.ora_inizio) - fineAbs < minRiposo) return false;
    }
    const next = _pianoTurnoInfo(cella[nome + '|' + (g + 1)] || '');
    if (next && next.ora_fine && t.ora_fine) {
      const fineT = _pianoOra(t.ora_fine);
      const fineTAbs = fineT <= _pianoOra(t.ora_inizio) ? 24 + fineT : fineT;
      if (24 + _pianoOra(next.ora_inizio) - fineTAbs < minRiposo) return false;
    }
    return true;
  };
  // malattie e giorni dopo la fine del rapporto: chi e li non riceve turni
  const malattie = Object.assign(_pianoMalattieMese(ym), _pianoFineMese(ym));
  // ordine dei donatori: prima i jolly (coprono i buchi dei fissi), fra loro chi ha la
  // quota piu alta del proprio obiettivo (equita); poi i fissi piu sopra le ore
  const quotaJ = (n) => {
    const lim = _pianoLimitiOre(n, nGiorni);
    return lim.obiettivo > 0 ? (ore[n] || 0) / lim.obiettivo : 0;
  };
  const peso = (n) => (infoDi[n].is_jolly ? 10000 + quotaJ(n) : saldo[n] || 0);
  // donatori: turni GENERATI non protetti di chi è sopra (fissi sopra o jolly)
  // solo giorni che devono ancora arrivare e aperti: il passato e un documento,
  // e oggi si sta gia lavorando (prima si spostavano anche i turni passati)
  const _oggiMO = _pianoOggiStr();
  const donatrici = righe
    .filter(
      (r) =>
        String(r.data).substring(0, 10) > _oggiMO &&
        _pianoGiornoScrivibile(String(r.data).substring(0, 10)) &&
        r.generato &&
        !r.protetto &&
        _pianoTurnoInfo(r.codice) &&
        nomi.includes(r.collaboratore) &&
        (infoDi[r.collaboratore].is_jolly || (saldo[r.collaboratore] || 0) > 1),
    )
    .sort((x, y) => peso(y.collaboratore) - peso(x.collaboratore));
  // STESSE REGOLE DI VALIDA per chi da e chi riceve: uno spostamento non deve creare
  // nessuna violazione nuova (riposo singolo dopo 4 giorni, riposo attorno alla
  // domenica, ore della settimana, giorni a settimana, chi fa cosa...). Prima si
  // controllavano solo riposo 11 ore e giorni di fila: il resto lo scopriva Valida dopo.
  // Le ore del mese sono lo scopo dello spostamento: non contano qui.
  const ctxV = _pianoCtxViolazioni(ym);
  const assenteMO = _pianoAssenzeLettore();
  const violPersona = (n) =>
    _pianoChiaviViolazioni(
      n,
      ym,
      (k) => cella[n + '|' + k],
      (k) => rigaDi[n + '|' + k],
      ctxV,
    );
  const nuoveViolazioni = (n, prima) => _pianoViolazioniNuove(prima, violPersona(n)).length > 0;
  // REGOLE DI GRUPPO (limiti e minimi per funzione nel giorno e nel mese, SUP di notte,
  // livello minimo...): le stesse di Valida, sulle righe del settore con lo stato
  // simulato. Prima non si guardavano: uno spostamento poteva mettere due SUP nello
  // stesso giorno o un SUP in piu nel mese, e lo diceva Valida dopo.
  const repMO = _pianoReparto();
  const conGruppiMO = (pianoRegoleGruppoCache || []).some((r) => r.attivo !== false && _repartoDi(r) === repMO);
  const righeSim = righe.map((r) => Object.assign({}, r));
  const simDi = {};
  righeSim.forEach((r) => (simDi[r.collaboratore + '|' + parseInt(r.data.split('-')[2])] = r));
  const chiaviGruppi = (g) =>
    new Set(
      _pianoViolazioniGruppi(righeSim, ctxV)
        .filter((v) => v.giorno === g || v.giorno === 0)
        .map((v) => v.nome + '|' + v.giorno + '|' + v.msg),
    );
  // ore del MESE come le conta Valida (minimo e massimo delle regole di tolleranza)
  const sottoMin = (n, oreN) => {
    const lim = _pianoLimitiOre(n, nGiorni);
    return lim.min != null && Math.round(oreN * 10) / 10 < lim.min;
  };
  const scambi = [];
  const mediaPrima = fissi.reduce((acc, n) => acc + Math.abs(saldo[n] || 0), 0) / (fissi.length || 1);
  for (const rT of donatrici) {
    const t = _pianoTurnoInfo(rT.codice);
    const g = parseInt(rT.data.split('-')[2]);
    const oT = parseFloat(t.durata_ore) || 0;
    const donatore = rT.collaboratore;
    const sD = infoDi[donatore].is_jolly ? 999 : saldo[donatore] || 0;
    if (sD !== 999 && sD - oT < -1) continue; // il donatore andrebbe troppo sotto
    // e non scende sotto il minimo del mese (regole di tolleranza, anche per i jolly)
    if (!sottoMin(donatore, ore[donatore] || 0) && sottoMin(donatore, (ore[donatore] || 0) - oT)) continue;
    // riceventi: fissi sotto le ore, ordinati dal più sotto
    const cand = fissi
      .filter((n) => n !== donatore && (saldo[n] || 0) < -1)
      .sort((x, y) => (saldo[x] || 0) - (saldo[y] || 0));
    for (const ric of cand) {
      const kR = ric + '|' + g;
      const celR = cella[kR] || '';
      const rigaR = rigaDi[kR];
      const libera =
        !celR || (celR === 'C' && rigaR && rigaR.generato && !rigaR.protetto && !_pianoCellaRiservata(rigaR));
      if (!libera) continue;
      if (malattie[ric + '|' + rT.data] || assenteMO(ric, rT.data)) continue; // anche ND e congedi del Diario
      if (!_pianoIdoneoPerTurno(ric, t, rT.data)) continue;
      if (!consecOk(ric, g)) continue;
      if (!riposoOk(ric, g, t)) continue;
      if (!_pianoGiorniSettOk(ric, rT.data, (off) => cella[ric + '|' + (g + off)])) continue;
      // il ricevente non supera il proprio massimo (tolleranza_ore_sopra o simmetrica)
      const limR = _pianoLimitiOre(ric, nGiorni);
      if (limR.obiettivo != null && limR.max != null && (saldo[ric] || 0) + oT > limR.max - limR.obiettivo) continue;
      const sR = saldo[ric] || 0;
      const dopoD = sD === 999 ? 0 : Math.abs(sD - oT) - Math.abs(sD);
      const dopoR = Math.abs(sR + oT) - Math.abs(sR);
      if (dopoD + dopoR >= -0.25) continue; // deve migliorare davvero
      // accompagnamento nel giorno: il donatore esce, il ricevente entra
      if (
        _pianoAccompagnamentoAvviso([
          { nome: donatore, data: rT.data, codice: 'C' },
          { nome: ric, data: rT.data, codice: rT.codice },
        ]).length
      )
        continue;
      // simulazione: nessuna violazione nuova per nessuno dei due
      const primaD = violPersona(donatore);
      const primaR = violPersona(ric);
      const primaG = conGruppiMO ? chiaviGruppi(g) : null;
      cella[donatore + '|' + g] = 'C';
      cella[kR] = rT.codice;
      const simD = simDi[donatore + '|' + g];
      let simR = simDi[kR];
      const simRNuova = !simR;
      if (simRNuova) {
        simR = { collaboratore: ric, data: rT.data, codice: '', reparto_dip: rT.reparto_dip || repMO };
        righeSim.push(simR);
        simDi[kR] = simR;
      }
      const celSimR = simR.codice;
      if (simD) simD.codice = 'C';
      simR.codice = rT.codice;
      const gruppoPeggiora = conGruppiMO && _pianoViolazioniNuove(primaG, chiaviGruppi(g)).length > 0;
      if (gruppoPeggiora || nuoveViolazioni(donatore, primaD) || nuoveViolazioni(ric, primaR)) {
        cella[donatore + '|' + g] = rT.codice;
        if (celR) cella[kR] = celR;
        else delete cella[kR];
        if (simD) simD.codice = rT.codice;
        if (simRNuova) {
          righeSim.splice(righeSim.indexOf(simR), 1);
          delete simDi[kR];
        } else simR.codice = celSimR;
        continue;
      }
      scambi.push({ rT: rT, rigaR: rigaR, ric: ric, g: g, cod: rT.codice });
      // aggiorna lo stato per i prossimi scambi (celle gia scritte nella simulazione)
      if (sD !== 999) saldo[donatore] = sD - oT;
      saldo[ric] = sR + oT;
      const pctD = parseFloat(infoDi[donatore].percentuale) || 1;
      ore[donatore] = (ore[donatore] || 0) - oT;
      ore[ric] = (ore[ric] || 0) + oT;
      break;
    }
  }
  if (!scambi.length) {
    toast('Nessuno scambio utile trovato: le ore sono già bilanciate al meglio');
    return;
  }
  const mediaDopo = fissi.reduce((acc, n) => acc + Math.abs(saldo[n] || 0), 0) / (fissi.length || 1);
  // generazione automatica: niente domanda, il resoconto lo scrive piano-auto.js
  const autoMO = window._pianoAutoInCorso;
  if (autoMO) autoMO.miglioraOre = { scambi: scambi.length, prima: mediaPrima.toFixed(1), dopo: mediaDopo.toFixed(1) };
  if (
    !autoMO &&
    !(await chiediConferma(
      'Sistema le ore (' +
        ym +
        '):\n\n• ' +
        scambi.length +
        ' turni spostati da chi è sopra a chi è sotto le ore dovute (stesso giorno, regole rispettate)\n• Scarto medio dalle ore dovute: ' +
        mediaPrima.toFixed(1) +
        ' → ' +
        mediaDopo.toFixed(1) +
        ' ore\n\nSolo celle GENERATE, mai quelle protette. Procedere?',
    ))
  )
    return;
  // TUTTI GLI SPOSTAMENTI IN UNA SCRITTURA (tutto o niente) e solo se le celle sono
  // ancora come lette: prima a gruppi di 8 in parallelo, un errore a meta lasciava il
  // turno a chi lo riceveva E a chi lo cedeva (turni doppi) e una cella cambiata da un
  // collega nel frattempo veniva sovrascritta
  const adesso = new Date().toISOString();
  const opsMO = [];
  const giorniNuovi = new Set();
  scambi.forEach((sc) => {
    const dR = ym + '-' + String(sc.g).padStart(2, '0');
    if (sc.rigaR)
      opsMO.push({
        collaboratore: sc.ric,
        data: dR,
        atteso: _pianoAttesoDi(sc.rigaR),
        dati: { codice: sc.cod, updated_at: adesso },
      });
    else {
      giorniNuovi.add(dR);
      opsMO.push({
        collaboratore: sc.ric,
        data: dR,
        atteso: null,
        dati: {
          codice: sc.cod,
          protetto: false,
          generato: true,
          reparto_dip: _pianoReparto(),
          operatore: getOperatore(),
        },
      });
    }
    opsMO.push({
      collaboratore: sc.rT.collaboratore,
      data: sc.rT.data,
      atteso: _pianoAttesoDi(sc.rT),
      dati: { codice: 'C', updated_at: adesso },
    });
  });
  // giorni chiusi: stessa regola dell inserimento di una cella
  for (const dN of [...giorniNuovi].sort())
    if (!(await _pianoConsentiScrittura(dN))) {
      toastErrore('Sistema le ore non fatto: il ' + dN.split('-').reverse().join('.') + ' è un giorno chiuso');
      return;
    }
  const avvisoRete = !!window._sessioneScadutaAvvisata;
  const passo = _pianoUndoSnap('migliora ore ' + ym);
  let esMO;
  try {
    esMO = await _pianoScriviCelle(opsMO);
  } catch (e) {
    _pianoUndoScarta(passo);
    console.error(e);
    if (autoMO) {
      // generazione automatica: niente scritto, il resoconto non lo conta
      autoMO.miglioraOre = null;
      console.warn('[piano-auto] Sistema le ore non fatto', e && e.message);
      return;
    }
    _pianoErroreScrittura('Sistema le ore NON fatto (niente scritto): ', e, avvisoRete);
    renderPiano();
    return;
  }
  if (!esMO.ok) {
    _pianoUndoScarta(passo);
    if (autoMO) {
      autoMO.miglioraOre = null;
      console.warn('[piano-auto] Sistema le ore non fatto: celle cambiate', esMO.conflitti.length);
      return;
    }
    await _pianoAvvisaConflitti(esMO.conflitti, 'Sistema le ore non fatto');
    return;
  }
  _pianoMemoriaDopo(esMO.ops, esMO.righe);
  try {
    logAzione(
      'Piano: migliora ore',
      ym + ' · ' + scambi.length + ' scambi, scarto ' + mediaPrima.toFixed(1) + '→' + mediaDopo.toFixed(1),
    );
    toast(
      'Migliorato: ' +
        scambi.length +
        ' scambi (scarto medio ' +
        mediaPrima.toFixed(1) +
        '→' +
        mediaDopo.toFixed(1) +
        ' ore)',
    );
    _pianoViolCelle = {};
    _pianoViolLista = null;
    renderPiano();
  } catch (e) {
    console.error(e);
    toastErrore('Sistema le ore: celle scritte, ma il seguito non è riuscito: ' + ((e && e.message) || e));
    renderPiano();
  }
}

// ============================================================
// FORMAZIONE ↔ PIANO: avviso "non formato per il settore" e
// contatore dei giorni di formazione dai commenti
// ============================================================
function _pianoGruppoCompInv() {
  const m = _pianoCompetenzeGruppi();
  // livello di ogni competenza (in tutti i settori): se piu competenze portano allo
  // stesso gruppo (Tavoli: croupier, ispettore, cassa tavoli -> TAVOLI) vale quella di
  // livello piu basso, la piu prudente (prima era la prima trovata)
  const lv = {};
  Object.values(typeof getCompetenzeConfigAll === 'function' ? getCompetenzeConfigAll() : {}).forEach((arr) =>
    (arr || []).forEach((k) => (lv[k.key] = parseInt(k.livello) || 99)),
  );
  const inv = {};
  Object.entries(m).forEach(([k, g]) => {
    if (!inv[g] || (lv[k] || 99) < (lv[inv[g]] || 99)) inv[g] = k;
  });
  return inv;
}
// gruppi del piano collegati a una competenza di Formazione (in ogni settore: SALA, REC,
// CASSA nelle Slots, TAVOLI, VALET...): solo per questi ha senso "non formato"
function _pianoGruppiConFormazione() {
  return new Set(
    Object.values(_pianoCompetenzeGruppi())
      .filter(Boolean)
      .map((g) => String(g).toUpperCase()),
  );
}
// ritorna il gruppo per cui il collaboratore NON risulta formato, oppure null. I commenti
// di formazione/affiancamento non contano. Prima valeva solo per SALA, REC e CASSA.
// opz.inBlocco (proposta dei livelli in blocco: import, incolla, "Proponi livelli", "Come
// iniziare"): chi non ha NESSUNA competenza collegata a un gruppo conta come non formato per
// quei gruppi. Per l avviso della singola cella resta "nessuna configurazione = puo tutto"
// (_pianoSettoriEffettivi null), altrimenti ogni turno di chi non e ancora in Formazione
// darebbe un avviso. Prima anche la proposta in blocco lo saltava: nei dati veri 71 persone
// senza competenze (Valet 8 con 140-190 turni X, Tavoli 58 su 63) non erano mai proposte.
function _pianoGruppoNonFormato(nome, codTurno, commento, opz) {
  const t = _pianoTurnoInfo(codTurno);
  if (!t) return null;
  const g = (t.gruppo || '').toUpperCase();
  if (!_pianoGruppiConFormazione().has(g)) return null;
  if (/formazion|affianc/i.test(commento || '')) return null;
  const info = _pianoCollabInfo(nome);
  if (!info) return null;
  const fz = ((info.funzione || '') + '').toUpperCase();
  // chi "fa tutto" non riceve l avviso: UNICA fonte la regola funzioni_fanno_tutto (prima
  // SUP, SOSTRESP e RESP erano anche fissi qui e restavano esenti svuotando la regola)
  if (fz && _pianoFunzioniFannoTutto().has(fz)) return null;
  // chi lavora quel settore IN ACCOMPAGNAMENTO (es. guardaroba con la rec)
  // è una situazione voluta: nessun avviso
  if (_pianoAccompagnamentoDi(info).includes(g)) return null;
  if (opz && opz.inBlocco) {
    const mappa = _pianoCompetenzeGruppi();
    const comp = info.competenze || {};
    if (!Object.keys(mappa).some((k) => mappa[k] && comp[k] === true)) return g;
  }
  const sett = _pianoSettoriEffettivi(info);
  if (!sett || sett.includes(g)) return null;
  return g;
}
async function _pianoProponiCertificazione(nome, gruppo) {
  if (
    !(await chiediConferma(
      nome +
        ' non risulta formato per ' +
        gruppo +
        '.\nVuoi aggiungerlo in Formazione?\n\nOK = certifica (ti chiederà formatore e punti, come dalla Formazione)\nAnnulla = il turno resta ma la Formazione non cambia',
    ))
  )
    return;
  const key = _pianoGruppoCompInv()[gruppo];
  if (key && typeof certificaCompetenzaDaPiano === 'function') await certificaCompetenzaDaPiano(nome, key, true);
}
// LIVELLI DAI TURNI (import, incolla, Formazione > Livelli dai turni del piano): chi fa
// turni di un gruppo per cui non risulta formato (es. reception con solo L1) riceve la
// competenza e quelle dei livelli sotto, con l avviso prima e l INCENTIVO dei livelli
// raggiunti (decisione del titolare 08/10/2026). Un livello non scende mai.
async function _pianoProponiCertificazioniBulk(coppie, opz) {
  opz = opz || {};
  const inv = _pianoGruppoCompInv();
  const cfgAll = typeof getCompetenzeConfigAll === 'function' ? getCompetenzeConfigAll() : {};
  const perNome = {}; // nome -> { gruppi: {GRUPPO: n turni}, key piu alta }
  coppie.forEach((c) => {
    const g = _pianoGruppoNonFormato(c.nome, c.codice, c.commento, { inBlocco: true });
    if (!g || !inv[g]) return;
    const p = (perNome[c.nome] = perNome[c.nome] || { gruppi: {} });
    p.gruppi[g] = (p.gruppi[g] || 0) + 1;
  });
  const proposte = [];
  Object.keys(perNome).forEach((nome) => {
    const info = _pianoCollabInfo(nome) || {};
    const rep = _repartoDi(info);
    const comps = (cfgAll[rep] || []).filter((k) => parseInt(k.livello) >= 1);
    const livDi = (key) => parseInt((comps.find((k) => k.key === key) || {}).livello) || 0;
    // la competenza del livello piu alto fra i gruppi fatti: le altre vengono in cascata
    const gruppi = Object.keys(perNome[nome].gruppi).filter((g) => livDi(inv[g]) > 0);
    if (!gruppi.length) return;
    gruppi.sort((a, b) => livDi(inv[b]) - livDi(inv[a]));
    const key = inv[gruppi[0]];
    // prima/dopo sul livello COMPLETO: servono a punti e premi del passaggio di livello
    // (incentivi invariati, niente premi per gradini parziali), non al Piano
    const prima = _pianoLivelloCompletoNelSettore(info, rep) || 0;
    const sim = Object.assign({}, info.competenze || {});
    comps.forEach((k) => {
      if ((parseInt(k.livello) || 0) <= livDi(key)) sim[k.key] = true;
    });
    const dopo = _pianoLivelloCompletoNelSettore(Object.assign({}, info, { competenze: sim }), rep) || 0;
    proposte.push({
      nome: nome,
      rep: rep,
      key: key,
      prima: prima,
      dopo: dopo,
      testo: gruppi
        .map((g) => g + ' ' + perNome[nome].gruppi[g] + (perNome[nome].gruppi[g] === 1 ? ' turno' : ' turni'))
        .join(', '),
    });
  });
  if (!proposte.length) {
    if (opz.avvisaVuoto)
      toast(
        'Nessun livello da proporre: chi ha fatto turni dei gruppi collegati alla Formazione ha già le competenze di quei gruppi',
      );
    return;
  }
  const cfgPunti = typeof getPuntiConfig === 'function' ? getPuntiConfig() : { punti_livello: {}, azioni: [] };
  const azComp = (cfgPunti.azioni || []).find((a) => a.key === 'competenza');
  // incentivo come la spunta in Formazione: punti della competenza + punti dei livelli
  // raggiunti; il premio del livello si legge a parte
  const puntiDi = (p) => {
    let t = (azComp && parseInt(azComp.punti)) || 0;
    // punti e premi del settore della persona (valori propri del settore o globali), SOLO
    // del livello raggiunto: i livelli saltati non danno punti (C27, come in Formazione)
    if (typeof puntiPassaggioLivello === 'function')
      puntiPassaggioLivello(p.prima, p.dopo, p.rep, cfgPunti).forEach((x) => (t += x.punti));
    else if (p.dopo > p.prima) t += parseInt((cfgPunti.punti_livello || {})[String(p.dopo)]) || 0;
    return t;
  };
  const premioDi = (p) =>
    p.dopo > p.prima && p.dopo >= 2
      ? typeof premioLivelloDi === 'function'
        ? premioLivelloDi(p.dopo, p.rep, cfgPunti)
        : (cfgPunti.premi_livello || {})[String(p.dopo)]
      : '';
  const incentivi = typeof incentiviAttivi !== 'function' || incentiviAttivi();
  if (
    !(await chiediConferma(
      (opz.titolo || 'Turni di settori per cui non risultano formati') +
        ':\n\n' +
        proposte
          .map(
            (p) =>
              '• ' +
              p.nome +
              ': ' +
              (p.dopo > p.prima ? 'livello ' + p.prima + ' → ' + p.dopo : 'competenza nuova') +
              ' (' +
              p.testo +
              ')' +
              (incentivi && puntiDi(p) ? ' · incentivo ' + puntiDi(p) + ' punti' : '') +
              (incentivi && premioDi(p) ? ' · premio livello ' + p.dopo + ': ' + premioDi(p) : ''),
          )
          .join('\n') +
        '\n\nLi certifico in Formazione (con le competenze dei livelli sotto)' +
        (incentivi ? ' e assegno l’incentivo del livello raggiunto' : '') +
        '?',
    ))
  )
    return;
  for (const p of proposte)
    if (typeof certificaCompetenzaDaPiano === 'function') await certificaCompetenzaDaPiano(p.nome, p.key, 'livelli');
}
// SETTORE DELLA FORMAZIONE DAL COMMENTO, per qualsiasi settore: il commento si confronta con
// i NOMI CONFIGURATI del settore aperto, cioe i gruppi dei suoi turni (SALA, REC, CASSA,
// TAVOLI, VALET...) e, per ogni competenza di Formazione collegata a un gruppo, la sua
// chiave, il suo nome e la sigla fra parentesi ("Back Office (BO)" -> "back office" e
// "bo"). Un nome di piu parole vale solo intero ("Sala Slot", non "slot" da solo).
// Prima riconosceva solo cassa/rec/sala/acc, parole delle Slots. Per le Slots il risultato
// resta quello di prima: "cass..." -> CASSA, "rec..." -> REC, "sala" -> SALA, "acc..." ->
// ACCOGLIENZA. Se piu nomi corrispondono vince il gruppo del livello di Formazione piu
// alto (cassa L3 prima di reception L2 prima di sala L1, come l ordine di prima); un gruppo
// senza competenza collegata conta come livello 0. Nessuna corrispondenza = gruppo del turno.
function _pianoParoleDi(txt) {
  return String(txt || '')
    .toLowerCase()
    .split(/[^a-z0-9\u00e0-\u00ff]+/)
    .filter(Boolean);
}
// voci del settore: [{ gruppo, livello, termini: [[parola, ...], ...] }] (un termine di piu
// parole e un nome intero)
function _pianoVociFormazioneSettore(rep) {
  const r = rep || _pianoReparto();
  const voci = {}; // GRUPPO -> { gruppo, livello, termini: Map testo -> parole }
  const voce = (g) => {
    const G = String(g || '').toUpperCase();
    if (!G) return null;
    return (voci[G] = voci[G] || { gruppo: G, livello: 0, termini: new Map() });
  };
  const aggiungi = (v, parole) => parole.length && v.termini.set(parole.join(' '), parole);
  (typeof pianoTurniCache !== 'undefined' ? pianoTurniCache : [])
    .filter((t) => t.attivo !== false && _repartoDi(t) === r && t.gruppo)
    .forEach((t) => aggiungi(voce(t.gruppo), _pianoParoleDi(t.gruppo)));
  const mappa = _pianoCompetenzeGruppi();
  const comps = ((typeof getCompetenzeConfigAll === 'function' ? getCompetenzeConfigAll() : {}) || {})[r] || [];
  comps.forEach((k) => {
    const g = k && k.key && mappa[k.key];
    const v = g ? voce(g) : null;
    if (!v) return;
    v.livello = Math.max(v.livello, parseInt(k.livello) || 0);
    const label = String(k.label || '');
    aggiungi(v, _pianoParoleDi(k.key));
    // nome senza la sigla e senza le parole corte ("di", "la")
    aggiungi(
      v,
      _pianoParoleDi(label.replace(/\([^)]*\)/g, ' ')).filter((p) => p.length >= 3),
    );
    const sig = label.match(/\(([^)]+)\)/);
    if (sig) aggiungi(v, _pianoParoleDi(sig[1]));
  });
  return Object.values(voci).map((v) => ({ gruppo: v.gruppo, livello: v.livello, termini: [...v.termini.values()] }));
}
// una parola del commento corrisponde a una parola configurata se: quella configurata e
// corta (fino a 3 lettere, es. BO, REC, SUP) e sono uguali, cosi "supporto" non e SUP; la
// parola comincia con quella configurata (receptionist -> reception); la parola di almeno 3
// lettere e l inizio di quella configurata (rec -> reception, acc -> accoglienza); hanno in
// comune le prime 4 lettere (casse -> cassa)
function _pianoParolaCorrisponde(parola, termine) {
  if (!parola || !termine) return false;
  if (termine.length <= 3) return parola === termine;
  if (parola.startsWith(termine)) return true;
  if (parola.length >= 3 && termine.startsWith(parola)) return true;
  return parola.length >= 4 && termine.length >= 4 && parola.slice(0, 4) === termine.slice(0, 4);
}
// il commento contiene il termine: una parola, oppure tutte le parole di un nome una dopo
// l altra (senza contare le parole corte del commento)
function _pianoCommentoHaTermine(parole, lunghe, termine) {
  if (termine.length === 1) return parole.some((p) => _pianoParolaCorrisponde(p, termine[0]));
  for (let i = 0; i + termine.length <= lunghe.length; i++)
    if (termine.every((t, j) => _pianoParolaCorrisponde(lunghe[i + j], t))) return true;
  return false;
}
function _pianoSettoreDaCommentoVoci(commento, gruppoTurno, voci) {
  const parole = _pianoParoleDi(commento);
  const lunghe = parole.filter((p) => p.length >= 3);
  let meglio = null;
  (voci || []).forEach((v) => {
    if (!v.termini.some((t) => _pianoCommentoHaTermine(parole, lunghe, t))) return;
    if (!meglio || v.livello > meglio.livello) meglio = v;
  });
  return meglio ? meglio.gruppo : gruppoTurno;
}
function _pianoSettoreDaCommento(commento, gruppoTurno, rep) {
  return _pianoSettoreDaCommentoVoci(commento, gruppoTurno, _pianoVociFormazioneSettore(rep));
}
// FORMAZIONI COMPLETATE dai commenti: cella con turno + commento
// "formazione/affianc..." = giorno di affiancamento; al raggiungimento
// della soglia (personalizzabile, default 5) propone la certificazione
async function controllaFormazioniCompletate(silenzioso) {
  const soglia = window._pianoGgFormazione || parseInt(await getImp('piano_giorni_formazione')) || 5;
  const rep = _pianoReparto();
  const pattern = ['%ormazion%', '%ORMAZION%', '%ffianc%', '%FFIANC%'];
  const tutte = [];
  for (const p of pattern) {
    const r = (await secGet('piano?commento=like.' + p + '&reparto_dip=eq.' + rep + '')) || [];
    r.forEach((x) => tutte.push(x));
  }
  const perId = {};
  tutte.forEach((r) => (perId[r.id] = r));
  const gruppi = {}; // nome|settore -> {giorni:Set, ultimo}
  const voci = _pianoVociFormazioneSettore(rep);
  Object.values(perId).forEach((r) => {
    const t = _pianoTurnoInfo(r.codice);
    if (!t) return;
    const sett = _pianoSettoreDaCommentoVoci(r.commento, (t.gruppo || '').toUpperCase(), voci);
    if (!_pianoGruppiConFormazione().has(sett)) return;
    const k = r.collaboratore + '|' + sett;
    gruppi[k] = gruppi[k] || { giorni: new Set(), ultimo: '' };
    gruppi[k].giorni.add(r.data);
    if (r.data > gruppi[k].ultimo) gruppi[k].ultimo = r.data;
  });
  const oggi = new Date();
  const oggiStr =
    oggi.getFullYear() +
    '-' +
    String(oggi.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(oggi.getDate()).padStart(2, '0');
  const complete = [];
  Object.entries(gruppi).forEach(([k, v]) => {
    const [nome, sett] = k.split('|');
    if (v.giorni.size < soglia) return;
    if (v.ultimo > oggiStr) return; // la formazione deve essere FINITA
    const info = _pianoCollabInfo(nome);
    if (!info || info.attivo === false) return;
    const eff = _pianoSettoriEffettivi(info);
    if (eff && eff.includes(sett)) return; // già formato/certificato
    complete.push({ nome: nome, sett: sett, giorni: v.giorni.size, ultimo: v.ultimo });
  });
  if (!complete.length) {
    if (!silenzioso) toast('Nessuna formazione completata da certificare (soglia ' + soglia + ' giorni)');
    return;
  }
  for (const f of complete) {
    if (
      await chiediConferma(
        f.nome +
          ' ha COMPLETATO la formazione in ' +
          f.sett +
          ': ' +
          f.giorni +
          ' giorni di affiancamento (ultimo il ' +
          f.ultimo.split('-').reverse().join('.') +
          ', dai commenti del piano).\n\nVuoi certificarlo in Formazione?\n(OK = certifica · ti chiederà formatore e punti)',
      )
    ) {
      const key = _pianoGruppoCompInv()[f.sett];
      if (key && typeof certificaCompetenzaDaPiano === 'function') await certificaCompetenzaDaPiano(f.nome, key, true);
    }
  }
}
async function salvaGiorniFormazione() {
  const v = parseInt((document.getElementById('imp-gg-formazione') || {}).value);
  if (!v || v < 1 || v > 30) {
    toastErrore('I giorni di formazione per certificare vanno da 1 a 30');
    return;
  }
  if (!(await salvaImp('piano_giorni_formazione', String(v)))) return;
  window._pianoGgFormazione = v;
  toast('Soglia giorni di formazione: ' + v);
}

// ============================================================
// TAB CREDITI · una riga per collaboratore con quello che gli resta o che
// deve recuperare: vacanze, CGF, saldo ore dell anno, recupero del mese,
// congedi non pagati. Nessun calcolo nuovo: sono gli stessi numeri delle
// schede Vacanze, Festivi, Saldo e Recupero ore, messi uno accanto all altro.
// ============================================================
async function _pianoCreditiDati(anno, soloNomi) {
  await _pianoCaricaMalattieAnno(parseInt(anno));
  const nomi = soloNomi
    ? soloNomi
    : ordineCollabPiano(
        collaboratoriCache.filter((c) => c.attivo !== false && _pianoAppartieneAlReparto(c)).map((c) => c.nome),
        _pianoReparto(),
      );
  const cfg = _pianoVacCfg();
  // vacanze: settimane registrate nell anno e restituite per malattia, con le stesse
  // funzioni della scheda Vacanze (stesso numero nelle due schede)
  const pianif = await _vacPianificateNellAnno(anno);
  const gia = {};
  const settDi = {}; // nome -> [{ sett, dal, al }] per la finestrella
  Object.keys(pianif).forEach((n) => {
    gia[n] = pianif[n].giorni;
    settDi[n] = pianif[n].settimane;
  });
  const vRest = await _vacRestituiteNellAnno(anno);
  // CGF: fino alla fine del mese aperto nel Piano, mai i mesi futuri
  const annoSel = _pianoMeseSel.substring(0, 4);
  const finoA =
    String(anno) < annoSel
      ? anno + '-12-31'
      : String(anno) > annoSel
        ? anno + '-00-00'
        : _pianoMeseSel + '-' + String(_pianoUltimoGiorno(_pianoMeseSel)).padStart(2, '0');
  const nomiCgf = nomi.filter((n) => {
    const c = _pianoCollabInfo(n);
    return c && _pianoMaturaCgf(c);
  });
  await _pianoCaricaCgfRiporto(anno);
  const storia = await _pianoCaricaRigheCgf(anno, finoA);
  const cgf = nomiCgf.length ? _pianoContabilitaCgf(storia, nomiCgf, anno, finoA) : {};
  // recupero ore del mese aperto (solo del settore aperto)
  if (!soloNomi) await _pianoCaricaRecupero(_pianoMeseSel);
  // saldo ore dell anno: se e gia stato calcolato nella scheda Saldo
  const saldo = _pianoSaldoAnnoPronto(anno) ? window._pianoSaldoAnnoDati : null;
  return nomi.map((n) => {
    const info = _pianoCollabInfo(n) || {};
    const jolly = !!info.is_jolly; // come Saldo e calendario: la stessa persona, lo stesso saldo
    const fisso = _pianoMaturaCgf(info); // stesso criterio della scheda Vacanze
    const dir = info.data_assunzione && fisso ? _pianoVacSpettanti(info, anno) : null;
    const pian = gia[n] || 0;
    const rest = vRest[n] || 0;
    const ripVac = _pianoRiportoVacanze(n, anno); // rimasti dall anno prima (Chiusura dell anno)
    let saldoOre = null;
    if (saldo && !jolly) {
      let somma = 0;
      let q = false;
      for (let m = 1; m <= 12; m++) {
        const mm = String(m).padStart(2, '0');
        if (_pianoMeseDentroRiporto(n, anno, mm)) continue;
        const v = _pianoSaldoDelMese(saldo, n, mm, info);
        if (v != null) {
          somma += v;
          q = true;
        }
      }
      const rip = _pianoRiporto(n, anno);
      if (q || rip) saldoOre = Math.round((rip + somma) * 10) / 10;
    }
    const cnp = _pianoCongediDi(n).filter(
      (c) => String(c.dal).substring(0, 4) <= String(anno) && String(c.al).substring(0, 4) >= String(anno),
    );
    return {
      nome: n,
      funzione: jolly ? 'JOLLY' : info.funzione || '',
      pct: jolly ? null : Math.round((parseFloat(info.percentuale) || 1) * 100),
      jolly: jolly,
      senzaData: !info.data_assunzione && fisso,
      vac: dir
        ? {
            spett: dir.giorni,
            pian: pian,
            rip: ripVac,
            rest: rest,
            resta: Math.round((dir.giorni + ripVac - pian + rest) * 10) / 10,
            settimane: (settDi[n] || []).sort((x, y) => x.sett - y.sett),
            spiega: dir,
          }
        : null,
      // senza data di assunzione: si vede almeno quello che c e (riporto, giorni messi)
      vacSenza: !dir && fisso && (pian || ripVac || rest) ? { rip: ripVac, pian: pian, rest: rest } : null,
      cgf: cgf[n]
        ? {
            mat: cgf[n].maturati,
            god: cgf[n].goduti,
            rip: cgf[n].riporto,
            persi: cgf[n].persi,
            resta: cgf[n].resta,
            festivi: cgf[n].festivi || [],
            godutiDate: cgf[n].godutiDate || [],
            persiDate: cgf[n].persiDate || [],
          }
        : null,
      saldoOre: saldoOre,
      saldoMese: saldo && !jolly ? _pianoSaldoDelMese(saldo, n, _pianoMeseSel.substring(5, 7), info) : null,
      recMese: soloNomi || jolly ? null : _pianoRecuperoTotale(n, _pianoMeseSel),
      cnp: cnp.reduce((a, c) => a + _pianoGiorniCongedo(c), 0),
    };
  });
}
// det = colonna di dettaglio, nascosta nel riepilogo breve (Excel e stampa le hanno tutte)
function _pianoCreditiNum(v, unita, colore, info, det) {
  if (v == null) return '<td' + (det ? ' class="cr-det"' : '') + ' style="color:var(--muted)">-</td>';
  const c = colore
    ? v > 0
      ? 'var(--c-oro,#8b6914)'
      : v < 0
        ? 'var(--c-rosso,#c0392b)'
        : 'var(--c-verde,#2c6e49)'
    : 'inherit';
  return (
    '<td style="font-weight:' +
    (colore ? 700 : 400) +
    ';color:' +
    c +
    '"' +
    (info || det
      ? ' class="' + [info ? 'crediti-info' : '', det ? 'cr-det' : ''].filter(Boolean).join(' ') + '"'
      : '') +
    (info ? ' title="' + escP(info) + '"' : '') +
    '>' +
    v +
    (unita || '') +
    '</td>'
  );
}
// ore con il segno: verde in piu, rosso in meno, come nella scheda Saldo ore
function _crOre(v) {
  if (v == null) return '<td style="color:var(--muted)">-</td>';
  return (
    '<td style="font-weight:700;color:' +
    (v > 0 ? 'var(--c-verde,#2c6e49)' : v < 0 ? 'var(--c-rosso,#c0392b)' : 'var(--muted)') +
    '">' +
    (v > 0 ? '+' : '') +
    v.toFixed(1) +
    ' h</td>'
  );
}
// riepilogo breve (quello che resta) o tutte le colonne: la scelta si ricorda
function pianoSaldiDettagli(btn) {
  const t = document.getElementById('piano-crediti-table');
  if (!t) return;
  const breve = t.classList.toggle('cr-breve');
  try {
    localStorage.setItem('saldi_colonne', breve ? 'breve' : 'tutte');
  } catch (e) {}
  btn.textContent = breve ? 'Mostra tutte le colonne' : 'Mostra solo quello che resta';
}
// testi delle finestrelle (passando il mouse sul numero)
function _crDate(lista) {
  const gg = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'];
  return (lista || [])
    .slice()
    .sort()
    .map((d) => gg[new Date(d + 'T12:00:00').getDay()] + ' ' + d.split('-').reverse().join('.'))
    .join('\n');
}
function _crInfoVacanzePian(v) {
  if (!v || !v.settimane || !v.settimane.length) return '';
  return (
    'Settimane di vacanza registrate:\n' +
    v.settimane
      .map(
        (s) =>
          'sett. ' + s.sett + ': ' + s.dal.split('-').reverse().join('.') + ' - ' + s.al.split('-').reverse().join('.'),
      )
      .join('\n')
  );
}
function _crInfoVacanzeResta(v) {
  if (!v) return '';
  return (
    'Spettanti ' +
    v.spett +
    (v.spiega && v.spiega.bonus ? ' (di cui ' + v.spiega.bonus + ' per anzianità, solo quest’anno)' : '') +
    (v.rip ? '\n+ riporto dell’anno prima ' + v.rip : '') +
    '\n- pianificate ' +
    v.pian +
    (v.rest ? '\n+ restituite per malattia ' + v.rest : '') +
    '\n= restano ' +
    v.resta
  );
}
async function _renderPianoCreditiTab() {
  const anno = parseInt(_pianoMeseSel.split('-')[0]);
  const MESI_L = MESI_FULL || [];
  const meseLbl = (MESI_L[parseInt(_pianoMeseSel.split('-')[1]) - 1] || '') + ' ' + anno;
  // il saldo ore dell anno si calcola da solo (D31: prima «da calcolare» finche non si premeva il
  // pulsante, mentre la scheda Saldo aveva gia il numero; il calcolo dura un decimo di secondo)
  if (!_pianoSaldoAnnoPronto(anno)) {
    try {
      await _pianoCaricaSaldoIniziale(anno);
      window._pianoSaldoAnnoDati = await _pianoSaldoAnnoCalcola(anno);
    } catch (e) {
      console.warn('[crediti] saldo ore', e);
    }
  }
  const avvisoChiusura = await _chiusuraAvviso(_pianoMeseSel);
  const dati = await _pianoCreditiDati(anno);
  const saldoPronto = _pianoSaldoAnnoPronto(anno);
  const tutte = localStorage.getItem('saldi_colonne') === 'tutte';
  let h =
    '<div class="main-card"><div class="card-header" style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">Riepilogo saldi ' +
    anno +
    ' &middot; ' +
    escP(repartoLabel(_pianoReparto())) +
    '<span style="display:inline-flex;align-items:center;gap:6px">' +
    '<button class="btn-export" style="padding:2px 10px;font-size:var(--fs-md,.875rem)" title="Mese precedente" onclick="pianoCambiaMese(-1)">&#8592;</button>' +
    '<b style="min-width:150px;text-align:center">' +
    escP(meseLbl) +
    '</b>' +
    '<button class="btn-export" style="padding:2px 10px;font-size:var(--fs-md,.875rem)" title="Mese successivo" onclick="pianoCambiaMese(1)">&#8594;</button></span>' +
    '<input type="text" class="piano-cerca campo-cerca" placeholder="Cerca collaboratore..." oninput="pianoTabellaFiltra(this.value,\'piano-crediti-table\')">' +
    '<button class="btn-export" style="font-size:var(--fs-sm,.8125rem);padding:4px 12px" onclick="pianoCaricaSaldoAnno()">' +
    (saldoPronto ? 'Ricalcola saldo ore' : 'Calcola saldo ore ' + anno) +
    '</button>' +
    '<button class="btn-export" style="font-size:var(--fs-sm,.8125rem);padding:4px 12px" title="Vacanze, CGF e ore rimaste passano all anno dopo" onclick="pianoChiusuraAnno()">Chiusura dell\'anno ' +
    _chiusuraAnnoDi(_pianoMeseSel) +
    '</button>' +
    '<button class="btn-export" style="font-size:var(--fs-sm,.8125rem);padding:4px 12px;margin-left:auto" onclick="esportaTabellaExcel(\'piano-crediti-table\',\'riepilogo_saldi_' +
    anno +
    '_' +
    _pianoReparto() +
    '\')">Excel</button>' +
    '<button class="btn-export" style="font-size:var(--fs-sm,.8125rem);padding:4px 12px" onclick="pianoCreditiStampa()">Stampa</button>' +
    '</div><div style="padding:10px 14px">' +
    avvisoChiusura;
  h +=
    '<p style="font-size:var(--fs-md,.875rem);color:var(--muted);line-height:1.55;margin-bottom:10px">Per ogni collaboratore quello che gli resta o che deve recuperare. <b>Vacanze</b>: giorni spettanti nell’anno meno le settimane registrate, più i giorni restituiti per malattia (scheda Vacanze). <b>CGF</b>: recuperi festivi maturati e goduti fino alla fine di ' +
    escP(meseLbl) +
    ', mai i mesi futuri (scheda Festivi). <b>Saldo ore</b>: riporto più i mesi dell’anno, positivo = ore in più fatte, negativo = ore da fare (scheda Saldo). <b>Recupero</b>: scostamenti del mese aperto (scheda Recupero ore). <b>Congedo NP</b>: giorni di congedo non pagato nell’anno. Clic sulla riga per il dettaglio.</p>';
  h +=
    '<p style="margin:0 0 8px"><button type="button" class="btn-secondario fz-btn-piccolo" onclick="pianoSaldiDettagli(this)">' +
    (tutte ? 'Mostra solo quello che resta' : 'Mostra tutte le colonne') +
    '</button></p>' +
    '<div style="overflow:auto;max-height:72vh"><table id="piano-crediti-table" class="piano-table' +
    (tutte ? '' : ' cr-breve') +
    '" style="font-size:var(--fs-sm,.8125rem)"><thead><tr>' +
    '<th style="text-align:left">Collaboratore</th><th>Funzione</th><th>%</th>' +
    '<th class="cr-det" title="Giorni rimasti dall’anno prima">Vacanze riporto</th><th class="cr-det" title="Giorni di vacanza dell’anno secondo anzianità">Vacanze spettanti</th><th class="cr-det" title="Giorni delle settimane registrate">Pianificate</th><th class="cr-det" title="Giorni V coperti da malattia, tornati disponibili">Restituite</th><th title="Giorni di vacanza ancora da mettere">Vacanze restano</th>' +
    '<th class="cr-det" title="Riporto dall’anno prima">CGF riporto</th><th class="cr-det">CGF maturati</th><th class="cr-det">CGF goduti</th><th title="Recuperi festivi (CGF) ancora da dare">Recuperi restano</th>' +
    '<th title="Ore fatte meno ore dovute nel mese aperto">Saldo mese</th><th title="Riporto più i mesi dell’anno">Saldo ' +
    anno +
    '</th><th title="La banda si cambia in Regole">Situazione</th><th class="cr-det" title="Scostamenti del mese aperto">Recupero mese</th><th class="cr-det">Congedo NP</th></tr></thead><tbody>';
  const banda = _pianoSaldoBanda();
  dati.forEach((d, i) => {
    h +=
      '<tr data-nome="' +
      escP(d.nome) +
      '" style="cursor:pointer" onclick="pianoCreditiDettaglio(' +
      i +
      ')"><td' +
      _pianoTelRiga([
        d.vac ? 'vacanze ' + d.vac.resta : '',
        d.cgf ? 'CGF ' + d.cgf.resta : '',
        !d.jolly && saldoPronto && d.saldoOre != null ? 'saldo ' + (d.saldoOre > 0 ? '+' : '') + d.saldoOre + ' h' : '',
        d.jolly ? 'jolly' : '',
      ]) +
      ' style="text-align:left;font-weight:600">' +
      escP(d.nome) +
      (d.senzaData
        ? ' <span title="Manca la data di assunzione: vacanze non calcolabili" style="color:var(--c-rosso,#c0392b)">*</span>'
        : '') +
      '</td><td>' +
      escP(d.funzione) +
      '</td><td>' +
      (d.pct == null ? '-' : d.pct + '%') +
      '</td>' +
      _pianoCreditiNum((d.vac || d.vacSenza || {}).rip || null, '', false, '', true) +
      _pianoCreditiNum(
        d.vac ? d.vac.spett : null,
        '',
        false,
        d.vac && d.vac.spiega && d.vac.spiega.bonus
          ? d.vac.spiega.base + ' di base + ' + d.vac.spiega.bonus + ' per anzianità (solo quest’anno)'
          : '',
        true,
      ) +
      _pianoCreditiNum(
        d.vac ? d.vac.pian : d.vacSenza ? d.vacSenza.pian : null,
        '',
        false,
        _crInfoVacanzePian(d.vac),
        true,
      ) +
      _pianoCreditiNum(d.vac ? d.vac.rest || null : null, '', false, '', true) +
      _pianoCreditiNum(d.vac ? d.vac.resta : null, '', true, _crInfoVacanzeResta(d.vac)) +
      _pianoCreditiNum(d.cgf ? d.cgf.rip : null, '', false, '', true) +
      _pianoCreditiNum(
        d.cgf ? d.cgf.mat : null,
        '',
        false,
        d.cgf && d.cgf.festivi.length ? 'Festivi lavorati:\n' + _crDate(d.cgf.festivi) : '',
        true,
      ) +
      _pianoCreditiNum(
        d.cgf ? d.cgf.god : null,
        '',
        false,
        d.cgf && (d.cgf.godutiDate.length || d.cgf.persiDate.length)
          ? (d.cgf.godutiDate.length ? 'CGF goduti:\n' + _crDate(d.cgf.godutiDate) : '') +
              (d.cgf.persiDate.length ? '\n\nCaduti in malattia (da ridare):\n' + _crDate(d.cgf.persiDate) : '')
          : '',
        true,
      ) +
      _pianoCreditiNum(d.cgf ? d.cgf.resta : null, '', true) +
      (d.jolly || saldoPronto
        ? _crOre(d.saldoMese)
        : '<td style="color:var(--muted)" title="Premi Calcola saldo ore">da calcolare</td>') +
      (d.jolly || saldoPronto
        ? _crOre(d.saldoOre)
        : '<td style="color:var(--muted)" title="Premi Calcola saldo ore">da calcolare</td>') +
      (d.jolly || d.saldoOre == null
        ? '<td style="color:var(--muted)">-</td>'
        : d.saldoOre <= banda.max && d.saldoOre >= banda.min
          ? '<td style="color:var(--c-verde,#2c6e49)">in regola</td>'
          : '<td style="color:var(--c-rosso,#c0392b);font-weight:700" title="Fuori dalla banda ' +
            banda.min +
            ' / +' +
            banda.max +
            ' ore">fuori limite</td>') +
      _pianoCreditiNum(d.recMese == null ? null : d.recMese, ' h', true, '', true) +
      _pianoCreditiNum(d.cnp || null, ' gg', false, '', true) +
      '</tr>';
  });
  h += '</tbody></table></div>';
  if (!dati.length) h += '<p style="color:var(--muted);padding:10px 0">Nessun collaboratore in questo settore.</p>';
  h += '</div></div>';
  window._pianoCreditiUltimi = { anno: anno, dati: dati, meseLbl: meseLbl };
  return h;
}
async function pianoCreditiDettaglio(i) {
  const u = window._pianoCreditiUltimi;
  const d = u && u.dati[i];
  if (!d) return;
  const righe = [];
  if (d.vac)
    righe.push(
      'Vacanze ' +
        u.anno +
        ': spettano ' +
        d.vac.spett +
        ' giorni' +
        (d.vac.rip ? ', riporto dell anno prima ' + d.vac.rip : '') +
        ', registrate ' +
        d.vac.pian +
        (d.vac.rest ? ', restituite per malattia ' + d.vac.rest : '') +
        ' → restano ' +
        d.vac.resta +
        ' (scheda Vacanze).',
    );
  else if (d.senzaData)
    righe.push(
      'Vacanze: manca la data di assunzione nella scheda del collaboratore, i giorni spettanti non si calcolano.' +
        (d.vacSenza ? ' Riporto dell anno prima ' + d.vacSenza.rip + ', registrate ' + d.vacSenza.pian + '.' : ''),
    );
  else if (d.jolly) righe.push('Ausiliario: niente giorni di vacanza fissi ne saldo ore (RAP Allegato 1).');
  if (d.cgf)
    righe.push(
      'CGF fino a ' +
        u.meseLbl +
        ': riporto ' +
        d.cgf.rip +
        ', maturati ' +
        d.cgf.mat +
        ', goduti ' +
        d.cgf.god +
        (d.cgf.persi ? ', caduti in malattia ' + d.cgf.persi : '') +
        ' → restano ' +
        d.cgf.resta +
        ' (scheda Festivi).',
    );
  if (d.saldoOre != null)
    righe.push('Saldo ore ' + u.anno + ': ' + d.saldoOre + ' h, riporto più i mesi con un piano (scheda Saldo).');
  if (d.recMese != null)
    righe.push('Recupero ore di ' + u.meseLbl + ': ' + d.recMese + ' h di scostamenti (scheda Recupero ore).');
  if (d.cnp) righe.push('Congedo non pagato nell’anno: ' + d.cnp + ' giorni (scheda Congedi del Piano).');
  await mostraAvviso(d.nome + '\n\n' + righe.join('\n\n'));
}
function pianoCreditiStampa() {
  const t = document.getElementById('piano-crediti-table');
  const u = window._pianoCreditiUltimi;
  if (!t || !u) return;
  const w = window.open('', '_blank');
  if (!w) {
    toastErrore('Finestra bloccata dal browser: consenti i popup');
    return;
  }
  w.document.write(
    '<!DOCTYPE html><html lang="it"><head><meta charset="utf-8"><title>Riepilogo saldi ' +
      u.anno +
      '</title><style>@page{size:A4 landscape;margin:10mm}body{font-family:Georgia,serif;font-size:11px;color:#000;margin:0}h1{font-size:15px;margin:0 0 4px}p{margin:0 0 8px;color:#333}table{border-collapse:collapse;width:100%}th,td{border:1px solid #888;padding:3px 5px;text-align:center}th{background:#eee}td:first-child{text-align:left;font-weight:700}</style></head><body><h1>Riepilogo saldi ' +
      u.anno +
      ' · ' +
      escP(repartoNomeDocumento(_pianoReparto())) +
      '</h1><p>CGF e recupero fino a ' +
      escP(u.meseLbl) +
      ' · stampato il ' +
      new Date().toLocaleDateString('it-IT') +
      ' da ' +
      escP(getOperatore() || '') +
      '</p>' +
      t.outerHTML.replace(/ style="[^"]*"/g, '').replace(/ onclick="[^"]*"/g, '') +
      '</body></html>',
  );
  w.document.close();
  setTimeout(() => w.print(), 300);
}
// riga di riepilogo nella scheda del collaboratore
async function _pianoCreditiScheda(nome) {
  const el = document.getElementById('collab-crediti');
  if (!el) return;
  try {
    const anno = new Date().getFullYear();
    const d = (await _pianoCreditiDati(anno, [nome]))[0];
    if (!d) return;
    const parti = [];
    if (d.vac)
      parti.push(
        'vacanze ' +
          anno +
          ': restano <b>' +
          d.vac.resta +
          '</b> giorni' +
          (d.vac.rest ? ' (' + d.vac.rest + ' restituiti per malattia)' : ''),
      );
    if (d.cgf) parti.push('CGF: restano <b>' + d.cgf.resta + '</b>');
    if (d.saldoOre != null) parti.push('saldo ore: <b>' + d.saldoOre + ' h</b>');
    if (d.cnp) parti.push('congedo non pagato: ' + d.cnp + ' giorni');
    el.innerHTML = parti.length
      ? 'Riepilogo saldi: ' +
        parti.join(' · ') +
        ' <span style="color:var(--muted)">(dettaglio nella scheda Riepilogo saldi del Piano)</span>'
      : '';
  } catch (e) {
    el.innerHTML = '';
  }
}

// ===== SCHEDA AVVISI DEL PIANO =====
// Tutto quello che nel piano va tenuto d occhio, diviso in sotto-schede con il numero
// di avvisi e una ricerca per nome o testo:
//  - Ore settimanali: settimane lunedi-domenica oltre il massimo (45.1), con ore da
//    orologio, 10% notturno e totale;
//  - Regole del mese: riposo minimo, giorni di fila, idoneita...;
//  - Chiusura d anno: chi al 31.12 non arriva in pari con saldo ore, recuperi CGF,
//    domeniche libere (mesi gia pianificati);
//  - Posti scoperti: fabbisogno non coperto nei prossimi 7 giorni (altri mesi: il mese aperto);
//  - Malattie lunghe: malattie in corso oltre il 14. giorno (5.857 ore al giorno).
// Il numero compare anche sulla scheda Avvisi e sulla voce Piano del menu.
const _AVV_SEZIONI = [
  ['sett', 'Ore settimanali'],
  ['riposo', 'Riposo settimanale'],
  ['regole', 'Regole del mese'],
  ['anno', 'Chiusura anno'],
  ['scoperti', 'Posti scoperti'],
  ['malattie', 'Malattie lunghe'],
  ['malcop', 'Malattie da coprire'],
  // assenze in attesa di certificato da piu di X giorni: solo per chi ha Storico HR · modificare
  ['assreg', 'ASS da regolarizzare'],
  ['vacanze', 'Vacanze non nel piano'],
];
// sotto-schede visibili: «ASS da regolarizzare» solo a chi registra il certificato
function _pianoAvvSezioniVisibili() {
  const hr = typeof puoRegistrareCertificato === 'function' && puoRegistrareCertificato();
  return _AVV_SEZIONI.filter(([k]) => k !== 'assreg' || hr);
}
// sotto-schede con problemi di legge o urgenti (numero in rosso); le altre sono da
// controllare (numero arancio)
const _AVV_GRAVI = ['sett', 'riposo', 'scoperti', 'malattie', 'malcop'];
// riga riassuntiva in cima alla scheda: quanti problemi di legge e quante cose da controllare
// p = _pianoProblemiMese (contatore unico in piano-core.js): stessi numeri della campanella
function _pianoAvvisiRiepilogo(p) {
  const gravi = p.daRisolvere;
  const altre = p.daControllare;
  const chip = (n, cls, uno, molti, dove) =>
    n
      ? '<span class="pavv-chip ' + cls + '" title="' + dove + '">' + n + ' ' + (n === 1 ? uno : molti) + '</span>'
      : '';
  return (
    '<div class="pavv ' +
    (gravi ? 'pavv-grave' : altre ? 'pavv-medio' : 'pavv-ok') +
    ' avv-riepilogo"><div class="pavv-riga"><i class="icx ' +
    (gravi || altre ? 'icx-avviso' : 'icx-check') +
    '"></i><span class="pavv-tit" title="' +
    escP(_pianoProblemiSpiega(p)) +
    '">In sintesi:</span>' +
    (gravi || altre
      ? chip(
          gravi,
          'pavv-legge',
          'problema da risolvere',
          'problemi da risolvere',
          "Ore settimanali, riposo attorno alla domenica, regole di legge del mese (riposi, giorni di fila), chiusura dell'anno in rosso, posti scoperti, malattie oltre il 14. giorno",
        ) +
        chip(
          altre,
          'pavv-contr',
          'cosa da controllare',
          'cose da controllare',
          "Altre regole del mese (ore del mese, preferenze, formazione), chiusura dell'anno in arancio, vacanze non nel piano",
        ) +
        '<span class="pavv-nota">numeri rossi: da risolvere · arancio: da controllare</span>'
      : ' nessun avviso.') +
    '</div></div>'
  );
}
let _pianoAvvSub = (() => {
  try {
    return localStorage.getItem('piano_avvisi_sub') || 'sett';
  } catch (e) {
    return 'sett';
  }
})();
let _pianoAvvCache = null; // { chiave, t, anno, scoperti, malattie }
function _pianoIsoData(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
// parti veloci (dal mese gia caricato): ore settimanali e regole del mese
function _pianoAvvisiVeloci() {
  const max = _pianoOreSettimanaMax();
  const ym = _pianoMeseSel;
  const sett = _pianoSettimaneOltre(_pianoRigheSettimane(), max)
    .filter((s) => s.giorni.some((d) => d.startsWith(ym)))
    .sort((a, b) => a.nome.localeCompare(b.nome) || a.lunedi.localeCompare(b.lunedi));
  let regole = [];
  try {
    regole = _pianoCalcolaViolazioni().lista.filter(
      (x) => !/lavorate nella settimana/.test(x.msg) && !/^domenica \d\d\.\d\d (libera|lavorata):/.test(x.msg),
    );
  } catch (e) {}
  const riposo = _pianoRiposiSettimanali(_pianoRigheSettimane())
    .filter((x) => x.domenica.startsWith(ym))
    .sort((a, b) => a.nome.localeCompare(b.nome) || a.domenica.localeCompare(b.domenica));
  // turni lasciati scoperti da una malattia (M con il turno nella nota, nessuno che copre)
  const malcop = typeof _pianoMalattieDaCoprire === 'function' ? _pianoMalattieDaCoprire() : [];
  // ASS piu vecchie di X giorni (solo per chi ha il permesso HR: altrimenti vuoto)
  const assreg = typeof _pianoAssDaRegolarizzare === 'function' ? _pianoAssDaRegolarizzare() : [];
  return {
    max: max,
    conNotte: _pianoSettimanaConNotturno(),
    sett: sett,
    regole: regole,
    riposo: riposo,
    malcop: malcop,
    assreg: assreg,
  };
}
// parti lente (anno, fabbisogno, malattie): calcolate a richiesta e tenute 5 minuti
async function _pianoAvvisiLenti(forza) {
  const rep = _pianoReparto();
  const anno = parseInt(String(_pianoMeseSel).substring(0, 4));
  const chiave = rep + '|' + anno + '|' + _pianoMeseSel;
  if (!forza && _pianoAvvCache && _pianoAvvCache.chiave === chiave && Date.now() - _pianoAvvCache.t < 300000)
    return _pianoAvvCache;
  const out = { chiave: chiave, t: Date.now(), anno: [], scoperti: [], malattie: [], vacanze: [] };
  const nomi = collaboratoriCache
    .filter((c) => c.attivo !== false && _pianoAppartieneAlReparto(c) && c.funzione !== 'RESP')
    .map((c) => c.nome);
  // --- chiusura d anno: saldo ore (mesi pianificati), CGF, domeniche ---
  try {
    await _pianoCaricaSaldoIniziale(anno);
    const dati = await _pianoSaldoAnnoCalcola(anno);
    const banda = _pianoSaldoBanda();
    const mesiPian = Object.keys(dati.mesiConPiano || {}).sort();
    const ultimo = mesiPian.length ? mesiPian[mesiPian.length - 1] : '';
    const cgf = (await _pianoSaldoCgf(anno + '-12')).saldo;
    const righeAnno =
      (await secGet(
        'piano?data=gte.' + anno + '-01-01&data=lte.' + anno + '-12-31&reparto_dip=eq.' + rep + '&limit=40000',
      )) || [];
    const perG = {};
    const perR = {};
    const mesiPersona = {};
    righeAnno.forEach((r) => {
      perG[r.collaboratore + '|' + String(r.data).substring(0, 10)] = r.codice;
      perR[r.collaboratore + '|' + String(r.data).substring(0, 10)] = r;
      mesiPersona[r.collaboratore + '|' + String(r.data).substring(5, 7)] = true;
    });
    // --- VACANZE NON NEL PIANO: settimane di vacanza (V, confermate) del file vacanze
    // i cui giorni nel piano non hanno V (ne malattia, che restituisce la vacanza).
    // Solo mesi gia pianificati per quella persona; le scelte "il piano e giusto"
    // restano registrate in piano_vacanze_ok e non si ripresentano.
    try {
      const vac =
        (await secGet(
          'piano_vacanze?anno=in.(' + (anno - 1) + ',' + anno + ',' + (anno + 1) + ')&confermata=eq.true&limit=6000',
        )) || [];
      let ok = {};
      try {
        ok = JSON.parse((await getImp('piano_vacanze_ok')) || '{}') || {};
      } catch (e) {}
      const delSettore = new Set(
        collaboratoriCache.filter((c) => c.attivo !== false && _repartoDi(c) === rep).map((c) => c.nome),
      );
      const oggiV = _pianoOggiStr();
      vac.forEach((v) => {
        if (!delSettore.has(v.collaboratore) || _vacCodice(v) !== 'V') return;
        // solo i giorni veri della vacanza (dal / al): prima una vacanza da mercoledi segnalava
        // anche lunedi e martedi, e il pulsante metteva le V anche li (controllo 22/12/2026)
        const giorni = _vacGiorni(v, anno).filter(
          (d) =>
            d.startsWith(anno + '-') &&
            mesiPersona[v.collaboratore + '|' + d.substring(5, 7)] &&
            !ok[v.collaboratore + '|' + d] &&
            !['V', 'M', 'M1'].includes(perG[v.collaboratore + '|' + d]),
        );
        if (!giorni.length) return;
        out.vacanze.push({
          nome: v.collaboratore,
          anno: parseInt(v.anno),
          settimana: v.settimana,
          giorni: giorni.map((d) => ({ data: d, attuale: perG[v.collaboratore + '|' + d] || '' })),
          passati: giorni.filter((d) => d < oggiV).length,
        });
      });
      out.vacanze.sort((x, y) => x.nome.localeCompare(y.nome) || x.giorni[0].data.localeCompare(y.giorni[0].data));
    } catch (e) {
      console.error('avvisi: vacanze', e);
    }
    const oggi = _pianoOggiStr();
    const domeniche = [];
    for (let d = new Date(anno, 0, 1, 12); d.getFullYear() === anno; d.setDate(d.getDate() + 1))
      if (d.getDay() === 0) domeniche.push(_pianoIsoData(d));
    nomi.forEach((nome) => {
      const info = _pianoCollabInfo(nome) || {};
      const voci = [];
      // saldo ore
      if (!info.is_jolly) {
        let somma = 0;
        let qualcosa = false;
        for (let m = 1; m <= 12; m++) {
          const mm = String(m).padStart(2, '0');
          if (_pianoMeseDentroRiporto(nome, anno, mm)) continue;
          const v = _pianoSaldoDelMese(dati, nome, mm, info);
          if (v != null) {
            somma += v;
            qualcosa = true;
          }
        }
        const rip = _pianoRiporto(nome, anno);
        if (qualcosa || rip) {
          const tot = Math.round((rip + somma) * 10) / 10;
          if (tot > banda.max || tot < banda.min)
            voci.push({
              grave: true,
              testo:
                'saldo ore ' +
                (tot > 0 ? '+' : '') +
                tot.toFixed(1) +
                ' (banda da ' +
                banda.min +
                ' a +' +
                banda.max +
                ', mesi pianificati fino a ' +
                (ultimo ? MESI_FULL[parseInt(ultimo) - 1] : '-') +
                ')',
            });
        }
      }
      // recuperi CGF
      const c = cgf[nome];
      if (c && c.resta > 0) voci.push({ grave: false, testo: c.resta + ' CGF da dare entro il 31.12' });
      if (c && c.resta < 0) voci.push({ grave: true, testo: -c.resta + ' CGF in più (da pareggiare)' });
      // domeniche libere
      let libere = 0;
      let future = 0;
      let visto = false;
      domeniche.forEach((dstr) => {
        if (dstr > oggi) future++;
        if (!mesiPersona[nome + '|' + dstr.substring(5, 7)]) return;
        // mese non conteggiato per le preferenze (_pianoDomSospesaMese): fuori dal conto
        if (_pianoDomSospesaMese(nome, dstr.substring(0, 7))) return;
        visto = true;
        const cod = perG[nome + '|' + dstr];
        // stessa regola delle C rosse del calendario (una sola funzione)
        const sab = _pianoGiornoPrima(dstr);
        if (!_pianoDomenicaValida(cod, perG[nome + '|' + sab], sab, perR[nome + '|' + sab], undefined, nome)) return;
        libere++;
      });
      // diritto a mesi di contratto (_pianoDomContratto, come Controlla le regole e la tabella
      // Domeniche); senza data di inizio quello dell anno
      const mesiP = [];
      for (let m = 1; m <= 12; m++)
        if (mesiPersona[nome + '|' + String(m).padStart(2, '0')]) mesiP.push(String(m).padStart(2, '0'));
      const oggiD = String(oggi).substring(0, 10);
      const daMeseD =
        oggiD.substring(0, 4) === String(anno) ? oggiD.substring(5, 7) : oggiD < String(anno) ? '00' : '13';
      const contrD = _pianoDomContratto(nome, anno, mesiP, daMeseD);
      const dirittoP = _pianoDomDirittoDi(contrD);
      if (visto && libere < dirittoP) {
        const restano = dirittoP - libere;
        voci.push({
          grave: restano > future,
          testo:
            'domeniche libere ' +
            libere +
            ' su ' +
            dirittoP +
            (contrD.inizioMancante ? ' (data di inizio mancante)' : '') +
            (restano > future ? ', non più raggiungibile' : ', ne mancano ' + restano),
        });
      }
      if (voci.length) out.anno.push({ nome: nome, voci: voci });
    });
  } catch (e) {
    console.error('avvisi: chiusura anno', e);
  }
  // --- posti scoperti: nel mese in corso i prossimi 7 giorni, negli altri mesi il mese
  //     aperto (prima un mese futuro diceva «Posti scoperti 0» sotto «Avvisi · Marzo 2027»
  //     con 75 posti scoperti: contava solo la settimana di oggi, controllo 23/10 D11) ---
  try {
    const da = new Date();
    const a = new Date();
    a.setDate(a.getDate() + 6);
    const ymAp = String(_pianoMeseSel);
    const meseOggi = _pianoIsoData(da).substring(0, 7) === ymAp;
    out.scopertiPeriodo = meseOggi ? '7' : 'mese';
    const dI = meseOggi ? _pianoIsoData(da) : ymAp + '-01';
    const dF = meseOggi ? _pianoIsoData(a) : ymAp + '-' + String(_pianoUltimoGiorno(ymAp)).padStart(2, '0');
    const fabb =
      (await secGet('piano_fabbisogni?data=gte.' + dI + '&data=lte.' + dF + '&reparto_dip=eq.' + rep + '')) || [];
    // tutte le celle con le sigle richieste, in qualunque piano siano scritte:
    // copre chi fa un turno di QUESTO settore (anche dal foglio Valet)
    const sigle = [...new Set(fabb.map((f) => f.turno_codice))];
    const righe = sigle.length
      ? (await secGet(
          'piano?data=gte.' +
            dI +
            '&data=lte.' +
            dF +
            '&codice=in.(' +
            sigle.map((c) => encodeURIComponent(c)).join(',') +
            ')',
        )) || []
      : [];
    const ass = {};
    righe.forEach((r) => {
      if (!_pianoCopreFabbisogno(r, rep)) return;
      const k = String(r.data).substring(0, 10) + '|' + r.codice;
      ass[k] = (ass[k] || 0) + 1;
    });
    fabb.forEach((f) => {
      const k = String(f.data).substring(0, 10) + '|' + f.turno_codice;
      const manca = (parseInt(f.quantita) || 0) - (ass[k] || 0);
      if (manca > 0)
        out.scoperti.push({
          data: String(f.data).substring(0, 10),
          turno: f.turno_codice,
          manca: manca,
          richiesti: parseInt(f.quantita) || 0,
        });
    });
    out.scoperti.sort((x, y) => x.data.localeCompare(y.data) || x.turno.localeCompare(y.turno));
  } catch (e) {
    console.error('avvisi: scoperti', e);
  }
  // --- malattie lunghe in corso ---
  try {
    await _pianoCaricaMalattieAnno(anno, rep);
    const oggi = _pianoOggiStr();
    nomi.forEach((nome) => {
      const n = _pianoGiornoDiMalattia(nome, oggi);
      if (n >= 10) {
        const inizio = new Date(oggi + 'T12:00:00');
        inizio.setDate(inizio.getDate() - n + 1);
        out.malattie.push({ nome: nome, giorno: n, dal: _pianoIsoData(inizio) });
      }
    });
    out.malattie.sort((x, y) => y.giorno - x.giorno);
  } catch (e) {
    console.error('avvisi: malattie', e);
  }
  _pianoAvvCache = out;
  return out;
}
// numero della campanella: solo cio che conta davvero (settimane oltre il massimo,
// posti scoperti, malattie oltre il 14. giorno, chiusura anno in rosso); le regole
// del mese restano con il loro numero nella sotto-scheda
// (revisione UX 11/10) e il numero rosso del contatore unico: comprende anche le
// regole di legge del mese, come la riga In sintesi
function _pianoAvvisiImportanti(v, l) {
  return _pianoProblemiMese(v, l).daRisolvere;
}
// numero sulla scheda Avvisi e sulla voce Piano del menu
function _pianoAvvisiBadge(totale, p) {
  document.querySelectorAll('.avv-badge').forEach((b) => b.remove());
  window._pianoProblemiUltimi = p || null; // per la riga degli avvisi sopra la griglia
  if (typeof _pianoAvvisiMeseSommario === 'function') _pianoAvvisiMeseSommario();
  if (!totale) return;
  const mk = () => {
    const b = document.createElement('span');
    b.className = 'avv-badge';
    b.textContent = totale > 99 ? '99+' : String(totale);
    b.title = p ? _pianoProblemiSpiega(p) : totale + ' problemi da risolvere nel piano';
    return b;
  };
  const tab = document.querySelector('.piano-tab[data-tab="avvisi"]');
  if (tab) tab.appendChild(mk());
  const nav = document.querySelector('.nav-tab[data-page="piano"]');
  if (nav) nav.appendChild(mk());
}
// (revisione UX 11/10) calcola anche le parti lente (tenute 5 minuti), cosi il numero
// e lo stesso della scheda Avvisi anche prima di aprirla; un calcolo alla volta
let _pianoBadgeInCorso = null;
async function _pianoAvvisiAggiornaBadge() {
  if (_pianoBadgeInCorso) {
    _pianoBadgeInCorso.ancora = true;
    return;
  }
  const giro = { ancora: false };
  _pianoBadgeInCorso = giro;
  try {
    if (typeof pianoTabVisibile === 'function' && !pianoTabVisibile('avvisi')) return;
    const chiave = _pianoReparto() + '|' + _pianoMeseSel;
    const l = await _pianoAvvisiLenti(false).catch(() => null);
    // nel frattempo e cambiato mese o settore (o c e un altro giro in coda): si rifa
    if (giro.ancora || chiave !== _pianoReparto() + '|' + _pianoMeseSel) {
      giro.ancora = true;
      return;
    }
    const v = _pianoAvvisiVeloci();
    const p = _pianoProblemiMese(v, l);
    _pianoAvvisiBadge(p.daRisolvere, p);
  } catch (e) {
  } finally {
    _pianoBadgeInCorso = null;
    if (giro.ancora) setTimeout(_pianoAvvisiAggiornaBadge, 0);
  }
}
function pianoAvvisiSub(k) {
  _pianoAvvSub = k;
  window._pianoAvvSubScelta = _pianoReparto() + '|' + _pianoMeseSel;
  try {
    localStorage.setItem('piano_avvisi_sub', k);
  } catch (e) {}
  document.querySelectorAll('.avv-sub').forEach((x) => (x.hidden = x.dataset.sub !== k));
  document
    .querySelectorAll('.avv-tabs .settings-tab')
    .forEach((x) => x.classList.toggle('attiva', x.dataset.sub === k));
  pianoAvvisiCerca();
}
function pianoAvvisiCerca() {
  const el = document.getElementById('avv-cerca');
  const q = (el ? el.value : '').trim().toLowerCase();
  let n = 0;
  document.querySelectorAll('.avv-sub:not([hidden]) [data-cerca]').forEach((r) => {
    const ok = !q || r.dataset.cerca.includes(q);
    r.hidden = !ok;
    if (ok) n++;
  });
  const c = document.getElementById('avv-cerca-n');
  if (c) c.textContent = q ? n + (n === 1 ? ' risultato' : ' risultati') : '';
}
// VAI ALLA CELLA: apre il calendario sul mese del giorno, porta in vista la
// cella del collaboratore e la fa lampeggiare. Usata da Avvisi (e dalle altre liste).
async function pianoApriCella(nome, dstr) {
  if (!nome || !dstr) return;
  const pagPiano = document.getElementById('page-piano');
  if (!pagPiano || !pagPiano.classList.contains('active')) switchPage('piano');
  _pianoMeseSel = String(dstr).substring(0, 7);
  _pianoTab = 'calendario';
  try {
    localStorage.setItem('piano_tab', 'calendario');
  } catch (e) {}
  // la cella da evidenziare resta "in attesa" per qualche secondo: ogni ridisegno
  // del calendario la ritrova (anche quello automatico che segue il primo)
  window._pianoEvidenzia = {
    nome: nome,
    g: parseInt(String(dstr).substring(8, 10)),
    fino: Date.now() + 3500,
    vista: false,
  };
  await renderPiano();
  if (!_pianoApplicaEvidenzia())
    toast(nome + ' non e nel calendario di questo settore per ' + String(dstr).split('-').reverse().join('.'));
}
// Attributi per rendere una riga di elenco "apribile nel calendario"
function _attrCella(nome, dstr) {
  if (!nome || !dstr) return '';
  // solo i collaboratori hanno una cella (non le righe di gruppo come "(SALA)")
  if (typeof collaboratoriCache !== 'undefined' && !collaboratoriCache.some((c) => c.nome === nome)) return '';
  return (
    ' data-cella-nome="' +
    escP(nome) +
    '" data-cella-data="' +
    escP(String(dstr).substring(0, 10)) +
    '" title="Clic: apri nel calendario"'
  );
}
// righe di registro ("Piano modificato Rossi Mario 2026-10-14 -> C0"): se il testo
// contiene un collaboratore e una data, la riga si apre nel calendario
function _attrCellaDaTesto(testo) {
  const t = String(testo || '');
  const m = t.match(/(\d{4}-\d{2}-\d{2})/);
  if (!m) return '';
  const nome = (typeof collaboratoriCache !== 'undefined' ? collaboratoriCache : [])
    .map((c) => c.nome)
    .filter((n) => n && t.includes(n + ' ' + m[1]))
    .sort((x, y) => y.length - x.length)[0];
  return nome ? _attrCella(nome, m[1]) : '';
}
// un solo gestore per tutte le liste (Avvisi, Valida regole, Storico, Cambi turno...)
if (typeof document !== 'undefined')
  document.addEventListener('click', (ev) => {
    const riga = ev.target.closest && ev.target.closest('[data-cella-nome]');
    if (!riga || ev.target.closest('button, a, input, select, textarea')) return;
    pianoApriCella(riga.dataset.cellaNome, riga.dataset.cellaData);
  });
// chiamata alla fine di ogni ridisegno del calendario
function _pianoApplicaEvidenzia() {
  const ev = window._pianoEvidenzia;
  if (!ev || Date.now() > ev.fino) return false;
  const tr = [...document.querySelectorAll('table[data-seltab="piano"] tbody tr[data-nome]')].find(
    (r) => r.dataset.nome === ev.nome,
  );
  const td = tr && tr.querySelector('td[data-g="' + ev.g + '"]');
  if (!td) return false;
  if (!ev.vista) {
    td.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' });
    ev.vista = true;
  }
  td.classList.add('piano-cella-trovata');
  return true;
}
// sblocco di PIU giorni chiusi con un solo motivo (stessa regola di _pianoConsentiScrittura)
async function _pianoSbloccaGiorni(giorni, perche) {
  const chiusi = giorni.filter((d) => _pianoGiornoBloccato(d) && !_pianoGiornoSbloccato(d));
  if (!chiusi.length) return true;
  if (!puoSbloccareGiorniChiusi()) {
    toast('Giorni chiusi: per correggerli serve il permesso "Giorni chiusi"');
    return false;
  }
  const motivo = await chiediTesto(
    'GIORNI CHIUSI \u00b7 ' +
      chiusi.map((d) => d.split('-').reverse().join('.')).join(', ') +
      '\n\n' +
      (perche || 'Correzione del piano dei giorni passati.') +
      '\n\nScrivi il MOTIVO (obbligatorio, resta nel registro). I giorni restano sbloccati per dieci minuti:',
  );
  if (motivo === null || !String(motivo).trim()) {
    toast('Annullato: senza motivo i giorni restano chiusi');
    return false;
  }
  chiusi.forEach((d) => (_pianoSbloccati[d] = Date.now() + 10 * 60 * 1000));
  logAzione('Giorni chiusi sbloccati', chiusi.join(', ') + ': ' + String(motivo).trim().substring(0, 200));
  return true;
}
// un operazione del Piano: alla fine il suo passo di Annulla si chiude
function pianoVacanzeMettiV(i) {
  return _pianoOperazione(() => _pianoVacanzeMettiVEsegui(i));
}
async function _pianoVacanzeMettiVEsegui(i) {
  // la vacanza di una persona per una settimana e lavoro quotidiano: basta poter
  // modificare il piano (le azioni sul mese intero restano con il permesso)
  const x = (window._avvVacanze || [])[i];
  if (!x || !puoGestirePiano()) return;
  const avvisoRete = !!window._sessioneScadutaAvvisata;
  const giorni = x.giorni.map((g) => g.data);
  if (
    !(await chiediConferma(
      x.nome +
        ', settimana ' +
        x.settimana +
        ': metto la V (protetta) in ' +
        giorni.map((d) => d.split('-').reverse().join('.')).join(', ') +
        '?\n\nOggi nel piano: ' +
        x.giorni.map((g) => g.attuale || 'vuoto').join(', ') +
        '. Le ore del saldo cambiano di conseguenza.',
      { titolo: 'Vacanze dal file nel piano' },
    ))
  )
    return;
  if (!(await _pianoSbloccaGiorni(giorni, 'Le V del file vacanze vanno nel piano.'))) return;
  const op = getOperatore();
  const ordinati = giorni.slice().sort();
  let lette;
  try {
    lette =
      (await secGet(
        'piano?collaboratore=eq.' +
          encodeURIComponent(x.nome) +
          '&data=gte.' +
          ordinati[0] +
          '&data=lte.' +
          ordinati[ordinati.length - 1],
      )) || [];
  } catch (e) {
    toastErrore('V NON messe: piano non letto (' + ((e && e.message) || e) + ')');
    return;
  }
  const cellaDi = new Map(lette.map((r) => [String(r.data).substring(0, 10), r]));
  // CELLE CAMBIATE DA UN COLLEGA dopo l avviso (chi conferma ha visto "Oggi nel piano"):
  // niente scritto, si dice chi e cosa e si ricarica
  const cambiate = x.giorni.filter((g) => ((cellaDi.get(g.data) || {}).codice || '') !== (g.attuale || ''));
  if (cambiate.length) {
    _pianoAvvCache = null;
    await _pianoAvvisaConflitti(
      cambiate.map((g) => ({ collaboratore: x.nome, data: g.data, attuale: cellaDi.get(g.data) || null })),
      'V non messe',
    );
    return;
  }
  // CELLE PROTETTE O BLOCCATE (scritte a mano, visita, corso...): non si sovrascrivono
  // senza una conferma esplicita. Prima la V passava sopra in silenzio.
  const protette = x.giorni
    .map((g) => cellaDi.get(g.data))
    .filter((r) => r && r.codice !== 'V' && (r.protetto || r.motivo_blocco));
  let salta = new Set();
  if (protette.length) {
    const sovrascrivi = await chiediConferma(
      'Celle protette o bloccate di ' +
        x.nome +
        ':\n\n' +
        protette
          .map(
            (r) =>
              '\u2022 ' +
              String(r.data).substring(0, 10).split('-').reverse().join('.') +
              ': ' +
              r.codice +
              (r.motivo_blocco ? ' (bloccata: ' + r.motivo_blocco + ')' : ' (protetta)'),
          )
          .join('\n') +
        '\n\nConferma = le sostituisco con la V. Annulla = le lascio come sono e metto la V negli altri giorni.',
      { titolo: 'Vacanze sopra celle protette' },
    );
    if (!sovrascrivi) salta = new Set(protette.map((r) => String(r.data).substring(0, 10)));
  }
  const ora = new Date().toISOString();
  const ops = x.giorni
    .filter((g) => !salta.has(g.data))
    .filter((g) => ((cellaDi.get(g.data) || {}).codice || '') !== 'V')
    .map((g) => {
      const r = cellaDi.get(g.data) || null;
      const dati = {
        codice: 'V',
        protetto: true,
        generato: false,
        motivo_blocco: null,
        commento: ((r && r.codice ? 'Ex ' + r.codice + ' - ' : '') + 'vacanza dal file - ' + op).substring(0, 400),
        operatore: op,
        updated_at: ora,
      };
      if (!r) dati.reparto_dip = _pianoReparto();
      return { collaboratore: x.nome, data: g.data, atteso: _pianoAttesoDi(r), dati: dati };
    });
  if (!ops.length) {
    toast('Nessuna V da mettere per ' + x.nome);
    return;
  }
  // TUTTE LE V IN UNA SCRITTURA (tutto o niente), solo se le celle sono ancora come lette:
  // prima una alla volta, un errore a meta lasciava meta settimana in V
  const passo = _pianoUndoSnap('V dal file ' + _cognomeDi(x.nome) + ' sett. ' + x.settimana);
  let es;
  try {
    es = await _pianoScriviCelle(ops);
  } catch (e) {
    _pianoUndoScarta(passo);
    _pianoErroreScrittura('V NON messe (niente scritto): ', e, avvisoRete);
    _pianoAvvCache = null;
    renderPiano();
    return;
  }
  if (!es.ok) {
    _pianoUndoScarta(passo);
    _pianoAvvCache = null;
    await _pianoAvvisaConflitti(es.conflitti, 'V non messe');
    return;
  }
  _pianoMemoriaDopo(es.ops, es.righe);
  try {
    await _pianoFestiviPersiDopo(
      x.nome,
      ops
        .map((o) => cellaDi.get(o.data))
        .filter((r) => r && r.codice)
        .map((r) => ({ data: String(r.data).substring(0, 10), codice: r.codice })),
      'V',
    );
    logAzione(
      'Vacanze: V dal file nel piano',
      x.nome +
        ' sett. ' +
        x.settimana +
        ' · ' +
        ops.map((o) => o.data).join(', ') +
        (salta.size ? ' (protette lasciate: ' + [...salta].join(', ') + ')' : ''),
    );
    toast(
      ops.length +
        ' V messe nel piano per ' +
        x.nome +
        (salta.size ? ' (' + salta.size + ' celle protette lasciate)' : ''),
    );
  } catch (e) {
    toastErrore('V messe, ma il seguito non è riuscito: ' + ((e && e.message) || e));
  }
  _pianoAvvCache = null;
  renderPiano();
}
async function pianoVacanzePianoGiusto(i) {
  const x = (window._avvVacanze || [])[i];
  if (!x || !puoGestirePiano()) return;
  const nota = await chiediTesto(
    x.nome +
      ', settimana ' +
      x.settimana +
      ': il piano resta com’è (la vacanza non è stata fatta in quei giorni).\n\nNota facoltativa (es. "spostata alla settimana 40"):',
    '',
  );
  if (nota === null) return;
  try {
    const ok = JSON.parse((await getImp('piano_vacanze_ok')) || '{}') || {};
    const firma = getOperatore() + ' ' + oggiLocale() + (String(nota).trim() ? ': ' + String(nota).trim() : '');
    x.giorni.forEach((g) => (ok[x.nome + '|' + g.data] = firma.substring(0, 200)));
    await setImp('piano_vacanze_ok', JSON.stringify(ok));
    logAzione('Vacanze: piano confermato giusto', x.nome + ' sett. ' + x.settimana + ' · ' + firma);
    toast('Segnalazione chiusa per ' + x.nome + ' (settimana ' + x.settimana + ')');
  } catch (e) {
    toastErrore('Scelta non salvata: ' + ((e && e.message) || e));
  }
  _pianoAvvCache = null;
  renderPiano();
}
async function pianoAvvisiAggiorna() {
  _pianoAvvCache = null;
  renderPiano();
}
// numeri di una sotto-scheda: la parte da risolvere (rosso) e quella da controllare
// (arancio); sommati su tutte le sotto-schede danno i due numeri della riga In sintesi
function _pianoAvvisiNumeriSub(x) {
  const n = (v) => (v > 99 ? '99+' : String(v));
  if (!x.r && !x.c) return ' <span class="settings-tab-n" title="Nessun avviso">0</span>';
  return (
    (x.r
      ? ' <span class="settings-tab-n avv-n-on avv-n-legge" title="' +
        x.r +
        (x.r === 1 ? ' problema da risolvere' : ' problemi da risolvere') +
        '">' +
        n(x.r) +
        '</span>'
      : '') +
    (x.c
      ? ' <span class="settings-tab-n avv-n-on avv-n-contr" title="' +
        x.c +
        (x.c === 1 ? ' cosa da controllare' : ' cose da controllare') +
        '">' +
        n(x.c) +
        '</span>'
      : '')
  );
}
// Avvisi › Malattie da coprire: Copri ora per quella persona e quel giorno
function pianoAvvisiCopriMalattia(i) {
  const x = (window._avvMalcop || [])[i];
  if (!x) return;
  const d = String(x.data).substring(0, 10);
  _pianoApriCopertura(x.nome, d, d, null);
}
async function _renderPianoAvvisiTab() {
  const v = _pianoAvvisiVeloci();
  const l = await _pianoAvvisiLenti(false);
  // contatore unico (piano-core.js): riga In sintesi, sotto-schede e campanella
  const pm = _pianoProblemiMese(v, l);
  const [a, m] = _pianoMeseSel.split('-');
  const mese = (typeof MESI_FULL !== 'undefined' ? MESI_FULL[parseInt(m) - 1] : m) + ' ' + a;
  const cerca = (t) => ' data-cerca="' + escP(String(t).toLowerCase()) + '"';
  const vuoto = (t) => '<p class="avv-vuoto">' + t + '</p>';
  const tabella = (intest, righe) =>
    '<div class="avv-tab-wrap"><table class="avv-tabella' +
    (intest.length > 3 ? ' avv-molte' : '') +
    '"><thead><tr>' +
    intest.map((x) => '<th>' + x + '</th>').join('') +
    '</tr></thead><tbody>' +
    // al telefono la testata sparisce: ogni valore porta il nome della sua colonna
    righe
      .map((r) => {
        let i = 0;
        return r.replace(
          /<td(?=[\s>])/g,
          () => '<td data-et="' + escP(String(intest[i++] || '').replace(/<[^>]*>/g, '')) + '"',
        );
      })
      .join('') +
    '</tbody></table></div>';
  const nome = (n) => '<td class="avv-nome">' + escP(n) + '</td>';
  const sez = {};
  // ore settimanali
  sez.sett =
    '<p class="avv-intro">Settimane lunedì-domenica oltre <b>' +
    (v.max ? _pianoOreHM(v.max) : '-') +
    ' di lavoro' +
    (v.conNotte ? ' compreso il 10% notturno' : ' da orologio') +
    '</b>. Contano turni e JG (non vacanze, malattie, CGF, riposi); il turno che passa la mezzanotte conta nella settimana in cui inizia. Limite e 10% si cambiano nella scheda Regole.</p>' +
    (!v.max
      ? vuoto('Regola spenta.')
      : !v.sett.length
        ? vuoto('Nessuno supera il limite nelle settimane di questo mese.')
        : tabella(
            [
              'Collaboratore',
              'Settimana',
              'Ore di turno',
              '10% notturno',
              'Totale',
              'Oltre il massimo',
              'Giorni lavorati',
            ],
            v.sett.map(
              (s) =>
                '<tr' +
                cerca(s.nome + ' ' + _pianoGgMm(s.lunedi)) +
                _attrCella(s.nome, s.giorni.slice().sort()[0] || s.lunedi) +
                '>' +
                nome(s.nome) +
                '<td>' +
                _pianoGgMm(s.lunedi) +
                ' - ' +
                _pianoGgMm(s.domenica) +
                '</td><td class="' +
                (v.conNotte ? '' : 'avv-forte') +
                '" title="' +
                s.ore.toFixed(2) +
                ' ore">' +
                _pianoOreHM(s.ore) +
                '</td><td title="' +
                s.notte.toFixed(2) +
                ' ore">+ ' +
                _pianoOreHM(s.notte) +
                '</td><td class="' +
                (v.conNotte ? 'avv-forte' : '') +
                '" title="' +
                s.totale.toFixed(2) +
                ' ore">' +
                _pianoOreHM(s.totale) +
                '</td><td class="avv-rosso" title="' +
                (s.conta - v.max).toFixed(2) +
                ' ore">+ ' +
                _pianoOreHM(s.conta - v.max) +
                '</td><td class="avv-piccolo">' +
                s.giorni.sort().map(_pianoGgMm).join(', ') +
                '</td></tr>',
            ),
          ));
  // riposo settimanale attorno alla domenica
  sez.riposo =
    '<p class="avv-intro">Ore consecutive dalla fine dell’ultimo turno all’inizio del successivo. <b>Domenica libera</b>: almeno ' +
    (parseFloat(_pianoRegolaVal('riposo_domenica_libera_ore')) || '-') +
    ' ore comprese le 23 del sabato e le 23 della domenica. <b>Domenica lavorata</b> (anche con il sabato oltre le 23): almeno ' +
    (parseFloat(_pianoRegolaVal('riposo_domenica_lavorata_ore')) || '-') +
    ' ore consecutive nella settimana prima oppure in quella dopo (lunedì-sabato). La bozza non li crea; i valori si cambiano nella scheda Regole.</p>' +
    (!v.riposo.length
      ? vuoto('Tutte le domeniche del mese hanno il riposo giusto.')
      : tabella(
          ['Collaboratore', 'Domenica', 'Tipo', 'Riposo più lungo', 'Minimo', 'Da', 'A'],
          v.riposo.map(
            (x) =>
              '<tr' +
              cerca(x.nome + ' ' + _pianoGgMm(x.domenica) + ' ' + x.tipo) +
              _attrCella(x.nome, x.domenica) +
              '>' +
              nome(x.nome) +
              '<td>' +
              _pianoGgMm(x.domenica) +
              '</td><td>' +
              x.tipo +
              '</td><td class="avv-rosso">' +
              x.ore +
              (x.tipo === 'lavorata'
                ? ' <span class="avv-piccolo">(prima ' + x.prima + ', dopo ' + x.dopo + ')</span>'
                : '') +
              '</td><td>' +
              x.min +
              '</td><td class="avv-piccolo">' +
              _pianoOraLeggibile(x.dal) +
              '</td><td class="avv-piccolo">' +
              _pianoOraLeggibile(x.al) +
              '</td></tr>',
          ),
        ));
  // regole del mese
  sez.regole =
    '<p class="avv-intro">Riposo minimo, giorni di lavoro di fila, idoneità e le altre regole del settore nel mese di ' +
    escP(mese) +
    '.</p>' +
    (!v.regole.length
      ? vuoto('Nessuna violazione.')
      : tabella(
          ['Collaboratore', 'Quando', 'Regola'],
          v.regole
            .slice()
            .sort((x, y) => x.nome.localeCompare(y.nome) || x.giorno - y.giorno)
            .map(
              (x) =>
                '<tr' +
                cerca(x.nome + ' ' + x.msg + ' ' + _pianoMsgSemplice(x.msg)) +
                (x.giorno ? _attrCella(x.nome, _pianoMeseSel + '-' + String(x.giorno).padStart(2, '0')) : '') +
                '>' +
                nome(x.nome) +
                '<td>' +
                (x.giorno ? 'giorno ' + x.giorno : 'mese') +
                '</td><td class="' +
                (_pianoViolDiLegge(x.msg) ? 'avv-rosso' : '') +
                '" title="' +
                escP(x.msg) +
                '">' +
                escP(_pianoMsgSemplice(x.msg)) +
                '</td></tr>',
            ),
        ));
  // chiusura d anno
  sez.anno =
    '<p class="avv-intro">Chi al 31.12.' +
    a +
    ' non arriva in pari: saldo ore fuori banda (mesi già pianificati), recuperi CGF da dare o in più, domeniche libere sotto il diritto. In rosso ciò che non si sistema più da solo.</p>' +
    (!l.anno.length
      ? vuoto('Tutti in pari con i mesi pianificati.')
      : tabella(
          ['Collaboratore', 'Da tenere d’occhio'],
          l.anno.map(
            (x) =>
              '<tr' +
              cerca(x.nome + ' ' + x.voci.map((y) => y.testo).join(' ')) +
              '>' +
              nome(x.nome) +
              '<td>' +
              x.voci
                .map(
                  (y) => '<span class="' + (y.grave ? 'avv-rosso' : 'avv-arancio') + '">' + escP(y.testo) + '</span>',
                )
                .join('<br>') +
              '</td></tr>',
          ),
        ));
  // scoperti
  sez.scoperti =
    '<p class="avv-intro">Fabbisogno non coperto dal piano ' +
    (l.scopertiPeriodo === 'mese' ? 'nel mese aperto.' : 'nei prossimi 7 giorni.') +
    '</p>' +
    (!l.scoperti.length
      ? vuoto('Tutti i posti sono coperti.')
      : tabella(
          ['Giorno', 'Turno', 'Mancano', 'Richiesti'],
          l.scoperti.map((x) => {
            const g = new Date(x.data + 'T12:00:00');
            const gg = ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab'][g.getDay()] + ' ' + _pianoGgMm(x.data);
            return (
              '<tr' +
              cerca(gg + ' ' + x.turno) +
              '><td class="avv-nome">' +
              gg +
              '</td><td><b>' +
              escP(x.turno) +
              '</b></td><td class="avv-rosso">' +
              x.manca +
              '</td><td>' +
              x.richiesti +
              '</td></tr>'
            );
          }),
        ));
  // malattie lunghe
  sez.malattie =
    '<p class="avv-intro">Malattie in corso da 10 giorni o più. Dal 15. giorno ogni giorno vale 5.857 ore (41/7), che lavorasse o no.</p>' +
    (!l.malattie.length
      ? vuoto('Nessuna malattia lunga in corso.')
      : tabella(
          ['Collaboratore', 'In malattia dal', 'Giorno di oggi', 'Ore al giorno'],
          l.malattie.map(
            (x) =>
              '<tr' +
              cerca(x.nome) +
              _attrCella(x.nome, x.dal) +
              '>' +
              nome(x.nome) +
              '<td>' +
              x.dal.split('-').reverse().join('.') +
              '</td><td class="' +
              (x.giorno > 14 ? 'avv-rosso' : 'avv-arancio') +
              '">' +
              x.giorno +
              '.</td><td>' +
              (x.giorno > 14 ? '5.857 (dal 15. giorno)' : 'ore del turno (fino al 14.)') +
              '</td></tr>',
          ),
        ));
  // turni lasciati scoperti da una malattia
  window._avvMalcop = v.malcop || [];
  sez.malcop =
    '<p class="avv-intro">Turni di chi è in malattia che nessun collega copre ancora (la M ha la nota «Ex» con il turno). <b>Copri ora</b> apre Sostituisci chi è in malattia già compilata.</p>' +
    (!window._avvMalcop.length
      ? vuoto('Nessun turno da coprire per malattia.')
      : tabella(
          ['Collaboratore', 'Giorno', 'Turno', ''],
          window._avvMalcop.map(
            (x, i) =>
              '<tr' +
              cerca(x.nome + ' ' + _pianoGgMm(x.data) + ' ' + x.codice) +
              _attrCella(x.nome, x.data) +
              '>' +
              nome(x.nome) +
              '<td>' +
              _pianoGgMm(x.data) +
              '</td><td class="avv-rosso"><b>' +
              escP(x.codice) +
              '</b></td><td>' +
              (puoGestirePiano()
                ? '<button class="btn-act" onclick="pianoAvvisiCopriMalattia(' + i + ')">Copri ora</button>'
                : '') +
              '</td></tr>',
          ),
        ));
  // assenze in attesa di certificato da regolarizzare (Storico HR · modificare)
  window._avvAssreg = v.assreg || [];
  sez.assreg =
    '<p class="avv-intro">Assenze in attesa di certificato (<b>ASS</b>, 0 ore) da più di ' +
    (typeof _assGiorniRegolarizzare === 'function' ? _assGiorniRegolarizzare() : 3) +
    ' giorni (regola ass_giorni_regolarizzare). Quando arriva il certificato: <b>Certificato ricevuto</b>, con le sue date: i giorni diventano malattia. Se non arriva: <b>Certificato non ricevuto</b>, i giorni restano ASS ma non giustificati ed escono da qui.</p>' +
    (!window._avvAssreg.length
      ? vuoto('Nessuna assenza da regolarizzare.')
      : tabella(
          ['Collaboratore', 'Giorni ASS', 'Da', ''],
          window._avvAssreg.map(
            (x, i) =>
              '<tr' +
              cerca(x.nome + ' ' + x.giorni.map((d) => _pianoGgMm(d)).join(' ')) +
              _attrCella(x.nome, x.dal) +
              '>' +
              nome(x.nome) +
              '<td>' +
              x.giorni.map((d) => _pianoGgMm(d)).join(', ') +
              '</td><td class="avv-arancio">' +
              x.trascorsi +
              ' giorni</td><td><button class="btn-act" onclick="apriCertificatoRicevuto(window._avvAssreg[' +
              i +
              '].nome, window._avvAssreg[' +
              i +
              '].dal)">Certificato ricevuto</button> <button class="btn-act" onclick="apriCertificatoNonRicevuto(window._avvAssreg[' +
              i +
              '].nome, window._avvAssreg[' +
              i +
              '].dal)">Certificato non ricevuto</button></td></tr>',
          ),
        ));
  // vacanze del file che nel piano non ci sono
  window._avvVacanze = l.vacanze || [];
  sez.vacanze =
    '<p class="avv-intro">Settimane di vacanza <b>confermate nel file vacanze</b> i cui giorni nel piano non hanno la V (le malattie non contano: restituiscono la vacanza). Per ogni riga scegli: <b>Metti le V</b> se vale il file (i giorni chiusi chiedono lo sblocco con il motivo), <b>Il piano è giusto</b> se la vacanza non è stata fatta (la scelta resta registrata). I giorni futuri li sistema anche Applica vacanze.</p>' +
    (!(l.vacanze || []).length
      ? vuoto('Il piano corrisponde al file vacanze.')
      : tabella(
          ['Collaboratore', 'Settimana', 'Giorni senza V', 'Oggi nel piano', ''],
          l.vacanze.map(
            (x, i) =>
              '<tr' +
              cerca(x.nome + ' ' + x.settimana + ' ' + x.giorni.map((g) => _pianoGgMm(g.data)).join(' ')) +
              '>' +
              nome(x.nome) +
              '<td>' +
              x.settimana +
              (x.anno !== parseInt(a) ? '/' + x.anno : '') +
              '</td><td>' +
              x.giorni.map((g) => _pianoGgMm(g.data)).join(', ') +
              (x.passati ? ' <span class="avv-piccolo">(' + x.passati + ' passati)</span>' : '') +
              '</td><td class="avv-piccolo">' +
              x.giorni.map((g) => escP(g.attuale || 'vuoto')).join(', ') +
              '</td><td style="white-space:nowrap"><button class="btn-act" onclick="pianoApriCella(window._avvVacanze[' +
              i +
              '].nome, window._avvVacanze[' +
              i +
              '].giorni[0].data)">Apri nel calendario</button> ' +
              (puoGestirePiano()
                ? '<button class="btn-act" onclick="pianoVacanzeMettiV(' +
                  i +
                  ')">Metti le V</button> <button class="btn-act" onclick="pianoVacanzePianoGiusto(' +
                  i +
                  ')">Il piano è giusto</button>'
                : '') +
              '</td></tr>',
          ),
        ));
  const _avvSez = _pianoAvvSezioniVisibili();
  // si apre la prima sezione con problemi (prima quelli da risolvere), non «Ore settimanali 0»
  // con decine di problemi altrove. Scelta una sezione a mano, resta quella fino al cambio di mese
  const _avvChiave = _pianoReparto() + '|' + _pianoMeseSel;
  if (window._pianoAvvSubScelta !== _avvChiave) {
    const conProblemi = (c) => _avvSez.find(([k]) => (pm.per[k] || {})[c] > 0);
    _pianoAvvSub = (conProblemi('r') || conProblemi('c') || _avvSez[0] || ['sett'])[0];
  }
  if (!_avvSez.some(([k]) => k === _pianoAvvSub)) _pianoAvvSub = 'sett';
  let h =
    '<div class="main-card avv-card" style="margin-top:16px"><div class="card-header" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><span>Avvisi del piano · ' +
    escP(mese) +
    '</span><span class="avv-strumenti"><input id="avv-cerca" type="search" placeholder="Cerca per nome o testo" oninput="pianoAvvisiCerca()" autocomplete="off"><span id="avv-cerca-n" class="avv-piccolo"></span><button class="btn-secondario" onclick="pianoAvvisiAggiorna()" title="Ricalcola chiusura d’anno, scoperti e malattie">Aggiorna</button><button class="btn-secondario" onclick="esportaTabellaExcel(document.querySelector(\'.avv-sub:not([hidden]) table\'),\'avvisi_\' + _pianoAvvSub + \'_\' + _pianoMeseSel)" title="La sotto-scheda aperta, come si vede">Excel</button></span></div>' +
    _pianoAvvisiRiepilogo(pm) +
    '<div class="settings-tabs avv-tabs">' +
    _avvSez
      .map(
        ([k, t]) =>
          '<button type="button" class="settings-tab' +
          (k === _pianoAvvSub ? ' attiva' : '') +
          '" data-sub="' +
          k +
          '" onclick="pianoAvvisiSub(\'' +
          k +
          '\')">' +
          t +
          _pianoAvvisiNumeriSub(pm.per[k]) +
          '</button>',
      )
      .join('') +
    '</div><div class="avv-corpo">' +
    _avvSez
      .map(
        ([k]) =>
          '<div class="avv-sub" data-sub="' + k + '"' + (k === _pianoAvvSub ? '' : ' hidden') + '>' + sez[k] + '</div>',
      )
      .join('') +
    '</div></div>';
  window._pianoAvvisiConteggio = {
    ym: _pianoMeseSel,
    rep: _pianoReparto(),
    n: pm.daRisolvere,
  };
  setTimeout(() => _pianoAvvisiBadge(pm.daRisolvere, pm), 0);
  return h;
}
// Home: quanti avvisi ha il piano del mese in corso (settore aperto), per la riga di
// richiamo. Legge solo le righe del mese e delle settimane a cavallo.
async function _pianoAvvisiConteggioHome(rep) {
  const ym = _pianoYmOggi();
  const da = ym + '-01';
  const a = ym + '-' + String(_pianoUltimoGiorno(ym)).padStart(2, '0');
  const l = new Date(da + 'T12:00:00');
  l.setDate(l.getDate() - ((l.getDay() + 6) % 7));
  const dm = new Date(a + 'T12:00:00');
  dm.setDate(dm.getDate() + ((7 - dm.getDay()) % 7));
  const iso = (x) => x.toISOString().substring(0, 10);
  const righe =
    (await secGet('piano?data=gte.' + iso(l) + '&data=lte.' + iso(dm) + '&reparto_dip=eq.' + rep + '')) || [];
  const max = _pianoOreSettimanaMax();
  return _pianoSettimaneOltre(righe, max).filter((s) => s.giorni.some((d) => d.startsWith(ym))).length;
}
// ================================================================
// PERCHE SCOPERTO (v418, richiesta del titolare 08/10/2026): per ogni posto del
// fabbisogno rimasto scoperto, chi c era quel giorno e perche nessuno l ha preso
// (al lavoro, assente, riposo gia fissato, non formato, fermato da una regola, libero),
// e in fondo cosa manca: personale nei giorni senza nessuno libero, persone da formare
// nei gruppi dove c era gente libera ma non formata, regole che fermano piu spesso.
// Stessi controlli di bozza e proposte (idoneita, assenze, ore, regole di Valida).
// ================================================================
async function _pianoAnalisiScoperti(ym) {
  const rep = _pianoReparto();
  const nG = _pianoUltimoGiorno(ym);
  const da = ym + '-01';
  const a = ym + '-' + String(nG).padStart(2, '0');
  const fabb =
    (await secGet('piano_fabbisogni?data=gte.' + da + '&data=lte.' + a + '&reparto_dip=eq.' + rep + '')) || [];
  const vuole = {};
  fabb.forEach((f) => {
    const k = String(f.data).substring(0, 10) + '|' + String(f.turno_codice).toUpperCase();
    vuole[k] = (vuole[k] || 0) + (parseInt(f.quantita) || 0);
  });
  const righe = (await secGet('piano?data=gte.' + da + '&data=lte.' + a + '')) || [];
  const ha = {};
  righe.forEach((r) => {
    if (!_pianoCopreFabbisogno(r) || !_pianoTurnoInfo(r.codice)) return;
    const k = String(r.data).substring(0, 10) + '|' + String(r.codice).toUpperCase();
    ha[k] = (ha[k] || 0) + 1;
  });
  const scoperti = [];
  Object.keys(vuole)
    .sort()
    .forEach((k) => {
      const m = vuole[k] - (ha[k] || 0);
      if (m > 0) scoperti.push({ data: k.split('|')[0], codice: k.split('|')[1], quanti: m });
    });
  const totPosti = Object.values(vuole).reduce((s, x) => s + x, 0);
  if (!scoperti.length) return { totPosti, scoperti, analisi: [] };
  await _pianoCaricaStoriaGruppi(rep).catch(() => {});
  await _pianoAggiornaYtd([]).catch(() => {});
  // stato di tutti (anche gli altri settori) con 14 giorni prima e dopo, come Migliora ore
  const cella = {};
  const rigaDi = {};
  righe.forEach((r) => {
    const k = r.collaboratore + '|' + parseInt(String(r.data).substring(8, 10));
    if (!cella[k] || _pianoTurnoInfo(r.codice)) {
      cella[k] = r.codice;
      rigaDi[k] = r;
    }
  });
  try {
    const primo = new Date(da + 'T12:00:00');
    const bDa = new Date(primo);
    bDa.setDate(bDa.getDate() - 14);
    const bAl = new Date(primo);
    bAl.setDate(bAl.getDate() + nG + 13);
    const bordo = [
      ...((await secGet('piano?data=gte.' + dataLocaleISO(bDa) + '&data=lt.' + da + '')) || []),
      ...((await secGet('piano?data=gt.' + a + '&data=lte.' + dataLocaleISO(bAl) + '')) || []),
    ];
    bordo.forEach((r) => {
      const idx = Math.round((new Date(String(r.data).substring(0, 10) + 'T12:00:00') - primo) / 86400000) + 1;
      if (_pianoTurnoInfo(r.codice) || !cella[r.collaboratore + '|' + idx])
        cella[r.collaboratore + '|' + idx] = r.codice;
    });
  } catch (e) {
    throw new Error('non riesco a leggere i giorni prima e dopo il mese (riposi e giorni di fila). Riprova.');
  }
  const persone = collaboratoriCache.filter(
    (c) => c.attivo !== false && _pianoAppartieneAlReparto(c) && !c.turni_solo_a_mano,
  );
  const ctx = _pianoCtxViolazioni(ym);
  const assente = _pianoAssenzeLettore();
  const mal = Object.assign({}, _pianoMalattieMese(ym), _pianoCnpMese(ym), _pianoFineMese(ym));
  const ore = {};
  righe.forEach((r) => {
    const info = _pianoCollabInfo(r.collaboratore, r.data);
    if (!info) return;
    ore[r.collaboratore] = (ore[r.collaboratore] || 0) + (_pianoOreDiRiga(r, parseFloat(info.percentuale) || 1) || 0);
  });
  const viol = (n) =>
    _pianoChiaviViolazioni(
      n,
      ym,
      (k) => cella[n + '|' + k],
      (k) => rigaDi[n + '|' + k],
      ctx,
    );
  // la regola in parole; riposo = 11 ore o 36 ore: le sole per cui si propone
  // un eccezione (decisione del titolare: solo se si e al limite, mai in automatico)
  const inParole = (k) => {
    const m = String(k).replace(/^[^|]*\|/, '');
    if (/di riposo dopo/.test(m)) return { testo: 'riposo minimo di 11 ore', riposo: true };
    if (/domenica .*lavorata|riposo di # ore/.test(m))
      return { testo: 'riposo di 36 ore nella settimana', riposo: true };
    if (/lavorate nella settimana/.test(m)) return { testo: 'troppe ore nella settimana' };
    if (/consecutivi/.test(m)) return { testo: 'troppi giorni di fila' };
    if (/riposo singolo/.test(m)) return { testo: 'riposo singolo dopo 4 giorni (4+1+1)' };
    if (/domenica libera|non conteggiabile/.test(m)) return { testo: 'domeniche libere nell’anno' };
    if (/a settimana/.test(m)) return { testo: 'giorni a settimana (Preferenze)', config: true };
    if (/preferenza/.test(m)) return { testo: m.replace(/#/g, '').trim(), config: true };
    return {
      testo: m
        .replace(/\s*\(.*$/, '')
        .replace(/#/g, 'N')
        .trim(),
    };
  };
  // ore di riposo prima e dopo il turno (per dire di quanto si accorcia)
  const riposoOre = (n, g, t) => {
    const out = [];
    const fineAbs = (tt) => {
      const f = _pianoOra(tt.ora_fine);
      return f <= _pianoOra(tt.ora_inizio) ? 24 + f : f;
    };
    const prev = _pianoTurnoInfo(cella[n + '|' + (g - 1)] || '');
    if (prev && prev.ora_fine && t.ora_inizio)
      out.push({ ore: 24 + _pianoOra(t.ora_inizio) - fineAbs(prev), dopo: prev.codice });
    const next = _pianoTurnoInfo(cella[n + '|' + (g + 1)] || '');
    if (next && next.ora_inizio && t.ora_fine)
      out.push({ ore: 24 + _pianoOra(next.ora_inizio) - fineAbs(t), prima: next.codice });
    return out;
  };
  const minRip = parseFloat(_pianoRegolaVal('min_riposo_ore')) || 11;
  // PAUSE (15/10/2026): un posto alla volta, ogni ~40 ms la pagina respira (alla fine della bozza
  // di novembre Slots questa analisi teneva la pagina ferma mezzo secondo)
  const analisi = [];
  let tPausaA = Date.now();
  for (const s of scoperti) {
    if (Date.now() - tPausaA > 40) {
      await pianoCedi();
      tPausaA = Date.now();
    }
    analisi.push(
      ((s) => {
        const g = parseInt(s.data.substring(8, 10));
        const t = _pianoTurnoInfo(s.codice);
        const gruppo = String((t && t.gruppo) || '').toUpperCase();
        const out = Object.assign({}, s, {
          gruppo,
          lavoro: [],
          assenti: [],
          riposi: [],
          giorniNo: [],
          nonFormati: [],
          config: [],
          gruppoRegole: [],
          regole: [],
          liberi: [],
        });
        persone.forEach((c) => {
          const n = c.nome;
          const cod = String(cella[n + '|' + g] || '');
          const riga = rigaDi[n + '|' + g];
          if (cod && _pianoTurnoInfo(cod)) return out.lavoro.push(n);
          if (mal[n + '|' + s.data] || assente(n, s.data)) return out.assenti.push(n + (cod ? ' (' + cod + ')' : ''));
          if (cod && cod !== 'C' && cod !== 'WD') return out.assenti.push(n + ' (' + cod + ')');
          if (cod === 'C' && riga && (riga.protetto || !riga.generato || _pianoCellaRiservata(riga)))
            return out.riposi.push(n);
          if (cod === 'WD' && t && String(t.tipo).toUpperCase() === 'NOTTURNO') return out.riposi.push(n + ' (WD)');
          if (c.giorni_lavoro && !PianoRegole.lavoraNelGiorno(c, new Date(s.data + 'T12:00:00').getDay()))
            return out.config.push({ nome: n, motivo: 'non lavora quel giorno (Preferenze, Giorni di lavoro)' });
          if (!t || !_pianoIdoneoPerTurno(n, t, s.data)) {
            // CONFIGURAZIONE della persona (da controllare se e un errore) o FORMAZIONE vera
            const tipoT = String((t && t.tipo) || '').toUpperCase();
            const bloccati = String(c.turni_bloccati || '')
              .toUpperCase()
              .split(',')
              .map((x) => x.trim());
            if (bloccati.includes(s.codice))
              return out.config.push({
                nome: n,
                motivo: 'turno ' + s.codice + ' bloccato (Preferenze, Turni bloccati)',
              });
            if (PianoRegole.fuoriDaiSoloTurni(c, s.codice))
              return out.config.push({
                nome: n,
                motivo: 'fa solo ' + PianoRegole.soloTurniDi(c).join(', ') + ' (Preferenze)',
              });
            if (c.solo_diurni && tipoT === 'NOTTURNO')
              return out.config.push({ nome: n, motivo: 'solo diurni (Preferenze)' });
            if (c.solo_notti && tipoT !== 'NOTTURNO')
              return out.config.push({ nome: n, motivo: 'solo notturni (Preferenze)' });
            const fz = t
              ? _pianoViolazioneFunzioneTurno(n, t, new Date(s.data + 'T12:00:00').getDay(), true, s.data)
              : null;
            if (fz) return out.gruppoRegole.push({ nome: n, regola: String(fz.msg || fz).substring(0, 90) });
            return out.nonFormati.push(n);
          }
          const lim = _pianoLimitiOre(n, nG);
          if (lim.max != null && (ore[n] || 0) + (parseFloat(t.durata_ore) || 0) > lim.max)
            return out.regole.push({ nome: n, regola: 'ore del mese al massimo' });
          const prima = viol(n);
          const vecchia = cella[n + '|' + g];
          cella[n + '|' + g] = s.codice;
          const nuove = _pianoViolazioniNuove(prima, viol(n));
          if (vecchia === undefined) delete cella[n + '|' + g];
          else cella[n + '|' + g] = vecchia;
          if (nuove.length) {
            const parole = nuove.map(inParole);
            if (parole.every((q) => q.config))
              return out.config.push({ nome: n, motivo: parole.map((q) => q.testo).join(', ') });
            const testo = [...new Set(parole.map((q) => q.testo))].join(', ');
            // eccezione proponibile solo se manca SOLO un po di riposo (11 o 36 ore)
            let dettaglio = '';
            if (parole.every((q) => q.riposo)) {
              // al massimo UNA eccezione a settimana per persona (lunedi-domenica)
              const dowG = (new Date(s.data + 'T12:00:00').getDay() + 6) % 7;
              let giaUsata = false;
              for (let k = g - dowG; k <= g - dowG + 6; k++) {
                const rr = rigaDi[n + '|' + k];
                if (rr && /^Eccezione:/i.test(rr.commento || '')) giaUsata = true;
              }
              if (giaUsata)
                return out.regole.push({ nome: n, regola: testo + ' (eccezione già usata questa settimana)' });
              const corti = riposoOre(n, g, t).filter((x) => x.ore < minRip);
              // mai sotto le 8 ore di riposo (il minimo assoluto): niente eccezione da proporre
              if (corti.some((x) => x.ore < 8))
                return out.regole.push({
                  nome: n,
                  regola:
                    testo +
                    ' (' +
                    corti.map((x) => Math.round(x.ore * 10) / 10 + ' h').join(', ') +
                    ', sotto le 8 ore: nessuna eccezione)',
                });
              dettaglio = corti
                .map((x) =>
                  x.dopo
                    ? Math.round(x.ore * 10) / 10 + ' h di riposo dopo ' + x.dopo
                    : Math.round(x.ore * 10) / 10 + ' h di riposo prima di ' + x.prima,
                )
                .join(', ');
              return out.regole.push({
                nome: n,
                regola: testo + (dettaglio ? ' (' + dettaglio + ')' : ''),
                eccezione: true,
              });
            }
            return out.regole.push({ nome: n, regola: testo });
          }
          out.liberi.push(n);
        });
        return out;
      })(s),
    );
  }
  return { totPosti, scoperti, analisi };
}
function _pianoDataBreve(d) {
  const dt = new Date(d + 'T12:00:00');
  return (
    ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'][dt.getDay()] +
    ' ' +
    String(dt.getDate()).padStart(2, '0') +
    '.' +
    String(dt.getMonth() + 1).padStart(2, '0')
  );
}
async function pianoPercheScoperti() {
  const ym = _pianoMeseSel;
  const b = document.getElementById('pwd-modal-content');
  // finestra larga solo per questo rapporto: alla chiusura torna alla misura normale
  b.classList.add('pwd-largo');
  if (!window._pwdLargoObs) {
    const modale = document.getElementById('pwd-modal');
    window._pwdLargoObs = new MutationObserver(() => {
      if (modale.classList.contains('hidden')) b.classList.remove('pwd-largo');
    });
    window._pwdLargoObs.observe(modale, { attributes: true, attributeFilter: ['class'] });
  }
  b.innerHTML = '<h3>Perché manca qualcuno · ' + escP(meseInParole(ym)) + '</h3><p>Analisi in corso...</p>';
  document.getElementById('pwd-modal').classList.remove('hidden');
  let r;
  try {
    r = await _pianoAnalisiScoperti(ym);
  } catch (e) {
    b.innerHTML =
      '<h3>Perché manca qualcuno</h3><p>Analisi non riuscita: ' + escP((e && e.message) || String(e)) + '</p>';
    return;
  }
  const chiudi =
    '<div class="pwd-modal-btns"><button class="btn-modal-cancel" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">Chiudi</button></div>';
  const settore = typeof repartoLabel === 'function' ? repartoLabel(_pianoReparto()) : _pianoReparto();
  if (!r.totPosti) {
    b.innerHTML = '<h3>Perché manca qualcuno</h3><p>Il mese non ha fabbisogno in ' + escP(settore) + '.</p>' + chiudi;
    return;
  }
  const nScop = r.scoperti.reduce((s, x) => s + x.quanti, 0);
  const perc = Math.round(((r.totPosti - nScop) / r.totPosti) * 1000) / 10;
  let h =
    '<h3>Perché manca qualcuno · ' +
    escP(settore) +
    ' · ' +
    escP(meseInParole(ym)) +
    '</h3><p style="font-size:var(--fs-md,.875rem)">Fabbisogno coperto al <b>' +
    perc +
    '%</b>: ' +
    (r.totPosti - nScop) +
    ' posti su ' +
    r.totPosti +
    (nScop ? ', <b>' + nScop + ' scoperti</b>.' : '. Nessun posto scoperto.') +
    '</p>';
  if (!nScop) {
    b.innerHTML = h + chiudi;
    return;
  }
  // COSA MANCA: riepilogo
  const conta = (lista) => {
    const m = {};
    lista.forEach((x) => (m[x] = (m[x] || 0) + 1));
    return Object.entries(m).sort((a, c) => c[1] - a[1]);
  };
  const senzaNessuno = r.analisi.filter(
    (x) => !x.liberi.length && !x.nonFormati.length && !x.regole.length && !x.config.length && !x.gruppoRegole.length,
  );
  const conGruppo = r.analisi.filter((x) => x.gruppoRegole.length && !x.liberi.length);
  const conEccezione = r.analisi.filter((x) => x.regole.some((q) => q.eccezione) && !x.liberi.length);
  const conConfig = r.analisi.filter((x) => x.config.length && !x.liberi.length);
  const conNonFormati = r.analisi.filter((x) => x.nonFormati.length && !x.liberi.length);
  const conRegole = r.analisi.filter((x) => x.regole.length && !x.liberi.length);
  const conLiberi = r.analisi.filter((x) => x.liberi.length);
  const voci = [];
  if (senzaNessuno.length)
    voci.push(
      '<b>Manca personale</b> in ' +
        senzaNessuno.length +
        (senzaNessuno.length === 1 ? ' posto' : ' posti') +
        ': quel giorno nessuno era libero (tutti al lavoro, assenti o con il riposo già fissato). Giorni: ' +
        escP([...new Set(senzaNessuno.map((x) => _pianoDataBreve(x.data)))].join(', ')) +
        '. In vacanza o assenti in quei giorni: fino a ' +
        Math.max(...senzaNessuno.map((x) => x.assenti.length)) +
        ' persone. Servono una o più persone in più (o un jolly) in quei giorni, oppure vacanze meno concentrate.',
    );
  if (conNonFormati.length) {
    const perGruppo = {};
    conNonFormati.forEach((x) => (perGruppo[x.gruppo] = (perGruppo[x.gruppo] || []).concat(x.nonFormati)));
    Object.keys(perGruppo).forEach((gr) => {
      const nPosti = conNonFormati.filter((x) => x.gruppo === gr).length;
      const chi = conta(perGruppo[gr]).slice(0, 6);
      voci.push(
        '<b>Formazione ' +
          escP(gr) +
          '</b>: ' +
          nPosti +
          (nPosti === 1 ? ' posto' : ' posti') +
          ' si potevano coprire con persone libere quel giorno ma non formate per ' +
          escP(gr) +
          '. Le più spesso libere: ' +
          chi.map(([n, k]) => escP(n) + ' (' + k + ')').join(', ') +
          '.',
      );
    });
  }
  if (conConfig.length) {
    const perPersona = {};
    conConfig.forEach((x) =>
      x.config.forEach((q) => {
        const k = q.nome + '|' + q.motivo;
        perPersona[k] = (perPersona[k] || 0) + 1;
      }),
    );
    voci.push(
      '<b>Configurazione da controllare</b>: in ' +
        conConfig.length +
        (conConfig.length === 1 ? ' posto' : ' posti') +
        ' c’era qualcuno libero fermato dalle sue impostazioni. Se non è voluto, correggi in Piano, Impostazioni, Preferenze collaboratori: ' +
        Object.entries(perPersona)
          .sort((a, c) => c[1] - a[1])
          .slice(0, 8)
          .map(
            ([k, n]) =>
              escP(k.split('|')[0]) + ' · ' + escP(k.split('|')[1]) + ' (' + n + (n === 1 ? ' volta' : ' volte') + ')',
          )
          .join('; ') +
        '.',
    );
  }
  if (conGruppo.length) {
    const perRegola = {};
    conGruppo.forEach((x) =>
      x.gruppoRegole.forEach((q) => {
        const k = q.regola.replace(/\s*\(funzione:.*$/, '');
        perRegola[k] = perRegola[k] || { posti: new Set(), persone: new Set() };
        perRegola[k].posti.add(x.data + x.codice);
        perRegola[k].persone.add(q.nome);
      }),
    );
    Object.entries(perRegola).forEach(([k, v]) =>
      voci.push(
        '<b>Regola di gruppo</b> "' +
          escP(k) +
          '": in ' +
          v.posti.size +
          (v.posti.size === 1 ? ' posto' : ' posti') +
          ' ha escluso ' +
          v.persone.size +
          (v.persone.size === 1 ? ' persona libera.' : ' persone libere.') +
          ' Se la regola è giusta, quel giorno mancano persone delle funzioni previste; altrimenti si cambia in Regole di gruppo.',
      ),
    );
  }
  if (conEccezione.length)
    voci.push(
      '<b>Possibile con eccezione</b>: ' +
        conEccezione.length +
        (conEccezione.length === 1 ? ' posto' : ' posti') +
        ' si coprirebbero accettando un riposo più corto. Ordine delle regole: prima le domeniche libere (12 all’anno, mai eccezioni), poi le 11 ore, poi le 36 ore; per questo sono proposte prima le eccezioni sulle 36 ore. Solo se si è al limite: nella tabella, <b>Assegna comunque</b> (conferma, nota "Eccezione" sulla cella, Valida la segnala; poi si può far finire prima).',
    );
  if (conRegole.length) {
    const tutte = [];
    conRegole.forEach((x) => x.regole.forEach((q) => tutte.push(q.regola)));
    voci.push(
      '<b>Regole</b>: in ' +
        conRegole.length +
        (conRegole.length === 1 ? ' posto' : ' posti') +
        ' c’era qualcuno libero e formato, ma una regola lo fermava: ' +
        conta(tutte)
          .slice(0, 4)
          .map(([q, k]) => escP(q) + ' (' + k + ')')
          .join(', ') +
        '.',
    );
  }
  if (conLiberi.length)
    voci.push(
      '<b>Da coprire</b>: ' +
        conLiberi.length +
        (conLiberi.length === 1 ? ' posto ha' : ' posti hanno') +
        ' qualcuno libero, formato e senza regole violate: prova <b>Migliora la bozza</b> o scrivilo a mano (' +
        escP(
          conLiberi
            .map((x) => _pianoDataBreve(x.data) + ' ' + x.codice + ': ' + x.liberi.slice(0, 2).join(', '))
            .join(' · '),
        ) +
        ').',
    );
  h +=
    '<div style="background:var(--paper2);border:1px solid var(--line);border-radius:3px;padding:8px 12px;margin-bottom:10px"><b>Cosa manca</b><ul style="margin:6px 0 0 18px;font-size:var(--fs-md,.875rem);line-height:1.5">' +
    voci.map((v) => '<li>' + v + '</li>').join('') +
    '</ul></div>';
  // DETTAGLIO per posto
  const cellaLista = (arr, max) =>
    arr.length
      ? '<b>' +
        arr.length +
        '</b>' +
        (max
          ? '<div style="font-size:var(--fs-xs,.75rem);color:var(--muted)">' +
            escP(arr.slice(0, max).join(', ')) +
            (arr.length > max ? '…' : '') +
            '</div>'
          : '')
      : '-';
  h +=
    '<div style="overflow:auto;max-height:50vh"><table class="piano-table" style="font-size:var(--fs-sm,.8125rem);min-width:760px"><thead><tr><th>Giorno</th><th>Turno</th><th>Al lavoro</th><th>Assenti</th><th>Riposo fissato</th><th>Non formati</th><th>Impostazioni e regole di gruppo</th><th>Fermati da regole</th><th>Possibile con eccezione</th><th>Liberi</th></tr></thead><tbody>' +
    r.analisi
      .map(
        (x) =>
          '<tr><td style="white-space:nowrap">' +
          escP(_pianoDataBreve(x.data)) +
          '</td><td><b>' +
          escP(x.codice) +
          '</b>' +
          (x.quanti > 1 ? ' ×' + x.quanti : '') +
          '<div style="font-size:var(--fs-xs,.75rem);color:var(--muted)">' +
          escP(x.gruppo) +
          '</div></td><td>' +
          cellaLista(x.lavoro, 0) +
          '</td><td>' +
          cellaLista(x.assenti, 3) +
          '</td><td>' +
          cellaLista(x.riposi, 3) +
          '</td><td>' +
          cellaLista(x.nonFormati, 4) +
          '</td><td>' +
          cellaLista(
            x.config.map((q) => q.nome + ': ' + q.motivo).concat(x.gruppoRegole.map((q) => q.nome + ': ' + q.regola)),
            3,
          ) +
          '</td><td>' +
          cellaLista(
            x.regole.filter((q) => !q.eccezione).map((q) => q.nome + ': ' + q.regola),
            3,
          ) +
          '</td><td>' +
          (x.regole.filter((q) => q.eccezione).length
            ? x.regole
                .filter((q) => q.eccezione)
                // prima le eccezioni sulla regola meno importante (36 ore), poi 11 ore
                .sort((a, c) => (/11 ore/.test(a.regola) ? 1 : 0) - (/11 ore/.test(c.regola) ? 1 : 0))
                .slice(0, 3)
                .map(
                  (q) =>
                    '<div style="margin-bottom:4px"><b>' +
                    escP(q.nome) +
                    '</b><div style="font-size:var(--fs-xs,.75rem);color:var(--muted)">' +
                    escP(q.regola) +
                    '</div><button class="btn-act" style="font-size:var(--fs-xs,.75rem);padding:1px 8px" onclick="pianoAssegnaEccezione(\'' +
                    _jsArg(q.nome) +
                    "','" +
                    x.data +
                    "','" +
                    _jsArg(x.codice) +
                    "','" +
                    _jsArg(q.regola) +
                    '\')">Assegna comunque</button></div>',
                )
                .join('')
            : '-') +
          '</td><td>' +
          cellaLista(x.liberi, 4) +
          '</td></tr>',
      )
      .join('') +
    '</tbody></table></div>';
  b.innerHTML = h + chiudi;
}
// ECCEZIONE DECISA DA CHI PIANIFICA (dal rapporto Perche scoperto): un turno a chi ha un
// riposo un po piu corto (36 ore, poi 11 ore), solo quando si e al limite. Conferma
// esplicita, nota "Eccezione" sulla cella (Valida continua a segnalarla), registro.
// la cella e la sua nota "Eccezione" sono UN operazione del Piano
function pianoAssegnaEccezione(nome, dstr, codice, regola) {
  return _pianoOperazione(() => _pianoAssegnaEccezioneEsegui(nome, dstr, codice, regola));
}
async function _pianoAssegnaEccezioneEsegui(nome, dstr, codice, regola) {
  if (!puoGestirePiano()) return;
  if (
    !(await chiediConferma(
      nome +
        ' su ' +
        codice +
        ' il ' +
        _pianoDataBreve(dstr) +
        ' copre un posto scoperto, ma non rispetta: ' +
        regola +
        '.\n\nDa usare solo se si è al limite. La cella avrà la nota "Eccezione" e Valida continuera a segnalarla (si può far finire prima per rientrare nel riposo). Assegno?',
      { titolo: 'Eccezione alla regola', ok: 'Assegna comunque', annulla: 'No' },
    ))
  )
    return;
  document.getElementById('pwd-modal').classList.add('hidden');
  const ok = await _pianoSalvaCellaBase(nome, dstr, codice);
  if (ok === false) return;
  try {
    const r = (
      (await secGet('piano?collaboratore=eq.' + encodeURIComponent(nome) + '&data=eq.' + dstr + '&limit=5')) || []
    ).find((x) => String(x.codice).toUpperCase() === String(codice).toUpperCase());
    if (r)
      await _pianoAggiornaCella(r, {
        commento: ('Eccezione: ' + regola + ' - ' + getOperatore()).substring(0, 400),
        generato: false,
        operatore: getOperatore(),
        updated_at: new Date().toISOString(),
      });
  } catch (e) {
    toastErrore(
      'Turno scritto, ma la nota "Eccezione" NON è stata salvata: scrivila nel commento della cella (' +
        ((e && e.message) || e) +
        ')',
      10000,
    );
  }
  logAzione('Piano: eccezione alla regola', nome + ' ' + codice + ' ' + dstr + ' · ' + regola);
  await renderPiano();
  await pianoPercheScoperti();
}

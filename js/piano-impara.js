/**
 * Diario Collaboratori · Casino Lugano SA
 * © 2026 Suisse Prestige Sagl, Via Rinaldo Simen 18, 6900 Lugano, Svizzera. Tutti i diritti riservati.
 * Uso consentito solo con licenza (vedi il file LICENZA).
 * File: piano-impara.js
 *
 * IL PIANO IMPARA (31/12/2026, richiesta del titolare: imparare un po da come il piano e stato fatto a
 * mano, senza rifarlo uguale, e dalle correzioni a mano). Due strade, sempre sotto le regole e la
 * copertura:
 *  1. STILE: quali turni fa di solito ognuno nei piani veri fatti a mano (celle non generate, mai le
 *     bozze dei mesi futuri: _pianoStoriaFino). Da solo, in tutti i settori.
 *  2. CORREZIONI: le celle della bozza che poi una persona cambia a mano (piano_correzioni). Quando la
 *     stessa correzione si ripete diventa una PROPOSTA; vale solo se l amministratore l accetta
 *     (impostazione piano_imparato, per id del collaboratore: una rinomina non la perde).
 * REGOLA DEL TITOLARE: imparare serve a migliorare, mai a peggiorare. La bozza e la ricerca lavorano
 * come sempre; solo alla fine di Migliora (_ricercaAbitudini) si scambiano turni fra colleghi, e uno
 * scambio si tiene solo se nessun conto peggiora. Il controllo ufficiale rifa la verifica sul totale.
 */

const IMPARA_MIN_VOLTE = 3; // volte, in giorni diversi, perche una correzione diventi una proposta
const IMPARA_MIN_TURNI = 40; // turni a mano conosciuti per giudicare lo stile di una persona

// PURA: righe del piano -> { nome: { SIGLA: 0..1 } } (1 = il turno che fa piu spesso). Solo celle a
// mano; chi ne ha poche non ha uno stile (vuoto = nessun costo)
function _pianoStile(righe, fino, eTurno) {
  const conta = {};
  (righe || []).forEach((r) => {
    if (r.generato || String(r.data).substring(0, 10) >= fino) return;
    const c = String(r.codice || '').toUpperCase();
    if (!eTurno(c)) return;
    const p = (conta[r.collaboratore] = conta[r.collaboratore] || {});
    p[c] = (p[c] || 0) + 1;
  });
  const out = {};
  Object.keys(conta).forEach((n) => {
    const v = Object.values(conta[n]);
    if (v.reduce((a, b) => a + b, 0) < IMPARA_MIN_TURNI) return;
    const max = Math.max(...v);
    out[n] = {};
    Object.keys(conta[n]).forEach((c) => (out[n][c] = conta[n][c] / max));
  });
  return out;
}
// PURA: correzioni [{ collaboratore, data, da, a }] -> proposte [{ nome, tipo, v, volte, giorni }]
//  evita: tolto da quel turno · preferisce: messo su quel turno · libero: lasciato a casa quel giorno
//  della settimana. Se succede anche il contrario (piu di un terzo delle volte) non e un abitudine
function _pianoCorrezioniProposte(righe, eTurno) {
  const m = {};
  const segna = (n, tipo, v, verso, d) => {
    const k = n + '|' + tipo + '|' + v;
    const x = (m[k] = m[k] || { nome: n, tipo: tipo, v: v, si: new Set(), no: new Set() });
    x[verso].add(d);
  };
  (righe || []).forEach((r) => {
    const n = r.collaboratore;
    const d = String(r.data).substring(0, 10);
    const da = String(r.da || '').toUpperCase();
    const a = String(r.a || '').toUpperCase();
    const tDa = eTurno(da);
    const tA = eTurno(a);
    if (da === a || (!tDa && da !== 'C') || (!tA && a !== 'C')) return; // vacanze, assenze, corsi: altro motivo
    const dow = new Date(d + 'T12:00:00').getDay();
    if (tDa && tA) {
      segna(n, 'evita', da, 'si', d);
      segna(n, 'preferisce', da, 'no', d);
      segna(n, 'preferisce', a, 'si', d);
      segna(n, 'evita', a, 'no', d);
    } else {
      segna(n, 'libero', String(dow), tDa ? 'si' : 'no', d);
    }
  });
  return Object.values(m)
    .filter((x) => x.si.size >= IMPARA_MIN_VOLTE && x.no.size * 3 <= x.si.size)
    .map((x) => ({ nome: x.nome, tipo: x.tipo, v: x.v, volte: x.si.size, giorni: [...x.si].sort() }))
    .sort((x, y) => y.volte - x.volte || x.nome.localeCompare(y.nome));
}
const _IMPARA_GIORNI = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
function _imparaTesto(x) {
  if (x.tipo === 'evita') return 'evitare il turno ' + x.v;
  if (x.tipo === 'preferisce') return 'preferire il turno ' + x.v;
  return 'lasciare libero il ' + _IMPARA_GIORNI[x.v];
}

// quello che l amministratore ha accettato o scartato: { settore: { si: [...], no: [...] } }, voci { id, tipo, v }
let _pianoImparato = {};
async function pianoImparatoCarica() {
  try {
    const v = await getImp('piano_imparato');
    const x = v ? JSON.parse(v) : {};
    _pianoImparato = x && typeof x === 'object' && !Array.isArray(x) ? x : {};
  } catch (e) {
    console.warn('piano imparato', e); // senza: la bozza lavora come prima
  }
  return _pianoImparato;
}
// accettate del settore, per nome: { nome: { evita: Set, preferisce: Set, libero: Set } }
function _pianoImparatoPerNome(rep) {
  const out = {};
  const nomeDi = {};
  collaboratoriCache.forEach((c) => (nomeDi[c.id] = c.nome));
  (((_pianoImparato || {})[rep] || {}).si || []).forEach((x) => {
    const n = nomeDi[x.id];
    if (!n || !['evita', 'preferisce', 'libero'].includes(x.tipo)) return;
    out[n] = out[n] || { evita: new Set(), preferisce: new Set(), libero: new Set() };
    out[n][x.tipo].add(String(x.v));
  });
  return out;
}
// PURA: quanto un turno (o il riposo, codice vuoto) si allontana da cio che si e imparato: 0 = va bene.
// Una correzione accettata vale 5 volte il turno piu insolito
function _pianoLontananza(codice, dow, stile, si) {
  if (!codice) return 0;
  let c = 0;
  if (si) {
    if (si.evita.has(codice)) c += 5;
    if (si.libero.has(String(dow))) c += 5;
    if (si.preferisce.size) return c + (si.preferisce.has(codice) ? 0 : 5);
  }
  return c + (stile ? 1 - (stile[codice] || 0) : 0);
}
// PURA: un conto ufficiale e peggiore dell altro in qualcosa? (regole di ogni tipo, posti, ore, blocchi)
function _ricercaPeggiora(prima, dopo) {
  const voci = ['legge', 'regole', 'qualita', 'sabati', 'riservati', 'scoperti', 'oreSotto', 'blocchi', 'violazioni'];
  if (voci.some((k) => (dopo[k] || 0) > (prima[k] || 0))) return true;
  return Object.keys(dopo.conti || {}).some((k) => (dopo.conti[k] || 0) > ((prima.conti || {})[k] || 0));
}
// PURA: celle diverse fra due stati, come le scrive il motore
function _ricercaCambiFra(prima, dopo) {
  const out = [];
  Object.keys(dopo).forEach((n) =>
    [...new Set(Object.keys(prima[n] || {}).concat(Object.keys(dopo[n])))].sort().forEach((d) => {
      const a = (prima[n] || {})[d] || '';
      const b = dopo[n][d] || '';
      if (a !== b) out.push({ nome: n, data: d, prima: a, dopo: b });
    }),
  );
  return out;
}
// squilibrio delle notti fra colleghi: lo stesso conto del motore e del riepilogo (quota di notti sui
// turni di tutto il mese, celle fisse comprese, rispetto alla media del gruppo)
function _ricercaContaNotti(P, mappa) {
  const x = { notti: 0, turni: 0 };
  Object.keys(mappa).forEach((d) => {
    const v = P.tipoNotte(mappa[d]);
    if (v == null) return;
    x.turni++;
    if (v) x.notti++;
  });
  return x;
}
function _ricercaNotti(prep, stato) {
  const P = prep.problema;
  const conti = {};
  P.persone.forEach((n) => (conti[n] = _ricercaContaNotti(P, stato[n])));
  return PianoRicerca.scartoNotti(conti, P.gruppoEquita).totale;
}
// RITOCCO FINALE: scambi nello stesso giorno fra due persone (turno con turno; turno con riposo solo per
// un giorno accettato come libero). La copertura resta identica: cambia solo chi fa cosa. Uno scambio
// si tiene solo se avvicina a cio che si e imparato E niente peggiora, voce per voce: regole, blocchi,
// riposi, ore, turni preferiti e «solo se serve» di ognuna delle due persone, regole fra persone, regole
// del mese, divisione delle notti. opz: { onPasso(frazione), msMax }. finito = false: fermato prima
async function _ricercaAbitudini(prep, stato, opz) {
  opz = opz || {};
  const P = prep.problema;
  const I = prep.imparato || { stile: {}, si: {} };
  const s = {};
  P.persone.forEach((n) => (s[n] = Object.assign({}, stato[n])));
  let scambi = 0;
  if (!P.persone.some((n) => I.stile[n] || I.si[n])) return { stato: s, scambi: 0, finito: true };
  const lont = (n, c, dow) => _pianoLontananza(c, dow, I.stile[n], I.si[n]);
  const gruppo = {};
  const vP = {};
  const cN = {};
  P.persone.forEach((n) => {
    gruppo[n] = P.gruppoEquita(n);
    vP[n] = prep.valuta.persona(n, s[n]);
    cN[n] = _ricercaContaNotti(P, s[n]);
  });
  const costoNotti = (conti, gruppi) =>
    PianoRicerca.scartoNotti(conti, (n) => (gruppi.includes(gruppo[n]) ? gruppo[n] : null)).totale;
  const perNomeDi = (d) => {
    const x = {};
    P.persone.forEach((n) => (x[n] = s[n][d] || ''));
    return x;
  };
  const vG = {};
  const giorno = (d) => prep.valuta.giorno(d, perNomeDi(d), perNomeDi);
  let vM = prep.valuta.mese ? prep.valuta.mese(s) : null;
  const sale = (a, b) => Object.keys(b || {}).some((k) => (b[k] || 0) > ((a || {})[k] || 0) + 1e-6);
  const peggio = (a, b) => b.costo > a.costo + 1e-6 || sale(a.conti, b.conti) || sale(a.voci, b.voci);
  // orologio di lavoro (utils.js): conta il tempo di calcolo, non la pagina nascosta
  const adesso = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  let lavoro = 0;
  let t0 = adesso();
  const GIRI = 3;
  for (let giro = 0; giro < GIRI; giro++) {
    let fatti = 0;
    for (let gi = 0; gi < P.giorni.length; gi++) {
      const d = P.giorni[gi];
      const dow = new Date(d + 'T12:00:00').getDay();
      const mobili = P.persone.filter((n) => P.modificabile(n, d));
      for (const a of mobili) {
        const pausa = adesso() - t0;
        if (pausa > 40) {
          lavoro += pausa;
          if (opz.onPasso) opz.onPasso((giro + gi / P.giorni.length) / GIRI);
          await pianoCedi();
          t0 = adesso();
        }
        if (window._ricercaFerma || (opz.msMax && lavoro > opz.msMax))
          return { stato: s, scambi: scambi, finito: false };
        const ca = s[a][d] || '';
        // si parte da chi e lontano dalle sue abitudini
        if (!ca || ca[0] === '~' || ca === 'WD' || lont(a, ca, dow) < 0.5) continue;
        const riposoOk = !!(I.si[a] && I.si[a].libero.has(String(dow)));
        let meglio = null;
        for (const b of mobili) {
          const cb = s[b][d] || '';
          if (b === a || cb === ca || cb[0] === '~' || cb === 'WD' || (!cb && !riposoOk)) continue;
          const guadagno = lont(a, ca, dow) + lont(b, cb, dow) - lont(a, cb, dow) - lont(b, ca, dow);
          if (guadagno < 0.25 || (meglio && guadagno <= meglio.guadagno)) continue;
          // anche il riposo deve essere ammesso (mai al posto di un WD)
          if (!P.ammessi(b, d).includes(ca) || !P.ammessi(a, d).includes(cb)) continue;
          s[a][d] = cb;
          s[b][d] = ca;
          let ok = true;
          let na = cN[a];
          let nb = cN[b];
          if (P.tipoNotte(ca) !== P.tipoNotte(cb)) {
            na = _ricercaContaNotti(P, s[a]);
            nb = _ricercaContaNotti(P, s[b]);
            const gg = [gruppo[a], gruppo[b]].filter((x) => x != null);
            ok = costoNotti(Object.assign({}, cN, { [a]: na, [b]: nb }), gg) <= costoNotti(cN, gg) + 1e-6;
          }
          const va = ok ? prep.valuta.persona(a, s[a]) : null;
          if (ok && peggio(vP[a], va)) ok = false;
          const vb = ok ? prep.valuta.persona(b, s[b]) : null;
          if (ok && peggio(vP[b], vb)) ok = false;
          const toccati = [];
          if (ok && prep.valuta.giorno)
            for (const g of [d].concat(P.giorniCollegati ? P.giorniCollegati(d) : [])) {
              if (!P.giorni.includes(g)) continue;
              const nuovo = giorno(g);
              if (!(g in vG)) {
                s[a][d] = ca;
                s[b][d] = cb;
                vG[g] = giorno(g);
                s[a][d] = cb;
                s[b][d] = ca;
              }
              if (peggio(vG[g], nuovo)) ok = false;
              toccati.push([g, nuovo]);
            }
          let m2 = vM;
          if (ok && prep.valuta.mese && (P.toccaMese(a) || P.toccaMese(b))) {
            m2 = prep.valuta.mese(s);
            if (peggio(vM, m2)) ok = false;
          }
          s[a][d] = ca;
          s[b][d] = cb;
          if (ok)
            meglio = { b: b, cb: cb, guadagno: guadagno, va: va, vb: vb, na: na, nb: nb, toccati: toccati, mese: m2 };
        }
        if (!meglio) continue;
        s[a][d] = meglio.cb;
        s[meglio.b][d] = ca;
        vP[a] = meglio.va;
        vP[meglio.b] = meglio.vb;
        cN[a] = meglio.na;
        cN[meglio.b] = meglio.nb;
        meglio.toccati.forEach(([g, v]) => (vG[g] = v));
        vM = meglio.mese;
        fatti++;
        scambi++;
      }
    }
    if (!fatti) break;
  }
  return { stato: s, scambi: scambi, finito: true };
}
// due schede unite (js/collaboratori): le voci della scheda tolta passano a quella che resta
async function pianoImparatoUnisci(daId, aId) {
  const v = await getImp('piano_imparato');
  if (!v) return;
  const x = JSON.parse(v);
  let tocca = false;
  Object.keys(x).forEach((rep) => {
    const viste = new Set();
    ['si', 'no'].forEach((k) => {
      x[rep][k] = (x[rep][k] || []).filter((y) => {
        if (String(y.id) === String(daId)) {
          y.id = aId;
          tocca = true;
        }
        const c = y.id + '|' + y.tipo + '|' + y.v;
        if (viste.has(c)) return false;
        viste.add(c);
        return true;
      });
    });
  });
  if (tocca && (await salvaImp('piano_imparato', JSON.stringify(x)))) _pianoImparato = x;
}

// ---------------------------------------------------------------- Piano › Impostazioni
let _imparaVista = null; // { rep, proposte } dopo «Cerca nelle mie correzioni»
function _renderPianoImparaSez() {
  if (!isAdmin()) return '';
  const rep = _pianoReparto();
  const mio = (_pianoImparato || {})[rep] || {};
  const nomeDi = {};
  collaboratoriCache.forEach((c) => (nomeDi[c.id] = c.nome));
  const riga = (testo, nota, bottoni) =>
    '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:9px 0;border-bottom:1px solid var(--line)"><span style="flex:1;min-width:220px">' +
    testo +
    (nota ? '<div style="font-size:var(--fs-sm,.8125rem);color:var(--muted)">' + nota + '</div>' : '') +
    '</span>' +
    bottoni +
    '</div>';
  const btn = (fn, i, t, cls) => '<button class="' + cls + '" onclick="' + fn + '(' + i + ')">' + t + '</button>';
  const elenco = (chiave) =>
    (mio[chiave] || [])
      .map((x, i) =>
        nomeDi[x.id]
          ? riga(
              '<b>' + escP(nomeDi[x.id]) + '</b>: ' + escP(_imparaTesto(x)),
              '',
              btn(
                chiave === 'si' ? 'pianoImparaTogli' : 'pianoImparaRivedi',
                i,
                chiave === 'si' ? 'Togli' : 'Rimetti fra le proposte',
                'btn-secondario',
              ),
            )
          : '',
      )
      .join('');
  const si = elenco('si');
  const no = elenco('no');
  const v = _imparaVista && _imparaVista.rep === rep ? _imparaVista : null;
  const data = (d) => d.substring(8) + '.' + d.substring(5, 7);
  let corpo =
    '<h5 style="margin:4px 0">Proposte dalle correzioni</h5><p style="margin:0 0 8px"><button class="btn-export" onclick="pianoImparaCerca()">Cerca nelle correzioni fatte a mano</button></p>';
  if (v)
    corpo += v.proposte.length
      ? v.proposte
          .map((x, i) =>
            riga(
              '<b>' + escP(x.nome) + '</b>: ' + escP(_imparaTesto(x)) + '?',
              'Corretto a mano ' + x.volte + ' volte: ' + x.giorni.slice(-6).map(data).join(', '),
              btn('pianoImparaAccetta', i, 'Accetta', 'btn-export') +
                btn('pianoImparaScarta', i, 'No', 'btn-secondario'),
            ),
          )
          .join('')
      : '<p style="color:var(--muted)">' +
        (v.decise
          ? 'Nessuna proposta nuova: quelle trovate le hai già accettate o scartate.'
          : v.correzioni
            ? 'Trovate ' +
              v.correzioni +
              ' correzioni, ma nessuna si ripete almeno ' +
              IMPARA_MIN_VOLTE +
              ' volte per la stessa persona.'
            : 'Nessuna correzione a mano su una bozza del programma nei mesi veri di questo settore.') +
        '</p>';
  corpo += '<h5 style="margin:16px 0 4px">Accettate</h5>' + (si || '<p style="color:var(--muted)">Ancora nessuna.</p>');
  if (no) corpo += '<details style="margin-top:12px"><summary>Proposte scartate</summary>' + no + '</details>';
  return _pianoSez({
    id: 'impara',
    gruppo: 'Preparazione del mese',
    titolo: 'Cosa ha imparato il programma',
    desc: 'Le correzioni che fai spesso sulla bozza diventano proposte. Valgono solo se le accetti.',
    come: 'Quando cambi a mano un turno messo dal programma, il database se lo ricorda. Se la stessa correzione si ripete almeno 3 volte per una persona, qui compare la proposta. Quelle accettate sono preferenze: alla fine di Migliora la bozza il programma scambia i turni per seguirle, ma solo se niente peggiora (legge, regole, posti coperti, ore, riposi). Coperture, malattie, cambi fra colleghi, formazioni, giorni bloccati, import e modifiche di molte celle insieme non contano come correzioni. Migliora la bozza guarda anche quali turni fa di solito ognuno nei piani fatti a mano, senza copiarli. Contano solo i mesi veri, mai le bozze dei mesi futuri.',
    corpo: corpo,
    parole: 'impara imparare correzioni a mano abitudini stile proposte',
  });
}
async function pianoImparaCerca() {
  if (!isAdmin()) return;
  const rep = _pianoReparto();
  const fino = _pianoStoriaFino('9999-12');
  const a = _pianoGiornoPrima(fino);
  const da = new Date(fino + 'T12:00:00');
  da.setMonth(da.getMonth() - 12);
  try {
    const righe =
      (await _rpcSicura('piano_correzioni', {
        p_token: getOpToken(),
        p_reparto: rep,
        p_da: dataLocaleISO(da),
        p_a: a,
      })) || [];
    await pianoImparatoCarica();
    const mio = _pianoImparato[rep] || {};
    const gia = new Set([...(mio.si || []), ...(mio.no || [])].map((x) => x.id + '|' + x.tipo + '|' + x.v));
    const turni = new Set(_pianoTurniReparto().map((t) => String(t.codice).toUpperCase()));
    const idDi = {};
    collaboratoriCache.filter((c) => c.attivo !== false).forEach((c) => (idDi[c.nome] = c.id));
    const trovate = _pianoCorrezioniProposte(righe, (c) => turni.has(c))
      .map((x) => Object.assign(x, { id: idDi[x.nome] }))
      .filter((x) => x.id != null);
    const nuove = trovate.filter((x) => !gia.has(x.id + '|' + x.tipo + '|' + x.v));
    _imparaVista = { rep: rep, correzioni: righe.length, decise: trovate.length - nuove.length, proposte: nuove };
    renderPiano();
  } catch (e) {
    toastErrore('Correzioni non lette: ' + ((e && e.message) || e));
  }
}
// cambia l elenco del settore partendo da quello salvato ADESSO (un altro PC puo averlo cambiato)
async function _imparaSalva(cambia, testo) {
  if (!isAdmin()) return false;
  const rep = _pianoReparto();
  let tutto;
  try {
    const v = await getImp('piano_imparato');
    tutto = v ? JSON.parse(v) : {};
  } catch (e) {
    toastErrore('Non salvato: ' + ((e && e.message) || e)); // mai riscrivere sopra un elenco non letto
    return false;
  }
  const mio = { si: ((tutto[rep] || {}).si || []).slice(), no: ((tutto[rep] || {}).no || []).slice() };
  cambia(mio);
  tutto[rep] = mio;
  if (!(await salvaImp('piano_imparato', JSON.stringify(tutto)))) return false;
  _pianoImparato = tutto;
  logAzione('Piano: preferenze imparate', repartoLabel(rep) + ' · ' + testo);
  return true;
}
const _imparaStessa = (x) => (y) => y.id === x.id && y.tipo === x.tipo && String(y.v) === String(x.v);
async function _imparaDecidi(i, dove) {
  const x = _imparaVista && _imparaVista.rep === _pianoReparto() && _imparaVista.proposte[i];
  if (!x) return;
  const ok = await _imparaSalva(
    (m) => {
      m.si = m.si.filter((y) => !_imparaStessa(x)(y));
      m.no = m.no.filter((y) => !_imparaStessa(x)(y));
      m[dove].push({ id: x.id, tipo: x.tipo, v: x.v });
    },
    (dove === 'si' ? 'accettata: ' : 'scartata: ') + x.nome + ', ' + _imparaTesto(x),
  );
  if (!ok) return;
  _imparaVista.proposte = _imparaVista.proposte.filter((y) => y !== x);
  toast(
    dove === 'si' ? 'Accettata: vale dalla prossima volta che usi Migliora la bozza' : 'Scartata: non la propongo più',
  );
  renderPiano();
}
const pianoImparaAccetta = (i) => _imparaDecidi(i, 'si');
const pianoImparaScarta = (i) => _imparaDecidi(i, 'no');
async function _imparaLeva(i, da, messaggio) {
  const x = (((_pianoImparato || {})[_pianoReparto()] || {})[da] || [])[i];
  if (!x) return;
  if (!(await _imparaSalva((m) => (m[da] = m[da].filter((y) => !_imparaStessa(x)(y))), 'tolta: ' + _imparaTesto(x))))
    return;
  _imparaVista = null;
  toast(messaggio);
  renderPiano();
}
const pianoImparaTogli = (i) => _imparaLeva(i, 'si', 'Tolta');
const pianoImparaRivedi = (i) => _imparaLeva(i, 'no', 'Torna fra le proposte: premi Cerca');

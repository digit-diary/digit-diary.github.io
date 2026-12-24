/**
 * Diario Collaboratori · Casino Lugano SA
 * © 2026 Suisse Prestige Sagl, Via Rinaldo Simen 18, 6900 Lugano, Svizzera. Tutti i diritti riservati.
 * Uso consentito solo con licenza (vedi il file LICENZA).
 * File: piano-impiego.js
 * FUNZIONE E PERCENTUALE DA UNA DATA (v486, richiesta del titolare 24/12/2026)
 * Una persona cambia funzione, percentuale o tutte e due da un giorno preciso (es. da SUP 80% a
 * BO 60% dal 1. gennaio). I giorni prima restano con i valori di allora: ore dovute, saldi,
 * assenze, regole e bozza usano il valore valido QUEL giorno.
 *  - Il database tiene i cambi in collab_impiego_storico (migrazione 20260938_a) e porta il
 *    valore nuovo nella scheda quando arriva il giorno. Qui si calcola dalle date: i conti sono
 *    giusti anche prima di quel passaggio e nei mesi futuri.
 *  - Chi non ha cambi con data: la scheda vale da sempre, identico a prima (nessuna copia).
 *  - Correggere la scheda (senza data) corregge il valore attuale, dall ultimo cambio in poi.
 * Punto di lettura unico: _pianoCollabInfo(nome, quando) in piano-core.js.
 *   quando 'AAAA-MM-GG' = quel giorno; 'AAAA-MM' (o niente = il mese aperto nel Piano) = il mese:
 *   funzione di fine mese e percentuale media sui giorni dovuti (cambio a meta mese).
 * Parte pura (PianoImpiego) provata in test/piano-impiego.test.js.
 */
(function (root) {
  'use strict';
  const CAMPI = ['funzione', 'percentuale'];
  const giorno = (d) => String(d || '').substring(0, 10);
  function daTesto(campo, v) {
    if (campo === 'percentuale') return parseFloat(v) || 1;
    return String(v == null ? '' : v).trim() || null;
  }
  // { 'id': { funzione: [righe per data], percentuale: [...] } }
  function indice(righe) {
    const idx = { per: {}, n: 0 };
    (righe || []).forEach((r) => {
      if (!r || CAMPI.indexOf(r.campo) < 0 || !r.valido_dal) return;
      const p = (idx.per[String(r.collaboratore_id)] = idx.per[String(r.collaboratore_id)] || {
        funzione: [],
        percentuale: [],
      });
      p[r.campo].push(r);
      idx.n++;
    });
    Object.keys(idx.per).forEach((k) =>
      CAMPI.forEach((c) => idx.per[k][c].sort((a, b) => (giorno(a.valido_dal) < giorno(b.valido_dal) ? -1 : 1))),
    );
    return idx;
  }
  const haCambi = (persona, idx) => !!(persona && idx && idx.n && idx.per[String(persona.id)]);

  // IL VALORE VALIDO IL GIORNO data. La colonna della scheda vale dall ultimo cambio gia
  // applicato al prossimo in programma; prima vale quello che il cambio ha sostituito.
  function valoreIl(persona, campo, data, idx) {
    const righe = haCambi(persona, idx) ? idx.per[String(persona.id)][campo] : [];
    const d = giorno(data);
    if (!righe.length || !d) return persona ? persona[campo] : null;
    let i = -1;
    while (i + 1 < righe.length && giorno(righe[i + 1].valido_dal) <= d) i++;
    const dopo = righe[i + 1];
    if (dopo && dopo.applicato) return daTesto(campo, dopo.valore_prima);
    if (i < 0 || righe[i].applicato) return persona[campo];
    return daTesto(campo, righe[i].valore);
  }
  function infoIl(persona, data, idx) {
    if (!haCambi(persona, idx)) return persona;
    return Object.assign({}, persona, {
      funzione: valoreIl(persona, 'funzione', data, idx),
      percentuale: valoreIl(persona, 'percentuale', data, idx),
    });
  }
  // giorni dentro (da, a] in cui cambia davvero qualcosa
  function tagli(persona, da, a, idx) {
    if (!haCambi(persona, idx)) return [];
    const g = {};
    CAMPI.forEach((c) =>
      idx.per[String(persona.id)][c].forEach((r) => {
        const d = giorno(r.valido_dal);
        if (d > giorno(da) && d <= giorno(a)) g[d] = true;
      }),
    );
    return Object.keys(g).sort();
  }
  const ultimoDi = (ym) => {
    const [y, m] = ym.split('-').map(Number);
    return new Date(y, m, 0).getDate();
  };
  // LA PERSONA IN UN MESE: funzione di fine mese; percentuale media sui giorni che contano
  // (conta(giorno) = false per congedo non pagato e fuori contratto), cosi
  // giorni dovuti / 7 x ore a settimana x percentuale = somma dei due tratti
  function infoMese(persona, ym, idx, conta) {
    if (!haCambi(persona, idx)) return persona;
    const nG = ultimoDi(ym);
    const primo = ym + '-01';
    const ultimo = ym + '-' + String(nG).padStart(2, '0');
    const fine = infoIl(persona, ultimo, idx);
    if (!tagli(persona, primo, ultimo, idx).length) return fine;
    let somma = 0;
    let n = 0;
    for (let g = 1; g <= nG; g++) {
      const d = ym + '-' + String(g).padStart(2, '0');
      if (conta && !conta(d)) continue;
      somma += parseFloat(valoreIl(persona, 'percentuale', d, idx)) || 1;
      n++;
    }
    if (n) fine.percentuale = Math.round((somma / n) * 1e9) / 1e9;
    return fine;
  }
  // CAMBI DI UNA PERSONA riuniti per data, dal piu recente:
  // [{ dal, inVigore, funzione: { prima, dopo } | null, percentuale: { prima, dopo } | null }]
  function cambiDi(persona, idx) {
    if (!haCambi(persona, idx)) return [];
    const perData = {};
    CAMPI.forEach((c) =>
      idx.per[String(persona.id)][c].forEach((r) => {
        const d = giorno(r.valido_dal);
        const ieri = new Date(d + 'T12:00:00');
        ieri.setDate(ieri.getDate() - 1);
        const iso =
          ieri.getFullYear() +
          '-' +
          String(ieri.getMonth() + 1).padStart(2, '0') +
          '-' +
          String(ieri.getDate()).padStart(2, '0');
        const x = (perData[d] = perData[d] || { dal: d, inVigore: !!r.applicato, funzione: null, percentuale: null });
        x[c] = {
          prima: r.applicato ? daTesto(c, r.valore_prima) : valoreIl(persona, c, iso, idx),
          dopo: daTesto(c, r.valore),
        };
      }),
    );
    return Object.keys(perData)
      .sort()
      .reverse()
      .map((d) => perData[d]);
  }
  const API = { CAMPI, daTesto, indice, haCambi, valoreIl, infoIl, infoMese, tagli, cambiDi };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.PianoImpiego = API;
})(typeof window !== 'undefined' ? window : globalThis);

// ================================================================
// PARTE DEL BROWSER
// ================================================================
let _pianoImpiegoIdx = null; // null = nessun cambio con data (o non ancora letto)
let _pianoImpiegoLettura = null;
let _pianoImpiegoAssente = false; // database senza la migrazione 20260938_a
// risposta del database: { righe, attuali }. I valori attuali si riportano nella scheda in
// memoria: il database puo averli appena cambiati (il giorno e arrivato)
function _pianoImpiegoRicevi(r) {
  const righe = (r && Array.isArray(r.righe) && r.righe) || [];
  ((r && r.attuali) || []).forEach((a) => {
    const c = (collaboratoriCache || []).find((x) => x.id === a.id);
    if (c) Object.assign(c, { funzione: a.funzione, percentuale: a.percentuale });
  });
  _pianoImpiegoQuando = Date.now();
  _pianoImpiegoIdx = righe.length ? PianoImpiego.indice(righe) : null;
  // i saldi dell anno e i conti tenuti in memoria si rifanno
  if (typeof _pianoYtdKey !== 'undefined') _pianoYtdKey = '';
  return _pianoImpiegoIdx;
}
function pianoImpiegoCarica() {
  // (una lettura fallita segna 0: pianoImpiegoFresco riprova e avvisa)
  if (_pianoImpiegoLettura) return _pianoImpiegoLettura;
  const tk = typeof getOpToken === 'function' ? getOpToken() : '';
  if (!tk || _pianoImpiegoAssente) return Promise.resolve(_pianoImpiegoIdx);
  _pianoImpiegoLettura = _conSessione((t) => _rpcSicura('leggi_impiego_storico', { p_token: t }), tk)
    .then(_pianoImpiegoRicevi)
    .catch((e) => {
      if (e && e.status === 404) _pianoImpiegoAssente = true;
      _pianoImpiegoQuando = 0;
      console.warn('[piano-impiego] cambi con data non letti', e && e.message);
      return _pianoImpiegoIdx;
    })
    .finally(() => (_pianoImpiegoLettura = null));
  return _pianoImpiegoLettura;
}
// quando si apre il Piano: riletti se la lettura ha piu di 5 minuti (un collega su un altro PC) o
// se non era riuscita. Una lettura fallita non deve dare conti sbagliati senza dirlo
let _pianoImpiegoQuando = 0;
async function pianoImpiegoFresco() {
  if (_pianoImpiegoAssente || Date.now() - _pianoImpiegoQuando < 300000) return;
  await pianoImpiegoCarica();
  if (!_pianoImpiegoQuando && !_pianoImpiegoAssente && typeof toastErrore === 'function')
    toastErrore(
      'Cambi di funzione e percentuale non letti: le ore dovute potrebbero non essere giuste. Ricarica la pagina.',
    );
}
// FUNZIONE E PERCENTUALE DI UN PERIODO (Benessere): percentuale media dei giorni, funzione avuta
// per piu giorni
function pianoImpiegoPeriodo(c, da, a) {
  if (!c || !_pianoImpiegoIdx || !PianoImpiego.haCambi(c, _pianoImpiegoIdx)) return c;
  const conta = {};
  let somma = 0;
  let n = 0;
  const d = new Date(da + 'T12:00:00');
  for (let iso = da; iso <= a && n < 1500;) {
    const i = PianoImpiego.infoIl(c, iso, _pianoImpiegoIdx);
    conta[i.funzione || ''] = (conta[i.funzione || ''] || 0) + 1;
    somma += parseFloat(i.percentuale) || 1;
    n++;
    d.setDate(d.getDate() + 1);
    iso = dataLocaleISO(d);
  }
  if (!n) return c;
  const fz = Object.keys(conta).sort((x, y) => conta[y] - conta[x])[0];
  return Object.assign({}, c, { funzione: fz || null, percentuale: Math.round((somma / n) * 1000) / 1000 });
}
// riga della persona valida quel giorno o quel mese (vedi in testa al file)
function pianoImpiegoInfo(c, quando) {
  if (!c || !_pianoImpiegoIdx || !PianoImpiego.haCambi(c, _pianoImpiegoIdx)) return c;
  const q = String(quando || (typeof _pianoMeseSel !== 'undefined' && _pianoMeseSel) || oggiLocale());
  if (q.length >= 10) return PianoImpiego.infoIl(c, q, _pianoImpiegoIdx);
  return PianoImpiego.infoMese(c, q, _pianoImpiegoIdx, (d) => {
    if (typeof _pianoOperativoIl === 'function' && !_pianoOperativoIl(c, d)) return false;
    return !(typeof _pianoCongediDi === 'function' ? _pianoCongediDi(c.nome) : []).some(
      (x) => String(x.dal).substring(0, 10) <= d && String(x.al).substring(0, 10) >= d,
    );
  });
}
// la funzione cambia dentro il mese? (la bozza e i controlli guardano giorno per giorno)
function pianoImpiegoCambiaNelMese(nome, ym) {
  const c = (collaboratoriCache || []).find((x) => x.nome === nome);
  return !!(
    c &&
    _pianoImpiegoIdx &&
    PianoImpiego.tagli(c, ym + '-01', ym + '-' + String(_pianoUltimoGiorno(ym)).padStart(2, '0'), _pianoImpiegoIdx)
      .length
  );
}
const _impData = (d) => String(d).substring(0, 10).split('-').reverse().join('.');
const _impPerc = (v) => String(Math.round((parseFloat(v) || 1) * 1000) / 10).replace('.', ',') + '%';
// "SUP → BO, 80% → 60%"
function pianoImpiegoTesto(x) {
  return [
    x.funzione ? (x.funzione.prima || 'nessuna funzione') + ' → ' + (x.funzione.dopo || 'nessuna funzione') : '',
    x.percentuale ? _impPerc(x.percentuale.prima) + ' → ' + _impPerc(x.percentuale.dopo) : '',
  ]
    .filter(Boolean)
    .join(', ');
}
// cambi ancora in programma di una persona, dal piu vicino
function pianoImpiegoInProgramma(c) {
  if (!c || !_pianoImpiegoIdx) return [];
  const oggi = oggiLocale();
  return PianoImpiego.cambiDi(c, _pianoImpiegoIdx)
    .filter((x) => x.dal > oggi)
    .reverse();
}
// nota breve per elenco e mini scheda: "dal 01.01.2027 SUP → BO, 80% → 60%"
function pianoImpiegoNota(c) {
  const p = pianoImpiegoInProgramma(c)[0];
  return p ? 'dal ' + _impData(p.dal) + ' ' + pianoImpiegoTesto(p) : '';
}
// nota per il mese aperto nel Piano: solo se il cambio cade in quel mese
function pianoImpiegoNotaMese(nome, ym) {
  const c = (collaboratoriCache || []).find((x) => x.nome === nome);
  if (!c || !_pianoImpiegoIdx) return '';
  return PianoImpiego.cambiDi(c, _pianoImpiegoIdx)
    .filter((x) => x.dal.substring(0, 7) === ym)
    .map((x) => 'dal ' + _impData(x.dal) + ' ' + pianoImpiegoTesto(x))
    .join('; ');
}

// ===== NELLA SCHEDA DELLA PERSONA (Gestione collaboratori, settings.js) =====
function impiegoSchedaHtml(c) {
  if (_pianoImpiegoAssente) return '';
  const lista = _pianoImpiegoIdx ? PianoImpiego.cambiDi(c, _pianoImpiegoIdx) : [];
  const oggi = oggiLocale();
  // annullabile: quelli in programma e l ultimo in vigore
  const ultimo = lista.find((x) => x.dal <= oggi);
  let h = '<fieldset class="imp-blocco" id="imp-blocco"><legend>Cambio da una data</legend>';
  h += lista.length
    ? '<ul class="imp-lista">' +
      lista
        .map(
          (x) =>
            '<li><span class="imp-stato' +
            (x.dal > oggi ? ' futuro' : '') +
            '">' +
            (x.dal > oggi ? 'In programma' : 'In vigore') +
            '</span><span class="imp-testo"><b>dal ' +
            _impData(x.dal) +
            '</b> ' +
            escP(pianoImpiegoTesto(x)) +
            '</span>' +
            (x.dal > oggi || x === ultimo
              ? (x.dal > oggi
                  ? '<button type="button" class="btn-act pin" onclick="impiegoFormApri(' +
                    c.id +
                    ",'" +
                    x.dal +
                    '\')">Modifica</button>'
                  : '') +
                '<button type="button" class="btn-act" onclick="impiegoAnnulla(' +
                c.id +
                ",'" +
                x.dal +
                '\')">Annulla cambio</button>'
              : '') +
            '</li>',
        )
        .join('') +
      '</ul>'
    : '';
  h +=
    '<div id="imp-form"></div><p class="gc-campo-aiuto imp-aiuto" id="imp-aiuto">Per esempio da SUP 80% a BO 60% dal 1° gennaio. I mesi prima di quella data restano come sono.</p>' +
    '<button type="button" class="btn-act pin" id="imp-apri" onclick="impiegoFormApri(' +
    c.id +
    ')">Cambia funzione o percentuale da una data</button></fieldset>';
  return h;
}
function _impiegoAggiornaScheda(id) {
  const el = document.getElementById('imp-blocco');
  const c = (collaboratoriCache || []).find((x) => x.id === id);
  if (el && c) el.outerHTML = impiegoSchedaHtml(c);
}
// primo giorno del mese prossimo: la data piu comune
function _impiegoPrimoProssimo() {
  const [y, m] = oggiLocale().split('-').map(Number);
  return m === 12 ? y + 1 + '-01-01' : y + '-' + String(m + 1).padStart(2, '0') + '-01';
}
// dalData = cambio in programma da modificare; pre = { funzione, percentuale } gia scelti
function impiegoFormApri(id, dalData, pre) {
  const c = (collaboratoriCache || []).find((x) => x.id === id);
  const el = document.getElementById('imp-form');
  if (!c || !el) return;
  const x =
    dalData && _pianoImpiegoIdx ? PianoImpiego.cambiDi(c, _pianoImpiegoIdx).find((y) => y.dal === dalData) : null;
  const f0 = pre && pre.funzione !== undefined ? pre.funzione : x && x.funzione ? x.funzione.dopo || '' : null;
  const p0 =
    pre && pre.percentuale !== undefined ? parseFloat(pre.percentuale) : x && x.percentuale ? x.percentuale.dopo : null;
  const funzioni = (typeof _pianoFunzioniDi === 'function' ? _pianoFunzioniDi(c.reparto_dip || 'slots') : []).slice();
  if (f0 && !funzioni.includes(f0)) funzioni.push(f0);
  const perc = [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2];
  if (p0 != null && !perc.some((v) => Math.abs(v - p0) < 1e-9)) perc.unshift(p0);
  const opz = (v, t, on) =>
    '<option value="' + escP(String(v)) + '"' + (on ? ' selected' : '') + '>' + escP(t) + '</option>';
  el.innerHTML =
    '<div class="gc-griglia imp-griglia" data-prima="' +
    escP(dalData || '') +
    '">' +
    '<label class="gc-campo"><span class="gc-campo-et">Vale dal</span><input type="date" id="imp-data" value="' +
    escP(dalData || _impiegoPrimoProssimo()) +
    '"><span class="gc-campo-aiuto">Il 1° del mese o un giorno qualsiasi</span></label>' +
    '<label class="gc-campo"><span class="gc-campo-et">Funzione nuova</span><select id="imp-funzione">' +
    opz('=', 'Non cambia', f0 == null) +
    funzioni.map((f) => opz(f, _gcFunzioneTesto(f), f0 === f)).join('') +
    '</select></label>' +
    '<label class="gc-campo"><span class="gc-campo-et">Percentuale nuova</span><select id="imp-perc">' +
    opz('=', 'Non cambia', p0 == null) +
    perc.map((v) => opz(v, _impPerc(v), p0 != null && Math.abs(v - p0) < 1e-9)).join('') +
    '</select></label></div>' +
    '<div class="imp-azioni"><button type="button" class="btn-act pin" id="imp-salva" onclick="impiegoSalva(' +
    c.id +
    ')">Salva il cambio</button><button type="button" class="btn-act" onclick="_impiegoAggiornaScheda(' +
    c.id +
    ')">Lascia stare</button></div>';
  // questi campi si salvano da soli: finche il riquadro e aperto la chiusura della scheda chiede
  // conferma (gcChiudiScheda guarda #imp-data)
  ['input', 'change'].forEach((ev) => el.addEventListener(ev, (e) => e.stopPropagation()));
  const b = document.getElementById('imp-apri');
  if (b) b.style.display = 'none';
  document.getElementById('imp-data').focus();
}
async function impiegoSalva(id) {
  const c = (collaboratoriCache || []).find((x) => x.id === id);
  const d = (document.getElementById('imp-data') || {}).value;
  if (!c) return;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d || '')) {
    toastErrore('Scrivi la data da cui vale il cambio');
    return;
  }
  const f = document.getElementById('imp-funzione').value;
  const p = document.getElementById('imp-perc').value;
  if (f === '=' && p === '=') {
    toastErrore('Scegli la funzione o la percentuale nuova');
    return;
  }
  const prima = document.querySelector('#imp-form .imp-griglia').dataset.prima || null;
  const oggi = oggiLocale();
  if (
    d < oggi &&
    !(await chiediConferma(
      'Il ' +
        _impData(d) +
        ' è già passato: le ore dovute e i saldi di ' +
        c.nome +
        ' da quel giorno a oggi si rifanno con i valori nuovi. Continuare?',
    ))
  )
    return;
  const b = document.getElementById('imp-salva');
  if (b) b.disabled = true;
  try {
    _pianoImpiegoRicevi(
      await _conSessione(
        (tk) =>
          _rpcSicura('impiego_programma', {
            p_token: tk,
            p_collaboratore_id: id,
            p_data: d,
            p_funzione: f === '=' ? null : f,
            p_percentuale: p === '=' ? null : parseFloat(p),
            p_data_prima: prima,
          }),
        getOpToken(),
      ),
    );
  } catch (e) {
    if (b) b.disabled = false;
    mostraAvviso('Cambio non salvato: ' + _impiegoErrore(e), { titolo: 'Cambio da una data' });
    return;
  }
  _impiegoDopo(id);
  toast('Cambio salvato: dal ' + _impData(d));
  const n = await _impiegoTurniDaRivedere(c, d).catch(() => null);
  if (n && n.scritti)
    mostraAvviso(
      'Dal ' +
        _impData(d) +
        ' il piano di ' +
        c.nome +
        ' ha già ' +
        n.scritti +
        (n.scritti === 1 ? ' turno scritto' : ' turni scritti') +
        ' (fino al ' +
        _impData(n.fino) +
        '). Non li cambio da solo.' +
        (n.fuori.length
          ? '\n\nCon la funzione nuova questi non sono fra i suoi turni: ' +
            n.fuori
              .slice(0, 12)
              .map((r) => _impData(r.data) + ' ' + r.codice)
              .join(', ') +
            (n.fuori.length > 12 ? ' e altri ' + (n.fuori.length - 12) : '') +
            '.'
          : '') +
        (p !== '=' ? '\n\nControlla anche le ore del mese: le ore dovute seguono la percentuale nuova.' : ''),
      { titolo: 'Piano già scritto' },
    );
}
// turni gia nel piano dalla data in poi, e quelli che la funzione nuova non fa
async function _impiegoTurniDaRivedere(c, d) {
  const righe =
    (await secGet('piano?collaboratore=eq.' + encodeURIComponent(c.nome) + '&data=gte.' + d + '&order=data.asc')) || [];
  const turno = (r) =>
    (pianoTurniCache || []).find((t) => t.codice === r.codice && _repartoDi(t) === (r.reparto_dip || 'slots'));
  const lav = righe.filter(turno);
  const fz = (pianoImpiegoInfo(c, d) || {}).funzione;
  const voci = (pianoMappatureCache || []).filter(
    (m) =>
      m.funzione === fz && _repartoDi(m) === (c.reparto_dip || 'slots') && ['PRINCIPALE', 'AMMESSO'].includes(m.tipo),
  );
  const cambiaFz = PianoImpiego.cambiDi(c, _pianoImpiegoIdx).some((x) => x.dal === d && x.funzione);
  return {
    scritti: lav.length,
    fino: lav.length ? lav[lav.length - 1].data : d,
    fuori: cambiaFz && voci.length ? lav.filter((r) => !voci.some((m) => m.turno_codice === r.codice)) : [],
  };
}
// i messaggi del database sono senza accenti
function _impiegoErrore(e) {
  return String((e && e.message) || 'errore')
    .replace(/C e gia/g, 'C’è già')
    .replace(/c e un/g, 'c’è un')
    .replace(/non c e piu/g, 'non c’è più')
    .replace(/La data e /g, 'La data è ')
    .replace(/dell inizio/g, 'dell’inizio')
    .replace(/sono gia cosi/g, 'sono già così')
    .replace(/gia in/g, 'già in')
    .replace(/e stata/g, 'è stata');
}
async function impiegoAnnulla(id, dal) {
  const c = (collaboratoriCache || []).find((x) => x.id === id);
  if (!c) return;
  const x = PianoImpiego.cambiDi(c, _pianoImpiegoIdx).find((y) => y.dal === dal);
  if (!x) return;
  if (
    !(await chiediConferma(
      'Annullare il cambio di ' +
        c.nome +
        ' dal ' +
        _impData(dal) +
        ' (' +
        pianoImpiegoTesto(x) +
        ')?' +
        (dal <= oggiLocale() ? ' È già in vigore: la scheda torna ai valori di prima.' : ''),
    ))
  )
    return;
  try {
    _pianoImpiegoRicevi(
      await _conSessione(
        (tk) => _rpcSicura('impiego_annulla', { p_token: tk, p_collaboratore_id: id, p_data: dal }),
        getOpToken(),
      ),
    );
  } catch (e) {
    mostraAvviso('Cambio non annullato: ' + _impiegoErrore(e), { titolo: 'Cambio da una data' });
    return;
  }
  _impiegoDopo(id);
  toast('Cambio annullato');
}
// dopo un cambio: scheda (anche i menu Funzione e Percentuale), elenco e Piano aperto
function _impiegoDopo(id) {
  const c = (collaboratoriCache || []).find((x) => x.id === id);
  const f = document.getElementById('gc-funzione');
  if (c && f) {
    if (c.funzione && ![...f.options].some((o) => o.value === c.funzione)) f.add(new Option(c.funzione, c.funzione));
    f.value = c.funzione || '';
  }
  const p = document.getElementById('gc-perc');
  if (c && p) {
    const o = [...p.options].find((y) => Math.abs(parseFloat(y.value) - (parseFloat(c.percentuale) || 1)) < 1e-9);
    if (o) p.value = o.value;
  }
  _impiegoAggiornaScheda(id);
  if (typeof renderCollaboratoriUI === 'function') renderCollaboratoriUI();
}

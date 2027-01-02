/**
 * Diario Collaboratori · Casino Lugano SA
 * © 2026 Suisse Prestige Sagl, Via Rinaldo Simen 18, 6900 Lugano, Svizzera. Tutti i diritti riservati.
 * Uso consentito solo con licenza (vedi il file LICENZA).
 * File: piano-genera.js
 * PIANO · validatore regole e generatore della bozza (prenotazioni, passata di riparazione)
 * Parte del modulo Piano: i file piano-*.js si caricano in ordine (index.html) e condividono lo stesso ambito globale.
 */
// ================================================================
// FASE 2 · VALIDATORE REGOLE (dai manuali Turnivo/Casino Lugano)
// ================================================================
let _pianoViolCelle = {}; // 'nome|data' -> [messaggi]
let _pianoViolLista = null; // ultima validazione (null = mai eseguita)

function _pianoOra(hhmm) {
  if (!hhmm) return null;
  const p = String(hhmm).split(':');
  return parseInt(p[0]) + (parseInt(p[1]) || 0) / 60;
}
// Giorno del mese entro cui i Jolly consegnano le non disponibilita':
// regola 'nd_jolly_giorno' modificabile dall'admin (direttiva 16-007)
function _pianoGiornoNd() {
  const v = parseInt(_pianoRegolaVal('nd_jolly_giorno'));
  return v > 0 && v <= 28 ? v : 3;
}
// Valore di una regola PER IL SETTORE CORRENTE. Se esiste una regola scritta
// apposta per questo settore vince lei; altrimenti vale quella generale (campo
// settori vuoto). Una regola spenta non si applica.
function _pianoRegolaSettori(r) {
  return String((r && r.settori) || '')
    .split(',')
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);
}
function _pianoRegolaVal(nome, rep) {
  const settore = (rep || (typeof _pianoReparto === 'function' ? _pianoReparto() : 'slots') || '').toLowerCase();
  const candidate = pianoRegoleCache.filter((x) => x.nome === nome);
  // 1) regola specifica del settore (ha la precedenza), tranne le regole di legge: uguali
  //    per tutti i settori (PIANO_REGOLE_LEGGE in piano-config.js)
  const diLegge = typeof PIANO_REGOLE_LEGGE !== 'undefined' && PIANO_REGOLE_LEGGE.has(nome);
  const spec = diLegge ? null : candidate.find((x) => _pianoRegolaSettori(x).includes(settore));
  if (spec) return spec.attivo === false ? null : spec.valore;
  // 2) regola generale (nessun settore indicato)
  const gen = candidate.find((x) => !_pianoRegolaSettori(x).length);
  if (!gen || gen.attivo === false) return null;
  return gen.valore;
}
// ORE LAVORATE NELLA SETTIMANA (lunedi-domenica), regola ore_settimana_max (45.1):
// contano solo le ore LAVORATE, da orologio e SENZA il 10% notturno: i turni (con
// l orario del giorno, anche prolungato) e le celle con orario proprio (JG); non
// contano vacanze, malattie, CGF, riposi. Un turno che passa la mezzanotte conta
// nella settimana in cui inizia.
function _pianoOreSettimanaMax() {
  const v = parseFloat(_pianoRegolaVal('ore_settimana_max'));
  return v > 0 ? v : 0;
}
function _pianoLunediDi(dstr) {
  const k = String(dstr).substring(0, 10);
  // lo stesso giorno ha sempre lo stesso lunedi: si calcola una volta (Migliora lo chiede milioni di volte)
  const memo = _pianoLunediDi.memo || (_pianoLunediDi.memo = new Map());
  let v = memo.get(k);
  if (v === undefined) {
    const d = new Date(k + 'T12:00:00');
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    v = d.toISOString().substring(0, 10);
    memo.set(k, v);
  }
  return v;
}
// GIORNI A SETTIMANA (preferenza collaboratore, es. 3 fra giovedi e domenica): quanti
// giorni di lavoro al massimo nella settimana lunedi-domenica; 0 = nessun limite.
// dstr (facoltativo): la scelta valida quel giorno (js/piano-scelte.js); senza, quella di oggi
function _pianoMaxGiorniSett(nome, dstr) {
  const v = parseInt(
    dstr && typeof sceltaValidaIl === 'function'
      ? sceltaValidaIl(nome, 'giorni_settimana', dstr)
      : (_pianoCollabInfo(nome) || {}).giorni_settimana,
  );
  return v > 0 && v < 7 ? v : 0;
}
// DUE RIPOSI A SETTIMANA (direttiva 16-007, punti 8 e 9: «almeno 2 giorni di riposo settimanali»;
// 31/12/2026): senza una preferenza della persona al massimo 5 giorni di lavoro fra lunedi e
// domenica. Regola max_giorni_settimana, 5 se non c e
const _PIANO_TESTO_DUE_RIPOSI = 'direttiva 16-007: almeno 2 riposi a settimana';
function _pianoMaxGiorniSettTutti(nome, dstr) {
  const suo = _pianoMaxGiorniSett(nome, dstr);
  if (suo) return { max: suo, preferenza: true };
  const r = parseInt(_pianoRegolaVal('max_giorni_settimana'));
  return { max: r > 0 && r <= 7 ? r : 5, preferenza: false };
}
// VACANZE DEI PRIMI GIORNI DEL MESE DOPO, dal file delle vacanze (31/12/2026): preparando febbraio
// la vacanza dal 1 marzo non si vedeva finche marzo non era scritto, e l ultimo turno di febbraio
// poteva essere una notte. Set di 'nome|AAAA-MM-GG'
async function _pianoCaricaVacOltre(ym) {
  const anno = parseInt(ym.substring(0, 4));
  const fine = ym + '-' + String(_pianoUltimoGiorno(ym)).padStart(2, '0');
  const set = new Set();
  const righe = (await secGet('piano_vacanze?anno=in.(' + anno + ',' + (anno + 1) + ')&limit=6000')) || [];
  righe.forEach((v) => {
    if (!v.confermata || _vacCodice(v) !== 'V') return;
    _vacGiorni(v, anno).forEach((d) => {
      if (d > fine && _pianoOperativoIl(v.collaboratore, d)) set.add(v.collaboratore + '|' + d);
    });
  });
  window._pianoVacOltre = set;
  return set;
}
// riposo fra l ultimo turno e la vacanza: C, CGF e gli altri codici di riposo (non la V)
function _pianoRiposoPrimaV(c) {
  c = String(c || '').toUpperCase();
  if (!c || c === 'V' || c === 'WD') return false;
  const cs = _pianoCodiceInfo(c);
  return c === 'C' || c === 'CGF' || !!(cs && cs.is_riposo);
}
// mettendo un turno a "nome" il giorno dstr resta entro i giorni a settimana?
// codRel(off) = codice della persona off giorni prima/dopo dstr (gli altri giorni
// della stessa settimana lunedi-domenica, anche nel mese prima o dopo)
function _pianoGiorniSettOk(nome, dstr, codRel) {
  const max = _pianoMaxGiorniSettTutti(nome, dstr).max;
  const i = (new Date(String(dstr).substring(0, 10) + 'T12:00:00').getDay() + 6) % 7; // lunedi = 0
  let n = 1;
  for (let off = -i; off <= 6 - i; off++) if (off !== 0 && _pianoIsLavoro(codRel(off) || '')) n++;
  return n <= max;
}
// FASCE DI UN JG (v409): un JG puo lavorare in piu fasce nello stesso giorno (10-12 e
// 19-03). La cella le tiene in r.fasce [{da, a}]; con una fascia sola valgono ora_inizio
// e ora_fine come prima. Ore e notturno si sommano fascia per fascia; il riposo si conta
// dall inizio della prima alla fine dell ultima (ora_inizio / ora_fine della cella).
function _pianoFasceRiga(r) {
  if (!r) return [];
  let f = r.fasce;
  if (typeof f === 'string') {
    try {
      f = JSON.parse(f);
    } catch (e) {
      f = null;
    }
  }
  if (Array.isArray(f) && f.length > 1) return f.filter((x) => x && x.da && x.a);
  return r.ora_inizio && r.ora_fine ? [{ da: r.ora_inizio, a: r.ora_fine }] : [];
}
function _pianoDurataFascia(x) {
  const e = _pianoOra(String(x.da).substring(0, 5));
  const u = _pianoOra(String(x.a).substring(0, 5));
  if (e == null || u == null) return 0;
  return u >= e ? u - e : 24 + u - e;
}
// "10:00-12:00 + 19:00-03:00"
function _pianoFasceTesto(r) {
  return _pianoFasceRiga(r)
    .map((x) => String(x.da).substring(0, 5) + '-' + String(x.a).substring(0, 5))
    .join(' + ');
}
function _pianoOreLavorateCella(r) {
  if (!r || !r.codice) return 0;
  const t = _pianoTurnoInfo(r.codice);
  if (t) return _pianoOreEffettiveTurno(t, r);
  if (String(r.codice).toUpperCase() === 'JG' && r.ora_inizio && r.ora_fine) {
    const ore = _pianoFasceRiga(r).reduce((tot, x) => tot + _pianoDurataFascia(x), 0);
    return Math.round(ore * 100) / 100;
  }
  return 0;
}
// supplemento notturno (10% delle ore fra le 23 e le 6) di una cella lavorata
function _pianoNotturnoCella(r) {
  if (!r || !r.codice) return 0;
  const t = _pianoTurnoInfo(r.codice);
  let orari = null;
  if (t) {
    const eff = _pianoTurnoDelGiorno(t, String(r.data || '').substring(0, 10));
    orari = {
      ora_inizio: r.ora_inizio || (eff && eff.ora_inizio) || t.ora_inizio,
      ora_fine: r.ora_fine || (eff && eff.ora_fine) || t.ora_fine,
    };
  } else if (String(r.codice).toUpperCase() === 'JG' && r.ora_inizio && r.ora_fine) {
    // fascia per fascia: l intervallo fra le fasce non e lavoro
    const notte = _pianoFasceRiga(r).reduce(
      (tot, x) => tot + _pianoOreNotturneTurno({ ora_inizio: x.da, ora_fine: x.a }),
      0,
    );
    return _pianoNotteRecupero(notte);
  }
  return orari ? _pianoNotteRecupero(_pianoOreNotturneTurno(orari)) : 0;
}
// il massimo si confronta con il totale compreso il 10% notturno (di base) o con le
// sole ore da orologio (regola ore_settimana_con_notturno)
function _pianoSettimanaConNotturno() {
  const v = _pianoRegolaVal('ore_settimana_con_notturno');
  return v == null || String(v).toUpperCase() !== 'FALSE';
}
// settimane oltre il massimo: [{ nome, lunedi, domenica, ore (da orologio), notte (10%),
// totale, conta (il numero confrontato con il massimo), giorni: [date lavorate] }]
function _pianoSettimaneOltre(righe, max) {
  max = max == null ? _pianoOreSettimanaMax() : max;
  if (!max) return [];
  const conNotte = _pianoSettimanaConNotturno();
  const visti = new Set();
  const sett = {};
  (righe || []).forEach((r) => {
    const d = String(r.data).substring(0, 10);
    const k0 = r.collaboratore + '|' + d;
    if (visti.has(k0)) return;
    visti.add(k0);
    const ore = _pianoOreLavorateCella(r);
    if (!ore) return;
    const k = r.collaboratore + '|' + _pianoLunediDi(d);
    const s = (sett[k] = sett[k] || { nome: r.collaboratore, lunedi: _pianoLunediDi(d), ore: 0, notte: 0, giorni: [] });
    s.ore += ore;
    s.notte += _pianoNotturnoCella(r);
    s.giorni.push(d);
  });
  const r2 = (x) => Math.round(x * 100) / 100;
  return Object.values(sett)
    .map((s) => {
      const dom = new Date(s.lunedi + 'T12:00:00');
      dom.setDate(dom.getDate() + 6);
      const totale = s.ore + s.notte;
      return Object.assign(s, {
        ore: r2(s.ore),
        notte: r2(s.notte),
        totale: r2(totale),
        conta: r2(conNotte ? totale : s.ore),
        domenica: dom.toISOString().substring(0, 10),
      });
    })
    .filter((s) => s.conta > max + 0.001);
}
// "51.68 ore (49.18 da orologio + 2.50 notturno)"
function _pianoTestoOreSettimana(s) {
  return s.totale.toFixed(2) + ' ore (' + s.ore.toFixed(2) + ' da orologio + ' + s.notte.toFixed(2) + ' notturno)';
}
// RIPOSO SETTIMANALE ATTORNO ALLA DOMENICA (regole riposo_domenica_libera_ore 35 e
// riposo_domenica_lavorata_ore 47): ore consecutive dalla fine dell ultimo turno prima
// del riposo all inizio del turno successivo, con gli orari veri (prolungamenti, JG).
//  - domenica libera (nessun lavoro dalle 23 del sabato alle 23 della domenica): il
//    riposo che comprende quell intervallo deve durare almeno 35 ore;
//  - domenica lavorata (anche con il sabato oltre le 23): nella settimana prima
//    (lunedi-sabato) OPPURE in quella dopo (lunedi-sabato) ci deve essere un riposo di
//    almeno 47 ore consecutive (36 settimanali + 11 giornaliere).
// istante (in ore) dell ora h del giorno dstr, con l ora VERA dell orologio: h oltre 24 = giorno
// dopo. ORA LEGALE (controllo 22/12/2026): prima mezzanotte + h ore, quindi nella notte del cambio
// un turno 21-05 finiva alle 06 (marzo, riposo di 11 ore segnato 10) o alle 04 (ottobre, riposo
// di 10 ore segnato 11). Tenuto in memoria: bozza e Migliora lo chiedono milioni di volte
function _pianoIstante(dstr, h) {
  const memo = _pianoIstante.memo || (_pianoIstante.memo = new Map());
  const k = dstr + '|' + h;
  let v = memo.get(k);
  if (v === undefined) {
    const p = String(dstr).split('-').map(Number);
    const ore = Math.floor(h);
    v = new Date(p[0], p[1] - 1, p[2], ore, 0, Math.round((h - ore) * 3600)).getTime() / 3600000;
    memo.set(k, v);
  }
  return v;
}
function _pianoIntervalloLavoro(r) {
  if (!r || !r.codice) return null;
  const d = String(r.data).substring(0, 10);
  const t = _pianoTurnoInfo(r.codice);
  let ini = null;
  let fin = null;
  if (r.ora_inizio && r.ora_fine && (t || _pianoIsLavoro(r.codice))) {
    ini = r.ora_inizio;
    fin = r.ora_fine;
  } else if (t) {
    const eff = _pianoTurnoDelGiorno(t, d);
    ini = (eff && eff.ora_inizio) || t.ora_inizio;
    fin = (eff && eff.ora_fine) || t.ora_fine;
  } else return null;
  const i = _pianoOra(String(ini || '').substring(0, 5));
  let f = _pianoOra(String(fin || '').substring(0, 5));
  if (i == null || f == null) return null;
  if (f <= i) f += 24;
  return { ini: _pianoIstante(d, i), fin: _pianoIstante(d, f), data: d };
}
// FASCE ORARIE delle regole (v430): "14:00-18:00" o "14-18". Una fascia che inizia prima
// delle 08 e dopo la mezzanotte della stessa serata: 02-05 = 26-29 ore dal giorno del turno
function _pianoFasciaDaTesto(t) {
  const m = String(t || '')
    .trim()
    .match(/^(\d{1,2})(?:[:.](\d{2}))?\s*-\s*(\d{1,2})(?:[:.](\d{2}))?$/);
  if (!m) return null;
  let ini = parseInt(m[1]) + (parseInt(m[2]) || 0) / 60;
  let fin = parseInt(m[3]) + (parseInt(m[4]) || 0) / 60;
  if (ini > 24 || fin > 24) return null;
  if (ini < 8) ini += 24;
  while (fin <= ini) fin += 24;
  if (fin - ini > 24) return null;
  const hh = (x) =>
    String(Math.floor(x % 24)).padStart(2, '0') + ':' + String(Math.round((x % 1) * 60)).padStart(2, '0');
  return { ini: ini, fin: fin, etichetta: hh(ini) + '-' + hh(fin) };
}
function _pianoFasceDaTesto(v) {
  return String(v || '')
    .split(',')
    .map(_pianoFasciaDaTesto)
    .filter(Boolean);
}
// in servizio nella fascia: almeno meta della fascia (al massimo 2 ore richieste)
function _pianoInFascia(r, f) {
  const x = _pianoIntervalloLavoro(r);
  if (!x || !f) return false;
  // la fascia con la stessa ora vera del turno (domenica del cambio dell ora)
  const ov = Math.min(x.fin, _pianoIstante(x.data, f.fin)) - Math.max(x.ini, _pianoIstante(x.data, f.ini));
  return ov >= Math.min(2, (f.fin - f.ini) / 2) - 1e-9;
}
// competenza della persona; con piu chiavi unite da + basta UNA (Tavoli, Fase 2 del 19/11/2026:
// «almeno 6 tra DI, ISP1, ISP2 e ISP3» = 'di+isp1+isp2+isp3': la persona conta una volta sola)
function _pianoHaCompetenza(info, key) {
  const c = (info && info.competenze) || {};
  const chiavi = String(key || '')
    .toLowerCase()
    .split('+')
    .map((x) => x.trim())
    .filter(Boolean);
  return Object.keys(c).some((x) => c[x] === true && chiavi.includes(x.toLowerCase()));
}
function _pianoEtichettaCompetenza(key, rep) {
  const l =
    (typeof getCompetenzeConfigAll === 'function' ? getCompetenzeConfigAll()[rep || _pianoReparto()] : null) || [];
  const una = (k) => {
    const c = l.find((x) => String(x.key).toLowerCase() === k);
    return c ? c.label : k;
  };
  const chiavi = String(key || '')
    .toLowerCase()
    .split('+')
    .map((x) => x.trim())
    .filter(Boolean);
  if (chiavi.length < 2) return una(chiavi[0] || '');
  return 'una fra ' + chiavi.map(una).join(', ');
}
// elenco di sigle "S5, S31" -> ['S5', 'S31']
function _pianoListaSigle(v) {
  return String(v || '')
    .split(',')
    .map((x) => x.trim().toUpperCase())
    .filter(Boolean);
}
// BOZZA: precedenza per le regole di qualita (minimo con una competenza, equilibrio dei
// livelli) per un posto (turno codice, giorno g). La situazione del giorno si calcola una
// volta per posto; ritorna la correzione del punteggio di ogni candidato (negativo = prima)
function _pianoPunteggioQualita(t, codice, g, dstr, dowG, nomiLv, cella, livelloDi) {
  const regole = _pianoRegoleGruppoDi((t.gruppo || '').toUpperCase())
    .concat(_pianoRegoleGruppoDi('*'))
    .filter((rg) =>
      /^(minimo_competenza_giorno|massimo_competenza_giorno|equilibrio_livelli)$/.test(
        String(rg.tipo_regola || '').toLowerCase(),
      ),
    );
  if (!regole.length) {
    const zero = () => 0;
    zero.primo = zero;
    return zero;
  }
  const rT = { codice: codice, data: dstr };
  const dowPy = (dowG + 6) % 7;
  const inGruppo = (tx, grR) => tx && (grR === '*' || String(tx.gruppo || '').toUpperCase() === grR);
  const media = (a) => (a.length ? a.reduce((x, v) => x + v, 0) / a.length : null);
  const funzioni = [];
  // PRIMA DI TUTTO (16/10/2026, "gli S5 di norma a chi fa accoglienza"): un minimo con una
  // competenza SU CERTI TURNI ancora da coprire mette davanti chi ha la competenza, prima delle
  // ore e del pattern (con -3 nel pattern veniva dopo: 0 S5 su 13 all accoglienza)
  const primi = [];
  for (const rg of regole) {
    const tr = String(rg.tipo_regola || '').toLowerCase();
    const p = String(rg.valore || '').split('|');
    const grR = String(rg.gruppo || '').toUpperCase();
    if (tr === 'minimo_competenza_giorno' || tr === 'massimo_competenza_giorno') {
      const massimo = tr === 'massimo_competenza_giorno';
      const comp = p[0] || '';
      const nMin = massimo ? parseInt(p[1]) || 0 : parseInt(p[1]) || 1;
      const tipoF = String(p[2] || '').toUpperCase();
      const dows = p[3] ? p[3].split(',').map((x) => parseInt(x)) : null;
      const fascia = p[4] ? _pianoFasciaDaTesto(p[4]) : null;
      // solo su certi turni (es. Accoglienza su S5 e S31: dei due S5 uno e accoglienza)
      const soloTurni = _pianoListaSigle(p[5]);
      if (tipoF && String(t.tipo || '').toUpperCase() !== tipoF) continue;
      if (dows && !dows.includes(dowPy)) continue;
      if (fascia && !_pianoInFascia(rT, fascia)) continue;
      if (soloTurni.length && !soloTurni.includes(String(codice).toUpperCase())) continue;
      let gia = 0;
      for (const x of nomiLv) {
        const cod = cella[x + '|' + g];
        const tx = _pianoTurnoInfo(cod || '');
        if (!inGruppo(tx, grR) || (tipoF && String(tx.tipo || '').toUpperCase() !== tipoF)) continue;
        if (soloTurni.length && !soloTurni.includes(String(cod).toUpperCase())) continue;
        if (fascia && !_pianoInFascia({ codice: cod, data: dstr }, fascia)) continue;
        if (_pianoHaCompetenza(_pianoCollabInfo(x), comp)) gia++;
      }
      // MASSIMO (Fase 2 Tavoli): gia al massimo -> chi ha la competenza viene dopo (se possibile)
      if (massimo) {
        if (gia >= nMin) {
          funzioni.push((n) => (_pianoHaCompetenza(_pianoCollabInfo(n), comp) ? 4 : 0));
          primi.push((n) => (_pianoHaCompetenza(_pianoCollabInfo(n), comp) ? 1 : 0));
        }
        continue;
      }
      if (gia < nMin) {
        funzioni.push((n) => (_pianoHaCompetenza(_pianoCollabInfo(n), comp) ? -3 : 0));
        if (soloTurni.length) primi.push((n) => (_pianoHaCompetenza(_pianoCollabInfo(n), comp) ? -1 : 0));
      }
    } else {
      const dows = p[4] ? p[4].split(',').map((x) => parseInt(x)) : null;
      if (dows && !dows.includes(dowPy)) continue;
      const fasce = _pianoFasceDaTesto(p[0]).filter((f) => _pianoInFascia(rT, f));
      if (!fasce.length) continue;
      const forte = _pianoLivelloDaTesto(p[1] || '') || 0;
      const minF = parseInt(p[2]) || 0;
      const lvGiorno = [];
      const perFascia = fasce.map(() => []);
      for (const x of nomiLv) {
        const cod = cella[x + '|' + g];
        if (!inGruppo(_pianoTurnoInfo(cod || ''), grR)) continue;
        const lx = livelloDi(x);
        if (lx == null) continue;
        lvGiorno.push(lx);
        fasce.forEach((f, i) => {
          if (_pianoInFascia({ codice: cod, data: dstr }, f)) perFascia[i].push(lx);
        });
      }
      const mGiorno = media(lvGiorno);
      const mancaForte = forte && minF && perFascia.some((a) => a.filter((v) => v >= forte).length < minF);
      const piuDebole = Math.min(...perFascia.map((a) => (a.length ? media(a) : 99)));
      funzioni.push((n) => {
        const lv = livelloDi(n);
        if (lv == null) return 0;
        if (mancaForte && lv >= forte) return -3;
        if (mGiorno != null && piuDebole < mGiorno && lv > piuDebole) return -1;
        return 0;
      });
    }
  }
  const out = (n) => funzioni.reduce((tot, fn) => tot + fn(n), 0);
  out.primo = (n) => primi.reduce((tot, fn) => tot + fn(n), 0);
  return out;
}
function _pianoRiposiSettimanali(righe) {
  const minLib = parseFloat(_pianoRegolaVal('riposo_domenica_libera_ore')) || 0;
  const minLav = parseFloat(_pianoRegolaVal('riposo_domenica_lavorata_ore')) || 0;
  if (!minLib && !minLav) return [];
  const per = {};
  const visti = new Set();
  (righe || []).forEach((r) => {
    const k0 = r.collaboratore + '|' + String(r.data).substring(0, 10);
    if (visti.has(k0)) return;
    visti.add(k0);
    const iv = _pianoIntervalloLavoro(r);
    if (iv) (per[r.collaboratore] = per[r.collaboratore] || []).push(iv);
  });
  const out = [];
  const oraDi = _pianoIstante;
  const r1 = (x) => Math.round(x * 10) / 10;
  const esenti = _pianoFunzioniEsentiRiposi();
  Object.keys(per).forEach((nome) => {
    const info = _pianoCollabInfo(nome);
    if (_pianoEsenteRiposi(info, esenti)) return;
    const iv = per[nome].sort((a, b) => a.ini - b.ini);
    // riposi = intervalli fra un turno e il successivo
    const riposi = [];
    for (let k = 1; k < iv.length; k++) if (iv[k].ini > iv[k - 1].fin) riposi.push({ da: iv[k - 1].fin, a: iv[k].ini });
    // settimane con almeno un turno
    const settimane = new Set(iv.map((x) => _pianoLunediDi(x.data)));
    settimane.forEach((lun) => {
      const dom = new Date(lun + 'T12:00:00');
      dom.setDate(dom.getDate() + 6);
      const domS = dom.toISOString().substring(0, 10);
      const sab = new Date(lun + 'T12:00:00');
      sab.setDate(sab.getDate() + 5);
      const sabS = sab.toISOString().substring(0, 10);
      const w0 = oraDi(sabS, 23);
      const w1 = oraDi(domS, 23);
      const lavoraDom = iv.some((x) => x.ini < w1 && x.fin > w0);
      if (!lavoraDom) {
        if (!minLib) return;
        // il riposo che comprende 23 sab - 23 dom: serve un turno prima e uno dopo
        const prima = iv.filter((x) => x.fin <= w0).pop();
        const dopo = iv.find((x) => x.ini >= w1);
        if (!prima || !dopo) return;
        const ore = dopo.ini - prima.fin;
        if (ore < minLib - 0.001)
          out.push({
            nome: nome,
            lunedi: lun,
            domenica: domS,
            tipo: 'libera',
            ore: r1(ore),
            min: minLib,
            dal: prima.fin,
            al: dopo.ini,
          });
      } else {
        if (!minLav) return;
        // domenica lavorata: 47 ore consecutive nella settimana PRIMA (lunedi-sabato)
        // oppure in quella DOPO (lunedi-sabato); conta la parte di ogni riposo che cade
        // dentro quei giorni. Se la settimana dopo non e ancora pianificata non si giudica.
        const p0 = oraDi(lun, 0);
        const p1 = oraDi(domS, 0);
        const d0 = oraDi(domS, 24);
        const d1 = oraDi(domS, 24 + 6 * 24);
        const maxIn = (a, b) => riposi.reduce((m, x) => Math.max(m, Math.min(x.a, b) - Math.max(x.da, a)), 0);
        const miglior = (a, b) =>
          riposi
            .filter((x) => x.a > a && x.da < b)
            .sort((x, y) => Math.min(y.a, b) - Math.max(y.da, a) - (Math.min(x.a, b) - Math.max(x.da, a)))[0];
        const prima = maxIn(p0, p1);
        const dopo = maxIn(d0, d1);
        if (prima >= minLav - 0.001 || dopo >= minLav - 0.001) return;
        if (!iv.some((x) => x.ini >= d1) || !iv.some((x) => x.fin <= p0)) return;
        const mp = miglior(p0, p1);
        const md = miglior(d0, d1);
        // da/a: le ore contate (la parte del riposo dentro la settimana prima o dopo)
        const usa = prima >= dopo ? { r: mp, a: p0, b: p1 } : { r: md, a: d0, b: d1 };
        out.push({
          nome: nome,
          lunedi: lun,
          domenica: domS,
          tipo: 'lavorata',
          ore: r1(Math.max(prima, dopo)),
          prima: r1(prima),
          dopo: r1(dopo),
          min: minLav,
          dal: usa.r ? Math.max(usa.r.da, usa.a) : null,
          al: usa.r ? Math.min(usa.r.a, usa.b) : null,
        });
      }
    });
  });
  return out;
}
function _pianoTestoRiposo(v) {
  return v.tipo === 'libera'
    ? 'domenica ' +
        _pianoGgMm(v.domenica) +
        ' libera: riposo di ' +
        v.ore +
        ' ore consecutive (minimo ' +
        v.min +
        ', comprese le 23 del sabato e le 23 della domenica)'
    : 'domenica ' +
        _pianoGgMm(v.domenica) +
        ' lavorata: nessun riposo di ' +
        v.min +
        ' ore ne nella settimana prima ne in quella dopo (il più lungo: prima ' +
        v.prima +
        ', dopo ' +
        v.dopo +
        ' ore)';
}
// "ven 18.09 ore 14.00" da ore assolute
function _pianoOraLeggibile(h) {
  if (h == null) return '';
  const d = new Date(h * 3600000);
  const gg = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'][d.getDay()];
  return (
    gg +
    ' ' +
    String(d.getDate()).padStart(2, '0') +
    '.' +
    String(d.getMonth() + 1).padStart(2, '0') +
    ' ore ' +
    String(d.getHours()).padStart(2, '0') +
    '.' +
    String(d.getMinutes()).padStart(2, '0')
  );
}
// righe del mese aperto piu i giorni delle settimane a cavallo (mese prima e dopo)
function _pianoRigheSettimane() {
  return (typeof _pianoRighe !== 'undefined' ? _pianoRighe : []).concat(window._pianoRigheBordo || []);
}
function _pianoGgMm(d) {
  return String(d).substring(8, 10) + '.' + String(d).substring(5, 7);
}
// Limiti ORE MENSILI personalizzabili (pannello Regole):
// - fissi: obiettivo = giorni/7 × ore sett × %;
//   max = obiettivo + tolleranza_ore_sopra, min = obiettivo − tolleranza_ore_sotto
//   (se sopra/sotto sono spente vale la tolleranza_ore simmetrica ±);
// - jolly (con jolly_percentuale_piano): obiettivo = tempo pieno (meno i giorni di
//   vacanza) × 80% (o la loro % se piu bassa), max = obiettivo + tolleranza (solo se
//   serve), nessun minimo;
// - jolly SENZA percentuale: range assoluto jolly_ore_min / jolly_ore_max.
// min/max null = nessun limite su quel lato (regole spente).
// OBIETTIVO ORE DEL MESE CON IL SALDO (riporto + mesi passati): chi e in piu
// riceve meno ore, chi e in meno di piu, ma sempre DENTRO la tolleranza del mese
// (tolleranza_ore_sopra/sotto). Il saldo si recupera un po per mese invece di
// creare mesi fuori regola. base = ore dovute del mese.
function _pianoObiettivoConSaldo(nome, base, nGiorni) {
  const lim = _pianoLimitiOre(nome, nGiorni);
  // jolly: niente ore dovute ne saldo, il bersaglio e la percentuale di riferimento
  if (lim.jolly) return lim.obiettivo;
  const ytd = _pianoYtdMap[nome] || 0;
  let ob = base - ytd;
  if (lim.obiettivo == null) return ob; // jolly puri: range assoluto, come prima
  if (lim.min != null) ob = Math.max(ob, lim.min);
  if (lim.max != null) ob = Math.min(ob, lim.max);
  return ob;
}
function _pianoLimitiOre(nome, nGiorni) {
  const info = _pianoCollabInfo(nome) || {};
  // jolly con percentuale PIENA (o vuota) = jolly puro → range assoluto;
  // jolly con percentuale ridotta (es. 80%) = obiettivo % come i fissi
  const pctJ = parseFloat(info.percentuale);
  let jollySenzaPct = info.is_jolly && !(pctJ > 0 && pctJ < 1);
  // AUSILIARI: nella generazione del piano si punta a una percentuale, perche'
  // di norma un jolly fa circa l'80% di un tempo pieno. Vale SOLO qui, per
  // decidere quanti turni proporgli: le loro ore dovute restano zero e le
  // assenze continuano a contare per intero. La percentuale si cambia dalla
  // scheda Regole; lasciandola vuota si torna al vecchio range assoluto
  // jolly_ore_min / jolly_ore_max.
  const pctJollyPiano = parseFloat(_pianoRegolaVal('jolly_percentuale_piano'));
  if (jollySenzaPct && pctJollyPiano > 0 && pctJollyPiano <= 1) jollySenzaPct = false;
  if (jollySenzaPct) {
    const jMin = parseFloat(_pianoRegolaVal('jolly_ore_min'));
    const jMax = parseFloat(_pianoRegolaVal('jolly_ore_max'));
    return { obiettivo: null, min: isNaN(jMin) ? null : jMin, max: isNaN(jMax) ? null : jMax };
  }
  const pieno = (_pianoGgDovuti(nome, _pianoMeseSel) / 7) * _pianoOreSett; // tempo pieno del mese
  const sim = parseFloat(_pianoRegolaVal('tolleranza_ore'));
  const sopra = parseFloat(_pianoRegolaVal('tolleranza_ore_sopra'));
  const sotto = parseFloat(_pianoRegolaVal('tolleranza_ore_sotto'));
  const su = !isNaN(sopra) ? sopra : !isNaN(sim) ? sim : NaN;
  const giu = !isNaN(sotto) ? sotto : !isNaN(sim) ? sim : NaN;
  if (info.is_jolly) {
    // AUSILIARI (decisione del titolare 08/10/2026): sostituiscono i fissi quando serve.
    // Lavorano FINO alla percentuale di riferimento (80%, o la loro se piu bassa), oltre
    // (con la tolleranza) solo se serve davvero; nessun minimo: possono lavorare anche
    // molto meno. Bozza e Migliora li usano dopo i fissi e li distribuiscono in modo equo.
    const pctRif = pctJ > 0 && pctJ < 1 ? Math.min(pctJ, pctJollyPiano || 1) : pctJollyPiano;
    // le vacanze dei jolly valgono zero ore (gia pagate nel salario): i giorni di vacanza
    // del mese tolgono la loro parte di obiettivo, come le ore dovute dei fissi
    const pagati = typeof _pianoCodiciGiaNellaPagaJolly === 'function' ? _pianoCodiciGiaNellaPagaJolly() : [];
    const ym = String(_pianoMeseSel || '');
    const giorniPagati = new Set(
      (typeof _pianoRighe !== 'undefined' ? _pianoRighe : [])
        .filter(
          (r) =>
            r.collaboratore === nome &&
            String(r.data).startsWith(ym) &&
            pagati.includes(String(r.codice || '').toUpperCase()),
        )
        .map((r) => String(r.data).substring(0, 10)),
    ).size;
    const gg = _pianoGgDovuti(nome, _pianoMeseSel);
    const pienoJ = gg > 0 ? (pieno * Math.max(0, gg - giorniPagati)) / gg : pieno;
    const obiettivo = pienoJ * pctRif;
    return {
      obiettivo: obiettivo,
      min: null,
      max: isNaN(su) ? obiettivo : obiettivo + su,
      jolly: true,
    };
  }
  const obiettivo = pieno * (parseFloat(info.percentuale) || 1);
  const out = {
    obiettivo: obiettivo,
    min: isNaN(giu) ? null : obiettivo - giu,
    max: isNaN(su) ? null : obiettivo + su,
  };
  // ORE MINIME CON LE PREFERENZE (titolare 23/10/2026, _pianoOrePreferenze): se i giorni di lavoro
  // non permettono di arrivare al minimo, obiettivo e minimo scendono a quello che si puo fare
  // (con la stessa tolleranza): niente "SOTTO il minimo", niente costo in Migliora, nota grigia
  if (out.min != null) {
    const pref = _pianoOrePreferenze(nome, _pianoMeseSel);
    if (pref && pref.massimo < out.min) {
      out.minPreferenze = out.min;
      out.notaPreferenze = pref.nota;
      out.obiettivo = Math.min(obiettivo, pref.massimo);
      out.min = Math.max(0, pref.massimo - (isNaN(giu) ? 0 : giu));
    }
  }
  return out;
}
// ORE MASSIME RAGGIUNGIBILI NEL MESE CON LE PREFERENZE (giorni di lavoro, giorni a settimana,
// valide giorno per giorno con lo storico js/piano-scelte.js). UNA funzione per bozza, Migliora,
// Controlla le regole, Sistema le ore e Avvisi (tutti passano da _pianoLimitiOre). Conta, per ogni
// giorno nel rapporto, le ore delle celle che non si cambiano (vacanza, malattia, CGF...) oppure il
// turno piu lungo che la persona puo fare quel giorno (PianoRegole.idoneita), con il tetto dei
// giorni a settimana (PianoRegole.oreRaggiungibili). Solo per chi ha giorni di lavoro o giorni a
// settimana; null per gli altri. Ritorna { massimo, motivo, nota }.
const _pianoOrePrefCache = {};
function _pianoOrePreferenze(nome, ym) {
  const c = nome && _pianoCollabInfo(nome, ym);
  if (!c || !ym) return null;
  const nG = _pianoUltimoGiorno(ym);
  const da = ym + '-01';
  const a = ym + '-' + String(nG).padStart(2, '0');
  const tratti =
    typeof pianoScelteSegmenti === 'function' ? pianoScelteSegmenti(c, da, a) : [{ da: da, a: a, info: c }];
  const limita = (i) => i && (PianoRegole.giorniDiLavoro(i).length || parseInt(i.giorni_settimana) > 0);
  if (!tratti.some((t) => limita(t.info))) return null;
  const righeTutte = ym === _pianoMeseSel && typeof _pianoRighe !== 'undefined' ? _pianoRighe : [];
  const idx = typeof _pianoScelteIdx !== 'undefined' ? _pianoScelteIdx : null;
  const firma = [
    c.giorni_lavoro,
    c.giorni_settimana,
    c.solo_notti,
    c.solo_diurni,
    c.turni_bloccati,
    c.turni_consentiti,
    c.percentuale,
    (pianoTurniCache || []).length,
    _pianoReparto(),
  ].join('|');
  const chiave = nome + '|' + ym;
  const m = _pianoOrePrefCache[chiave];
  if (
    m &&
    m.firma === firma &&
    m.idx === idx &&
    m.righe === righeTutte &&
    m.n === righeTutte.length &&
    Date.now() - m.t < 60000
  )
    return m.v;
  const cella = {};
  righeTutte.forEach((r) => r.collaboratore === nome && (cella[String(r.data).substring(0, 10)] = r));
  const pct = parseFloat(c.percentuale) || 1;
  const turni = _pianoTurniReparto();
  const memo = {}; // firma scelte|dow -> ore del turno piu lungo
  const giorni = [];
  let motivo = '';
  for (let g = 1; g <= nG; g++) {
    const d = ym + '-' + String(g).padStart(2, '0');
    if (!_pianoOperativoIl(nome, d)) continue;
    const dt = new Date(d + 'T12:00:00');
    const dow = dt.getDay();
    const lun = new Date(dt);
    lun.setDate(dt.getDate() - ((dow + 6) % 7));
    const t = tratti.find((x) => d >= x.da && d <= x.a) || tratti[tratti.length - 1];
    const info = t.info || c;
    const r = cella[d];
    if (r && r.codice && !_pianoIsLavoro(r.codice) && String(r.codice).toUpperCase() !== 'C') {
      const o = _pianoOreDiRiga(r, pct) || 0;
      if (o > 0 || _pianoDomenicaEsclusa(r.codice)) {
        giorni.push({ sett: dataLocaleISO(lun), fisse: o, lavoro: 0 });
        continue;
      }
    }
    const k = [info.giorni_lavoro, info.solo_notti, info.solo_diurni, dow].join('|');
    if (!(k in memo)) {
      let best = 0;
      if (PianoRegole.lavoraNelGiorno(info, dow))
        turni.forEach((tu) => {
          if (!PianoRegole.idoneita(info, tu, _pianoCtxIdoneita({ dow: dow })).ok) return;
          best = Math.max(
            best,
            _pianoOreDiRiga({ collaboratore: nome, data: d, codice: tu.codice, reparto_dip: tu.reparto_dip }, pct) || 0,
          );
        });
      memo[k] = best;
    }
    giorni.push({ sett: dataLocaleISO(lun), fisse: 0, lavoro: memo[k], cap: parseInt(info.giorni_settimana) || 0 });
    if (limita(info)) {
      const gl = PianoRegole.giorniDiLavoro(info).map((x) => ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'][x]);
      const gs = parseInt(info.giorni_settimana) || 0;
      motivo =
        (gl.length ? 'solo ' + (gl.length > 1 ? gl.slice(0, -1).join(', ') + ' e ' + gl[gl.length - 1] : gl[0]) : '') +
        (gs ? (gl.length ? ', ' : '') + gs + (gs === 1 ? ' giorno' : ' giorni') + ' a settimana' : '');
    }
  }
  const massimo = PianoRegole.oreRaggiungibili(giorni);
  const v = { massimo: massimo, motivo: motivo, nota: PianoRegole.oreMinimoNota(motivo, massimo) };
  _pianoOrePrefCache[chiave] = { firma: firma, idx: idx, righe: righeTutte, n: righeTutte.length, t: Date.now(), v: v };
  return v;
}
// GIORNO DI LAVORO (decisione del titolare 05.10): un turno, oppure un codice di
// lavoro che non e un turno (JG, ufficio, uscita per servizio, corsi, formazione).
// Conta ovunque allo stesso modo: giorni di fila, riposo minimo, 4+1+1, domenica non
// libera. Elenco nella regola "codici_lavoro" (sigle separate da virgola); senza
// regola valgono quelle qui sotto. Una cella vuota NON e lavoro (= riposo).
const _PIANO_CODICI_LAVORO = 'JG,U,US,CS,LRD,F,1F';
let _pianoCodLavCache = null;
function _pianoCodiciLavoro() {
  // si rilegge solo se cambiano le regole o il settore (si chiama migliaia di volte)
  const regole = typeof pianoRegoleCache !== 'undefined' ? pianoRegoleCache : null;
  const rep = typeof _pianoReparto === 'function' ? _pianoReparto() : '';
  const c = _pianoCodLavCache;
  if (c && c.regole === regole && c.rep === rep && c.n === (regole ? regole.length : 0)) return c.set;
  const v = regole ? _pianoRegolaVal('codici_lavoro') : null;
  const testo = String(v == null ? _PIANO_CODICI_LAVORO : v).toUpperCase();
  _pianoCodLavCache = {
    regole: regole,
    rep: rep,
    n: regole ? regole.length : 0,
    set: new Set(testo.split(/[\s,;]+/).filter(Boolean)),
  };
  return _pianoCodLavCache.set;
}
function _pianoIsLavoro(codice) {
  if (!codice) return false;
  if (_pianoTurnoInfo(codice)) return true;
  return _pianoCodiciLavoro().has(String(codice).toUpperCase().trim());
}
// LEGGE SEMPRE ATTIVA (decisione del titolare 05.10): riposo minimo fra due giorni di
// lavoro e massimo di giorni di fila valgono in tutti i controlli e motori con il
// valore delle Regole; se la regola e spenta o a 0 vale il minimo di legge (11 h, 5).
function _pianoLimitiLegge() {
  const mc = parseInt(_pianoRegolaVal('max_consecutivi'));
  const mr = parseFloat(_pianoRegolaVal('min_riposo_ore'));
  return { maxCons: mc > 0 ? mc : 5, minRiposo: mr > 0 ? mr : 11 };
}
// ore di riposo fra due celle di lavoro (righe o {codice, data, ora_inizio?, ora_fine?}),
// con gli orari VERI del giorno (prolungamenti, orario scritto sulla cella, JG).
// null = non si sa (codice di lavoro senza orario): nessun avviso.
function _pianoRiposoOreTra(a, b) {
  const x = _pianoIntervalloLavoro(a);
  const y = _pianoIntervalloLavoro(b);
  if (!x || !y) return null;
  return Math.round((y.ini - x.fin) * 100) / 100;
}

// Calcola le violazioni del mese corrente. Ritorna la lista e riempie _pianoViolCelle.
// Il sabato "chiude entro le 23"? Se il turno finisce oltre (o dopo la
// mezzanotte), la domenica seguente NON conta tra le 12 libere (LL art. 18)
// il sabato finisce entro le 23? (domenica libera valida solo se il riposo comprende
// le 23 del sabato - art. 21 OLL 1). Si guarda l orario VERO di quel sabato: il turno
// prolungato nelle sere di chiusura tardi e l orario scritto sulla cella (es. JG).
// dstrSab e riga sono facoltativi (senza, vale l orario di base del turno).
function _pianoSabatoEntro23(codice, dstrSab, riga) {
  if (!codice) return true;
  const t = _pianoTurnoInfo(codice);
  // codice di assenza (M, V, C...): quel sabato non si lavora, anche se la cella
  // tiene ancora l orario del turno sostituito. Fanno eccezione i codici con
  // l orario scritto a mano (JG, corsi): quelli sono lavoro vero.
  if (!t) {
    const cs = typeof _pianoCodiceInfo === 'function' ? _pianoCodiceInfo(codice) : null;
    if (cs && !cs.richiede_orario) return true;
  }
  let ini = null;
  let fin = null;
  if (riga && riga.ora_inizio && riga.ora_fine) {
    ini = riga.ora_inizio;
    fin = riga.ora_fine;
  } else if (t) {
    const eff = dstrSab ? _pianoTurnoDelGiorno(t, dstrSab) : null;
    if (t.oltre23 && !(eff && eff.prolungato)) return false;
    ini = (eff && eff.ora_inizio) || t.ora_inizio;
    fin = (eff && eff.ora_fine) || t.ora_fine;
    if (eff && eff.prolungato && t.oltre23) return false;
  } else return true; // codici speciali: niente lavoro
  const fi = _pianoOra(String(fin || '').substring(0, 5));
  const ii = _pianoOra(String(ini || '').substring(0, 5));
  if (fi == null) return true;
  if (ii != null && fi < ii) return false; // finisce dopo mezzanotte
  return fi <= 23; // _pianoOra e' in ore decimali
}
// DOMENICA LIBERA VALIDA: una di quelle che contano per le 12 dell anno. La domenica
// non si lavora, non e vacanza o malattia, e il sabato prima si finisce entro le 23
// (regola turno_prima_domenica_libera). Un sabato di malattia o vacanza non si
// lavora: la domenica dopo conta. sabatoMalato = malattia registrata nel Diario.
function _pianoDomenicaValida(codDom, codSab, dstrSab, rigaSab, sabatoMalato, nome) {
  // decisione del titolare 05.10: la domenica libera valida e C, CGF o ND (vuota =
  // riposo). Prima bastava che non fosse un turno: JG, U, F (lavoro) e WD, PC... contavano
  const cDom = String(codDom || '')
    .trim()
    .toUpperCase();
  if (cDom && !['C', 'CGF', 'ND'].includes(cDom)) return false;
  if (_pianoDomenicaEsclusa(codDom)) return false;
  // malattia del sabato registrata solo nel Diario (non ancora nel piano):
  // vale come nel calendario, in ogni controllo che passa il nome
  if (sabatoMalato === undefined && nome && dstrSab) sabatoMalato = _pianoSabatoMalatoDiario(nome, dstrSab);
  if (sabatoMalato) return true;
  if (String(_pianoRegolaVal('turno_prima_domenica_libera')).toUpperCase() !== 'TRUE') return true;
  return _pianoSabatoEntro23(codSab, dstrSab, rigaSab);
}
// STATO DI UNA DOMENICA per il conto delle domeniche libere dell anno, uguale per Valida e
// per la bozza: 'lavoro' (turno), 'esclusa' (vacanza, malattia: non conta), 'non_valida'
// (libera ma il sabato finisce oltre le 23, o un codice che non e riposo), 'libera'. Il
// verdetto sul mese lo da PianoRegole.domenicheLibereMese (una regola sola).
// 'sabato_tardi' (decisione del titolare 15/10/2026): libera, valida se non fosse per il sabato
// prima che finisce oltre le 23 (PianoRegole.domenicheVerdetto: avviso per chi e indietro).
function _pianoStatoDomenica(cod, codSab, isoSab, rSab, nome) {
  if (cod && _pianoTurnoInfo(cod)) return 'lavoro';
  if (_pianoDomenicaEsclusa(cod)) return 'esclusa';
  if (_pianoDomenicaValida(cod, codSab, isoSab, rSab, undefined, nome)) return 'libera';
  return codSab && _pianoDomenicaValida(cod, null, isoSab, null, undefined, nome) ? 'sabato_tardi' : 'non_valida';
}
// IMPOSTAZIONI DEL SABATO OLTRE LE 23 per chi e indietro con le domeniche (scheda Regole, per
// settore; predefinito Si e Si in piano-config): { evita, copertura }
function _pianoDomSabatoParam() {
  const si = (x) => String(x == null ? '' : x).toUpperCase() === 'TRUE';
  const evita = si(_pianoRegolaOPred('domeniche_arretrate_no_sabato_tardi'));
  return { evita: evita, copertura: evita && si(_pianoRegolaOPred('domeniche_arretrate_sabato_copertura')) };
}
// ora di fine del turno del sabato (HH:MM): l orario scritto sulla cella, quello del giorno
// (prolungato nelle sere di chiusura tardi) o quello del turno
function _pianoOraFineSabato(codSab, isoSab, rSab) {
  if (rSab && rSab.ora_fine) return String(rSab.ora_fine).substring(0, 5);
  const t = _pianoTurnoInfo(codSab);
  if (!t) return '';
  const eff = isoSab ? _pianoTurnoDelGiorno(t, isoSab) : null;
  return String((eff && eff.ora_fine) || t.ora_fine || '').substring(0, 5);
}
// testo dell avviso: «lavora sab 21 fino alle 02:00: perde la domenica 22 (domeniche valide 3
// su 5, arretrato 2)». valide/su: domeniche libere valide del mese su quelle del mese (senza
// vacanze e malattie); arretrato: domeniche mancanti dei mesi passati (recupero fino a dicembre)
function _pianoTestoSabatoTardi(isoSab, isoDom, oraFine, valide, su, arretrato) {
  const ym = String(isoDom).substring(0, 7);
  const sab = String(isoSab).startsWith(ym)
    ? String(parseInt(isoSab.substring(8, 10)))
    : parseInt(isoSab.substring(8, 10)) + '.' + isoSab.substring(5, 7);
  return (
    'lavora sab ' +
    sab +
    (oraFine ? ' fino alle ' + oraFine : ' oltre le 23') +
    ': perde la domenica ' +
    parseInt(String(isoDom).substring(8, 10)) +
    ' (domeniche valide ' +
    valide +
    ' su ' +
    su +
    ', arretrato ' +
    (arretrato || 0) +
    ')'
  );
}
// FUNZIONI ESENTI dal riposo attorno alla domenica e dalle domeniche libere (impostazione
// del piano funzioni_esenti_riposi, per settore; senza impostazione: RESP, come prima che
// fosse un impostazione). Elenco di funzioni separate da virgola; vuoto = nessuna esente.
function _pianoFunzioniEsentiRiposi() {
  const v = _pianoRegolaVal('funzioni_esenti_riposi');
  return new Set(
    (v == null ? 'RESP' : String(v))
      .split(',')
      .map((x) => x.trim().toUpperCase())
      .filter(Boolean),
  );
}
function _pianoEsenteRiposi(info, esenti) {
  return !!(info && (esenti || _pianoFunzioniEsentiRiposi()).has(String(info.funzione || '').toUpperCase()));
}
// DOMENICHE NON CONTEGGIATE PER LE PREFERENZE (richiesta del titolare 23/10/2026; regola in
// PianoRegole.domenicheSospese). UNA funzione per bozza, Migliora, Controlla le regole, tabella
// Domeniche, Avvisi (anche di fine anno), avviso "perde la domenica" e Benessere.
// Mese ym di una persona: le scelte sono quelle valide nel mese (storico, js/piano-scelte.js); il
// mese non conta se le preferenze che lo impediscono valgono per almeno meta dei suoi giorni
// (come i mesi di contratto). Ritorna null (si conta) o { motivo, nota }.
const _pianoDomSospCache = {};
function _pianoDomSospesaMese(nome, ym) {
  if (!nome || !ym || String(_pianoRegolaVal('turno_prima_domenica_libera')).toUpperCase() !== 'TRUE') return null;
  const c = _pianoCollabInfo(nome, ym);
  if (!c) return null;
  const idx = typeof _pianoScelteIdx !== 'undefined' ? _pianoScelteIdx : null;
  const chiave = nome + '|' + ym + '|' + _pianoReparto();
  const firma = [
    c.giorni_lavoro,
    c.giorni_settimana,
    c.solo_notti,
    c.solo_diurni,
    c.turni_bloccati,
    c.turni_consentiti,
    c.turni_solo_a_mano,
    c.funzione,
    (pianoTurniCache || []).length,
  ].join('|');
  const m = _pianoDomSospCache[chiave];
  if (m && m.firma === firma && m.idx === idx && Date.now() - m.t < 60000) return m.v;
  const nG = _pianoUltimoGiorno(ym);
  const da = ym + '-01';
  const a = ym + '-' + String(nG).padStart(2, '0');
  const tratti =
    typeof pianoScelteSegmenti === 'function' ? pianoScelteSegmenti(c, da, a) : [{ da: da, a: a, info: c }];
  const sabatiMese = [];
  for (let g = 1; g <= nG; g++) {
    const iso = ym + '-' + String(g).padStart(2, '0');
    if (new Date(iso + 'T12:00:00').getDay() === 6) sabatiMese.push(iso);
  }
  let giorniSosp = 0;
  let motivo = null;
  tratti.forEach((t) => {
    const info = t.info || c;
    if (!PianoRegole.domenicheSospesePossibili(info)) return; // la maggior parte: subito
    const sabati = sabatiMese.filter((s) => s >= t.da && s <= t.a);
    const prova = sabati.length ? sabati : sabatiMese;
    const turni = _pianoTurniReparto()
      .filter((tu) => PianoRegole.idoneita(info, tu, _pianoCtxIdoneita({ dow: 6 })).ok)
      .map((tu) => ({ codice: tu.codice, tardi: prova.every((s) => !_pianoSabatoEntro23(tu.codice, s, null)) }));
    const r = PianoRegole.domenicheSospese(info, turni);
    if (!r) return;
    giorniSosp += Math.round((new Date(t.a + 'T12:00:00') - new Date(t.da + 'T12:00:00')) / 86400000) + 1;
    motivo = r.motivo;
  });
  const v = giorniSosp * 2 >= nG ? { motivo: motivo, nota: PianoRegole.domenicheSospeseNota(motivo) } : null;
  _pianoDomSospCache[chiave] = { firma: firma, idx: idx, t: Date.now(), v: v };
  return v;
}
// mesi 'MM' dell anno in cui le domeniche della persona non si contano (vedi sopra)
function _pianoDomMesiSospesi(nome, anno) {
  const out = [];
  if (!nome) return out;
  for (let m = 1; m <= 12; m++) {
    const mm = String(m).padStart(2, '0');
    if (_pianoDomSospesaMese(nome, anno + '-' + mm)) out.push(mm);
  }
  return out;
}
// diritto dell anno per le tabelle (Domeniche, Avvisi, avviso della cella): senza data di inizio
// il valore della regola, salvo i mesi non conteggiati (allora in proporzione ai mesi che restano)
// (13/12/2026: anche senza data di inizio si contano i mesi con il piano e quelli da oggi in poi,
// e si tolgono le settimane di vacanza: chi c e da agosto non deve avere 12 domeniche)
function _pianoDomDirittoDi(contr) {
  return contr.diritto;
}
// giorni di vacanza di un anno intero della persona per il conto delle domeniche
// (PianoRegole.giorniVacanzaDomeniche: 28 = 4 settimane, 12 domeniche; 35 = 5 settimane, 11)
function _pianoDomGiorniVacanza(nome, anno) {
  const info = (nome && _pianoCollabInfo(nome)) || {};
  const cfg = typeof _pianoVacCfg === 'function' ? _pianoVacCfg() : {};
  return PianoRegole.giorniVacanzaDomeniche(
    info.data_assunzione,
    parseInt(anno),
    cfg.base1,
    cfg.base2,
    !!(info.is_jolly || info.impiego === 'jolly'),
    info.data_nascita,
  );
}
// diritto di un anno intero (per i testi: «almeno 11 all anno»)
function _pianoDomDirittoAnnoPieno(nome, anno) {
  const dir = parseInt(_pianoRegolaVal('domeniche_libere_anno')) || 12;
  const a = anno || parseInt(String(_pianoMeseSel || _pianoOggiStr()).substring(0, 4));
  return PianoRegole.quotaDomeniche(dir, 12, PianoRegole.fattoreVacanzeDomeniche(_pianoDomGiorniVacanza(nome, a)));
}
// la nota grigia dei mesi non conteggiati (o '' se si contano tutti)
function _pianoDomNotaSospesi(nome, contr) {
  const s = (contr && contr.sospesi) || [];
  if (!s.length) return '';
  const anno = contr.anno;
  const v = _pianoDomSospesaMese(nome, anno + '-' + s[s.length - 1]) || {};
  const MS = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
  return (
    (v.nota || PianoRegole.domenicheSospeseNota('')) +
    (s.length < 12 ? ', ' + s.map((x) => MS[parseInt(x) - 1]).join(' ') : '')
  );
}
// Mappa malattie del Diario per mese, ricalcolata quando cambia il Diario
// (lunghezza/oggetto di datiCache) o dopo 10 secondi.
const _pianoMalDiarioCache = {};
function _pianoSabatoMalatoDiario(nome, dstr) {
  if (typeof _pianoMalattieMese !== 'function') return false;
  const ym = String(dstr).substring(0, 7);
  const dc = typeof datiCache !== 'undefined' ? datiCache : null;
  const c = _pianoMalDiarioCache[ym];
  if (!c || c.rif !== dc || c.n !== (dc ? dc.length : 0) || Date.now() - c.t > 10000) {
    _pianoMalDiarioCache[ym] = { rif: dc, n: dc ? dc.length : 0, t: Date.now(), mappa: _pianoMalattieMese(ym) };
  }
  return !!_pianoMalDiarioCache[ym].mappa[nome + '|' + dstr];
}
function _pianoGiornoPrima(dstr, n) {
  const d = new Date(dstr + 'T12:00:00');
  d.setDate(d.getDate() - (n || 1));
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
// Domeniche libere valide dell anno (tutte le domeniche gia pianificate) di una persona.
async function _pianoDomenicheValideAnno(nome, anno) {
  const righe =
    (await secGet(
      'piano?collaboratore=eq.' +
        encodeURIComponent(nome) +
        '&data=gte.' +
        (anno - 1) +
        '-12-31&data=lte.' +
        anno +
        // solo il settore del Piano aperto (controllo 17/12/2026): chi lavora anche in un altro
        // settore ha le celle di quello in mezzo, come la tabella Domeniche che legge questo
        '-12-31&reparto_dip=eq.' +
        encodeURIComponent(_pianoReparto()) +
        '&select=data,codice,ora_inizio,ora_fine&limit=500',
    )) || [];
  const per = {};
  righe.forEach((r) => (per[String(r.data).substring(0, 10)] = r));
  let n = 0;
  let daPianificare = 0; // domeniche dell anno ancora senza cella: possono diventare libere
  const info = _pianoCollabInfo(nome) || {};
  const ini = info.data_assunzione ? String(info.data_assunzione).substring(0, 10) : '';
  const fin = info.data_fine_rapporto ? String(info.data_fine_rapporto).substring(0, 10) : '';
  const mesi = new Set();
  righe.forEach((r) => String(r.data).startsWith(anno + '-') && mesi.add(String(r.data).substring(5, 7)));
  for (let d = new Date(anno, 0, 1, 12); d.getFullYear() === anno; d.setDate(d.getDate() + 1)) {
    if (d.getDay() !== 0) continue;
    const ds = anno + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    if (_pianoDomSospesaMese(nome, ds.substring(0, 7))) continue; // non conteggiate (preferenze)
    if (!per[ds]) {
      // fuori dal rapporto non si puo dare
      if ((!ini || ds >= ini) && (!fin || ds <= fin)) daPianificare++;
      continue;
    }
    const sab = _pianoGiornoPrima(ds);
    const rs = per[sab];
    if (_pianoDomenicaValida(per[ds].codice, rs && rs.codice, sab, rs, undefined, nome)) n++;
  }
  // diritto della persona (a mesi di contratto, _pianoDomContratto): contano i mesi con il piano
  // e quelli da oggi in poi
  const oggi = _pianoOggiStr();
  const daMese = oggi.substring(0, 4) === String(anno) ? oggi.substring(5, 7) : oggi < anno + '' ? '00' : '13';
  const contr = _pianoDomContratto(nome, anno, [...mesi], daMese);
  const minimo = _pianoDomDirittoDi(contr);
  return {
    valide: n,
    daPianificare: daPianificare,
    minimo: minimo,
    inizioMancante: contr.inizioMancante,
    conCella: (ds) => !!per[ds],
  };
}
// Un cambio toglie una domenica libera valida? Guarda la domenica della cella (se la
// cella e domenica) o quella dopo (se la cella e sabato). righe = celle della persona
// attorno al giorno, PRIMA del cambio. Ritorna la data della domenica persa o null.
function _pianoDomenicaPersa(dstr, codiceNuovo, righe, nomeP) {
  const dow = new Date(dstr + 'T12:00:00').getDay();
  if (dow !== 0 && dow !== 6) return null;
  const per = {};
  (righe || []).forEach((r) => (per[String(r.data).substring(0, 10)] = r));
  const dom = dow === 0 ? dstr : _pianoGiornoPrima(dstr, -1);
  const sab = _pianoGiornoPrima(dom);
  const rd = per[dom];
  const rs = per[sab];
  const nome = nomeP || ((righe || []).find((r) => r && r.collaboratore) || {}).collaboratore;
  // domeniche non conteggiate per le preferenze: non si perde nulla (_pianoDomSospesaMese)
  if (_pianoDomSospesaMese(nome, dom.substring(0, 7))) return null;
  if (!_pianoDomenicaValida(rd && rd.codice, rs && rs.codice, sab, rs, undefined, nome)) return null;
  const nuovoDom = dow === 0 ? codiceNuovo : rd && rd.codice;
  const nuovoSab = dow === 6 ? { codice: codiceNuovo } : rs;
  // la riga nuova del sabato non ha ancora l orario scritto: vale quello del turno
  if (_pianoDomenicaValida(nuovoDom, nuovoSab && nuovoSab.codice, sab, dow === 6 ? null : rs, undefined, nome))
    return null;
  // si avvisa per il lavoro (turni, JG, U, corsi) e per un sabato che finisce dopo le 23;
  // una V o una M scritte di domenica non sono una "domenica persa" da segnalare
  if (!_pianoIsLavoro(codiceNuovo) && !(dow === 6 && !_pianoSabatoEntro23(codiceNuovo, sab, null))) return null;
  return dom;
}
// Testo dell avviso: quante domeniche valide resterebbero nell anno.
async function _pianoTestoDomenicaPersa(nome, dom) {
  const anno = parseInt(dom.substring(0, 4));
  const conto = await _pianoDomenicheValideAnno(nome, anno);
  const min = conto.minimo;
  // la domenica che si perde e libera e valida; se e ancora vuota (nessuna cella) il conto
  // dell anno la mette fra quelle da pianificare: qui conta fra le valide (controllo
  // 23/10/2026: «scenderebbero da 0 a 0»)
  const vuota = conto.conCella ? !conto.conCella(dom) : false;
  const ora = conto.valide + (vuota ? 1 : 0);
  const daPian = Math.max(0, conto.daPianificare - (vuota ? 1 : 0));
  const dopo = Math.max(0, ora - 1);
  // sotto il minimo solo se neanche le domeniche ancora da pianificare bastano
  const sotto = dopo + daPian < min;
  return (
    (sotto ? 'ATTENZIONE, NON ARRIVA PIU AL MINIMO: ' : '') +
    nome +
    ' perde la domenica libera del ' +
    dom.split('-').reverse().join('.') +
    ' (una di quelle che contano): le domeniche libere valide del ' +
    anno +
    ' scenderebbero da ' +
    ora +
    ' a ' +
    dopo +
    ' (minimo ' +
    min +
    (conto.inizioMancante
      ? ' calcolato sui mesi con il piano: manca la data di inizio nella scheda'
      : ' secondo i mesi di contratto') +
    (daPian ? ', ancora ' + daPian + (daPian === 1 ? ' domenica' : ' domeniche') + ' da pianificare' : '') +
    ')'
  );
}
// Stesso controllo per piu mosse insieme (cerca cambio, copertura malattia):
// mosse = [{nome, data, codice}]. Ritorna i testi degli avvisi.
async function _pianoAvvisiDomenichePerse(mosse) {
  const out = [];
  for (const m of mosse || []) {
    const dow = new Date(m.data + 'T12:00:00').getDay();
    if ((dow !== 0 && dow !== 6) || !m.codice) continue;
    const righe =
      (await secGet(
        'piano?collaboratore=eq.' +
          encodeURIComponent(m.nome) +
          '&data=gte.' +
          _pianoGiornoPrima(m.data, 2) +
          '&data=lte.' +
          _pianoGiornoPrima(m.data, -2) +
          '&limit=20',
      )) || [];
    const dom = _pianoDomenicaPersa(m.data, m.codice, righe, m.nome);
    if (dom) out.push(await _pianoTestoDomenicaPersa(m.nome, dom));
  }
  return out;
}
// CONTROLLO DELLE REGOLE (Valida regole) diviso in due parti riutilizzabili,
// cosi la ricerca della bozza e le proposte di cambio usano le STESSE regole:
//  - _pianoViolazioniPersona: tutto quello che riguarda una persona sola
//    (riposi, consecutivi, ore della settimana e del mese, domeniche, chi fa
//    cosa, non disponibilita);
//  - _pianoViolazioniGruppi: le regole fra persone (accompagnamento, limiti e
//    minimi per gruppo).
// Ogni voce: { nome, giorno, msg, celle: [date segnate nel calendario] }.
// DOMENICHE LIBERE NELL ANNO (decisione del titolare 08/10/2026): il diritto e annuale
// (domeniche_libere_anno, 12). In un mese con bisogno si puo lavorare tutte le domeniche,
// purche nell anno si resti in linea; chi resta indietro va recuperato nei mesi dopo.
// Qui, per settore e mese, le domeniche libere valide gia avute nei mesi PRIMA (stesso
// conto della scheda Domeniche: vacanza e malattia non contano, sabato entro le 23) e le
// domeniche di ogni mese, per sapere quante ne servono fino al mese aperto.
const _pianoDomAnnoCache = {}; // 'anno|rep|ym' -> { quando, perNome: {nome: {libere, mesi: [MM]}}, domMese, domAnno }
async function _pianoCaricaDomAnno(ym, rep) {
  rep = rep || _pianoReparto();
  const chiave = ym.substring(0, 4) + '|' + rep + '|' + ym;
  const c = _pianoDomAnnoCache[chiave];
  if (c && Date.now() - c.quando < 5 * 60000) return c;
  const anno = parseInt(ym.substring(0, 4));
  const domMese = {};
  let domAnno = 0;
  for (let d = new Date(anno, 0, 1, 12); d.getFullYear() === anno; d.setDate(d.getDate() + 1)) {
    if (d.getDay() !== 0) continue;
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    domMese[mm] = (domMese[mm] || 0) + 1;
    domAnno++;
  }
  const perNome = {};
  if (ym.substring(5, 7) !== '01') {
    // anche i giorni lavorati in un ALTRO settore (31/12/2026): sembravano domeniche libere
    const base =
      'piano?data=gte.' +
      anno +
      '-01-01&data=lt.' +
      ym +
      '-01&limit=40000&select=collaboratore,data,codice,ora_inizio,ora_fine,fasce,reparto_dip&reparto_dip=';
    const suoi = collaboratoriCache.filter((x) => _pianoAppartieneAlReparto(x, rep)).map((x) => x.nome);
    const [qui, altrove] = await Promise.all([
      secGet(base + 'eq.' + encodeURIComponent(rep)),
      suoi.length
        ? secGet(
            base +
              'neq.' +
              encodeURIComponent(rep) +
              '&collaboratore=in.(' +
              suoi.map((n) => encodeURIComponent(n)).join(',') +
              ')',
          )
        : [],
    ]);
    // due celle lo stesso giorno: vale quella con il turno (per ultima)
    const righe = (qui || [])
      .concat(altrove || [])
      .sort((x, y) => (_pianoTurnoInfo(x.codice) ? 1 : 0) - (_pianoTurnoInfo(y.codice) ? 1 : 0));
    const cod = {};
    const riga = {};
    righe.forEach((r) => {
      const k = r.collaboratore + '|' + String(r.data).substring(0, 10);
      cod[k] = r.codice;
      riga[k] = r;
      const p = (perNome[r.collaboratore] = perNome[r.collaboratore] || { libere: 0, mesi: new Set() });
      p.mesi.add(String(r.data).substring(5, 7));
    });
    Object.keys(perNome).forEach((nome) => {
      perNome[nome].mesi.forEach((mm) => {
        if (_pianoDomSospesaMese(nome, anno + '-' + mm)) return; // domeniche non conteggiate (preferenze)
        for (
          let d = new Date(anno, parseInt(mm) - 1, 1, 12);
          d.getMonth() === parseInt(mm) - 1;
          d.setDate(d.getDate() + 1)
        ) {
          if (d.getDay() !== 0) continue;
          const dstr = dataLocaleISO(d);
          const c0 = cod[nome + '|' + dstr];
          if (c0 && _pianoTurnoInfo(c0)) continue;
          if (_pianoDomenicaEsclusa(c0)) continue;
          const sab = _pianoGiornoPrima(dstr);
          if (!_pianoDomenicaValida(c0, cod[nome + '|' + sab], sab, riga[nome + '|' + sab], undefined, nome)) continue;
          perNome[nome].libere++;
        }
      });
      perNome[nome].mesi = [...perNome[nome].mesi];
    });
  }
  const out = { quando: Date.now(), perNome: perNome, domMese: domMese, domAnno: domAnno };
  _pianoDomAnnoCache[chiave] = out;
  return out;
}
function _pianoDomAnnoDi(ym, rep) {
  return _pianoDomAnnoCache[ym.substring(0, 4) + '|' + (rep || _pianoReparto()) + '|' + ym] || null;
}
// DIRITTO ALLE DOMENICHE DI UNA PERSONA nell anno (decisione del titolare 21/10/2026): a mesi di
// contratto, 1 domenica al mese (PianoRegole.domenicheContratto: un mese conta se il rapporto ne
// copre almeno meta). Senza data di inizio (data_assunzione) resta il conto di prima (mesi con
// un piano, in proporzione alle domeniche) con l avviso "data di inizio mancante"; la fine del
// rapporto (data_fine_rapporto) vale in tutti e due i casi.
// I mesi PASSATI senza nessun piano della persona restano fuori anche con la data (come prima:
// "nei mesi senza piano non si conta nulla", es. un lungo congedo): conta(mm) dice se il mese
// mm e da contare (ha un piano, oppure non e ancora passato: mm >= daMese).
//   mesiPiano: mesi 'MM' in cui la persona ha celle; daMese: 'MM' da cui i mesi contano comunque
function _pianoDomContratto(nome, anno, mesiPiano, daMese) {
  const info = (nome && _pianoCollabInfo(nome)) || {};
  const dir = parseInt(_pianoRegolaVal('domeniche_libere_anno')) || 12;
  // i mesi in cui le preferenze non permettono una domenica valida non contano (_pianoDomSospesaMese)
  const sospesi = _pianoDomMesiSospesi(nome, parseInt(anno));
  const gVac = _pianoDomGiorniVacanza(nome, anno);
  const c = Object.assign(
    PianoRegole.domenicheContratto(parseInt(anno), info.data_assunzione, info.data_fine_rapporto, dir, sospesi, gVac),
    { sospesi: sospesi, anno: parseInt(anno), giorniVacanza: gVac },
  );
  if (!mesiPiano) return c;
  // senza data di inizio come con la data: i mesi passati senza piano non contano (chi compare
  // nel piano ad agosto ha le domeniche da agosto, non 12)
  const conPiano = new Set(mesiPiano);
  const mesi = c.mesi.filter((mm) => conPiano.has(mm) || mm >= (daMese || '00'));
  const quota = (k) => PianoRegole.quotaDomeniche(dir, k, c.fattore);
  return Object.assign({}, c, {
    mesi: mesi,
    diritto: quota(mesi.length),
    attese: (mm) => quota(mesi.filter((x) => x <= mm).length),
  });
}
// domeniche libere ATTESE fino alla fine del mese ym e quelle gia avute nei mesi prima. Con la
// data di inizio: mesi di contratto (_pianoDomContratto); senza: in proporzione alle domeniche
// dei mesi in cui la persona ha un piano (meno i mesi dopo la fine del rapporto).
function _pianoDomAttese(nome, ym, dati) {
  if (!dati) return null;
  const p = dati.perNome[nome] || { libere: 0, mesi: [] };
  const mese = ym.substring(5, 7);
  const contr = _pianoDomContratto(nome, ym.substring(0, 4), p.mesi, mese);
  // con o senza data di inizio: mesi di contratto (o con il piano), tolte le vacanze
  const diritto = contr.diritto;
  const fineMese = contr.attese(mese);
  const prec = String(parseInt(mese, 10) - 1).padStart(2, '0');
  const quotaPrima = contr.attese(prec);
  let restanti = 0;
  contr.mesi.forEach((mm) => {
    if (mm > mese) restanti += dati.domMese[mm] || 0;
  });
  // RECUPERO SPALMATO (decisione del titolare 11/10/2026): chi e indietro con le domeniche
  // libere non le recupera tutte nel mese generato (ai Tavoli a novembre 34 persone su 53
  // ne avrebbero dovute avere da 2 a 7 su 5, con 89 posti scoperti), ma in parti uguali nei
  // mesi che restano fino a dicembre: ogni mese la sua quota piu una parte dell arretrato.
  // A dicembre la parte e tutto l arretrato: a fine anno il minimo resta rispettato.
  const arretrato = Math.max(0, quotaPrima - p.libere);
  const mesiRestanti = 12 - parseInt(mese, 10) + 1;
  const attese = arretrato
    ? Math.min(fineMese, p.libere + (fineMese - quotaPrima) + Math.ceil(arretrato / mesiRestanti))
    : fineMese;
  return {
    diritto: diritto,
    prima: p.libere,
    attese: attese,
    arretrato: arretrato,
    fineMese: fineMese,
    restanti: restanti,
    mesiContratto: contr.mesi.length,
    settimaneVacanza: contr.fattore < 1 ? Math.round((contr.giorniVacanza || 0) / 7) : 0,
    inizioMancante: contr.inizioMancante,
    sospesi: contr.sospesi || [],
  };
}
function _pianoCtxViolazioni(ym) {
  return {
    ym: ym,
    nGiorni: _pianoUltimoGiorno(ym),
    maxCons: _pianoLimitiLegge().maxCons,
    minRiposo: _pianoLimitiLegge().minRiposo,
    no4w1c1w: _pianoRegolaVal('no_4w1c1w') === 'TRUE',
    diurnoPreV: _pianoRegolaVal('diurno_prima_vacanza') === 'TRUE',
    maxSett: _pianoOreSettimanaMax(),
    ndV: _pianoNdMese(ym),
    domeniche: _pianoRegolaVal('domeniche_libere_anno') != null,
    domAnno: _pianoDomAnnoDi(ym), // domeniche libere dei mesi prima (se caricate)
    domSabato: _pianoDomSabatoParam(), // sabato oltre le 23 per chi e indietro (Regole)
  };
}
// righeMese: celle della persona nel mese; righeSett: le stesse piu i giorni delle
// settimane a cavallo (mese prima e dopo)
function _pianoViolazioniPersona(nome, righeMese, righeSett, ctx) {
  const ym = ctx.ym;
  const nGiorni = ctx.nGiorni;
  const out = [];
  const dstrDi = (g) => ym + '-' + String(g).padStart(2, '0');
  const aggiungi = (giorno, msg) => out.push({ nome: nome, giorno: giorno, msg: msg, celle: [dstrDi(giorno)] });
  const giorni = {};
  const righeG = {}; // g -> riga (orari veri per il riposo)
  righeMese.forEach((r) => {
    giorni[parseInt(r.data.split('-')[2])] = r.codice;
    righeG[parseInt(r.data.split('-')[2])] = r;
  });
  // FINE DEL MESE PRIMA (dalle settimane a cavallo): giorno 0 = ultimo giorno del mese
  // prima, -1 il penultimo... Contano per i giorni di fila, il riposo fra l ultimo
  // turno del mese prima e il primo di questo e il riposo singolo 4+1+1. Prima questi
  // controlli si fermavano al giorno 1: un turno di notte il 31 seguito da un turno
  // alle 6 dell 1 non risultava. Le violazioni si segnano sempre nei giorni del mese.
  const inizioMese = new Date(ym + '-01T12:00:00');
  (righeSett || []).forEach((r) => {
    const d = String(r.data).substring(0, 10);
    if (d >= ym + '-01') return;
    const diff = Math.round((inizioMese - new Date(d + 'T12:00:00')) / 86400000);
    if (diff >= 1 && diff <= 14) {
      giorni[1 - diff] = r.codice;
      righeG[1 - diff] = r;
    }
  });
  // INIZIO DEL MESE DOPO (gia pianificato): i giorni nGiorni+1... continuano le serie
  // di giorni di fila e il riposo dell ultimo giorno del mese
  const fineMese = new Date(dstrDi(nGiorni) + 'T12:00:00');
  (righeSett || []).forEach((r) => {
    const d = String(r.data).substring(0, 10);
    if (d <= dstrDi(nGiorni)) return;
    const diff = Math.round((new Date(d + 'T12:00:00') - fineMese) / 86400000);
    if (diff >= 1 && diff <= 14) {
      giorni[nGiorni + diff] = r.codice;
      righeG[nGiorni + diff] = r;
    }
  });
  const rigaDi = (g) => righeG[g] || { codice: giorni[g] || '', data: dstrDi(g) };
  // GIORNI GARANTITI (Fase 2 Tavoli, 19/11/2026, giorni_garantiti della scheda): in quei giorni la
  // persona lavora, se disponibile (vacanza, malattia, ND, CGF: niente segnalazione)
  {
    const infoG = typeof _pianoCollabInfo === 'function' ? _pianoCollabInfo(nome) : null;
    const vg = String((infoG && infoG.giorni_garantiti) || '').trim();
    if (vg) {
      const NOMI_GG = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
      const setG = new Set(
        vg
          .split(',')
          .map((x) => parseInt(x))
          .map((x) => (x === 7 ? 0 : x)),
      );
      for (let g = 1; g <= nGiorni; g++) {
        const d = dstrDi(g);
        const dow = new Date(d + 'T12:00:00').getDay();
        if (!setG.has(dow)) continue;
        if (typeof _pianoOperativoIl === 'function' && !_pianoOperativoIl(infoG, d)) continue;
        const c = String(giorni[g] || '').toUpperCase();
        if (_pianoIsLavoro(c) || PIANO_CODICI_ASSENZA_WE.includes(c) || c === 'CGF') continue;
        aggiungi(g, 'giorno garantito senza turno (' + NOMI_GG[dow] + ')');
      }
    }
  }
  // riposo settimanale attorno alla domenica (35 / 47 ore)
  _pianoRiposiSettimanali(righeSett).forEach((v) => {
    const g = v.domenica;
    if (!g.startsWith(ym)) return;
    out.push({ nome: v.nome, giorno: parseInt(g.substring(8, 10)), msg: _pianoTestoRiposo(v), celle: [g] });
  });
  // ore lavorate nella settimana lunedi-domenica oltre il massimo (45.1)
  const maxSett = ctx.maxSett;
  _pianoSettimaneOltre(righeSett, maxSett).forEach((s) => {
    const nelMese = s.giorni.filter((d) => d.startsWith(ym)).sort();
    if (!nelMese.length) return;
    const msg =
      _pianoTestoOreSettimana(s) +
      ' lavorate nella settimana ' +
      _pianoGgMm(s.lunedi) +
      '-' +
      _pianoGgMm(s.domenica) +
      ' (max ' +
      maxSett +
      (_pianoSettimanaConNotturno() ? ' compreso il 10%' : ' da orologio') +
      ')';
    out.push({ nome: s.nome, giorno: parseInt(nelMese[0].substring(8, 10)), msg: msg, celle: nelMese });
  });
  // giorni di lavoro nella settimana oltre la preferenza "giorni a settimana" (una
  // voce per settimana, anche a cavallo del mese: i giorni fuori dal mese contano).
  // La preferenza e quella valida nella settimana (scelte nel tempo: js/piano-scelte.js)
  {
    const dow1 = (new Date(dstrDi(1) + 'T12:00:00').getDay() + 6) % 7; // lunedi = 0
    for (let lun = 1 - dow1; lun <= nGiorni; lun += 7) {
      const limGS = _pianoMaxGiorniSettTutti(nome, dstrDi(Math.min(nGiorni, Math.max(1, lun))));
      const maxGS = limGS.max;
      const lav = [];
      for (let k = lun; k < lun + 7; k++) if (_pianoIsLavoro(giorni[k] || '')) lav.push(k);
      if (!maxGS || lav.length <= maxGS) continue;
      const nelMese = lav.filter((k) => k >= 1 && k <= nGiorni);
      if (!nelMese.length) continue;
      out.push({
        nome: nome,
        giorno: nelMese[0],
        msg:
          lav.length +
          ' giorni di lavoro nella settimana ' +
          _pianoGgMm(_pianoLunediDi(dstrDi(nelMese[0]))) +
          (limGS.preferenza
            ? ' (preferenza: massimo ' + maxGS + ' a settimana)'
            : ' (massimo ' + maxGS + ', ' + _PIANO_TESTO_DUE_RIPOSI + ')'),
        celle: nelMese.map(dstrDi),
      });
    }
  }
  if (righeMese.length) {
    const maxCons = ctx.maxCons;
    const minRiposo = ctx.minRiposo;
    let consec = 0;
    let segnalata = false;
    const nottePrimaVacanza = (g) => {
      if (!ctx.diurnoPreV || String(giorni[g - 1] || '') === 'V') return;
      let k = g - 1;
      while (k >= g - 8 && _pianoRiposoPrimaV(giorni[k])) k--;
      if (k < 1 || k > nGiorni || !_pianoIsLavoro(giorni[k] || '')) return;
      const tp = _pianoTurnoInfo(giorni[k]);
      if (tp && tp.tipo === 'NOTTURNO')
        aggiungi(k, 'turno notturno il giorno prima delle vacanze (deve essere diurno)');
    };
    // vacanza che comincia nei primi giorni del mese dopo: l ultimo turno e in questo mese
    for (let g = nGiorni + 1; g <= nGiorni + 8; g++) if (String(giorni[g] || '') === 'V') nottePrimaVacanza(g);
    // giorni di fila gia lavorati alla fine del mese prima
    for (let k = 0; k >= -13 && _pianoIsLavoro(giorni[k] || ''); k--) consec++;
    // da g = 0: il riposo fra l ultimo giorno del mese prima e il primo di questo
    for (let g = 0; g <= nGiorni; g++) {
      const cod = giorni[g] || '';
      const lavoro = _pianoIsLavoro(cod);
      // 1) massimo giorni lavorativi consecutivi: una volta per serie, nel primo giorno
      //    oltre il massimo (anche se la serie arriva gia lunga dal mese prima), con la
      //    lunghezza vera della serie (contando anche il mese dopo gia pianificato)
      if (g === 0) {
        // giorno del mese prima: gia contato sopra
      } else if (lavoro) {
        consec++;
        if (maxCons && consec > maxCons && !segnalata) {
          let tot = consec;
          for (let k = g + 1; k <= nGiorni + 14 && _pianoIsLavoro(giorni[k] || ''); k++) tot++;
          aggiungi(g, tot + ' giorni lavorativi consecutivi (max ' + maxCons + ')');
          segnalata = true;
        }
        // SERIE CHE CONTINUA NEL MESE DOPO gia scritto (controllo del 23/10/2026: ai Tavoli
        // Migliora faceva 26.11-02.12, 7 giorni, con dicembre protetto, e nessuno lo vedeva):
        // l ultimo giorno del mese conta anche i giorni di lavoro dopo
        if (maxCons && g === nGiorni && !segnalata) {
          let tot = consec;
          for (let k = g + 1; k <= nGiorni + 14 && _pianoIsLavoro(giorni[k] || ''); k++) tot++;
          if (tot > maxCons) {
            aggiungi(g, tot + ' giorni lavorativi consecutivi con il mese dopo (max ' + maxCons + ')');
            segnalata = true;
          }
        }
      } else {
        consec = 0;
        segnalata = false;
      }
      // 2) riposo minimo fra due giorni di lavoro, con gli orari veri delle celle
      if (minRiposo && lavoro && _pianoIsLavoro(giorni[g + 1] || '')) {
        const riposo = _pianoRiposoOreTra(rigaDi(g), rigaDi(g + 1));
        if (riposo != null && riposo < minRiposo - 0.001)
          aggiungi(
            Math.min(g + 1, nGiorni),
            'solo ' + riposo.toFixed(1) + 'h di riposo dopo ' + cod + ' (min ' + minRiposo + 'h)',
          );
      }
      // 3) vietato 4 lavoro + 1 riposo + 1 lavoro (una cella vuota e un riposo)
      if (ctx.no4w1c1w && !lavoro && g >= 1) {
        let prima = 0;
        for (let k = g - 1; k >= -13 && _pianoIsLavoro(giorni[k] || ''); k--) prima++;
        if (prima >= 4 && _pianoIsLavoro(giorni[g + 1] || ''))
          aggiungi(g, 'riposo singolo dopo ' + prima + ' giorni di lavoro (vietato 4+1+1)');
      }
      // 4) turno diurno l ultimo giorno di lavoro prima delle vacanze (regola
      // diurno_prima_vacanza; "prima delle vacanze si finisce col presto"). Prima si guardava
      // solo il giorno subito prima della V: con le C prima delle vacanze (c_prima_dopo_vacanza)
      // quel giorno e una C e la regola non scattava mai. Ora si salta il blocco di C e si guarda
      // il giorno prima (16/10/2026). Il giorno nel mese prima resta del mese prima.
      if (cod === 'V') nottePrimaVacanza(g);
      // 5) regole "chi fa cosa" del settore (regole di gruppo turni_solo_funzioni
      //    e funzione_turni_giorni: create e modificate dalla scheda Regole di gruppo)
      if (lavoro && g >= 1) {
        const t = _pianoTurnoInfo(cod);
        const dow = new Date(ym + '-' + String(g).padStart(2, '0') + 'T12:00:00').getDay();
        const vfz = t
          ? _pianoViolazioneFunzioneTurno(nome, t, dow, false, ym + '-' + String(g).padStart(2, '0'))
          : null;
        if (vfz) aggiungi(g, vfz);
      }
    }
  }
  // TOLLERANZA ORE (regole personalizzabili: tolleranza_ore ±, tolleranza_ore_sopra/
  // sotto per fissi e jolly con %, jolly_ore_min/max)
  {
    const info = _pianoCollabInfo(nome) || {};
    const pct = parseFloat(info.percentuale) || 1;
    let ore = 0;
    let conOre = false;
    righeMese.forEach((r) => {
      const o = _pianoOreDiRiga(r, pct);
      if (o) {
        ore += o;
        conOre = true;
      }
    });
    if (conOre) {
      const lim = _pianoLimitiOre(nome, nGiorni);
      if (lim.min != null || lim.max != null) {
        const oreT = Math.round(ore * 10) / 10;
        const arr = (x) => Math.round(x * 10) / 10;
        const coda = 'h (regole tolleranza' + (lim.obiettivo == null ? ' jolly' : '') + ')';
        if (lim.max != null && oreT > lim.max)
          out.push({
            nome: nome,
            giorno: 0,
            msg: 'ore mese ' + oreT + 'h SOPRA il massimo ' + arr(lim.max) + coda,
            celle: [],
          });
        else if (lim.min != null && oreT < lim.min)
          out.push({
            nome: nome,
            giorno: 0,
            msg: 'ore mese ' + oreT + 'h SOTTO il minimo ' + arr(lim.min) + coda,
            celle: [],
          });
      }
    }
  }
  // NON DISPONIBILITA': un turno assegnato in un giorno dichiarato ND
  // (anche JG, U, corsi: e lavoro come un turno, decisione del 05.10)
  righeMese.forEach((r) => {
    if (!_pianoIsLavoro(r.codice) || r.codice === 'ND') return;
    if (ctx.ndV[r.collaboratore + '|' + r.data])
      aggiungi(parseInt(r.data.split('-')[2]), r.codice + ' su un giorno di NON disponibilità (dal Diario)');
  });
  // TURNO ATTORNO ALLE C DELLE VACANZE (decisione del titolare 08/10/2026, tassativa): il
  // giorno prima delle C di partenza deve avere un turno. DOPO le C del rientro solo se la
  // regola wd_dopo_vacanza chiede giorni di lavoro (predefinito 0 dal 21/10/2026: "WD dopo le
  // vacanze: NO", il vincolo resta solo prima)
  const wdDopo = _pianoWdDopoVacanza() > 0;
  if (typeof _pianoCongediAttornoVacanze !== 'function' || _pianoCongediAttornoVacanze()) {
    const codG = (g) => String((rigaDi(g) || {}).codice || '').toUpperCase();
    const protG = (g) => !!(rigaDi(g) || {}).protetto;
    const controlla = (g, passo, msg) => {
      let k = g + passo;
      let nC = 0;
      while (codG(k) === 'C' && protG(k) && nC < 7) {
        k += passo;
        nC++;
      }
      if (nC && k >= 1 && k <= nGiorni && (codG(k) === '' || codG(k) === 'C')) aggiungi(k, msg);
    };
    for (let g = 1 - 7; g <= nGiorni + 7; g++) {
      if (codG(g) !== 'V') continue;
      if (codG(g - 1) !== 'V') controlla(g, -1, 'prima delle C delle vacanze serve un turno');
      if (wdDopo && codG(g + 1) !== 'V') controlla(g, 1, 'dopo le C del rientro dalle vacanze serve un turno');
    }
  }
  // WD rimasti: giorno di lavoro obbligatorio attorno alle vacanze senza un turno
  righeMese.forEach((r) => {
    if (String(r.codice).toUpperCase() === 'WD')
      aggiungi(parseInt(r.data.split('-')[2]), 'WD senza turno: giorno di lavoro obbligatorio (vacanze) da assegnare');
  });
  // DOMENICHE LIBERE (OLL2 art. 24: minimo 12 all'anno, 11 tolte le vacanze (SECO, OLL 2 art. 12) · regola aziendale:
  // la domenica conta solo se il sabato si finisce entro le 23)
  if (ctx.domeniche && righeMese.length) {
    const info = _pianoCollabInfo(nome);
    // domeniche non conteggiate per le preferenze (_pianoDomSospesaMese): niente violazione ne
    // avviso del sabato; la nota grigia la mostra il riquadro di Controlla le regole
    if (info && !_pianoEsenteRiposi(info) && !_pianoDomSospesaMese(nome, ym)) {
      // stato di ogni domenica (stesso giudizio della bozza: _pianoStatoDomenica) e verdetto
      // sul mese con la regola unica PianoRegole.domenicheLibereMese
      const stati = [];
      const domInfo = []; // per ogni domenica: { g, isoSab, codSab, rSab }
      let ultimaDom = 0;
      for (let g = 1; g <= nGiorni; g++) {
        const dow = new Date(ym + '-' + String(g).padStart(2, '0') + 'T12:00:00').getDay();
        if (dow !== 0) continue;
        ultimaDom = g;
        const cod = giorni[g];
        // il sabato prima (per la prima domenica del mese: dal mese precedente)
        const dSab = new Date(ym + '-' + String(g).padStart(2, '0') + 'T12:00:00');
        dSab.setDate(dSab.getDate() - 1);
        const isoSab = dSab.toISOString().substring(0, 10);
        const rSab = righeSett.find((r) => r.collaboratore === nome && String(r.data).startsWith(isoSab));
        const codSab = rSab ? rSab.codice : g > 1 ? giorni[g - 1] : null;
        stati.push(_pianoStatoDomenica(cod, codSab, isoSab, rSab, nome));
        domInfo.push({ g: g, isoSab: isoSab, codSab: codSab, rSab: rSab });
      }
      const conto = ctx.domAnno ? _pianoDomAttese(nome, ym, ctx.domAnno) : null;
      // SABATO OLTRE LE 23 PER CHI E INDIETRO (decisione del titolare 15/10/2026): un avviso per
      // ogni domenica persa (da controllare, non legge); la legge resta se quello che manca nel
      // mese non viene solo da questi sabati o se a fine anno non ci si arriva piu
      const ver = PianoRegole.domenicheVerdetto(stati, conto, ctx.domSabato || _pianoDomSabatoParam());
      const avvisate = new Set(ver.avvisi);
      const su = stati.filter((x) => x !== 'esclusa').length;
      ver.avvisi.forEach((i) => {
        const di = domInfo[i];
        const gSab = di.isoSab.startsWith(ym) ? di.g - 1 : di.g;
        aggiungi(
          gSab,
          _pianoTestoSabatoTardi(
            di.isoSab,
            dstrDi(di.g),
            _pianoOraFineSabato(di.codSab, di.isoSab, di.rSab),
            ver.libere,
            su,
            conto ? conto.arretrato : 0,
          ),
        );
      });
      // domeniche che non contano (sabato oltre le 23, codice che non e riposo) senza avviso
      const nonValide = domInfo
        .filter((di, i) => (stati[i] === 'non_valida' || stati[i] === 'sabato_tardi') && !avvisate.has(i))
        .map((di) => di.g);
      if (conto) {
        // CONTO ANNUALE: si segnala solo chi e indietro rispetto alle domeniche attese fino
        // a questo mese (con il bisogno si lavora, poi si recupera nei mesi dopo)
        const tot = conto.prima + ver.libere;
        if (ultimaDom && ver.legge) {
          nonValide.forEach((g) =>
            aggiungi(g, 'domenica non conteggiabile come libera: il sabato finisce oltre le 23'),
          );
          aggiungi(
            ultimaDom,
            'domenica libera: ' +
              tot +
              ' nell anno su ' +
              conto.attese +
              ' attese fino a questo mese (minimo ' +
              conto.diritto +
              ' all anno' +
              (conto.inizioMancante
                ? ', data di inizio mancante: ' + conto.mesiContratto + ' mesi con il piano'
                : ', ' + conto.mesiContratto + ' mesi di contratto') +
              (conto.settimaneVacanza ? ', tolte ' + conto.settimaneVacanza + ' settimane di vacanza' : '') +
              (conto.arretrato ? ', arretrato ' + conto.arretrato + ' da recuperare entro dicembre' : '') +
              '): da recuperare',
          );
        }
      } else {
        nonValide.forEach((g) => aggiungi(g, 'domenica non conteggiabile come libera: il sabato finisce oltre le 23'));
        if (ultimaDom && ver.legge)
          aggiungi(
            ultimaDom,
            'nessuna domenica libera valida nel mese (minimo ' +
              _pianoDomDirittoAnnoPieno(nome, ym.substring(0, 4)) +
              " all'anno)",
          );
      }
    }
  }
  return out;
}
// ===== BLOCCHI COMPATTI (qualita del piano, v453) =====
// Segnalazione del titolare (bozza di novembre 2026 Slots): "turni con i buchi", 3-1-1, 2-1-2,
// 1-1-3, giorni di lavoro isolati fra due liberi. Misura sui piani fatti a mano (Slots
// gennaio-ottobre 2026, buchi per persona al mese): SUP 0,56, HOST 0,96, BO 1,4, jolly 1,9.
// La bozza da sola: HOST 0,9, jolly 4,4 (giorni isolati per tappare i posti); dopo Migliora
// HOST 4,2 e jolly 5,1: le sue mosse senza costo spostavano giorni a caso. Una regola sola
// (PianoRegole.blocchiSpezzati) per la bozza (passata qui sotto in generaBozzaPiano), Migliora
// (rifinitura finale) e Controlla le regole; non e legge e non vale mai un posto coperto.
// valore di una regola con il predefinito del catalogo quando la riga non c e
function _pianoRegolaOPred(nome) {
  const v = _pianoRegolaVal(nome);
  return v != null ? v : typeof _pianoRegolaPredefinita === 'function' ? _pianoRegolaPredefinita(nome) : null;
}
// parametri del settore aperto: { attivo, minimo, riposoSingolo, maxCons, peso }
function _pianoBlocchiParam() {
  const si = (x) => String(x == null ? '' : x).toUpperCase() === 'TRUE';
  const attivo = si(_pianoRegolaOPred('blocchi_compatti'));
  const minimo = parseInt(_pianoRegolaOPred('blocco_lavoro_minimo'));
  const peso = parseFloat(_pianoRegolaOPred('blocchi_compatti_peso'));
  // MODELLO 4+2 / 5+2 (decisione del titolare 15/10/2026): blocco preferito (pattern_lavoro),
  // massimo accettato (mai oltre i giorni di fila di legge), riposo preferito (giorni insieme)
  const maxCons = _pianoLimitiLegge().maxCons;
  const preferito = parseInt(_pianoRegolaOPred('pattern_lavoro'));
  const massimo = parseInt(_pianoRegolaOPred('blocco_lavoro_massimo'));
  const riposoMin = parseInt(_pianoRegolaOPred('riposo_preferito'));
  const massimoEff = isFinite(massimo) && massimo > 0 ? massimo : 5;
  return {
    attivo: attivo,
    minimo: isFinite(minimo) ? minimo : 3,
    riposoSingolo: si(_pianoRegolaOPred('penalita_riposo_isolato')),
    maxCons: maxCons,
    preferito: isFinite(preferito) && preferito > 0 ? preferito : 4,
    massimo: maxCons ? Math.min(massimoEff, maxCons) : massimoEff,
    riposoMin: isFinite(riposoMin) && riposoMin >= 0 ? riposoMin : 2,
    peso: attivo && isFinite(peso) && peso >= 0 ? peso : attivo ? 60 : 0,
  };
}
// parametri per PianoRegole.blocchiSpezzati (un solo calcolo per bozza, Migliora e Controlla)
// da, a: indici del primo e dell ultimo giorno del mese; conPreferito: anche i blocchi accettati
// ma diversi da quello preferito (costo leggero, non sono buchi)
function _pianoBlocchiPar(par, da, a, conPreferito) {
  return {
    minimo: par.minimo,
    riposoSingolo: par.riposoSingolo,
    maxCons: par.maxCons,
    preferito: par.preferito,
    massimo: par.massimo,
    riposoMin: par.riposoMin,
    conPreferito: !!conPreferito,
    da: da,
    a: a,
  };
}
// peso di un blocco accettato ma non preferito (5 invece di 4) rispetto a un buco
const PIANO_BLOCCHI_PESO_PREFERITO = 0.25;
// PASSATA DEI BLOCCHI NELLA BOZZA: cessioni vicine al buco (16/10/2026) e giri
const PIANO_BLOCCHI_BOZZA = { cessioni: true, giri: 5 };
// PESO DI UN BUCO (moltiplica il peso dei blocchi compatti, 60): il giorno di lavoro isolato
// (1 giorno fra due liberi, anche dentro un 3-1-1) pesa PIANO_BLOCCHI_PESO_ISOLATO volte un buco
// normale, cioe 150 = mezzo posto scoperto (decisione del titolare 15/10/2026: "mai 3-1-1 o
// alternanze"). Misura v456 -> giro 1: con lo stesso peso per tutti i buchi Migliora toglieva i
// blocchi di 2 giorni creando giorni isolati (novembre Slots: blocchi di 1 giorno 19 -> 30).
const PIANO_BLOCCHI_PESO_ISOLATO = 2.5;
// Il libero solo accanto a un giorno isolato (3-1-1, 1-1-3, alternanze 1-1-1) pesa poco piu
// dell isolato: insieme superano un posto scoperto (2,5 + 2,6 = 5,1 x 60 = 306), cosi Migliora
// non copre un posto creando un 3-1-1. Due giorni soli fra due liberi (sotto il minimo di 3)
// pesano mezzo buco: allungarli conviene, ma non a costo di un giorno isolato.
function _pianoPesoBuco(v) {
  if (v.tipo === 'fuori_preferito') return PIANO_BLOCCHI_PESO_PREFERITO;
  if (v.tipo === 'lavoro_isolato') return v.lungo === 1 ? PIANO_BLOCCHI_PESO_ISOLATO : 0.5;
  if (v.tipo === 'riposo_singolo' && Math.min(v.prima || 9, v.dopo || 9) === 1) return PIANO_BLOCCHI_PESO_ISOLATO + 0.1;
  return 1;
}
// ===== BLOCCHI DI GIORNO E DI NOTTE (regola blocchi_giorno_notte, 02/01/2027) =====
// SPENTA E NON OFFERTA (v510): la voce non e nel catalogo delle regole finche al Valet non smette di
// lasciare piu posti scoperti (ottobre 2026: 13 -> 15)
// Un solo giudizio (PianoRegole.blocchiMisti) per schema, bozza, Migliora e Controlla le regole.
// Costi sulla scala della ricerca (posto scoperto 300, buco 60): un cambio giorno -> notte nel
// blocco costa meno di un buco, notte -> giorno il triplo; due blocchi uguali di fila, poco.
// Misura 02/01/2027 (Slots ott-nov-dic 2026, bozza + Migliora 1 minuto; spenta -> accesa): scoperti
// 1/10/4 -> 1/10/2, blocchi mescolati 40/41/45% -> 13/12/13%. Con 80/160/15 novembre 12 scoperti.
const PIANO_FASCE_PESI = { GN: 40, NG: 120, uguale: 8 };
function _pianoFasceAttive() {
  return String(_pianoRegolaOPred('blocchi_giorno_notte') || '').toUpperCase() === 'TRUE';
}
// fascia di un giorno dal codice: 'G', 'N', 'R', 'X' (WD = lavoro di giorno)
function _pianoFasciaGiorno(cod) {
  const tipo = _pianoTipoGiornoBlocchi(cod);
  if (tipo !== 'L') return tipo;
  const t = _pianoTurnoInfo(cod);
  return t && String(t.tipo || '').toUpperCase() === 'NOTTURNO' ? 'N' : 'G';
}
// la persona puo fare turni di giorno E di notte nel settore (senno non alterna)
function _pianoFasceAlterna(nome) {
  const info = _pianoCollabInfo(nome);
  if (!info || info.turni_solo_a_mano || info.solo_notti || info.solo_diurni) return false;
  const viste = new Set();
  const ctx = _pianoCtxIdoneita({ dow: null });
  for (const t of _pianoTurniReparto()) {
    const f = String(t.tipo || '').toUpperCase() === 'NOTTURNO' ? 'N' : 'G';
    if (!viste.has(f) && PianoRegole.idoneita(info, t, ctx).ok) viste.add(f);
    if (viste.size === 2) return true;
  }
  return false;
}
function _pianoFasceCosto(lista) {
  return lista.reduce((t, v) => t + (v.tipo === 'misto' ? PIANO_FASCE_PESI[v.verso] : PIANO_FASCE_PESI.uguale), 0);
}
// cambi di fascia nei blocchi del mese aperto, per Controlla le regole: [{ nome, giorno, verso, celle }]
function _pianoFasceMese(righe) {
  if (!_pianoFasceAttive()) return [];
  const ym = _pianoMeseSel;
  const nG = _pianoUltimoGiorno(ym);
  const primo = new Date(ym + '-01T12:00:00');
  const idx = (d) => 1 + Math.round((new Date(String(d).substring(0, 10) + 'T12:00:00') - primo) / 86400000);
  const per = {};
  _pianoRigheSettimane()
    .filter((r) => idx(r.data) < 1)
    .concat(righe || _pianoRighe)
    .forEach((r) => ((per[r.collaboratore] = per[r.collaboratore] || {})[idx(r.data)] = r.codice));
  const out = [];
  Object.keys(per).forEach((n) => {
    if (_pianoBlocchiEsente(n)) return;
    const fasce = [];
    for (let k = -13; k <= nG; k++) fasce.push(k in per[n] ? _pianoFasciaGiorno(per[n][k]) : k >= 1 ? 'R' : 'X');
    PianoRegole.blocchiMisti(fasce, { da: 14, a: 13 + nG, alterna: false }).forEach((v) =>
      out.push({ nome: n, giorno: v.i - 13, verso: v.verso, celle: [ym + '-' + String(v.i - 13).padStart(2, '0')] }),
    );
  });
  return out.sort((a, b) => a.nome.localeCompare(b.nome) || a.giorno - b.giorno);
}
function _pianoHtmlFasce(l) {
  if (!l.length) return { chip: '', corpo: '' };
  const testo = (v) =>
    v.verso === 'NG' ? 'dalla notte al giorno nello stesso blocco' : 'dal giorno alla notte nello stesso blocco';
  return {
    chip:
      '<span class="pavv-chip" style="border-color:var(--line)" title="Qualità del piano, non è una regola di legge: posti coperti, riposi e ore vengono prima. Si imposta in Piano › Regole, Blocchi di presti e blocchi di notti">' +
      l.length +
      (l.length === 1 ? ' cambio' : ' cambi') +
      ' giorno/notte nei blocchi</span>',
    corpo:
      '<div class="pavv-gruppo">Qualità del piano: blocchi di presti e di notti (cambi dentro lo stesso blocco, dove non si è potuto evitare)</div><ul class="pavv-lista">' +
      l
        .map(
          (v) =>
            '<li' +
            (typeof _attrCella === 'function' ? _attrCella(v.nome, v.celle[0]) : '') +
            '><b>' +
            escP(v.nome) +
            '</b> <span class="pavv-quando">giorno ' +
            v.giorno +
            '</span> <span class="pavv-cosa">' +
            testo(v) +
            '</span></li>',
        )
        .join('') +
      '</ul>',
  };
}
// tipo del giorno per i blocchi: 'L' lavoro (anche WD), 'R' riposo (cella vuota, congedi e
// recuperi a 0 ore, CGF), 'X' altro (vacanze, malattie, assenze: interrompono il blocco)
function _pianoTipoGiornoBlocchi(cod) {
  const c = String(cod || '')
    .toUpperCase()
    .trim();
  if (!c) return 'R';
  if (c === 'WD' || _pianoIsLavoro(c)) return 'L';
  if (c === 'CGF') return 'R';
  const ci = typeof _pianoCodiceInfo === 'function' ? _pianoCodiceInfo(c) : null;
  if (ci && ci.is_riposo && !(parseFloat(ci.ore) > 0)) return 'R';
  return 'X';
}
// chi non si giudica: turni solo a mano (li scrive chi pianifica)
function _pianoBlocchiEsente(nome) {
  const info = _pianoCollabInfo(nome);
  return !!(info && info.turni_solo_a_mano);
}
// testo di un buco (lo stesso in Controlla le regole e nel resoconto di Migliora)
function _pianoTestoBlocco(v) {
  if (v.tipo === 'blocco_lungo')
    return v.lungo + ' giorni di lavoro di fila: più del blocco accettato (blocchi compatti)';
  if (v.tipo === 'riposo_singolo' && v.lungo > 1)
    return (
      'solo ' +
      v.lungo +
      ' giorni liberi fra ' +
      v.prima +
      ' e ' +
      v.dopo +
      ' giorni di lavoro (blocchi compatti: riposo preferito)'
    );
  return v.tipo === 'lavoro_isolato'
    ? (v.lungo === 1 ? 'un giorno di lavoro isolato' : v.lungo + ' giorni di lavoro soli') +
        ' fra due liberi (blocchi compatti)'
    : 'un libero solo fra ' +
        v.prima +
        ' e ' +
        v.dopo +
        ' giorni di lavoro, ' +
        v.prima +
        '-1-' +
        v.dopo +
        ' (blocchi compatti: riposi a coppie)';
}
// BUCHI DI UNA PERSONA nel mese: stesse righe di _pianoViolazioniPersona (righeSett con le
// settimane a cavallo: un blocco che continua nel mese prima o dopo si legge intero). Giorni
// del mese senza cella = riposo; fuori dal mese senza cella = sconosciuto (non si giudica).
// par: _pianoBlocchiParam() (facoltativo). Ritorna [{ nome, giorno, msg, celle, tipo }].
// conPreferito: anche i blocchi accettati ma non preferiti (tipo 'fuori_preferito', per Migliora)
function _pianoBlocchiPersona(nome, righeMese, righeSett, ym, par, conPreferito) {
  par = par || _pianoBlocchiParam();
  if (!par.attivo || _pianoBlocchiEsente(nome)) return [];
  const nG = _pianoUltimoGiorno(ym);
  const primo = new Date(ym + '-01T12:00:00');
  const idx = (d) => 1 + Math.round((new Date(String(d).substring(0, 10) + 'T12:00:00') - primo) / 86400000);
  const cod = {};
  // fuori dal mese le settimane a cavallo, nel mese solo le righe del mese
  (righeSett || []).forEach((r) => {
    const k = idx(r.data);
    if ((k >= -13 && k < 1) || (k > nG && k <= nG + 14)) cod[k] = r.codice;
  });
  (righeMese || []).forEach((r) => {
    const k = idx(r.data);
    if (k >= 1 && k <= nG) cod[k] = r.codice;
  });
  const tipi = [];
  for (let k = -13; k <= nG + 14; k++)
    tipi.push(k in cod ? _pianoTipoGiornoBlocchi(cod[k]) : k >= 1 && k <= nG ? 'R' : 'X');
  // da 14 = indice del giorno 1
  return PianoRegole.blocchiSpezzati(tipi, _pianoBlocchiPar(par, 14, 13 + nG, conPreferito)).map((v) => {
    const g = v.i - 13;
    return {
      nome: nome,
      giorno: g,
      msg: _pianoTestoBlocco(v),
      celle: [ym + '-' + String(g).padStart(2, '0')],
      tipo: v.tipo,
      lungo: v.lungo,
      prima: v.prima,
      dopo: v.dopo,
    };
  });
}
// BUCHI DEL MESE APERTO per tutte le persone (Controlla le regole): righe = celle del mese
function _pianoBlocchiMese(righe) {
  const ym = _pianoMeseSel;
  const par = _pianoBlocchiParam();
  if (!par.attivo) return [];
  const mese = {};
  (righe || _pianoRighe).forEach((r) => (mese[r.collaboratore] = mese[r.collaboratore] || []).push(r));
  const sett = {};
  _pianoRigheSettimane().forEach((r) => (sett[r.collaboratore] = sett[r.collaboratore] || []).push(r));
  const out = [];
  Object.keys(mese).forEach((n) => {
    if (!(mese[n] || []).some((r) => _pianoIsLavoro(r.codice))) return;
    _pianoBlocchiPersona(n, mese[n], sett[n] || [], ym, par).forEach((v) => out.push(v));
  });
  return out.sort((a, b) => a.nome.localeCompare(b.nome) || a.giorno - b.giorno);
}
// WEEKEND LIBERI (Fase 2 Tavoli, regola di gruppo massimo_weekend_liberi, 19/11/2026): un weekend
// libero = sabato E domenica senza turno. Al massimo quanti, secondo quante persone sono in vacanza
// in quella settimana (lunedi-domenica): valore '0-2:3;3:3;4:2;5-99:1' = con 0-2 in vacanza al massimo
// 3 weekend liberi, con 3 al massimo 3, con 4 al massimo 2, da 5 in su al massimo 1. Contano i FISSI
// del settore che il programma pianifica (non i jolly, non chi ha «Turni solo a mano», es. i SUP dei
// Tavoli) e non in vacanza quella settimana. E una regola SE POSSIBILE (qualita).
const PIANO_CODICI_ASSENZA_WE = ['V', 'M', 'M1', 'ASS', 'ND', 'INF', 'MAT', 'MIL'];
function _pianoWeekendScala(valore) {
  return String(valore || '')
    .split(';')
    .map((x) => x.trim())
    .filter(Boolean)
    .map((x) => {
      const m = x.match(/^(\d+)(?:-(\d+))?:(\d+)$/);
      return m ? { da: parseInt(m[1]), a: m[2] != null ? parseInt(m[2]) : parseInt(m[1]), max: parseInt(m[3]) } : null;
    })
    .filter(Boolean);
}
function _pianoWeekendMax(scala, nV) {
  const s = (scala || []).find((x) => nV >= x.da && nV <= x.a);
  return s ? s.max : null;
}
// persone che contano per la regola: fissi del settore, pianificati dal programma
function _pianoWeekendPersone(rep) {
  return (typeof collaboratoriCache !== 'undefined' ? collaboratoriCache : []).filter(
    (c) => c.attivo !== false && _repartoDi(c) === rep && !c.is_jolly && c.impiego !== 'jolly' && !c.turni_solo_a_mano,
  );
}
// nomi in vacanza nella settimana del lunedi dato (V in qualsiasi giorno lun-dom), dalle righe date
function _pianoWeekendInVacanza(righe, lunedi) {
  const giorni = new Set();
  const d0 = new Date(lunedi + 'T12:00:00');
  for (let k = 0; k < 7; k++) {
    const x = new Date(d0);
    x.setDate(d0.getDate() + k);
    giorni.add(dataLocaleISO(x));
  }
  const out = new Set();
  (righe || []).forEach((r) => {
    if (String(r.codice || '').toUpperCase() === 'V' && giorni.has(String(r.data).substring(0, 10)))
      out.add(r.collaboratore);
  });
  return out;
}
function _pianoWeekendLiberiViol(righe, ym, nGiorni, valore) {
  const scala = _pianoWeekendScala(valore);
  if (!scala.length) return [];
  const rep = _pianoReparto();
  const persone = _pianoWeekendPersone(rep);
  const cod = {};
  (righe || []).forEach((r) => {
    const k = r.collaboratore + '|' + String(r.data).substring(0, 10);
    if (!cod[k] || _pianoIsLavoro(r.codice)) cod[k] = String(r.codice || '').toUpperCase();
  });
  // le vacanze non le cambia la ricerca: righe del piano intero del mese e dei bordi
  const tutte = (typeof _pianoRigheSettimane === 'function' ? _pianoRigheSettimane() : []).concat(righe || []);
  const out = [];
  for (let g = 2; g <= nGiorni; g++) {
    const dom = ym + '-' + String(g).padStart(2, '0');
    if (new Date(dom + 'T12:00:00').getDay() !== 0) continue;
    const sab = ym + '-' + String(g - 1).padStart(2, '0');
    // solo se le righe date comprendono il weekend (la ricerca valuta un giorno alla volta)
    if (
      !(righe || []).some((r) => String(r.data).startsWith(sab)) ||
      !(righe || []).some((r) => String(r.data).startsWith(dom))
    )
      continue;
    const inV = _pianoWeekendInVacanza(tutte, _pianoLunediDi(dom));
    const nV = persone.filter((c) => inV.has(c.nome)).length;
    const max = _pianoWeekendMax(scala, nV);
    if (max == null) continue;
    const liberi = persone.filter((c) => {
      if (inV.has(c.nome) || !_pianoOperativoIl(c, sab) || !_pianoOperativoIl(c, dom)) return false;
      const a = cod[c.nome + '|' + sab] || '';
      const b = cod[c.nome + '|' + dom] || '';
      if (_pianoIsLavoro(a) || _pianoIsLavoro(b)) return false;
      return !PIANO_CODICI_ASSENZA_WE.includes(a) && !PIANO_CODICI_ASSENZA_WE.includes(b);
    });
    if (liberi.length > max)
      out.push({
        nome: '(settore)',
        giorno: g,
        msg:
          'giorno ' +
          g +
          ': weekend liberi ' +
          liberi.length +
          ' (al massimo ' +
          max +
          ' con ' +
          nV +
          ' in vacanza nella settimana; trovati ' +
          liberi.length +
          ')',
      });
  }
  return out;
}
// regole fra persone: accompagnamento, limiti e minimi per gruppo (righe del mese)
function _pianoViolazioniGruppi(righe, ctx) {
  const ym = ctx.ym;
  const nGiorni = ctx.nGiorni;
  const _pianoRighe = righe;
  // righe per giorno, una volta sola: Migliora chiama questa funzione per ogni mossa e le regole
  // giorno per giorno scorrevano tutte le righe per ogni giorno (31 volte per regola)
  const _perG = {};
  _pianoRighe.forEach((r) =>
    (_perG[parseInt(String(r.data).split('-')[2])] = _perG[parseInt(String(r.data).split('-')[2])] || []).push(r),
  );
  const righeDelG = (g) => _perG[g] || [];
  // memoria della chiamata (Migliora: migliaia di chiamate): turni, schede e competenze
  const _mT = new Map();
  const _turnoInfoM = (c) => {
    if (!_mT.has(c)) _mT.set(c, _pianoTurnoInfo(c));
    return _mT.get(c);
  };
  const _mC = new Map();
  const _collabInfoM = (n) => {
    if (!_mC.has(n)) _mC.set(n, _pianoCollabInfo(n));
    return _mC.get(n);
  };
  // la funzione quel giorno: chi la cambia dentro il mese aperto si legge giorno per giorno
  const _mCambia = new Map();
  const _funzioneM = (r) => {
    const n = r.collaboratore;
    if (!_mCambia.has(n))
      _mCambia.set(n, typeof pianoImpiegoCambiaNelMese === 'function' && pianoImpiegoCambiaNelMese(n, ym));
    const i = _mCambia.get(n) ? _pianoCollabInfo(n, r.data) : _collabInfoM(n);
    return (((i || {}).funzione || '') + '').toUpperCase();
  };
  const _mK = new Map();
  const _haCompM = (n, comp) => {
    const k = n + '|' + comp;
    if (!_mK.has(k)) _mK.set(k, _pianoHaCompetenza(_collabInfoM(n), comp));
    return _mK.get(k);
  };
  // la cella copre un posto del settore aperto: dipende solo da sigla e settore della riga
  const _mQ = new Map();
  const _copreQuiM = (r) => {
    const k = (r && r.codice) + '|' + ((r && r.reparto_dip) || 'slots');
    if (!_mQ.has(k)) _mQ.set(k, _pianoCopreQui(r));
    // l allievo in formazione non copre (come _pianoCopreFabbisogno): dipende dalla cella
    return _mQ.get(k) && !_pianoCellaAllievo(r);
  };
  const _mR = new Map();
  const _regoleGruppoM = (g) => {
    if (!_mR.has(g)) _mR.set(g, _pianoRegoleGruppoDi(g));
    return _mR.get(g);
  };
  const out = [];
  const lista = { push: (x) => out.push({ nome: x.nome, giorno: x.giorno, msg: x.msg, celle: [] }) };
  const aggiungi = (nome, giorno, msg) =>
    out.push({ nome: nome, giorno: giorno, msg: msg, celle: [ym + '-' + String(giorno).padStart(2, '0')] });
  // ALLIEVO IN FORMAZIONE MAI DA SOLO (controllo affiancamenti 11/12/2026): nel giorno della
  // formazione nel gruppo del suo turno deve esserci almeno un altro collega (di solito il
  // formatore). Prima nessun avviso se il formatore si ammalava o cambiava turno.
  {
    const perGr = {};
    const allievi = [];
    _pianoRighe.forEach((r) => {
      if (!String(r.data).startsWith(ym) || !_pianoCopreQui(r)) return;
      const t = _pianoTurnoInfo(r.codice);
      if (!t) return;
      const k = String(t.gruppo || '').toUpperCase() + '|' + String(r.data).substring(0, 10);
      if (_pianoCellaAllievo(r)) allievi.push({ r: r, k: k, gr: String(t.gruppo || '').toUpperCase() });
      else perGr[k] = (perGr[k] || 0) + 1;
    });
    allievi.forEach((a) => {
      if (!perGr[a.k])
        aggiungi(
          a.r.collaboratore,
          parseInt(String(a.r.data).substring(8, 10)),
          'allievo in formazione da solo nel gruppo ' + a.gr + ': manca il formatore',
        );
    });
  }
  // ===== REGOLE DI GRUPPO (come il solver Turnivo) =====
  if (pianoRegoleGruppoCache.length) {
    const perGruppoGiornoFz = {}; // GRUPPO|FZ|g -> [nomi]
    const perGruppoMeseFz = {}; // GRUPPO|FZ -> Set(nomi)
    const perGruppoMeseP = {}; // GRUPPO|nome|FZ -> [giorni] turni della persona nel gruppo nel mese
    const lavoraFz = {}; // FZ -> Set(nomi) con almeno un turno di questo settore nel mese
    const perGruppoGiornoTot = {}; // GRUPPO|g -> n
    _pianoRighe.forEach((r) => {
      if (!_copreQuiM(r)) return; // copertura: solo i turni di questo settore, non l allievo
      const t = _turnoInfoM(r.codice);
      if (!t) return;
      const gr = (t.gruppo || '').toUpperCase();
      const g = parseInt(r.data.split('-')[2]);
      const fz = _funzioneM(r);
      // anche sotto "*" (gruppo "tutti" nelle regole): prima le regole di funzione con
      // gruppo "tutti" non contavano nessuno (il minimo segnalava sempre, il massimo mai)
      for (const gk of [gr, '*']) {
        (perGruppoGiornoFz[gk + '|' + fz + '|' + g] = perGruppoGiornoFz[gk + '|' + fz + '|' + g] || []).push(
          r.collaboratore,
        );
        (perGruppoMeseFz[gk + '|' + fz] = perGruppoMeseFz[gk + '|' + fz] || new Set()).add(r.collaboratore);
        if (String(r.data).startsWith(ym)) {
          const kP = gk + '|' + r.collaboratore + '|' + fz; // a testa e per funzione (cambio a meta mese)
          (perGruppoMeseP[kP] = perGruppoMeseP[kP] || []).push(g);
        }
        perGruppoGiornoTot[gk + '|' + g] = (perGruppoGiornoTot[gk + '|' + g] || 0) + 1;
      }
      if (String(r.data).startsWith(ym)) (lavoraFz[fz] = lavoraFz[fz] || new Set()).add(r.collaboratore);
      // blocca_tipo_turno + richiede_campo + accompagnamento: controlli per cella
      for (const rg of _regoleGruppoM(gr)) {
        const tipoR = (rg.tipo_regola || '').toLowerCase();
        if (tipoR === 'blocca_tipo_turno') {
          const tipi = rg.valore.split(',').map((x) => x.trim().toUpperCase());
          if (tipi.includes((t.tipo || '').toUpperCase()))
            aggiungi(r.collaboratore, g, 'turno ' + r.codice + ' di tipo ' + t.tipo + ' vietato nel gruppo ' + gr);
        } else if (tipoR === 'richiede_campo') {
          if (!_pianoCampoOk(_collabInfoM(r.collaboratore), rg.valore))
            aggiungi(r.collaboratore, g, 'gruppo ' + gr + ' richiede ' + rg.valore);
        }
      }
      const infoAcc = _collabInfoM(r.collaboratore);
      if (infoAcc && infoAcc.accompagnamento_settori) {
        const grAcc = _pianoAccompagnamentoDi(infoAcc);
        if (grAcc.includes(gr)) r._accGruppo = gr;
      }
      // chi copre da un altro settore ed e' segnato "accompagnato" non deve
      // restare da solo nel gruppo, esattamente come sopra
      const copAcc = _pianoCoperturaCfg(infoAcc);
      if (copAcc && copAcc.accompagnato) r._accGruppo = gr;
    });
    // accompagnamento: da solo nel gruppo quel giorno
    _pianoRighe.forEach((r) => {
      if (!r._accGruppo) return;
      const g = parseInt(r.data.split('-')[2]);
      if ((perGruppoGiornoTot[r._accGruppo + '|' + g] || 0) <= 1)
        aggiungi(r.collaboratore, g, 'richiede accompagnamento nel gruppo ' + r._accGruppo + ' ma è da solo');
      delete r._accGruppo;
    });
    // limiti e minimi per gruppo
    const gruppi = [...new Set(pianoRegoleGruppoCache.map((r) => (r.gruppo || '').toUpperCase()))];
    for (const gr of gruppi) {
      for (const rg of _regoleGruppoM(gr)) {
        const tipoR = (rg.tipo_regola || '').toLowerCase();
        const parti = rg.valore.split(':');
        const fu = (parti[0] || '').toUpperCase();
        const nVal = parseInt(parti[1]) || 1;
        if (tipoR === 'massimo_weekend_liberi') {
          _pianoWeekendLiberiViol(_pianoRighe, ym, nGiorni, rg.valore).forEach((v) => lista.push(v));
          continue;
        }
        if (tipoR === 'limite_funzione_giorno') {
          for (let g = 1; g <= nGiorni; g++) {
            const lista2 = perGruppoGiornoFz[gr + '|' + fu + '|' + g] || [];
            if (lista2.length > nVal)
              lista2.forEach((nome) =>
                aggiungi(nome, g, 'più di ' + nVal + ' ' + fu + ' nel gruppo ' + gr + ' lo stesso giorno'),
              );
          }
        } else if (tipoR === 'limite_funzione_mese' || tipoR === 'minimo_funzione_mese') {
          // A TESTA (decisione del titolare 15/10/2026: "almeno uno, non di piu, a testa al
          // mese"): ogni persona della funzione che lavora nel mese, al massimo (limite) o almeno
          // (minimo) nVal turni nel gruppo. Prima contavano le persone DIVERSE della funzione.
          const max = tipoR === 'limite_funzione_mese';
          [...(lavoraFz[fu] || [])].sort().forEach((nome) => {
            const gg = perGruppoMeseP[gr + '|' + nome + '|' + fu] || [];
            if (max ? gg.length <= nVal : gg.length >= nVal) return;
            out.push({
              nome: nome,
              giorno: 0,
              msg:
                gg.length +
                (gg.length === 1 ? ' turno' : ' turni') +
                ' nel gruppo ' +
                gr +
                ' nel mese (' +
                (max ? 'max ' : 'minimo ') +
                nVal +
                ' a testa per ' +
                fu +
                ')',
              celle: gg.map((x) => ym + '-' + String(x).padStart(2, '0')),
            });
          });
        } else if (tipoR === 'minimo_funzione_giorno') {
          const tipoF = (parti[2] || '').toUpperCase();
          const dows = parti[3] ? parti[3].split(',').map((x) => parseInt(x)) : null;
          for (let g = 1; g <= nGiorni; g++) {
            if (!righeDelG(g).length) continue;
            const dstr = ym + '-' + String(g).padStart(2, '0');
            const dowPy = (new Date(dstr + 'T12:00:00').getDay() + 6) % 7;
            if (dows && !dows.includes(dowPy)) continue;
            // conta la funzione richiesta su turni del tipo filtrato nel gruppo
            let conta = 0;
            righeDelG(g).forEach((r) => {
              if (parseInt(r.data.split('-')[2]) !== g) return;
              if (!_copreQuiM(r)) return;
              const t = _turnoInfoM(r.codice);
              if (!t || (gr !== '*' && (t.gruppo || '').toUpperCase() !== gr)) return;
              if (tipoF && (t.tipo || '').toUpperCase() !== tipoF) return;
              if (_funzioneM(r) === fu) conta++;
            });
            // segnala solo se quel giorno il gruppo ha turni del tipo richiesto
            let turniQuelGiorno = 0;
            righeDelG(g).forEach((r) => {
              if (parseInt(r.data.split('-')[2]) !== g) return;
              if (!_copreQuiM(r)) return;
              const t = _turnoInfoM(r.codice);
              if (
                t &&
                (gr === '*' || (t.gruppo || '').toUpperCase() === gr) &&
                (!tipoF || (t.tipo || '').toUpperCase() === tipoF)
              )
                turniQuelGiorno++;
            });
            if (turniQuelGiorno && conta < nVal)
              lista.push({
                nome: '(' + gr + ')',
                giorno: g,
                msg:
                  'giorno ' +
                  g +
                  ': nel gruppo ' +
                  gr +
                  ' servono ' +
                  nVal +
                  ' ' +
                  fu +
                  (tipoF ? ' sui turni ' + tipoF : '') +
                  ' (trovati ' +
                  conta +
                  ')',
              });
          }
        } else if (tipoR === 'minimo_competenza_giorno' || tipoR === 'massimo_competenza_giorno') {
          // 'POKER|2|NOTTURNO|4,5|22:00-02:00' = almeno 2 persone con la competenza (anche
          // una specialita Extra) sui turni del gruppo; tipo, giorni (0 = lunedi) e fascia
          // oraria facoltativi (v430). Competenze unite da + = basta una (Fase 2 Tavoli,
          // 'di+isp1+isp2+isp3'); massimo_competenza_giorno = AL MASSIMO quante (stesso formato,
          // es. 'di+isp1|5||6,0,1,2,3||4,41,5,6,63,7,7C,8,8C,9,9C,10,10C' = sera dom-gio max 5)
          const massimo = tipoR === 'massimo_competenza_giorno';
          const pc = rg.valore.split('|');
          const comp = pc[0] || '';
          const nMin = massimo ? parseInt(pc[1]) || 0 : parseInt(pc[1]) || 1;
          const tipoF = (pc[2] || '').toUpperCase();
          const dows = pc[3] ? pc[3].split(',').map((x) => parseInt(x)) : null;
          const fascia = pc[4] ? _pianoFasciaDaTesto(pc[4]) : null;
          const soloTurni = _pianoListaSigle(pc[5]);
          const soloSet = new Set(soloTurni);
          // etichetta solo se serve un messaggio (questa funzione gira a ogni mossa di Migliora)
          let _nomeC = null;
          const nomeC = () => _nomeC || (_nomeC = _pianoEtichettaCompetenza(comp));
          for (let g = 1; g <= nGiorni; g++) {
            const delG = righeDelG(g);
            if (!delG.length) continue;
            if (dows && !dows.includes((new Date(delG[0].data.substring(0, 10) + 'T12:00:00').getDay() + 6) % 7))
              continue;
            let conta = 0;
            let turniQuelGiorno = 0;
            for (const r of delG) {
              if (soloSet.size && !soloSet.has(String(r.codice).toUpperCase())) continue;
              if (!_copreQuiM(r)) continue;
              const t = _turnoInfoM(r.codice);
              if (!t || (gr !== '*' && (t.gruppo || '').toUpperCase() !== gr)) continue;
              if (tipoF && (t.tipo || '').toUpperCase() !== tipoF) continue;
              if (fascia && !_pianoInFascia(r, fascia)) continue;
              turniQuelGiorno++;
              if (_haCompM(r.collaboratore, comp)) conta++;
            }
            if (massimo) {
              if (conta > nMin)
                lista.push({
                  nome: '(' + (gr === '*' ? 'settore' : gr) + ')',
                  giorno: g,
                  msg:
                    'giorno ' +
                    g +
                    ': al massimo ' +
                    nMin +
                    ' con ' +
                    nomeC() +
                    (gr !== '*' ? ' nel gruppo ' + gr : '') +
                    (tipoF ? ' sui turni ' + tipoF : '') +
                    (fascia ? ' fra le ' + fascia.etichetta.replace('-', ' e le ') : '') +
                    (soloTurni.length ? ' su ' + soloTurni.join(', ') : '') +
                    ' (trovati ' +
                    conta +
                    ')',
                });
              continue;
            }
            if (turniQuelGiorno && conta < nMin)
              lista.push({
                nome: '(' + (gr === '*' ? 'settore' : gr) + ')',
                giorno: g,
                msg:
                  'giorno ' +
                  g +
                  ': servono ' +
                  nMin +
                  ' con ' +
                  nomeC() +
                  (gr !== '*' ? ' nel gruppo ' + gr : '') +
                  (tipoF ? ' sui turni ' + tipoF : '') +
                  (fascia ? ' fra le ' + fascia.etichetta.replace('-', ' e le ') : '') +
                  (soloTurni.length ? ' su ' + soloTurni.join(', ') : '') +
                  ' (trovati ' +
                  conta +
                  ')',
              });
          }
        } else if (tipoR === 'equilibrio_livelli') {
          // '14-18,18-22,22-02,02-05|L5|1|1|' = in ogni fascia almeno 1 di livello L5 o piu e
          // livello medio non sotto quello del giorno di piu di 1; giorni facoltativi (v430)
          const pe = rg.valore.split('|');
          const fasce = _pianoFasceDaTesto(pe[0]);
          const forte = _pianoLivelloDaTesto(pe[1] || '') || 0;
          const minF = parseInt(pe[2]) || 0;
          const scarto = parseFloat(String(pe[3] || '').replace(',', '.')) || 0;
          const dows = pe[4] ? pe[4].split(',').map((x) => parseInt(x)) : null;
          const fmt = (x) => String(Math.round(x * 10) / 10).replace('.', ',');
          for (let g = 1; g <= nGiorni; g++) {
            if (!righeDelG(g).length) continue;
            const dstr = ym + '-' + String(g).padStart(2, '0');
            if (dows && !dows.includes((new Date(dstr + 'T12:00:00').getDay() + 6) % 7)) continue;
            const delGiorno = righeDelG(g).filter((r) => {
              if (parseInt(r.data.split('-')[2]) !== g || !_copreQuiM(r)) return false;
              const t = _turnoInfoM(r.codice);
              return t && (gr === '*' || (t.gruppo || '').toUpperCase() === gr);
            });
            const lv = (r) => _pianoLivelloNelSettore(_collabInfoM(r.collaboratore));
            const tutti = delGiorno.map(lv).filter((x) => x != null);
            if (!tutti.length) continue;
            const mG = tutti.reduce((a, v) => a + v, 0) / tutti.length;
            fasce.forEach((f) => {
              const v = delGiorno
                .filter((r) => _pianoInFascia(r, f))
                .map(lv)
                .filter((x) => x != null);
              if (!v.length) return;
              const m = v.reduce((a, x) => a + x, 0) / v.length;
              const forti = forte ? v.filter((x) => x >= forte).length : 0;
              const problemi = [];
              if (forte && minF && forti < minF)
                problemi.push(forti + ' di livello L' + forte + ' o più (minimo ' + minF + ')');
              if (scarto && m < mG - scarto) problemi.push('livello medio ' + fmt(m) + ' (giorno ' + fmt(mG) + ')');
              if (problemi.length)
                lista.push({
                  nome: '(' + (gr === '*' ? 'settore' : gr) + ')',
                  giorno: g,
                  msg: 'giorno ' + g + ', ' + f.etichetta + ': ' + problemi.join(', '),
                });
            });
          }
        } else if (tipoR === 'minimo_livello_giorno') {
          // 'L3:2:NOTTURNO:4,5' = almeno 2 persone di livello L3 o piu (Formazione) sui
          // turni NOTTURNO del gruppo, venerdi e sabato (0 = lunedi); tipo e giorni facoltativi
          const lvMin = _pianoLivelloDaTesto(parti[0]);
          const tipoF = (parti[2] || '').toUpperCase();
          const dows = parti[3] ? parti[3].split(',').map((x) => parseInt(x)) : null;
          const nelGruppo = (t) =>
            t &&
            (gr === '*' || (t.gruppo || '').toUpperCase() === gr) &&
            (!tipoF || (t.tipo || '').toUpperCase() === tipoF);
          for (let g = 1; g <= nGiorni; g++) {
            if (!righeDelG(g).length) continue;
            const dstr = ym + '-' + String(g).padStart(2, '0');
            const dowPy = (new Date(dstr + 'T12:00:00').getDay() + 6) % 7;
            if (dows && !dows.includes(dowPy)) continue;
            let conta = 0;
            let turniQuelGiorno = 0;
            righeDelG(g).forEach((r) => {
              if (parseInt(r.data.split('-')[2]) !== g || !_copreQuiM(r)) return;
              if (!nelGruppo(_turnoInfoM(r.codice))) return;
              turniQuelGiorno++;
              const lv = _pianoLivelloNelSettore(_collabInfoM(r.collaboratore));
              if (lv != null && lv >= lvMin) conta++;
            });
            if (turniQuelGiorno && conta < nVal)
              lista.push({
                nome: '(' + (gr === '*' ? 'settore' : gr) + ')',
                giorno: g,
                msg:
                  'giorno ' +
                  g +
                  ': servono ' +
                  nVal +
                  ' di livello L' +
                  lvMin +
                  ' o più' +
                  (gr !== '*' ? ' nel gruppo ' + gr : '') +
                  (tipoF ? ' sui turni ' + tipoF : '') +
                  ' (trovati ' +
                  conta +
                  ')',
              });
          }
        }
      }
    }
  }
  // COORDINATORI (regola di gruppo "coordinatori"): giorni in cui in apertura o in
  // chiusura non c e nessuno dei coordinatori scelti (il programma ne propone un altro)
  if (typeof _pianoCoordinatoriDa === 'function')
    _pianoCoordinatoriDa(
      _pianoRighe.filter((r) => String(r.data).startsWith(ym) && _pianoCopreFabbisogno(r)),
      _pianoReparto(),
    ).note.forEach((x) =>
      aggiungi(
        x.nome,
        parseInt(x.data.substring(8, 10)),
        'coordinatore di ' + x.fascia + ' non fra quelli scelti: proposto ' + x.nome + ' (regola Coordinatori)',
      ),
    );
  return out;
}
function _pianoCalcolaViolazioni() {
  const ym = _pianoMeseSel;
  const ctx = _pianoCtxViolazioni(ym);
  const celle = {};
  const lista = [];
  const metti = (v) => {
    v.celle.forEach((d) => (celle[v.nome + '|' + d] = celle[v.nome + '|' + d] || []).push(v.msg));
    lista.push({ nome: v.nome, giorno: v.giorno, msg: v.msg });
  };
  const mese = {};
  _pianoRighe.forEach((r) => (mese[r.collaboratore] = mese[r.collaboratore] || []).push(r));
  const sett = {};
  _pianoRigheSettimane().forEach((r) => (sett[r.collaboratore] = sett[r.collaboratore] || []).push(r));
  Object.keys(Object.assign({}, sett, mese)).forEach((nome) =>
    _pianoViolazioniPersona(nome, mese[nome] || [], sett[nome] || [], ctx).forEach(metti),
  );
  _pianoViolazioniGruppi(_pianoRighe, ctx).forEach(metti);
  // PREFERENZE del collaboratore (solo diurni, solo notturni, giorni di lavoro): la
  // bozza le rispetta, ma un turno scritto a mano o rimasto da una bozza fatta prima
  // di cambiare la preferenza si segnala qui
  const NOMI_G = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
  _pianoRighe.forEach((r) => {
    const t = _pianoTurnoInfo(r.codice);
    // le scelte valide quel giorno (messe o tolte nel tempo: js/piano-scelte.js), non quelle di oggi
    const info =
      t &&
      (typeof pianoInfoIl === 'function' ? pianoInfoIl(r.collaboratore, r.data) : _pianoCollabInfo(r.collaboratore));
    if (!info) return;
    const dstr = String(r.data).substring(0, 10);
    if (dstr.substring(0, 7) !== ym) return;
    const dow = new Date(dstr + 'T12:00:00').getDay();
    let msg = null;
    if (!PianoRegole.lavoraNelGiorno(info, dow))
      msg =
        'preferenza giorni di lavoro: ' +
        r.codice +
        ' di ' +
        NOMI_G[dow] +
        ' (lavora solo ' +
        (typeof _pianoGiorniLavoroTesto === 'function'
          ? _pianoGiorniLavoroTesto(info.giorni_lavoro)
          : info.giorni_lavoro) +
        ')';
    else if (info.solo_diurni && t.tipo === 'NOTTURNO') msg = 'preferenza solo diurni: ' + r.codice + ' e notturno';
    else if (info.solo_notti && t.tipo !== 'NOTTURNO')
      msg = 'preferenza solo notturni: ' + r.codice + ' non e notturno';
    else if (PianoRegole.turnoVietatoNelGiorno && PianoRegole.turnoVietatoNelGiorno(info, r.codice, dow))
      msg = 'preferenza turni vietati in certi giorni: ' + r.codice + ' di ' + NOMI_G[dow];
    // fuori dal contratto (dopo la fine o prima dell assunzione): arriva da incolla vecchi o
    // dall import; a mano e bloccato
    else if (!_pianoOperativoIl(r.collaboratore, dstr))
      msg = r.codice + ': ' + _pianoMotivoFuoriRapporto(r.collaboratore, dstr);
    // gruppo non idoneo (settori, competenze, regole di gruppo): come l avviso a mano
    // "non risulta formato". I turni bloccati della persona non contano: a mano si possono
    // scrivere senza avviso (decisione S1/S3)
    // l allievo nei giorni della sua formazione impara proprio quel turno: niente avviso
    else if (_pianoCopreQui(r) && !_pianoCellaAllievo(r) && !_pianoIdoneoAMano(r.collaboratore, t, dstr))
      msg = r.codice + ': non risulta formato/idoneo per il gruppo ' + (t.gruppo || '');
    if (msg) metti({ nome: r.collaboratore, giorno: parseInt(dstr.substring(8, 10)), msg: msg, celle: [dstr] });
  });
  // IMPOSTAZIONI IN CONTRASTO (15/10/2026): una persona con la spunta Preferisce che le regole
  // escludono dal suo turno preferito non lo riceve mai, senza che nessuno lo veda
  _pianoPreferenzeImpedite().forEach((v) => metti({ nome: v.nome, giorno: 0, msg: v.msg, celle: [] }));
  return { celle: celle, lista: lista };
}
// PREFERENZE NON RISPETTABILI (titolare 23/10/2026: "se io metto una preferenza, il programma la
// deve rispettare"). Le preferenze esplicite valgono piu delle regole generiche di funzione e di
// gruppo (PianoRegole.turniPersonali, nel motore unico PianoRegole.idoneita); qui restano solo i
// casi in cui una preferenza e DAVVERO impossibile: competenza o area mancante (Formazione o
// affiancamento), campo richiesto dal gruppo, tipo di turno vietato nel gruppo, turno bloccato o
// in contrasto con Solo diurni / Solo notti, livello, turno riservato per nome ad altri, giorni di
// lavoro senza nessun turno possibile. Un motivo in una riga con il rimedio.
// Per una persona: [{ sigla, msg }] (msg = "motivo: rimedio").
function _pianoPreferenzeNonRispettabili(c) {
  if (!c || c.attivo === false || c.turni_solo_a_mano) return [];
  const out = [];
  const sigle = _pianoTurniPreferitiSigle();
  const personali = PianoRegole.turniPersonali(c, sigle);
  const tipo = (t) => String(t.tipo || '').toLowerCase();
  const ctx = _pianoCtxIdoneita({ dow: null });
  personali.forEach((sig) => {
    const t = _pianoTurniReparto().find((x) => String(x.codice).toUpperCase() === sig);
    const voce = PianoRegole.turnoConsentitoDi(c, sig);
    const da =
      c.prefers_l1 && sigle.includes(sig)
        ? 'preferisce ' + sig
        : voce && voce.solo
          ? 'fa solo ' + sig
          : sig + ' fra i Turni consentiti';
    if (!t) {
      out.push({ sigla: sig, msg: da + ': il turno non esiste nel settore: correggi la sigla nelle Preferenze' });
      return;
    }
    const r = PianoRegole.idoneita(c, t, ctx);
    if (r.ok) return;
    const gr = String(t.gruppo || '').toUpperCase();
    const comp = Object.keys(_pianoCompetenzeGruppi()).find(
      (k) => String(_pianoCompetenzeGruppi()[k]).toUpperCase() === gr,
    );
    let msg;
    if (r.passo === 'area' || r.passo === 'area_funzioni')
      msg =
        sig +
        ' richiede la competenza ' +
        (comp ? comp.toUpperCase() : gr) +
        ': spuntala in Formazione (o metti ' +
        gr +
        ' in Affiancato in, oppure in Turni consentiti scegli «anche senza formazione» per ' +
        sig +
        ')';
    else if (r.passo === 'campo')
      msg = sig + ' richiede ' + r.valore + ' nella scheda: completa la scheda del collaboratore';
    else if (r.passo === 'tipo_vietato')
      msg = 'il gruppo ' + gr + ' non fa turni ' + tipo(t) + ': cambia la regola del gruppo o la preferenza';
    else if (r.passo === 'bloccato') msg = sig + ' e fra i suoi Turni bloccati: toglilo da una delle due';
    else if (r.passo === 'solo_turni') msg = sig + ' non e fra i turni di «Fa solo questi turni»: togli una delle due';
    else if (r.passo === 'solo_diurni') msg = sig + ' e notturno ma ha Solo diurni: togli una delle due';
    else if (r.passo === 'solo_notti') msg = sig + ' non e notturno ma ha Solo notturni: togli una delle due';
    else if (r.passo === 'funzione_turno')
      msg = (r.motivo || sig + ': regola del settore') + ': rivedi la regola di gruppo o la preferenza';
    else if (r.passo === 'copertura_area') msg = sig + ' fuori dall area della sua copertura (' + r.gruppi + ')';
    else msg = sig + ' non possibile (' + r.passo + ')';
    out.push({ sigla: sig, msg: da + ' · ' + msg });
  });
  // preferisce un turno che ha messo "solo se serve": le due scelte si contraddicono
  PianoRegole.turniConsentitiVoci(c)
    .filter((v) => v.seServe && c.prefers_l1 && sigle.includes(v.sigla))
    .forEach((v) =>
      out.push({
        sigla: v.sigla,
        msg:
          'preferisce ' +
          v.sigla +
          ' ma ' +
          v.sigla +
          ' e fra i Turni consentiti «solo se serve»: togli Preferisce oppure scegli «sempre»',
      }),
    );
  // giorni di lavoro senza nessun turno possibile (es. solo domenica, ma i turni della domenica
  // sono tutti di un area che non ha)
  const giorni = PianoRegole.giorniDiLavoro(c);
  const NOMI_G = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
  const turni = _pianoTurniReparto();
  const vuoti = giorni.filter(
    (dow) => !turni.some((t) => PianoRegole.idoneita(c, t, _pianoCtxIdoneita({ dow: dow })).ok),
  );
  if (giorni.length && vuoti.length)
    out.push({
      sigla: '',
      msg:
        'giorni di lavoro: nessun turno possibile il ' +
        vuoti.map((x) => NOMI_G[x]).join(', ') +
        ' con le sue preferenze e competenze: controlla Formazione, Solo diurni / notturni e Turni bloccati',
    });
  return out;
}
// tutte le persone del settore (Controlla le regole, spia nelle Preferenze): [{ nome, sigla, msg }]
function _pianoPreferenzeImpedite() {
  const out = [];
  collaboratoriCache
    .filter((c) => c.attivo !== false && _pianoAppartieneAlReparto(c) && !c.turni_solo_a_mano)
    .forEach((c) =>
      _pianoPreferenzeNonRispettabili(c).forEach((x) =>
        out.push({ nome: c.nome, sigla: x.sigla, msg: 'preferenza non rispettabile: ' + x.msg }),
      ),
    );
  return out;
}

// CANDIDATO VALIDO (cerca cambio, copertura malattia/ND, Migliora ore): le violazioni
// di una persona come le vede Valida (_pianoViolazioniPersona: riposo con gli orari
// veri, giorni di fila nei due sensi, 4+1+1, ore della settimana, riposo attorno alla
// domenica, giorni a settimana, chi fa cosa, ND...) come insieme di chiavi giorno|regola.
// Uno spostamento e valido se dopo non c e nessuna chiave nuova per nessuna delle
// persone toccate. Le ore del mese sotto il minimo non contano (spostare un turno serve
// proprio a quello). codIdx(k) / rigaIdx(k): codice e riga della persona nel giorno k
// del mese ym (0, -1... = mese prima, oltre l ultimo = mese dopo, fino a 14 giorni).
// testi (facoltativo): oggetto che si riempie con chiave -> { msg, data } per spiegare a
// parole la regola (Cerca cambio: perche un collega libero non viene proposto)
function _pianoChiaviViolazioni(nome, ym, codIdx, rigaIdx, ctxV, testi) {
  const nG = _pianoUltimoGiorno(ym);
  const primo = new Date(ym + '-01T12:00:00');
  const dataIdx = (k) => {
    const d = new Date(primo);
    d.setDate(d.getDate() + k - 1);
    return dataLocaleISO(d);
  };
  const mese = [];
  const sett = [];
  for (let k = -13; k <= nG + 14; k++) {
    const c = codIdx(k);
    if (!c || c === 'FINE') continue;
    const r = rigaIdx ? rigaIdx(k) : null;
    const riga = r && r.codice === c ? r : { collaboratore: nome, data: dataIdx(k), codice: c };
    sett.push(riga);
    if (k >= 1 && k <= nG) mese.push(riga);
  }
  // quanto sopra il massimo di ore: chi e gia oltre non deve peggiorare (31/12/2026)
  const oltre = {};
  const out = new Set(
    _pianoViolazioniPersona(nome, mese, sett, ctxV || _pianoCtxViolazioni(ym))
      .filter((v) => !/SOTTO il minimo/.test(v.msg))
      .map((v) => {
        const k = v.giorno + '|' + v.msg.replace(/[0-9]+([.,][0-9]+)?/g, '#');
        if (testi) testi[k] = { msg: v.msg, data: (v.celle && v.celle[0]) || null };
        const ore = v.msg.match(/^ore mese ([\d.]+)h SOPRA/);
        if (ore) oltre[k] = parseFloat(ore[1]);
        return k;
      }),
  );
  out.oltre = oltre;
  return out;
}
function _pianoViolazioniNuove(prima, dopo) {
  const a = prima.oltre || {};
  const b = dopo.oltre || {};
  return [...dopo].filter((k) => !prima.has(k) || (b[k] != null && a[k] != null && b[k] > a[k] + 0.05));
}
// ASSENZE che rendono una persona non disponibile in un giorno anche se la cella del
// piano e libera: ND e malattie registrate nel Diario, congedi non pagati, fuori dal
// contratto. Una funzione per ricerca, con i mesi letti una volta sola.
function _pianoAssenzeLettore() {
  const perMese = {};
  const di = (ym) =>
    perMese[ym] ||
    (perMese[ym] = Object.assign(
      {},
      _pianoNdMese(ym),
      _pianoMalattieMese(ym),
      _pianoAssenzeMese(ym),
      typeof _pianoCnpMese === 'function' ? _pianoCnpMese(ym) : {},
    ));
  return (nome, dstr) => !!di(String(dstr).substring(0, 7))[nome + '|' + dstr] || !_pianoOperativoIl(nome, dstr);
}
function validaPiano() {
  if (!_pianoAzioneAutoConsentita('genera')) return; // Valida regole: con il permesso Genera
  setTimeout(() => controllaFormazioniCompletate(true), 800);
  const r = _pianoCalcolaViolazioni();
  _pianoViolCelle = r.celle;
  _pianoViolLista = r.lista.sort((a, b) => a.nome.localeCompare(b.nome) || a.giorno - b.giorno);
  let nBl = 0;
  try {
    nBl = _pianoBlocchiMese().length;
  } catch (e) {}
  logAzione(
    'Piano validato',
    _pianoMeseSel + ' · ' + r.lista.length + ' violazioni' + (nBl ? ' · ' + nBl + ' buchi nei blocchi' : ''),
  );
  renderPiano();
}

// CONTROLLO DI BASE DEL PIANO (v374), come il file "CONTROLLO PIANO SLOT/VALET AUTO"
// del titolare: solo riposo minimo fra due turni e giorni lavorativi di fila, con il
// mese precedente. Regole dal programma (min_riposo_ore, max_consecutivi, sempre
// attive: _pianoLimitiLegge). Decisione del titolare 05.10: una cella VUOTA e un
// riposo (prima, come nell Excel, non azzerava); i codici di lavoro che non sono turni
// (JG, U, corsi...) contano come lavoro; ogni altro codice (C, V, M, CGF...) azzera.
// piano: { nome: { 'YYYY-MM-DD': { cod, ini, fin } } } con il mese ym e i giorni prima.
// Ritorna [{ nome, data, errore, dettagli, turni, daPrima }], una riga per riposo
// insufficiente e una per periodo di troppi giorni di fila.
function _pianoControlloBase(ym, piano) {
  const { minRiposo, maxCons } = _pianoLimitiLegge();
  const MESI_L = typeof MESI_FULL !== 'undefined' ? MESI_FULL : [];
  const pr = new Date(ym + '-01T12:00:00');
  pr.setMonth(pr.getMonth() - 1);
  const nomePrima = (MESI_L[pr.getMonth()] || '').toLowerCase();
  const gg = (d) => d.substring(8, 10) + '.' + d.substring(5, 7);
  const ora = (hhmm) => {
    const p = String(hhmm || '').split(':');
    return p.length >= 2 ? parseInt(p[0]) * 60 + parseInt(p[1]) : null;
  };
  const out = [];
  Object.keys(piano)
    .sort((a, b) => a.localeCompare(b))
    .forEach((nome) => {
      const giorni = Object.keys(piano[nome]).sort();
      if (!giorni.length) return;
      // tutti i giorni dal primo noto all ultimo del mese, anche quelli senza cella
      const tutti = [];
      const d0 = new Date(giorni[0] + 'T12:00:00');
      const ultimo = giorni[giorni.length - 1];
      for (let d = new Date(d0); dataLocaleISO(d) <= ultimo; d.setDate(d.getDate() + 1)) tutti.push(dataLocaleISO(d));
      let cons = 0;
      let inizioSerie = null;
      let fineAss = null; // minuti assoluti dalla mezzanotte del primo giorno
      let codPrec = '';
      let dataPrec = '';
      let serieSegnata = null;
      const chiudiSerie = () => {
        if (serieSegnata) out.push(serieSegnata);
        serieSegnata = null;
      };
      tutti.forEach((dstr, i) => {
        const cella = piano[nome][dstr];
        const cod = cella ? String(cella.cod || '').toUpperCase() : '';
        const t = _pianoTurnoInfo(cod);
        if (!_pianoIsLavoro(cod)) {
          // giorno di riposo, assenza o cella vuota: azzera
          chiudiSerie();
          cons = 0;
          inizioSerie = null;
          fineAss = null;
          codPrec = '';
          dataPrec = '';
          return;
        }
        cons++;
        if (cons === 1) inizioSerie = dstr;
        const nelMese = dstr.startsWith(ym);
        if (cons > maxCons) {
          if (!serieSegnata && nelMese)
            serieSegnata = {
              nome: nome,
              data: dstr,
              errore: 'Troppi giorni di fila',
              dettagli: '',
              turni: '',
              daPrima: !inizioSerie.startsWith(ym),
              _inizio: inizioSerie,
            };
          if (serieSegnata) {
            serieSegnata._fine = dstr;
            serieSegnata.dettagli =
              cons +
              ' giorni di fila dal ' +
              gg(serieSegnata._inizio) +
              ' al ' +
              gg(dstr) +
              ' (max ' +
              maxCons +
              ')' +
              (serieSegnata.daPrima ? ' (da ' + nomePrima + ')' : '');
          }
        }
        // orario: quello scritto sulla cella, altrimenti quello del turno; un codice di
        // lavoro senza orario (es. U) conta per i giorni di fila ma non per il riposo
        const ini = ora((cella && cella.ini) || (t && t.ora_inizio));
        const fin = ora((cella && cella.fin) || (t && t.ora_fine));
        if (ini == null || fin == null) {
          fineAss = null;
          return;
        }
        const inizioAss = i * 1440 + ini;
        if (fineAss != null && nelMese) {
          const riposo = (inizioAss - fineAss) / 60;
          if (riposo >= 0 && riposo < minRiposo && riposo <= 48)
            out.push({
              nome: nome,
              data: dstr,
              errore: 'Riposo insufficiente',
              dettagli:
                'Solo ' +
                riposo.toFixed(1) +
                ' ore tra turni (min ' +
                minRiposo +
                ')' +
                (dataPrec && !dataPrec.startsWith(ym) ? ' (da ' + nomePrima + ')' : ''),
              turni: codPrec + ' -> ' + cod,
              daPrima: !!(dataPrec && !dataPrec.startsWith(ym)),
            });
        }
        fineAss = i * 1440 + (fin <= ini ? fin + 1440 : fin);
        codPrec = cod;
        dataPrec = dstr;
      });
      chiudiSerie();
    });
  return out.sort((a, b) => a.nome.localeCompare(b.nome) || a.data.localeCompare(b.data));
}

// finestra con la tabella come il foglio "Errori Turni": Importa com e / Importa e
// proponi correzioni / Annulla. Ritorna 'importa' | 'correggi' | null
function _pianoFinestraControllo(titolo, testo, errori) {
  return new Promise((fine) => {
    const gg = (d) => d.substring(8, 10) + '.' + d.substring(5, 7);
    const velo = document.createElement('div');
    velo.className = 'finestra-velo';
    velo.innerHTML =
      '<div class="finestra-box" role="dialog" aria-modal="true" style="width:min(860px,100%);max-height:90vh"><h3>' +
      escP(titolo) +
      '</h3><div class="finestra-testo" style="margin-bottom:8px">' +
      escP(testo) +
      '</div><div class="fzp-scorri" style="max-height:46vh"><table class="fzp-tab" style="width:100%"><thead><tr><th>Collaboratore</th><th>Data</th><th>Errore</th><th>Dettagli</th><th>Turni</th></tr></thead><tbody>' +
      errori
        .map(
          (e) =>
            '<tr><td>' +
            escP(e.nome) +
            '</td><td>' +
            gg(e.data) +
            '</td><td>' +
            escP(e.errore) +
            '</td><td>' +
            escP(e.dettagli) +
            '</td><td>' +
            escP(e.turni || '') +
            '</td></tr>',
        )
        .join('') +
      '</tbody></table></div><div class="finestra-pulsanti" style="flex-wrap:wrap;gap:8px"><button type="button" class="finestra-no" data-s="">Annulla</button><button type="button" class="finestra-no" data-s="importa">Importa com’è</button><button type="button" class="finestra-ok" data-s="correggi">Importa e proponi correzioni</button></div></div>';
    document.body.appendChild(velo);
    velo.querySelectorAll('button[data-s]').forEach((b) =>
      b.addEventListener('click', () => {
        velo.remove();
        fine(b.dataset.s || null);
      }),
    );
  });
}

// PROPOSTA DI CORREZIONE dopo l import: la ricerca lavora solo attorno ai giorni con
// un errore (3 giorni prima e dopo), puo spostare anche le celle del file e i C
// (non vacanze, malattie, celle bloccate, giorni chiusi), con pochi cambi. Mostra
// prima/dopo e scrive solo con Applica.
async function pianoProponiCorrezioniImport(ym, errori) {
  if (_pianoMeseSel !== ym || !errori.length) return;
  // MIRATA: solo i giorni degli errori (riposo: anche il giorno prima; giorni di fila:
  // tutto il periodo), cosi i cambi restano pochi e vicini al problema
  const giorni = new Set();
  const aggiungi = (dstr) => dstr.startsWith(ym) && giorni.add(dstr);
  errori.forEach((e) => {
    const d = new Date(e.data + 'T12:00:00');
    aggiungi(e.data);
    d.setDate(d.getDate() - 1);
    aggiungi(dataLocaleISO(d));
    if (e._inizio && e._fine)
      for (let x = new Date(e._inizio + 'T12:00:00'); dataLocaleISO(x) <= e._fine; x.setDate(x.getDate() + 1))
        aggiungi(dataLocaleISO(x));
  });
  const velo = document.createElement('div');
  velo.className = 'finestra-velo';
  velo.innerHTML =
    '<div class="finestra-box" style="max-width:460px"><h3>Cerco le correzioni</h3><div class="finestra-testo" id="imp-cor">Preparo il mese...</div></div>';
  document.body.appendChild(velo);
  let res;
  try {
    res = await pianoRicercaCalcola(
      60,
      (x) => {
        const el = document.getElementById('imp-cor');
        if (el) el.textContent = 'Provo combinazioni: ' + Math.round(x.frazione * 100) + '%';
      },
      {
        prepara: { estesa: true, cMobili: true, cMobiliPer: new Set(errori.map((e) => e.nome)), giorni: giorni },
        motore: { pesoCambio: 2000 },
        // stesso metro del controllo di base: solo riposi e giorni di fila (con il mese
        // prima); gli altri controlli li fa la verifica finale
        costoPersona: (prep) => {
          const coda = {};
          _pianoRigheSettimane().forEach((r) => {
            const d = String(r.data).substring(0, 10);
            if (d < ym + '-01') (coda[r.collaboratore] = coda[r.collaboratore] || {})[d] = { cod: r.codice };
          });
          return (nome, mappa) => {
            const p = Object.assign({}, coda[nome] || {});
            Object.keys(mappa || {}).forEach((d) => {
              const c = String(mappa[d] || '').replace(/^[#~]/, '');
              p[d] = { cod: c || (prep.conRiempimento ? 'C' : '') };
            });
            return 300000 * _pianoControlloBase(ym, { [nome]: p }).length;
          };
        },
      },
    );
  } catch (e) {
    velo.remove();
    toastErrore('Ricerca non riuscita: ' + (e.message || e));
    return;
  }
  velo.remove();
  // stesso controllo di base prima e dopo i cambi proposti
  const mappa = (righe) => {
    const m = {};
    righe.forEach((r) => {
      if (_repartoDi(r) !== _pianoReparto() && !_pianoCopreQui(r)) return;
      (m[r.collaboratore] = m[r.collaboratore] || {})[String(r.data).substring(0, 10)] = {
        cod: r.codice,
        ini: r.ora_inizio,
        fin: r.ora_fine,
      };
    });
    return m;
  };
  const primaRighe = _pianoRigheSettimane();
  const prima = _pianoControlloBase(ym, mappa(primaRighe));
  const dopoMappa = mappa(primaRighe);
  res.cambi.forEach((c) => {
    const cod = c.dopo || (res.prep.conRiempimento ? 'C' : '');
    (dopoMappa[c.nome] = dopoMappa[c.nome] || {})[c.data] = cod ? { cod: cod } : undefined;
  });
  const dopo = _pianoControlloBase(ym, dopoMappa);
  const gg = (d) => d.substring(8, 10) + '.' + d.substring(5, 7);
  // si accetta solo se gli errori calano e non ne nasce nessuno nuovo
  // per persona e tipo: una serie di giorni di fila spezzata da un cambio puo
  // cominciare un altro giorno, ma non e un errore nuovo
  const chiave = (e) => e.nome + '|' + e.errore;
  const contaPer = (lista) => {
    const m = {};
    lista.forEach((e) => (m[chiave(e)] = (m[chiave(e)] || 0) + 1));
    return m;
  };
  const cPrima = contaPer(prima);
  const cDopo = contaPer(dopo);
  const nuoviErrori = Object.keys(cDopo)
    .filter((k) => cDopo[k] > (cPrima[k] || 0))
    .map((k) => ({ nome: k.split('|')[0], data: '', errore: k.split('|')[1] }));
  // traccia per capire una proposta scartata (console del browser)
  window._ultimaCorrezioneImport = {
    migliore: res.migliore,
    cambi: res.cambi.map((c) => c.nome + ' ' + c.data + ' ' + (c.prima || '-') + '>' + (c.dopo || '-')),
    prima: prima.length,
    dopo: dopo.length,
    nuovi: nuoviErrori.map((e) => e.nome + ' ' + e.errore),
    legge: res.prima.legge + '>' + res.dopo.legge,
    scoperti: res.prima.scoperti + '>' + res.dopo.scoperti,
  };
  // NESSUNA VIOLAZIONE NUOVA del programma per le persone toccate (controllo 05.10: la
  // proposta Rondini 9 -> S7 toglieva un riposo corto ma creava 45.6 ore nella
  // settimana, e la finestra diceva "Nessuna altra regola peggiora"): per ogni persona
  // cambiata si confrontano le violazioni per tipo prima e dopo
  const tipoDi = (msg) => {
    const i = _PIANO_TIPI_VIOLAZIONE.findIndex((t) => t[1].test(msg));
    return i < 0 ? 'altro' : _PIANO_TIPI_VIOLAZIONE[i][0];
  };
  const nuoveRegole = [];
  try {
    const toccate = [...new Set(res.cambi.map((c) => c.nome))];
    const prob = res.prep.problema;
    toccate.forEach((n) => {
      const conta = (lista) => {
        const m = {};
        lista.forEach((v) => (m[tipoDi(v.msg)] = (m[tipoDi(v.msg)] || 0) + 1));
        return m;
      };
      const pA = conta(res.prep.dettaglioPersona(n, prob.stato[n] || {}));
      const pB = conta(res.prep.dettaglioPersona(n, (res.stato || {})[n] || {}));
      Object.keys(pB).forEach((t) => {
        if (pB[t] > (pA[t] || 0)) nuoveRegole.push(n + ': ' + t);
      });
    });
  } catch (e) {
    nuoveRegole.push('controllo non riuscito (' + ((e && e.message) || e) + ')');
  }
  window._ultimaCorrezioneImport.nuoveRegole = nuoveRegole;
  // e le regole di legge del programma non devono peggiorare rispetto al file
  if (
    !res.cambi.length ||
    dopo.length >= prima.length ||
    nuoviErrori.length ||
    nuoveRegole.length ||
    res.dopo.legge > res.prima.legge ||
    res.dopo.regole > res.prima.regole ||
    (res.dopo.eccesso || 0) > (res.prima.eccesso || 0) ||
    res.dopo.scoperti > res.prima.scoperti
  ) {
    await mostraAvviso(
      'Non ho trovato correzioni sicure: ogni cambio provato avrebbe peggiorato un’altra regola o lasciato un posto scoperto. Il piano resta come nel file.\n\nI ' +
        prima.length +
        ' errori di riposo e giorni di fila restano da sistemare a mano: li trovi con Controlla le regole (menu Controlla).',
      { titolo: 'Correzioni del piano importato', ok: 'Ho capito' },
    );
    return;
  }
  const cambi = res.cambi
    .slice()
    .sort((a, b) => a.nome.localeCompare(b.nome) || a.data.localeCompare(b.data))
    .map(
      (c) =>
        '<tr><td>' +
        escP(c.nome) +
        '</td><td>' +
        gg(c.data) +
        '</td><td>' +
        escP(c.prima || (res.prep.conRiempimento ? 'C' : 'riposo')) +
        '</td><td class="fzp-dopo">' +
        escP(c.dopo || (res.prep.conRiempimento ? 'C' : 'riposo')) +
        '</td></tr>',
    )
    .join('');
  const scelta = await new Promise((fine) => {
    const v = document.createElement('div');
    v.className = 'finestra-velo';
    v.innerHTML =
      '<div class="finestra-box" role="dialog" aria-modal="true" style="width:min(720px,100%);max-height:90vh"><h3>Correzioni proposte</h3><div class="finestra-testo">Errori di riposo e giorni di fila: <b>' +
      prima.length +
      ' → ' +
      dopo.length +
      '</b> · posti scoperti: ' +
      res.prima.scoperti +
      ' → ' +
      res.dopo.scoperti +
      ' · celle che cambiano: ' +
      res.cambi.length +
      '\nNessuna altra regola peggiora. Niente cambia finché non premi Applica.</div><div class="fzp-scorri" style="max-height:46vh;margin-top:8px"><table class="fzp-tab" style="width:100%"><thead><tr><th>Collaboratore</th><th>Giorno</th><th>Nel file</th><th>Proposto</th></tr></thead><tbody>' +
      cambi +
      '</tbody></table></div><div class="finestra-pulsanti"><button type="button" class="finestra-no" data-s="">Lascia il piano del file</button><button type="button" class="finestra-ok" data-s="ok">Applica</button></div></div>';
    document.body.appendChild(v);
    v.querySelectorAll('button[data-s]').forEach((b) =>
      b.addEventListener('click', () => {
        v.remove();
        fine(b.dataset.s);
      }),
    );
  });
  if (scelta !== 'ok') {
    toast('Piano lasciato come nel file');
    return;
  }
  await _ricercaScrivi(res);
  logAzione(
    'Piano: correzioni dopo import',
    ym + ' ' + _pianoReparto() + ' · errori ' + prima.length + '>' + dopo.length,
  );
}

// RIEPILOGO DELLE VIOLAZIONI del mese aperto, per tipo (dopo l import da Excel, in
// ogni settore): una finestra con i numeri e "Mostra nel calendario", che evidenzia
// le celle come Valida regole. Conta anche la fine del mese prima (riposo fra il 31
// e l 1, giorni di fila, 4+1+1).
const _PIANO_TIPI_VIOLAZIONE = [
  ['riposo sotto il minimo fra due turni', /di riposo dopo/],
  ['troppi giorni lavorativi di fila', /giorni lavorativi consecutivi/],
  ['riposo singolo dopo 4 o più giorni (4+1+1)', /riposo singolo dopo/],
  ['troppe ore nella settimana', /lavorate nella settimana/],
  ['riposo attorno alla domenica o domeniche libere', /domenica/i],
  ['ore del mese fuori tolleranza', /ore mese/],
  ['idoneità, accompagnamento e regole del settore', /./],
];
async function pianoRiepilogoViolazioni(ym, titolo) {
  if (_pianoMeseSel !== ym) return;
  const r = _pianoCalcolaViolazioni();
  if (!r.lista.length) {
    toast('Controllo delle regole: nessuna violazione in ' + ym);
    return;
  }
  const conta = {};
  r.lista.forEach((v) => {
    const t = _PIANO_TIPI_VIOLAZIONE.find(([, re]) => re.test(v.msg));
    conta[t[0]] = (conta[t[0]] || 0) + 1;
  });
  const perPersona = {};
  r.lista.forEach((v) => (perPersona[v.nome] = (perPersona[v.nome] || 0) + 1));
  const persone = Object.keys(perPersona).length;
  const righe = _PIANO_TIPI_VIOLAZIONE.filter(([et]) => conta[et]).map(([et]) => '• ' + conta[et] + ' ' + et);
  const chi = Object.entries(perPersona)
    .sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))
    .slice(0, 8)
    .map(([n, k]) => n + ' (' + k + ')');
  const meseNome =
    ((typeof MESI_FULL !== 'undefined' && MESI_FULL[parseInt(ym.split('-')[1]) - 1]) || ym) + ' ' + ym.split('-')[0];
  const vedi = await chiediConferma(
    repartoLabel(_pianoReparto()) +
      ', ' +
      meseNome +
      ': ' +
      r.lista.length +
      (r.lista.length === 1 ? ' regola non rispettata' : ' regole non rispettate') +
      ' (' +
      persone +
      (persone === 1 ? ' persona' : ' persone') +
      '):\n' +
      righe.join('\n') +
      '\n\nPiu coinvolti: ' +
      chi.join(', ') +
      (persone > chi.length ? ' e altri ' + (persone - chi.length) : '') +
      '.\n\nCon "Mostra nel calendario" le celle si colorano in rosso e sotto compare l’elenco con nome, giorno e motivo. Il piano è stato importato com’è: il programma non sposta le celle importate.',
    { titolo: titolo || 'Controllo delle regole', ok: 'Mostra nel calendario', annulla: 'Più tardi' },
  );
  if (!vedi || _pianoMeseSel !== ym) return;
  _pianoViolCelle = r.celle;
  _pianoViolLista = r.lista.sort((a, b) => a.nome.localeCompare(b.nome) || a.giorno - b.giorno);
  if (typeof pianoCambiaTab === 'function' && _pianoTab !== 'calendario') pianoCambiaTab('calendario');
  else renderPiano();
}

// ================================================================
// AVVISI IN PAROLE (ondata 3): i messaggi delle regole restano quelli di sempre (li
// leggono Migliora, i filtri degli Avvisi, le prove), ma si MOSTRANO in italiano
// semplice, con le ore in "45 h 08 min" e la regola spiegata. Solo testo a video.
// ================================================================
// 45.13 -> "45 h 08 min", 10 -> "10 h", 0.5 -> "30 min"
function _pianoOreHM(ore) {
  const v = parseFloat(ore);
  if (!isFinite(v)) return String(ore);
  const min = Math.round(Math.abs(v) * 60);
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return (v < 0 ? '-' : '') + m + ' min';
  return (v < 0 ? '-' : '') + h + ' h' + (m ? ' ' + String(m).padStart(2, '0') + ' min' : '');
}
// regole di legge (riposi, giorni di fila, ore della settimana, domeniche): rosso.
// Le altre (ore del mese, preferenze, formazione, regole del settore): da controllare.
function _pianoViolDiLegge(msg) {
  return /di riposo dopo|giorni lavorativi consecutivi|riposo singolo dopo|lavorate nella settimana|domenica .*lavorata|domenica (\S+ )?libera:|nessuna domenica libera|riposo di .* ore/.test(
    String(msg || ''),
  );
}
function _pianoMsgSemplice(msg) {
  const m = String(msg || '');
  const hm = _pianoOreHM;
  let x;
  if ((x = m.match(/^(\d+) giorni lavorativi consecutivi \(max (\d+)\)$/)))
    return x[1] + ' giorni di lavoro di fila: al massimo se ne possono fare ' + x[2];
  if ((x = m.match(/^solo ([\d.]+)h di riposo dopo (.+?) \(min(?:imo)? ([\d.]+)h\)$/)))
    return (
      'solo ' +
      hm(x[1]) +
      ' di riposo dopo ' +
      (/^il turno/.test(x[2]) ? x[2] : 'il turno ' + x[2]) +
      ': fra due turni servono almeno ' +
      hm(x[3])
    );
  if ((x = m.match(/^riposo singolo dopo (\d+) giorni di lavoro \(vietato 4\+1\+1\)$/)))
    return (
      'un solo giorno di riposo dopo ' +
      x[1] +
      ' giorni di lavoro: dopo 4 o più giorni di lavoro servono almeno 2 giorni di riposo di fila'
    );
  if (
    (x = m.match(
      /^([\d.]+) ore \(([\d.]+) da orologio \+ ([\d.]+) notturno\) lavorate nella settimana (\S+)-(\S+) \(max ([\d.]+)( compreso il 10%| da orologio)\)$/,
    ))
  )
    return (
      hm(x[1]) +
      ' di lavoro nella settimana dal ' +
      x[4] +
      ' al ' +
      x[5] +
      ' (' +
      hm(x[2]) +
      ' di turni + ' +
      hm(x[3]) +
      ' del 10% notturno): il massimo è ' +
      hm(x[6]) +
      (x[7] === ' da orologio' ? ' di turni, senza il 10% notturno' : '')
    );
  if (
    (x = m.match(
      /^domenica (\S+) libera: riposo di ([\d.]+) ore consecutive \(minimo ([\d.]+), comprese le 23 del sabato e le 23 della domenica\)$/,
    ))
  )
    return (
      'domenica ' +
      x[1] +
      ' libera, ma con solo ' +
      hm(x[2]) +
      ' di riposo di fila: ne servono almeno ' +
      hm(x[3]) +
      ', dalle 23 del sabato alle 23 della domenica comprese'
    );
  if (
    (x = m.match(
      /^domenica (\S+) lavorata: nessun riposo di ([\d.]+) ore ne nella settimana prima ne in quella dopo \(il più lungo: prima ([\d.]+), dopo ([\d.]+) ore\)$/,
    ))
  )
    return (
      'domenica ' +
      x[1] +
      ' lavorata: serve un riposo di almeno ' +
      hm(x[2]) +
      ' di fila nella settimana prima o in quella dopo (il più lungo è di ' +
      hm(x[3]) +
      ' prima e ' +
      hm(x[4]) +
      ' dopo)'
    );
  if ((x = m.match(/^ore mese ([\d.]+)h (SOPRA il massimo|SOTTO il minimo) ([\d.]+)h \(regole tolleranza( jolly)?\)$/)))
    return (
      'ore del mese: ' +
      hm(x[1]) +
      (x[2].startsWith('SOPRA') ? ', sopra il massimo di ' : ', sotto il minimo di ') +
      hm(x[3])
    );
  if ((x = m.match(/^(\d+) giorni di lavoro nella settimana (\S+) \(preferenza: massimo (\d+) a settimana\)$/)))
    return (
      x[1] +
      ' giorni di lavoro nella settimana del ' +
      x[2] +
      ': nelle sue preferenze al massimo ' +
      x[3] +
      ' a settimana'
    );
  if (
    (x = m.match(
      /^domenica libera: (\d+) nell anno su (\d+) attese fino a questo mese \(minimo (\d+) all anno(?:, arretrato (\d+) da recuperare entro dicembre)?\): da recuperare$/,
    ))
  )
    return (
      'domeniche libere: ' +
      x[1] +
      " finora nell'anno, a questo punto dovrebbero essere " +
      x[2] +
      ' (il minimo è ' +
      x[3] +
      " all'anno)" +
      (x[4] ? ': ' + x[4] + ' da recuperare entro dicembre' : '')
    );
  if (m === 'domenica non conteggiabile come libera: il sabato finisce oltre le 23')
    return 'questa domenica non conta come libera: il turno del sabato finisce dopo le 23';
  if (m === 'turno notturno il giorno prima delle vacanze (deve essere diurno)')
    return 'turno di notte il giorno prima delle vacanze: deve essere un turno di giorno';
  if ((x = m.match(/^(\S+): non risulta formato\/idoneo per il gruppo (.*)$/)))
    return 'turno ' + x[1] + ": non risulta formato per l'area " + x[2];
  if ((x = m.match(/^preferenza solo diurni: (\S+) e notturno$/)))
    return 'turno ' + x[1] + ' di notte, ma nelle sue preferenze fa solo turni di giorno';
  if ((x = m.match(/^preferenza solo notturni: (\S+) non e notturno$/)))
    return 'turno ' + x[1] + ' di giorno, ma nelle sue preferenze fa solo turni di notte';
  if ((x = m.match(/^preferenza giorni di lavoro: (\S+) di (\S+) \(lavora solo (.*)\)$/)))
    return 'turno ' + x[1] + ' di ' + x[2] + ', ma nelle sue preferenze lavora solo ' + x[3];
  return m;
}
// riga riassuntiva per gravita: { legge, altre, html } (html = le due etichette colorate)
function _pianoRiepilogoGravita(lista) {
  const legge = (lista || []).filter((v) => _pianoViolDiLegge(v.msg)).length;
  const altre = (lista || []).length - legge;
  const chip = (n, cls, uno, molti) =>
    n ? '<span class="pavv-chip ' + cls + '">' + n + ' ' + (n === 1 ? uno : molti) + '</span>' : '';
  return {
    legge: legge,
    altre: altre,
    html:
      chip(legge, 'pavv-legge', 'problema di legge', 'problemi di legge') +
      chip(altre, 'pavv-contr', 'cosa da controllare', 'cose da controllare'),
  };
}
// una riga dell elenco: nome, giorno, regola in parole (si clicca per andare alla cella)
function _pianoRigaAvviso(nome, dataISO, etichettaGiorno, msg) {
  return (
    '<li class="' +
    (_pianoViolDiLegge(msg) ? 'pavv-l' : 'pavv-c') +
    '"' +
    (typeof _attrCella === 'function' && dataISO ? _attrCella(nome, dataISO) : '') +
    ' title="' +
    escP(msg) +
    '"><b>' +
    escP(nome) +
    '</b>' +
    (etichettaGiorno ? ' <span class="pavv-quando">' + escP(etichettaGiorno) + '</span>' : '') +
    ' <span class="pavv-cosa">' +
    escP(_pianoMsgSemplice(msg)) +
    '</span></li>'
  );
}
// elenco ordinato: prima le regole di legge, poi le altre
function _pianoElencoAvvisi(voci) {
  const l = voci.filter((v) => _pianoViolDiLegge(v.msg));
  const c = voci.filter((v) => !_pianoViolDiLegge(v.msg));
  const blocco = (titolo, arr) =>
    arr.length
      ? '<div class="pavv-gruppo">' +
        titolo +
        '</div><ul class="pavv-lista">' +
        arr.map((v) => v.html).join('') +
        '</ul>'
      : '';
  return (
    blocco('Problemi di legge: riposi, giorni di fila, ore della settimana, domeniche', l) +
    blocco('Da controllare: ore del mese, preferenze, formazione e regole del settore', c)
  );
}
function pianoAvvisiApri(btn) {
  const box = btn && btn.closest('.pavv');
  if (!box) return;
  const aperto = box.classList.toggle('aperto');
  btn.textContent = aperto ? "Nascondi l'elenco" : "Mostra l'elenco";
  btn.setAttribute('aria-expanded', aperto ? 'true' : 'false');
}
// BLOCCHI COMPATTI in Controlla le regole: un gruppo a parte, grigio (qualita del piano, non
// regola): chi, che giorno e quale buco. Si ricalcola dalle celle del mese a ogni controllo.
function _pianoHtmlBlocchi(bl) {
  if (!bl.length) return { chip: '', corpo: '' };
  const voci = bl
    .map(
      (v) =>
        '<li' +
        (typeof _attrCella === 'function' ? _attrCella(v.nome, v.celle[0]) : '') +
        ' title="' +
        escP(v.msg) +
        '"><b>' +
        escP(v.nome) +
        '</b> <span class="pavv-quando">giorno ' +
        v.giorno +
        '</span> <span class="pavv-cosa">' +
        escP(v.msg) +
        '</span></li>',
    )
    .join('');
  return {
    chip:
      '<span class="pavv-chip" style="border-color:var(--line)" title="Qualità del piano, non è una regola: la legge e i posti coperti vengono prima. Si imposta in Piano › Regole, Blocchi compatti">' +
      bl.length +
      (bl.length === 1 ? ' buco nei blocchi' : ' buchi nei blocchi') +
      '</span>',
    corpo:
      '<div class="pavv-gruppo">Qualità del piano: blocchi compatti (modello 4 lavoro + 2 liberi, al massimo 5 + 2: blocchi troppo corti, liberi soli; non è legge, la copertura viene prima)</div><ul class="pavv-lista">' +
      voci +
      '</ul>',
  };
}
// NOTE GRIGIE di Controlla le regole: chi nel mese ha le domeniche non conteggiate per le
// preferenze (_pianoDomSospesaMese). Non e una violazione: si legge, non si corregge.
// Anche le ORE sotto il minimo per le preferenze (_pianoLimitiOre: notaPreferenze).
function _pianoNoteOrePreferenze(ym) {
  const out = [];
  if (ym !== _pianoMeseSel) return out;
  const nG = _pianoUltimoGiorno(ym);
  const ore = {};
  (_pianoRighe || []).forEach((r) => {
    if (!String(r.data).startsWith(ym)) return;
    const info = _pianoCollabInfo(r.collaboratore, r.data) || {};
    ore[r.collaboratore] = (ore[r.collaboratore] || 0) + (_pianoOreDiRiga(r, parseFloat(info.percentuale) || 1) || 0);
  });
  Object.keys(ore)
    .sort((a, b) => a.localeCompare(b))
    .forEach((n) => {
      const lim = _pianoLimitiOre(n, nG);
      if (lim.notaPreferenze && ore[n] < lim.minPreferenze) out.push({ nome: n, nota: lim.notaPreferenze });
    });
  return out;
}
function _pianoHtmlDomSospese(ym) {
  const righe = [];
  if (_pianoRegolaVal('domeniche_libere_anno') != null) {
    const nomi = [...new Set((_pianoRighe || []).map((r) => r.collaboratore))].sort((a, b) => a.localeCompare(b));
    nomi.forEach((n) => {
      const v = _pianoDomSospesaMese(n, ym);
      if (v) righe.push('<b>' + escP(n) + '</b>: ' + escP(v.nota));
    });
  }
  _pianoNoteOrePreferenze(ym).forEach((x) => righe.push('<b>' + escP(x.nome) + '</b>: ' + escP(x.nota)));
  return righe.length
    ? '<div class="pavv-dom-sospese" style="color:var(--muted);font-size:var(--fs-sm,.8125rem);margin-top:4px">' +
        righe.join('<br>') +
        '</div>'
    : '';
}
function _pianoRenderViolazioni() {
  const el = document.getElementById('piano-violazioni');
  if (!el || _pianoViolLista === null) return;
  let bl = [];
  try {
    bl = _pianoBlocchiMese();
  } catch (e) {}
  const hb = _pianoHtmlBlocchi(bl);
  try {
    const hf = _pianoHtmlFasce(_pianoFasceMese());
    hb.chip += hf.chip;
    hb.corpo += hf.corpo;
  } catch (e) {}
  let hs = '';
  try {
    hs = _pianoHtmlDomSospese(_pianoMeseSel);
  } catch (e) {}
  if (!_pianoViolLista.length) {
    el.innerHTML =
      '<div class="pavv pavv-ok"><div class="pavv-riga"><i class="icx icx-check"></i><span class="pavv-tit">Controllo delle regole:</span> nessun problema nel mese.' +
      (hb.chip
        ? hb.chip +
          '<button type="button" class="btn-act pavv-apri" aria-expanded="false" onclick="pianoAvvisiApri(this)">Mostra l\'elenco</button></div><div class="pavv-corpo">' +
          hb.corpo
        : '') +
      '</div>' +
      hs +
      '</div>';
    return;
  }
  const rg = _pianoRiepilogoGravita(_pianoViolLista);
  const voci = _pianoViolLista.map((v) => ({
    msg: v.msg,
    html: _pianoRigaAvviso(
      v.nome,
      v.giorno ? _pianoMeseSel + '-' + String(v.giorno).padStart(2, '0') : '',
      v.giorno ? 'giorno ' + v.giorno : 'nel mese',
      v.msg,
    ),
  }));
  el.innerHTML =
    '<div class="pavv ' +
    (rg.legge ? 'pavv-grave' : 'pavv-medio') +
    '"><div class="pavv-riga"><i class="icx icx-avviso"></i><span class="pavv-tit">Controllo delle regole:</span>' +
    rg.html +
    hb.chip +
    '<span class="pavv-nota">celle in rosso nel calendario</span><button type="button" class="btn-act pavv-apri" aria-expanded="false" onclick="pianoAvvisiApri(this)">Mostra l\'elenco</button></div><div class="pavv-corpo">' +
    _pianoElencoAvvisi(voci) +
    hb.corpo +
    '</div>' +
    hs +
    '</div>';
}

// ================================================================
// FASE 2 · GENERA BOZZA (euristica istantanea, non il solver)
// Riempie i fabbisogni del mese rispettando: riposo 11h, max
// consecutivi, idoneità storica (gruppi già fatti), equità ore.
// Le celle esistenti (V, protette, malattie Diario) non si toccano.
// ================================================================
async function completaConCoperture() {
  if (!_pianoAzioneAutoConsentita('genera')) return; // azione automatica: permesso apposito
  if (!puoGestirePiano()) return;
  const chi = collaboratoriCache
    .filter((c) => c.attivo !== false && _pianoAppartieneAlReparto(c) && _pianoCoperturaCfg(c))
    .map((c) => c.nome + ' (' + repartoLabel(_repartoDi(c)) + ')');
  if (!chi.length) {
    toast('Nessun collaboratore abilitato a coprire in questo settore');
    return;
  }
  if (
    !(await chiediConferma(
      'Tappo i buchi rimasti di ' +
        meseInParole(_pianoMeseSel, true) +
        ' usando chi copre da altri settori:\n\n' +
        chi.map((x) => '\u2022 ' + x).join('\n') +
        '\n\nI turni già inseriti non vengono toccati. Fallo DOPO aver generato i piani dei loro reparti, così si vede chi è davvero libero.',
    ))
  )
    return;
  await generaBozzaPiano(true);
}
// usaCoperture = false (predefinito): riempie SOLO con i collaboratori del
// reparto, cosi' l'ordine con cui generi i piani non toglie nessuno al suo
// settore d'origine. Con true (bottone "Completa con coperture") si tappano i
// buchi rimasti usando chi e' abilitato a coprire da altri settori.
// IDONEITA "STATICA" di una persona per un turno in un giorno, cioe quello che non
// dipende dal resto del piano: preferenze (solo diurni, turni bloccati), regole
// "chi fa cosa", settori del collaboratore o, se non sono impostati, i gruppi
// gia fatti (storia), regole di gruppo, mappature per funzione. La usano la bozza
// e la ricerca sul piano: stesso criterio. idoneita = { nome: Set(gruppi fatti) }.
// dstr (facoltativo): il giorno, per chi cambia funzione da una data (js/piano-impiego.js)
function _pianoIdoneoStatico(n, t, dowG, idoneita, dstr) {
  // motore unico (PianoRegole.idoneita): stessi passi per bozza, proposte, a mano e
  // "Chi puo fare cosa"; qui la storia e quella passata dalla bozza (gruppi gia fatti)
  return PianoRegole.idoneita(
    _pianoCollabInfo(n, dstr) || {},
    t,
    _pianoCtxIdoneita({
      dow: dowG,
      storiaDi: () => (idoneita ? idoneita[n] || new Set() : null),
      storiaSconosciutaPassa: false,
    }),
  ).ok;
}
// opz (facoltativo): { blocchi: true } = bozza a blocchi (js/piano-blocchi.js: prima lo schema
// lavoro/riposo di ognuno, poi i turni dentro lo schema); { secondiSchema } tempo dello schema
// UNA BOZZA ALLA VOLTA (controllo 23/10/2026, D2): una seconda bozza partita mentre la prima
// lavora (doppio clic) cancellava le C e riapplicava le vacanze sotto la prima
let _pianoBozzaInCorso = false;
async function generaBozzaPiano(usaCoperture, opz) {
  if (_pianoBozzaInCorso) {
    if (!window._pianoAutoInCorso) toastErrore('Una bozza è già in preparazione su questo PC: aspetta che finisca.');
    return;
  }
  _pianoBozzaInCorso = true;
  try {
    return await _generaBozzaPianoEsegui(usaCoperture, opz);
  } finally {
    _pianoBozzaInCorso = false;
  }
}
async function _generaBozzaPianoEsegui(usaCoperture, opz) {
  opz = opz || {};
  // GENERAZIONE AUTOMATICA (js/piano-auto.js): niente domande e niente messaggi,
  // il risultato va nel resoconto; i permessi li controlla il database
  // (lasciapassare limitato al mese e al settore prenotati)
  const auto = window._pianoAutoInCorso || null;
  if (!auto) {
    if (!_pianoAzioneAutoConsentita('genera')) return; // azione automatica: permesso apposito
    if (!puoGestirePiano()) return;
  }
  _pianoUndoSnap((usaCoperture ? 'coperture ' : 'genera bozza ') + _pianoMeseSel);
  const ym = _pianoMeseSel;
  await _pianoCaricaDomAnno(ym, _pianoReparto()).catch(() => {});
  const domAnnoB = _pianoDomAnnoDi(ym);
  // SCHEMA A BLOCCHI (js/piano-blocchi.js, facoltativo): si calcola dopo le vacanze, vedi candidatoOk
  let schemaB = null;
  const nGiorni = _pianoUltimoGiorno(ym);
  // PAUSE (15/10/2026): la bozza lascia respirare la pagina ogni ~40 ms (prima restava ferma
  // fino a 60 secondi). Le pause non cambiano nessuna scelta: stessa bozza, cella per cella.
  let tPausaB = Date.now();
  const pausaB = async () => {
    // Ferma di Prepara il mese (piano-core.js, D6): si esce alla pausa, prima della conferma
    // anche Ferma di Prepara più mesi (auto.mesi, D-N2): si esce alla pausa e il mese torna com era
    if (window._pianoBozzaFerma && (!auto || auto.mesi)) {
      const eF = new Error('Prepara il mese fermato');
      eF.pianoFermata = true;
      throw eF;
    }
    if (Date.now() - tPausaB < 40) return;
    await pianoCedi();
    tPausaB = Date.now();
  };
  const da = ym + '-01';
  const a = ym + '-' + String(nGiorni).padStart(2, '0');
  const fabb =
    (await secGet(
      'piano_fabbisogni?data=gte.' + da + '&data=lte.' + a + '&reparto_dip=eq.' + _pianoReparto() + '&limit=3000',
    )) || [];
  if (!fabb.length) {
    if (auto) {
      auto.bozza = { saltata: 'nessun fabbisogno configurato per il mese' };
      return;
    }
    toast('Nessun fabbisogno configurato per questo mese: la bozza non sa cosa riempire');
    return;
  }
  // GIORNI CHIUSI (gia' passati): la bozza non li tocca, ne' cancellando ne'
  // assegnando. Prima cancellava e riempiva anche il passato senza motivo.
  const giorniChiusi = new Set();
  for (let g = 1; g <= nGiorni; g++) {
    const dstrG = ym + '-' + String(g).padStart(2, '0');
    if (_pianoGiornoBloccato(dstrG) && !_pianoGiornoSbloccato(dstrG)) giorniChiusi.add(g);
  }
  if (giorniChiusi.size === nGiorni) {
    toastErrore('Tutti i giorni di ' + ym + ' sono chiusi: niente da generare');
    return;
  }
  let primoApertoG = 1;
  while (giorniChiusi.has(primoApertoG)) primoApertoG++;
  // le C di RIEMPIMENTO generate da una bozza precedente si tolgono e si
  // rimettono alla fine: così rigenerare non trova i giorni "occupati". Solo nei
  // giorni APERTI, a tratti: con un giorno passato sbloccato (es. il 3, oggi il 10) i
  // giorni chiusi in mezzo restano com erano (prima si cancellava dal primo giorno
  // aperto a fine mese e le C dei giorni chiusi sparivano: il riempimento li salta)
  // COMPLETA CON COPERTURE: tappa solo i buchi rimasti, senza rifare pulizia e vacanze
  // (prima le riapplicava: le C e le WD attorno alle vacanze tornavano sopra i turni gia
  // sistemati da bozza e Migliora e gli scoperti risalivano, prova 08/10: da 7 a 18)
  for (let g = primoApertoG; g <= nGiorni && !usaCoperture; g++) {
    if (giorniChiusi.has(g)) continue;
    let g2 = g;
    while (g2 + 1 <= nGiorni && !giorniChiusi.has(g2 + 1)) g2++;
    await secDel(
      'piano',
      'data=gte.' +
        ym +
        '-' +
        String(g).padStart(2, '0') +
        '&data=lte.' +
        ym +
        '-' +
        String(g2).padStart(2, '0') +
        '&reparto_dip=eq.' +
        _pianoReparto() +
        '&codice=eq.C&generato=eq.true&protetto=eq.false',
    );
    g = g2;
  }
  // Step 0 come Turnivo: prima le vacanze (V protette + C + WD)
  window._pianoBozzaFase = 'Vacanze e congedi del mese…';
  if (!usaCoperture) await _applicaVacanzeMese(false);
  window._pianoBozzaFase = 'Assegno i turni…';
  // ricarico includendo le celle degli ALTRI reparti dei multi-reparto
  // (stessa funzione scalabile di renderPiano)
  _pianoRighe = await _pianoCaricaMeseSettore(da, a, _pianoReparto());
  // BOZZA A BLOCCHI: lo schema legge le vacanze appena scritte; se non riesce, la bozza di sempre
  if (opz.blocchi && !usaCoperture && typeof pianoSchemaBlocchi === 'function') {
    try {
      const sch = await pianoSchemaBlocchi({ secondi: opz.secondiSchema });
      schemaB = { cella: sch.cella, libero: false, info: sch.info };
      window._pianoUltimoSchema = sch.cella;
    } catch (e) {
      console.error('[schema a blocchi]', e);
      schemaB = null;
    }
    _pianoRighe = await _pianoCaricaMeseSettore(da, a, _pianoReparto());
  }
  const { maxCons, minRiposo } = _pianoLimitiLegge();
  // storia per idoneità (chi ha già fatto quel gruppo) e familiarità:
  // tutte le assegnazioni passate del settore (le più recenti prima)
  const storia =
    (await secGet('piano?data=lt.' + da + '&reparto_dip=eq.' + _pianoReparto() + '&order=data.desc&limit=20000')) || [];
  const storiaFino = _pianoStoriaFino(ym);
  const idoneita = {}; // nome -> Set(gruppi)
  const familiarita = {}; // nome|codice -> n
  storia.concat(_pianoRighe).forEach((r) => {
    const t = _pianoTurnoInfo(r.codice);
    if (!t) return;
    (idoneita[r.collaboratore] = idoneita[r.collaboratore] || new Set()).add(t.gruppo);
    // chi fa di solito quel turno: solo dai mesi veri (le celle del mese aperto come prima)
    if (r.data >= storiaFino && r.data < da) return;
    familiarita[r.collaboratore + '|' + r.codice] = (familiarita[r.collaboratore + '|' + r.codice] || 0) + 1;
  });
  // malattie, congedi non pagati e giorni dopo la fine del rapporto: non assegnabili
  await pausaB();
  const malattie = Object.assign(_pianoMalattieMese(ym), _pianoAssenzeMese(ym), _pianoCnpMese(ym), _pianoFineMese(ym));
  const soloAssenza = {};
  {
    const altre = Object.assign({}, _pianoMalattieMese(ym), _pianoCnpMese(ym), _pianoFineMese(ym));
    Object.keys(_pianoAssenzeMese(ym)).forEach((k) => {
      if (!altre[k]) soloAssenza[k] = true;
    });
  }
  // solo le malattie del Diario (nome minuscolo|data): nei giorni vuoti diventano M
  const malDiario = {};
  Object.keys(_pianoMalattieMese(ym)).forEach((k) => {
    const i = k.lastIndexOf('|');
    if (!_pianoFineMese(ym)[k]) malDiario[k.substring(0, i).toLowerCase() + '|' + k.substring(i + 1)] = true;
  });
  // VACANZE di chi viene da un altro settore (coperture): le scrive il suo settore, ma qui
  // valgono anche se il suo piano non e ancora generato (mai coperture in vacanza)
  try {
    const anno = parseInt(ym.substring(0, 4));
    const altri = new Set(
      collaboratoriCache
        .filter((c) => c.attivo !== false && _pianoAppartieneAlReparto(c) && _repartoDi(c) !== _pianoReparto())
        .map((c) => c.nome),
    );
    if (altri.size && typeof _vacGiorni === 'function') {
      const vacAltri =
        (await secGet('piano_vacanze?anno=in.(' + (anno - 1) + ',' + anno + ',' + (anno + 1) + ')&limit=6000')) || [];
      vacAltri.forEach((v) => {
        if (!altri.has(v.collaboratore) || !v.confermata) return;
        _vacGiorni(v, anno).forEach((d) => {
          if (String(d).startsWith(ym)) malattie[v.collaboratore + '|' + d] = true;
        });
      });
    }
  } catch (e) {}
  const ndDiario = _pianoNdMese(ym);
  // stato griglia: esistenti + assegnazioni della bozza
  await pausaB();
  const cella = {}; // 'nome|g' -> codice
  const rigaDi = {}; // 'nome|g' -> riga (per sostituire i segnaposto WD)
  // giorni passati in un ALTRO settore: la persona e occupata (non si assegna,
  // contano per ore e riposi) ma NON copre i posti di questo settore, anche se
  // la sigla e uguale (al Valet ci sono R23 e C15 come agli Slots)
  const altroSettore = {}; // 'nome|g' -> true
  _pianoRighe.forEach((r) => {
    const k = r.collaboratore + '|' + parseInt(r.data.split('-')[2]);
    cella[k] = r.codice;
    rigaDi[k] = r;
    // la sigla e di un altro settore, o e l allievo in formazione (in piu, non copre un posto)
    if (!_pianoCopreFabbisogno(r)) altroSettore[k] = true;
  });
  const nomiCellaSet = new Set(_pianoRighe.map((r) => r.collaboratore)); // completata con i nomi del settore piu sotto
  const oreMese = {}; // equità: ore gia' nel mese, turni E codici speciali (V, M, CGF...)
  Object.keys(cella).forEach((k) => {
    const nomeK = k.substring(0, k.lastIndexOf('|'));
    const t = _pianoTurnoInfo(cella[k]);
    if (t) oreMese[nomeK] = (oreMese[nomeK] || 0) + (parseFloat(t.durata_ore) || 0);
    else {
      // vacanze, malattie, CGF valgono ore: chi ha 10 giorni di V non deve
      // ricevere turni fino all'obiettivo pieno (validatore e calendario li contano)
      const cs = _pianoCodiceInfo(cella[k]);
      if (cs)
        oreMese[nomeK] =
          (oreMese[nomeK] || 0) +
          _pianoOreSpecialeDelGiorno(
            rigaDi[k] || { codice: cella[k] },
            cs,
            _pianoCollabInfo(nomeK, rigaDi[k] && rigaDi[k].data) || {},
          );
    }
  });
  await pausaB();
  const nomi = collaboratoriCache.filter((c) => c.attivo !== false && _pianoAppartieneAlReparto(c)).map((c) => c.nome);
  nomi.forEach((n) => nomiCellaSet.add(n));
  const nomiCella = [...nomiCellaSet];
  // OBIETTIVO ORE mensile (come la tolleranza ore del solver Turnivo):
  // giorni/7 × ore settimanali × percentuale, corretto col saldo cumulato
  // dei mesi precedenti (jolly: l 80%, senza saldo). Prima i fissi fino al loro
  // obiettivo, poi i jolly fino all 80%; fra pari, chi e piu LONTANO dall obiettivo.
  await _pianoAggiornaYtd(nomi);
  await _pianoCaricaOreMese(_pianoMeseSel);
  const obiettivo = {};
  nomi.forEach((n) => {
    const pct = _pianoPercMese(n, ym);
    obiettivo[n] = _pianoObiettivoConSaldo(n, (_pianoGgDovuti(n, ym) / 7) * _pianoOreSett * pct, nGiorni);
  });
  // FESTIVI LAVORATI IN QUESTO MESE: il loro CGF si scrive alla fine della bozza, ma le sue ore si
  // tengono da parte. Si conta dalle celle di adesso (un turno spostato si porta dietro la riserva)
  // e solo i CGF che si potranno scrivere: credito rimasto e massimo al mese
  const oreConRiserva = (n, festivoInPiu) => (oreMese[n] || 0) + (cgfDaScrivere ? cgfDaScrivere(n, festivoInPiu) : 0);
  let cgfDaScrivere = null; // pronta quando si conoscono i CGF arretrati
  const gapOre = (n) => (obiettivo[n] || 0) - oreConRiserva(n);
  // GIORNI GARANTITI (Fase 2 Tavoli, 19/11/2026): giorni JS in cui la persona ha la precedenza
  // (es. i jolly con venerdi, sabato e domenica sicuri); il resto come sempre
  const garantitoIl = (n, dowG) => {
    const v = String((_pianoCollabInfo(n) || {}).giorni_garantiti || '').trim();
    if (!v) return false;
    return v
      .split(',')
      .map((x) => parseInt(x))
      .map((x) => (x === 7 ? 0 : x))
      .includes(dowG);
  };
  // WEEKEND LIBERI (regola massimo_weekend_liberi): la domenica, se i liberi del weekend sono
  // troppi, lavora prima chi era libero il sabato (fissi pianificati, non in vacanza)
  const regWeekend = (pianoRegoleGruppoCache || []).find(
    (rg) =>
      rg.attivo !== false &&
      _repartoDi(rg) === _pianoReparto() &&
      String(rg.tipo_regola || '').toLowerCase() === 'massimo_weekend_liberi',
  );
  const scalaWeekend = regWeekend ? _pianoWeekendScala(regWeekend.valore) : [];
  const personeWeekend = scalaWeekend.length ? new Set(_pianoWeekendPersone(_pianoReparto()).map((c) => c.nome)) : null;
  const liberiWeekendDi = (g) => {
    if (!personeWeekend || g < 2) return null;
    const dom = ym + '-' + String(g).padStart(2, '0');
    if (new Date(dom + 'T12:00:00').getDay() !== 0) return null;
    // in vacanza nella settimana (lunedi-domenica, nei giorni del mese)
    const inV = new Set();
    personeWeekend.forEach((n) => {
      for (let k = g - 6; k <= g; k++) if (String(cella[n + '|' + k] || '').toUpperCase() === 'V') inV.add(n);
    });
    const max = _pianoWeekendMax(scalaWeekend, [...personeWeekend].filter((n) => inV.has(n)).length);
    if (max == null) return null;
    const libero = (c) => !_pianoIsLavoro(c) && !PIANO_CODICI_ASSENZA_WE.includes(String(c || '').toUpperCase());
    const liberi = [...personeWeekend].filter(
      (n) => !inV.has(n) && libero(cella[n + '|' + (g - 1)]) && libero(cella[n + '|' + g]),
    );
    return { max: max, liberi: new Set(liberi) };
  };
  // BORDO DEL MESE (controllo completo 05.10): la fine del mese prima (giorni 0, -1...)
  // e l inizio del mese dopo gia pianificato (nGiorni+1...) contano per giorni di fila,
  // riposo minimo e 4+1+1. Prima la bozza si fermava al giorno 1 e all ultimo: l 1.11
  // un L1 alle 06:00 dopo un S7 finito alle 04:10 del 31.10, serie di 8 giorni.
  const primoG = new Date(ym + '-01T12:00:00');
  const dataDiG = (g) => {
    const d = new Date(primoG);
    d.setDate(d.getDate() + g - 1);
    return dataLocaleISO(d);
  };
  const bordoRiga = {}; // 'nome|g' (g <= 0 o > nGiorni) -> riga
  (window._pianoRigheBordo || []).forEach((r) => {
    const g = 1 + Math.round((new Date(String(r.data).substring(0, 10) + 'T12:00:00') - primoG) / 86400000);
    if (g >= 1 && g <= nGiorni) return;
    bordoRiga[r.collaboratore + '|' + g] = r;
  });
  const codDi = (nome, g) =>
    g >= 1 && g <= nGiorni ? cella[nome + '|' + g] || '' : (bordoRiga[nome + '|' + g] || {}).codice || '';
  // la cella come riga (orari veri): quella letta se e la stessa, altrimenti codice e data
  const rigaCella = (nome, g) => {
    if (g < 1 || g > nGiorni) return bordoRiga[nome + '|' + g] || { codice: '', data: dataDiG(g) };
    const k = nome + '|' + g;
    const r = rigaDi[k];
    return r && r.codice === cella[k] ? r : { codice: cella[k] || '', data: dataDiG(g) };
  };
  // i WD sono giorni di lavoro gia decisi (attorno alle vacanze): contano nei giorni di
  // fila, altrimenti la bozza riempie i giorni prima e il WD resta senza turno
  const lavoroOWd = (c) => c === 'WD' || _pianoIsLavoro(c);
  const consecPrima = (nome, g) => {
    let n = 0;
    for (let k = g - 1; k >= -13 && lavoroOWd(codDi(nome, k)); k--) n++;
    return n;
  };
  const consecDopo = (nome, g) => {
    let n = 0;
    for (let k = g + 1; k <= nGiorni + 14 && lavoroOWd(codDi(nome, k)); k++) n++;
    return n;
  };
  const riposoOk = (nome, g, t) => {
    const qui = { codice: t.codice, data: dataDiG(g) };
    // verso il giorno prima e verso il giorno dopo (gia scritto, anche nel mese dopo)
    for (const [x, y] of [
      [rigaCella(nome, g - 1), qui],
      [qui, rigaCella(nome, g + 1)],
    ]) {
      if (!_pianoIsLavoro(x.codice) || !_pianoIsLavoro(y.codice)) continue;
      const ore = _pianoRiposoOreTra(x, y);
      if (ore != null && ore < minRiposo - 0.001) return false;
    }
    return true;
  };
  // fabbisogno per giorno
  await pausaB();
  const fabbG = {}; // g -> [{codice, quantita}]
  fabb.forEach((f) => {
    const g = parseInt(f.data.split('-')[2]);
    (fabbG[g] = fabbG[g] || []).push(f);
  });
  const nuove = [];
  const sostituzioniWd = [];
  const scoperti = [];
  const scopertiObj = []; // posti scoperti da provare a riparare spostando un turno
  const assegnatiRun = new Set(); // 'nome|g' assegnati da QUESTA bozza (spostabili)
  const wdIniziali = new Set(); // 'nome|g' con WD all inizio (giorni di lavoro obbligatori)
  // regole di preferenza lette UNA volta (Si/No) e contatori sul mese
  // blocchi di giorno e di notte (regola blocchi_giorno_notte): chi puo fare tutte e due le fasce
  const fasceB = _pianoFasceAttive();
  const fasceAlt = {};
  if (fasceB) nomi.forEach((n) => (fasceAlt[n] = !_pianoBlocchiEsente(n) && _pianoFasceAlterna(n)));
  const regSi = (nome) => {
    const v = _pianoRegolaVal(nome);
    return v == null ? false : String(v).toUpperCase() === 'TRUE';
  };
  // blocco di lavoro preferito e riposo preferito (modello 4+2 / 5+2, _pianoBlocchiParam)
  const parBlB = _pianoBlocchiParam();
  const patternLavoro = parseInt(_pianoRegolaOPred('pattern_lavoro')) || 99;
  const riposoPreferito = parBlB.riposoMin || 2;
  // TURNO PREFERITO di chi ha la spunta "Preferisce L1" (scheda del collaboratore): le sigle
  // vengono dall impostazione del piano turno_preferito_sigle, per settore (senza: L1 delle
  // Slots, come prima che fosse un impostazione)
  const turniPrefL1 = new Set(
    String(_pianoRegolaVal('turno_preferito_sigle') == null ? 'L1' : _pianoRegolaVal('turno_preferito_sigle'))
      .split(',')
      .map((x) => x.trim().toUpperCase())
      .filter(Boolean),
  );
  const prefRangeB = typeof _ricercaPreferitoRange === 'function' ? _ricercaPreferitoRange(nomi, storia, ym) : {};
  const contaTipo = (n, tipo) => {
    let k = 0;
    for (let d = 1; d <= nGiorni; d++) {
      const tt = _pianoTurnoInfo(cella[n + '|' + d] || '');
      if (tt && tt.tipo === tipo) k++;
    }
    return k;
  };
  const contaDomeniche = (n) => {
    let k = 0;
    for (let d = 1; d <= nGiorni; d++) {
      if (new Date(ym + '-' + String(d).padStart(2, '0') + 'T12:00:00').getDay() !== 0) continue;
      if (_pianoIsLavoro(cella[n + '|' + d] || '')) k++; // anche JG, U, corsi: domenica lavorata
    }
    return k;
  };
  // livello di Formazione di ogni persona (regole di livello), calcolato una volta
  const _livCache = {};
  const livelloDi = (x) =>
    x in _livCache ? _livCache[x] : (_livCache[x] = _pianoLivelloNelSettore(_pianoCollabInfo(x)));
  const nomiLv = [...new Set(nomi.concat(nomiCella))]; // chi puo avere turni nel settore (anche coperture)
  // contatori per le regole di gruppo (limite/minimo funzione per giorno/mese)
  const contaGiornoFz = {}; // gruppo|FZ|g -> n assegnati
  const contaGiornoTot = {}; // gruppo|g -> n assegnati (per accompagnamento)
  const collabMeseFz = {}; // gruppo|FZ -> Set(nomi)
  const turniMeseP = {}; // gruppo|nome|FZ -> turni della persona nel gruppo nel mese (limite a testa)
  // regola COORDINATORI del settore (se c e): chi preferire in apertura e chiusura
  const regCoord = typeof _pianoRegolaCoordinatori === 'function' ? _pianoRegolaCoordinatori(_pianoReparto()) : null;
  const coordSet = new Set(regCoord ? regCoord.nomi : []);
  // un turno assegnato o tolto aggiorna i contatori del suo gruppo e di "*" (le regole
  // con gruppo "tutti" contano ogni gruppo del settore)
  // funzione di una persona il giorno g del mese (g puo uscire dal mese): memoria per persona,
  // giorno per giorno solo per chi la cambia da una data dentro il mese
  const _fzMemo = {};
  const funzioneIl = (nomeC, g) => {
    if (!(nomeC in _fzMemo))
      _fzMemo[nomeC] =
        typeof pianoImpiegoCambiaNelMese === 'function' && pianoImpiegoCambiaNelMese(nomeC, ym)
          ? null
          : String((_pianoCollabInfo(nomeC, ym) || {}).funzione || '').toUpperCase();
    if (_fzMemo[nomeC] != null) return _fzMemo[nomeC];
    const gg = Math.min(Math.max(parseInt(g) || 1, 1), nGiorni);
    return String((_pianoCollabInfo(nomeC, ym + '-' + String(gg).padStart(2, '0')) || {}).funzione || '').toUpperCase();
  };
  const registraAssegnazione = (nomeC, codiceT, giorno) => {
    const tt = _pianoTurnoInfo(codiceT);
    if (!tt) return;
    const fzC = funzioneIl(nomeC, giorno);
    for (const gr of [(tt.gruppo || '').toUpperCase(), '*']) {
      contaGiornoFz[gr + '|' + fzC + '|' + giorno] = (contaGiornoFz[gr + '|' + fzC + '|' + giorno] || 0) + 1;
      contaGiornoTot[gr + '|' + giorno] = (contaGiornoTot[gr + '|' + giorno] || 0) + 1;
      (collabMeseFz[gr + '|' + fzC] = collabMeseFz[gr + '|' + fzC] || new Set()).add(nomeC);
      if (giorno >= 1 && giorno <= nGiorni)
        turniMeseP[gr + '|' + nomeC + '|' + fzC] = (turniMeseP[gr + '|' + nomeC + '|' + fzC] || 0) + 1;
    }
  };
  const togliAssegnazione = (nomeC, codiceT, giorno) => {
    const tt = _pianoTurnoInfo(codiceT);
    if (!tt) return;
    const fzC = funzioneIl(nomeC, giorno);
    for (const gr of [(tt.gruppo || '').toUpperCase(), '*']) {
      contaGiornoFz[gr + '|' + fzC + '|' + giorno] = Math.max(
        0,
        (contaGiornoFz[gr + '|' + fzC + '|' + giorno] || 0) - 1,
      );
      contaGiornoTot[gr + '|' + giorno] = Math.max(0, (contaGiornoTot[gr + '|' + giorno] || 0) - 1);
      if (giorno >= 1 && giorno <= nGiorni)
        turniMeseP[gr + '|' + nomeC + '|' + fzC] = Math.max(0, (turniMeseP[gr + '|' + nomeC + '|' + fzC] || 0) - 1);
    }
  };
  Object.keys(cella).forEach((k) => {
    if (altroSettore[k]) return; // non copre i posti di questo settore
    const [nomeK, gK] = [k.substring(0, k.lastIndexOf('|')), parseInt(k.substring(k.lastIndexOf('|') + 1))];
    registraAssegnazione(nomeK, cella[k], gK);
  });
  // ===== PRENOTAZIONI PRIMA DEI TURNI =====
  // Come le vacanze: i giorni che spettano si fissano PRIMA di distribuire i
  // turni, altrimenti la bozza li occupa e il diritto salta.
  // 1) COMPLEANNO: congedo C con la nota, per tutti (anche chi lavora in due
  //    settori: la cella e' una sola e si vede in entrambi i piani)
  await pausaB();
  const compleanni = {}; // nome|g -> true
  const annoBozza = ym.split('-')[0];
  const fabbTot = {}; // g -> posti richiesti (per scegliere i giorni di recupero)
  Object.keys(fabbG).forEach((g) => (fabbTot[g] = fabbG[g].reduce((a, f) => a + (parseInt(f.quantita) || 0), 0)));
  nomi.forEach((n) => {
    const infoN = _pianoCollabInfo(n) || {};
    const md = infoN.data_nascita ? String(infoN.data_nascita).substring(5, 10) : '';
    if (!md || md.substring(0, 2) !== ym.substring(5, 7)) return;
    const g = parseInt(md.substring(3, 5));
    if (!g || g > nGiorni) return;
    compleanni[n + '|' + g] = true;
    const dstrG = ym + '-' + String(g).padStart(2, '0');
    if (giorniChiusi.has(g) || cella[n + '|' + g] || malattie[n + '|' + dstrG]) return;
    cella[n + '|' + g] = 'C';
    nuove.push({
      collaboratore: n,
      data: dstrG,
      codice: 'C',
      protetto: false,
      generato: true,
      commento: 'Compleanno',
      reparto_dip: _pianoReparto(),
    });
  });
  // 2) CGF ARRETRATI: recuperi maturati nei mesi (e nell'anno) precedenti e
  //    non ancora goduti, con la contabilita' unica e le regole cgf_*
  await pausaB();
  await _pianoCaricaCgfRiporto(annoBozza);
  // solo i mesi PRIMA di questo: il mese si legge dalla griglia, il futuro mai
  const righeCgf = (await _pianoCaricaRigheCgf(annoBozza, da)).filter((r) => !String(r.data).startsWith(ym));
  const nomiCgf = nomi.filter((n) => _pianoMaturaCgf(_pianoCollabInfo(n)));
  const contoCgf = _pianoContabilitaCgf(righeCgf, nomiCgf, annoBozza, da);
  const daCancellareCgf = []; // CGF generati che non spettano piu' (festivo saltato per malattia)
  const festiviCgf = _pianoFestiviCgfSet();
  let nCgfAuto = 0;
  const ctxCgf = {
    ym: ym,
    nGiorni: nGiorni,
    // con lo schema a blocchi i recuperi vanno nei giorni di riposo dello schema
    cella: schemaB
      ? new Proxy(cella, {
          get: (o, k) => o[k] || (schemaB.cella[k] && schemaB.cella[k] !== 'R' ? 'L' : undefined),
        })
      : cella,
    malattie: malattie,
    compleanni: compleanni,
    fabbTot: fabbTot,
    chiusi: giorniChiusi,
  };
  // ORE DEI CGF (31/12/2026): contano nelle ore del mese appena scritti, altrimenti a fine bozza chi
  // ha un CGF supera il massimo
  const oreCgf = (n) =>
    _pianoOreSpecialeDelGiorno(
      { codice: 'CGF', collaboratore: n, data: ym + '-01' },
      _pianoCodiceInfo('CGF'),
      _pianoCollabInfo(n) || {},
    ) || 0;
  const giorniFestivi = [];
  for (let g = 1; g <= nGiorni; g++) if (festiviCgf.has(ym + '-' + String(g).padStart(2, '0'))) giorniFestivi.push(g);
  const maxCgfMese = parseInt(_pianoRegolaVal('cgf_max_mese'));
  cgfDaScrivere = (n, festivoInPiu) => {
    if (!giorniFestivi.length || !contoCgf[n]) return 0;
    let lavorati = festivoInPiu ? 1 : 0;
    giorniFestivi.forEach((g) => {
      const c = cella[n + '|' + g];
      if (c && _pianoTurnoInfo(c) && !malattie[n + '|' + ym + '-' + String(g).padStart(2, '0')]) lavorati++;
    });
    if (!lavorati) return 0;
    let scritti = 0;
    for (let g = 1; g <= nGiorni; g++) if (cella[n + '|' + g] === 'CGF') scritti++;
    const posto = maxCgfMese > 0 ? Math.max(0, maxCgfMese - scritti) : 99;
    return Math.min(Math.max(0, contoCgf[n].resta + lavorati - scritti), posto, lavorati) * oreCgf(n);
  };
  const scriviCgf = (n, giorni) => {
    giorni.forEach((g) => {
      oreMese[n] = (oreMese[n] || 0) + oreCgf(n);
      nuove.push({
        collaboratore: n,
        data: ym + '-' + String(g).padStart(2, '0'),
        codice: 'CGF',
        protetto: false,
        generato: true,
        reparto_dip: _pianoReparto(),
      });
      nCgfAuto++;
    });
  };
  nomiCgf.forEach((n) => {
    // credito arretrato = resta dei mesi precedenti + festivi gia' nel mese
    // (celle esistenti, non in malattia) - CGF gia' presenti nel mese
    let credito = contoCgf[n].resta;
    for (let g = 1; g <= nGiorni; g++) {
      const cod = cella[n + '|' + g];
      if (!cod) continue;
      const dstrG = ym + '-' + String(g).padStart(2, '0');
      if (festiviCgf.has(dstrG) && _pianoTurnoInfo(cod) && !malattie[n + '|' + dstrG]) credito++;
      if (cod === 'CGF') credito--;
    }
    if (credito > 0) scriviCgf(n, _pianoPiazzaCgf(n, credito, ctxCgf));
    // credito negativo: recuperi automatici dati per un festivo poi saltato
    // (malattia). Si tolgono i CGF generati e non protetti, dall'ultimo
    if (credito < 0) {
      for (let g = nGiorni; g >= 1 && credito < 0; g--) {
        const rg = rigaDi[n + '|' + g];
        if (rg && rg.codice === 'CGF' && rg.generato && !rg.protetto && !giorniChiusi.has(g)) {
          daCancellareCgf.push(rg.id);
          delete cella[n + '|' + g];
          delete rigaDi[n + '|' + g];
          credito++;
        }
      }
    }
  });
  // IDONEITA' DI UN CANDIDATO per il turno f (oggetto con turno_codice) nel
  // giorno g. E' l'unico posto in cui la bozza decide chi puo' fare cosa:
  // lo usano il giro principale e la passata di riparazione (che chiede
  // ignoraOccupato = true per chi ha gia' un turno da spostare, con oreDelta
  // = ore del turno che lascia, negative).
  await pausaB();
  const riposoDomAttivo =
    !!parseFloat(_pianoRegolaVal('riposo_domenica_libera_ore')) ||
    !!parseFloat(_pianoRegolaVal('riposo_domenica_lavorata_ore'));
  // passata finale (vedi sotto): il massimo del mese non si riduce per il saldo dell anno
  let passataFinale = false;
  // DOMENICHE LIBERE DELL ANNO COME VINCOLO (come in Valida, stessa regola: _pianoStatoDomenica
  // + PianoRegole.domenicaTurnoAmmesso). Prima erano solo una preferenza nell ordine dei
  // candidati: la bozza lasciava 26 persone (Slots) e 42 (Tavoli) indietro con le domeniche e
  // Migliora, correggendole, scopriva posti rari (un giorno dei Tavoli con un solo SUP).
  // Conta una domenica lavorata e un sabato che finisce oltre le 23 prima di una domenica
  // libera (la domenica non vale: regola turno_prima_domenica_libera).
  const domenicheAttive = _pianoRegolaVal('domeniche_libere_anno') != null;
  // chi e gia indietro senza rimedio nel mese: con l impostazione domeniche_indietro_rigido = SI
  // non perde altre domeniche libere; senza (predefinito) puo lavorare, per ultimo la domenica
  // (misura novembre Tavoli: rigido 189 posti scoperti nella bozza, normale 101, stesse 22
  // segnalazioni di legge: chi e indietro senza rimedio resta segnalato comunque)
  const domenicheRigido = String(_pianoRegolaVal('domeniche_indietro_rigido') || '').toUpperCase() === 'TRUE';
  const esentiRiposi = _pianoFunzioniEsentiRiposi();
  const domenicheMese = [];
  for (let k = 1; k <= nGiorni; k++) if (new Date(dataDiG(k) + 'T12:00:00').getDay() === 0) domenicheMese.push(k);
  const _contoDomMemo = {};
  const contoDom = (n) =>
    n in _contoDomMemo ? _contoDomMemo[n] : (_contoDomMemo[n] = domAnnoB ? _pianoDomAttese(n, ym, domAnnoB) : null);
  // stati delle domeniche del mese per n; con gOver/codOver la cella del giorno gOver vale codOver
  const statiDomeniche = (n, gOver, codOver) =>
    domenicheMese.map((gd) => {
      const cod = gd === gOver ? codOver : codDi(n, gd);
      const gs = gd - 1;
      const codSab = gs === gOver ? codOver : codDi(n, gs);
      const rSab = gs === gOver ? null : rigaCella(n, gs);
      return _pianoStatoDomenica(cod, codSab, dataDiG(gs), rSab, n);
    });
  const domenicaOk = (n, g, dowG, codice) => {
    if (!domenicheAttive) return true;
    if (dowG !== 0 && !(dowG === 6 && g + 1 <= nGiorni)) return true;
    if (_pianoEsenteRiposi(_pianoCollabInfo(n), esentiRiposi)) return true;
    if (_pianoDomSospesaMese(n, ym)) return true; // domeniche non conteggiate (preferenze)
    const conto = contoDom(n);
    const dopo = statiDomeniche(n, g, codice);
    if (PianoRegole.domenicheLibereMese(dopo, conto).raggiungibile) return true;
    // BOZZA A BLOCCHI (23/10/2026): il sabato oltre le 23 dato per coprire un posto vale come in
    // Controlla le regole (avviso, non legge, se a fine anno si recupera: domenicheVerdetto), con le
    // domeniche ancora vuote come le prevede lo schema; mai un turno che fa nascere una violazione
    // di legge delle domeniche che prima non c era (anche la domenica di chi e indietro)
    if (schemaB && parSab.copertura && conto) {
      const conSchema = (st0, gIgn) =>
        st0.map((st, i) => {
          if (st !== 'libera') return st;
          const gd = domenicheMese[i];
          const sD = gd === gIgn || cella[n + '|' + gd] ? '' : schemaB.cella[n + '|' + gd];
          const sS = gd - 1 === gIgn || cella[n + '|' + (gd - 1)] ? '' : schemaB.cella[n + '|' + (gd - 1)];
          if (sD && sD !== 'R') return 'lavoro';
          if (sS === 'N') return 'sabato_tardi';
          return st;
        });
      const legDopo = PianoRegole.domenicheVerdetto(conSchema(dopo, g), conto, parSab).legge;
      if (!legDopo) return true;
      const legPrima = PianoRegole.domenicheVerdetto(conSchema(statiDomeniche(n, null, null), g), conto, parSab).legge;
      if (!legPrima) return false;
    }
    return PianoRegole.domenicaTurnoAmmesso(statiDomeniche(n, null, null), dopo, conto, domenicheRigido);
  };
  // SABATO OLTRE LE 23 PER CHI E INDIETRO (decisione del titolare 15/10/2026): il turno del
  // sabato g che finisce dopo le 23 farebbe perdere la domenica dopo (libera) a chi e indietro
  // con le domeniche valide dell anno (arretrato dei mesi passati, recupero spalmato fino a
  // dicembre: _pianoDomAttese). Vincolo preferito: nell ordine dei candidati viene dopo tutti;
  // si usa solo se il posto resterebbe scoperto (impostazione "consenti in caso di copertura",
  // con l avviso in Controlla le regole), mai nelle passate che non coprono posti.
  await pausaB();
  const parSab = _pianoDomSabatoParam();
  const sabatoTardiPerde = (n, g, dowG, codice) => {
    if (!domenicheAttive || !parSab.evita || dowG !== 6 || g + 1 > nGiorni) return false;
    const k = domenicheMese.indexOf(g + 1);
    const conto = contoDom(n);
    if (k < 0 || !conto || _pianoEsenteRiposi(_pianoCollabInfo(n), esentiRiposi)) return false;
    if (_pianoDomSospesaMese(n, ym)) return false; // domeniche non conteggiate (preferenze)
    const dopo = statiDomeniche(n, g, codice);
    if (dopo[k] !== 'sabato_tardi') return false;
    const prima = statiDomeniche(n, g, '');
    return prima[k] === 'libera' && PianoRegole.domenicheIndietro(prima, conto);
  };
  // TURNI PER FUNZIONE: tipo della voce (PRINCIPALE / AMMESSO) per persona e turno
  const _tipoMappMemo = {};
  const tipoMapp = (n, cod, g) => {
    const fzG = funzioneIl(n, g);
    const k = fzG + '|' + cod;
    if (!(k in _tipoMappMemo)) {
      const m = _pianoMappFunzione(fzG) || [];
      const v = m.find((x) => x.turno_codice === cod && (x.tipo === 'PRINCIPALE' || x.tipo === 'AMMESSO'));
      _tipoMappMemo[k] = v ? v.tipo : '';
    }
    return _tipoMappMemo[k];
  };
  // una regola "minimo di una funzione al giorno" (es. 1 SUP in sala sui notturni ven-sab)
  // che quel giorno chiede ancora la funzione di questa persona: allora il turno AMMESSO
  // "serve" davvero e non va messo per ultimo
  const minimoFzChiede = (n, t, g, dowG) => {
    const fu = funzioneIl(n, g);
    if (!fu) return false;
    const grT = String(t.gruppo || '').toUpperCase();
    for (const rg of _pianoRegoleGruppoDi(grT).concat(_pianoRegoleGruppoDi('*'))) {
      if (String(rg.tipo_regola || '').toLowerCase() !== 'minimo_funzione_giorno') continue;
      const parti = String(rg.valore || '').split(':');
      if (String(parti[0] || '').toUpperCase() !== fu) continue;
      const tipoF = String(parti[2] || '').toUpperCase();
      if (tipoF && String(t.tipo || '').toUpperCase() !== tipoF) continue;
      const dows = parti[3] ? parti[3].split(',').map((x) => parseInt(x)) : null;
      if (dows && !dows.includes((dowG + 6) % 7)) continue;
      const grK = String(rg.gruppo || '').toUpperCase() === '*' ? '*' : grT;
      if ((contaGiornoFz[grK + '|' + fu + '|' + g] || 0) < (parseInt(parti[1]) || 1)) return true;
    }
    return false;
  };
  // TURNI AL MESE NELL AREA PER PERSONA (regola di gruppo, preferenza: es. ogni SUP un
  // turno al BO al mese, decisione del titolare 09/10/2026): chi ne ha ancora meno del
  // minimo viene prima, se e fra i candidati. Anche minimo_funzione_mese, a testa dal
  // 15/10/2026 (Controlla le regole lo segnala: vedi _pianoViolazioniGruppi)
  const regoleAreaMese = pianoRegoleGruppoCache.filter(
    (r) =>
      r.attivo !== false &&
      _repartoDi(r) === _pianoReparto() &&
      /^(turni_persona_area_mese|minimo_funzione_mese)$/.test(String(r.tipo_regola || '').toLowerCase()),
  );
  const turniAreaMese = (n, gr, fu) => {
    let k = 0;
    for (let d = 1; d <= nGiorni; d++) {
      if (funzioneIl(n, d) !== fu) continue; // solo i giorni con quella funzione
      const td = _pianoTurnoInfo(cella[n + '|' + d] || '');
      if (td && String(td.gruppo || '').toUpperCase() === gr) k++;
    }
    return k;
  };
  const mancaAreaMese = (n, t, g) => {
    if (!regoleAreaMese.length) return false;
    const gr = String(t.gruppo || '').toUpperCase();
    const fu = funzioneIl(n, g);
    return regoleAreaMese.some((r) => {
      if (String(r.gruppo || '').toUpperCase() !== gr) return false;
      const [fz, nn] = String(r.valore || '').split(':');
      return String(fz || '').toUpperCase() === fu && turniAreaMese(n, gr, fu) < (parseInt(nn) || 1);
    });
  };
  // nonCopre: passate che non coprono un posto scoperto (riposo attorno alla domenica,
  // livelli, blocchi): niente sabato oltre le 23 a chi e indietro con le domeniche
  // ULTIMO GIORNO DI LAVORO PRIMA DELLE VACANZE (regola diurno_prima_vacanza, 16/10/2026): dopo
  // g vengono solo C e poi la V. Li un turno notturno non si mette mai (si finisce col presto)
  const diurnoPreV = _pianoRegolaVal('diurno_prima_vacanza') === 'TRUE';
  const vacOltre = await _pianoCaricaVacOltre(ym).catch(() => new Set());
  const inVacanza = (n, k) =>
    String(codDi(n, k) || '').toUpperCase() === 'V' || (k > nGiorni && vacOltre.has(n + '|' + dataDiG(k)));
  const primaDelleVacanze = (n, g) => {
    let k = g + 1;
    while (k <= g + 8 && !inVacanza(n, k) && _pianoRiposoPrimaV(codDi(n, k))) k++;
    return inVacanza(n, k);
  };
  // SCHEMA A BLOCCHI (js/piano-blocchi.js, facoltativo): nei giorni di riposo dello schema la
  // persona non riceve turni, nei giorni di lavoro solo turni del tipo dello schema (presto,
  // giorno, notte). Senza schema niente cambia. La passata finale dei posti scoperti lo ignora
  // (la copertura viene prima dei blocchi).
  const candidatoOk = (n, f, t, g, dstr, dowG, ignoraOccupato, oreDelta, nonCopre) => {
    if (schemaB && !schemaB.libero) {
      const sch = schemaB.cella[n + '|' + g];
      if (sch === 'R') return false;
      if (sch && typeof _pianoBlocchiTipoTurno === 'function' && _pianoBlocchiTipoTurno(t) !== sch) return false;
    }
    const esistente = cella[n + '|' + g];
    if (diurnoPreV && String(t.tipo || '').toUpperCase() === 'NOTTURNO' && primaDelleVacanze(n, g)) return false;
    if (altroSettore[n + '|' + g]) return false; // quel giorno lavora in un altro settore
    if (malattie[n + '|' + dstr]) return false;
    if (ndDiario[n + '|' + dstr]) return false; // non disponibile (dal Diario)
    if (!ignoraOccupato && esistente && esistente !== 'WD') return false;
    if (esistente === 'WD' && t.tipo === 'NOTTURNO') return false; // WD = diurno forzato
    const infoC = _pianoCollabInfo(n, dstr);
    // chi puo fare questo turno (preferenze, chi fa cosa, settori o storia, regole
    // di gruppo, mappature): stesso criterio della ricerca sul piano
    if (!_pianoIdoneoStatico(n, t, dowG, idoneita, dstr)) return false;
    // AMMESSO = SOLO SE SERVE (decisione del titolare 09/10/2026, es. i Supervisor in sala,
    // cassa o reception): solo a chi e ancora sotto le sue ore; e nella scelta viene per
    // ultimo (sotto). Prima AMMESSO valeva quasi come PRINCIPALE.
    if (tipoMapp(n, f.turno_codice, g) === 'AMMESSO' && !(gapOre(n) > 0) && !minimoFzChiede(n, t, g, dowG))
      return false;
    // COPERTURA da un altro settore: rispetta i gruppi ammessi e il
    // tetto mensile di turni impostati nella scheda del collaboratore
    const cop = _pianoCoperturaCfg(infoC);
    if (cop && !usaCoperture) return false; // prima il reparto, le coperture in un secondo passaggio
    if (cop) {
      if (cop.gruppi && String(cop.gruppi).toUpperCase() !== (t.gruppo || '').toUpperCase()) return false;
      if (cop.max_turni) {
        let fatti = 0;
        for (let k = 1; k <= nGiorni; k++) {
          const cod = cella[n + '|' + k];
          const tk = cod && _pianoTurniReparto().find((x) => x.codice === cod);
          if (tk) fatti++;
        }
        if (fatti >= cop.max_turni) return false;
      }
    }
    // ore lavorate nella settimana lunedi-domenica: mai oltre il massimo (45.1)
    const maxSettB = _pianoOreSettimanaMax();
    if (maxSettB) {
      const lun = _pianoLunediDi(dstr);
      const conNotteB = _pianoSettimanaConNotturno();
      const oreCella = (rr) => _pianoOreLavorateCella(rr) + (conNotteB ? _pianoNotturnoCella(rr) : 0);
      let oreSett = oreCella({ codice: t.codice, data: dstr });
      for (let k = 0; k < 7; k++) {
        const dd = new Date(lun + 'T12:00:00');
        dd.setDate(dd.getDate() + k);
        const dk = dd.toISOString().substring(0, 10);
        if (dk === dstr) continue;
        if (dk.startsWith(ym)) {
          const cod = cella[n + '|' + parseInt(dk.substring(8, 10))];
          const rg = rigaDi[n + '|' + parseInt(dk.substring(8, 10))];
          if (cod) oreSett += oreCella(rg && rg.codice === cod ? rg : { codice: cod, data: dk });
        } else {
          const rb = (window._pianoRigheBordo || []).find(
            (x) => x.collaboratore === n && String(x.data).startsWith(dk),
          );
          if (rb) oreSett += oreCella(rb);
        }
      }
      if (oreSett > maxSettB + 0.001) return false;
    }
    // domeniche libere dell anno (vincolo di legge, come in Valida)
    if (!domenicaOk(n, g, dowG, t.codice)) return false;
    // sabato oltre le 23 per chi e indietro: mai senza "consenti in caso di copertura", mai
    // nelle passate che non coprono posti; altrimenti per ultimo (ordine dei candidati)
    if ((nonCopre || !parSab.copertura) && sabatoTardiPerde(n, g, dowG, t.codice)) return false;
    // giorni di lavoro nella settimana (preferenza "giorni a settimana")
    if (!_pianoGiorniSettOk(n, dstr, (off) => codDi(n, g + off))) return false;
    // riposo settimanale attorno alla domenica (35 / 47 ore): mai un turno che crea un
    // riposo troppo corto per una domenica vicina (quelli gia presenti non bloccano)
    if (riposoDomAttivo) {
      const righeN = [];
      for (let k = 1; k <= nGiorni; k++) {
        const cod = cella[n + '|' + k];
        if (!cod) continue;
        const rg = rigaDi[n + '|' + k];
        righeN.push(
          rg && rg.codice === cod ? rg : { collaboratore: n, data: ym + '-' + String(k).padStart(2, '0'), codice: cod },
        );
      }
      (window._pianoRigheBordo || []).forEach((x) => {
        if (x.collaboratore === n) righeN.push(x);
      });
      const vicina = (v) => Math.abs(new Date(v.domenica + 'T12:00:00') - new Date(dstr + 'T12:00:00')) <= 8 * 86400000;
      const dopo = _pianoRiposiSettimanali(
        righeN
          .filter((x) => String(x.data).substring(0, 10) !== dstr)
          .concat([{ collaboratore: n, data: dstr, codice: t.codice }]),
      ).filter(vicina);
      // quelli di prima servono solo se dopo ce n e uno
      if (dopo.length) {
        const prima = _pianoRiposiSettimanali(righeN).filter(vicina);
        if (dopo.some((x) => !prima.some((y) => y.domenica === x.domenica && y.tipo === x.tipo))) return false;
      }
    }
    const fz = funzioneIl(n, g);
    // regola HARD no_4w1c1w: niente rientro dopo UN solo giorno di riposo
    // se prima c'erano 4+ giorni di lavoro consecutivi
    if (String(_pianoRegolaVal('no_4w1c1w')).toUpperCase() === 'TRUE') {
      const cp0 = consecPrima(n, g);
      if (cp0 === 0 && !_pianoIsLavoro(codDi(n, g - 1))) {
        let streakPrec = 0;
        for (let k = g - 2; k >= -13 && _pianoIsLavoro(codDi(n, k)); k--) streakPrec++;
        if (streakPrec >= 4) return false;
      }
      // anche IN AVANTI: il turno allunga una serie che finisce con un riposo
      // singolo gia fissato e un rientro (succedeva tappando i buchi dopo)
      let fineSerie = g;
      while (fineSerie + 1 <= nGiorni + 14 && _pianoIsLavoro(codDi(n, fineSerie + 1))) fineSerie++;
      const riposo = fineSerie + 1;
      if (fineSerie - g + 1 + cp0 >= 4 && _pianoIsLavoro(codDi(n, riposo + 1))) return false;
    }
    // REGOLE DI GRUPPO (port di eligibility.py Turnivo): i settori
    // assegnati al collaboratore (settori_piano, M2M di Turnivo) sono la
    // fonte di verità; la storia vale solo se i settori non sono configurati
    const gruppoT = (t.gruppo || '').toUpperCase();
    const fzU = (fz || '').toUpperCase();
    for (const rg of _pianoRegoleGruppoDi(gruppoT).concat(_pianoRegoleGruppoDi('*'))) {
      const tipoR = (rg.tipo_regola || '').toLowerCase();
      const grK = (rg.gruppo || '').toUpperCase() === '*' ? '*' : gruppoT;
      if (tipoR === 'limite_funzione_giorno') {
        const [fu, nMax] = rg.valore.split(':');
        if (
          fzU === (fu || '').toUpperCase() &&
          (contaGiornoFz[grK + '|' + fzU + '|' + g] || 0) >= (parseInt(nMax) || 99)
        )
          return false;
      } else if (tipoR === 'limite_funzione_mese') {
        // A TESTA (decisione del titolare 15/10/2026, "almeno uno, non di piu, a testa al
        // mese"): ogni persona della funzione fa al massimo nMax turni nell area nel mese.
        // Prima era il numero di persone DIVERSE: il primo SUP entrato al BO poteva farne
        // quanti voleva (4-5 turni 9 a testa) e gli altri nessuno
        const [fu, nMax] = rg.valore.split(':');
        if (fzU === (fu || '').toUpperCase() && (turniMeseP[grK + '|' + n + '|' + fzU] || 0) >= (parseInt(nMax) || 99))
          return false;
      }
    }
    // limiti ore (regole tolleranza_ore/_sopra, jolly_ore_max):
    // nessuno supera il PROPRIO massimo mensile; i jolly senza
    // regola restano liberi di coprire il fabbisogno (come Turnivo)
    {
      const limN = _pianoLimitiOre(n, nGiorni);
      if (limN.max != null) {
        // per chi ha obiettivo il max segue anche il saldo cumulato (YTD)
        // con il saldo, ma mai oltre il massimo del mese ne sotto il minimo
        const maxEff =
          limN.obiettivo != null && !limN.jolly && !passataFinale
            ? Math.min(limN.max, Math.max(limN.max - (_pianoYtdMap[n] || 0), limN.min != null ? limN.min : 0))
            : limN.max;
        const festivoNuovo = festiviCgf.has(dstr) && !_pianoTurnoInfo(cella[n + '|' + g] || '');
        if (oreConRiserva(n, festivoNuovo) + (oreDelta || 0) + (parseFloat(t.durata_ore) || 0) > maxEff) return false;
      }
    }
    // accompagnamento: nei gruppi indicati non puo essere il primo/solo
    if (infoC && infoC.accompagnamento_settori) {
      const grAcc = _pianoAccompagnamentoDi(infoC);
      if (grAcc.includes(gruppoT) && !(contaGiornoTot[gruppoT + '|' + g] || 0)) return false;
    }
    // accompagnato SOLO dove copre (spunta nella scheda): stessa regola
    if (cop && cop.accompagnato && !(contaGiornoTot[gruppoT + '|' + g] || 0)) return false;
    // giorni di fila contando IN AVANTI: il turno puo unire due serie (le passate di
    // riparazione riempivano un giorno con i giorni dopo gia pieni: serie di 6)
    return consecPrima(n, g) + 1 + consecDopo(n, g) <= maxCons && riposoOk(n, g, t);
  };
  Object.keys(cella).forEach((k) => cella[k] === 'WD' && wdIniziali.add(k));
  // PRIMA I TURNI PRINCIPALI RISERVATI, PER TUTTO IL MESE (decisione del titolare 09/10/2026:
  // "non deve mancare nessuna Z; poi, se sono sotto con le ore, gli altri turni"). Un
  // posto e riservato quando chi lo puo fare lo ha fra i turni PRINCIPALI della sua
  // funzione (es. Z0, Z8, Z12 dei Supervisor). Primo giro: solo quelli, giorno per
  // giorno su tutto il mese; secondo giro: tutto il resto. Prima un Supervisor messo al
  // BO o in sala nei primi giorni non era piu libero (riposi, giorni di fila) per le Z
  // dei giorni dopo.
  const postoRiservato = (f, g) => {
    const tf = _pianoTurnoInfo(f.turno_codice);
    if (!tf) return false;
    const dstrR = ym + '-' + String(g).padStart(2, '0');
    const dowR = new Date(dstrR + 'T12:00:00').getDay();
    const cand = nomi.filter((n) => candidatoOk(n, f, tf, g, dstrR, dowR, false, 0));
    return cand.length > 0 && cand.every((n) => tipoMapp(n, f.turno_codice, g) === 'PRINCIPALE');
  };
  let giroRiservati = false;
  // assegnazione del giorno g con lo schema a blocchi (vedi riempiMese)
  const _pianoSchemaAssegnaGiorno = async (g) => {
    const dstrM = ym + '-' + String(g).padStart(2, '0');
    const dowM = new Date(dstrM + 'T12:00:00').getDay();
    const lista = [];
    for (const f of fabbG[g] || []) {
      const t = _pianoTurnoInfo(f.turno_codice);
      if (!t) continue;
      const have = nomiCella.filter((n) => cella[n + '|' + g] === f.turno_codice && !altroSettore[n + '|' + g]).length;
      for (let q = have; q < f.quantita; q++) lista.push({ f: f, t: t });
    }
    const chi = nomi.filter((n) => {
      const sc = schemaB.cella[n + '|' + g];
      return sc && sc !== 'R' && (!cella[n + '|' + g] || cella[n + '|' + g] === 'WD');
    });
    if (!lista.length || !chi.length) return;
    const memo = {};
    const ok = (n, k) => {
      const key = n + '|' + lista[k].f.turno_codice;
      if (!(key in memo)) memo[key] = candidatoOk(n, lista[k].f, lista[k].t, g, dstrM, dowM, false, 0);
      return memo[key];
    };
    const postoDi = new Map();
    const prova = (k, visti) => {
      for (const n of chi) {
        if (visti.has(n) || !ok(n, k)) continue;
        visti.add(n);
        const altro = postoDi.has(n) ? postoDi.get(n) : -1;
        if (altro < 0 || prova(altro, visti)) {
          postoDi.set(n, k);
          return true;
        }
      }
      return false;
    };
    for (let k = 0; k < lista.length; k++) prova(k, new Set());
    for (const [n, k] of postoDi) {
      await pausaB();
      const { f, t } = lista[k];
      if (!candidatoOk(n, f, t, g, dstrM, dowM, false, 0)) continue;
      const eraWd = cella[n + '|' + g] === 'WD';
      cella[n + '|' + g] = f.turno_codice;
      assegnatiRun.add(n + '|' + g);
      registraAssegnazione(n, f.turno_codice, g);
      oreMese[n] = (oreMese[n] || 0) + (parseFloat(t.durata_ore) || 0);
      if (eraWd && rigaDi[n + '|' + g]) sostituzioniWd.push({ id: rigaDi[n + '|' + g].id, codice: f.turno_codice });
      else
        nuove.push({
          collaboratore: n,
          data: dstrM,
          codice: f.turno_codice,
          protetto: false,
          generato: true,
          reparto_dip: _pianoReparto(),
        });
    }
  };
  const riempiMese = async () => {
    for (let g = 1; g <= nGiorni; g++) {
      if (giorniChiusi.has(g)) continue; // giorno chiuso: resta com'e'
      // COORDINATORI: turno di chiusura del giorno = quello di notte che finisce piu tardi
      const fineAbsC = (cod) => {
        const tc = _pianoTurnoInfo(cod);
        if (!tc || !tc.ora_fine) return 0;
        const fc = _pianoOra(tc.ora_fine);
        return fc <= _pianoOra(tc.ora_inizio) ? 24 + fc : fc;
      };
      const chiusuraG = regCoord
        ? (fabbG[g] || [])
            .map((f) => String(f.turno_codice).toUpperCase())
            .filter((c) => regCoord.notte.includes(c))
            .sort((a, b) => fineAbsC(b) - fineAbsC(a))[0]
        : null;
      // prima i turni di apertura e chiusura: i coordinatori scelti vanno li prima di
      // essere usati in altri turni dello stesso giorno (ordine stabile per gli altri)
      const postiG = (fabbG[g] || []).slice();
      if (regCoord) {
        const primo = (f) => {
          const c = String(f.turno_codice).toUpperCase();
          return regCoord.giorno.includes(c) || c === chiusuraG ? 1 : 0;
        };
        postiG.sort((a, b) => primo(b) - primo(a));
      }
      // PRIMA I POSTI DIFFICILI (controllo del 09/10/2026): ogni giorno si riempiono per primi
      // i turni che possono fare in pochi (es. le Z dei Supervisor). Prima l ordine era quello
      // del fabbisogno: un Supervisor poteva finire su un turno di sala e la Z restava scoperta.
      {
        const dstrG = ym + '-' + String(g).padStart(2, '0');
        const dowGG = new Date(dstrG + 'T12:00:00').getDay();
        const possibili = new Map();
        for (const f of postiG) {
          await pausaB();
          const tf = _pianoTurnoInfo(f.turno_codice);
          possibili.set(f, tf ? nomi.filter((n) => candidatoOk(n, f, tf, g, dstrG, dowGG, false, 0)).length : 999);
        }
        const primoC = (f) => {
          if (!regCoord) return 0;
          const c = String(f.turno_codice).toUpperCase();
          return regCoord.giorno.includes(c) || c === chiusuraG ? 1 : 0;
        };
        postiG.sort((a, b) => primoC(b) - primoC(a) || possibili.get(a) - possibili.get(b));
      }
      // SCHEMA A BLOCCHI: i posti del giorno si danno tutti insieme a chi lavora nello schema
      // (abbinamento persona-posto con le regole di sempre, candidatoOk), cosi nessuno dei giorni
      // di lavoro dello schema resta senza turno per l ordine dei posti. Quello che resta lo fa il
      // giro di sempre qui sotto.
      if (schemaB && !giroRiservati) await _pianoSchemaAssegnaGiorno(g);
      for (const f of postiG) {
        await pausaB();
        ((f) => {
          const t = _pianoTurnoInfo(f.turno_codice);
          if (!t) return;
          if (giroRiservati && !postoRiservato(f, g)) return;
          const codU = String(f.turno_codice).toUpperCase();
          const fasciaC = !regCoord
            ? ''
            : regCoord.giorno.includes(codU)
              ? 'giorno'
              : codU === chiusuraG
                ? 'notte'
                : '';
          const codiciFascia = fasciaC === 'giorno' ? regCoord.giorno : fasciaC === 'notte' ? [chiusuraG] : [];
          // il giorno ha gia il suo coordinatore in questa fascia?
          const coordGia =
            fasciaC &&
            nomiCella.some(
              (n) =>
                coordSet.has(n.toLowerCase()) && codiciFascia.includes(String(cella[n + '|' + g] || '').toUpperCase()),
            );
          const coordPref = (n) => (fasciaC && !coordGia && coordSet.has(n.toLowerCase()) ? 0 : 1);
          const dstr = ym + '-' + String(g).padStart(2, '0');
          // contano anche le persone di altri settori che fanno un turno di questo
          // (es. Papa del Valet su R22): hanno la cella, ma non sono tra i nomi del settore
          let have = nomiCella.filter(
            (n) => cella[n + '|' + g] === f.turno_codice && !altroSettore[n + '|' + g],
          ).length;
          while (have < f.quantita) {
            const dowG = new Date(dstr + 'T12:00:00').getDay();
            // regole di qualita (minimo con una competenza, equilibrio dei livelli): situazione
            // del giorno calcolata una volta per questo posto
            const qualita = _pianoPunteggioQualita(t, f.turno_codice, g, dstr, dowG, nomiLv, cella, livelloDi);
            // weekend liberi oltre il massimo: la domenica prima chi era libero il sabato
            const we = liberiWeekendDi(g);
            const rompeWeekend = (n) => (we && we.liberi.size > we.max && we.liberi.has(n) ? 0 : 1);
            // ORDINE DEI CANDIDATI: una chiave per candidato calcolata UNA volta (prima ogni
            // confronto del sort ricalcolava pattern, mappature, quote: n log n volte). L ordine
            // e lo stesso di prima, voce per voce (verificato confrontando la bozza prima/dopo).
            const bonus = (m) =>
              m
                ? m.some(
                    (v) => v.turno_codice === f.turno_codice && (v.tipo === 'PRINCIPALE' || v.tipo === 'PREFERITO'),
                  )
                  ? -1
                  : 0
                : 0;
            // Pattern a BLOCCHI (anti-scacchiera): chi ha lavorato ieri continua
            // il blocco (fino a max consecutivi); chi ha riposato UN solo giorno
            // non viene richiamato subito (i riposi vanno a coppie, stile 4L+2R)
            const pattern = (n) => {
              if (cella[n + '|' + g] === 'WD') return -5; // WD = qui DEVE lavorare diurno: priorità massima
              let p = 0;
              const infoP = _pianoCollabInfo(n) || {};
              // REGOLE DI PREFERENZA (scheda Regole): prima erano scritte ma
              // il generatore non le leggeva. Ognuna sposta il punteggio.
              // equilibrio notti / diurni-notturni: chi ne ha fatte meno viene prima
              if (t.tipo === 'NOTTURNO' && regSi('equilibrio_notti')) p += contaTipo(n, 'NOTTURNO') * 0.5;
              if (regSi('equilibrio_diurni_notturni'))
                p += (contaTipo(n, t.tipo) - contaTipo(n, t.tipo === 'NOTTURNO' ? 'DIURNO' : 'NOTTURNO')) * 0.25;
              // notte, un riposo, poi un turno che inizia presto: da evitare
              if (regSi('no_notte_riposo_presto') && _pianoOra(t.ora_inizio) < 10) {
                const t2 = _pianoTurnoInfo(cella[n + '|' + (g - 2)] || '');
                if (t2 && t2.tipo === 'NOTTURNO' && !_pianoIsLavoro(cella[n + '|' + (g - 1)] || '')) p += 4;
              }
              // domeniche: chi ne ha gia' lavorate di piu' nel mese viene dopo
              if (dowG === 0 && _pianoRegolaVal('domeniche_libere_anno') != null && !_pianoDomSospesaMese(n, ym)) {
                p += contaDomeniche(n) * 1.5;
                // conto ANNUALE: chi e indietro con le domeniche libere lavora la domenica
                // per ultimo (recupera), chi e avanti per primo
                const conto = domAnnoB ? _pianoDomAttese(n, ym, domAnnoB) : null;
                if (conto) p += Math.max(-2, Math.min(4, conto.attese - conto.prima)) * 1.5;
              }
              // preferisce L1 (2 collaboratrici in produzione Turnivo); le sigle vengono
              // dall impostazione turno_preferito_sigle (senza: L1, come prima)
              // fino a quanti ne fa di solito (abitudini dei mesi passati, _ricercaPreferitoRange): poi
              // il turno preferito non passa piu avanti (prima Preferisce L1 dava 12-13 L1 su 15 turni)
              if (infoP.prefers_l1 && turniPrefL1.has(String(f.turno_codice).toUpperCase())) {
                const pr = prefRangeB[n];
                let k = 0;
                if (pr)
                  for (let d = 1; d <= nGiorni; d++)
                    if (turniPrefL1.has(String(cella[n + '|' + d] || '').toUpperCase())) k++;
                if (!pr || k < pr.max) p -= 1;
              }
              p += qualita(n);
              // minimo_livello_giorno non ancora soddisfatto: privilegia chi ha il livello
              for (const rg of _pianoRegoleGruppoDi((t.gruppo || '').toUpperCase()).concat(_pianoRegoleGruppoDi('*'))) {
                if ((rg.tipo_regola || '').toLowerCase() !== 'minimo_livello_giorno') continue;
                const pL = rg.valore.split(':');
                const lvMin = _pianoLivelloDaTesto(pL[0]);
                const tipoL = (pL[2] || '').toUpperCase();
                const dowsL = pL[3] ? pL[3].split(',').map((x) => parseInt(x)) : null;
                if (tipoL && (t.tipo || '').toUpperCase() !== tipoL) continue;
                if (dowsL && !dowsL.includes((dowG + 6) % 7)) continue;
                const lvP = livelloDi(n);
                if (lvP == null || lvP < lvMin) continue;
                const grR = (rg.gruppo || '').toUpperCase();
                let gia = 0;
                for (const x of nomiLv) {
                  const tx = _pianoTurnoInfo(cella[x + '|' + g] || '');
                  if (!tx || (tipoL && (tx.tipo || '').toUpperCase() !== tipoL)) continue;
                  if (grR !== '*' && (tx.gruppo || '').toUpperCase() !== grR) continue;
                  const lx = livelloDi(x);
                  if (lx != null && lx >= lvMin) gia++;
                }
                if (gia < (parseInt(pL[1]) || 1)) p -= 3;
              }
              // minimo_funzione_giorno non ancora soddisfatto: privilegia la funzione richiesta
              const grT = (t.gruppo || '').toUpperCase();
              for (const rg of _pianoRegoleGruppoDi(grT).concat(_pianoRegoleGruppoDi('*'))) {
                if ((rg.tipo_regola || '').toLowerCase() !== 'minimo_funzione_giorno') continue;
                const grK = (rg.gruppo || '').toUpperCase() === '*' ? '*' : grT;
                const parti = rg.valore.split(':');
                const fu = (parti[0] || '').toUpperCase();
                const nMin = parseInt(parti[1]) || 1;
                const tipoF = (parti[2] || '').toUpperCase();
                const dows = parti[3] ? parti[3].split(',').map((x) => parseInt(x)) : null;
                const dowPy = (dowG + 6) % 7; // JS dom=0 -> Python lun=0
                if (tipoF && (t.tipo || '').toUpperCase() !== tipoF) continue;
                if (dows && !dows.includes(dowPy)) continue;
                if (funzioneIl(n, g) === fu && (contaGiornoFz[grK + '|' + fu + '|' + g] || 0) < nMin) p -= 2;
              }
              const cp = consecPrima(n, g);
              // blocchi di giorno e di notte: si resta nella fascia di ieri; dopo il riposo si cambia
              if (fasceB && fasceAlt[n]) {
                const mia = String(t.tipo || '').toUpperCase() === 'NOTTURNO' ? 'N' : 'G';
                let k = g - 1;
                while (k > g - 8 && _pianoFasciaGiorno(codDi(n, k)) === 'R') k--;
                const altra = _pianoFasciaGiorno(codDi(n, k));
                if (altra === 'G' || altra === 'N') {
                  if (k === g - 1) p += altra === mia ? 0 : altra === 'N' ? 4 : 2.5;
                  else if (altra === mia) p += 0.5;
                }
              }
              // blocchi compatti: chi ha lavorato ieri continua il blocco fino
              // alla lunghezza ideale (pattern_lavoro), poi non oltre
              if (regSi('blocchi_compatti') && cp > 0 && cp < Math.min(maxCons, patternLavoro)) return p - 3;
              // riposo corto: chi ha riposato meno del riposo preferito (2 giorni) dopo un blocco
              // non viene richiamato subito
              if (regSi('penalita_riposo_isolato') && cp === 0) {
                let lib = 0;
                while (lib < riposoPreferito && !_pianoIsLavoro(cella[n + '|' + (g - 1 - lib)] || '')) lib++;
                if (lib < riposoPreferito && _pianoIsLavoro(cella[n + '|' + (g - 1 - lib)] || '')) return p + 2;
              }
              // blocco gia alla lunghezza preferita (4): il quinto giorno solo se serve (5+2)
              if (regSi('blocchi_compatti') && cp >= patternLavoro && patternLavoro < maxCons) return p + 1;
              return p;
            };
            // PRECEDENZA (decisione del titolare 08/10/2026): i fissi devono raggiungere
            // le loro ore, i jolly coprono i buchi. Prima i fissi sotto il loro obiettivo,
            // poi i jolly sotto l 80%, poi i fissi gia arrivati (fino al loro massimo),
            // per ultimi i jolly oltre l 80% (solo se serve). WD = deve lavorare: prima.
            const quota = (n) => (obiettivo[n] > 0 ? oreConRiserva(n) / obiettivo[n] : 9);
            const classe = (n, j) => (cella[n + '|' + g] === 'WD' ? -1 : gapOre(n) > 0 ? (j ? 1 : 0) : j ? 3 : 2);
            const chiave = (n) => {
              const infoK = _pianoCollabInfo(n) || {};
              // nei suoi giorni garantiti un jolly passa come un fisso
              const gar = garantitoIl(n, dowG);
              const j = infoK.is_jolly && !gar ? 1 : 0;
              const manca = mancaAreaMese(n, t, g);
              return {
                n: n,
                // chi COPRE da un altro settore va usato solo se il settore non ha
                // nessun altro disponibile: cosi' l'ordine di generazione dei piani
                // non toglie una persona al suo reparto d'origine
                cop: _pianoCoperturaCfg(_pianoCollabInfo(n)) ? 1 : 0,
                // AMMESSO: dopo tutti quelli per cui il turno e normale
                // (la regola "turni al mese nell area" fa passare avanti il primo turno del mese)
                amm: tipoMapp(n, f.turno_codice, g) === 'AMMESSO' && !minimoFzChiede(n, t, g, dowG) && !manca ? 1 : 0,
                // turno "solo se serve" per la persona (Turni consentiti): solo se nessun altro
                ss: _pianoSoloSeServe(n, f.turno_codice) ? 1 : 0,
                // WD = giorno in cui DEVE lavorare (attorno alle vacanze): prima di tutti
                wd: cella[n + '|' + g] === 'WD' ? 0 : 1,
                area: manca ? 0 : 1,
                coord: coordPref(n), // un coordinatore scelto in apertura/chiusura, se manca
                qprimo: qualita.primo(n), // competenza richiesta su questo turno (es. accoglienza su S5)
                gar: gar && cella[n + '|' + g] !== f.turno_codice ? 0 : 1, // giorno garantito
                we: rompeWeekend(n),
                classe: classe(n, j),
                j: j,
                quota: j ? quota(n) : 0,
                pattern: pattern(n),
                bonus: bonus(_pianoMappFunzione(funzioneIl(n, g))),
                gap: gapOre(n),
                fam: familiarita[n + '|' + f.turno_codice] || 0,
              };
            };
            const candidati = nomi
              .filter((n) => candidatoOk(n, f, t, g, dstr, dowG, false, 0))
              .map(chiave)
              .map((x) => Object.assign(x, { sab: sabatoTardiPerde(x.n, g, dowG, f.turno_codice) ? 1 : 0 }))
              .sort(
                (x, y) =>
                  // turno "solo se serve" per la persona: dopo TUTTI gli altri idonei
                  x.ss - y.ss ||
                  // sabato oltre le 23 a chi e indietro con le domeniche: solo se nessun altro
                  x.sab - y.sab ||
                  x.cop - y.cop ||
                  x.amm - y.amm ||
                  x.wd - y.wd ||
                  x.area - y.area ||
                  x.coord - y.coord ||
                  x.qprimo - y.qprimo ||
                  x.gar - y.gar ||
                  x.classe - y.classe ||
                  x.we - y.we ||
                  // fra jolly: EQUITA, prima chi ha la quota piu bassa del proprio obiettivo
                  (x.j && y.j ? x.quota - y.quota : 0) ||
                  x.pattern - y.pattern ||
                  x.bonus - y.bonus ||
                  y.gap - x.gap || // chi è più lontano dal proprio obiettivo ore viene prima
                  x.j - y.j || // a parità di gap, i fissi prima dei jolly
                  y.fam - x.fam,
              )
              .map((x) => x.n);
            if (!candidati.length) {
              if (giroRiservati) break; // lo ritenta il secondo giro (e lo segnala li)
              // uno per ogni persona che manca (31/12/2026: con 2 o 3 posti vuoti se ne contava uno)
              for (let m = have; m < f.quantita; m++) {
                scoperti.push(f.turno_codice + ' giorno ' + g);
                scopertiObj.push({ codice: f.turno_codice, t: t, g: g, dstr: dstr, dowG: dowG });
              }
              break;
            }
            const scelto = candidati[0];
            const eraWd = cella[scelto + '|' + g] === 'WD';
            cella[scelto + '|' + g] = f.turno_codice;
            assegnatiRun.add(scelto + '|' + g);
            registraAssegnazione(scelto, f.turno_codice, g);
            oreMese[scelto] = (oreMese[scelto] || 0) + (parseFloat(t.durata_ore) || 0);
            if (eraWd && rigaDi[scelto + '|' + g]) {
              sostituzioniWd.push({ id: rigaDi[scelto + '|' + g].id, codice: f.turno_codice });
            } else {
              nuove.push({
                collaboratore: scelto,
                data: dstr,
                codice: f.turno_codice,
                protetto: false,
                generato: true,
                reparto_dip: _pianoReparto(),
              });
            }
            have++;
          }
        })(f);
      }
    }
  };
  giroRiservati = true;
  await riempiMese();
  giroRiservati = false;
  await riempiMese();
  // ===== PASSATA DI RIPARAZIONE =====
  // Il giro principale decide un giorno alla volta e non torna indietro: un
  // posto resta scoperto anche quando basterebbe spostare un turno. Qui, per
  // ogni scoperto, si cerca A (assegnato da questa bozza nello stesso giorno,
  // idoneo al turno scoperto) e B (libero quel giorno, idoneo al turno di A):
  // A passa al turno scoperto, B prende il turno di A. Tutte le regole
  // valgono per entrambi. Niente catene piu' lunghe: restano scoperti.
  let riparati = 0;
  const scopertiRestanti = [];
  const scopertiFinali = []; // gli stessi come oggetti, per la passata finale
  for (const sc of scopertiObj) {
    await pausaB();
    ((sc) => {
      let fatto = false;
      for (const a of nomi) {
        if (fatto) break;
        const kA = a + '|' + sc.g;
        if (!assegnatiRun.has(kA)) continue;
        const codA = cella[kA];
        const tA = _pianoTurnoInfo(codA);
        if (!tA || codA === sc.codice) continue;
        const durA = parseFloat(tA.durata_ore) || 0;
        if (!candidatoOk(a, { turno_codice: sc.codice }, sc.t, sc.g, sc.dstr, sc.dowG, true, -durA)) continue;
        // chi perderebbe la domenica per un sabato oltre le 23 (ed e indietro) viene per ultimo
        const ordineB =
          sc.dowG === 6
            ? nomi
                .map((b, i) => ({ b: b, i: i, s: sabatoTardiPerde(b, sc.g, sc.dowG, codA) ? 1 : 0 }))
                .sort((x, y) => x.s - y.s || x.i - y.i)
                .map((x) => x.b)
            : nomi;
        for (const b of ordineB) {
          if (b === a || cella[b + '|' + sc.g]) continue;
          if (!candidatoOk(b, { turno_codice: codA }, tA, sc.g, sc.dstr, sc.dowG, false, 0)) continue;
          // A: dal turno codA al turno scoperto
          cella[kA] = sc.codice;
          const nA = nuove.find((x) => x.collaboratore === a && x.data === sc.dstr);
          if (nA) nA.codice = sc.codice;
          else {
            const sw = rigaDi[kA] && sostituzioniWd.find((x) => x.id === rigaDi[kA].id);
            if (sw) sw.codice = sc.codice;
          }
          togliAssegnazione(a, codA, sc.g);
          registraAssegnazione(a, sc.codice, sc.g);
          oreMese[a] = (oreMese[a] || 0) - durA + (parseFloat(sc.t.durata_ore) || 0);
          // B: prende il turno lasciato da A
          cella[b + '|' + sc.g] = codA;
          assegnatiRun.add(b + '|' + sc.g);
          registraAssegnazione(b, codA, sc.g);
          oreMese[b] = (oreMese[b] || 0) + durA;
          nuove.push({
            collaboratore: b,
            data: sc.dstr,
            codice: codA,
            protetto: false,
            generato: true,
            reparto_dip: _pianoReparto(),
          });
          riparati++;
          fatto = true;
          break;
        }
      }
      if (!fatto) {
        scopertiRestanti.push(sc.codice + ' giorno ' + sc.g);
        scopertiFinali.push(sc);
      }
    })(sc);
  }
  scoperti.length = 0;
  scopertiRestanti.forEach((x) => scoperti.push(x));
  // ===== RIPOSO SETTIMANALE: PASSATA DI SISTEMAZIONE =====
  // La bozza decide un giorno alla volta: quando assegna un turno i giorni dopo sono
  // ancora vuoti e sembrano riposo, quindi il riposo attorno alla domenica (35 ore se
  // libera, 47 nella settimana prima o dopo se lavorata) si vede solo a mese finito.
  // Qui, per ogni domenica senza il riposo giusto, si cerca nei giorni vicini un turno
  // messo da QUESTA bozza che, tolto, crea il riposo; il turno passa a un collega libero
  // quel giorno per cui tutte le regole valgono. Le celle esistenti non si toccano.
  let riposiSistemati = 0;
  const riposiRestano = [];
  if (riposoDomAttivo) {
    const righeDiN = (n) => {
      const out = [];
      for (let k = 1; k <= nGiorni; k++) {
        const cod = cella[n + '|' + k];
        if (!cod) continue;
        const rg = rigaDi[n + '|' + k];
        out.push(
          rg && rg.codice === cod ? rg : { collaboratore: n, data: ym + '-' + String(k).padStart(2, '0'), codice: cod },
        );
      }
      (window._pianoRigheBordo || []).forEach((x) => {
        if (x.collaboratore === n) out.push(x);
      });
      return out;
    };
    const nelMese = (v) => {
      const d = new Date(v.domenica + 'T12:00:00');
      const da = new Date(d);
      da.setDate(da.getDate() - 6);
      const a = new Date(d);
      a.setDate(a.getDate() + 6);
      return a.toISOString().substring(0, 7) >= ym && da.toISOString().substring(0, 7) <= ym;
    };
    for (const n of nomi) {
      await pausaB();
      ((n) => {
        for (let giro = 0; giro < 8; giro++) {
          const viol = _pianoRiposiSettimanali(righeDiN(n)).filter(nelMese);
          if (!viol.length) return;
          const v = viol[0];
          const dom = new Date(v.domenica + 'T12:00:00');
          let risolto = false;
          // giorni vicini alla domenica (prima i piu vicini), solo turni messi da questa bozza
          const giorni = [];
          for (let off = 1; off <= 6; off++)
            [-off, off].forEach((o) => {
              const d = new Date(dom);
              d.setDate(d.getDate() + o);
              const iso = d.toISOString().substring(0, 10);
              if (iso.startsWith(ym)) giorni.push(parseInt(iso.substring(8, 10)));
            });
          for (const g of giorni) {
            if (risolto) break;
            const kN = n + '|' + g;
            if (!assegnatiRun.has(kN)) continue;
            const cod = cella[kN];
            const t = _pianoTurnoInfo(cod);
            if (!t) continue;
            const dstrG = ym + '-' + String(g).padStart(2, '0');
            // togliendo questo turno la domenica ha il suo riposo?
            const senza = righeDiN(n).filter((x) => String(x.data).substring(0, 10) !== dstrG);
            if (_pianoRiposiSettimanali(senza).some((x) => x.domenica === v.domenica && x.tipo === v.tipo)) continue;
            const dowG = new Date(dstrG + 'T12:00:00').getDay();
            for (const b of nomi) {
              if (b === n || cella[b + '|' + g]) continue;
              if (!candidatoOk(b, { turno_codice: cod }, t, g, dstrG, dowG, false, 0, true)) continue;
              const dur = parseFloat(t.durata_ore) || 0;
              // n: il turno si toglie (a fine bozza ricevera C)
              delete cella[kN];
              assegnatiRun.delete(kN);
              const iN = nuove.findIndex((x) => x.collaboratore === n && x.data === dstrG && x.codice === cod);
              if (iN >= 0) nuove.splice(iN, 1);
              togliAssegnazione(n, cod, g);
              oreMese[n] = (oreMese[n] || 0) - dur;
              // b: prende il turno
              cella[b + '|' + g] = cod;
              assegnatiRun.add(b + '|' + g);
              registraAssegnazione(b, cod, g);
              oreMese[b] = (oreMese[b] || 0) + dur;
              nuove.push({
                collaboratore: b,
                data: dstrG,
                codice: cod,
                protetto: false,
                generato: true,
                reparto_dip: _pianoReparto(),
              });
              riposiSistemati++;
              risolto = true;
              break;
            }
          }
          if (!risolto) {
            riposiRestano.push(n.split(' ')[0] + ' domenica ' + _pianoGgMm(v.domenica));
            return;
          }
        }
      })(n);
    }
  }
  // i WD sono giorni di lavoro obbligatori: come nella passata finale, il saldo dell anno
  // non riduce il massimo del mese (resta il massimo con la tolleranza)
  passataFinale = true;
  // ===== WD RIMASTI (decisione del titolare: le WD vanno sempre sistemate) =====
  // Se il fabbisogno del giorno e gia pieno, chi ha WD prende il turno diurno di chi non e
  // obbligato a lavorare quel giorno (prima i jolly con la quota piu alta, poi i fissi
  // piu sopra le ore); l altro va a riposo. Restano WD solo se nessuno scambio e possibile.
  const wdRestano = [];
  const wdExtra = []; // turni presto dati oltre il fabbisogno accanto alle C delle vacanze
  let wdRiposo = 0; // WD senza posto diventati riposo
  const wdDiventatiC = new Set(); // 'nome|g': WD diventati C (liberi per la passata finale)
  for (const n of nomi) {
    await pausaB();
    ((n) => {
      for (let g = 1; g <= nGiorni; g++) {
        if (giorniChiusi.has(g) || cella[n + '|' + g] !== 'WD') continue;
        const dstrW = ym + '-' + String(g).padStart(2, '0');
        const dowW = new Date(dstrW + 'T12:00:00').getDay();
        const donatori = nomi
          .filter((m) => {
            if (m === n || wdIniziali.has(m + '|' + g) || !assegnatiRun.has(m + '|' + g)) return false;
            const tm = _pianoTurnoInfo(cella[m + '|' + g]);
            return tm && String(tm.tipo || '').toUpperCase() !== 'NOTTURNO';
          })
          .sort((x, y) => {
            const jx = (_pianoCollabInfo(x) || {}).is_jolly ? 1 : 0;
            const jy = (_pianoCollabInfo(y) || {}).is_jolly ? 1 : 0;
            const qx = obiettivo[x] > 0 ? oreConRiserva(x) / obiettivo[x] : 9;
            const qy = obiettivo[y] > 0 ? oreConRiserva(y) / obiettivo[y] : 9;
            return jy - jx || qy - qx;
          });
        let fatto = false;
        for (const m of donatori) {
          const cod = cella[m + '|' + g];
          const tm = _pianoTurnoInfo(cod);
          if (!candidatoOk(n, { turno_codice: cod }, tm, g, dstrW, dowW, true, 0)) continue;
          const dur = parseFloat(tm.durata_ore) || 0;
          // m lascia il turno (a fine bozza ricevera C)
          togliAssegnazione(m, cod, g);
          delete cella[m + '|' + g];
          assegnatiRun.delete(m + '|' + g);
          const iM = nuove.findIndex((x) => x.collaboratore === m && x.data === dstrW && x.codice === cod);
          if (iM >= 0) nuove.splice(iM, 1);
          oreMese[m] = (oreMese[m] || 0) - dur;
          // n prende il turno al posto della WD
          cella[n + '|' + g] = cod;
          assegnatiRun.add(n + '|' + g);
          registraAssegnazione(n, cod, g);
          oreMese[n] = (oreMese[n] || 0) + dur;
          if (rigaDi[n + '|' + g]) sostituzioniWd.push({ id: rigaDi[n + '|' + g].id, codice: cod });
          else
            nuove.push({
              collaboratore: n,
              data: dstrW,
              codice: cod,
              protetto: false,
              generato: true,
              reparto_dip: _pianoReparto(),
            });
          fatto = true;
          break;
        }
        if (fatto) continue;
        // il WD ATTACCATO alle C della vacanza (il giorno prima delle C di partenza o il primo
        // dopo le C del rientro) e obbligatorio: un turno presto anche oltre il fabbisogno
        // (decisione del titolare: prima e dopo le C ci deve essere almeno un turno)
        const vicinoC = [g - 1, g + 1].some((k) => {
          const rv = rigaDi[n + '|' + k];
          return cella[n + '|' + k] === 'C' && rv && rv.protetto;
        });
        if (vicinoC) {
          const presti = _pianoTurniReparto()
            .filter((tt) => tt.attivo !== false && String(tt.tipo || '').toUpperCase() !== 'NOTTURNO' && tt.ora_inizio)
            .sort((x, y) => _pianoOra(x.ora_inizio) - _pianoOra(y.ora_inizio));
          for (const tt of presti) {
            if (!candidatoOk(n, { turno_codice: tt.codice }, tt, g, dstrW, dowW, true, 0)) continue;
            cella[n + '|' + g] = tt.codice;
            assegnatiRun.add(n + '|' + g);
            registraAssegnazione(n, tt.codice, g);
            oreMese[n] = (oreMese[n] || 0) + (parseFloat(tt.durata_ore) || 0);
            if (rigaDi[n + '|' + g]) sostituzioniWd.push({ id: rigaDi[n + '|' + g].id, codice: tt.codice });
            else
              nuove.push({
                collaboratore: n,
                data: dstrW,
                codice: tt.codice,
                protetto: false,
                generato: true,
                reparto_dip: _pianoReparto(),
              });
            wdExtra.push(n.split(' ')[0] + ' ' + g + ' ' + tt.codice);
            fatto = true;
            break;
          }
          if (!fatto) wdRestano.push(n.split(' ')[0] + ' ' + g);
          continue;
        }
        // gli altri WD del blocco: senza posto diventano riposo, non restano WD nel piano
        cella[n + '|' + g] = 'C';
        if (rigaDi[n + '|' + g]) sostituzioniWd.push({ id: rigaDi[n + '|' + g].id, codice: 'C' });
        wdDiventatiC.add(n + '|' + g);
        wdRiposo++;
      }
    })(n);
  }

  // ===== PASSATA FINALE: POSTI ANCORA SCOPERTI (controllo del 08/10/2026) =====
  // La riparazione, i riposi attorno alla domenica e i WD tolgono o spostano turni: chi
  // durante il giro principale era "pieno" (ore della settimana, giorni di fila...) a
  // fine bozza puo coprire. Prima nessuno riprovava: nella prova di novembre Zanella
  // (fisso sotto le sue ore) restava libero la domenica 22 con C0, C23 e C4 scoperti.
  // Si riprova ogni posto scoperto con TUTTE le regole (candidatoOk) e lo stesso ordine
  // del giro principale: chi deve lavorare (WD), fissi sotto il loro obiettivo, jolly
  // sotto la quota (prima la quota piu bassa), fissi, jolly. Solo qui il massimo del
  // mese non si riduce per il saldo dell anno (coprire il fabbisogno viene prima del
  // pareggio del saldo; mai oltre il massimo con la tolleranza).
  let tappatiFine = 0;
  if (scopertiFinali.length) {
    passataFinale = true;
    if (schemaB) schemaB.libero = true;
    const liberoFine = (n, g) => {
      const c = cella[n + '|' + g];
      return !c || c === 'WD' || (c === 'C' && wdDiventatiC.has(n + '|' + g));
    };
    const classeFine = (n, g) => {
      if (cella[n + '|' + g] === 'WD') return -1;
      const j = (_pianoCollabInfo(n) || {}).is_jolly ? 1 : 0;
      return gapOre(n) > 0 ? j : 2 + j;
    };
    const quotaFine = (n) => (obiettivo[n] > 0 ? oreConRiserva(n) / obiettivo[n] : 9);
    for (const sc of scopertiFinali.slice()) {
      await pausaB();
      const cand = nomi
        .filter(
          (n) =>
            liberoFine(n, sc.g) &&
            candidatoOk(n, { turno_codice: sc.codice }, sc.t, sc.g, sc.dstr, sc.dowG, liberoFine(n, sc.g), 0),
        )
        .sort((x, y) => {
          const cx = _pianoCoperturaCfg(_pianoCollabInfo(x)) ? 1 : 0;
          const cy = _pianoCoperturaCfg(_pianoCollabInfo(y)) ? 1 : 0;
          // sabato oltre le 23 a chi e indietro con le domeniche: per ultimo
          const sx = sabatoTardiPerde(x, sc.g, sc.dowG, sc.codice) ? 1 : 0;
          const sy = sabatoTardiPerde(y, sc.g, sc.dowG, sc.codice) ? 1 : 0;
          return (
            sx - sy ||
            cx - cy ||
            classeFine(x, sc.g) - classeFine(y, sc.g) ||
            quotaFine(x) - quotaFine(y) ||
            gapOre(y) - gapOre(x)
          );
        });
      if (!cand.length) continue;
      const n = cand[0];
      const k = n + '|' + sc.g;
      const prima = cella[k];
      cella[k] = sc.codice;
      assegnatiRun.add(k);
      registraAssegnazione(n, sc.codice, sc.g);
      oreMese[n] = (oreMese[n] || 0) + (parseFloat(sc.t.durata_ore) || 0);
      const sw = rigaDi[k] && sostituzioniWd.find((x) => x.id === rigaDi[k].id);
      if (sw) sw.codice = sc.codice;
      else if (prima === 'WD' && rigaDi[k]) sostituzioniWd.push({ id: rigaDi[k].id, codice: sc.codice });
      else
        nuove.push({
          collaboratore: n,
          data: sc.dstr,
          codice: sc.codice,
          protetto: false,
          generato: true,
          reparto_dip: _pianoReparto(),
        });
      if (prima === 'C' && wdDiventatiC.has(k)) {
        wdDiventatiC.delete(k);
        wdRiposo--;
      }
      const iS = scoperti.indexOf(sc.codice + ' giorno ' + sc.g);
      if (iS >= 0) scoperti.splice(iS, 1);
      scopertiFinali.splice(scopertiFinali.indexOf(sc), 1);
      tappatiFine++;
    }
  }
  passataFinale = false;

  // ===== POSTI SE POSSIBILE (fabbisogno a due livelli, Fase 2 Tavoli 19/11/2026) =====
  // Dopo tutti i posti obbligatori, i posti in piu del fabbisogno (quantita_extra, es. lunedi 22
  // obbligatori + 2 se possibile) si danno SOLO a chi e ancora sotto le sue ore (prima i fissi
  // piu lontani dall obiettivo, poi i jolly), con tutte le regole di sempre (candidatoOk). Un posto
  // per turno e giorno a ogni giro, su tutto il mese: cosi i posti in piu si spargono sul mese e non
  // finiscono nei primi giorni. Un giorno con posti obbligatori ancora scoperti non ne riceve.
  let desideratiDati = 0;
  let desideratiTot = 0;
  {
    const postiX = [];
    for (let g = 1; g <= nGiorni; g++) {
      if (giorniChiusi.has(g)) continue;
      for (const f of fabbG[g] || []) {
        const qx = parseInt(f.quantita_extra) || 0;
        if (qx > 0) {
          postiX.push({ f: f, g: g });
          desideratiTot += qx;
        }
      }
    }
    const copertiDi = (cod, g) =>
      nomiCella.filter((n) => cella[n + '|' + g] === cod && !altroSettore[n + '|' + g]).length;
    for (let giro = 0; giro < 12 && postiX.length; giro++) {
      let fatti = 0;
      for (const px of postiX) {
        await pausaB();
        const f = px.f;
        const g = px.g;
        const t = _pianoTurnoInfo(f.turno_codice);
        if (!t) continue;
        const q = parseInt(f.quantita) || 0;
        const qx = parseInt(f.quantita_extra) || 0;
        const have = copertiDi(f.turno_codice, g);
        if (have < q || have >= q + qx) continue;
        const dstrX = ym + '-' + String(g).padStart(2, '0');
        const dowX = new Date(dstrX + 'T12:00:00').getDay();
        const durX = parseFloat(t.durata_ore) || 0;
        const cand = nomi
          .filter(
            (n) =>
              gapOre(n) >= durX * 0.5 &&
              !_pianoCoperturaCfg(_pianoCollabInfo(n)) &&
              candidatoOk(n, f, t, g, dstrX, dowX, false, 0),
          )
          .sort((x, y) => {
            const jx = (_pianoCollabInfo(x) || {}).is_jolly && !garantitoIl(x, dowX) ? 1 : 0;
            const jy = (_pianoCollabInfo(y) || {}).is_jolly && !garantitoIl(y, dowX) ? 1 : 0;
            return jx - jy || gapOre(y) - gapOre(x) || x.localeCompare(y);
          });
        if (!cand.length) continue;
        const n = cand[0];
        cella[n + '|' + g] = f.turno_codice;
        assegnatiRun.add(n + '|' + g);
        registraAssegnazione(n, f.turno_codice, g);
        oreMese[n] = (oreMese[n] || 0) + durX;
        nuove.push({
          collaboratore: n,
          data: dstrX,
          codice: f.turno_codice,
          protetto: false,
          generato: true,
          reparto_dip: _pianoReparto(),
        });
        desideratiDati++;
        fatti++;
      }
      if (!fatti) break;
    }
  }

  // ===== PASSATA DI EQUILIBRIO DEI LIVELLI (regola equilibrio_livelli, v430) =====
  // Il giro principale assegna un posto alla volta: quando arrivano i turni della sera i
  // forti liberi possono essere gia sul pomeriggio. Qui, per ogni giorno, finche una
  // fascia non ha i forti richiesti (o ha il livello medio troppo basso), si cerca uno
  // SCAMBIO di turno fra un forte di una fascia che ne ha in piu e uno piu debole della
  // fascia scoperta. Solo fra turni messi da QUESTA bozza, con tutte le regole valide per
  // entrambi (candidatoOk); la copertura non cambia.
  let scambiEquilibrio = 0;
  {
    const regoleEq = _pianoRegoleGruppoDi('*')
      .concat(
        [...new Set(_pianoTurniReparto().map((t) => String(t.gruppo || '').toUpperCase()))].flatMap((gr) =>
          _pianoRegoleGruppoDi(gr),
        ),
      )
      .filter((rg) => String(rg.tipo_regola || '').toLowerCase() === 'equilibrio_livelli');
    const media = (a) => (a.length ? a.reduce((x, v) => x + v, 0) / a.length : null);
    for (const rg of regoleEq) {
      await pausaB();
      const pe = String(rg.valore || '').split('|');
      const fasce = _pianoFasceDaTesto(pe[0]);
      const forte = _pianoLivelloDaTesto(pe[1] || '') || 0;
      const minF = parseInt(pe[2]) || 0;
      const scarto = parseFloat(String(pe[3] || '').replace(',', '.')) || 0;
      const dows = pe[4] ? pe[4].split(',').map((x) => parseInt(x)) : null;
      const grR = String(rg.gruppo || '').toUpperCase();
      const inGruppo = (tx) => tx && (grR === '*' || String(tx.gruppo || '').toUpperCase() === grR);
      if (!fasce.length) continue;
      for (let g = 1; g <= nGiorni; g++) {
        if (giorniChiusi.has(g)) continue;
        const dstrE = ym + '-' + String(g).padStart(2, '0');
        const dowE = new Date(dstrE + 'T12:00:00').getDay();
        if (dows && !dows.includes((dowE + 6) % 7)) continue;
        for (let giro = 0; giro < 6; giro++) {
          // situazione del giorno: chi lavora, con quale turno e livello, in quali fasce
          const pres = [];
          nomiLv.forEach((x) => {
            const cod = cella[x + '|' + g];
            const tx = _pianoTurnoInfo(cod || '');
            if (!inGruppo(tx)) return;
            const lv = livelloDi(x);
            if (lv == null) return;
            const r = { codice: cod, data: dstrE };
            pres.push({ n: x, cod: cod, t: tx, lv: lv, fasce: fasce.map((f) => _pianoInFascia(r, f)) });
          });
          if (!pres.length) break;
          const mG = media(pres.map((q) => q.lv));
          const stato = fasce.map((f, i) => {
            const v = pres.filter((q) => q.fasce[i]);
            return { v: v, forti: v.filter((q) => forte && q.lv >= forte).length, m: media(v.map((q) => q.lv)) };
          });
          const problema = (s) =>
            s.v.length && ((forte && minF && s.forti < minF) || (scarto && s.m != null && s.m < mG - scarto));
          const iDebole = stato.findIndex(problema);
          if (iDebole < 0) break;
          const serveForte = forte && minF && stato[iDebole].forti < minF;
          // chi cede il posto: nella fascia debole, livello piu basso, turno messo dalla bozza
          const deboli = stato[iDebole].v.filter((q) => assegnatiRun.has(q.n + '|' + g)).sort((x, y) => x.lv - y.lv);
          // chi arriva: fuori dalla fascia debole, piu forte, e senza lasciare scoperta
          // una sua fascia (resta il minimo di forti dove era)
          const forti = pres
            .filter(
              (q) =>
                !q.fasce[iDebole] &&
                assegnatiRun.has(q.n + '|' + g) &&
                (serveForte ? q.lv >= forte : q.lv > stato[iDebole].m) &&
                q.fasce.every((dentro, i) => !dentro || !(forte && minF && q.lv >= forte) || stato[i].forti > minF),
            )
            .sort((x, y) => y.lv - x.lv);
          let fatto = false;
          for (const S of forti) {
            for (const W of deboli) {
              if (W.lv >= S.lv || W.cod === S.cod) continue;
              const durS = parseFloat(S.t.durata_ore) || 0;
              const durW = parseFloat(W.t.durata_ore) || 0;
              if (!candidatoOk(S.n, { turno_codice: W.cod }, W.t, g, dstrE, dowE, true, -durS, true)) continue;
              if (!candidatoOk(W.n, { turno_codice: S.cod }, S.t, g, dstrE, dowE, true, -durW, true)) continue;
              // scambio: S prende il turno di W e W quello di S
              cella[S.n + '|' + g] = W.cod;
              cella[W.n + '|' + g] = S.cod;
              togliAssegnazione(S.n, S.cod, g);
              togliAssegnazione(W.n, W.cod, g);
              registraAssegnazione(S.n, W.cod, g);
              registraAssegnazione(W.n, S.cod, g);
              oreMese[S.n] = (oreMese[S.n] || 0) - durS + durW;
              oreMese[W.n] = (oreMese[W.n] || 0) - durW + durS;
              for (const [nome, cod] of [
                [S.n, W.cod],
                [W.n, S.cod],
              ]) {
                const nn = nuove.find((x) => x.collaboratore === nome && x.data === dstrE);
                if (nn) nn.codice = cod;
                else {
                  const sw = rigaDi[nome + '|' + g] && sostituzioniWd.find((x) => x.id === rigaDi[nome + '|' + g].id);
                  if (sw) sw.codice = cod;
                }
              }
              scambiEquilibrio++;
              fatto = true;
              break;
            }
            if (fatto) break;
          }
          if (!fatto) break;
        }
      }
    }
  }

  // ===== PASSATA BLOCCHI COMPATTI (v453) =====
  // Il giro principale decide un giorno alla volta: chi copre un posto in un giorno puo
  // restare con un giorno di lavoro isolato o con un libero solo fra due blocchi corti
  // (3-1-1, 2-1-2, 1-1-3). Qui, persona per persona, ogni buco si prova a chiudere come
  // farebbe chi pianifica a mano, con due mosse fra turni messi da QUESTA bozza:
  //  - SCAMBIO DI GIORNI: A lavora d1 e riposa d2, B il contrario: A prende il turno di B in
  //    d2 e B quello di A in d1 (posti coperti identici, ore quasi uguali);
  //  - CESSIONE: il giorno isolato di A passa a B, libero quel giorno, se A e sopra le sue ore
  //    e B sotto.
  // Tutte le regole valgono per entrambi (candidatoOk: legge, domeniche, ore, idoneita); la
  // mossa resta solo se i buchi di A e B insieme scendono e le ore non si allontanano
  // dall obiettivo. La copertura non cambia mai: un buco che non si chiude resta e Controlla
  // le regole lo elenca.
  let blocchiChiusi = 0;
  const parBl = _pianoBlocchiParam();
  if (parBl.attivo) {
    const memoTipo = new Map(); // sigla -> tipo di giorno
    const tipoDi = (c) => {
      if (!memoTipo.has(c)) memoTipo.set(c, _pianoTipoGiornoBlocchi(c));
      return memoTipo.get(c);
    };
    const tipiDi = (n) => {
      const out = [];
      for (let k = -13; k <= nGiorni + 14; k++) {
        const c = codDi(n, k);
        out.push(k >= 1 && k <= nGiorni ? tipoDi(c) : c ? tipoDi(c) : 'X');
      }
      return out;
    };
    const buchiDi = (n) =>
      _pianoBlocchiEsente(n)
        ? []
        : PianoRegole.blocchiSpezzati(tipiDi(n), _pianoBlocchiPar(parBl, 14, 13 + nGiorni, true)).map((v) =>
            Object.assign(v, { g: v.i - 13 }),
          );
    // buchi pesati: un blocco accettato ma non preferito vale una frazione di un buco
    const pesoBuchi = (lista) => lista.reduce((t, v) => t + _pianoPesoBuco(v), 0);
    // cambi giorno/notte nei blocchi, sulla stessa scala dei buchi (0 con la regola spenta)
    const mistiDi = (n) => {
      if (!fasceB || _pianoBlocchiEsente(n)) return [];
      const fasce = [];
      for (let k = -13; k <= nGiorni; k++) {
        const c = codDi(n, k);
        fasce.push(c ? _pianoFasciaGiorno(c) : k >= 1 ? 'R' : 'X');
      }
      return PianoRegole.blocchiMisti(fasce, { da: 14, a: 13 + nGiorni, alterna: fasceAlt[n] });
    };
    const costoB = (n) => pesoBuchi(buchiDi(n)) + (fasceB ? _pianoFasceCosto(mistiDi(n)) / 60 : 0);
    // prima i buchi veri, poi i blocchi accettati ma non preferiti
    const buchiOrdinati = (n) => {
      const b = buchiDi(n);
      return b.filter((v) => v.tipo !== 'fuori_preferito').concat(b.filter((v) => v.tipo === 'fuori_preferito'));
    };
    const dstrDiG = (g) => ym + '-' + String(g).padStart(2, '0');
    const durDi = (cod) => parseFloat((_pianoTurnoInfo(cod) || {}).durata_ore) || 0;
    // cella spostabile: turno messo da questa bozza (non un WD, non un giorno chiuso)
    const mobileB = (n, g) =>
      g >= 1 && g <= nGiorni && !giorniChiusi.has(g) && assegnatiRun.has(n + '|' + g) && !rigaDi[n + '|' + g];
    const liberaB = (n, g) => g >= 1 && g <= nGiorni && !giorniChiusi.has(g) && !cella[n + '|' + g];
    const togliB = (n, g) => {
      const k = n + '|' + g;
      const cod = cella[k];
      togliAssegnazione(n, cod, g);
      delete cella[k];
      assegnatiRun.delete(k);
      const i = nuove.findIndex((x) => x.collaboratore === n && x.data === dstrDiG(g) && x.codice === cod);
      if (i >= 0) nuove.splice(i, 1);
      oreMese[n] = (oreMese[n] || 0) - durDi(cod);
      return cod;
    };
    const mettiB = (n, g, cod) => {
      const k = n + '|' + g;
      cella[k] = cod;
      assegnatiRun.add(k);
      registraAssegnazione(n, cod, g);
      oreMese[n] = (oreMese[n] || 0) + durDi(cod);
      nuove.push({
        collaboratore: n,
        data: dstrDiG(g),
        codice: cod,
        protetto: false,
        generato: true,
        reparto_dip: _pianoReparto(),
      });
    };
    const puoB = (n, g, cod) => {
      const t = _pianoTurnoInfo(cod);
      const dstr = dstrDiG(g);
      return (
        !!t && candidatoOk(n, { turno_codice: cod }, t, g, dstr, new Date(dstr + 'T12:00:00').getDay(), false, 0, true)
      );
    };
    // le ore si allontanano dall obiettivo (somma degli scarti di A e B) di piu di un ora?
    const scartoOre = (nn) => nn.reduce((t, n) => t + Math.abs(gapOre(n)), 0);
    // prova una mossa: togli [n,g], metti [n,g,cod]; resta se i buchi scendono
    const prova = (togli, metti, chi) => {
      const prima = chi.reduce((t, n) => t + costoB(n), 0);
      // PRIMA LA DOMANDA VELOCE (22/12/2026): i buchi scenderebbero? Quasi mai: inutile controllare
      // tutte le regole (candidatoOk era il 62% della bozza). Stesse condizioni, altro ordine:
      // stesso risultato
      const eraT = togli.map(([n, g]) => cella[n + '|' + g]);
      togli.forEach(([n, g]) => (cella[n + '|' + g] = ''));
      metti.forEach(([n, g, cod]) => (cella[n + '|' + g] = cod));
      const scendono = chi.reduce((t, n) => t + costoB(n), 0) < prima - 1e-9;
      metti.forEach(([n, g]) => delete cella[n + '|' + g]);
      togli.forEach(([n, g], i) => (cella[n + '|' + g] = eraT[i]));
      if (!scendono) return false;
      const oreP = scartoOre(chi);
      const tolti = togli.map(([n, g]) => [n, g, togliB(n, g)]);
      const messi = [];
      let ok = true;
      for (const [n, g, cod] of metti) {
        if (!puoB(n, g, cod)) {
          ok = false;
          break;
        }
        mettiB(n, g, cod);
        messi.push([n, g]);
      }
      if (ok && scartoOre(chi) <= oreP + 1.01) return true;
      messi.forEach(([n, g]) => togliB(n, g));
      tolti.forEach(([n, g, cod]) => mettiB(n, g, cod));
      return false;
    };
    for (let giro = 0; giro < PIANO_BLOCCHI_BOZZA.giri; giro++) {
      let cambiati = 0;
      for (const a of nomi) {
        await pausaB();
        let buchi = buchiOrdinati(a);
        for (let tent = 0; buchi.length && tent < 12; tent++) {
          await pausaB();
          const b0 = buchi[tent % buchi.length];
          let fatto = false;
          // giorni vicini al buco: quelli di lavoro di A che possono passare a un collega e
          // quelli liberi in cui A puo prendere un turno
          const lavA = [];
          const libA = [];
          for (let g = Math.max(1, b0.g - 6); g <= Math.min(nGiorni, b0.g + 6); g++) {
            if (mobileB(a, g)) lavA.push(g);
            else if (liberaB(a, g)) libA.push(g);
          }
          // CESSIONE del giorno isolato (A sopra le ore, B sotto)
          if (b0.tipo === 'lavoro_isolato' && mobileB(a, b0.g) && gapOre(a) < 0) {
            const cod = cella[a + '|' + b0.g];
            for (const b of nomi) {
              if (b === a || !liberaB(b, b0.g) || !(gapOre(b) > 0)) continue;
              if (prova([[a, b0.g]], [[b, b0.g, cod]], [a, b])) {
                fatto = true;
                break;
              }
            }
          }
          // SCAMBIO DI GIORNI
          for (const d1 of fatto ? [] : lavA) {
            if (fatto) break;
            const c1 = cella[a + '|' + d1];
            for (const d2 of libA) {
              if (fatto) break;
              for (const b of nomi) {
                if (b === a || !liberaB(b, d1) || !mobileB(b, d2)) continue;
                const c2 = cella[b + '|' + d2];
                if (Math.abs(durDi(c1) - durDi(c2)) > 1.01) continue;
                if (
                  prova(
                    [
                      [a, d1],
                      [b, d2],
                    ],
                    [
                      [a, d2, c2],
                      [b, d1, c1],
                    ],
                    [a, b],
                  )
                ) {
                  fatto = true;
                  break;
                }
              }
            }
          }
          // CESSIONI VICINE AL BUCO (16/10/2026, bozza di novembre Slots con 111 buchi): un giorno
          // di A passa a un collega libero quel giorno, oppure A prende il giorno di un collega
          // in un suo giorno libero (allunga il blocco). Restano solo se i buchi di tutti e due
          // scendono e le ore non si allontanano dall obiettivo (prova)
          for (const d1 of fatto || !PIANO_BLOCCHI_BOZZA.cessioni ? [] : lavA) {
            if (fatto) break;
            const c1 = cella[a + '|' + d1];
            for (const b of nomi) {
              if (b === a || !liberaB(b, d1)) continue;
              if (prova([[a, d1]], [[b, d1, c1]], [a, b])) {
                fatto = true;
                break;
              }
            }
          }
          for (const d2 of fatto || !PIANO_BLOCCHI_BOZZA.cessioni ? [] : libA) {
            if (fatto) break;
            for (const b of nomi) {
              if (b === a || !mobileB(b, d2)) continue;
              const c2 = cella[b + '|' + d2];
              if (prova([[b, d2]], [[a, d2, c2]], [a, b])) {
                fatto = true;
                break;
              }
            }
          }
          if (fatto) {
            blocchiChiusi++;
            cambiati++;
            buchi = buchiOrdinati(a);
            tent = -1;
          }
        }
      }
      if (!cambiati) break;
    }
    // BLOCCHI DI GIORNO E DI NOTTE: nello stesso giorno due persone si scambiano il turno (uno di
    // giorno, uno di notte) se cosi i loro blocchi si mescolano meno. Posti coperti e giorni di
    // lavoro non cambiano; tutte le regole valgono per tutti e due (prova)
    for (let giro = 0; fasceB && giro < PIANO_BLOCCHI_BOZZA.giri; giro++) {
      let cambiati = 0;
      for (const a of nomi) {
        await pausaB();
        for (const v of mistiDi(a).filter((x) => x.tipo === 'misto')) {
          const g0 = v.i - 13;
          let fatto = false;
          for (let d = Math.max(1, g0 - 4); d <= Math.min(nGiorni, g0 + 4) && !fatto; d++) {
            if (!mobileB(a, d)) continue;
            const c1 = cella[a + '|' + d];
            const f1 = _pianoFasciaGiorno(c1);
            for (const b of nomi) {
              if (b === a || !mobileB(b, d)) continue;
              const c2 = cella[b + '|' + d];
              if (_pianoFasciaGiorno(c2) === f1 || Math.abs(durDi(c1) - durDi(c2)) > 2.01) continue;
              if (
                prova(
                  [
                    [a, d],
                    [b, d],
                  ],
                  [
                    [a, d, c2],
                    [b, d, c1],
                  ],
                  [a, b],
                )
              ) {
                fatto = true;
                break;
              }
            }
          }
          if (fatto) {
            cambiati++;
            break; // i cambi della persona sono diversi: si rileggono al prossimo giro
          }
        }
      }
      if (!cambiati) break;
    }
  }

  // ===== CGF DEI FESTIVI LAVORATI IN QUESTO MESE =====
  // Chi ha appena ricevuto un turno in un festivo con diritto matura un
  // recupero: si mette nei giorni DOPO il festivo, con le stesse regole.
  for (const n of nomiCgf) {
    await pausaB();
    ((n) => {
      const festiviLav = [];
      let cgfMese = 0;
      for (let g = 1; g <= nGiorni; g++) {
        const cod = cella[n + '|' + g];
        if (!cod) continue;
        const dstrG = ym + '-' + String(g).padStart(2, '0');
        if (festiviCgf.has(dstrG) && _pianoTurnoInfo(cod) && !malattie[n + '|' + dstrG]) festiviLav.push(g);
        if (cod === 'CGF') cgfMese++;
      }
      // quanti restano da dare per il mese: festivi del mese + resta precedente - CGF gia' nel mese
      const dovuti = contoCgf[n].resta + festiviLav.length - cgfMese;
      if (dovuti <= 0) return;
      const preferiti = [];
      festiviLav.forEach((g) => {
        for (let k = g + 1; k <= Math.min(nGiorni, g + 10); k++) preferiti.push(k);
      });
      scriviCgf(n, _pianoPiazzaCgf(n, dovuti, Object.assign({}, ctxCgf, { preferiti: preferiti })));
    })(n);
  }

  // RIEMPIMENTO C: come nei piani fatti a mano, nessuna cella resta vuota ·
  // ogni giorno senza turno/assenza riceve C (congedo, 0 ore, rigenerabile)
  let nCongedi = 0;
  let nNdDiario = 0;
  for (const n of nomi) {
    await pausaB();
    ((n) => {
      const infoN = _pianoCollabInfo(n) || {};
      if (String(infoN.reparti_extra || '').trim()) return; // multi-reparto: niente C automatiche
      if (infoN.turni_solo_a_mano) return; // turni solo a mano (es. ufficio): i giorni li scrive chi pianifica
      for (let g = 1; g <= nGiorni; g++) {
        if (giorniChiusi.has(g)) continue;
        if (cella[n + '|' + g]) continue;
        const dstrG = ym + '-' + String(g).padStart(2, '0');
        // MALATTIA DEL DIARIO su un giorno vuoto: diventa una M vera, come scritta a mano
        // (conta le ore della M; decisione del titolare 08/10/2026). Congedi non pagati e
        // giorni fuori contratto restano vuoti.
        if (malDiario[n.toLowerCase() + '|' + dstrG]) {
          cella[n + '|' + g] = 'M';
          nuove.push({
            collaboratore: n,
            data: dstrG,
            codice: 'M',
            protetto: true,
            generato: false,
            reparto_dip: _pianoReparto(),
          });
          continue;
        }
        // ND REGISTRATA NEL DIARIO su un giorno vuoto (02/01/2027, segnalazione del titolare): diventa
        // una ND vera, con la nota del Diario (tolta dal Diario, la cella si libera: ndAllineaPiano).
        // Prima la C di riempimento copriva la ND che il calendario mostrava da sola.
        if (ndDiario[n + '|' + dstrG] && (!malattie[n + '|' + dstrG] || soloAssenza[n + '|' + dstrG])) {
          nNdDiario++;
          cella[n + '|' + g] = 'ND';
          nuove.push({
            collaboratore: n,
            data: dstrG,
            codice: 'ND',
            protetto: true,
            generato: false,
            commento: _ND_NOTA_DIARIO + ' - ' + getOperatore(),
            reparto_dip: _pianoReparto(),
          });
          continue;
        }
        // assenza in attesa di certificato su un giorno senza turno: resta il C
        if (malattie[n + '|' + dstrG] && !soloAssenza[n + '|' + dstrG]) continue;
        cella[n + '|' + g] = 'C';
        // COMPLEANNO: il congedo di quel giorno porta la nota, cosi' si vede
        // subito nel piano e nel briefing (la data di nascita e' in scheda)
        const _dnMD = infoN.data_nascita ? String(infoN.data_nascita).substring(5, 10) : '';
        nuove.push({
          collaboratore: n,
          data: dstrG,
          codice: 'C',
          protetto: false,
          generato: true,
          commento: _dnMD && _dnMD === dstrG.substring(5, 10) ? 'Compleanno' : null,
          reparto_dip: _pianoReparto(),
        });
        nCongedi++;
      }
    })(n);
  }
  await pausaB();
  if (!nuove.length && !sostituzioniWd.length) {
    if (auto) {
      auto.bozza = { celle: 0, scoperti: scoperti.length };
      return;
    }
    toast(
      'Niente da generare: fabbisogni già coperti' +
        (scoperti.length ? ' (' + scoperti.length + ' scoperti senza candidati)' : ''),
    );
    renderPiano();
    return;
  }
  window._pianoBozzaFase = 'Bozza pronta: conferma per scriverla';
  window._pianoBozzaScrive = true; // da qui Ferma non vale piu (si risponde alla conferma)
  if (
    !auto &&
    !(await chiediConferma(
      'Prepara il mese per ' +
        ym +
        ' (' +
        repartoLabel(_pianoReparto()) +
        '):\n\n• ' +
        (nuove.length + sostituzioniWd.length - nCgfAuto - nCongedi - nNdDiario) +
        ' turni da assegnare' +
        (nCgfAuto ? '\n• ' + nCgfAuto + ' CGF automatici (compensazione festivi lavorati)' : '') +
        (daCancellareCgf.length
          ? '\n• ' + daCancellareCgf.length + ' CGF automatici tolti (festivo non lavorato)'
          : '') +
        (nNdDiario ? '\n• ' + nNdDiario + ' ND registrate nel Diario' : '') +
        (nCongedi ? '\n• ' + nCongedi + ' congedi C di riempimento (giorni senza turno)' : '') +
        '\n• ' +
        scoperti.length +
        ' posti senza candidato idoneo' +
        (riparati ? ' (altri ' + riparati + ' risolti spostando un turno)' : '') +
        (tappatiFine ? '\n• ' + tappatiFine + ' posti coperti nella passata finale (dopo riposi e WD)' : '') +
        (desideratiTot
          ? '\n• ' +
            desideratiDati +
            ' posti «se possibile» coperti su ' +
            desideratiTot +
            ' (a chi è sotto le sue ore)'
          : '') +
        (scambiEquilibrio
          ? '\n• ' +
            scambiEquilibrio +
            ' scambi di turno per equilibrare forti e deboli nelle fasce (Equilibrio dei livelli)'
          : '') +
        (riposiSistemati
          ? '\n• ' + riposiSistemati + ' riposi attorno alla domenica sistemati spostando un turno a un collega'
          : '') +
        (blocchiChiusi
          ? '\n• ' + blocchiChiusi + ' buchi nei blocchi chiusi scambiando giorni fra colleghi (Blocchi compatti)'
          : '') +
        (riposiRestano.length
          ? '\n• riposo attorno alla domenica ancora da sistemare a mano: ' + riposiRestano.join(', ')
          : '') +
        '\n\nLe celle esistenti (vacanze, protette, malattie) NON vengono toccate.\nLa bozza si può togliere con "Svuota il mese". Procedere?',
    ))
  ) {
    // Le C di riempimento e le vacanze sono gia' state riscritte per poter
    // calcolare la bozza: chi rinuncia deve ritrovare il mese com'era.
    await _pianoRipristinaUltimoSnapshot("Bozza annullata: il mese è tornato com'era");
    return;
  }
  window._pianoBozzaFase = 'Scrivo la bozza…';
  try {
    for (const idC of daCancellareCgf) await secDel('piano', 'id=eq.' + idC);
    let inseriteTot = 0;
    for (let i = 0; i < nuove.length; i += 2500) {
      const r2 = await _rpcSicura('piano_bulk_upsert', { p_token: getOpToken(), p_rows: nuove.slice(i, i + 2500) });
      inseriteTot += (r2 && r2.inserite) || 0;
    }
    const r = { inserite: inseriteTot };
    if (nuove.length && !inseriteTot) throw new Error('nessuna cella scritta dal database');
    // il database non sovrascrive una cella gia presente (una per persona e giorno):
    // se qualcuna e stata scartata si dice, invece di lasciare un buco nascosto
    if (inseriteTot < nuove.length && !auto)
      toastErrore(
        nuove.length -
          inseriteTot +
          ' celle della bozza non scritte: in quei giorni c’era già una cella (scritta da un altro settore o nel frattempo). Controlla gli Avvisi',
      );
    for (const sw of sostituzioniWd) {
      await secPatch('piano', 'id=eq.' + sw.id, {
        codice: sw.codice,
        protetto: false,
        generato: true,
        operatore: getOperatore(),
        updated_at: new Date().toISOString(),
      });
    }
    logAzione(
      auto ? 'Piano: bozza generata in automatico' : 'Piano: bozza generata',
      ym + ' · ' + nuove.length + ' turni, ' + scoperti.length + ' scoperti',
    );
    if (auto) {
      auto.bozza = {
        celle: inseriteTot,
        volute: nuove.length,
        scoperti: scoperti.length,
        cgf: nCgfAuto,
        congedi: nCongedi,
        riposiDaSistemare: riposiRestano.slice(),
        blocchiChiusi: blocchiChiusi,
        schema: schemaB ? schemaB.info : null,
        desiderati: { dati: desideratiDati, tot: desideratiTot },
      };
      return;
    }
    toast(
      'Bozza generata: ' +
        r.inserite +
        ' celle scritte' +
        (r.inserite < nuove.length ? ' su ' + nuove.length + ' (le altre esistevano già)' : '') +
        (scoperti.length ? ' · ' + scoperti.length + ' scoperti' : '') +
        (wdExtra.length ? ' · ' + wdExtra.length + ' turni presto in più accanto alle vacanze' : '') +
        (wdRestano.length ? ' · ' + wdRestano.length + ' WD senza turno diurno (vedi Valida)' : ''),
    );
    _pianoViolLista = null;
    _pianoViolCelle = {};
    // esito per "Prepara il mese" (piano-core.js), che propone poi Migliora la bozza
    window._pianoUltimaBozza = { ym: ym, celle: r.inserite, scoperti: scoperti.length };
    await renderPiano();
    // posti scoperti: il programma dice perche e cosa manca (personale, formazione, impostazioni)
    if (scoperti.length && typeof pianoPercheScoperti === 'function' && !window._pianoPreparaInCorso)
      if (
        await chiediConferma(
          scoperti.length +
            (scoperti.length === 1 ? ' posto è rimasto scoperto' : ' posti sono rimasti scoperti') +
            '. Vuoi vedere perché e cosa manca (personale, formazione, impostazioni)? Prima puoi anche provare Migliora la bozza (menu Sistema): Perché manca qualcuno resta nel menu Controlla.',
          { titolo: 'Posti scoperti', ok: 'Vedi perché', annulla: 'Dopo' },
        )
      )
        await pianoPercheScoperti();
  } catch (e) {
    console.error(e);
    if (auto) throw e;
    toast('Errore generazione bozza');
  }
}

// SVUOTA IL MESE E GIORNI CHIUSI (16/10/2026, segnalazione del titolare): prima Svuota
// cancellava tutto il mese con un unica cancellazione per intervallo, anche i giorni
// passati chiusi dal lucchetto, senza permesso e senza dirlo; il suo Annulla poi non li
// rimetteva ("i giorni chiusi non si toccano") e l 1-15 ottobre restava vuoto.
// Ora Svuota toglie solo i giorni aperti (dal primo giorno non chiuso alla fine del mese)
// e dice quante celle dei giorni chiusi restano. Anche i giorni chiusi solo con il
// permesso "Giorni chiusi" (o da admin), scegliendolo apposta e scrivendo il motivo, che
// resta nel registro. Funzione pura (test/piano-svuota.test.js): righe del settore,
// ultimo giorno del mese, bloccato(dstr) -> { daAperto, aperte, chiuse, giorniChiusi, assenze }.
// ASSENZE (16/10/2026): le ND (modulo 1187) e le malattie M / M1 (Diario) non si svuotano
// mai, nei giorni aperti come in quelli chiusi: il modulo ND 1187 segue le celle ND del
// mese (modulo-nd.js) e uno Svuota lo toglieva o lo accorciava da solo; le malattie si
// tolgono dalla loro registrazione. Restano in assenze, fuori da aperte e chiuse.
// ASS (controllo 23/10/2026, D4): l assenza in attesa di certificato e una registrazione
// «Assenza» del Diario con il Rapporto, come la malattia: prima Svuota TUTTE la toglieva e
// la registrazione restava
const PIANO_SVUOTA_TIENI = ['ND', 'M', 'M1', 'ASS'];
function _pianoSvuotaCalcola(righe, ym, ultimo, bloccato) {
  let daAperto = null;
  for (let g = 1; g <= ultimo; g++) {
    const d = ym + '-' + String(g).padStart(2, '0');
    if (!bloccato(d)) {
      daAperto = d;
      break;
    }
  }
  const dt = (r) => String(r.data).substring(0, 10);
  const assenza = (r) => PIANO_SVUOTA_TIENI.includes(String(r.codice || '').toUpperCase());
  const assenze = (righe || []).filter(assenza);
  const altre = (righe || []).filter((r) => !assenza(r));
  const chiuse = altre.filter((r) => !daAperto || dt(r) < daAperto);
  const aperte = altre.filter((r) => daAperto && dt(r) >= daAperto);
  return { daAperto, aperte, chiuse, giorniChiusi: [...new Set(chiuse.map(dt))].sort(), assenze };
}
function _pianoSvuotaStato() {
  const ym = _pianoMeseSel;
  const mieC = _pianoRighe.filter((r) => _repartoDi(r) === _pianoReparto());
  return Object.assign(
    { ym: ym, mieC: mieC },
    _pianoSvuotaCalcola(mieC, ym, _pianoUltimoGiorno(ym), _pianoGiornoBloccato),
  );
}
function _pianoGiorniTxt(giorni) {
  const gg = (d) => d.split('-').reverse().join('.');
  if (!giorni.length) return '';
  return giorni.length === 1 ? 'il ' + gg(giorni[0]) : 'dal ' + gg(giorni[0]) + ' al ' + gg(giorni[giorni.length - 1]);
}
async function cancellaBozzaPiano() {
  if (!_pianoAzioneAutoConsentita('genera')) return; // azione automatica: permesso apposito
  // IDENTICO a Turnivo (cancella_piano): elimina le celle NON protette del mese;
  // opzione "cancella tutto" per includere anche le protette.
  if (!puoGestirePiano()) return;
  const ym = _pianoMeseSel;
  // si contano SOLO le celle di questo settore, come quelle che si cancellano (prima si
  // contavano anche quelle di chi copre da un altro settore: "TUTTE (120)" e poi "110 rimosse")
  const sv = _pianoSvuotaStato();
  const nonProtette = sv.aperte.filter((r) => !r.protetto).length;
  const protette = sv.aperte.length - nonProtette;
  const nChiuse = sv.chiuse.length;
  const puoPassato = puoSbloccareGiorniChiusi();
  const meseTxt = new Date(ym + '-01T12:00:00').toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });
  const b = document.getElementById('pwd-modal-content');
  const chiusiTxt = nChiuse
    ? '<p style="margin-bottom:14px;font-size:var(--fs-md,.875rem)"><b>Giorni chiusi (' +
      escP(_pianoGiorniTxt(sv.giorniChiusi)) +
      '): ' +
      nChiuse +
      (nChiuse === 1 ? ' cella resta come è.' : ' celle restano come sono.') +
      '</b> I giorni passati sono un documento: ' +
      (puoPassato
        ? 'per svuotare anche quelli spunta la casella qui sotto; ti chiedo il motivo, che resta nel registro.'
        : 'per svuotarli serve il permesso "Giorni chiusi" (o l’amministratore).') +
      '</p>' +
      (puoPassato
        ? '<label style="display:flex;gap:8px;align-items:center;margin-bottom:14px;font-size:var(--fs-md,.875rem)"><input type="checkbox" id="svuota-anche-chiusi"> Svuota anche i giorni chiusi (' +
          nChiuse +
          ' celle, serve un motivo)</label>'
        : '')
    : '';
  const daTxt =
    sv.daAperto && sv.daAperto > ym + '-01'
      ? ' dal ' + sv.daAperto.split('-').reverse().join('.') + ' alla fine del mese'
      : '';
  b.innerHTML =
    '<h3>Svuota il piano di ' +
    escP(meseTxt) +
    ' · ' +
    escP(typeof repartoLabel === 'function' ? repartoLabel(_pianoReparto()) : _pianoReparto()) +
    '</h3><p style="margin-bottom:14px;font-size:var(--fs-md,.875rem)">' +
    (sv.daAperto
      ? 'Giorni aperti' +
        daTxt +
        ': ' +
        nonProtette +
        ' celle scritte dalla bozza o senza lucchetto, ' +
        protette +
        ' con il lucchetto (vacanze, scritte a mano).'
      : 'Il mese è tutto chiuso: nessun giorno aperto da svuotare.') +
    ' Si può annullare con Annulla.</p>' +
    chiusiTxt +
    (sv.assenze.length
      ? '<p style="margin-bottom:14px;font-size:var(--fs-md,.875rem)">Restano sempre ' +
        sv.assenze.length +
        ' assenze (ND del modulo 1187, malattie M e assenze ASS del Diario): si tolgono dalla cella o dalla loro registrazione, mai con Svuota.</p>'
      : '') +
    '<div class="pwd-modal-btns"><button class="btn-modal-cancel" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">Annulla</button>' +
    '<button class="btn-modal-ok" onclick="eseguiCancellaPiano(false)">Solo senza lucchetto (' +
    nonProtette +
    ')</button>' +
    (puoAzioniAutoPiano('cancella')
      ? '<button class="btn-modal-ok" style="background:var(--accent)" onclick="eseguiCancellaPiano(true)">TUTTE (' +
        sv.aperte.length +
        ')</button>'
      : '') +
    '</div>';
  document.getElementById('pwd-modal').classList.remove('hidden');
}
// una alla volta con le altre operazioni lunghe del Piano (pianoLunga in piano-core.js, D2)
function eseguiCancellaPiano(tutto, ancheChiusi) {
  return pianoLunga('Svuota il mese', () => _eseguiCancellaPianoEsegui(tutto, ancheChiusi));
}
async function _eseguiCancellaPianoEsegui(tutto, ancheChiusi) {
  // solo le celle generate = Genera piano; anche le protette = Cancellazioni di massa
  if (!_pianoAzioneAutoConsentita(tutto ? 'cancella' : 'genera')) return;
  if (ancheChiusi === undefined) {
    const cb = document.getElementById('svuota-anche-chiusi');
    ancheChiusi = !!(cb && cb.checked);
  }
  document.getElementById('pwd-modal').classList.add('hidden');
  const sv = _pianoSvuotaStato();
  const ym = sv.ym;
  const a = ym + '-' + String(_pianoUltimoGiorno(ym)).padStart(2, '0');
  const filtroTutto = (l) => (tutto ? l : l.filter((r) => !r.protetto));
  const chiuseTolte = ancheChiusi ? filtroTutto(sv.chiuse) : [];
  const chiuseLasciate = ancheChiusi ? sv.chiuse.length - chiuseTolte.length : sv.chiuse.length;
  const n = filtroTutto(sv.aperte).length + chiuseTolte.length;
  if (!n) {
    toast(
      sv.chiuse.length && !ancheChiusi
        ? 'Niente da cancellare nei giorni aperti: le ' + sv.chiuse.length + ' celle dei giorni chiusi restano'
        : 'Niente da cancellare',
    );
    return;
  }
  if (
    tutto &&
    !(await chiediConferma(
      'ATTENZIONE: verranno eliminate ANCHE le celle protette (vacanze, inserimenti manuali)' +
        (chiuseTolte.length ? ', anche nei giorni chiusi (' + _pianoGiorniTxt(sv.giorniChiusi) + ')' : '') +
        '. Confermi?',
    ))
  )
    return;
  // i giorni chiusi si svuotano solo con il permesso e il motivo (registro)
  if (chiuseTolte.length) {
    if (!puoSbloccareGiorniChiusi()) {
      toast('Giorni chiusi: per svuotarli serve il permesso "Giorni chiusi"');
      return;
    }
    if (
      !(await _pianoSbloccaGiorni(
        [...new Set(chiuseTolte.map((r) => String(r.data).substring(0, 10)))].sort(),
        'Svuota il mese anche nei giorni passati: ' + chiuseTolte.length + ' celle tolte.',
      ))
    )
      return;
  }
  const da = chiuseTolte.length || !sv.daAperto ? ym + '-01' : sv.daAperto;
  _pianoUndoSnap(
    'cancella piano ' + ym + (tutto ? ' (tutto)' : '') + (chiuseTolte.length ? ' (giorni chiusi compresi)' : ''),
  );
  try {
    await secDel(
      'piano',
      'data=gte.' +
        da +
        '&data=lte.' +
        a +
        '&reparto_dip=eq.' +
        _pianoReparto() +
        (tutto ? '' : '&protetto=eq.false') +
        // ND e malattie restano sempre (vedi _pianoSvuotaCalcola)
        PIANO_SVUOTA_TIENI.map((c) => '&codice=neq.' + c).join(''),
    );
    logAzione(
      'Piano: cancellato',
      ym +
        ' · ' +
        n +
        ' celle (tutto=' +
        tutto +
        ')' +
        (chiuseTolte.length
          ? ' · giorni chiusi compresi (' + chiuseTolte.length + ')'
          : chiuseLasciate
            ? ' · ' + chiuseLasciate + ' celle dei giorni chiusi lasciate'
            : ''),
    );
    toast(
      'Piano svuotato: ' +
        n +
        ' celle tolte' +
        (!ancheChiusi && chiuseLasciate
          ? '; ' + chiuseLasciate + ' dei giorni chiusi (' + _pianoGiorniTxt(sv.giorniChiusi) + ') restano'
          : '') +
        ' (si può annullare con Annulla)',
      6000,
    );
    _pianoViolCelle = {};
    _pianoViolLista = null;
    renderPiano();
  } catch (e) {
    toastErrore('Piano NON svuotato: ' + ((e && e.message) || e), 8000);
  }
}

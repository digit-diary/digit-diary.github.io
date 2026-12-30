/**
 * Diario Collaboratori · Casino Lugano SA
 * © 2026 Suisse Prestige Sagl, Via Rinaldo Simen 18, 6900 Lugano, Svizzera. Tutti i diritti riservati.
 * Uso consentito solo con licenza (vedi il file LICENZA).
 * File: piano-chiusura.js
 *
 * CHIUSURA DELL ANNO (22/12/2026, richiesta del titolare): quello che resta al 31 dicembre passa
 * all anno dopo, tutto e senza limiti: giorni di vacanza non fatti, CGF non goduti, saldo ore in piu
 * o in meno. Il programma calcola (stessi numeri della scheda Crediti), chi gestisce il piano
 * controlla, corregge se serve e conferma. Si puo rifare: riscrive gli stessi riporti.
 *
 * Dove si scrive: piano_cgf_riporto (riporto = CGF, vacanze = giorni) e piano_saldo_iniziale (ore,
 * al 31.12), con anno = quello nuovo. La nota ricorda il numero calcolato quel giorno: se dopo il
 * piano di dicembre cambia, la pagina e la scheda Crediti lo dicono.
 */

const CHIUSURA_PRIMO_ANNO = 2026; // prima il programma non aveva i dati di un anno intero

function _chiusuraNum(x) {
  if (x == null || String(x).trim() === '') return null;
  const n = parseFloat(String(x).trim().replace(/\s/g, '').replace(',', '.').replace(/−/g, '-'));
  return isNaN(n) ? NaN : n;
}
function _chiusuraFmt(n) {
  return n == null ? '' : String(Math.round(n * 100) / 100).replace('.', ',');
}
// il numero calcolato il giorno della chiusura, scritto nella nota («... calcolato: CGF 2, vacanze 5»)
function _chiusuraNota(anno, valori) {
  return (
    'Chiusura ' +
    anno +
    ', calcolato: ' +
    Object.keys(valori)
      .map((k) => k + ' ' + (valori[k] == null ? '-' : Math.round(valori[k] * 100) / 100))
      .join(', ')
  );
}
function _chiusuraDaNota(nota, voce) {
  const m = new RegExp(voce + ' (-?\\d+(?:\\.\\d+)?)(?![\\d.])').exec(String(nota || ''));
  return /^Chiusura \d{4}, calcolato:/.test(String(nota || '')) && m ? parseFloat(m[1]) : null;
}
// PURA: una voce da riportare. adesso = quanto risulta oggi, riga = riporto gia salvato (o null),
// valore/nota della riga. Ritorna { proposta, stato }: '' da fare, 'fatto', 'cambiato' (dopo la
// chiusura il conto e diverso), 'mano' (riporto scritto a mano, si tiene)
function _chiusuraVoce(adesso, salvato, nota, voce) {
  if (salvato == null) return { proposta: adesso, stato: adesso == null ? 'vuoto' : '' };
  const allora = _chiusuraDaNota(nota, voce);
  if (allora == null) return { proposta: salvato, stato: 'mano' };
  if (adesso != null && Math.abs(allora - adesso) > 0.049) {
    // corretto a mano alla chiusura: si propone lo stesso scarto sul numero di adesso
    return { proposta: Math.round((adesso + (salvato - allora)) * 100) / 100, stato: 'cambiato' };
  }
  return { proposta: salvato, stato: 'fatto' };
}

// I NUMERI AL 31 DICEMBRE del settore aperto. Le memorie del Piano (riporti, saldo) tornano com erano
async function _chiusuraDati(anno) {
  const memoria = [_pianoSaldoIniz, _pianoCgfRiporto, window._pianoSaldoAnnoDati, _pianoVacRiporto];
  const rep = _pianoReparto();
  try {
    await _pianoCaricaFestivita(anno);
    await _pianoCaricaSaldoIniziale(anno);
    window._pianoSaldoAnnoDati = await _pianoSaldoAnnoCalcola(anno);
    const crediti = await _pianoCreditiDati(anno);
    const nomi = crediti.filter((d) => d.cgf || !d.jolly).map((d) => d.nome);
    await _pianoCaricaCgfRiporto(anno);
    const fine = anno + '-12-31';
    const cgf = _pianoContabilitaCgf(await _pianoCaricaRigheCgf(String(anno), fine), nomi, String(anno), fine);
    // la riga della persona, in qualunque settore sia scritta
    const filtro = '?anno=eq.' + (anno + 1) + '&limit=5000';
    const [ripCgf, ripOre] = await Promise.all([
      secGet('piano_cgf_riporto' + filtro),
      secGet('piano_saldo_iniziale' + filtro),
    ]);
    const diCgf = {};
    const diOre = {};
    Object.values(_pianoRigheDellaPersona(ripCgf)).forEach((r) => (diCgf[r.collaboratore] = r));
    Object.values(_pianoRigheDellaPersona(ripOre)).forEach((r) => (diOre[r.collaboratore] = r));
    const dati = window._pianoSaldoAnnoDati;
    // mesi con il piano a meta: le ore dovute contano tutte, quelle scritte no (Tavoli: ottobre con
    // 18 giorni dava -70 ore a tutti). Per queste persone le ore non si propongono
    const parzialiDi = (nome) => {
      const out = [];
      for (let m = 1; m <= 12; m++) {
        const mm = String(m).padStart(2, '0');
        const k = nome + '|' + mm;
        const scritti = (dati.giorniScritti || {})[k] || 0;
        if (!scritti || dati.rettMese[k] != null || dati.timbMese[k] != null) continue;
        if (_pianoMeseDentroRiporto(nome, anno, mm)) continue;
        if (scritti < _pianoGgDovuti(nome, anno + '-' + mm) * 0.9) out.push(MESI_FULL[m - 1]);
      }
      return out;
    };
    const righe = crediti
      .filter((d) => !d.jolly)
      .map((d) => {
        const info = _pianoCollabInfo(d.nome) || {};
        const rc = diCgf[d.nome] || null;
        const ro = diOre[d.nome] || null;
        const adesso = {
          vacanze: d.vac ? d.vac.resta : null,
          cgf: d.cgf && cgf[d.nome] ? cgf[d.nome].resta : null,
          ore: d.saldoOre,
        };
        const finito = !!info.data_fine_rapporto && String(info.data_fine_rapporto).substring(0, 10) <= fine;
        return {
          nome: d.nome,
          senzaData: d.senzaData,
          finito: finito,
          // chi lavora in due settori si chiude una volta sola, nel settore di casa
          casa: _repartoDi(info) !== rep ? _repartoDi(info) : '',
          parziali: parzialiDi(d.nome),
          adesso: adesso,
          rigaCgf: rc,
          rigaOre: ro,
          vacanze: _chiusuraVoce(adesso.vacanze, rc ? _chiusuraNum(rc.vacanze) : null, rc && rc.nota, 'vacanze'),
          cgf: _chiusuraVoce(adesso.cgf, rc ? _chiusuraNum(rc.riporto) : null, rc && rc.nota, 'CGF'),
          ore: _chiusuraVoce(adesso.ore, ro ? _chiusuraNum(ro.ore) : null, ro && ro.nota, 'ore'),
        };
      });
    // mesi senza piano nel programma: per quelli il saldo ore non conta niente
    const conPiano = dati.mesiSettore || {};
    const mesiVuoti = [];
    for (let m = 1; m <= 12; m++) if (!conPiano[String(m).padStart(2, '0')]) mesiVuoti.push(MESI_FULL[m - 1]);
    return { anno: anno, reparto: rep, righe: righe, mesiVuoti: mesiVuoti };
  } finally {
    _pianoSaldoIniz = memoria[0];
    _pianoCgfRiporto = memoria[1];
    window._pianoSaldoAnnoDati = memoria[2];
    _pianoVacRiporto = memoria[3];
  }
}
// anno da chiudere guardando un mese: fino a giugno quello prima, poi quello in corso
function _chiusuraAnnoDi(ym) {
  const a = parseInt(String(ym).substring(0, 4));
  return parseInt(String(ym).substring(5, 7)) <= 6 ? a - 1 : a;
}
function _chiusuraRiepilogo(righe) {
  const voci = ['vacanze', 'cgf', 'ore'];
  const utili = righe.filter((r) => !r.finito && !r.casa);
  return {
    daFare: utili.filter((r) => voci.some((v) => r[v].stato === '' && r.adesso[v])).length,
    cambiati: utili.filter((r) => voci.some((v) => r[v].stato === 'cambiato')).length,
    chiuso: utili.some((r) => voci.some((v) => ['fatto', 'cambiato'].includes(r[v].stato))),
  };
}
// AVVISO nella scheda Crediti, da gennaio a giugno: anno prima non chiuso, o cambiato dopo la chiusura
async function _chiusuraAvviso(ym) {
  const anno = parseInt(String(ym).substring(0, 4)) - 1;
  if (anno < CHIUSURA_PRIMO_ANNO || parseInt(String(ym).substring(5, 7)) > 6) return '';
  let r;
  try {
    r = _chiusuraRiepilogo((await _chiusuraDati(anno)).righe);
  } catch (e) {
    console.warn('chiusura dell anno', e);
    return '';
  }
  const testo = r.cambiati
    ? 'Dopo la chiusura del ' +
      anno +
      ' i conti di ' +
      (r.cambiati === 1 ? 'una persona sono cambiati' : r.cambiati + ' persone sono cambiati') +
      ': controlla e conferma di nuovo.'
    : !r.chiuso && r.daFare
      ? 'Il ' +
        anno +
        " non è ancora chiuso: vacanze e ore rimaste non sono ancora passate a quest'anno (" +
        r.daFare +
        (r.daFare === 1 ? ' persona' : ' persone') +
        ').'
      : '';
  if (!testo) return '';
  return (
    '<div class="nota-warn" style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:10px;padding:10px 14px;border-left:4px solid var(--c-oro,#8b6914);background:var(--paper2)"><span style="flex:1;min-width:220px">' +
    escP(testo) +
    '</span><button class="btn-export" onclick="pianoChiusuraAnno(' +
    anno +
    ')">Apri la chiusura ' +
    anno +
    '</button></div>'
  );
}

// ---------------------------------------------------------------- finestra
const _CHIUSURA_STATI = {
  '': '',
  vuoto: '',
  fatto: 'già riportato',
  mano: 'scritto a mano',
  cambiato: 'il conto è cambiato',
};
let _chiusuraAperta = null;
async function pianoChiusuraAnno(anno) {
  anno = anno || _chiusuraAnnoDi(_pianoMeseSel);
  if (anno < CHIUSURA_PRIMO_ANNO)
    return mostraAvviso('Il primo anno che si può chiudere è il ' + CHIUSURA_PRIMO_ANNO + '.');
  if (!puoGestirePiano() && !isAdmin()) return toastErrore('Serve il permesso di gestire il piano');
  const box = document.getElementById('pwd-modal-content');
  box.innerHTML =
    "<h3>Chiusura dell'anno " +
    anno +
    '</h3><p style="padding:20px 0;color:var(--muted)">Calcolo i conti al 31 dicembre…</p>';
  document.getElementById('pwd-modal').classList.remove('hidden');
  let D;
  try {
    D = await _chiusuraDati(anno);
  } catch (e) {
    box.innerHTML =
      "<h3>Chiusura dell'anno " +
      anno +
      '</h3><p>Conti non riusciti: ' +
      escP((e && e.message) || String(e)) +
      '</p><div class="pwd-modal-btns"><button class="btn-modal-cancel" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">Chiudi</button></div>';
    return;
  }
  _chiusuraAperta = D;
  const senza = D.righe.filter((r) => r.senzaData);
  const banda = _pianoSaldoBanda();
  const presto = _pianoOggiStr() < anno + '-12-31';
  const casella = (r, i, v, et) => {
    const x = r[v];
    const incompleto = v === 'ore' && r.parziali && r.parziali.length && x.stato === '';
    const val = (r.finito && x.stato === '') || incompleto ? null : x.proposta;
    const col = x.stato === 'cambiato' ? 'var(--c-rosso,#c0392b)' : 'var(--muted)';
    return (
      '<td style="white-space:nowrap">' +
      (r.adesso[v] == null
        ? '<span style="color:var(--muted)">-</span>'
        : v === 'ore' && (r.adesso[v] > banda.max || r.adesso[v] < banda.min)
          ? '<b style="color:var(--c-rosso,#c0392b)" title="Fuori dal saldo normale (da ' +
            banda.min +
            ' a +' +
            banda.max +
            '): controlla prima di riportare">' +
            _chiusuraFmt(r.adesso[v]) +
            '</b>'
          : _chiusuraFmt(r.adesso[v])) +
      (r.casa
        ? '</td><td></td>'
        : '</td><td><input type="text" inputmode="decimal" data-ch="' +
          i +
          '|' +
          v +
          '" aria-label="' +
          escP(et + ' di ' + r.nome + ' da riportare') +
          '" value="' +
          _chiusuraFmt(val) +
          '" style="width:64px;text-align:right;padding:4px 6px' +
          (x.stato === 'cambiato' ? ';border-color:' + col : '') +
          '">' +
          (_CHIUSURA_STATI[x.stato]
            ? '<div style="font-size:var(--fs-xs,.75rem);color:' + col + '">' + _CHIUSURA_STATI[x.stato] + '</div>'
            : '') +
          (incompleto
            ? '<div style="font-size:var(--fs-xs,.75rem);color:var(--c-rosso,#c0392b);white-space:normal">piano incompleto: ' +
              escP(r.parziali.join(', ')) +
              '</div>'
            : '') +
          '</td>')
    );
  };
  box.innerHTML =
    "<h3>Chiusura dell'anno " +
    anno +
    ' · ' +
    escP(repartoLabel(D.reparto)) +
    '</h3>' +
    '<p style="font-size:var(--fs-md,.875rem);line-height:1.5;margin-bottom:8px">Quello che resta al 31 dicembre ' +
    anno +
    ' passa al ' +
    (anno + 1) +
    ', tutto. In ogni coppia di colonne: a sinistra quanto risulta adesso, a destra quanto si riporta, che si può correggere. Casella vuota = niente riporto. Il segno meno vuol dire preso o lavorato in meno.</p>' +
    (presto
      ? '<p style="font-size:var(--fs-md,.875rem);color:var(--c-oro,#8b6914)"><b>Il ' +
        anno +
        ' non è ancora finito.</b> Se il piano cambia ancora, il programma lo segnala e basta confermare di nuovo.</p>'
      : '') +
    (senza.length
      ? '<p style="font-size:var(--fs-md,.875rem);color:var(--c-rosso,#c0392b)">' +
        (senza.length === 1 ? 'A una persona' : 'A ' + senza.length + ' persone') +
        ' (segnate con *) manca la data di assunzione: le vacanze non si possono calcolare. Metti la data nella scheda e riapri, oppure scrivi i giorni a mano qui.</p>'
      : '') +
    (D.mesiVuoti.length
      ? '<p style="font-size:var(--fs-md,.875rem);color:var(--c-oro,#8b6914)">Mesi senza piano in questo settore: <b>' +
        escP(D.mesiVuoti.join(', ')) +
        '</b>. Le loro ore non sono nel saldo.</p>'
      : '') +
    (D.righe.some((r) => r.parziali && r.parziali.length && !r.casa)
      ? '<p style="font-size:var(--fs-md,.875rem);color:var(--c-rosso,#c0392b)">Dove il piano di un mese è incompleto le ore mancanti sembrano un debito che non c’è: la casella delle ore resta vuota. Completa quel mese, oppure scrivi le ore reali in Saldi › Saldo ore, e riapri.</p>'
      : '') +
    '<div class="chiusura-tabella" style="max-height:46vh;overflow:auto"><table class="piano-table" style="min-width:100%;font-size:var(--fs-md,.875rem)"><thead><tr><th style="text-align:left">Collaboratore</th><th colspan="2">Vacanze (giorni)</th><th colspan="2">CGF</th><th colspan="2">Ore</th></tr></thead><tbody>' +
    D.righe
      .map(
        (r, i) =>
          '<tr><td style="text-align:left;font-weight:600">' +
          escP(r.nome) +
          (r.senzaData
            ? ' <span title="Manca la data di assunzione" style="color:var(--c-rosso,#c0392b)">*</span>'
            : '') +
          (r.finito
            ? '<div style="font-weight:400;font-size:var(--fs-xs,.75rem);color:var(--c-rosso,#c0392b)">contratto finito: non si riporta</div>'
            : '') +
          (r.casa
            ? '<div style="font-weight:400;font-size:var(--fs-xs,.75rem);color:var(--muted)">si chiude in ' +
              escP(repartoLabel(r.casa)) +
              '</div>'
            : '') +
          '</td>' +
          casella(r, i, 'vacanze', 'Vacanze') +
          casella(r, i, 'cgf', 'CGF') +
          casella(r, i, 'ore', 'Ore') +
          '</tr>',
      )
      .join('') +
    '</tbody></table></div>' +
    (D.righe.length ? '' : '<p>Nessun collaboratore fisso in questo settore.</p>') +
    '<div class="pwd-modal-btns" style="margin-top:12px"><button class="btn-modal-cancel" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">Annulla</button><button class="btn-modal-ok" id="chiusura-ok" onclick="pianoChiusuraSalva()">Riporta nel ' +
    (anno + 1) +
    '</button></div>';
}
// valori delle caselle -> scritture da fare (PURA rispetto al database: per le prove)
function _chiusuraScritture(D, valori) {
  const out = [];
  const nuovo = D.anno + 1;
  const uguali = (a, b) => (a == null && b == null) || (a != null && b != null && Math.abs(a - b) < 0.005);
  D.righe.forEach((r, i) => {
    if (r.casa) return;
    const v = valori[i];
    const c = r.rigaCgf;
    const notaC = _chiusuraNota(D.anno, { CGF: r.adesso.cgf, vacanze: r.adesso.vacanze });
    if (v.cgf == null && v.vacanze == null) {
      if (c) out.push({ tabella: 'piano_cgf_riporto', nome: r.nome, id: c.id, dati: null });
    } else if (
      !c ||
      !uguali(_chiusuraNum(c.riporto), v.cgf) ||
      !uguali(_chiusuraNum(c.vacanze), v.vacanze) ||
      [r.cgf.stato, r.vacanze.stato].includes('cambiato')
    )
      out.push({
        tabella: 'piano_cgf_riporto',
        nome: r.nome,
        id: c ? c.id : null,
        dati: {
          collaboratore: r.nome,
          reparto_dip: (c && c.reparto_dip) || D.reparto,
          anno: nuovo,
          riporto: v.cgf,
          vacanze: v.vacanze,
          nota: notaC,
        },
      });
    const o = r.rigaOre;
    if (v.ore == null) {
      if (o) out.push({ tabella: 'piano_saldo_iniziale', nome: r.nome, id: o.id, dati: null });
    } else if (!o || !uguali(_chiusuraNum(o.ore), v.ore) || r.ore.stato === 'cambiato')
      out.push({
        tabella: 'piano_saldo_iniziale',
        nome: r.nome,
        id: o ? o.id : null,
        dati: {
          collaboratore: r.nome,
          reparto_dip: (o && o.reparto_dip) || D.reparto,
          anno: nuovo,
          ore: v.ore,
          data_riferimento: D.anno + '-12-31',
          nota: _chiusuraNota(D.anno, { ore: r.adesso.ore }),
        },
      });
  });
  return out;
}
async function pianoChiusuraSalva() {
  const D = _chiusuraAperta;
  if (!D) return;
  const valori = D.righe.map(() => ({}));
  let sbagliata = null;
  document.querySelectorAll('#pwd-modal-content [data-ch]').forEach((el) => {
    const [i, v] = el.dataset.ch.split('|');
    const n = _chiusuraNum(el.value);
    const no = n !== null && (isNaN(n) || Math.abs(n) > 2000 || (v === 'cgf' && n !== Math.round(n)));
    el.style.borderColor = no ? 'var(--c-rosso,#c0392b)' : '';
    if (no && !sbagliata) sbagliata = el;
    valori[i][v] = n;
  });
  if (sbagliata) {
    sbagliata.focus();
    return toastErrore('Numero non valido: scrivi per esempio 5 oppure -3,5 (i CGF sono numeri interi)');
  }
  const scritture = _chiusuraScritture(D, valori);
  if (!scritture.length) {
    document.getElementById('pwd-modal').classList.add('hidden');
    return toast('Tutto già riportato: niente da cambiare');
  }
  const btn = document.getElementById('chiusura-ok');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Salvo…';
  }
  const op = getOperatore();
  const falliti = [];
  const scrivi = async (s) => {
    try {
      const dati = s.dati && Object.assign({}, s.dati, { operatore: op, modificato_il: new Date().toISOString() });
      if (!s.dati) await secDel(s.tabella, 'id=eq.' + s.id);
      else if (s.id) await secPatch(s.tabella, 'id=eq.' + s.id, dati);
      else await secPost(s.tabella, dati);
    } catch (e) {
      falliti.push(s.nome + ': ' + ((e && e.message) || e));
    }
  };
  // a gruppi di 8: una alla volta con 60 persone durava parecchi secondi
  for (let k = 0; k < scritture.length; k += 8) {
    if (btn) btn.textContent = 'Salvo ' + k + ' di ' + scritture.length + '…';
    await Promise.all(scritture.slice(k, k + 8).map(scrivi));
  }
  logAzione(
    "Piano: chiusura dell'anno",
    D.anno + ' · ' + D.reparto + ' · ' + (scritture.length - falliti.length) + ' riporti nel ' + (D.anno + 1),
  );
  // le memorie dei riporti e dei saldi si rileggono
  window._pianoSaldoAnnoDati = null;
  _pianoYtdKey = '';
  document.getElementById('pwd-modal').classList.add('hidden');
  if (falliti.length)
    await mostraAvviso(
      falliti.length +
        ' riporti NON salvati. Gli altri sono a posto: riapri la chiusura e conferma di nuovo.\n\n' +
        falliti.slice(0, 10).join('\n'),
      { titolo: "Chiusura dell'anno" },
    );
  else toast('Anno ' + D.anno + ' chiuso: riporti nel ' + (D.anno + 1) + ' salvati', 5000);
  renderPiano();
}

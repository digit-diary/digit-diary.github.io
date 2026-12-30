/**
 * Diario Collaboratori · Casino Lugano SA
 * © 2026 Suisse Prestige Sagl, Via Rinaldo Simen 18, 6900 Lugano, Svizzera. Tutti i diritti riservati.
 * Uso consentito solo con licenza (vedi il file LICENZA).
 * File: maison.js
 */

// ================================================================
/**
 * Diario Collaboratori · Casino Lugano SA
 * File: maison-core.js
 * Maison: dashboard, costi, form manuale
 */

// SEZIONE 13: MAISON (clienti VIP)
// Costi, budget, import Excel, parser nomi, regali, spese extra
// ================================================================
// === CANCELLAZIONE AUTOMATICA DEI NOMI NEI COSTI MAISON (privacy, configurabile da admin) ===
// maisonAutoDeleteGiorni: 0 = off; 1 = conserva solo il GD corrente; N = conserva N giorni.
// Eseguita al login (loadAll) e all'apertura della pagina Maison. Vale per tutti i reparti.
// Dal 09/12/2026 (decisione del titolare) le righe vecchie NON si cancellano: si tolgono i nomi
// (e il gruppo e la nota, che possono contenerne). Restano data, settore, franchi, persone,
// tipo e numero di buoni e la categoria del cliente: i buoni dati restano usciti
// dall inventario, i Totali del mese restano giusti e il contatore dei buoni del mese nella
// scheda del cliente non cambia. Prima la riga intera spariva: la giacenza dei buoni risaliva
// e il cliente con «un buono al mese» poteva riceverne un altro. Lo fa il server
// (maison_togli_nomi), che controlla anche che il periodo impostato sia rispettato.
let _maisonCleanupInCorso = false;
function _maisonCutoffConservazione(giorni) {
  const cutoff = new Date(getGiornataCasino() + 'T12:00:00');
  cutoff.setDate(cutoff.getDate() - (giorni - 1));
  return dataLocaleISO(cutoff);
}
// chiede al server di togliere i nomi: { prima_del } (automatica) oppure { dal, al, reparto }
// (Elimina giorno / mese, solo amministratore; tabella: 'costi_maison' o 'spese_extra'). La
// cancellazione automatica toglie i nomi anche dalle Spese extra (stessa regola, 09/12/2026).
// Ritorna quante righe hanno perso il nome.
async function _maisonTogliNomi(param) {
  const r = await sbRpc('maison_togli_nomi', {
    p_token: getOpToken() || getAdminToken(),
    p_prima_del: param.prima_del || null,
    p_dal: param.dal || null,
    p_al: param.al || null,
    p_reparto: param.reparto || null,
    p_tabella: param.tabella || 'costi_maison',
  });
  if (
    r === null &&
    typeof _sbUltimoErrore !== 'undefined' &&
    _sbUltimoErrore &&
    _sbUltimoErrore.fn === 'maison_togli_nomi'
  ) {
    let msg = _sbUltimoErrore.testo || 'errore del server';
    try {
      msg = JSON.parse(msg).message || msg;
    } catch (e) {}
    throw new Error(msg);
  }
  return parseInt(r) || 0;
}
// dopo che il server ha tolto i nomi (controllo 17/12/2026): le righe coperte da un buono
// pre-assegnato in attesa lo ricordano (preassegno_id) e i contatori dei clienti possono essere
// cambiati: si rileggono inventario e contatori
async function _maisonRileggiDopoNomiTolti() {
  try {
    inventarioCache = (await secGet('inventario?order=data_movimento.desc')) || inventarioCache;
  } catch (e) {
    console.warn('Inventario non riletto:', e);
  }
  if (typeof _maisonRileggiContatori === 'function') await _maisonRileggiContatori();
}
async function _maisonAutoCleanup() {
  if (!maisonAutoDeleteGiorni || _maisonCleanupInCorso) return;
  const cutoffStr = _maisonCutoffConservazione(maisonAutoDeleteGiorni);
  const daFare = () => {
    if (maisonCache.some((r) => r.data_giornata < cutoffStr) || speseExtraCache.some((r) => r.data_spesa < cutoffStr))
      return true;
    // totali non conservati: anche le righe gia senza nome con i franchi (es. appena spenta)
    if (maisonConservaTotali !== false) return false;
    const d = _maisonRigheDaCancellare(cutoffStr);
    return !!(d.via.length || d.azzera.length || d.spese.length);
  };
  if (!daFare()) return;
  _maisonCleanupInCorso = true;
  try {
    const n = await _maisonTogliNomi({ prima_del: cutoffStr });
    // le righe passano fra quelle senza nome, con la categoria copiata dal server
    _maisonImpostaCache(await secGet('costi_maison?order=data_giornata.desc'));
    if (n) await _maisonRileggiDopoNomiTolti();
    _speseImpostaCache(await secGet('spese_extra?order=data_spesa.desc'));
    // cancellare righe e permesso solo a chi vede la pagina Maison (il server lo controlla):
    // gli altri tolgono solo i nomi e la cancellazione la fa il primo che ha la pagina
    if (maisonConservaTotali === false && (isAdmin() || (typeof isVis === 'function' && isVis('maison'))))
      await _maisonCancellaTotali(cutoffStr);
    if (n)
      logAzione(
        'Maison: nomi tolti (privacy)',
        n +
          ' righe senza nome (GD precedenti al ' +
          cutoffStr +
          ', conservazione ' +
          maisonAutoDeleteGiorni +
          'g, Costi Maison e Spese extra): restano franchi, persone e buoni',
      );
    const pg = localStorage.getItem('pagina_corrente');
    if (pg === 'maison') {
      renderMaisonDashboard();
      renderMaisonBudgetAlerts();
      if (typeof renderSpeseExtra === 'function') renderSpeseExtra();
    }
  } catch (e) {
    console.error('Maison: togliere i nomi non riuscito:', e);
  } finally {
    _maisonCleanupInCorso = false;
  }
}
// CONSERVA I TOTALI SPENTA (richiesta del titolare 11/12/2026: «se la disattivo non
// mantiene neanche i franchi»): dopo aver tolto i nomi, le righe vecchie si cancellano
// anche con i franchi e le persone, come prima della v469. Solo le righe gia senza nome
// (anonimizzato_at), quindi mai una registrazione recente. Dei buoni veri (quelli che escono
// dall inventario: BU, BL, CG, WL...) resta la riga con data, tipo e numero ma con franchi e
// persone a zero: cosi un buono dato resta uscito dall inventario (decisione del 09/12) e il
// contatore del mese del cliente non cambia (la riga non ha piu il nome).
function _maisonRigheDaCancellare(cutoffStr) {
  const anon = typeof maisonAnonCache !== 'undefined' ? maisonAnonCache : [];
  const speseAnon = typeof speseExtraAnonCache !== 'undefined' ? speseExtraAnonCache : [];
  const vecchie = anon.filter((r) => r.anonimizzato_at && r.data_giornata < cutoffStr);
  const buono = (r) => !!r.tipo_buono && buonoInInventario(r.tipo_buono);
  return {
    via: vecchie.filter((r) => !buono(r)),
    azzera: vecchie.filter((r) => buono(r) && ((parseFloat(r.costo) || 0) !== 0 || (parseInt(r.px) || 0) !== 0)),
    spese: speseAnon.filter((r) => r.anonimizzato_at && r.data_spesa < cutoffStr),
  };
}
async function _maisonCancellaTotali(cutoffStr) {
  const d = _maisonRigheDaCancellare(cutoffStr);
  if (!d.via.length && !d.azzera.length && !d.spese.length) return 0;
  const aPezzi = async (righe, fn) => {
    for (let i = 0; i < righe.length; i += 100)
      await fn(
        'id=in.(' +
          righe
            .slice(i, i + 100)
            .map((r) => r.id)
            .join(',') +
          ')',
      );
  };
  // senza Annulla: e una pulizia automatica all apertura, come il togliere i nomi
  await aPezzi(d.via, (f) => _secDelRaw('costi_maison', f));
  await aPezzi(d.azzera, (f) => _secPatchRaw('costi_maison', f, { costo: 0, px: 0 }));
  if (d.spese.length) await aPezzi(d.spese, (f) => _secDelRaw('spese_extra', f));
  _maisonImpostaCache(await secGet('costi_maison?order=data_giornata.desc'));
  _speseImpostaCache(await secGet('spese_extra?order=data_spesa.desc'));
  const tot = d.via.length + d.azzera.length + d.spese.length;
  logAzione(
    'Maison: totali cancellati (privacy)',
    'GD precedenti al ' +
      cutoffStr +
      ': ' +
      d.via.length +
      ' costi e ' +
      d.spese.length +
      ' spese extra cancellati; ' +
      d.azzera.length +
      ' buoni senza franchi (restano per l’inventario)',
  );
  return tot;
}
async function salvaMaisonConservaTotali(on) {
  const ct = document.getElementById('maison-conserva-totali');
  if (!isAdmin()) {
    if (ct) ct.checked = maisonConservaTotali !== false;
    return;
  }
  if (!on) {
    let msg =
      'Spegnendo «Conserva i totali senza i nomi», la cancellazione automatica cancellerà anche i franchi e le persone delle registrazioni vecchie (Costi Maison e Spese extra). I Totali del mese di quei giorni andranno persi. Dei buoni veri (BU, BL...) resterà solo il numero, per l’inventario.';
    if (maisonAutoDeleteGiorni) {
      const cut = _maisonCutoffConservazione(maisonAutoDeleteGiorni);
      const d = _maisonRigheDaCancellare(cut);
      const n = d.via.length + d.azzera.length + d.spese.length;
      if (n)
        msg +=
          '\n\nGià ora ' +
          n +
          ' registrazioni senza nome precedenti al ' +
          new Date(cut + 'T12:00:00').toLocaleDateString('it-IT') +
          ' perderanno i franchi alla prossima apertura.';
    } else msg += '\n\nOggi la cancellazione automatica è disattivata: finché resta così non si cancella niente.';
    if (!(await chiediConferma(msg + '\n\nConfermi?'))) {
      if (ct) ct.checked = true;
      return;
    }
  }
  maisonConservaTotali = !!on;
  await setImp('maison_conserva_totali', on ? '1' : '0');
  logAzione(
    'Maison conservazione dati',
    on ? 'totali conservati senza i nomi' : 'totali non conservati: si cancellano anche i franchi',
  );
  const st = document.getElementById('maison-autodelete-status');
  if (st)
    st.innerHTML =
      '<span style="color:var(--c-verde,#2c6e49)">' +
      (on ? 'I totali restano, senza i nomi.' : 'Con la cancellazione automatica si cancellano anche i franchi.') +
      '</span>';
  toast(on ? 'Totali conservati senza i nomi' : 'Totali non conservati');
}
async function salvaMaisonAutoDelete(val) {
  const nuovo = parseInt(val) || 0;
  // Conferma esplicita: mostra quante registrazioni esistenti perderebbero il nome
  if (nuovo) {
    const cutoffStr = _maisonCutoffConservazione(nuovo);
    const daEliminare =
      maisonCache.filter((r) => r.data_giornata < cutoffStr).length +
      speseExtraCache.filter((r) => r.data_spesa < cutoffStr).length;
    if (daEliminare > 0) {
      if (
        !(await chiediConferma(
          'ATTENZIONE: con questa impostazione ' +
            daEliminare +
            ' registrazioni esistenti fra Costi Maison e Spese extra (precedenti al ' +
            new Date(cutoffStr + 'T12:00:00').toLocaleDateString('it-IT') +
            ') perderanno DEFINITIVAMENTE i nomi (e, nelle Spese extra, la descrizione) alla prossima apertura.\n\nRestano senza nomi i franchi, le persone e i buoni (Totali del mese e inventario).\n\nConfermi?',
        ))
      ) {
        const sel = document.getElementById('maison-autodelete-sel');
        if (sel) sel.value = String(maisonAutoDeleteGiorni || 0);
        return;
      }
    }
  }
  maisonAutoDeleteGiorni = nuovo;
  await setImp('maison_auto_delete_giorni', String(maisonAutoDeleteGiorni));
  logAzione(
    'Maison conservazione dati',
    maisonAutoDeleteGiorni
      ? 'nomi tolti in automatico: conserva i nomi ' + maisonAutoDeleteGiorni + ' giorni'
      : 'cancellazione automatica dei nomi disattivata',
  );
  const st = document.getElementById('maison-autodelete-status');
  if (maisonAutoDeleteGiorni) {
    const _cut = _maisonCutoffConservazione(maisonAutoDeleteGiorni);
    const vecchie =
      maisonCache.filter((r) => r.data_giornata < _cut).length +
      speseExtraCache.filter((r) => r.data_spesa < _cut).length;
    if (st)
      st.innerHTML = vecchie
        ? '<span style="color:var(--accent);font-weight:600">Attenzione: ' +
          vecchie +
          ' registrazioni esistenti perderanno i nomi alla prossima apertura.</span>'
        : '<span style="color:var(--c-verde,#2c6e49)">Impostazione salvata.</span>';
    toast('Cancellazione automatica dei nomi attiva: conserva ' + maisonAutoDeleteGiorni + ' giorni');
  } else {
    if (st) st.innerHTML = '<span style="color:var(--c-verde,#2c6e49)">Cancellazione automatica disattivata.</span>';
    toast('Cancellazione automatica disattivata');
  }
}

// MAISON MANUALE
// un salvataggio alla volta: il doppio click creava righe doppie (unaVoltaSola in utils.js)
function salvaMaisonManuale() {
  return unaVoltaSola('maison-manuale-salva', () => _salvaMaisonManualeEsegui());
}
async function _salvaMaisonManualeEsegui() {
  const rawNome = document.getElementById('maison-man-nome').value.trim();
  if (!rawNome) {
    toast('Inserisci il nome');
    _highlightField('maison-man-nome');
    return;
  }
  const px = parseInt(document.getElementById('maison-man-px').value) || 1;
  const importo = parseFloat(document.getElementById('maison-man-importo').value) || 0;
  if (!importo) {
    toast('Inserisci un importo');
    return;
  }
  // importo negativo: non esistono storni nella Maison (prima veniva salvato e abbassava i totali)
  if (importo < 0) {
    toastErrore('Importo non valido: deve essere maggiore di zero (nella Maison non esistono storni).');
    _highlightField('maison-man-importo');
    return;
  }
  if ((parseInt(document.getElementById('maison-man-px').value) || 1) < 1) {
    toastErrore('Persone non valide: almeno 1.');
    return;
  }
  const tipo = document.getElementById('maison-man-tipo').value || null;
  // Numero di buoni: quello proposto da solo (importo / valore, _autoCalcolaBuoniManuale) o la
  // correzione scritta a mano per questi dati; si riallinea qui se un dato e' cambiato senza evento
  _autoCalcolaBuoniManuale();
  const qty = Math.max(1, parseInt(document.getElementById('maison-man-qty').value) || 1);
  const dataVal = document.getElementById('maison-man-data').value || getGiornataCasino();
  // Gestione nomi multipli con /
  const nomiRaw = rawNome
    .split(/\s*\/\s*/)
    .map((n) => capitalizzaNome(n.trim()))
    .filter((n) => n);
  const nNomi = nomiRaw.length;
  const gruppoLabel = nNomi > 1 ? capitalizzaNome(rawNome) : '';
  // FIX: per nomi multipli (gruppo /), CERCA nomi completi nei budget Maison esistenti
  // Es. "Bonomelli" → "Bonomelli Pierluigi". Disambiguazione modale se ci sono piu' match.
  let nomiFinali;
  if (nNomi > 1) {
    nomiFinali = [];
    for (const n of nomiRaw) {
      const result = _completaNomeDaBudget(n);
      if (result.needDisambiguation) {
        // Apri modal di disambiguazione e aspetta scelta utente
        const scelto = await _scegliCandidatoNome(n, result.candidates);
        if (scelto === null) {
          toast('Inserimento annullato');
          return;
        }
        nomiFinali.push(scelto);
      } else {
        nomiFinali.push(result.nome || n);
      }
    }
  } else {
    // Nome singolo: si corregge solo il cognome scritto male, e si chiede (22/12/2026: prima il
    // nome cambiava senza dirlo; nelle Spese extra la domanda c era gia)
    nomiFinali = [];
    for (const n of nomiRaw) {
      const simile = _trovaNomeSimileMaison(n);
      const corretto = simile && simile.tipo === 'simile' ? _soloCorrezioneCognome(n, simile.nome) : n;
      const usa =
        _maisonNomeChiave(corretto) !== _maisonNomeChiave(n) &&
        (await chiediConferma('Hai scritto "' + n + '" ma esiste "' + corretto + '". Usare "' + corretto + '"?', {
          titolo: 'Nome simile',
          ok: 'Usa "' + corretto + '"',
          annulla: 'Lascia "' + n + '"',
        }));
      nomiFinali.push(usa ? corretto : n);
    }
  }
  // === RIPARTIZIONE PER NOMI MULTIPLI (/) ===
  // Chi ha un buono paga qty x valore, il resto va agli altri (regola unica in _ripartisciCostoBuoni).
  // Es: Aili(BL)/Bertaggia(full), px=2, 360 CHF → Aili 40 (1BL), Bertaggia 320 (resto)
  const _pxQuote = _ripartisciPx(px, nNomi);
  let _voci;
  if (tipo && BUONO_VALORI[tipo]) {
    // Tipo scelto a mano: il primo nome ha il buono con la quantita' scritta, gli altri il resto
    _voci = nomiFinali.map((n, i) => ({ nome: n, tipoBuono: i === 0 ? tipo : null, qty: i === 0 ? qty : 0 }));
  } else if (nNomi > 1) {
    // Nessun tipo scelto + nomi multipli: il buono si riconosce dalla categoria del cliente
    // (BU, BL, CG... ogni tipo di buono configurato), una quantita' per persona (px) di quel nome
    _voci = nomiFinali.map((n, i) => {
      const b = getBudgetReparto().find((b) => b.nome.toLowerCase() === n.toLowerCase());
      const tb = (b && maisonCatTipoBuono(b.categoria)) || null;
      return { nome: n, tipoBuono: tb, qty: tb ? _pxQuote[i] : 0 };
    });
  } else {
    _voci = [{ nome: nomiFinali[0], tipoBuono: tipo || null, qty }];
  }
  const _nomiSplit = _ripartisciCostoBuoni(importo, _voci, (t) => BUONO_VALORI[t]).map((q, i) => ({
    nome: q.nome,
    px: _pxQuote[i],
    tipo_buono: q.tipoBuono,
    costo: q.costo,
    // Nota "2BL" solo quando i buoni sono piu' di uno (come prima); con il tipo riconosciuto
    // dal budget si scrive anche il tipo, cosi' si vede che non e' stato scelto a mano
    note: q.tipoBuono ? (q.qty > 1 ? q.qty + q.tipoBuono : tipo ? '' : q.tipoBuono) : '',
  }));
  // DOPPIONI E SALVATAGGIO A META (22/12/2026): le righe del giorno si rileggono dal database (un
  // collega puo averla appena messa). Se il primo salvataggio si e fermato a meta («A / B», rete
  // caduta), premendo di nuovo si salva solo cio che manca: prima il primo nome si ripeteva.
  let _righeGiorno;
  try {
    _righeGiorno = (
      await secGet('costi_maison?data_giornata=eq.' + dataVal + '&reparto_dip=eq.' + currentReparto)
    ).filter((r) => r.nome);
  } catch (e) {
    toastNonRiuscito('Spesa Maison NON salvata', e);
    return;
  }
  const _chiaveMan = JSON.stringify([dataVal, currentReparto, _nomiSplit]);
  const _ripresa = window._maisonManInSospeso && window._maisonManInSospeso.chiave === _chiaveMan;
  if (!_ripresa) window._maisonManInSospeso = null;
  const _salvate = _ripresa ? _maisonGiaSalvate(_nomiSplit, _righeGiorno, window._maisonManInSospeso.prima) : [];
  const _daSalvare = _nomiSplit.filter((_, i) => !_salvate[i]);
  const _doppie = _daSalvare.filter((s) => _maisonStessaSpesa(s, _righeGiorno).length);
  if (
    _doppie.length &&
    !_ripresa &&
    !(await chiediConferma(
      _doppie.map((s) => s.nome + ' ha già una spesa di ' + fmtCHF(s.costo) + ' CHF').join('\n') +
        '\nil ' +
        new Date(dataVal + 'T12:00:00').toLocaleDateString('it-IT') +
        '.\n\nVuoi aggiungere comunque?',
      { titolo: 'Spesa già presente', ok: 'Aggiungi comunque' },
    ))
  )
    return;
  // massimo di buoni al mese del cliente: avviso con conferma (decisione del titolare 09/12/2026)
  if (
    !(await maisonConfermaMassimiBuoni(
      _daSalvare.map((s) => ({
        nome: s.nome,
        tipo: s.tipo_buono,
        qty: s.tipo_buono ? _contaBuoniFromNote({ note: s.note, tipo_buono: s.tipo_buono }) : 0,
        data: dataVal,
      })),
    ))
  )
    return;
  let _fatte = _nomiSplit.length - _daSalvare.length;
  if (!_ripresa) window._maisonManInSospeso = { chiave: _chiaveMan, prima: _righeGiorno.map((r) => r.id) };
  _salvate.forEach((r) => r && !maisonCache.some((x) => x.id === r.id) && maisonCache.unshift(r));
  try {
    for (const s of _daSalvare) {
      const rec = {
        data_giornata: dataVal,
        nome: s.nome,
        px: s.px,
        costo: s.costo,
        tipo_buono: s.tipo_buono,
        note: (s.note || '') + (gruppoLabel ? ' ' + gruppoLabel : ''),
        gruppo: gruppoLabel,
        operatore: getOperatore(),
        reparto_dip: currentReparto,
      };
      const r = await secPost('costi_maison', rec);
      if (r && r[0]) maisonCache.unshift(r[0]);
      _fatte++;
    }
    window._maisonManInSospeso = null;
    document.getElementById('maison-man-nome').value = '';
    document.getElementById('maison-man-importo').value = '';
    document.getElementById('maison-man-px').value = '1';
    document.getElementById('maison-man-tipo').value = '';
    document.getElementById('maison-man-qty').value = '1';
    delete document.getElementById('maison-man-qty').dataset.manuale;
    delete document.getElementById('maison-man-tipo').dataset.auto;
    const fp = document.getElementById('maison-man-data');
    if (fp && fp._flatpickr) fp._flatpickr.clear();
    renderMaisonDashboard();
    renderMaisonBudgetAlerts();
    sincronizzaPareggioBuoni();
    logAzione('Maison manuale', nomiFinali.join('/') + ' ' + importo + ' CHF');
    toast('Spesa aggiunta per ' + nomiFinali.join('/'));
    nomiFinali.forEach((n) => checkBudgetPushAfterInsert(n));
  } catch (e) {
    if (_fatte) {
      renderMaisonDashboard();
      toastErrore(
        (_fatte === 1 ? 'Salvata 1 riga su ' : 'Salvate ' + _fatte + ' righe su ') +
          _nomiSplit.length +
          ': ' +
          (e && e.rete ? 'la connessione si è interrotta' : erroreInChiaro((e && e.message) || e)) +
          '. Premi di nuovo «Aggiungi spesa maison»: si salvano solo quelle che mancano.',
        12000,
      );
    } else toastNonRiuscito('Spesa Maison NON salvata', e);
  }
}
// righe del giorno con lo stesso cliente e lo stesso importo
function _maisonStessaSpesa(s, righe) {
  return (righe || []).filter(
    (r) =>
      _maisonNomeChiave(r.nome) === _maisonNomeChiave(s.nome) && Math.abs((parseFloat(r.costo) || 0) - s.costo) < 0.005,
  );
}
// quali voci sono gia nel database dopo un salvataggio fermato a meta: righe uguali che prima non
// c erano (prima = i loro numeri). Ritorna, voce per voce, la riga trovata o null.
function _maisonGiaSalvate(voci, righe, prima) {
  const viste = new Set(prima || []);
  return (voci || []).map((s) => {
    const r = _maisonStessaSpesa(s, righe).find(
      (x) => !viste.has(x.id) && String(x.tipo_buono || '') === String(s.tipo_buono || ''),
    );
    if (r) viste.add(r.id);
    return r || null;
  });
}
// REGALI MAISON
function getRegaliReparto() {
  return regaliCache.filter(function (r) {
    return (r.reparto_dip || 'slots') === currentReparto;
  });
}
// un salvataggio alla volta: il doppio click creava righe doppie (unaVoltaSola in utils.js)
function salvaRegalo() {
  return unaVoltaSola('maison-regalo-salva', () => _salvaRegaloEsegui());
}
async function _salvaRegaloEsegui() {
  let nome = capitalizzaNome(document.getElementById('regalo-nome').value.trim());
  if (!nome) {
    toast('Inserisci il nome del cliente');
    _highlightField('regalo-nome');
    return;
  }
  const nomeEsistente = getMaisonRepartoExpanded().find((r) => r.nome.toLowerCase() === nome.toLowerCase());
  if (!nomeEsistente) {
    const simile = _trovaNomeSimileMaison(nome);
    if (simile && simile.tipo === 'simile') {
      if (
        await chiediConferma('Hai scritto "' + nome + '" ma esiste "' + simile.nome + '". Usare "' + simile.nome + '"?')
      )
        nome = simile.nome;
    } else if (simile && simile.tipo === 'ambiguo') {
      const scelto = await _maisonScegliTraSimili(nome, simile.nomi);
      if (scelto === null) return;
      nome = scelto;
    }
  }
  const desc = document.getElementById('regalo-desc').value.trim();
  if (!desc) {
    toast('Inserisci una descrizione');
    return;
  }
  const importo = parseFloat(document.getElementById('regalo-importo').value) || null;
  // l importo del regalo e facoltativo, ma se c e non puo essere negativo
  if (importo !== null && importo < 0) {
    toastErrore('Importo non valido: deve essere maggiore di zero.');
    return;
  }
  const data = document.getElementById('regalo-data').value || oggiLocale();
  try {
    const r = await secPost('regali_maison', {
      nome: nome,
      descrizione: desc,
      importo: importo,
      data_regalo: data,
      operatore: getOperatore(),
      reparto_dip: currentReparto,
    });
    regaliCache.unshift(r[0]);
    document.getElementById('regalo-nome').value = '';
    document.getElementById('regalo-desc').value = '';
    document.getElementById('regalo-importo').value = '';
    var fp = document.getElementById('regalo-data');
    if (fp && fp._flatpickr) fp._flatpickr.clear();
    renderRegali();
    logAzione('Regalo aggiunto', nome + ' - ' + desc);
    toast('Regalo registrato');
  } catch (e) {
    toastNonRiuscito('Regalo NON salvato', e);
  }
}
async function rinominaRegalo(id) {
  const r = regaliCache.find((x) => x.id === id);
  if (!r) return;
  const nuovo = await chiediTesto('Rinomina cliente regalo:', r.nome);
  if (!nuovo || !nuovo.trim()) return;
  try {
    await secPatch('regali_maison', 'id=eq.' + id, {
      nome: capitalizzaNome(nuovo.trim()),
    });
    r.nome = capitalizzaNome(nuovo.trim());
    renderRegali();
    toast('Rinominato');
  } catch (e) {
    toastNonRiuscito('Regalo NON rinominato', e);
  }
}
async function eliminaRegalo(id) {
  const _g = regaliCache.find((x) => x.id === id);
  if (
    !(await chiediConferma(
      _g
        ? 'Eliminare il regalo a ' + _g.nome + ' (' + (_g.descrizione || 'senza descrizione') + ')?'
        : 'Eliminare questo regalo?',
    ))
  )
    return;
  try {
    await secDel('regali_maison', 'id=eq.' + id);
    regaliCache = regaliCache.filter(function (x) {
      return x.id !== id;
    });
    renderRegali();
    toast('Eliminato');
  } catch (e) {
    toastNonRiuscito('Regalo NON eliminato', e);
  }
}
function renderRegali() {
  var data = getRegaliReparto();
  var el = document.getElementById('regali-list');
  if (!el) return;
  if (!data.length) {
    el.innerHTML =
      '<div class="empty-state"><p>Nessun regalo registrato</p><small>Aggiungi un regalo per un cliente Maison</small></div>';
    return;
  }
  var totale = data.reduce(function (s, r) {
    return s + parseFloat(r.importo || 0);
  }, 0);
  var nClienti = new Set(
    data.map(function (r) {
      return r.nome;
    }),
  ).size;
  var html =
    '<div class="mini-stats-bar"><div class="mini-stat"><div class="mini-stat-num gold">' +
    (totale ? fmtCHF(totale) : '-') +
    '</div><div class="mini-stat-label">Totale CHF</div></div><div class="mini-stat"><div class="mini-stat-num blue">' +
    data.length +
    '</div><div class="mini-stat-label">Regali</div></div><div class="mini-stat"><div class="mini-stat-num">' +
    nClienti +
    '</div><div class="mini-stat-label">Clienti</div></div></div>';
  html +=
    '<table class="collab-table"><thead><tr><th>Data</th><th>Cliente</th><th>Descrizione</th><th class="num">CHF</th><th>Operatore</th><th></th></tr></thead><tbody>';
  data.forEach(function (r) {
    var d = new Date((r.data_regalo || r.created_at) + 'T12:00:00');
    var ne = _jsArg(r.nome);
    var _regBudget = maisonClienteDi(r.nome);
    var _regCatBadge = maisonCatBadgeHtml(_regBudget && _regBudget.categoria, 'font-size:var(--fs-sm,.8125rem)');
    html +=
      '<tr><td style="font-weight:600">' +
      d.toLocaleDateString('it-IT') +
      '</td><td><strong><span class="entry-name" onclick="apriDettaglioMaison(\'' +
      ne +
      '\')">' +
      escP(r.nome) +
      '</span></strong>' +
      _regCatBadge +
      '</td><td>' +
      escP(r.descrizione || '') +
      '</td><td class="num">' +
      (r.importo ? fmtCHF(r.importo) : '-') +
      '</td><td style="color:var(--muted);font-size:var(--fs-sm,.8125rem)">' +
      escP(r.operatore || '') +
      '</td><td style="white-space:nowrap"><button class="btn-act edit" onclick="rinominaRegalo(' +
      r.id +
      ')" style="font-size:var(--fs-sm,.8125rem);padding:3px 8px">Rinomina</button> <button class="btn-act del" onclick="eliminaRegalo(' +
      r.id +
      ')">Elimina</button></td></tr>';
  });
  html += '</tbody></table>';
  el.innerHTML = html;
}
// NOTE PRIVATE CLIENTI
function getNoteClientiReparto() {
  return noteClientiCache.filter(function (r) {
    return (r.reparto_dip || 'slots') === currentReparto;
  });
}
// un salvataggio alla volta: il doppio click creava righe doppie (unaVoltaSola in utils.js)
function salvaNotaCliente(nome) {
  return unaVoltaSola('maison-nota-salva|' + nome, () => _salvaNotaClienteEsegui(nome));
}
async function _salvaNotaClienteEsegui(nome) {
  var nota = document.getElementById('detail-nota-input').value.trim();
  if (!nota) {
    toast('Scrivi una nota');
    return;
  }
  try {
    var r = await secPost('note_clienti', {
      nome: nome,
      nota: nota,
      operatore: getOperatore(),
      reparto_dip: currentReparto,
    });
    noteClientiCache.unshift(r[0]);
    document.getElementById('detail-nota-input').value = '';
    apriDettaglioMaison(nome);
    toast('Nota salvata');
  } catch (e) {
    toastNonRiuscito('Nota del cliente NON salvata', e);
  }
}
async function eliminaNotaCliente(id, nome) {
  if (!(await chiediConferma('Eliminare questa nota di ' + nome + '?'))) return;
  try {
    await secDel('note_clienti', 'id=eq.' + id);
    noteClientiCache = noteClientiCache.filter(function (x) {
      return x.id !== id;
    });
    apriDettaglioMaison(nome);
    toast('Nota eliminata');
  } catch (e) {
    toastNonRiuscito('Nota del cliente NON eliminata', e);
  }
}
function getMaisonFiltrati() {
  const fn = (document.getElementById('maison-filt-nome') || {}).value || '';
  const ft = (document.getElementById('maison-filt-tipo') || {}).value || '';
  const fd = (document.getElementById('maison-filt-dal') || {}).value || '';
  const fa = (document.getElementById('maison-filt-al') || {}).value || '';
  return getMaisonRepartoExpanded().filter((r) => {
    if (fn && !r.nome.toLowerCase().includes(fn.toLowerCase())) return false;
    // un tipo scelto mostra solo quel tipo (prima C.Gourmet e Welcome Lounge mostravano tutto)
    if (ft === 'normale' && r.tipo_buono) return false;
    if (ft && ft !== 'normale' && r.tipo_buono !== ft) return false;
    if (fd && r.data_giornata < fd) return false;
    if (fa && r.data_giornata > fa) return false;
    return true;
  });
}
// collegamenti in cima alla pagina: la sezione, aprendola se e chiusa (le Spese extra iniziano
// a circa 3000 punti dall alto)
// SCHEDE DELLA PAGINA MAISON (v484): costi, totali, clienti, spese extra, regali. Prima erano sette
// riquadri in fila e i pulsanti in alto facevano solo scorrere. L ultima scheda si ricorda.
function maisonScheda(k, senzaRicordare) {
  const page = document.getElementById('page-maison');
  if (!page) return;
  const tutte = [...page.querySelectorAll('.maison-schede [data-ms]')];
  if (!tutte.some((b) => b.dataset.ms === k)) k = 'costi';
  const prima = page.dataset.scheda;
  page.dataset.scheda = k;
  tutte.forEach((b) => {
    const on = b.dataset.ms === k;
    b.classList.toggle('attiva', on);
    b.setAttribute('aria-pressed', String(on));
  });
  page.querySelectorAll('[data-maison]').forEach((el) => {
    if (el.dataset.maison.split(' ').includes(k)) el.removeAttribute('data-fuori-scheda');
    else el.setAttribute('data-fuori-scheda', '1');
  });
  if (!senzaRicordare) localStorage.setItem('maison_scheda', k);
  // i grafici disegnati mentre erano nascosti non hanno misura: si rifanno
  if (k === 'costi' && prima && prima !== 'costi') renderMaisonDashboard();
}
function renderMaisonDashboard() {
  // i Totali del mese per primi: valgono anche quando tutte le righe hanno gia perso il nome
  if (typeof renderMaisonTotaliMese === 'function') renderMaisonTotaliMese();
  const data = getMaisonFiltrati();
  // Stats bar
  const totCosto = data.reduce((s, r) => s + parseFloat(r.costo || 0), 0);
  const totPx = data.reduce((s, r) => s + (r.px || 0), 0);
  const nClienti = new Set(data.map((r) => r.nome)).size;
  const nGiorni = new Set(data.map((r) => r.data_giornata)).size;
  // buoni del periodo, per tipo (colonne dalla configurazione dei buoni)
  const _colsB = buoniColonne(data);
  const _nB = {};
  _colsB.forEach((c) => (_nB[c] = _contaBuoni(data, c)));
  const sb = document.getElementById('maison-stats-bar');
  // Determina periodo visualizzato
  const fd = (document.getElementById('maison-filt-dal') || {}).value,
    fa = (document.getElementById('maison-filt-al') || {}).value;
  let periodoLabel = '';
  if (fd && fa) {
    periodoLabel =
      new Date(fd + 'T12:00:00').toLocaleDateString('it-IT') +
      ' · ' +
      new Date(fa + 'T12:00:00').toLocaleDateString('it-IT');
  } else if (data.length) {
    const _mesiMap = {};
    data.forEach((r) => {
      const d = new Date(r.data_giornata + 'T12:00:00');
      const label = MESI_FULL[d.getMonth()] + ' ' + d.getFullYear();
      const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
      _mesiMap[key] = label;
    });
    periodoLabel = Object.keys(_mesiMap)
      .sort()
      .map((k) => _mesiMap[k])
      .join(', ');
  }
  // Month comparison
  const oggi = new Date();
  const meseCorr = oggi.getFullYear() + '-' + String(oggi.getMonth() + 1).padStart(2, '0');
  const mesePrecDate = new Date(oggi.getFullYear(), oggi.getMonth() - 1, 1);
  const mesePrec = mesePrecDate.getFullYear() + '-' + String(mesePrecDate.getMonth() + 1).padStart(2, '0');
  const costoMeseCorr = getMaisonRepartoExpanded()
    .filter((r) => r.data_giornata.startsWith(meseCorr))
    .reduce((s, r) => s + parseFloat(r.costo || 0), 0);
  const costoMesePrec = getMaisonRepartoExpanded()
    .filter((r) => r.data_giornata.startsWith(mesePrec))
    .reduce((s, r) => s + parseFloat(r.costo || 0), 0);
  let confrontoHtml = '';
  if (costoMesePrec > 0) {
    const delta = (((costoMeseCorr - costoMesePrec) / costoMesePrec) * 100).toFixed(1);
    const colore = delta > 0 ? 'var(--accent)' : delta < 0 ? 'var(--c-verde,#2c6e49)' : 'var(--muted)';
    confrontoHtml =
      '<div style="text-align:center;margin-bottom:10px;font-size:var(--fs-md,.875rem);color:' +
      colore +
      ';font-weight:600">' +
      (delta > 0 ? '+' : '') +
      delta +
      '% vs mese precedente (' +
      fmtCHF(costoMesePrec) +
      ' CHF &#8594; ' +
      fmtCHF(costoMeseCorr) +
      ' CHF)</div>';
  }
  sb.innerHTML =
    (periodoLabel
      ? '<div style="text-align:center;margin-bottom:10px;font-family:Playfair Display,serif;font-size:var(--fs-xl,1.25rem);color:var(--ink)">' +
        periodoLabel +
        '</div>'
      : '') +
    confrontoHtml +
    '<div class="stats-bar" style="margin:0"><div class="stat"><div class="stat-num gold">' +
    fmtCHF(totCosto) +
    '</div><div class="stat-label">Totale CHF</div></div><div class="stat"><div class="stat-num blue">' +
    nClienti +
    '</div><div class="stat-label">Clienti</div></div><div class="stat"><div class="stat-num">' +
    totPx.toLocaleString('de-CH') +
    '</div><div class="stat-label">Persone</div></div><div class="stat"><div class="stat-num teal">' +
    nGiorni +
    // buoni: piu tipi in un riquadro solo, carattere piu piccolo e ogni "19 BU" senza a capo
    // in mezzo (al telefono andava su 4 righe a carattere grande)
    '</div><div class="stat-label">Giorni</div></div><div class="stat"><div class="stat-num red" style="' +
    (_colsB.length > 1 ? 'font-size:var(--fs-xl,1.25rem);line-height:1.25' : '') +
    '">' +
    _colsB.map((c) => '<span style="white-space:nowrap">' + _nB[c] + ' ' + escP(c) + '</span>').join(' · ') +
    '</div><div class="stat-label">Buoni</div></div></div>';
  // Tabella
  const byNome = {};
  data.forEach((r) => {
    if (!byNome[r.nome])
      byNome[r.nome] = {
        tot: 0,
        px: 0,
        visite: 0,
        buoni: {},
        condivise: 0,
        condivisiGruppi: [],
      };
    const _bn = byNome[r.nome];
    _bn.tot += parseFloat(r.costo || 0);
    _bn.px += r.px || 0;
    _bn.visite++;
    const _bq = (() => {
      const m = (r.note || '').match(buonoRegexQta());
      return m ? parseInt(m[1]) : 1;
    })();
    if (r.tipo_buono) _bn.buoni[r.tipo_buono] = (_bn.buoni[r.tipo_buono] || 0) + _bq;
    if (r._costoOriginale) {
      _bn.condivise++;
      _bn.condivisiGruppi.push(r._gruppoOriginale);
    }
  });
  const sorted = Object.entries(byNome).sort((a, b) => b[1].tot - a[1].tot);
  const tb = document.getElementById('maison-table');
  // senza dati niente riquadri di grafici vuoti
  const areaGrafici = document.getElementById('maison-charts-area');
  if (areaGrafici) areaGrafici.hidden = !sorted.length;
  if (!sorted.length) {
    tb.innerHTML =
      '<p style="color:var(--muted);text-align:center;padding:20px">Nessun dato. Carica un file Excel per iniziare.</p>';
    ['chart-maison-trend', 'chart-maison-top', 'chart-maison-tipi'].forEach(function (id) {
      if (charts[id]) {
        charts[id].destroy();
        delete charts[id];
      }
    });
    renderMaisonGdOggi();
    return;
  }
  // Gestione giorni per eliminazione
  const giorniDisp = [...new Set(data.map((r) => r.data_giornata))].sort();
  const mesiDisp = [...new Set(data.map((r) => r.data_giornata.substring(0, 7)))].sort();
  const MESI_SHORT_M = ['Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic'];
  let thtml =
    '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px"><h4 style="font-family:Playfair Display,serif;margin:0;color:var(--ink)">Dettaglio per cliente</h4><button class="btn-reset" onclick="toggleSezione(\'maison-table-inner\',this)" style="font-size:var(--fs-base,.9375rem);padding:6px 16px">&#9650; Nascondi</button></div><div id="maison-table-inner"><div ' +
    'style="display:' +
    (isAdmin() ? 'flex' : 'none') +
    ';justify-content:flex-end;gap:8px;margin-bottom:10px;flex-wrap:wrap"><select id="maison-del-giorno" style="padding:6px 10px;border:1px solid var(--line);border-radius:2px;font-size:var(--fs-sm,.8125rem);background:var(--paper);color:var(--ink)"><option value="">Seleziona giorno...</option>' +
    giorniDisp
      .map((d) => '<option value="' + d + '">' + new Date(d + 'T12:00:00').toLocaleDateString('it-IT') + '</option>')
      .join('') +
    '</select><button class="btn-act del" onclick="eliminaMaisonGiorno()" style="padding:5px 12px">Elimina giorno</button><select id="maison-del-mese" style="padding:6px 10px;border:1px solid var(--line);border-radius:2px;font-size:var(--fs-sm,.8125rem);background:var(--paper);color:var(--ink)"><option value="">Seleziona mese...</option>' +
    mesiDisp
      .map(
        (m) =>
          '<option value="' +
          m +
          '">' +
          MESI_SHORT_M[parseInt(m.split('-')[1]) - 1] +
          ' ' +
          m.split('-')[0] +
          '</option>',
      )
      .join('') +
    '</select><button class="btn-act del" onclick="eliminaMaisonMese()" style="padding:5px 12px">Elimina mese</button></div>';
  thtml +=
    '<div style="overflow-x:auto"><table class="collab-table"><thead style="position:sticky;top:0;z-index:2"><tr><th style="background:var(--paper)">Cliente</th><th class="num" style="background:var(--paper)">Visite</th><th class="num" style="background:var(--paper)">Persone</th>' +
    _colsB
      .map(
        (c) =>
          '<th class="num" style="background:var(--paper)" title="' + escP(buonoNome(c)) + '">' + escP(c) + '</th>',
      )
      .join('') +
    '<th class="num" style="background:var(--paper)">Totale CHF</th><th class="num" style="background:var(--paper)">Media CHF</th><th style="background:var(--paper)"></th></tr></thead><tbody>';
  const _brDash = getBudgetReparto();
  sorted.forEach(([nome, d], _idx) => {
    const budget = maisonClienteDi(nome, _brDash);
    // Il budget e' mensile: si confronta con lo speso di questo mese, non con il periodo filtrato
    const _spesoMese = budget && budget.budget_chf ? _spesoPerBudget(budget.nome) : 0;
    const overBudget = budget && budget.budget_chf && _spesoMese >= budget.budget_chf;
    const nearBudget = budget && budget.budget_chf && _spesoMese >= budget.budget_chf * 0.8 && !overBudget;
    const catBg =
      budget && budget.categoria
        ? 'background:' + maisonCatSfondo(budget.categoria)
        : _idx % 2
          ? 'background:rgba(0,0,0,0.04)'
          : 'background:var(--paper)';
    const rowStyle = overBudget
      ? 'background:rgba(192,57,43,0.1)'
      : nearBudget
        ? 'background:rgba(230,126,34,0.1)'
        : catBg;
    const ne = _jsArg(nome);
    const clientInfo = budget;
    const catBadge = maisonCatBadgeHtml(clientInfo && clientInfo.categoria, 'margin-left:6px');
    const condBadge = d.condivise
      ? ' <span title="' +
        d.condivise +
        ' voci condivise (costo diviso)" style="font-size:var(--fs-sm,.8125rem);color:var(--accent2);font-weight:600;cursor:help">÷' +
        [...new Set(d.condivisiGruppi)].length +
        '</span>'
      : '';
    thtml +=
      '<tr style="' +
      rowStyle +
      '"><td><strong><span class="entry-name" onclick="apriDettaglioMaison(\'' +
      ne +
      '\')">' +
      escP(nome) +
      '</span></strong>' +
      catBadge +
      (overBudget
        ? ' <span style="color:var(--accent);font-size:var(--fs-sm,.8125rem);font-weight:700">BUDGET SUPERATO (questo mese)</span>'
        : nearBudget
          ? ' <span style="color:var(--c-arancio,#b85c0e);font-size:var(--fs-sm,.8125rem);font-weight:700">80% BUDGET (questo mese)</span>'
          : '') +
      '</td><td class="num">' +
      d.visite +
      '</td><td class="num">' +
      d.px +
      '</td>' +
      _colsB.map((c) => '<td class="num">' + (d.buoni[c] || '-') + '</td>').join('') +
      '<td class="num"><strong>' +
      fmtCHF(d.tot) +
      '</strong>' +
      condBadge +
      '</td><td class="num">' +
      fmtCHF(d.tot / d.visite) +
      '</td><td style="white-space:nowrap"><button class="btn-act edit" onclick="rinominaMaisonCliente(\'' +
      ne +
      '\')" title="Rinomina">Rinomina</button>' +
      (isAdmin()
        ? ' <button class="btn-act del" onclick="eliminaMaisonCliente(\'' + ne + '\')" title="Elimina">Elimina</button>'
        : '') +
      '</td></tr>';
  });
  thtml +=
    '<tr style="border-top:2px solid var(--ink);background:var(--paper2)"><td><strong>TOTALE</strong></td><td class="num"><strong>' +
    sorted.reduce((s, c) => s + c[1].visite, 0) +
    '</strong></td><td class="num"><strong>' +
    totPx +
    '</strong></td>' +
    _colsB.map((c) => '<td class="num"><strong>' + _nB[c] + '</strong></td>').join('') +
    '<td class="num"><strong>' +
    fmtCHF(totCosto) +
    '</strong></td><td></td><td></td></tr>';
  thtml += '</tbody></table></div></div>';
  tb.innerHTML = thtml;
  // Grafici
  renderMaisonCharts(data, sorted);
  renderMaisonGdOggi();
}
let _gdSelezionata = null;
function cambiaGdMaison(dir) {
  const tutteDate = [...new Set(getMaisonRepartoExpanded().map((r) => r.data_giornata))].sort();
  if (!tutteDate.length) return;
  const attuale = _gdSelezionata || getGiornataCasino();
  const idx = tutteDate.indexOf(attuale);
  if (dir === 0) {
    _gdSelezionata = null;
  } // torna a oggi
  else if (dir === -1) {
    _gdSelezionata = idx > 0 ? tutteDate[idx - 1] : tutteDate[tutteDate.length - 1];
  } else {
    _gdSelezionata = idx < tutteDate.length - 1 ? tutteDate[idx + 1] : tutteDate[0];
  }
  renderMaisonGdOggi();
}
function renderMaisonGdOggi() {
  const container = document.getElementById('maison-gd-oggi');
  if (!container) return;
  const gdData = _gdSelezionata || getGiornataCasino();
  const righe = getMaisonRepartoExpanded().filter((r) => r.data_giornata === gdData);
  const isOggi = gdData === getGiornataCasino();
  const tutteDate = [...new Set(getMaisonRepartoExpanded().map((r) => r.data_giornata))].sort();
  const haAltriDati = tutteDate.length > 0;
  if (!righe.length) {
    const dt = new Date(gdData + 'T12:00:00');
    const GIORNI = ['Domenica', 'Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato'];
    const dataFmt = dt.toLocaleDateString('it-IT', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
    let emptyH =
      '<div class="card-header" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px"><div style="display:flex;align-items:center;gap:6px">';
    if (haAltriDati)
      emptyH +=
        '<button onclick="cambiaGdMaison(-1)" style="background:var(--accent2);color:white;border:none;border-radius:2px;cursor:pointer;padding:6px 14px;font-size:var(--fs-md,.875rem);font-weight:700">&#9664;</button>';
    emptyH +=
      '<input type="text" id="gd-date-picker" aria-label="Giornata" value="' +
      dataFmt +
      '" readonly style="cursor:pointer;padding:5px 10px;border:1px solid var(--line);border-radius:2px;font-size:var(--fs-md,.875rem);background:var(--paper);color:var(--ink);width:130px;text-align:center;font-weight:600">';
    if (haAltriDati)
      emptyH +=
        '<button onclick="cambiaGdMaison(1)" style="background:var(--accent2);color:white;border:none;border-radius:2px;cursor:pointer;padding:6px 14px;font-size:var(--fs-md,.875rem);font-weight:700">&#9654;</button>';
    emptyH +=
      '<span style="font-weight:400;font-size:var(--fs-md,.875rem);color:var(--muted)">' +
      GIORNI[dt.getDay()] +
      '</span>';
    if (!isOggi)
      emptyH +=
        '<button onclick="cambiaGdMaison(0)" style="background:none;border:1px solid var(--accent2);border-radius:2px;cursor:pointer;padding:4px 10px;color:var(--accent2);font-size:var(--fs-sm,.8125rem);font-weight:600">Oggi</button>';
    emptyH +=
      '</div></div><div style="padding:16px;text-align:center;color:var(--muted);font-size:var(--fs-md,.875rem)">Nessun costo Maison in questa giornata</div>';
    container.innerHTML = emptyH;
    container.style.display = '';
    const _ep = document.getElementById('gd-date-picker');
    if (_ep && window.flatpickr) {
      flatpickr(_ep, {
        locale: 'it',
        dateFormat: 'd/m/Y',
        defaultDate: dt,
        onChange: function (sel) {
          if (sel[0]) {
            _gdSelezionata =
              sel[0].getFullYear() +
              '-' +
              String(sel[0].getMonth() + 1).padStart(2, '0') +
              '-' +
              String(sel[0].getDate()).padStart(2, '0');
            renderMaisonGdOggi();
          }
        },
      });
    }
    return;
  }
  righe.sort((a, b) => a.nome.localeCompare(b.nome, 'it'));
  const totCHF = righe.reduce((s, r) => s + parseFloat(r.costo || 0), 0);
  const totPX = righe.reduce((s, r) => s + (r.px || 0), 0);
  const dt = new Date(gdData + 'T12:00:00');
  const GIORNI = ['Domenica', 'Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato'];
  const dataFmt = dt.toLocaleDateString('it-IT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const _brGd = getBudgetReparto();
  // Conteggio buoni per l'header
  const _gdB = buoniColonne(righe)
    .map((c) => [c, _contaBuoni(righe, c)])
    .filter((x) => x[1]);
  let h =
    '<div class="card-header" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">';
  h += '<div style="display:flex;align-items:center;gap:6px">';
  h +=
    '<button onclick="cambiaGdMaison(-1)" style="background:var(--accent2);color:white;border:none;border-radius:2px;cursor:pointer;padding:6px 14px;font-size:var(--fs-md,.875rem);font-weight:700" title="Giorno precedente">&#9664;</button>';
  h +=
    '<input type="text" id="gd-date-picker" aria-label="Giornata" value="' +
    dataFmt +
    '" readonly style="cursor:pointer;padding:5px 10px;border:1px solid var(--line);border-radius:2px;font-size:var(--fs-md,.875rem);background:var(--paper);color:var(--ink);width:130px;text-align:center;font-weight:600">';
  h +=
    '<button onclick="cambiaGdMaison(1)" style="background:var(--accent2);color:white;border:none;border-radius:2px;cursor:pointer;padding:6px 14px;font-size:var(--fs-md,.875rem);font-weight:700" title="Giorno successivo">&#9654;</button>';
  h +=
    '<span style="font-weight:400;font-size:var(--fs-md,.875rem);color:var(--muted)">' +
    GIORNI[dt.getDay()] +
    '</span>';
  if (!isOggi)
    h +=
      '<button onclick="cambiaGdMaison(0)" style="background:none;border:1px solid var(--accent2);border-radius:2px;cursor:pointer;padding:4px 10px;color:var(--accent2);font-size:var(--fs-sm,.8125rem);font-weight:600">Oggi</button>';
  h += '</div>';
  h +=
    '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><span style="font-weight:400;font-size:var(--fs-md,.875rem);color:var(--muted)">CHF ' +
    fmtCHF(totCHF) +
    ' &middot; ' +
    totPX +
    ' PX' +
    _gdB.map(([c, n]) => ' &middot; ' + n + ' ' + escP(c)).join('') +
    '</span>';
  h +=
    '<button class="btn-export" onclick="esportaGdOggiCSV()" style="font-size:var(--fs-sm,.8125rem);padding:4px 10px">CSV</button>';
  h +=
    '<button class="btn-export" onclick="esportaGdOggiPDF()" style="font-size:var(--fs-sm,.8125rem);padding:4px 10px">PDF</button></div></div>';
  h +=
    '<div style="padding:0 16px 16px;overflow-x:auto"><table class="collab-table"><thead><tr><th style="background:var(--paper)">Cliente</th><th style="background:var(--paper)">Tipo</th><th class="num" style="background:var(--paper)">PX</th><th class="num" style="background:var(--paper)">Costo CHF</th><th style="background:var(--paper)"></th></tr></thead><tbody>';
  // Raggruppa righe con stesso gruppo (es. Bonomelli/Grignani)
  const _gdVisti = new Set();
  righe.forEach(function (r) {
    if (_gdVisti.has(r.id)) return;
    var ne = _jsArg(r.nome);
    // Se ha un gruppo, mostra la riga raggruppata
    if (r.gruppo && r.gruppo.length > 1) {
      const gruppoRighe = righe.filter((x) => x.gruppo === r.gruppo);
      gruppoRighe.forEach((x) => _gdVisti.add(x.id));
      const totGruppo = gruppoRighe.reduce((s, x) => s + parseFloat(x.costo || 0), 0);
      const totPxGruppo = gruppoRighe.reduce((s, x) => s + (x.px || 0), 0);
      const primoNome = gruppoRighe[0].nome;
      const neP = _jsArg(primoNome);
      var budget = maisonClienteDi(primoNome, _brGd);
      var catBadge =
        budget && budget.categoria
          ? '<span class="mini-badge" style="background:' +
            (maisonCatMappa('colore')[budget.categoria] || 'var(--muted)') +
            ';margin-left:6px">' +
            (maisonCatMappa('label')[budget.categoria] || '') +
            '</span>'
          : '';
      const altriNomi = gruppoRighe
        .slice(1)
        .map((x) => {
          const bAltro = maisonClienteDi(x.nome, _brGd);
          const cBadge =
            bAltro && bAltro.categoria
              ? ' <span class="mini-badge" style="background:' +
                (maisonCatMappa('colore')[bAltro.categoria] || 'var(--muted)') +
                ';font-size:var(--fs-sm,.8125rem)">' +
                escP(
                  { full_maison: 'FM', maison: 'M', direzione: 'D' }[bAltro.categoria] ||
                    maisonCatBreve(bAltro.categoria),
                ) +
                '</span>'
              : '';
          return escP(x.nome) + cBadge;
        })
        .join(' / ');
      var _qtyM = (r.note || '').match(buonoRegexQta());
      var _qtyN = _qtyM ? parseInt(_qtyM[1]) : 1;
      var tipoBadge = r.tipo_buono
        ? '<span class="mini-badge" style="background:' +
          buonoColore(r.tipo_buono) +
          '" title="' +
          escP(buonoNome(r.tipo_buono)) +
          '">' +
          _qtyN +
          ' ' +
          r.tipo_buono +
          '</span>'
        : '<span style="color:var(--muted)">&middot;</span>';
      const idsGruppo = gruppoRighe.map((x) => x.id).join(',');
      h +=
        '<tr><td><strong><span class="entry-name" onclick="apriDettaglioMaison(\'' +
        neP +
        '\')">' +
        escP(primoNome) +
        '</span></strong>' +
        catBadge +
        (altriNomi
          ? ' <span style="color:var(--muted);font-size:var(--fs-sm,.8125rem)"> /' + altriNomi + '</span>'
          : '') +
        '</td><td>' +
        tipoBadge +
        '</td><td class="num">' +
        totPxGruppo +
        '</td><td class="num">' +
        fmtCHF(totGruppo) +
        '</td><td style="white-space:nowrap"><button class="btn-act del" onclick="eliminaMaisonGruppoGd(\'' +
        idsGruppo +
        '\')" title="Elimina gruppo">Elimina</button></td></tr>';
    } else {
      _gdVisti.add(r.id);
      var budget = maisonClienteDi(r.nome, _brGd);
      var catBadge =
        budget && budget.categoria
          ? '<span class="mini-badge" style="background:' +
            (maisonCatMappa('colore')[budget.categoria] || 'var(--muted)') +
            ';margin-left:6px">' +
            (maisonCatMappa('label')[budget.categoria] || '') +
            '</span>'
          : '';
      var _qtyM = (r.note || '').match(buonoRegexQta());
      var _qtyN = _qtyM ? parseInt(_qtyM[1]) : 1;
      var tipoBadge = r.tipo_buono
        ? '<span class="mini-badge" style="background:' +
          buonoColore(r.tipo_buono) +
          '" title="' +
          escP(buonoNome(r.tipo_buono)) +
          '">' +
          _qtyN +
          ' ' +
          r.tipo_buono +
          '</span>'
        : '<span style="color:var(--muted)">&middot;</span>';
      h +=
        '<tr><td><strong><span class="entry-name" onclick="apriDettaglioMaison(\'' +
        ne +
        '\')">' +
        escP(r.nome) +
        '</span></strong>' +
        catBadge +
        '</td><td>' +
        tipoBadge +
        '</td><td class="num">' +
        r.px +
        '</td><td class="num">' +
        fmtCHF(r.costo) +
        '</td><td style="white-space:nowrap"><button class="btn-act del" onclick="eliminaMaisonRigaGd(' +
        r.id +
        ')" title="Elimina">Elimina</button></td></tr>';
    }
  });
  const _totBuoni = _gdB.map(([c, n]) => n + ' ' + c).join(' · ');
  h +=
    '<tr style="border-top:2px solid var(--ink);background:var(--paper2)"><td><strong>TOTALE</strong></td><td style="font-size:var(--fs-sm,.8125rem);color:var(--muted)">' +
    (_totBuoni || '') +
    '</td><td class="num"><strong>' +
    totPX +
    ' PX</strong></td><td class="num"><strong>CHF ' +
    fmtCHF(totCHF) +
    '</strong></td><td></td></tr>';
  h += '</tbody></table></div>';
  container.innerHTML = h;
  container.style.display = '';
  // Init flatpickr sul date picker
  const _gdPicker = document.getElementById('gd-date-picker');
  if (_gdPicker && window.flatpickr) {
    flatpickr(_gdPicker, {
      locale: 'it',
      dateFormat: 'd/m/Y',
      defaultDate: dt,
      onChange: function (sel) {
        if (sel[0]) {
          _gdSelezionata =
            sel[0].getFullYear() +
            '-' +
            String(sel[0].getMonth() + 1).padStart(2, '0') +
            '-' +
            String(sel[0].getDate()).padStart(2, '0');
          renderMaisonGdOggi();
        }
      },
    });
  }
}
// Riga vecchia "A / B" vista come due voci: cancellarne una cancella la riga originale con
// entrambi i nomi, e l'operatore deve saperlo prima
async function _confermaEliminaRigaMaison(id, domanda) {
  const rec = maisonCache.find((x) => x.id === id);
  if (rec && rec.nome && rec.nome.includes('/'))
    return await chiediConferma(
      'Questa voce fa parte della riga condivisa "' +
        rec.nome +
        '": verrà eliminata la riga originale con entrambi i nomi (' +
        fmtCHF(rec.costo) +
        ' CHF). Continuare?',
    );
  return await chiediConferma(domanda);
}
async function eliminaMaisonRigaGd(id) {
  const _r = maisonCache.find((x) => x.id === id);
  if (
    !(await _confermaEliminaRigaMaison(
      id,
      _r ? 'Eliminare la spesa di ' + _r.nome + ' (' + fmtCHF(_r.costo) + ' CHF)?' : 'Eliminare questa riga?',
    ))
  )
    return;
  try {
    await _invRiapriPareggi('id=eq.' + id);
    await secDel('costi_maison', 'id=eq.' + id);
    maisonCache = maisonCache.filter(function (r) {
      return r.id !== id;
    });
    logAzione('Maison: eliminata riga GD', 'ID ' + id);
    sincronizzaPareggioBuoni();
    renderMaisonGdOggi();
    renderMaisonDashboard();
    toast('Riga eliminata');
  } catch (e) {
    toastNonRiuscito('Riga NON eliminata', e);
  }
}
async function eliminaMaisonGruppoGd(idsStr) {
  const ids = idsStr.split(',').map(Number);
  if (
    !(await chiediConferma('Eliminare questo gruppo (' + ids.length + (ids.length === 1 ? ' riga' : ' righe') + ')?'))
  )
    return;
  try {
    await _invRiapriPareggi('id=in.(' + ids.join(',') + ')');
    for (const id of ids) {
      await secDel('costi_maison', 'id=eq.' + id);
      maisonCache = maisonCache.filter((r) => r.id !== id);
    }
    sincronizzaPareggioBuoni();
    logAzione('Maison: eliminato gruppo GD', ids.length + ' righe');
    renderMaisonGdOggi();
    renderMaisonDashboard();
    toast('Gruppo eliminato');
  } catch (e) {
    renderMaisonGdOggi();
    renderMaisonDashboard();
    toastNonRiuscito('Gruppo NON eliminato del tutto', e);
  }
}
function _raggruppaGdRighe(righe) {
  const result = [];
  const visti = new Set();
  righe.forEach((r) => {
    if (visti.has(r.id)) return;
    if (r.gruppo && r.gruppo.length > 1) {
      const gr = righe.filter((x) => x.gruppo === r.gruppo);
      gr.forEach((x) => visti.add(x.id));
      result.push({
        nome: gr[0].nome,
        altriNomi: gr.slice(1).map((x) => x.nome),
        tipo_buono: r.tipo_buono,
        note: r.note || '',
        px: gr.reduce((s, x) => s + (x.px || 0), 0),
        costo: gr.reduce((s, x) => s + parseFloat(x.costo || 0), 0),
        ids: gr.map((x) => x.id),
      });
    } else {
      visti.add(r.id);
      result.push({
        nome: r.nome,
        altriNomi: [],
        tipo_buono: r.tipo_buono,
        note: r.note || '',
        px: r.px,
        costo: parseFloat(r.costo || 0),
        ids: [r.id],
      });
    }
  });
  return result;
}
function esportaGdOggiCSV() {
  const oggi = _gdSelezionata || getGiornataCasino();
  const righe = getMaisonRepartoExpanded()
    .filter((r) => r.data_giornata === oggi)
    .sort((a, b) => a.nome.localeCompare(b.nome));
  if (!righe.length) {
    toast('Nessun dato');
    return;
  }
  const grouped = _raggruppaGdRighe(righe);
  const dt = new Date(oggi + 'T12:00:00');
  const _catL = maisonCatMappa('label');
  const rows = [
    ['GD ' + dt.toLocaleDateString('it-IT') + ' · ' + GIORNI[dt.getDay()]],
    ['Cliente', 'Categoria', 'Tipo', 'PX', 'Costo CHF'],
  ];
  const _br = getBudgetReparto();
  grouped.forEach((g) => {
    const b = maisonClienteDi(g.nome, _br);
    const label = g.nome + (g.altriNomi.length ? '/' + g.altriNomi.join('/') : '');
    const _qm = (g.note || '').match(buonoRegexQta());
    const _qn = _qm ? parseInt(_qm[1]) : 1;
    rows.push([
      label,
      b && b.categoria ? _catL[b.categoria] || '' : '',
      g.tipo_buono ? _qn + ' ' + g.tipo_buono : '-',
      g.px,
      fmtCHF(g.costo),
    ]);
  });
  const tot = grouped.reduce((s, g) => s + g.costo, 0);
  rows.push(['TOTALE', '', '', grouped.reduce((s, g) => s + g.px, 0) + ' PX', 'CHF ' + fmtCHF(tot)]);
  const blob = new Blob(
    ['\uFEFF' + rows.map((r) => r.map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(';')).join('\n')],
    { type: 'text/csv;charset=utf-8' },
  );
  Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(blob),
    download: 'maison_gd_' + oggi + '.csv',
  }).click();
  toast('CSV GD esportato!');
}
async function esportaGdOggiPDF() {
  const oggi = _gdSelezionata || getGiornataCasino();
  const righe = getMaisonRepartoExpanded()
    .filter((r) => r.data_giornata === oggi)
    .sort((a, b) => a.nome.localeCompare(b.nome));
  if (!righe.length) {
    toast('Nessun dato');
    return;
  }
  if (!window.jspdf) {
    toast('Caricamento PDF...');
    if (!(await caricaJsPDF())) {
      toastErrore('Non riesco a preparare il PDF: controlla la connessione internet e riprova');
      return;
    }
  }
  const dt = new Date(oggi + 'T12:00:00');
  const tot = righe.reduce((s, r) => s + parseFloat(r.costo || 0), 0);
  const totPx = righe.reduce((s, r) => s + (r.px || 0), 0);
  const _catL = maisonCatMappa('label');
  const _catC = maisonCatMappa('rgb');
  const _br = getBudgetReparto();
  try {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF('portrait', 'mm', 'a4');
    const pw = doc.internal.pageSize.getWidth();
    let y = 14;
    identitaLogoPdf(doc, pw / 2, y, 40, 22.5, true);
    y += 28;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text('Formulario Ristorante', pw / 2, y, { align: 'center' });
    y += 7;
    doc.setFontSize(11);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100);
    doc.text(
      'GD ' + dt.toLocaleDateString('it-IT') + ' · ' + GIORNI[dt.getDay()] + ' · ' + identita().azienda,
      pw / 2,
      y,
      {
        align: 'center',
      },
    );
    y += 5;
    // clienti diversi, non righe: 11 righe possono essere di 8 clienti
    const nClientiGd = new Set(righe.map((r) => String(r.nome || '').toLowerCase())).size;
    doc.text(
      nClientiGd +
        (nClientiGd === 1 ? ' cliente · ' : ' clienti · ') +
        totPx +
        (totPx === 1 ? ' persona · CHF ' : ' persone · CHF ') +
        fmtCHF(tot),
      pw / 2,
      y,
      { align: 'center' },
    );
    y += 10;
    doc.setTextColor(0);
    const grouped = _raggruppaGdRighe(righe);
    doc.autoTable({
      theme: 'grid',
      startY: y,
      margin: { left: 16, right: 16 },
      head: [['Cliente', 'Categoria', 'Tipo', 'PX', 'Costo CHF']],
      body: grouped.map((g) => {
        const b = maisonClienteDi(g.nome, _br);
        const label = g.nome + (g.altriNomi.length ? '/' + g.altriNomi.join('/') : '');
        const _qm = (g.note || '').match(buonoRegexQta());
        const _qn = _qm ? parseInt(_qm[1]) : 1;
        return [
          label,
          b && b.categoria ? _catL[b.categoria] || '' : '',
          g.tipo_buono ? _qn + ' ' + g.tipo_buono : '-',
          g.px,
          fmtCHF(g.costo),
        ];
      }),
      showFoot: 'lastPage',
      foot: [
        [
          'TOTALE',
          '',
          righe.filter((r) => r.tipo_buono).length
            ? buoniColonne(righe)
                .map((c) => (_contaBuoni(righe, c) ? _contaBuoni(righe, c) + ' ' + c : ''))
                .filter(Boolean)
                .join('\n') // un tipo per riga: "2 BU · 4 / BL · 3 CG" andava a capo a meta
            : '',
          totPx + ' PX',
          'CHF ' + fmtCHF(tot),
        ],
      ],
      headStyles: { fillColor: [184, 134, 11], halign: 'center' },
      footStyles: {
        fillColor: [245, 243, 238],
        textColor: [0, 0, 0],
        fontStyle: 'bold',
      },
      styles: {
        lineColor: [220, 215, 205],
        lineWidth: 0.15,
        fontSize: 9,
        cellPadding: 3,
      },
      columnStyles: {
        0: { halign: 'left', cellWidth: 62 },
        1: { halign: 'left', cellWidth: 32 },
        2: { halign: 'center', cellWidth: 30 },
        3: { halign: 'center', cellWidth: 20 },
        4: { halign: 'right', cellWidth: 34 },
      },
      didParseCell: function (d) {
        if (d.section === 'body' && d.column.index === 1) {
          const c = Object.entries(_catL).find(([k, v]) => v === d.cell.raw);
          if (c && _catC[c[0]]) {
            d.cell.styles.textColor = _catC[c[0]];
            d.cell.styles.fontStyle = 'bold';
          }
        }
      },
      alternateRowStyles: { fillColor: [250, 247, 242] },
    });
    doc.setFontSize(7);
    doc.setTextColor(150);
    doc.text(
      identita().azienda + ' · Formulario Ristorante GD ' + dt.toLocaleDateString('it-IT'),
      16,
      doc.internal.pageSize.getHeight() - 8,
    );
    mostraPdfPreview(doc, 'formulario_gd_' + oggi + '.pdf', 'Formulario GD ' + dt.toLocaleDateString('it-IT'));
  } catch (e) {
    toastNonRiuscito('PDF non creato', e);
  }
}
function renderMaisonCharts(data, sorted) {
  // Trend giornaliero
  const byDay = {};
  data.forEach((r) => {
    byDay[r.data_giornata] = (byDay[r.data_giornata] || 0) + parseFloat(r.costo || 0);
  });
  const days = Object.keys(byDay).sort();
  const _giorniAbbr = ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab'];
  renderChart(
    'chart-maison-trend',
    'line',
    {
      labels: days.map((d) => {
        const dt = new Date(d + 'T12:00:00');
        return _giorniAbbr[dt.getDay()] + ' ' + dt.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' });
      }),
      datasets: [
        {
          label: 'Spesa CHF',
          data: days.map((d) => byDay[d]),
          borderColor: '#b8860b',
          backgroundColor: 'rgba(184,134,11,0.15)',
          fill: true,
          tension: 0.3,
          pointRadius: 4,
        },
      ],
    },
    {
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: function (c) {
              return 'Spesa CHF: ' + fmtCHF(c.raw);
            },
          },
        },
      },
      scales: {
        y: {
          beginAtZero: true,
          ticks: {
            callback: function (v) {
              return fmtCHF(v);
            },
          },
        },
      },
    },
  );
  // Top clienti
  const top15 = sorted.slice(0, 15);
  renderChart(
    'chart-maison-top',
    'bar',
    {
      labels: top15.map((c) => c[0]),
      datasets: [
        {
          label: 'CHF',
          data: top15.map((c) => c[1].tot),
          backgroundColor: 'rgba(184,134,11,0.7)',
          borderRadius: 4,
        },
      ],
    },
    {
      indexAxis: 'y',
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: function (c) {
              return 'CHF ' + fmtCHF(c.raw);
            },
          },
        },
      },
      scales: {
        x: {
          beginAtZero: true,
          ticks: {
            callback: function (v) {
              return fmtCHF(v);
            },
          },
        },
        y: { ticks: { autoSkip: false, font: { size: 12 } } },
      },
    },
  );
  // Distribuzione tipo
  const normale = data.filter((r) => !r.tipo_buono).reduce((s, r) => s + parseFloat(r.costo || 0), 0);
  // un settore della torta per ogni tipo di buono (configurazione dei buoni)
  const _tipiTorta = buoniColonne(data).map((c) => ({
    c: c,
    tot: data.filter((r) => r.tipo_buono === c).reduce((s, r) => s + parseFloat(r.costo || 0), 0),
  }));
  renderChart(
    'chart-maison-tipi',
    'doughnut',
    {
      labels: ['Consumazione (' + fmtCHF(normale) + ' CHF)'].concat(
        _tipiTorta.map((x) => buonoNome(x.c) + ' (' + fmtCHF(x.tot) + ' CHF)'),
      ),
      datasets: [
        {
          data: [normale].concat(_tipiTorta.map((x) => x.tot)),
          backgroundColor: ['#b8860b'].concat(_tipiTorta.map((x) => buonoColore(x.c))),
          borderWidth: 2,
          borderColor: 'white',
        },
      ],
    },
    {
      plugins: {
        legend: { position: 'bottom', labels: { font: { size: 12 } } },
      },
    },
  );
}
function resetMaisonFiltri() {
  document.getElementById('maison-filt-nome').value = '';
  document.getElementById('maison-filt-tipo').value = '';
  ['maison-filt-dal', 'maison-filt-al'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.value = '';
      if (el._flatpickr) el._flatpickr.clear();
    }
  });
  renderMaisonDashboard();
}
function _isCompleannoOggi(dataNascita) {
  if (!dataNascita) return false;
  const oggi = new Date();
  const dn = new Date(dataNascita + 'T12:00:00');
  return dn.getDate() === oggi.getDate() && dn.getMonth() === oggi.getMonth();
}
// COMPLEANNI DEI PROSSIMI GIORNI per «Da fare oggi/domani» della Home (23/10/2026, controllo
// A25): collaboratori del settore (stesso criterio del riquadro Compleanni e della fascia in
// cima: anagrafica, attivi) e clienti Maison, ognuno con il suo tipo. Prima solo i clienti, e
// senza dire che erano clienti.
function _getCompleanniProssimi(giorni, opz) {
  const now = (opz && opz.oggi) || new Date();
  const oggi = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const result = [];
  const aggiungi = (nome, dataNascita, tipo) => {
    if (!dataNascita) return;
    const dn = new Date(String(dataNascita).substring(0, 10) + 'T12:00:00');
    if (isNaN(dn)) return;
    const quest = new Date(now.getFullYear(), dn.getMonth(), dn.getDate());
    if (quest < oggi) quest.setFullYear(quest.getFullYear() + 1);
    const diff = Math.round((quest - oggi) / 86400000);
    if (diff >= 0 && diff <= giorni) result.push({ nome: nome, data: quest, giorni: diff, tipo: tipo });
  };
  const collab = (opz && opz.collaboratori) || (typeof collaboratoriCache !== 'undefined' ? collaboratoriCache : []);
  const rep = (opz && opz.reparto) || currentReparto;
  collab.forEach((c) => {
    if (c.attivo === false) return;
    const r = c.reparto_dip || 'slots';
    if (r !== rep && r !== 'entrambi') return;
    aggiungi(c.nome, c.data_nascita, 'collaboratore');
  });
  ((opz && opz.clienti) || getBudgetReparto()).forEach((b) => aggiungi(b.nome, b.data_nascita, 'cliente'));
  return result.sort((a, b) => a.giorni - b.giorni || (a.tipo === b.tipo ? 0 : a.tipo === 'collaboratore' ? -1 : 1));
}
// parola dopo il nome nella Home: chi e (il cliente Maison si distingue dal collega)
function compleannoChi(bd) {
  return bd && bd.tipo === 'cliente' ? 'cliente Maison' : 'collaboratore';
}
function _maisonFilePeriodo(data) {
  if (!data || !data.length) return '';
  const mesi = [];
  data.forEach((r) => {
    const d = new Date((r.data_giornata || '') + 'T12:00:00');
    if (!isNaN(d)) {
      const k = MESI_FULL[d.getMonth()].toLowerCase() + '_' + d.getFullYear();
      if (!mesi.includes(k)) mesi.push(k);
    }
  });
  if (mesi.length <= 1) return mesi[0] || '';
  return 'da_' + mesi[0] + '_a_' + mesi[mesi.length - 1];
}
// Dettaglio cliente: mostra tutte le visite giorno per giorno
function apriDettaglioMaison(nome) {
  // Tutte le righe del settore: i filtri della pagina Maison non devono cambiare la scheda
  // (si apre anche da Home, Regali, Spese e Budget)
  const righe = getMaisonRepartoExpanded()
    .filter((r) => r.nome === nome)
    .sort((a, b) => a.data_giornata.localeCompare(b.data_giornata));
  const budget = maisonClienteDi(nome);
  const _seCheck = getSpeseReparto().filter((r) => r.beneficiario.toLowerCase() === nome.toLowerCase());
  const _regCheck = getRegaliReparto().filter(function (r) {
    return r.nome.toLowerCase() === nome.toLowerCase();
  });
  if (!righe.length && !_seCheck.length && !_regCheck.length && !budget) {
    toast('Nessun dato per ' + nome);
    return;
  }
  const tot = righe.reduce((s, r) => s + parseFloat(r.costo || 0), 0);
  const totPx = righe.reduce((s, r) => s + (r.px || 0), 0);
  // buoni del cliente per tipo (configurazione dei buoni)
  const _detB = buoniColonne(righe)
    .map((c) => [c, _contaBuoni(righe, c)])
    .filter((x) => x[1]);
  const mesiCliente = righe.length
    ? [
        ...new Set(
          righe.map((r) => {
            const d = new Date(r.data_giornata + 'T12:00:00');
            return MESI_FULL[d.getMonth()] + ' ' + d.getFullYear();
          }),
        ),
      ].join(', ')
    : '';
  const catBadgeD = maisonCatBadgeHtml(budget && budget.categoria, 'font-size:var(--fs-sm,.8125rem)');
  const nascitaStr =
    budget && budget.data_nascita ? new Date(budget.data_nascita + 'T12:00:00').toLocaleDateString('it-IT') : '';
  const ne = _jsArg(nome);
  // Budget mensile: la scheda confronta lo speso di questo mese come tutte le altre schermate
  const _spesoMeseD = budget && budget.budget_chf ? _spesoPerBudget(budget.nome) : 0;
  const _curCat = (budget && budget.categoria) || '';
  const catSelect =
    ' <select id="detail-cat-select" onchange="salvaDetailCat(\'' +
    ne +
    '\')" style="font-size:var(--fs-sm,.8125rem);padding:3px 8px;border:1px solid var(--line);border-radius:2px;background:var(--paper2);color:var(--ink);vertical-align:middle;cursor:pointer"><option value=""' +
    (!_curCat ? ' selected' : '') +
    '>· Categoria ·</option>' +
    maisonCatOpzioniHtml(_curCat).replace(/^<option value=""[^>]*>-<\/option>/, '') +
    '</select>';
  let html =
    '<div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:16px"><div><h3 style="font-family:Playfair Display,serif;color:var(--ink);margin-bottom:4px">' +
    escP(nome) +
    catBadgeD +
    catSelect +
    '</h3><p style="color:var(--accent2);font-size:var(--fs-md,.875rem);font-weight:600;margin-bottom:2px">' +
    mesiCliente +
    '</p><p style="color:var(--muted);font-size:var(--fs-sm,.8125rem)">' +
    righe.length +
    (righe.length === 1 ? ' visita · ' : ' visite · ') +
    totPx +
    (totPx === 1 ? ' persona · ' : ' persone · ') +
    fmtCHF(tot) +
    ' CHF' +
    _detB.map(([c, n]) => ' · ' + n + ' ' + escP(c)).join('') +
    '</p>' +
    (budget && budget.budget_chf
      ? '<p style="font-size:var(--fs-sm,.8125rem);color:' +
        (_spesoMeseD >= budget.budget_chf
          ? 'var(--accent)'
          : _spesoMeseD >= budget.budget_chf * 0.8
            ? 'var(--c-arancio,#e67e22)'
            : 'var(--c-verde,#2c6e49)') +
        ';font-weight:600">Budget questo mese: ' +
        fmtCHF(_spesoMeseD) +
        ' / ' +
        fmtCHF(parseFloat(budget.budget_chf)) +
        ' CHF (' +
        Math.round((_spesoMeseD / budget.budget_chf) * 100) +
        '%)</p>'
      : '') +
    '<div style="display:flex;align-items:center;gap:8px;margin-top:6px"><span style="font-size:var(--fs-sm,.8125rem);color:var(--muted)">Data nascita:</span><input type="text" id="detail-nascita" value="' +
    ((budget && budget.data_nascita) || '') +
    '" placeholder="Seleziona..." readonly style="cursor:pointer;padding:4px 10px;border:1px solid var(--line);border-radius:2px;font-size:var(--fs-sm,.8125rem);background:var(--paper2);color:var(--ink);width:120px"><button class="btn-salva" onclick="salvaDetailNascita(\'' +
    ne +
    '\')" style="font-size:var(--fs-sm,.8125rem);padding:5px 14px;background:var(--accent2)">Salva</button>' +
    (nascitaStr
      ? ' <span style="font-size:var(--fs-sm,.8125rem);color:var(--muted)">Attuale: ' + nascitaStr + '</span>'
      : '') +
    '</div>' +
    (budget && budget.aggiornato_da
      ? '<p style="font-size:var(--fs-sm,.8125rem);color:var(--muted);margin-top:4px">Ultimo aggiornamento: ' +
        escP(budget.aggiornato_da) +
        (budget.aggiornato_at
          ? ' · ' +
            new Date(budget.aggiornato_at).toLocaleDateString('it-IT') +
            ' ' +
            new Date(budget.aggiornato_at).toLocaleTimeString('it-IT', {
              hour: '2-digit',
              minute: '2-digit',
            })
          : '') +
        '</p>'
      : '') +
    '</div><button class="btn-modal-cancel" onclick="document.getElementById(\'profilo-modal\').classList.add(\'hidden\')" style="padding:6px 12px;font-size:var(--fs-sm,.8125rem)">Chiudi</button></div>';
  // Pre-compute spese extra e regali per KPI (riusa dati gia calcolati sopra)
  const seRighe = _seCheck.sort((a, b) => a.data_spesa.localeCompare(b.data_spesa));
  const totSE = seRighe.reduce((s, r) => s + parseFloat(r.importo || 0), 0);
  var regRighe = _regCheck.sort(function (a, b) {
    return (a.data_regalo || '').localeCompare(b.data_regalo || '');
  });
  var totReg = regRighe.length
    ? regRighe.reduce(function (s, r) {
        return s + parseFloat(r.importo || 0);
      }, 0)
    : 0;
  // --- KPI Summary Cards ---
  const _mediaVisita = righe.length ? tot / righe.length : 0;
  const _dateSort = righe.map((r) => r.data_giornata).sort();
  const _ultimoPass = _dateSort.length ? new Date(_dateSort[_dateSort.length - 1] + 'T12:00:00') : null;
  const _ultimoStr = _ultimoPass
    ? _ultimoPass.getDate() + ' ' + MESI[_ultimoPass.getMonth()] + ' ' + _ultimoPass.getFullYear()
    : '-';
  html += '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px">';
  html +=
    '<div style="flex:1;min-width:100px;background:var(--paper2);border-radius:3px;padding:10px;text-align:center"><div style="font-family:Playfair Display,serif;font-size:var(--fs-xl,1.25rem);font-weight:700;color:var(--c-oro,#8b6914)">CHF ' +
    fmtCHF(tot) +
    '</div><div style="font-size:var(--fs-sm,.8125rem);letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin-top:2px">Totale Ristorante</div></div>';
  html +=
    '<div style="flex:1;min-width:100px;background:var(--paper2);border-radius:3px;padding:10px;text-align:center"><div style="font-family:Playfair Display,serif;font-size:var(--fs-xl,1.25rem);font-weight:700;color:var(--c-azzurro,#1f6fa3)">CHF ' +
    fmtCHF(totSE) +
    '</div><div style="font-size:var(--fs-sm,.8125rem);letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin-top:2px">Totale Extra</div></div>';
  html +=
    '<div style="flex:1;min-width:100px;background:var(--paper2);border-radius:3px;padding:10px;text-align:center"><div style="font-family:Playfair Display,serif;font-size:var(--fs-xl,1.25rem);font-weight:700;color:var(--c-verdeacqua,#1a7a6d)">CHF ' +
    fmtCHF(totReg) +
    '</div><div style="font-size:var(--fs-sm,.8125rem);letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin-top:2px">Totale Regali</div></div>';
  html +=
    '<div style="flex:1;min-width:100px;background:var(--paper2);border-radius:3px;padding:10px;text-align:center"><div style="font-family:Playfair Display,serif;font-size:var(--fs-xl,1.25rem);font-weight:700;color:var(--ink)">CHF ' +
    fmtCHF(_mediaVisita) +
    '</div><div style="font-size:var(--fs-sm,.8125rem);letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin-top:2px">Media/visita</div></div>';
  html +=
    '<div style="flex:1;min-width:100px;background:var(--paper2);border-radius:3px;padding:10px;text-align:center"><div style="font-family:Playfair Display,serif;font-size:var(--fs-xl,1.25rem);font-weight:700;color:var(--ink)">' +
    righe.length +
    '</div><div style="font-size:var(--fs-sm,.8125rem);letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin-top:2px">Visite totali</div></div>';
  html +=
    '<div style="flex:1;min-width:100px;background:var(--paper2);border-radius:3px;padding:10px;text-align:center"><div style="font-family:Playfair Display,serif;font-size:var(--fs-xl,1.25rem);font-weight:700;color:var(--ink)">' +
    _ultimoStr +
    '</div><div style="font-size:var(--fs-sm,.8125rem);letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin-top:2px">Ultimo passaggio</div></div>';
  html += '</div>';
  // --- Frequenza visite + giorno preferito ---
  if (righe.length) {
    const _giorniCount = [0, 0, 0, 0, 0, 0, 0];
    righe.forEach((r) => {
      const d = new Date(r.data_giornata + 'T12:00:00');
      _giorniCount[d.getDay()]++;
    });
    const _giornoMaxIdx = _giorniCount.indexOf(Math.max(..._giorniCount));
    const _giornoPreferito = GIORNI[_giornoMaxIdx];
    let _freqStr = '-';
    if (_dateSort.length >= 2) {
      const _d0 = new Date(_dateSort[0] + 'T12:00:00');
      const _d1 = new Date(_dateSort[_dateSort.length - 1] + 'T12:00:00');
      const _diffWeeks = Math.max(1, (_d1 - _d0) / (7 * 86400000));
      _freqStr = (_dateSort.length / _diffWeeks).toFixed(1) + ' visite/sett.';
    } else if (_dateSort.length === 1) {
      _freqStr = '1 visita';
    }
    html +=
      '<div style="display:flex;gap:16px;flex-wrap:wrap;margin-bottom:14px;font-size:var(--fs-md,.875rem);color:var(--muted)">';
    html += '<span>Ultimo passaggio: <strong style="color:var(--ink)">' + _ultimoStr + '</strong></span>';
    html += '<span>Giorno preferito: <strong style="color:var(--ink)">' + _giornoPreferito + '</strong></span>';
    html += '<span>Frequenza: <strong style="color:var(--ink)">' + _freqStr + '</strong></span>';
    html += '</div>';
  }
  // --- Month-over-month comparison ---
  const _byMese = {};
  const _byMeseKeys = {};
  righe.forEach((r) => {
    const d = new Date(r.data_giornata + 'T12:00:00');
    const k = MESI[d.getMonth()] + ' ' + d.getFullYear();
    const sortKey = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
    if (!_byMese[k]) {
      _byMese[k] = 0;
      _byMeseKeys[k] = sortKey;
    }
    _byMese[k] += parseFloat(r.costo || 0);
  });
  const _mesiArr = Object.keys(_byMese)
    .sort((a, b) => _byMeseKeys[a].localeCompare(_byMeseKeys[b]))
    .map((k) => [k, _byMese[k]]);
  if (_mesiArr.length > 0) {
    html += '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px;align-items:center">';
    _mesiArr.forEach(function (m, i) {
      const val = m[1];
      const lbl = m[0];
      let deltaHtml = '';
      if (i > 0) {
        const prev = _mesiArr[i - 1][1];
        if (prev > 0) {
          const pct = (((val - prev) / prev) * 100).toFixed(0);
          const isUp = val > prev;
          deltaHtml =
            ' <span style="font-size:var(--fs-sm,.8125rem);font-weight:700;color:' +
            (isUp ? 'var(--c-rosso,#c0392b)' : 'var(--c-verde,#27ae60)') +
            ';background:' +
            (isUp ? '#c0392b1a' : '#27ae601a') +
            ';padding:1px 5px;border-radius:2px">' +
            (isUp ? '+' : '') +
            pct +
            '%</span>';
        }
      }
      html +=
        '<div style="background:var(--paper2);border-radius:3px;padding:6px 12px;font-size:var(--fs-sm,.8125rem);color:var(--ink);white-space:nowrap"><strong>' +
        lbl +
        '</strong>: ' +
        fmtCHF(val) +
        ' CHF' +
        deltaHtml +
        '</div>';
      if (i < _mesiArr.length - 1)
        html += '<span style="color:var(--muted);font-size:var(--fs-sm,.8125rem)">&rarr;</span>';
    });
    html += '</div>';
  }
  // --- Mini CSS bar chart ---
  if (_mesiArr.length > 1) {
    const _maxMese = Math.max(..._mesiArr.map((m) => m[1]));
    html +=
      '<div style="margin-bottom:16px;padding:10px;background:var(--paper2);border-radius:3px"><div style="font-size:var(--fs-sm,.8125rem);letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin-bottom:8px">Trend mensile</div>';
    html += '<div style="display:flex;gap:4px;align-items:flex-end;height:120px">';
    _mesiArr.forEach(function (m) {
      const h = _maxMese > 0 ? Math.max(4, Math.round((m[1] / _maxMese) * 100)) : 4;
      html +=
        '<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:2px;justify-content:flex-end;height:100%">';
      html += '<div style="font-size:var(--fs-sm,.8125rem);color:var(--muted)">' + m[1].toFixed(0) + '</div>';
      html +=
        '<div style="width:100%;max-width:40px;background:#b8860b;border-radius:2px 2px 0 0;height:' + h + 'px"></div>';
      html +=
        '<div style="font-size:var(--fs-sm,.8125rem);color:var(--muted);white-space:nowrap">' +
        m[0].split(' ')[0] +
        '</div>';
      html += '</div>';
    });
    html += '</div></div>';
  }
  // --- Fine nuove sezioni KPI ---
  if (righe.length) {
    html +=
      '<div style="overflow-x:auto"><table class="collab-table"><thead><tr><th>Data</th><th>Giorno</th><th class="num">PX</th><th class="num">Costo CHF</th><th>Tipo</th><th>Gruppo</th><th>Note</th><th></th></tr></thead><tbody>';
    righe.forEach((r) => {
      const d = new Date(r.data_giornata + 'T12:00:00');
      const costoTip = r._costoOriginale
        ? ' title="' +
          fmtCHF(r._costoOriginale) +
          '/' +
          r._nCondiviso +
          ' (' +
          escP(r._gruppoOriginale) +
          ')" style="cursor:help"'
        : '';
      html +=
        '<tr><td style="font-weight:600">' +
        d.getDate() +
        ' ' +
        MESI[d.getMonth()] +
        '</td><td>' +
        GIORNI[d.getDay()] +
        '</td><td class="num">' +
        r.px +
        '</td><td class="num"><strong' +
        costoTip +
        '>' +
        fmtCHF(r.costo) +
        (r._costoOriginale
          ? ' <span style="font-size:var(--fs-sm,.8125rem);color:var(--accent2)">÷' + r._nCondiviso + '</span>'
          : '') +
        '</strong></td><td>' +
        (r.tipo_buono
          ? '<span class="mini-badge" style="background:' +
            buonoColore(r.tipo_buono) +
            '" title="' +
            escP(buonoNome(r.tipo_buono)) +
            '">' +
            r.tipo_buono +
            '</span>'
          : '-') +
        '</td><td style="color:var(--muted);font-size:var(--fs-md,.875rem)">' +
        escP(r._gruppoOriginale || r.gruppo || '') +
        '</td><td style="color:var(--muted);font-size:var(--fs-md,.875rem)">' +
        escP(r.note || '') +
        '</td><td style="white-space:nowrap"><button class="btn-act edit" onclick="modificaMaisonRiga(' +
        r.id +
        ",'" +
        ne +
        '\')" style="font-size:var(--fs-sm,.8125rem);padding:3px 8px">Modifica</button> <button class="btn-act" onclick="spostaMaisonToExtra(' +
        r.id +
        ",'" +
        ne +
        '\')" style="font-size:var(--fs-sm,.8125rem);padding:3px 8px;color:var(--c-arancio,#b85c0e);border-color:var(--c-arancio,#b85c0e)" title="Sposta in Spese Extra">&#8594; Extra</button> <button class="btn-act del" onclick="eliminaMaisonRigaDettaglio(' +
        r.id +
        ",'" +
        ne +
        '\')" style="font-size:var(--fs-sm,.8125rem);padding:3px 8px">Elimina</button></td></tr>';
    });
    const _detBuoniTot = _detB.map(([c, n]) => n + ' ' + c).join(' · ');
    html +=
      '<tr style="border-top:2px solid var(--ink);background:var(--paper2)"><td colspan="2"><strong>TOTALE RISTORANTE</strong></td><td class="num"><strong>' +
      totPx +
      ' PX</strong></td><td class="num"><strong>CHF ' +
      fmtCHF(tot) +
      '</strong></td><td style="font-size:var(--fs-sm,.8125rem);color:var(--muted)">' +
      (_detBuoniTot || '') +
      '</td><td colspan="2"></td></tr>';
    html += '</tbody></table></div>';
  } else {
    html +=
      '<p style="color:var(--muted);text-align:center;padding:12px;font-size:var(--fs-md,.875rem)">Nessun costo ristorante (tutte le voci sono in Spese Extra)</p>';
  }
  // Spese Extra per questo cliente (seRighe/totSE already computed above for KPI)
  if (seRighe.length) {
    html +=
      '<h4 style="font-family:Playfair Display,serif;margin:16px 0 8px;color:var(--ink)">Spese Extra (CHF ' +
      fmtCHF(totSE) +
      ')</h4>';
    html +=
      '<div style="overflow-x:auto"><table class="collab-table"><thead><tr><th>Data</th><th>Tipo</th><th>Luogo</th><th>Descrizione</th><th class="num">CHF</th><th></th></tr></thead><tbody>';
    seRighe.forEach((r) => {
      const d = new Date(r.data_spesa + 'T12:00:00');
      const tc = SE_TIPI_COLOR[r.tipo] || 'var(--muted)';
      html +=
        '<tr><td style="font-weight:600">' +
        d.getDate() +
        ' ' +
        MESI[d.getMonth()] +
        '</td><td><span class="mini-badge" style="background:' +
        tc +
        '">' +
        (SE_TIPI_LABEL[r.tipo] || r.tipo) +
        '</span></td><td style="font-size:var(--fs-md,.875rem)">' +
        escP(r.luogo || '') +
        '</td><td style="font-size:var(--fs-md,.875rem);color:var(--muted)">' +
        escP(r.descrizione || '') +
        '</td><td class="num"><strong>' +
        fmtCHF(r.importo) +
        '</strong></td><td style="white-space:nowrap"><button class="btn-act edit" onclick="modificaSpeseExtra(' +
        r.id +
        ')" style="font-size:var(--fs-sm,.8125rem);padding:3px 8px">Modifica</button> <button class="btn-act del" onclick="eliminaSpeseExtra(' +
        r.id +
        ").then(function(){apriDettaglioMaison('" +
        ne +
        '\')})" style="font-size:var(--fs-sm,.8125rem);padding:3px 8px">Elimina</button> <button class="btn-act" onclick="spostaExtraToMaison(' +
        r.id +
        ",'" +
        ne +
        '\')" style="font-size:var(--fs-sm,.8125rem);padding:3px 8px;color:var(--c-verde,#2c6e49);border-color:var(--c-verde,#2c6e49)" title="Sposta in Costi Maison">&#8594; Maison</button></td></tr>';
    });
    html +=
      '<tr style="border-top:2px solid var(--ink);background:var(--paper2)"><td colspan="4"><strong>TOTALE EXTRA</strong></td><td class="num"><strong>CHF ' +
      fmtCHF(totSE) +
      '</strong></td></tr></tbody></table></div>';
  }
  // Regali per questo cliente (regRighe/totReg already computed above for KPI)
  if (regRighe.length) {
    html +=
      '<h4 style="font-family:Playfair Display,serif;margin:16px 0 8px;color:var(--ink)">Regali' +
      (totReg ? ' (CHF ' + fmtCHF(totReg) + ')' : '') +
      '</h4>';
    html +=
      '<div style="overflow-x:auto"><table class="collab-table"><thead><tr><th>Data</th><th>Descrizione</th><th class="num">CHF</th><th>Operatore</th></tr></thead><tbody>';
    regRighe.forEach(function (r) {
      var d = new Date((r.data_regalo || r.created_at) + 'T12:00:00');
      html +=
        '<tr><td style="font-weight:600">' +
        d.toLocaleDateString('it-IT') +
        '</td><td>' +
        escP(r.descrizione || '') +
        '</td><td class="num">' +
        (r.importo ? fmtCHF(r.importo) : '-') +
        '</td><td style="color:var(--muted);font-size:var(--fs-sm,.8125rem)">' +
        escP(r.operatore || '') +
        '</td></tr>';
    });
    html += '</tbody></table></div>';
  }
  // Note private
  var noteRighe = getNoteClientiReparto().filter(function (r) {
    return r.nome.toLowerCase() === nome.toLowerCase();
  });
  if (noteRighe.length) {
    html += '<h4 style="font-family:Playfair Display,serif;margin:16px 0 8px;color:var(--ink)">Note Private</h4>';
    noteRighe.forEach(function (r) {
      var ne2 = _jsArg(r.nome);
      html +=
        '<div style="padding:10px;background:var(--paper2);border-radius:3px;margin-bottom:6px;border-left:3px solid var(--accent2);display:flex;justify-content:space-between;align-items:start"><div><p style="margin-bottom:4px">' +
        esc(r.nota) +
        '</p><small style="color:var(--muted)">' +
        escP(r.operatore || '') +
        ' · ' +
        new Date(r.created_at).toLocaleDateString('it-IT') +
        '</small></div><button class="btn-act del" onclick="eliminaNotaCliente(' +
        r.id +
        ",'" +
        ne2 +
        '\')" style="font-size:var(--fs-sm,.8125rem);flex-shrink:0">Elimina</button></div>';
    });
  }
  // Totale complessivo aggiornato
  var grandTotal =
    tot +
    (seRighe.length
      ? seRighe.reduce(function (s, r) {
          return s + parseFloat(r.importo || 0);
        }, 0)
      : 0) +
    totReg;
  if (grandTotal > tot) {
    html +=
      '<div style="margin-top:10px;padding:10px;background:var(--paper2);border-radius:3px;text-align:center;font-weight:700;font-size:var(--fs-lg,1.0625rem);color:var(--accent2)">TOTALE COMPLESSIVO: CHF ' +
      fmtCHF(grandTotal) +
      '</div>';
  }
  // Form aggiungi nota
  html +=
    '<div style="margin-top:16px;padding-top:12px;border-top:1px solid var(--line)"><h4 style="font-family:Playfair Display,serif;margin-bottom:8px;color:var(--ink)">Aggiungi nota privata</h4><textarea id="detail-nota-input" rows="2" style="width:100%;padding:8px;border:1px solid var(--line);border-radius:2px;font-family:Source Sans 3,sans-serif;font-size:var(--fs-md,.875rem);resize:vertical;background:var(--paper2);color:var(--ink)" placeholder="Scrivi una nota..."></textarea><button class="btn-salva" onclick="salvaNotaCliente(\'' +
    ne +
    '\')" style="margin-top:6px;font-size:var(--fs-sm,.8125rem);padding:8px 16px">Salva nota</button></div>';
  html +=
    '<div style="display:flex;gap:10px;justify-content:center;margin-top:14px"><button class="btn-export" onclick="esportaMaisonClienteCSV(\'' +
    _jsArg(nome) +
    '\')">CSV</button><button class="btn-export btn-export-pdf" onclick="apriPdfSchedaMaison(\'' +
    _jsArg(nome) +
    '\')">PDF</button><button class="btn-export" onclick="stampaSchedaCliente()">Stampa</button></div>';
  var _pb = document.getElementById('profilo-content');
  _pb.className = 'profilo-box';
  _pb.innerHTML = html;
  document.getElementById('profilo-modal').classList.remove('hidden');
  _initNascitaInput('detail-nascita');
  var dnEl = document.getElementById('detail-nascita');
  if (dnEl && budget && budget.data_nascita) {
    dnEl.value = new Date(budget.data_nascita + 'T12:00:00').toLocaleDateString('it-IT');
    dnEl.dataset.isoValue = budget.data_nascita;
  }
}
async function salvaDetailNascita(nome) {
  var val = _getNascitaValue('detail-nascita');
  if (!val) {
    toast('Inserisci una data valida');
    return;
  }
  var b = maisonBudgetCache.find(function (x) {
    return x.nome.toLowerCase() === nome.toLowerCase() && (x.reparto_dip || 'slots') === currentReparto;
  });
  if (b) {
    try {
      await secPatch('maison_budget', 'id=eq.' + b.id, {
        data_nascita: val,
        aggiornato_da: getOperatore(),
        aggiornato_at: new Date().toISOString(),
      });
      b.data_nascita = val;
      b.aggiornato_da = getOperatore();
      b.aggiornato_at = new Date().toISOString();
      renderMaisonBudgetUI();
      logAzione('Data nascita maison', nome + ' → ' + val);
      toast('Data nascita salvata per ' + nome);
    } catch (e) {
      toastNonRiuscito('Data di nascita NON salvata', e);
    }
  } else {
    try {
      var r = await secPost('maison_budget', {
        nome: nome,
        data_nascita: val,
        reparto_dip: currentReparto,
        aggiornato_da: getOperatore(),
        aggiornato_at: new Date().toISOString(),
      });
      maisonBudgetCache.push(r[0]);
      renderMaisonBudgetUI();
      toast('Data nascita salvata per ' + nome);
    } catch (e) {
      toastNonRiuscito('Data di nascita NON salvata', e);
    }
  }
}
async function salvaDetailCat(nome) {
  var cat = document.getElementById('detail-cat-select').value;
  var b = maisonBudgetCache.find(function (x) {
    return x.nome.toLowerCase() === nome.toLowerCase() && (x.reparto_dip || 'slots') === currentReparto;
  });
  if (b) {
    try {
      await secPatch('maison_budget', 'id=eq.' + b.id, {
        categoria: cat,
        aggiornato_da: getOperatore(),
        aggiornato_at: new Date().toISOString(),
      });
      b.categoria = cat;
      b.aggiornato_da = getOperatore();
      b.aggiornato_at = new Date().toISOString();
      renderMaisonBudgetUI();
      renderMaisonDashboard();
      logAzione('Categoria maison', nome + ' → ' + (cat || 'nessuna'));
      toast(nome + ' → ' + (maisonCatLabel(cat) || 'Nessuna categoria'));
    } catch (e) {
      toastNonRiuscito('Categoria NON salvata', e);
    }
  } else {
    try {
      var r = await secPost('maison_budget', {
        nome: nome,
        categoria: cat,
        reparto_dip: currentReparto,
        aggiornato_da: getOperatore(),
        aggiornato_at: new Date().toISOString(),
      });
      maisonBudgetCache.push(r[0]);
      renderMaisonBudgetUI();
      renderMaisonDashboard();
      logAzione('Categoria maison', nome + ' → ' + cat);
      toast(nome + ' → ' + (maisonCatLabel(cat) || 'Nessuna categoria'));
    } catch (e) {
      toastNonRiuscito('Categoria NON salvata', e);
    }
  }
}
function stampaSchedaCliente() {
  var content = document.getElementById('profilo-content').innerHTML;
  var win = window.open('', '_blank', 'width=800,height=600');
  win.document.write('<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Scheda Cliente</title><style>');
  win.document.write(
    'body{font-family:Source Sans 3,sans-serif;padding:30px;color:#1a1208;max-width:800px;margin:0 auto}',
  );
  win.document.write('h3,h4{font-family:Playfair Display,serif}');
  win.document.write('table{width:100%;border-collapse:collapse;font-size:var(--fs-md,.875rem);margin:10px 0}');
  win.document.write(
    'th{text-align:left;padding:6px 8px;font-size:var(--fs-sm,.8125rem);letter-spacing:.1em;text-transform:uppercase;color:#8a7d6b;border-bottom:2px solid #e8dfd0}',
  );
  win.document.write('td{padding:6px 8px;border-bottom:1px solid #e8dfd0}');
  win.document.write('.num{text-align:center;font-weight:600}');
  win.document.write(
    '.mini-badge{display:inline-block;font-size:var(--fs-sm,.8125rem);font-weight:700;padding:1px 5px;border-radius:2px;color:white;margin:1px}',
  );
  win.document.write(
    '.budget-bar{height:4px;border-radius:2px;background:#e8dfd0;margin-top:4px;overflow:hidden;min-width:60px}',
  );
  win.document.write('.budget-bar-fill{height:100%;border-radius:2px}');
  win.document.write('button,.btn-act,.btn-del-tipo,.btn-salva,.btn-export,.btn-modal-cancel{display:none!important}');
  win.document.write('textarea,input[type=text]{display:none!important}');
  win.document.write('@media print{body{padding:10px}}</style></head><body>');
  win.document.write(
    '<div style="text-align:center;margin-bottom:20px;font-size:var(--fs-sm,.8125rem);color:#8a7d6b">' +
      escP(identita().azienda) +
      ' · Scheda Cliente</div>',
  );
  win.document.write(content);
  win.document.write(
    '<div style="text-align:center;margin-top:20px;font-size:var(--fs-sm,.8125rem);color:#8a7d6b">Stampato il ' +
      new Date().toLocaleDateString('it-IT') +
      ' alle ' +
      new Date().toLocaleTimeString('it-IT', {
        hour: '2-digit',
        minute: '2-digit',
      }) +
      ' · Riservato</div>',
  );
  win.document.write('</body></html>');
  win.document.close();
  setTimeout(function () {
    win.print();
  }, 300);
}
function apriConfrontoClienti() {
  var _mr = getMaisonRepartoExpanded(),
    _br = getBudgetReparto(),
    _sr = getSpeseReparto(),
    _rr = getRegaliReparto();
  var nomi = [
    ...new Set(
      _mr.map(function (r) {
        return r.nome;
      }),
    ),
  ].sort();
  if (nomi.length < 2) {
    toast('Servono almeno 2 clienti');
    return;
  }
  var mc = document.getElementById('profilo-content');
  var html =
    '<div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:16px"><div><h3 style="font-family:Playfair Display,serif;color:var(--ink)">Confronto clienti</h3><p style="color:var(--muted);font-size:var(--fs-sm,.8125rem)">Seleziona 2 o 3 clienti da confrontare</p></div><button class="btn-modal-cancel" onclick="document.getElementById(\'profilo-modal\').classList.add(\'hidden\')" style="padding:6px 12px;font-size:var(--fs-sm,.8125rem)">Chiudi</button></div>';
  html += '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:16px">';
  html +=
    '<select id="conf-cl-1" style="padding:8px 12px;border:1.5px solid var(--line);border-radius:2px;font-size:var(--fs-md,.875rem);background:var(--paper2);color:var(--ink);min-width:180px"><option value="">-- Cliente 1 --</option>' +
    nomi
      .map(function (n) {
        return '<option value="' + escP(n) + '">' + escP(n) + '</option>';
      })
      .join('') +
    '</select>';
  html +=
    '<select id="conf-cl-2" style="padding:8px 12px;border:1.5px solid var(--line);border-radius:2px;font-size:var(--fs-md,.875rem);background:var(--paper2);color:var(--ink);min-width:180px"><option value="">-- Cliente 2 --</option>' +
    nomi
      .map(function (n) {
        return '<option value="' + escP(n) + '">' + escP(n) + '</option>';
      })
      .join('') +
    '</select>';
  html +=
    '<select id="conf-cl-3" style="padding:8px 12px;border:1.5px solid var(--line);border-radius:2px;font-size:var(--fs-md,.875rem);background:var(--paper2);color:var(--ink);min-width:180px"><option value="">-- Cliente 3 (opz.) --</option>' +
    nomi
      .map(function (n) {
        return '<option value="' + escP(n) + '">' + escP(n) + '</option>';
      })
      .join('') +
    '</select>';
  html +=
    '<button class="btn-salva" onclick="eseguiConfrontoMaison()" style="padding:8px 20px;font-size:var(--fs-sm,.8125rem)">Confronta</button></div>';
  html += '<div id="conf-risultato"></div>';
  mc.innerHTML = html;
  document.getElementById('profilo-modal').classList.remove('hidden');
}
function eseguiConfrontoMaison() {
  var n1 = (document.getElementById('conf-cl-1') || {}).value;
  var n2 = (document.getElementById('conf-cl-2') || {}).value;
  var n3 = (document.getElementById('conf-cl-3') || {}).value;
  if (!n1 || !n2) {
    toast('Seleziona almeno 2 clienti');
    return;
  }
  if (n1 === n2 || (n3 && (n3 === n1 || n3 === n2))) {
    toast('Seleziona clienti diversi');
    return;
  }
  var clienti = [n1, n2];
  if (n3) clienti.push(n3);
  var _mr = getMaisonRepartoExpanded(),
    _sr = getSpeseReparto(),
    _rr = getRegaliReparto(),
    _br = getBudgetReparto();
  var colors = ['#b8860b', '#2980b9', '#8e44ad'];
  var dati = clienti.map(function (nome, i) {
    var righe = _mr.filter(function (r) {
      return r.nome === nome;
    });
    var se = _sr.filter(function (r) {
      return r.beneficiario.toLowerCase() === nome.toLowerCase();
    });
    var reg = _rr.filter(function (r) {
      return r.nome.toLowerCase() === nome.toLowerCase();
    });
    var budget = _br.find(function (b) {
      return b.nome.toLowerCase() === nome.toLowerCase();
    });
    var totRist = righe.reduce(function (s, r) {
      return s + parseFloat(r.costo || 0);
    }, 0);
    var totExtra = se.reduce(function (s, r) {
      return s + parseFloat(r.importo || 0);
    }, 0);
    var totRegali = reg.reduce(function (s, r) {
      return s + parseFloat(r.importo || 0);
    }, 0);
    var visite = righe.length;
    var px = righe.reduce(function (s, r) {
      return s + (r.px || 0);
    }, 0);
    // buoni per tipo (configurazione dei buoni)
    var buoni = {};
    buoniColonne(righe).forEach(function (c) {
      var n = _contaBuoni(righe, c);
      if (n) buoni[c] = n;
    });
    var cat = budget ? budget.categoria || '' : '';
    var byMese = {};
    righe.forEach(function (r) {
      var d = new Date(r.data_giornata + 'T12:00:00');
      var k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
      byMese[k] = (byMese[k] || 0) + parseFloat(r.costo || 0);
    });
    return {
      nome: nome,
      color: colors[i],
      totRist: totRist,
      totExtra: totExtra,
      totRegali: totRegali,
      totale: totRist + totExtra + totRegali,
      visite: visite,
      px: px,
      buoni: buoni,
      cat: cat,
      media: visite ? totRist / visite : 0,
      byMese: byMese,
    };
  });
  var tuttiMesi = {};
  dati.forEach(function (d) {
    Object.keys(d.byMese).forEach(function (k) {
      tuttiMesi[k] = true;
    });
  });
  var mesiOrd = Object.keys(tuttiMesi).sort();
  var h = '<h4 style="font-family:Playfair Display,serif;color:var(--ink);margin-bottom:12px">Risultato confronto</h4>';
  h += '<div style="overflow-x:auto"><table class="collab-table"><thead><tr><th></th>';
  dati.forEach(function (d) {
    h +=
      '<th style="text-align:center;--cat:' +
      d.color +
      ';color:var(--cat);font-size:var(--fs-md,.875rem)">' +
      escP(d.nome) +
      '</th>';
  });
  h += '</tr></thead><tbody>';
  var righeConf = [
    {
      label: 'Categoria',
      fn: function (d) {
        var c = d.cat;
        return maisonCatLabel(c) || '-';
      },
    },
    {
      label: 'Totale ristorante',
      fn: function (d) {
        return fmtCHF(d.totRist) + ' CHF';
      },
    },
    {
      label: 'Totale extra',
      fn: function (d) {
        return fmtCHF(d.totExtra) + ' CHF';
      },
    },
    {
      label: 'Totale regali',
      fn: function (d) {
        return fmtCHF(d.totRegali) + ' CHF';
      },
    },
    {
      label: 'TOTALE COMPLESSIVO',
      fn: function (d) {
        return '<strong>' + fmtCHF(d.totale) + ' CHF</strong>';
      },
      bold: true,
    },
    {
      label: 'Visite',
      fn: function (d) {
        return d.visite;
      },
    },
    {
      label: 'Persone (PX)',
      fn: function (d) {
        return d.px;
      },
    },
    {
      label: 'Media/visita',
      fn: function (d) {
        return fmtCHF(d.media) + ' CHF';
      },
    },
  ].concat(
    // una riga per ogni tipo di buono usato da almeno uno dei clienti confrontati
    buoniCodici(true)
      .filter(function (c) {
        return dati.some(function (d) {
          return d.buoni[c];
        });
      })
      .map(function (c) {
        return {
          label: 'Buoni ' + c,
          fn: function (d) {
            return d.buoni[c] || '-';
          },
        };
      }),
  );
  righeConf.forEach(function (rc, ri) {
    h +=
      '<tr' +
      (rc.bold ? ' style="background:var(--paper2);font-weight:700"' : '') +
      '><td style="font-weight:600;font-size:var(--fs-sm,.8125rem);white-space:nowrap">' +
      rc.label +
      '</td>';
    var vals = dati.map(function (d) {
      return parseFloat(rc.fn(d)) || 0;
    });
    var maxVal = Math.max.apply(null, vals);
    dati.forEach(function (d, di) {
      var val = rc.fn(d);
      var numVal = parseFloat(val) || 0;
      var isMax = maxVal > 0 && numVal === maxVal && !rc.bold;
      h +=
        '<td class="num" style="' +
        (isMax ? '--cat:' + d.color + ';color:var(--cat);font-weight:700' : '') +
        '">' +
        val +
        '</td>';
    });
    h += '</tr>';
  });
  h += '</tbody></table></div>';
  if (mesiOrd.length > 1) {
    h += '<h4 style="font-family:Playfair Display,serif;color:var(--ink);margin:20px 0 12px">Trend mensile</h4>';
    var maxM = 0;
    dati.forEach(function (d) {
      mesiOrd.forEach(function (m) {
        if ((d.byMese[m] || 0) > maxM) maxM = d.byMese[m] || 0;
      });
    });
    h +=
      '<div style="display:flex;gap:4px;align-items:flex-end;height:140px;border-bottom:1px solid var(--line);margin-bottom:4px">';
    mesiOrd.forEach(function (m) {
      h += '<div style="flex:1;display:flex;gap:2px;align-items:flex-end;height:100%">';
      dati.forEach(function (d) {
        var v = d.byMese[m] || 0;
        var pct = maxM ? Math.round((v / maxM) * 120) : 0;
        h +=
          '<div style="flex:1;background:' +
          d.color +
          ';border-radius:2px 2px 0 0;height:' +
          Math.max(pct, 2) +
          'px;opacity:0.7" title="' +
          escP(d.nome) +
          ': ' +
          fmtCHF(v) +
          ' CHF"></div>';
      });
      h += '</div>';
    });
    h += '</div>';
    h += '<div style="display:flex;gap:4px">';
    mesiOrd.forEach(function (m) {
      var parts = m.split('-');
      h +=
        '<div style="flex:1;text-align:center;font-size:var(--fs-sm,.8125rem);color:var(--muted)">' +
        MESI[parseInt(parts[1]) - 1] +
        '</div>';
    });
    h += '</div>';
    h += '<div style="display:flex;gap:14px;justify-content:center;margin-top:8px">';
    dati.forEach(function (d) {
      h +=
        '<span style="font-size:var(--fs-sm,.8125rem);--cat:' +
        d.color +
        ';color:var(--cat);font-weight:600">&#9632; ' +
        escP(d.nome) +
        '</span>';
    });
    h += '</div>';
  }
  document.getElementById('conf-risultato').innerHTML = h;
}
function esportaMaisonClienteCSV(nome) {
  const righe = getMaisonRepartoExpanded()
    .filter((r) => r.nome === nome)
    .sort((a, b) => a.data_giornata.localeCompare(b.data_giornata));
  const seRighe = getSpeseReparto()
    .filter((r) => r.beneficiario.toLowerCase() === nome.toLowerCase())
    .sort((a, b) => (a.data_spesa || '').localeCompare(b.data_spesa || ''));
  const regRighe = getRegaliReparto().filter((r) => r.nome && r.nome.toLowerCase() === nome.toLowerCase());
  if (!righe.length && !seRighe.length && !regRighe.length) {
    toast('Nessun dato');
    return;
  }
  const _csvCatLabels = maisonCatMappa('label');
  const _csvBudget = maisonClienteDi(nome);
  const _csvCat = _csvBudget && _csvBudget.categoria ? _csvCatLabels[_csvBudget.categoria] : '';
  const rows = [
    [nome + (_csvCat ? ' · ' + _csvCat : '')],
    ['Data', 'Giorno', 'PX', 'Costo CHF', 'Tipo', 'Gruppo', 'Note'],
  ];
  righe.forEach((r) => {
    const d = new Date(r.data_giornata + 'T12:00:00');
    rows.push([
      d.toLocaleDateString('it-IT'),
      GIORNI[d.getDay()],
      r.px,
      r.costo,
      r.tipo_buono || '',
      r.gruppo || '',
      r.note || '',
    ]);
  });
  const tot = righe.reduce((s, r) => s + parseFloat(r.costo || 0), 0);
  const _totB = buoniColonne(righe)
    .map((c) => c + ':' + _contaBuoni(righe, c))
    .join(' ');
  rows.push(['TOTALE', '', righe.reduce((s, r) => s + (r.px || 0), 0), fmtCHF(tot), _totB, '', '']);
  // Spese Extra
  if (seRighe.length) {
    rows.push([]);
    rows.push(['SPESE EXTRA']);
    rows.push(['Data', 'Tipo', 'Luogo', 'Descrizione', 'Importo CHF']);
    seRighe.forEach((r) => {
      rows.push([
        new Date(r.data_spesa + 'T12:00:00').toLocaleDateString('it-IT'),
        SE_TIPI_LABEL[r.tipo] || r.tipo,
        r.luogo || '',
        r.descrizione || '',
        fmtCHF(r.importo),
      ]);
    });
    rows.push(['TOTALE EXTRA', '', '', '', fmtCHF(seRighe.reduce((s, r) => s + parseFloat(r.importo || 0), 0))]);
  }
  // Regali
  if (regRighe.length) {
    rows.push([]);
    rows.push(['REGALI']);
    rows.push(['Data', 'Descrizione', 'Importo CHF']);
    regRighe.forEach((r) => {
      rows.push([
        r.data_regalo ? new Date(r.data_regalo + 'T12:00:00').toLocaleDateString('it-IT') : '',
        r.descrizione || '',
        fmtCHF(r.importo || 0),
      ]);
    });
    rows.push(['TOTALE REGALI', '', fmtCHF(regRighe.reduce((s, r) => s + parseFloat(r.importo || 0), 0))]);
  }
  const blob = new Blob(
    ['\uFEFF' + rows.map((r) => r.map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(';')).join('\n')],
    { type: 'text/csv;charset=utf-8' },
  );
  Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(blob),
    download: 'maison_' + nome.replace(/\s+/g, '_') + '_' + _maisonFilePeriodo(righe) + '.csv',
  }).click();
  toast('CSV esportato!');
}
function apriPdfSchedaMaison(nome) {
  const mc = document.getElementById('pwd-modal-content');
  mc.innerHTML =
    '<h3>PDF Scheda Cliente</h3><p style="color:var(--muted);font-size:var(--fs-md,.875rem);margin-bottom:14px">Seleziona le sezioni da includere nel PDF di <strong>' +
    escP(nome) +
    '</strong>:</p><div style="display:flex;flex-direction:column;gap:8px;margin-bottom:16px">' +
    [
      '<label style="display:flex;align-items:center;gap:6px;cursor:pointer"><input type="checkbox" id="pdf-mc-kpi" checked> KPI (visite, persone, media, totale)</label>',
      '<label style="display:flex;align-items:center;gap:6px;cursor:pointer"><input type="checkbox" id="pdf-mc-visite" checked> Dettaglio visite</label>',
      '<label style="display:flex;align-items:center;gap:6px;cursor:pointer"><input type="checkbox" id="pdf-mc-trend" checked> Trend mensile</label>',
      '<label style="display:flex;align-items:center;gap:6px;cursor:pointer"><input type="checkbox" id="pdf-mc-extra"> Spese extra</label>',
      '<label style="display:flex;align-items:center;gap:6px;cursor:pointer"><input type="checkbox" id="pdf-mc-regali"> Regali</label>',
    ].join('') +
    '</div><div class="pwd-modal-btns"><button class="btn-modal-ok" onclick="esportaMaisonClientePDF(\'' +
    _jsArg(nome) +
    '\')">Genera PDF</button><button class="btn-modal-cancel" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">Annulla</button></div>';
  document.getElementById('pwd-modal').classList.remove('hidden');
}
async function esportaMaisonClientePDF(nome) {
  const sez = {
    kpi: document.getElementById('pdf-mc-kpi')?.checked !== false,
    visite: document.getElementById('pdf-mc-visite')?.checked !== false,
    trend: document.getElementById('pdf-mc-trend')?.checked,
    extra: document.getElementById('pdf-mc-extra')?.checked,
    regali: document.getElementById('pdf-mc-regali')?.checked,
  };
  document.getElementById('pwd-modal').classList.add('hidden');
  const righe = getMaisonRepartoExpanded()
    .filter((r) => r.nome === nome)
    .sort((a, b) => a.data_giornata.localeCompare(b.data_giornata));
  const _seRighePdf = getSpeseReparto().filter((r) => r.beneficiario.toLowerCase() === nome.toLowerCase());
  const _regRighePdf = getRegaliReparto().filter((r) => r.nome && r.nome.toLowerCase() === nome.toLowerCase());
  if (!righe.length && !_seRighePdf.length && !_regRighePdf.length) {
    toast('Nessun dato');
    return;
  }
  if (!window.jspdf) {
    toast('Caricamento PDF...');
    if (!(await caricaJsPDF())) {
      toastErrore('Non riesco a preparare il PDF: controlla la connessione internet e riprova');
      return;
    }
  }
  const tot = righe.reduce((s, r) => s + parseFloat(r.costo || 0), 0);
  const totPx = righe.reduce((s, r) => s + (r.px || 0), 0);
  // buoni per tipo (configurazione dei buoni)
  const _colsR = buoniColonne(righe);
  const _nR = _colsR.map((c) => _contaBuoni(righe, c));
  const _mesiMap = {};
  righe.forEach((r) => {
    const d = new Date(r.data_giornata + 'T12:00:00');
    const label = MESI_FULL[d.getMonth()] + ' ' + d.getFullYear();
    const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
    _mesiMap[key] = label;
  });
  const mesi = Object.keys(_mesiMap)
    .sort()
    .map((k) => _mesiMap[k])
    .join(', ');
  const budget = getBudgetReparto().find((b) => b.nome.toLowerCase() === nome.toLowerCase());
  try {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF('portrait', 'mm', 'a4');
    const pw = doc.internal.pageSize.getWidth();
    let y = 14;
    identitaLogoPdf(doc, pw / 2, y, 40, 22.5, true);
    y += 28;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    const _clCatLabels = maisonCatMappa('label');
    const _clCatColors = maisonCatMappa('rgb');
    const _clBudget = budget;
    const _clCat = _clBudget && _clBudget.categoria ? _clCatLabels[_clBudget.categoria] : '';
    doc.text('Scheda Cliente · ' + nome, pw / 2, y, { align: 'center' });
    y += 7;
    if (_clCat) {
      doc.setFontSize(11);
      const _cc = _clCatColors[_clBudget.categoria] || [100, 100, 100];
      doc.setTextColor(_cc[0], _cc[1], _cc[2]);
      doc.text(_clCat, pw / 2, y, { align: 'center' });
      y += 6;
      doc.setTextColor(0);
    }
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100);
    doc.text(mesi + ' · ' + identita().azienda, pw / 2, y, { align: 'center' });
    y += 8;
    doc.setTextColor(0);
    // KPI
    if (sez.kpi) {
      const media = righe.length ? fmtCHF(tot / righe.length) : '0';
      doc.autoTable({
        theme: 'grid',
        startY: y,
        margin: { left: 16, right: 16 },
        head: [['Visite', 'Persone'].concat(_colsR, ['Totale CHF', 'Media/visita'])],
        body: [
          [righe.length, totPx].concat(
            _nR.map((n) => n || '-'),
            ['CHF ' + fmtCHF(tot), media],
          ),
        ],
        headStyles: { fillColor: [184, 134, 11] },
        styles: {
          lineColor: [220, 215, 205],
          lineWidth: 0.15,
          fontSize: 9,
          cellPadding: 4,
          halign: 'center',
        },
        columnStyles: { [2 + _colsR.length]: { fontStyle: 'bold' } },
      });
      y = doc.lastAutoTable.finalY + 8;
    }
    // Trend mensile
    if (sez.trend) {
      const byMese = {};
      righe.forEach((r) => {
        const d = new Date(r.data_giornata + 'T12:00:00');
        const k = MESI[d.getMonth()] + ' ' + d.getFullYear();
        byMese[k] = (byMese[k] || 0) + parseFloat(r.costo || 0);
      });
      const mesiArr = Object.entries(byMese);
      if (mesiArr.length > 1) {
        doc.autoTable({
          theme: 'grid',
          startY: y,
          margin: { left: 16, right: 16 },
          head: [['Mese', 'Totale CHF', 'Variazione']],
          body: mesiArr.map(([m, v], i) => {
            const delta = i > 0 ? (((v - mesiArr[i - 1][1]) / mesiArr[i - 1][1]) * 100).toFixed(1) + '%' : '-';
            return [m, fmtCHF(v), delta];
          }),
          headStyles: { fillColor: [26, 74, 122] },
          styles: {
            lineColor: [220, 215, 205],
            lineWidth: 0.15,
            fontSize: 9,
            cellPadding: 3,
          },
          alternateRowStyles: { fillColor: [250, 247, 242] },
        });
        y = doc.lastAutoTable.finalY + 8;
      }
    }
    // Dettaglio visite
    if (sez.visite) {
      doc.autoTable({
        theme: 'grid',
        startY: y,
        margin: { left: 16, right: 16 },
        head: [['Data', 'Giorno', 'PX', 'Costo CHF', 'Tipo', 'Gruppo', 'Note']],
        body: righe.map((r) => {
          const d = new Date(r.data_giornata + 'T12:00:00');
          return [
            d.getDate() + ' ' + MESI[d.getMonth()],
            GIORNI[d.getDay()],
            r.px,
            fmtCHF(r.costo),
            r.tipo_buono || '',
            r.gruppo || '',
            r.note || '',
          ];
        }),
        showFoot: 'lastPage',
        foot: [['TOTALE', '', totPx, 'CHF ' + fmtCHF(tot), '', '', '']],
        headStyles: { fillColor: [26, 18, 8] },
        footStyles: {
          fillColor: [245, 243, 238],
          textColor: [0, 0, 0],
          fontStyle: 'bold',
        },
        styles: {
          lineColor: [220, 215, 205],
          lineWidth: 0.15,
          fontSize: 8,
          cellPadding: 3,
        },
        columnStyles: { 2: { halign: 'center' }, 3: { halign: 'right' } },
        alternateRowStyles: { fillColor: [250, 247, 242] },
      });
      y = doc.lastAutoTable.finalY + 8;
    }
    // Spese extra
    if (sez.extra) {
      const seR = getSpeseReparto().filter((r) => r.beneficiario.toLowerCase() === nome.toLowerCase());
      if (seR.length) {
        const totSE = seR.reduce((s, r) => s + parseFloat(r.importo || 0), 0);
        doc.autoTable({
          theme: 'grid',
          startY: y,
          margin: { left: 16, right: 16 },
          head: [['Data', 'Tipo', 'Luogo', 'Descrizione', 'CHF']],
          body: seR.map((r) => {
            const d = new Date(r.data_spesa + 'T12:00:00');
            return [
              d.toLocaleDateString('it-IT'),
              SE_TIPI_LABEL[r.tipo] || r.tipo,
              r.luogo || '',
              r.descrizione || '',
              fmtCHF(r.importo),
            ];
          }),
          showFoot: 'lastPage',
          foot: [['TOTALE EXTRA', '', '', '', 'CHF ' + fmtCHF(totSE)]],
          headStyles: { fillColor: [142, 68, 173] },
          footStyles: {
            fillColor: [245, 243, 238],
            textColor: [0, 0, 0],
            fontStyle: 'bold',
          },
          styles: {
            lineColor: [220, 215, 205],
            lineWidth: 0.15,
            fontSize: 8,
            cellPadding: 3,
          },
          alternateRowStyles: { fillColor: [250, 247, 242] },
        });
        y = doc.lastAutoTable.finalY + 8;
      }
    }
    // Regali
    if (sez.regali) {
      const regR = getRegaliReparto().filter((r) => r.nome.toLowerCase() === nome.toLowerCase());
      if (regR.length) {
        doc.autoTable({
          theme: 'grid',
          startY: y,
          margin: { left: 16, right: 16 },
          head: [['Data', 'Descrizione', 'CHF', 'Operatore']],
          body: regR.map((r) => [
            new Date((r.data_regalo || r.created_at) + 'T12:00:00').toLocaleDateString('it-IT'),
            r.descrizione || '',
            r.importo ? fmtCHF(r.importo) : '-',
            r.operatore || '',
          ]),
          headStyles: { fillColor: [184, 134, 11] },
          styles: {
            lineColor: [220, 215, 205],
            lineWidth: 0.15,
            fontSize: 8,
            cellPadding: 3,
          },
          alternateRowStyles: { fillColor: [250, 247, 242] },
        });
        y = doc.lastAutoTable.finalY + 8;
      }
    }
    const tp = doc.internal.getNumberOfPages();
    for (let i = 1; i <= tp; i++) {
      doc.setPage(i);
      doc.setFontSize(7);
      doc.setTextColor(150);
      doc.text(
        identita().azienda + ' · ' + nome + ' · Pag. ' + i + '/' + tp,
        16,
        doc.internal.pageSize.getHeight() - 8,
      );
    }
    mostraPdfPreview(
      doc,
      'scheda_' + nome.replace(/\s+/g, '_') + '_' + _maisonFilePeriodo(righe) + '.pdf',
      'Scheda · ' + nome,
    );
  } catch (e) {
    console.error(e);
    toastNonRiuscito('PDF non creato', e);
  }
}

// Controlla se un nome esiste solo come parte di nomi condivisi (es. "Bertaggia" da "Bertaggia/Pegoraro")
function _isSoloCondiviso(nome) {
  return (
    !getMaisonReparto().some((r) => r.nome === nome) &&
    getMaisonReparto().some(
      (r) => r.nome.includes('/') && r.nome.split(/\s*\/\s*/).some((n) => capitalizzaNome(n.trim()) === nome),
    )
  );
}
function _getNomiCondivisiOriginali(nome) {
  return [
    ...new Set(
      getMaisonReparto()
        .filter((r) => r.nome.includes('/') && r.nome.split(/\s*\/\s*/).some((n) => capitalizzaNome(n.trim()) === nome))
        .map((r) => r.nome),
    ),
  ];
}
// Elimina singolo cliente (tutte le righe)
async function eliminaMaisonCliente(nome) {
  // eliminazioni in blocco: solo amministratore, come per le Spese extra
  // (prima i pulsanti erano aperti a ogni operatore)
  if (!isAdmin()) {
    toast('Solo un amministratore può eliminare tutte le righe di un cliente');
    return;
  }
  if (_isSoloCondiviso(nome)) {
    _eliminaCondivisoModal(nome);
    return;
  }
  const count = getMaisonReparto().filter((r) => r.nome === nome).length;
  if (!count) {
    toast('Nessun record trovato per ' + nome);
    return;
  }
  if (
    !(await chiediConferma(
      (count === 1 ? 'Eliminare la registrazione di "' : 'Eliminare tutte le ' + count + ' registrazioni di "') +
        nome +
        '" (' +
        currentReparto +
        ')?',
    ))
  )
    return;
  try {
    await _invRiapriPareggi('nome=eq.' + encodeURIComponent(nome) + '&reparto_dip=eq.' + currentReparto);
    await _secDelReparto('costi_maison', 'nome=eq.' + encodeURIComponent(nome));
    maisonCache = maisonCache.filter((r) => !(r.nome === nome && (r.reparto_dip || 'slots') === currentReparto));
    sincronizzaPareggioBuoni();
    logAzione('Maison: eliminato cliente', nome + ' (' + count + ' righe, ' + currentReparto + ')');
    renderMaisonDashboard();
    renderMaisonBudgetAlerts();
    toast(nome + ' eliminato (' + count + (count === 1 ? ' riga' : ' righe') + ')');
  } catch (e) {
    toastNonRiuscito('Cliente NON tolto', e);
  }
}
function _eliminaCondivisoModal(nome) {
  const orig = _getNomiCondivisiOriginali(nome);
  const altri = orig.map((o) =>
    o
      .split(/\s*\/\s*/)
      .filter((n) => capitalizzaNome(n.trim()) !== nome)
      .map((n) => capitalizzaNome(n.trim()))
      .join(', '),
  );
  const count = getMaisonReparto().filter((r) => orig.includes(r.nome)).length;
  const ne = _jsArg(nome);
  const b = document.getElementById('pwd-modal-content');
  b.innerHTML =
    '<h3>Eliminare ' +
    escP(nome) +
    '?</h3><p style="margin-bottom:12px">' +
    escP(nome) +
    ' ha <strong>' +
    count +
    ' registrazioni condivise</strong> con: <strong>' +
    escP(altri.join(', ')) +
    '</strong></p><p style="font-size:var(--fs-md,.875rem);color:var(--muted);margin-bottom:16px">Il costo era diviso tra i due. Cosa vuoi fare?</p><div class="pwd-modal-btns" style="flex-wrap:wrap;gap:8px"><button class="btn-modal-cancel" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">Annulla</button><button class="btn-modal-ok" style="background:var(--accent)" onclick="_eseguiEliminaCondiviso(\'' +
    ne +
    '\',true)">Elimina entrambi (' +
    count +
    ' righe)</button><button class="btn-modal-ok" onclick="_eseguiEliminaCondiviso(\'' +
    ne +
    '\',false)">Solo ' +
    escP(nome) +
    ' (mantieni ' +
    escP(altri[0]) +
    ')</button></div>';
  document.getElementById('pwd-modal').classList.remove('hidden');
}
async function _eseguiEliminaCondiviso(nome, entrambi) {
  document.getElementById('pwd-modal').classList.add('hidden');
  const orig = _getNomiCondivisiOriginali(nome);
  const ids = getMaisonReparto()
    .filter((r) => orig.includes(r.nome))
    .map((r) => r.id);
  try {
    if (entrambi) {
      if (ids.length) await _invRiapriPareggi('id=in.(' + ids.join(',') + ')');
      for (const id of ids) {
        await secDel('costi_maison', 'id=eq.' + id);
      }
      maisonCache = maisonCache.filter((r) => !ids.includes(r.id));
      logAzione('Maison: eliminato condiviso', orig.join(', ') + ' (' + ids.length + ' righe)');
      toast(orig.join(', ') + ' eliminati (' + ids.length + (ids.length === 1 ? ' riga' : ' righe') + ')');
    } else {
      for (const id of ids) {
        const rec = maisonCache.find((r) => r.id === id);
        if (!rec) continue;
        const nuovoNome = rec.nome
          .split(/\s*\/\s*/)
          .filter((n) => capitalizzaNome(n.trim()) !== nome)
          .map((n) => capitalizzaNome(n.trim()))
          .join(' / ');
        await secPatch('costi_maison', 'id=eq.' + id, { nome: nuovoNome });
        rec.nome = nuovoNome;
      }
      logAzione('Maison: rimosso da condiviso', nome + ' rimosso da ' + orig.join(', '));
      toast(
        nome +
          ' rimosso, costo intero assegnato a ' +
          orig[0]
            .split(/\s*\/\s*/)
            .filter((n) => capitalizzaNome(n.trim()) !== nome)
            .join(', '),
      );
    }
    sincronizzaPareggioBuoni();
    renderMaisonDashboard();
    renderMaisonBudgetAlerts();
  } catch (e) {
    toastNonRiuscito('Cliente NON tolto del tutto', e);
  }
}
// Rinomina cliente (tutte le occorrenze)
function rinominaMaisonCliente(nome) {
  const b = document.getElementById('pwd-modal-content');
  if (_isSoloCondiviso(nome)) {
    const orig = _getNomiCondivisiOriginali(nome);
    const ne = _jsArg(nome);
    b.innerHTML =
      '<h3>Rinomina cliente Maison</h3><p style="margin-bottom:8px;font-size:var(--fs-md,.875rem);color:var(--accent2)">' +
      escP(nome) +
      ' è registrato insieme a: <strong>' +
      escP(orig.join(', ')) +
      '</strong></p><div class="pwd-field"><label>Nuovo nome per ' +
      escP(nome) +
      '</label><input type="text" id="rin-maison-nuovo" value="' +
      escP(nome) +
      '"></div><div class="pwd-modal-btns"><button class="btn-modal-cancel" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">Annulla</button><button class="btn-modal-ok" onclick="_eseguiRinominaCondiviso(\'' +
      ne +
      '\')">Salva</button></div>';
    document.getElementById('pwd-modal').classList.remove('hidden');
    setTimeout(() => {
      const i = document.getElementById('rin-maison-nuovo');
      i.focus();
      i.select();
    }, 100);
    return;
  }
  b.innerHTML =
    '<h3>Rinomina cliente Maison</h3><div class="pwd-field"><label>Nome attuale</label><input type="text" value="' +
    escP(nome) +
    '" readonly style="background:var(--paper2);color:var(--muted)"></div><div class="pwd-field"><label>Nuovo nome</label><input type="text" id="rin-maison-nuovo" value="' +
    escP(nome) +
    '"></div><div class="pwd-modal-btns"><button class="btn-modal-cancel" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">Annulla</button><button class="btn-modal-ok" onclick="eseguiRinominaMaison(\'' +
    _jsArg(nome) +
    '\')">Salva</button></div>';
  document.getElementById('pwd-modal').classList.remove('hidden');
  setTimeout(() => {
    const i = document.getElementById('rin-maison-nuovo');
    i.focus();
    i.select();
  }, 100);
}
// RINOMINA E UNIONE DI UN CLIENTE IN TUTTA LA MAISON (22/12/2026): costi, spese extra, note,
// regali, movimenti dell inventario (i pre-assegnati si pareggiano per nome) e scheda, nel settore
// aperto. Le fa insieme il database (maison_rinomina_cliente): o tutto o niente, e Annulla rimette
// riga per riga. Prima spese extra e pre-assegnati restavano al nome vecchio.
const _MAISON_TABELLE_NOME = [
  ['costi_maison', 'nome', () => maisonCache],
  ['spese_extra', 'beneficiario', () => speseExtraCache],
  ['note_clienti', 'nome', () => noteClientiCache],
  ['regali_maison', 'nome', () => regaliCache],
  ['inventario', 'cliente', () => inventarioCache],
];
// nome sostituito, anche dentro una riga condivisa «A / B» (come _maison_nome_sostituisci nel
// database); null se il cliente non c e
function _maisonNomeSostituisci(nome, vecchio, nuovo) {
  const k = _maisonNomeChiave(vecchio);
  if (!k) return null;
  let dopo = null;
  if (_maisonNomeChiave(nome) === k) dopo = nuovo;
  else if (String(nome || '').includes('/')) {
    const parti = String(nome).split('/');
    if (parti.some((x) => _maisonNomeChiave(x) === k))
      dopo = parti.map((x) => (_maisonNomeChiave(x) === k ? nuovo : x.trim())).join(' / ');
  }
  return dopo === nome ? null : dopo;
}
// Ritorna quante righe ha cambiato; lancia se non riesce (il database non ha cambiato niente)
async function _maisonRinominaOvunque(vecchio, nuovo, unisci) {
  const par = { p_reparto: currentReparto, p_vecchio: vecchio, p_nuovo: nuovo, p_unisci: !!unisci };
  let r;
  try {
    r = await _conSessione(
      (t) => _rpcSicura('maison_rinomina_cliente', Object.assign({ p_token: t }, par)),
      getOpToken(),
      true,
    );
  } catch (e) {
    // server non ancora aggiornato: tabella per tabella
    if (!(e.status === 404 || /PGRST202|Could not find the function/i.test(e.message || ''))) throw e;
    return _maisonRinominaSenzaServer(vecchio, nuovo);
  }
  const m = (r && r.modifiche) || {};
  (m.righe || []).forEach((x) => {
    const t = _MAISON_TABELLE_NOME.find((y) => y[0] === x.t);
    const c = t && (t[2]() || []).find((y) => y.id === x.id);
    if (c) c[t[1]] = x.d;
  });
  if (_annullaPronto() && window.Annulla.dopoRpc)
    window.Annulla.dopoRpc({
      tipo: 'rpc',
      table: 'costi_maison',
      annulla: { fn: 'maison_rinomina_annulla', params: { p_reparto: par.p_reparto, p_modifiche: m } },
      ripristina: { fn: 'maison_rinomina_cliente', params: par },
    });
  try {
    maisonBudgetCache = ((await secGet('maison_budget?order=nome.asc')) || []).filter((b) => !b.eliminato);
  } catch (e) {
    if (m.scheda) maisonBudgetCache.forEach((b) => b.id === m.scheda.id && (b.nome = m.scheda.d));
    if (m.unione) maisonBudgetCache = maisonBudgetCache.filter((b) => b.id !== m.unione.togli);
  }
  return (m.righe || []).length;
}
// Come sopra, una riga alla volta (server senza la funzione). Un errore ferma tutto e arriva a chi
// chiama: la scheda si tocca solo dopo le righe, cosi riprovando si riparte da dove si era fermata.
async function _maisonRinominaSenzaServer(vecchio, nuovo) {
  let n = 0;
  for (const [tab, col, lista] of _MAISON_TABELLE_NOME) {
    // con il nome identico in un colpo (anche righe messe da un altro PC), poi le altre
    await _secPatchReparto(tab, col + '=eq.' + encodeURIComponent(vecchio), { [col]: nuovo });
    for (const r of lista() || []) {
      if ((r.reparto_dip || 'slots') !== currentReparto) continue;
      const dopo = _maisonNomeSostituisci(r[col], vecchio, nuovo);
      if (!dopo) continue;
      if (r[col] !== vecchio) await secPatch(tab, 'id=eq.' + r.id, { [col]: dopo });
      r[col] = dopo;
      n++;
    }
  }
  const b = getBudgetReparto().find((x) => _maisonNomeChiave(x.nome) === _maisonNomeChiave(vecchio));
  // (se il nome nuovo ha gia la sua scheda e un unione: ci pensa chi chiama)
  if (b && b.nome !== nuovo && !getBudgetReparto().some((x) => x !== b && x.nome === nuovo)) {
    await secPatch('maison_budget', 'id=eq.' + b.id, { nome: nuovo });
    b.nome = nuovo;
  }
  return n;
}
async function eseguiRinominaMaison(vecchio) {
  const nuovo = capitalizzaNome(document.getElementById('rin-maison-nuovo').value.trim());
  if (!nuovo) {
    toast('Inserisci un nome');
    return;
  }
  if (nuovo === vecchio) {
    document.getElementById('pwd-modal').classList.add('hidden');
    return;
  }
  // il nome nuovo e gia di un altro cliente con la scheda (controllo 17/12/2026): rinominando le
  // righe passavano a lui e poi la scheda non si poteva rinominare. Si uniscono con Unisci Duplicati
  // (solo le schede di questo settore: un omonimo di un altro settore non c entra)
  const scheda = (n) => getBudgetReparto().find((b) => _maisonNomeChiave(b.nome) === _maisonNomeChiave(n));
  const altra = scheda(nuovo);
  const propria = scheda(vecchio);
  if (altra && propria && altra.id !== propria.id) {
    await mostraAvviso(
      'Esiste già la scheda cliente «' +
        altra.nome +
        '». Per mettere insieme i due clienti usa «Unisci Duplicati» nella pagina Maison.',
      { titolo: 'Rinomina cliente' },
    );
    return;
  }
  try {
    await _maisonRinominaOvunque(vecchio, nuovo);
    logAzione('Maison: rinominato', vecchio + ' → ' + nuovo);
    document.getElementById('pwd-modal').classList.add('hidden');
    renderMaisonDashboard();
    renderMaisonBudgetUI();
    renderMaisonBudgetAlerts();
    renderSpeseExtra();
    sincronizzaPareggioBuoni();
    toast(vecchio + ' → ' + nuovo);
  } catch (e) {
    toastNonRiuscito('Cliente NON rinominato', e);
  }
}
async function _eseguiRinominaCondiviso(vecchio) {
  const nuovo = capitalizzaNome(document.getElementById('rin-maison-nuovo').value.trim());
  if (!nuovo) {
    toast('Inserisci un nome');
    return;
  }
  if (nuovo === vecchio) {
    document.getElementById('pwd-modal').classList.add('hidden');
    return;
  }
  try {
    await _maisonRinominaOvunque(vecchio, nuovo);
    logAzione('Maison: rinominato condiviso', vecchio + ' → ' + nuovo);
    document.getElementById('pwd-modal').classList.add('hidden');
    renderMaisonDashboard();
    renderMaisonBudgetUI();
    renderMaisonBudgetAlerts();
    renderSpeseExtra();
    sincronizzaPareggioBuoni();
    toast(vecchio + ' → ' + nuovo);
  } catch (e) {
    toastNonRiuscito('Cliente NON rinominato', e);
  }
}
// Modifica singola riga maison (PX, tipo, costo, note)
function modificaMaisonRiga(id, nome) {
  const r = maisonCache.find((x) => x.id === id);
  if (!r) return;
  const ne = _jsArg(nome);
  const mc = document.getElementById('pwd-modal-content');
  mc.innerHTML =
    '<h3>Modifica riga</h3><p style="color:var(--muted);font-size:var(--fs-md,.875rem);margin-bottom:12px">' +
    escP(r.nome) +
    ' · ' +
    new Date(r.data_giornata + 'T12:00:00').toLocaleDateString('it-IT') +
    '</p><div style="display:flex;gap:10px;flex-wrap:wrap"><div class="pwd-field" style="flex:1;min-width:80px"><label>PX</label><input type="number" id="edit-mr-px" value="' +
    (r.px || 1) +
    '" min="1"></div><div class="pwd-field" style="flex:1;min-width:100px"><label>Costo CHF</label><input type="number" id="edit-mr-costo" value="' +
    parseFloat(r.costo).toFixed(2) +
    '" step="0.01"></div><div class="pwd-field" style="flex:1;min-width:100px"><label>Tipo</label><select id="edit-mr-tipo" style="width:100%;padding:8px"><option value=""' +
    (!r.tipo_buono ? ' selected' : '') +
    '>Normale</option>' +
    buoniOpzioniHtml(r.tipo_buono || '', 'nome') +
    '</select></div></div><div class="pwd-field"><label>Note</label><input type="text" id="edit-mr-note" value="' +
    escP(r.note || '') +
    '"></div><div class="pwd-modal-btns"><button class="btn-modal-cancel" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">Annulla</button><button class="btn-modal-ok" onclick="salvaModificaMaisonRiga(' +
    id +
    ",'" +
    ne +
    '\')">Salva</button></div>';
  document.getElementById('pwd-modal').classList.remove('hidden');
}
async function salvaModificaMaisonRiga(id, nome) {
  const px = parseInt(document.getElementById('edit-mr-px').value) || 1;
  const costo = parseFloat(document.getElementById('edit-mr-costo').value) || 0;
  const tipo = document.getElementById('edit-mr-tipo').value || null;
  const note = document.getElementById('edit-mr-note').value.trim();
  // costo negativo o persone sotto 1: nessun caso valido (non esistono storni)
  if (costo < 0 || px < 1) {
    toastErrore(costo < 0 ? 'Costo non valido: non può essere negativo.' : 'Persone non valide: almeno 1.');
    return;
  }
  const _prima = maisonCache.find((x) => x.id === id);
  if (
    _prima &&
    tipo &&
    !(await maisonConfermaMassimiBuoni([
      {
        nome: _prima.nome,
        tipo: tipo,
        qty: _contaBuoniFromNote({ note: note, tipo_buono: tipo }),
        data: _prima.data_giornata,
        prima: _prima.tipo_buono
          ? { tipo: _prima.tipo_buono, qty: _contaBuoniFromNote(_prima), data: _prima.data_giornata }
          : null,
      },
    ]))
  )
    return;
  try {
    await secPatch('costi_maison', 'id=eq.' + id, {
      px,
      costo,
      tipo_buono: tipo,
      note,
    });
    const r = maisonCache.find((x) => x.id === id);
    if (r) {
      r.px = px;
      r.costo = costo;
      r.tipo_buono = tipo;
      r.note = note;
    }
    logAzione('Modifica riga maison', nome + ' PX:' + px + ' CHF:' + costo + (tipo ? ' ' + tipo : ''));
    document.getElementById('pwd-modal').classList.add('hidden');
    apriDettaglioMaison(nome);
    renderMaisonDashboard();
    toast('Riga modificata');
  } catch (e) {
    toastNonRiuscito('Riga NON modificata', e);
  }
}
// Sposta da costi_maison a spese_extra
async function eliminaMaisonRigaDettaglio(id, nome) {
  const r = maisonCache.find((x) => x.id === id);
  if (!r) return;
  if (
    !(await _confermaEliminaRigaMaison(
      id,
      'Eliminare la spesa di ' +
        r.nome +
        ' del ' +
        new Date(r.data_giornata + 'T12:00:00').toLocaleDateString('it-IT') +
        ' (' +
        parseFloat(r.costo).toFixed(2) +
        ' CHF)?',
    ))
  )
    return;
  try {
    await _invRiapriPareggi('id=eq.' + id);
    await secDel('costi_maison', 'id=eq.' + id);
    maisonCache = maisonCache.filter((x) => x.id !== id);
    sincronizzaPareggioBuoni();
    logAzione('Eliminata spesa Maison', r.nome + ' ' + parseFloat(r.costo).toFixed(2) + ' CHF del ' + r.data_giornata);
    toast('Spesa eliminata');
    apriDettaglioMaison(nome);
    renderMaisonDashboard();
  } catch (e) {
    toastNonRiuscito('Riga NON eliminata', e);
  }
}
async function spostaMaisonToExtra(id, nome) {
  const r = maisonCache.find((x) => x.id === id);
  if (!r) return;
  if (
    !(await chiediConferma(
      'Spostare ' + r.nome + ' (' + parseFloat(r.costo).toFixed(2) + ' CHF, ' + r.data_giornata + ') in Spese Extra?',
    ))
  )
    return;
  try {
    await secPost('spese_extra', {
      beneficiario: r.nome,
      tipo: 'cena_esterna',
      importo: r.costo,
      data_spesa: r.data_giornata,
      // la nota va nella descrizione, non nel luogo (controllo 17/12/2026): la cancellazione
      // automatica toglie la descrizione (resta «(N px)») ma non il luogo, e la nota puo
      // contenere nomi
      luogo: '',
      descrizione:
        (parseInt(r.px) > 0 ? '(' + parseInt(r.px) + ' px) ' : '') +
        (r.note ? r.note + ' · ' : '') +
        'Spostato da Costi Maison',
      operatore: getOperatore(),
      reparto_dip: currentReparto,
    });
    await _invRiapriPareggi('id=eq.' + id);
    await secDel('costi_maison', 'id=eq.' + id);
    maisonCache = maisonCache.filter((x) => x.id !== id);
    sincronizzaPareggioBuoni();
    _speseImpostaCache(await secGet('spese_extra?order=data_spesa.desc'));
    logAzione('Maison → Extra', r.nome + ' ' + parseFloat(r.costo).toFixed(2) + ' CHF');
    toast('Spostato in Spese Extra');
    apriDettaglioMaison(nome);
    renderMaisonDashboard();
  } catch (e) {
    toastNonRiuscito('Riga NON spostata', e);
  }
}
// Sposta da spese_extra a costi_maison
async function spostaExtraToMaison(id, nome) {
  const r = speseExtraCache.find((x) => x.id === id);
  if (!r) return;
  if (
    !(await chiediConferma(
      'Spostare ' +
        r.beneficiario +
        ' (' +
        parseFloat(r.importo).toFixed(2) +
        ' CHF, ' +
        r.data_spesa +
        ') in Costi Maison?',
    ))
  )
    return;
  try {
    await secPost('costi_maison', {
      nome: r.beneficiario,
      costo: r.importo,
      data_giornata: r.data_spesa,
      px: parseInt((String(r.descrizione || '').match(/\((\d+) px\)/) || [])[1]) || 1,
      tipo_buono: '',
      note:
        r.luogo ||
        String(r.descrizione || '')
          .replace(/\(\d+ px\)\s*/, '')
          .replace(/\s*·?\s*Spostato da Costi Maison/, '')
          .trim(),
      gruppo: '',
      operatore: getOperatore(),
      reparto_dip: currentReparto,
    });
    await secDel('spese_extra', 'id=eq.' + id);
    speseExtraCache = speseExtraCache.filter((x) => x.id !== id);
    _maisonImpostaCache(await secGet('costi_maison?order=data_giornata.desc'));
    logAzione('Extra → Maison', r.beneficiario + ' ' + parseFloat(r.importo).toFixed(2) + ' CHF');
    toast('Spostato in Costi Maison');
    apriDettaglioMaison(nome);
    renderMaisonDashboard();
  } catch (e) {
    toastNonRiuscito('Riga NON spostata', e);
  }
}
// Elimina tutti i dati di un giorno
// ELIMINA GIORNO / MESE (09/12/2026): due modi. «Togli solo i nomi» e quello della privacy, come
// la cancellazione automatica: restano franchi, persone e buoni (Totali del mese, inventario,
// buoni del mese del cliente). «Elimina tutto» e per le registrazioni sbagliate: le righe
// spariscono e i buoni tornano nell inventario, come prima.
function _speseSceltaElimina(cosa) {
  return chiediScelta(
    cosa + ': cosa vuoi fare?',
    [
      {
        valore: 'nomi',
        etichetta: 'Togli solo beneficiario e descrizione (restano tipo, luogo e importo nei Totali del mese)',
      },
      { valore: 'tutto', etichetta: 'Elimina tutto (registrazioni sbagliate: i totali scendono)' },
    ],
    { titolo: 'Spese extra' },
  );
}
async function _speseTogliNomiPeriodo(dal, al, label) {
  try {
    const n = await _maisonTogliNomi({ dal: dal, al: al, reparto: currentReparto, tabella: 'spese_extra' });
    _speseImpostaCache(await secGet('spese_extra?order=data_spesa.desc'));
    logAzione('Spese extra: nomi tolti (privacy)', label + ' (' + n + ' righe, ' + currentReparto + ')');
    renderSpeseExtra();
    renderMaisonTotaliMese();
    toast('Nomi tolti dalle spese extra: ' + label + ' (' + n + (n === 1 ? ' riga' : ' righe') + ')');
  } catch (e) {
    toastNonRiuscito('Nomi NON tolti', e);
  }
}
function _maisonSceltaElimina(cosa) {
  return chiediScelta(
    cosa + ': cosa vuoi fare?',
    [
      {
        valore: 'nomi',
        etichetta: 'Togli solo i nomi (restano franchi, persone e buoni nei Totali del mese e nell’inventario)',
      },
      {
        valore: 'tutto',
        etichetta: 'Elimina tutto (registrazioni sbagliate: i buoni tornano nell’inventario e i totali scendono)',
      },
    ],
    { titolo: 'Costi Maison' },
  );
}
async function _maisonTogliNomiPeriodo(dal, al, label) {
  try {
    const n = await _maisonTogliNomi({ dal: dal, al: al, reparto: currentReparto });
    _maisonImpostaCache(await secGet('costi_maison?order=data_giornata.desc'));
    await _maisonRileggiDopoNomiTolti();
    logAzione('Maison: nomi tolti (privacy)', label + ' (' + n + ' righe, ' + currentReparto + ')');
    renderMaisonDashboard();
    renderMaisonBudgetAlerts();
    toast('Nomi tolti: ' + label + ' (' + n + (n === 1 ? ' riga' : ' righe') + ')');
  } catch (e) {
    toastNonRiuscito('Nomi NON tolti', e);
  }
}
async function eliminaMaisonGiorno() {
  // eliminazioni in blocco: solo amministratore, come per le Spese extra
  // (prima i pulsanti erano aperti a ogni operatore)
  if (!isAdmin()) {
    toast('Solo un amministratore può eliminare le registrazioni di un giorno');
    return;
  }
  const sel = document.getElementById('maison-del-giorno');
  if (!sel || !sel.value) {
    toast('Seleziona un giorno');
    return;
  }
  const giorno = sel.value;
  const label = new Date(giorno + 'T12:00:00').toLocaleDateString('it-IT');
  return _maisonEliminaPeriodo(giorno, giorno, 'giorno ' + label, 'data_giornata=eq.' + giorno);
}
async function eliminaMaisonMese() {
  // eliminazioni in blocco: solo amministratore, come per le Spese extra
  // (prima i pulsanti erano aperti a ogni operatore)
  if (!isAdmin()) {
    toast('Solo un amministratore può eliminare le registrazioni di un mese');
    return;
  }
  const sel = document.getElementById('maison-del-mese');
  if (!sel || !sel.value) {
    toast('Seleziona un mese');
    return;
  }
  const mese = sel.value;
  const meseStart = mese + '-01';
  // Ultimo giorno REALE del mese: con '-31' fisso, Febbraio e Aprile generavano una data
  // inesistente e la cancellazione falliva sul server (le righe "riapparivano")
  const _parti = mese.split('-');
  const _ultimoGiorno = new Date(parseInt(_parti[0]), parseInt(_parti[1]), 0).getDate();
  const meseEnd = mese + '-' + String(_ultimoGiorno).padStart(2, '0');
  const label = MESI_FULL[parseInt(mese.split('-')[1]) - 1] + ' ' + mese.split('-')[0];
  return _maisonEliminaPeriodo(
    meseStart,
    meseEnd,
    label,
    'data_giornata=gte.' + meseStart + '&data_giornata=lte.' + meseEnd,
  );
}
// ELIMINA GIORNO / MESE (controllo 17/12/2026): conta e toglie anche le righe gia senza nome
// (prima sparivano senza dirlo, restavano a schermo fino al riavvio e un mese tutto senza nomi
// diceva «Nessun dato»); dopo, i conteggi dei buoni delle schede si rileggono dal server.
async function _maisonEliminaPeriodo(dal, al, label, filtro) {
  const nelPeriodo = (r) => r.data_giornata >= dal && r.data_giornata <= al;
  const nNomi = getMaisonReparto().filter(nelPeriodo).length;
  const nAnon = getMaisonAnonReparto().filter(nelPeriodo).length;
  const count = nNomi + nAnon;
  if (!count) {
    toast('Nessun dato per ' + label);
    return;
  }
  let cosa = (count === 1 ? 'La registrazione' : 'Le ' + count + ' registrazioni') + ' di ' + label;
  if (nAnon) cosa += ' (' + (nAnon === nNomi + nAnon ? 'tutte' : nAnon) + ' già senza nome)';
  cosa += ' · ' + currentReparto;
  const modo = nNomi
    ? await _maisonSceltaElimina(cosa)
    : (await chiediConferma(cosa + ': eliminarle? I buoni tornano nell’inventario e i Totali del mese scendono.', {
          titolo: 'Costi Maison',
          ok: 'Elimina',
          pericolo: true,
        }))
      ? 'tutto'
      : null;
  if (!modo) return;
  if (modo === 'nomi') return _maisonTogliNomiPeriodo(dal, al, label);
  try {
    await _invRiapriPareggi(filtro + '&reparto_dip=eq.' + currentReparto);
    await _secDelReparto('costi_maison', filtro);
    const via = (r) => nelPeriodo(r) && (r.reparto_dip || 'slots') === currentReparto;
    maisonCache = maisonCache.filter((r) => !via(r));
    maisonAnonCache = maisonAnonCache.filter((r) => !via(r));
    await _maisonRileggiContatori();
    sincronizzaPareggioBuoni();
    logAzione('Maison: eliminato ' + label, count + ' righe (' + nAnon + ' senza nome), ' + currentReparto);
    renderMaisonDashboard();
    renderMaisonBudgetAlerts();
    toast(label + ' eliminato (' + count + (count === 1 ? ' riga' : ' righe') + ')');
  } catch (e) {
    toastNonRiuscito('NON eliminato: ' + label, e);
  }
}

// Budget

// INSERIMENTO A MANO IN MAISON DA TASTIERA (richiesta del titolare 12/10/2026): con le frecce
// ci si sposta fra Cliente, PX, Importo, Tipo, N buoni e Data senza mouse.
//   sinistra/destra: casella prima/dopo (nel nome del cliente solo con il cursore all inizio
//                    o alla fine, cosi si puo ancora correggere il testo);
//   su/giu: casella prima/dopo; con l elenco dei clienti aperto scorrono i nomi proposti e
//           Invio sceglie quello evidenziato (come il clic).
const _MAISON_MAN_CAMPI = [
  'maison-man-nome',
  'maison-man-px',
  'maison-man-importo',
  'maison-man-tipo',
  'maison-man-qty',
  'maison-man-data',
];
function _maisonManCampiVisibili() {
  return _MAISON_MAN_CAMPI
    .map((id) => {
      const el = document.getElementById(id);
      if (!el) return null;
      // la data usa il campo visibile del calendario (flatpickr con altInput)
      const vis = el._flatpickr && el._flatpickr.altInput ? el._flatpickr.altInput : el;
      return vis.offsetParent ? vis : null;
    })
    .filter(Boolean);
}
function _maisonManVai(da, passo) {
  const campi = _maisonManCampiVisibili();
  const i = campi.indexOf(da);
  if (i < 0) return false;
  const dest = campi[i + passo];
  if (!dest) return false;
  dest.focus();
  if (dest.select && dest.type !== 'date') {
    try {
      dest.select();
    } catch (e) {}
  }
  return true;
}
document.addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const t = e.target;
  if (!t || !t.closest || !t.closest('#page-maison')) return;
  const campi = _maisonManCampiVisibili();
  if (!campi.includes(t)) return;
  // elenco dei clienti proposti aperto: frecce e Invio scelgono il nome
  const drop = document.getElementById('ac-maison-man');
  if (t.id === 'maison-man-nome' && drop && drop.classList.contains('show') && drop.children.length) {
    const voci = [...drop.children];
    let k = voci.findIndex((v) => v.classList.contains('ac-attivo'));
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (k >= 0) voci[k].classList.remove('ac-attivo');
      k = e.key === 'ArrowDown' ? Math.min(voci.length - 1, k + 1) : Math.max(0, k - 1);
      voci[k].classList.add('ac-attivo');
      voci[k].scrollIntoView({ block: 'nearest' });
      return;
    }
    if (e.key === 'Enter' && k >= 0) {
      e.preventDefault();
      voci[k].dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      _maisonManVai(t, 1);
      return;
    }
    if (e.key === 'Escape') {
      drop.classList.remove('show');
      return;
    }
  }
  let passo = 0;
  if (e.key === 'ArrowDown') passo = 1;
  else if (e.key === 'ArrowUp') passo = -1;
  else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    // nei campi di testo si salta solo con il cursore in fondo (destra) o all inizio (sinistra)
    let inizio = null;
    let fine = null;
    try {
      inizio = t.selectionStart;
      fine = t.selectionEnd;
    } catch (err) {}
    const testo = t.tagName === 'INPUT' && inizio != null;
    if (e.key === 'ArrowRight' && (!testo || (inizio === fine && fine === t.value.length))) passo = 1;
    if (e.key === 'ArrowLeft' && (!testo || (inizio === fine && inizio === 0))) passo = -1;
  }
  if (!passo) return;
  if (_maisonManVai(t, passo)) {
    e.preventDefault();
    if (drop) drop.classList.remove('show');
  }
});

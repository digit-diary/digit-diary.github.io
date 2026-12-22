/**
 * Diario Collaboratori — Casinò Lugano SA
 * ASSISTENTE (v481): da due appunti a un testo professionale. Nomi e contatti nascosti prima
 * dell invio e procedure: js/moduli-testi.js. Fornitori e chiamate: js/ai.js.
 */
const _ASSIST_TIPI = {
  mail: { nome: 'una mail', oggetto: true },
  nota_collaboratore: { nome: 'una nota indirizzata a un collaboratore' },
  comunicazione_servizio: { nome: 'una comunicazione di servizio per il reparto', oggetto: true },
  segnalazione: { nome: 'una segnalazione o un rapporto interno' },
  risposta: { nome: 'una risposta formale a una richiesta o a un reclamo', oggetto: true, esterno: true },
  libero: { nome: 'un testo professionale, senza cambiarne il genere e la struttura' },
  correzione: { nome: 'lo stesso identico testo, SOLO corretto' },
};
const _ASSIST_TONI = {
  formale: 'Tono formale e istituzionale.',
  cordiale: 'Tono cordiale ma professionale.',
  diretto: 'Tono diretto: vai al punto, senza giri di parole.',
};
const _ASSIST_LUNGHEZZE = {
  auto: '',
  breve: '\n- BREVE: massimo 3-5 righe, solo l’essenziale.',
  media: '\n- Lunghezza MEDIA: tutti i punti, senza dilungarti.',
  lunga: '\n- DETTAGLIATO: ogni punto spiegato per bene, senza aggiungere fatti.',
};
const _ASSIST_LINGUE = {
  it: '',
  de: 'TEDESCO formale, standard svizzero ("ss" al posto di "ß")',
  fr: 'FRANCESE formale, standard svizzero',
  en: 'INGLESE professionale',
};
const _ASSIST_RITOCCHI = {
  breve: 'Rendilo più breve: togli il superfluo ma tieni date, orari, importi e richieste.',
  formale: 'Rendilo più formale.',
  cordiale: 'Rendilo più cordiale, restando professionale.',
};
const _ASSIST_SEP = '\n@@@\n';
let _assistVersioni = []; // testi di prima, per tornare indietro (solo in memoria)
let _assistOccupato = false;
const _assistEl = (k) => document.getElementById('assist-' + k);

// ---------------------------------------------------------------- scelte
function assistenteTipoCambiato() {
  const t = _ASSIST_TIPI[_assistEl('tipo').value] || _ASSIST_TIPI.mail;
  _assistEl('destinatario').value = t.esterno ? 'esterno' : 'interno';
  _assistScelteAggiorna();
}
// nella sola correzione il testo non cambia: destinatario, tono e lunghezza non servono
function _assistScelteAggiorna() {
  const solo = _assistEl('tipo').value === 'correzione';
  ['destinatario', 'tono', 'lunghezza'].forEach((k) => (_assistEl(k).disabled = solo));
}
function _assistScelteSalva() {
  try {
    const x = {};
    ['tipo', 'tono', 'lunghezza'].forEach((k) => (x[k] = _assistEl(k).value));
    localStorage.setItem('assist_scelte', JSON.stringify(x));
  } catch (e) {}
}
function _assistScelteCarica() {
  if (!_assistEl('tipo')) return;
  try {
    const x = JSON.parse(localStorage.getItem('assist_scelte') || '{}');
    ['tipo', 'tono', 'lunghezza'].forEach((k) => {
      const el = _assistEl(k);
      if ([...el.options].some((o) => o.value === x[k])) el.value = x[k];
    });
  } catch (e) {}
  assistenteTipoCambiato();
}

// ---------------------------------------------------------------- istruzioni
function _assistPrompt(s, rg, appunti, attuale, modifica) {
  const lingua = _ASSIST_LINGUE[s.lingua] ? '\n- Scrivi tutto in ' + _ASSIST_LINGUE[s.lingua] + '.' : '';
  if (s.tipo === 'correzione' && !modifica)
    return (
      'Sei un correttore di bozze. Correggi SOLO grammatica, ortografia, punteggiatura e refusi. NON riformulare, NON cambiare stile, NON aggiungere né togliere niente. Rispondi SOLO con il testo corretto.' +
      lingua +
      _AI_REGOLA_SEGNAPOSTO +
      '\n\nTESTO:\n' +
      appunti
    );
  const t = _ASSIST_TIPI[s.tipo] || _ASSIST_TIPI.libero;
  const esterno = s.destinatario === 'esterno';
  const mail = s.tipo === 'mail' || s.tipo === 'risposta';
  return (
    'Sei un responsabile di settore del ' +
    _idAziendaPrompt() +
    ', casa da gioco svizzera. Chi scrive ti dà pochi appunti: preparane ' +
    t.nome +
    ', pronta da usare.\n\nREGOLE:\n- ' +
    _ASSIST_TONI[s.tono] +
    '\n- Italiano corretto e naturale, come lo scrive una persona esperta del settore; frasi complete e chiare, niente premesse o frasi che non dicono nulla.\n- Riscrivi, non ricopiare gli appunti. Tieni TUTTE le informazioni (nomi, date, orari, importi, motivi) e SOLO quelle: niente fatti, richieste, promesse, scuse, scadenze o motivi che non ci sono.\n- Se non è chiaro se una persona è uomo o donna usa forme neutre.\n- Per le soglie "pari o superiore a".' +
    (mail
      ? '\n- Comincia con un saluto adatto (con il nome del destinatario solo se è negli appunti, altrimenti "Buongiorno," o "Gentili Signore, egregi Signori," secondo il tono) e finisci con una formula di chiusura. NON scrivere firma, nome o funzione di chi scrive.'
      : '\n- Niente saluti, chiusure o firma se non sono negli appunti.') +
    (t.oggetto ? '\n- PRIMA RIGA: "OGGETTO: " e un oggetto breve e preciso; poi una riga vuota e il testo.' : '') +
    (_ASSIST_LUNGHEZZE[s.lunghezza] || '') +
    lingua +
    (esterno
      ? '\n- Chi legge è ESTERNO all’azienda: niente sigle interne (scrivi le funzioni per esteso), niente procedure interne e loro numeri, niente nomi di programmi o dettagli su controlli e sorveglianza.' +
        (rg && rg.abbreviazioni ? '\n\nSIGLE (solo per capire gli appunti): ' + rg.abbreviazioni : '')
      : '\n- Per funzioni e settori usa le sigle delle procedure senza spiegarle (SUP_FBS, SUP_LG, CAS, SURV, ISP, CR, SA, REC, HR...).' +
        (rg ? _moduliRegoleTesto(rg, _moduliRegoleAdatte(rg.regole, appunti + '\n' + (attuale || '')), 'forma') : '')) +
    _AI_REGOLA_SEGNAPOSTO +
    '\n\nRispondi SOLO con il testo, senza commenti.\n\nAPPUNTI:\n' +
    appunti +
    (modifica
      ? '\n\nTESTO ATTUALE (già pronto: cambia solo quello che serve per la modifica):\n' +
        attuale +
        '\n\nMODIFICA RICHIESTA: ' +
        modifica
      : '')
  );
}
// "OGGETTO: ..." nella prima riga -> campo a parte
function _assistDividi(testo) {
  const t = String(testo || '')
    .replace(/^```\w*\s*|```\s*$/g, '')
    .trim();
  const m = t.match(/^[*_\s]*(?:oggetto|betreff|objet|subject)[*_\s]*:[*_ \t]*([^\n]*)\n*/i);
  return m
    ? { oggetto: m[1].replace(/[*_\s]+$/, '').trim(), testo: t.slice(m[0].length).trim() }
    : { oggetto: '', testo: t };
}
function _assistAvvisi(appunti, esito, s, regole, mappa) {
  const out =
    s.tipo === 'correzione'
      ? _moduloAvvisi(appunti, esito, [], null)
      : _moduloAvvisi(appunti, esito, [], regole.rg, regole.testo);
  const basso = esito.toLowerCase();
  const persi = mappa.map((v) => (v.intero ? v.nome : v.scritto)).filter((x) => !basso.includes(x.toLowerCase()));
  if (persi.length) out.push('Nomi o contatti dei tuoi appunti che nel testo non trovo: ' + persi.join(', '));
  if (s.destinatario === 'esterno' && s.tipo !== 'correzione' && /\bSUP_\w+|\bQM\b|\b\d{1,2}-\d{3}\b/.test(esito))
    out.push('Il testo è per l’esterno ma contiene sigle o procedure interne: toglile');
  return out;
}

// ---------------------------------------------------------------- scrittura
function _assistAttuale() {
  return { oggetto: _assistEl('oggetto').value.trim(), testo: _assistEl('output').value.trim() };
}
function _assistMostra(v) {
  _assistEl('oggetto').value = v.oggetto || '';
  _assistEl('oggetto-riga').style.display = v.oggetto ? '' : 'none';
  _assistEl('output-wrap').style.display = v.testo ? '' : 'none';
  const el = _assistEl('output');
  el.value = v.testo || '';
  el.style.height = 'auto';
  el.style.height = Math.max(160, el.scrollHeight + 4) + 'px';
  _assistEl('indietro').style.display = _assistVersioni.length ? '' : 'none';
}
function _assistBlocca(si) {
  _assistOccupato = si;
  document.querySelectorAll('#page-assistente button').forEach((b) => (b.disabled = si));
  document.getElementById('btn-assist-gen').textContent = si ? 'Sto scrivendo...' : 'Scrivi il testo';
}
async function _assistScrivi(modifica) {
  if (_assistOccupato) return;
  const appunti = _assistEl('input').value.trim();
  const ora = _assistAttuale();
  if (!appunti && !(modifica && ora.testo)) {
    toast('Scrivi prima due appunti');
    _assistEl('input').focus();
    return;
  }
  if (!aiPronta()) {
    toast('Intelligenza artificiale non configurata: Impostazioni > Settori e moduli > Intelligenza artificiale');
    return;
  }
  const s = {};
  ['tipo', 'destinatario', 'tono', 'lunghezza', 'lingua'].forEach((k) => (s[k] = _assistEl(k).value));
  // un ritocco sulla lunghezza vince sulla scelta fatta prima
  if (modifica) s.lunghezza = 'auto';
  _assistScelteSalva();
  const stato = _assistEl('status');
  stato.textContent = modifica ? 'Cambio il testo...' : 'Scrivo il testo...';
  _assistBlocca(true);
  try {
    let rg = null;
    try {
      rg = await moduliRegoleCarica();
    } catch (e) {
      console.warn('Procedure non lette: ' + e.message);
    }
    // tutto insieme: stessi segnaposto negli appunti, nel testo attuale e nella richiesta
    const attuale = (ora.oggetto ? 'OGGETTO: ' + ora.oggetto + '\n\n' : '') + ora.testo;
    const pezzi = _aiAnonimizza([appunti, modifica ? attuale : '', modifica || ''].join(_ASSIST_SEP), []).split(
      _ASSIST_SEP,
    );
    const mappa = _aiNomiMappa;
    const prompt = _assistPrompt(s, rg, pezzi[0], pezzi[1], pezzi[2]);
    let esito = String(
      (await aiChat({
        model: aiModello('testo'),
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.3,
        max_tokens: 2000,
      })) || '',
    );
    const interno = s.destinatario !== 'esterno' && s.tipo !== 'correzione';
    if (interno && s.lingua === 'it') esito = _aiSigle(esito);
    _aiNomiMappa = mappa;
    const nuovo = _assistDividi(_aiRipristina(esito));
    if (!nuovo.testo) throw new Error('Risposta AI vuota: riprova');
    if (ora.testo) _assistVersioni.push(ora);
    _assistMostra(nuovo);
    const nota = !modifica && interno && !rg;
    const avvisi = _assistAvvisi(
      appunti + '\n' + (modifica ? attuale + '\n' + modifica : ''),
      nuovo.oggetto + '\n' + nuovo.testo,
      s,
      { rg: interno ? rg : null, testo: prompt.slice(0, prompt.indexOf('\n\nAPPUNTI:\n')) },
      mappa,
    );
    if (nota) avvisi.push('Non ho potuto leggere le procedure: controlla con più attenzione');
    stato.innerHTML = _moduloAvvisiHtml(avvisi, 'Testo pronto: rileggilo prima di usarlo.').replace(
      ' prima di firmare',
      '',
    );
    _assistEl('cambia').value = '';
    _assistEl('output-wrap').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  } catch (e) {
    console.error(e);
    const msg = (e && e.message) || 'Errore AI';
    stato.innerHTML = '<span style="color:var(--c-rosso,#c0392b)">' + escP(msg) + '</span>';
    toast(msg);
  } finally {
    _assistBlocca(false);
  }
}
function assistenteGenera() {
  return _assistScrivi('');
}
function assistenteRitocca(quale) {
  return _assistScrivi(_ASSIST_RITOCCHI[quale]);
}
function assistenteCambia() {
  const x = _assistEl('cambia').value.trim();
  if (!x) {
    toast('Scrivi che cosa vuoi cambiare');
    _assistEl('cambia').focus();
    return;
  }
  return _assistScrivi(x);
}
function assistenteIndietro() {
  const v = _assistVersioni.pop();
  if (!v) return;
  _assistMostra(v);
  _assistEl('status').textContent = 'Rimesso il testo di prima.';
}
async function assistenteCopia(id) {
  const el = _assistEl(id || 'output');
  if (!el.value) return;
  try {
    await navigator.clipboard.writeText(el.value);
  } catch (e) {
    el.select();
    document.execCommand('copy');
  }
  toast(id === 'oggetto' ? 'Oggetto copiato' : 'Testo copiato');
}
async function assistenteReset() {
  if (
    _assistEl('output').value.trim() &&
    !(await chiediConferma('Cancellare gli appunti e il testo scritto?', { titolo: 'Pulisci tutto', ok: 'Cancella' }))
  )
    return;
  _assistVersioni = [];
  ['input', 'cambia'].forEach((k) => (_assistEl(k).value = ''));
  _assistMostra({});
  _assistEl('status').textContent = '';
  _assistEl('input').focus();
}
if (typeof document !== 'undefined') _assistScelteCarica();

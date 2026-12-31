/**
 * Diario Collaboratori · Casino Lugano SA
 * © 2026 Suisse Prestige Sagl, Via Rinaldo Simen 18, 6900 Lugano, Svizzera. Tutti i diritti riservati.
 * Uso consentito solo con licenza (vedi il file LICENZA).
 * File: search.js
 * Ricerca globale, riepilogo mensile PDF
 */

function cercaGlobale(q) {
  clearTimeout(_rgTimeout);
  const dd = document.getElementById('ricerca-globale-results');
  if (!q || q.length < 2) {
    dd.classList.remove('show');
    return;
  }
  _rgTimeout = setTimeout(() => {
    _eseguiRicercaGlobale(q.toLowerCase());
  }, 200);
}
const _rgArchivioFatto = {};
function _eseguiRicercaGlobale(q) {
  // nel Diario si cerca anche nell archivio (prima della finestra in memoria):
  // i risultati vecchi entrano in memoria e la ricerca si ripete una volta
  if (typeof diarioFinestraDa !== 'undefined' && diarioFinestraDa && q.length >= 3 && !_rgArchivioFatto[q]) {
    _rgArchivioFatto[q] = true;
    diarioCercaArchivio(q)
      .then((n) => n && _eseguiRicercaGlobale(q))
      .catch(() => {});
  }
  const dd = document.getElementById('ricerca-globale-results');
  let html = '';
  let tot = 0;
  // Collaboratori: il nome basta, anche senza registrazioni; il clic apre la scheda
  const collabRes = getCollaboratoriReparto()
    .filter((c) => (c.nome || '').toLowerCase().includes(q))
    .sort((a, b) => (a.attivo === false) - (b.attivo === false) || a.nome.localeCompare(b.nome))
    .slice(0, 6);
  if (collabRes.length) {
    html +=
      '<div class="rg-section">Collaboratori (' + collabRes.length + (collabRes.length >= 6 ? '+' : '') + ')</div>';
    collabRes.forEach((c) => {
      html +=
        '<div class="rg-item" onclick="_rgVai(this)" data-tipo="collaboratore" data-x="' +
        escP(c.nome) +
        '"><span class="rg-badge" style="background:var(--c-verdeacqua)">scheda</span><span class="rg-text"><strong>' +
        escP(c.nome) +
        '</strong>' +
        (c.attivo === false ? ' · non più attivo' : '') +
        '</span></div>';
      // dal nome direttamente al Piano: mese corrente, cella di oggi
      if (c.attivo !== false && typeof pianoApriCella === 'function' && (typeof isVis !== 'function' || isVis('piano')))
        html +=
          '<div class="rg-item" onclick="_rgVai(this)" data-tipo="piano" data-x="' +
          escP(c.nome) +
          '"><span class="rg-badge" style="background:var(--accent2)">piano</span><span class="rg-text">Apri nel Piano: <strong>' +
          escP(c.nome) +
          '</strong> (oggi)</span></div>';
    });
    tot += collabRes.length;
  }
  // Funzioni e impostazioni permesse a chi cerca
  const funzRes = _rgFunzioniTrovate(q);
  if (funzRes.length) {
    html += '<div class="rg-section">Funzioni e impostazioni (' + funzRes.length + ')</div>';
    funzRes.forEach((x) => {
      html +=
        '<div class="rg-item" onclick="_rgVai(this)" data-tipo="funzione" data-id="' +
        x.i +
        '"><span class="rg-badge" style="background:var(--pieno-azzurro)">vai</span><span class="rg-text"><strong>' +
        escP(x.f[0]) +
        '</strong> · ' +
        escP(_rgFunzioneDove(x.f[2])) +
        '</span></div>';
    });
    tot += funzRes.length;
  }
  // Diario
  const diarioRes = getDatiReparto()
    .filter(
      (e) => e.nome.toLowerCase().includes(q) || e.testo.toLowerCase().includes(q) || e.tipo.toLowerCase().includes(q),
    )
    .slice(0, 8);
  if (diarioRes.length) {
    html += '<div class="rg-section">Diario (' + diarioRes.length + (diarioRes.length >= 8 ? '+' : '') + ')</div>';
    diarioRes.forEach((e) => {
      const d = new Date(e.data);
      html +=
        '<div class="rg-item" onclick="_rgVai(this)" data-tipo="diario" data-id="' +
        escP(String(e.id)) +
        '" data-q="' +
        escP(q) +
        '"><span class="rg-badge" style="background:' +
        getColore(e.tipo) +
        '">' +
        escP(e.tipo) +
        '</span><span class="rg-text"><strong>' +
        escP(e.nome) +
        '</strong> · ' +
        escP(e.testo.substring(0, 80)) +
        '</span><span class="rg-date">' +
        d.toLocaleDateString('it-IT') +
        '</span></div>';
    });
    tot += diarioRes.length;
  }
  // Moduli
  const moduRes = getModuliReparto()
    .filter(
      (m) =>
        (m.collaboratore || '').toLowerCase().includes(q) ||
        (m.tipo || '').toLowerCase().includes(q) ||
        JSON.stringify(m.dati || {})
          .toLowerCase()
          .includes(q),
    )
    .slice(0, 6);
  if (isVis('moduli') && moduRes.length) {
    html += '<div class="rg-section">Moduli (' + moduRes.length + (moduRes.length >= 6 ? '+' : '') + ')</div>';
    moduRes.forEach((m) => {
      const colB = { allineamento: '#e67e22', apprezzamento: '#b8860b', rdi: '#c0392b' }[m.tipo] || 'var(--muted)';
      html +=
        '<div class="rg-item" onclick="_rgVai(this)" data-tipo="moduli" data-id="' +
        escP(String(m.id)) +
        '"><span class="rg-badge" style="background:' +
        colB +
        '">' +
        escP(m.tipo) +
        '</span><span class="rg-text"><strong>' +
        escP(m.collaboratore) +
        '</strong> · ' +
        escP(m.data_modulo || '') +
        '</span><span class="rg-date">' +
        (m.created_at ? new Date(m.created_at).toLocaleDateString('it-IT') : '') +
        '</span></div>';
    });
    tot += moduRes.length;
  }
  // Cambi turno (fogli archiviati del settore, nella scheda Piano > Cambi turno)
  if (isVis('piano') && (typeof _pianoVisOk !== 'function' || _pianoVisOk('ptab_cambi'))) {
    const cambiRes = getFogliCambioReparto()
      .filter((m) => [m.collaboratore, m.operatore, JSON.stringify(m.dati || {})].join(' ').toLowerCase().includes(q))
      .sort((a, b) => String(b.data_modulo || '').localeCompare(String(a.data_modulo || '')))
      .slice(0, 6);
    if (cambiRes.length) {
      html += '<div class="rg-section">Cambi turno (' + cambiRes.length + (cambiRes.length >= 6 ? '+' : '') + ')</div>';
      cambiRes.forEach((m) => {
        const d = m.dati || {};
        const a = (d.a || {}).nome || m.collaboratore || '';
        const b = (d.b || {}).nome || '';
        // filtro della scheda: il nome trovato, altrimenti il primo collaboratore
        const nome = b && b.toLowerCase().includes(q) && !a.toLowerCase().includes(q) ? b : a;
        html +=
          '<div class="rg-item" onclick="_rgVai(this)" data-tipo="cambi" data-id="' +
          Number(m.id) +
          '" data-x="' +
          escP(nome) +
          '"><span class="rg-badge" style="background:var(--c-azzurro)">' +
          (d.tipo === 'ESIGENZE' ? 'esigenze' : 'scambio') +
          '</span><span class="rg-text"><strong>' +
          escP(a) +
          (b ? ' &harr; ' + escP(b) : '') +
          '</strong>' +
          (d.motivo ? ' · ' + escP(String(d.motivo).substring(0, 60)) : '') +
          '</span><span class="rg-date">' +
          escP(
            String(m.data_modulo || '')
              .slice(0, 10)
              .split('-')
              .reverse()
              .join('.'),
          ) +
          '</span></div>';
      });
      tot += cambiRes.length;
    }
  }
  // Note colleghi (solo quelle dove l'operatore è mittente o destinatario)
  const _op = getOperatore();
  const noteRes = noteColleghiCache
    .filter((n) => {
      const isMitt = n.da_operatore === _op && !n.nascosta_mitt;
      const isDest = n.a_operatore === _op && !n.nascosta_dest;
      if (!isMitt && !isDest) return false;
      return (
        n.messaggio.toLowerCase().includes(q) ||
        n.da_operatore.toLowerCase().includes(q) ||
        n.a_operatore.toLowerCase().includes(q)
      );
    })
    .slice(0, 5);
  if (isVis('note_collega') && noteRes.length) {
    html += '<div class="rg-section">Note Colleghi (' + noteRes.length + (noteRes.length >= 5 ? '+' : '') + ')</div>';
    noteRes.forEach((n) => {
      html +=
        '<div class="rg-item" onclick="_rgVai(this)" data-tipo="note" data-x="' +
        escP(n.da_operatore === _op ? n.a_operatore : n.da_operatore) +
        '" data-q="' +
        escP(q) +
        '"><span class="rg-badge" style="background:#2980b9">Nota</span><span class="rg-text"><strong>' +
        escP(n.da_operatore) +
        '</strong> → ' +
        escP(n.a_operatore) +
        ' · ' +
        escP(n.messaggio.substring(0, 60)) +
        '</span><span class="rg-date">' +
        new Date(n.created_at).toLocaleDateString('it-IT') +
        '</span></div>';
    });
    tot += noteRes.length;
  }
  // Maison
  const maisonRes = getMaisonRepartoExpanded()
    .filter(
      (r) =>
        r.nome.toLowerCase().includes(q) ||
        (r.note || '').toLowerCase().includes(q) ||
        (r.gruppo || '').toLowerCase().includes(q),
    )
    .slice(0, 6);
  if (isVis('maison') && maisonRes.length) {
    html +=
      '<div class="rg-section">Costi Maison (' + maisonRes.length + (maisonRes.length >= 6 ? '+' : '') + ')</div>';
    maisonRes.forEach((r) => {
      html +=
        '<div class="rg-item" onclick="_rgVai(this)" data-tipo="maison" data-x="' +
        escP(r.nome) +
        '"><span class="rg-badge" style="background:#b8860b">Maison</span><span class="rg-text"><strong>' +
        escP(r.nome) +
        '</strong> · ' +
        fmtCHF(r.costo) +
        ' CHF' +
        (r.tipo_buono ? ' (' + r.tipo_buono + ')' : '') +
        '</span><span class="rg-date">' +
        new Date(r.data_giornata + 'T12:00:00').toLocaleDateString('it-IT') +
        '</span></div>';
    });
    tot += maisonRes.length;
  }
  // Promemoria
  const pmRes = promemoriaCache
    .filter(
      (p) =>
        p.titolo.toLowerCase().includes(q) ||
        (p.descrizione || '').toLowerCase().includes(q) ||
        (p.assegnato_a || '').toLowerCase().includes(q),
    )
    .slice(0, 5);
  if (isVis('promemoria') && pmRes.length) {
    html += '<div class="rg-section">Promemoria (' + pmRes.length + (pmRes.length >= 5 ? '+' : '') + ')</div>';
    pmRes.forEach((p) => {
      const scaduto = !p.completata && p.data_scadenza <= oggiLocale();
      html +=
        '<div class="rg-item" onclick="_rgVai(this)" data-tipo="promemoria" data-x="' +
        escP(p.titolo) +
        '"><span class="rg-badge" style="background:' +
        (p.completata ? '#2c6e49' : scaduto ? 'var(--accent)' : '#8e44ad') +
        '">' +
        (p.completata ? 'Fatto' : scaduto ? 'Scaduto' : 'Todo') +
        '</span><span class="rg-text"><strong>' +
        escP(p.titolo) +
        '</strong>' +
        (p.descrizione ? ' · ' + escP(p.descrizione.substring(0, 50)) : '') +
        '</span><span class="rg-date">' +
        new Date(p.data_scadenza + 'T12:00:00').toLocaleDateString('it-IT') +
        '</span></div>';
    });
    tot += pmRes.length;
  }
  // Spese Extra
  const seRes = getSpeseReparto()
    .filter(
      (r) =>
        r.beneficiario.toLowerCase().includes(q) ||
        (r.luogo || '').toLowerCase().includes(q) ||
        (r.descrizione || '').toLowerCase().includes(q) ||
        (r.tipo || '').toLowerCase().includes(q),
    )
    .slice(0, 5);
  if (isVis('maison') && seRes.length) {
    html += '<div class="rg-section">Spese Extra (' + seRes.length + (seRes.length >= 5 ? '+' : '') + ')</div>';
    seRes.forEach((r) => {
      const tc = SE_TIPI_COLOR[r.tipo] || 'var(--muted)';
      html +=
        '<div class="rg-item" onclick="_rgVai(this)" data-tipo="spese" data-x="' +
        escP(r.beneficiario) +
        '"><span class="rg-badge" style="background:' +
        tc +
        '">' +
        (SE_TIPI_LABEL[r.tipo] || r.tipo) +
        '</span><span class="rg-text"><strong>' +
        escP(r.beneficiario) +
        '</strong>' +
        (r.luogo ? ' · ' + escP(r.luogo) : '') +
        ' · ' +
        fmtCHF(r.importo) +
        ' CHF</span><span class="rg-date">' +
        new Date(r.data_spesa + 'T12:00:00').toLocaleDateString('it-IT') +
        '</span></div>';
    });
    tot += seRes.length;
  }
  // Registro (solo admin)
  const logRes = logCache
    .filter(
      (l) =>
        l.azione.toLowerCase().includes(q) ||
        (l.dettaglio || '').toLowerCase().includes(q) ||
        (l.operatore || '').toLowerCase().includes(q),
    )
    .slice(0, 5);
  if (isAdmin() && logRes.length) {
    html += '<div class="rg-section">Registro (' + logRes.length + (logRes.length >= 5 ? '+' : '') + ')</div>';
    logRes.forEach((l) => {
      html +=
        '<div class="rg-item" onclick="_rgVai(this)" data-tipo="registro" data-q="' +
        escP(q) +
        '"><span class="rg-badge" style="background:var(--muted)">Log</span><span class="rg-text"><strong>' +
        escP(l.operatore || '') +
        '</strong> · ' +
        escP(l.azione) +
        ' ' +
        escP((l.dettaglio || '').substring(0, 50)) +
        '</span><span class="rg-date">' +
        new Date(l.created_at).toLocaleDateString('it-IT') +
        '</span></div>';
    });
    tot += logRes.length;
  }
  if (!tot)
    html =
      '<div class="rg-item" style="justify-content:center;color:var(--muted)">Nessun risultato per "' +
      escP(q) +
      '"</div>';
  dd.innerHTML = html;
  dd.classList.add('show');
}
// FUNZIONI E IMPOSTAZIONI (22/12/2026): le impostazioni stanno in tre posti (generali, Piano ›
// Impostazioni, Piano › Regole) e molte funzioni dentro le schede: cercando «giubileo»,
// «password» o «fabbisogno» non si trovava niente. Ogni voce dice dove sta e il clic ci porta.
//   [nome, altre parole con cui la si cerca, destinazione]
// destinazione: pag = pagina; sez = titolo della sezione di Impostazioni; tab = scheda del Piano;
// card = inizio del titolo del riquadro; el = elemento della pagina; se = permesso in piu;
// fai = cosa aprire dopo. Compaiono solo quelle che la persona puo usare.
const RG_FUNZIONI = [
  ['Nuova registrazione', 'diario scrivi errore ammonimento malattia assenza', { pag: 'diario', el: 'inp-nome' }],
  ['Rapporto giornaliero', 'presto notte differenze cassa', { pag: 'rapporto' }],
  ['Scrivi consegna', 'turno passaggio messaggio', { pag: 'consegna', el: 'cons-messaggio' }],
  ['Promemoria', 'scadenza ricorda da fare', { pag: 'promemoria' }],
  ['Note colleghi', 'chat messaggi scrivere', { pag: 'note-collega' }],
  ['Moduli disciplinari', 'allineamento apprezzamento rdi rapporto disciplinare lettera', { pag: 'moduli' }],
  ['Formazione e competenze', 'livelli matrice chi sa fare cosa punti premi corsi', { pag: 'formazione' }],
  ['Costi Maison', 'ristorante buoni clienti spesa', { pag: 'maison' }],
  ['Spese extra Maison', 'hotel viaggio fornitore', { pag: 'maison', el: 'se-beneficiario' }],
  ['Regali Maison', 'omaggio cliente', { pag: 'maison', el: 'regalo-nome' }],
  ['Inventario', 'buoni sigarette giacenza scorta carico', { pag: 'inventario' }],
  ['Statistiche', 'grafici report direzione pdf', { pag: 'statistiche' }],
  ['Registro attività', 'storico chi ha fatto log modifiche', { pag: 'registro', se: () => isAdmin() }],
  ['Procedure', 'cosa fare come si fa regola regolamento rap direttiva procedura cerca', { pag: 'procedure' }],
  ['Assistente', 'ai riscrivi testo intelligenza artificiale', { pag: 'assistente' }],
  ['Guida', 'aiuto istruzioni come si fa manuale', { pag: 'guida' }],
  // impostazioni generali
  [
    'Gestione collaboratori',
    'anagrafica persone aggiungi contratto percentuale funzione cambio da una data',
    { sez: 'Gestione collaboratori' },
  ],
  ['Premio giubileo', 'anniversario anni di servizio', { sez: 'Premio giubileo' }],
  ['Cambia password', 'sicurezza impronta face id accesso', { sez: 'Sicurezza' }],
  ['Utenti e accessi', 'operatori utenti password reimposta profilo', { sez: 'Utenti e accessi' }],
  ['Visibilità e permessi', 'autorizzazioni chi vede chi modifica', { sez: 'Visibilità e permessi' }],
  ['Tipi di evento', 'categorie registrazione colori', { sez: 'Tipi di evento' }],
  ['Campi del rapporto giornaliero', 'caselle rapporto', { sez: 'Campi del rapporto giornaliero' }],
  ['Settori', 'reparti pagine attive slots tavoli valet cleaning', { sez: 'Settori' }],
  ['Responsabile di settore nei moduli', 'firma moduli', { sez: 'Responsabile di settore nei moduli' }],
  ['Modelli dei documenti', 'testi moduli formulari pdf', { sez: 'Modelli dei documenti' }],
  ['Procedure citate nei moduli', 'numeri di procedura qm rdi allineamento ai', { sez: 'Procedure citate' }],
  ['Identità del programma', 'logo nome azienda colori', { sez: 'Identità del programma' }],
  ['Intelligenza artificiale', 'ai fornitore chiave', { sez: 'Intelligenza artificiale' }],
  ['Avvisi cassa e percorso disciplinare', 'soglie allineamento rdi', { sez: 'Avvisi cassa e percorso disciplinare' }],
  ['Tipi e valori dei buoni', 'buono unico lounge welcome', { sez: 'Tipi e valori dei buoni' }],
  ['Conservazione dati Maison', 'privacy cancellazione nomi clienti', { sez: 'Conservazione dati Maison' }],
  ['Conservazione dei dati', 'privacy anni archivio', { sez: 'Conservazione dei dati' }],
  ['Backup dei dati', 'copia di sicurezza esporta', { sez: 'Backup dei dati' }],
  ['Stato del sistema', 'database spazio', { sez: 'Stato del sistema' }],
  ['Cestino', 'ripristina eliminati cancellati recupera', { sez: 'Cestino' }],
  // piano
  ['Calendario dei turni', 'piano mese griglia turni', { tab: 'calendario' }],
  ['Fabbisogno', 'persone necessarie per turno pianificazione posti', { tab: 'calendario', card: 'Pianificazione' }],
  ['Prepara il mese', 'genera bozza automatico', { tab: 'calendario', se: () => _rgPuo('piano_auto_genera') }],
  [
    'Sostituisci chi è in malattia',
    'copertura sostituto malato assente',
    { tab: 'calendario', se: () => _rgPuo('gestione_piano'), fai: () => apriCoperturaMalattia() },
  ],
  ['Cambi turno', 'cerca cambio scambio foglio', { tab: 'cambi' }],
  ['Briefing e pause', 'foglio del giorno pause postazioni', { tab: 'briefing' }],
  ['Avvisi del piano', 'problemi regole posti scoperti', { tab: 'avvisi' }],
  ['Vacanze', 'ferie importa applica', { tab: 'vacanze' }],
  ['Congedi non pagati', 'congedo assenza lunga', { tab: 'congedi' }],
  ['Festivi e recuperi (CGF)', 'festivita calendario', { tab: 'festivi' }],
  ['Orari di chiusura', 'festivita vigilia notte lunga', { tab: 'festivi', card: 'Festività' }],
  ['Saldo ore', 'ore in piu in meno riporto ytd', { tab: 'saldo' }],
  ['Riepilogo saldi', 'crediti vacanze cgf saldo recupero', { tab: 'crediti' }],
  ['Recupero ore', 'scostamenti ore in piu', { tab: 'recupero' }],
  ['Timbrature', 'timbratrice entrata uscita', { tab: 'timbrature' }],
  ['Affiancamenti', 'formazione pianificare allievo formatore', { tab: 'formazioni' }],
  ['Benessere', 'notti weekend equilibrio salute', { tab: 'benessere' }],
  ['Domeniche libere', 'dodici domeniche anno', { tab: 'benessere', card: 'Domeniche libere' }],
  ['Personale necessario', 'organico quante persone servono personale', { tab: 'organico' }],
  ['Versioni del mese', 'storico piano ripristina torna indietro', { tab: 'storico', card: 'Versioni' }],
  ['Statistiche del piano', 'notti ore per persona', { tab: 'statistiche' }],
  ['Moduli da stampare', 'formulari 1187 827 non disponibilita moduli vuoti', { tab: 'formulari' }],
  ['Turni e orari', 'sigle durata codici ore', { tab: 'turni' }],
  ['Codici speciali', 'v m c cgf nd sigle', { tab: 'turni', card: 'Codici speciali' }],
  ['Regole del piano', 'riposo undici ore giorni di fila legge', { tab: 'regole', card: 'Regole del piano' }],
  ['Regole di gruppo', 'coordinatori minimo massimo funzione', { tab: 'regole', card: 'Regole di gruppo' }],
  ['Chi può fare cosa', 'idoneita abilitazioni turni persona', { tab: 'regole', card: 'Chi può fare cosa' }],
  ['Foglio del briefing', 'evidenziazioni colonne colori briefing', { tab: 'impostazioni', pimp: 'pimp-briefing' }],
  [
    'Preferenze collaboratori',
    'giorni di lavoro turni preferiti bloccati',
    { tab: 'impostazioni', pimp: 'pimp-preferenze' },
  ],
  [
    'Turni per funzione',
    'mappature supervisor host principale preferito',
    { tab: 'impostazioni', pimp: 'pimp-turni-funzione' },
  ],
  ['Funzioni del settore', 'ruoli supervisor back office', { tab: 'impostazioni', pimp: 'pimp-funzioni' }],
  ['Turni bloccati ai nuovi', 'collaboratori nuovi s1 s3 requisiti', { tab: 'impostazioni', pimp: 'pimp-bloccati' }],
  [
    'Competenze e aree',
    'formazione gruppo giorni di formazione certificare',
    { tab: 'impostazioni', pimp: 'pimp-competenze' },
  ],
  [
    'Ore, cambi e fine settimana',
    'ore settimanali contratto massimo cambi al mese weekend',
    { tab: 'impostazioni', pimp: 'pimp-ore' },
  ],
  ['Generazione automatica', 'bozza da sola prepara mese dopo', { tab: 'impostazioni', pimp: 'pimp-automatica' }],
  [
    'Cosa ha imparato il programma',
    'impara correzioni a mano abitudini proposte bozza',
    { tab: 'impostazioni', pimp: 'pimp-impara' },
  ],
  ['Motore avanzato', 'solver server interno it', { tab: 'impostazioni', pimp: 'pimp-motore' }],
  ['Esporta e modelli', 'importa excel file import export template csv', { tab: 'impostazioni', pimp: 'pimp-esporta' }],
];
const _rgPuo = (k) => isAdmin() || (typeof puoModificare === 'function' && puoModificare(k));
const _rgSemplice = (t) =>
  String(t || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
// sezioni di Impostazioni che vede anche chi non e amministratore (come in settings.js)
const _RG_SEZ_OPERATORI = ['Gestione collaboratori', 'Sicurezza', 'Cestino'];
function _rgFunzioneVisibile(d) {
  if (d.se && !d.se()) return false;
  if (d.sez) return isAdmin() || _RG_SEZ_OPERATORI.includes(d.sez);
  if (d.tab)
    return (
      isVis('piano') &&
      (typeof pianoTabVisibile !== 'function' || pianoTabVisibile(d.tab)) &&
      (d.tab !== 'organico' || typeof organicoAttivo !== 'function' || organicoAttivo())
    );
  return ['diario', 'guida', 'procedure'].includes(d.pag) || isVis(d.pag.replace(/-/g, '_'));
}
// ogni parola cercata deve cominciare una parola del nome o dei sinonimi; prima chi ce l ha nel nome
function _rgFunzioniTrovate(q) {
  const parole = _rgSemplice(q).split(/\s+/).filter(Boolean);
  if (!parole.length) return [];
  const in_ = (testo) => {
    const t = _rgSemplice(testo).split(/[^a-z0-9]+/);
    return parole.every((p) => t.some((x) => x.startsWith(p)));
  };
  return RG_FUNZIONI.map((f, i) => ({ f, i, v: in_(f[0]) ? 2 : in_(f[0] + ' ' + f[1]) ? 1 : 0 }))
    .filter((x) => x.v && _rgFunzioneVisibile(x.f[2]))
    .sort((a, b) => b.v - a.v || a.i - b.i)
    .slice(0, 7);
}
function _rgFunzioneDove(d) {
  if (d.sez) return 'Impostazioni';
  if (d.tab) return 'Piano › ' + ((_PIANO_TABS.find((x) => x[0] === d.tab) || [])[1] || d.tab);
  return 'Pagina';
}
function _rgFunzioneVai(i) {
  const d = (RG_FUNZIONI[i] || [])[2];
  if (!d || !_rgFunzioneVisibile(d)) return;
  if (d.sez) {
    switchPage('impostazioni');
    // le sezioni si completano subito dopo il cambio pagina
    setTimeout(() => {
      const gruppi = _settingsGruppiVisibili();
      const voce = Object.values(gruppi)
        .flat()
        .find((v) => v.titolo.toLowerCase().startsWith(d.sez.toLowerCase()));
      if (!voce) return;
      voce.el.classList.remove('sec-collapsed');
      _settingsVai(voce.id);
    }, 120);
    return;
  }
  if (d.tab) {
    const giaQui = (document.querySelector('.page.active') || {}).id === 'page-piano' && _pianoTab === d.tab;
    if (!giaQui) {
      // la scheda si sceglie prima di aprire la pagina: un disegno solo
      if ((document.querySelector('.page.active') || {}).id === 'page-piano') pianoCambiaTab(d.tab);
      else {
        _pianoTab = d.tab;
        localStorage.setItem('piano_tab', d.tab);
        switchPage('piano');
      }
    }
    // il Piano puo impiegare un attimo: si aspetta che sia disegnato
    (_pianoRenderInCorso || Promise.resolve()).then(() =>
      setTimeout(() => {
        if (_pianoTab !== d.tab) return;
        if (d.fai) d.fai();
        if (d.pimp) return _settingsVai(d.pimp);
        if (!d.card) return;
        navEvidenzia(() =>
          [...document.querySelectorAll('#piano-content .card-header')]
            .filter((h) => _rgSemplice(h.textContent).trim().startsWith(_rgSemplice(d.card)))
            .map((h) => h.closest('.main-card'))
            .slice(0, 1),
        );
        const gen = _navEvidGen;
        setTimeout(() => gen === _navEvidGen && navTogliEvidenza(), 4000);
      }, 50),
    );
    return;
  }
  switchPage(d.pag);
  if (d.el)
    _rgEvidenzia(() => {
      const x = document.getElementById(d.el);
      return x && (x.closest('.main-card') || x);
    });
}
// Clic su un risultato: si apre la pagina, si applica il filtro e si porta in vista
// l elemento trovato, evidenziato per un momento. Prima la pagina si apriva in cima
// e il risultato restava fuori dallo schermo: sembrava sparito.
function _rgEvidenzia(trova) {
  let n = 0;
  const prova = () => {
    const el = trova();
    if (!el) {
      if (++n < 12) setTimeout(prova, 150); // la pagina puo impiegare un attimo a disegnarsi
      return;
    }
    if (typeof maisonScheda === 'function' && el.closest('#page-maison')) {
      const box = el.closest('[data-maison]');
      if (box) maisonScheda(box.dataset.maison.split(' ')[0]);
    }
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    el.classList.remove('rg-evidenzia');
    void el.offsetWidth;
    el.classList.add('rg-evidenzia');
    setTimeout(() => el.classList.remove('rg-evidenzia'), 2600);
  };
  setTimeout(prova, 200);
}
function _rgImposta(id, valore) {
  const el = document.getElementById(id);
  if (el) el.value = valore;
}
function _rgVai(it) {
  const tipo = it.dataset.tipo;
  const id = it.dataset.id || '';
  const q = it.dataset.q || '';
  const x = it.dataset.x || '';
  chiudiRicercaGlobale();
  if (tipo === 'funzione') {
    _rgFunzioneVai(Number(id));
  } else if (tipo === 'collaboratore') {
    apriSchedaCollaboratoreSicuro(x);
  } else if (tipo === 'piano') {
    pianoApriCella(x, oggiLocale());
  } else if (tipo === 'diario') {
    switchPage('diario');
    // la voce cliccata si deve vedere (A6): via Persona, Tipo, Dal e Al rimasti dal Diario;
    // trovata grazie al tipo («ammonimento»), che Cerca non guarda, si filtra per tipo
    const rec = (typeof datiCache !== 'undefined' ? datiCache : []).find((e) => String(e.id) === id);
    _rgImposta('filt-persona', '');
    _rgImposta('filt-tipo', '');
    ['filt-dal', 'filt-al'].forEach((k) => {
      const el = document.getElementById(k);
      if (el && el._flatpickr) el._flatpickr.clear();
      else if (el) el.value = '';
    });
    const ql = String(q || '').toLowerCase();
    const soloTipo =
      rec &&
      ql &&
      !rec.nome.toLowerCase().includes(ql) &&
      !String(rec.testo || '')
        .toLowerCase()
        .includes(ql);
    if (soloTipo) {
      _rgImposta('filt-cerca', '');
      _rgImposta('filt-tipo', rec.tipo);
    } else _rgImposta('filt-cerca', q);
    if (typeof _saveFiltri === 'function') _saveFiltri();
    render();
    const voce = () => document.querySelector('#page-diario .entry[data-id="' + CSS.escape(id) + '"]');
    _rgEvidenzia(voce);
    // al telefono la pagina si ridisegna ancora dopo lo scorrimento: si rimette al centro
    setTimeout(() => {
      const el = voce();
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (r.top < 0 || r.bottom > window.innerHeight - 40) el.scrollIntoView({ block: 'center' });
    }, 1200);
  } else if (tipo === 'moduli') {
    switchPage('moduli');
    setTimeout(() => apriModuloSalvato(isNaN(Number(id)) ? id : Number(id)), 300);
  } else if (tipo === 'cambi') {
    apriCambiTurnoDi(x, id);
  } else if (tipo === 'note') {
    switchPage('note-collega');
    setTimeout(() => {
      if (typeof apriConversazione === 'function') apriConversazione(x);
      _rgImposta('note-chat-search', q);
      if (typeof cercaInChat === 'function') cercaInChat();
    }, 300);
  } else if (tipo === 'maison') {
    switchPage('maison');
    _rgImposta('maison-filt-nome', x);
    renderMaisonDashboard();
    _rgEvidenzia(() => {
      const f = document.getElementById('maison-filt-nome');
      return f && f.closest('.main-card');
    });
  } else if (tipo === 'promemoria') {
    switchPage('promemoria');
    _rgImposta('pm-filt-stato', 'tutti'); // anche quelli gia completati
    _rgImposta('pm-filt-cerca', x);
    renderPromemoria();
    _rgEvidenzia(() => {
      const l = document.getElementById('promemoria-list');
      return l && l.firstElementChild;
    });
  } else if (tipo === 'spese') {
    switchPage('maison');
    _rgImposta('se-filt-nome', x);
    if (typeof renderSpeseExtra === 'function') renderSpeseExtra();
    _rgEvidenzia(() => {
      const f = document.getElementById('se-filt-nome');
      return f && f.closest('.main-card');
    });
  } else if (tipo === 'registro') {
    switchPage('registro');
    _rgImposta('log-filt-cerca', q);
    renderRegistro();
    _rgEvidenzia(() => document.getElementById('registro-list'));
  }
}
function chiudiRicercaGlobale() {
  document.getElementById('ricerca-globale-results').classList.remove('show');
  document.getElementById('ricerca-globale').value = '';
}
document.addEventListener('click', function (e) {
  const w = document.querySelector('.ricerca-globale-wrap');
  if (w && !w.contains(e.target)) document.getElementById('ricerca-globale-results').classList.remove('show');
});
document.getElementById('ricerca-globale').addEventListener('keydown', function (e) {
  if (e.key === 'Escape') chiudiRicercaGlobale();
});

// RIEPILOGO MENSILE PDF
async function generaRiepilogoMensile() {
  // Show selection dialog before generating
  const mc = document.getElementById('pwd-modal-content');
  const now = new Date();
  let _rmMese = now.getMonth(),
    _rmAnno = now.getFullYear();
  // Build month selector options
  let meseOpts = '';
  MESI_FULL.forEach((m, i) => {
    meseOpts += '<option value="' + i + '"' + (i === _rmMese ? ' selected' : '') + '>' + m + '</option>';
  });
  let annoOpts = '';
  for (let a = _rmAnno; a >= _rmAnno - 3; a--)
    annoOpts += '<option value="' + a + '"' + (a === _rmAnno ? ' selected' : '') + '>' + a + '</option>';
  let html = '<h3>Riepilogo Mensile PDF</h3>';
  html +=
    '<p style="color:var(--muted);font-size:var(--fs-md,.875rem);margin-bottom:12px">Seleziona mese e sezioni da includere</p>';
  html +=
    '<div style="display:flex;gap:10px;margin-bottom:14px"><select id="rm-mese" style="flex:1;padding:8px;border:1px solid var(--line);border-radius:2px;font-family:Source Sans 3,sans-serif;font-size:var(--fs-md,.875rem)">' +
    meseOpts +
    '</select>';
  html +=
    '<select id="rm-anno" style="flex:1;padding:8px;border:1px solid var(--line);border-radius:2px;font-family:Source Sans 3,sans-serif;font-size:var(--fs-md,.875rem)">' +
    annoOpts +
    '</select></div>';
  html += '<div style="display:flex;flex-direction:column;gap:8px;margin-bottom:16px">';
  const _sez = [
    ['registrazioni', 'Registrazioni (errori, malattie, ammonimenti, ecc.)'],
    ['differenze', 'Differenze cassa'],
    ['moduli', 'Moduli (allineamenti, RDI, apprezzamenti)'],
    ['maison', 'Costi Maison'],
    ['spese', 'Spese Extra'],
    ['inventario', 'Inventario movimenti'],
    ['statistiche', 'Statistiche riepilogative'],
  ];
  _sez.forEach(([k, l]) => {
    html +=
      '<label style="display:flex;align-items:center;gap:8px;font-size:var(--fs-md,.875rem);cursor:pointer"><input type="checkbox" id="rm-sez-' +
      k +
      '" checked style="width:16px;height:16px;accent-color:var(--accent2)"> ' +
      l +
      '</label>';
  });
  html += '</div>';
  html +=
    '<div style="display:flex;gap:8px;margin-bottom:8px"><button style="flex:1;padding:6px;font-size:var(--fs-sm,.8125rem);cursor:pointer;border:1px solid var(--line);border-radius:2px;background:var(--paper2);font-family:Source Sans 3,sans-serif" onclick="document.querySelectorAll(\'[id^=rm-sez-]\').forEach(c=>c.checked=true)">Seleziona tutti</button><button style="flex:1;padding:6px;font-size:var(--fs-sm,.8125rem);cursor:pointer;border:1px solid var(--line);border-radius:2px;background:var(--paper2);font-family:Source Sans 3,sans-serif" onclick="document.querySelectorAll(\'[id^=rm-sez-]\').forEach(c=>c.checked=false)">Deseleziona tutti</button></div>';
  html +=
    '<div class="pwd-modal-btns"><button class="btn-modal-cancel" onclick="document.getElementById(\'pwd-modal\').classList.add(\'hidden\')">Annulla</button><button class="btn-modal-ok" onclick="_eseguiRiepilogoMensile()">Genera PDF</button></div>';
  mc.innerHTML = html;
  document.getElementById('pwd-modal').classList.remove('hidden');
}
function _registrazioniCassa(righe) {
  return righe.filter(
    (e) => e.tipo === nomeCorrente('Errore') && e.reparto === 'Cassa' && Math.abs(parseFloat(e.importo) || 0) > 0,
  );
}
async function _eseguiRiepilogoMensile() {
  document.getElementById('pwd-modal').classList.add('hidden');
  if (!window.jspdf) {
    toast('Caricamento PDF...');
    if (!(await caricaJsPDF())) {
      toastErrore('Non riesco a preparare il PDF: controlla la connessione internet e riprova');
      return;
    }
  }
  const mese = parseInt(document.getElementById('rm-mese').value);
  const anno = parseInt(document.getElementById('rm-anno').value);
  const sez = {};
  document.querySelectorAll('[id^=rm-sez-]').forEach((c) => {
    sez[c.id.replace('rm-sez-', '')] = c.checked;
  });
  const meseName = MESI_FULL[mese] + ' ' + anno;
  const primoGiorno = anno + '-' + String(mese + 1).padStart(2, '0') + '-01';
  // primo giorno del mese DOPO ("mese" parte da 0: il mese dopo, contato da 1, e mese + 2).
  // Con mese + 1 la fine coincideva con l inizio e ogni sezione restava vuota (tranne dicembre).
  const nextAnno = mese === 11 ? anno + 1 : anno,
    nextMese = mese === 11 ? 1 : mese + 2;
  const fineStr = nextAnno + '-' + String(nextMese).padStart(2, '0') + '-01';
  // "data" e un istante in UTC: il giorno si prende in ora locale (giornoDi)
  const meseData = getDatiReparto().filter((e) => giornoDi(e.data) >= primoGiorno && giornoDi(e.data) < fineStr);
  const meseModuli = getModuliReparto().filter((m) => {
    const d = giornoDi(m.created_at || m.data_modulo || '');
    return d >= primoGiorno && d < fineStr;
  });
  try {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF('portrait', 'mm', 'a4');
    const pw = doc.internal.pageSize.getWidth();
    const ph = doc.internal.pageSize.getHeight();
    const mx = 16;
    let y = 14;
    function _checkPage(needed) {
      if (y + needed > ph - 20) {
        doc.addPage();
        y = 16;
      }
    }
    // Logo
    identitaLogoPdf(doc, pw / 2, y, 40, 22.5, true);
    y += 28;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(26, 18, 8);
    doc.text('Riepilogo Mensile', pw / 2, y, { align: 'center' });
    y += 7;
    doc.setFontSize(11);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100);
    doc.text(meseName + ' · ' + identita().azienda, pw / 2, y, { align: 'center' });
    y += 10;
    doc.setTextColor(0);
    // Panoramica (sempre visibile)
    const nCollab = new Set(meseData.map((e) => e.nome)).size;
    const nErr = meseData.filter((e) => e.tipo === nomeCorrente('Errore')).length;
    // giorni di malattia di questo mese, anche di chi si e ammalato il mese prima
    const ultimoGiorno = primoGiorno.substring(0, 8) + '31';
    const nMal = _contaTotaleMalattie(getDatiReparto(), nomeCorrente('Malattia'), primoGiorno, ultimoGiorno);
    const totImp = meseData.reduce((s, e) => s + (parseFloat(e.importo) || 0), 0);
    const nAllin = meseModuli.filter((m) => m.tipo === 'allineamento').length;
    const nRdi = meseModuli.filter((m) => m.tipo === 'rdi').length;
    const nApprM = meseModuli.filter((m) => m.tipo === 'apprezzamento').length;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Panoramica', mx, y);
    y += 6;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    const stats = [
      ['Registrazioni totali', meseData.length],
      ['Collaboratori coinvolti', nCollab],
      ['Errori', nErr],
      ['Malattie', nMal],
      ['Importo totale errori', 'CHF ' + fmtCHF(totImp)],
      ['Moduli allineamento generati', nAllin],
      ['Moduli RDI generati', nRdi],
      ['Moduli apprezzamento generati', nApprM],
    ];
    doc.autoTable({
      theme: 'grid',
      startY: y,
      margin: { left: mx, right: mx },
      body: stats.map((s) => [s[0], String(s[1])]),
      styles: { lineColor: [220, 215, 205], lineWidth: 0.15, fontSize: 9, cellPadding: 3 },
      columnStyles: { 0: { fontStyle: 'bold', cellWidth: 90 }, 1: { halign: 'center' } },
      alternateRowStyles: { fillColor: [250, 247, 242] },
    });
    y = doc.lastAutoTable.finalY + 10;
    // SEZIONE: Registrazioni
    if (sez.registrazioni && meseData.length) {
      const cc = {};
      meseData.forEach((e) => {
        cc[e.nome] = (cc[e.nome] || 0) + 1;
      });
      const top10 = Object.entries(cc)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10);
      _checkPage(30);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text('Top 10 collaboratori con più registrazioni', mx, y);
      y += 2;
      doc.autoTable({
        theme: 'grid',
        startY: y,
        margin: { left: mx, right: mx },
        head: [['Collaboratore', 'N. registrazioni']],
        body: top10.map(([n, c]) => [n, String(c)]),
        headStyles: { fillColor: [26, 18, 8], textColor: [250, 247, 242] },
        styles: { lineColor: [220, 215, 205], lineWidth: 0.15, fontSize: 9, cellPadding: 3 },
        columnStyles: { 1: { halign: 'center' } },
        alternateRowStyles: { fillColor: [250, 247, 242] },
      });
      y = doc.lastAutoTable.finalY + 10;
      // Errori per collaboratore
      const errori = meseData.filter((e) => e.tipo === nomeCorrente('Errore'));
      if (errori.length) {
        const errMap = {};
        errori.forEach((e) => {
          if (!errMap[e.nome]) errMap[e.nome] = { count: 0, tot: 0 };
          errMap[e.nome].count++;
          errMap[e.nome].tot += parseFloat(e.importo) || 0;
        });
        const errSorted = Object.entries(errMap).sort((a, b) => b[1].count - a[1].count);
        _checkPage(30);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.text('Dettaglio errori per collaboratore', mx, y);
        y += 2;
        doc.autoTable({
          theme: 'grid',
          startY: y,
          margin: { left: mx, right: mx },
          head: [['Collaboratore', 'N. errori', 'Importo totale']],
          body: errSorted.map(([n, d]) => [n, String(d.count), 'CHF ' + fmtCHF(d.tot)]),
          headStyles: { fillColor: [192, 57, 43], textColor: [255, 255, 255] },
          styles: { lineColor: [220, 215, 205], lineWidth: 0.15, fontSize: 9, cellPadding: 3 },
          columnStyles: { 1: { halign: 'center' }, 2: { halign: 'right' } },
          alternateRowStyles: { fillColor: [250, 247, 242] },
        });
        y = doc.lastAutoTable.finalY + 10;
      }
      // Malattie
      const malattie = getDatiReparto().filter(
        (e) => e.tipo === nomeCorrente('Malattia') && _contaGiorniMalattia(e, primoGiorno, ultimoGiorno),
      );
      if (malattie.length) {
        _checkPage(30);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.text('Malattie', mx, y);
        y += 2;
        const malMap = {};
        malattie.forEach((e) => {
          if (malMap[e.nome]) return;
          malMap[e.nome] = _contaTotaleMalattie(
            malattie.filter((x) => x.nome === e.nome),
            e.tipo,
            primoGiorno,
            ultimoGiorno,
          );
        });
        const malSorted = Object.entries(malMap).sort((a, b) => b[1] - a[1]);
        doc.autoTable({
          theme: 'grid',
          startY: y,
          margin: { left: mx, right: mx },
          head: [['Collaboratore', 'Giorni malattia']],
          body: malSorted.map(([n, g]) => [n, String(g)]),
          headStyles: { fillColor: [230, 126, 34], textColor: [255, 255, 255] },
          styles: { lineColor: [220, 215, 205], lineWidth: 0.15, fontSize: 9, cellPadding: 3 },
          columnStyles: { 1: { halign: 'center' } },
          alternateRowStyles: { fillColor: [250, 247, 242] },
        });
        y = doc.lastAutoTable.finalY + 10;
      }
    }
    // SEZIONE: Differenze cassa
    if (sez.differenze) {
      // le differenze di cassa sono registrazioni «Errore» del reparto Cassa con un importo (come nel
      // report settimanale): il tipo «Differenza Cassa» non esiste e la sezione non usciva mai
      const cassaEntries = _registrazioniCassa(meseData);
      if (cassaEntries.length) {
        _checkPage(30);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.text('Differenze Cassa', mx, y);
        y += 2;
        const cassaBody = cassaEntries.map((e) => [
          e.nome,
          e.data ? new Date(giornoDi(e.data) + 'T12:00:00').toLocaleDateString('it-IT') : '',
          (e.valuta || 'CHF') + ' ' + importoConSegno(e).txt,
          (e.testo || '').replace(/\s+/g, ' ').substring(0, 90),
        ]);
        doc.autoTable({
          theme: 'grid',
          startY: y,
          margin: { left: mx, right: mx },
          head: [['Collaboratore', 'Data', 'Importo', 'Descrizione']],
          body: cassaBody,
          headStyles: { fillColor: [52, 73, 94], textColor: [255, 255, 255] },
          styles: { lineColor: [220, 215, 205], lineWidth: 0.15, fontSize: 8.5, cellPadding: 3 },
          columnStyles: { 2: { halign: 'right' }, 3: { cellWidth: 60 } },
          alternateRowStyles: { fillColor: [250, 247, 242] },
        });
        y = doc.lastAutoTable.finalY + 10;
      }
    }
    // SEZIONE: Moduli
    if (sez.moduli && meseModuli.length) {
      _checkPage(30);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text('Moduli generati', mx, y);
      y += 2;
      // righe Tipo / Collaboratore / Quantita' (js/moduli.js): prima "undefined" al posto del nome
      const modBody = moduliRiepilogoRighe(meseModuli);
      if (modBody.length) {
        doc.autoTable({
          theme: 'grid',
          startY: y,
          margin: { left: mx, right: mx },
          head: [['Tipo', 'Collaboratore', 'Quantità']],
          body: modBody,
          headStyles: { fillColor: [142, 68, 173], textColor: [255, 255, 255] },
          styles: { lineColor: [220, 215, 205], lineWidth: 0.15, fontSize: 9, cellPadding: 3 },
          columnStyles: { 2: { halign: 'center' } },
          alternateRowStyles: { fillColor: [250, 247, 242] },
        });
        y = doc.lastAutoTable.finalY + 10;
      }
    }
    // SEZIONE: Costi Maison
    const _pdfMaison = getMaisonRepartoExpanded().filter(
      (r) => r.data_giornata >= primoGiorno && r.data_giornata < fineStr,
    );
    if (sez.maison && _pdfMaison.length) {
      _checkPage(30);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(0);
      doc.text('Costi Maison', mx, y);
      y += 2;
      const maisonTot = _pdfMaison.reduce((s, r) => s + parseFloat(r.costo || 0), 0);
      const maisonClienti = new Set(_pdfMaison.map((r) => r.nome)).size;
      // Summary
      doc.autoTable({
        theme: 'grid',
        startY: y,
        margin: { left: mx, right: mx },
        body: [
          ['Costo totale', 'CHF ' + fmtCHF(maisonTot)],
          ['Clienti', '' + maisonClienti],
          ['Visite totali', '' + _pdfMaison.length],
        ],
        styles: { lineColor: [220, 215, 205], lineWidth: 0.15, fontSize: 9, cellPadding: 3 },
        columnStyles: { 0: { fontStyle: 'bold', cellWidth: 90 }, 1: { halign: 'center' } },
        alternateRowStyles: { fillColor: [250, 247, 242] },
      });
      y = doc.lastAutoTable.finalY + 6;
      // Top clienti Maison
      const cliMap = {};
      _pdfMaison.forEach((r) => {
        if (!cliMap[r.nome]) cliMap[r.nome] = { costo: 0, visite: 0 };
        cliMap[r.nome].costo += parseFloat(r.costo || 0);
        cliMap[r.nome].visite++;
      });
      const topCli = Object.entries(cliMap)
        .sort((a, b) => b[1].costo - a[1].costo)
        .slice(0, 15);
      if (topCli.length) {
        _checkPage(30);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.text('Top clienti Maison per costo', mx, y);
        y += 2;
        doc.autoTable({
          theme: 'grid',
          startY: y,
          margin: { left: mx, right: mx },
          head: [['Cliente', 'Visite', 'Costo totale']],
          body: topCli.map(([n, d]) => [n, String(d.visite), 'CHF ' + fmtCHF(d.costo)]),
          headStyles: { fillColor: [139, 105, 20], textColor: [255, 255, 255] },
          styles: { lineColor: [220, 215, 205], lineWidth: 0.15, fontSize: 9, cellPadding: 3 },
          columnStyles: { 1: { halign: 'center' }, 2: { halign: 'right' } },
          alternateRowStyles: { fillColor: [250, 247, 242] },
        });
        y = doc.lastAutoTable.finalY + 10;
      }
    }
    // SEZIONE: Spese Extra
    const _pdfSpese = getSpeseReparto().filter(
      (r) => (r.data_spesa || r.created_at || '') >= primoGiorno && (r.data_spesa || r.created_at || '') < fineStr,
    );
    if (sez.spese && _pdfSpese.length) {
      _checkPage(30);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(0);
      doc.text('Spese Extra', mx, y);
      y += 2;
      const speseTot = _pdfSpese.reduce((s, r) => s + parseFloat(r.importo || 0), 0);
      const speseBody = _pdfSpese
        .sort((a, b) => (b.data_spesa || '').localeCompare(a.data_spesa || ''))
        .map((r) => [
          r.beneficiario || '',
          r.data_spesa ? new Date(r.data_spesa + 'T12:00:00').toLocaleDateString('it-IT') : '',
          (SE_TIPI_LABEL && SE_TIPI_LABEL[r.tipo]) || r.tipo || '',
          'CHF ' + fmtCHF(parseFloat(r.importo || 0)),
          (r.luogo || '').substring(0, 30),
        ]);
      doc.autoTable({
        theme: 'grid',
        startY: y,
        margin: { left: mx, right: mx },
        head: [['Beneficiario', 'Data', 'Tipo', 'Importo', 'Luogo']],
        body: speseBody,
        headStyles: { fillColor: [44, 110, 73], textColor: [255, 255, 255] },
        styles: { lineColor: [220, 215, 205], lineWidth: 0.15, fontSize: 8.5, cellPadding: 3 },
        columnStyles: { 3: { halign: 'right' } },
        alternateRowStyles: { fillColor: [250, 247, 242] },
      });
      y = doc.lastAutoTable.finalY + 4;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text('Totale Spese Extra: CHF ' + fmtCHF(speseTot), mx, y + 4);
      y += 10;
    }
    // SEZIONE: Inventario movimenti
    if (sez.inventario) {
      const invData = getInventarioReparto().filter(
        (r) =>
          (r.data_movimento || r.created_at || '') >= primoGiorno && (r.data_movimento || r.created_at || '') < fineStr,
      );
      if (invData.length) {
        _checkPage(30);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.setTextColor(0);
        doc.text('Inventario Movimenti', mx, y);
        y += 2;
        const invBody = invData
          .sort((a, b) => (b.data_movimento || '').localeCompare(a.data_movimento || ''))
          // colonne vere della tabella inventario: categoria + tipo (l articolo) e
          // movimento; la categoria con il nome eventualmente rinominato dall admin
          .map((r) => [
            invNomeCategoriaRiga(r.categoria) + (r.tipo ? ' - ' + r.tipo : ''),
            (r.movimento || '').charAt(0).toUpperCase() + (r.movimento || '').slice(1),
            String(r.quantita || 0),
            r.data_movimento ? new Date(r.data_movimento + 'T12:00:00').toLocaleDateString('it-IT') : '',
            (r.note || '').substring(0, 40),
          ]);
        doc.autoTable({
          theme: 'grid',
          startY: y,
          margin: { left: mx, right: mx },
          head: [['Articolo', 'Tipo', 'Quantità', 'Data', 'Note']],
          body: invBody,
          headStyles: { fillColor: [52, 73, 94], textColor: [255, 255, 255] },
          styles: { lineColor: [220, 215, 205], lineWidth: 0.15, fontSize: 8.5, cellPadding: 3 },
          columnStyles: { 2: { halign: 'center' } },
          alternateRowStyles: { fillColor: [250, 247, 242] },
        });
        y = doc.lastAutoTable.finalY + 10;
      }
    }
    // SEZIONE: Statistiche riepilogative
    if (sez.statistiche && meseData.length) {
      _checkPage(30);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(0);
      doc.text('Statistiche per tipo di evento', mx, y);
      y += 2;
      const tipoCount = {};
      meseData.forEach((e) => {
        tipoCount[e.tipo] = (tipoCount[e.tipo] || 0) + 1;
      });
      const tipoSorted = Object.entries(tipoCount).sort((a, b) => b[1] - a[1]);
      doc.autoTable({
        theme: 'grid',
        startY: y,
        margin: { left: mx, right: mx },
        head: [['Tipo evento', 'Conteggio', 'Percentuale']],
        body: tipoSorted.map(([t, c]) => [t, String(c), ((c / meseData.length) * 100).toFixed(1) + '%']),
        headStyles: { fillColor: [26, 18, 8], textColor: [250, 247, 242] },
        styles: { lineColor: [220, 215, 205], lineWidth: 0.15, fontSize: 9, cellPadding: 3 },
        columnStyles: { 1: { halign: 'center' }, 2: { halign: 'center' } },
        alternateRowStyles: { fillColor: [250, 247, 242] },
      });
      y = doc.lastAutoTable.finalY + 8;
      // Distribuzione per giorno della settimana
      const giorniNome = ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab'];
      const giorniCount = [0, 0, 0, 0, 0, 0, 0];
      meseData.forEach((e) => {
        if (e.data) {
          const d = new Date(giornoDi(e.data) + 'T12:00:00');
          giorniCount[d.getDay()]++;
        }
      });
      _checkPage(30);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text('Distribuzione per giorno della settimana', mx, y);
      y += 2;
      doc.autoTable({
        theme: 'grid',
        startY: y,
        margin: { left: mx, right: mx },
        head: [giorniNome],
        body: [giorniCount.map(String)],
        headStyles: { fillColor: [26, 18, 8], textColor: [250, 247, 242] },
        styles: { lineColor: [220, 215, 205], lineWidth: 0.15, fontSize: 9, cellPadding: 3, halign: 'center' },
        alternateRowStyles: { fillColor: [250, 247, 242] },
      });
      y = doc.lastAutoTable.finalY + 10;
    }
    // Footer
    const tp = doc.internal.getNumberOfPages();
    for (let i = 1; i <= tp; i++) {
      doc.setPage(i);
      doc.setFontSize(7);
      doc.setTextColor(150);
      doc.text(identita().azienda + ' · Riepilogo ' + meseName + ' · Pag. ' + i + '/' + tp, mx, ph - 8);
    }
    mostraPdfPreview(doc, 'Riepilogo_' + meseName.replace(/\s/g, '_') + '.pdf', 'Riepilogo ' + meseName);
  } catch (e) {
    console.error(e);
    toast('Errore generazione PDF: ' + e.message);
  }
}

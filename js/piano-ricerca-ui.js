/**
 * Diario Collaboratori · Casino Lugano SA
 * © 2026 Suisse Prestige Sagl, Via Rinaldo Simen 18, 6900 Lugano, Svizzera. Tutti i diritti riservati.
 * Uso consentito solo con licenza (vedi il file LICENZA).
 * File: piano-ricerca-ui.js
 *
 * COLLEGAMENTO fra il piano del mese e il motore di ricerca (piano-ricerca.js).
 * Prepara il problema con le STESSE regole del programma:
 *  - chi puo fare quale turno: _pianoIdoneoStatico (lo stesso criterio della bozza);
 *  - le regole di ogni persona e fra persone: _pianoViolazioniPersona e
 *    _pianoViolazioniGruppi (le stesse di "Valida regole");
 *  - quali celle si possono cambiare: solo quelle generate da una bozza e i giorni
 *    vuoti, nei giorni aperti. Mai vacanze, malattie, celle protette o bloccate,
 *    inserimenti a mano, giorni passati in un altro settore.
 * Alla fine il risultato si controlla con "Valida regole" vero: se ci fossero piu
 * violazioni o piu posti scoperti di prima, non si usa (non puo peggiorare).
 */

// pesi del punteggio: una regola violata pesa piu di un posto scoperto (la ricerca
// non scambia mai una regola per una copertura), le ore fuori tolleranza meno,
// la distanza dall obiettivo di ore pochissimo (serve solo a distribuire meglio)
// (una regola pesa piu di tutti i posti che si potrebbero coprire violandola);
// ore SOPRA il massimo contano come una regola (la bozza non le supera mai), ore
// SOTTO il minimo meno (coprire i posti le fa salire)
// QUALITA (regole equilibrio_livelli e minimo_competenza_giorno: forti in ogni fascia, livello
// medio, competenze per fascia): sono preferenze di organizzazione, non regole. Prima pesavano
// 20.000 per fascia come una regola vera: Migliora scopriva un posto (300) pur di aggiustare
// un livello medio. Ora 150: meno di un posto scoperto (300, fino a 1.500 se raro), cosi un
// posto non si scambia mai per una fascia piu equilibrata; piu delle ore verso l obiettivo
// (2 all ora: un turno spostato = 16) e dell equita delle notti, cosi a parita di posti una
// fascia equilibrata vince.
// RISERVATO: un posto riservato (turno PRINCIPALE di poche funzioni, es. le Z dei Supervisor
// o i 21/81/911 dei SUP dei Tavoli) scoperto pesa 30.000 in piu: sopra ogni altra regola
// (20.000) e sotto la legge (60.000): si copre a costo di un altra regola, mai violando la
// legge. In piu e un vincolo duro: il risultato non scopre piu posti riservati di prima.
// NOTTI: equita delle notti fra persone comparabili (stessa funzione), 3 punti per ogni
// (punto percentuale di scarto)^2 / 100: spostare una persona da +30 a +25 punti sopra la
// media vale ~8, come 4 ore verso l obiettivo; mai quanto un posto o una regola. Si cambia
// con l impostazione del piano equita_notti_peso (0 = spenta).
// VINCOLI (v450): il risultato non puo avere piu regole di legge di prima, tipo per tipo, ne
// piu regole vere in tutto, piu posti scoperti, riservati o doppioni (RICERCA_VINCOLI, gli
// stessi per il motore e per il controllo finale). La ricerca puo attraversare piani fuori
// dai vincoli, ma restituisce il migliore che li rispetta; SFORO: ogni unita fuori dai
// vincoli costa fino a 1.000.000 di punti, che crescono con la ricerca (0 all inizio, pieni
// alla fine), e dal 30% della ricerca uno stato fuori dai vincoli si lascia per il migliore
// ammesso: cosi la ricerca lavora fra i piani applicabili (prima finiva su un piano con 13
// scoperti e una legge in piu, scartato tutto: restavano 41 scoperti).
// SABATO OLTRE LE 23 A CHI E INDIETRO con le domeniche (decisione del titolare 15/10/2026):
// 290 per ogni domenica persa (16/10/2026: era 250; online 11 -> 26 sabati per coprire posti
// del sabato sera: ora quasi quanto un posto, si da il sabato tardi solo se il posto e raro o
// se coprirlo porta anche altro guadagno). Meno di un posto scoperto (300, fino a 1.500 se raro, e i
// riservati 30.000 in piu): un posto non resta mai scoperto per salvare la domenica, ma a
// parita di posti coperti Migliora sposta il sabato tardi a un collega. Piu delle ore sotto il
// minimo (200), della qualita (150), dei buchi nei blocchi (60) e delle ore verso l obiettivo
// (2 all ora: un turno spostato = 16), che da sole non valgono la domenica di chi e indietro.
// Quando la domenica manca anche per legge (a fine anno non si recupera piu) resta la legge
// (60.000 per domenica). Con "consenti in caso di copertura" = No pesa come una regola e non
// puo aumentare (vincolo).
const RICERCA_PESI = {
  legge: 60000,
  regola: 20000,
  qualita: 150,
  qualitaTurni: 250,
  sabatoTardi: 290,
  blocchiRicerca: 0,
  turnoPreferito: 40,
  riposoLungo: 40,
  // turno "solo se serve" per la persona (Turni consentiti, 23/10/2026): alto ma sotto il posto
  // scoperto (300): Migliora lo tiene solo se senza di lei il posto resta scoperto
  soloSeServe: 250,
  riservato: 30000,
  oreSotto: 200,
  scoperto: 300,
  oraObiettivo: 2,
  notti: 3,
  sforo: 1000000,
};
// iterazioni al minuto del tempo scelto (circa un minuto su un PC d ufficio, novembre Slots:
// ~700 al secondo). La ricerca conta le iterazioni, non i secondi: con lo stesso seme e lo
// stesso piano di partenza il risultato e identico. Il tempo resta un freno (al massimo il
// doppio di quello scelto): su un PC lento si ferma prima e lo dice (risultato non ripetibile).
const RICERCA_ITER_MINUTO = 42000;
const RICERCA_TEMPO_FRENO = 2;
// parte della barra per la ricerca; il resto per i ritocchi finali (misurato: circa un terzo del tempo)
const RICERCA_PARTE_CERCA = 0.7;
// REGOLE DI LEGGE e di riposo: non possono mai aumentare (riposo minimo fra due
// turni, giorni consecutivi, riposo singolo dopo 4 giorni, ore della settimana,
// riposo attorno alla domenica). Con lo stesso peso la preferenza "giorni a
// settimana": Migliora non la scambia con un'altra regola per coprire un posto
// ORDINE DI IMPORTANZA fra le regole di legge (decisione del titolare 08/10/2026): prima
// le domeniche libere dell anno, poi il riposo di 11 ore, poi le 36 ore della settimana,
// poi le altre. Se Migliora deve scegliere, sacrifica per ultima la piu importante.
function _ricercaPesoOrdine(msg) {
  const m = String(msg || '');
  if (/domenica libera:/.test(m)) return 2;
  if (/di riposo dopo/.test(m)) return 1.5;
  if (/domenica .*lavorata|riposo di .* ore/.test(m)) return 1.2;
  return 1;
}
// regole di QUALITA fra persone (equilibrio_livelli, minimo_competenza_giorno): peso proprio
function _ricercaRegolaDiQualita(msg) {
  const m = String(msg || '');
  return (
    /^giorno \d+, .*: .*(di livello L\d+ o più \(minimo|livello medio )/.test(m) ||
    /^giorno \d+: servono \d+ con /.test(m) ||
    // Fase 2 Tavoli (19/11/2026): massimo con una competenza e weekend liberi, se possibile
    /^giorno \d+: al massimo \d+ con /.test(m) ||
    /^giorno \d+: weekend liberi \d+ /.test(m)
  );
}
// TURNO DI NOTTE per l equita: finisce dopo la mezzanotte, alle 2 o piu tardi (ai Tavoli quasi
// tutti i turni sono di tipo NOTTURNO, anche il 14-23:45: il tipo non distingue la notte vera)
function _ricercaTurnoDiNotte(t) {
  if (!t || !t.ora_inizio || !t.ora_fine) return false;
  const i = _pianoOra(String(t.ora_inizio).substring(0, 5));
  const f = _pianoOra(String(t.ora_fine).substring(0, 5));
  return i != null && f != null && f < i && f >= 2;
}
// peso di un insieme di violazioni fra persone (regole e qualita)
function _ricercaPesoGruppi(viol) {
  let c = 0;
  viol.forEach((v) => (c += _ricercaPuntiDi(v.msg)));
  return c;
}
function _ricercaRegolaDiLegge(msg) {
  return /di riposo dopo|giorni lavorativi consecutivi|riposo singolo dopo|lavorate nella settimana|domenica .*lavorata|domenica libera:|riposo di .* ore|preferenza: massimo \d+ a settimana/.test(
    String(msg || ''),
  );
}
// TIPO DI UNA VIOLAZIONE, UNA SOLA DEFINIZIONE per il punteggio della ricerca, i vincoli del
// motore e il controllo finale (v450): oreSotto (ore del mese sotto il minimo), qualita
// (livelli, competenze per fascia), legge_dom (domeniche libere dell anno), legge_riposo
// (riposo di 11 ore), legge_sett (riposo attorno alla domenica), legge_altre (giorni di
// fila, 4+1+1, ore della settimana, giorni a settimana), regola (tutte le altre).
function _ricercaTipoViolazione(msg) {
  const m = String(msg || '');
  if (/ SOTTO il minimo /.test(m)) return 'oreSotto';
  // ORE DEL MESE OLTRE IL MASSIMO (23/10/2026): un vincolo a parte, come nella bozza (candidatoOk
  // non supera mai il massimo). Prima contava fra le altre regole e Migliora portava 3 persone
  // oltre il massimo di novembre Slots mentre altre regole scendevano
  if (/ SOPRA il massimo /.test(m)) return 'oreSopra';
  if (_ricercaSabatoTardi(m)) return 'sabato_tardi';
  if (_ricercaLimiteGruppo(m)) return 'limite_gruppo';
  if (_ricercaRegolaDiQualita(m)) return 'qualita';
  if (_ricercaRegolaDiLegge(m)) {
    const o = _ricercaPesoOrdine(m);
    return o >= 2 ? 'legge_dom' : o >= 1.5 ? 'legge_riposo' : o > 1 ? 'legge_sett' : 'legge_altre';
  }
  return 'regola';
}
// avviso del sabato oltre le 23 a chi e indietro con le domeniche (_pianoTestoSabatoTardi)
function _ricercaSabatoTardi(msg) {
  return /^lavora sab \S+ (fino alle \S+|oltre le 23): perde la domenica \d+ /.test(String(msg || ''));
}
// LIMITI DI UNA FUNZIONE IN UN AREA (regole di gruppo "massimo di una funzione al giorno" e
// "al mese, a testa"; decisione del titolare 15/10/2026): un limite configurato non si supera
// per coprire un posto (al massimo il posto resta scoperto e si vede). Prima pesavano come le
// altre regole e il loro numero poteva crescere se altre regole scendevano (Migliora dava 4-5
// turni 9 al BO allo stesso Supervisor, "Altre regole violate 10 -> 7"): ora un vincolo a parte
function _ricercaLimiteGruppo(msg) {
  const m = String(msg || '');
  return (
    /^più di \d+ \S+ nel gruppo \S+ lo stesso giorno$/.test(m) || / nel gruppo \S+ nel mese \(max \d+ a testa /.test(m)
  );
}
// "consenti in caso di copertura" (scheda Regole): con No il sabato tardi e un vincolo
function _ricercaSabatoCopertura() {
  return typeof _pianoDomSabatoParam !== 'function' || _pianoDomSabatoParam().copertura;
}
const RICERCA_TIPI_LEGGE = ['legge_dom', 'legge_riposo', 'legge_sett', 'legge_altre'];
// VINCOLI DI MIGLIORA (motore e controllo finale, la stessa lista): per ogni tipo di regola
// di legge le segnalazioni non aumentano (una domenica libera non si scambia con un riposo di
// 11 ore, ne il contrario); le DOMENICHE LIBERE MANCANTI in tutto non aumentano; le regole
// vere tutte insieme (legge + altre regole) non aumentano. Si conta per tipo e non per
// persona: una violazione puo passare da un collega a un altro, il numero no.
// Prima il controllo finale guardava solo il totale delle leggi e il motore nessuna: il
// migliore della ricerca poteva avere una legge in piu e veniva scartato tutto.
const RICERCA_VINCOLI = RICERCA_TIPI_LEGGE.map((k) => [k]).concat([
  ['legge_dom_mancanti'],
  ['limite_gruppo'],
  ['oreSopra'],
  RICERCA_TIPI_LEGGE.concat(['regola', 'limite_gruppo', 'oreSopra']),
]);
// i vincoli di adesso: con "consenti in caso di copertura" = No anche i sabati oltre le 23 a
// chi e indietro non possono aumentare
function _ricercaVincoli() {
  return _ricercaSabatoCopertura() ? RICERCA_VINCOLI : RICERCA_VINCOLI.concat([['sabato_tardi']]);
}
// DOMENICHE LIBERE MANCANTI in una segnalazione (attese - avute; 0 se non e una domenica
// libera): chi e gia indietro e ne perde un altra peggiora. Prima contava solo SE una persona
// era indietro: Migliora toglieva una domenica libera a chi era gia sotto (Andrea Morandini da
// 2 a 1) senza che ne il punteggio ne il controllo finale lo vedessero.
function _ricercaDomMancanti(msg) {
  const m = /domenica libera: (\d+) nell anno su (\d+) attese/.exec(String(msg || ''));
  return m ? Math.max(1, parseInt(m[2], 10) - parseInt(m[1], 10)) : 0;
}
// violazioni contate per tipo: { legge_dom: n, legge_dom_mancanti: domeniche, legge_riposo: n,
// ..., regola: n, qualita: n, oreSotto: n }
function _ricercaContiDi(viol) {
  const c = {};
  (viol || []).forEach((v) => {
    const k = _ricercaTipoViolazione(v.msg);
    c[k] = (c[k] || 0) + 1;
    const dm = _ricercaDomMancanti(v.msg);
    if (dm) c.legge_dom_mancanti = (c.legge_dom_mancanti || 0) + dm;
  });
  return c;
}
// punti di una violazione nel punteggio della ricerca (priorita: legge > riservati > regole >
// scoperti > ore; qualita sotto un posto scoperto)
function _ricercaPuntiDi(msg) {
  const k = _ricercaTipoViolazione(msg);
  if (k === 'oreSotto') return RICERCA_PESI.oreSotto;
  // minimo con una competenza SU CERTI TURNI (es. accoglienza su S5): quasi un posto (16/10/2026)
  if (k === 'qualita') {
    const s = String(msg || '');
    const base = / su [A-Z0-9*, ]+ \(trovati \d+\)$/.test(s) ? RICERCA_PESI.qualitaTurni : RICERCA_PESI.qualita;
    // massimo e weekend liberi (Fase 2): pesano per ogni persona in piu del massimo
    const mx =
      /: al massimo (\d+) con .*\(trovati (\d+)\)$/.exec(s) ||
      /weekend liberi \d+ \(al massimo (\d+) .*trovati (\d+)\)$/.exec(s);
    if (mx) return base * Math.max(1, parseInt(mx[2], 10) - parseInt(mx[1], 10));
    return base;
  }
  if (k === 'regola' || k === 'limite_gruppo' || k === 'oreSopra') return RICERCA_PESI.regola;
  if (k === 'sabato_tardi') return _ricercaSabatoCopertura() ? RICERCA_PESI.sabatoTardi : RICERCA_PESI.regola;
  // le domeniche libere: per ogni domenica mancante
  return RICERCA_PESI.legge * _ricercaPesoOrdine(msg) * Math.max(1, _ricercaDomMancanti(msg));
}
// VINCOLI ROTTI fra due misure ufficiali (_ricercaMisuraUfficiale): [] = il risultato si puo
// usare. Stessi vincoli del motore (RICERCA_VINCOLI) piu posti scoperti, riservati e persone
// oltre il fabbisogno (eccesso: dal motore, { prima, dopo })
function _ricercaVincoliRotti(prima, dopo, eccesso) {
  const rotti = [];
  const somma = (c, g) => g.reduce((t, k) => t + ((c || {})[k] || 0), 0);
  const NOMI = {
    legge_dom: 'persone indietro con le domeniche libere',
    legge_dom_mancanti: 'domeniche libere mancanti',
    legge_riposo: 'riposo minimo fra due turni',
    legge_sett: 'riposo attorno alla domenica',
    legge_altre: 'altre regole di legge',
    sabato_tardi: 'sabati oltre le 23 a chi è indietro con le domeniche',
    limite_gruppo: 'limiti di una funzione in un’area (al giorno, al mese a testa)',
    oreSopra: 'persone oltre il massimo di ore del mese',
  };
  _ricercaVincoli().forEach((g) => {
    const a = somma(prima.conti, g);
    const b = somma(dopo.conti, g);
    if (b > a) rotti.push((g.length === 1 ? NOMI[g[0]] || g[0] : 'regole violate in tutto') + ' ' + a + ' → ' + b);
  });
  if (dopo.scoperti > prima.scoperti) rotti.push('posti scoperti ' + prima.scoperti + ' → ' + dopo.scoperti);
  if (dopo.riservati > prima.riservati) rotti.push('posti riservati ' + prima.riservati + ' → ' + dopo.riservati);
  if (eccesso && eccesso.dopo > eccesso.prima) rotti.push('doppioni ' + eccesso.prima + ' → ' + eccesso.dopo);
  return rotti;
}

// prepara il problema del mese aperto (settore del piano). Ritorna { problema, ... }
// opz.estesa: anche i turni inseriti a mano si possono spostare (proposte su un
// piano gia sistemato, con il peso dei cambi); mai assenze, blocchi, giorni chiusi.
// opz.giorni: Set di date: solo in quei giorni si possono cambiare celle (formazioni:
// i giorni della formazione e quelli accanto, per i riposi).
// opz.giorniPersona: { nome: Set di date } giorni in piu per alcune persone (formatore e
// allievo: la settimana prima e dopo, per giorni di fila, ore della settimana e riposi).
// opz.soloNuoviBuchi: un posto conta come scoperto solo se la modifica lo lascia
// scoperto; i buchi che c erano gia non si cercano di coprire.
// opz.soloPeggioramenti: ogni persona, giorno e mese parte dal suo punteggio di oggi e
// conta solo quello che peggiora (non si correggono le violazioni gia presenti:
// per quello c e Migliora la bozza).
// opz.fissi: { nome: { dstr: codice } } celle obbligate (formazioni); un codice che
// comincia con ~ e il turno dell allievo: conta per le sue regole e ore, ma non
// copre un posto del fabbisogno (l allievo e in piu).
async function _ricercaPrepara(opz) {
  opz = opz || {};
  const ym = _pianoMeseSel;
  const rep = _pianoReparto();
  await _pianoCaricaDomAnno(ym, rep).catch(() => {}); // domeniche libere nell anno (Valida)
  const nGiorni = _pianoUltimoGiorno(ym);
  const da = ym + '-01';
  const a = ym + '-' + String(nGiorni).padStart(2, '0');
  const dstrDi = (g) => ym + '-' + String(g).padStart(2, '0');
  // stato del mese con le celle degli altri settori e le settimane a cavallo
  _pianoRighe = await _pianoCaricaMeseSettore(da, a, rep);
  const [fabbRighe, storia] = await Promise.all([
    secGet('piano_fabbisogni?data=gte.' + da + '&data=lte.' + a + '&reparto_dip=eq.' + rep + '&limit=3000'),
    secGet('piano?data=lt.' + da + '&reparto_dip=eq.' + rep + '&order=data.desc&limit=20000'),
  ]);
  // storia per l idoneita: i gruppi gia fatti (come la bozza)
  const idoneita = {};
  (storia || []).concat(_pianoRighe).forEach((r) => {
    const t = _pianoTurnoInfo(r.codice);
    if (t) (idoneita[r.collaboratore] = idoneita[r.collaboratore] || new Set()).add(t.gruppo);
  });
  // chi partecipa: i collaboratori del settore (chi copre da un altro settore resta com e)
  const nomi = collaboratoriCache
    .filter((c) => c.attivo !== false && _pianoAppartieneAlReparto(c) && !_pianoCoperturaCfg(c) && !c.turni_solo_a_mano)
    .map((c) => c.nome);
  // GIORNI CHE SI POSSONO CAMBIARE: solo da domani in poi (controllo 05.10: Migliora
  // cambiava 23 celle di oggi, turni gia finiti o in corso, e i giorni passati quando un
  // giorno era sbloccato). Oggi e il passato restano come sono; il blocco dei giorni
  // chiusi vale in piu per le modifiche a mano
  const oggi = oggiLocale();
  const giorniAperti = [];
  for (let g = 1; g <= nGiorni; g++) {
    const d = dstrDi(g);
    if (d <= oggi) continue;
    if (!(_pianoGiornoBloccato(d) && !_pianoGiornoSbloccato(d))) giorniAperti.push(d);
  }
  const assenze = Object.assign({}, _pianoMalattieMese(ym), _pianoCnpMese(ym), _pianoFineMese(ym), _pianoNdMese(ym));
  // celle originali per persona e giorno
  const righeDi = {}; // nome|dstr -> [righe]
  _pianoRighe.forEach((r) => {
    const k = r.collaboratore + '|' + String(r.data).substring(0, 10);
    (righeDi[k] = righeDi[k] || []).push(r);
  });
  const bordoDi = {};
  (window._pianoRigheBordo || []).forEach((r) => (bordoDi[r.collaboratore] = bordoDi[r.collaboratore] || []).push(r));
  // celle che la ricerca puo cambiare
  const turniSettore = new Set(_pianoTurniReparto().map((t) => t.codice));
  // C DI RIEMPIMENTO: la bozza segna i giorni di riposo con una C generata (non
  // protetta). Sono riposi della bozza, quindi spostabili; le C protette (congedi
  // legati alle vacanze, inserite a mano) restano come sono
  // opz.cMobili (correzioni dopo l import): anche i C del file, senza nota e senza
  // blocco, sono riposi che si possono spostare; un riposo si scrive come C
  // opz.cMobiliPer (Set di nomi): i C del file si spostano solo per queste persone
  // (chi ha l errore), mai quelli dei colleghi
  // il congedo del compleanno e le celle con motivo sono riservati (_pianoCellaRiservata):
  // mai spostati (prima la C del compleanno, generata e non protetta, poteva diventare turno)
  const riempimento = (r) =>
    r.codice === 'C' &&
    !_pianoCellaRiservata(r) &&
    ((r.generato && !r.protetto) ||
      (opz.cMobili && !String(r.commento || '').trim() && (!opz.cMobiliPer || opz.cMobiliPer.has(r.collaboratore))));
  const conRiempimento = !!opz.cMobili || _pianoRighe.some((r) => (r.reparto_dip || 'slots') === rep && riempimento(r));
  const apertiSet = new Set(giorniAperti);
  const mobile = {};
  nomi.forEach((n) => {
    const info = _pianoCollabInfo(n) || {};
    giorniAperti.forEach((d) => {
      if (opz.giorni && !opz.giorni.has(d) && !(opz.giorniPersona && (opz.giorniPersona[n] || new Set()).has(d)))
        return;
      if (assenze[n + '|' + d]) return;
      if (info.data_assunzione && d < String(info.data_assunzione).substring(0, 10)) return;
      const rr = righeDi[n + '|' + d] || [];
      if (!rr.length) {
        // correzioni mirate: un giorno vuoto si riempie solo per chi ha l errore
        if (!opz.cMobiliPer || opz.cMobiliPer.has(n)) mobile[n + '|' + d] = true;
        return;
      }
      if (rr.length > 1) return;
      const r = rr[0];
      if (!_pianoCopreQui(r)) return; // giorno passato in un altro settore
      if (_pianoCellaRiservata(r)) return;
      // celle di una formazione gia nel piano (allievo e formatore): non si spostano, neanche
      // con la ricerca estesa (prima una formazione nuova poteva togliere il formatore a un altra)
      if (/^FORMAZIONE /.test(String(r.commento || ''))) return;
      if (!opz.estesa && (!r.generato || r.protetto)) return;
      if (r.codice === 'WD' || turniSettore.has(r.codice) || riempimento(r)) mobile[n + '|' + d] = true;
    });
  });
  // le celle obbligate (formazioni) sono sempre della ricerca (controllate prima)
  Object.keys(opz.fissi || {}).forEach((n) =>
    Object.keys(opz.fissi[n]).forEach((d) => {
      if (nomi.includes(n)) mobile[n + '|' + d] = true;
    }),
  );
  // stato di partenza: i codici delle celle mobili ('' = riposo); le altre celle
  // entrano con un segno, cosi non contano per il fabbisogno del settore
  const stato = {};
  nomi.forEach((n) => {
    stato[n] = {};
    for (let g = 1; g <= nGiorni; g++) {
      const d = dstrDi(g);
      const rr = righeDi[n + '|' + d] || [];
      if (mobile[n + '|' + d]) stato[n][d] = rr.length && !riempimento(rr[0]) ? rr[0].codice : '';
      // allievo in formazione: segno ~ (in piu, non copre il fabbisogno, come nelle proposte)
      else if (rr.length)
        stato[n][d] = (!_pianoCopreQui(rr[0]) ? '#' : _pianoCellaAllievo(rr[0]) ? '~' : '') + rr[0].codice;
    }
  });
  // fabbisogno, tolti i posti gia coperti da chi non partecipa (coperture da altri settori)
  const fabbisogno = {};
  // posti SE POSSIBILE sopra il fabbisogno (quantita_extra, Fase 2 Tavoli 19/11/2026): non sono
  // scoperti ne doppioni; un posto vuoto costa poco (pesoDesiderato del motore)
  const fabbisognoExtra = {};
  (fabbRighe || []).forEach((f) => {
    const d = String(f.data).substring(0, 10);
    if (!apertiSet.has(d)) return;
    const q = parseInt(f.quantita) || 0;
    if (q) (fabbisogno[d] = fabbisogno[d] || {})[f.turno_codice] = q;
    const qx = opz.soloNuoviBuchi ? 0 : parseInt(f.quantita_extra) || 0;
    if (qx > 0) (fabbisognoExtra[d] = fabbisognoExtra[d] || {})[f.turno_codice] = qx;
  });
  const nomiSet = new Set(nomi);
  _pianoRighe.forEach((r) => {
    const d = String(r.data).substring(0, 10);
    if (nomiSet.has(r.collaboratore) || !fabbisogno[d] || !fabbisogno[d][r.codice] || !_pianoCopreFabbisogno(r)) return;
    fabbisogno[d][r.codice] = Math.max(0, fabbisogno[d][r.codice] - 1);
  });
  // solo i buchi nuovi: il fabbisogno non supera quanti posti sono coperti oggi
  if (opz.soloNuoviBuchi) {
    const oggiCoperti = {};
    _pianoRighe.forEach((r) => {
      if (!_pianoCopreFabbisogno(r)) return;
      const k = String(r.data).substring(0, 10) + '|' + r.codice;
      oggiCoperti[k] = (oggiCoperti[k] || 0) + 1;
    });
    Object.keys(fabbisogno).forEach((d) =>
      Object.keys(fabbisogno[d]).forEach((c) => {
        // i posti coperti da chi non partecipa sono gia stati tolti sopra
        const esterni = _pianoRighe.filter(
          (r) =>
            !nomiSet.has(r.collaboratore) && String(r.data).startsWith(d) && r.codice === c && _pianoCopreFabbisogno(r),
        ).length;
        fabbisogno[d][c] = Math.min(fabbisogno[d][c], Math.max(0, (oggiCoperti[d + '|' + c] || 0) - esterni));
      }),
    );
  }
  // chi puo fare cosa, giorno per giorno: i turni che servono quel giorno e per cui
  // la persona e idonea (stesso criterio della bozza), piu il riposo
  const turnoInfoDi = {};
  _pianoTurniReparto().forEach((t) => (turnoInfoDi[t.codice] = t));
  const _ammessiMemo = {};
  // ultimo giorno di lavoro prima delle vacanze (regola diurno_prima_vacanza): niente notturni,
  // come nella bozza (dopo d solo C e poi la V)
  const diurnoPreV = _pianoRegolaVal('diurno_prima_vacanza') === 'TRUE';
  // codice fisso della cella (le C attorno alle vacanze sono protette; le C di riempimento no)
  const codFisso = (n, d) => {
    const r = (righeDi[n + '|' + d] || [])[0];
    if (!r) return '';
    const c = String(r.codice || '').toUpperCase();
    return c === 'C' && !r.protetto ? '' : c;
  };
  const vacOltre = await _pianoCaricaVacOltre(ym).catch(() => new Set());
  const primaDelleVacanze = (n, d) => {
    const x = new Date(d + 'T12:00:00');
    for (let k = 0; k < 8; k++) {
      x.setDate(x.getDate() + 1);
      const dx = dataLocaleISO(x);
      const c = codFisso(n, dx);
      if (c === 'V' || vacOltre.has(n + '|' + dx)) return true;
      if (!_pianoRiposoPrimaV(c)) return false;
    }
    return false;
  };
  const ammessi = (n, d) => {
    const km = n + '|' + d;
    if (_ammessiMemo[km]) return _ammessiMemo[km].slice();
    const dow = new Date(d + 'T12:00:00').getDay();
    const wd = (righeDi[n + '|' + d] || [])[0];
    const isWd = wd && wd.codice === 'WD';
    const codiciGiorno = [...new Set(Object.keys(fabbisogno[d] || {}).concat(Object.keys(fabbisognoExtra[d] || {})))];
    const out = codiciGiorno.filter((c) => {
      const t = turnoInfoDi[c];
      if (!t) return false;
      if (isWd && t.tipo === 'NOTTURNO') return false; // WD = qui deve lavorare di giorno
      if (diurnoPreV && t.tipo === 'NOTTURNO' && primaDelleVacanze(n, d)) return false;
      return _pianoIdoneoStatico(n, t, dow, idoneita, d);
    });
    out.push(isWd ? 'WD' : '');
    _ammessiMemo[km] = out;
    return out.slice();
  };
  // POSTI RISERVATI: un turno del fabbisogno che possono fare solo persone che lo hanno fra i
  // turni PRINCIPALI della loro funzione (stesso criterio della bozza, postoRiservato)
  const tipoPrincipale = (n, c, d) =>
    (_pianoMappFunzione((_pianoCollabInfo(n, d) || {}).funzione) || []).some(
      (v) => v.turno_codice === c && v.tipo === 'PRINCIPALE',
    );
  const riservati = {};
  Object.keys(fabbisogno).forEach((d) =>
    Object.keys(fabbisogno[d]).forEach((c) => {
      if (!(fabbisogno[d][c] > 0)) return;
      const chi = nomi.filter((n) => (stato[n] || {})[d] === c || ammessi(n, d).includes(c));
      if (chi.length && chi.every((n) => tipoPrincipale(n, c, d))) (riservati[d] = riservati[d] || {})[c] = true;
    }),
  );
  // EQUITA DELLE NOTTI: 1 turno di notte, 0 turno di giorno, null altro (riposo, assenze, altri
  // settori, l allievo in formazione); gruppo = funzione, solo chi puo fare turni di notte
  const tipoNotte = (c) => {
    if (!c || c[0] === '#' || c[0] === '~') return null;
    const t = turnoInfoDi[c];
    if (!t) return null;
    return _ricercaTurnoDiNotte(t) ? 1 : 0;
  };
  const gruppoEquita = (n) => {
    const info = _pianoCollabInfo(n) || {};
    if (_pianoCoperturaCfg(info)) return null;
    if (!giorniAperti.some((d) => ammessi(n, d).some((c) => tipoNotte(c) === 1))) return null;
    return String(info.funzione || '-').toUpperCase();
  };
  // TURNO PREFERITO ("Preferisce", sigle turno_preferito_sigle, 23/10/2026): chi lo preferisce non
  // lo perde per un cambio senza motivo, ma nemmeno lo fa tutto il mese. Quanti al mese: come nei
  // mesi passati (media e scarto della storia, es. 3-13 L1 al mese -> da 4 a 10); fuori costa
  // RICERCA_PESI.turnoPreferito per turno (sotto un buco nei blocchi, un posto e ogni regola)
  const prefRange = _ricercaPreferitoRange(nomi, storia || [], ym);
  // STILE dei piani fatti a mano e correzioni accettate (js/piano-impara.js): solo preferenze
  await pianoImparatoCarica();
  const stileDi = _pianoStile(storia, _pianoStoriaFino(ym), (c) => !!_pianoTurnoInfo(c));
  const imparatoDi = _pianoImparatoPerNome(rep);
  // REGOLE della persona, con lo stesso controllo di "Valida regole"
  const ctx = _pianoCtxViolazioni(ym);
  const obiettivo = {};
  await _pianoAggiornaYtd(nomi);
  await _pianoCaricaOreMese(ym);
  nomi.forEach((n) => {
    const lim = _pianoLimitiOre(n, nGiorni);
    obiettivo[n] = lim.obiettivo != null ? lim.obiettivo : null;
  });
  const righePersona = (n, mappa) => {
    const out = [];
    for (let g = 1; g <= nGiorni; g++) {
      const d = dstrDi(g);
      if (mobile[n + '|' + d]) {
        // riposo: la C di riempimento come la scrive la bozza
        let c = mappa[d] || (conRiempimento ? 'C' : '');
        if (c && c[0] === '~') c = c.slice(1); // turno dell allievo in formazione
        if (c) out.push({ collaboratore: n, data: d, codice: c, reparto_dip: rep, generato: true, protetto: false });
      } else (righeDi[n + '|' + d] || []).forEach((r) => out.push(r));
    }
    return out;
  };
  const dettaglioPersona = (n, mappa) => {
    const mese = righePersona(n, mappa);
    return _pianoViolazioniPersona(n, mese, mese.concat(bordoDi[n] || []), ctx);
  };
  // costo della persona e violazioni per tipo (stessi tipi del controllo finale)
  // BLOCCHI COMPATTI (v453, qualita del piano, piano-genera.js): ogni buco costa il peso della
  // regola (60): meno di un posto coperto, nessun vincolo. Prima nessun costo: le mosse
  // "gratis" spostavano giorni a caso e Migliora spezzava i blocchi della bozza
  // STORIA: v453-v457 i buchi contano solo nella rifinitura finale (con il peso nella ricerca
  // restavano posti scoperti in piu). Prova del titolare online 16/10/2026, novembre Slots: buchi
  // 111 -> 153. Decisione del titolare: via di mezzo, al massimo +2 scoperti al mese sulla v457.
  // Misura diario3, Migliora 1 minuto, 3 semi (scoperti / buchi; v457 nov 24,7 / 122, dic 5 / 111):
  //   peso pieno nella ricerca, bozza nuova       nov 30,3 / 96   dic 9,3 / 74
  //   un quarto, bozza nuova                      nov 27,3 / 111  dic 9,3 / 90
  //   un quarto, bozza v457                       nov 30,7 / 121  dic 6 / 97
  //   meta, bozza v457                            nov 32 / 112    dic 6,7 / 103
  //   zero (solo rifinitura), bozza nuova SCELTO  nov 26,7 / 115  dic 7,7 / 105
  //   zero, bozza v457                            nov 29 / 126    dic 7 / 119
  // La regola "prima delle vacanze niente notte" costa da sola circa 3 posti a novembre (senza:
  // 25,7). RICERCA_PESI.blocchiRicerca: frazione del peso durante la ricerca a caso.
  const parBl = typeof _pianoBlocchiParam === 'function' ? _pianoBlocchiParam() : { attivo: false };
  // peso dei buchi durante la ricerca a caso (pieno nella rifinitura: primaDellaRifinitura)
  let pesoBlOra = parBl.attivo ? (parBl.peso || 0) * _ricercaFattoreBlocchi() : 0;
  // sigle "solo se serve" di ogni persona (Turni consentiti)
  const soloSeServeDi = {};
  nomi.forEach((n) => {
    const ss = PianoRegole.turniConsentitiVoci(_pianoCollabInfo(n) || {}).filter((v) => v.seServe);
    if (ss.length) soloSeServeDi[n] = new Set(ss.map((v) => v.sigla));
  });
  // riposi lunghi: massimo per persona e giorni (da -13 a fine mese + 14) come per i buchi
  const riposoMaxDi = {};
  const giorniFin = [];
  for (let g = -13; g <= nGiorni + 14; g++) {
    const x = new Date(ym + '-01T12:00:00');
    x.setDate(x.getDate() + g - 1);
    giorniFin.push(dataLocaleISO(x));
  }
  if (parBl.attivo && typeof _pianoRiposiLunghi === 'function')
    nomi.forEach((n) => (riposoMaxDi[n] = _pianoRiposoMassimo(n, nGiorni)));
  const tipiRiposi = (n, mese) => {
    const cod = {};
    (bordoDi[n] || []).forEach((r) => (cod[String(r.data).substring(0, 10)] = r.codice));
    mese.forEach((r) => (cod[String(r.data).substring(0, 10)] = r.codice));
    return giorniFin.map((d, k) => {
      const dentro = k >= 14 && k <= 13 + nGiorni;
      if (!(d in cod))
        return dentro ? (mobile[n + '|' + d] && !ammessi(n, d).some((c) => c && c !== 'WD') ? 'Z' : 'R') : 'U';
      const t = _pianoTipoGiornoBlocchi(cod[d]);
      if (t === 'R' && dentro && mobile[n + '|' + d] && !ammessi(n, d).some((c) => c && c !== 'WD')) return 'Z';
      return t;
    });
  };
  // BLOCCHI DI GIORNO E DI NOTTE (regola blocchi_giorno_notte): giorni come giorniFin
  const fasceOn = typeof _pianoFasceAttive === 'function' && _pianoFasceAttive();
  const fasceAltDi = {};
  if (fasceOn) nomi.forEach((n) => !_pianoBlocchiEsente(n) && (fasceAltDi[n] = _pianoFasceAlterna(n)));
  const memoFascia = {};
  const fasciaCod = (c) => (c in memoFascia ? memoFascia[c] : (memoFascia[c] = _pianoFasciaGiorno(c)));
  const fasceDi = (n, mese) => {
    const cod = {};
    (bordoDi[n] || []).forEach((r) => (cod[String(r.data).substring(0, 10)] = r.codice));
    mese.forEach((r) => (cod[String(r.data).substring(0, 10)] = r.codice));
    return giorniFin.map((d, k) =>
      d in cod ? fasciaCod(String(cod[d] || '')) : k >= 14 && k <= 13 + nGiorni ? 'R' : 'X',
    );
  };
  const valutaPersona = (n, mappa) => {
    const mese = righePersona(n, mappa);
    const viol = _pianoViolazioniPersona(n, mese, mese.concat(bordoDi[n] || []), ctx);
    let costo = 0;
    // le parti che non sono violazioni, una per una: il ritocco delle abitudini (js/piano-impara.js)
    // vuole che non salga nessuna (in un costo solo si compenserebbero)
    const voci = { blocchi: 0, riposi: 0, ore: 0, soloSe: 0, preferito: 0, fasce: 0 };
    viol.forEach((v) => (costo += _ricercaPuntiDi(v.msg)));
    // modello 4+2 / 5+2: un blocco accettato ma non preferito (5 invece di 4) vale un quarto di buco
    if (pesoBlOra)
      _pianoBlocchiPersona(n, mese, bordoDi[n] || [], ym, parBl, true).forEach(
        (b) => (voci.blocchi += pesoBlOra * _pianoPesoBuco(b)),
      );
    // RIPOSI TROPPO LUNGHI (decisione del titolare 23/10/2026, js/piano-blocchi.js): i giorni liberi di
    // fila oltre il massimo della persona costano, vacanze e assenze escluse
    if (riposoMaxDi[n])
      voci.riposi =
        RICERCA_PESI.riposoLungo * _pianoRiposiLunghi(tipiRiposi(n, mese), 14, 13 + nGiorni, riposoMaxDi[n]);
    if (obiettivo[n] != null) {
      const infoO = _pianoCollabInfo(n) || {};
      const pct = parseFloat(infoO.percentuale) || 1;
      const ore = mese.reduce((t, r) => t + (_pianoOreDiRiga(r, pct) || 0), 0);
      const scarto = ore - obiettivo[n];
      // i fissi devono raggiungere le ore (sotto pesa il doppio); i jolly coprono i
      // buchi: costa solo andare oltre l 80% (decisione del titolare 08/10/2026)
      voci.ore = RICERCA_PESI.oraObiettivo * (infoO.is_jolly ? Math.max(0, scarto) : scarto < 0 ? -2 * scarto : scarto);
    }
    if (soloSeServeDi[n])
      mese.forEach((r) => {
        if (soloSeServeDi[n].has(String(r.codice || '').toUpperCase())) voci.soloSe += RICERCA_PESI.soloSeServe;
      });
    const pr = prefRange[n];
    if (pr) {
      const k = mese.filter((r) => pr.sigle.has(String(r.codice || '').toUpperCase())).length;
      if (k < pr.min) voci.preferito = RICERCA_PESI.turnoPreferito * (pr.min - k);
      else if (k > pr.max) voci.preferito = RICERCA_PESI.turnoPreferito * 0.5 * (k - pr.max);
    }
    // un addendo alla volta, nello stesso ordine di sempre: la ricerca resta identica cella per cella
    costo += voci.blocchi;
    costo += voci.riposi;
    costo += voci.ore;
    costo += voci.soloSe;
    costo += voci.preferito;
    if (fasceOn && n in fasceAltDi) {
      voci.fasce = _pianoFasceCosto(
        PianoRegole.blocchiMisti(fasceDi(n, mese), { da: 14, a: 13 + nGiorni, alterna: fasceAltDi[n] }),
      );
      costo += voci.fasce;
    }
    return { costo: costo, conti: _ricercaContiDi(viol), voci: voci };
  };
  const costoPersona = (n, mappa) => valutaPersona(n, mappa).costo;
  // REGOLE FRA PERSONE nel giorno (accompagnamento, limiti per gruppo): solo se il
  // settore ne ha; quelle sul mese intero le controlla la verifica finale
  const conGruppi = (pianoRegoleGruppoCache || []).some(
    (r) => r.attivo !== false && (r.reparto_dip || 'slots') === rep,
  );
  const estranei = _pianoRighe.filter((r) => !nomiSet.has(r.collaboratore));
  // WEEKEND LIBERI (regola massimo_weekend_liberi): la domenica si valuta con il sabato
  const conWeekend = (pianoRegoleGruppoCache || []).some(
    (r) =>
      r.attivo !== false &&
      (r.reparto_dip || 'slots') === rep &&
      String(r.tipo_regola || '').toLowerCase() === 'massimo_weekend_liberi',
  );
  const giornoPrima = (d) => {
    const x = new Date(d + 'T12:00:00');
    x.setDate(x.getDate() - 1);
    return dataLocaleISO(x);
  };
  const righeGiorno = (d, perNome) => {
    const righe = estranei.filter((r) => String(r.data).startsWith(d));
    Object.keys(perNome).forEach((n) => {
      if (mobile[n + '|' + d]) {
        // l allievo in formazione (~) non conta per le regole fra persone
        if (perNome[n] && perNome[n][0] !== '~')
          righe.push({ collaboratore: n, data: d, codice: perNome[n], reparto_dip: rep });
      } else (righeDi[n + '|' + d] || []).forEach((r) => righe.push(r));
    });
    return righe;
  };
  const valutaGiorno = conGruppi
    ? (d, perNome, perNomeDi) => {
        const g = parseInt(d.substring(8, 10));
        let righe = righeGiorno(d, perNome);
        if (conWeekend && perNomeDi && new Date(d + 'T12:00:00').getDay() === 0 && g > 1) {
          const sab = giornoPrima(d);
          righe = righe.concat(righeGiorno(sab, perNomeDi(sab)));
        }
        const viol = _pianoViolazioniGruppi(righe, ctx).filter((v) => v.giorno === g);
        return { costo: _ricercaPesoGruppi(viol), conti: _ricercaContiDi(viol) };
      }
    : null;
  const costoGiorno = valutaGiorno ? (d, perNome, perNomeDi) => valutaGiorno(d, perNome, perNomeDi).costo : null;
  // regole di gruppo sul MESE intero (limite e minimo di una funzione nel mese)
  const conGruppiMese = (pianoRegoleGruppoCache || []).some(
    (r) =>
      r.attivo !== false &&
      (r.reparto_dip || 'slots') === rep &&
      /_mese$/.test(String(r.tipo_regola || '').toLowerCase()),
  );
  const funzioniMese = new Set(
    (pianoRegoleGruppoCache || [])
      .filter(
        (r) =>
          r.attivo !== false &&
          (r.reparto_dip || 'slots') === rep &&
          /_mese$/.test(String(r.tipo_regola || '').toLowerCase()),
      )
      .map((r) =>
        String(r.valore || '')
          .split(':')[0]
          .trim()
          .toUpperCase(),
      ),
  );
  const toccaMese = (n) => funzioniMese.has(String((_pianoCollabInfo(n) || {}).funzione || '').toUpperCase());
  const nomiMese = nomi.filter(toccaMese);
  const estraneiMese = estranei.filter((r) => toccaMese(r.collaboratore));
  const valutaMese = conGruppiMese
    ? (statoTutto) => {
        // le regole sul mese contano solo i turni delle persone delle loro funzioni: bastano le
        // loro righe (prima tutte quelle del settore a ogni mossa: 38% del tempo di Migliora)
        const righe = estraneiMese.slice();
        nomiMese.forEach((n) => righePersona(n, statoTutto[n]).forEach((r) => righe.push(r)));
        const viol = _pianoViolazioniGruppi(righe, ctx).filter((v) => v.giorno === 0);
        return { costo: _ricercaPesoGruppi(viol), conti: _ricercaContiDi(viol) };
      }
    : null;
  const costoMese = valutaMese ? (st) => valutaMese(st).costo : null;
  // solo peggioramenti: punteggio di partenza (piano di oggi, senza le celle obbligate)
  let cP = costoPersona;
  let cG = costoGiorno;
  let cM = costoMese;
  if (opz.soloPeggioramenti) {
    const baseP = {};
    nomi.forEach((n) => (baseP[n] = costoPersona(n, stato[n])));
    cP = (n, mappa) => Math.max(0, costoPersona(n, mappa) - (baseP[n] || 0));
    if (costoGiorno) {
      const baseG = {};
      giorniAperti.forEach((d) => {
        const x = {};
        nomi.forEach((n) => (x[n] = stato[n][d] || ''));
        baseG[d] = costoGiorno(d, x);
      });
      cG = (d, x) => Math.max(0, costoGiorno(d, x) - (baseG[d] || 0));
    }
    if (costoMese) {
      const baseM = costoMese(stato);
      cM = (st) => Math.max(0, costoMese(st) - baseM);
    }
  }
  return {
    ym: ym,
    reparto: rep,
    conRiempimento: conRiempimento,
    mobile: mobile,
    righeDi: righeDi,
    // cosa si e imparato: lo usa solo il ritocco finale (_ricercaAbitudini, js/piano-impara.js)
    imparato: { stile: stileDi, si: imparatoDi },
    righePersona: righePersona,
    dettaglioPersona: dettaglioPersona,
    // le regole con i conti per tipo ({ costo, conti }): le usa Migliora (pianoRicercaCalcola)
    // per i vincoli del motore; il problema resta con i soli costi (formazioni)
    valuta: opz.soloPeggioramenti ? null : { persona: valutaPersona, giorno: valutaGiorno, mese: valutaMese },
    // posti riservati: li usa pianoRicercaCalcola (vincolo di Migliora), non le formazioni
    riservati: riservati,
    problema: {
      giorni: giorniAperti,
      persone: nomi,
      stato: stato,
      riposo: '',
      fabbisogno: fabbisogno,
      fabbisognoExtra: fabbisognoExtra,
      // il sabato cambia il costo della domenica (weekend liberi)
      giorniCollegati: conWeekend
        ? (d) => {
            if (new Date(d + 'T12:00:00').getDay() !== 6) return [];
            const x = new Date(d + 'T12:00:00');
            x.setDate(x.getDate() + 1);
            return [dataLocaleISO(x)];
          }
        : null,
      modificabile: (n, d) => !!mobile[n + '|' + d],
      ammessi: ammessi,
      costoPersona: cP,
      costoGiorno: cG,
      costoMese: cM,
      toccaMese: toccaMese,
      fissi: opz.fissi || null,
      tipoNotte: tipoNotte,
      gruppoEquita: gruppoEquita,
      // celle critiche per la rifinitura: i sabati oltre le 23 a chi e indietro con le domeniche
      celleCritiche: (n, mappa) => {
        const mese = righePersona(n, mappa);
        return _pianoViolazioniPersona(n, mese, mese.concat(bordoDi[n] || []), ctx)
          .filter((v) => _ricercaSabatoTardi(v.msg))
          .map((v) => v.celle[0]);
      },
      // rifinitura finale: i buchi nei blocchi col peso pieno (vedi parBl)
      primaDellaRifinitura: () => {
        pesoBlOra = parBl.attivo ? (parBl.peso || 0) * Math.max(1, _ricercaFattoreBlocchi()) : 0;
      },
    },
  };
}

// TURNI PREFERITI AL MESE per chi ha la spunta "Preferisce" (scheda del collaboratore): sigle
// della regola turno_preferito_sigle (senza: L1) e quanti al mese, dalle abitudini dei mesi passati
// (righe della storia del settore): da media - scarto a media + scarto (almeno 1). Senza storia:
// almeno 1, nessun massimo. Ritorna { nome: { sigle: Set, min, max } }
function _ricercaPreferitoRange(nomi, storia, ym) {
  const v = typeof _pianoRegolaVal === 'function' ? _pianoRegolaVal('turno_preferito_sigle') : null;
  const sigle = new Set(
    String(v == null ? 'L1' : v)
      .split(',')
      .map((x) => x.trim().toUpperCase())
      .filter(Boolean),
  );
  const out = {};
  const fino = _pianoStoriaFino(ym); // solo mesi veri, non le bozze dei mesi futuri
  nomi.forEach((n) => {
    const info = (typeof _pianoCollabInfo === 'function' && _pianoCollabInfo(n)) || {};
    if (!info.prefers_l1 || !sigle.size) return;
    const perMese = {};
    const giorniMese = {};
    (storia || []).forEach((r) => {
      if (r.collaboratore !== n) return;
      const m = String(r.data).substring(0, 7);
      if (m + '-01' >= fino) return;
      giorniMese[m] = (giorniMese[m] || 0) + 1;
      if (sigle.has(String(r.codice || '').toUpperCase())) perMese[m] = (perMese[m] || 0) + 1;
    });
    const mesi = Object.keys(giorniMese).filter((m) => giorniMese[m] >= 15);
    if (!mesi.length) {
      out[n] = { sigle: sigle, min: 1, max: 99 };
      return;
    }
    const x = mesi.map((m) => perMese[m] || 0);
    const media = x.reduce((a, b) => a + b, 0) / x.length;
    const scarto = Math.sqrt(x.reduce((a, b) => a + (b - media) * (b - media), 0) / x.length);
    out[n] = {
      sigle: sigle,
      min: Math.max(1, Math.round(media - scarto)),
      max: Math.max(1, Math.round(media + scarto)),
    };
  });
  return out;
}

// PESO DEI BUCHI DURANTE LA RICERCA (frazione del peso dei blocchi compatti): con la bozza a blocchi
// (regola bozza_a_blocchi) i buchi contano anche mentre Migliora cerca (RICERCA_BLOCCHI_A_BLOCCHI),
// altrimenti come prima solo nella rifinitura (RICERCA_PESI.blocchiRicerca)
const RICERCA_BLOCCHI_A_BLOCCHI = 1;
function _ricercaFattoreBlocchi() {
  if (RICERCA_PESI.blocchiRicercaForzato != null) return RICERCA_PESI.blocchiRicercaForzato;
  return typeof _pianoBozzaABlocchi === 'function' && _pianoBozzaABlocchi()
    ? RICERCA_BLOCCHI_A_BLOCCHI
    : RICERCA_PESI.blocchiRicerca || 0;
}

// posti del fabbisogno scoperti con le righe date (stesso conteggio del calendario)
function _ricercaScoperti(righe, fabbisogno) {
  const cnt = {};
  righe.forEach((r) => {
    if (!_pianoCopreFabbisogno(r)) return;
    const k = String(r.data).substring(0, 10) + '|' + r.codice;
    cnt[k] = (cnt[k] || 0) + 1;
  });
  let s = 0;
  Object.keys(fabbisogno).forEach((d) =>
    Object.keys(fabbisogno[d]).forEach((c) => (s += Math.max(0, fabbisogno[d][c] - (cnt[d + '|' + c] || 0)))),
  );
  return s;
}

// posti RISERVATI scoperti (riservati = { dstr: { codice: true } })
function _ricercaScopertiRiservati(righe, fabbisogno, riservati) {
  if (!riservati) return 0;
  const cnt = {};
  righe.forEach((r) => {
    if (!_pianoCopreFabbisogno(r)) return;
    const k = String(r.data).substring(0, 10) + '|' + r.codice;
    cnt[k] = (cnt[k] || 0) + 1;
  });
  let s = 0;
  Object.keys(riservati).forEach((d) =>
    Object.keys(riservati[d]).forEach(
      (c) => (s += Math.max(0, ((fabbisogno[d] || {})[c] || 0) - (cnt[d + '|' + c] || 0))),
    ),
  );
  return s;
}
// righe del mese con lo stato trovato dalla ricerca (per la verifica finale)
function _ricercaRigheDa(prep, stato) {
  const out = _pianoRighe.filter((r) => !prep.problema.persone.includes(r.collaboratore));
  prep.problema.persone.forEach((n) => prep.righePersona(n, stato[n]).forEach((r) => out.push(r)));
  return out;
}

// conteggio ufficiale (Valida regole + posti scoperti) per un insieme di righe del mese
function _ricercaMisuraUfficiale(righe, fabbOriginale, riservati) {
  const salva = _pianoRighe;
  try {
    _pianoRighe = righe;
    const v = _pianoCalcolaViolazioni();
    // per tipo: le ore del mese fuori tolleranza a parte dalle altre regole
    const tipi = {};
    v.lista.forEach((x) => {
      const k = x.msg
        .replace(/[0-9]+([.,][0-9]+)?/g, '#')
        .replace(/\(.*\)/, '')
        .trim();
      tipi[k] = (tipi[k] || 0) + 1;
    });
    // conti per tipo: la stessa definizione dei vincoli del motore (_ricercaTipoViolazione)
    const conti = _ricercaContiDi(v.lista);
    const sotto = conti.oreSotto || 0;
    return {
      violazioni: v.lista.length,
      conti: conti,
      // regole di legge violate (quante segnalazioni, come in Controlla le regole)
      legge: v.lista.filter((x) => _ricercaRegolaDiLegge(x.msg)).length,
      // regole di qualita (livelli, competenze per fascia): contano in regole, peso proprio
      qualita: conti.qualita || 0,
      // sabati oltre le 23 a chi e indietro con le domeniche (avvisi, non legge)
      sabati: conti.sabato_tardi || 0,
      riservati: _ricercaScopertiRiservati(righe, fabbOriginale, riservati),
      voci: v.lista.map((x) => x.nome + (x.giorno ? ' ' + x.giorno : '') + ': ' + x.msg),
      regole: v.lista.length - sotto,
      oreSotto: sotto,
      tipi: tipi,
      scoperti: _ricercaScoperti(righe, fabbOriginale),
      // buchi nei blocchi (qualita, non vincolo): per il resoconto
      blocchi: typeof _pianoBlocchiMese === 'function' ? _pianoBlocchiMese(righe).length : 0,
    };
  } finally {
    _pianoRighe = salva;
  }
}

// RICERCA sul mese aperto, senza scrivere niente: ritorna prima/dopo e i cambi.
// secondi: tempo a disposizione; onPasso(stato) per la barra di avanzamento;
// opz (facoltativo): { prepara: opzioni di _ricercaPrepara, motore: opzioni del
// motore, es. pesoCambio } per le correzioni mirate (confine fra due mesi)
// opz.variante: 0 (predefinita) = il seme del mese e del settore; 1, 2... = altri semi per
// "riprova con un altro seme" (stesso input e stessa variante = stesso risultato).
// opz.seme: seme esplicito (test). opz.iterazioni: numero di iterazioni (senza: dai secondi).
async function pianoRicercaCalcola(secondi, onPasso, opz) {
  opz = opz || {};
  const prep = await _ricercaPrepara(opz.prepara);
  prep.problema.riservati = prep.riservati;
  // REGOLE CON I CONTI PER TIPO: il motore tiene come migliore solo i piani che rispettano
  // gli stessi vincoli del controllo finale (RICERCA_VINCOLI), cosi il migliore trovato e
  // anche applicabile
  if (prep.valuta) {
    prep.problema.costoPersona = prep.valuta.persona;
    prep.problema.costoGiorno = prep.valuta.giorno;
    prep.problema.costoMese = prep.valuta.mese;
  }
  // metro diverso per le persone (es. correzioni dopo l import: solo riposi e giorni
  // di fila): opz.costoPersona(prep) -> (nome, mappa) => costo; i gruppi non contano
  if (typeof opz.costoPersona === 'function') {
    const base = prep.problema.costoPersona;
    const extra = opz.costoPersona(prep);
    // il metro richiesto pesa di piu, le regole di sempre restano (non si peggiorano)
    prep.problema.costoPersona = (n, mappa) => {
      const b = base(n, mappa);
      return b && typeof b === 'object' ? { costo: extra(n, mappa) + b.costo, conti: b.conti } : extra(n, mappa) + b;
    };
  }
  const fabbOriginale = {};
  // fabbisogno intero (con i posti coperti da altri settori) per il conteggio ufficiale
  const fr =
    (await secGet(
      'piano_fabbisogni?data=gte.' +
        prep.ym +
        '-01&data=lte.' +
        prep.ym +
        '-' +
        String(_pianoUltimoGiorno(prep.ym)).padStart(2, '0') +
        '&reparto_dip=eq.' +
        prep.reparto +
        '&limit=3000',
    )) || [];
  fr.forEach((f) => {
    const q = parseInt(f.quantita) || 0;
    if (q)
      (fabbOriginale[String(f.data).substring(0, 10)] = fabbOriginale[String(f.data).substring(0, 10)] || {})[
        f.turno_codice
      ] = q;
  });
  const prima = _ricercaMisuraUfficiale(_pianoRighe, fabbOriginale, prep.riservati);
  // SEME FISSO per mese e settore (prima Date.now(): due Migliora sullo stesso piano davano
  // risultati diversi). La variante cambia il seme (riprova).
  const variante = parseInt(opz.variante) || 0;
  const seme = opz.seme != null ? opz.seme : PianoRicerca.semeRicerca(prep.ym, prep.reparto, variante);
  const pn = parseFloat(_pianoRegolaVal('equita_notti_peso'));
  // ITERAZIONI, non secondi: stesso numero di passi = stesso risultato (ripetibile)
  const totIter = Math.max(1, opz.iterazioni || Math.round((Math.max(1, secondi) / 60) * RICERCA_ITER_MINUTO));
  const motore = PianoRicerca.crea(
    prep.problema,
    Object.assign(
      {
        pesoScoperto: RICERCA_PESI.scoperto,
        pesoRiservato: RICERCA_PESI.riservato,
        pesoNotti: pn >= 0 ? pn : RICERCA_PESI.notti,
        vincoli: _ricercaVincoli(),
        pesoSforo: RICERCA_PESI.sforo,
        // sforo che cresce in linea retta e, dal 30% della ricerca, ritorno al migliore ammesso
        // se lo stato corrente e fuori dai vincoli (Slots novembre 2026, stessa bozza e seme:
        // 15 scoperti contro 17 con lo sforo pieno da subito, 19 in quadrato, 36 senza sforo)
        sforoCurva: 'lineare',
        // blocchi compatti: niente scambio di giorni a caso (misura dicembre 2026 Tavoli, 3 semi: 2-3
        // posti scoperti in piu); i blocchi li compatta la rifinitura finale, che li prova tutti
        scambioGiorni: false,
        // rifinitura dei blocchi: tante prove quante le iterazioni del tempo scelto (1 minuto =
        // 42.000; dicembre 2026 Tavoli con la meta: 56 buchi invece di 19)
        rifinituraScambi: totIter,
        tornaAlMigliore: 0.3,
        seme: seme,
      },
      opz.motore || {},
    ),
  );
  const msFreno = Math.max(1, secondi) * 1000 * RICERCA_TEMPO_FRENO;
  const FETTA = 25; // ~30 ms: la pagina resta usabile
  // freno sull orologio di lavoro (utils.js): il tempo a pagina nascosta non lo fa scattare prima
  const orologio = pianoOrologio();
  let fatte = 0;
  let troncata = false;
  let ultimiScoperti = null;
  window._ricercaFerma = false;
  while (fatte < totIter && !window._ricercaFerma) {
    if (orologio.passo(0) > msFreno) {
      troncata = true;
      break;
    }
    const n = Math.min(FETTA, totIter - fatte);
    const m = motore.passo(0, fatte / totIter, n);
    orologio.passo(n);
    ultimiScoperti = m.scoperti;
    fatte += n;
    if (onPasso)
      onPasso({ frazione: RICERCA_PARTE_CERCA * (fatte / totIter), scoperti: m.scoperti, punteggio: m.punteggio });
    await pianoCedi();
  }
  // RIFINITURE CON LE PAUSE (15/10/2026): prima un blocco unico fino a 60 secondi, pagina ferma
  // e Ferma senza effetto; ora pezzi di ~40 ms. Stesso risultato, cella per cella.
  const passoRif = (f) => {
    if (onPasso)
      onPasso({
        frazione: RICERCA_PARTE_CERCA + (1 - RICERCA_PARTE_CERCA) * f,
        scoperti: ultimiScoperti,
        rifinitura: true,
      });
  };
  passoRif(0);
  const ris = await motore.risultatoAsync(
    (f) => {
      passoRif(0.8 * (f || 0));
      return pianoCedi();
    },
    () => !!window._ricercaFerma,
  );
  const righeDopo = _ricercaRigheDa(prep, ris.stato);
  let dopo = _ricercaMisuraUfficiale(righeDopo, fabbOriginale, prep.riservati);
  // si usa solo se non rompe nessun vincolo (gli stessi del motore: nessun tipo di regola di
  // legge aumenta, le regole vere in tutto nemmeno, posti scoperti, riservati e doppioni
  // non aumentano) e qualcosa migliora; le regole di qualita hanno il loro peso nel
  // punteggio (possono cedere a un posto coperto)
  const eccesso = { prima: ris.prima.eccesso || 0, dopo: ris.dopo.eccesso || 0 };
  const motivi = _ricercaVincoliRotti(prima, dopo, eccesso);
  // A PARITA DI POSTI COPERTI buchi nei blocchi e sabati tardi non aumentano (16/10/2026): se il
  // risultato non copre nessun posto in piu, non si scambia un piano piu spezzato
  if (dopo.scoperti >= prima.scoperti) {
    if ((dopo.blocchi || 0) > (prima.blocchi || 0))
      motivi.push('buchi nei blocchi ' + prima.blocchi + ' → ' + dopo.blocchi + ' senza posti coperti in più');
    if ((dopo.sabati || 0) > (prima.sabati || 0))
      motivi.push(
        'sabati oltre le 23 a chi è indietro ' + prima.sabati + ' → ' + dopo.sabati + ' senza posti coperti in più',
      );
  }
  let migliore =
    !motivi.length &&
    (dopo.regole < prima.regole ||
      dopo.scoperti < prima.scoperti ||
      dopo.oreSotto < prima.oreSotto ||
      ris.dopo.punteggio < ris.prima.punteggio);
  // IL PIANO IMPARA (js/piano-impara.js): sul piano gia scelto, scambi verso i turni che ognuno fa di
  // solito e le correzioni accettate. Mai a danno di niente: si tengono solo se nessun conto peggiora
  let abitudini = 0;
  let ritoccoIntero = true;
  const eccesso2 = Object.assign({}, eccesso);
  const punteggio = { prima: ris.prima.punteggio, dopo: ris.dopo.punteggio };
  const notti = { prima: ris.prima.notti || 0, dopo: ris.dopo.notti || 0 };
  if (prep.valuta && !opz.prepara && !opz.costoPersona && !opz.iterazioni && !troncata && !window._ricercaFerma) {
    const base = migliore ? ris.stato : prep.problema.stato;
    const confronto = migliore ? dopo : prima;
    // al massimo meta del tempo scelto (almeno 10 secondi): su un PC lento si tiene quello che c e
    const imp = await _ricercaAbitudini(prep, base, {
      onPasso: (f) => passoRif(0.8 + 0.2 * f),
      msMax: Math.max(10, secondi / 2) * 1000,
    });
    ritoccoIntero = imp.finito;
    if (imp.scambi) {
      const m = _ricercaMisuraUfficiale(_ricercaRigheDa(prep, imp.stato), fabbOriginale, prep.riservati);
      const nottiBase = _ricercaNotti(prep, base);
      const nottiNuove = _ricercaNotti(prep, imp.stato);
      if (!_ricercaPeggiora(confronto, m) && nottiNuove <= nottiBase + 1e-6) {
        abitudini = imp.scambi;
        if (!migliore) {
          // la ricerca era stata scartata: si riparte dal piano di prima, con i suoi numeri
          motivi.length = 0;
          eccesso2.dopo = eccesso.prima;
          punteggio.dopo = punteggio.prima;
          notti.dopo = notti.prima;
        }
        migliore = true;
        dopo = m;
        if (pn >= 0 ? pn > 0 : true) notti.dopo = Math.round(nottiNuove * 100) / 100;
        ris.cambi = _ricercaCambiFra(prep.problema.stato, imp.stato);
      }
    }
  }
  const fermata = !!window._ricercaFerma;
  return {
    abitudini: abitudini,
    prep: prep,
    prima: prima,
    dopo: dopo,
    cambi: ris.cambi,
    iterazioni: ris.iterazioni,
    punteggio: punteggio,
    eccesso: eccesso2,
    notti: notti,
    migliore: migliore,
    // vincoli rotti dal risultato (vuoto se applicabile): il motore restituisce solo piani
    // ammessi, quindi qui resta qualcosa solo se il conteggio ufficiale vede altro
    motivi: motivi,
    seme: seme,
    variante: variante,
    // ripetibile: lavoro completo (non fermato, non frenato dal tempo)
    ripetibile: !troncata && !fermata && ritoccoIntero,
    troncata: troncata || (!ritoccoIntero && !fermata),
  };
}

// ---------------------------------------------------------------- bottone
// MIGLIORA LA BOZZA: si sceglie il tempo, la ricerca lavora (la pagina resta
// usabile, si puo fermare), poi si vede prima/dopo controllato con "Valida
// regole" e si decide se applicare. Si puo annullare con Annulla del piano.
// opz.variante: seme diverso (vedi pianoMiglioraRiprova); senza, il seme del mese e settore
// opz.minuti: durata gia scelta (riprova): non si richiede
async function pianoMigliora(opz) {
  opz = opz && typeof opz === 'object' ? opz : {};
  if (!_pianoAzioneAutoConsentita('genera')) return;
  if (!puoGestirePiano()) return;
  let minuti = parseInt(opz.minuti) || 0;
  if (!minuti) {
    // il tempo e indicativo: la ricerca conta le prove (RICERCA_ITER_MINUTO), non i secondi
    const scelta = await chiediModulo(
      'Il programma prova scambi e spostamenti fra le celle della bozza di ' +
        meseInParole(_pianoMeseSel, true) +
        ' e tiene solo quelli che migliorano: prima le regole (riposi, giorni di fila, ore della settimana, domeniche), poi i posti scoperti, poi le ore di ognuno.\n\nNon tocca vacanze, malattie, celle protette o bloccate, inserimenti a mano, giorni chiusi. Più tempo ha, più combinazioni prova.\n\nIl tempo è indicativo: il programma fa sempre lo stesso numero di prove, così lo stesso piano dà sempre lo stesso risultato. Su un computer lento ci mette di più (al massimo il doppio, poi si ferma).',
      [
        {
          titolo: 'Tempo a disposizione',
          campi: [
            {
              id: 'min',
              tipo: 'scelta',
              valore: '3',
              opzioni: [
                { valore: '1', etichetta: 'circa 1 minuto' },
                { valore: '3', etichetta: 'circa 3 minuti (consigliato)' },
                { valore: '5', etichetta: 'circa 5 minuti' },
                { valore: '10', etichetta: 'circa 10 minuti' },
              ],
            },
          ],
        },
      ],
      { titolo: 'Migliora la bozza', ok: 'Avvia' },
    );
    if (!scelta) return;
    minuti = parseInt(scelta.min) || 3;
  }
  _ricercaUltimiMinuti[_pianoMeseSel + '|' + _pianoReparto()] = minuti;
  const secondi = minuti * 60;
  // finestra di avanzamento con Ferma
  const velo = document.createElement('div');
  velo.className = 'finestra-velo';
  velo.innerHTML =
    '<div class="finestra-box" role="dialog" aria-modal="true" style="max-width:460px"><h3>Migliora la bozza' +
    (opz.variante ? ' · tentativo ' + (opz.variante + 1) : '') +
    '</h3>' +
    '<div class="finestra-testo" id="ric-testo">Preparo i dati del mese...</div>' +
    '<div style="height:8px;background:var(--line,#ddd);border-radius:4px;overflow:hidden;margin:10px 0"><div id="ric-barra" style="height:100%;width:0;background:var(--accent2,#1a4a7a);transition:width .3s"></div></div>' +
    '<div class="finestra-pulsanti"><button type="button" class="finestra-no" onclick="window._ricercaFerma=true;this.disabled=true;this.textContent=\'Mi fermo...\'">Ferma e mostra il risultato</button></div></div>';
  document.body.appendChild(velo);
  const testo = document.getElementById('ric-testo');
  const barra = document.getElementById('ric-barra');
  let res;
  try {
    const t0 = Date.now();
    res = await pianoRicercaCalcola(
      secondi,
      (x) => {
        const pass = Math.round((Date.now() - t0) / 1000);
        if (x.rifinitura) {
          barra.style.width = Math.round(x.frazione * 100) + '%';
          testo.textContent =
            'Ultimi ritocchi (posti scoperti, blocchi, sabati): ' +
            Math.round(x.frazione * 100) +
            '% (' +
            pass +
            ' secondi).' +
            _ricercaNotaNascosta();
          return;
        }
        barra.style.width = Math.round(x.frazione * 100) + '%';
        testo.textContent =
          'Sto cercando: ' +
          Math.round(x.frazione * 100) +
          '% (' +
          pass +
          ' secondi). Posti scoperti in questo momento: ' +
          x.scoperti +
          '.' +
          _ricercaNotaNascosta();
      },
      { variante: opz.variante || 0 },
    );
  } catch (e) {
    velo.remove();
    toastErrore('Ricerca non riuscita: ' + (e.message || e));
    return;
  }
  velo.remove();
  const P = res.prima;
  const D = res.dopo;
  const riga = (et, a, b) => '\n• ' + et + ': ' + a + ' → ' + b;
  // equita delle notti: stesso valore che legge pianoRicercaCalcola (equita_notti_peso)
  const pesoNotti = parseFloat(_pianoRegolaVal('equita_notti_peso'));
  const nottiAccese = !(pesoNotti >= 0) || pesoNotti > 0;
  // perche la ricerca non e arrivata in fondo, in parole semplici
  const fermataDaTe = !res.ripetibile && !res.troncata;
  const riepilogo =
    'Risultato controllato con "Controlla le regole":' +
    riga('Regole di legge violate (riposi, giorni di fila, ore della settimana, domenica)', P.legge, D.legge) +
    riga(
      'Altre regole violate',
      P.regole - P.legge - P.qualita - (P.sabati || 0),
      D.regole - D.legge - D.qualita - (D.sabati || 0),
    ) +
    (P.sabati || D.sabati
      ? riga('Sabati oltre le 23 a chi è indietro con le domeniche (avviso)', P.sabati || 0, D.sabati || 0)
      : '') +
    riga('Regole di qualità (livelli, competenze per fascia)', P.qualita, D.qualita) +
    riga('Posti del fabbisogno scoperti', P.scoperti, D.scoperti) +
    riga('di cui posti riservati (es. Supervisor)', P.riservati, D.riservati) +
    riga('Persone sotto il minimo di ore', P.oreSotto, D.oreSotto) +
    riga('Turni oltre il fabbisogno (doppioni)', res.eccesso.prima, res.eccesso.dopo) +
    (P.blocchi || D.blocchi
      ? riga('Buchi nei blocchi (giorni isolati, liberi soli fra blocchi corti; qualità)', P.blocchi, D.blocchi)
      : '') +
    (nottiAccese
      ? riga('Squilibrio delle notti fra colleghi (più basso è meglio)', res.notti.prima, res.notti.dopo)
      : '\n• Divisione delle notti: non considerata (impostazione nelle Regole a 0)') +
    (res.abitudini ? '\n• Turni scambiati per seguire le abitudini, senza peggiorare niente: ' + res.abitudini : '') +
    '\n• Celle cambiate: ' +
    res.cambi.length +
    (res.variante ? ' (tentativo ' + (res.variante + 1) + ')' : '') +
    (res.troncata
      ? '\n\nIl computer è stato più lento del previsto: la ricerca si è fermata al limite di tempo (il doppio di quello scelto) prima di finire tutte le prove. Rifacendola il risultato può cambiare.'
      : fermataDaTe
        ? '\n\nHai fermato la ricerca prima della fine: rifacendola il risultato può cambiare.'
        : '');
  logAzione(
    'Piano: ricerca sulla bozza',
    _pianoMeseSel +
      ' ' +
      _pianoReparto() +
      ' · ' +
      secondi +
      's · legge ' +
      P.legge +
      '>' +
      D.legge +
      ', scoperti ' +
      P.scoperti +
      '>' +
      D.scoperti +
      ' · seme ' +
      res.seme +
      (res.migliore ? '' : ' · non applicabile'),
  );
  const RIPROVA = { valore: 'riprova', testo: 'Riprova con un altro tentativo' };
  const titoloEsito = 'Migliora la bozza' + (res.variante ? ' · tentativo ' + (res.variante + 1) : '');
  if (!res.migliore || !res.cambi.length) {
    const esito = await _ricercaFinestraEsito(
      titoloEsito,
      riepilogo +
        "\n\nNessun miglioramento sicuro: il piano resta com'è. (Si applica solo se nessuna regola peggiora e i posti scoperti non aumentano" +
        (res.motivi && res.motivi.length ? '; qui: ' + res.motivi.join(', ') : '') +
        '.) Un altro tentativo parte da combinazioni diverse e può trovare di meglio.',
      [{ valore: 'chiudi', testo: 'Ho capito', annulla: true }, Object.assign({ primario: true }, RIPROVA)],
    );
    if (esito === 'riprova') return pianoMiglioraRiprova();
    return;
  }
  const esito = await _ricercaFinestraEsito(
    titoloEsito,
    riepilogo +
      "\n\nVacanze, malattie, celle protette e inserimenti a mano non sono stati toccati. Applico? Si può annullare con Annulla del piano. Con un altro tentativo il piano resta com'è e la ricerca riparte da combinazioni diverse.",
    [
      { valore: 'lascia', testo: "Lascia com'è", annulla: true },
      RIPROVA,
      { valore: 'applica', testo: 'Applica', primario: true },
    ],
  );
  if (esito === 'riprova') return pianoMiglioraRiprova();
  if (esito !== 'applica') return;
  await _ricercaScrivi(res);
}

// avviso nella barra di Migliora: a pagina nascosta il lavoro continua piu lento (utils.js)
function _ricercaNotaNascosta() {
  const n = typeof pianoNascostoNota === 'function' ? pianoNascostoNota() : '';
  return n ? ' ' + n : '';
}

// FINESTRA DEL RISULTATO con piu di due pulsanti (Lascia, Riprova, Applica): stesso aspetto
// delle finestre del programma (finestre.js). pulsanti: [{ valore, testo, primario, annulla }];
// Esc sceglie quello con annulla, Invio quello primario. Ritorna il valore scelto.
function _ricercaFinestraEsito(titolo, testo, pulsanti) {
  return new Promise((risolvi) => {
    const velo = document.createElement('div');
    velo.className = 'finestra-velo';
    const box = document.createElement('div');
    box.className = 'finestra-box';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-labelledby', 'ric-esito-titolo');
    box.style.width = 'min(560px, 100%)';
    const h = document.createElement('h3');
    h.id = 'ric-esito-titolo';
    h.textContent = titolo;
    const t = document.createElement('div');
    t.className = 'finestra-testo';
    t.textContent = testo;
    const puls = document.createElement('div');
    puls.className = 'finestra-pulsanti';
    puls.style.flexWrap = 'wrap';
    box.appendChild(h);
    box.appendChild(t);
    box.appendChild(puls);
    velo.appendChild(box);
    const primaFocus = document.activeElement;
    const chiudi = (v) => {
      document.removeEventListener('keydown', tasti, true);
      velo.remove();
      try {
        if (primaFocus && primaFocus.focus) primaFocus.focus();
      } catch (e) {}
      risolvi(v);
    };
    let bPrimario = null;
    pulsanti.forEach((p) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = p.primario ? 'finestra-ok' : 'finestra-no';
      b.textContent = p.testo;
      b.addEventListener('click', () => chiudi(p.valore));
      puls.appendChild(b);
      if (p.primario) bPrimario = b;
    });
    const annulla = (pulsanti.find((p) => p.annulla) || {}).valore || null;
    const tasti = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        chiudi(annulla);
      } else if (e.key === 'Enter' && document.activeElement && document.activeElement.tagName !== 'BUTTON') {
        e.preventDefault();
        e.stopPropagation();
        if (bPrimario) bPrimario.click();
      } else if (e.key === 'Tab') {
        const el = [...velo.querySelectorAll('button')];
        const i = el.indexOf(document.activeElement);
        e.preventDefault();
        el[(i + (e.shiftKey ? -1 : 1) + el.length) % el.length].focus();
      }
    };
    document.addEventListener('keydown', tasti, true);
    document.body.appendChild(velo);
    (bPrimario || puls.querySelector('button')).focus();
  });
}

// RIPROVA CON UN ALTRO SEME: stesso mese e settore, variante successiva (0, 1, 2...). Il
// pulsante "Riprova con un altro tentativo" accanto a Migliora chiama questa funzione.
const _ricercaVarianti = {}; // 'ym|settore' -> ultima variante usata
const _ricercaUltimiMinuti = {}; // 'ym|settore' -> durata scelta l ultima volta (riprova non la richiede)
async function pianoMiglioraRiprova() {
  const k = _pianoMeseSel + '|' + _pianoReparto();
  _ricercaVarianti[k] = (_ricercaVarianti[k] || 0) + 1;
  return pianoMigliora({ variante: _ricercaVarianti[k], minuti: _ricercaUltimiMinuti[k] });
}

// SCRIVE LE CELLE CAMBIATE (solo celle generate o vuote), con la fotografia per Annulla.
// Dalla v450 passa da _pianoScriviCelle (piano_scrivi_celle, migrazione 20260912): UNA
// transazione, tutto o niente, e ogni cella si scrive solo se e ancora come la ricerca l ha
// letta (sigla, protetto, blocco, generata, nota; vuota per le celle nuove). Prima tre
// giri di scritture separate (cancella, modifica, inserisci): un errore a meta lasciava il
// piano mezzo cambiato. Se un collega ha cambiato qualche cella mentre la ricerca lavorava
// non si scrive niente e si avvisa con chi e cosa: si sceglie se applicare gli altri cambi
// (le sue celle restano come le ha scritte) o lasciare tutto; la generazione automatica
// applica gli altri e le elenca (res.saltate), come prima.
// Ritorna true se ha scritto (anche in parte), false se niente.
async function _ricercaScrivi(res) {
  const prep = res.prep;
  const op = getOperatore();
  const ora = new Date().toISOString();
  const auto = !!window._pianoAutoInCorso;
  const ops = [];
  res.cambi.forEach((c) => {
    const r = (prep.righeDi[c.nome + '|' + c.data] || [])[0];
    const cod = c.dopo || (prep.conRiempimento ? 'C' : '');
    if (r) {
      if (cod === r.codice) return;
      ops.push({
        collaboratore: c.nome,
        data: c.data,
        // la cella come l ha letta la ricerca: si scrive solo se e ancora cosi
        atteso: Object.assign(_pianoAttesoDi(r), { generato: !!r.generato, commento: r.commento || null }),
        dati: cod ? { codice: cod, operatore: op, updated_at: ora } : null,
      });
    } else if (cod)
      ops.push({
        collaboratore: c.nome,
        data: c.data,
        atteso: null, // vuota quando la ricerca l ha letta
        dati: {
          codice: cod,
          protetto: false,
          generato: true,
          reparto_dip: prep.reparto,
          operatore: op,
          updated_at: ora,
        },
      });
  });
  res.saltate = [];
  if (!ops.length) return false;
  const passo = _pianoUndoSnap('migliora bozza ' + prep.ym);
  const chiave = (x) => x.collaboratore + '|' + String(x.data).substring(0, 10);
  let scritte = 0;
  const fatte = []; // operazioni scritte davvero
  let lasciaTutto = false;
  try {
    // al massimo 2500 celle per transazione (il database ne accetta 3000)
    for (let i = 0; i < ops.length && !lasciaTutto; i += 2500) {
      let blocco = ops.slice(i, i + 2500);
      for (let giro = 0; blocco.length && giro < 4; giro++) {
        const es = await _pianoScriviCelle(blocco);
        if (es.ok) {
          scritte += blocco.length;
          blocco.forEach((o) => fatte.push(o));
          blocco = [];
          break;
        }
        const conf = es.conflitti || [];
        const via = new Set(conf.map(chiave));
        if (!via.size) throw _pianoErroreConflitto(conf);
        conf.forEach((c) => res.saltate.push({ nome: c.collaboratore, data: String(c.data).substring(0, 10) }));
        const applica =
          auto ||
          (await chiediConferma(
            'Mentre la ricerca lavorava un collega ha cambiato ' +
              (conf.length === 1 ? '1 cella' : conf.length + ' celle') +
              ' che Migliora voleva modificare:\n\n• ' +
              conf.slice(0, 12).map(_pianoConflittoTesto).join('\n• ') +
              (conf.length > 12 ? '\n... e altre ' + (conf.length - 12) : '') +
              '\n\nNon ho scritto niente. Conferma = applico gli altri cambi e le sue celle restano come le ha scritte (poi conviene ricontrollare le regole). Annulla = lascio il piano com’era (puoi rifare Migliora).',
            { titolo: 'Piano cambiato da un collega' },
          ));
        if (!applica) {
          lasciaTutto = true;
          blocco = [];
          break;
        }
        blocco = blocco.filter((o) => !via.has(chiave(o)));
      }
      if (blocco.length) throw new Error('celle cambiate di continuo da un collega: riprova fra poco');
    }
  } catch (e) {
    if (!scritte) _pianoUndoScarta(passo);
    if (auto) throw e;
    _pianoErroreScrittura(
      scritte ? 'Scrittura interrotta (con Annulla del piano si torna a prima): ' : 'Bozza NON migliorata: ',
      e,
    );
    await renderPiano();
    return scritte > 0;
  }
  if (!scritte) {
    _pianoUndoScarta(passo);
    await renderPiano();
    return false;
  }
  const n = { cambiate: 0, nuove: 0, tolte: 0 };
  fatte.forEach((o) => (o.atteso === null ? n.nuove++ : o.dati === null ? n.tolte++ : n.cambiate++));
  const saltate = res.saltate;
  logAzione(
    'Piano: bozza migliorata',
    prep.ym +
      ' ' +
      prep.reparto +
      ' · ' +
      scritte +
      ' celle (' +
      n.cambiate +
      ' cambiate, ' +
      n.nuove +
      ' nuove, ' +
      n.tolte +
      ' tolte' +
      (saltate.length ? ', ' + saltate.length + ' lasciate perché modificate nel frattempo' : '') +
      ')',
  );
  if (!auto)
    toast(
      'Bozza migliorata: ' +
        scritte +
        ' celle' +
        (saltate.length ? ' · ' + saltate.length + ' lasciate come sono perché modificate a mano nel frattempo' : ''),
    );
  _pianoViolCelle = {};
  _pianoViolLista = null;
  await renderPiano();
  return true;
}

// ============================================================
// RICERCA NELLE PROCEDURE (richiesta del titolare 30/12/2026): una domanda scritta con parole proprie
// («ho trovato una banconota nella slot») -> le procedure giuste con il punto esatto. Tutto nel
// browser, senza intelligenza artificiale: niente crediti, niente testo mandato fuori, e le risposte
// sono sempre parole della procedura. Motore puro (niente pagina): si prova anche con node.
//
// Come cerca: toglie le parole che non dicono niente, riduce ogni parola alla radice (banconote ->
// banconot), aggiunge i modi di dire equivalenti (ladro -> furto), corregge gli errori di battitura
// con le parole che esistono davvero nelle procedure, e da il voto a ogni PARAGRAFO: parole rare,
// parole nel titolo, quante parti della domanda ci sono, quanto sono vicine.
// ============================================================
(function () {
  'use strict';
  const piano = (s) =>
    String(s || '')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[’`´]/g, "'");
  // parole che in una domanda non dicono di che cosa si parla
  const VUOTE = new Set(
    (
      'a ad ai al alla alle allo agli all anche ancora ma mi ti si ci vi lo la li le gli ne il i un uno una e ed o od se che chi cui cosa cose come ' +
      'quando dove quale quali quanto quanti quanta quante perche con per tra fra da dal dalla dalle dallo dagli dai dall di del della delle dello degli dei dell ' +
      'in nel nella nelle nello negli nei nell su sul sulla sulle sullo sugli sui sull sono e essere stato stata stati state era erano sia siamo ho hai ha abbiamo hanno ' +
      'avere avuto devo devi deve dobbiamo devono dovrei bisogna fare faccio fai fa facciamo fanno fatto posso puoi puo possiamo possono potrei voglio vuole vorrei ' +
      'questo questa questi queste quello quella quelli quelle suo sua suoi sue mio mia tuo tua loro lui lei io tu noi voi non piu meno molto poco tutto tutti tutta tutte ' +
      'qualcuno qualcosa caso casi succede successo capita procedura procedure serve servono spiega spiegami dimmi sapere vorrei quindi poi gia solo dopo prima durante ' +
      'mentre allora ecco cioe tipo per favore grazie ciao buongiorno c d l un qual sto sta stanno stiamo comportarsi comporto comportare comportamento regola regole ' +
      'chiede chiedo chiedere chiedono arriva arrivo arrivano succedere messo mette mettere metto dico detto danno do dare dato qualche ogni volta volte giorno giorni tanto troppo ' +
      'spetta spettano spettanza diritto altro altra altri altre qui li la dentro fuori sotto sopra viene vengono venire va vado vanno andare uso usare dice dire giusto corretta corretto corrette corretti'
    ).split(/\s+/),
  );
  // RADICE: accorcia le desinenze italiane quel tanto che basta (banconota/banconote, pagare/pagato/
  // pagamento, trovato/trovare). Meglio lasciare due parole separate che unirne due diverse
  const SUFFISSI = [
    ['azioni', 'a'],
    ['azione', 'a'],
    ['amenti', 'a'],
    ['amento', 'a'],
    ['imenti', 'i'],
    ['imento', 'i'],
    ['izioni', 'i'],
    ['izione', 'i'],
    ['ezioni', ''],
    ['ezione', ''],
    ['atori', 'a'],
    ['atore', 'a'],
    ['atrici', 'a'],
    ['atrice', 'a'],
    ['mente', ''],
    ['bili', ''],
    ['bile', ''],
    ['andosi', 'a'],
    ['endosi', 'e'],
    ['ando', 'a'],
    ['endo', 'e'],
    ['arsi', 'a'],
    ['ersi', 'e'],
    ['irsi', 'i'],
    ['arlo', 'a'],
    ['arla', 'a'],
    ['arli', 'a'],
    ['arle', 'a'],
    ['are', 'a'],
    ['ere', 'e'],
    ['ire', 'i'],
    ['ato', 'a'],
    ['ata', 'a'],
    ['ati', 'a'],
    ['ate', 'a'],
    ['uto', 'e'],
    ['uta', 'e'],
    ['uti', 'e'],
    ['ute', 'e'],
    ['ito', 'i'],
    ['ita', 'i'],
    ['iti', 'i'],
    ['ite', 'i'],
  ];
  const memoRad = new Map();
  function radice(w) {
    let r = memoRad.get(w);
    if (r !== undefined) return r;
    r = w;
    if (/^[a-z]+$/.test(w) && w.length > 4) {
      for (const [s] of SUFFISSI)
        if (w.endsWith(s) && w.length - s.length >= 4) {
          r = w.slice(0, -s.length);
          break;
        }
      if (r === w) r = w.replace(/(chi|che|ghi|ghe)$/, (x) => x[0]).replace(/[aeiou]{1,2}$/, '');
      r = r.replace(/h$/, '').replace(/([^aeiou])\1$/, '$1');
      if (r.length < 3) r = w;
    } else if (/^[a-z]+$/.test(w) && w.length === 4) r = w.replace(/[aeiou]$/, '');
    memoRad.set(w, r);
    return r;
  }
  const parole = (s) => piano(s).match(/[a-z0-9]+(?:[_&][a-z0-9]+)*/g) || [];

  // MODI DI DIRE: ogni riga e un gruppo di parole che in sala si usano una per l altra. La prima parola
  // non ha niente di speciale. «frasi»: due o piu parole valgono insieme
  const GRUPPI = [
    'banconota biglietto soldi denaro contante contanti cartamoneta',
    'slot macchinetta aaga slotmachine',

    'falso falsa contraffatto fasullo sospetto falsario',
    'cliente ospite giocatore avventore visitatore persona',
    'smarrito perso dimenticato perduto ritrovato trovato rinvenuto lasciato abbandonato',
    'rubato rubare furto ladro sottratto borseggio',
    'litigio lite litigano rissa aggressivo aggressione violento conflitto picchiare minaccia minacce urla arrabbiato alterazione',
    'ubriaco alcol alcool ebbrezza ebbro bevuto alterato molesto disturba disturbo',
    'malato malattia ammalato influenza',
    'infortunio incidente ferito caduta male infortunato sinistro',
    'svenuto malore svenimento ambulanza 144 soccorso soccorsi sanitario medico',
    'incendio fuoco fumo fiamme evacuazione evacuare',
    'minorenne minorenni minore ragazzino giovane maggiorenne 18',
    'escluso esclusione autoesclusione autoescludere autoescludersi escludere bandito interdetto',
    'documento identita passaporto carta permesso identificazione identificare',
    'ingresso entrata entrare accesso ammissione',
    'vestito abbigliamento abito dress vestiti vestirsi pantaloncini',
    'cappotto giacca guardaroba capo indumento borsa zaino',
    'targhetta numero contromarca scontrino ticket',
    'incastrato bloccato inceppato guasto rotto malfunzionamento difettoso funziona',
    'accreditato accredito credito caricato caricare ricarica',
    'rimborso rimborsare restituire restituzione ridare indietro',
    'vincita vinto vincere jackpot premio',
    'pagare pagamento pagato versare versamento erogare pagata',
    'cassa cassiere cassiera sportello',
    'ammanco manca mancanza mancante differenza eccedenza discrepanza buco',
    'fondo dotazione bilancio chiusura conteggio',
    'cambio cambiare convertire conversione valuta estera euro',
    'prelievo prelevare bancomat carta credito postcard',
    'gettone gettoni fiche fiches chip chips',
    'croupier impiegato dealer',
    'errore sbaglio sbagliato sbagliare erroneo errato',
    'contestazione disputa reclamo lamentela protesta contesta reclama lamenta contestata',
    'telecamera telecamere cctv video registrazione sorveglianza immagini filmato',
    'chiave chiavi traka',
    'allarme allarmi antifurto rapina',
    'privacy dati personali protezione',
    'riciclaggio lrd soglia registrazione',
    'dipendenza ludopatia problematico patologico prevenzione troppo spesso',
    'vacanza vacanze ferie congedo',
    'turno turni piano orario presenza',
    'ritardo tardi assenza assente',
    'collaboratore dipendente impiegato personale collega',
    'licenziamento licenziare disdetta dimissioni',
    'stipendio salario paga busta',
    'ammonimento richiamo disciplinare provvedimento',
    'mancia mance tronc',
    'pulizia pulizie pulire sporco',
    'fumare sigaretta fumo fumatori',
    'pacco posta merce corrispondenza consegna',
    'password account computer pc software accesso',
    'backup salvataggio ripristino',
    'fattura ordine fornitore',
    'regalo omaggio gadget buono',
    'tessera carta cashless lugano class',
    'mazzo carte mischiata mischiare',
    'pallina roulette cilindro',
    'polizia agente agenti autorita ispettore commissione cfcg',
    'diffida allontanare allontanamento espulsione espellere cacciare',
    'parcheggio valet parking autosilo posteggio',
    'auto macchina veicolo vettura automobile',
    'danno danneggiato rovinato rigato graffiato rotto ammaccato sinistro',
    'mangiato accreditato trattenuto',
    'telefono cellulare portafoglio orologio occhiali oggetto oggetti',
    'stornare storno annullare annullamento',
    'consegnare consegna',
    'segnato marcato difettoso danneggiato rovinato',
    'distruggere distruzione eliminare smaltimento smaltire',
    'domanda richiesta richiedere',
    'timbrare timbratura badge timbro',
    'casa domicilio smart working telelavoro',
    'comprare acquistare acquisto acquisti',
    'pareggio egalite stand tie',
    'caveau cassaforte tesoro',
    'trasporto portavalori valori',
    'controllo verifica controllare verificare',
    'chiamare avvisare informare notificare segnalare contattare comunicare',
    'aprire apertura apro',
    'chiudere chiusura chiudo',
    'limite massimo importo cifra soglia',
  ];
  const FRASI = [
    [/\b(si|e|sta)\s+(sente|sentito|sentita)\s+male\b/g, ' malore soccorso '],
    [/\bsta\s+male\b/g, ' malore soccorso '],
    [/\bcarta\s+d'?\s*identita\b/g, ' documento identita '],
    [/\bnon\s+(va|funziona|parte|accende|legge)\b/g, ' malfunzionamento guasto '],
    [/\b(sotto|meno di|non ha)\s+(i\s+)?(18|diciotto)\b/g, ' minorenne '],
    [/\bmacchina\s+(da gioco|slot)\b|\bslot\s+machine\b/g, ' slot '],
    [/\bcarta\s+di\s+credito\b/g, ' cartacredito credito carta '],
    [/\bsoldi\s+(per terra|a terra)\b/g, ' denaro trovato '],
    [/\bper\s+terra\b/g, ' trovato '],
    [/\bblack\s?jack\b/g, ' black jack '],
    [/\bbill\s*box\b/g, ' bill box '],
    [/\bgioc\w+\s+(troppo|sempre|tanto)\b/g, ' problematico dipendenza '],
    [/\bcarta\s+(ec|maestro|bancomat|postcard)\b/g, ' bancomat ec '],
    [/\bcommissione\s+federale\b/g, ' cfcg '],
    [/\bda\s+casa\b/g, ' smart working '],
  ];
  const _sin = new Map(); // radice -> Set di radici equivalenti
  GRUPPI.forEach((g) => {
    const rad = [...new Set(g.split(' ').map(radice))];
    rad.forEach((r) => {
      if (!_sin.has(r)) _sin.set(r, new Set());
      rad.forEach((x) => x !== r && _sin.get(r).add(x));
    });
  });

  // ---------- TESTO DELLA PROCEDURA ----------
  // da un PDF o da un documento: via intestazioni e pie di pagina ripetuti, la tabella «Flusso /
  // Documento / Resp.» diventa testo normale (le colonne di destra non si mischiano alle frasi)
  // solo sigle (SUP_FBS, CAS) o nomi di documenti e strumenti: niente cifre, niente parole comuni
  const _DOCUMENTI =
    /^(formulari[oa]|rapport[oi]|registr[oi]|document[oi]|ricevut[ae]|modul[oi]|cliente|sistema|list[ae]|bust[ae]|verbal[ei]|protocoll[oi]|e-?mail|telefono|programma|foglio|cassa|carta|carte|servizio|chiav[ei]|contratto|procedura|allegat[oi]|informatico|tool|software|excel|report|scontrino|biglietto|timbro|firma)$/i;
  const _soloSigle = (x) =>
    String(x)
      .split(/[\s,;/]+/)
      .filter(Boolean)
      .every(
        (w) =>
          (/^[A-ZÀ-Ü][A-ZÀ-Ü&_.\-()]*$/.test(w) && !/^(NO|SI|SÌ|CHF|EUR)$/.test(w)) ||
          _DOCUMENTI.test(w.replace(/[.:]$/, '')),
      );
  function pulisci(testo) {
    const pagine = String(testo || '')
      .replace(/\r/g, '')
      .split('\f');
    const righe = pagine.join('\n').split('\n');
    const conta = {};
    righe.forEach((r) => {
      const k = r.trim();
      if (k) conta[k] = (conta[k] || 0) + 1;
    });
    const out = [];
    let tabella = false;
    let colonne = null; // ultima riga piena di una tabella
    let nRiga = 0;
    righe.forEach((r0) => {
      nRiga++;
      // resti della colonna di destra attaccati alla frase («banconota INFORMATIC»)
      let r = r0
        .replace(/\sINFORMATIC\b(\s+O\.?(?=\s|$))?/g, ' ')
        .replace(/\t/g, '    ')
        .replace(/[-•▪●◦]/g, '•');
      const t = r.trim();
      if (/^(Data\s*:|Versione\s*:|Approvato\s*:|Pag(ina)?\.?\s*\d+\s*(a|di|\/)\s*\d+)/i.test(t)) return;
      if (/\b(Versione\s*:|Approvato\s*:|Pag(ina)?\.?\s+\d+\s+(a|di)\s+\d+)/i.test(t)) {
        r = r.replace(/\s*(Data\s*:.*|Versione\s*:.*|Approvato\s*:.*|Pag(ina)?\.?\s+\d+\s+(a|di)\s+\d+.*)$/i, '');
        if (!r.trim() || /^(\d{1,2}-\d{3}|DL[_ ]?\d\d)/.test(r.trim())) return;
      }
      if (t && conta[t] > 2 && /^(\d{1,2}-\d{3}|DL[_ ]?\d\d)/.test(t)) return;
      if (/^\s*Flusso\b.*(Document|Resp)/i.test(r) || /Attivit[aà].*\bDocument.*Resp/i.test(r)) {
        tabella = true;
        return;
      }
      if (!t) {
        out.push('');
        return;
      }
      // LE COLONNE. Nella tabella del processo la colonna di destra porta sigle e nomi di documenti: si
      // tengono a parte (si vedono sotto il paragrafo). Qualunque altra cosa (importi, «vietato», giorni)
      // resta sulla SUA riga: non deve sparire niente
      const celle = [];
      const reC = /\S(?:\s{0,2}\S)*/g;
      let mc;
      while ((mc = reC.exec(r)))
        celle.push({ x: mc.index, fine: mc.index + mc[0].length, s: mc[0].replace(/\s{2,}/g, ' ') });
      const lato = (l) => l.every((c) => _soloSigle(c.s));
      if (tabella && celle.length === 1 && celle[0].x > 50 && lato(celle)) {
        out.push({ t: '', d: celle[0].s });
        return;
      }
      if (celle.length > 1 && celle[0].s.length > 28 && celle[1].x > 52 && tabella && lato(celle.slice(1))) {
        out.push({
          t: celle[0].s,
          d: celle
            .slice(1)
            .map((c) => c.s)
            .join(' · '),
        });
        return;
      }
      const numerato = /^\d{1,2}(\.\d{1,2})*[.)]?\s/.test(t);
      const valori = celle.slice(1).some((c) => /\d/.test(c.s)) || celle.length > 2;
      if (celle.length > 1 && !/^[•\-–.]$/.test(celle[0].s) && (tabella || (!numerato && valori))) {
        // cella vuota: si riconosce dalla riga piena piu vicina della stessa tabella e resta vuota («—»)
        if (!colonne || nRiga - colonne.riga > 6 || celle.length > colonne.c.length)
          colonne = { riga: nRiga, c: celle.map((c) => [c.x, c.fine]) };
        let testoR = celle.map((c) => c.s);
        if (celle.length < colonne.c.length && colonne.c.length > 2) {
          const posto = colonne.c.map(() => '—');
          let ok = true;
          let da = 0;
          celle.forEach((c) => {
            let m = -1;
            let v = Infinity;
            colonne.c.forEach(([a, b], k) => {
              if (k < da) return;
              const d = Math.min(Math.abs(c.x - a), Math.abs(c.fine - b), Math.abs((c.x + c.fine) / 2 - (a + b) / 2));
              if (d < v) {
                v = d;
                m = k;
              }
            });
            if (m < 0 || v > 8) ok = false;
            else {
              posto[m] = c.s;
              da = m + 1;
            }
          });
          if (ok) testoR = posto;
        }
        colonne.riga = nRiga;
        out.push(testoR.join(' | '));
        return;
      }
      out.push(r);
    });
    return out;
  }
  const eTitolo = (t, prec) => {
    if (!t || t.length > 90 || t.includes(' | ') || /^[•\-–]/.test(t)) return false;
    if (/^\d{1,2}(\.\d{1,2})*[.)]?\s+\S/.test(t) && t.length < 80 && !/[;,]$/.test(t)) return true;
    if (/^[A-ZÀ-Ü0-9][A-ZÀ-Ü0-9 ,.'’()&/\-–]{4,}$/.test(t) && /[A-ZÀ-Ü]{4}/.test(t)) return true;
    return !prec && /:$/.test(t) && t.length < 70 && /^[A-ZÀ-Ü]/.test(t);
  };
  // paragrafi: [{ tit, testo, chi }] — un titolo comincia un paragrafo nuovo; quelli lunghi si dividono
  function paragrafi(testo) {
    const righe = pulisci(testo);
    const out = [];
    let p = { tit: '', righe: [], chi: [] };
    let grande = ''; // ultimo titolo tutto maiuscolo
    const chiudi = () => {
      const t = p.righe
        .join('\n')
        .replace(/\n{2,}/g, '\n')
        .trim();
      if (t || p.tit)
        out.push({ tit: p.tit, sopra: grande && grande !== p.tit ? grande : '', testo: t, chi: [...new Set(p.chi)] });
    };
    let vuota = true;
    righe.forEach((x) => {
      const o = typeof x === 'object';
      const t = (o ? x.t : x).replace(/\s{2,}/g, ' ').trim();
      if (o && x.d)
        p.chi.push(
          ...x.d
            .split(/ · |[;,]\s*/)
            .map((y) => y.trim())
            .filter(Boolean),
        );
      if (!t) {
        if (!o) vuota = true;
        return;
      }
      if (eTitolo(t, !vuota)) {
        chiudi();
        if (/^[^a-zà-ü]+$/.test(t) && !/^\d/.test(t)) grande = t;
        p = { tit: t, righe: [], chi: [] };
        vuota = false;
        return;
      }
      const parN = p.righe.join(' ').split(' ').length;
      if (vuota && parN > 130 && !/^[•\-–]/.test(t)) {
        const tit = p.tit;
        chiudi();
        p = { tit: tit, righe: [], chi: [] };
      }
      // la riga continua la frase di prima (a capo del PDF), salvo elenchi
      const u = p.righe.length - 1;
      if (
        u >= 0 &&
        !/^[•\-–]|^\d+[.)]/.test(t) &&
        !vuota &&
        !/[.;:]$/.test(p.righe[u]) &&
        !t.includes(' | ') &&
        !p.righe[u].includes(' | ')
      )
        p.righe[u] += ' ' + t;
      else p.righe.push(t);
      vuota = false;
    });
    chiudi();
    // un titolo senza testo si unisce al paragrafo dopo
    return out.reduce((a, x) => {
      const pr = a[a.length - 1];
      if (pr && !pr.testo && x.testo && !/^[^a-zà-ü]+$/.test(pr.tit)) {
        x.tit = pr.tit + (x.tit ? ' › ' + x.tit : '');
        a[a.length - 1] = x;
      } else a.push(x);
      return a;
    }, []);
  }

  // ---------- INDICE ----------
  // parti che ci sono in tutte le procedure e non dicono che cosa fare
  const CONTORNO =
    /^(collaboratori coinvolti|obiettivo|scopo|abbreviazioni|allegati|documenti|riferimenti|indice)\b|^(il |la |l')?(responsabile|resp\.|impiegat|direttore|supervisor)\b.*\)?:?$/i;
  function costruisci(docs) {
    const pass = [];
    const df = new Map();
    const forme = new Map(); // radice -> parola intera piu usata (per i suggerimenti)
    docs.forEach((d, di) => {
      paragrafi(d.testo).forEach((x, pi) => {
        const campi = { doc: parole(d.titolo), tit: parole(x.tit + ' ' + (x.sopra || '')), testo: parole(x.testo) };
        const tf = new Map();
        const pos = new Map();
        const metti = (w, peso, i) => {
          if (VUOTE.has(w) || w.length < 2) return;
          const r = radice(w);
          tf.set(r, (tf.get(r) || 0) + peso);
          if (i != null) (pos.get(r) || pos.set(r, []).get(r)).push(i);
          const f = forme.get(r) || forme.set(r, new Map()).get(r);
          f.set(w, (f.get(w) || 0) + 1);
        };
        campi.testo.forEach((w, i) => metti(w, 1, i));
        campi.tit.forEach((w) => metti(w, 2.2));
        campi.doc.forEach((w) => metti(w, 1.6));
        if (!tf.size) return;
        tf.forEach((_, r) => df.set(r, (df.get(r) || 0) + 1));
        pass.push({
          di: di,
          pi: pi,
          tit: x.tit,
          sopra: x.sopra,
          testo: x.testo,
          chi: x.chi,
          tf: tf,
          pos: pos,
          n: campi.testo.length + campi.tit.length,
          contorno: CONTORNO.test(x.tit.trim()) || CONTORNO.test((x.sopra || '').trim()),
          radTit: new Set(campi.tit.map(radice)),
        });
      });
    });
    // ARGOMENTI (d.temi): i modi in cui una persona lo chiederebbe, legati al paragrafo che risponde.
    // [{ p: numero del paragrafo o null, f: [frasi] }]
    const temi = [];
    docs.forEach((d, di) => {
      (d.temi || []).forEach((t) => {
        const frasi = (t.f || [])
          .map((f) => [
            ...new Set(
              parole(f)
                .filter((w) => !VUOTE.has(w))
                .map(radice),
            ),
          ])
          .filter((x) => x.length);
        if (!frasi.length) return;
        const tutte = new Set(frasi.flat());
        tutte.forEach((r) => {
          if (!df.has(r)) df.set(r, 0);
        });
        temi.push({ di: di, p: t.p == null ? null : t.p, frasi: frasi, tutte: tutte });
      });
    });
    // in quanti argomenti c e ogni parola (per il peso)
    const dfT = new Map();
    temi.forEach((t) => t.tutte.forEach((r) => dfT.set(r, (dfT.get(r) || 0) + 1)));
    const N = pass.length || 1;
    const media = pass.reduce((a, p) => a + p.n, 0) / N;
    const radDoc = docs.map(
      (d) =>
        new Set(
          parole(d.titolo)
            .filter((w) => !VUOTE.has(w))
            .map(radice),
        ),
    );
    const par = new Map();
    pass.forEach((p) => par.set(p.di + '|' + p.pi, p));
    return {
      par: par,
      docs: docs,
      pass: pass,
      temi: temi,
      dfT: dfT,
      df: df,
      N: N,
      media: media,
      forme: forme,
      radDoc: radDoc,
    };
  }
  // distanza fra due parole (lettere cambiate, tolte, aggiunte, scambiate), fino a max
  function distanza(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let p2 = null;
    let p = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const c = [i];
      let min = i;
      for (let j = 1; j <= b.length; j++) {
        c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (p2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
          c[j] = Math.min(c[j], p2[j - 2] + 1);
        if (c[j] < min) min = c[j];
      }
      if (min > max) return max + 1;
      p2 = p;
      p = c;
    }
    return p[b.length];
  }
  // SIGNIFICATI VICINI (libs/parole-it.json: dai vettori fastText dell italiano, pubblici, ridotti): una
  // parola che nelle procedure non c e («furgone») trova quelle con un senso simile («portavalori»)
  let _vet = null;
  function vettori(j) {
    const bin = typeof atob === 'function' ? atob(j.v) : Buffer.from(j.v, 'base64').toString('binary');
    const v = new Int8Array(bin.length);
    for (let i = 0; i < bin.length; i++) v[i] = bin.charCodeAt(i);
    const pos = new Map();
    j.r.split(' ').forEach((x, i) => pos.set(x, i));
    const norma = new Float32Array(pos.size);
    for (let i = 0; i < pos.size; i++) {
      let a = 0;
      for (let k = 0; k < j.n; k++) a += v[i * j.n + k] * v[i * j.n + k];
      norma[i] = Math.sqrt(a) || 1;
    }
    _vet = { n: j.n, v: v, pos: pos, norma: norma };
  }
  // senso di una frase intera: media dei significati delle sue parole, le piu rare pesano di piu
  function senso(radici, peso) {
    if (!_vet) return null;
    const n = _vet.n;
    const o = new Float32Array(n);
    let c = 0;
    radici.forEach((r) => {
      const a = _vet.pos.get(r);
      if (a === undefined) return;
      const p = peso(r) / _vet.norma[a];
      for (let k = 0; k < n; k++) o[k] += p * _vet.v[a * n + k];
      c++;
    });
    if (!c) return null;
    let m = 0;
    for (let k = 0; k < n; k++) m += o[k] * o[k];
    m = Math.sqrt(m) || 1;
    for (let k = 0; k < n; k++) o[k] /= m;
    return o;
  }
  function vicine(ix, r) {
    if (!_vet || !_vet.pos.has(r)) return [];
    if (!ix.vic) ix.vic = new Map();
    if (ix.vic.has(r)) return ix.vic.get(r);
    const a = _vet.pos.get(r);
    const n = _vet.n;
    const out = [];
    ix.df.forEach((_, x) => {
      const b = _vet.pos.get(x);
      if (b === undefined || b === a) return;
      let s = 0;
      for (let k = 0; k < n; k++) s += _vet.v[a * n + k] * _vet.v[b * n + k];
      s /= _vet.norma[a] * _vet.norma[b];
      if (s >= 0.5) out.push([x, s]);
    });
    out.sort((x, y) => y[1] - x[1]);
    ix.vic.set(r, out.slice(0, 12));
    return ix.vic.get(r);
  }
  // la domanda -> concetti: [{ parola, radici: Map radice->peso, idf }]
  function concetti(ix, domanda) {
    let q = piano(domanda);
    const codice = /\b(\d{1,2})\s*[-_. ]\s*(\d{3})\b/.exec(q);
    const extra = [];
    FRASI.forEach(([re, ag]) => {
      if (re.test(q)) extra.push(...ag.trim().split(' '));
      re.lastIndex = 0;
      q = q.replace(re, ' ');
    });
    const visti = new Set();
    const out = [];
    const corrette = [];
    // le parole aggiunte da una frase formano un concetto solo
    if (extra.length) out.push({ parola: extra[0], radici: new Map(extra.map((w) => [radice(w), 1])) });
    parole(q)
      .filter((w) => !VUOTE.has(w) && (w.length > 2 || /\d/.test(w)))
      .forEach((w) => {
        const r = radice(w);
        if (visti.has(r)) return;
        visti.add(r);
        const m = new Map();
        if (ix.df.has(r)) m.set(r, 1);
        (_sin.get(r) || new Set()).forEach((x) => ix.df.has(x) && m.set(x, Math.max(m.get(x) || 0, 0.62)));
        // solo se non e una parola italiana vera («risotto» non e «ridotto» scritto male)
        if (!m.size && w.length > 3 && !(_vet && _vet.pos.has(r))) {
          // non esiste: parola composta o errore di battitura
          const max = w.length >= 8 ? 2 : 1;
          let best = null;
          const cand = new Set([...ix.df.keys(), ..._sin.keys()]);
          cand.forEach((x) => {
            if (x.length < 3 || x[0] !== r[0]) return;
            const d = r.length >= 5 && x.startsWith(r) ? 0.5 : distanza(r, x, max);
            const f = ix.df.get(x) || 0;
            if (d <= max && (!best || d < best.d || (d === best.d && f > best.f))) best = { x: x, d: d, f: f };
          });
          if (best) {
            if (ix.df.has(best.x)) m.set(best.x, 0.85);
            (_sin.get(best.x) || new Set()).forEach((x) => ix.df.has(x) && m.set(x, 0.55));
            const f = ix.forme.get(best.x);
            if (f) corrette.push([w, [...f].sort((a, b) => b[1] - a[1])[0][0]]);
          }
        }
        vicine(ix, r).forEach(([x, v]) => {
          const p = Math.min(_PESI.vicMax, (v - 0.35) * _PESI.vic);
          if (p > (m.get(x) || 0)) m.set(x, p);
        });
        out.push({ parola: w, radici: m });
      });
    // due parole della domanda dello stesso gruppo (banconota, soldi) sono un concetto solo
    const uniti = [];
    out.forEach((c) => {
      const pr = [...c.radici].find(([, p]) => p === 1);
      const u =
        pr &&
        uniti.find(
          (x) =>
            (x.radici.get(pr[0]) || 0) > 0 &&
            _sin.get(pr[0]) &&
            [...x.radici].some(([k, p]) => p === 1 && _sin.get(pr[0]).has(k)),
        );
      if (u) c.radici.forEach((p, k) => u.radici.set(k, Math.max(u.radici.get(k) || 0, p)));
      else uniti.push(c);
    });
    // quanto e raro il CONCETTO (in quanti paragrafi c e almeno una delle sue parole): un sinonimo raro
    // non deve pesare piu della parola comune che sostituisce («cliente», «ospite»)
    uniti.forEach((c) => {
      let n = 0;
      if (c.radici.size)
        ix.pass.forEach((p) => {
          for (const r of c.radici.keys())
            if (p.tf.has(r)) {
              n++;
              break;
            }
        });
      c.trovata = c.radici.size > 0;
      c.idf = c.trovata ? Math.log(1 + (ix.N - n + 0.5) / (n + 0.5)) : 3;
      // parole che ci sono dappertutto (cliente, controllo, avvisare): contano poco
      if (n > ix.N * 0.12) c.idf *= 0.55;
    });
    return { concetti: uniti, codice: codice ? parseInt(codice[1]) + '-' + codice[2] : '', corrette: corrette };
  }
  // CERCA: [{ doc, punti, passi: [{ tit, testo, chi, punti }] }], il migliore per primo
  function cerca(ix, domanda, opz) {
    const o = Object.assign({ max: 8, passi: 3 }, opz);
    const q = concetti(ix, domanda);
    const utili = q.concetti.filter((c) => c.trovata);
    const totale = q.concetti.reduce((a, c) => a + c.idf, 0) || 1;
    const K = 1.3;
    const B = 0.6;
    const perDoc = new Map();
    if (utili.length)
      ix.pass.forEach((p) => {
        let s = 0;
        let coperti = 0;
        const dove = [];
        const presi = [];
        utili.forEach((c) => {
          let best = 0;
          let bp = null;
          c.radici.forEach((peso, r) => {
            const f = p.tf.get(r);
            if (!f) return;
            const v =
              ((peso * c.idf * (f * (K + 1))) / (f + K * (1 - B + (B * p.n) / ix.media))) *
              (p.radTit.has(r) ? 1.25 : 1);
            if (v > best) {
              best = v;
              bp = { r: r, peso: peso };
            }
          });
          if (!best) return;
          s += best;
          coperti += c.idf * (bp.peso === 1 ? 1 : bp.peso > 0.6 ? 0.85 : bp.peso);
          presi.push(bp.r);
          if (p.pos.has(bp.r)) dove.push(p.pos.get(bp.r));
        });
        if (!s) return;
        // quante parti della domanda ci sono: conta piu di tutto
        const cop = coperti / totale;
        s *= 0.35 + 1.3 * cop * cop;
        // vicine fra loro
        if (dove.length > 1) {
          let min = Infinity;
          dove[0].slice(0, 30).forEach((a) => {
            let l = a;
            let h = a;
            for (let i = 1; i < dove.length; i++) {
              const v = dove[i].reduce((m, x) => (Math.abs(x - a) < Math.abs(m - a) ? x : m), dove[i][0]);
              l = Math.min(l, v);
              h = Math.max(h, v);
            }
            min = Math.min(min, h - l);
          });
          s *= 1 + 0.45 / (1 + min / 12);
        }
        if (p.contorno) s *= 0.45;
        const d = perDoc.get(p.di) || perDoc.set(p.di, []).get(p.di);
        d.push({ p: p, s: s, cop: cop, presi: presi });
      });
    // ARGOMENTI: quanto la domanda somiglia a un modo di chiederlo gia noto
    const NT = ix.temi.length || 1;
    const pT = (r) => Math.log(1 + NT / (1 + (ix.dfT.get(r) || 0)));
    const pesi = q.concetti.map((c) => {
      let v = 0;
      c.radici.forEach((p, r) => (v = Math.max(v, p === 1 ? pT(r) : 0)));
      // parola che nelle procedure non c e: pesa come una rara, anche se ne ha di vicine nel senso
      if (!v) v = pT('');
      return v || 3;
    });
    const totT = pesi.reduce((a, b) => a + b, 0) || 1;
    if (_vet && !ix.sensi) {
      ix.sensi = true;
      ix.temi.forEach((t) => (t.sensi = t.frasi.map((f) => senso(f, pT)).filter(Boolean)));
    }
    const qRad = [
      ...new Set(
        parole(domanda)
          .filter((w) => !VUOTE.has(w))
          .map(radice),
      ),
    ];
    const qSenso = senso(qRad, pT);
    const perTema = new Map(); // di -> [{ p, sim }]
    ix.temi.forEach((t) => {
      // somiglianza di senso con il modo di chiederlo piu vicino
      let cs = 0;
      if (qSenso && t.sensi)
        t.sensi.forEach((v) => {
          let x = 0;
          for (let k = 0; k < v.length; k++) x += v[k] * qSenso[k];
          if (x > cs) cs = x;
        });
      const sen = Math.max(0, (cs - _PESI.senDa) / (1 - _PESI.senDa));
      let tocca = false;
      for (const c of utili) {
        for (const r of c.radici.keys())
          if (t.tutte.has(r)) {
            tocca = true;
            break;
          }
        if (tocca) break;
      }
      if (!tocca && sen < 0.3) return;
      const somiglia = (insieme, lunga) => {
        let a = 0;
        const usate = new Set();
        q.concetti.forEach((c, i) => {
          let m = 0;
          c.radici.forEach((p, r) => {
            if (!insieme.has(r)) return;
            usate.add(r);
            if (p > m) m = p;
          });
          a += m * pesi[i];
        });
        if (!lunga) return a / totT;
        // quanto della frase resta fuori dalla domanda
        let f = 0;
        let u = 0;
        insieme.forEach((r) => {
          f += pT(r);
          if (usate.has(r)) u += pT(r);
        });
        return (a / totT) * (0.45 + 0.55 * (u / (f || 1)));
      };
      let best = 0;
      t.frasi.forEach((f) => (best = Math.max(best, somiglia(new Set(f), true))));
      const sim = (1 - _PESI.sen) * (0.7 * best + 0.3 * somiglia(t.tutte, false)) + _PESI.sen * sen;
      // per dire «l ho trovata» servono le parole, non solo un senso vicino
      const certa = best;
      if (sim > 0.12) (perTema.get(t.di) || perTema.set(t.di, []).get(t.di)).push({ p: t.p, sim: sim, certa: certa });
    });
    perTema.forEach((_, di) => perDoc.has(di) || perDoc.set(di, []));
    const ris = [];
    perDoc.forEach((l, di) => {
      l.sort((a, b) => b.s - a.s);
      // il paragrafo migliore, piu un aiuto se tutta la procedura parla di quello
      const s = l.length ? l[0].s + 0.22 * (l[1] ? l[1].s : 0) + 0.12 * (l[2] ? l[2].s : 0) : 0;
      let t = 0;
      utili.forEach((c) => {
        let b = 0;
        c.radici.forEach((peso, r) => ix.radDoc[di].has(r) && (b = Math.max(b, peso)));
        t += (b * c.idf) / totale;
      });
      const tm = (perTema.get(di) || []).sort((a, b) => b.sim - a.sim);
      // documenti di un ambito solo (manuali dei giochi, online, evacuazione): valgono pieno se la domanda
      // nomina quello di cui parlano, altrimenti restano dietro alle procedure di ogni giorno
      const nomina = [...ix.radDoc[di]].some((r) => qRad.includes(r));
      const pr = nomina ? 1 : parseFloat(ix.docs[di].priorita) || 1;
      ris.push({
        doc: ix.docs[di],
        di: di,
        lex: s * (1 + 0.8 * t) * pr,
        sim: tm.length ? tm[0].sim * (0.35 + 0.65 * pr) + 0.05 * (tm[1] ? tm[1].sim : 0) : 0,
        l: l,
        tm: tm,
      });
    });
    const maxL = ris.reduce((a, x) => Math.max(a, x.lex), 0) || 1;
    // il testo conta quanto la domanda e coperta: il migliore di una ricerca povera non vale come uno pieno
    const copM = ris.reduce((a, x) => Math.max(a, x.l.length ? x.l[0].cop : 0), 0);
    const quanto = (x) => (x.lex / maxL) * (0.4 + 0.6 * copM);
    ris.forEach((x) => {
      x.punti = _PESI.lex * quanto(x) + _PESI.tema * x.sim;
      x.cop = Math.max(x.l.length ? x.l[0].cop * 0.9 : 0, x.tm.length ? x.tm[0].certa * 1.1 : 0);
      // i punti da mostrare: quelli degli argomenti e quelli trovati nel testo, dal piu forte
      const voto = new Map();
      const lm = x.l.length ? x.l[0].s : 1;
      x.l.slice(0, 12).forEach((y) => voto.set(y.p.pi, { pi: y.p.pi, v: (_PESI.lex * quanto(x) * y.s) / lm }));
      x.tm.slice(0, 6).forEach((y) => {
        if (y.p == null) return;
        const g = voto.get(y.p) || voto.set(y.p, { pi: y.p, v: 0 }).get(y.p);
        g.v = Math.max(g.v, g.v * 0.5 + _PESI.tema * y.sim);
      });
      x.passi = [...voto.values()]
        .sort((a, b) => b.v - a.v)
        .slice(0, o.passi)
        .filter((y, i, a) => y.v > a[0].v * 0.45)
        .map((y) => ({ p: ix.par.get(x.di + '|' + y.pi), s: y.v }))
        .filter((y) => y.p);
    });
    if (q.codice)
      ix.docs.forEach((d, di) => {
        if (d.codice !== q.codice) return;
        const r = ris.find((x) => x.di === di);
        if (r) r.punti += 1e4;
        else
          ris.push({
            doc: d,
            di: di,
            punti: 1e4,
            cop: 1,
            passi: ix.pass
              .filter((p) => p.di === di && !p.contorno)
              .slice(0, 1)
              .map((p) => ({ p: p, s: 1, presi: [] })),
          });
      });
    ris.sort((a, b) => b.punti - a.punti);
    const max = ris.length ? ris[0].punti : 0;
    const radici = new Set();
    utili.forEach((c) => c.radici.forEach((_, r) => radici.add(r)));
    return {
      risultati: ris
        .filter((r) => r.punti > max * 0.42)
        .slice(0, o.max)
        .map((r) => ({
          doc: r.doc,
          punti: r.punti,
          copertura: r.cop,
          passi: r.passi.map((x) => ({
            indice: x.p.pi,
            tit: x.p.tit,
            sopra: x.p.sopra,
            testo: x.p.testo,
            chi: x.p.chi,
            punti: x.s,
          })),
        })),
      radici: radici,
      corrette: q.corrette,
      sicuro: ris.length > 0 && ris[0].cop >= 0.62,
      nonTrovate: q.concetti.filter((c) => !c.trovata).map((c) => c.parola),
    };
  }
  const _PESI = { lex: 1, tema: 3, vic: 1, vicMax: 0.6, sen: 0.3, senDa: 0.45 };
  const mod = {
    PESI: _PESI,
    vettori: vettori,
    cerca: cerca,
    costruisci: costruisci,
    paragrafi: paragrafi,
    radice: radice,
    parole: parole,
    concetti: concetti,
    VUOTE: VUOTE,
  };
  if (typeof window !== 'undefined') window.ProcedureCerca = mod;
  if (typeof module !== 'undefined' && module.exports) module.exports = mod;
})();

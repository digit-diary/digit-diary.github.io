// Testi dei moduli con l AI (v478): nomi, lei/lui, numeri, procedure. Nomi inventati.
// Come si lancia: node test/moduli-testi.test.js
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'moduli-testi.js'), 'utf8');
const persone = [
  'Somma Alberto',
  'Del Prete Carla',
  'Della Pace Bruno',
  'Bianchi Nora',
  'Asta Piero',
  'Verdi Luca',
  'De Santis Pia',
  'Sig. Cognome Nome',
  'Neri Luca',
];
const M = new Function(
  'collaboratoriCache',
  '_idAziendaPrompt',
  src +
    ';return {a:_aiAnonimizza,r:_aiRipristina,g:_moduloGenere,acc:_moduloAccorda,n:_moduloNumeriDiversi,ad:_moduliRegoleAdatte,p:_moduliRegolePulisci,c:_moduliRegoleCitate,pr:_moduloPromptGenera,comp:_moduloComponi,sg:_aiSigle,ve:_moduloVersoImporti,av:_moduloAvvisi,pp:_moduloPrepara,hd:_moduloHaData,rt:_moduliRegoleTesto,campi:_moduloPromptCampi,mappa:()=>_aiNomiMappa};',
)(
  persone.map((nome) => ({ nome })),
  () => 'Casinò',
);
let ok = 0;
let ko = 0;
const eq = (a, b, m) => {
  if (JSON.stringify(a) === JSON.stringify(b)) ok++;
  else {
    ko++;
    console.log('FALLITO ' + m + '\n  atteso   ' + JSON.stringify(b) + '\n  ottenuto ' + JSON.stringify(a));
  }
};
const giro = (t, n) => M.r(M.a(t, n || []));
// il caso segnalato il 22/12/2026
const caso =
  "la collaboratrice Bianchi Nora ha servito il cliente S.re VERDINI Aldo. La somma correttamente registrata è EUR 4210,50, a favore del cliente. La mancata verifica finale della corrispondenza prima della chiusura della transazione. Bianchi Nora ha consegnato solo EUR 3'210.50.";
const an = M.a(caso, ['Sig.ra Bianchi Nora']);
eq(/somma|bianchi|verdini|aldo/i.test(an.replace(/La somma/, '')), false, 'nessun nome vero verso l AI');
eq(
  /La somma correttamente/.test(an) && /a favore del cliente/.test(an) && /finale della corrispondenza/.test(an),
  true,
  'parole comuni intatte',
);
eq(M.r(an), caso, 'andata e ritorno identica');
eq(giro('la somma della pace del prete', []), 'la somma della pace del prete', 'tutte minuscole: niente nomi');
eq(
  M.a('Ha telefonato Somma alle 21', []),
  'Ha telefonato [COLLABORATORE] alle 21',
  'cognome comune con la maiuscola nella frase',
);
eq(
  giro('Ha telefonato Somma alle 21', []),
  'Ha telefonato Somma alle 21',
  'torna come scritto, senza aggiungere il nome',
);
eq(M.a('Somma totale di cassa', []), 'Somma totale di cassa', 'a inizio frase e la parola comune');
eq(
  M.a('Il collega Della Pace era assente, Del Prete no', []),
  'Il collega [COLLABORATORE 2] era assente, [COLLABORATORE] no',
  'cognomi con particella',
);
eq(M.a('de santis e DE SANTIS PIA', []), '[COLLABORATORE] e [COLLABORATORE]', 'cognome non comune anche minuscolo');
eq(M.a('Nora Bianchi e bianchi', ['Bianchi Nora']), '[COLLABORATORE] e bianchi', 'nome al contrario; colore minuscolo');
eq(
  M.a('Luca era in cassa con Neri Luca', []),
  '[COLLABORATORE] era in cassa con [COLLABORATORE]',
  'nome di piu persone: chi e gia nel testo',
);
eq(
  M.a('Verdi ha chiamato Bianchi', ['Bianchi Nora']),
  'Verdi ha chiamato [COLLABORATORE]',
  'la persona del modulo e la prima',
);
eq(
  giro('il cliente Rossi Aldo ha chiesto; Rossi poi è uscito'),
  'il cliente Rossi Aldo ha chiesto; Rossi poi è uscito',
  'cliente: giro completo',
);
eq(M.a('al cliente CHF 500'), 'al cliente CHF 500', 'cliente seguito da una valuta');
eq(
  M.a('Il cliente ha pagato. Cliente non identificato'),
  'Il cliente ha pagato. Cliente non identificato',
  'cliente senza nome',
);
M.a('Bianchi Nora in cassa', ['Sig.ra Bianchi Nora']);
eq(M.r('la Sig.ra [COLLABORATORE] Sig.ra [COLLABORATORE] ha'), 'la Sig.ra Bianchi Nora ha', 'nome doppio');
eq(
  M.r('la [Collaboratore] e [COLLABORATORE 7]'),
  'la Bianchi Nora e [COLLABORATORE 7]',
  'segnaposto sconosciuto resta visibile',
);
// lei / lui
eq(
  [
    M.g('Sig.ra Bianchi Nora', ''),
    M.g('Sig. Verdi Luca', ''),
    M.g('Bianchi Nora', 'la collaboratrice [COLLABORATORE] ha'),
    M.g('Verdi', 'il collaboratore ha'),
    M.g('Verdi Luca', 'alle 21 ha'),
  ],
  ['f', 'm', 'f', 'm', ''],
  'genere',
);
eq(M.g('X', 'la Sig.ra [COLLABORATORE] ha'), 'f', 'genere da Sig.ra nel testo');
eq(M.acc('Si invita formalmente il collaboratore a:', 'f'), 'Si invita formalmente la collaboratrice a:', 'accordo');
eq(
  M.acc('Il/la collaboratore/trice è tenuto. Al collaboratore', 'f'),
  'La collaboratrice è tenuto. Alla collaboratrice',
  'accordo forme doppie',
);
eq(
  M.acc('con il collaboratore [COLLABORATORE 2]', 'f'),
  'con il collaboratore [COLLABORATORE 2]',
  'un altro collega resta com e',
);
eq(M.acc('la collaboratrice', 'm'), 'il collaboratore', 'accordo al maschile');
// numeri
eq(
  M.n("EUR 4210,50 alle 21:49, CHF 3'000", "alle ore 21.49 EUR 4'210.50 e CHF 3000.-"),
  { persi: [], nuovi: [] },
  'stessi numeri scritti in altro modo',
);
eq(
  M.n('CHF 910 alle 21:49 il 5.12.2026', 'CHF 950 alle 21:49 il 05/12/2026 (QM 5-003, art. 33)'),
  { persi: ['910'], nuovi: ['950'] },
  'numero cambiato; procedura e articolo non contano',
);
// procedure
const rg = M.p({
  regole: [
    { codice: 'QM 5-003', titolo: 'T', parole: 'cambi,placche', testo: 'x', controllata: true },
    { codice: '4-003', titolo: 'G', parole: 'guardaroba', testo: 'y' },
    { codice: '5-003', testo: 'doppia' },
    { codice: '', testo: 'z' },
  ],
});
eq(
  rg.regole.map((r) => r.codice),
  ['5-003', '4-003'],
  'elenco pulito: niente doppioni ne vuote',
);
eq(
  M.ad(rg.regole, 'Cambio di CHF in placche').map((r) => r.codice),
  ['5-003'],
  'solo la procedura che c entra',
);
eq(M.ad(rg.regole, 'niente di tutto questo'), [], 'nessuna procedura adatta');
eq(
  M.c('viola QM 5-003, 4-003 e 9-999', '', rg),
  { fuori: ['9-999'], daControllare: ['4-003'] },
  'citazioni fuori elenco e da controllare',
);
eq(/è una DONNA/.test(M.pr('rdi', 'f', '', 'x', 'I')), true, 'istruzioni al femminile');
const co = M.comp(
  'rdi',
  {
    fatto: 'Ha sbagliato. Per i dettagli si rimanda al LOG 123.',
    valutazione: 'La procedura',
    obiettivi: ['- Verificare i valori;', '2) Avvisare SUP_FBS.'],
  },
  'f',
  'IR 55',
);
eq(co.non_conformita, 'Ha sbagliato.\n\nLa procedura.', 'LOG inventato tolto, punto finale');
eq(
  co.obiettivo,
  'Si invita formalmente la collaboratrice a:\n- verificare i valori;\n- avvisare SUP_FBS.',
  'formula e elenco sempre uguali',
);
eq(
  M.comp('rdi', { fatto: 'X. Per i dettagli si rimanda all’IR 55.' }, 'm', 'IR 55').non_conformita,
  'X. Per i dettagli si rimanda all’IR 55.\n\n[procedura da indicare]',
  'IR vero resta; senza procedura lo dice',
);
eq(
  (M.a('ha coperto 3 turni', ['Sig. Verdi Luca']), M.r('il Sig. [COLLABORATORE] ha')),
  'il Sig. Verdi Luca ha',
  'persona non nominata negli appunti',
);
eq(
  M.sg("ha avvisato il supervisor slot e l'ispettore di tavolo; il Supervisor Live Game e il supervisore"),
  "ha avvisato il SUP_FBS e l'ISP; il SUP_LG e il SUP_FBS",
  'sigle come nelle procedure',
);
eq(
  M.sg('segnalare alla Sorveglianza; il Supervisor FoBoSlot (SUP_FBS); la cassiera; la videosorveglianza'),
  'segnalare alla SURV; il SUP_FBS; la CAS; la videosorveglianza',
  'sigle: senza doppioni',
);
eq(
  [
    M.ve("somma registrata EUR 4210,50, consegnato solo EUR 3'210.50"),
    M.ve('registrata EUR 100 e consegnato EUR 150'),
    M.ve('registrata EUR 100, consegnato CHF 90'),
    M.ve('ritardo di 10 minuti'),
  ],
  ['sfavore', 'favore', '', ''],
  'chi ha avuto di meno',
);
eq(
  [
    M.av('ha sbagliato', 'La collaboratrice ha riferito di aver omesso.', [], null).length,
    M.av('dice che era traffico', 'Ha riferito che era traffico.', [], null).length,
  ],
  [1, 0],
  'dichiarazione inventata',
);
// Assistente (v481): contatti e persone esterne, date e ore scritte in modo diverso
{
  const t =
    'Gentile dott. Ferri, tel 079 123 45 67 o +41 91 123 45 67, a.ferri@prova.ch, IBAN CH93 0076 2011 6238 5295 7. Sig. Verdi Luca avvisato, poi Ferri risponde.';
  const an = M.a(t, []);
  eq(/ferri|079|\+41|prova|CH93|verdi/i.test(an), false, 'contatti e persone esterne non inviati');
  eq(M.r(an), t, 'contatti: andata e ritorno identica');
  eq(
    M.a("alla CD08 BERTOLDO ANNA paga CHF 3'000, LOG 7834, 14.12.2026", []).includes('[DATO'),
    false,
    'importi, casse e date non sono contatti',
  );
  const z = { persi: [], nuovi: [] };
  eq(M.n('il 05.01.2027 alle 14', 'il 5 gennaio 2027, alle ore 14:00'), z, 'stessa data e ora');
  eq(M.n('5 gennaio alle 14', 'am 5. Januar 2027 um 14:00 Uhr'), z, 'stessa data in tedesco');
  eq(M.n('5 gennaio alle 9', 'le 5 janvier à 9h'), z, 'francese');
  eq(
    M.n('5 gennaio alle 14', '6 gennaio alle 15'),
    { persi: ['05.01', '14:00'], nuovi: ['06.01', '15:00'] },
    'data e ora cambiate',
  );
  eq(M.n('05.01.2026', '05.01.2027').persi.length, 1, 'anno cambiato');
  eq(M.n('alle 14 CHF 20', 'alle 14 CHF 20'), z, 'uguale');
}
eq(/CHF 15'000|TRAKA|5-002/.test(src), false, 'le procedure non stanno nel codice pubblico');
// "Migliora testo" senza procedura e senza "Dalla revisione delle immagini" (22/12/2026)
{
  const RG = M.p({
    regole: [
      {
        codice: '99-003',
        titolo: 'Cambi',
        parole: 'valuta,placche',
        testo: 'si verificano i valori',
        controllata: true,
      },
    ],
  });
  const t =
    'Dalla revisione delle immagini CCTV si rileva che alle ore 20:15 presso CD03 si presenta il S.re VERDINI Aldo (ITA 01.02.1970) che vuole banconote euro con CHF 4000 in placche. (vendita valuta)\nLa somma correttamente registrata nel sistema corrisponde a Euro 4210,50, tuttavia CAS Bianchi Nora fornisce al cliente solo 3210,50 in banconote euro, quindi 1000 euro in meno.';
  const p = M.pp('rdi', t, 'Sig.ra Bianchi Nora', RG);
  eq(/verdini|aldo|1970|bianchi/i.test(p.anon), false, 'cliente senza la parola cliente e nascita: non inviati');
  eq(M.r(p.anon), t, 'nome e nascita tornano identici');
  M.pp('rdi', t, 'Sig.ra Bianchi Nora', RG);
  eq(
    M.r('[CLIENTE] ha chiesto. [CLIENTE] ha avuto meno.'),
    'VERDINI Aldo (ITA 01.02.1970) ha chiesto. VERDINI Aldo ha avuto meno.',
    'nascita solo la prima volta',
  );
  eq(
    M.a('arriva il S.re VERDINI Luca (ITA 01.02.1970)', []),
    'arriva il S.re [CLIENTE]',
    'cliente con il nome di un collega',
  );
  eq(
    M.a('il S.re Verdi Luca e il S.re Bianchi', ['Bianchi Nora']),
    'il S.re [COLLABORATORE 2] e il S.re [COLLABORATORE]',
    'chi e in anagrafica resta collaboratore',
  );
  const forma = M.rt(RG, RG.regole, 'forma');
  eq(
    [/99-003/.test(forma), /da indicare/.test(forma), /da indicare/.test(M.rt(RG, RG.regole))],
    [true, false, true],
    'Assistente e altri campi: procedure senza segnaposto',
  );
  eq(
    /99-003/.test(M.pp('apprezzamento', 'cambio valuta perfetto', 'Sig.ra Bianchi Nora', RG).regole),
    true,
    'apprezzamento: conosce le procedure',
  );
  eq(M.ve(t), 'sfavore', 'importo prima della valuta, "fornisce"');
  eq(
    [/99-003/.test(p.regole), p.controlli],
    [true, ['Manca la data del fatto: aggiungila nel testo']],
    'procedura proposta; la nascita non e la data',
  );
  eq([M.hd('il 14.12.2026'), M.hd('5 marzo'), M.hd('ITA 01.02.1970')], [true, true, false], 'data del fatto');
  const nc = (f, v) => M.comp('rdi', { fatto: f, valutazione: v }, 'f', t).non_conformita;
  eq(
    nc('In data non specificata, alle ore 20:15, presso CD03, X.', 'La procedura QM 99-003 prevede Y.'),
    'Dalla revisione delle immagini CCTV si rileva che, alle ore 20:15, presso CD03, X.\n\nLa procedura QM 99-003 prevede Y.',
    'CCTV sempre all inizio, niente data non specificata',
  );
  eq(
    nc('Dalla revisione delle immagini CCTV si rileva che X.', 'V.'),
    'Dalla revisione delle immagini CCTV si rileva che X.\n\nV.',
    'CCTV non ripetuta',
  );
  eq(
    M.comp('rdi', { fatto: 'Alle ore 20:15 X.', valutazione: 'V.' }, 'f', 'alle 20:15 X').non_conformita,
    'Alle ore 20:15 X.\n\nV.',
    'CCTV non inventata',
  );
  eq(
    [/obiettivi/.test(M.campi('rdi', true)), /obiettivi/.test(M.campi('rdi'))],
    [false, true],
    'solo la non conformita',
  );
  eq(
    M.av('alle 20:15 EUR 4210,50', "alle 20:15 EUR 4'210.50 e CHF 77", [], null),
    ['Numeri che non erano nei tuoi appunti: 77'],
    'numeri aggiunti',
  );
  eq(M.av('EUR 4210,50', 'x', [], M.p({})).length, 2, 'dato perso ed elenco vuoto');
}
console.log(ok + ' superati, ' + ko + ' falliti');
process.exit(ko ? 1 : 0);

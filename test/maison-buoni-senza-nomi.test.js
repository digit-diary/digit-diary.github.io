// Maison, buoni e nomi (09/12/2026, decisioni del titolare): la cancellazione automatica toglie i
// nomi e lascia i numeri; i buoni dati restano usciti dall inventario; Maison Unico e Maison
// Lounge hanno un valore ma non toccano l inventario; Totali del mese senza nomi; massimo di
// buoni al mese del cliente con avviso e conferma.
// Come si lancia: node test/maison-buoni-senza-nomi.test.js
const fs = require('fs');
const path = require('path');
const leggi = (f) => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8');
const pezzo = (src, inizio) => {
  const i = src.indexOf(inizio);
  if (i < 0) throw new Error('non trovato: ' + inizio);
  return src.slice(i, src.indexOf('\n}\n', i) + 3);
};
const costante = (src, inizio) => {
  const i = src.indexOf(inizio);
  if (i < 0) throw new Error('non trovato: ' + inizio);
  return src.slice(i, src.indexOf('\n};\n', i) + 4);
};
const prom = leggi('promemoria.js');
const help = leggi('maison-helpers.js');
const bud = leggi('maison-budget.js');
const tot = leggi('maison-totali.js');

let passati = 0;
let falliti = 0;
const eq = (r, atteso, nome) => {
  const a = JSON.stringify(r),
    b = JSON.stringify(atteso);
  if (a === b) passati++;
  else {
    falliti++;
    console.log('FALLITO: ' + nome + '\n  atteso   ' + b + '\n  ottenuto ' + a);
  }
};

// tipi di buono come dopo la migrazione 20260935_a (MU e ML senza inventario)
const CONF = {
  BU: 15,
  BL: 40,
  CG: 80,
  WL: 40,
  MU: 15,
  ML: 40,
  _tipi: [
    { codice: 'BU', nome: 'Buono Unico', attivo: true, parole: '', inventario: true },
    { codice: 'BL', nome: 'Buono Lounge', attivo: true, parole: '', inventario: true },
    { codice: 'CG', nome: 'Coupon Gourmet', attivo: true, parole: '' },
    { codice: 'WL', nome: 'Welcome Lounge', attivo: true, parole: '', inventario: true },
    { codice: 'MU', nome: 'Maison Unico', attivo: true, parole: 'maison unico', inventario: false },
    { codice: 'ML', nome: 'Maison Lounge', attivo: true, parole: 'maison lounge', inventario: false },
  ],
};

// ---- 1. configurazione: la spunta «inventario» (assente = accesa) e i menu dell Inventario
const B = new Function(
  'escP',
  'currentReparto',
  'let BUONO_VALORI = {};\n' +
    prom.slice(
      prom.indexOf('const BUONI_TIPI_BASE = ['),
      prom.indexOf('\n];\n', prom.indexOf('const BUONI_TIPI_BASE = [')) + 4,
    ) +
    'let BUONI_TIPI = BUONI_TIPI_BASE.map((t) => Object.assign({ attivo: true, parole: "", inventario: true }, t));\n' +
    pezzo(prom, 'function buonoInInventario(') +
    pezzo(prom, 'function buonoNelSettore(') +
    pezzo(prom, 'function buoniTipi(') +
    pezzo(prom, 'function buoniCodici(') +
    pezzo(prom, 'function _buoniEsc(') +
    pezzo(prom, 'function buonoRegexQta(') +
    pezzo(prom, 'function _buoniDaImpostazione(') +
    pezzo(prom, 'function buoniOpzioniHtml(') +
    'return { _buoniDaImpostazione, buonoInInventario, buoniOpzioniHtml, buoniCodici, buonoRegexQta, tipi: () => BUONI_TIPI, valori: () => BUONO_VALORI };',
)((x) => String(x), 'slots');
B._buoniDaImpostazione(CONF);
eq(
  B.tipi().map((t) => t.codice + ':' + t.inventario),
  ['BU:true', 'BL:true', 'CG:true', 'WL:true', 'MU:false', 'ML:false'],
  '1 inventario letto (CG senza spunta scritta = acceso)',
);
eq(B.valori().MU, 15, '1 Maison Unico vale 15');
eq(B.valori().ML, 40, '1 Maison Lounge vale 40');
const opzInv = B.buoniOpzioniHtml('', 'codice', true);
eq(
  [opzInv.includes('MU'), opzInv.includes('ML'), opzInv.includes('BU')],
  [false, false, true],
  '1 menu Inventario senza MU/ML',
);
const opzMaison = B.buoniOpzioniHtml('', 'codice', false);
eq([opzMaison.includes('MU'), opzMaison.includes('ML')], [true, true], '1 menu Maison con MU/ML');

// ---- 2. numero di persone di Maison Unico: 25 CHF con valore 15 = 2 (stesso calcolo dei buoni)
const { _buoniAutoQty } = new Function(pezzo(prom, 'function _buoniAutoQty(') + 'return { _buoniAutoQty };')();
eq(_buoniAutoQty(25, B.valori().MU, 1, 1), 2, '2 Maison Unico 25 CHF = 2');
eq(_buoniAutoQty(15, B.valori().MU, 1, 1), 1, '2 Maison Unico 15 CHF = 1');

// ---- 3. inventario: le righe senza nome contano, Maison Unico/Lounge no
{
  const fn = new Function(
    'getInventarioReparto',
    'getMaisonReparto',
    'buoniCodici',
    'buonoRegexQta',
    'getMaisonAnonReparto',
    'buonoInInventario',
    "const INV_CAMPO_PAREGGIO = 'pareggio_maison_id';" +
      costante(help, 'const INV_MOV_ETICHETTE = {') +
      pezzo(help, 'function _invMovimentiBuoni(') +
      pezzo(help, 'function calcolaGiacenzaBuoni(') +
      pezzo(help, 'function _contaBuoniFromNote(') +
      'return { _invMovimentiBuoni, calcolaGiacenzaBuoni };',
  );
  const inv = [
    { id: 1, categoria: 'buono', tipo: 'BU', movimento: 'entrata', quantita: 100, data_movimento: '2026-12-01' },
    { id: 2, categoria: 'buono', tipo: 'BL', movimento: 'entrata', quantita: 50, data_movimento: '2026-12-01' },
  ];
  const conNome = [
    { id: 10, nome: 'Rossi', tipo_buono: 'BU', note: '', data_giornata: '2026-12-08' },
    { id: 11, nome: 'Verdi', tipo_buono: 'MU', note: '2MU', data_giornata: '2026-12-08' },
  ];
  const senzaNome = [
    { id: 12, nome: '', tipo_buono: 'BU', note: '2BU', data_giornata: '2026-12-02', categoria_cliente: 'bu' },
    { id: 13, nome: '', tipo_buono: 'BL', note: '', data_giornata: '2026-12-03', categoria_cliente: 'bl' },
    { id: 14, nome: '', tipo_buono: 'ML', note: '3ML', data_giornata: '2026-12-03', categoria_cliente: 'ml' },
  ];
  const f = fn(
    () => inv,
    () => conNome,
    () => B.buoniCodici(false),
    () => B.buonoRegexQta(),
    () => senzaNome,
    B.buonoInInventario,
  );
  const g = f.calcolaGiacenzaBuoni();
  eq([g.BU, g.BL, g.MU, g.ML], [97, 49, undefined, undefined], '3 giacenza: BU 100-1-2, BL 50-1, MU/ML fuori');
  const auto = f._invMovimentiBuoni().filter((m) => m._auto);
  eq(
    auto.map((m) => m.cliente).sort(),
    ['(nome tolto per privacy)', '(nome tolto per privacy)', 'Rossi'],
    '3 uscite «Da Maison» anche senza nome',
  );
}

// ---- 4. Totali del mese: con e senza nomi, per categoria e per giorno
{
  const conNome = [
    {
      nome: 'Rossi',
      px: 2,
      costo: 30,
      tipo_buono: 'BU',
      note: '2BU',
      data_giornata: '2026-12-08',
      reparto_dip: 'slots',
    },
    {
      nome: 'Bianchi',
      px: 1,
      costo: 120,
      tipo_buono: null,
      note: '',
      data_giornata: '2026-12-08',
      reparto_dip: 'slots',
    },
    {
      nome: 'Ignoto',
      px: 1,
      costo: 25,
      tipo_buono: 'MU',
      note: '2MU',
      data_giornata: '2026-12-09',
      reparto_dip: 'slots',
    },
    { nome: 'Rossi', px: 1, costo: 15, tipo_buono: 'BU', note: '', data_giornata: '2026-11-30', reparto_dip: 'slots' },
  ];
  const senzaNome = [
    {
      nome: '',
      px: 3,
      costo: 200,
      tipo_buono: null,
      note: '',
      data_giornata: '2026-12-02',
      categoria_cliente: 'full_maison',
    },
    { nome: '', px: 1, costo: 40, tipo_buono: 'BL', note: '', data_giornata: '2026-12-02', categoria_cliente: 'bl' },
  ];
  const clienti = { rossi: { categoria: 'bu' }, bianchi: { categoria: 'maison' } };
  const T = new Function(
    'getMaisonReparto',
    'getMaisonAnonReparto',
    'maisonClienteDi',
    'maisonCategorie',
    'maisonCatLabel',
    'buoniColonne',
    'buonoRegexQta',
    'getSpeseReparto',
    'getSpeseAnonReparto',
    'SE_TIPI_LABEL',
    pezzo(help, 'function _contaBuoniFromNote(') +
      pezzo(tot, 'function _mtSpese(') +
      pezzo(tot, 'function _mtSpesaPx(') +
      pezzo(tot, 'function maisonTotaliSpeseMese(') +
      pezzo(tot, 'function _mtCategoria(') +
      pezzo(tot, 'function _mtVuoto(') +
      pezzo(tot, 'function _mtAggiungi(') +
      pezzo(tot, 'function maisonTotaliMesi(') +
      pezzo(tot, 'function maisonTotaliMese(') +
      'return { maisonTotaliMese, maisonTotaliMesi };',
  )(
    () => conNome,
    () => senzaNome,
    (n) => clienti[String(n).toLowerCase()] || null,
    () => [
      { key: 'full_maison' },
      { key: 'maison' },
      { key: 'direzione' },
      { key: 'bu' },
      { key: 'bl' },
      { key: 'mu' },
    ],
    (k) => k.toUpperCase(),
    (righe) => [...new Set(righe.map((r) => r.tipo_buono).filter(Boolean))].sort(),
    () => B.buonoRegexQta(),
    () => [
      {
        beneficiario: 'Rossi',
        tipo: 'cena_esterna',
        descrizione: 'Da Mario (3 px)',
        importo: 180,
        data_spesa: '2026-12-05',
      },
      { beneficiario: 'Verdi', tipo: 'hotel', descrizione: '', importo: 220, data_spesa: '2026-10-20' },
    ],
    () => [
      { beneficiario: '', tipo: 'cena_esterna', descrizione: '(2 px)', importo: 90, data_spesa: '2026-12-01' },
      { beneficiario: '', tipo: 'altro', descrizione: '', importo: 10, data_spesa: '2026-12-01' },
    ],
    { cena_esterna: 'Cena esterna', hotel: 'Hotel/Alloggio', altro: 'Altro' },
  );
  eq(
    T.maisonTotaliMesi(),
    ['2026-12', '2026-11', '2026-10'],
    '4 mesi con dati (anche solo Spese extra), il piu recente primo',
  );
  const t = T.maisonTotaliMese('2026-12');
  eq(
    [t.totale.righe, t.totale.px, t.totale.chf, t.totale.buoni],
    [5, 8, 415, { BU: 2, MU: 2, BL: 1 }],
    '4 totale del mese con le righe senza nome (novembre fuori)',
  );
  eq(
    t.categorie.map((c) => c.key + ':' + c.chf),
    ['full_maison:200', 'maison:120', 'bu:30', 'bl:40', 'mu:25'],
    '4 per categoria: scheda finche c e il nome, poi quella copiata; senza scheda quella del tipo',
  );
  eq(
    t.giorni.map((g) => g.data + ':' + g.righe + ':' + g.chf),
    ['2026-12-02:2:240', '2026-12-08:2:150', '2026-12-09:1:25'],
    '4 giorno per giorno',
  );
  eq(t.senzaNome, 2, '4 quante righe hanno gia perso il nome');
  // Spese extra: stessa regola, a parte e per tipo; persone da «(N px)», senza = 1
  eq(
    t.spese.tipi.map((x) => x.label + ':' + x.righe + ':' + x.px + ':' + x.chf),
    ['Cena esterna:2:5:270', 'Altro:1:1:10'],
    '4 spese extra del mese per tipo, con e senza beneficiario (ottobre fuori)',
  );
  eq([t.spese.totale.chf, t.spese.senzaNome], [280, 2], '4 totale spese extra e righe senza nome');
}

// ---- 4b. Spese extra: la lista vede solo le righe con il beneficiario
{
  const S = new Function(
    'let speseExtraCache = [], speseExtraAnonCache = [];\n' +
      pezzo(help, 'function _speseImpostaCache(') +
      'return (r) => { _speseImpostaCache(r); return [speseExtraCache.length, speseExtraAnonCache.length]; };',
  )();
  eq(
    S([{ beneficiario: 'Rossi' }, { beneficiario: '' }, { beneficiario: '' }]),
    [1, 2],
    '4b divisione con e senza nome',
  );
  eq(S(null), [0, 0], '4b nessuna riga');
}

// ---- 5. massimo di buoni al mese: avviso con conferma
{
  let chiesto = null;
  const clienti = [{ id: 7, nome: 'Cliente Prova', budget_bu: 1, buoni_mese: {} }];
  // il contatore si rilegge per scheda (id), non per nome (controllo 17/12/2026)
  const servere = { 7: { '2026-12': { BU: 1 } } };
  const M = new Function(
    'getBudgetReparto',
    'secGet',
    'chiediConferma',
    'maisonCache',
    'buonoRegexQta',
    'buonoNome',
    'MESI_FULL',
    pezzo(prom, 'function _contaBuoni(') +
      pezzo(help, 'function _contaBuoniFromNote(') +
      pezzo(bud, 'function maisonMassimoBuoni(') +
      pezzo(bud, 'function maisonBuoniDelMeseCliente(') +
      pezzo(bud, 'async function _maisonRileggiContatore(') +
      pezzo(bud, 'async function maisonConfermaMassimiBuoni(') +
      'return { maisonConfermaMassimiBuoni, maisonBuoniDelMeseCliente };',
  )(
    () => clienti,
    async (q) => {
      const id = decodeURIComponent(q.split('id=eq.')[1]);
      return [{ id: Number(id), buoni_mese: servere[id] || {} }];
    },
    async (testo) => {
      chiesto = testo;
      return false;
    },
    [],
    () => B.buonoRegexQta(),
    (c) => ({ BU: 'Buono Unico' })[c] || c,
    [
      'Gennaio',
      'Febbraio',
      'Marzo',
      'Aprile',
      'Maggio',
      'Giugno',
      'Luglio',
      'Agosto',
      'Settembre',
      'Ottobre',
      'Novembre',
      'Dicembre',
    ],
  );
  (async () => {
    // il buono di dicembre e gia stato dato (riga senza nome: conta il contatore del server)
    let ok = await M.maisonConfermaMassimiBuoni([{ nome: 'Cliente Prova', tipo: 'BU', qty: 1, data: '2026-12-15' }]);
    eq(ok, false, '5 secondo buono a dicembre: chiede conferma (risposta No = non salva)');
    eq(
      chiesto,
      'Cliente Prova ha già ricevuto 1 Buono Unico su 1 a Dicembre 2026: con questo salvataggio arriva a 2.\n\nSalvare lo stesso?',
      '5 testo dell avviso',
    );
    eq(clienti[0].buoni_mese, { '2026-12': { BU: 1 } }, '5 contatore riletto dal server');
    chiesto = null;
    ok = await M.maisonConfermaMassimiBuoni([{ nome: 'Cliente Prova', tipo: 'BU', qty: 1, data: '2027-01-03' }]);
    eq([ok, chiesto], [true, null], '5 gennaio: mese nuovo, nessun avviso');
    ok = await M.maisonConfermaMassimiBuoni([
      {
        nome: 'Cliente Prova',
        tipo: 'BU',
        qty: 1,
        data: '2026-12-15',
        prima: { tipo: 'BU', qty: 1, data: '2026-12-15' },
      },
    ]);
    eq([ok, chiesto], [true, null], '5 modificare la riga gia contata: nessun avviso');
    ok = await M.maisonConfermaMassimiBuoni([{ nome: 'Altro Cliente', tipo: 'BU', qty: 3, data: '2026-12-15' }]);
    eq([ok, chiesto], [true, null], '5 cliente senza massimo: nessun avviso');
    console.log(passati + ' passati, ' + falliti + ' falliti');
    if (falliti) process.exit(1);
  })();
}

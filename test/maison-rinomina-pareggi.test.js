/**
 * Prove (controllo 22/12/2026) della Maison:
 *   - rinomina e unione: costi, spese extra, note, regali e pre-assegnati insieme
 *   - pre-assegnato pareggiato: tolta la riga Maison torna in attesa e si ricollega
 *   - inserimento a mano fermato a meta: si salva solo cio che manca
 */
const fs = require('fs');
const path = require('path');
let passati = 0;
let falliti = 0;
const eq = (o, a, nome) => {
  if (JSON.stringify(o) === JSON.stringify(a)) passati++;
  else {
    falliti++;
    console.log('FALLITO: ' + nome + '\n  atteso   ' + JSON.stringify(a) + '\n  ottenuto ' + JSON.stringify(o));
  }
};
const leggi = (f) => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8');
const pezzo = (src, inizio) => {
  const i = src.indexOf(inizio);
  if (i < 0) throw new Error('non trovato: ' + inizio);
  return src.slice(i, src.indexOf('\n}\n', i) + 3);
};
const help = leggi('maison-helpers.js');
const core = leggi('maison-core.js');
const chiave = pezzo(help, 'function _maisonNomeChiave(');

(async () => {
  // ---- nomi
  const sost = new Function(
    chiave + pezzo(core, 'function _maisonNomeSostituisci(') + 'return _maisonNomeSostituisci;',
  )();
  eq(sost('rossi  mario', 'Rossi Mario', 'Rossi Maria'), 'Rossi Maria', 'spazi e minuscole');
  eq(sost('Rossi Mario / Verdi Ugo', 'Verdi Ugo', 'Verdi Ugo Pio'), 'Rossi Mario / Verdi Ugo Pio', 'riga condivisa');
  eq(sost('Rossi Mario', 'Rossi', 'X'), null, 'solo il cognome non e lo stesso cliente');
  eq(sost('Rossi Mario', 'Rossi Mario', 'Rossi Mario'), null, 'nome gia giusto: niente');

  // ---- database finto con i filtri usati qui
  const banca = {
    costi_maison: [
      { id: 1, nome: 'Rossi Mario', tipo_buono: 'BU', note: '', data_giornata: '2032-01-05', reparto_dip: 'slots' },
    ],
    spese_extra: [{ id: 2, beneficiario: 'Rossi Mario', reparto_dip: 'slots' }],
    note_clienti: [{ id: 3, nome: 'Rossi Mario', reparto_dip: 'slots' }],
    regali_maison: [{ id: 4, nome: 'Rossi Mario', reparto_dip: 'slots' }],
    inventario: [
      { id: 5, categoria: 'buono', movimento: 'entrata', tipo: 'BU', quantita: 10, reparto_dip: 'slots' },
      {
        id: 6,
        categoria: 'buono',
        movimento: 'preassegno',
        tipo: 'BU',
        quantita: 1,
        cliente: 'Rossi Mario',
        data_movimento: '2032-01-01',
        pareggiato: false,
        pareggio_maison_id: null,
        reparto_dip: 'slots',
      },
    ],
    maison_budget: [{ id: 7, nome: 'Rossi Mario', reparto_dip: 'slots' }],
  };
  const righe = (tab, filtro) =>
    banca[tab].filter((r) =>
      String(filtro || '')
        .split('&')
        .filter(Boolean)
        .every((c) => {
          const [, k, op, v] = c.match(/^(\w+)=(eq|is|in)\.(.*)$/);
          const val = decodeURIComponent(v);
          if (op === 'is') return r[k] == null;
          if (op === 'in') return val.slice(1, -1).split(',').includes(String(r[k]));
          return String(r[k]) === val;
        }),
    );
  const m = new Function(
    'banca',
    'righe',
    `let currentReparto = 'slots', window = {}, rpcManca = true, colpo = null;
     const maisonCache = banca.costi_maison, speseExtraCache = banca.spese_extra, noteClientiCache = banca.note_clienti,
       regaliCache = banca.regali_maison, inventarioCache = banca.inventario;
     let maisonBudgetCache = banca.maison_budget;
     const document = { getElementById: () => null };
     const secGet = async (q) => righe(q.split('?')[0], q.split('?')[1]).map((r) => Object.assign({}, r));
     const secPatch = async (t, f, d) => righe(t, f).forEach((r) => Object.assign(r, d));
     const _secPatchReparto = async (t, f, d) => secPatch(t, f + '&reparto_dip=eq.' + currentReparto, d);
     const getOpToken = () => 't', _annullaPronto = () => false;
     const _conSessione = (f) => f('t');
     const _rpcSicura = async () => { const e = new Error('Could not find the function'); e.status = 404; throw e; };
     const getBudgetReparto = () => maisonBudgetCache, getInventarioReparto = () => inventarioCache,
       getMaisonReparto = () => maisonCache, getMaisonAnonReparto = () => [], buonoInInventario = () => true,
       buonoRegexQta = () => /(\\d+)\\s*(BU)/i, buoniCodici = () => ['BU'];
     const INV_CAMPO_PAREGGIO = 'pareggio_maison_id';` +
      chiave +
      [
        'function _maisonNomeSostituisci(',
        'async function _maisonRinominaOvunque(',
        'async function _maisonRinominaSenzaServer(',
      ]
        .map((n) => pezzo(core, n))
        .join('') +
      core.slice(
        core.indexOf('const _MAISON_TABELLE_NOME'),
        core.indexOf('];\n', core.indexOf('const _MAISON_TABELLE_NOME')) + 3,
      ) +
      [
        'function _contaBuoniFromNote(',
        'function _invMovimentiBuoni(',
        'function calcolaGiacenzaBuoni(',
        'async function _invRiapriPareggi(',
        'async function sincronizzaPareggioBuoni(',
      ]
        .map((n) => pezzo(help, n))
        .join('') +
      'return { _maisonRinominaOvunque, calcolaGiacenzaBuoni, _invRiapriPareggi, sincronizzaPareggioBuoni };',
  )(banca, righe);
  // la riga Maison prima del pareggio e coperta dal pre-assegnato
  eq(m.calcolaGiacenzaBuoni().BU, 9, 'giacenza prima');
  await m._maisonRinominaOvunque('Rossi Mario', 'Rossi Maria');
  eq(
    [
      banca.costi_maison[0].nome,
      banca.spese_extra[0].beneficiario,
      banca.note_clienti[0].nome,
      banca.regali_maison[0].nome,
      banca.inventario[1].cliente,
      banca.maison_budget[0].nome,
    ],
    Array(6).fill('Rossi Maria'),
    'server senza la funzione: rinominate tutte le tabelle',
  );
  eq(m.calcolaGiacenzaBuoni().BU, 9, 'giacenza dopo la rinomina (prima 8: il buono contava due volte)');
  await m.sincronizzaPareggioBuoni();
  eq([banca.inventario[1].pareggiato, banca.inventario[1].pareggio_maison_id], [true, 1], 'pareggiato con la riga');
  // si toglie la riga e la si rifa
  await m._invRiapriPareggi('id=eq.1');
  banca.costi_maison.length = 0;
  eq(banca.inventario[1].pareggiato, false, 'tolta la riga: torna in attesa');
  banca.costi_maison.push({
    id: 11,
    nome: 'Rossi Maria',
    tipo_buono: 'BU',
    note: '',
    data_giornata: '2032-01-05',
    reparto_dip: 'slots',
  });
  await m.sincronizzaPareggioBuoni();
  eq(
    [banca.inventario[1].pareggio_maison_id, m.calcolaGiacenzaBuoni().BU],
    [11, 9],
    'riga rifatta: ricollegato, giacenza 9 (prima 8)',
  );
  // riga gia senza nome tolta: il pareggio resta
  banca.costi_maison[0].nome = '';
  await m._invRiapriPareggi('id=eq.11');
  eq(banca.inventario[1].pareggiato, true, 'riga senza nome: resta pareggiato');

  // ---- salvataggio a meta
  const gia = new Function(
    chiave +
      pezzo(core, 'function _maisonStessaSpesa(') +
      pezzo(core, 'function _maisonGiaSalvate(') +
      'return _maisonGiaSalvate;',
  )();
  const voci = [
    { nome: 'A Uno', costo: 40, tipo_buono: 'BL' },
    { nome: 'B Due', costo: 60, tipo_buono: null },
  ];
  const vecchia = { id: 1, nome: 'A Uno', costo: '40.00', tipo_buono: 'BL' };
  const nuova = { id: 2, nome: 'A Uno', costo: '40.00', tipo_buono: 'BL' };
  eq(
    gia(voci, [vecchia, nuova], [1]).map((r) => r && r.id),
    [2, null],
    'il primo c e, manca il secondo',
  );
  eq(gia(voci, [vecchia], [1]), [null, null], 'una riga di prima non conta come salvata ora');
  eq(
    gia([voci[0], voci[0]], [nuova], []).map((r) => r && r.id),
    [2, null],
    'una riga vale per una voce sola',
  );

  console.log(passati + ' passati, ' + falliti + ' falliti');
  process.exit(falliti ? 1 : 0);
})();

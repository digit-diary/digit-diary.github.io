/**
 * Prove (controllo 22/12/2026):
 *   - consegne piu vecchie lette a pagine e con la ricerca, senza cambiare il numero delle non lette
 *   - dati riletti tornando sulla finestra: righe nuove, cambiate e tolte, archivio vecchio intatto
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
const cons = leggi('consegna.js');
const api = leggi('api.js');
const fine = (src, i) => src.slice(i, src.indexOf('\n}\n', i) + 3);

(async () => {
  // 650 consegne: la 1 e la piu vecchia
  const banca = [];
  for (let i = 1; i <= 650; i++)
    banca.push({
      id: i,
      reparto_dip: 'slots',
      messaggio: i === 7 ? 'chiavi perse' : 'n ' + i,
      operatore: 'X',
      destinatario: 'tutti',
      turno_uscente: 'PRESTO',
      data_giornata: '2032-01-01',
      created_at: '2032-01-01T' + String(i).padStart(6, '0'),
    });
  const letture = [];
  const campi = { 'cons-filt-dal': '', 'cons-filt-al': '', 'cons-filt-cerca': '' };
  const m = new Function(
    'banca',
    'letture',
    'campi',
    `let currentReparto = 'slots', consegneCache = [], window = {};
     const document = { getElementById: (id) => (id in campi ? { value: campi[id] } : null) };
     const getOperatore = () => 'Y', escP = (x) => x, erroreInChiaro = (x) => x;
     const _consegneVisibiliA = () => consegneCache;
     const secGet = async (q) => {
       letture.push(q);
       let r = banca.slice().reverse();
       const lt = q.match(/id=lt\\.(\\d+)/); if (lt) r = r.filter((c) => c.id < +lt[1]);
       const il = q.match(/&(\\w+)=ilike\\.([^&]+)/); if (il) r = r.filter((c) => c[il[1]].includes(decodeURIComponent(il[2]).replace(/\\*/g, '')));
       return r.slice(0, +q.match(/limit=(\\d+)/)[1]).map((x) => Object.assign({}, x));
     };
     const renderConsegne = () => {};` +
      cons.slice(cons.indexOf('const CONSEGNE_RECENTI'), cons.indexOf('function renderConsegne()')) +
      `return { imposta: consegneImpostaRecenti, vista: (v) => (_consVista = v), leggi: _consLeggi, altre: consegneMostraAltre,
         cache: () => consegneCache, filtrate: _consFiltrate, piede: _consPiede };`,
  )(banca, letture, campi);
  const nuova = () => ({ chiave: 'k' + letture.length, mostra: 20, sotto: 0, fine: false, inCorso: false, errore: '' });
  m.imposta(banca.slice(-300).reverse());
  eq(m.cache().length, 300, 'all accesso le ultime 300');
  const v = nuova();
  m.vista(v);
  v.mostra = 600;
  await m.leggi(v);
  eq([m.cache().length, v.fine], [600, false], 'a pagine fino ad averne abbastanza');
  eq(m.cache().filter((c) => c._archivio).length, 550, 'solo le ultime 50 contano per il numero rosso');
  eq(m.cache()[0].id, 650, 'in ordine, la piu recente prima');
  m.imposta(banca.slice(-300).reverse());
  eq(m.cache().length, 600, 'rileggendo le recenti quelle vecchie restano');
  // ricerca di una vecchia
  const m2 = m;
  m2.cache().length = 300; // la 7 non c e piu in memoria
  campi['cons-filt-cerca'] = 'chiavi';
  const v2 = nuova();
  m2.vista(v2);
  await m2.leggi(v2);
  eq(
    m2.filtrate().map((c) => c.id),
    [7],
    'la ricerca trova una consegna vecchia (prima «Nessuna consegna»)',
  );
  eq(/Mostrate 1 di 1/.test(m2.piede(1)), true, 'dice quante ne mostra');

  // ---- riletture
  const fondi = new Function(fine(api, api.indexOf('function _datiFondi(')) + 'return _datiFondi;')();
  const vecchie = [
    { id: 3, data: '2032-06-10', t: 'a' },
    { id: 2, data: '2032-06-01', t: 'tolta da un collega' },
    { id: 1, data: '2031-01-01', t: 'archivio' },
  ];
  const nuove = [
    { id: 4, data: '2032-06-11', t: 'del collega' },
    { id: 3, data: '2032-06-10', t: 'cambiata' },
  ];
  eq(
    fondi(vecchie, nuove, 'data', '2032-04-01').map((r) => r.id + r.t),
    ['4del collega', '3cambiata', '1archivio'],
    'nuova, cambiata, tolta e archivio',
  );
  console.log(passati + ' passati, ' + falliti + ' falliti');
  process.exit(falliti ? 1 : 0);
})();

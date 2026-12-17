/**
 * Prove delle correzioni del controllo del 17/12/2026 (parte del programma; la parte del
 * server si prova sul database di prova con le chiamate vere).
 *   - buoni letti dalla nota: il numero davanti al codice del tipo della riga, come il server
 *   - unione di due schede Maison: i buoni del mese della scheda tolta si sommano
 *   - briefing: stesso cognome e stessa iniziale -> nomi corti diversi
 */
const fs = require('fs');
const path = require('path');

let passati = 0;
let falliti = 0;
const eq = (ottenuto, atteso, nome) => {
  const a = JSON.stringify(atteso);
  const o = JSON.stringify(ottenuto);
  if (a === o) passati++;
  else {
    falliti++;
    console.log('FALLITO: ' + nome + '\n  atteso   ' + a + '\n  ottenuto ' + o);
  }
};
const leggi = (f) => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8');
const pezzo = (src, inizio) => {
  const i = src.indexOf(inizio);
  if (i < 0) throw new Error('non trovato: ' + inizio);
  return src.slice(i, src.indexOf('\n}\n', i) + 3);
};
const help = leggi('maison-helpers.js');
const brief = leggi('piano-briefing-ui.js');

// ---- 1. buoni dalla nota
{
  const conta = new Function(
    'buonoRegexQta',
    pezzo(help, 'function _contaBuoniFromNote(') + 'return _contaBuoniFromNote;',
  )(() => /(\d+)\s*(BU|BL|WL|CG)/i);
  eq(conta({ tipo_buono: 'BU', note: '1BL 3BU' }), 3, '1 riga BU con «1BL 3BU»: 3 (prima 1)');
  eq(conta({ tipo_buono: 'BU', note: '2bu' }), 2, '1 minuscole');
  eq(conta({ tipo_buono: 'BU', note: '' }), 1, '1 senza numero: 1');
  eq(conta({ tipo_buono: 'BU', note: '0BU' }), 1, '1 zero: almeno 1, come il server');
  eq(conta({ tipo_buono: '', note: '2WL' }), 2, '1 senza tipo: il primo codice');
}

// ---- 2. unione di schede: contatori sommati
{
  const db = {
    1: { '2026-12': { BU: 1 } },
    2: { '2026-12': { BU: 1, BL: 2 }, '2026-11': { BU: 1 } },
  };
  let scritto = null;
  const unisci = new Function(
    'secGet',
    'secPatch',
    pezzo(help, 'async function _maisonUnisciContatori(') + 'return _maisonUnisciContatori;',
  )(
    async (q) => [{ id: Number(q.split('id=eq.')[1]), buoni_mese: db[q.split('id=eq.')[1]] }],
    async (t, f, dati) => (scritto = { t, f, dati }),
  );
  const resta = { id: 1, buoni_mese: {} };
  (async () => {
    await unisci(resta, { id: 2 });
    eq(scritto && scritto.f, 'id=eq.1', '2 si scrive la scheda che resta');
    eq(resta.buoni_mese, { '2026-12': { BU: 2, BL: 2 }, '2026-11': { BU: 1 } }, '2 contatori sommati per mese e tipo');
    scritto = null;
    db[3] = {};
    await unisci({ id: 1 }, { id: 3 });
    eq(scritto, null, '2 scheda tolta senza buoni: niente da scrivere');
    fine();
  })();
}

// ---- 3. briefing: nomi corti distinti
{
  const ctx = new Function(
    'window',
    brief.match(/const _COGNOME_PARTICELLE[^;]*;/)[0] +
      pezzo(brief, 'function _cognomeParti(') +
      pezzo(brief, 'function _cognomeDi(') +
      pezzo(brief, 'function _briefNomiDistinti(') +
      'let _briefState = null;' +
      pezzo(brief, 'function _briefNomeCorto(') +
      'return { imposta: (s) => (_briefState = s), corto: _briefNomeCorto };',
  )({});
  ctx.imposta({ righe: [{ nomeFull: 'Rossi Mario' }, { nomeFull: 'Rossi Marco' }, { nomeFull: 'Rossi Anna' }] });
  const n = [ctx.corto('Rossi Mario', 0), ctx.corto('Rossi Marco', 1), ctx.corto('Rossi Anna', 2)];
  eq(new Set(n).size, 3, '3 tre Rossi: tre nomi diversi (' + n.join(', ') + ')');
  eq(n[2], 'ROSSI A.', '3 iniziale diversa: basta l iniziale');
  ctx.imposta({ righe: [{ nomeFull: 'Bianchi Luca' }] });
  eq(ctx.corto('Bianchi Luca', 0), 'BIANCHI', '3 cognome unico: solo il cognome');
}

function fine() {
  console.log(passati + ' passati, ' + falliti + ' falliti');
  if (falliti) process.exit(1);
}

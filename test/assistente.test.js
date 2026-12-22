// Assistente (v481): oggetto a parte, interno o esterno, ritocchi. Dati inventati.
// Come si lancia: node test/assistente.test.js
const fs = require('fs');
const path = require('path');
const leggi = (f) => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8');
const A = new Function(
  'collaboratoriCache',
  '_idAziendaPrompt',
  leggi('moduli-testi.js') +
    leggi('assistente.js') +
    ';return {d:_assistDividi,p:_assistPrompt,av:_assistAvvisi,rg:_moduliRegolePulisci};',
)([], () => 'Casinò');
let ok = 0;
let ko = 0;
const eq = (a, b, m) => {
  if (JSON.stringify(a) === JSON.stringify(b)) return ok++;
  ko++;
  console.log('FALLITO ' + m + '\n  atteso   ' + JSON.stringify(b) + '\n  ottenuto ' + JSON.stringify(a));
};
eq(
  A.d('OGGETTO: Cambio turno\n\nBuongiorno,\ntesto'),
  { oggetto: 'Cambio turno', testo: 'Buongiorno,\ntesto' },
  'oggetto',
);
eq(A.d('**Oggetto:** Cambio turno\nTesto'), { oggetto: 'Cambio turno', testo: 'Testo' }, 'oggetto in grassetto');
eq(A.d('L’oggetto: smarrito'), { oggetto: '', testo: 'L’oggetto: smarrito' }, 'senza riga oggetto');
const rg = A.rg({
  abbreviazioni: 'CAS=Cassiere',
  regole: [{ codice: '99-003', titolo: 'Cambi', parole: 'valuta', testo: 'contare', controllata: true }],
});
const s = (x) =>
  Object.assign({ tipo: 'mail', destinatario: 'interno', tono: 'formale', lunghezza: 'auto', lingua: 'it' }, x);
const T = 'cambio valuta';
const ha = (x, re, m) => re.test(A.p(s(x), rg, T, 'attuale', m));
eq([ha({}, /99-003/), ha({}, /OGGETTO/), ha({}, /saluto adatto/)], [true, true, true], 'mail interna');
eq(
  [ha({ destinatario: 'esterno' }, /99-003|contare/), ha({ destinatario: 'esterno' }, /ESTERNO/)],
  [false, true],
  'esterno: niente procedure',
);
eq([ha({ tipo: 'libero' }, /OGGETTO/), ha({ tipo: 'libero' }, /99-003/)], [false, true], 'testo libero');
eq(
  [ha({ tipo: 'correzione' }, /99-003|OGGETTO/), ha({ tipo: 'correzione' }, /correttore/)],
  [false, true],
  'sola correzione',
);
eq(ha({ lingua: 'de' }, /TEDESCO/), true, 'lingua');
eq([ha({}, /MODIFICA RICHIESTA: più breve/, 'più breve'), ha({}, /TESTO ATTUALE/)], [true, false], 'ritocco');
eq(
  A.av('x', 'come da QM 99-003', s({ destinatario: 'esterno' }), { rg: null, testo: '' }, []).length,
  1,
  'sigle verso l esterno',
);
eq(
  A.av('x', 'y', s({}), { rg, testo: '' }, [{ scritto: 'Ferri', nome: 'Ferri' }]),
  ['Nomi o contatti dei tuoi appunti che nel testo non trovo: Ferri'],
  'nome perso',
);
console.log(ok + ' superati, ' + ko + ' falliti');
process.exit(ko ? 1 : 0);

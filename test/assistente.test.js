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
eq([ha({}, /99-003/), ha({}, /OGGETTO/), ha({}, /Saluto breve/)], [true, true, true], 'mail interna');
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
// lo stesso dato scritto in un altro modo non e un dato perso; un dato cambiato si
const N = (a, b) => A.av(a, b, s({ destinatario: 'esterno' }), { rg: null, testo: '' }, []).length;
eq(N('riunione dalle 14 alle 13.30', 'dalle 14:00 alle 13:30'), 0, '13.30 = 13:30');
eq(N('casse alle 19 invece delle 20', 'casse alle ore 19:00 anziché alle 20:00'), 0, '20 = 20:00');
eq(N('in dicembre 5, 12 e 19, colloquio il 20', 'a dicembre (5, 12 e 19) e il colloquio del 20 dicembre'), 0, 'giorni');
eq(N('riunione alle 13.30', 'riunione alle 13:45'), 2, 'orario cambiato: si dice');
eq(N('pagati 20 CHF', 'incontro alle 20:00'), 2, 'importo e orario restano diversi');
eq(N('il 12 dicembre', 'il 12 gennaio'), 2, 'mese cambiato: si dice');
console.log(ok + ' superati, ' + ko + ' falliti');
process.exit(ko ? 1 : 0);

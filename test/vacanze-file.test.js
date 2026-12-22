// Lettura del file vacanze (22/12/2026): colonne trovate dall intestazione, trattino = settimana
// chiusa, anno scritto nel file, numeri attaccati nell intestazione del PDF.
// Come si lancia: node test/vacanze-file.test.js
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'piano-schede.js'), 'utf8');
const prendi = (n) => {
  const i = src.indexOf('function ' + n + '(');
  return src.slice(i, src.indexOf('\n}\n', i) + 3);
};
const nomi = ['_vacIntestazione', '_vacAnnoDaTesti', '_vacColonnePdf', '_vacSpezzaPdf', '_vacLeggiCella'];
const T = new Function(
  "const pianoCodiciCache = [{ codice: 'PC' }]; const pianoTurniCache = [];" +
    nomi.map(prendi).join('') +
    'return { ' +
    nomi.join(', ') +
    ' };',
)();
let ok = 0;
let ko = 0;
const eq = (r, a, n) => {
  if (JSON.stringify(r) === JSON.stringify(a)) return ok++;
  ko++;
  console.log('NO ' + n + ': ' + JSON.stringify(r) + ' invece di ' + JSON.stringify(a));
};
const sett = (n) => Array.from({ length: n }, (_, i) => i + 1);
const f27 = [
  ['FOBOSLOT', '', '', 'VACANZE ANNO 2027'],
  ['Cognome', 'Nome', 'Settimane', 'Pianificate', ...sett(52), ''],
];
const f26 = [['COGNOME', 'NOME', '2026', 'Pianificate', 52, ...sett(52)]];
eq(T._vacIntestazione(f27), { riga: 1, cognome: 0, nome: 1, prima: 4, maxW: 52 }, 'formato 2027');
eq(T._vacIntestazione(f26), { riga: 0, cognome: 0, nome: 1, prima: 5, maxW: 52 }, 'formato 2026');
eq(T._vacIntestazione([['Cognome', 'Nome', ...sett(53)]]).maxW, 53, 'anno con 53 settimane');
eq(T._vacIntestazione([['Cognome', 'Nome', ...sett(40)]]), null, 'settimane mancanti: non si indovina');
eq(T._vacAnnoDaTesti(['x', ' PIANIFICAZIONE VACANZE ANNO 2027']), 2027, 'anno del file');
eq(T._vacAnnoDaTesti(['Vacanze']), 0, 'anno assente');
eq([T._vacLeggiCella('-'), T._vacLeggiCella('x'), T._vacLeggiCella('pc')], [null, 'V', 'PC'], 'celle');
const a = sett(52).map((n) => ({ s: String(n), x: 100 + n * 8 }));
const uniti = a.filter((i) => ![11, 12, 13, 51, 52].includes(+i.s)).map((i) => ({ ...i }));
uniti.find((i) => i.s === '10').s = '10 11 12 13';
uniti.find((i) => i.s === '50').s = '50 51 52';
const atteso = Object.fromEntries(sett(52).map((n) => [n, 100 + n * 8]));
eq(T._vacColonnePdf(a), atteso, 'PDF con numeri separati');
eq(T._vacColonnePdf(uniti), atteso, 'PDF con numeri attaccati');
eq(T._vacColonnePdf([{ s: '52', x: 100 }].concat(a)), atteso, 'PDF 2026: colonna 52 davanti');
eq(T._vacColonnePdf(a.slice(0, 40)), null, 'PDF: riga che non e l intestazione');
eq(
  T._vacSpezzaPdf({ s: 'X X', x: 10, y: 1, l: 12 }).map((i) => [i.s, i.x]),
  [
    ['X', 10],
    ['X', 18],
  ],
  'X attaccate',
);
eq(T._vacSpezzaPdf({ s: 'Cognome', x: 10, l: 12 }).length, 1, 'testo normale intero');
console.log(ok + ' passati, ' + ko + ' falliti');
process.exit(ko ? 1 : 0);

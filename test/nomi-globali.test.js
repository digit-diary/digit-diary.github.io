// I file di js/ stanno tutti nella stessa pagina: due const o let con lo stesso nome in due file (o
// nello stesso) fermano il secondo file intero (31/12/2026). Come si lancia: node test/nomi-globali.test.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'js');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const file = [...html.matchAll(/<script src="js\/([\w.-]+\.js)/g)].map((m) => m[1]);
const visti = {};
let ko = 0;
file.forEach((f) => {
  const src = fs.readFileSync(path.join(dir, f), 'utf8');
  const nomi = [];
  src.split('\n').forEach((r) => {
    const m = /^(const|let|class|(?:async )?function|var)\s+([\w$]+)/.exec(r);
    if (m) nomi.push([m[2], /^(const|let|class)$/.test(m[1])]);
  });
  nomi.forEach(([n, fisso]) => {
    if (visti[n] && (fisso || visti[n].fisso)) {
      ko++;
      console.log('FALLITO ' + n + ' e in ' + visti[n].f + ' e in ' + f);
    }
    visti[n] = visti[n] || { f, fisso };
  });
});
console.log(file.length + ' file, ' + Object.keys(visti).length + ' nomi, ' + ko + ' doppi');
process.exit(ko || file.length < 50 ? 1 : 0);

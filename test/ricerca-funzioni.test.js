// Ricerca globale: gruppo «Funzioni e impostazioni» (parole senza accenti, permessi)
const fs = require('fs');
const vm = require('vm');
const path = require('path');
let ko = 0;
const eq = (a, b, m) => {
  const ok = JSON.stringify(a) === JSON.stringify(b);
  if (!ok) ko++;
  console.log((ok ? '  OK  ' : '  FAIL ') + m + (ok ? '' : ' ' + JSON.stringify(a)));
};
const el = { addEventListener() {}, classList: { remove() {}, add() {} } };
const st = { admin: true, vis: () => true, tab: () => true, puo: [] };
const ctx = {
  console,
  setTimeout,
  clearTimeout,
  document: { addEventListener() {}, getElementById: () => el, querySelector: () => null },
  isAdmin: () => st.admin,
  isVis: (k) => st.vis(k),
  pianoTabVisibile: (t) => st.tab(t),
  puoModificare: (k) => st.puo.includes(k),
  _PIANO_TABS: [['calendario', 'Calendario']],
};
vm.createContext(ctx);
const src = fs.readFileSync(path.join(__dirname, '../js/search.js'), 'utf8');
vm.runInContext(src + '\n;this.T={RG_FUNZIONI,_rgFunzioniTrovate,_rgFunzioneDove};', ctx);
const cerca = (q) => ctx.T._rgFunzioniTrovate(q).map((x) => x.f[0]);

eq(cerca('giubileo'), ['Premio giubileo'], 'giubileo');
eq(cerca('password'), ['Cambia password', 'Operatori e accessi'], 'password: prima chi ce l ha nel nome');
eq(cerca('fabbisogno')[0], 'Fabbisogno', 'fabbisogno');
eq(cerca('cerca cambio'), ['Cambi turno'], 'cerca cambio (due parole)');
eq(cerca('festività').includes('Orari di chiusura'), true, 'accento scritto da chi cerca');
eq(cerca('identita').includes('Identità del programma'), true, 'accento mancante in chi cerca');
eq(cerca('zzz'), [], 'niente');
eq(cerca('   '), [], 'solo spazi');

st.admin = false;
eq(cerca('giubileo'), [], 'operatore: niente impostazioni riservate');
eq(cerca('password'), ['Cambia password'], 'operatore: la sua password si');
eq(cerca('prepara il mese'), [], 'operatore senza permesso: niente Prepara il mese');
st.puo = ['piano_auto_genera'];
eq(cerca('prepara il mese'), ['Prepara il mese'], 'con il permesso compare');
st.vis = (k) => k !== 'piano';
eq(cerca('fabbisogno'), [], 'Piano non visibile: nessuna scheda del Piano');
st.vis = () => true;
st.tab = (t) => t !== 'vacanze';
eq(cerca('vacanze').includes('Vacanze'), false, 'scheda del Piano nascosta a questa persona');
st.vis = (k) => k !== 'consegna';
eq(cerca('scrivi consegna'), [], 'pagina non permessa');

// ogni sezione citata esiste davvero in Impostazioni
const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const titoli = [...html.matchAll(/class="settings-section"[^>]*>[\s\S]*?<h4[^>]*>([\s\S]*?)<\/h4>/g)].map((m) =>
  m[1].replace(/<[^>]+>/g, '').trim(),
);
eq(
  ctx.T.RG_FUNZIONI.filter((f) => f[2].sez && !titoli.some((t) => t.startsWith(f[2].sez))).map((f) => f[0]),
  [],
  'ogni voce porta a una sezione che esiste',
);
eq(
  ctx.T.RG_FUNZIONI.filter((f) => f[2].el && !html.includes('id="' + f[2].el + '"')).map((f) => f[0]),
  [],
  'ogni campo di arrivo esiste',
);
console.log(ko ? ko + ' falliti' : 'tutti passati');
process.exit(ko ? 1 : 0);

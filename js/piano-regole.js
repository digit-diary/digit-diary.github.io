/**
 * Diario Collaboratori · Casino Lugano SA
 * © 2026 Suisse Prestige Sagl, Via Rinaldo Simen 18, 6900 Lugano, Svizzera. Tutti i diritti riservati.
 * Uso consentito solo con licenza (vedi il file LICENZA).
 * File: piano-regole.js
 *
 * MOTORE DELLE REGOLE del piano di lavoro, in funzioni PURE e testabili.
 * Non tocca il DOM, il database o le variabili globali dell'app: riceve tutto
 * come parametri e ritorna risultati. Cosi' l'IT puo' verificarlo con Node
 * ("node test/piano-regole.test.js") in millisecondi, senza browser ne server,
 * e vale identico sia in cloud sia sul server locale del casino.
 *
 * I wrapper in piano.js leggono lo stato dell'app (turni, collaboratori,
 * regole) e chiamano queste funzioni: la logica delle regole vive qui, in un
 * solo posto, cosi' modificarla o correggerla e' semplice e sicuro.
 */
(function (root, factory) {
  const mod = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = mod;
  if (typeof window !== 'undefined') window.PianoRegole = mod;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // "HH:MM" -> ore decimali (08:30 -> 8.5). null se vuoto.
  function oraNum(hhmm) {
    if (!hhmm) return null;
    const p = String(hhmm).split(':');
    return parseInt(p[0]) + (parseInt(p[1]) || 0) / 60;
  }

  // Ore di riposo tra la FINE del turno t1 e l'INIZIO del turno t2 (giorni
  // adiacenti). t1/t2 sono oggetti {ora_inizio, ora_fine, oltre23} o null.
  // null se uno dei due non e' un turno di lavoro.
  function riposoOre(t1, t2) {
    if (!t1 || !t2) return null;
    const fine1 = oraNum(t1.ora_fine);
    const inizio2 = oraNum(t2.ora_inizio);
    if (fine1 == null || inizio2 == null) return null;
    // il giorno dopo si aggiunge solo se il turno finisce dopo la mezzanotte
    // (fine <= inizio): il flag "oltre le 23" e' vero anche per chi chiude
    // alle 23:30 e dava un riposo negativo
    const fineAbs = fine1 <= oraNum(t1.ora_inizio) ? 24 + fine1 : fine1;
    return 24 + inizio2 - fineAbs;
  }

  // Violazioni di riposo, consecutivi e idoneita' per la cella (nome, giorno).
  // Tutto iniettato, cosi' e' puro:
  //   opts.mappaGiorni : { 'YYYY-MM-DD': codice }  (stato attorno al giorno)
  //   opts.giorno      : 'YYYY-MM-DD' della cella
  //   opts.minRiposo   : ore minime tra due turni (0 = regola spenta)
  //   opts.maxCons     : giorni consecutivi massimi (0 = regola spenta)
  //   opts.turnoDi(cod): -> oggetto turno {ora_inizio,ora_fine,oltre23,tipo,...} o null
  //   opts.isLavoro(cod): -> bool (true se il codice e' un turno di lavoro)
  //   opts.idoneo      : (opzionale) bool: false = "non formato" per il turno nuovo
  //   opts.codiceNuovo : (opzionale) codice della cella, per il messaggio idoneita'
  // Ritorna un array di stringhe (avvisi). Vuoto = nessuna violazione.
  function violazioniCella(opts) {
    const mappa = opts.mappaGiorni || {};
    const giorno = opts.giorno;
    const minRiposo = opts.minRiposo || 0;
    const maxCons = opts.maxCons || 0;
    const turnoDi = opts.turnoDi;
    const isLavoro = opts.isLavoro;
    const avvisi = [];
    if (!maxCons && !minRiposo && opts.idoneo == null) return avvisi;
    const iso = (d) => {
      const x = new Date(giorno + 'T12:00:00');
      x.setDate(x.getDate() + d);
      return x.toISOString().substring(0, 10);
    };
    const riposoTra = (codA, codB) => riposoOre(turnoDi(codA), turnoDi(codB));
    // riposo minimo tra turni adiacenti (prima e dopo)
    if (minRiposo && mappa[giorno]) {
      const rPrima = riposoTra(mappa[iso(-1)], mappa[giorno]);
      if (rPrima != null && rPrima < minRiposo)
        avvisi.push(
          'solo ' + rPrima.toFixed(1) + 'h di riposo dopo il turno del giorno prima (minimo ' + minRiposo + 'h)',
        );
      const rDopo = riposoTra(mappa[giorno], mappa[iso(1)]);
      if (rDopo != null && rDopo < minRiposo)
        avvisi.push(
          'solo ' + rDopo.toFixed(1) + 'h di riposo prima del turno del giorno dopo (minimo ' + minRiposo + 'h)',
        );
    }
    // idoneita' / formazione alla posizione
    if (opts.idoneo === false)
      avvisi.push(
        'non risulta formato/idoneo per il turno ' +
          (opts.codiceNuovo || '') +
          ' (settore, regole di gruppo o turni bloccati in Gestione collaboratori)',
      );
    // massimo giorni consecutivi (attraversa i confini del mese)
    if (maxCons && isLavoro(mappa[giorno] || '')) {
      let cons = 1;
      for (let n = -1; n >= -maxCons - 2 && isLavoro(mappa[iso(n)] || ''); n--) cons++;
      for (let n = 1; n <= maxCons + 2 && isLavoro(mappa[iso(n)] || ''); n++) cons++;
      if (cons > maxCons) avvisi.push(cons + ' giorni di lavoro consecutivi (massimo ' + maxCons + ')');
    }
    return avvisi;
  }

  // Accompagnamento: chi e' "accompagnato" in un gruppo non deve restare DA
  // SOLO in quel gruppo in un dato giorno. Iniettato:
  //   opts.perNome     : { nome: codice } (stato del giorno, gia' con override)
  //   opts.turnoDi(cod): -> oggetto turno o null
  //   opts.gruppoDi(cod): -> gruppo maiuscolo del turno ('' se nessuno)
  //   opts.isAccompagnato(nome, gruppo): -> bool
  // Ritorna [{nome, gruppo}] di chi resta solo.
  function violazioniAccompagnamento(opts) {
    const perNome = opts.perNome || {};
    const conta = {};
    const accs = [];
    Object.keys(perNome).forEach((nm) => {
      const t = opts.turnoDi(perNome[nm]);
      if (!t) return;
      const gr = opts.gruppoDi(perNome[nm]);
      if (!gr) return;
      conta[gr] = (conta[gr] || 0) + 1;
      if (opts.isAccompagnato(nm, gr)) accs.push({ nome: nm, gruppo: gr });
    });
    return accs.filter((a) => (conta[a.gruppo] || 0) <= 1);
  }

  // Idoneita' alla posizione (settori assegnati, regole di gruppo, solo diurni,
  // turni bloccati, mappatura funzione, regola L1). Iniettato:
  //   info  : record collaboratore
  //   turno : {codice, tipo, gruppo}
  //   ctx.settoriDi(info)        : -> array gruppi o null
  //   ctx.regoleGruppoDi(gruppo) : -> array regole {tipo_regola, valore}
  //   ctx.campoOk(info, valore)  : -> bool
  //   ctx.mappFunzione(funzione) : -> array {tipo, turno_codice} o null
  //   ctx.regolaVal(nome)        : -> valore regola o null
  // REGOLE "CHI FA COSA" (regole di gruppo, per settore, create dall'utente):
  //   turni_solo_funzioni   'L1,9:BO,SUP'          -> quei turni solo a quelle funzioni (o
  //                         settori); chi ha la sigla fra i "turni consentiti" e un'eccezione
  //   funzione_turni_giorni 'SUP:Z*,L1,9:0,1,2,3'  -> in quei giorni (0=lun..6=dom,
  //                         vuoto = sempre) la funzione fa SOLO turni che
  //                         combaciano con i modelli (Z* = tutte le sigle che
  //                         iniziano con Z)
  //   livello_turni         '10,10C,9:2'           -> quei turni solo dal livello L2 di
  //                         Formazione in su; '1,21:1-2' = solo L1 e L2. Chi ha la
  //                         sigla fra i "turni consentiti" (Preferenze) e un'eccezione.
  //                         info._livello: livello nel settore (null = senza scala)
  //   turni_solo_collaboratori 'AX,AY:ROSSI MARIO;BIANCHI ANNA' -> quei turni solo a quei
  //                         collaboratori (richiesta del titolare 08/10/2026); nomi in
  //                         maiuscolo, confronto senza maiuscole/minuscole
  // dow: giorno JS (0=dom) oppure null quando il giorno non e' noto (in quel
  // caso le regole a giorni non si applicano). Ritorna il motivo o null.
  // SCELTO PER NOME per questo turno (regola turni_solo_collaboratori): la scelta fatta per
  // nome vale piu delle regole generali sulla funzione (decisione del titolare 08/10/2026:
  // Savio e Supervisor ma fa anche l accoglienza). Le preferenze personali restano.
  function sceltoPerTurno(info, turno, regole) {
    if (!turno || !turno.codice || !Array.isArray(regole)) return false;
    const cod = String(turno.codice).toUpperCase();
    const nome = String((info && info.nome) || '').toLowerCase();
    if (!nome) return false;
    return regole.some((rg) => {
      if (rg.attivo === false || String(rg.tipo_regola || '').toLowerCase() !== 'turni_solo_collaboratori')
        return false;
      const v = String(rg.valore || '');
      const i = v.indexOf(':');
      if (i < 0) return false;
      const turni = v
        .substring(0, i)
        .split(',')
        .map((x) => x.trim().toUpperCase())
        .filter(Boolean);
      const ok = turni.some((m) => (m.endsWith('*') ? cod.startsWith(m.slice(0, -1)) : cod === m));
      return (
        ok &&
        v
          .substring(i + 1)
          .split(';')
          .some((x) => x.trim().toLowerCase() === nome)
      );
    });
  }
  // ===== PREFERENZE ESPLICITE PRIMA DELLE REGOLE GENERICHE (titolare 23/10/2026) =====
  // "Se io metto una preferenza, il programma la deve rispettare." I turni scelti per la persona
  // nelle Preferenze collaboratori (Turni consentiti e, con la spunta Preferisce, i turni
  // preferiti del settore: impostazione turno_preferito_sigle, L1 nelle Slots) valgono piu delle
  // regole GENERICHE di funzione e di gruppo: turni riservati a funzioni (turni_solo_funzioni),
  // turni per funzione e giorno (funzione_turni_giorni), turni per funzione (mappature PRINCIPALE /
  // AMMESSO). MAI piu della legge, delle competenze (area di Formazione o affiancamento, campi
  // richiesti, livello: per il livello vale solo Turni consentiti, come prima), dei turni
  // riservati per nome ad altri collaboratori e di "Turni solo a mano".
  //   info._preferiti: sigle del turno preferito del settore (chi chiama le passa, di solito
  //   ctx.turniPreferiti()); vale solo con info.prefers_l1
  // TURNI CONSENTITI CON IL LIVELLO (titolare 23/10/2026): ogni sigla della colonna
  // turni_consentiti puo avere due segni dopo la sigla (scritti dalla finestra delle Preferenze,
  // mai a mano): '?' = SOLO SE SERVE (come AMMESSO nei turni per funzione, ma per la persona: lo
  // riceve solo se nessun altro idoneo puo coprire il posto), '!' = ANCHE SENZA LA FORMAZIONE
  // DELL AREA, solo per quel turno (eccezione di competenza scelta dal titolare: puo farlo anche da
  // sola, a differenza di Affiancato in). Senza segni: sempre, come prima.
  // '=' = FA SOLO QUESTI TURNI (titolare 02/01/2027): con almeno una sigla segnata la persona riceve
  // solo le sigle segnate (gli altri turni, anche quelli creati dopo, restano fuori da soli). Sta in
  // una voce sua ('C20='), cosi togliendola un eventuale 'C20' dei consentiti resta com era.
  // Ritorna [{ sigla, seServe, senzaArea, solo, base }] (base = scritto anche fra i consentiti).
  function turniConsentitiVoci(info) {
    const visti = new Map(); // ordine di scrittura (le sigle numeriche non si riordinano)
    String((info && info.turni_consentiti) || '')
      .split(',')
      .map((x) => x.trim().toUpperCase())
      .filter(Boolean)
      .forEach((x) => {
        const m = /^(.*?)([?!=]*)$/.exec(x);
        const sigla = m[1].trim();
        if (!sigla) return;
        if (!visti.has(sigla))
          visti.set(sigla, { sigla: sigla, seServe: false, senzaArea: false, solo: false, base: false });
        const v = visti.get(sigla);
        if (m[2].includes('?')) v.seServe = true;
        if (m[2].includes('!')) v.senzaArea = true;
        if (m[2].includes('=')) v.solo = true;
        else v.base = true;
      });
    return [...visti.values()];
  }
  // testo della colonna (sempre senza i segni): voci -> 'L1?!,10'
  function turniConsentitiScrivi(voci) {
    return (voci || [])
      .filter((v) => v && v.sigla)
      .map((v) => {
        const s = String(v.sigla).toUpperCase();
        const voce = v.solo && v.base === false ? [] : [s + (v.seServe ? '?' : '') + (v.senzaArea ? '!' : '')];
        return voce.concat(v.solo ? [s + '='] : []).join(',');
      })
      .join(',');
  }
  // le sigle di "Fa solo questi turni" ([] = nessun limite) e se ne esclude un turno
  function soloTurniDi(info) {
    return turniConsentitiVoci(info)
      .filter((v) => v.solo)
      .map((v) => v.sigla);
  }
  function fuoriDaiSoloTurni(info, cod) {
    if (!String((info && info.turni_consentiti) || '').includes('=')) return false;
    const solo = soloTurniDi(info);
    return solo.length > 0 && !solo.includes(String(cod || '').toUpperCase());
  }
  function turnoConsentitoDi(info, cod) {
    const c = String(cod || '').toUpperCase();
    return turniConsentitiVoci(info).find((v) => v.sigla === c) || null;
  }
  function turniPersonali(info, preferiti) {
    const out = new Set(turniConsentitiVoci(info).map((v) => v.sigla));
    const pref = preferiti != null ? preferiti : info && info._preferiti;
    if (info && info.prefers_l1 && Array.isArray(pref))
      pref.forEach((x) => x && out.add(String(x).trim().toUpperCase()));
    return out;
  }
  function violazioneFunzioneTurno(info, turno, dow, regole) {
    if (!turno || !turno.codice || !Array.isArray(regole) || !regole.length) return null;
    if (sceltoPerTurno(info, turno, regole)) return null; // scelto per nome: le regole sulla funzione non lo fermano
    const cod = String(turno.codice).toUpperCase();
    const fz = String((info && info.funzione) || '').toUpperCase();
    const settori = Array.isArray(info && info._settori) ? info._settori : [];
    const combacia = (modello) => {
      const m = String(modello || '')
        .trim()
        .toUpperCase();
      if (!m) return false;
      if (m.endsWith('*')) return cod.startsWith(m.slice(0, -1));
      return cod === m;
    };
    const dowPy = dow == null ? null : (dow + 6) % 7;
    // turni consentiti alla persona (Preferenze collaboratori): eccezioni alle regole sui
    // turni riservati a funzioni e ai turni per livello
    const consentiti = turniConsentitiVoci(info).map((v) => v.sigla);
    // turni scelti per la persona (consentiti e preferiti): prima delle regole generiche
    const personali = turniPersonali(info);
    for (const rg of regole) {
      if (rg.attivo === false) continue;
      const tipo = String(rg.tipo_regola || '').toLowerCase();
      const parti = String(rg.valore || '').split(':');
      if (tipo === 'turni_solo_funzioni') {
        const turni = (parti[0] || '').split(',').map((x) => x.trim());
        const funzioni = (parti[1] || '')
          .split(',')
          .map((x) => x.trim().toUpperCase())
          .filter(Boolean);
        if (!turni.some(combacia)) continue;
        if (funzioni.includes(fz) || settori.some((x) => funzioni.includes(String(x).toUpperCase()))) continue;
        // ECCEZIONE PER PERSONA (15/10/2026): la sigla fra i "Turni consentiti" (Preferenze
        // collaboratori) vale anche qui, come per i turni per livello. Prima chi aveva la spunta
        // Preferisce L1 ma un altra funzione non riceveva mai L1, senza modo di dirlo
        // e (23/10/2026) anche il turno preferito con la spunta Preferisce
        if (personali.has(cod)) continue;
        return 'turno ' + cod + ' riservato a ' + funzioni.join(', ') + ' (funzione: ' + (fz || 'nessuna') + ')';
      }
      if (tipo === 'turni_solo_collaboratori') {
        const i = String(rg.valore || '').indexOf(':');
        const turni = String(rg.valore || '')
          .substring(0, i < 0 ? 0 : i)
          .split(',')
          .map((x) => x.trim());
        if (!turni.some(combacia)) continue;
        const nomi = String(rg.valore || '')
          .substring(i + 1)
          .split(';')
          .map((x) => x.trim().toLowerCase())
          .filter(Boolean);
        if (nomi.includes(String((info && info.nome) || '').toLowerCase())) continue;
        return 'turno ' + cod + ' riservato ad alcuni collaboratori (Regole di gruppo)';
      }
      if (tipo === 'livello_turni') {
        const turni = (parti[0] || '').split(',').map((x) => x.trim());
        if (!turni.some(combacia)) continue;
        const lv = info && info._livello;
        if (lv == null) continue; // settore senza livelli in Formazione
        if (consentiti.includes(cod)) continue;
        const [minT, maxT] = String(parti[1] || '').split('-');
        const min = parseInt(String(minT || '').replace(/^L/i, '')) || 0;
        const max = parseInt(String(maxT || '').replace(/^L/i, '')) || 0;
        if (lv < min)
          return 'turno ' + cod + ' dal livello ' + min + ' in su (suo livello: ' + (lv ? lv : 'nessuno') + ')';
        if (max && lv > max) return 'turno ' + cod + ' solo fino al livello ' + max + ' (suo livello: ' + lv + ')';
        continue;
      }
      if (tipo === 'funzione_turni_giorni') {
        if (dowPy == null) continue;
        const funzione = (parti[0] || '').trim().toUpperCase();
        if (funzione !== fz) continue;
        const modelli = (parti[1] || '')
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean);
        const giorni = (parti[2] || '')
          .split(',')
          .map((x) => parseInt(x))
          .filter((x) => !isNaN(x));
        if (giorni.length && !giorni.includes(dowPy)) continue;
        if (modelli.some(combacia)) continue;
        if (personali.has(cod)) continue; // scelto per la persona: prima della regola della funzione
        return (
          fz +
          ' con turno ' +
          cod +
          (giorni.length ? ' in questo giorno' : '') +
          ': ammessi solo ' +
          modelli.map((m) => (m.endsWith('*') ? 'i turni che iniziano con ' + m.slice(0, -1) : m)).join(', ')
        );
      }
    }
    return null;
  }
  // giorni della settimana in cui lavora (preferenza giorni_lavoro "5,6" = venerdi e
  // sabato; numeri di getDay, 0 domenica). Vuoto = tutti. dow null = giorno non noto
  // giorni_lavoro: giorni JS separati da virgola (0 = domenica, 1 = lunedi ... 6 =
  // sabato), come li salvano le caselle L M M G V S D; la domenica vale anche 7 (numero
  // della settimana italiana). dow e il giorno JS del turno (0 = domenica).
  // TURNI VIETATI IN CERTI GIORNI (Fase 2 Tavoli, 19/11/2026: chi studia di giorno, niente
  // pomeridiani dal lunedi al venerdi): colonna turni_vietati_giorni '1,2,2C,3,31@1,2,3,4,5;9@6' =
  // gruppi «sigle @ giorni JS» (0 = domenica) separati da ';'. dow null = giorno non noto: non ferma.
  function turnoVietatoNelGiorno(info, cod, dow) {
    const v = String((info && info.turni_vietati_giorni) || '').trim();
    if (!v || dow == null) return false;
    const c = String(cod || '').toUpperCase();
    return v.split(';').some((g) => {
      const i = g.indexOf('@');
      if (i < 0) return false;
      const sigle = g
        .substring(0, i)
        .split(',')
        .map((x) => x.trim().toUpperCase())
        .filter(Boolean);
      const giorni = g
        .substring(i + 1)
        .split(',')
        .map((x) => parseInt(x))
        .filter((x) => !isNaN(x))
        .map((x) => (x === 7 ? 0 : x));
      return giorni.includes(dow) && sigle.some((m) => (m.endsWith('*') ? c.startsWith(m.slice(0, -1)) : c === m));
    });
  }
  function lavoraNelGiorno(info, dow) {
    const g = String((info && info.giorni_lavoro) || '').trim();
    if (!g || dow == null) return true;
    const set = g.split(',').map((x) => parseInt(x));
    return set.includes(dow) || (dow === 0 && set.includes(7));
  }
  function idoneoPerTurno(info, turno, ctx) {
    info = info || {};
    if (info.solo_diurni && turno.tipo === 'NOTTURNO') return false;
    if (info.solo_notti && turno.tipo !== 'NOTTURNO') return false;
    if (ctx && ctx.dow != null && !lavoraNelGiorno(info, ctx.dow)) return false;
    if (ctx && ctx.dow != null && turnoVietatoNelGiorno(info, turno.codice, ctx.dow)) return false;
    if (
      info.turni_bloccati &&
      info.turni_bloccati
        .split(',')
        .map((x) => x.trim().toUpperCase())
        .includes(String(turno.codice).toUpperCase())
    )
      return false;
    if (fuoriDaiSoloTurni(info, turno.codice)) return false;
    // scelto per nome per questo turno (Turni riservati a collaboratori): idoneo
    if (typeof ctx.regoleTurnoFunzione === 'function' && sceltoPerTurno(info, turno, ctx.regoleTurnoFunzione()))
      return true;
    const gruppoT = (turno.gruppo || '').toUpperCase();
    const fzU = ((info.funzione || '') + '').toUpperCase();
    // FUNZIONI CHE FANNO TUTTO (regola funzioni_fanno_tutto, es. SUP e RESP):
    // come in Formazione il livello alto comprende quelli sotto, quindi a mano
    // sono idonee a ogni gruppo e a ogni turno. Restano le preferenze personali
    // (solo diurni, turni bloccati) gia' controllate sopra. La bozza automatica
    // ha i suoi controlli e continua a rispettare le regole del settore.
    if (typeof ctx.fannoTutto === 'function' && fzU && ctx.fannoTutto(fzU)) return true;
    const settoriC = ctx.settoriDi(info);
    // senza settori: i gruppi gia fatti (storia, come la bozza) se il programma li passa;
    // senza storia letta resta la regola di prima (idoneo)
    const storia = !settoriC && typeof ctx.storiaDi === 'function' ? ctx.storiaDi(info) : null;
    const haSettore = settoriC ? settoriC.includes(gruppoT) : storia ? storia.has(gruppoT) : true;
    let campoGrant = false;
    for (const rg of ctx.regoleGruppoDi(gruppoT)) {
      const tipoR = (rg.tipo_regola || '').toLowerCase();
      if (tipoR === 'richiede_funzione') {
        // "Funzioni ammesse": chi ha la funzione fa i turni del gruppo anche
        // senza averlo fra i settori; chi non ce l'ha deve avere il gruppo fra
        // i settori. Prima la funzione non dava mai il permesso (la riga finale
        // bloccava comunque chi non aveva il gruppo).
        const ammesse = rg.valore.split(',').map((x) => x.trim().toUpperCase());
        if (ammesse.includes(fzU)) campoGrant = true;
        else if (!haSettore) return false;
      } else if (tipoR === 'blocca_tipo_turno') {
        if (
          rg.valore
            .split(',')
            .map((x) => x.trim().toUpperCase())
            .includes((turno.tipo || '').toUpperCase())
        )
          return false;
      } else if (tipoR === 'richiede_campo') {
        if (!ctx.campoOk(info, rg.valore)) return false;
        campoGrant = true;
      }
    }
    const mapp = ctx.mappFunzione(info.funzione);
    const voci = mapp
      ? mapp.filter((m) => m.tipo === 'PRINCIPALE' || m.tipo === 'AMMESSO').map((m) => m.turno_codice)
      : [];
    // settore nuovo senza aree di Formazione (ctx.areaLibera): l area non ferma (v. idoneita)
    const libera = typeof ctx.areaLibera === 'function' && ctx.areaLibera();
    if (settoriC && !haSettore && !campoGrant && !libera) return false;
    // con la sola storia, come la bozza: una mappatura con turni principali o ammessi
    // decide da sola; altrimenti serve il gruppo gia fatto (o un lasciapassare)
    if (storia && !haSettore && !campoGrant && !voci.length && !libera) return false;
    const personaliI = turniPersonali(
      info,
      typeof ctx.turniPreferiti === 'function' ? ctx.turniPreferiti() : info._preferiti,
    );
    if (voci.length && !voci.includes(turno.codice) && !personaliI.has(String(turno.codice).toUpperCase()))
      return false;
    // regole "chi fa cosa" del settore (senza giorno: solo turni_solo_funzioni)
    if (typeof ctx.regoleTurnoFunzione === 'function') {
      const infoS = Object.assign({}, info, {
        _settori: settoriC || [],
        _livello: typeof ctx.livelloDi === 'function' ? ctx.livelloDi(info) : info._livello,
        _preferiti: typeof ctx.turniPreferiti === 'function' ? ctx.turniPreferiti() : info._preferiti,
      });
      // con il giorno (ctx.dow) valgono anche le regole per giorno (funzione_turni_giorni)
      if (violazioneFunzioneTurno(infoS, turno, ctx.dow != null ? ctx.dow : null, ctx.regoleTurnoFunzione()))
        return false;
    }
    return true;
  }

  // ===== IDONEITA: UN SOLO MOTORE (controllo completo del 09-10/10/2026) =====
  // "Puo questa persona fare questo turno?" per TUTTO il programma: bozza, ricerca,
  // proposte (cerca cambio, coperture, Migliora ore), scrittura a mano, Valida e la card
  // "Chi puo fare cosa". Prima c erano quattro copie dello stesso controllo, scritte in
  // modo diverso. I passi, sempre nello stesso ordine:
  //   1 preferenze della persona (solo a mano, solo diurni/notturni, giorni di lavoro,
  //     turni bloccati)   2 scelto per nome   3 regole "chi fa cosa" della funzione
  //   4 area di lavoro (Formazione / settori, o la storia dei turni) e regole di gruppo
  //   5 turni per funzione (PRINCIPALE, AMMESSO, PREFERITO)
  // ctx.modo: 'bozza' (anche proposte e ricerca) oppure 'mano' (scrivere la cella a mano:
  // piu largo per scelta: niente turni bloccati, niente "solo a mano", le funzioni che
  // fanno tutto - SUP, RESP - possono ogni turno; il giorno solo se passato).
  // ctx: settoriDi(info) -> elenco o null; storiaDi(info) -> Set dei gruppi gia fatti, o
  // null se la storia non e letta (allora l area non ferma); regoleGruppoDi(gruppo);
  // campoOk(info, valore); mappFunzione(funzione); regoleTurnoFunzione(); livelloDi(info);
  // fannoTutto(funzione); accompagnamentoDi(info) -> elenco aree; coperturaDi(info) ->
  // {gruppi} se viene da un altro settore; dow (giorno JS) o null; areaLibera() -> true nel
  // settore nuovo senza aree di Formazione (l area non ferma).
  // Ritorna { ok, esito: 'si' | 'serve' | 'no', passo, ... dati per spiegarlo }.
  function idoneita(info, turno, ctx) {
    info = info || {};
    ctx = ctx || {};
    const mano = ctx.modo === 'mano';
    const cod = String(turno.codice || '').toUpperCase();
    const gruppoT = String(turno.gruppo || '').toUpperCase();
    const fzU = String(info.funzione || '').toUpperCase();
    const no = (passo, dati) => Object.assign({ ok: false, esito: 'no', passo: passo }, dati || {});
    const si = (passo, dati) => Object.assign({ ok: true, esito: 'si', passo: passo }, dati || {});
    // 1 preferenze
    if (!mano && info.turni_solo_a_mano) return no('solo_a_mano');
    if (info.solo_diurni && turno.tipo === 'NOTTURNO') return no('solo_diurni');
    if (info.solo_notti && turno.tipo !== 'NOTTURNO') return no('solo_notti');
    if (ctx.dow != null && !lavoraNelGiorno(info, ctx.dow)) return no('giorno');
    if (!mano && ctx.dow != null && turnoVietatoNelGiorno(info, cod, ctx.dow)) return no('vietato_giorno');
    if (
      !mano &&
      String(info.turni_bloccati || '')
        .split(',')
        .map((x) => x.trim().toUpperCase())
        .includes(cod)
    )
      return no('bloccato');
    if (!mano && fuoriDaiSoloTurni(info, cod)) return no('solo_turni', { turni: soloTurniDi(info) });
    // 2 scelto per nome
    const regTF = typeof ctx.regoleTurnoFunzione === 'function' ? ctx.regoleTurnoFunzione() : [];
    if (sceltoPerTurno(info, turno, regTF)) return si('scelto');
    if (mano && fzU && typeof ctx.fannoTutto === 'function' && ctx.fannoTutto(fzU))
      return si('fa_tutto', { funzione: fzU });
    // 3 regole "chi fa cosa" della funzione (turni riservati, per giorno, per livello)
    const settoriC = typeof ctx.settoriDi === 'function' ? ctx.settoriDi(info) : null;
    const infoS = Object.assign({}, info, {
      _settori: settoriC || [],
      _livello: typeof ctx.livelloDi === 'function' ? ctx.livelloDi(info) : info._livello,
      _preferiti: typeof ctx.turniPreferiti === 'function' ? ctx.turniPreferiti() : info._preferiti,
    });
    // turni scelti per la persona (Turni consentiti, Preferisce): prima delle regole generiche
    const personale = turniPersonali(infoS).has(cod);
    const vf = violazioneFunzioneTurno(infoS, turno, ctx.dow != null ? ctx.dow : null, regTF);
    if (vf)
      return no('funzione_turno', {
        motivo: vf,
        regole: regTF
          .filter((r) => violazioneFunzioneTurno(infoS, turno, ctx.dow != null ? ctx.dow : null, [r]))
          .map((r) => r.id),
      });
    // 4 area di lavoro. AFFIANCAMENTO (decisione del titolare 09/10/2026): chi lavora
    // affiancato in un area la puo fare, MAI da solo (il controllo "mai da solo" e nella
    // bozza e in Valida); prima l affiancamento non abilitava e la bozza non gli dava mai
    // quei turni, anche se li faceva da mesi
    const affiancato = (typeof ctx.accompagnamentoDi === 'function' ? ctx.accompagnamentoDi(info) : []).includes(
      gruppoT,
    );
    const storia = !settoriC && typeof ctx.storiaDi === 'function' ? ctx.storiaDi(info) : null;
    const haAreaPropria = settoriC
      ? settoriC.includes(gruppoT)
      : storia
        ? storia.has(gruppoT) || storia.has(turno.gruppo)
        : !!(storia === null && (mano || ctx.storiaSconosciutaPassa !== false));
    // eccezione di competenza per QUESTO turno (Turni consentiti "anche senza la formazione
    // dell area"): l area vale come propria, anche da sola; le altre regole del gruppo restano
    const vocePers = turnoConsentitoDi(info, cod);
    const senzaArea = !!(vocePers && vocePers.senzaArea);
    const haArea = haAreaPropria || affiancato || senzaArea;
    let lasciapassare = null;
    for (const rg of typeof ctx.regoleGruppoDi === 'function' ? ctx.regoleGruppoDi(gruppoT) : []) {
      const tipoR = String(rg.tipo_regola || '').toLowerCase();
      if (tipoR === 'richiede_funzione') {
        const ammesse = String(rg.valore || '')
          .split(',')
          .map((x) => x.trim().toUpperCase());
        if (ammesse.includes(fzU)) lasciapassare = { via: 'funzione', regola: rg.id, ammesse: ammesse };
        else if (!haArea) return no('area_funzioni', { regola: rg.id, ammesse: ammesse, gruppo: gruppoT });
      } else if (tipoR === 'blocca_tipo_turno') {
        const tipi = String(rg.valore || '')
          .split(',')
          .map((x) => x.trim().toUpperCase());
        if (tipi.includes(String(turno.tipo || '').toUpperCase()))
          return no('tipo_vietato', { regola: rg.id, gruppo: gruppoT });
      } else if (tipoR === 'richiede_campo') {
        if (typeof ctx.campoOk === 'function' && !ctx.campoOk(info, rg.valore))
          return no('campo', { regola: rg.id, valore: rg.valore });
        lasciapassare = { via: 'campo', regola: rg.id, valore: rg.valore };
      }
    }
    // 5 turni per funzione: con almeno un PRINCIPALE o AMMESSO la funzione fa solo quelli
    const mapp = (typeof ctx.mappFunzione === 'function' ? ctx.mappFunzione(info.funzione) : null) || [];
    const voci = mapp.filter((m) => m.tipo === 'PRINCIPALE' || m.tipo === 'AMMESSO');
    const preferito = mapp.some((m) => m.tipo === 'PREFERITO' && String(m.turno_codice).toUpperCase() === cod);
    const comuni = {
      gruppo: gruppoT,
      funzione: fzU,
      affiancato: affiancato,
      preferito: preferito,
      personale: personale,
      // turno "solo se serve" per la persona: chi decide lo mette dopo tutti gli altri idonei
      seServe: !!(vocePers && vocePers.seServe),
      senzaArea: senzaArea && !haAreaPropria,
    };
    // turno scelto per la persona fuori dai turni della sua funzione: la mappatura non lo ferma,
    // l area (Formazione o affiancamento) e le regole del gruppo si (passo qui sotto)
    if (voci.length && !(personale && !voci.some((x) => x.turno_codice === turno.codice))) {
      const m = voci.find((x) => x.turno_codice === turno.codice);
      if (!m) return no('mapp_fuori', Object.assign({ voci: voci.map((x) => x.turno_codice) }, comuni));
      const cop = typeof ctx.coperturaDi === 'function' ? ctx.coperturaDi(info) : null;
      if (cop && cop.gruppi && String(cop.gruppi).toUpperCase() !== gruppoT)
        return no('copertura_area', { gruppi: String(cop.gruppi).toUpperCase() });
      return Object.assign(
        {
          ok: true,
          esito: m.tipo === 'AMMESSO' ? 'serve' : 'si',
          passo: m.tipo === 'AMMESSO' ? 'mapp_ammesso' : 'mapp_principale',
        },
        comuni,
      );
    }
    // SETTORE NUOVO SENZA AREE (difetto del 01/11/2026): nessuna competenza di Formazione apre
    // i gruppi dei suoi turni (ctx.areaLibera). Una persona nuova non ha ne Formazione ne storia
    // e restava senza nessun turno, anche con la funzione su «tutti i turni del settore»: qui
    // l area non ferma. Le regole di gruppo (funzioni ammesse, tipi vietati) restano sopra.
    const areaLibera = !haArea && !lasciapassare && typeof ctx.areaLibera === 'function' && ctx.areaLibera();
    if (!haArea && !lasciapassare && !areaLibera) return no('area', Object.assign({ conSettori: !!settoriC }, comuni));
    const cop = typeof ctx.coperturaDi === 'function' ? ctx.coperturaDi(info) : null;
    if (cop && cop.gruppi && String(cop.gruppi).toUpperCase() !== gruppoT)
      return no('copertura_area', { gruppi: String(cop.gruppi).toUpperCase() });
    return si(
      lasciapassare
        ? 'area_' + lasciapassare.via
        : areaLibera
          ? 'area_libera'
          : !haAreaPropria && affiancato
            ? 'area_affiancamento'
            : !haAreaPropria && senzaArea
              ? 'area_eccezione'
              : settoriC
                ? 'area_settori'
                : storia
                  ? 'area_storia'
                  : 'area_sconosciuta',
      Object.assign({ lasciapassare: lasciapassare }, comuni),
    );
  }

  // ===== INDICE DI BENESSERE =====
  // Misura, su dati oggettivi del piano, quanto e' sostenibile il carico di una
  // persona. Non giudica la persona: fotografa come e' distribuito il lavoro.
  // Le malattie NON tolgono punti (non sono una colpa): si mostrano a parte
  // come segnale da leggere insieme al resto.
  //
  // dati: {
  //   domenicheLibere, domenicheTot,   // riposo domenicale
  //   weekendLavorati, weekendMediaSettore,
  //   notti, giorniLavorati,
  //   riposiIsolati,                   // riposo di UN solo giorno tra due periodi di lavoro
  //   serieMax,                        // giorni consecutivi piu' lunga serie
  //   vacanzeGiorni,
  //   cambiRitmo                       // passaggi notte->giorno ravvicinati
  // }
  // soglie: { domenicheAnno, maxConsecutivi, vacanzeAnno }
  // Ritorna { punteggio 0-100, voci: [{nome, punti, max, valore, nota}] }
  function indiceBenessere(dati, soglie) {
    const s = soglie || {};
    const domObiettivo = s.domenicheAnno || 12;
    const maxCons = s.maxConsecutivi || 5;
    const vacObiettivo = s.vacanzeAnno || 20;
    const clamp = (v) => Math.max(0, Math.min(1, v));
    const voci = [];
    // 1) DOMENICHE LIBERE (25): diritto al riposo domenicale
    const dom = clamp((dati.domenicheLibere || 0) / domObiettivo);
    voci.push({
      nome: 'Domeniche libere',
      punti: Math.round(dom * 25),
      max: 25,
      valore: (dati.domenicheLibere || 0) + ' su ' + domObiettivo + ' attese',
      nota: dom >= 1 ? 'nella norma' : 'sotto il minimo previsto',
    });
    // 2) EQUITA' WEEKEND (20): quanto si discosta dalla media del settore
    let eqW = 1;
    if (dati.weekendMediaSettore > 0) {
      const scarto = (dati.weekendLavorati - dati.weekendMediaSettore) / dati.weekendMediaSettore;
      eqW = clamp(1 - Math.max(0, scarto) / 0.5); // +50% sulla media = 0 punti
    }
    voci.push({
      nome: 'Equità nei weekend',
      punti: Math.round(eqW * 20),
      max: 20,
      valore:
        (dati.weekendLavorati || 0) + ' weekend (media settore ' + Math.round(dati.weekendMediaSettore || 0) + ')',
      nota: eqW >= 0.8 ? 'in linea col settore' : 'più carico della media',
    });
    // 3) CARICO NOTTURNO (15): quota di notti sui giorni lavorati
    const quotaN = dati.giorniLavorati > 0 ? (dati.notti || 0) / dati.giorniLavorati : 0;
    const notti = clamp(1 - Math.max(0, quotaN - 0.3) / 0.4); // oltre il 30% inizia a pesare
    voci.push({
      nome: 'Carico notturno',
      punti: Math.round(notti * 15),
      max: 15,
      valore:
        (dati.notti || 0) + ' notti su ' + (dati.giorniLavorati || 0) + ' giorni (' + Math.round(quotaN * 100) + '%)',
      nota: quotaN <= 0.3 ? 'sostenibile' : 'quota notturna elevata',
    });
    // 4) QUALITA' DEL RIPOSO (15): i riposi isolati recuperano poco
    const isolati = clamp(1 - (dati.riposiIsolati || 0) / 8);
    voci.push({
      nome: 'Qualità del riposo',
      punti: Math.round(isolati * 15),
      max: 15,
      valore: (dati.riposiIsolati || 0) + ' riposi di un solo giorno',
      nota: (dati.riposiIsolati || 0) <= 2 ? 'riposi ben raggruppati' : 'troppi riposi isolati',
    });
    // 5) SERIE DI LAVORO (15): giorni consecutivi
    const serie = clamp(1 - Math.max(0, (dati.serieMax || 0) - maxCons) / 3);
    voci.push({
      nome: 'Giorni consecutivi',
      punti: Math.round(serie * 15),
      max: 15,
      valore: 'serie più lunga: ' + (dati.serieMax || 0) + ' giorni (limite ' + maxCons + ')',
      nota: (dati.serieMax || 0) <= maxCons ? 'entro il limite' : 'oltre il limite',
    });
    // 6) VACANZE GODUTE (10): staccare davvero
    const vac = clamp((dati.vacanzeGiorni || 0) / vacObiettivo);
    voci.push({
      nome: 'Vacanze godute',
      punti: Math.round(vac * 10),
      max: 10,
      valore: (dati.vacanzeGiorni || 0) + ' giorni',
      nota: vac >= 0.8 ? 'stacca regolarmente' : 'ha goduto poche vacanze',
    });
    const punteggio = voci.reduce((s2, v) => s2 + v.punti, 0);
    return { punteggio: punteggio, voci: voci };
  }

  // ETA E VACANZE (RAP 4.1, pratica confermata il 02/01/2027): chi ha meno di 20 anni o ne ha compiuti
  // 50 ha la quota piena (5 settimane) anche nei primi due anni di servizio. Date con l anno non vero
  // (compleanni salvati senza anno: 1900) = eta sconosciuta. Ritorna { venti, cinquanta } o null
  function etaVacanze(nascita) {
    const d = nascita ? new Date(String(nascita).substring(0, 10) + 'T12:00:00') : null;
    if (!d || isNaN(d.getTime()) || d.getFullYear() <= 1910) return null;
    const a = (n) => {
      const x = new Date(d);
      x.setFullYear(d.getFullYear() + n);
      return x;
    };
    return { venti: a(20), cinquanta: a(50) };
  }
  // ===== GIORNI DI VACANZA SPETTANTI (personale fisso) =====
  // Regola aziendale:
  //  - primi 2 anni di contratto: 28 giorni all'anno
  //  - dal compimento dei 2 anni: 35 giorni all'anno
  //  - nell'anno del passaggio il diritto si matura mese per mese (pro rata):
  //    i mesi prima dell'anniversario valgono 28/12, quelli dopo 35/12
  //  - giorni in piu' per anzianita' UNA VOLTA SOLA, nell'anno in cui cade
  //    l'anniversario: 10 anni +1, 15 anni +2, 20 anni +3, 25 anni +4,
  //    30 anni +5; l'anno
  //    dopo si torna a 35 (regola confermata dal titolare il 01.10.2026)
  // Gli ausiliari non rientrano: hanno l'indennita' in percentuale (RAP All. 1).
  //
  // dataAssunzione: 'YYYY-MM-DD' · anno: anno civile da calcolare
  // cfg: { base1: 28, base2: 35, bonus: [{anni:10,giorni:1}, ...] }
  // cfg.mesiCongedo: mesi di congedo non pagato, che non maturano anzianita' e
  // spostano in avanti sia i giubilei sia gli scaglioni delle vacanze (sono la
  // stessa anzianita' di servizio).
  function giorniVacanzaSpettanti(dataAssunzione, anno, cfg) {
    const c = cfg || {};
    const base1 = c.base1 != null ? c.base1 : 28;
    const base2 = c.base2 != null ? c.base2 : 35;
    const bonus = Array.isArray(c.bonus)
      ? c.bonus
      : [
          { anni: 10, giorni: 1 },
          { anni: 15, giorni: 2 },
          { anni: 20, giorni: 3 },
          { anni: 25, giorni: 4 },
          { anni: 30, giorni: 5 },
        ];
    if (!dataAssunzione) return null;
    const ass = new Date(dataAssunzione + 'T12:00:00');
    if (isNaN(ass.getTime())) return null;
    // CONGEDO NON PAGATO (RAP 5.14): solo i congedi oltre la soglia in mesi
    // spostano l'anzianita' (cfg.giorniAnzianita, in giorni); cfg.mesiCongedo
    // resta per compatibilita' con il vecchio conteggio a mesi.
    // i mesi di servizio dell'anno si contano dalla data VERA (31/12/2026: il congedo del primo
    // anno toglieva i mesi e poi riduceva ancora in proporzione)
    const inizio = new Date(ass);
    // fine del rapporto: vacanze pro rata temporis (RAP 4.1), il mese dell'uscita conta intero
    const fine = c.fineRapporto ? new Date(String(c.fineRapporto).substring(0, 10) + 'T12:00:00') : null;
    const mesiFermo = Math.max(0, parseInt(c.mesiCongedo) || 0);
    if (mesiFermo) ass.setMonth(ass.getMonth() + mesiFermo);
    const ggAnz = Math.max(0, parseInt(c.giorniAnzianita) || 0);
    if (ggAnz) ass.setDate(ass.getDate() + ggAnz);
    // se assunto dopo l'anno richiesto: nessun diritto
    if (inizio.getFullYear() > anno || (fine && fine.getFullYear() < anno))
      return { giorni: 0, base: 0, bonus: 0, voci: [], mesi: 0 };
    // data in cui compie 2 anni
    const dueAnni = new Date(ass);
    dueAnni.setFullYear(ass.getFullYear() + 2);
    // cfg.nascita: il mese del compleanno conta intero alla quota piena, come quello dell anniversario
    const eta = etaVacanze(c.nascita);
    let mesiEta = 0; // mesi a quota piena solo grazie all eta
    let mesiBase1 = 0;
    let mesiBase2 = 0;
    for (let m = 1; m <= 12; m++) {
      // il mese conta solo se il rapporto era gia' in corso
      const fineMese = new Date(anno, m, 0, 12);
      if (fineMese < inizio) continue;
      if (fine && new Date(anno, m - 1, 1, 0) > fine) continue;
      // il mese in cui cade l'anniversario matura gia' alla quota nuova
      const fineM = new Date(anno, m, 0, 12);
      if (fineM >= dueAnni) mesiBase2++;
      else if (eta && (new Date(anno, m - 1, 1, 0) < eta.venti || fineM >= eta.cinquanta)) {
        mesiBase2++;
        mesiEta++;
      } else mesiBase1++;
    }
    const parteBase = (base1 / 12) * mesiBase1 + (base2 / 12) * mesiBase2;
    // bonus: SOLO NELL'ANNO DELL'ANNIVERSARIO (10, 15, 20, 25 anni) e per intero;
    // gli altri anni niente. Prima restava per sempre dallo scaglione raggiunto
    // (Giannelli, 20 anni nel 2025, aveva 38 anche nel 2026: deve avere 35).
    const fineAnno = new Date(anno, 11, 31, 12);
    const voci = [];
    let totBonus = 0;
    bonus
      .slice()
      .sort((x, y) => x.anni - y.anni)
      .forEach((b) => {
        const dataB = new Date(ass);
        dataB.setFullYear(ass.getFullYear() + parseInt(b.anni));
        // il giorno in piu' spetta DAL GIORNO DOPO l'anniversario: se cade il
        // 31 dicembre, vale dall'anno seguente
        dataB.setDate(dataB.getDate() + 1);
        if (dataB <= fineAnno && dataB.getFullYear() === anno && !(fine && dataB > fine)) {
          totBonus = parseFloat(b.giorni) || 0;
          voci.length = 0;
          voci.push({ anni: parseInt(b.anni), giorni: parseFloat(b.giorni) || 0, dal: dataB.getFullYear() });
        }
      });
    // ARROTONDAMENTO AL GIORNO PIENO (regola aziendale): dalla soglia in su si
    // arrotonda in alto, a favore del collaboratore (32.67 -> 33, 32.37 -> 33),
    // sotto la soglia si tiene il giorno intero (32.3 -> 32). La soglia e'
    // configurabile; senza soglia si mostra il valore esatto.
    // congedo non pagato oltre la soglia: "il diritto alle vacanze decade per
    // tutta la durata del congedo" -> in proporzione ai giorni di congedo
    // dell'anno (cfg.giorniCongedo), sull'intero diritto
    const ggCong = Math.max(0, parseInt(c.giorniCongedo) || 0);
    // giorni di rapporto nell'anno: 365, o meno per chi entra o esce durante l'anno
    const daG = inizio.getFullYear() === anno ? inizio : new Date(anno, 0, 1, 12);
    const aG = fine && fine.getFullYear() === anno ? fine : new Date(anno, 11, 31, 12);
    const ggServizio = Math.min(365, Math.round((aG - daG) / 86400000) + 1);
    const fattoreCongedo = ggCong ? Math.max(0, (ggServizio - ggCong) / ggServizio) : 1;
    const esatti = Math.round((parteBase + totBonus) * fattoreCongedo * 100) / 100;
    let giorniFinali = esatti;
    if (c.arrotondaDa != null && c.arrotondaDa !== '') {
      const soglia = parseFloat(c.arrotondaDa);
      if (!isNaN(soglia)) {
        const frazione = esatti - Math.floor(esatti);
        giorniFinali = frazione >= soglia - 0.001 ? Math.ceil(esatti) : Math.floor(esatti);
      }
    }
    return {
      giorni: giorniFinali,
      giorniEsatti: esatti,
      base: Math.round(parteBase * 100) / 100,
      bonus: totBonus,
      giorniCongedo: ggCong,
      voci: voci,
      mesiBase1: mesiBase1,
      mesiBase2: mesiBase2,
      mesiEta: mesiEta,
    };
  }

  // ---------------------------------------------------------------------------
  // FESTIVITA' E ORARI DI CHIUSURA
  //
  // Il casino chiude alle 04:00 nei giorni feriali e alle 05:00 il venerdi' e
  // il sabato. Nei giorni di festivita' (soprattutto quelle italiane, per la
  // clientela di frontiera) la chiusura e' alle 05:00 anche se cade in un altro
  // giorno della settimana, e il 31 dicembre alle 07:00. Sapere in anticipo
  // quali sono quei giorni serve a mettere piu' personale a lavorare.
  // ---------------------------------------------------------------------------

  // Pasqua (algoritmo di Meeus, calendario gregoriano) -> 'YYYY-MM-DD'
  function pasqua(anno) {
    const a = anno % 19;
    const b = Math.floor(anno / 100);
    const c = anno % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const hh = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - hh - k) % 7;
    const m = Math.floor((a + 11 * hh + 22 * l) / 451);
    const mese = Math.floor((hh + l - 7 * m + 114) / 31);
    const giorno = ((hh + l - 7 * m + 114) % 31) + 1;
    return anno + '-' + String(mese).padStart(2, '0') + '-' + String(giorno).padStart(2, '0');
  }

  function _piu(dstr, giorni) {
    const d = new Date(dstr + 'T12:00:00');
    d.setDate(d.getDate() + giorni);
    return (
      d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
    );
  }

  // Festivita' italiane di un anno: fisse di legge piu' Pasqua e Lunedi
  // dell'Angelo calcolati. Sono i giorni in cui la clientela italiana e' in
  // vacanza, quindi il casino chiude piu' tardi.
  function festivitaItaliane(anno) {
    const p = pasqua(anno);
    return [
      { data: anno + '-01-01', nome: 'Capodanno' },
      { data: anno + '-01-06', nome: 'Epifania' },
      { data: p, nome: 'Pasqua' },
      { data: _piu(p, 1), nome: "Lunedì dell'Angelo" },
      { data: anno + '-04-25', nome: 'Festa della Liberazione' },
      { data: anno + '-05-01', nome: 'Festa del Lavoro' },
      { data: anno + '-06-02', nome: 'Festa della Repubblica' },
      { data: anno + '-08-15', nome: 'Ferragosto' },
      { data: anno + '-11-01', nome: 'Tutti i Santi' },
      { data: anno + '-12-08', nome: 'Immacolata Concezione' },
      { data: anno + '-12-25', nome: 'Natale' },
      { data: anno + '-12-26', nome: 'Santo Stefano' },
    ];
  }

  // Orario di chiusura di un giorno.
  //   dstr        : 'YYYY-MM-DD'
  //   festivita   : { 'YYYY-MM-DD': 'nome' }  (elenco in vigore, modificabile)
  //   cfg.giorniTardi : giorni della settimana che chiudono tardi (default ven=5, sab=6)
  //   cfg.oraNormale / cfg.oraTardi / cfg.oraFineAnno
  // Ritorna { ora, motivo, marcatore } dove marcatore e' cio' che si scrive in
  // cima alla colonna del giorno nel piano ('' quando non serve segnalare
  // niente, cioe' quando l'orario e' quello che tutti gia' conoscono).
  function chiusuraDelGiorno(dstr, festivita, cfg) {
    const c = cfg || {};
    const oraNormale = c.oraNormale != null ? c.oraNormale : 4;
    const oraTardi = c.oraTardi != null ? c.oraTardi : 5;
    const oraFineAnno = c.oraFineAnno != null ? c.oraFineAnno : 7;
    const giorniTardi = Array.isArray(c.giorniTardi) ? c.giorniTardi : [5, 6];
    if (!dstr) return { ora: oraNormale, motivo: '', marcatore: '' };
    const d = new Date(dstr + 'T12:00:00');
    if (isNaN(d.getTime())) return { ora: oraNormale, motivo: '', marcatore: '' };
    const mmgg = dstr.substring(5);
    // 31 dicembre: chiusura piu' lunga, vale sempre e va segnalata sempre
    if (mmgg === '12-31') return { ora: oraFineAnno, motivo: 'ultimo dell anno', marcatore: 'CH' + oraFineAnno };
    const tardiPerGiorno = giorniTardi.indexOf(d.getDay()) >= 0;
    // LA NOTTE PRIMA DEL FESTIVO: il casino chiude alle 05:00 la notte che
    // PRECEDE il giorno di festa, non la notte del giorno di festa. Il primo
    // gennaio la gente esce la sera del 31; la sera del primo, se il 2 si
    // lavora, si chiude all'orario normale.
    const domani = new Date(d);
    domani.setDate(domani.getDate() + 1);
    const dstrDomani =
      domani.getFullYear() +
      '-' +
      String(domani.getMonth() + 1).padStart(2, '0') +
      '-' +
      String(domani.getDate()).padStart(2, '0');
    const festaDomani = (festivita || {})[dstrDomani] || '';
    if (festaDomani) {
      // orario proprio della festivita' (campo "Chiusura" della scheda), se
      // c'e'; altrimenti la chiusura tardi standard
      const oraProp = c.orePerData && c.orePerData[dstrDomani] != null ? c.orePerData[dstrDomani] : null;
      const oraV = oraProp != null && !isNaN(oraProp) ? oraProp : oraTardi;
      // gia' venerdi o sabato con l'orario solito: nessun marcatore, ma il
      // motivo resta perche' serve comunque a prevedere l'affluenza
      return {
        ora: oraV,
        motivo: 'vigilia di ' + festaDomani,
        marcatore: tardiPerGiorno && oraV === oraTardi ? '' : 'CH' + oraV,
      };
    }
    return { ora: tardiPerGiorno ? oraTardi : oraNormale, motivo: '', marcatore: '' };
  }

  // ---------------------------------------------------------------------------
  // GIORNI CHIUSI (piano bloccato)
  //
  // Passata la giornata di gioco, il piano di quel giorno e' un documento: non
  // si modifica piu' per distrazione, solo con uno sblocco motivato e tracciato.
  // La giornata di gioco del giorno D si chiude la mattina di D+1 (alle 4, alle
  // 5 o alle 7), poi resta un margine di respiro fino all'ora limite di D+1:
  // chi apre al mattino sistema le ultime cose senza sbloccare niente.
  //
  //   dstr    : 'YYYY-MM-DD' del giorno da controllare
  //   adesso  : Date corrente (iniettata, cosi' la funzione e' testabile)
  //   cfg.oraLimite : ora di D+1 oltre la quale D e' chiuso (default 12)
  //   cfg.attivo    : false = blocco spento del tutto
  // ---------------------------------------------------------------------------
  function giornoBloccato(dstr, adesso, cfg) {
    const c = cfg || {};
    if (c.attivo === false) return false;
    if (!dstr || !adesso) return false;
    const oraLimite = c.oraLimite != null ? c.oraLimite : 12;
    const soglia = new Date(dstr + 'T12:00:00');
    if (isNaN(soglia.getTime())) return false;
    soglia.setDate(soglia.getDate() + 1);
    soglia.setHours(Math.floor(oraLimite), Math.round((oraLimite % 1) * 60), 0, 0);
    return adesso.getTime() >= soglia.getTime();
  }

  // MESE CHIUSO: come il giorno, ma sull'ultimo giorno del mese. Settembre e'
  // chiuso dal 1 ottobre (piu' il respiro fino all'ora limite): da li' il saldo
  // di settembre si corregge solo con motivo tracciato.
  //   ym : 'YYYY-MM'
  function meseBloccato(ym, adesso, cfg) {
    if (!ym || !adesso) return false;
    const p = String(ym).split('-');
    if (p.length < 2) return false;
    const ultimo = new Date(parseInt(p[0]), parseInt(p[1]), 0, 12);
    const iso =
      ultimo.getFullYear() +
      '-' +
      String(ultimo.getMonth() + 1).padStart(2, '0') +
      '-' +
      String(ultimo.getDate()).padStart(2, '0');
    return giornoBloccato(iso, adesso, cfg);
  }

  // ===== DOMENICHE LIBERE DELL ANNO: UNA SOLA REGOLA PER VALIDA E BOZZA =====
  // (OLL2 art. 24; conto annuale deciso dal titolare 08/10/2026: in un mese con bisogno si
  // puo lavorare la domenica, purche nell anno si resti in linea con le domeniche attese.)
  // Prima la bozza la trattava come preferenza (chi ha lavorato meno domeniche viene dopo) e
  // Valida come regola di legge: la bozza creava le violazioni e Migliora le correggeva
  // sacrificando posti rari. Ora tutte e due chiedono qui.
  // stati: lo stato di ogni domenica del mese per la persona:
  //   'libera'     vale fra quelle dell anno (riposo, sabato finito entro le 23)
  //   'non_valida' libera ma non conta (codice che non e riposo)
  //   'sabato_tardi' libera ma non conta: il sabato prima finisce oltre le 23 (vedi
  //                domenicheVerdetto; prima era anche lui 'non_valida')
  //   'lavoro'     turno di lavoro
  //   'esclusa'    vacanza o malattia: non conta (ne a favore ne contro)
  //   'aperta'     (bozza) cella ancora da decidere: puo diventare libera
  // conto: { prima, attese } (domeniche libere valide gia avute nell anno e attese fino alla
  // fine del mese) oppure null (conto annuale non caricato: almeno una libera nel mese).
  // Ritorna { libere, possibili, serve, violata, raggiungibile }:
  //   violata       con le domeniche di oggi la regola non e rispettata (Valida)
  //   raggiungibile lasciando libere le domeniche aperte si rispetta ancora (bozza)
  function domenicheLibereMese(stati, conto) {
    const st = stati || [];
    let libere = 0;
    let aperte = 0;
    st.forEach((s) => {
      if (s === 'libera') libere++;
      else if (s === 'aperta') aperte++;
    });
    const possibili = libere + aperte;
    if (!st.length) return { libere: 0, possibili: 0, serve: 0, violata: false, raggiungibile: true };
    const serve = conto ? (conto.attese || 0) - (conto.prima || 0) : 1;
    return {
      libere: libere,
      possibili: possibili,
      serve: serve,
      violata: libere < serve,
      raggiungibile: possibili >= serve,
    };
  }
  // ===== DOMENICHE LIBERE IN BASE AL CONTRATTO (decisione del titolare 21/10/2026) =====
  // Il diritto dell anno si conta a mesi di contratto: 1 domenica al mese (con la regola a 12;
  // con un altro valore: valore x mesi / 12, per difetto). Un mese conta se il rapporto ne
  // copre ALMENO META dei giorni (16 su 31, 15 su 30, 14 su 28): inizio il 1.8 o il 16.8 =
  // agosto conta (5 domeniche nell anno), inizio il 20.8 = agosto no (4). Lo stesso alla fine
  // del rapporto: fine il 15.3 = marzo no (2), fine il 16.3 = marzo si (3).
  //   anno: 2026; inizio/fine: 'AAAA-MM-GG' o vuoto (senza inizio: dal 1 gennaio; senza fine:
  //   fino al 31 dicembre); dirittoAnno: regola domeniche_libere_anno (predefinito 12)
  // Ritorna { mesi: ['08', ...], diritto, inizioMancante, attese(mm): domeniche attese fino a
  // fine del mese mm (compreso) }
  //   escludi (facoltativo): mesi 'MM' in cui le domeniche non si contano per le preferenze della
  //   persona (domenicheSospese): restano fuori dai mesi di contratto, come i mesi fuori rapporto
  //   giorniVacanza (facoltativo): giorni di vacanza della persona in un anno intero (35 = 5
  //   settimane). SECO, indicazioni OLL 2 art. 12: le domeniche libere si contano sulle sole
  //   settimane di lavoro, tolte le vacanze: 12 x (52 - 5) / 52 = 10,85 -> 11 (titolare
  //   13/12/2026). Fino a 4 settimane restano 12 (direttiva 16-007, vedi fattoreVacanzeDomeniche).
  function domenicheContratto(anno, inizio, fine, dirittoAnno, escludi, giorniVacanza) {
    const dir = dirittoAnno == null || isNaN(dirittoAnno) ? 12 : Number(dirittoAnno);
    const fattore = fattoreVacanzeDomeniche(giorniVacanza);
    const ini = inizio ? String(inizio).substring(0, 10) : '';
    const fin = fine ? String(fine).substring(0, 10) : '';
    const p2 = (n) => String(n).padStart(2, '0');
    const fuori = new Set(escludi || []);
    const mesi = [];
    for (let m = 1; m <= 12; m++) {
      if (fuori.has(p2(m))) continue;
      const n = new Date(anno, m, 0).getDate();
      const primo = anno + '-' + p2(m) + '-01';
      const ultimo = anno + '-' + p2(m) + '-' + p2(n);
      const da = ini && ini > primo ? ini : primo;
      const a = fin && fin < ultimo ? fin : ultimo;
      if (a < da) continue;
      const giorni = parseInt(a.substring(8, 10), 10) - parseInt(da.substring(8, 10), 10) + 1;
      if (giorni * 2 >= n) mesi.push(p2(m));
    }
    const quota = (k) => quotaDomeniche(dir, k, fattore);
    return {
      mesi: mesi,
      diritto: quota(mesi.length),
      inizioMancante: !ini,
      fattore: fattore,
      attese: (mm) => quota(mesi.filter((x) => x <= mm).length),
    };
  }
  // DIRETTIVA 16-007 (versione 10.40 del 23.11.2026), alla lettera: 12 domeniche libere con 4
  // settimane di vacanza, 11 con 5. La formula SECO ((52 - settimane di vacanza) / 52) da 11,08 e
  // 10,85 e il numero e un MINIMO: 11,08 sono 12 (prima si arrotondava al piu vicino e chi aveva
  // 4 settimane ne aveva 11). Fino a 4 settimane quindi non si toglie niente: 1 al mese
  const DOM_VACANZE_12 = 28;
  function fattoreVacanzeDomeniche(giorniVacanza) {
    const g = parseFloat(giorniVacanza);
    if (!(g > DOM_VACANZE_12)) return 1;
    return Math.max(0, 52 - g / 7) / 52;
  }
  // domeniche dovute per k mesi di contratto (1 al mese con la regola a 12), tolte le vacanze,
  // arrotondate da mezzo in su (il piccolo margine evita che 5,5 diventi 5 per un errore di conto)
  function quotaDomeniche(dirittoAnno, mesi, fattore) {
    const f = fattore == null ? 1 : fattore;
    return Math.floor(((dirittoAnno * mesi) / 12) * f + 0.5 + 1e-9);
  }
  // giorni di vacanza di un anno INTERO per il conto delle domeniche: ausiliari 28 (4 settimane,
  // il minimo di legge, pagate in percentuale), quindi 12 come dice la direttiva; con la
  // data di inizio la quota dei primi due anni finche non sono compiuti entro l anno, poi quella
  // piena; senza data quella piena
  function giorniVacanzaDomeniche(inizio, anno, base1, base2, jolly, nascita) {
    if (jolly) return 28;
    const b1 = base1 != null && !isNaN(base1) ? Number(base1) : 28;
    const b2 = base2 != null && !isNaN(base2) ? Number(base2) : 35;
    const ini = inizio ? String(inizio).substring(0, 10) : '';
    if (!ini) return b2;
    const due = parseInt(ini.substring(0, 4), 10) + 2 + ini.substring(4);
    if (due <= anno + '-12-31') return b2;
    // quota piena per eta (meno di 20 anni o 50 compiuti entro l anno)
    const eta = etaVacanze(nascita);
    const fineAnno = new Date(anno, 11, 31, 12);
    return eta && (eta.venti > fineAnno || eta.cinquanta <= fineAnno) ? b2 : b1;
  }
  // ===== DOMENICHE NON CONTEGGIATE PER LE PREFERENZE (richiesta del titolare 23/10/2026) =====
  // REGOLA GENERALE: una regola si sospende per una persona quando le sue preferenze (scelte dal
  // Casino, come un contratto a parte) le impediscono di rispettarla in ogni settimana in cui
  // lavora i suoi giorni. Per le domeniche libere: la domenica vale solo se non si lavora e il
  // sabato prima finisce entro le 23. Se le preferenze escludono la domenica, mettono il sabato
  // fra i giorni di lavoro, non lasciano scegliere quali giorni dare (nessun "a settimana" piu
  // basso dei giorni spuntati, al massimo 5 giorni) e TUTTI i turni che la persona puo fare il
  // sabato finiscono dopo le 23, una domenica valida si avrebbe solo togliendole un giorno del
  // suo contratto: il diritto di quella persona non si conta (niente violazione, niente avviso
  // "perde la domenica", niente arretrato, niente critico nel Benessere; una nota grigia).
  // Esempio: solo venerdi e sabato, solo notti (turni 20-05): domeniche non conteggiate.
  //   info: riga del collaboratore con le scelte valide nel periodo (PianoScelte.infoIl)
  //   turniSabato: [{ codice, tardi }] i turni che la persona puo fare il sabato (idoneita gia
  //   applicata: solo notti / solo diurni, turni bloccati e consentiti, chi fa cosa) con tardi =
  //   finisce dopo le 23 (in tutti i sabati del periodo)
  // Ritorna null (si conta) o { motivo: 'lavora solo ven e sab sera' }.
  const GG_BREVI = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'];
  function giorniDiLavoro(info) {
    const g = String((info && info.giorni_lavoro) || '').trim();
    if (!g) return [];
    const set = new Set(
      g
        .split(',')
        .map((x) => parseInt(x))
        .filter((x) => !isNaN(x) && x >= 0 && x <= 7)
        .map((x) => (x === 7 ? 0 : x)),
    );
    return set.size >= 7 ? [] : [...set].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  }
  // la parte che dipende solo dalle preferenze (prima dei turni): sabato fisso, domenica esclusa
  function domenicheSospesePossibili(info) {
    const d = giorniDiLavoro(info);
    if (!d.length || d.includes(0) || !d.includes(6) || d.length > 5) return false;
    const gs = parseInt(info && info.giorni_settimana) || 0;
    return !(gs > 0 && gs < d.length);
  }
  function domenicheSospese(info, turniSabato) {
    if (!info || !domenicheSospesePossibili(info)) return null;
    const ts = turniSabato || [];
    if (!ts.length || ts.some((t) => !t.tardi)) return null;
    const d = giorniDiLavoro(info);
    const nomi = d.map((x) => GG_BREVI[x]);
    const elenco = nomi.length > 1 ? nomi.slice(0, -1).join(', ') + ' e ' + nomi[nomi.length - 1] : nomi[0];
    return {
      motivo:
        'lavora solo ' + elenco + (info.solo_notti ? ' sera' : ', il sabato sempre con turni che finiscono dopo le 23'),
    };
  }
  // ===== ORE MINIME RAGGIUNGIBILI CON LE PREFERENZE (stessa regola generale, titolare 23/10/2026)
  // Se i giorni di lavoro (e i giorni a settimana) non permettono di arrivare al minimo del mese
  // con la percentuale impostata (es. solo ven e sab all 80%), il minimo scende a quello che si
  // puo raggiungere: nessuna violazione "SOTTO il minimo", una nota grigia.
  // giorni: un elemento per giorno del mese: { sett: chiave della settimana lun-dom, fisse: ore
  // gia date da una cella che non si cambia (vacanza, malattia...), lavoro: ore del turno piu
  // lungo che la persona puo fare quel giorno (0 = non puo lavorare), cap: giorni a settimana al
  // massimo (0 = nessun limite) }. Ritorna le ore massime del mese.
  function oreRaggiungibili(giorni) {
    let tot = 0;
    const perSett = {};
    (giorni || []).forEach((g) => {
      tot += g.fisse || 0;
      if (g.lavoro > 0) {
        const s = (perSett[g.sett] = perSett[g.sett] || { cap: g.cap || 0, ore: [] });
        s.ore.push(g.lavoro);
      }
    });
    Object.keys(perSett).forEach((k) => {
      const s = perSett[k];
      const ore = s.ore.sort((a, b) => b - a);
      (s.cap > 0 ? ore.slice(0, s.cap) : ore).forEach((x) => (tot += x));
    });
    return Math.round(tot * 10) / 10;
  }
  // testo della nota grigia delle ore (Controlla, Avvisi)
  function oreMinimoNota(motivo, massimo) {
    return (
      'Ore sotto il minimo per le preferenze (' +
      (motivo || 'preferenze') +
      '): massimo raggiungibile ' +
      String(Math.round(massimo * 10) / 10).replace('.', ',') +
      ' h'
    );
  }
  // testo della nota grigia, uguale ovunque (Controlla, Domeniche, Avvisi, Benessere)
  function domenicheSospeseNota(motivo) {
    return 'Domeniche non conteggiate: ' + (motivo || 'preferenze della persona') + ' (preferenze)';
  }

  // LA BOZZA PUO METTERE QUESTO TURNO? (vincolo, non preferenza) prima/dopo: gli stati delle
  // domeniche del mese senza e con il turno nuovo (una domenica lavorata, o un sabato che
  // finisce oltre le 23 prima di una domenica libera). Il turno si puo mettere se la persona
  // arriva ancora alle domeniche dovute fino a questo mese. Chi e GIA indietro senza rimedio
  // nel mese (Valida lo segnala comunque):
  //   rigido = false (predefinito): il turno si puo mettere; nell ordine dei candidati viene
  //            per ultimo la domenica (chi e indietro recupera nei mesi dopo, decisione del
  //            titolare 08/10/2026);
  //   rigido = true: non perde altre domeniche libere (tutte le domeniche aperte restano libere).
  function domenicaTurnoAmmesso(statiPrima, statiDopo, conto, rigido) {
    const dopo = domenicheLibereMese(statiDopo, conto);
    if (dopo.raggiungibile) return true;
    const prima = domenicheLibereMese(statiPrima, conto);
    if (!prima.raggiungibile) return rigido ? dopo.possibili >= prima.possibili : true;
    return false;
  }

  // ===== SABATO OLTRE LE 23 PER CHI E INDIETRO CON LE DOMENICHE (decisione del titolare
  // 15/10/2026, cambia quella dell 08/10) =====
  // Una domenica libera vale solo se il turno del sabato prima finisce entro le 23. Chi e
  // indietro con le domeniche valide dell anno non riceve dalla bozza un turno del sabato che
  // finisce dopo le 23 (lavora entro le 23 o resta libero); se nessun altro puo coprire il posto
  // il turno si puo dare, con un avviso (non una violazione di legge) finche nel resto dell anno
  // si puo ancora recuperare.
  // Stato in piu per gli stati delle domeniche (vedi domenicheLibereMese):
  //   'sabato_tardi'  libera, ma il sabato prima finisce oltre le 23: non vale (come non_valida)
  // INDIETRO: arretrato dei mesi passati (conto.arretrato, recupero spalmato fino a dicembre)
  // oppure, nel mese, sotto la quota attesa anche lasciando libere le domeniche aperte.
  function domenicheIndietro(stati, conto) {
    if (!conto) return false;
    if ((conto.arretrato || 0) > 0) return true;
    return !domenicheLibereMese(stati, conto).raggiungibile;
  }
  // VERDETTO DEL MESE per Controlla le regole. opz: { evita, copertura } (impostazioni del
  // settore domeniche_arretrate_no_sabato_tardi e domeniche_arretrate_sabato_copertura).
  // conto come in domenicheLibereMese, con diritto (domeniche dell anno) e restanti (domeniche
  // dell anno nei mesi dopo questo). Ritorna l esito di domenicheLibereMese piu:
  //   indietro     vedi domenicheIndietro
  //   avvisi       indici (in stati) delle domeniche perse per il sabato tardi da segnalare
  //   recuperabile a fine anno si arriva ancora al diritto (le domeniche restanti bastano)
  //   legge        violazione di legge: come violata, salvo quando quello che manca nel mese
  //                viene solo dai sabati tardi (dati per coprire un posto) e l anno e recuperabile
  function domenicheVerdetto(stati, conto, opz) {
    const o = opz || {};
    const st = stati || [];
    const esito = domenicheLibereMese(st, conto);
    const indietro = domenicheIndietro(st, conto);
    const avvisi = [];
    if (o.evita && indietro) st.forEach((s, i) => s === 'sabato_tardi' && avvisi.push(i));
    let recuperabile = false;
    if (conto && conto.diritto != null)
      recuperabile = conto.diritto - ((conto.prima || 0) + esito.libere) <= (conto.restanti || 0);
    let legge = esito.violata;
    if (legge && o.evita && o.copertura && conto && recuperabile && esito.libere + avvisi.length >= esito.serve)
      legge = false;
    return Object.assign({}, esito, { indietro: indietro, avvisi: avvisi, recuperabile: recuperabile, legge: legge });
  }

  // LIVELLO DI UNA PERSONA nella scala del settore. comps = competenze configurate del
  // settore (solo quelle con livello >= 1 fanno scala: nessun nome o gradino scritto qui),
  // spunte = competenze certificate {key: true}. Ritorna null se il settore non ha scala.
  //  effettivo: il gradino piu alto certificato. Vale per il PIANO (turni per livello,
  //    minimo per giorno, equilibrio, chi fa cosa): chi arriva da un altro casino e fa
  //    subito cassa e formato in cassa anche senza aver fatto la sala.
  //  completo: l ultimo gradino con TUTTI quelli sotto certificati. Vale per INCENTIVI e
  //    passaggi di livello (punti, premi, Storico HR): niente premi per gradini parziali.
  //  comprese: le competenze di livello fino all effettivo, con certificata true/false
  //  mancanti: quelle non certificate (sotto o allo stesso gradino); parziale se ce ne sono
  function livelloScala(comps, spunte) {
    const scala = (comps || [])
      .map((k) => ({ key: k.key, label: k.label || k.key, livello: parseInt(k.livello) || 0 }))
      .filter((k) => k.livello >= 1)
      .sort((a, b) => a.livello - b.livello);
    if (!scala.length) return null;
    const sp = spunte || {};
    const ok = (k) => sp[k.key] === true;
    const effettivo = scala.reduce((m, k) => (ok(k) && k.livello > m ? k.livello : m), 0);
    let completo = 0;
    // solo i gradini che esistono (L1, L2, L4 senza L3: chi ha L1, L2 e L4 e completo a L4)
    for (const n of [...new Set(scala.map((k) => k.livello))]) {
      if (scala.filter((k) => k.livello <= n).every(ok)) completo = n;
      else break;
    }
    const comprese = scala
      .filter((k) => k.livello <= effettivo)
      .map((k) => ({ key: k.key, label: k.label, livello: k.livello, certificata: ok(k) }));
    const mancanti = comprese.filter((k) => !k.certificata);
    return {
      effettivo: effettivo,
      completo: completo,
      parziale: mancanti.length > 0,
      comprese: comprese,
      mancanti: mancanti,
    };
  }

  // BLOCCHI DI GIORNO E BLOCCHI DI NOTTE (richiesta dei collaboratori, titolare 02/01/2027): dentro un
  // blocco di lavoro i turni sono tutti di giorno o tutti di notte, e dopo il riposo si cambia.
  // Non e legge: la legge, i posti coperti e le ore vengono prima. fasce: un valore per giorno, 'G'
  // turno di giorno, 'N' di notte, 'R' riposo, 'X' altro (vacanza, assenza, giorno non noto).
  // par: { da, a } indici del mese; alterna: la persona puo fare giorno e notte.
  // Ritorna [{ tipo, i, verso }]: 'misto' = nel blocco si cambia fascia (verso 'GN' o 'NG': dalla
  // notte al giorno e peggio), 'uguale' = due blocchi di fila della stessa fascia (preferenza).
  function blocchiMisti(fasce, par) {
    const out = [];
    let prima = ''; // fascia con cui finisce il blocco precedente ('' dopo una vacanza)
    let ieri = '';
    for (let i = 0; i < fasce.length && i <= par.a; i++) {
      const f = fasce[i];
      const lavoro = f === 'G' || f === 'N';
      if (lavoro && ieri && f !== ieri && i >= par.da) out.push({ tipo: 'misto', i: i, verso: ieri + f });
      if (lavoro && !ieri && prima === f && par.alterna && i >= par.da) out.push({ tipo: 'uguale', i: i });
      if (lavoro) prima = f;
      else if (f === 'X') prima = '';
      ieri = lavoro ? f : '';
    }
    return out;
  }
  // BLOCCHI COMPATTI (qualita del piano, v453): come un pianificatore umano, giorni di lavoro
  // in blocchi e riposi raggruppati. Non e una regola di legge: la legge (riposo minimo, giorni
  // di fila, domeniche) e la copertura dei posti vengono prima; qui si contano i "buchi".
  // tipi: un elemento per giorno, 'L' lavoro, 'R' riposo (anche cella vuota), 'X' altro
  // (vacanza, malattia, assenza, giorno sconosciuto): X interrompe la sequenza e non si giudica
  // (un blocco attaccato a una vacanza non e spezzato per scelta).
  // par: { minimo: blocco di lavoro minimo (2 = vietato il giorno isolato; 0 o 1 = spento),
  //        riposoSingolo: true = un riposo di un giorno solo fra due blocchi che insieme
  //        starebbero nei giorni di fila (maxCons) e un buco (3-1-1, 2-1-2, 1-1-3...),
  //        maxCons: giorni di lavoro di fila al massimo (legge), da: primo indice da giudicare,
  //        a: ultimo indice da giudicare (i giorni fuori servono solo per leggere i blocchi) }
  // Ritorna [{ tipo: 'lavoro_isolato' | 'riposo_singolo', i: indice del giorno, lungo,
  //            prima, dopo }]: lungo = giorni del blocco di lavoro isolato; prima/dopo = giorni
  //            dei due blocchi attorno al riposo singolo.
  function blocchiSpezzati(tipi, par) {
    par = par || {};
    const t = tipi || [];
    const minimo = parseInt(par.minimo) || 0;
    const maxCons = parseInt(par.maxCons) || 0;
    // MODELLO 4+2 / 5+2 (decisione del titolare 15/10/2026): riposoMin = riposo preferito (2: un
    // libero solo fra due blocchi e sempre un buco, anche 4-1-4), massimo = blocco di lavoro piu
    // lungo accettato (5, oltre: 'blocco_lungo'), preferito = blocco di lavoro preferito (4: con
    // conPreferito un blocco intero fra minimo e massimo ma diverso esce come 'fuori_preferito',
    // non e un buco: costa poco in Migliora e nella bozza)
    const riposoMin = parseInt(par.riposoMin) || 0;
    const massimo = parseInt(par.massimo) || 0;
    const preferito = parseInt(par.preferito) || 0;
    const da = par.da != null ? par.da : 0;
    const a = par.a != null ? par.a : t.length - 1;
    const runs = [];
    for (let i = 0; i < t.length; i++) {
      const c = t[i] === 'L' || t[i] === 'R' ? t[i] : 'X';
      if (runs.length && runs[runs.length - 1].c === c) runs[runs.length - 1].n++;
      else runs.push({ c: c, i: i, n: 1 });
    }
    const out = [];
    for (let k = 1; k < runs.length - 1; k++) {
      const r = runs[k];
      const p = runs[k - 1];
      const s = runs[k + 1];
      // un blocco di lavoro corto fra due riposi
      const dentro = r.i >= da && r.i <= a;
      const fraRiposi = p.c === 'R' && s.c === 'R';
      if (r.c === 'L' && minimo >= 2 && r.n < minimo && fraRiposi && dentro)
        out.push({ tipo: 'lavoro_isolato', i: r.i, lungo: r.n });
      // un blocco di lavoro piu lungo del massimo accettato
      if (r.c === 'L' && massimo && r.n > massimo && fraRiposi && dentro)
        out.push({ tipo: 'blocco_lungo', i: r.i, lungo: r.n });
      // un blocco accettato ma diverso da quello preferito (5 invece di 4)
      if (
        r.c === 'L' &&
        par.conPreferito &&
        preferito &&
        fraRiposi &&
        dentro &&
        r.n !== preferito &&
        r.n >= Math.max(1, minimo) &&
        (!massimo || r.n <= massimo)
      )
        out.push({ tipo: 'fuori_preferito', i: r.i, lungo: r.n });
      // un riposo di un giorno solo fra due blocchi di lavoro che insieme non arrivano ai
      // giorni di fila: il giorno libero poteva stare accanto a un altro riposo
      const corto = riposoMin >= 2 ? r.n < riposoMin : r.n === 1;
      if (r.c === 'R' && corto && par.riposoSingolo && p.c === 'L' && s.c === 'L' && dentro) {
        // i due blocchi devono essere interi (chiusi da un riposo): accanto a una vacanza o
        // al bordo dei giorni letti la lunghezza non si conosce e non si giudica
        const chiusoPrima = k - 2 >= 0 && runs[k - 2].c === 'R';
        const chiusoDopo = k + 2 < runs.length && runs[k + 2].c === 'R';
        // con il riposo preferito (riposoMin) il libero corto e un buco anche fra blocchi
        // lunghi (4-1-4); senza, solo se i due blocchi insieme starebbero nei giorni di fila
        if (chiusoPrima && chiusoDopo && (riposoMin >= 2 || !maxCons || p.n + s.n <= maxCons))
          out.push({ tipo: 'riposo_singolo', i: r.i, prima: p.n, dopo: s.n, lungo: r.n });
      }
    }
    return out;
  }

  return {
    blocchiSpezzati,
    blocchiMisti,
    oraNum,
    riposoOre,
    violazioniCella,
    violazioniAccompagnamento,
    idoneoPerTurno,
    idoneita,
    lavoraNelGiorno,
    violazioneFunzioneTurno,
    turniPersonali,
    turnoVietatoNelGiorno,
    turniConsentitiVoci,
    turniConsentitiScrivi,
    soloTurniDi,
    fuoriDaiSoloTurni,
    turnoConsentitoDi,
    sceltoPerTurno,
    indiceBenessere,
    giorniVacanzaSpettanti,
    etaVacanze,
    pasqua,
    festivitaItaliane,
    chiusuraDelGiorno,
    giornoBloccato,
    meseBloccato,
    domenicheLibereMese,
    domenicaTurnoAmmesso,
    domenicheIndietro,
    domenicheVerdetto,
    domenicheContratto,
    fattoreVacanzeDomeniche,
    quotaDomeniche,
    giorniVacanzaDomeniche,
    domenicheSospese,
    domenicheSospesePossibili,
    domenicheSospeseNota,
    oreRaggiungibili,
    oreMinimoNota,
    giorniDiLavoro,
    livelloScala,
  };
});

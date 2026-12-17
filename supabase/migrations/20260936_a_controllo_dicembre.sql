-- 17/12/2026 · CONTROLLO COMPLETO DI DICEMBRE: permessi fra settori e buoni Maison.
-- Difetti trovati dal controllo del codice cambiato da v462 (elenco in CONTROLLO_20261217.md):
--   S1) ore, saldi, timbrature, recuperi, CGF e congedi: una riga con la persona di un ALTRO
--       settore passava se il campo settore era il proprio. Ora la persona deve essere una delle
--       sue (dove scrive) e il settore, se c e, uno dei suoi.
--   S2) impostazioni comuni a tutti i settori: brief_evidenziazioni (per settore) e
--       piano_vacanze_ok (per persona) si leggevano e si riscrivevano intere; recupero_colori_
--       senza controllo del settore; operatori_accessi_extra leggibile per tutti gli operatori.
--       Ora ognuno legge e cambia solo la sua parte, il resto resta com e.
--   S3) promemoria in un altro settore; scadenze e note fissate su registrazioni fuori dal suo
--       ambito. Ora solo nei suoi settori / sulle registrazioni che vede.
--   m5) le parti delle impostazioni e le scadenze / note fissate si scrivono con l insieme dei
--       settori DOVE SCRIVE (prima quello dove legge: un accesso in sola lettura scriveva).
--   M1) buono pre-assegnato «in attesa» coperto da righe Maison: tolto il nome dalle righe, la
--       giacenza scendeva due volte. Prima di togliere i nomi le righe coperte lo ricordano
--       (costi_maison.preassegno_id, colonna nuova).
--   M3) contatore dei buoni del mese: righe spostate su un altro cliente (unione di schede,
--       riallinea, condivisi) ora spostano anche il conteggio.
--   M4) contatore e categoria per nome E settore (lo stesso nome in due settori); la riga senza
--       nome ricorda la scheda (costi_maison.scheda_id, colonna nuova): eliminata, i suoi buoni
--       escono anche dal contatore del cliente. Contatori portati almeno ai buoni delle righe
--       con il nome (una volta).
--   M5) categoria copiata quando si toglie il nome: stessa regola del programma (spazi, cognome).
--   m1) limite del server per la cancellazione automatica: un giorno di troppo.
-- Persone che hanno cambiato settore: le loro righe di prima nel settore dove lavoravano restano
-- scrivibili da quel settore. Idempotente. Dopo 20260935_a_maison_buoni_senza_nomi.sql.

BEGIN;

-- ===================== S1 / S3: CONTROLLO DEL SETTORE NELLE SCRITTURE =====================
CREATE OR REPLACE FUNCTION public._ambito_registrazioni_scrittura(p_token text)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_set TEXT[] := _settori_operatore(p_token, true);
  v_nomi TEXT[];
BEGIN
  IF v_set IS NULL THEN RETURN ''; END IF;
  -- come _ambito_registrazioni, con i settori dove l operatore SCRIVE
  SELECT COALESCE(array_agg(DISTINCT lower(c.nome)), ARRAY[]::text[]) INTO v_nomi
    FROM collaboratori c
   WHERE lower(COALESCE(c.reparto_dip, 'slots')) = ANY(v_set)
      OR lower(c.reparto_dip) = 'entrambi'
      OR EXISTS (SELECT 1 FROM unnest(string_to_array(lower(COALESCE(c.reparti_extra, '')), ',')) x
                  WHERE btrim(x) = ANY(v_set));
  RETURN ' AND (lower(COALESCE(reparto_dip, ''slots'')) = ANY(' || quote_literal(v_set::text) || '::text[])'
      || ' OR lower(nome) = ANY(' || quote_literal(v_nomi::text) || '::text[]))';
END;
$function$;

CREATE OR REPLACE FUNCTION public._controlla_settore_dati(p_token text, p_table text, p_data jsonb, p_nuova boolean)
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_set TEXT[];
  v_rep TEXT;
  v_col TEXT;
  v_amb TEXT;
  v_ok BOOLEAN;
BEGIN
  IF p_data IS NULL OR jsonb_typeof(p_data) <> 'object' THEN RETURN; END IF;
  IF p_table NOT IN ('piano_turni', 'piano_fabbisogni', 'piano_mappature', 'piano_regole_gruppo', 'piano_briefing',
                     'piano_formulari', 'promemoria', 'piano_timbrature', 'piano_ore_mese', 'piano_recupero_ore',
                     'piano_saldo_iniziale', 'piano_cgf_riporto', 'collab_congedi_np', 'piano_vacanze',
                     'scadenze', 'note_fissate') THEN
    RETURN;
  END IF;
  v_set := _settori_operatore(p_token, true);
  IF v_set IS NULL THEN RETURN; END IF;
  -- 20260936_a (S3): scadenze e note fissate solo su registrazioni del suo ambito
  IF p_table IN ('scadenze', 'note_fissate') THEN
    IF NOT (p_data ? 'registrazione_id') THEN RETURN; END IF;
    IF COALESCE(p_data ->> 'registrazione_id', '') !~ '^[0-9]+$' THEN
      RAISE EXCEPTION 'Registrazione non valida';
    END IF;
    v_amb := _ambito_registrazioni_scrittura(p_token);
    EXECUTE 'SELECT EXISTS (SELECT 1 FROM registrazioni WHERE id = ' || (p_data ->> 'registrazione_id')::bigint
            || v_amb || ')' INTO v_ok;
    IF NOT COALESCE(v_ok, false) THEN
      RAISE EXCEPTION 'Permesso mancante: % su una registrazione di un altro settore', p_table;
    END IF;
    RETURN;
  END IF;
  v_rep := lower(btrim(COALESCE(p_data ->> 'reparto_dip', '')));
  v_col := lower(btrim(COALESCE(p_data ->> 'collaboratore', '')));
  -- tabelle per settore (20260936_a S3: anche i promemoria)
  IF p_table IN ('piano_turni', 'piano_fabbisogni', 'piano_mappature', 'piano_regole_gruppo', 'piano_briefing',
                 'piano_formulari', 'promemoria') THEN
    IF NOT p_nuova AND NOT (p_data ? 'reparto_dip') THEN RETURN; END IF;
    IF NOT (COALESCE(NULLIF(v_rep, ''), 'slots') = ANY(v_set)) THEN
      RAISE EXCEPTION 'Permesso mancante: % di un altro settore (%)', p_table, COALESCE(NULLIF(v_rep, ''), 'slots');
    END IF;
    RETURN;
  END IF;
  -- PERSONE (20260936_a S1): se la riga nomina una persona, deve essere una delle sue (dove
  -- scrive), qualunque settore porti (i congedi si salvano col settore della persona, che puo
  -- lavorare anche qui); senza persona conta il settore. Prima bastava il proprio settore: una
  -- persona di un altro settore con il proprio settore passava.
  -- Chi ha cambiato settore: le righe di prima (ore, saldi, timbrature di un mese passato) con il
  -- settore dove lavorava restano scrivibili da quel settore, se la persona ha il piano li.
  IF v_col <> '' THEN
    IF v_col = ANY(COALESCE(_nomi_ambito(p_token, true), ARRAY[]::text[])) THEN
      RETURN;
    END IF;
    IF v_rep <> '' AND v_rep = ANY(v_set)
       AND EXISTS (SELECT 1 FROM piano pp WHERE lower(pp.collaboratore) = v_col
                     AND lower(COALESCE(pp.reparto_dip, 'slots')) = v_rep) THEN
      RETURN;
    END IF;
    RAISE EXCEPTION 'Permesso mancante: % di una persona di un altro settore', p_table;
  END IF;
  IF p_table <> 'piano_vacanze' AND v_rep <> '' AND NOT (v_rep = ANY(v_set)) THEN
    RAISE EXCEPTION 'Permesso mancante: % di un altro settore (%)', p_table, v_rep;
  END IF;
  -- riga senza persona e senza settore: nessun legame con un settore, come prima
  RETURN;
END;
$function$;

-- m5: scadenze e note fissate si modificano / cancellano con i settori dove si scrive
CREATE OR REPLACE FUNCTION public._ambito_tabella(p_token text, p_table text, p_scrittura boolean)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_set TEXT[];
  v_nomi TEXT[];
  v_amb TEXT;
BEGIN
  IF p_table IN ('piano_turni', 'piano_fabbisogni', 'piano_mappature', 'piano_regole_gruppo') THEN
    IF p_scrittura THEN RETURN _ambito_settore(p_token, true); END IF;
    v_set := _settori_collegati(p_token);
    IF v_set IS NULL THEN RETURN ''; END IF;
    RETURN ' AND lower(COALESCE(reparto_dip, ''slots'')) = ANY(' || quote_literal(v_set::text) || '::text[])';
  ELSIF p_table IN ('piano_briefing', 'piano_formulari', 'promemoria') THEN
    RETURN _ambito_settore(p_token, p_scrittura);
  ELSIF p_table IN ('piano_timbrature', 'piano_ore_mese', 'piano_recupero_ore', 'piano_saldo_iniziale',
                    'piano_cgf_riporto', 'collab_congedi_np') THEN
    v_set := _settori_operatore(p_token, p_scrittura);
    IF v_set IS NULL THEN RETURN ''; END IF;
    v_nomi := _nomi_ambito(p_token, p_scrittura);
    RETURN ' AND (lower(COALESCE(reparto_dip, ''slots'')) = ANY(' || quote_literal(v_set::text) || '::text[])'
      || ' OR lower(collaboratore) = ANY(' || quote_literal(v_nomi::text) || '::text[]))';
  ELSIF p_table = 'piano_vacanze' THEN
    v_nomi := _nomi_ambito(p_token, p_scrittura);
    IF v_nomi IS NULL THEN RETURN ''; END IF;
    RETURN ' AND lower(collaboratore) = ANY(' || quote_literal(v_nomi::text) || '::text[])';
  ELSIF p_table IN ('scadenze', 'note_fissate') THEN
    v_amb := CASE WHEN p_scrittura THEN _ambito_registrazioni_scrittura(p_token) ELSE _ambito_registrazioni(p_token) END;
    IF v_amb = '' THEN RETURN ''; END IF;
    RETURN ' AND registrazione_id IN (SELECT id FROM registrazioni WHERE TRUE' || v_amb || ')';
  END IF;
  RETURN '';
END;
$function$;

-- ===================== S2: IMPOSTAZIONI COMUNI A PIU SETTORI =====================
CREATE OR REPLACE FUNCTION public._impostazione_ambito(p_token text, p_chiave text, p_valore text)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_set TEXT[] := _settori_operatore(p_token, false);
  v_op TEXT;
  v_rep TEXT;
  v JSONB;
  v_nomi TEXT[];
  v_ops TEXT[];
BEGIN
  IF v_set IS NULL THEN RETURN p_valore; END IF;
  IF p_chiave LIKE 'testo\_operatore\_%' THEN
    SELECT operatore INTO v_op FROM operator_sessions WHERE token = p_token LIMIT 1;
    RETURN CASE WHEN p_chiave = 'testo_operatore_' || v_op THEN p_valore END;
  END IF;
  v_rep := CASE
    WHEN p_chiave LIKE 'recupero\_colori\_%' THEN substring(p_chiave FROM '^recupero_colori_(.+)_[0-9]{4}-[0-9]{2}$')
    WHEN p_chiave LIKE 'brief\_colonne\_%' THEN substr(p_chiave, 15)
    WHEN p_chiave LIKE 'piano\_import\_colonne\_%' THEN substr(p_chiave, 22)
  END;
  IF v_rep IS NOT NULL THEN
    RETURN CASE WHEN lower(v_rep) = ANY(v_set) THEN p_valore END;
  END IF;
  IF p_chiave NOT IN ('piano_ordine_collab', 'giubileo_notificati', 'operatori_lista', 'operatori_reparto',
                      'profili_operatori', 'visibilita', 'operatori_accessi_extra', 'brief_evidenziazioni',
                      'piano_vacanze_ok') THEN
    RETURN p_valore;
  END IF;
  BEGIN
    v := p_valore::jsonb;
  EXCEPTION WHEN others THEN
    RETURN NULL;
  END;
  -- OPERATORI: solo i colleghi dei suoi settori e quelli di tutti i settori (e se stesso)
  IF p_chiave IN ('operatori_lista', 'operatori_reparto', 'profili_operatori', 'visibilita',
                  'operatori_accessi_extra') THEN
    SELECT operatore INTO v_op FROM operator_sessions WHERE token = p_token LIMIT 1;
    BEGIN
      SELECT COALESCE(array_agg(e.key), ARRAY[]::text[]) INTO v_ops
        FROM impostazioni i, jsonb_each_text(i.valore::jsonb) e
       WHERE i.chiave = 'operatori_reparto'
         AND (lower(btrim(e.value)) = ANY(v_set) OR lower(btrim(e.value)) IN ('', 'entrambi'));
    EXCEPTION WHEN others THEN
      v_ops := ARRAY[]::text[];
    END;
    v_ops := COALESCE(v_ops, ARRAY[]::text[]) || v_op;
    IF p_chiave = 'operatori_lista' THEN
      IF jsonb_typeof(v) <> 'array' THEN RETURN p_valore; END IF;
      RETURN COALESCE((SELECT jsonb_agg(x) FROM jsonb_array_elements(v) x WHERE (x #>> '{}') = ANY(v_ops)), '[]'::jsonb)::text;
    END IF;
    IF jsonb_typeof(v) <> 'object' THEN RETURN p_valore; END IF;
    IF p_chiave = 'operatori_accessi_extra' THEN
      -- 20260936_a: solo i propri accessi extra (gli altri dicono in quale settore lavora chi)
      RETURN COALESCE((SELECT jsonb_object_agg(e.key, e.value) FROM jsonb_each(v) e WHERE e.key = v_op), '{}'::jsonb)::text;
    END IF;
    IF p_chiave IN ('operatori_reparto', 'profili_operatori') THEN
      RETURN COALESCE((SELECT jsonb_object_agg(e.key, e.value) FROM jsonb_each(v) e WHERE e.key = ANY(v_ops)), '{}'::jsonb)::text;
    END IF;
    -- visibilita: in ogni voce «operatori selezionati» restano solo quei colleghi
    RETURN COALESCE((SELECT jsonb_object_agg(e.key,
              CASE WHEN jsonb_typeof(e.value) = 'object' AND jsonb_typeof(e.value -> 'operatori') = 'array'
                   THEN jsonb_set(e.value, '{operatori}', COALESCE((SELECT jsonb_agg(o) FROM jsonb_array_elements(e.value -> 'operatori') o
                                                                     WHERE (o #>> '{}') = ANY(v_ops)), '[]'::jsonb))
                   ELSE e.value END)
              FROM jsonb_each(v) e), '{}'::jsonb)::text;
  END IF;
  -- 20260936_a: regole del briefing, un elenco per settore: solo i suoi settori
  IF p_chiave = 'brief_evidenziazioni' THEN
    IF jsonb_typeof(v) <> 'object' THEN RETURN '{}'; END IF;
    RETURN COALESCE((SELECT jsonb_object_agg(e.key, e.value) FROM jsonb_each(v) e WHERE lower(e.key) = ANY(v_set)),
                    '{}'::jsonb)::text;
  END IF;
  -- 20260936_a: vacanze confermate, chiavi «Nome Cognome|data»: solo le sue persone
  IF p_chiave = 'piano_vacanze_ok' THEN
    IF jsonb_typeof(v) <> 'object' THEN RETURN '{}'; END IF;
    v_nomi := _nomi_ambito(p_token, false);
    RETURN COALESCE((SELECT jsonb_object_agg(e.key, e.value) FROM jsonb_each(v) e
                      WHERE lower(split_part(e.key, '|', 1)) = ANY(v_nomi)), '{}'::jsonb)::text;
  END IF;
  IF p_chiave = 'piano_ordine_collab' THEN
    IF jsonb_typeof(v) = 'object' THEN
      RETURN COALESCE((SELECT jsonb_object_agg(e.key, e.value) FROM jsonb_each(v) e WHERE lower(e.key) = ANY(v_set)),
                      '{}'::jsonb)::text;
    END IF;
    RETURN CASE WHEN 'slots' = ANY(v_set) THEN p_valore ELSE '[]' END;
  END IF;
  -- giubileo_notificati: ["Nome Cognome|anni", ...]
  IF jsonb_typeof(v) <> 'array' THEN RETURN '[]'; END IF;
  v_nomi := _nomi_ambito(p_token, false);
  RETURN COALESCE((SELECT jsonb_agg(x) FROM jsonb_array_elements(v) x
                    WHERE lower(split_part(x #>> '{}', '|', 1)) = ANY(v_nomi)), '[]'::jsonb)::text;
END;
$function$;

-- l operatore manda la sua parte (quella che legge): si tiene la parte degli altri e si cambia
-- solo quella dei settori / delle persone DOVE SCRIVE (m5: prima l insieme di lettura)
CREATE OR REPLACE FUNCTION public._impostazione_unisci(p_token text, p_chiave text, p_valore text)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_set TEXT[] := _settori_operatore(p_token, true);
  v_vecchio JSONB;
  v_nuovo JSONB;
  v_nomi TEXT[];
BEGIN
  IF v_set IS NULL THEN RETURN p_valore; END IF;
  BEGIN
    v_nuovo := COALESCE(NULLIF(p_valore, ''), 'null')::jsonb;
    SELECT valore::jsonb INTO v_vecchio FROM impostazioni WHERE chiave = p_chiave;
  EXCEPTION WHEN others THEN
    RAISE EXCEPTION 'Impostazione %: valore non valido', p_chiave;
  END;
  -- oggetti con una voce per settore
  IF p_chiave IN ('piano_ordine_collab', 'brief_evidenziazioni') THEN
    IF jsonb_typeof(v_nuovo) <> 'object' THEN
      RAISE EXCEPTION 'Impostazione %: valore non valido', p_chiave;
    END IF;
    IF jsonb_typeof(v_vecchio) <> 'object' THEN v_vecchio := '{}'::jsonb; END IF;
    RETURN (COALESCE((SELECT jsonb_object_agg(e.key, e.value) FROM jsonb_each(v_vecchio) e
                       WHERE NOT (lower(e.key) = ANY(v_set))), '{}'::jsonb)
         || COALESCE((SELECT jsonb_object_agg(e.key, e.value) FROM jsonb_each(v_nuovo) e
                       WHERE lower(e.key) = ANY(v_set)), '{}'::jsonb))::text;
  END IF;
  v_nomi := _nomi_ambito(p_token, true);
  -- vacanze confermate: oggetto con chiavi «Nome Cognome|data»
  IF p_chiave = 'piano_vacanze_ok' THEN
    IF jsonb_typeof(v_nuovo) <> 'object' THEN
      RAISE EXCEPTION 'Vacanze confermate: valore non valido';
    END IF;
    IF jsonb_typeof(v_vecchio) <> 'object' THEN v_vecchio := '{}'::jsonb; END IF;
    RETURN (COALESCE((SELECT jsonb_object_agg(e.key, e.value) FROM jsonb_each(v_vecchio) e
                       WHERE NOT (lower(split_part(e.key, '|', 1)) = ANY(v_nomi))), '{}'::jsonb)
         || COALESCE((SELECT jsonb_object_agg(e.key, e.value) FROM jsonb_each(v_nuovo) e
                       WHERE lower(split_part(e.key, '|', 1)) = ANY(v_nomi)), '{}'::jsonb))::text;
  END IF;
  -- giubileo_notificati: le voci delle sue persone dal valore nuovo, le altre restano
  IF jsonb_typeof(v_nuovo) <> 'array' THEN
    RAISE EXCEPTION 'Giubilei avvisati: valore non valido';
  END IF;
  IF jsonb_typeof(v_vecchio) <> 'array' THEN v_vecchio := '[]'::jsonb; END IF;
  RETURN (COALESCE((SELECT jsonb_agg(x) FROM jsonb_array_elements(v_vecchio) x
                     WHERE NOT (lower(split_part(x #>> '{}', '|', 1)) = ANY(v_nomi))), '[]'::jsonb)
       || COALESCE((SELECT jsonb_agg(x) FROM jsonb_array_elements(v_nuovo) x
                     WHERE lower(split_part(x #>> '{}', '|', 1)) = ANY(v_nomi)), '[]'::jsonb))::text;
END;
$function$;

CREATE OR REPLACE FUNCTION public.upsert_impostazione(p_token text, p_chiave text, p_valore text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_op TEXT;
  v_admin BOOLEAN;
  v_piano BOOLEAN;
  v_set TEXT[];
  v_sett TEXT;
  v_vecchio JSONB;
  v_nuovo JSONB;
  v_nomi TEXT[];
  k TEXT;
BEGIN
  v_op := _validate_op_session(p_token);
  IF v_op IS NULL THEN
    RAISE EXCEPTION 'Sessione non valida';
  END IF;
  SELECT is_admin INTO v_admin FROM operator_sessions WHERE token = p_token;
  -- 20260911: password e codice di recupero solo con le loro funzioni
  IF p_chiave IN ('password_hash', 'password_hash_v2', 'recovery_code') THEN
    RAISE EXCEPTION 'Password: si cambia solo con la funzione apposita';
  END IF;
  -- 20260914: colonne del briefing, un elenco JSON per settore (vuoto = predefinite)
  IF p_chiave LIKE 'brief\_colonne\_%' THEN
    v_sett := substr(p_chiave, 15);
    IF v_sett !~ '^[a-z0-9_-]{1,40}$' OR NOT _settore_esiste(v_sett) THEN
      RAISE EXCEPTION 'Settore non valido: %', v_sett;
    END IF;
    IF COALESCE(p_valore, '') <> '' THEN
      BEGIN
        IF jsonb_typeof(p_valore::jsonb) <> 'array' OR jsonb_array_length(p_valore::jsonb) > 30
           OR length(p_valore) > 8000 THEN
          RAISE EXCEPTION 'x';
        END IF;
      EXCEPTION WHEN others THEN
        RAISE EXCEPTION 'Colonne del briefing: valore non valido';
      END;
    END IF;
  END IF;
  -- 20260915: colonne dell import del piano, un oggetto JSON per settore (vuoto = nessuna)
  IF p_chiave LIKE 'piano\_import\_colonne\_%' THEN
    v_sett := substr(p_chiave, 22);
    IF v_sett !~ '^[a-z0-9_-]{1,40}$' OR NOT _settore_esiste(v_sett) THEN
      RAISE EXCEPTION 'Settore non valido: %', v_sett;
    END IF;
    IF COALESCE(p_valore, '') <> '' THEN
      BEGIN
        IF jsonb_typeof(p_valore::jsonb) <> 'object' OR length(p_valore) > 2000 THEN
          RAISE EXCEPTION 'x';
        END IF;
      EXCEPTION WHEN others THEN
        RAISE EXCEPTION 'Colonne dell import: valore non valido';
      END;
    END IF;
  END IF;
  IF NOT COALESCE(v_admin, false) THEN
    v_piano := _sessione_permesso(p_token, 'gestione_piano') OR _sessione_permesso(p_token, 'gestione_formazioni')
      OR _sessione_permesso(p_token, 'gestione_corsi') OR _sessione_permesso(p_token, 'gestione_briefing')
      OR _permesso_piano_auto(p_token, 'piano_auto_vacanze')
      OR _permesso_piano_auto(p_token, 'piano_auto_genera') OR _permesso_piano_auto(p_token, 'piano_auto_import');
    IF p_chiave IN ('backup_ultimo', 'giubileo_notificati') THEN
      NULL; -- registri automatici del programma
    -- 20260932_b (decisione del titolare 01/11/2026): categorie dell inventario del proprio
    -- settore per chi ha la pagina Inventario; cambiano solo le voci dei suoi settori
    -- (Buoni e Sigarette, la parte _base, restano dell amministratore)
    ELSIF p_chiave = 'inventario_categorie_extra' THEN
      IF NOT _pagina_visibile(p_token, 'inventario') THEN
        RAISE EXCEPTION 'Permesso mancante: inventario';
      END IF;
      v_set := _settori_operatore(p_token, true);
      IF v_set IS NOT NULL THEN
        BEGIN
          SELECT valore::jsonb INTO v_vecchio FROM impostazioni WHERE chiave = p_chiave;
          v_nuovo := COALESCE(NULLIF(p_valore, ''), '{}')::jsonb;
        EXCEPTION WHEN others THEN
          RAISE EXCEPTION 'Categorie dell inventario: valore non valido';
        END;
        v_vecchio := COALESCE(v_vecchio, '{}'::jsonb);
        IF jsonb_typeof(v_vecchio) <> 'object' OR jsonb_typeof(v_nuovo) <> 'object' THEN
          RAISE EXCEPTION 'Categorie dell inventario nel formato di prima: le cambia l amministratore';
        END IF;
        IF (v_vecchio -> '_base') IS DISTINCT FROM (v_nuovo -> '_base') THEN
          RAISE EXCEPTION 'Buoni e Sigarette dell inventario: solo amministratore';
        END IF;
        FOR k IN SELECT x FROM jsonb_object_keys(v_vecchio) x UNION SELECT y FROM jsonb_object_keys(v_nuovo) y LOOP
          IF k <> '_base' AND (v_vecchio -> k) IS DISTINCT FROM (v_nuovo -> k) AND NOT (lower(k) = ANY(v_set)) THEN
            RAISE EXCEPTION 'Permesso mancante: categorie dell inventario del settore % (non e uno dei tuoi settori)', k;
          END IF;
        END LOOP;
      END IF;
    ELSIF p_chiave = 'punti_config' THEN
      IF NOT _sessione_permesso(p_token, 'gestione_punti') THEN
        RAISE EXCEPTION 'Permesso mancante: punti e premi';
      END IF;
    ELSIF p_chiave = 'piano_corsi_orari' THEN
      IF NOT (_sessione_permesso(p_token, 'gestione_piano') OR _sessione_permesso(p_token, 'gestione_corsi')) THEN
        RAISE EXCEPTION 'Permesso mancante: corsi';
      END IF;
    ELSIF p_chiave LIKE 'recupero\_colori\_%' THEN
      -- 20260936_a (S2): i colori del Recupero ore sono di un settore: solo nei propri
      IF NOT v_piano THEN
        RAISE EXCEPTION 'Permesso mancante: piano';
      END IF;
      v_sett := lower(substring(p_chiave FROM '^recupero_colori_(.+)_[0-9]{4}-[0-9]{2}$'));
      v_set := _settori_operatore(p_token, true);
      IF v_sett IS NULL OR (v_set IS NOT NULL AND NOT (v_sett = ANY(v_set))) THEN
        RAISE EXCEPTION 'Permesso mancante: Recupero ore del settore % (non e uno dei tuoi settori)', COALESCE(v_sett, '?');
      END IF;
    ELSIF p_chiave IN ('brief_evidenziazioni', 'piano_giorno_marker', 'piano_ordine_collab', 'piano_vacanze_ok',
                       'piano_formazione_modelli') THEN
      IF NOT v_piano THEN
        RAISE EXCEPTION 'Permesso mancante: piano';
      END IF;
    ELSIF p_chiave LIKE 'brief\_colonne\_%' THEN
      -- chi compila il briefing (come la tabella piano_briefing), solo nei propri settori
      IF NOT (_sessione_permesso(p_token, 'gestione_briefing') OR _sessione_permesso(p_token, 'gestione_piano')) THEN
        RAISE EXCEPTION 'Permesso mancante: briefing';
      END IF;
      v_set := _settori_operatore(p_token, true);
      IF v_set IS NOT NULL AND NOT (v_sett = ANY(v_set)) THEN
        RAISE EXCEPTION 'Permesso mancante: briefing del settore % (non e uno dei tuoi settori)', v_sett;
      END IF;
    ELSIF p_chiave LIKE 'piano\_import\_colonne\_%' THEN
      -- chi importa il piano da file (come nel programma: piano e "Importare da file"),
      -- solo nei propri settori
      IF NOT (_sessione_permesso(p_token, 'gestione_piano') AND _permesso_piano_auto(p_token, 'piano_auto_import')) THEN
        RAISE EXCEPTION 'Permesso mancante: importare il piano da file';
      END IF;
      v_set := _settori_operatore(p_token, true);
      IF v_set IS NOT NULL AND NOT (v_sett = ANY(v_set)) THEN
        RAISE EXCEPTION 'Permesso mancante: import del settore % (non e uno dei tuoi settori)', v_sett;
      END IF;
    ELSE
      -- tutte le altre, compresa piano_regole_fonte (riferimenti normativi delle regole)
      RAISE EXCEPTION 'Impostazione riservata all amministratore: %', p_chiave;
    END IF;
  END IF;
  -- 20260932_b / 20260936_a: chi ha un settore legge solo la sua parte di queste impostazioni
  -- (_impostazione_ambito): quello che manda si unisce alla parte degli altri, che resta
  IF NOT COALESCE(v_admin, false) AND _settori_operatore(p_token, false) IS NOT NULL
     AND p_chiave IN ('piano_ordine_collab', 'giubileo_notificati', 'brief_evidenziazioni', 'piano_vacanze_ok') THEN
    p_valore := _impostazione_unisci(p_token, p_chiave, p_valore);
  END IF;
  INSERT INTO impostazioni (chiave, valore)
  VALUES (p_chiave, p_valore)
  ON CONFLICT (chiave) DO UPDATE SET valore = EXCLUDED.valore;
  RETURN json_build_object('success', true);
END;
$function$;

-- ===================== MAISON =====================
-- chiave del nome come nel programma (_maisonNomeChiave): spazi uniti, minuscole
CREATE OR REPLACE FUNCTION public._maison_nome_chiave(p_nome text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  SELECT lower(btrim(regexp_replace(COALESCE(p_nome, ''), '\s+', ' ', 'g')));
$function$;

-- scheda del cliente per nome e settore (M4); p_cognome: anche solo il cognome se e uno solo
-- (come maisonClienteDi nel programma, per la categoria)
CREATE OR REPLACE FUNCTION public._maison_cliente_id(p_nome text, p_reparto text, p_cognome boolean)
 RETURNS bigint
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  k text := _maison_nome_chiave(p_nome);
  r text := lower(COALESCE(NULLIF(btrim(p_reparto), ''), 'slots'));
  v_id bigint;
  v_n integer;
BEGIN
  IF k = '' THEN RETURN NULL; END IF;
  SELECT b.id INTO v_id FROM maison_budget b
   WHERE _maison_nome_chiave(b.nome) = k AND lower(COALESCE(b.reparto_dip, 'slots')) = r
     AND NOT COALESCE(b.eliminato, false)
   ORDER BY b.id LIMIT 1;
  IF v_id IS NOT NULL OR NOT p_cognome OR position(' ' IN k) > 0 OR length(k) < 3 THEN
    RETURN v_id;
  END IF;
  SELECT count(*), min(b.id) INTO v_n, v_id FROM maison_budget b
   WHERE split_part(_maison_nome_chiave(b.nome), ' ', 1) = k AND lower(COALESCE(b.reparto_dip, 'slots')) = r
     AND NOT COALESCE(b.eliminato, false);
  RETURN CASE WHEN v_n = 1 THEN v_id END;
END;
$function$;

-- contatore dei buoni del mese della scheda p_id
CREATE OR REPLACE FUNCTION public._maison_buoni_mese_scheda(p_id bigint, p_data date, p_tipo text, p_delta integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_mese text := to_char(p_data, 'YYYY-MM');
  v_mesi jsonb;
  v_mm jsonb;
  v_q integer;
BEGIN
  IF p_id IS NULL OR COALESCE(p_tipo, '') = '' OR COALESCE(p_delta, 0) = 0 OR p_data IS NULL THEN
    RETURN;
  END IF;
  IF v_mese < _maison_mese_minimo() THEN
    RETURN;
  END IF;
  SELECT b.buoni_mese INTO v_mesi FROM maison_budget b WHERE b.id = p_id FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  v_mesi := _maison_buoni_mese_pota(v_mesi);
  v_mm := COALESCE(v_mesi -> v_mese, '{}'::jsonb);
  v_q := GREATEST(0, COALESCE((v_mm ->> p_tipo)::int, 0) + p_delta);
  v_mm := CASE WHEN v_q = 0 THEN v_mm - p_tipo ELSE v_mm || jsonb_build_object(p_tipo, v_q) END;
  v_mesi := CASE WHEN v_mm = '{}'::jsonb THEN v_mesi - v_mese ELSE v_mesi || jsonb_build_object(v_mese, v_mm) END;
  UPDATE maison_budget SET buoni_mese = v_mesi WHERE id = p_id;
END;
$function$;

-- (la vecchia, senza settore, resta per compatibilita: cerca nelle Slots)
CREATE OR REPLACE FUNCTION public._maison_buoni_mese_aggiungi(p_nome text, p_data date, p_tipo text, p_delta integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM _maison_buoni_mese_scheda(_maison_cliente_id(p_nome, 'slots', false), p_data, p_tipo, p_delta);
END;
$function$;

-- due colonne nuove di costi_maison, scritte solo dal server quando toglie il nome:
--   scheda_id: la scheda del cliente a cui sono contati i buoni della riga (per scalarli se la
--     riga senza nome si elimina: Elimina giorno / mese);
--   preassegno_id: il buono pre-assegnato «In attesa» che copriva la riga (M1, vedi sotto)
ALTER TABLE public.costi_maison ADD COLUMN IF NOT EXISTS scheda_id bigint;
ALTER TABLE public.costi_maison ADD COLUMN IF NOT EXISTS preassegno_id bigint;

CREATE OR REPLACE FUNCTION public._maison_conta_buoni()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_vecchia bigint;
  v_nuova bigint;
  v_q integer;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    -- il nome tolto per privacy: il contatore resta com e
    IF COALESCE(OLD.nome, '') <> '' AND COALESCE(NEW.nome, '') = '' THEN
      RETURN NULL;
    END IF;
    -- CAMBIA SOLO IL NOME (20260936_a M3). Il contatore e della scheda del cliente:
    --  - rinomina del cliente: le righe passano prima al nome nuovo (che non ha ancora una
    --    scheda), poi si rinomina la scheda: il conteggio la segue, non si tocca;
    --  - righe spostate su un ALTRO cliente che ha gia la scheda (unione di due schede,
    --    riallinea, un nome tolto da una riga condivisa): il conteggio passa alla scheda nuova.
    IF COALESCE(OLD.nome, '') <> '' AND COALESCE(NEW.nome, '') <> ''
       AND OLD.tipo_buono IS NOT DISTINCT FROM NEW.tipo_buono AND OLD.note IS NOT DISTINCT FROM NEW.note
       AND OLD.data_giornata IS NOT DISTINCT FROM NEW.data_giornata
       AND OLD.reparto_dip IS NOT DISTINCT FROM NEW.reparto_dip THEN
      IF COALESCE(NEW.tipo_buono, '') = '' THEN
        RETURN NULL;
      END IF;
      v_vecchia := _maison_cliente_id(OLD.nome, OLD.reparto_dip, false);
      v_nuova := _maison_cliente_id(NEW.nome, NEW.reparto_dip, false);
      IF v_nuova IS NULL OR v_nuova IS NOT DISTINCT FROM v_vecchia THEN
        RETURN NULL;
      END IF;
      v_q := _maison_qta_buono(NEW.note, NEW.tipo_buono);
      PERFORM _maison_buoni_mese_scheda(v_vecchia, OLD.data_giornata, OLD.tipo_buono, -v_q);
      PERFORM _maison_buoni_mese_scheda(v_nuova, NEW.data_giornata, NEW.tipo_buono, v_q);
      RETURN NULL;
    END IF;
  END IF;
  -- la scheda della riga: dal nome finche c e, poi quella ricordata quando il nome e stato tolto
  -- (riga senza nome eliminata: i suoi buoni escono anche dal contatore del cliente)
  IF TG_OP IN ('UPDATE', 'DELETE') AND COALESCE(OLD.tipo_buono, '') <> '' THEN
    PERFORM _maison_buoni_mese_scheda(
      CASE WHEN COALESCE(OLD.nome, '') <> '' THEN _maison_cliente_id(OLD.nome, OLD.reparto_dip, false) ELSE OLD.scheda_id END,
      OLD.data_giornata, OLD.tipo_buono, -_maison_qta_buono(OLD.note, OLD.tipo_buono));
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') AND COALESCE(NEW.tipo_buono, '') <> '' THEN
    PERFORM _maison_buoni_mese_scheda(
      CASE WHEN COALESCE(NEW.nome, '') <> '' THEN _maison_cliente_id(NEW.nome, NEW.reparto_dip, false) ELSE NEW.scheda_id END,
      NEW.data_giornata, NEW.tipo_buono, _maison_qta_buono(NEW.note, NEW.tipo_buono));
  END IF;
  RETURN NULL;
END;
$function$;

-- categoria copiata quando si toglie il nome: la scheda del settore della riga, con la regola
-- del programma (spazi, solo cognome se e uno solo) (M4, M5); si ricorda anche la scheda a cui
-- sono contati i buoni
CREATE OR REPLACE FUNCTION public._maison_togli_nome_riga()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_q integer;
BEGIN
  IF COALESCE(OLD.nome, '') <> '' AND COALESCE(NEW.nome, '') = '' THEN
    IF COALESCE(NEW.categoria_cliente, '') = '' THEN
      NEW.categoria_cliente := COALESCE((SELECT lower(b.categoria) FROM maison_budget b
                                          WHERE b.id = _maison_cliente_id(OLD.nome, OLD.reparto_dip, true)), '');
    END IF;
    NEW.scheda_id := COALESCE(NEW.scheda_id, _maison_cliente_id(OLD.nome, OLD.reparto_dip, false));
    v_q := _maison_qta_buono(OLD.note, NEW.tipo_buono);
    NEW.note := CASE WHEN v_q > 1 THEN v_q || NEW.tipo_buono ELSE '' END;
    NEW.gruppo := '';
    NEW.anonimizzato_at := COALESCE(NEW.anonimizzato_at, now());
  END IF;
  RETURN NEW;
END;
$function$;

-- M1: prima di togliere i nomi, le righe che il programma conta «Coperto dal pre-assegnato» (un
-- buono pre-assegnato «In attesa» dello stesso tipo e cliente, nello stesso settore: la stessa
-- regola di _invMovimentiBuoni) ricordano quel pre-assegnato (preassegno_id): senza il nome il
-- programma non potrebbe piu riconoscerle e la giacenza scenderebbe due volte. Il pre-assegnato
-- non cambia; la riga resta coperta finche lui resta in attesa, come le righe con il nome.
CREATE OR REPLACE FUNCTION public._maison_abbina_preassegnati(p_dal date, p_al date, p_prima_del date, p_reparto text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_n integer;
BEGIN
  UPDATE costi_maison c
     SET preassegno_id = (SELECT i.id FROM inventario i
                           WHERE i.categoria = 'buono' AND i.movimento = 'preassegno'
                             AND NOT COALESCE(i.pareggiato, false) AND i.tipo = c.tipo_buono
                             AND lower(COALESCE(i.cliente, '')) = lower(c.nome)
                             AND lower(COALESCE(i.reparto_dip, 'slots')) = lower(COALESCE(c.reparto_dip, 'slots'))
                           ORDER BY i.data_movimento, i.id LIMIT 1)
   WHERE COALESCE(c.nome, '') <> '' AND COALESCE(c.tipo_buono, '') <> '' AND c.preassegno_id IS NULL
     AND (p_prima_del IS NULL OR c.data_giornata < p_prima_del)
     AND (p_dal IS NULL OR c.data_giornata >= p_dal)
     AND (p_al IS NULL OR c.data_giornata <= p_al)
     AND (p_reparto IS NULL OR lower(COALESCE(c.reparto_dip, 'slots')) = lower(p_reparto))
     AND NOT EXISTS (SELECT 1 FROM inventario l WHERE l.pareggio_maison_id = c.id)
     AND EXISTS (SELECT 1 FROM inventario i
                  WHERE i.categoria = 'buono' AND i.movimento = 'preassegno'
                    AND NOT COALESCE(i.pareggiato, false) AND i.tipo = c.tipo_buono
                    AND lower(COALESCE(i.cliente, '')) = lower(c.nome)
                    AND lower(COALESCE(i.reparto_dip, 'slots')) = lower(COALESCE(c.reparto_dip, 'slots')));
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END;
$function$;

-- CONTATORI DI PARTENZA (una volta, M4): prima il contatore cercava la scheda solo per nome
-- esatto (minuscole): le righe con spazi doppi non erano contate. Si porta ogni contatore almeno
-- al numero dei buoni delle righe con il nome di quel mese (mai piu basso: le righe gia senza
-- nome sono contate solo li)
DO $$
DECLARE
  r record;
BEGIN
  IF EXISTS (SELECT 1 FROM migrazioni_applicate WHERE nome = '20260936_a_controllo_dicembre') THEN
    RETURN;
  END IF;
  FOR r IN
    SELECT x.scheda, x.mese, x.tipo, SUM(x.q)::int AS q
      FROM (SELECT _maison_cliente_id(c.nome, c.reparto_dip, false) AS scheda,
                   to_char(c.data_giornata, 'YYYY-MM') AS mese, c.tipo_buono AS tipo,
                   _maison_qta_buono(c.note, c.tipo_buono) AS q
              FROM costi_maison c
             WHERE COALESCE(c.nome, '') <> '' AND COALESCE(c.tipo_buono, '') <> ''
               AND to_char(c.data_giornata, 'YYYY-MM') >= _maison_mese_minimo()) x
     WHERE x.scheda IS NOT NULL
     GROUP BY 1, 2, 3
  LOOP
    UPDATE maison_budget b
       SET buoni_mese = COALESCE(b.buoni_mese, '{}'::jsonb)
                        || jsonb_build_object(r.mese, COALESCE(b.buoni_mese -> r.mese, '{}'::jsonb)
                                                      || jsonb_build_object(r.tipo, r.q))
     WHERE b.id = r.scheda AND COALESCE((b.buoni_mese -> r.mese ->> r.tipo)::int, 0) < r.q;
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.maison_togli_nomi(p_token text, p_prima_del date DEFAULT NULL::date, p_dal date DEFAULT NULL::date, p_al date DEFAULT NULL::date, p_reparto text DEFAULT NULL::text, p_tabella text DEFAULT 'costi_maison'::text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_op text;
  v_admin boolean;
  v_giorni integer;
  v_limite date;
  v_n integer := 0;
  v_s integer := 0;
BEGIN
  v_op := _validate_op_session(p_token);
  IF v_op IS NULL THEN
    RAISE EXCEPTION 'Sessione non valida';
  END IF;
  v_admin := COALESCE((SELECT is_admin FROM operator_sessions WHERE token = p_token), false);
  IF p_prima_del IS NOT NULL THEN
    v_giorni := COALESCE(NULLIF(btrim((SELECT valore FROM impostazioni WHERE chiave = 'maison_auto_delete_giorni')), '')::int, 0);
    IF v_giorni > 0 THEN
      -- il giorno piu recente che si puo anonimizzare: oggi meno i giorni da conservare
      -- (20260936_a m1: prima un giorno di piu, con 1 giorno anche la giornata in corso)
      v_limite := (now() AT TIME ZONE 'Europe/Zurich')::date - (v_giorni - 1);
      PERFORM _maison_abbina_preassegnati(NULL, NULL, LEAST(p_prima_del, v_limite), NULL);
      UPDATE costi_maison SET nome = ''
       WHERE data_giornata < LEAST(p_prima_del, v_limite) AND nome <> '';
      GET DIAGNOSTICS v_n = ROW_COUNT;
      UPDATE spese_extra SET beneficiario = '', descrizione = COALESCE(substring(descrizione FROM '\(\d+ px\)'), ''), anonimizzato_at = now()
       WHERE data_spesa < LEAST(p_prima_del, v_limite) AND beneficiario <> '';
      GET DIAGNOSTICS v_s = ROW_COUNT;
      v_n := v_n + v_s;
    END IF;
  ELSIF p_dal IS NOT NULL AND p_al IS NOT NULL THEN
    IF NOT v_admin THEN
      RAISE EXCEPTION 'Solo un amministratore può togliere i nomi di un giorno o di un mese';
    END IF;
    IF COALESCE(p_reparto, '') = '' THEN
      RAISE EXCEPTION 'Settore mancante';
    END IF;
    IF COALESCE(p_tabella, 'costi_maison') = 'spese_extra' THEN
      UPDATE spese_extra SET beneficiario = '', descrizione = COALESCE(substring(descrizione FROM '\(\d+ px\)'), ''), anonimizzato_at = now()
       WHERE data_spesa BETWEEN p_dal AND p_al AND beneficiario <> ''
         AND lower(COALESCE(reparto_dip, 'slots')) = lower(p_reparto);
      GET DIAGNOSTICS v_n = ROW_COUNT;
    ELSIF COALESCE(p_tabella, 'costi_maison') = 'costi_maison' THEN
      PERFORM _maison_abbina_preassegnati(p_dal, p_al, NULL, p_reparto);
      UPDATE costi_maison SET nome = ''
       WHERE data_giornata BETWEEN p_dal AND p_al AND nome <> ''
         AND lower(COALESCE(reparto_dip, 'slots')) = lower(p_reparto);
      GET DIAGNOSTICS v_n = ROW_COUNT;
    ELSE
      RAISE EXCEPTION 'Tabella non prevista';
    END IF;
  END IF;
  UPDATE maison_budget SET buoni_mese = _maison_buoni_mese_pota(buoni_mese)
   WHERE buoni_mese <> '{}'::jsonb AND buoni_mese IS DISTINCT FROM _maison_buoni_mese_pota(buoni_mese);
  RETURN v_n;
END;
$function$;

-- m2: «sostituisci» dell import Maison su un giorno a cui la cancellazione automatica ha gia
-- tolto i nomi: il programma lo blocca, ora anche il server (un altro PC con i dati vecchi
-- in memoria poteva reimportarlo: buoni del mese contati due volte e nomi tornati)
CREATE OR REPLACE FUNCTION public.secure_sostituisci(p_token text, p_table text, p_filter text, p_rows jsonb)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
 SET standard_conforming_strings TO 'on'
AS $function$
DECLARE
  v_riga JSONB;
  v_out JSONB := '[]'::jsonb;
  v_ins JSON;
  v_anon BOOLEAN;
BEGIN
  IF p_table NOT IN ('piano_fabbisogni', 'costi_maison', 'spese_extra') THEN
    RAISE EXCEPTION 'Sostituzione non consentita: %', p_table;
  END IF;
  IF jsonb_typeof(COALESCE(p_rows, 'null'::jsonb)) <> 'array' OR jsonb_array_length(p_rows) > 5000 THEN
    RAISE EXCEPTION 'Righe non valide (max 5000)';
  END IF;
  IF p_table IN ('costi_maison', 'spese_extra') THEN
    IF p_filter IS NULL OR btrim(p_filter) = '' OR NOT _filtro_sicuro(p_filter) THEN
      RAISE EXCEPTION 'Filtro non valido';
    END IF;
    EXECUTE 'SELECT EXISTS (SELECT 1 FROM ' || quote_ident(p_table) || ' WHERE (' || p_filter || ') AND '
            || CASE WHEN p_table = 'costi_maison' THEN 'nome' ELSE 'beneficiario' END || ' = '''')'
      INTO v_anon;
    IF v_anon THEN
      RAISE EXCEPTION 'Giorno gia senza nomi (privacy): non si reimporta';
    END IF;
    -- l import scrive i Costi Maison e poi il Seven (Spese extra) dello stesso giorno: si
    -- controllano tutte e due prima della prima scrittura, cosi non si scrive mai solo meta
    SELECT EXISTS (SELECT 1 FROM jsonb_array_elements(p_rows) x
                    WHERE (EXISTS (SELECT 1 FROM costi_maison c
                                    WHERE c.nome = '' AND c.data_giornata::text = COALESCE(x ->> 'data_giornata', x ->> 'data_spesa')
                                      AND lower(COALESCE(c.reparto_dip, 'slots')) = lower(COALESCE(x ->> 'reparto_dip', 'slots'))))
                       OR (EXISTS (SELECT 1 FROM spese_extra e
                                    WHERE e.beneficiario = '' AND e.luogo = 'Ristorante Seven'
                                      AND e.data_spesa::text = COALESCE(x ->> 'data_giornata', x ->> 'data_spesa')
                                      AND lower(COALESCE(e.reparto_dip, 'slots')) = lower(COALESCE(x ->> 'reparto_dip', 'slots')))))
      INTO v_anon;
    IF v_anon THEN
      RAISE EXCEPTION 'Giorno gia senza nomi (privacy): non si reimporta';
    END IF;
  END IF;
  PERFORM secure_delete(p_token, p_table, p_filter);
  FOR v_riga IN SELECT * FROM jsonb_array_elements(p_rows) LOOP
    v_ins := secure_insert(p_token, p_table, v_riga);
    v_out := v_out || jsonb_build_array(v_ins::jsonb);
  END LOOP;
  RETURN v_out::json;
END;
$function$;

-- funzioni interne: non si chiamano da fuori
DO $$
DECLARE
  f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['_ambito_registrazioni_scrittura(text)', '_maison_nome_chiave(text)',
                           '_maison_cliente_id(text, text, boolean)',
                           '_maison_buoni_mese_scheda(bigint, date, text, integer)',
                           '_maison_abbina_preassegnati(date, date, date, text)',
                           '_maison_buoni_mese_aggiungi(text, date, text, integer)', '_maison_conta_buoni()',
                           '_maison_togli_nome_riga()', '_controlla_settore_dati(text, text, jsonb, boolean)',
                           '_ambito_tabella(text, text, boolean)', '_impostazione_ambito(text, text, text)',
                           '_impostazione_unisci(text, text, text)'] LOOP
    EXECUTE 'REVOKE ALL ON FUNCTION public.' || f || ' FROM PUBLIC';
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      EXECUTE 'REVOKE ALL ON FUNCTION public.' || f || ' FROM anon, authenticated';
    END IF;
  END LOOP;
END $$;

INSERT INTO public.migrazioni_applicate (nome) VALUES ('20260936_a_controllo_dicembre')
ON CONFLICT (nome) DO NOTHING;

COMMIT;

NOTIFY pgrst, 'reload schema';

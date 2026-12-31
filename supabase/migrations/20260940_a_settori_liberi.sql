-- 31/12/2026 · SETTORI LIBERI (v502, il programma per altre aziende)
-- Prima Slots e Tavoli esistevano sempre. Ora i settori di partenza li dice l impostazione
-- 'reparti_base' (elenco di chiavi): SENZA l impostazione restano Slots e Tavoli, quindi al
-- Casino non cambia niente; una azienda nuova parte con [] e i settori scritti alla prima
-- installazione (reparti_config).
--   _settori_base()         -> settori di partenza
--   _settore_predefinito()  -> settore di una riga salvata senza settore (valore di partenza delle colonne)
-- Chat: un gruppo per ogni settore (Valet, Cleaning...), non solo Slots e Tavoli.
-- login_elenco: anche nome e logo dell azienda, per la schermata di accesso.
-- Idempotente. Nessun dato cambia, tranne il tipo dei gruppi chat di settore gia creati.

BEGIN;

CREATE OR REPLACE FUNCTION public._settori_base()
 RETURNS text[]
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v jsonb;
BEGIN
  BEGIN
    SELECT valore::jsonb INTO v FROM impostazioni WHERE chiave = 'reparti_base';
  EXCEPTION WHEN others THEN v := NULL;
  END;
  IF v IS NULL OR jsonb_typeof(v) <> 'array' THEN RETURN ARRAY['slots', 'tavoli']; END IF;
  RETURN ARRAY(SELECT x FROM jsonb_array_elements_text(v) x WHERE x IN ('slots', 'tavoli'));
END;
$function$;

CREATE OR REPLACE FUNCTION public._settore_predefinito()
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_base text[] := _settori_base();
  v_key text;
BEGIN
  IF cardinality(v_base) > 0 THEN RETURN v_base[1]; END IF;
  BEGIN
    SELECT e->>'key' INTO v_key
      FROM impostazioni i, jsonb_array_elements(i.valore::jsonb) WITH ORDINALITY AS t(e, o)
     WHERE i.chiave = 'reparti_config' AND COALESCE(e->>'key', '') <> '' AND COALESCE(e->>'attivo', 'true') <> 'false'
     ORDER BY o LIMIT 1;
  EXCEPTION WHEN others THEN v_key := NULL;
  END;
  RETURN COALESCE(v_key, 'slots');
END;
$function$;
REVOKE ALL ON FUNCTION public._settori_base() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._settore_predefinito() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._settori_base(), public._settore_predefinito() TO service_role;

CREATE OR REPLACE FUNCTION public._settore_esiste(p_settore text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_cfg JSONB;
BEGIN
  IF p_settore = ANY(_settori_base()) THEN RETURN true; END IF;
  BEGIN
    SELECT valore::jsonb INTO v_cfg FROM impostazioni WHERE chiave = 'reparti_config';
  EXCEPTION WHEN others THEN
    v_cfg := NULL;
  END;
  IF v_cfg IS NULL OR jsonb_typeof(v_cfg) <> 'array' THEN
    v_cfg := '[{"key": "valet"}, {"key": "cleaning"}]'::jsonb;
  END IF;
  RETURN EXISTS (SELECT 1 FROM jsonb_array_elements(v_cfg) x WHERE x ->> 'key' = p_settore);
END;
$function$;

CREATE OR REPLACE FUNCTION public.login_elenco()
 RETURNS json
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_cfg jsonb;
  v_map jsonb;
  v_base text[] := _settori_base();
  v_settori jsonb := COALESCE((SELECT jsonb_agg(jsonb_build_object('key', k, 'label', initcap(k)) ORDER BY o)
                                 FROM unnest(v_base) WITH ORDINALITY AS b(k, o)), '[]'::jsonb);
  v_ident jsonb;
BEGIN
  BEGIN
    SELECT valore::jsonb INTO v_cfg FROM impostazioni WHERE chiave = 'reparti_config';
  EXCEPTION WHEN others THEN v_cfg := NULL;
  END;
  -- senza configurazione salvata valgono i settori predefiniti del programma (Valet, Cleaning)
  IF v_cfg IS NULL OR jsonb_typeof(v_cfg) <> 'array' THEN
    v_cfg := '[{"key":"valet","label":"Valet","attivo":true},{"key":"cleaning","label":"Cleaning","attivo":true}]'::jsonb;
  END IF;
  v_settori := v_settori || COALESCE((
    SELECT jsonb_agg(jsonb_build_object('key', e->>'key', 'label', COALESCE(NULLIF(e->>'label', ''), e->>'key')) ORDER BY o)
      FROM jsonb_array_elements(v_cfg) WITH ORDINALITY AS t(e, o)
     WHERE jsonb_typeof(e) = 'object'
       AND COALESCE(e->>'key', '') <> ''
       AND e->>'key' <> 'entrambi' AND NOT (e->>'key' = ANY(v_base))
       AND COALESCE(e->>'attivo', 'true') <> 'false'), '[]'::jsonb);
  BEGIN
    SELECT valore::jsonb INTO v_map FROM impostazioni WHERE chiave = 'operatori_reparto';
  EXCEPTION WHEN others THEN v_map := NULL;
  END;
  IF v_map IS NULL OR jsonb_typeof(v_map) <> 'object' THEN
    v_map := '{}'::jsonb;
  END IF;
  -- 20260940: nome e logo dell azienda gia nella schermata di accesso (senza proprietario e indirizzo)
  BEGIN
    SELECT valore::jsonb - 'proprietario' - 'indirizzo' INTO v_ident FROM impostazioni WHERE chiave = 'identita';
  EXCEPTION WHEN others THEN v_ident := NULL;
  END;
  RETURN json_build_object(
    'identita', v_ident,
    'settori', v_settori,
    'operatori', COALESCE((
      SELECT json_agg(json_build_object(
               'nome', a.nome,
               'ruolo', a.ruolo,
               'settore', COALESCE(NULLIF(v_map->>a.nome, ''), 'entrambi')) ORDER BY a.nome)
        FROM operatori_auth a), '[]'::json));
END;
$function$;

CREATE OR REPLACE FUNCTION public.chat_get_or_create_group(p_token text, p_tipo text, p_legacy_gid text, p_nome text, p_members text[])
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_op TEXT;
  v_group_id BIGINT;
  v_member TEXT;
  v_set TEXT[];
  v_riservato TEXT;
BEGIN
  v_op := _validate_op_session(p_token);
  IF v_op IS NULL THEN
    RAISE EXCEPTION 'Sessione non valida';
  END IF;
  -- 20260913: tipi previsti; i gruppi di tutti hanno il loro codice riservato
  -- 20260940: un gruppo per OGNI settore dell azienda (tipo = chiave del settore). Un programma
  -- non ancora aggiornato manda i settori aggiunti come 'custom': il tipo giusto lo mette il database
  IF p_tipo = 'custom' AND p_legacy_gid ~ '^__gruppo_(?!custom_)' AND _settore_esiste(substr(p_legacy_gid, 10)) THEN
    p_tipo := substr(p_legacy_gid, 10);
  END IF;
  IF COALESCE(p_tipo, '') NOT IN ('custom', 'tutti') AND NOT _settore_esiste(COALESCE(p_tipo, '')) THEN
    RAISE EXCEPTION 'Tipo di gruppo non valido: %', p_tipo;
  END IF;
  v_riservato := CASE WHEN p_tipo <> 'custom' THEN '__gruppo_' || p_tipo END;
  IF v_riservato IS NOT NULL AND p_legacy_gid IS DISTINCT FROM v_riservato THEN
    RAISE EXCEPTION 'Gruppo % riservato: codice %', p_tipo, v_riservato;
  END IF;
  IF p_tipo = 'custom' AND p_legacy_gid ~ '^__gruppo_(?!custom_)' THEN
    RAISE EXCEPTION 'Codice di gruppo riservato';
  END IF;
  -- due PC che creano lo stesso gruppo nello stesso momento: uno aspetta l altro
  PERFORM pg_advisory_xact_lock(hashtext('chat_gruppo|' || COALESCE(v_riservato, p_legacy_gid, '')));

  -- Cerca per legacy_gid (riusa gruppo esistente)
  SELECT id INTO v_group_id FROM chat_groups WHERE legacy_gid = p_legacy_gid ORDER BY id LIMIT 1;
  -- gruppi di tutti: uno per tipo (anche se scritto con un altro codice)
  IF v_group_id IS NULL AND v_riservato IS NOT NULL THEN
    SELECT id INTO v_group_id FROM chat_groups WHERE tipo = p_tipo ORDER BY id LIMIT 1;
  END IF;

  IF v_group_id IS NULL THEN
    -- 20260911: un gruppo di settore lo crea chi e del settore
    IF p_tipo NOT IN ('custom', 'tutti') THEN
      v_set := _settori_operatore(p_token, false);
      IF v_set IS NOT NULL AND NOT (p_tipo = ANY(v_set)) THEN
        RAISE EXCEPTION 'Gruppo di un altro settore';
      END IF;
    END IF;
    -- Crea nuovo
    INSERT INTO chat_groups(nome, tipo, legacy_gid, creato_da)
    VALUES (p_nome, p_tipo, p_legacy_gid, v_op)
    RETURNING id INTO v_group_id;

    -- Aggiungi membri
    IF p_members IS NOT NULL THEN
      FOREACH v_member IN ARRAY p_members LOOP
        INSERT INTO chat_group_members(group_id, operatore)
        VALUES (v_group_id, v_member)
        ON CONFLICT DO NOTHING;
      END LOOP;
    END IF;
  END IF;

  RETURN v_group_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public._controlla_permessi_scrittura(p_token text, p_table text, p_azione text, p_data jsonb)
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_admin BOOLEAN := COALESCE((SELECT is_admin FROM operator_sessions WHERE token = p_token), false);
  v_op TEXT := (SELECT operatore FROM operator_sessions WHERE token = p_token LIMIT 1);
  v_rep TEXT;
  v_set TEXT[];
  v_gid BIGINT;
  v_az TEXT;
  v_pt NUMERIC;
  v_cfg JSONB;
  v_conf NUMERIC;
  v_n INT;
  v_tipo TEXT;
  v_desc TEXT;
  v_comp BOOLEAN;
  v_ass TEXT;
  v_rdata DATE;
  v_oggi DATE := (now() AT TIME ZONE 'Europe/Zurich')::date;
  v_vero BOOLEAN;
  v_max INT;
  v_giorni INT;
BEGIN
  IF v_admin THEN RETURN; END IF;
  -- v407: il registro delle attivita non si modifica (solo aggiunte)
  IF p_table = 'log_attivita' AND p_azione = 'update' THEN
    RAISE EXCEPTION 'Il registro delle attivita non si modifica';
  END IF;
  -- 20260911: tabelle con il Cestino: la cancellazione definitiva e dell amministratore
  IF p_table IN ('registrazioni', 'moduli', 'valutazioni') AND p_azione = 'delete' THEN
    RAISE EXCEPTION 'Eliminazione definitiva riservata all amministratore: si usa il Cestino';
  END IF;
  IF p_table IN ('registrazioni', 'moduli', 'valutazioni') AND p_azione = 'update' AND p_data ?| ARRAY['id', 'created_at', 'operatore'] THEN
    RAISE EXCEPTION 'Numero, data di creazione e autore non si modificano';
  END IF;
  -- 20260911: Diario per settore (nuove registrazioni nei propri settori)
  IF p_table = 'registrazioni' AND p_azione = 'insert' THEN
    v_set := _settori_operatore(p_token, false);
    IF v_set IS NOT NULL AND NOT (lower(COALESCE(p_data ->> 'reparto_dip', 'slots')) = ANY(v_set)) THEN
      RAISE EXCEPTION 'Settore non tuo: %', COALESCE(p_data ->> 'reparto_dip', 'slots');
    END IF;
  END IF;
  -- 20260926: inventario per settore: movimenti nuovi (anche ricreati da Annulla) e
  -- spostati solo nei settori dove l operatore scrive
  IF p_table = 'inventario' AND (p_azione = 'insert' OR (p_azione = 'update' AND p_data ? 'reparto_dip')) THEN
    v_set := _settori_operatore(p_token, true);
    IF v_set IS NOT NULL AND NOT (lower(COALESCE(p_data ->> 'reparto_dip', 'slots')) = ANY(v_set)) THEN
      RAISE EXCEPTION 'Inventario di un altro settore: %', COALESCE(p_data ->> 'reparto_dip', 'slots');
    END IF;
  END IF;
  -- 20260911: pagine
  -- 20260931_b (A-R3): Consegna solo con la pagina; «letta» solo con consegna_segna_letta
  IF p_table = 'consegne_turno' AND NOT _pagina_visibile(p_token, 'consegna') THEN
    RAISE EXCEPTION 'Permesso mancante: Consegna turno';
  END IF;
  IF p_table = 'consegne_turno' AND p_azione = 'update' AND p_data ?| ARRAY['letto_da', 'letto_at'] THEN
    RAISE EXCEPTION 'Consegna: si segna letta solo aprendola (consegna_segna_letta)';
  END IF;
  IF p_table IN ('costi_maison', 'spese_extra', 'regali_maison', 'note_clienti', 'maison_budget')
     AND NOT _pagina_visibile(p_token, 'maison') THEN
    RAISE EXCEPTION 'Permesso mancante: Maison';
  END IF;
  -- 20260913: il Rapporto lo scrive solo chi ha la pagina Rapporto (il programma scrive con
  -- secure_insert / secure_update, non con upsert_rapporto)
  IF p_table = 'rapporti_giornalieri' AND NOT _pagina_visibile(p_token, 'rapporto') THEN
    RAISE EXCEPTION 'Permesso mancante: Rapporto';
  END IF;
  -- 20260911: punti incentivo
  -- 20260931_b (riverifica 2, G1/G2): senza Punti e premi i punti non si scrivono piu
  -- direttamente. Li crea solo punti_auto_assegna, che ricava il fatto dal PIANO (copertura,
  -- assenza, cambio turno) e da nome, punti, autore e data. Chi ha Punti e premi resta libero.
  IF p_table = 'punti_eventi' AND NOT _sessione_permesso(p_token, 'gestione_punti') THEN
    IF p_azione IN ('insert', 'update') THEN
      RAISE EXCEPTION 'Permesso mancante: punti e premi (i punti automatici li assegna il programma dal piano)';
    END IF;
  END IF;
  -- v359: il fabbisogno lo vedono tutti, lo scrive solo chi ha il permesso
  IF p_table = 'piano_fabbisogni' AND NOT _permesso_piano_auto(p_token, 'piano_fabbisogno') THEN
    RAISE EXCEPTION 'Permesso mancante: modificare il fabbisogno';
  END IF;
  IF p_table = 'valutazioni' AND NOT _sessione_permesso(p_token, 'gestione_valutazioni') THEN
    RAISE EXCEPTION 'Permesso mancante: valutazioni';
  END IF;
  IF p_table = 'collab_congedi_np' AND NOT _hr_modifica(p_token) THEN
    RAISE EXCEPTION 'Permesso mancante: congedi non pagati (Storico HR, modificare)';
  END IF;
  IF p_table = 'hr_eventi' THEN
    IF p_azione = 'delete' THEN
      RAISE EXCEPTION 'Eventi HR: si eliminano solo come amministratore';
    ELSIF p_azione = 'update' AND NOT _hr_modifica(p_token) THEN
      RAISE EXCEPTION 'Permesso mancante: Storico HR (modificare)';
    ELSIF p_azione = 'insert' AND NOT _hr_modifica(p_token) THEN
      -- 20260928 (C1): lo Storico HR lo scrive chi ha "Storico HR, modificare"; senza, solo le
      -- righe che il programma aggiunge da solo nei flussi con il loro permesso:
      --   formazione, livello: Competenze, Formazioni o Piano > formazioni;
      --   premio: Punti e premi;  categoria: Categorie;
      --   impiego: Impiego (o la proposta di contratto fisso dopo l ultimo livello, Competenze);
      --   nota: la percentuale d impiego (Impiego).
      -- Nel proprio settore (come il Diario).
      v_tipo := COALESCE(p_data ->> 'tipo', '');
      v_desc := COALESCE(p_data ->> 'descrizione', '');
      v_comp := _sessione_permesso(p_token, 'gestione_competenze') OR _sessione_permesso(p_token, 'gestione_formazioni')
                OR _permesso_piano_auto(p_token, 'piano_formazioni');
      IF NOT ((v_tipo IN ('formazione', 'livello') AND v_comp)
              OR (v_tipo = 'premio' AND _sessione_permesso(p_token, 'gestione_punti'))
              OR (v_tipo = 'categoria' AND _sessione_permesso(p_token, 'gestione_categorie'))
              OR (v_tipo = 'impiego' AND (_sessione_permesso(p_token, 'gestione_impiego')
                                          OR (v_comp AND v_desc LIKE 'Tutti i livelli completati%')))
              OR (v_tipo = 'nota' AND _sessione_permesso(p_token, 'gestione_impiego') AND v_desc LIKE 'Percentuale impiego:%')) THEN
        RAISE EXCEPTION 'Permesso mancante: Storico HR (modificare) per una riga "%"', v_tipo;
      END IF;
      v_set := _settori_operatore(p_token, false);
      IF v_set IS NOT NULL AND NOT (lower(COALESCE(p_data ->> 'reparto_dip', 'slots')) = ANY(v_set)) THEN
        RAISE EXCEPTION 'Settore non tuo: %', COALESCE(p_data ->> 'reparto_dip', 'slots');
      END IF;
    END IF;
  END IF;
  IF p_table = 'hr_allegati' THEN
    IF p_azione = 'delete' THEN
      RAISE EXCEPTION 'Allegati HR: si eliminano solo come amministratore';
    ELSIF NOT (_hr_modifica(p_token) OR _sessione_permesso(p_token, 'gestione_formazioni')) THEN
      RAISE EXCEPTION 'Permesso mancante: allegati HR';
    END IF;
  END IF;

  -- v434: COLLABORATORI
  IF p_table = 'collaboratori' THEN
    IF p_azione = 'delete' THEN
      RAISE EXCEPTION 'Collaboratori: si eliminano solo come amministratore';
    END IF;
    -- 20260911: un operatore crea collaboratori nei propri settori, con i soli dati che il
    -- programma scrive alla creazione (Diario, moduli, formazioni, turni orfani, import)
    IF p_azione = 'insert' THEN
      IF EXISTS (SELECT 1 FROM jsonb_object_keys(COALESCE(p_data, '{}'::jsonb)) k
                  WHERE k NOT IN ('nome', 'attivo', 'reparto_dip', 'percentuale', 'funzione', 'is_jolly', 'turni_bloccati')) THEN
        RAISE EXCEPTION 'Collaboratore nuovo: dati riservati all amministratore';
      END IF;
      IF COALESCE(p_data ->> 'attivo', 'true') <> 'true' THEN
        RAISE EXCEPTION 'Collaboratore nuovo: solo attivo';
      END IF;
      v_set := _settori_operatore(p_token, false);
      IF v_set IS NOT NULL AND NOT (lower(COALESCE(p_data ->> 'reparto_dip', 'slots')) = ANY(v_set)) THEN
        RAISE EXCEPTION 'Settore non tuo: %', COALESCE(p_data ->> 'reparto_dip', 'slots');
      END IF;
      -- 20260928 (C20): funzione, percentuale diversa da 100% e Jolly alla creazione solo con
      -- Impiego (o Storico HR modificare) oppure nei flussi del piano che li leggono dal file
      -- o dal corso (Importare il piano da file, Piano > formazioni); RESP e SOSTRESP solo
      -- con Impiego. La percentuale e tra 0 e 1 (1 = 100%) per tutti: vincolo della tabella.
      IF NOT (_sessione_permesso(p_token, 'gestione_impiego') OR _hr_modifica(p_token)) THEN
        IF upper(COALESCE(p_data ->> 'funzione', '')) IN ('RESP', 'SOSTRESP') THEN
          RAISE EXCEPTION 'Permesso mancante: funzione % (Impiego)', upper(p_data ->> 'funzione');
        END IF;
        IF (COALESCE(p_data ->> 'funzione', '') <> '' OR COALESCE(p_data ->> 'is_jolly', 'false') = 'true'
            OR COALESCE(NULLIF(p_data ->> 'percentuale', '')::numeric, 1) <> 1)
           AND NOT (_permesso_piano_auto(p_token, 'piano_auto_import') OR _permesso_piano_auto(p_token, 'piano_formazioni')) THEN
          RAISE EXCEPTION 'Permesso mancante: funzione, percentuale e Jolly del collaboratore nuovo (Impiego)';
        END IF;
      END IF;
    END IF;
    IF p_data IS NOT NULL THEN
      IF ((p_azione = 'update' AND p_data ?| ARRAY['data_assunzione', 'data_fine_rapporto', 'mesi_congedo_non_pagato', 'data_nascita'])
          OR (p_azione = 'insert' AND (
                COALESCE(p_data -> 'data_assunzione', 'null'::jsonb) <> 'null'::jsonb
             OR COALESCE(p_data -> 'data_fine_rapporto', 'null'::jsonb) <> 'null'::jsonb
             OR COALESCE(p_data -> 'data_nascita', 'null'::jsonb) <> 'null'::jsonb)))
         AND NOT _hr_modifica(p_token) THEN
        RAISE EXCEPTION 'Permesso mancante: dati del contratto e data di nascita (Storico HR, modificare)';
      END IF;
      IF p_data ? 'categoria' AND NOT (_sessione_permesso(p_token, 'gestione_categorie') OR _hr_modifica(p_token)) THEN
        RAISE EXCEPTION 'Permesso mancante: categorie';
      END IF;
      IF p_azione = 'update' AND p_data ?| ARRAY['funzione', 'percentuale', 'lingue', 'impiego', 'is_jolly']
         AND NOT (_sessione_permesso(p_token, 'gestione_impiego') OR _hr_modifica(p_token)) THEN
        RAISE EXCEPTION 'Permesso mancante: impiego (funzione, percentuale, lingue, Jolly/Fisso)';
      END IF;
      IF p_azione = 'update' AND p_data ?| ARRAY['nome', 'reparto_dip', 'reparti_extra', 'copertura_reparti', 'attivo', 'id', 'created_at'] THEN
        RAISE EXCEPTION 'Nome, settore, coperture e attivo: solo amministratore';
      END IF;
      IF p_azione = 'update' AND p_data ?| ARRAY['competenze', 'livello']
         AND NOT (_sessione_permesso(p_token, 'gestione_competenze') OR _sessione_permesso(p_token, 'gestione_formazioni')
                  OR _permesso_piano_auto(p_token, 'piano_formazioni')) THEN
        RAISE EXCEPTION 'Permesso mancante: competenze';
      END IF;
      IF p_azione = 'update' AND p_data ?| ARRAY['solo_diurni', 'solo_notti', 'turni_solo_a_mano', 'turni_bloccati',
           'turni_consentiti', 'prefers_l1', 'accoglienza', 'accompagnamento_settori', 'giorni_lavoro',
           'giorni_settimana', 'settori_piano', 'giorni_garantiti', 'turni_vietati_giorni']
         AND NOT (_sessione_permesso(p_token, 'gestione_piano') OR _hr_modifica(p_token)) THEN
        RAISE EXCEPTION 'Permesso mancante: preferenze del piano';
      END IF;
    END IF;
  END IF;

  -- v434: PIANO (celle). Modifiche e cancellazioni: _piano_ambito_diario nel canale sicuro
  IF p_table = 'piano' AND p_azione = 'insert' THEN
    IF upper(COALESCE(p_data ->> 'codice', '')) NOT IN ('M', 'ND') THEN
      IF NOT _piano_scrittura_piena(p_token) THEN
        RAISE EXCEPTION 'Permesso mancante: modificare il piano';
      END IF;
      -- 20260911: le celle dei propri settori
      v_set := _settori_operatore(p_token, true);
      IF v_set IS NOT NULL AND NOT (lower(COALESCE(p_data ->> 'reparto_dip', 'slots')) = ANY(v_set)) THEN
        RAISE EXCEPTION 'Piano di un altro settore: %', COALESCE(p_data ->> 'reparto_dip', 'slots');
      END IF;
    END IF;
  END IF;

  -- v434: CONFIGURAZIONE DEL PIANO (stesse regole della pagina)
  IF p_table IN ('piano_codici', 'piano_regole', 'piano_regole_gruppo', 'piano_mappature', 'piano_festivi') THEN
    RAISE EXCEPTION 'Configurazione del piano: solo amministratore';
  END IF;
  IF p_table = 'piano_turni' AND NOT (_permesso_piano_auto(p_token, 'piano_auto_import')
       OR _permesso_piano_auto(p_token, 'piano_fabbisogno')) THEN
    RAISE EXCEPTION 'Turni del piano: solo amministratore';
  END IF;
  IF p_table = 'piano_festivita' AND NOT _sessione_permesso(p_token, 'gestione_festivi') THEN
    RAISE EXCEPTION 'Permesso mancante: Festivi e CGF';
  END IF;
  IF p_table = 'piano_cgf_riporto' AND NOT (_sessione_permesso(p_token, 'gestione_festivi')
       OR _sessione_permesso(p_token, 'gestione_piano')) THEN
    RAISE EXCEPTION 'Permesso mancante: Festivi e CGF';
  END IF;
  IF p_table IN ('piano_ore_mese', 'piano_recupero_ore', 'piano_formulari', 'piano_saldo_iniziale')
     AND NOT _sessione_permesso(p_token, 'gestione_piano') THEN
    RAISE EXCEPTION 'Permesso mancante: piano';
  END IF;
  IF p_table = 'piano_timbrature' AND NOT (_sessione_permesso(p_token, 'gestione_piano')
       OR _permesso_piano_auto(p_token, 'piano_auto_import')) THEN
    RAISE EXCEPTION 'Permesso mancante: timbrature';
  END IF;
  IF p_table = 'piano_vacanze' AND NOT (_sessione_permesso(p_token, 'gestione_piano')
       OR _permesso_piano_auto(p_token, 'piano_auto_vacanze') OR _permesso_piano_auto(p_token, 'piano_auto_cancella')) THEN
    SELECT l.reparto INTO v_rep FROM _piano_auto_lasciapassare(p_token) l;
    IF v_rep IS NULL THEN
      RAISE EXCEPTION 'Permesso mancante: vacanze';
    END IF;
  END IF;
  IF p_table = 'piano_briefing' AND NOT (_sessione_permesso(p_token, 'gestione_briefing')
       OR _sessione_permesso(p_token, 'gestione_piano')) THEN
    RAISE EXCEPTION 'Permesso mancante: briefing';
  END IF;

  -- CHAT
  IF p_table = 'chat_group_members' THEN
    IF p_azione = 'update' THEN
      -- 20260911: la propria riga non si sposta in un altro gruppo
      RAISE EXCEPTION 'Membri dei gruppi: non si modificano';
    END IF;
    IF p_azione = 'insert' THEN
      -- gruppi personalizzati: aggiunge chi li ha creati; gruppo Tutti: chiunque; gruppi di
      -- settore: colleghi del settore, aggiunti da chi e del settore (20260911)
      v_gid := NULLIF(p_data ->> 'group_id', '')::bigint;
      v_set := _settori_operatore(p_token, false);
      SELECT lower(btrim(valore::jsonb ->> (p_data ->> 'operatore'))) INTO v_rep
        FROM impostazioni WHERE chiave = 'operatori_reparto';
      IF NOT EXISTS (
        SELECT 1 FROM chat_groups g
        WHERE g.id = v_gid
          AND (g.creato_da = v_op
               OR g.tipo = 'tutti'
               OR (g.tipo NOT IN ('custom', 'tutti')
                   AND (v_set IS NULL OR g.tipo = ANY(v_set))
                   AND (v_rep IS NULL OR v_rep IN ('', 'entrambi') OR v_rep = g.tipo)))
      ) THEN
        RAISE EXCEPTION 'Solo chi ha creato il gruppo aggiunge i membri';
      END IF;
    END IF;
  END IF;
  -- 20260913: gruppi Tutti e di settore solo con chat_get_or_create_group (uno per tipo)
  IF p_table = 'chat_groups' AND p_azione = 'insert'
     AND (COALESCE(p_data ->> 'tipo', '') <> 'custom'
          OR COALESCE(p_data ->> 'legacy_gid', '') ~ '^__gruppo_(?!custom_)') THEN
    RAISE EXCEPTION 'Gruppi Tutti e di settore: si creano solo dalla chat';
  END IF;
  IF p_table = 'chat_groups' AND p_azione = 'update' AND p_data IS NOT NULL
     AND EXISTS (SELECT 1 FROM jsonb_object_keys(p_data) k WHERE k <> 'nome') THEN
    RAISE EXCEPTION 'Gruppi della chat: si cambia solo il nome';
  END IF;
  IF p_table = 'chat_messages' THEN
    IF p_azione = 'update' AND p_data ?| ARRAY['group_id', 'a_operatore', 'id', 'created_at'] THEN
      RAISE EXCEPTION 'Un messaggio non cambia gruppo o destinatario';
    END IF;
    IF p_azione = 'insert' THEN
      v_gid := NULLIF(p_data ->> 'group_id', '')::bigint;
      IF v_gid IS NOT NULL THEN
        v_set := _settori_operatore(p_token, false);
        IF NOT EXISTS (SELECT 1 FROM chat_group_members m WHERE m.group_id = v_gid AND m.operatore = v_op)
           AND NOT EXISTS (SELECT 1 FROM chat_groups g WHERE g.id = v_gid
                             AND (g.creato_da = v_op OR g.tipo = 'tutti'
                                  OR (g.tipo NOT IN ('custom', 'tutti') AND (v_set IS NULL OR g.tipo = ANY(v_set))))) THEN
          RAISE EXCEPTION 'Si scrive solo nei gruppi di cui si fa parte';
        END IF;
      END IF;
    END IF;
  END IF;
  IF p_table IN ('chat_message_letti', 'chat_message_hidden') AND p_azione = 'update' THEN
    RAISE EXCEPTION 'Letture della chat: non si modificano';
  END IF;
  IF p_table = 'push_subscriptions' AND p_azione = 'update' AND p_data ? 'operatore' THEN
    RAISE EXCEPTION 'Notifiche: l operatore non si cambia';
  END IF;
END;
$function$;

-- gruppi chat: il tipo e la chiave del settore
ALTER TABLE public.chat_groups DROP CONSTRAINT IF EXISTS chat_groups_tipo_check;
ALTER TABLE public.chat_groups ADD CONSTRAINT chat_groups_tipo_check CHECK (tipo ~ '^[a-z0-9_]+$');
UPDATE public.chat_groups SET tipo = substr(legacy_gid, 10)
 WHERE tipo = 'custom' AND legacy_gid ~ '^__gruppo_(?!custom_)' AND _settore_esiste(substr(legacy_gid, 10));

-- righe salvate senza settore
ALTER TABLE public.collab_congedi_np ALTER COLUMN reparto_dip SET DEFAULT public._settore_predefinito();
ALTER TABLE public.collaboratori ALTER COLUMN reparto_dip SET DEFAULT public._settore_predefinito();
ALTER TABLE public.consegne_turno ALTER COLUMN reparto_dip SET DEFAULT public._settore_predefinito();
ALTER TABLE public.costi_maison ALTER COLUMN reparto_dip SET DEFAULT public._settore_predefinito();
ALTER TABLE public.hr_allegati ALTER COLUMN reparto_dip SET DEFAULT public._settore_predefinito();
ALTER TABLE public.hr_eventi ALTER COLUMN reparto_dip SET DEFAULT public._settore_predefinito();
ALTER TABLE public.inventario ALTER COLUMN reparto_dip SET DEFAULT public._settore_predefinito();
ALTER TABLE public.maison_budget ALTER COLUMN reparto_dip SET DEFAULT public._settore_predefinito();
ALTER TABLE public.moduli ALTER COLUMN reparto_dip SET DEFAULT public._settore_predefinito();
ALTER TABLE public.note_clienti ALTER COLUMN reparto_dip SET DEFAULT public._settore_predefinito();
ALTER TABLE public.piano ALTER COLUMN reparto_dip SET DEFAULT public._settore_predefinito();
ALTER TABLE public.piano_briefing ALTER COLUMN reparto_dip SET DEFAULT public._settore_predefinito();
ALTER TABLE public.piano_cgf_riporto ALTER COLUMN reparto_dip SET DEFAULT public._settore_predefinito();
ALTER TABLE public.piano_fabbisogni ALTER COLUMN reparto_dip SET DEFAULT public._settore_predefinito();
ALTER TABLE public.piano_formulari ALTER COLUMN reparto_dip SET DEFAULT public._settore_predefinito();
ALTER TABLE public.piano_mappature ALTER COLUMN reparto_dip SET DEFAULT public._settore_predefinito();
ALTER TABLE public.piano_regole_gruppo ALTER COLUMN reparto_dip SET DEFAULT public._settore_predefinito();
ALTER TABLE public.piano_saldo_iniziale ALTER COLUMN reparto_dip SET DEFAULT public._settore_predefinito();
ALTER TABLE public.piano_timbrature ALTER COLUMN reparto_dip SET DEFAULT public._settore_predefinito();
ALTER TABLE public.piano_turni ALTER COLUMN reparto_dip SET DEFAULT public._settore_predefinito();
ALTER TABLE public.punti_eventi ALTER COLUMN reparto_dip SET DEFAULT public._settore_predefinito();
ALTER TABLE public.push_subscriptions ALTER COLUMN reparto_dip SET DEFAULT public._settore_predefinito();
ALTER TABLE public.rapporti_giornalieri ALTER COLUMN reparto_dip SET DEFAULT public._settore_predefinito();
ALTER TABLE public.regali_maison ALTER COLUMN reparto_dip SET DEFAULT public._settore_predefinito();
ALTER TABLE public.registrazioni ALTER COLUMN reparto_dip SET DEFAULT public._settore_predefinito();
ALTER TABLE public.spese_extra ALTER COLUMN reparto_dip SET DEFAULT public._settore_predefinito();
ALTER TABLE public.valutazioni ALTER COLUMN reparto_dip SET DEFAULT public._settore_predefinito();

INSERT INTO public.migrazioni_applicate (nome) VALUES ('20260940_a_settori_liberi')
ON CONFLICT (nome) DO NOTHING;

COMMIT;

NOTIFY pgrst, 'reload schema';

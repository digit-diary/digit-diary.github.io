-- ============================================================
-- FUNZIONE E PERCENTUALE DA UNA DATA (24/12/2026, richiesta del titolare)
-- Esempio: una persona passa da SUP 80% a BO 60% dal 1. gennaio. Prima funzione e percentuale
-- erano un valore solo: cambiandole cambiavano anche le ore dovute dei mesi passati.
--  1) tabella collab_impiego_storico: una riga per dato e per data (campo funzione o percentuale,
--     valore, valore_prima, valido_dal, applicato). Nessuna lettura o scrittura diretta.
--     applicato = false: il cambio e in programma, la colonna di collaboratori ha ancora il
--     valore di prima; true: il giorno e arrivato, la colonna ha il valore nuovo.
--  2) _impiego_applica(): porta nella colonna i cambi arrivati al loro giorno, scrive in
--     valore_prima quello che c era e lascia la riga nello Storico HR. La chiama ogni lettura
--     (nessun orologio del server necessario). Il programma calcola comunque il valore di ogni
--     giorno dalle date: i conti sono giusti anche se nessuno ha ancora aperto il Diario.
--  3) leggi_impiego_storico(p_token): righe e valori attuali delle persone che l operatore vede.
--  4) impiego_programma(...): scrive o cambia un cambio; impiego_annulla(...): lo toglie.
--     Permessi: gli stessi di funzione e percentuale (Impiego, Storico HR modificare, admin).
--  5) collaboratori_unisci: i cambi con data seguono la scheda tenuta (se non ne ha gia).
-- Funzioni nuove: 5. Rilanciabile. Nessun dato esistente cambia.
-- ============================================================
BEGIN;

CREATE TABLE IF NOT EXISTS public.collab_impiego_storico (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  collaboratore_id BIGINT NOT NULL REFERENCES public.collaboratori(id) ON DELETE CASCADE,
  campo TEXT NOT NULL CHECK (campo IN ('funzione', 'percentuale')),
  valore TEXT NOT NULL DEFAULT '',
  valore_prima TEXT NOT NULL DEFAULT '',
  valido_dal DATE NOT NULL,
  applicato BOOLEAN NOT NULL DEFAULT false,
  operatore TEXT,
  quando TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (collaboratore_id, campo, valido_dal)
);
COMMENT ON TABLE public.collab_impiego_storico IS
  'Funzione e percentuale dei collaboratori con la data da cui valgono. Si scrive con impiego_programma e impiego_annulla, si legge con leggi_impiego_storico.';
ALTER TABLE public.collab_impiego_storico ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.collab_impiego_storico FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public._impiego_applica()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public, extensions
AS $function$
DECLARE
  v_oggi DATE := (now() AT TIME ZONE 'Europe/Zurich')::date;
  r RECORD;
  c RECORD;
  v_prima TEXT;
  v_n INT := 0;
  v_pct TEXT;
  v_pct0 TEXT;
BEGIN
  -- quasi sempre non c e niente da fare: una sola lettura
  IF NOT EXISTS (SELECT 1 FROM collab_impiego_storico WHERE NOT applicato AND valido_dal <= v_oggi) THEN
    RETURN 0;
  END IF;
  -- un PC alla volta: il secondo aspetta e trova tutto gia fatto
  PERFORM pg_advisory_xact_lock(hashtext('collab_impiego_storico'));
  FOR r IN SELECT * FROM collab_impiego_storico WHERE NOT applicato AND valido_dal <= v_oggi
            ORDER BY valido_dal, id LOOP
    SELECT * INTO c FROM collaboratori WHERE id = r.collaboratore_id FOR UPDATE;
    IF NOT FOUND THEN CONTINUE; END IF;
    IF r.campo = 'funzione' THEN
      v_prima := COALESCE(c.funzione, '');
      UPDATE collaboratori SET funzione = NULLIF(r.valore, '') WHERE id = c.id;
      INSERT INTO hr_eventi (collaboratore, tipo, descrizione, data_evento, operatore, reparto_dip)
      VALUES (c.nome, 'nota', 'Funzione nel piano: ' || COALESCE(NULLIF(r.valore, ''), 'nessuna') || ' (era '
              || COALESCE(NULLIF(v_prima, ''), 'nessuna') || ')', r.valido_dal, r.operatore, COALESCE(c.reparto_dip, 'slots'));
    ELSE
      v_prima := trim_scale(COALESCE(c.percentuale, 1))::text;
      UPDATE collaboratori SET percentuale = r.valore::numeric WHERE id = c.id;
      v_pct := replace(trim_scale(round(r.valore::numeric * 100, 1))::text, '.', ',');
      v_pct0 := replace(trim_scale(round(v_prima::numeric * 100, 1))::text, '.', ',');
      INSERT INTO hr_eventi (collaboratore, tipo, descrizione, data_evento, operatore, reparto_dip)
      VALUES (c.nome, 'nota', 'Percentuale impiego: ' || v_pct || '% (era ' || v_pct0 || '%)', r.valido_dal,
              r.operatore, COALESCE(c.reparto_dip, 'slots'));
    END IF;
    UPDATE collab_impiego_storico SET applicato = true, valore_prima = v_prima WHERE id = r.id;
    v_n := v_n + 1;
  END LOOP;
  RETURN v_n;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public._impiego_applica() FROM PUBLIC, anon, authenticated;

-- attuali = TUTTE le persone visibili: chi ha appena avuto un cambio annullato non ha piu righe,
-- ma lo schermo (anche di un collega) deve tornare ai valori di prima
CREATE OR REPLACE FUNCTION public.leggi_impiego_storico(p_token text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public, extensions
AS $function$
DECLARE
  v_res JSON;
BEGIN
  IF _validate_op_session(p_token) IS NULL THEN
    RAISE EXCEPTION 'Sessione non valida';
  END IF;
  PERFORM _impiego_applica();
  EXECUTE 'WITH v AS (SELECT id, funzione, percentuale FROM collaboratori WHERE true' || _ambito_collaboratori(p_token) || ')'
       || ' SELECT json_build_object(''righe'', COALESCE((SELECT json_agg(json_build_object(''id'', s.id,'
       || ' ''collaboratore_id'', s.collaboratore_id, ''campo'', s.campo, ''valore'', s.valore,'
       || ' ''valore_prima'', s.valore_prima, ''valido_dal'', s.valido_dal, ''applicato'', s.applicato,'
       || ' ''operatore'', s.operatore, ''quando'', s.quando) ORDER BY s.collaboratore_id, s.campo, s.valido_dal)'
       || ' FROM collab_impiego_storico s JOIN v ON v.id = s.collaboratore_id), ''[]''::json),'
       || ' ''attuali'', COALESCE((SELECT json_agg(json_build_object(''id'', v.id, ''funzione'', v.funzione,'
       || ' ''percentuale'', v.percentuale)) FROM v), ''[]''::json))'
    INTO v_res;
  RETURN v_res;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.leggi_impiego_storico(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.leggi_impiego_storico(text) TO anon, authenticated, service_role;

-- controllo comune: sessione, permesso, settore. Ritorna l operatore
CREATE OR REPLACE FUNCTION public._impiego_controlla(p_token text, p_collaboratore_id bigint)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path = public, extensions
AS $function$
DECLARE
  v_admin BOOLEAN;
  v_op TEXT;
  v_ok BOOLEAN;
BEGIN
  IF _validate_op_session(p_token) IS NULL THEN
    RAISE EXCEPTION 'Sessione non valida';
  END IF;
  SELECT is_admin, operatore INTO v_admin, v_op FROM operator_sessions WHERE token = p_token LIMIT 1;
  IF NOT COALESCE(v_admin, false)
     AND NOT (_sessione_permesso(p_token, 'gestione_impiego') OR _hr_modifica(p_token)) THEN
    RAISE EXCEPTION 'Permesso mancante: impiego (funzione e percentuale)';
  END IF;
  EXECUTE 'SELECT EXISTS (SELECT 1 FROM collaboratori WHERE id = $1' || _ambito_collaboratori(p_token) || ')'
    INTO v_ok USING p_collaboratore_id;
  IF NOT v_ok THEN
    RAISE EXCEPTION 'Permesso mancante: collaboratore di un altro settore';
  END IF;
  RETURN COALESCE(v_op, '');
END;
$function$;
REVOKE EXECUTE ON FUNCTION public._impiego_controlla(text, bigint) FROM PUBLIC, anon, authenticated;

-- PROGRAMMA: p_funzione NULL = la funzione non cambia ('' = nessuna); p_percentuale NULL = non
-- cambia. Per la stessa data il cambio in programma viene sostituito. p_data_prima (facoltativa):
-- la data di un cambio in programma che si sta spostando (si toglie quello).
CREATE OR REPLACE FUNCTION public.impiego_programma(p_token text, p_collaboratore_id bigint, p_data date,
                                                    p_funzione text DEFAULT NULL, p_percentuale numeric DEFAULT NULL,
                                                    p_data_prima date DEFAULT NULL)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public, extensions
AS $function$
DECLARE
  v_op TEXT := _impiego_controlla(p_token, p_collaboratore_id);
  v_c RECORD;
  v_campo TEXT;
  v_val TEXT;
  v_ora TEXT;
  v_ult DATE;
  v_det TEXT := '';
BEGIN
  IF p_data IS NULL THEN RAISE EXCEPTION 'Manca la data'; END IF;
  IF p_funzione IS NULL AND p_percentuale IS NULL THEN
    RAISE EXCEPTION 'Niente da cambiare: scegli la funzione o la percentuale nuova';
  END IF;
  IF p_percentuale IS NOT NULL AND NOT (p_percentuale > 0 AND p_percentuale <= 1) THEN
    RAISE EXCEPTION 'Percentuale non valida';
  END IF;
  PERFORM _impiego_applica();
  PERFORM pg_advisory_xact_lock(hashtext('collab_impiego_storico'));
  SELECT * INTO v_c FROM collaboratori WHERE id = p_collaboratore_id FOR UPDATE;
  IF v_c.data_assunzione IS NOT NULL AND p_data <= v_c.data_assunzione THEN
    RAISE EXCEPTION 'La data e prima dell inizio del contratto (%)', to_char(v_c.data_assunzione, 'DD.MM.YYYY');
  END IF;
  IF v_c.data_fine_rapporto IS NOT NULL AND p_data > v_c.data_fine_rapporto THEN
    RAISE EXCEPTION 'La data e dopo la fine del contratto (%)', to_char(v_c.data_fine_rapporto, 'DD.MM.YYYY');
  END IF;
  DELETE FROM collab_impiego_storico
   WHERE collaboratore_id = p_collaboratore_id AND NOT applicato AND valido_dal IN (p_data, p_data_prima);
  FOREACH v_campo IN ARRAY ARRAY['funzione', 'percentuale'] LOOP
    v_val := CASE v_campo WHEN 'funzione' THEN upper(btrim(p_funzione)) ELSE trim_scale(p_percentuale)::text END;
    IF v_val IS NULL THEN CONTINUE; END IF;
    SELECT max(valido_dal) INTO v_ult FROM collab_impiego_storico
     WHERE collaboratore_id = p_collaboratore_id AND campo = v_campo AND applicato;
    IF v_ult IS NOT NULL AND p_data <= v_ult THEN
      RAISE EXCEPTION 'C e gia un cambio dal %: la data nuova deve essere dopo', to_char(v_ult, 'DD.MM.YYYY');
    END IF;
    -- il valore in vigore il giorno prima: ultimo cambio in programma prima della data, o la scheda
    SELECT valore INTO v_ora FROM collab_impiego_storico
     WHERE collaboratore_id = p_collaboratore_id AND campo = v_campo AND NOT applicato AND valido_dal < p_data
     ORDER BY valido_dal DESC LIMIT 1;
    IF NOT FOUND THEN
      v_ora := CASE v_campo WHEN 'funzione' THEN COALESCE(v_c.funzione, '')
                            ELSE trim_scale(COALESCE(v_c.percentuale, 1))::text END;
    END IF;
    IF v_ora = v_val THEN CONTINUE; END IF; -- quel dato resta uguale
    INSERT INTO collab_impiego_storico (collaboratore_id, campo, valore, valido_dal, operatore)
    VALUES (p_collaboratore_id, v_campo, v_val, p_data, v_op);
    v_det := v_det || CASE WHEN v_det = '' THEN '' ELSE ', ' END || v_campo || ' '
      || CASE v_campo WHEN 'funzione' THEN COALESCE(NULLIF(v_ora, ''), 'nessuna') || ' -> ' || COALESCE(NULLIF(v_val, ''), 'nessuna')
         ELSE trim_scale(round(v_ora::numeric * 100, 1)) || '% -> ' || trim_scale(round(v_val::numeric * 100, 1)) || '%' END;
  END LOOP;
  IF v_det = '' THEN
    RAISE EXCEPTION 'Niente da cambiare: quel giorno funzione e percentuale sono gia cosi';
  END IF;
  INSERT INTO log_attivita (operatore, azione, dettaglio, reparto_dip)
  VALUES (v_op, 'Impiego da una data', v_c.nome || ': dal ' || to_char(p_data, 'DD.MM.YYYY') || ' ' || v_det, v_c.reparto_dip);
  PERFORM _impiego_applica(); -- data di oggi o passata: vale subito
  RETURN leggi_impiego_storico(p_token);
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.impiego_programma(text, bigint, date, text, numeric, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.impiego_programma(text, bigint, date, text, numeric, date) TO anon, authenticated, service_role;

-- ANNULLA i cambi di quella data. In programma: si tolgono. Gia in vigore: solo l ultimo, la
-- scheda torna al valore di prima.
CREATE OR REPLACE FUNCTION public.impiego_annulla(p_token text, p_collaboratore_id bigint, p_data date)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public, extensions
AS $function$
DECLARE
  v_op TEXT := _impiego_controlla(p_token, p_collaboratore_id);
  v_c RECORD;
  r RECORD;
  v_ora TEXT;
  v_n INT := 0;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('collab_impiego_storico'));
  SELECT * INTO v_c FROM collaboratori WHERE id = p_collaboratore_id FOR UPDATE;
  FOR r IN SELECT * FROM collab_impiego_storico WHERE collaboratore_id = p_collaboratore_id AND valido_dal = p_data LOOP
    IF r.applicato THEN
      IF EXISTS (SELECT 1 FROM collab_impiego_storico WHERE collaboratore_id = p_collaboratore_id
                  AND campo = r.campo AND applicato AND valido_dal > p_data) THEN
        RAISE EXCEPTION 'Dopo questo c e un altro cambio gia in vigore: annulla prima quello';
      END IF;
      v_ora := CASE r.campo WHEN 'funzione' THEN COALESCE(v_c.funzione, '')
                            ELSE trim_scale(COALESCE(v_c.percentuale, 1))::text END;
      IF v_ora <> r.valore THEN
        RAISE EXCEPTION 'Dopo questo cambio la scheda e stata corretta: scrivi il valore giusto nella scheda';
      END IF;
      IF r.campo = 'funzione' THEN
        UPDATE collaboratori SET funzione = NULLIF(r.valore_prima, '') WHERE id = p_collaboratore_id;
      ELSE
        UPDATE collaboratori SET percentuale = r.valore_prima::numeric WHERE id = p_collaboratore_id;
      END IF;
      INSERT INTO hr_eventi (collaboratore, tipo, descrizione, data_evento, operatore, reparto_dip)
      VALUES (v_c.nome, 'nota', 'Annullato il cambio di ' || r.campo || ' dal ' || to_char(p_data, 'DD.MM.YYYY'),
              (now() AT TIME ZONE 'Europe/Zurich')::date, v_op, COALESCE(v_c.reparto_dip, 'slots'));
    END IF;
    DELETE FROM collab_impiego_storico WHERE id = r.id;
    v_n := v_n + 1;
  END LOOP;
  IF v_n = 0 THEN RAISE EXCEPTION 'Questo cambio non c e piu: ricarica la scheda'; END IF;
  INSERT INTO log_attivita (operatore, azione, dettaglio, reparto_dip)
  VALUES (v_op, 'Impiego da una data annullato', v_c.nome || ': cambio dal ' || to_char(p_data, 'DD.MM.YYYY'), v_c.reparto_dip);
  RETURN leggi_impiego_storico(p_token);
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.impiego_annulla(text, bigint, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.impiego_annulla(text, bigint, date) TO anon, authenticated, service_role;

-- UNIRE DUE SCHEDE: identica, piu i cambi con data
CREATE OR REPLACE FUNCTION public.collaboratori_unisci(p_token text, p_tieni bigint, p_togli bigint, p_firma text, p_completa boolean DEFAULT false, p_conferma_doppie boolean DEFAULT false)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_op TEXT;
  v_calc JSONB;
  v_tn TEXT;
  v_xn TEXT;
  v_scheda JSONB;
  r RECORD;
  v_on TEXT;
  v_righe JSONB;
  v_tolte JSONB := '{}'::jsonb;
  v_spost JSONB := '{}'::jsonb;
  v_n INT;
  v_ndop INT := 0;
  v_c JSONB;
  v_completati TEXT[] := ARRAY[]::text[];
  v_txt TEXT;
  v_j JSONB;
  v_det TEXT;
  v_cid BIGINT;
BEGIN
  IF NOT _verify_admin_session(COALESCE(p_token, '')) THEN
    RAISE EXCEPTION 'Unire due schede: solo amministratore';
  END IF;
  v_op := _validate_op_session(p_token);
  -- le due schede ferme fino alla fine (un altro PC non le cambia a meta)
  PERFORM 1 FROM collaboratori WHERE id IN (p_tieni, p_togli) ORDER BY id FOR UPDATE;
  v_calc := _collab_unisci_calcola(p_tieni, p_togli);
  IF COALESCE(p_firma, '') <> (v_calc ->> 'firma') THEN
    RAISE EXCEPTION 'Nel frattempo i dati delle due schede sono cambiati: rifai l anteprima (niente e stato unito)';
  END IF;
  SELECT COALESCE(sum((e.value ->> 'doppie')::int), 0) INTO v_ndop FROM jsonb_each(v_calc -> 'tabelle') e;
  IF v_ndop > 0 AND NOT p_conferma_doppie THEN
    RAISE EXCEPTION 'Ci sono % righe doppie: conferma che resta quella della scheda da tenere', v_ndop;
  END IF;
  v_tn := v_calc #>> '{tieni,nome}';
  v_xn := v_calc #>> '{togli,nome}';
  SELECT to_jsonb(c) INTO v_scheda FROM collaboratori c WHERE c.id = p_togli;
  PERFORM set_config('diario.operatore', COALESCE(v_op, 'Admin'), true);

  -- 1. CAMPI VUOTI della scheda da tenere (solo se richiesto; quelli pieni non si toccano)
  IF p_completa THEN
    FOR v_c IN SELECT x FROM jsonb_array_elements(v_calc -> 'campi') x WHERE x ->> 'azione' = 'completa' LOOP
      EXECUTE format('UPDATE collaboratori SET %1$I = (SELECT %1$I FROM collaboratori WHERE id = $2) WHERE id = $1',
                     v_c ->> 'campo') USING p_tieni, p_togli;
      v_completati := v_completati || (v_c ->> 'campo');
    END LOOP;
  END IF;

  -- 2. STORICO prima del piano: la storia della scheda tolta passa a quella tenuta; le celle
  --    doppie tolte qui sotto restano nello storico con il nome di prima
  UPDATE piano_storico SET collaboratore = v_tn WHERE collaboratore = v_xn;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_spost := v_spost || jsonb_build_object('piano_storico', v_n);
  UPDATE collab_scelte_storico SET collaboratore = v_tn, collaboratore_id = p_tieni WHERE collaboratore_id = p_togli OR collaboratore = v_xn;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_spost := v_spost || jsonb_build_object('collab_scelte_storico', v_n);
  -- 20260938_a: funzione e percentuale da una data; se la scheda tenuta ha gia i suoi cambi restano quelli
  IF NOT EXISTS (SELECT 1 FROM collab_impiego_storico WHERE collaboratore_id = p_tieni) THEN
    UPDATE collab_impiego_storico SET collaboratore_id = p_tieni WHERE collaboratore_id = p_togli;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_spost := v_spost || jsonb_build_object('collab_impiego_storico', v_n);
  END IF;

  -- 3. TABELLE: le righe doppie della scheda tolta vanno nel Cestino con la scheda (non si
  --    sovrascrive quella tenuta), le altre passano alla scheda tenuta
  FOR r IN SELECT * FROM _collab_unisci_tabelle() WHERE tab NOT IN ('piano_storico', 'collab_scelte_storico') LOOP
    IF r.chiavi IS NOT NULL THEN
      v_on := (SELECT string_agg(format('k.%1$I IS NOT DISTINCT FROM x.%1$I', c), ' AND ') FROM unnest(r.chiavi) c);
      EXECUTE format($q$
        WITH d AS (DELETE FROM %1$I x USING %1$I k
                    WHERE x.collaboratore = $2 AND k.collaboratore = $1 AND %2$s %3$s
                    RETURNING to_jsonb(x) AS riga)
        SELECT COALESCE(jsonb_agg(riga ORDER BY (riga ->> 'id')::bigint), '[]'::jsonb) FROM d$q$, r.tab, v_on, r.extra)
        INTO v_righe USING v_tn, v_xn;
      IF jsonb_array_length(v_righe) > 0 THEN v_tolte := v_tolte || jsonb_build_object(r.tab, v_righe); END IF;
    END IF;
    EXECUTE format('UPDATE %I SET collaboratore = $1 WHERE collaboratore = $2', r.tab) USING v_tn, v_xn;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    IF v_n > 0 THEN v_spost := v_spost || jsonb_build_object(r.tab, v_n); END IF;
  END LOOP;
  UPDATE registrazioni SET nome = v_tn WHERE nome = v_xn;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  IF v_n > 0 THEN v_spost := v_spost || jsonb_build_object('registrazioni', v_n); END IF;
  UPDATE punti_eventi SET rif_assente = v_tn WHERE rif_assente = v_xn;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  IF v_n > 0 THEN v_spost := v_spost || jsonb_build_object('punti_eventi.rif_assente', v_n); END IF;
  -- 20260931_d (L2): anche le proposte di punti passano alla scheda tenuta
  UPDATE punti_proposte SET collaboratore = v_tn WHERE lower(btrim(collaboratore)) = lower(btrim(v_xn));
  GET DIAGNOSTICS v_n = ROW_COUNT;
  IF v_n > 0 THEN v_spost := v_spost || jsonb_build_object('punti_proposte', v_n); END IF;
  UPDATE punti_proposte SET rif_assente = v_tn WHERE lower(btrim(rif_assente)) = lower(btrim(v_xn));
  GET DIAGNOSTICS v_n = ROW_COUNT;
  IF v_n > 0 THEN v_spost := v_spost || jsonb_build_object('punti_proposte.rif_assente', v_n); END IF;

  -- 4. PREFERENZE E PERMESSI: impostazioni, regole del piano, briefing da oggi in poi
  BEGIN
    SELECT valore INTO v_txt FROM impostazioni WHERE chiave = 'piano_ordine_collab';
    v_j := v_txt::jsonb;
  EXCEPTION WHEN others THEN v_j := NULL;
  END;
  IF jsonb_typeof(v_j) = 'object' AND EXISTS (SELECT 1 FROM jsonb_each(v_j) e
                                                WHERE jsonb_typeof(e.value) = 'array' AND e.value ? v_xn) THEN
    SELECT jsonb_object_agg(e.key, CASE WHEN jsonb_typeof(e.value) = 'array' AND e.value ? v_xn THEN
             (SELECT COALESCE(jsonb_agg(to_jsonb(n) ORDER BY pos), '[]'::jsonb)
                FROM (SELECT n, min(o) AS pos
                        FROM (SELECT CASE WHEN a.v = v_xn THEN v_tn ELSE a.v END AS n, a.o
                                FROM jsonb_array_elements_text(e.value) WITH ORDINALITY a(v, o)) s
                       GROUP BY n) t)
           ELSE e.value END)
      INTO v_j FROM jsonb_each(v_j) e;
    UPDATE impostazioni SET valore = v_j::text WHERE chiave = 'piano_ordine_collab';
  END IF;
  BEGIN
    SELECT valore INTO v_txt FROM impostazioni WHERE chiave = 'giubileo_notificati';
    v_j := v_txt::jsonb;
  EXCEPTION WHEN others THEN v_j := NULL;
  END;
  IF jsonb_typeof(v_j) = 'array' AND EXISTS (SELECT 1 FROM jsonb_array_elements_text(v_j) a WHERE a LIKE v_xn || '|%') THEN
    SELECT COALESCE(jsonb_agg(to_jsonb(n) ORDER BY pos), '[]'::jsonb) INTO v_j
      FROM (SELECT n, min(o) AS pos
              FROM (SELECT CASE WHEN a.v LIKE v_xn || '|%' THEN v_tn || substr(a.v, length(v_xn) + 1) ELSE a.v END AS n, a.o
                      FROM jsonb_array_elements_text(v_j) WITH ORDINALITY a(v, o)) s
             GROUP BY n) t;
    UPDATE impostazioni SET valore = v_j::text WHERE chiave = 'giubileo_notificati';
  END IF;
  BEGIN
    SELECT valore INTO v_txt FROM impostazioni WHERE chiave = 'piano_vacanze_ok';
    v_j := v_txt::jsonb;
  EXCEPTION WHEN others THEN v_j := NULL;
  END;
  IF jsonb_typeof(v_j) = 'object' AND EXISTS (SELECT 1 FROM jsonb_object_keys(v_j) k WHERE k LIKE v_xn || '|%') THEN
    -- a pari chiave vale quella della scheda tenuta (aggregata per ultima)
    SELECT jsonb_object_agg(CASE WHEN e.key LIKE v_xn || '|%' THEN v_tn || substr(e.key, length(v_xn) + 1) ELSE e.key END,
                            e.value ORDER BY (e.key LIKE v_xn || '|%') DESC)
      INTO v_j FROM jsonb_each(v_j) e;
    UPDATE impostazioni SET valore = v_j::text WHERE chiave = 'piano_vacanze_ok';
  END IF;
  UPDATE piano_regole_gruppo g
     SET valore = CASE WHEN lower(g.tipo_regola) = 'coordinatori'
                       THEN substring(g.valore FROM '^(.*\|)') || _collab_unisci_lista(substring(g.valore FROM '([^|]*)$'), v_xn, v_tn)
                       ELSE substring(g.valore FROM '^([^:]*:)') || _collab_unisci_lista(substring(g.valore FROM ':(.*)$'), v_xn, v_tn) END
   WHERE lower(COALESCE(g.tipo_regola, '')) IN ('coordinatori', 'turni_solo_collaboratori')
     AND ((lower(g.tipo_regola) = 'coordinatori' AND g.valore ~ '\|')
          OR (lower(g.tipo_regola) = 'turni_solo_collaboratori' AND g.valore ~ ':'))
     AND EXISTS (SELECT 1 FROM unnest(string_to_array(regexp_replace(COALESCE(g.valore, ''), '^.*[|:]', ''), ';')) t
                  WHERE lower(btrim(t)) = lower(v_xn));
  UPDATE piano_briefing b
     SET contenuto = jsonb_set(b.contenuto, '{righe}',
           (SELECT jsonb_agg(CASE WHEN e ->> 'nomeFull' = v_xn
                                  THEN e || jsonb_build_object('nomeFull', v_tn)
                                         || CASE WHEN e ->> 'nome' = _collab_breve(v_xn)
                                                 THEN jsonb_build_object('nome', _collab_breve(v_tn)) ELSE '{}'::jsonb END
                                  ELSE e END ORDER BY o)
              FROM jsonb_array_elements(b.contenuto -> 'righe') WITH ORDINALITY a(e, o)))
   WHERE b.data >= (now() AT TIME ZONE 'Europe/Zurich')::date
     AND jsonb_typeof(b.contenuto -> 'righe') = 'array'
     AND EXISTS (SELECT 1 FROM jsonb_array_elements(b.contenuto -> 'righe') e WHERE e ->> 'nomeFull' = v_xn);

  -- 5. LA SCHEDA TOLTA nel Cestino (si ripristina da li), poi fuori dall elenco
  INSERT INTO collaboratori_cestino (collaboratore_id, nome, scheda, unito_in, unito_in_id, righe_tolte, riepilogo, eliminato_da)
  VALUES (p_togli, v_xn, v_scheda, v_tn, p_tieni, v_tolte,
          jsonb_build_object('spostate', v_spost, 'campi_completati', to_jsonb(v_completati), 'doppie', v_ndop),
          COALESCE(v_op, 'Admin'))
  RETURNING id INTO v_cid;
  DELETE FROM collaboratori WHERE id = p_togli;

  -- 6. REGISTRO
  SELECT string_agg(e.key || ' ' || e.value, ', ' ORDER BY e.key) INTO v_det FROM jsonb_each_text(v_spost) e WHERE e.value <> '0';
  INSERT INTO log_attivita (operatore, azione, dettaglio, reparto_dip)
  VALUES (COALESCE(v_op, 'Admin'), 'Schede collaboratore unite',
          left('«' || v_xn || '» unita in «' || v_tn || '»: spostate ' || COALESCE(v_det, 'nessuna riga')
               || '; righe doppie nel Cestino ' || v_ndop
               || CASE WHEN cardinality(v_completati) > 0 THEN '; campi completati ' || array_to_string(v_completati, ', ') ELSE '' END
               || ' (Cestino n. ' || v_cid || ')', 2000),
          v_calc #>> '{tieni,reparto_dip}');

  RETURN json_build_object('ok', true, 'tieni', v_tn, 'togli', v_xn, 'spostate', v_spost, 'doppie', v_ndop,
                           'campi_completati', to_jsonb(v_completati), 'cestino_id', v_cid);
END;
$function$;

INSERT INTO public.migrazioni_applicate (nome) VALUES ('20260938_a_impiego_da_data')
ON CONFLICT (nome) DO NOTHING;

COMMIT;

NOTIFY pgrst, 'reload schema';

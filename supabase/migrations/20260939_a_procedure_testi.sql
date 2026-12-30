-- 30/12/2026 · PROCEDURE COMPLETE NEL PROGRAMMA (v495, richiesta del titolare)
-- La ricerca nelle procedure legge i testi interi. Stanno in una tabella chiusa: nessun accesso
-- diretto, solo funzioni con la sessione. Leggono TUTTI gli operatori (decisione del titolare
-- 30/12/2026); carica, sostituisce, toglie e ripristina solo l amministratore, dalle schermate:
-- vale anche sul server interno, senza sviluppatore.
--   procedure_leggi(token)                -> testi in vigore
--   procedure_stato(token)                -> { quante, ultima }: per sapere se rileggere
--   procedure_salva(token, righe)         -> nuove o versioni nuove (la vecchia resta nello storico)
--   procedure_modifica(token, id, dati)   -> titolo e argomenti (le parole con cui si cerca)
--   procedure_storico(token)              -> versioni sostituite o tolte (senza testo)
--   procedure_togli(token, id) / procedure_ripristina(token, id)
-- Idempotente. Nessun effetto finche l amministratore non carica le procedure.

BEGIN;

CREATE TABLE IF NOT EXISTS public.procedure_testi (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  chiave TEXT NOT NULL,
  codice TEXT NOT NULL DEFAULT '',
  titolo TEXT NOT NULL,
  versione TEXT NOT NULL DEFAULT '',
  data_documento DATE,
  testo TEXT NOT NULL,
  temi JSONB NOT NULL DEFAULT '[]'::jsonb,
  priorita NUMERIC NOT NULL DEFAULT 1,
  file TEXT NOT NULL DEFAULT '',
  caricata_da TEXT,
  caricata_il TIMESTAMPTZ NOT NULL DEFAULT now(),
  modificata_il TIMESTAMPTZ NOT NULL DEFAULT now(),
  sostituita_da TEXT,
  sostituita_il TIMESTAMPTZ
);
ALTER TABLE public.procedure_testi ADD COLUMN IF NOT EXISTS modificata_il TIMESTAMPTZ NOT NULL DEFAULT now();
COMMENT ON TABLE public.procedure_testi IS
  'Procedure complete per la ricerca. In vigore = sostituita_il vuota; le altre sono lo storico. Solo con le funzioni procedure_*.';
-- il documento originale (PDF o Word), a parte: si legge solo quando qualcuno lo apre
CREATE TABLE IF NOT EXISTS public.procedure_originali (
  procedura_id BIGINT PRIMARY KEY REFERENCES public.procedure_testi(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  dati TEXT NOT NULL
);
COMMENT ON TABLE public.procedure_originali IS 'Documento originale di ogni procedura (base64). Solo con procedure_originale.';
ALTER TABLE public.procedure_originali ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.procedure_originali FROM PUBLIC, anon, authenticated;
CREATE UNIQUE INDEX IF NOT EXISTS procedure_testi_in_vigore ON public.procedure_testi (chiave) WHERE sostituita_il IS NULL;
ALTER TABLE public.procedure_testi ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.procedure_testi FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.procedure_leggi(p_token text)
 RETURNS json
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
BEGIN
  IF _validate_op_session(p_token) IS NULL THEN
    RAISE EXCEPTION 'Sessione non valida';
  END IF;
  RETURN COALESCE((
    SELECT json_agg(json_build_object(
             'id', p.id, 'chiave', p.chiave, 'codice', p.codice, 'titolo', p.titolo, 'versione', p.versione,
             'data_documento', p.data_documento, 'testo', p.testo, 'temi', p.temi, 'priorita', p.priorita,
             'caricata_il', p.caricata_il, 'modificata_il', p.modificata_il,
             'originale', EXISTS (SELECT 1 FROM procedure_originali o WHERE o.procedura_id = p.id),
             'aggiornata', EXISTS (SELECT 1 FROM procedure_testi v WHERE v.chiave = p.chiave AND v.sostituita_il IS NOT NULL))
           ORDER BY p.chiave)
      FROM procedure_testi p WHERE p.sostituita_il IS NULL), '[]'::json);
END;
$function$;

CREATE OR REPLACE FUNCTION public.procedure_originale(p_token text, p_id bigint)
 RETURNS json
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
BEGIN
  IF _validate_op_session(p_token) IS NULL THEN
    RAISE EXCEPTION 'Sessione non valida';
  END IF;
  RETURN (SELECT json_build_object('nome', o.nome, 'dati', o.dati)
            FROM procedure_originali o JOIN procedure_testi p ON p.id = o.procedura_id
           WHERE o.procedura_id = p_id AND p.sostituita_il IS NULL);
END;
$function$;

CREATE OR REPLACE FUNCTION public.procedure_stato(p_token text)
 RETURNS json
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
BEGIN
  IF _validate_op_session(p_token) IS NULL THEN
    RAISE EXCEPTION 'Sessione non valida';
  END IF;
  RETURN (SELECT json_build_object(
            'quante', count(*) FILTER (WHERE sostituita_il IS NULL),
            'ultima', GREATEST(max(caricata_il), max(modificata_il), max(sostituita_il)))
            FROM procedure_testi);
END;
$function$;

-- righe: [{ chiave, codice, titolo, versione, data_documento, testo, temi?, priorita?, file }]
-- temi e priorita assenti: restano quelli della versione di prima. Tutto o niente.
CREATE OR REPLACE FUNCTION public.procedure_salva(p_token text, p_righe jsonb)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_op TEXT;
  r JSONB;
  v_prima public.procedure_testi%ROWTYPE;
  v_ch TEXT;
  v_testo TEXT;
  v_id BIGINT;
  v_nuove INT := 0;
  v_agg INT := 0;
  v_uguali INT := 0;
  v_elenco TEXT[] := '{}';
  v_ora TIMESTAMPTZ := clock_timestamp();
BEGIN
  IF NOT _verify_admin_session(p_token) THEN
    RAISE EXCEPTION 'Le procedure le aggiorna solo l amministratore';
  END IF;
  v_op := COALESCE(_validate_op_session(p_token), 'Admin');
  IF p_righe IS NULL OR jsonb_typeof(p_righe) <> 'array' OR jsonb_array_length(p_righe) = 0 THEN
    RAISE EXCEPTION 'Nessuna procedura da salvare';
  END IF;
  IF jsonb_array_length(p_righe) > 400 THEN
    RAISE EXCEPTION 'Troppe procedure in una volta (massimo 400)';
  END IF;
  -- due amministratori insieme: uno alla volta
  PERFORM pg_advisory_xact_lock(hashtext('procedure_testi'));
  FOR r IN SELECT * FROM jsonb_array_elements(p_righe) LOOP
    v_ch := upper(btrim(COALESCE(r ->> 'chiave', '')));
    v_testo := COALESCE(r ->> 'testo', '');
    IF v_ch = '' OR length(v_ch) > 120 OR btrim(COALESCE(r ->> 'titolo', '')) = '' THEN
      RAISE EXCEPTION 'Procedura senza numero o senza titolo: %', COALESCE(r ->> 'file', '?');
    END IF;
    IF length(btrim(v_testo)) < 100 THEN
      RAISE EXCEPTION 'Il testo di % e vuoto o troppo corto (documento scansionato?)', v_ch;
    END IF;
    IF length(v_testo) > 600000 THEN
      RAISE EXCEPTION 'Il testo di % e troppo lungo', v_ch;
    END IF;
    SELECT * INTO v_prima FROM procedure_testi WHERE chiave = v_ch AND sostituita_il IS NULL FOR UPDATE;
    -- il confronto fatto a video vale per quella versione: se intanto e cambiata non si sovrascrive
    IF r ? 'atteso' AND COALESCE((r ->> 'atteso')::bigint, 0) <> COALESCE(v_prima.id, 0) THEN
      RAISE EXCEPTION '% e stata aggiornata nel frattempo da un altro amministratore: riapri la pagina e riprova', v_ch;
    END IF;
    IF v_prima.id IS NOT NULL THEN
      IF v_prima.testo = v_testo AND v_prima.versione = COALESCE(r ->> 'versione', '')
         AND v_prima.titolo = btrim(r ->> 'titolo')
         AND v_prima.temi = COALESCE(r -> 'temi', v_prima.temi) THEN
        -- stesso testo: se mancava si aggiunge il documento originale
        IF COALESCE(r ->> 'originale', '') <> '' THEN
          IF length(r ->> 'originale') > 28000000 THEN RAISE EXCEPTION 'Il file di % e troppo grande', v_ch; END IF;
          INSERT INTO procedure_originali (procedura_id, nome, dati)
          VALUES (v_prima.id, left(COALESCE(r ->> 'file', v_ch), 300), r ->> 'originale')
          ON CONFLICT (procedura_id) DO UPDATE SET nome = EXCLUDED.nome, dati = EXCLUDED.dati;
          UPDATE procedure_testi SET modificata_il = v_ora WHERE id = v_prima.id;
        END IF;
        v_uguali := v_uguali + 1;
        CONTINUE;
      END IF;
      UPDATE procedure_testi SET sostituita_da = v_op, sostituita_il = v_ora WHERE id = v_prima.id;
      v_agg := v_agg + 1;
    ELSE
      -- tolta e ricaricata: argomenti e priorita dall ultima versione (il punto solo se il testo e lo stesso)
      SELECT * INTO v_prima FROM procedure_testi WHERE chiave = v_ch ORDER BY sostituita_il DESC NULLS LAST, id DESC LIMIT 1;
      IF v_prima.id IS NOT NULL AND v_prima.testo <> v_testo THEN
        v_prima.temi := COALESCE((SELECT jsonb_agg(jsonb_set(t, '{p}', 'null'::jsonb)) FROM jsonb_array_elements(v_prima.temi) t), '[]'::jsonb);
      END IF;
      v_nuove := v_nuove + 1;
    END IF;
    INSERT INTO procedure_testi (chiave, codice, titolo, versione, data_documento, testo, temi, priorita, file, caricata_da, caricata_il)
    VALUES (v_ch, left(COALESCE(r ->> 'codice', ''), 40), left(btrim(r ->> 'titolo'), 300), left(COALESCE(r ->> 'versione', ''), 40),
            NULLIF(r ->> 'data_documento', '')::date, v_testo,
            CASE WHEN jsonb_typeof(r -> 'temi') = 'array' THEN r -> 'temi' ELSE COALESCE(v_prima.temi, '[]'::jsonb) END,
            COALESCE(NULLIF(r ->> 'priorita', '')::numeric, v_prima.priorita, 1),
            left(COALESCE(r ->> 'file', ''), 300), v_op, v_ora)
    RETURNING id INTO v_id;
    IF COALESCE(r ->> 'originale', '') <> '' THEN
      IF length(r ->> 'originale') > 28000000 THEN RAISE EXCEPTION 'Il file di % e troppo grande', v_ch; END IF;
      INSERT INTO procedure_originali (procedura_id, nome, dati)
      VALUES (v_id, left(COALESCE(r ->> 'file', v_ch), 300), r ->> 'originale');
    END IF;
    v_elenco := v_elenco || (v_ch || CASE WHEN COALESCE(r ->> 'versione', '') <> '' THEN ' v. ' || (r ->> 'versione') ELSE '' END);
  END LOOP;
  IF v_nuove + v_agg > 0 THEN
    INSERT INTO log_attivita (operatore, azione, dettaglio)
    VALUES (v_op, 'Procedure aggiornate',
            left(v_nuove || ' nuove, ' || v_agg || ' aggiornate: ' || array_to_string(v_elenco, ', '), 2000));
  END IF;
  RETURN json_build_object('nuove', v_nuove, 'aggiornate', v_agg, 'uguali', v_uguali);
END;
$function$;

CREATE OR REPLACE FUNCTION public.procedure_modifica(p_token text, p_id bigint, p_dati jsonb)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_op TEXT;
  v_ch TEXT;
BEGIN
  IF NOT _verify_admin_session(p_token) THEN
    RAISE EXCEPTION 'Le procedure le aggiorna solo l amministratore';
  END IF;
  v_op := COALESCE(_validate_op_session(p_token), 'Admin');
  IF p_dati ? 'temi' AND jsonb_typeof(p_dati -> 'temi') <> 'array' THEN
    RAISE EXCEPTION 'Argomenti non validi';
  END IF;
  UPDATE procedure_testi
     SET titolo = COALESCE(NULLIF(left(btrim(p_dati ->> 'titolo'), 300), ''), titolo),
         temi = COALESCE(p_dati -> 'temi', temi),
         modificata_il = clock_timestamp()
   WHERE id = p_id AND sostituita_il IS NULL
     AND (NOT (p_dati ? 'atteso') OR modificata_il = (p_dati ->> 'atteso')::timestamptz)
  RETURNING chiave INTO v_ch;
  IF v_ch IS NULL THEN
    RAISE EXCEPTION 'Procedura non trovata o sostituita nel frattempo: riapri la pagina';
  END IF;
  INSERT INTO log_attivita (operatore, azione, dettaglio) VALUES (v_op, 'Procedura modificata', v_ch || ': titolo o parole di ricerca');
  RETURN json_build_object('ok', true);
END;
$function$;

CREATE OR REPLACE FUNCTION public.procedure_storico(p_token text)
 RETURNS json
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
BEGIN
  IF NOT _verify_admin_session(p_token) THEN
    RAISE EXCEPTION 'Lo storico delle procedure lo vede solo l amministratore';
  END IF;
  RETURN COALESCE((
    SELECT json_agg(json_build_object(
             'id', p.id, 'chiave', p.chiave, 'codice', p.codice, 'titolo', p.titolo, 'versione', p.versione,
             'data_documento', p.data_documento, 'caricata_da', p.caricata_da, 'caricata_il', p.caricata_il,
             'sostituita_da', p.sostituita_da, 'sostituita_il', p.sostituita_il,
             'tolta', NOT EXISTS (SELECT 1 FROM procedure_testi v WHERE v.chiave = p.chiave AND v.sostituita_il IS NULL))
           ORDER BY p.sostituita_il DESC, p.id DESC)
      FROM procedure_testi p WHERE p.sostituita_il IS NOT NULL), '[]'::json);
END;
$function$;

CREATE OR REPLACE FUNCTION public.procedure_togli(p_token text, p_id bigint)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_op TEXT;
  v_ch TEXT;
BEGIN
  IF NOT _verify_admin_session(p_token) THEN
    RAISE EXCEPTION 'Le procedure le aggiorna solo l amministratore';
  END IF;
  v_op := COALESCE(_validate_op_session(p_token), 'Admin');
  UPDATE procedure_testi SET sostituita_da = v_op, sostituita_il = clock_timestamp()
   WHERE id = p_id AND sostituita_il IS NULL RETURNING chiave INTO v_ch;
  IF v_ch IS NULL THEN
    RAISE EXCEPTION 'Procedura gia tolta o sostituita: riapri la pagina';
  END IF;
  INSERT INTO log_attivita (operatore, azione, dettaglio) VALUES (v_op, 'Procedura tolta', v_ch);
  RETURN json_build_object('ok', true);
END;
$function$;

-- una versione dello storico torna in vigore (quella di adesso passa nello storico)
CREATE OR REPLACE FUNCTION public.procedure_ripristina(p_token text, p_id bigint)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_op TEXT;
  v_r public.procedure_testi%ROWTYPE;
BEGIN
  IF NOT _verify_admin_session(p_token) THEN
    RAISE EXCEPTION 'Le procedure le aggiorna solo l amministratore';
  END IF;
  v_op := COALESCE(_validate_op_session(p_token), 'Admin');
  PERFORM pg_advisory_xact_lock(hashtext('procedure_testi'));
  SELECT * INTO v_r FROM procedure_testi WHERE id = p_id AND sostituita_il IS NOT NULL FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Versione non trovata o gia in vigore: riapri la pagina';
  END IF;
  UPDATE procedure_testi SET sostituita_da = v_op, sostituita_il = clock_timestamp()
   WHERE chiave = v_r.chiave AND sostituita_il IS NULL;
  UPDATE procedure_testi SET sostituita_da = NULL, sostituita_il = NULL, modificata_il = clock_timestamp() WHERE id = p_id;
  INSERT INTO log_attivita (operatore, azione, dettaglio)
  VALUES (v_op, 'Procedura ripristinata', v_r.chiave || CASE WHEN v_r.versione <> '' THEN ' v. ' || v_r.versione ELSE '' END);
  RETURN json_build_object('ok', true, 'chiave', v_r.chiave);
END;
$function$;

-- la sessione si controlla dentro: solo le funzioni, mai la tabella
REVOKE ALL ON FUNCTION public.procedure_leggi(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.procedure_leggi(text) TO anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.procedure_originale(text, bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.procedure_originale(text, bigint) TO anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.procedure_stato(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.procedure_stato(text) TO anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.procedure_salva(text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.procedure_salva(text, jsonb) TO anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.procedure_modifica(text, bigint, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.procedure_modifica(text, bigint, jsonb) TO anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.procedure_storico(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.procedure_storico(text) TO anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.procedure_togli(text, bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.procedure_togli(text, bigint) TO anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.procedure_ripristina(text, bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.procedure_ripristina(text, bigint) TO anon, authenticated, service_role;

-- nel backup dal browser (solo amministratore), con lo storico
CREATE OR REPLACE FUNCTION public.leggi_backup_extra(p_token text, p_tabella text, p_dal timestamp with time zone DEFAULT NULL::timestamp with time zone, p_limit integer DEFAULT 5000, p_offset integer DEFAULT 0)
 RETURNS json
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_out JSON;
  v_lim INT := GREATEST(1, LEAST(COALESCE(p_limit, 5000), 10000));
  v_off INT := GREATEST(0, COALESCE(p_offset, 0));
BEGIN
  IF NOT _verify_admin_session(p_token) THEN
    RAISE EXCEPTION 'Backup riservato all amministratore';
  END IF;
  IF p_tabella = 'piano_storico' THEN
    -- dalle versioni piu recenti (il programma si ferma al suo tetto di righe)
    SELECT COALESCE(json_agg(x ORDER BY x.id DESC), '[]'::json) INTO v_out FROM (
      SELECT * FROM piano_storico WHERE p_dal IS NULL OR quando >= p_dal ORDER BY id DESC LIMIT v_lim OFFSET v_off) x;
  ELSIF p_tabella = 'piano_auto_esecuzioni' THEN
    SELECT COALESCE(json_agg(x ORDER BY x.id), '[]'::json) INTO v_out FROM (
      SELECT id, reparto_dip, mese, stato, avviata_da, scade, iniziata, finita, tentativi, esito
        FROM piano_auto_esecuzioni WHERE p_dal IS NULL OR iniziata >= p_dal ORDER BY id LIMIT v_lim OFFSET v_off) x;
  -- 20260937_d: intere, il programma le chiede senza data
  ELSIF p_tabella IN ('collaboratori_cestino', 'punti_proposte', 'modelli_documenti_versioni', 'procedure_testi') THEN
    EXECUTE format('SELECT COALESCE(json_agg(x ORDER BY x.id), ''[]''::json) FROM (
      SELECT * FROM %I ORDER BY id LIMIT %s OFFSET %s) x', p_tabella, v_lim, v_off) INTO v_out;
  ELSE
    RAISE EXCEPTION 'Tabella non consentita: %', p_tabella;
  END IF;
  RETURN v_out;
END;
$function$;

INSERT INTO public.migrazioni_applicate (nome) VALUES ('20260939_a_procedure_testi')
ON CONFLICT (nome) DO NOTHING;

COMMIT;

NOTIFY pgrst, 'reload schema';

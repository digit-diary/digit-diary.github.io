-- 22/12/2026 · VACANZE: PIU PERIODI NELLA STESSA SETTIMANA, SCRITTURE TUTTO O NIENTE.
-- Difetto (controllo del 22/12/2026): vacanza da lunedi a domenica, malattia da mercoledi a
-- giovedi. Con «Sposta la vacanza» la settimana va divisa in due periodi (lun-mar e ven-dom) ma
-- la tabella ne ammetteva uno solo per persona, settimana e anno: il secondo era rifiutato a
-- meta lavoro e i giorni restanti, con quelli da spostare, andavano persi.
--   1) piano_vacanze: la stessa persona puo avere piu periodi nella stessa settimana, purche con
--      un inizio diverso (dal vuoto = dal lunedi). Due righe uguali restano impossibili.
--   2) piano_vacanze_scrivi: piu cambiamenti in una sola operazione (o tutti o nessuno), con il
--      controllo che le righe siano ancora come le vede chi scrive (due PC). Permessi e settori:
--      quelli di sempre, passa da secure_delete / secure_update / secure_insert.
-- Nessun dato cambia. Idempotente. Dopo 20260936_a_controllo_dicembre.sql.

BEGIN;

ALTER TABLE public.piano_vacanze DROP CONSTRAINT IF EXISTS piano_vacanze_collaboratore_settimana_anno_key;
CREATE UNIQUE INDEX IF NOT EXISTS piano_vacanze_periodo_key
  ON public.piano_vacanze (collaboratore, anno, settimana, (COALESCE(dal, DATE '0001-01-01')));

-- p_ops: [{ "op": "togli",    "id": 1, "atteso": {...} },
--         { "op": "cambia",   "id": 2, "atteso": {...}, "dati": {...} },
--         { "op": "aggiungi", "dati": {...} }]
-- Prima le righe tolte, poi le cambiate, poi le nuove. Ritorna { tolte, cambiate, aggiunte }.
CREATE OR REPLACE FUNCTION public.piano_vacanze_scrivi(p_token text, p_ops jsonb)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
 SET standard_conforming_strings TO 'on'
AS $function$
DECLARE
  v_tipo TEXT;
  v_op JSONB;
  v_id BIGINT;
  v_riga JSONB;
  v_k TEXT;
  v_out JSONB := '[]'::jsonb;
  v_tolte INT := 0;
  v_cambiate INT := 0;
BEGIN
  IF _validate_op_session(p_token) IS NULL THEN
    RAISE EXCEPTION 'Sessione non valida';
  END IF;
  IF jsonb_typeof(COALESCE(p_ops, 'null'::jsonb)) <> 'array' OR jsonb_array_length(p_ops) > 500 THEN
    RAISE EXCEPTION 'Righe non valide (max 500)';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_ops) x
              WHERE COALESCE(x ->> 'op', '') NOT IN ('togli', 'cambia', 'aggiungi')) THEN
    RAISE EXCEPTION 'Operazione non valida';
  END IF;
  FOREACH v_tipo IN ARRAY ARRAY['togli', 'cambia', 'aggiungi'] LOOP
    FOR v_op IN SELECT x FROM jsonb_array_elements(p_ops) WITH ORDINALITY t(x, n) WHERE x ->> 'op' = v_tipo ORDER BY n
    LOOP
      IF v_tipo = 'aggiungi' THEN
        v_out := v_out || jsonb_build_array(secure_insert(p_token, 'piano_vacanze', v_op -> 'dati')::jsonb);
        CONTINUE;
      END IF;
      v_id := (v_op ->> 'id')::bigint;
      SELECT to_jsonb(v) INTO v_riga FROM piano_vacanze v WHERE v.id = v_id FOR UPDATE;
      IF v_riga IS NULL THEN
        RAISE EXCEPTION 'Vacanza cambiata da un collega nel frattempo: niente e stato scritto';
      END IF;
      IF jsonb_typeof(v_op -> 'atteso') = 'object' THEN
        FOR v_k IN SELECT jsonb_object_keys(v_op -> 'atteso') LOOP
          IF COALESCE(v_riga ->> v_k, '') <> COALESCE(v_op -> 'atteso' ->> v_k, '') THEN
            RAISE EXCEPTION 'Vacanza cambiata da un collega nel frattempo: niente e stato scritto';
          END IF;
        END LOOP;
      END IF;
      IF v_tipo = 'togli' THEN
        PERFORM secure_delete(p_token, 'piano_vacanze', 'id = ' || quote_literal(v_id));
        IF EXISTS (SELECT 1 FROM piano_vacanze WHERE id = v_id) THEN
          RAISE EXCEPTION 'Permesso mancante: vacanza non tolta';
        END IF;
        v_tolte := v_tolte + 1;
      ELSE
        PERFORM secure_update(p_token, 'piano_vacanze', 'id = ' || quote_literal(v_id), v_op -> 'dati');
        v_cambiate := v_cambiate + 1;
      END IF;
    END LOOP;
  END LOOP;
  RETURN json_build_object('tolte', v_tolte, 'cambiate', v_cambiate, 'aggiunte', v_out);
END;
$function$;

REVOKE ALL ON FUNCTION public.piano_vacanze_scrivi(text, jsonb) FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    GRANT EXECUTE ON FUNCTION public.piano_vacanze_scrivi(text, jsonb) TO anon, authenticated, service_role;
  END IF;
END $$;

--   3) unione di due collaboratori: due vacanze della stessa settimana sono «doppie» (se ne tiene
--      una) solo se hanno giorni in comune. Prima bastava la settimana: con lun-mar in tutte e due
--      le schede si perdeva anche ven-dom della scheda tolta.
CREATE OR REPLACE FUNCTION public._collab_unisci_tabelle()
 RETURNS TABLE(tab text, gruppo text, chiavi text[], extra text)
 LANGUAGE sql
 IMMUTABLE
AS $function$
  VALUES ('piano', 'piano', ARRAY['data'], ''),
         ('piano_timbrature', 'piano', ARRAY['data'], ''),
         ('piano_vacanze', 'piano', ARRAY['settimana', 'anno'],
          ' AND COALESCE(k.dal, DATE ''0001-01-01'') <= COALESCE(x.al, DATE ''9999-12-31'')'
          || ' AND COALESCE(x.dal, DATE ''0001-01-01'') <= COALESCE(k.al, DATE ''9999-12-31'')'),
         ('piano_ore_mese', 'piano', ARRAY['anno_mese'], ''),
         ('piano_recupero_ore', 'piano', ARRAY['data'], ''),
         ('piano_saldo_iniziale', 'piano', ARRAY['reparto_dip', 'anno'], ''),
         ('piano_cgf_riporto', 'piano', ARRAY['reparto_dip', 'anno'], ''),
         ('collab_congedi_np', 'piano', NULL::text[], ''),
         ('moduli', 'moduli', NULL::text[], ''),
         ('punti_eventi', 'punti', NULL::text[], ''),
         ('hr_eventi', 'hr', NULL::text[], ''),
         ('hr_allegati', 'hr', NULL::text[], ''),
         ('valutazioni', 'hr', ARRAY['anno', 'tipo', 'reparto_dip'], ' AND k.eliminato IS NOT TRUE AND x.eliminato IS NOT TRUE'),
         ('piano_storico', 'storico', NULL::text[], ''),
         ('collab_scelte_storico', 'storico', NULL::text[], '')
$function$;

INSERT INTO public.migrazioni_applicate (nome) VALUES ('20260937_b_vacanze_periodi')
ON CONFLICT (nome) DO NOTHING;

COMMIT;

NOTIFY pgrst, 'reload schema';

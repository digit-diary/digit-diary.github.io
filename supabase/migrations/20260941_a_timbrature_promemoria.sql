-- 1) TIMBRATURE: piu entrate e uscite nello stesso giorno (la pausa pranzo si timbra). Prima il
--    database ne teneva una sola al giorno e il pomeriggio andava perso. Resta il blocco dei
--    doppioni: stessa persona, stesso giorno, stessa ora di entrata.
-- 2) unione di due collaboratori: doppia solo la timbratura con la stessa entrata.
-- 3) PROMEMORIA ripetitivi: quello di ogni anno segnato fatto in anticipo aveva il prossimo oltre
--    400 giorni e il database lo rifiutava. Ora fino a 800.
BEGIN;

ALTER TABLE public.piano_timbrature DROP CONSTRAINT IF EXISTS piano_timbrature_collaboratore_data_key;
CREATE UNIQUE INDEX IF NOT EXISTS piano_timbrature_intervallo_key
  ON public.piano_timbrature (collaboratore, data, COALESCE(ora_entrata, ''));

CREATE OR REPLACE FUNCTION public._collab_unisci_tabelle()
 RETURNS TABLE(tab text, gruppo text, chiavi text[], extra text)
 LANGUAGE sql
 IMMUTABLE
AS $function$
  VALUES ('piano', 'piano', ARRAY['data'], ''),
         ('piano_timbrature', 'piano', ARRAY['data', 'ora_entrata'], ''),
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

CREATE OR REPLACE FUNCTION public.promemoria_ripeti(p_token text, p_id bigint, p_data date, p_azione text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_op TEXT := _validate_op_session(p_token);
  v_admin BOOLEAN;
  v_ok BOOLEAN;
  s promemoria%ROWTYPE;
  v_riga JSON;
  v_n INT;
  v_oggi DATE := (now() AT TIME ZONE 'Europe/Zurich')::date;
BEGIN
  IF v_op IS NULL THEN
    RAISE EXCEPTION 'Sessione non valida';
  END IF;
  v_admin := COALESCE((SELECT is_admin FROM operator_sessions WHERE token = p_token), false);
  SELECT * INTO s FROM promemoria WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Promemoria non trovato';
  END IF;
  IF NOT v_admin THEN
    EXECUTE 'SELECT EXISTS (SELECT 1 FROM promemoria WHERE id = $1' || _ambito_promemoria(p_token, v_op) || ')' INTO v_ok USING p_id;
    IF NOT v_ok THEN
      RAISE EXCEPTION 'Permesso mancante: promemoria non tuo';
    END IF;
  END IF;
  IF lower(COALESCE(p_azione, '')) = 'togli' THEN
    DELETE FROM promemoria WHERE ripetuto_da = p_id AND completata IS NOT TRUE;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    RETURN json_build_object('tolti', v_n);
  END IF;
  IF lower(COALESCE(p_azione, '')) <> 'crea' THEN
    RAISE EXCEPTION 'Azione non valida';
  END IF;
  IF s.completata IS NOT TRUE OR NULLIF(btrim(COALESCE(s.ripetizione, '')), '') IS NULL THEN
    RAISE EXCEPTION 'Il promemoria non e fatto o non si ripete';
  END IF;
  IF p_data IS NULL OR p_data <= s.data_scadenza OR p_data < v_oggi - 1 OR p_data > v_oggi + 800 THEN
    RAISE EXCEPTION 'Data della ripetizione non valida';
  END IF;
  SELECT row_to_json(x.*) INTO v_riga FROM promemoria x
   WHERE x.titolo = s.titolo AND x.ripetizione = s.ripetizione AND x.completata IS NOT TRUE
     AND x.data_scadenza >= p_data AND x.reparto_dip IS NOT DISTINCT FROM s.reparto_dip
     AND x.assegnato_a IS NOT DISTINCT FROM s.assegnato_a
   ORDER BY x.data_scadenza LIMIT 1;
  IF v_riga IS NOT NULL THEN
    RETURN json_build_object('gia', v_riga);
  END IF;
  INSERT INTO promemoria (titolo, descrizione, data_scadenza, assegnato_a, creato_da, ripetizione, reparto_dip, ripetuto_da)
  VALUES (s.titolo, s.descrizione, p_data, s.assegnato_a, s.creato_da, s.ripetizione, s.reparto_dip, p_id)
  RETURNING row_to_json(promemoria.*) INTO v_riga;
  RETURN json_build_object('nuovo', v_riga);
END;
$function$;
INSERT INTO public.migrazioni_applicate (nome) VALUES ('20260941_a_timbrature_promemoria')
ON CONFLICT (nome) DO NOTHING;

COMMIT;

NOTIFY pgrst, 'reload schema';

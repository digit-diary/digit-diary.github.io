-- 22/12/2026 · BACKUP DAL BROWSER COMPLETO: mancavano le schede dei collaboratori uniti (Cestino),
-- le proposte di punti e le versioni dei modelli dei documenti, tabelle che il programma non legge
-- con la lettura generica. leggi_backup_extra (solo amministratore) ora le da intere.
-- Idempotente. Il resto della funzione e identico.

BEGIN;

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
  ELSIF p_tabella IN ('collaboratori_cestino', 'punti_proposte', 'modelli_documenti_versioni') THEN
    EXECUTE format('SELECT COALESCE(json_agg(x ORDER BY x.id), ''[]''::json) FROM (
      SELECT * FROM %I ORDER BY id LIMIT %s OFFSET %s) x', p_tabella, v_lim, v_off) INTO v_out;
  ELSE
    RAISE EXCEPTION 'Tabella non consentita: %', p_tabella;
  END IF;
  RETURN v_out;
END;
$function$;

INSERT INTO public.migrazioni_applicate (nome) VALUES ('20260937_d_backup_tabelle')
ON CONFLICT (nome) DO NOTHING;

COMMIT;

NOTIFY pgrst, 'reload schema';

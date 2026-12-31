-- 31/12/2026 · IL PROGRAMMA IMPARA DALLE CORREZIONI A MANO (richiesta del titolare).
--  piano_correzioni(token, settore, da, a): per ogni cella del periodo l ultima sigla messa dal
--  programma (bozza, Migliora) e quella che c e adesso, solo se una persona l ha cambiata a mano.
--  Restano fuori le celle cambiate per altri motivi: coperture, malattie, cambi fra colleghi,
--  giorni bloccati con un motivo. Sola lettura, solo l amministratore. Nessuna tabella nuova.
--  Idempotente. Dopo 20260941_a_timbrature_promemoria.sql.

BEGIN;

CREATE OR REPLACE FUNCTION public.piano_correzioni(p_token text, p_reparto text, p_da date, p_a date)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_out JSON;
BEGIN
  IF _validate_op_session(p_token) IS NULL THEN
    RAISE EXCEPTION 'Sessione non valida';
  END IF;
  IF NOT _sessione_admin(p_token) THEN
    RAISE EXCEPTION 'Permesso mancante: solo l amministratore';
  END IF;
  SELECT COALESCE(json_agg(x ORDER BY x.data, x.collaboratore), '[]'::json) INTO v_out FROM (
    SELECT p.collaboratore, p.data, u.codice AS da, p.codice AS a, p.operatore
      FROM piano p
      JOIN LATERAL (
        SELECT s.dopo ->> 'codice' AS codice
          FROM piano_storico s
         WHERE s.collaboratore = p.collaboratore AND s.data = p.data AND s.reparto_dip = p.reparto_dip
           AND s.dopo ->> 'generato' = 'true'
         ORDER BY s.id DESC
         LIMIT 1
      ) u ON TRUE
     WHERE p.reparto_dip = p_reparto AND p.data BETWEEN p_da AND p_a
       AND p.generato IS NOT TRUE
       AND upper(COALESCE(u.codice, '')) <> upper(p.codice)
       AND COALESCE(u.codice, '') <> ''
       AND p.motivo_blocco IS NULL AND p.prima_malattia IS NULL
       AND COALESCE(p.commento, '') !~* '(^|· )(ex |era vuota)|copre |coperto da|copertura|malatt|cambio con|cambio per|non disponibile|corso'
     LIMIT 20000
  ) x;
  RETURN v_out;
END;
$function$;
REVOKE ALL ON FUNCTION public.piano_correzioni(text, text, date, date) FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    GRANT EXECUTE ON FUNCTION public.piano_correzioni(text, text, date, date) TO anon, authenticated, service_role;
  END IF;
END
$$;

INSERT INTO public.migrazioni_applicate (nome) VALUES ('20260942_a_correzioni_piano') ON CONFLICT (nome) DO NOTHING;

COMMIT;

NOTIFY pgrst, 'reload schema';

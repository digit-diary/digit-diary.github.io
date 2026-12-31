-- 31/12/2026 · IL PROGRAMMA IMPARA DALLE CORREZIONI A MANO (richiesta del titolare).
--  piano_correzioni(token, settore, da, a): per ogni cella del periodo l ultima sigla messa dal
--  programma (bozza, Migliora) e quella che c e adesso, solo se una persona l ha cambiata a mano.
--  Restano fuori le celle cambiate per altri motivi: coperture, malattie, cambi fra colleghi,
--  formazioni, giorni bloccati con un motivo, import e modifiche di molte celle insieme. Sola lettura, solo l amministratore. Nessuna tabella nuova.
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
  WITH st AS (
    SELECT s.id, s.collaboratore, s.data, s.azione, s.operatore, s.quando,
           s.prima ->> 'codice' AS da, s.dopo ->> 'codice' AS a,
           s.prima ->> 'generato' = 'true' AS g1, s.dopo ->> 'generato' = 'true' AS g2,
           -- molte celle nello stesso minuto: import, incolla, Svuota, non una correzione a mano
           count(*) OVER (PARTITION BY s.operatore, date_trunc('minute', s.quando), s.azione) AS insieme,
           row_number() OVER (PARTITION BY s.collaboratore, s.data ORDER BY s.id DESC) AS n
      FROM piano_storico s
     WHERE s.reparto_dip = p_reparto AND s.data BETWEEN p_da AND p_a
  ), mano AS (
    -- l ultimo passaggio DIRETTO da cella del programma a cella scritta a mano
    SELECT DISTINCT ON (collaboratore, data) *
      FROM st WHERE azione = 'modifica' AND g1 AND NOT COALESCE(g2, false)
     ORDER BY collaboratore, data, id DESC
  ), righe AS (
    SELECT p.collaboratore, p.data, m.da, p.codice AS a, m.operatore
      FROM mano m
      JOIN piano p ON p.collaboratore = m.collaboratore AND p.data = m.data AND p.reparto_dip = p_reparto
     WHERE m.insieme <= 30
       AND p.generato IS NOT TRUE
       AND COALESCE(m.da, '') <> '' AND upper(m.da) <> upper(p.codice)
       AND p.motivo_blocco IS NULL AND p.prima_malattia IS NULL
       AND COALESCE(p.commento, '') !~* '(^|· )(ex |era vuota|formazione )|copre |coperto da|copertura|malatt|cambio con|cambio per|non disponibile|(?<!in )\mcors[oi]\M'
       -- cancellata e riscritta dopo (Svuota, import): non e piu quella correzione
       AND NOT EXISTS (SELECT 1 FROM st x WHERE x.collaboratore = m.collaboratore AND x.data = m.data
                          AND x.id > m.id AND x.azione = 'cancellata')
    UNION ALL
    -- cella del programma svuotata a mano e rimasta vuota: lasciato a casa (come una C)
    SELECT t.collaboratore, t.data, t.da, 'C', t.operatore
      FROM st t
     WHERE t.n = 1 AND t.azione = 'cancellata' AND t.g1 AND t.insieme <= 30 AND COALESCE(t.da, '') <> ''
       AND NOT EXISTS (SELECT 1 FROM piano p WHERE p.collaboratore = t.collaboratore AND p.data = t.data)
  )
  SELECT COALESCE(json_agg(x ORDER BY x.data, x.collaboratore), '[]'::json) INTO v_out
    FROM (SELECT * FROM righe LIMIT 20000) x;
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

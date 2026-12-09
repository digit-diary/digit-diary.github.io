-- 09/12/2026 · MAISON: BUONI CHE RESTANO E TOTALI DEL MESE SENZA NOMI (decisioni del titolare).
-- Prima: la cancellazione automatica dei Costi Maison (privacy) toglieva le righe intere. I buoni
-- dati «uscivano» dall inventario solo finche c era la riga: cancellata la riga, la giacenza
-- risaliva, il conteggio del mese per cliente tornava a zero (il cliente con «un buono al mese»
-- poteva riceverne un altro) e i totali del mese per la responsabile andavano persi.
-- Ora:
--   1) la cancellazione automatica TOGLIE I NOMI invece di cancellare le righe: restano data,
--      settore, franchi, persone, tipo e numero di buoni e la categoria del cliente copiata
--      (costi_maison.categoria_cliente). Inventario e totali del mese restano giusti, senza
--      nessun nome. La cancellazione a mano di una riga (errore) resta una cancellazione vera.
--      maison_togli_nomi(): la fa il server, per tutti i settori (regola di privacy unica);
--      con giorno o mese scelti la fa solo l amministratore (Elimina giorno / mese).
--   2) nella scheda del cliente (maison_budget.buoni_mese) solo il NUMERO dei buoni del mese
--      per tipo, {"2026-12": {"BU": 1}}, tenuto dal trigger qui sotto sulle righe con nome:
--      quando si tolgono i nomi o si rinomina il cliente non cambia. Restano solo il mese in
--      corso e il precedente
--      (per la giornata di gioco che passa la mezzanotte): niente storico per cliente.
--   3) tipi nuovi Maison Unico (MU) e Maison Lounge (ML), con il valore del Buono Unico e del
--      Buono Lounge, personalizzabili come gli altri; non toccano l inventario (spunta
--      «inventario» in buono_valori._tipi, accesa per tutti gli altri tipi).
--   4) i clienti Buono Unico / Buono Lounge SENZA un massimo di buoni al mese passano a
--      Maison Unico / Maison Lounge; chi ha un massimo resta com e. I costi gia inseriti non
--      cambiano.
--   5) SPESE EXTRA (ristoranti fuori, Seven...), stessa regola (decisione del titolare 09/12):
--      la cancellazione automatica toglie il beneficiario e la descrizione (testo libero, puo
--      contenere nomi; resta solo «(N px)», il numero di persone); restano data, settore, tipo,
--      luogo e importo per i Totali del mese.
-- Idempotente. Dopo 20260933_a_login_settori.sql (indipendente da 20260934_a della Fase 2 Tavoli).

BEGIN;

ALTER TABLE public.costi_maison ADD COLUMN IF NOT EXISTS categoria_cliente text;
ALTER TABLE public.costi_maison ADD COLUMN IF NOT EXISTS anonimizzato_at timestamptz;
ALTER TABLE public.maison_budget ADD COLUMN IF NOT EXISTS buoni_mese jsonb NOT NULL DEFAULT '{}'::jsonb;
CREATE INDEX IF NOT EXISTS idx_costi_maison_data ON public.costi_maison (data_giornata);
ALTER TABLE public.spese_extra ADD COLUMN IF NOT EXISTS anonimizzato_at timestamptz;

-- numero di buoni di una riga: «2BU», «2 BU» nella nota; senza numero vale 1 (come nel programma)
CREATE OR REPLACE FUNCTION public._maison_qta_buono(p_note text, p_tipo text)
 RETURNS integer
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  SELECT CASE
    WHEN COALESCE(p_tipo, '') = '' THEN 0
    ELSE GREATEST(1, COALESCE(NULLIF(substring(COALESCE(p_note, '') FROM '(?i)(\d+)\s*' || p_tipo), '')::int, 1))
  END;
$function$;

-- primo mese tenuto nel contatore: quello del giorno prima (la giornata di gioco del 31 finisce
-- il primo del mese dopo, di notte)
CREATE OR REPLACE FUNCTION public._maison_mese_minimo()
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT to_char((now() AT TIME ZONE 'Europe/Zurich')::date - 1, 'YYYY-MM');
$function$;

-- toglie dal contatore i mesi vecchi
CREATE OR REPLACE FUNCTION public._maison_buoni_mese_pota(p_mesi jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT COALESCE(jsonb_object_agg(k, v), '{}'::jsonb)
    FROM jsonb_each(COALESCE(p_mesi, '{}'::jsonb)) AS e(k, v)
   WHERE k >= _maison_mese_minimo() AND jsonb_typeof(v) = 'object' AND v <> '{}'::jsonb;
$function$;

-- aggiunge (o toglie, delta negativo) buoni al contatore del mese del cliente
CREATE OR REPLACE FUNCTION public._maison_buoni_mese_aggiungi(p_nome text, p_data date, p_tipo text, p_delta integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_mese text := to_char(p_data, 'YYYY-MM');
  v_id bigint;
  v_mesi jsonb;
  v_mm jsonb;
  v_q integer;
BEGIN
  IF COALESCE(p_nome, '') = '' OR COALESCE(p_tipo, '') = '' OR COALESCE(p_delta, 0) = 0 OR p_data IS NULL THEN
    RETURN;
  END IF;
  IF v_mese < _maison_mese_minimo() THEN
    RETURN;
  END IF;
  SELECT b.id, b.buoni_mese INTO v_id, v_mesi FROM maison_budget b
   WHERE lower(b.nome) = lower(btrim(p_nome)) AND NOT COALESCE(b.eliminato, false)
   LIMIT 1 FOR UPDATE;
  IF v_id IS NULL THEN
    RETURN;
  END IF;
  v_mesi := _maison_buoni_mese_pota(v_mesi);
  v_mm := COALESCE(v_mesi -> v_mese, '{}'::jsonb);
  v_q := GREATEST(0, COALESCE((v_mm ->> p_tipo)::int, 0) + p_delta);
  v_mm := CASE WHEN v_q = 0 THEN v_mm - p_tipo ELSE v_mm || jsonb_build_object(p_tipo, v_q) END;
  v_mesi := CASE WHEN v_mm = '{}'::jsonb THEN v_mesi - v_mese ELSE v_mesi || jsonb_build_object(v_mese, v_mm) END;
  UPDATE maison_budget SET buoni_mese = v_mesi WHERE id = v_id;
END;
$function$;

-- contatore: righe con nome che entrano, cambiano o escono. Togliere il nome (anonimizzare)
-- non cambia niente: il buono e stato dato.
CREATE OR REPLACE FUNCTION public._maison_conta_buoni()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF COALESCE(OLD.nome, '') <> '' AND COALESCE(NEW.nome, '') = '' THEN
      RETURN NULL;
    END IF;
    -- cambia solo il nome (rinomina del cliente, unione di due schede): il contatore e della
    -- scheda e la segue; spostarlo qui contava due volte o perdeva i buoni secondo l ordine in
    -- cui si rinominano la scheda e le righe
    IF OLD.tipo_buono IS NOT DISTINCT FROM NEW.tipo_buono AND OLD.note IS NOT DISTINCT FROM NEW.note
       AND OLD.data_giornata IS NOT DISTINCT FROM NEW.data_giornata THEN
      RETURN NULL;
    END IF;
  END IF;
  IF TG_OP IN ('UPDATE', 'DELETE') AND COALESCE(OLD.nome, '') <> '' AND COALESCE(OLD.tipo_buono, '') <> '' THEN
    PERFORM _maison_buoni_mese_aggiungi(OLD.nome, OLD.data_giornata, OLD.tipo_buono,
                                        -_maison_qta_buono(OLD.note, OLD.tipo_buono));
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') AND COALESCE(NEW.nome, '') <> '' AND COALESCE(NEW.tipo_buono, '') <> '' THEN
    PERFORM _maison_buoni_mese_aggiungi(NEW.nome, NEW.data_giornata, NEW.tipo_buono,
                                        _maison_qta_buono(NEW.note, NEW.tipo_buono));
  END IF;
  RETURN NULL;
END;
$function$;

-- togliere il nome: si copia la categoria del cliente e si lasciano solo i dati senza persone
-- (il gruppo e la nota possono avere altri nomi: della nota resta solo il numero di buoni)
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
                                          WHERE lower(b.nome) = lower(btrim(OLD.nome))
                                            AND NOT COALESCE(b.eliminato, false) LIMIT 1), '');
    END IF;
    v_q := _maison_qta_buono(OLD.note, NEW.tipo_buono);
    NEW.note := CASE WHEN v_q > 1 THEN v_q || NEW.tipo_buono ELSE '' END;
    NEW.gruppo := '';
    NEW.anonimizzato_at := COALESCE(NEW.anonimizzato_at, now());
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS costi_maison_togli_nome ON public.costi_maison;
CREATE TRIGGER costi_maison_togli_nome BEFORE UPDATE ON public.costi_maison
  FOR EACH ROW EXECUTE FUNCTION public._maison_togli_nome_riga();
DROP TRIGGER IF EXISTS costi_maison_conta_buoni ON public.costi_maison;
CREATE TRIGGER costi_maison_conta_buoni AFTER INSERT OR UPDATE OR DELETE ON public.costi_maison
  FOR EACH ROW EXECUTE FUNCTION public._maison_conta_buoni();

-- TOGLIERE I NOMI. Due modi:
--   p_prima_del: la cancellazione automatica (Impostazioni › Conservazione dati Maison), per
--     tutti i settori, da chiunque sia collegato; vale solo se e accesa e mai oltre il periodo
--     impostato (non si possono anonimizzare giorni piu recenti).
--   p_dal, p_al, p_reparto: Elimina giorno / Elimina mese con «togli solo i nomi», solo
--     amministratore, solo quel settore.
-- Restituisce quante righe hanno perso il nome. Pota anche i contatori dei mesi vecchi.
-- p_tabella (solo con giorno o mese scelti): 'costi_maison' oppure 'spese_extra'; la cancellazione
-- automatica fa sempre tutte e due. Versione con 5 argomenti (prima prova del 09/12) tolta.
DROP FUNCTION IF EXISTS public.maison_togli_nomi(text, date, date, date, text);
CREATE OR REPLACE FUNCTION public.maison_togli_nomi(p_token text, p_prima_del date DEFAULT NULL::date,
                                                    p_dal date DEFAULT NULL::date, p_al date DEFAULT NULL::date,
                                                    p_reparto text DEFAULT NULL::text,
                                                    p_tabella text DEFAULT 'costi_maison'::text)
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
      -- il giorno piu recente che si puo anonimizzare: oggi (piu uno per la giornata di gioco)
      -- meno i giorni da conservare
      v_limite := (now() AT TIME ZONE 'Europe/Zurich')::date + 1 - (v_giorni - 1);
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

REVOKE ALL ON FUNCTION public.maison_togli_nomi(text, date, date, date, text, text) FROM PUBLIC;
DO $$
DECLARE
  f text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.maison_togli_nomi(text, date, date, date, text, text) TO anon, authenticated';
  END IF;
  FOREACH f IN ARRAY ARRAY['_maison_qta_buono(text, text)', '_maison_mese_minimo()', '_maison_buoni_mese_pota(jsonb)',
                           '_maison_buoni_mese_aggiungi(text, date, text, integer)', '_maison_conta_buoni()',
                           '_maison_togli_nome_riga()'] LOOP
    EXECUTE 'REVOKE ALL ON FUNCTION public.' || f || ' FROM PUBLIC';
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      EXECUTE 'REVOKE ALL ON FUNCTION public.' || f || ' FROM anon, authenticated';
    END IF;
  END LOOP;
END $$;

-- TIPI MAISON UNICO E MAISON LOUNGE (e spunta «inventario» esplicita per gli altri tipi)
DO $$
DECLARE
  v jsonb;
  v_tipi jsonb;
  v_bu jsonb;
  v_bl jsonb;
BEGIN
  SELECT valore::jsonb INTO v FROM impostazioni WHERE chiave = 'buono_valori';
  IF v IS NULL OR jsonb_typeof(v) <> 'object' THEN
    v := '{"BU":15,"BL":40,"CG":80,"WL":40}'::jsonb;
  END IF;
  IF jsonb_typeof(v -> '_tipi') = 'array' THEN
    v_tipi := v -> '_tipi';
  ELSE
    -- configurazione vecchia (solo i valori): i quattro tipi di base come li mostra il programma
    SELECT COALESCE(jsonb_agg(x.t ORDER BY x.o), '[]'::jsonb) INTO v_tipi
      FROM (VALUES (1, '{"codice":"BU","nome":"Buono Unico","attivo":true,"parole":""}'::jsonb),
                   (2, '{"codice":"BL","nome":"Buono Lounge","attivo":true,"parole":""}'::jsonb),
                   (3, '{"codice":"CG","nome":"Coupon Gourmet","attivo":true,"parole":""}'::jsonb),
                   (4, '{"codice":"WL","nome":"Welcome Lounge","attivo":true,"parole":""}'::jsonb)) AS x(o, t);
  END IF;
  -- tutti i tipi che ci sono: «inventario» acceso se non e scritto
  SELECT COALESCE(jsonb_agg(CASE WHEN t ? 'inventario' THEN t ELSE t || '{"inventario":true}'::jsonb END ORDER BY o), '[]'::jsonb)
    INTO v_tipi FROM jsonb_array_elements(v_tipi) WITH ORDINALITY AS e(t, o);
  SELECT t INTO v_bu FROM jsonb_array_elements(v_tipi) t WHERE t ->> 'codice' = 'BU' LIMIT 1;
  SELECT t INTO v_bl FROM jsonb_array_elements(v_tipi) t WHERE t ->> 'codice' = 'BL' LIMIT 1;
  IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_tipi) t WHERE t ->> 'codice' = 'MU') THEN
    v_tipi := v_tipi || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
      'codice', 'MU', 'nome', 'Maison Unico', 'attivo', true, 'parole', 'maison unico',
      'inventario', false, 'settori', v_bu -> 'settori')));
    v := v || jsonb_build_object('MU', COALESCE(v -> 'BU', '15'::jsonb));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_tipi) t WHERE t ->> 'codice' = 'ML') THEN
    v_tipi := v_tipi || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
      'codice', 'ML', 'nome', 'Maison Lounge', 'attivo', true, 'parole', 'maison lounge',
      'inventario', false, 'settori', v_bl -> 'settori')));
    v := v || jsonb_build_object('ML', COALESCE(v -> 'BL', '40'::jsonb));
  END IF;
  v := jsonb_set(v, '{_tipi}', v_tipi);
  UPDATE impostazioni SET valore = v::text WHERE chiave = 'buono_valori';
  IF NOT FOUND THEN
    INSERT INTO impostazioni (chiave, valore) VALUES ('buono_valori', v::text);
  END IF;
END $$;

-- CLIENTI: Buono Unico / Buono Lounge senza massimo al mese → Maison Unico / Maison Lounge
-- (solo se MU e ML sono i tipi senza inventario qui sopra, non una sigla gia usata per altro)
DO $$
DECLARE
  v_tipi jsonb := (SELECT valore::jsonb -> '_tipi' FROM impostazioni WHERE chiave = 'buono_valori');
  v_mu integer := 0;
  v_ml integer := 0;
BEGIN
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_tipi) t
              WHERE t ->> 'codice' = 'MU' AND (t ->> 'inventario') = 'false') THEN
    UPDATE maison_budget SET categoria = 'mu'
     WHERE lower(COALESCE(categoria, '')) = 'bu' AND COALESCE(budget_bu, 0) <= 0;
    GET DIAGNOSTICS v_mu = ROW_COUNT;
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_tipi) t
              WHERE t ->> 'codice' = 'ML' AND (t ->> 'inventario') = 'false') THEN
    UPDATE maison_budget SET categoria = 'ml'
     WHERE lower(COALESCE(categoria, '')) = 'bl' AND COALESCE(budget_bl, 0) <= 0;
    GET DIAGNOSTICS v_ml = ROW_COUNT;
  END IF;
  IF v_mu + v_ml > 0 THEN
    INSERT INTO log_attivita (operatore, azione, dettaglio)
    VALUES ('aggiornamento', 'Maison: categorie Maison Unico e Lounge',
            v_mu || ' clienti da Buono Unico a Maison Unico, ' || v_ml
            || ' da Buono Lounge a Maison Lounge (senza massimo di buoni al mese; migrazione 20260935_a)');
  END IF;
END $$;

-- CONTATORE DI PARTENZA: i buoni delle righe con nome del mese in corso e del precedente (solo la
-- prima volta: con contatori gia presenti non si rifà)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM maison_budget WHERE buoni_mese <> '{}'::jsonb) THEN
    UPDATE maison_budget b
       SET buoni_mese = s.mesi
      FROM (SELECT lower(m.nome) AS chiave, jsonb_object_agg(m.mese, m.tipi) AS mesi
              FROM (SELECT x.nome, x.mese, jsonb_object_agg(x.tipo, x.q) AS tipi
                      FROM (SELECT lower(btrim(c.nome)) AS nome, to_char(c.data_giornata, 'YYYY-MM') AS mese,
                                   c.tipo_buono AS tipo, SUM(_maison_qta_buono(c.note, c.tipo_buono))::int AS q
                              FROM costi_maison c
                             WHERE COALESCE(c.nome, '') <> '' AND COALESCE(c.tipo_buono, '') <> ''
                               AND to_char(c.data_giornata, 'YYYY-MM') >= _maison_mese_minimo()
                             GROUP BY 1, 2, 3) x
                     GROUP BY x.nome, x.mese) m
             GROUP BY lower(m.nome)) s
     WHERE lower(b.nome) = s.chiave AND NOT COALESCE(b.eliminato, false);
  END IF;
END $$;

INSERT INTO public.migrazioni_applicate (nome) VALUES ('20260935_a_maison_buoni_senza_nomi')
ON CONFLICT (nome) DO NOTHING;

COMMIT;

NOTIFY pgrst, 'reload schema';

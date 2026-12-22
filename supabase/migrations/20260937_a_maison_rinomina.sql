-- 22/12/2026 · MAISON: RINOMINA E UNIONE DEI CLIENTI IN UN COLPO SOLO.
-- Prima il programma cambiava il nome tabella per tabella: le Spese extra e i movimenti
-- dell inventario (buoni pre-assegnati) restavano al nome vecchio, cosi le spese sparivano dalla
-- scheda e la giacenza dei buoni contava due volte; «Unisci duplicati» non spostava note, regali
-- e pre-assegnati e, se una riga non passava, toglieva la scheda lo stesso.
-- Ora una sola funzione cambia costi, spese extra, note, regali, inventario e scheda insieme: o
-- tutto o niente. La scheda tolta da un unione va nel Cestino (prima spariva per sempre).
--   maison_rinomina_cliente : rinomina, oppure unione con la scheda del nome nuovo (p_unisci)
--   maison_rinomina_annulla : il contrario, per il pulsante Annulla (riga per riga)
-- Regole di chi puo scrivere: le stesse delle scritture normali (pagina Maison, settori dove
-- scrive). Idempotente. Dopo 20260936_a_controllo_dicembre.sql.

BEGIN;

-- nome sostituito, anche dentro una riga condivisa «Rossi Mario / Bianchi Anna»; NULL se il
-- cliente non c e o il nome e gia quello
CREATE OR REPLACE FUNCTION public._maison_nome_sostituisci(p_nome text, p_vecchio text, p_nuovo text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  SELECT NULLIF(CASE
    WHEN _maison_nome_chiave(p_nome) = _maison_nome_chiave(p_vecchio) THEN p_nuovo
    WHEN position('/' IN COALESCE(p_nome, '')) > 0 AND EXISTS (
           SELECT 1 FROM regexp_split_to_table(p_nome, '/') x
            WHERE _maison_nome_chiave(x) = _maison_nome_chiave(p_vecchio)) THEN
      (SELECT string_agg(CASE WHEN _maison_nome_chiave(t.x) = _maison_nome_chiave(p_vecchio)
                              THEN p_nuovo ELSE btrim(t.x) END, ' / ' ORDER BY t.i)
         FROM regexp_split_to_table(p_nome, '/') WITH ORDINALITY t(x, i))
  END, p_nome);
$function$;

-- sessione, pagina e settore: come per una scrittura normale nelle tabelle della Maison
CREATE OR REPLACE FUNCTION public._maison_controlla_scrittura(p_token text, p_reparto text)
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_set text[];
BEGIN
  IF _validate_op_session(p_token) IS NULL THEN
    RAISE EXCEPTION 'Sessione non valida';
  END IF;
  IF COALESCE(btrim(p_reparto), '') = '' THEN
    RAISE EXCEPTION 'Settore mancante';
  END IF;
  IF COALESCE((SELECT is_admin FROM operator_sessions WHERE token = p_token), false) THEN
    RETURN;
  END IF;
  IF NOT _pagina_visibile(p_token, 'maison') THEN
    RAISE EXCEPTION 'Permesso mancante: Maison';
  END IF;
  v_set := _settori_operatore(p_token, true);
  IF v_set IS NOT NULL AND NOT (lower(btrim(p_reparto)) = ANY(v_set)) THEN
    RAISE EXCEPTION 'Permesso mancante: Maison di un altro settore (%)', p_reparto;
  END IF;
END;
$function$;

-- Ritorna { righe, modifiche }: modifiche = cosa e cambiato, da ridare a maison_rinomina_annulla
CREATE OR REPLACE FUNCTION public.maison_rinomina_cliente(p_token text, p_reparto text, p_vecchio text, p_nuovo text, p_unisci boolean DEFAULT false)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  r text := lower(btrim(COALESCE(p_reparto, '')));
  v_nuovo text := btrim(regexp_replace(COALESCE(p_nuovo, ''), '\s+', ' ', 'g'));
  v_op text;
  v_mia maison_budget%ROWTYPE;
  v_altra maison_budget%ROWTYPE;
  v_occ maison_budget%ROWTYPE;
  v_righe jsonb := '[]'::jsonb;
  v_pezzo jsonb;
  v_scheda jsonb;
  v_unione jsonb;
  v_resto jsonb;
  v_t record;
  v_m record;
BEGIN
  PERFORM _maison_controlla_scrittura(p_token, p_reparto);
  v_op := _validate_op_session(p_token);
  IF btrim(COALESCE(p_vecchio, '')) = '' OR v_nuovo = '' THEN
    RAISE EXCEPTION 'Nome del cliente mancante';
  END IF;
  -- due rinomine insieme nello stesso settore: una dopo l altra
  PERFORM pg_advisory_xact_lock(hashtext('maison_rinomina|' || r));
  SELECT * INTO v_mia FROM maison_budget WHERE id = _maison_cliente_id(p_vecchio, r, false) FOR UPDATE;
  SELECT * INTO v_altra FROM maison_budget WHERE id = _maison_cliente_id(v_nuovo, r, false) FOR UPDATE;
  IF COALESCE(p_unisci, false) THEN
    IF v_mia.id IS NULL OR v_altra.id IS NULL OR v_mia.id = v_altra.id THEN
      RAISE EXCEPTION 'Le due schede da unire non ci sono più: aggiorna la pagina e riprova';
    END IF;
    v_nuovo := v_altra.nome;
  ELSIF v_mia.id IS NOT NULL THEN
    IF v_altra.id IS NOT NULL AND v_altra.id <> v_mia.id THEN
      RAISE EXCEPTION 'Esiste già la scheda cliente «%»: per mettere insieme i due clienti usa «Unisci Duplicati»', v_altra.nome;
    END IF;
    -- il nome della scheda e unico in tutto il database (anche altri settori e Cestino)
    SELECT * INTO v_occ FROM maison_budget WHERE nome = v_nuovo AND id <> v_mia.id;
    IF v_occ.id IS NOT NULL THEN
      RAISE EXCEPTION 'Il nome «%» è già usato da un cliente %: aggiungi il nome di battesimo o un’iniziale', v_nuovo,
        CASE WHEN lower(COALESCE(v_occ.reparto_dip, 'slots')) <> r THEN 'di un altro settore' ELSE 'nel Cestino' END;
    END IF;
  END IF;

  -- 1) le righe, prima della scheda: cosi il contatore dei buoni del mese resta alla scheda
  --    (rinomina) o passa a quella che resta (unione), vedi _maison_conta_buoni
  FOR v_t IN SELECT * FROM (VALUES ('costi_maison', 'nome'), ('spese_extra', 'beneficiario'), ('note_clienti', 'nome'),
                                   ('regali_maison', 'nome'), ('inventario', 'cliente')) x(tab, col) LOOP
    EXECUTE format(
      'WITH c AS (SELECT id, %2$I AS prima, _maison_nome_sostituisci(%2$I, $1, $2) AS dopo FROM %1$I
                   WHERE lower(COALESCE(reparto_dip, ''slots'')) = $3 AND COALESCE(%2$I, '''') <> ''''),
            u AS (UPDATE %1$I t SET %2$I = c.dopo FROM c WHERE t.id = c.id AND c.dopo IS NOT NULL
                  RETURNING t.id, c.prima, c.dopo)
       SELECT COALESCE(jsonb_agg(jsonb_build_object(''t'', %1$L, ''id'', id, ''p'', prima, ''d'', dopo) ORDER BY id), ''[]''::jsonb) FROM u',
      v_t.tab, v_t.col) INTO v_pezzo USING p_vecchio, v_nuovo, r;
    v_righe := v_righe || v_pezzo;
  END LOOP;

  IF COALESCE(p_unisci, false) THEN
    -- 2) righe gia senza nome (privacy) legate alla scheda che si toglie: passano all altra
    WITH u AS (UPDATE costi_maison SET scheda_id = v_altra.id WHERE scheda_id = v_mia.id AND nome = '' RETURNING id)
    SELECT COALESCE(jsonb_agg(id), '[]'::jsonb) INTO v_pezzo FROM u;
    -- 3) buoni del mese rimasti (righe che non ci sono piu): si sommano, altrimenti il cliente
    --    potrebbe ricevere un buono oltre il suo massimo
    SELECT COALESCE(buoni_mese, '{}'::jsonb) INTO v_resto FROM maison_budget WHERE id = v_mia.id;
    FOR v_m IN SELECT m.key AS mese, t.key AS tipo, (t.value)::int AS q
                 FROM jsonb_each(v_resto) m, jsonb_each_text(m.value) t WHERE t.value ~ '^\d+$' LOOP
      PERFORM _maison_buoni_mese_scheda(v_altra.id, (v_m.mese || '-01')::date, v_m.tipo, v_m.q);
    END LOOP;
    -- 4) la scheda che resta prende i dati che non ha (0 = non impostato); l altra nel Cestino
    UPDATE maison_budget SET
        categoria = COALESCE(NULLIF(v_altra.categoria, ''), v_mia.categoria),
        data_nascita = COALESCE(v_altra.data_nascita, v_mia.data_nascita),
        budget_chf = COALESCE(NULLIF(v_altra.budget_chf, 0), v_mia.budget_chf),
        budget_bu = COALESCE(NULLIF(v_altra.budget_bu, 0), v_mia.budget_bu),
        budget_bl = COALESCE(NULLIF(v_altra.budget_bl, 0), v_mia.budget_bl)
      WHERE id = v_altra.id;
    UPDATE maison_budget SET eliminato = true, eliminato_da = v_op, eliminato_at = now(), buoni_mese = '{}'::jsonb
      WHERE id = v_mia.id;
    v_unione := jsonb_build_object('tieni', v_altra.id, 'togli', v_mia.id, 'anonime', v_pezzo, 'buoni', v_resto,
      'prima', jsonb_build_object('categoria', v_altra.categoria, 'data_nascita', v_altra.data_nascita,
        'budget_chf', v_altra.budget_chf, 'budget_bu', v_altra.budget_bu, 'budget_bl', v_altra.budget_bl));
  ELSIF v_mia.id IS NOT NULL AND v_mia.nome IS DISTINCT FROM v_nuovo THEN
    UPDATE maison_budget SET nome = v_nuovo WHERE id = v_mia.id;
    v_scheda := jsonb_build_object('id', v_mia.id, 'p', v_mia.nome, 'd', v_nuovo);
  END IF;
  RETURN json_build_object('righe', jsonb_array_length(v_righe), 'nuovo', v_nuovo,
    'modifiche', jsonb_build_object('righe', v_righe, 'scheda', v_scheda, 'unione', v_unione));
END;
$function$;

-- ANNULLA di una rinomina o di un unione: rimette riga per riga il nome di prima. Se nel
-- frattempo una riga e stata cambiata o tolta da un altro, si ferma senza toccare niente.
CREATE OR REPLACE FUNCTION public.maison_rinomina_annulla(p_token text, p_reparto text, p_modifiche jsonb)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  r text := lower(btrim(COALESCE(p_reparto, '')));
  v_un jsonb := NULLIF(p_modifiche -> 'unione', 'null'::jsonb);
  v_sc jsonb := NULLIF(p_modifiche -> 'scheda', 'null'::jsonb);
  v_t record;
  v_m record;
  v_n integer;
  v_attese integer;
  v_tot integer := 0;
  c_msg constant text := 'Nel frattempo i dati del cliente sono stati cambiati da qualcun altro: annullamento fermato per non sovrascrivere';
BEGIN
  PERFORM _maison_controlla_scrittura(p_token, p_reparto);
  PERFORM pg_advisory_xact_lock(hashtext('maison_rinomina|' || r));
  IF v_un IS NOT NULL THEN
    -- la scheda tolta torna prima delle righe: i buoni del mese le tornano con loro
    UPDATE maison_budget SET eliminato = false, eliminato_da = NULL, eliminato_at = NULL
      WHERE id = (v_un ->> 'togli')::bigint AND eliminato AND lower(COALESCE(reparto_dip, 'slots')) = r;
    IF NOT FOUND THEN RAISE EXCEPTION '%', c_msg; END IF;
    UPDATE maison_budget SET
        categoria = v_un -> 'prima' ->> 'categoria',
        data_nascita = (v_un -> 'prima' ->> 'data_nascita')::date,
        budget_chf = (v_un -> 'prima' ->> 'budget_chf')::numeric,
        budget_bu = (v_un -> 'prima' ->> 'budget_bu')::int,
        budget_bl = (v_un -> 'prima' ->> 'budget_bl')::int
      WHERE id = (v_un ->> 'tieni')::bigint AND lower(COALESCE(reparto_dip, 'slots')) = r;
    IF NOT FOUND THEN RAISE EXCEPTION '%', c_msg; END IF;
  END IF;
  FOR v_t IN SELECT * FROM (VALUES ('costi_maison', 'nome'), ('spese_extra', 'beneficiario'), ('note_clienti', 'nome'),
                                   ('regali_maison', 'nome'), ('inventario', 'cliente')) x(tab, col) LOOP
    SELECT count(*) INTO v_attese FROM jsonb_array_elements(COALESCE(p_modifiche -> 'righe', '[]'::jsonb)) x
     WHERE x ->> 't' = v_t.tab;
    EXECUTE format(
      'UPDATE %1$I t SET %2$I = x.p
         FROM (SELECT (e ->> ''id'')::bigint AS id, e ->> ''p'' AS p, e ->> ''d'' AS d
                 FROM jsonb_array_elements(COALESCE($1 -> ''righe'', ''[]''::jsonb)) e WHERE e ->> ''t'' = %1$L) x
        WHERE t.id = x.id AND t.%2$I = x.d AND COALESCE(x.p, '''') <> '''' AND lower(COALESCE(t.reparto_dip, ''slots'')) = $2',
      v_t.tab, v_t.col) USING p_modifiche, r;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    IF v_n <> v_attese THEN RAISE EXCEPTION '%', c_msg; END IF;
    v_tot := v_tot + v_n;
  END LOOP;
  IF v_un IS NOT NULL THEN
    UPDATE costi_maison SET scheda_id = (v_un ->> 'togli')::bigint
      WHERE scheda_id = (v_un ->> 'tieni')::bigint AND nome = ''
        AND id IN (SELECT x::bigint FROM jsonb_array_elements_text(COALESCE(v_un -> 'anonime', '[]'::jsonb)) x);
    FOR v_m IN SELECT m.key AS mese, t.key AS tipo, (t.value)::int AS q
                 FROM jsonb_each(COALESCE(v_un -> 'buoni', '{}'::jsonb)) m, jsonb_each_text(m.value) t
                WHERE t.value ~ '^\d+$' LOOP
      PERFORM _maison_buoni_mese_scheda((v_un ->> 'tieni')::bigint, (v_m.mese || '-01')::date, v_m.tipo, -v_m.q);
      PERFORM _maison_buoni_mese_scheda((v_un ->> 'togli')::bigint, (v_m.mese || '-01')::date, v_m.tipo, v_m.q);
    END LOOP;
  ELSIF v_sc IS NOT NULL THEN
    UPDATE maison_budget SET nome = v_sc ->> 'p'
      WHERE id = (v_sc ->> 'id')::bigint AND nome = v_sc ->> 'd' AND NOT COALESCE(eliminato, false)
        AND lower(COALESCE(reparto_dip, 'slots')) = r;
    IF NOT FOUND THEN RAISE EXCEPTION '%', c_msg; END IF;
  END IF;
  RETURN json_build_object('righe', v_tot);
END;
$function$;

DO $$
DECLARE
  f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['_maison_nome_sostituisci(text, text, text)', '_maison_controlla_scrittura(text, text)'] LOOP
    EXECUTE 'REVOKE ALL ON FUNCTION public.' || f || ' FROM PUBLIC';
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      EXECUTE 'REVOKE ALL ON FUNCTION public.' || f || ' FROM anon, authenticated';
    END IF;
  END LOOP;
  FOREACH f IN ARRAY ARRAY['maison_rinomina_cliente(text, text, text, text, boolean)',
                           'maison_rinomina_annulla(text, text, jsonb)'] LOOP
    EXECUTE 'REVOKE ALL ON FUNCTION public.' || f || ' FROM PUBLIC';
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      EXECUTE 'GRANT EXECUTE ON FUNCTION public.' || f || ' TO anon, authenticated, service_role';
    END IF;
  END LOOP;
END $$;

INSERT INTO public.migrazioni_applicate (nome) VALUES ('20260937_a_maison_rinomina')
ON CONFLICT (nome) DO NOTHING;

COMMIT;

NOTIFY pgrst, 'reload schema';

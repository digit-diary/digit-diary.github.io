-- 19/11/2026 · TAVOLI, FASE 2 (regole del responsabile, decisioni del titolare): quattro dati nuovi, tutti
-- generici per ogni settore.
--  1. FABBISOGNO A DUE LIVELLI: piano_fabbisogni.quantita_extra = posti «se possibile» sopra i
--     posti obbligatori (quantita). Esempio Tavoli lunedi: 22 obbligatori + 2 se possibile (24).
--     I posti obbligatori restano quelli di sempre (scoperti, coperture, conteggi); quelli se
--     possibile li riempiono la bozza e Migliora solo con chi e sotto le sue ore, senza regole
--     violate. La copia del fabbisogno (piano_fabbisogno_copia) li porta con se.
--  2. ORARI CON DATA DI VALIDITA: piano_turni.versioni = elenco degli orari di prima
--     [{fino_al, ora_inizio, ora_fine, durata_ore, tipo, oltre23}]: un giorno fino a fino_al compreso
--     usa quell orario e quelle ore, dopo vale l orario della riga. Cambiare l orario di un turno
--     da una data non cambia piu le ore dei mesi passati.
--  3. GIORNI GARANTITI (collaboratori.giorni_garantiti, giorni JS 0 = domenica, es. «5,6,0»): un
--     jolly o un fisso con meno giorni ha la precedenza in quei giorni (es. venerdi, sabato e
--     domenica sicuri), il resto come sempre (ND, riserva).
--  4. TURNI VIETATI IN CERTI GIORNI (collaboratori.turni_vietati_giorni, «1,2,2C@1,2,3,4,5;9@6»:
--     sigle @ giorni JS): per esempio niente pomeridiani dal lunedi al venerdi a chi studia di giorno.
--  Le due preferenze nuove le scrive chi puo cambiare le preferenze del piano (come le altre).
-- Idempotente. Dopo 20260933_a_login_settori.sql.

BEGIN;

ALTER TABLE public.piano_fabbisogni ADD COLUMN IF NOT EXISTS quantita_extra integer NOT NULL DEFAULT 0;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'piano_fabbisogni_quantita_extra_check') THEN
    ALTER TABLE public.piano_fabbisogni ADD CONSTRAINT piano_fabbisogni_quantita_extra_check CHECK (quantita_extra >= 0);
  END IF;
END $$;
ALTER TABLE public.piano_turni ADD COLUMN IF NOT EXISTS versioni jsonb;
ALTER TABLE public.collaboratori ADD COLUMN IF NOT EXISTS giorni_garantiti text;
ALTER TABLE public.collaboratori ADD COLUMN IF NOT EXISTS turni_vietati_giorni text;

CREATE OR REPLACE FUNCTION public.piano_fabbisogno_copia(p_token text, p_ym text, p_rep text, p_righe jsonb)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_op TEXT;
  v_admin BOOLEAN;
  v_set TEXT[];
  v_da DATE;
  v_a DATE;
  o JSONB;
  v_ins JSON;
  v_out JSONB := '[]'::jsonb;
  v_conf JSONB;
BEGIN
  v_op := _validate_op_session(p_token);
  IF v_op IS NULL THEN
    RAISE EXCEPTION 'Sessione non valida';
  END IF;
  v_admin := COALESCE((SELECT is_admin FROM operator_sessions WHERE token = p_token), false);
  IF NOT v_admin AND NOT _permesso_piano_auto(p_token, 'piano_fabbisogno') THEN
    RAISE EXCEPTION 'Permesso mancante: modificare il fabbisogno';
  END IF;
  p_rep := lower(btrim(COALESCE(p_rep, '')));
  IF p_rep = '' THEN
    RAISE EXCEPTION 'Settore mancante';
  END IF;
  IF NOT v_admin THEN
    v_set := _settori_operatore(p_token, true);
    IF v_set IS NOT NULL AND NOT (p_rep = ANY(v_set)) THEN
      RAISE EXCEPTION 'Fabbisogno di un altro settore: %', p_rep;
    END IF;
  END IF;
  IF COALESCE(p_ym, '') !~ '^\d{4}-(0[1-9]|1[0-2])$' THEN
    RAISE EXCEPTION 'Mese non valido: %', COALESCE(p_ym, '');
  END IF;
  v_da := (p_ym || '-01')::date;
  v_a := (v_da + interval '1 month' - interval '1 day')::date;
  IF jsonb_typeof(COALESCE(p_righe, 'null'::jsonb)) <> 'array' OR jsonb_array_length(p_righe) > 3000 THEN
    RAISE EXCEPTION 'Celle del fabbisogno non valide (max 3000)';
  END IF;
  IF jsonb_array_length(p_righe) = 0 THEN
    RETURN json_build_object('ok', true, 'righe', '[]'::json);
  END IF;
  -- forma: solo celle di questo mese e settore, quantita intera >= 0
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_righe) x
              WHERE jsonb_typeof(x) <> 'object'
                 OR EXISTS (SELECT 1 FROM jsonb_object_keys(x) k WHERE k NOT IN ('data', 'turno_codice', 'quantita', 'quantita_extra', 'reparto_dip'))
                 OR COALESCE(x ->> 'data', '') !~ '^\d{4}-\d{2}-\d{2}$'
                 OR (x ->> 'data')::date NOT BETWEEN v_da AND v_a
                 OR btrim(COALESCE(x ->> 'turno_codice', '')) = ''
                 OR COALESCE(x ->> 'quantita', '') !~ '^[0-9]+$'
                 OR COALESCE(x ->> 'quantita_extra', '0') !~ '^[0-9]+$'
                 OR lower(COALESCE(x ->> 'reparto_dip', '')) <> p_rep) THEN
    RAISE EXCEPTION 'Cella del fabbisogno fuori dal mese % o dal settore %', p_ym, p_rep;
  END IF;
  IF (SELECT count(*) FROM jsonb_array_elements(p_righe))
     <> (SELECT count(DISTINCT (x ->> 'data', x ->> 'turno_codice')) FROM jsonb_array_elements(p_righe) x) THEN
    RAISE EXCEPTION 'La stessa cella del fabbisogno compare due volte';
  END IF;
  -- due copie dello stesso mese e settore insieme (due PC): una alla volta
  PERFORM pg_advisory_xact_lock(hashtext('piano_fabbisogno_copia|' || p_rep || '|' || p_ym));
  -- celle gia impostate: niente scritto
  SELECT jsonb_agg(jsonb_build_object('data', f.data, 'turno_codice', f.turno_codice, 'quantita', f.quantita, 'quantita_extra', f.quantita_extra)
                   ORDER BY f.data, f.turno_codice)
    INTO v_conf
    FROM piano_fabbisogni f
    JOIN jsonb_array_elements(p_righe) x
      ON f.data = (x ->> 'data')::date AND f.turno_codice = x ->> 'turno_codice' AND f.reparto_dip = p_rep;
  IF v_conf IS NOT NULL THEN
    RETURN json_build_object('ok', false, 'conflitti', v_conf);
  END IF;
  -- scrittura con il canale sicuro (permessi), tutto o niente
  FOR o IN SELECT x FROM jsonb_array_elements(p_righe) x ORDER BY x ->> 'data', x ->> 'turno_codice' LOOP
    v_ins := secure_insert(p_token, 'piano_fabbisogni',
               jsonb_build_object('data', o ->> 'data', 'turno_codice', o ->> 'turno_codice',
                                  'quantita', (o ->> 'quantita')::int,
                                  'quantita_extra', COALESCE(NULLIF(o ->> 'quantita_extra', ''), '0')::int,
                                  'reparto_dip', p_rep));
    v_out := v_out || jsonb_build_array(v_ins::jsonb);
  END LOOP;
  RETURN json_build_object('ok', true, 'righe', v_out);
END;
$function$;

REVOKE ALL ON FUNCTION public.piano_fabbisogno_copia(text, text, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.piano_fabbisogno_copia(text, text, text, jsonb) TO anon, authenticated, service_role;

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
               OR (g.tipo IN ('slots', 'tavoli')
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
          OR COALESCE(p_data ->> 'legacy_gid', '') IN ('__gruppo_tutti', '__gruppo_slots', '__gruppo_tavoli')) THEN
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
                                  OR (g.tipo IN ('slots', 'tavoli') AND (v_set IS NULL OR g.tipo = ANY(v_set))))) THEN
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

REVOKE ALL ON FUNCTION public._controlla_permessi_scrittura(text, text, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._controlla_permessi_scrittura(text, text, text, jsonb) TO service_role;

INSERT INTO public.migrazioni_applicate (nome) VALUES ('20260934_a_tavoli_fase2_dati')
ON CONFLICT (nome) DO NOTHING;

COMMIT;

NOTIFY pgrst, 'reload schema';

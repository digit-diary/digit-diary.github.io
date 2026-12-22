-- 22/12/2026 · CHIUSURA DELL ANNO (richiesta del titolare: «se non hanno finito le vacanze l anno
-- precedente si riportano l anno dopo, anche il saldo ore»).
--  Prima i giorni di vacanza rimasti sparivano il 1. gennaio: non c era dove scriverli.
--  piano_cgf_riporto diventa la riga dei riporti di una persona per l anno: riporto = CGF (come
--  prima), vacanze = giorni di vacanza rimasti dall anno prima. Una riga puo avere solo uno dei due
--  (NULL = non riportato): con riporto NULL i CGF si contano come senza riga.
--  Le ore restano in piano_saldo_iniziale. Nessuna tabella nuova: copie, permessi, rinomina,
--  settori e Annulla valgono gia. Idempotente. Dopo 20260936_a_controllo_dicembre.sql.

BEGIN;

ALTER TABLE public.piano_cgf_riporto ADD COLUMN IF NOT EXISTS vacanze numeric(5,1);
ALTER TABLE public.piano_cgf_riporto ALTER COLUMN riporto DROP NOT NULL;
COMMENT ON COLUMN public.piano_cgf_riporto.vacanze IS 'Giorni di vacanza rimasti dall anno prima (Chiusura dell anno); NULL = nessun riporto';

INSERT INTO public.migrazioni_applicate (nome) VALUES ('20260937_c_chiusura_anno') ON CONFLICT (nome) DO NOTHING;

COMMIT;

NOTIFY pgrst, 'reload schema';

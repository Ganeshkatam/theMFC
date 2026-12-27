-- Rollback for 030_legal_policies.sql
BEGIN;

DROP TABLE IF EXISTS public.policy_acceptances;
DROP TABLE IF EXISTS public.legal_policy_versions;
DROP TABLE IF EXISTS public.legal_policies;

COMMIT;

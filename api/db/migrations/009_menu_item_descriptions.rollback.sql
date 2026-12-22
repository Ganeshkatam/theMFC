-- MFC Rollback Script: 009_menu_item_descriptions.rollback.sql
-- Execute manually only during an approved rollback procedure.

BEGIN;

ALTER TABLE menu_items DROP COLUMN IF EXISTS description;

COMMIT;

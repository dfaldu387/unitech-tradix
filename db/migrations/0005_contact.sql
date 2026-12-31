-- ===========================================================================
-- 0005_contact.sql
--
-- The business WhatsApp number that a fresh install starts with.
--
-- This lives in its own migration rather than as an edit to 0001_schema.sql,
-- because `create table if not exists` would not change the default on a
-- database that already has the table — and editing an applied migration is
-- how a later one silently gets reverted.
--
-- Only the default is set here. The live value is a row in site_settings,
-- owned by whoever runs the portal, and is changed from /admin/settings.
-- ===========================================================================
alter table site_settings
  alter column whatsapp_number set default '919426737352';

-- ============================================================================
-- Unitech Tradex — 0003 unprivileged application role  (run as superuser)
--
-- A Postgres SUPERUSER bypasses row-level security completely. If the app
-- connects as `postgres`, every policy in 0002 is inert and only the
-- application-layer guards in src/lib/permissions are doing any work.
--
-- Applied by:  npm run db:approle
-- Then point DATABASE_URL at this role:
--   postgresql://unitech_app:<password>@localhost:55432/unitech_tradex
--
-- The password is read from the APP_DB_PASSWORD setting so it is never stored
-- in the repo:
--   PGOPTIONS="-c unitech.app_password=<secret>"  — or just use npm run db:approle,
-- which passes APP_DB_PASSWORD through for you.
-- ============================================================================

do $$
declare pw text;
begin
  pw := coalesce(nullif(current_setting('unitech.app_password', true), ''), 'change-me-in-production');

  if exists (select 1 from pg_roles where rolname = 'unitech_app') then
    execute format('alter role unitech_app login password %L nosuperuser nobypassrls', pw);
  else
    execute format(
      'create role unitech_app login password %L nosuperuser nocreatedb nocreaterole nobypassrls',
      pw);
  end if;
end $$;

do $$
begin
  execute format('grant connect on database %I to unitech_app', current_database());
end $$;

grant usage on schema public to unitech_app;

grant select, insert, update, delete on
  categories, products, inquiries, site_settings, user_roles, audit_logs
  to unitech_app;

-- The migration runner needs to read its own bookkeeping table.
grant select on schema_migrations to unitech_app;

grant execute on all functions in schema public to unitech_app;

-- Anything a later migration adds should be reachable too.
alter default privileges in schema public
  grant select, insert, update, delete on tables to unitech_app;
alter default privileges in schema public
  grant execute on functions to unitech_app;

-- This role must NOT be able to turn RLS off or redefine the identity
-- functions, so it owns nothing. Ownership stays with the migrating user.

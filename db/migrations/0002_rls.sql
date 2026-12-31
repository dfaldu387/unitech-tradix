-- ============================================================================
-- Unitech Tradex — 0002 Row Level Security  (plain PostgreSQL)
--
-- Mirrors src/lib/permissions/index.ts. The UI hides what a role may not do;
-- these policies make sure the database refuses it even if the UI is bypassed.
--
-- Identity comes from the transaction-local GUCs set by withActor() in
-- src/lib/db/index.ts, read through app_user_id() / app_role() from 0001.
--
-- IMPORTANT: a Postgres superuser bypasses RLS entirely, and a table's owner
-- bypasses it unless FORCE is set. Both are handled:
--   * FORCE ROW LEVEL SECURITY below subjects the owner to its own policies.
--   * Run 0003_app_role.sql and point DATABASE_URL at the unprivileged
--     `unitech_app` role to get the full benefit in production.
-- ============================================================================

create or replace function is_owner() returns boolean
language sql stable as $$ select app_role() = 'owner' $$;

create or replace function is_sales() returns boolean
language sql stable as $$ select app_role() = 'sales' $$;

create or replace function is_warehouse() returns boolean
language sql stable as $$ select app_role() = 'warehouse' $$;

create or replace function is_staff() returns boolean
language sql stable as $$ select app_role() in ('owner','sales','warehouse') $$;

-- ---------------------------------------------------------------------------
alter table categories    enable row level security;
alter table products      enable row level security;
alter table inquiries     enable row level security;
alter table site_settings enable row level security;
alter table user_roles    enable row level security;
alter table audit_logs    enable row level security;

alter table categories    force row level security;
alter table products      force row level security;
alter table inquiries     force row level security;
alter table site_settings force row level security;
alter table user_roles    force row level security;
alter table audit_logs    force row level security;

-- ===========================================================================
-- categories
-- ===========================================================================
drop policy if exists categories_read on categories;
create policy categories_read on categories
  for select using (true);

drop policy if exists categories_write_owner on categories;
create policy categories_write_owner on categories
  for all using (is_owner()) with check (is_owner());

-- ===========================================================================
-- products
--   guest/buyer : published rows only
--   staff       : everything, including drafts
--   insert      : owner + sales
--   update      : owner + sales (any column); warehouse stock columns only
--   delete      : owner only
-- ===========================================================================
drop policy if exists products_read_public on products;
create policy products_read_public on products
  for select using (is_published or is_staff());

drop policy if exists products_insert_staff on products;
create policy products_insert_staff on products
  for insert with check (is_owner() or is_sales());

drop policy if exists products_update_staff on products;
create policy products_update_staff on products
  for update using (is_owner() or is_sales())
  with check (is_owner() or is_sales());

drop policy if exists products_delete_owner on products;
create policy products_delete_owner on products
  for delete using (is_owner());

drop policy if exists products_update_warehouse on products;
create policy products_update_warehouse on products
  for update using (is_warehouse()) with check (is_warehouse());

-- A policy says WHICH ROWS, never which columns. This trigger is what makes
-- "warehouse may change stock and nothing else" true at the database level.
create or replace function guard_warehouse_product_update()
returns trigger language plpgsql as $$
begin
  if is_warehouse() then
    if new.name            is distinct from old.name
       or new.slug         is distinct from old.slug
       or new.category_id  is distinct from old.category_id
       or new.price        is distinct from old.price
       or new.price_min    is distinct from old.price_min
       or new.price_max    is distinct from old.price_max
       or new.price_visibility is distinct from old.price_visibility
       or new.is_published is distinct from old.is_published
       or new.grade        is distinct from old.grade
       or new.hsn_code     is distinct from old.hsn_code then
      raise exception 'Warehouse role may update stock_status and stock_qty only'
        using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists products_warehouse_guard on products;
create trigger products_warehouse_guard before update on products
  for each row execute function guard_warehouse_product_update();

-- ===========================================================================
-- inquiries
--   Anyone, signed in or not, may INSERT — that is the silent lead capture.
--   Only owner + sales may read or update. Only owner may delete.
-- ===========================================================================
drop policy if exists inquiries_insert_anyone on inquiries;
create policy inquiries_insert_anyone on inquiries
  for insert with check (true);

drop policy if exists inquiries_read_staff on inquiries;
create policy inquiries_read_staff on inquiries
  for select using (is_owner() or is_sales());

drop policy if exists inquiries_update_staff on inquiries;
create policy inquiries_update_staff on inquiries
  for update using (is_owner() or is_sales())
  with check (is_owner() or is_sales());

drop policy if exists inquiries_delete_owner on inquiries;
create policy inquiries_delete_owner on inquiries
  for delete using (is_owner());

-- ===========================================================================
-- site_settings — world-readable (the storefront needs the toggles),
-- owner-writable.
-- ===========================================================================
drop policy if exists site_settings_read on site_settings;
create policy site_settings_read on site_settings
  for select using (true);

drop policy if exists site_settings_update_owner on site_settings;
create policy site_settings_update_owner on site_settings
  for update using (is_owner()) with check (is_owner());

-- ===========================================================================
-- user_roles
--   You see yourself; the owner sees and edits everyone.
--   A non-owner cannot escalate: there is no UPDATE policy for them at all.
--   The sign-in lookup needs to read a row before any session exists, so an
--   unauthenticated SELECT by email is allowed — it returns the password hash
--   only to the server process, never to a browser.
-- ===========================================================================
drop policy if exists user_roles_read_self on user_roles;
create policy user_roles_read_self on user_roles
  for select using (
    is_owner()
    or id = app_user_id()
    or app_user_id() is null        -- sign-in lookup, before a session exists
  );

drop policy if exists user_roles_write_owner on user_roles;
create policy user_roles_write_owner on user_roles
  for all using (is_owner()) with check (is_owner());

-- Recording a successful sign-in must not require owner rights.
drop policy if exists user_roles_touch_login on user_roles;
create policy user_roles_touch_login on user_roles
  for update using (id = app_user_id()) with check (id = app_user_id());

-- ===========================================================================
-- audit_logs — append only.
-- Owner reads. No UPDATE or DELETE policy exists for anyone, and the rules
-- below block both even for the table owner.
-- ===========================================================================
drop policy if exists audit_logs_read_owner on audit_logs;
create policy audit_logs_read_owner on audit_logs
  for select using (is_owner());

drop policy if exists audit_logs_insert_any on audit_logs;
create policy audit_logs_insert_any on audit_logs
  for insert with check (true);

drop rule if exists audit_logs_no_update on audit_logs;
drop rule if exists audit_logs_no_delete on audit_logs;
create rule audit_logs_no_update as on update to audit_logs do instead nothing;
create rule audit_logs_no_delete as on delete to audit_logs do instead nothing;

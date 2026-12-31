-- ============================================================================
-- Unitech Tradex — 0001 schema  (plain PostgreSQL 14+)
-- B2B industrial goods trading: welding electrodes, MIG wire, TIG wire,
-- industrial consumables.
-- ============================================================================

create extension if not exists "pgcrypto";
create extension if not exists "pg_trgm";

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
do $$ begin
  create type user_role as enum ('owner','sales','warehouse','buyer','guest');
exception when duplicate_object then null; end $$;

do $$ begin
  create type stock_status as enum ('in_stock','low_stock','on_order');
exception when duplicate_object then null; end $$;

do $$ begin
  create type price_visibility as enum ('exact','range','request');
exception when duplicate_object then null; end $$;

do $$ begin
  create type inquiry_status as enum ('new','whatsapp_initiated','quoted','won','lost');
exception when duplicate_object then null; end $$;

do $$ begin
  create type inquiry_source as enum ('product','rfq_cart','floating');
exception when duplicate_object then null; end $$;

do $$ begin
  create type uom as enum ('kg','box','spool','pcs');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- Request identity
--
-- Plain Postgres has no auth.uid(). The application sets transaction-local
-- GUCs (see src/lib/db/index.ts -> withActor) and everything below reads them.
-- SET LOCAL means the value dies with the transaction, so a pooled connection
-- can never carry one caller's identity into the next request.
-- ---------------------------------------------------------------------------
create or replace function app_user_id() returns uuid
language plpgsql stable as $$
declare v text;
begin
  v := current_setting('app.user_id', true);
  if v is null or v = '' then return null; end if;
  return v::uuid;
exception when others then
  return null;
end $$;

create or replace function app_user_email() returns text
language sql stable as $$
  select coalesce(nullif(current_setting('app.user_email', true), ''), 'system')
$$;

create or replace function app_role() returns user_role
language plpgsql stable as $$
declare v text;
begin
  v := current_setting('app.user_role', true);
  if v is null or v = '' then return 'guest'::user_role; end if;
  return v::user_role;
exception when others then
  return 'guest'::user_role;
end $$;

-- ---------------------------------------------------------------------------
-- user_roles — staff members and registered buyers
-- ---------------------------------------------------------------------------
create table if not exists user_roles (
  id            uuid primary key default gen_random_uuid(),
  email         text not null unique,
  full_name     text,
  -- scrypt hash written by src/lib/auth/password.ts. Null = cannot sign in.
  password_hash text,
  role          user_role not null default 'buyer',
  is_active     boolean not null default true,
  last_login_at timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

comment on table user_roles is
  'Authoritative role assignment. The session cookie proves identity only; the role is always read from here.';

create index if not exists user_roles_email_idx on user_roles (lower(email));

-- ---------------------------------------------------------------------------
-- categories
-- ---------------------------------------------------------------------------
create table if not exists categories (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique,
  name         text not null,
  description  text,
  icon         text,
  sort_order   int not null default 0,
  -- Per-category override of the global price switch. NULL = inherit global.
  show_prices  boolean,
  created_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- products (SKU level)
-- ---------------------------------------------------------------------------
create table if not exists products (
  id               uuid primary key default gen_random_uuid(),
  slug             text not null unique,
  name             text not null,
  category_id      uuid not null references categories(id) on delete restrict,
  brand            text,
  grade            text,               -- AWS / IS classification
  diameter_mm      numeric(6,2),
  length_mm        numeric(7,2),
  material         text,
  flux_type        text,
  hsn_code         text,
  moq              numeric(10,2) not null default 1,
  moq_unit         uom not null default 'kg',
  pack_weight_kg   numeric(8,2),
  packaging        text,
  price            numeric(12,2),
  price_min        numeric(12,2),
  price_max        numeric(12,2),
  price_visibility price_visibility,   -- NULL = inherit category/global
  stock_status     stock_status not null default 'in_stock',
  stock_qty        numeric(12,2) not null default 0,
  unit             uom not null default 'kg',
  images           text[] not null default '{}',
  datasheet_url    text,
  description      text,
  is_published     boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint products_price_range_ck
    check (price_min is null or price_max is null or price_min <= price_max)
);

create index if not exists products_category_idx  on products(category_id);
create index if not exists products_published_idx on products(is_published);
create index if not exists products_stock_idx     on products(stock_status);
create index if not exists products_grade_idx     on products(grade);
create index if not exists products_diameter_idx  on products(diameter_mm);
-- Trigram index powers the sticky header search (name / grade / AWS code).
create index if not exists products_search_idx on products using gin (
  (coalesce(name,'') || ' ' || coalesce(grade,'') || ' ' || coalesce(brand,'')) gin_trgm_ops
);

-- ---------------------------------------------------------------------------
-- inquiries — every WhatsApp tap lands here BEFORE the handoff
-- ---------------------------------------------------------------------------
create table if not exists inquiries (
  id             uuid primary key default gen_random_uuid(),
  items          jsonb not null default '[]'::jsonb,
  buyer_name     text,
  buyer_company  text,
  buyer_phone    text,
  buyer_city     text,
  message        text,
  source         inquiry_source not null default 'product',
  status         inquiry_status not null default 'new',
  notes          text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index if not exists inquiries_status_idx  on inquiries(status);
create index if not exists inquiries_created_idx on inquiries(created_at desc);

-- ---------------------------------------------------------------------------
-- site_settings — single row, owner-controlled
-- ---------------------------------------------------------------------------
create table if not exists site_settings (
  id                          int primary key default 1,
  company_name                text not null default 'Unitech Tradex',
  whatsapp_number             text not null default '919327882133',
  whatsapp_greeting           text not null default 'Hello Unitech Tradex,',
  show_prices_publicly        boolean not null default true,
  default_price_visibility    price_visibility not null default 'range',
  show_exact_stock            boolean not null default false,
  require_login_for_datasheet boolean not null default false,
  require_buyer_info          boolean not null default false,
  floating_whatsapp_enabled   boolean not null default true,
  updated_at                  timestamptz not null default now(),
  constraint site_settings_singleton_ck check (id = 1)
);

insert into site_settings (id) values (1) on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- audit_logs — append only
-- ---------------------------------------------------------------------------
create table if not exists audit_logs (
  id           uuid primary key default gen_random_uuid(),
  actor_id     uuid references user_roles(id) on delete set null,
  actor_email  text not null default 'system',
  actor_role   user_role not null default 'guest',
  action       text not null,
  entity       text not null,
  entity_id    text,
  entity_label text,
  before       jsonb,
  after        jsonb,
  created_at   timestamptz not null default now()
);

create index if not exists audit_logs_created_idx on audit_logs(created_at desc);
create index if not exists audit_logs_entity_idx  on audit_logs(entity, entity_id);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
create or replace function touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists products_touch on products;
create trigger products_touch before update on products
  for each row execute function touch_updated_at();

drop trigger if exists inquiries_touch on inquiries;
create trigger inquiries_touch before update on inquiries
  for each row execute function touch_updated_at();

drop trigger if exists user_roles_touch on user_roles;
create trigger user_roles_touch before update on user_roles
  for each row execute function touch_updated_at();

drop trigger if exists site_settings_touch on site_settings;
create trigger site_settings_touch before update on site_settings
  for each row execute function touch_updated_at();

-- ---------------------------------------------------------------------------
-- Audit triggers
--
-- Price, stock and role changes are recorded by the database itself, so an
-- edit made directly in psql — outside this portal — is logged too.
-- ---------------------------------------------------------------------------
create or replace function audit_product_changes()
returns trigger language plpgsql as $$
declare changed text[] := '{}';
begin
  if new.price is distinct from old.price
     or new.price_min is distinct from old.price_min
     or new.price_max is distinct from old.price_max then
    changed := changed || 'price'::text;
  end if;
  if new.stock_status is distinct from old.stock_status
     or new.stock_qty is distinct from old.stock_qty then
    changed := changed || 'stock'::text;
  end if;
  if new.is_published is distinct from old.is_published then
    changed := changed || 'published'::text;
  end if;

  if array_length(changed, 1) is null then return new; end if;

  insert into audit_logs (actor_id, actor_email, actor_role, action, entity, entity_id, entity_label, before, after)
  values (
    app_user_id(), app_user_email(), app_role(),
    'product.' || array_to_string(changed, '+') || '.update',
    'product', new.id::text, new.name,
    jsonb_build_object('price', old.price, 'price_min', old.price_min, 'price_max', old.price_max,
                       'stock_status', old.stock_status, 'stock_qty', old.stock_qty,
                       'is_published', old.is_published),
    jsonb_build_object('price', new.price, 'price_min', new.price_min, 'price_max', new.price_max,
                       'stock_status', new.stock_status, 'stock_qty', new.stock_qty,
                       'is_published', new.is_published)
  );
  return new;
end $$;

drop trigger if exists products_audit on products;
create trigger products_audit after update on products
  for each row execute function audit_product_changes();

create or replace function audit_role_changes()
returns trigger language plpgsql as $$
declare changed text[] := '{}';
begin
  if new.role      is distinct from old.role      then changed := changed || 'role'::text; end if;
  if new.is_active is distinct from old.is_active then changed := changed || 'active'::text; end if;
  if array_length(changed, 1) is null then return new; end if;

  insert into audit_logs (actor_id, actor_email, actor_role, action, entity, entity_id, entity_label, before, after)
  values (
    app_user_id(), app_user_email(), app_role(),
    'user.' || array_to_string(changed, '+') || '.update',
    'user', new.id::text, new.email,
    jsonb_build_object('role', old.role, 'is_active', old.is_active),
    jsonb_build_object('role', new.role, 'is_active', new.is_active)
  );
  return new;
end $$;

drop trigger if exists user_roles_audit on user_roles;
create trigger user_roles_audit after update on user_roles
  for each row execute function audit_role_changes();

-- Records only the keys that actually changed, so the owner's audit page reads
-- as a list of decisions rather than two dumps of the whole settings row.
create or replace function audit_settings_changes()
returns trigger language plpgsql as $$
declare
  before_j jsonb := '{}'::jsonb;
  after_j  jsonb := '{}'::jsonb;
  k text;
begin
  for k in select jsonb_object_keys(to_jsonb(new)) loop
    if k = 'updated_at' then continue; end if;
    if to_jsonb(new) -> k is distinct from to_jsonb(old) -> k then
      before_j := before_j || jsonb_build_object(k, to_jsonb(old) -> k);
      after_j  := after_j  || jsonb_build_object(k, to_jsonb(new) -> k);
    end if;
  end loop;

  if after_j = '{}'::jsonb then return new; end if;

  insert into audit_logs (actor_id, actor_email, actor_role, action, entity, entity_id, entity_label, before, after)
  values (
    app_user_id(), app_user_email(), app_role(),
    'settings.update', 'site_settings', '1', 'Global settings',
    before_j, after_j
  );
  return new;
end $$;

drop trigger if exists site_settings_audit on site_settings;
create trigger site_settings_audit after update on site_settings
  for each row execute function audit_settings_changes();

-- ---------------------------------------------------------------------------
-- The business must never be able to lock itself out.
-- ---------------------------------------------------------------------------
create or replace function guard_last_owner()
returns trigger language plpgsql as $$
declare owner_count int;
begin
  if (tg_op = 'UPDATE' and old.role = 'owner' and (new.role <> 'owner' or not new.is_active))
     or (tg_op = 'DELETE' and old.role = 'owner') then
    select count(*) into owner_count
      from user_roles where role = 'owner' and is_active and id <> old.id;
    if owner_count = 0 then
      raise exception 'Cannot remove the last active owner' using errcode = '23514';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

drop trigger if exists user_roles_last_owner on user_roles;
create trigger user_roles_last_owner before update or delete on user_roles
  for each row execute function guard_last_owner();

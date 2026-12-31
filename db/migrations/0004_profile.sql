-- ===========================================================================
-- 0004_profile.sql
--
-- Self-service profile: a signed-in member of staff may change their own
-- name, email address and password without the owner, and without the
-- `npm run db:passwd` command line.
--
-- Two things have to become true at the database level before that is safe.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1. Changing a password must end every other session.
--
-- Sessions are stateless signed cookies, so there is no session table to
-- delete from. Recording when the password last changed gives the same result
-- for free: `getActor` refuses any cookie issued before this moment, so a
-- stolen cookie dies the instant its owner changes their password. Without it,
-- "change my password" would be half a feature.
-- ---------------------------------------------------------------------------
alter table user_roles add column if not exists password_changed_at timestamptz;

comment on column user_roles.password_changed_at is
  'Sessions issued before this instant are rejected. Set on every password change.';

-- ---------------------------------------------------------------------------
-- 2. A self-update must not be able to grant itself a role.
--
-- `user_roles_touch_login` already lets any signed-in user UPDATE their own
-- row -- it exists so recording a sign-in does not need owner rights. A policy
-- chooses rows and never columns, so that grant covers `role` and `is_active`
-- as much as `last_login_at`. Nothing in the application wrote those columns
-- on a self-update before, so the hole was unreachable; a profile form makes
-- it reachable. This closes it at the table, where it holds for psql too.
--
-- The owner is exempt: owner edits go through `user_roles_write_owner`, and
-- `guard_last_owner` already stops the business locking itself out.
-- ---------------------------------------------------------------------------
create or replace function guard_self_user_update()
returns trigger language plpgsql as $$
begin
  if is_owner() then
    return new;
  end if;

  if new.id is distinct from old.id
     or new.role is distinct from old.role
     or new.is_active is distinct from old.is_active
     or new.created_at is distinct from old.created_at then
    raise exception
      'You may change your own name, email and password only'
      using errcode = '42501';
  end if;

  return new;
end $$;

drop trigger if exists user_roles_self_guard on user_roles;
create trigger user_roles_self_guard before update on user_roles
  for each row execute function guard_self_user_update();

-- ---------------------------------------------------------------------------
-- 3. Audit the rest of the account, not just the role.
--
-- Replaces the version in 0001_schema.sql. A password change is recorded as
-- having happened; the hash itself is never written to the audit log.
-- ---------------------------------------------------------------------------
create or replace function audit_role_changes()
returns trigger language plpgsql as $$
declare changed text[] := '{}';
begin
  if new.role          is distinct from old.role          then changed := changed || 'role'::text;     end if;
  if new.is_active     is distinct from old.is_active     then changed := changed || 'active'::text;   end if;
  if new.full_name     is distinct from old.full_name     then changed := changed || 'name'::text;     end if;
  if lower(new.email)  is distinct from lower(old.email)  then changed := changed || 'email'::text;    end if;
  if new.password_hash is distinct from old.password_hash then changed := changed || 'password'::text; end if;

  if array_length(changed, 1) is null then return new; end if;

  insert into audit_logs (actor_id, actor_email, actor_role, action, entity, entity_id, entity_label, before, after)
  values (
    app_user_id(), app_user_email(), app_role(),
    'user.' || array_to_string(changed, '+') || '.update',
    'user', new.id::text, new.email,
    jsonb_build_object('role', old.role, 'is_active', old.is_active,
                       'full_name', old.full_name, 'email', old.email),
    jsonb_build_object('role', new.role, 'is_active', new.is_active,
                       'full_name', new.full_name, 'email', new.email)
  );
  return new;
end $$;

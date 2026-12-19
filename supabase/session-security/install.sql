-- REVIEWED INSTALL STEP. Enforcement starts OFF. Enable the Auth Hook
-- in the dashboard and test with isolated accounts before running activate.sql.
-- Existing PostgREST pre-request and Storage receipts/catalog RLS call the
-- guard below. No auth.sessions or refresh-token rows are deleted by this SQL.
begin;

create table private.active_student_sessions (
    user_id uuid primary key references auth.users(id) on delete cascade,
    session_id uuid not null,
    created_at timestamptz not null
);
-- Deliberately no FK to auth.sessions: retaining the last accepted session ID
-- prevents a previous session becoming valid after the newest logs out.
create table private.platform_session_control (
    singleton boolean primary key default true check (singleton),
    enabled boolean not null default false
);
insert into private.platform_session_control (singleton, enabled) values (true, false);
-- Empty by default: only expressly enrolled synthetic test accounts can be
-- affected before the global switch is enabled.
create table private.platform_session_test_users (
    user_id uuid primary key references auth.users(id) on delete cascade
);

alter table private.active_student_sessions enable row level security;
alter table private.platform_session_control enable row level security;
alter table private.platform_session_test_users enable row level security;
revoke all on private.active_student_sessions, private.platform_session_control,
    private.platform_session_test_users from public, anon, authenticated, service_role;
grant usage on schema private, public to supabase_auth_admin;
grant select, insert, update on private.active_student_sessions to supabase_auth_admin;
grant select on private.platform_session_control, private.platform_session_test_users to supabase_auth_admin;
create policy platform_hook_sessions on private.active_student_sessions
    for all to supabase_auth_admin using (true) with check (true);
create policy platform_hook_control on private.platform_session_control
    for select to supabase_auth_admin using (true);
create policy platform_hook_test_users on private.platform_session_test_users
    for select to supabase_auth_admin using (true);
grant select (user_id) on public.admins to supabase_auth_admin;
create policy platform_hook_reads_admins on public.admins
    for select to supabase_auth_admin using (true);

-- Only the trusted Auth service can execute the hook.
create function public.platform_access_token_hook(event jsonb)
returns jsonb language plpgsql security invoker set search_path = ''
as $$
declare
    uid uuid := (event->>'user_id')::uuid;
    sid uuid := (event->'claims'->>'session_id')::uuid;
    method text := event->>'authentication_method';
    started_at timestamptz;
    enforcement boolean;
begin
    select c.enabled into enforcement from private.platform_session_control c where c.singleton;
    -- In canary mode, do not even query or modify session data for normal users.
    if enforcement is false and not exists (
        select 1 from private.platform_session_test_users t where t.user_id = uid
    ) then
        return jsonb_build_object('claims', event->'claims');
    end if;

    select s.created_at into started_at
    from auth.sessions s
    where s.id = sid and s.user_id = uid;

    if started_at is null or method is null then
        return jsonb_build_object('error', jsonb_build_object(
            'http_code', 401, 'message', 'Invalid session'));
    end if;

    -- Refresh never claims the account. For all other Auth methods, newer
    -- session creation time wins; a stable UUID tie-breaker makes races deterministic.
    if method <> 'token_refresh' then
        insert into private.active_student_sessions as a
            (user_id, session_id, created_at)
        values (uid, sid, started_at)
        on conflict (user_id) do update set
            session_id = excluded.session_id, created_at = excluded.created_at
        where (excluded.created_at, excluded.session_id)
            > (a.created_at, a.session_id);
    end if;

    if exists (
        select 1 from public.admins where user_id = uid
    ) or exists (
        select 1 from private.active_student_sessions
        where user_id = uid and session_id = sid
    ) then
        return jsonb_build_object('claims', event->'claims');
    end if;

    return jsonb_build_object('error', jsonb_build_object(
        'http_code', 401, 'message', 'Session replaced'));
end;
$$;

revoke all on function public.platform_access_token_hook(jsonb)
    from public, anon, authenticated, service_role;
grant execute on function public.platform_access_token_hook(jsonb) to supabase_auth_admin;

-- Existing pre-request RPC and Storage restrictive policy use this helper.
-- Role and identity come from verified request claims; admin membership
-- is read from the server-controlled table on every check.
create or replace function private.platform_session_is_active()
returns boolean language sql stable security definer set search_path = ''
as $$
    select exists (
        select 1 from auth.sessions s
        where s.id = case
            when (auth.jwt()->>'session_id') ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
                then (auth.jwt()->>'session_id')::uuid
            end
          and s.user_id = auth.uid()
          and (
              (
                (select c.enabled from private.platform_session_control c where c.singleton) is false
                and not exists (
                    select 1 from private.platform_session_test_users t where t.user_id = auth.uid()
                )
              )
              or (
                (s.not_after is null or s.not_after > now())
                and (
                    exists (select 1 from public.admins a where a.user_id = auth.uid())
                    or exists (
                        select 1 from private.active_student_sessions a
                        where a.user_id = auth.uid() and a.session_id = s.id
                    )
                )
              )
          )
    );
$$;

revoke all on function private.platform_session_is_active() from public, anon;
grant execute on function private.platform_session_is_active() to authenticated;

-- Fail installation if the expected integration is missing rather than
-- silently leaving the API unprotected.
do $$
begin
  if to_regprocedure('public.check_platform_api_session()') is null then
    raise exception 'Existing platform pre-request function missing';
  end if;
end;
$$;

commit;

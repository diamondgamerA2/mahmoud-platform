import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const sql = name => readFile(new URL('../supabase/session-security/' + name + '.sql', import.meta.url), 'utf8');
const uid = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const [student, admin, other] = [uid(1), uid(2), uid(3)];
const [a,b,c,d,e,f,g,h,i] = [11,12,13,14,15,16,17,18,19].map(uid);

test('SQL: isolated roles, Auth-hook events, stale JWTs, receipts, admin exemption, rollback', async () => {
 const db = new PGlite();
 try {
 await db.exec(`
   create role anon;
   create role authenticated;
   create role service_role;
   create role supabase_auth_admin;
   create schema auth;
   create schema private;
   create schema storage;
   create table auth.users(id uuid primary key);
   create table auth.sessions(id uuid primary key, user_id uuid not null references auth.users(id), created_at timestamptz not null, not_after timestamptz);
   create table public.admins(user_id uuid primary key);
   alter table public.admins enable row level security;
   grant usage on schema auth to supabase_auth_admin, authenticated, anon;
   grant select on auth.sessions to supabase_auth_admin;
   grant usage on schema private to authenticated;
   create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb) $$;
   create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
   create function private.platform_session_is_active() returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from auth.sessions s where s.id::text=auth.jwt()->>'session_id' and s.user_id=auth.uid()) $$;
   create function public.check_platform_api_session() returns void language plpgsql stable security definer set search_path='' as $$ begin if auth.jwt()->>'role'='authenticated' and not private.platform_session_is_active() then raise sqlstate 'PT401' using message='Session expired'; end if; end; $$;
   create table storage.objects(id int primary key, owner uuid);
   alter table storage.objects enable row level security;
   grant usage on schema storage to authenticated;
   grant select on storage.objects to authenticated;
   create policy student_reads_own on storage.objects for select to authenticated using (owner=auth.uid());
   create policy session_required on storage.objects as restrictive for select to authenticated using ((select private.platform_session_is_active()));
 `);
 await db.exec(await sql('install'));
 await db.query('insert into auth.users(id) values ($1),($2),($3)',[student,admin,other]);
 await db.query('insert into public.admins values ($1)',[admin]);
 await db.query('insert into storage.objects values (1,$1)',[student]);

 async function addSession(who, sid, createdAt, expires=null) { await db.query('insert into auth.sessions values ($1,$2,$3,$4)',[sid,who,createdAt,expires]); }
 async function hook(who,sid,method='password') {
   await db.exec('set role supabase_auth_admin');
   try {
     return (await db.query('select public.platform_access_token_hook($1::jsonb) as result',[JSON.stringify({user_id:who,authentication_method:method,claims:{sub:who,session_id:sid,role:'authenticated'}})])).rows[0].result;
   } finally { await db.exec('reset role'); }
 }
 async function claim(who,sid, role='authenticated') {
   await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({role, sub:who,session_id:sid})]);
 }
 async function check(who,sid,expected) {
   await claim(who,sid);
   await db.exec('set role authenticated');
   try {
     assert.equal((await db.query('select private.platform_session_is_active() as active')).rows[0].active,expected);
     if(expected) await db.query('select public.check_platform_api_session()');
     else await assert.rejects(db.query('select public.check_platform_api_session()'),{code:'PT401'});
   } finally { await db.exec('reset role'); }
 }
 async function receipt(who,sid,count) {
   await claim(who,sid);
   await db.exec('set role authenticated');
   try { assert.equal((await db.query('select * from storage.objects')).rows.length,count); }
   finally { await db.exec('reset role'); }
 }
 const time = n => '2026-01-01T00:00:'+String(n).padStart(2,'0')+'Z';
 await addSession(student,a,time(1));
 await addSession(student,b,time(2));
 await addSession(admin,c,time(1));
 await addSession(admin,d,time(2));
 await addSession(other,e,time(1));
 // Disabled rollout: old sessions and non-recorded sessions still work, and
 // hook calls for ordinary users do not write private registry rows.
 assert.ok((await hook(student,a)).claims);
 assert.ok((await hook(other,e)).claims);
 assert.equal((await db.query('select * from private.active_student_sessions')).rows.length,0);
 await check(student,a,true);
 await check(other,e,true);
 // Enroll synthetic student and admin only. Ordinary users remain unchanged.
 await db.query('insert into private.platform_session_test_users values ($1),($2)',[student,admin]);
 assert.ok((await hook(student,a)).claims);
 await check(student,a,true);
 assert.ok((await hook(student,b)).claims);
 await check(student,a,false);
 await check(student,b,true);
 await check(other,e,true);
 assert.ok((await hook(other,e,'token_refresh')).claims);
 assert.ok((await hook(admin,c)).claims);
 assert.ok((await hook(admin,d)).claims);
 await check(admin,c,true);
 await check(admin,d,true);
 await db.exec(await sql('activate'));
 await check(student,a,false);
 await check(student,b,true);
 await receipt(student,a,0);
 await receipt(student,b,1);
 // Old refresh or old non-refresh event cannot overwrite a newer registry row.
 assert.equal((await hook(student,a,'token_refresh')).error.http_code,401);
 assert.equal((await hook(student,a,'password')).error.http_code,401);
 assert.ok((await hook(student,b,'token_refresh')).claims);
 await check(other,e,false);
 assert.equal((await hook(other,e,'token_refresh')).error.http_code,401);
 // Admin exemption is server-side, checked at each request.
 await check(admin,c,true);
 await check(admin,d,true);
 assert.ok((await hook(admin,c,'token_refresh')).claims);
 assert.ok((await hook(admin,d,'token_refresh')).claims);
 await db.query('delete from public.admins where user_id=$1',[admin]);
 await check(admin,c,false);
 await check(admin,d,true);
 // Logging out newest session does not resurrect old session.
 await db.query('delete from auth.sessions where id=$1',[b]);
 await check(student,a,false);
 await check(student,b,false);
 // New signup/password sessions work and do not trust client-supplied role.
 await addSession(student,f,time(3));
 assert.ok((await hook(student,f,'email/signup')).claims);
 await check(student,f,true);
 // Simulate out-of-order completion and same-time tie breaker.
 await addSession(student,g,time(4));
 await addSession(student,h,time(4));
 assert.ok((await hook(student,h)).claims);
 assert.equal((await hook(student,g)).error.http_code,401);
 await check(student,g,false); await check(student,h,true);
 // Forged user/session ownership, malformed and missing ID are rejected.
 await check(other,h,false);
 await check(student,'malformed',false);
 await check(student,null,false);
 await addSession(student,i,time(5),'2000-01-01T00:00:00Z');
 assert.ok((await hook(student,i)).claims);
 await check(student,i,false);
 // Client cannot invoke the auth hook or modify private control/registry.
 await db.exec('set role authenticated');
 try {
   await assert.rejects(db.query("select public.platform_access_token_hook('{}')"),{code:'42501'});
   await assert.rejects(db.query('select * from private.active_student_sessions'),{code:'42501'});
   await assert.rejects(db.query('update private.platform_session_control set enabled=false'),{code:'42501'});
   await assert.rejects(db.query('select * from private.platform_session_test_users'),{code:'42501'});
 } finally { await db.exec('reset role'); }
 // Anonymous public catalog/recovery pre-request remains allowed.
 await claim(null,null,'anon');
 await db.exec('set role anon');
 try { await db.query('select public.check_platform_api_session()'); }
 finally { await db.exec('reset role'); }
 // Emergency rollback intentionally restores preexisting session behavior.
 await db.exec(await sql('deactivate'));
 await check(student,a,true);
 await check(student,b,false);
 console.log('Verified SQL permissions, 2 synthetic students + 1 synthetic admin, inactive rollout, test-only canary, latest session, logout, refresh, receipt RLS, role changes, expiry, rollback.');
 } finally { await db.close(); }
});

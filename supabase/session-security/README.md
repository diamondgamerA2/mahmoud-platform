# Server-side single student session (review branch)

**Do not activate global enforcement or deploy the frontend until real Auth/REST/Storage tests pass.** This repository's Supabase project did not support development branching on its current plan. With explicit owner approval, the installation can run on the production project in dormant mode; the hook and guard bypass non-canary accounts while the global switch is off. The initial local tests use an isolated PostgreSQL/WASM engine with synthetic IDs and a mocked Auth event/claims contract.

## Deployment checklist

1. Verify the target project and existing `public.check_platform_api_session()` as production. This RPC must be configured as `authenticator.pgrst.db_pre_request` and must raise PT401 when `private.platform_session_is_active()` fails. Verify the existing restrictive policy on `storage.objects` for receipts/catalog also calls the helper. Supabase pre-request only covers PostgREST, not Storage, Realtime or Auth. Require the helper explicitly for any additional sensitive tables, services or Edge Functions; do not use service-role credentials in browser code. Check grants and RLS.
2. Apply `install.sql` using the Supabase SQL editor (or migration tool). It installs the hook and registry but **leaves session enforcement disabled and the canary allowlist empty**. Ordinary logins and existing session-presence checks retain their previous behavior. It does not delete or alter auth session rows. The registry is private.
3. In Authentication > Hooks, enable the Custom Access Token Postgres hook `public.platform_access_token_hook`. If a hook was already configured, do not overwrite it; integrate and retest. Keep the global Single session per user setting OFF to preserve the admin exemption. Set JWT expiry to 600 seconds if appropriate, keep refresh-token rotation on and reuse interval at its default (10 seconds). These settings are global; changing them is a separate deployment step.
4. Create dedicated clearly labeled test-only student and admin accounts. Add only their verified IDs to `private.platform_session_test_users` using the SQL editor. Never place a real student or manager account in this table. Global `enabled` remains false. In direct API tests use the publishable key, independently signed-in sessions and credentials for these test accounts only (no service-role JWT). If a separate staging project is available, configure the preview with its own URL/key. The checked-in JS still points to production.
5. In canary mode, test real sign-in/sign-up, parallel login, old access-token API calls and Storage with the old student session still unexpired, old refresh, latest logout (no resurrection), admin parallel sessions, reset/change password, logout local, video/file/quiz gates and browser offline behavior. Confirm actual Auth hook error statuses and database hook permissions. Review Security and Performance advisors.
6. For production: coordinate the hook, new frontend and activation in a maintenance window. Deploy the new frontend (removes browser sign-out-others), avoid a prolonged disabled interval and ensure stale login-page assets are replaced. Activate only after canary (or staging) passes and explicit production approval. Existing unregistered students will have to sign in again; this is intentional. Existing admins remain exempt if their Auth session still exists. The active registry is ordered by immutable session creation time, with UUID tie-breaker for equal timestamps; refresh cannot claim a session.
7. Emergency rollback: run `deactivate.sql` (restores presence-only guard and empties the test-only list, intentionally relaxes single-session enforcement). If needed disable the Auth Hook in the Dashboard and revert the client commit to restore the previous browser-based sign-out-others logic. The registry is retained to avoid dangerous destructive rollback. No global JWT key rotation.

## Limitations

- This binds one Auth session, not one physical device. Tabs sharing the same token are a single session. Copying/stolen tokens requires separate mitigations.
- Older JWTs remain signed until expiry. Guard rejects old REST requests and the existing Storage RLS denies protected object requests. The hook refuses renewal when enforcement is enabled; it does not physically delete old Auth session/refresh rows. Other Auth endpoints and services not checking this guard may still accept an unexpired JWT (including Auth sign-out scopes depending on Auth behavior). Already in-flight requests and previously issued URLs cannot be retroactively cancelled. An iframe already displaying content is removed in the cooperating browser on session-end detection; provider-side signed URLs/token authorization are needed for stronger media revocation.
- Local tests exercise SQL role privileges and mocked auth claims/events, not GoTrue/PostgREST/Storage HTTP integration, exact concurrency across real sessions, or the Dashboard configuration. Mock test accounts are not real Supabase accounts.
- The separate registry switch intentionally fails closed for students if its control row is missing. An admin must still present a live, owned Auth session; demotion limits the former admin to the latest recorded session.

## Local test

```sh
cd tests
npm ci
npm test
```

Tests do not contact Supabase. Test dependencies are isolated under tests/ so the root remains a static Cloudflare Worker project.

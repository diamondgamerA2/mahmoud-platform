-- Run only AFTER the hook is enabled and verified on the intended project,
-- the new client is deployed, and test-only end-to-end checks pass.
-- Existing student sessions not recorded by the hook must log in again.
update private.platform_session_control set enabled = true where singleton;

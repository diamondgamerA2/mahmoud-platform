-- Emergency rollback of enforcement (does not drop the registry or hook).
-- Restores the session-existence check; re-enable the former client
-- sign-out-others logic separately if rolling back the frontend.
update private.platform_session_control set enabled = false where singleton;

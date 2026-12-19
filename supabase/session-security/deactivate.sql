-- Emergency rollback of enforcement; no Auth users or sessions are deleted.
begin;
update private.platform_session_control set enabled = false where singleton;
delete from private.platform_session_test_users;
commit;

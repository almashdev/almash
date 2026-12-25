-- 0038: the customer login is switched on for Ajar (REQ-114), the first brand. The owner approved it on Dec 25.
-- It writes the same column as the switch under Businesses, once: the owner can switch it off there at any time and it
-- stays off, because a migration runs only once. Every other brand stays as it is.
-- docs/changes/hub-0038.md. Test: hub/db/tests/33_customer_login.sql.
update hub.business set customer_login = true where slug = 'ajar' and not customer_login;

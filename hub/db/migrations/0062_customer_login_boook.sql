-- 0062: the customer login is switched on for Boook (REQ-114), the last open brand. As 0038 and 0060: it writes the switch under
-- Businesses once, and the owner can switch it off there. docs/changes/hub-0062.md. Test: hub/db/tests/60_customer_login_more.sql.
update hub.business set customer_login = true where slug = 'boook' and not customer_login;

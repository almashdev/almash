-- settings (migration 0035): a value that cannot be right is refused, every value in use today is accepted.
select test.suite('15 setting values');
select test.eq('no setting in use is refused', (select count(*)::int from app.setting where app.setting_problem(key, value) is not null), 0);
select test.throws('a cap below zero', $$select app.door(test.id('staff:ada'), 'aal2', 'admin_do', 'setting_save', '{"key":"ses_daily_cap","value":-4}')$$, 'whole number');
select test.throws('a reply address that is no address', $$select app.door(test.id('staff:ada'), 'aal2', 'admin_do', 'setting_save', '{"key":"email_reply_to","value":"notanemail"}')$$, 'email address');
select test.throws('a list with one bad address', $$select app.door(test.id('staff:ada'), 'aal2', 'admin_do', 'setting_save', '{"key":"enquiry_notify","value":["a@example.test","b"]}')$$, 'not an email address');
select test.lives('a good address', $$select app.door(test.id('staff:ada'), 'aal2', 'admin_do', 'setting_save', '{"key":"email_reply_to","value":"hello@example.test"}')$$);

-- ============================================================
-- 006_email_templates.sql
-- Email templates table — per brand, per email type
-- Editable via /admin/templates dashboard
-- ============================================================

create table if not exists email_templates (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  source text not null,
  email_type text not null,
  subject text not null,
  html_body text not null,
  unique(source, email_type)
);

create index if not exists idx_email_templates_source_type on email_templates(source, email_type);

-- Auto-update updated_at
create or replace function update_email_templates_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists email_templates_updated_at on email_templates;
create trigger email_templates_updated_at
  before update on email_templates
  for each row execute function update_email_templates_updated_at();

-- RLS: service role only
alter table email_templates enable row level security;

create policy "email_templates_service_role_all" on email_templates
  for all using (auth.role() = 'service_role');

-- ============================================================
-- Seed default templates for all 5 sources × 8 email types
-- Variables supported in html_body: {{name}}, {{brandName}}, {{inquiry}}
-- ============================================================

insert into email_templates (source, email_type, subject, html_body) values

-- -------------------------------------------------------
-- cleanguys
-- -------------------------------------------------------
('cleanguys', 'confirmation', 'Thanks for reaching out to Clean Guys!',
'<!DOCTYPE html><html><body style="font-family:sans-serif;color:#333;max-width:600px;margin:0 auto;padding:24px;">
<h2>Clean Guys</h2>
<p>Hi {{name}},</p>
<p>Thanks for reaching out! We''ve received your inquiry and will get back to you shortly.</p>
{{inquiry_block}}
<p>In the meantime, feel free to reply to this email with any questions.</p>
<p>Best,<br/>The Clean Guys Team</p>
<hr style="border:none;border-top:1px solid #eee;margin:24px 0;"/>
<p style="font-size:12px;color:#aaa;">This is an automated confirmation. Reply to reach our team at info@almash.ca.</p>
</body></html>'),

('cleanguys', 'follow_up_12h', 'Following up on your inquiry — Clean Guys',
'<!DOCTYPE html><html><body style="font-family:sans-serif;color:#333;max-width:600px;margin:0 auto;padding:24px;">
<h2>Clean Guys</h2>
<p>Hi {{name}},</p>
<p>We noticed you reached out recently but haven''t received your quote yet. We''d love to help!</p>
<p>Reply to this email or give us a call and we''ll get everything sorted for you.</p>
<p>Best,<br/>The Clean Guys Team</p>
<hr style="border:none;border-top:1px solid #eee;margin:24px 0;"/>
<p style="font-size:12px;color:#aaa;">You''re receiving this because you contacted Clean Guys. Reply to unsubscribe or reach us at info@almash.ca.</p>
</body></html>'),

('cleanguys', 'follow_up_1', 'Clean Guys — Checking in',
'<!DOCTYPE html><html><body style="font-family:sans-serif;color:#333;max-width:600px;margin:0 auto;padding:24px;">
<h2>Clean Guys</h2>
<p>Hi {{name}},</p>
<p>Just following up on your recent inquiry. We want to make sure you have everything you need.</p>
<p>If you have any questions or would like to move forward, simply reply to this email.</p>
<p>Best,<br/>The Clean Guys Team</p>
<hr style="border:none;border-top:1px solid #eee;margin:24px 0;"/>
<p style="font-size:12px;color:#aaa;">You''re receiving this because you contacted Clean Guys. Reply to unsubscribe or reach us at info@almash.ca.</p>
</body></html>'),

('cleanguys', 'follow_up_2', 'Clean Guys — Still here for you',
'<!DOCTYPE html><html><body style="font-family:sans-serif;color:#333;max-width:600px;margin:0 auto;padding:24px;">
<h2>Clean Guys</h2>
<p>Hi {{name}},</p>
<p>We''re checking in one more time — we''d hate to miss the chance to work with you.</p>
<p>Let us know if there''s anything we can do to help or if your needs have changed.</p>
<p>Best,<br/>The Clean Guys Team</p>
<hr style="border:none;border-top:1px solid #eee;margin:24px 0;"/>
<p style="font-size:12px;color:#aaa;">You''re receiving this because you contacted Clean Guys. Reply to unsubscribe or reach us at info@almash.ca.</p>
</body></html>'),

('cleanguys', 'follow_up_3', 'Clean Guys — Final follow-up',
'<!DOCTYPE html><html><body style="font-family:sans-serif;color:#333;max-width:600px;margin:0 auto;padding:24px;">
<h2>Clean Guys</h2>
<p>Hi {{name}},</p>
<p>This is our final follow-up. We completely understand if the timing wasn''t right.</p>
<p>Whenever you''re ready, we''re here. Feel free to reach out at any time.</p>
<p>Best,<br/>The Clean Guys Team</p>
<hr style="border:none;border-top:1px solid #eee;margin:24px 0;"/>
<p style="font-size:12px;color:#aaa;">You''re receiving this because you contacted Clean Guys. Reply to unsubscribe or reach us at info@almash.ca.</p>
</body></html>'),

('cleanguys', 'marketing', 'News & updates from Clean Guys',
'<!DOCTYPE html><html><body style="font-family:sans-serif;color:#333;max-width:600px;margin:0 auto;padding:24px;">
<h2>Clean Guys</h2>
<p>Hi {{name}},</p>
<p>We have some exciting updates from Clean Guys we think you''ll love.</p>
<p>[Add seasonal offers, new services, or promotions here]</p>
<p>Reply to learn more or visit our website.</p>
<p>Best,<br/>The Clean Guys Team</p>
<hr style="border:none;border-top:1px solid #eee;margin:24px 0;"/>
<p style="font-size:12px;color:#aaa;">You''re receiving this because you contacted Clean Guys. Reply to unsubscribe or reach us at info@almash.ca.</p>
</body></html>'),

('cleanguys', 'cross_brand', 'Discover {{brandName}} — from the Almash family',
'<!DOCTYPE html><html><body style="font-family:sans-serif;color:#333;max-width:600px;margin:0 auto;padding:24px;">
<h2>{{brandName}}</h2>
<p>Hi {{name}},</p>
<p>Did you know the Almash family includes {{brandName}}?</p>
<p>[Brief intro to the brand + current offer]</p>
<p>We''d love to introduce you to what we do.</p>
<p>Best,<br/>The {{brandName}} Team</p>
<hr style="border:none;border-top:1px solid #eee;margin:24px 0;"/>
<p style="font-size:12px;color:#aaa;">You''re receiving this because you contacted one of the Almash family of brands. Reply to unsubscribe or reach us at info@almash.ca.</p>
</body></html>'),

('cleanguys', 'notify', 'Update from Clean Guys',
'<!DOCTYPE html><html><body style="font-family:sans-serif;color:#333;max-width:600px;margin:0 auto;padding:24px;">
<h2>Clean Guys</h2>
<p>Hi {{name}},</p>
<p>We have an update for you from Clean Guys.</p>
<p>[Notification content here]</p>
<p>Best,<br/>The Clean Guys Team</p>
<hr style="border:none;border-top:1px solid #eee;margin:24px 0;"/>
<p style="font-size:12px;color:#aaa;">This is a transactional notification from Clean Guys. Reply to reach our team at info@almash.ca.</p>
</body></html>'),

-- -------------------------------------------------------
-- almashauto
-- -------------------------------------------------------
('almashauto', 'confirmation', 'Thanks for reaching out to Almash Auto!',
'<!DOCTYPE html><html><body style="font-family:sans-serif;color:#333;max-width:600px;margin:0 auto;padding:24px;">
<h2>Almash Auto</h2>
<p>Hi {{name}},</p>
<p>Thanks for reaching out! We''ve received your inquiry and will get back to you shortly.</p>
{{inquiry_block}}
<p>In the meantime, feel free to reply to this email with any questions.</p>
<p>Best,<br/>The Almash Auto Team</p>
<hr style="border:none;border-top:1px solid #eee;margin:24px 0;"/>
<p style="font-size:12px;color:#aaa;">This is an automated confirmation. Reply to reach our team at info@almash.ca.</p>
</body></html>'),

('almashauto', 'follow_up_12h', 'Following up on your inquiry — Almash Auto',
'<!DOCTYPE html><html><body style="font-family:sans-serif;color:#333;max-width:600px;margin:0 auto;padding:24px;">
<h2>Almash Auto</h2>
<p>Hi {{name}},</p>
<p>We noticed you reached out recently but haven''t received your quote yet. We''d love to help!</p>
<p>Reply to this email or give us a call and we''ll get everything sorted for you.</p>
<p>Best,<br/>The Almash Auto Team</p>
<hr style="border:none;border-top:1px solid #eee;margin:24px 0;"/>
<p style="font-size:12px;color:#aaa;">You''re receiving this because you contacted Almash Auto. Reply to unsubscribe or reach us at info@almash.ca.</p>
</body></html>'),

('almashauto', 'follow_up_1', 'Almash Auto — Checking in',
'<!DOCTYPE html><html><body style="font-family:sans-serif;color:#333;max-width:600px;margin:0 auto;padding:24px;">
<h2>Almash Auto</h2>
<p>Hi {{name}},</p>
<p>Just following up on your recent inquiry. We want to make sure you have everything you need.</p>
<p>If you have any questions or would like to move forward, simply reply to this email.</p>
<p>Best,<br/>The Almash Auto Team</p>
<hr style="border:none;border-top:1px solid #eee;margin:24px 0;"/>
<p style="font-size:12px;color:#aaa;">You''re receiving this because you contacted Almash Auto. Reply to unsubscribe or reach us at info@almash.ca.</p>
</body></html>'),

('almashauto', 'follow_up_2', 'Almash Auto — Still here for you',
'<!DOCTYPE html><html><body style="font-family:sans-serif;color:#333;max-width:600px;margin:0 auto;padding:24px;">
<h2>Almash Auto</h2>
<p>Hi {{name}},</p>
<p>We''re checking in one more time — we''d hate to miss the chance to work with you.</p>
<p>Let us know if there''s anything we can do to help or if your needs have changed.</p>
<p>Best,<br/>The Almash Auto Team</p>
<hr style="border:none;border-top:1px solid #eee;margin:24px 0;"/>
<p style="font-size:12px;color:#aaa;">You''re receiving this because you contacted Almash Auto. Reply to unsubscribe or reach us at info@almash.ca.</p>
</body></html>'),

('almashauto', 'follow_up_3', 'Almash Auto — Final follow-up',
'<!DOCTYPE html><html><body style="font-family:sans-serif;color:#333;max-width:600px;margin:0 auto;padding:24px;">
<h2>Almash Auto</h2>
<p>Hi {{name}},</p>
<p>This is our final follow-up. We completely understand if the timing wasn''t right.</p>
<p>Whenever you''re ready, we''re here. Feel free to reach out at any time.</p>
<p>Best,<br/>The Almash Auto Team</p>
<hr style="border:none;border-top:1px solid #eee;margin:24px 0;"/>
<p style="font-size:12px;color:#aaa;">You''re receiving this because you contacted Almash Auto. Reply to unsubscribe or reach us at info@almash.ca.</p>
</body></html>'),

('almashauto', 'marketing', 'News & updates from Almash Auto',
'<!DOCTYPE html><html><body style="font-family:sans-serif;color:#333;max-width:600px;margin:0 auto;padding:24px;">
<h2>Almash Auto</h2>
<p>Hi {{name}},</p>
<p>We have some exciting updates from Almash Auto we think you''ll love.</p>
<p>[Add seasonal offers, new services, or promotions here]</p>
<p>Reply to learn more or visit our website.</p>
<p>Best,<br/>The Almash Auto Team</p>
<hr style="border:none;border-top:1px solid #eee;margin:24px 0;"/>
<p style="font-size:12px;color:#aaa;">You''re receiving this because you contacted Almash Auto. Reply to unsubscribe or reach us at info@almash.ca.</p>
</body></html>'),

('almashauto', 'cross_brand', 'Discover {{brandName}} — from the Almash family',
'<!DOCTYPE html><html><body style="font-family:sans-serif;color:#333;max-width:600px;margin:0 auto;padding:24px;">
<h2>{{brandName}}</h2>
<p>Hi {{name}},</p>
<p>Did you know the Almash family includes {{brandName}}?</p>
<p>[Brief intro to the brand + current offer]</p>
<p>We''d love to introduce you to what we do.</p>
<p>Best,<br/>The {{brandName}} Team</p>
<hr style="border:none;border-top:1px solid #eee;margin:24px 0;"/>
<p style="font-size:12px;color:#aaa;">You''re receiving this because you contacted one of the Almash family of brands. Reply to unsubscribe or reach us at info@almash.ca.</p>
</body></html>'),

('almashauto', 'notify', 'Update from Almash Auto',
'<!DOCTYPE html><html><body style="font-family:sans-serif;color:#333;max-width:600px;margin:0 auto;padding:24px;">
<h2>Almash Auto</h2>
<p>Hi {{name}},</p>
<p>We have an update for you from Almash Auto.</p>
<p>[Notification content here]</p>
<p>Best,<br/>The Almash Auto Team</p>
<hr style="border:none;border-top:1px solid #eee;margin:24px 0;"/>
<p style="font-size:12px;color:#aaa;">This is a transactional notification from Almash Auto. Reply to reach our team at info@almash.ca.</p>
</body></html>'),

-- -------------------------------------------------------
-- adrunners
-- -------------------------------------------------------
('adrunners', 'confirmation', 'Thanks for reaching out to Ad Runners!',
'<!DOCTYPE html><html><body style="font-family:sans-serif;color:#333;max-width:600px;margin:0 auto;padding:24px;">
<h2>Ad Runners</h2>
<p>Hi {{name}},</p>
<p>Thanks for reaching out! We''ve received your inquiry and will get back to you shortly.</p>
{{inquiry_block}}
<p>In the meantime, feel free to reply to this email with any questions.</p>
<p>Best,<br/>The Ad Runners Team</p>
<hr style="border:none;border-top:1px solid #eee;margin:24px 0;"/>
<p style="font-size:12px;color:#aaa;">This is an automated confirmation. Reply to reach our team at info@almash.ca.</p>
</body></html>'),

('adrunners', 'follow_up_12h', 'Following up on your inquiry — Ad Runners',
'<!DOCTYPE html><html><body style="font-family:sans-serif;color:#333;max-width:600px;margin:0 auto;padding:24px;">
<h2>Ad Runners</h2>
<p>Hi {{name}},</p>
<p>We noticed you reached out recently but haven''t received your quote yet. We''d love to help!</p>
<p>Reply to this email or give us a call and we''ll get everything sorted for you.</p>
<p>Best,<br/>The Ad Runners Team</p>
<hr style="border:none;border-top:1px solid #eee;margin:24px 0;"/>
<p style="font-size:12px;color:#aaa;">You''re receiving this because you contacted Ad Runners. Reply to unsubscribe or reach us at info@almash.ca.</p>
</body></html>'),

('adrunners', 'follow_up_1', 'Ad Runners — Checking in',
'<!DOCTYPE html><html><body style="font-family:sans-serif;color:#333;max-width:600px;margin:0 auto;padding:24px;">
<h2>Ad Runners</h2>
<p>Hi {{name}},</p>
<p>Just following up on your recent inquiry. We want to make sure you have everything you need.</p>
<p>If you have any questions or would like to move forward, simply reply to this email.</p>
<p>Best,<br/>The Ad Runners Team</p>
<hr style="border:none;border-top:1px solid #eee;margin:24px 0;"/>
<p style="font-size:12px;color:#aaa;">You''re receiving this because you contacted Ad Runners. Reply to unsubscribe or reach us at info@almash.ca.</p>
</body></html>'),

('adrunners', 'follow_up_2', 'Ad Runners — Still here for you',
'<!DOCTYPE html><html><body style="font-family:sans-serif;color:#333;max-width:600px;margin:0 auto;padding:24px;">
<h2>Ad Runners</h2>
<p>Hi {{name}},</p>
<p>We''re checking in one more time — we''d hate to miss the chance to work with you.</p>
<p>Let us know if there''s anything we can do to help or if your needs have changed.</p>
<p>Best,<br/>The Ad Runners Team</p>
<hr style="border:none;border-top:1px solid #eee;margin:24px 0;"/>
<p style="font-size:12px;color:#aaa;">You''re receiving this because you contacted Ad Runners. Reply to unsubscribe or reach us at info@almash.ca.</p>
</body></html>'),

('adrunners', 'follow_up_3', 'Ad Runners — Final follow-up',
'<!DOCTYPE html><html><body style="font-family:sans-serif;color:#333;max-width:600px;margin:0 auto;padding:24px;">
<h2>Ad Runners</h2>
<p>Hi {{name}},</p>
<p>This is our final follow-up. We completely understand if the timing wasn''t right.</p>
<p>Whenever you''re ready, we''re here. Feel free to reach out at any time.</p>
<p>Best,<br/>The Ad Runners Team</p>
<hr style="border:none;border-top:1px solid #eee;margin:24px 0;"/>
<p style="font-size:12px;color:#aaa;">You''re receiving this because you contacted Ad Runners. Reply to unsubscribe or reach us at info@almash.ca.</p>
</body></html>'),

('adrunners', 'marketing', 'News & updates from Ad Runners',
'<!DOCTYPE html><html><body style="font-family:sans-serif;color:#333;max-width:600px;margin:0 auto;padding:24px;">
<h2>Ad Runners</h2>
<p>Hi {{name}},</p>
<p>We have some exciting updates from Ad Runners we think you''ll love.</p>
<p>[Add seasonal offers, new services, or promotions here]</p>
<p>Reply to learn more or visit our website.</p>
<p>Best,<br/>The Ad Runners Team</p>
<hr style="border:none;border-top:1px solid #eee;margin:24px 0;"/>
<p style="font-size:12px;color:#aaa;">You''re receiving this because you contacted Ad Runners. Reply to unsubscribe or reach us at info@almash.ca.</p>
</body></html>'),

('adrunners', 'cross_brand', 'Discover {{brandName}} — from the Almash family',
'<!DOCTYPE html><html><body style="font-family:sans-serif;color:#333;max-width:600px;margin:0 auto;padding:24px;">
<h2>{{brandName}}</h2>
<p>Hi {{name}},</p>
<p>Did you know the Almash family includes {{brandName}}?</p>
<p>[Brief intro to the brand + current offer]</p>
<p>We''d love to introduce you to what we do.</p>
<p>Best,<br/>The {{brandName}} Team</p>
<hr style="border:none;border-top:1px solid #eee;margin:24px 0;"/>
<p style="font-size:12px;color:#aaa;">You''re receiving this because you contacted one of the Almash family of brands. Reply to unsubscribe or reach us at info@almash.ca.</p>
</body></html>'),

('adrunners', 'notify', 'Update from Ad Runners',
'<!DOCTYPE html><html><body style="font-family:sans-serif;color:#333;max-width:600px;margin:0 auto;padding:24px;">
<h2>Ad Runners</h2>
<p>Hi {{name}},</p>
<p>We have an update for you from Ad Runners.</p>
<p>[Notification content here]</p>
<p>Best,<br/>The Ad Runners Team</p>
<hr style="border:none;border-top:1px solid #eee;margin:24px 0;"/>
<p style="font-size:12px;color:#aaa;">This is a transactional notification from Ad Runners. Reply to reach our team at info@almash.ca.</p>
</body></html>'),

-- -------------------------------------------------------
-- buybackprogram
-- -------------------------------------------------------
('buybackprogram', 'confirmation', 'Thanks for reaching out to BuyBack Program!',
'<!DOCTYPE html><html><body style="font-family:sans-serif;color:#333;max-width:600px;margin:0 auto;padding:24px;">
<h2>BuyBack Program</h2>
<p>Hi {{name}},</p>
<p>Thanks for reaching out! We''ve received your inquiry and will get back to you shortly.</p>
{{inquiry_block}}
<p>In the meantime, feel free to reply to this email with any questions.</p>
<p>Best,<br/>The BuyBack Program Team</p>
<hr style="border:none;border-top:1px solid #eee;margin:24px 0;"/>
<p style="font-size:12px;color:#aaa;">This is an automated confirmation. Reply to reach our team at info@almash.ca.</p>
</body></html>'),

('buybackprogram', 'follow_up_12h', 'Following up on your inquiry — BuyBack Program',
'<!DOCTYPE html><html><body style="font-family:sans-serif;color:#333;max-width:600px;margin:0 auto;padding:24px;">
<h2>BuyBack Program</h2>
<p>Hi {{name}},</p>
<p>We noticed you reached out recently but haven''t received your quote yet. We''d love to help!</p>
<p>Reply to this email or give us a call and we''ll get everything sorted for you.</p>
<p>Best,<br/>The BuyBack Program Team</p>
<hr style="border:none;border-top:1px solid #eee;margin:24px 0;"/>
<p style="font-size:12px;color:#aaa;">You''re receiving this because you contacted BuyBack Program. Reply to unsubscribe or reach us at info@almash.ca.</p>
</body></html>'),

('buybackprogram', 'follow_up_1', 'BuyBack Program — Checking in',
'<!DOCTYPE html><html><body style="font-family:sans-serif;color:#333;max-width:600px;margin:0 auto;padding:24px;">
<h2>BuyBack Program</h2>
<p>Hi {{name}},</p>
<p>Just following up on your recent inquiry. We want to make sure you have everything you need.</p>
<p>If you have any questions or would like to move forward, simply reply to this email.</p>
<p>Best,<br/>The BuyBack Program Team</p>
<hr style="border:none;border-top:1px solid #eee;margin:24px 0;"/>
<p style="font-size:12px;color:#aaa;">You''re receiving this because you contacted BuyBack Program. Reply to unsubscribe or reach us at info@almash.ca.</p>
</body></html>'),

('buybackprogram', 'follow_up_2', 'BuyBack Program — Still here for you',
'<!DOCTYPE html><html><body style="font-family:sans-serif;color:#333;max-width:600px;margin:0 auto;padding:24px;">
<h2>BuyBack Program</h2>
<p>Hi {{name}},</p>
<p>We''re checking in one more time — we''d hate to miss the chance to work with you.</p>
<p>Let us know if there''s anything we can do to help or if your needs have changed.</p>
<p>Best,<br/>The BuyBack Program Team</p>
<hr style="border:none;border-top:1px solid #eee;margin:24px 0;"/>
<p style="font-size:12px;color:#aaa;">You''re receiving this because you contacted BuyBack Program. Reply to unsubscribe or reach us at info@almash.ca.</p>
</body></html>'),

('buybackprogram', 'follow_up_3', 'BuyBack Program — Final follow-up',
'<!DOCTYPE html><html><body style="font-family:sans-serif;color:#333;max-width:600px;margin:0 auto;padding:24px;">
<h2>BuyBack Program</h2>
<p>Hi {{name}},</p>
<p>This is our final follow-up. We completely understand if the timing wasn''t right.</p>
<p>Whenever you''re ready, we''re here. Feel free to reach out at any time.</p>
<p>Best,<br/>The BuyBack Program Team</p>
<hr style="border:none;border-top:1px solid #eee;margin:24px 0;"/>
<p style="font-size:12px;color:#aaa;">You''re receiving this because you contacted BuyBack Program. Reply to unsubscribe or reach us at info@almash.ca.</p>
</body></html>'),

('buybackprogram', 'marketing', 'News & updates from BuyBack Program',
'<!DOCTYPE html><html><body style="font-family:sans-serif;color:#333;max-width:600px;margin:0 auto;padding:24px;">
<h2>BuyBack Program</h2>
<p>Hi {{name}},</p>
<p>We have some exciting updates from BuyBack Program we think you''ll love.</p>
<p>[Add seasonal offers, new services, or promotions here]</p>
<p>Reply to learn more or visit our website.</p>
<p>Best,<br/>The BuyBack Program Team</p>
<hr style="border:none;border-top:1px solid #eee;margin:24px 0;"/>
<p style="font-size:12px;color:#aaa;">You''re receiving this because you contacted BuyBack Program. Reply to unsubscribe or reach us at info@almash.ca.</p>
</body></html>'),

('buybackprogram', 'cross_brand', 'Discover {{brandName}} — from the Almash family',
'<!DOCTYPE html><html><body style="font-family:sans-serif;color:#333;max-width:600px;margin:0 auto;padding:24px;">
<h2>{{brandName}}</h2>
<p>Hi {{name}},</p>
<p>Did you know the Almash family includes {{brandName}}?</p>
<p>[Brief intro to the brand + current offer]</p>
<p>We''d love to introduce you to what we do.</p>
<p>Best,<br/>The {{brandName}} Team</p>
<hr style="border:none;border-top:1px solid #eee;margin:24px 0;"/>
<p style="font-size:12px;color:#aaa;">You''re receiving this because you contacted one of the Almash family of brands. Reply to unsubscribe or reach us at info@almash.ca.</p>
</body></html>'),

('buybackprogram', 'notify', 'Update from BuyBack Program',
'<!DOCTYPE html><html><body style="font-family:sans-serif;color:#333;max-width:600px;margin:0 auto;padding:24px;">
<h2>BuyBack Program</h2>
<p>Hi {{name}},</p>
<p>We have an update for you from BuyBack Program.</p>
<p>[Notification content here]</p>
<p>Best,<br/>The BuyBack Program Team</p>
<hr style="border:none;border-top:1px solid #eee;margin:24px 0;"/>
<p style="font-size:12px;color:#aaa;">This is a transactional notification from BuyBack Program. Reply to reach our team at info@almash.ca.</p>
</body></html>'),

-- -------------------------------------------------------
-- zillions
-- -------------------------------------------------------
('zillions', 'confirmation', 'Thanks for reaching out to Zillions!',
'<!DOCTYPE html><html><body style="font-family:sans-serif;color:#333;max-width:600px;margin:0 auto;padding:24px;">
<h2>Zillions</h2>
<p>Hi {{name}},</p>
<p>Thanks for reaching out! We''ve received your inquiry and will get back to you shortly.</p>
{{inquiry_block}}
<p>In the meantime, feel free to reply to this email with any questions.</p>
<p>Best,<br/>The Zillions Team</p>
<hr style="border:none;border-top:1px solid #eee;margin:24px 0;"/>
<p style="font-size:12px;color:#aaa;">This is an automated confirmation. Reply to reach our team at info@almash.ca.</p>
</body></html>'),

('zillions', 'follow_up_12h', 'Following up on your inquiry — Zillions',
'<!DOCTYPE html><html><body style="font-family:sans-serif;color:#333;max-width:600px;margin:0 auto;padding:24px;">
<h2>Zillions</h2>
<p>Hi {{name}},</p>
<p>We noticed you reached out recently but haven''t received your quote yet. We''d love to help!</p>
<p>Reply to this email or give us a call and we''ll get everything sorted for you.</p>
<p>Best,<br/>The Zillions Team</p>
<hr style="border:none;border-top:1px solid #eee;margin:24px 0;"/>
<p style="font-size:12px;color:#aaa;">You''re receiving this because you contacted Zillions. Reply to unsubscribe or reach us at info@almash.ca.</p>
</body></html>'),

('zillions', 'follow_up_1', 'Zillions — Checking in',
'<!DOCTYPE html><html><body style="font-family:sans-serif;color:#333;max-width:600px;margin:0 auto;padding:24px;">
<h2>Zillions</h2>
<p>Hi {{name}},</p>
<p>Just following up on your recent inquiry. We want to make sure you have everything you need.</p>
<p>If you have any questions or would like to move forward, simply reply to this email.</p>
<p>Best,<br/>The Zillions Team</p>
<hr style="border:none;border-top:1px solid #eee;margin:24px 0;"/>
<p style="font-size:12px;color:#aaa;">You''re receiving this because you contacted Zillions. Reply to unsubscribe or reach us at info@almash.ca.</p>
</body></html>'),

('zillions', 'follow_up_2', 'Zillions — Still here for you',
'<!DOCTYPE html><html><body style="font-family:sans-serif;color:#333;max-width:600px;margin:0 auto;padding:24px;">
<h2>Zillions</h2>
<p>Hi {{name}},</p>
<p>We''re checking in one more time — we''d hate to miss the chance to work with you.</p>
<p>Let us know if there''s anything we can do to help or if your needs have changed.</p>
<p>Best,<br/>The Zillions Team</p>
<hr style="border:none;border-top:1px solid #eee;margin:24px 0;"/>
<p style="font-size:12px;color:#aaa;">You''re receiving this because you contacted Zillions. Reply to unsubscribe or reach us at info@almash.ca.</p>
</body></html>'),

('zillions', 'follow_up_3', 'Zillions — Final follow-up',
'<!DOCTYPE html><html><body style="font-family:sans-serif;color:#333;max-width:600px;margin:0 auto;padding:24px;">
<h2>Zillions</h2>
<p>Hi {{name}},</p>
<p>This is our final follow-up. We completely understand if the timing wasn''t right.</p>
<p>Whenever you''re ready, we''re here. Feel free to reach out at any time.</p>
<p>Best,<br/>The Zillions Team</p>
<hr style="border:none;border-top:1px solid #eee;margin:24px 0;"/>
<p style="font-size:12px;color:#aaa;">You''re receiving this because you contacted Zillions. Reply to unsubscribe or reach us at info@almash.ca.</p>
</body></html>'),

('zillions', 'marketing', 'News & updates from Zillions',
'<!DOCTYPE html><html><body style="font-family:sans-serif;color:#333;max-width:600px;margin:0 auto;padding:24px;">
<h2>Zillions</h2>
<p>Hi {{name}},</p>
<p>We have some exciting updates from Zillions we think you''ll love.</p>
<p>[Add seasonal offers, new services, or promotions here]</p>
<p>Reply to learn more or visit our website.</p>
<p>Best,<br/>The Zillions Team</p>
<hr style="border:none;border-top:1px solid #eee;margin:24px 0;"/>
<p style="font-size:12px;color:#aaa;">You''re receiving this because you contacted Zillions. Reply to unsubscribe or reach us at info@almash.ca.</p>
</body></html>'),

('zillions', 'cross_brand', 'Discover {{brandName}} — from the Almash family',
'<!DOCTYPE html><html><body style="font-family:sans-serif;color:#333;max-width:600px;margin:0 auto;padding:24px;">
<h2>{{brandName}}</h2>
<p>Hi {{name}},</p>
<p>Did you know the Almash family includes {{brandName}}?</p>
<p>[Brief intro to the brand + current offer]</p>
<p>We''d love to introduce you to what we do.</p>
<p>Best,<br/>The {{brandName}} Team</p>
<hr style="border:none;border-top:1px solid #eee;margin:24px 0;"/>
<p style="font-size:12px;color:#aaa;">You''re receiving this because you contacted one of the Almash family of brands. Reply to unsubscribe or reach us at info@almash.ca.</p>
</body></html>'),

('zillions', 'notify', 'Update from Zillions',
'<!DOCTYPE html><html><body style="font-family:sans-serif;color:#333;max-width:600px;margin:0 auto;padding:24px;">
<h2>Zillions</h2>
<p>Hi {{name}},</p>
<p>We have an update for you from Zillions.</p>
<p>[Notification content here]</p>
<p>Best,<br/>The Zillions Team</p>
<hr style="border:none;border-top:1px solid #eee;margin:24px 0;"/>
<p style="font-size:12px;color:#aaa;">This is a transactional notification from Zillions. Reply to reach our team at info@almash.ca.</p>
</body></html>')

on conflict (source, email_type) do nothing;

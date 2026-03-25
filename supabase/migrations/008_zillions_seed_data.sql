-- ============================================================
-- 008_zillions_seed_data.sql
-- Seed: print areas, placeholder products (Port & Company +
-- Gildan/District), and storage buckets.
-- All inserts use ON CONFLICT DO NOTHING — safe to re-run.
-- ============================================================

-- ─── STORAGE BUCKETS ────────────────────────────────────────

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  (
    'design-uploads', 'design-uploads', false, 52428800,
    array['image/png','image/jpeg','image/gif','image/svg+xml',
          'application/pdf','application/postscript',
          'image/vnd.adobe.photoshop']
  ),
  (
    'canvas-renders', 'canvas-renders', false, 10485760,
    array['image/png']
  )
on conflict (id) do nothing;

-- ─── PRODUCT PRINT AREAS ────────────────────────────────────

insert into product_print_areas
  (product_type, location, label, max_width_inches, max_height_inches,
   canvas_x_pct, canvas_y_pct, canvas_width_pct, canvas_height_pct, available_methods)
values
  -- t-shirt
  ('t-shirt','front',      'Front',       14,16, 25,25, 50,50, '{screen_print,embroidery,dtf,dtg}'),
  ('t-shirt','back',       'Back',        14,16, 25,20, 50,55, '{screen_print,embroidery,dtf,dtg}'),
  ('t-shirt','left_chest', 'Left Chest',   4, 4, 28,30, 18,18, '{screen_print,embroidery,dtf,dtg}'),
  ('t-shirt','right_chest','Right Chest',  4, 4, 54,30, 18,18, '{screen_print,embroidery,dtf,dtg}'),
  ('t-shirt','left_sleeve','Left Sleeve',  3, 8, 10,35, 12,25, '{screen_print,dtf,dtg}'),
  ('t-shirt','right_sleeve','Right Sleeve',3, 8, 78,35, 12,25, '{screen_print,dtf,dtg}'),
  -- hoodie
  ('hoodie','front',       'Front',       14,16, 25,30, 50,45, '{screen_print,embroidery,dtf,dtg}'),
  ('hoodie','back',        'Back',        14,16, 25,20, 50,55, '{screen_print,embroidery,dtf,dtg}'),
  ('hoodie','left_chest',  'Left Chest',   4, 4, 28,35, 18,18, '{screen_print,embroidery,dtf,dtg}'),
  ('hoodie','right_chest', 'Right Chest',  4, 4, 54,35, 18,18, '{screen_print,embroidery,dtf,dtg}'),
  ('hoodie','hood',        'Hood',         6, 4, 32,10, 36,18, '{screen_print,dtf,dtg}'),
  ('hoodie','left_sleeve', 'Left Sleeve',  3,10,  8,35, 12,30, '{screen_print,dtf,dtg}'),
  ('hoodie','right_sleeve','Right Sleeve', 3,10, 80,35, 12,30, '{screen_print,dtf,dtg}'),
  -- crewneck
  ('crewneck','front',       'Front',       14,16, 25,28, 50,48, '{screen_print,embroidery,dtf,dtg}'),
  ('crewneck','back',        'Back',        14,16, 25,20, 50,55, '{screen_print,embroidery,dtf,dtg}'),
  ('crewneck','left_chest',  'Left Chest',   4, 4, 28,33, 18,18, '{screen_print,embroidery,dtf,dtg}'),
  ('crewneck','right_chest', 'Right Chest',  4, 4, 54,33, 18,18, '{screen_print,embroidery,dtf,dtg}'),
  ('crewneck','left_sleeve', 'Left Sleeve',  3, 8, 10,35, 12,25, '{screen_print,dtf,dtg}'),
  ('crewneck','right_sleeve','Right Sleeve', 3, 8, 78,35, 12,25, '{screen_print,dtf,dtg}'),
  -- hat-snapback
  ('hat-snapback','front',       'Front',      4,3, 25,25, 50,45, '{screen_print,embroidery,dtf}'),
  ('hat-snapback','left_chest',  'Left Side',  3,2, 10,30, 20,35, '{screen_print,embroidery,dtf}'),
  ('hat-snapback','right_chest', 'Right Side', 3,2, 70,30, 20,35, '{screen_print,embroidery,dtf}'),
  ('hat-snapback','back',        'Back',       3,2, 28,25, 44,40, '{screen_print,embroidery,dtf}'),
  ('hat-snapback','under_brim',  'Under Brim', 3,2, 25,60, 50,30, '{screen_print,dtf}'),
  -- hat-fitted
  ('hat-fitted','front',       'Front',      4,3, 25,25, 50,45, '{screen_print,embroidery,dtf}'),
  ('hat-fitted','left_chest',  'Left Side',  3,2, 10,30, 20,35, '{screen_print,embroidery,dtf}'),
  ('hat-fitted','right_chest', 'Right Side', 3,2, 70,30, 20,35, '{screen_print,embroidery,dtf}'),
  ('hat-fitted','back',        'Back',       3,2, 28,25, 44,40, '{screen_print,embroidery,dtf}'),
  -- hat-dad
  ('hat-dad','front',       'Front',      4,3, 25,25, 50,45, '{screen_print,embroidery,dtf}'),
  ('hat-dad','left_chest',  'Left Side',  3,2, 10,30, 20,35, '{screen_print,embroidery,dtf}'),
  ('hat-dad','right_chest', 'Right Side', 3,2, 70,30, 20,35, '{screen_print,embroidery,dtf}'),
  ('hat-dad','back',        'Back',       3,2, 28,25, 44,40, '{screen_print,embroidery,dtf}'),
  -- tote-bag
  ('tote-bag','front','Front',10,12, 15,15, 70,70, '{screen_print,dtf,dtg}'),
  ('tote-bag','back', 'Back', 10,12, 15,15, 70,70, '{screen_print,dtf,dtg}'),
  -- long-sleeve
  ('long-sleeve','front',       'Front',       14,16, 25,25, 50,50, '{screen_print,embroidery,dtf,dtg}'),
  ('long-sleeve','back',        'Back',        14,16, 25,20, 50,55, '{screen_print,embroidery,dtf,dtg}'),
  ('long-sleeve','left_chest',  'Left Chest',   4, 4, 28,30, 18,18, '{screen_print,embroidery,dtf,dtg}'),
  ('long-sleeve','left_sleeve', 'Left Sleeve',  3,12,  8,35, 12,40, '{screen_print,dtf,dtg}'),
  ('long-sleeve','right_sleeve','Right Sleeve', 3,12, 80,35, 12,40, '{screen_print,dtf,dtg}'),
  -- polo
  ('polo','left_chest', 'Left Chest',  4, 4, 28,30, 18,18, '{screen_print,embroidery,dtf}'),
  ('polo','back',       'Back',       10,12, 25,20, 50,55, '{screen_print,embroidery,dtf}'),
  ('polo','right_chest','Right Chest', 4, 4, 54,30, 18,18, '{screen_print,embroidery,dtf}'),
  -- jacket
  ('jacket','left_chest', 'Left Chest',  4, 4, 28,30, 18,18, '{screen_print,embroidery,dtf}'),
  ('jacket','back',       'Back',       14,16, 25,20, 50,55, '{screen_print,embroidery,dtf}'),
  ('jacket','right_chest','Right Chest', 4, 4, 54,30, 18,18, '{screen_print,embroidery,dtf}'),
  ('jacket','left_sleeve','Left Sleeve', 3,10,  8,35, 12,30, '{screen_print,dtf}'),
  ('jacket','right_sleeve','Right Sleeve',3,10, 80,35, 12,30, '{screen_print,dtf}')
on conflict (product_type, location) do nothing;

-- ─── PLACEHOLDER PRODUCTS — Port & Company / Port Authority ─

insert into products (sanmar_style, name, description, product_type, brand, available_methods, variants, base_price)
values
  (
    'PC61',
    'Port & Company Essential T-Shirt',
    'The go-to tee for everyday wear. 100% cotton, pre-shrunk, classic fit.',
    't-shirt', 'Port & Company',
    '{screen_print,embroidery,dtf,dtg}',
    '[{"color":"White","color_hex":"#FFFFFF","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},{"color":"Black","color_hex":"#000000","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},{"color":"Navy","color_hex":"#1B2A4A","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},{"color":"Red","color_hex":"#CC0000","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},{"color":"Royal Blue","color_hex":"#2255AA","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},{"color":"Ash","color_hex":"#C8C8C0","sizes":["S","M","L","XL","2XL","3XL"],"images":[]}]',
    8.00
  ),
  (
    'PC54',
    'Port & Company Core Cotton T-Shirt',
    'Soft, durable, and budget-friendly. 100% ring-spun cotton.',
    't-shirt', 'Port & Company',
    '{screen_print,embroidery,dtf,dtg}',
    '[{"color":"White","color_hex":"#FFFFFF","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},{"color":"Black","color_hex":"#000000","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},{"color":"Athletic Heather","color_hex":"#8C8C8C","sizes":["S","M","L","XL","2XL","3XL"],"images":[]}]',
    8.00
  ),
  (
    'PC90H',
    'Port & Company Essential Fleece Pullover Hooded Sweatshirt',
    'Warm, comfortable, and versatile. 50/50 cotton/poly blend fleece.',
    'hoodie', 'Port & Company',
    '{screen_print,embroidery,dtf,dtg}',
    '[{"color":"Jet Black","color_hex":"#0A0A0A","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},{"color":"White","color_hex":"#FFFFFF","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},{"color":"Athletic Heather","color_hex":"#8C8C8C","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},{"color":"Navy","color_hex":"#1B2A4A","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},{"color":"Dark Green","color_hex":"#1A4A2A","sizes":["S","M","L","XL","2XL","3XL"],"images":[]}]',
    22.00
  ),
  (
    'PC78H',
    'Port & Company Core Fleece Pullover Hooded Sweatshirt',
    'Classic hoodie at an unbeatable price. 50/50 cotton/poly.',
    'hoodie', 'Port & Company',
    '{screen_print,embroidery,dtf,dtg}',
    '[{"color":"Jet Black","color_hex":"#0A0A0A","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},{"color":"White","color_hex":"#FFFFFF","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},{"color":"Maroon","color_hex":"#6B0000","sizes":["S","M","L","XL","2XL","3XL"],"images":[]}]',
    22.00
  ),
  (
    'PC90',
    'Port & Company Essential Fleece Crewneck Sweatshirt',
    'A timeless crew with a soft fleece interior. 50/50 cotton/poly.',
    'crewneck', 'Port & Company',
    '{screen_print,embroidery,dtf,dtg}',
    '[{"color":"Jet Black","color_hex":"#0A0A0A","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},{"color":"White","color_hex":"#FFFFFF","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},{"color":"Athletic Heather","color_hex":"#8C8C8C","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},{"color":"Cardinal","color_hex":"#8B1A1A","sizes":["S","M","L","XL","2XL","3XL"],"images":[]}]',
    18.00
  ),
  (
    'C112',
    'Port Authority Snapback Trucker Cap',
    'Structured, mid-profile cap with a flat bill. Snapback closure.',
    'hat-snapback', 'Port Authority',
    '{screen_print,embroidery,dtf}',
    '[{"color":"Black/Black","color_hex":"#0A0A0A","sizes":["One Size"],"images":[]},{"color":"White/White","color_hex":"#FFFFFF","sizes":["One Size"],"images":[]},{"color":"Black/White","color_hex":"#0A0A0A","sizes":["One Size"],"images":[]},{"color":"Navy/White","color_hex":"#1B2A4A","sizes":["One Size"],"images":[]},{"color":"Red/White","color_hex":"#CC0000","sizes":["One Size"],"images":[]}]',
    12.00
  ),
  (
    'C808',
    'Port Authority Flexfit Cap',
    'Low-profile structured cap with a comfortable stretch fit.',
    'hat-fitted', 'Port Authority',
    '{screen_print,embroidery,dtf}',
    '[{"color":"Black","color_hex":"#0A0A0A","sizes":["S/M","L/XL"],"images":[]},{"color":"Navy","color_hex":"#1B2A4A","sizes":["S/M","L/XL"],"images":[]},{"color":"White","color_hex":"#FFFFFF","sizes":["S/M","L/XL"],"images":[]}]',
    14.00
  ),
  (
    'C830',
    'Port Authority Garment Washed Cap',
    'Unstructured, low-profile dad hat. Washed for a broken-in look.',
    'hat-dad', 'Port Authority',
    '{screen_print,embroidery,dtf}',
    '[{"color":"Washed Black","color_hex":"#222222","sizes":["One Size"],"images":[]},{"color":"Washed Navy","color_hex":"#2B3D6B","sizes":["One Size"],"images":[]},{"color":"Washed White","color_hex":"#F0F0F0","sizes":["One Size"],"images":[]}]',
    10.00
  ),
  (
    'B100',
    'Port Authority Tote Bag',
    'Natural cotton canvas. 15" x 14" x 3". Reinforced handles.',
    'tote-bag', 'Port Authority',
    '{screen_print,dtf,dtg}',
    '[{"color":"Natural","color_hex":"#F5DEB3","sizes":["One Size"],"images":[]},{"color":"Black","color_hex":"#0A0A0A","sizes":["One Size"],"images":[]}]',
    8.00
  ),
  (
    'PC61LS',
    'Port & Company Essential Long Sleeve T-Shirt',
    'The everyday tee, in long sleeve. 100% cotton.',
    'long-sleeve', 'Port & Company',
    '{screen_print,embroidery,dtf,dtg}',
    '[{"color":"White","color_hex":"#FFFFFF","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},{"color":"Black","color_hex":"#000000","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},{"color":"Navy","color_hex":"#1B2A4A","sizes":["S","M","L","XL","2XL","3XL"],"images":[]}]',
    14.00
  ),
  -- Gildan / District
  (
    'G500',
    'Gildan Heavy Cotton T-Shirt',
    '5.3-oz 100% cotton. Pre-shrunk. Seamless double-needle collar.',
    't-shirt', 'Gildan',
    '{screen_print,dtf,dtg}',
    '[{"color":"White","color_hex":"#FFFFFF","sizes":["S","M","L","XL","2XL","3XL","4XL","5XL"],"images":[]},{"color":"Black","color_hex":"#0A0A0A","sizes":["S","M","L","XL","2XL","3XL","4XL","5XL"],"images":[]},{"color":"Sport Grey","color_hex":"#A9A9A9","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},{"color":"Forest Green","color_hex":"#2D5A27","sizes":["S","M","L","XL","2XL"],"images":[]},{"color":"Red","color_hex":"#C8102E","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},{"color":"Royal","color_hex":"#1C4DAA","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},{"color":"Maroon","color_hex":"#7B1C3C","sizes":["S","M","L","XL","2XL"],"images":[]}]',
    7.00
  ),
  (
    'DT6000',
    'District Very Important Tee',
    '4.3-oz 60/40 combed ring-spun cotton/polyester. Retail-fashion fit.',
    't-shirt', 'District',
    '{screen_print,dtf,dtg}',
    '[{"color":"White","color_hex":"#FFFFFF","sizes":["XS","S","M","L","XL","2XL","3XL","4XL"],"images":[]},{"color":"Jet Black","color_hex":"#0D0D0D","sizes":["XS","S","M","L","XL","2XL","3XL","4XL"],"images":[]},{"color":"New Navy","color_hex":"#1B2A5C","sizes":["XS","S","M","L","XL","2XL","3XL"],"images":[]},{"color":"Deep Teal","color_hex":"#3D7C78","sizes":["XS","S","M","L","XL","2XL"],"images":[]},{"color":"Heathered Slate","color_hex":"#8C96A0","sizes":["XS","S","M","L","XL","2XL"],"images":[]}]',
    11.00
  ),
  (
    'G185',
    'Gildan Heavy Blend Hooded Sweatshirt',
    '8-oz 50/50 cotton/polyester. Double-lined hood with matching drawstring.',
    'hoodie', 'Gildan',
    '{screen_print,dtf,embroidery}',
    '[{"color":"White","color_hex":"#FFFFFF","sizes":["S","M","L","XL","2XL","3XL","4XL","5XL"],"images":[]},{"color":"Black","color_hex":"#0A0A0A","sizes":["S","M","L","XL","2XL","3XL","4XL","5XL"],"images":[]},{"color":"Sport Grey","color_hex":"#A9A9A9","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},{"color":"Carolina Blue","color_hex":"#7BAFD4","sizes":["S","M","L","XL","2XL","3XL"],"images":[]},{"color":"Forest Green","color_hex":"#2D5A27","sizes":["S","M","L","XL","2XL"],"images":[]},{"color":"Navy","color_hex":"#1F2B5E","sizes":["S","M","L","XL","2XL","3XL"],"images":[]}]',
    20.00
  ),
  (
    'BG100',
    'Port Authority Large Tote Bag',
    '600D polyester. 15" H x 16" W x 5" D. Reinforced handles, front slip pocket.',
    'tote-bag', 'Port Authority',
    '{screen_print,dtf,embroidery}',
    '[{"color":"Black","color_hex":"#0A0A0A","sizes":["One Size"],"images":[]},{"color":"Navy","color_hex":"#1F2B5E","sizes":["One Size"],"images":[]},{"color":"Red","color_hex":"#C8102E","sizes":["One Size"],"images":[]},{"color":"Royal","color_hex":"#1C4DAA","sizes":["One Size"],"images":[]}]',
    9.50
  )
on conflict (sanmar_style) do nothing;

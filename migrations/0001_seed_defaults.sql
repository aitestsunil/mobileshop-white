-- Idempotent default white-label data migration.
-- Safe to run multiple times via INSERT OR IGNORE.

-- 1. White-Label Settings
INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES
  ('brand', '{"shop_name":"My Mobile Shop","tagline":"Fast repairs, certified pre-owned phones, and everyday accessories.","logo_key":null,"logo_dark_key":null,"favicon_key":null}', '2025-01-01T00:00:00.000Z'),
  ('theme', '{"primary_color":"#2563eb","secondary_color":"#0f172a","accent_color":"#0ea5e9","font":"Inter, system-ui, -apple-system, sans-serif","border_radius":"0.5rem"}', '2025-01-01T00:00:00.000Z'),
  ('contact', '{"phone":"+91 98765 43210","whatsapp":"+91 98765 43210","email":"hello@example.com","address":"Shop 12, Main Market Road","city":"Your City","state":"Your State","pincode":"000001","map_embed_url":"","business_hours":"Mon–Sat: 10:00 AM – 8:00 PM"}', '2025-01-01T00:00:00.000Z'),
  ('business', '{"gstin":"","currency":"INR","order_prefix":"ORD-","repair_prefix":"RPR-","invoice_footer":"Thank you for your business. Warranty terms apply as stated on your receipt."}', '2025-01-01T00:00:00.000Z'),
  ('seo', '{"default_title":"My Mobile Shop — Repairs, Pre-Owned Phones & Accessories","default_description":"Trusted mobile repair service, quality-checked pre-owned smartphones, and durable accessories.","og_image_key":null}', '2025-01-01T00:00:00.000Z'),
  ('social', '{"instagram":"","facebook":"","youtube":""}', '2025-01-01T00:00:00.000Z'),
  ('features', '{"enable_shop":true,"enable_repairs":true,"enable_pickup":true,"enable_cod":true,"enable_pay_at_shop":true}', '2025-01-01T00:00:00.000Z');

-- 2. Default Pages
INSERT OR IGNORE INTO pages (id, title, slug, status, show_in_menu, sort_order, seo_title, seo_description, blocks, created_at, updated_at) VALUES
  ('pg_home', 'Home', 'home', 'published', 1, 1, 'Home', 'Mobile repair booking, pre-owned smartphones, and accessories.', '[{"type":"hero","data":{"heading":"Expert Mobile Care & Pre-Owned Phones","subheading":"Same-day repairs and quality-checked devices with warranty."}}]', '2025-01-01T00:00:00.000Z', '2025-01-01T00:00:00.000Z'),
  ('pg_about', 'About', 'about', 'published', 1, 2, 'About Us', 'Learn about our repair technicians and quality checks.', '[{"type":"text","data":{"heading":"About Us","body":"We specialize in transparent smartphone repairs, certified pre-owned phones, and reliable accessories."}}]', '2025-01-01T00:00:00.000Z', '2025-01-01T00:00:00.000Z'),
  ('pg_contact', 'Contact', 'contact', 'published', 1, 3, 'Contact Us', 'Visit our store or reach out for repairs and orders.', '[{"type":"contact_info","data":{"heading":"Visit or Message Us"}}]', '2025-01-01T00:00:00.000Z', '2025-01-01T00:00:00.000Z'),
  ('pg_privacy', 'Privacy Policy', 'privacy-policy', 'published', 0, 4, 'Privacy Policy', 'How we handle customer information.', '[{"type":"text","data":{"heading":"Privacy Policy","body":"Update this policy from the admin panel with your shop privacy practices."}}]', '2025-01-01T00:00:00.000Z', '2025-01-01T00:00:00.000Z'),
  ('pg_terms', 'Terms & Conditions', 'terms', 'published', 0, 5, 'Terms & Conditions', 'Terms governing repairs, warranties, and orders.', '[{"type":"text","data":{"heading":"Terms & Conditions","body":"Update this page from the admin panel with your shop terms and conditions."}}]', '2025-01-01T00:00:00.000Z', '2025-01-01T00:00:00.000Z'),
  ('pg_refund', 'Refund Policy', 'refund-policy', 'published', 0, 6, 'Refund Policy', 'Returns, exchanges, and refund guidelines.', '[{"type":"text","data":{"heading":"Refund Policy","body":"Update this page from the admin panel with your shop refund and warranty policy."}}]', '2025-01-01T00:00:00.000Z', '2025-01-01T00:00:00.000Z');

-- 3. Default Menus
INSERT OR IGNORE INTO menus (id, location, items) VALUES
  ('menu_header', 'header', '[{"label":"Home","page_id":"pg_home","url":"/","sort_order":1},{"label":"Repairs","url":"/repairs","sort_order":2},{"label":"Phones","url":"/phones","sort_order":3},{"label":"Accessories","url":"/accessories","sort_order":4},{"label":"About","page_id":"pg_about","url":"/pages/about","sort_order":5},{"label":"Contact","page_id":"pg_contact","url":"/pages/contact","sort_order":6}]'),
  ('menu_footer', 'footer', '[{"label":"Privacy Policy","page_id":"pg_privacy","url":"/pages/privacy-policy","sort_order":1},{"label":"Terms & Conditions","page_id":"pg_terms","url":"/pages/terms","sort_order":2},{"label":"Refund Policy","page_id":"pg_refund","url":"/pages/refund-policy","sort_order":3}]');

-- 4. Sample Categories
INSERT OR IGNORE INTO categories (id, name, slug, type, sort_order) VALUES
  ('cat_phones_apple', 'Apple iPhones', 'apple-iphones', 'phone', 1),
  ('cat_phones_android', 'Android Smartphones', 'android-smartphones', 'phone', 2),
  ('cat_acc_chargers', 'Chargers & Cables', 'chargers-cables', 'accessory', 1),
  ('cat_acc_cases', 'Cases & Protection', 'cases-protection', 'accessory', 2);

-- 5. Sample Products (prices in integer paise)
INSERT OR IGNORE INTO products (id, type, title, slug, brand, model, description, price, mrp, stock, condition, storage, ram, color, battery_health, warranty_months, imei, status, category_id, created_at, updated_at) VALUES
  ('prod_phone_1', 'preowned_phone', 'iPhone 13 128GB', 'iphone-13-128gb-midnight', 'Apple', 'iPhone 13', 'Quality-checked unlocked device with original display and 6-month store warranty.', 3499900, 5990000, 2, 'like_new', '128GB', '4GB', 'Midnight', 92, 6, NULL, 'active', 'cat_phones_apple', '2025-01-01T00:00:00.000Z', '2025-01-01T00:00:00.000Z'),
  ('prod_phone_2', 'preowned_phone', 'Samsung Galaxy S23 256GB', 'samsung-galaxy-s23-256gb-phantom-black', 'Samsung', 'Galaxy S23', 'Tested flagship smartphone with AMOLED display and fast charging support.', 3899900, 7499900, 1, 'good', '256GB', '8GB', 'Phantom Black', 89, 6, NULL, 'active', 'cat_phones_android', '2025-01-01T00:00:00.000Z', '2025-01-01T00:00:00.000Z'),
  ('prod_phone_3', 'preowned_phone', 'OnePlus 11R 128GB', 'oneplus-11r-128gb-sonic-black', 'OnePlus', '11R', 'Smooth 120Hz display, inspected battery, and clean frame.', 2399900, 3999900, 3, 'good', '128GB', '8GB', 'Sonic Black', 90, 3, NULL, 'active', 'cat_phones_android', '2025-01-01T00:00:00.000Z', '2025-01-01T00:00:00.000Z'),
  ('prod_acc_1', 'accessory', '20W USB-C Fast Wall Charger', '20w-usb-c-fast-wall-charger', 'Generic', 'PD-20W', 'Compact PD fast charger compatible with USB-C and Lightning cables.', 79900, 129900, 25, NULL, NULL, NULL, 'White', NULL, 6, NULL, 'active', 'cat_acc_chargers', '2025-01-01T00:00:00.000Z', '2025-01-01T00:00:00.000Z'),
  ('prod_acc_2', 'accessory', 'Braided USB-C to USB-C Cable (1.5m)', 'braided-usb-c-cable-1-5m', 'Generic', 'CB-150', 'Durable nylon braided cable supporting fast charging and data sync.', 39900, 69900, 40, NULL, NULL, NULL, 'Black', NULL, 3, NULL, 'active', 'cat_acc_chargers', '2025-01-01T00:00:00.000Z', '2025-01-01T00:00:00.000Z'),
  ('prod_acc_3', 'accessory', 'Tempered Glass Screen Protector', 'tempered-glass-screen-protector', 'Generic', '9H-Glass', 'Edge-to-edge scratch-resistant 9H tempered glass with oleophobic coating.', 29900, 59900, 60, NULL, NULL, NULL, 'Clear', NULL, 0, NULL, 'active', 'cat_acc_cases', '2025-01-01T00:00:00.000Z', '2025-01-01T00:00:00.000Z');

-- 6. Sample Repair Services (prices in integer paise)
INSERT OR IGNORE INTO repair_services (id, brand, model, issue, price_from, price_to, est_time) VALUES
  ('rep_1', 'Apple', 'iPhone 13', 'screen', 650000, 1250000, '1–2 hours'),
  ('rep_2', 'Apple', 'iPhone 13', 'battery', 280000, 420000, '45 mins'),
  ('rep_3', 'Samsung', 'Galaxy S23', 'screen', 750000, 1450000, '2–3 hours'),
  ('rep_4', 'Samsung', 'Galaxy S23', 'charging', 150000, 250000, '1 hour'),
  ('rep_5', 'OnePlus', '11R', 'battery', 180000, 280000, '45 mins'),
  ('rep_6', 'All Brands', 'All Models', 'software', 49900, 120000, '1 hour');

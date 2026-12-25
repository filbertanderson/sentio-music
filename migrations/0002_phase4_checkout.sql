-- Phase 4: unique payment code, shipping zones, payment settings
ALTER TABLE orders ADD COLUMN unique_code INTEGER NOT NULL DEFAULT 0;

INSERT OR IGNORE INTO settings (key,value) VALUES ('whatsapp_number',''),('unique_code_enabled','1');
UPDATE settings SET value='/qris-dummy.svg' WHERE key='qris_image_url' AND value='/static/qris-dummy.png';

-- DUMMY shipping rates: replace with real courier quotes in Admin > Settings.
-- fee = base_fee + fee_per_kg x (kilograms, rounded up)
INSERT INTO shipping_zones (name,provinces,base_fee,fee_per_kg) SELECT 'Jawa','["DKI Jakarta","Jawa Barat","Banten","Jawa Tengah","DI Yogyakarta","Jawa Timur"]',0,12000 WHERE NOT EXISTS (SELECT 1 FROM shipping_zones WHERE name='Jawa');
INSERT INTO shipping_zones (name,provinces,base_fee,fee_per_kg) SELECT 'Sumatera','["Aceh","Sumatera Utara","Sumatera Barat","Riau","Kepulauan Riau","Jambi","Sumatera Selatan","Kepulauan Bangka Belitung","Bengkulu","Lampung"]',0,25000 WHERE NOT EXISTS (SELECT 1 FROM shipping_zones WHERE name='Sumatera');
INSERT INTO shipping_zones (name,provinces,base_fee,fee_per_kg) SELECT 'Kalimantan','["Kalimantan Barat","Kalimantan Tengah","Kalimantan Selatan","Kalimantan Timur","Kalimantan Utara"]',0,35000 WHERE NOT EXISTS (SELECT 1 FROM shipping_zones WHERE name='Kalimantan');
INSERT INTO shipping_zones (name,provinces,base_fee,fee_per_kg) SELECT 'Sulawesi','["Sulawesi Utara","Gorontalo","Sulawesi Tengah","Sulawesi Barat","Sulawesi Selatan","Sulawesi Tenggara"]',0,38000 WHERE NOT EXISTS (SELECT 1 FROM shipping_zones WHERE name='Sulawesi');
INSERT INTO shipping_zones (name,provinces,base_fee,fee_per_kg) SELECT 'Bali & Nusa Tenggara','["Bali","Nusa Tenggara Barat","Nusa Tenggara Timur"]',0,32000 WHERE NOT EXISTS (SELECT 1 FROM shipping_zones WHERE name='Bali & Nusa Tenggara');
INSERT INTO shipping_zones (name,provinces,base_fee,fee_per_kg) SELECT 'Maluku & Papua','["Maluku","Maluku Utara","Papua","Papua Barat","Papua Barat Daya","Papua Selatan","Papua Tengah","Papua Pegunungan"]',0,60000 WHERE NOT EXISTS (SELECT 1 FROM shipping_zones WHERE name='Maluku & Papua');

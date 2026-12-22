-- Dummy catalog for testing. Safe to run more than once. Delete products in the CMS later.
INSERT OR IGNORE INTO brands (name,slug) VALUES ('Yamaha','yamaha'),('Fender','fender'),('Ibanez','ibanez'),('Roland','roland'),('Casio','casio'),('Zildjian','zildjian');
INSERT OR IGNORE INTO categories (name,slug) VALUES ('Guitars','guitars'),('Keyboards & Pianos','keyboards'),('Drums & Percussion','drums'),('Accessories','accessories');

INSERT OR IGNORE INTO products (sku,name,slug,description,specs,brand_id,category_id,price,stock,weight_grams) VALUES
('DUMMY-GTR-001','Yamaha F310 Acoustic Guitar (dummy)','yamaha-f310-dummy','Dummy product for testing.','{"Body":"Dreadnought","Strings":"6"}',(SELECT id FROM brands WHERE slug='yamaha'),(SELECT id FROM categories WHERE slug='guitars'),1950000,12,3500),
('DUMMY-GTR-002','Fender Squier Stratocaster (dummy)','fender-squier-strat-dummy','Dummy product for testing.','{"Pickups":"3 single-coil"}',(SELECT id FROM brands WHERE slug='fender'),(SELECT id FROM categories WHERE slug='guitars'),4500000,6,4200),
('DUMMY-GTR-003','Ibanez GRX70QA Electric Guitar (dummy)','ibanez-grx70qa-dummy','Dummy product for testing.','{"Pickups":"HSS"}',(SELECT id FROM brands WHERE slug='ibanez'),(SELECT id FROM categories WHERE slug='guitars'),3800000,5,4000),
('DUMMY-GTR-004','Fender FA-125 Acoustic Guitar (dummy)','fender-fa125-dummy','Dummy product for testing.','{"Body":"Dreadnought"}',(SELECT id FROM brands WHERE slug='fender'),(SELECT id FROM categories WHERE slug='guitars'),2400000,8,3600),
('DUMMY-KEY-001','Roland FP-30X Digital Piano (dummy)','roland-fp30x-dummy','Dummy product for testing.','{"Keys":"88 weighted"}',(SELECT id FROM brands WHERE slug='roland'),(SELECT id FROM categories WHERE slug='keyboards'),10500000,3,15000),
('DUMMY-KEY-002','Casio CT-S300 Keyboard (dummy)','casio-cts300-dummy','Dummy product for testing.','{"Keys":"61"}',(SELECT id FROM brands WHERE slug='casio'),(SELECT id FROM categories WHERE slug='keyboards'),1950000,10,4500),
('DUMMY-KEY-003','Yamaha PSR-E373 Keyboard (dummy)','yamaha-psre373-dummy','Dummy product for testing.','{"Keys":"61"}',(SELECT id FROM brands WHERE slug='yamaha'),(SELECT id FROM categories WHERE slug='keyboards'),3600000,7,5500),
('DUMMY-DRM-001','Roland TD-1DMK Electronic Drum Kit (dummy)','roland-td1dmk-dummy','Dummy product for testing.','{"Type":"Electronic"}',(SELECT id FROM brands WHERE slug='roland'),(SELECT id FROM categories WHERE slug='drums'),9800000,2,17000),
('DUMMY-DRM-002','Yamaha Rydeen 5-piece Drum Kit (dummy)','yamaha-rydeen-dummy','Dummy product for testing.','{"Pieces":"5"}',(SELECT id FROM brands WHERE slug='yamaha'),(SELECT id FROM categories WHERE slug='drums'),8500000,2,30000),
('DUMMY-DRM-003','Zildjian A Custom Hi-Hat 14 inch (dummy)','zildjian-a-custom-hihat-dummy','Dummy product for testing.','{"Size":"14 inch"}',(SELECT id FROM brands WHERE slug='zildjian'),(SELECT id FROM categories WHERE slug='drums'),5200000,4,2500),
('DUMMY-ACC-001','Fender Guitar Strings Set (dummy)','fender-strings-dummy','Dummy product for testing.','{"Gauge":"10-46"}',(SELECT id FROM brands WHERE slug='fender'),(SELECT id FROM categories WHERE slug='accessories'),95000,60,100),
('DUMMY-ACC-002','Ibanez Guitar Strap (dummy)','ibanez-strap-dummy','Dummy product for testing.','{"Material":"Nylon"}',(SELECT id FROM brands WHERE slug='ibanez'),(SELECT id FROM categories WHERE slug='accessories'),85000,40,300);

INSERT INTO product_images (product_id,url,sort_order)
  SELECT id,'/placeholder.svg',0 FROM products
  WHERE sku LIKE 'DUMMY-%' AND NOT EXISTS (SELECT 1 FROM product_images i WHERE i.product_id=products.id);

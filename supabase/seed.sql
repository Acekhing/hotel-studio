-- Sample Ghanaian hotel F&B catalog so the app is testable before the onsite audit.
-- Opening quantities are baseline sample stock (not ledger entries). Idempotent.
-- Replace with the real SKU list after the workflow audit.

insert into public.items (name, category, unit, cost_price, selling_price, reorder_level, store_qty, bar_qty)
values
  -- Bar drinks (sold at the bar, reconciled each shift)
  ('Voltic Water 500ml',        'BAR_DRINK',   'bottle',  2.50,   5.00, 24, 120, 24),
  ('Coca-Cola 350ml',           'BAR_DRINK',   'bottle',  5.50,  10.00, 24,  96, 24),
  ('Fanta Orange 350ml',        'BAR_DRINK',   'bottle',  5.50,  10.00, 24,  72, 24),
  ('Sprite 350ml',              'BAR_DRINK',   'bottle',  5.50,  10.00, 24,  72, 24),
  ('Malta Guinness 330ml',      'BAR_DRINK',   'bottle',  8.00,  15.00, 24,  48, 12),
  ('Club Beer 625ml',           'BAR_DRINK',   'bottle', 14.00,  25.00, 24,  96, 24),
  ('Star Beer 625ml',           'BAR_DRINK',   'bottle', 14.00,  25.00, 24,  96, 24),
  ('Heineken 330ml',            'BAR_DRINK',   'bottle', 16.00,  30.00, 12,  48, 12),
  ('Guinness Stout 500ml',      'BAR_DRINK',   'bottle', 17.00,  30.00, 12,  36, 12),
  ('Smirnoff Vodka 750ml',      'BAR_DRINK',   'bottle', 140.00, 260.00,  3,  12,  3),
  ('Gordon''s Dry Gin 750ml',   'BAR_DRINK',   'bottle', 120.00, 220.00,  3,  10,  3),
  -- Kitchen raw materials (tracked by cost + usage, no selling price)
  ('Jasmine Rice 25kg',         'KITCHEN_RAW', 'bag',   520.00,   null,  2,   6,  0),
  ('Cooking Oil 5L',            'KITCHEN_RAW', 'gallon',135.00,   null,  3,  10,  0),
  ('Frozen Chicken',            'KITCHEN_RAW', 'kg',     42.00,   null, 20,  60,  0),
  ('Tomatoes',                  'KITCHEN_RAW', 'kg',     12.00,   null, 10,  25,  0),
  ('Onions',                    'KITCHEN_RAW', 'kg',     10.00,   null, 10,  25,  0),
  ('Eggs (crate of 30)',        'KITCHEN_RAW', 'crate',  65.00,   null,  3,   8,  0),
  -- General
  ('Toilet Roll (pack of 10)',  'GENERAL',     'pack',   45.00,   null,  5,  20,  0)
on conflict (lower(name), unit) do nothing;

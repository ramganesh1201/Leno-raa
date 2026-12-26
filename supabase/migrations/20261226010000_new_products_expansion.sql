-- Non-destructive migration for Leno-Raa product catalogue expansion & final corrections:
-- 1. Keep Rose Blossom Soap, Oats Soap, Butter with Milk Soap, and Kids Soap inactive.
-- 2. Ensure Goat Milk Soap is active with its new local image, preserving existing price/stock/orders.
-- 3. Add Rose Petals Soap with its new local image and exact 12 ingredients (price configurable via Admin).
-- 4. Add/update Suvarna Glow Oil as Herbal Skincare Oil, 15 ml, ₹380 with its new local image and exact 13 ingredients.
-- NEVER deletes historical orders or alters historical order item prices.

-- 1. Keep discontinued products inactive
UPDATE public.products
SET status = 'inactive', updated_at = NOW()
WHERE
  id IN (
    '6a88095e-2d96-464e-9ff0-d29466167e03', -- Rose Blossom Soap
    'fa444c4d-7320-4a3f-846c-3b9be0182229', -- Golden Oats Soap
    '4e96fdee-e424-45f0-9766-b6a8c8fc5d01'  -- Butter with Milk Soap
  )
  OR LOWER(name) ~ '(rose\s*blossom|\boats\b|butter\s*with\s*milk|\bkids?\s*soap\b)'
  OR LOWER(slug) ~ '(rose[-\s]*blossom|\boats\b|butter[-\s]*with[-\s]*milk|\bkids?[-\s]*soap\b)';

-- 2. Ensure Goat Milk Soap is active with the new image while keeping price/stock/ingredients intact
UPDATE public.products
SET
  name = 'Goat Milk Soap',
  status = 'active',
  featured = true,
  ui_metadata = COALESCE(ui_metadata, '{}'::jsonb) || jsonb_build_object(
    'category', 'Handmade Soap',
    'collection', 'nourish',
    'image', '/src/assets/soaps/Goat milk soap.jpeg',
    'images', jsonb_build_array('/src/assets/soaps/Goat milk soap.jpeg')
  ),
  updated_at = NOW()
WHERE slug = 'goat-milk' OR id = 'd4edf043-98aa-4364-ab8d-a2a174f073ca';

-- Insert Goat Milk Soap only if missing (no duplicate entries)
INSERT INTO public.products (id, name, slug, description, price, stock, status, featured, new_arrival, ui_metadata)
VALUES (
  'd4edf043-98aa-4364-ab8d-a2a174f073ca',
  'Goat Milk Soap',
  'goat-milk',
  'Goat Milk Soap — active Leno-Raa handmade soap. Ingredients editable via Admin dashboard.',
  90,
  100,
  'active',
  true,
  true,
  jsonb_build_object(
    'category', 'Handmade Soap',
    'collection', 'nourish',
    'collections', jsonb_build_array('nourish'),
    'tagline', 'Handcrafted herbal soap with goat milk',
    'weight', '90g',
    'packaging', 'Hand-wrapped protective packaging',
    'ingredients', jsonb_build_array(),
    'ambience', 'cream',
    'accentColor', '#c5a776',
    'bgTint', 'rgba(197, 167, 118, 0.05)',
    'image', '/src/assets/soaps/Goat milk soap.jpeg',
    'images', jsonb_build_array('/src/assets/soaps/Goat milk soap.jpeg')
  )
)
ON CONFLICT (slug) DO NOTHING;

-- 3. Add Rose Petals Soap (separate from Rose Blossom Soap) with local image
INSERT INTO public.products (id, name, slug, description, price, stock, status, featured, new_arrival, ui_metadata)
VALUES (
  '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d',
  'Rose Petals Soap',
  'rose-petals-soap',
  'A pink layered handmade herbal cold process soap crafted with rose petals, sangu poo, carrot, nourishing plant oils, shea butter, and essential oils.',
  0,
  0,
  'active',
  true,
  true,
  jsonb_build_object(
    'category', 'Handmade Herbal Cold Process Soap',
    'collection', 'calm',
    'collections', jsonb_build_array('calm', 'relax'),
    'tagline', 'Pink layered handmade soap with rose petals',
    'weight', '',
    'packaging', 'Hand-wrapped protective kraft packaging',
    'ingredients', jsonb_build_array(
      'Rose Petals', 'Sangu Poo', 'Carrot', 'Coconut Oil', 'Rice Bran Oil',
      'Palm Oil', 'Almond Oil', 'Shea Butter', 'Lavender Oil', 'Cedarwood Oil',
      'Sodium Hydroxide', 'Water'
    ),
    'benefits', jsonb_build_array(
      'Pink layered handmade cold-process bar',
      'Crafted with botanical extracts, plant oils, and shea butter',
      'Scented with lavender and cedarwood essential oils'
    ),
    'features', jsonb_build_array(
      'Handmade herbal cold process soap',
      'Pink layered bar with rose petals',
      'Small-batch crafted by Leno-Raa'
    ),
    'howToUse', jsonb_build_array(
      'Wet skin and work the bar gently between palms.',
      'Apply evenly with gentle circular motions.',
      'Rinse thoroughly and pat dry.',
      'Store on a well-draining dish between uses.'
    ),
    'ambience', 'petals',
    'accentColor', '#b86f7c',
    'bgTint', 'rgba(184, 111, 124, 0.05)',
    'image', '/src/assets/soaps/Rose petals soap.jpeg',
    'images', jsonb_build_array('/src/assets/soaps/Rose petals soap.jpeg')
  )
)
ON CONFLICT (slug) DO UPDATE
SET
  status = 'active',
  ui_metadata = COALESCE(products.ui_metadata, '{}'::jsonb) || jsonb_build_object(
    'image', '/src/assets/soaps/Rose petals soap.jpeg',
    'images', jsonb_build_array('/src/assets/soaps/Rose petals soap.jpeg')
  ),
  updated_at = NOW();

-- 4. Add/update Suvarna Glow Oil — Herbal Skincare Oil, 15 ml, ₹380
INSERT INTO public.products (id, name, slug, description, price, stock, status, featured, new_arrival, ui_metadata)
VALUES (
  '1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed',
  'Suvarna Glow Oil',
  'suvarna-glow-oil',
  'A traditional herbal Ayurvedic skincare oil presented in an amber glass dropper bottle, formulated with sesame oil, coconut oil, and botanical herbs.',
  380,
  100,
  'active',
  true,
  true,
  jsonb_build_object(
    'category', 'Herbal Skincare Oil',
    'collection', 'oils',
    'collections', jsonb_build_array('oils', 'herbal'),
    'tagline', 'Herbal Ayurvedic skincare oil in amber glass',
    'weight', '15 ml',
    'packaging', 'Amber glass dropper bottle',
    'ingredients', jsonb_build_array(
      'Sesame Oil', 'Coconut Oil', 'Lodhra', 'Usira', 'Liquorice',
      'Haritaki', 'Vibhitaki', 'Amalaki', 'Manjistha', 'Dadima',
      'Draksha', 'Cow Milk', 'Buffalo Milk'
    ),
    'benefits', jsonb_build_array(
      'Separate Herbal Skincare Oil category',
      'Amber glass dropper bottle packaging',
      'Traditional blend of 13 botanical and oil ingredients'
    ),
    'features', jsonb_build_array(
      'Herbal Skincare Oil',
      'Amber glass dropper bottle',
      '15 ml net volume'
    ),
    'howToUse', jsonb_build_array(
      'Dispense a few drops using the glass dropper.',
      'Warm lightly between palms and massage gently onto skin.',
      'Perform a small patch test before regular use.',
      'Close tightly and store away from direct sunlight.'
    ),
    'ambience', 'goldDust',
    'accentColor', '#9a7438',
    'bgTint', 'rgba(154, 116, 56, 0.06)',
    'image', '/src/assets/soaps/Suvarna glow oil.jpeg',
    'images', jsonb_build_array('/src/assets/soaps/Suvarna glow oil.jpeg')
  )
)
ON CONFLICT (slug) DO UPDATE
SET
  price = 380,
  status = 'active',
  ui_metadata = COALESCE(products.ui_metadata, '{}'::jsonb) || jsonb_build_object(
    'category', 'Herbal Skincare Oil',
    'weight', '15 ml',
    'image', '/src/assets/soaps/Suvarna glow oil.jpeg',
    'images', jsonb_build_array('/src/assets/soaps/Suvarna glow oil.jpeg')
  ),
  updated_at = NOW();

NOTIFY pgrst, 'reload schema';

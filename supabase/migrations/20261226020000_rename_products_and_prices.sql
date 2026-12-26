-- Non-destructive migration for product renaming and ₹140 pricing updates.
-- Preserves existing product IDs, images, ingredients, and ALL historical orders/order_items.

-- 1. Rose Petals Soap -> Rose Butterfly Blush (₹140), preserving existing image & 12 ingredients
UPDATE public.products
SET
  name = 'Rose Butterfly Blush',
  price = 140,
  status = 'active',
  updated_at = NOW()
WHERE slug = 'rose-petals-soap' OR id = '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d';

-- Insert only if missing (no duplicates)
INSERT INTO public.products (id, name, slug, description, price, stock, status, featured, new_arrival, ui_metadata)
VALUES (
  '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d',
  'Rose Butterfly Blush',
  'rose-petals-soap',
  'A pink layered handmade herbal cold process soap crafted with rose petals, sangu poo, carrot, nourishing plant oils, shea butter, and essential oils.',
  140,
  100,
  'active',
  true,
  true,
  jsonb_build_object(
    'category', 'Handmade Herbal Cold Process Soap',
    'collection', 'calm',
    'collections', jsonb_build_array('calm', 'relax'),
    'tagline', 'Pink layered handmade soap with rose petals',
    'weight', '90g',
    'packaging', 'Hand-wrapped protective kraft packaging',
    'ingredients', jsonb_build_array(
      'Rose Petals', 'Sangu Poo', 'Carrot', 'Coconut Oil', 'Rice Bran Oil',
      'Palm Oil', 'Almond Oil', 'Shea Butter', 'Lavender Oil', 'Cedarwood Oil',
      'Sodium Hydroxide', 'Water'
    ),
    'image', '/src/assets/soaps/Rose petals soap.jpeg',
    'images', jsonb_build_array('/src/assets/soaps/Rose petals soap.jpeg')
  )
)
ON CONFLICT (slug) DO NOTHING;

-- 2. Goat Milk Soap -> Kuppi Amrut (₹140), preserving existing image & existing ingredients
UPDATE public.products
SET
  name = 'Kuppi Amrut',
  price = 140,
  status = 'active',
  ui_metadata = COALESCE(ui_metadata, '{}'::jsonb) || jsonb_build_object(
    'category', 'Handmade Soap',
    'image', '/src/assets/soaps/Goat milk soap.jpeg',
    'images', jsonb_build_array('/src/assets/soaps/Goat milk soap.jpeg')
  ),
  updated_at = NOW()
WHERE slug = 'goat-milk' OR id = 'd4edf043-98aa-4364-ab8d-a2a174f073ca';

NOTIFY pgrst, 'reload schema';

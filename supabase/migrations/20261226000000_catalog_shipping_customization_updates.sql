-- Non-destructive migration for Lenoraa production updates:
-- 1. Deactivate discontinued products (preserves historical orders & FK references).
-- 2. Update shipping policy defaults: ₹70 below ₹1,000, FREE at ₹1,000 or above.
-- 3. Enforce server-side order verification helper for shipping & custom order minimums.

-- 1. Mark discontinued products inactive (do NOT DELETE rows)
UPDATE public.products
SET status = 'inactive', updated_at = NOW()
WHERE
  id IN (
    '6a88095e-2d96-464e-9ff0-d29466167e03', -- Rose Blossom Soap
    'fa444c4d-7320-4a3f-846c-3b9be0182229', -- Golden Oats Soap
    'd4edf043-98aa-4364-ab8d-a2a174f073ca', -- Goat Milk
    '4e96fdee-e424-45f0-9766-b6a8c8fc5d01'  -- Butter with Milk Soap
  )
  OR LOWER(name) ~ '(rose\s*blossom|\boats\b|goat\s*milk|butter\s*with\s*milk|\bkids?\s*soap\b)'
  OR LOWER(slug) ~ '(rose[-\s]*blossom|\boats\b|goat[-\s]*milk|butter[-\s]*with[-\s]*milk|\bkids?[-\s]*soap\b)';

-- 2. Update site_settings shipping policy defaults
UPDATE public.site_settings
SET
  shipping_charge = 70.00,
  free_shipping_threshold = 1000.00,
  updated_at = NOW();

-- 3. Server-side trigger/check to ensure custom soap unit price starts at ₹140
ALTER TABLE public.soap_customizations
  DROP CONSTRAINT IF EXISTS soap_customizations_min_price_check;

ALTER TABLE public.soap_customizations
  ADD CONSTRAINT soap_customizations_min_price_check
  CHECK (calculated_price >= 140) NOT VALID;

-- 4. Guard cart_items so custom orders require minimum quantity 10 on new inserts/updates
CREATE OR REPLACE FUNCTION public.validate_cart_item_rules()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_status TEXT;
BEGIN
  IF NEW.product_id IS NOT NULL THEN
    SELECT status INTO v_status FROM public.products WHERE id = NEW.product_id;
    IF v_status IS NULL OR LOWER(v_status) = 'inactive' THEN
      RAISE EXCEPTION 'This product is no longer available for purchase.';
    END IF;
  END IF;

  IF NEW.customization_id IS NOT NULL AND NEW.product_id IS NULL AND NEW.quantity < 10 THEN
    RAISE EXCEPTION 'Custom soap orders require a minimum quantity of 10 soaps.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_cart_item_rules ON public.cart_items;
CREATE TRIGGER trg_validate_cart_item_rules
  BEFORE INSERT OR UPDATE ON public.cart_items
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_cart_item_rules();

-- 5. Server-side shipping safeguard on orders (₹70 under ₹1,000 qualifying subtotal, ₹0 at/above ₹1,000)
CREATE OR REPLACE FUNCTION public.enforce_order_shipping_policy()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_qualifying NUMERIC;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_qualifying := GREATEST(0, COALESCE(NEW.subtotal, 0) - COALESCE(NEW.discount, 0));
    IF v_qualifying <= 0 THEN
      NEW.shipping_cost := 0;
    ELSIF v_qualifying >= 1000 THEN
      NEW.shipping_cost := 0;
    ELSE
      NEW.shipping_cost := 70;
    END IF;
    NEW.total := GREATEST(0, v_qualifying + NEW.shipping_cost + COALESCE(NEW.tax, 0));
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_order_shipping_policy ON public.orders;
CREATE TRIGGER trg_enforce_order_shipping_policy
  BEFORE INSERT ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_order_shipping_policy();

NOTIFY pgrst, 'reload schema';

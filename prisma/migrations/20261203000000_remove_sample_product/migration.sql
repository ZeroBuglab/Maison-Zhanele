BEGIN;

-- Only remove the shipped example when its identifying content is intact.
-- Keep records linked to baskets or orders, and hide those examples from shoppers.
CREATE TEMP TABLE maison_sample_products ON COMMIT DROP AS
SELECT p.id
FROM "Product" p
WHERE p.sku = 'MZ-ROSE-001'
  AND p.slug = 'rose-tennis'
  AND p.name = 'Браслет Rose Tennis'
  AND p.description = 'Лаконичный браслет для ежедневного сияния.'
  AND p."basePrice" = 38900
  AND EXISTS (
    SELECT 1 FROM "ProductImage" i
    WHERE i."productId" = p.id
      AND i.url = 'https://images.unsplash.com/photo-1611652022419-a9419f74343d?w=1200&q=85'
  )
  AND NOT EXISTS (
    SELECT 1 FROM "ProductImage" i
    WHERE i."productId" = p.id
      AND i.url <> 'https://images.unsplash.com/photo-1611652022419-a9419f74343d?w=1200&q=85'
  );

DELETE FROM "Product" p USING maison_sample_products sample
WHERE p.id = sample.id
  AND NOT EXISTS (SELECT 1 FROM "Favorite" f WHERE f."productId" = p.id)
  AND NOT EXISTS (SELECT 1 FROM "GiftHint" h WHERE h."productId" = p.id)
  AND NOT EXISTS (
    SELECT 1 FROM "ProductVariant" v
    WHERE v."productId" = p.id
      AND (EXISTS (SELECT 1 FROM "OrderItem" oi WHERE oi."variantId" = v.id)
        OR EXISTS (SELECT 1 FROM "CartItem" ci WHERE ci."variantId" = v.id))
  );

UPDATE "Product" p
SET active = false, "updatedAt" = CURRENT_TIMESTAMP
FROM maison_sample_products sample
WHERE p.id = sample.id AND p.active = true;

COMMIT;

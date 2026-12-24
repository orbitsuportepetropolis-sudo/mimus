-- =========================================================================
-- MIGRAÇÃO: PÁGINA DEDICADA DE PRODUTO + ATRIBUTOS + ANVISA + STATUS DE ANÚNCIO
-- =========================================================================

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS slug text,
  ADD COLUMN IF NOT EXISTS product_status text NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS anvisa_registration text,
  ADD COLUMN IF NOT EXISTS attributes jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_products_store_status ON public.products (store_id, product_status);
CREATE INDEX IF NOT EXISTS idx_products_store_slug ON public.products (store_id, slug) WHERE slug IS NOT NULL;

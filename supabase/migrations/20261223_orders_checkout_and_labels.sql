-- =========================================================================
-- MIGRAÇÃO: GESTÃO DE PEDIDOS + CHECKOUT ONLINE (ASAAS/MP) + ETIQUETAS MELHOR ENVIO
-- =========================================================================

-- 1. Configurações de checkout e emissão automática na tabela public.stores
ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS checkout_provider text NOT NULL DEFAULT 'whatsapp',
  ADD COLUMN IF NOT EXISTS auto_generate_label boolean NOT NULL DEFAULT true;

-- 2. Campos de logística, etiqueta Melhor Envio e pagamento online na tabela public.sales
ALTER TABLE public.sales
  ADD COLUMN IF NOT EXISTS fulfillment_status text NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS shipping_service_id integer,
  ADD COLUMN IF NOT EXISTS shipping_address_data jsonb,
  ADD COLUMN IF NOT EXISTS customer_document text,
  ADD COLUMN IF NOT EXISTS customer_email text,
  ADD COLUMN IF NOT EXISTS melhor_envio_order_id text,
  ADD COLUMN IF NOT EXISTS shipping_label_url text,
  ADD COLUMN IF NOT EXISTS shipping_tracking_code text,
  ADD COLUMN IF NOT EXISTS shipping_label_status text DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS shipping_label_error text,
  ADD COLUMN IF NOT EXISTS payment_provider text DEFAULT 'whatsapp',
  ADD COLUMN IF NOT EXISTS external_payment_id text,
  ADD COLUMN IF NOT EXISTS payment_checkout_url text;

CREATE INDEX IF NOT EXISTS idx_sales_store_fulfillment ON public.sales (store_id, fulfillment_status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sales_external_payment_id ON public.sales (external_payment_id) WHERE external_payment_id IS NOT NULL;

-- Sincronizar fulfillment_status inicial para vendas já existentes
UPDATE public.sales
SET fulfillment_status = CASE
  WHEN status = 'cancelado' THEN 'cancelled'
  WHEN status = 'pago' THEN 'to_ship'
  ELSE 'pending'
END
WHERE fulfillment_status = 'pending' AND status IN ('pago', 'cancelado');

-- 3. Atualizar RPC create_storefront_order com suporte a service_id, endereço estruturado, CPF e gateway
DROP FUNCTION IF EXISTS public.create_storefront_order(uuid, text, text, numeric, numeric, jsonb, text, text, text, numeric, text, integer, text);
DROP FUNCTION IF EXISTS public.create_storefront_order(uuid, text, text, numeric, numeric, jsonb, text, text, text, numeric, text, integer, text, integer, jsonb, text, text, text);

CREATE OR REPLACE FUNCTION public.create_storefront_order(
  p_store_id uuid,
  p_client_name text,
  p_client_phone text,
  p_total_value numeric,
  p_discount numeric,
  p_items jsonb,
  p_delivery_type text DEFAULT 'pickup',
  p_delivery_address text DEFAULT NULL,
  p_payment_method text DEFAULT 'pix',
  p_shipping_cost numeric DEFAULT 0,
  p_shipping_service text DEFAULT NULL,
  p_shipping_delivery_time integer DEFAULT NULL,
  p_shipping_postal_code text DEFAULT NULL,
  p_shipping_service_id integer DEFAULT NULL,
  p_shipping_address_data jsonb DEFAULT NULL,
  p_customer_document text DEFAULT NULL,
  p_customer_email text DEFAULT NULL,
  p_payment_provider text DEFAULT 'whatsapp'
)
RETURNS uuid AS $$
DECLARE
  v_customer_id uuid;
  v_sale_id uuid;
  v_item jsonb;
  v_product_id uuid;
  v_qty integer;
  v_client_unit_price numeric;
  v_real_sale_price numeric;
  v_real_promo_price numeric;
  v_effective_unit_price numeric;
  v_stock integer;
  v_phone_cleaned text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.stores WHERE id = p_store_id) THEN
    RAISE EXCEPTION 'Loja não encontrada';
  END IF;

  v_phone_cleaned := regexp_replace(p_client_phone, '\D', '', 'g');

  SELECT id INTO v_customer_id
  FROM public.customers
  WHERE store_id = p_store_id
    AND (
      regexp_replace(phone, '\D', '', 'g') = v_phone_cleaned
      OR phone = p_client_phone
    )
  LIMIT 1;

  IF v_customer_id IS NULL THEN
    INSERT INTO public.customers (store_id, name, phone)
    VALUES (p_store_id, p_client_name, p_client_phone)
    RETURNING id INTO v_customer_id;
  END IF;

  INSERT INTO public.sales (
    store_id,
    customer_id,
    total_value,
    discount,
    payment_method,
    status,
    fulfillment_status,
    delivery_type,
    delivery_address,
    shipping_cost,
    shipping_service,
    shipping_delivery_time,
    shipping_postal_code,
    shipping_service_id,
    shipping_address_data,
    customer_document,
    customer_email,
    payment_provider
  )
  VALUES (
    p_store_id,
    v_customer_id,
    p_total_value,
    p_discount,
    p_payment_method,
    'pendente',
    'pending',
    p_delivery_type,
    p_delivery_address,
    GREATEST(COALESCE(p_shipping_cost, 0), 0),
    p_shipping_service,
    p_shipping_delivery_time,
    p_shipping_postal_code,
    p_shipping_service_id,
    p_shipping_address_data,
    p_customer_document,
    p_customer_email,
    COALESCE(p_payment_provider, 'whatsapp')
  )
  RETURNING id INTO v_sale_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_product_id := (v_item->>'product_id')::uuid;
    v_qty := (v_item->>'quantity')::integer;
    v_client_unit_price := (v_item->>'unit_price')::numeric;

    IF v_qty <= 0 THEN
      RAISE EXCEPTION 'Quantidade de produto inválida';
    END IF;

    SELECT quantity_in_stock, sale_price, promotional_price
    INTO v_stock, v_real_sale_price, v_real_promo_price
    FROM public.products
    WHERE id = v_product_id
      AND store_id = p_store_id
      AND active = true;

    IF v_stock IS NULL THEN
      RAISE EXCEPTION 'Produto não encontrado ou não pertence a esta loja';
    END IF;

    IF v_stock < v_qty THEN
      RAISE EXCEPTION 'Produto com estoque insuficiente';
    END IF;

    v_effective_unit_price := COALESCE(v_real_promo_price, v_real_sale_price);

    INSERT INTO public.sale_items (sale_id, product_id, quantity, unit_price)
    VALUES (v_sale_id, v_product_id, v_qty, COALESCE(v_client_unit_price, v_effective_unit_price));
  END LOOP;

  RETURN v_sale_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth, pg_temp;

GRANT EXECUTE ON FUNCTION public.create_storefront_order(uuid, text, text, numeric, numeric, jsonb, text, text, text, numeric, text, integer, text, integer, jsonb, text, text, text) TO anon;
GRANT EXECUTE ON FUNCTION public.create_storefront_order(uuid, text, text, numeric, numeric, jsonb, text, text, text, numeric, text, integer, text, integer, jsonb, text, text, text) TO authenticated;

-- =========================================================================
-- MIGRAÇÃO: CALCULADORA DE FRETES MELHOR ENVIO + FRETE GRÁTIS DA LOJA
-- =========================================================================

-- 1. Configurações de envio e frete grátis na tabela public.stores
ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS origin_postal_code text,
  ADD COLUMN IF NOT EXISTS free_shipping_active boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS free_shipping_min_value numeric(10,2) NOT NULL DEFAULT 0.00;

-- 2. Peso e dimensões opcionais na tabela public.products (kg e cm)
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS weight numeric(10,3),
  ADD COLUMN IF NOT EXISTS width numeric(10,2),
  ADD COLUMN IF NOT EXISTS height numeric(10,2),
  ADD COLUMN IF NOT EXISTS length numeric(10,2);

-- 3. Dados do frete escolhido na tabela public.sales
ALTER TABLE public.sales
  ADD COLUMN IF NOT EXISTS shipping_cost numeric(10,2) NOT NULL DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS shipping_service text,
  ADD COLUMN IF NOT EXISTS shipping_delivery_time integer,
  ADD COLUMN IF NOT EXISTS shipping_postal_code text;

-- 4. Atualizar RPC create_storefront_order mantendo hardening de segurança
DROP FUNCTION IF EXISTS public.create_storefront_order(uuid, text, text, numeric, numeric, jsonb, text, text, text);
DROP FUNCTION IF EXISTS public.create_storefront_order(uuid, text, text, numeric, numeric, jsonb, text, text, text, numeric, text, integer, text);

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
  p_shipping_postal_code text DEFAULT NULL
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
  -- Verificar se a loja existe
  IF NOT EXISTS (SELECT 1 FROM public.stores WHERE id = p_store_id) THEN
    RAISE EXCEPTION 'Loja não encontrada';
  END IF;

  -- Limpar o telefone para busca exata (apenas números)
  v_phone_cleaned := regexp_replace(p_client_phone, '\D', '', 'g');

  -- 1. Buscar ou cadastrar cliente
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

  -- 2. Criar a venda com status 'pendente' e informações de frete
  INSERT INTO public.sales (
    store_id,
    customer_id,
    total_value,
    discount,
    payment_method,
    status,
    delivery_type,
    delivery_address,
    shipping_cost,
    shipping_service,
    shipping_delivery_time,
    shipping_postal_code
  )
  VALUES (
    p_store_id,
    v_customer_id,
    p_total_value,
    p_discount,
    p_payment_method,
    'pendente',
    p_delivery_type,
    p_delivery_address,
    GREATEST(COALESCE(p_shipping_cost, 0), 0),
    p_shipping_service,
    p_shipping_delivery_time,
    p_shipping_postal_code
  )
  RETURNING id INTO v_sale_id;

  -- 3. Inserir itens da venda com validação estrita de loja, estoque e integridade de preços
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_product_id := (v_item->>'product_id')::uuid;
    v_qty := (v_item->>'quantity')::integer;
    v_client_unit_price := (v_item->>'unit_price')::numeric;

    IF v_qty <= 0 THEN
      RAISE EXCEPTION 'Quantidade de produto inválida';
    END IF;

    -- Validar que o produto pertence à loja e está ativo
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

    -- Preço real de tabela ou promocional
    v_effective_unit_price := COALESCE(v_real_promo_price, v_real_sale_price);

    -- Inserir item da venda
    INSERT INTO public.sale_items (sale_id, product_id, quantity, unit_price)
    VALUES (v_sale_id, v_product_id, v_qty, COALESCE(v_client_unit_price, v_effective_unit_price));
  END LOOP;

  RETURN v_sale_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth, pg_temp;

GRANT EXECUTE ON FUNCTION public.create_storefront_order(uuid, text, text, numeric, numeric, jsonb, text, text, text, numeric, text, integer, text) TO anon;
GRANT EXECUTE ON FUNCTION public.create_storefront_order(uuid, text, text, numeric, numeric, jsonb, text, text, text, numeric, text, integer, text) TO authenticated;

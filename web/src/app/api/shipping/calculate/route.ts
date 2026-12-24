import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import {
  DEFAULT_SHIPPING_DIMENSIONS,
  ShippingQuoteOption,
  sanitizePostalCode
} from '@/lib/shipping'

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) {
    throw new Error('Configuração do Supabase ausente no servidor.')
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false }
  })
}

interface RequestItem {
  product_id: string
  quantity: number
  unit_price?: number
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const storeId = String(body.store_id || '').trim()
    const destCep = sanitizePostalCode(body.to_postal_code)
    const items: RequestItem[] = Array.isArray(body.items) ? body.items : []

    if (!storeId) {
      return NextResponse.json(
        { error: 'ID da loja não informado.', code: 'API_ERROR' },
        { status: 400 }
      )
    }

    if (destCep.length !== 8) {
      return NextResponse.json(
        { error: 'Informe um CEP de destino válido com 8 dígitos.', code: 'INVALID_CEP' },
        { status: 400 }
      )
    }

    if (items.length === 0) {
      return NextResponse.json(
        { error: 'Carrinho vazio para cálculo de frete.', code: 'API_ERROR' },
        { status: 400 }
      )
    }

    const supabase = getSupabaseAdmin()

    // 1. Buscar configurações de frete da loja
    const { data: store, error: storeErr } = await supabase
      .from('stores')
      .select('id, name, origin_postal_code, free_shipping_active, free_shipping_min_value')
      .eq('id', storeId)
      .maybeSingle()

    if (storeErr) {
      // Fallback caso as novas colunas ainda não tenham sido migradas
      if (storeErr.code === '42703') {
        return NextResponse.json(
          {
            free_shipping: false,
            options: [],
            error: 'As colunas de frete ainda não foram aplicadas no banco de dados.',
            code: 'NO_ORIGIN_CEP'
          },
          { status: 400 }
        )
      }
      throw storeErr
    }

    if (!store) {
      return NextResponse.json(
        { error: 'Loja não encontrada.', code: 'API_ERROR' },
        { status: 404 }
      )
    }

    // 2. Buscar dados reais dos produtos (dimensões, peso, preço e has_free_shipping)
    const productIds = Array.from(new Set(items.map((i) => i.product_id).filter(Boolean)))
    const { data: dbProducts, error: prodErr } = await supabase
      .from('products')
      .select('id, name, sale_price, promotional_price, has_free_shipping, weight, width, height, length')
      .eq('store_id', storeId)
      .in('id', productIds)

    if (prodErr && prodErr.code !== '42703') {
      throw prodErr
    }

    let productsMap = new Map<string, any>()
    if (dbProducts) {
      dbProducts.forEach((p: any) => productsMap.set(p.id, p))
    } else if (prodErr?.code === '42703') {
      // Fallback sem colunas de dimensões
      const { data: legacyProds } = await supabase
        .from('products')
        .select('id, name, sale_price, promotional_price, has_free_shipping')
        .eq('store_id', storeId)
        .in('id', productIds)
      ;(legacyProds || []).forEach((p: any) => productsMap.set(p.id, p))
    }

    let subtotal = 0
    let allItemsHaveFreeShipping = true

    const melhorEnvioProducts = items
      .filter((i) => i.product_id && Number(i.quantity) > 0)
      .map((item) => {
        const prod = productsMap.get(item.product_id)
        const qty = Math.min(100, Math.max(1, Math.floor(Number(item.quantity) || 1)))
        const effectivePrice =
          typeof item.unit_price === 'number' && item.unit_price >= 0
            ? item.unit_price
            : prod?.promotional_price && Number(prod.promotional_price) > 0
              ? Number(prod.promotional_price)
              : Number(prod?.sale_price || 1)

        subtotal += effectivePrice * qty
        if (!prod?.has_free_shipping) {
          allItemsHaveFreeShipping = false
        }

        const width = Math.max(1, Number(prod?.width) || DEFAULT_SHIPPING_DIMENSIONS.width)
        const height = Math.max(1, Number(prod?.height) || DEFAULT_SHIPPING_DIMENSIONS.height)
        const length = Math.max(1, Number(prod?.length) || DEFAULT_SHIPPING_DIMENSIONS.length)
        const weight = Math.max(0.05, Number(prod?.weight) || DEFAULT_SHIPPING_DIMENSIONS.weight)

        return {
          id: item.product_id,
          width,
          height,
          length,
          weight,
          insurance_value: Math.max(0.01, Number(effectivePrice.toFixed(2))),
          quantity: qty
        }
      })

    // 3. Verificar regra de Frete Grátis da loja (ou todos os produtos com frete grátis)
    const minFreeValue = Number(store.free_shipping_min_value || 0)
    if (store.free_shipping_active && (minFreeValue <= 0 || subtotal >= minFreeValue)) {
      return NextResponse.json({
        free_shipping: true,
        free_shipping_reason: 'store_free_shipping',
        options: [],
        destination_postal_code: destCep
      })
    }

    if (allItemsHaveFreeShipping && melhorEnvioProducts.length > 0) {
      return NextResponse.json({
        free_shipping: true,
        free_shipping_reason: 'products_free_shipping',
        options: [],
        destination_postal_code: destCep
      })
    }

    // 4. Validar CEP de origem da loja
    const originCep = sanitizePostalCode(store.origin_postal_code)
    if (originCep.length !== 8) {
      return NextResponse.json(
        {
          free_shipping: false,
          options: [],
          error: 'Esta loja ainda não configurou o CEP de origem para cálculo de frete.',
          code: 'NO_ORIGIN_CEP'
        },
        { status: 400 }
      )
    }

    // 5. Resolver token do Melhor Envio (Híbrido: token da loja -> fallback token global .env)
    const { data: integration } = await supabase
      .from('integrations')
      .select('credentials, active')
      .eq('store_id', storeId)
      .eq('provider', 'melhor_envio')
      .maybeSingle()

    const storeToken =
      integration?.active !== false && integration?.credentials?.token
        ? String(integration.credentials.token).trim()
        : ''

    const globalToken = (process.env.MELHOR_ENVIO_TOKEN || '').trim()
    const token = storeToken || globalToken

    if (!token) {
      return NextResponse.json(
        {
          free_shipping: false,
          options: [],
          error: 'Calculadora Melhor Envio não configurada (token de API ausente).',
          code: 'NO_TOKEN'
        },
        { status: 400 }
      )
    }

    const useSandbox = storeToken
      ? Boolean(integration?.credentials?.sandbox)
      : (process.env.MELHOR_ENVIO_ENV || 'production').toLowerCase() === 'sandbox'

    const baseUrl = useSandbox
      ? 'https://sandbox.melhorenvio.com.br'
      : 'https://www.melhorenvio.com.br'

    const userAgent =
      process.env.MELHOR_ENVIO_USER_AGENT || 'Mimus Plataforma (suporte@mimus.com.br)'

    const payload: Record<string, any> = {
      from: { postal_code: originCep },
      to: { postal_code: destCep },
      products: melhorEnvioProducts,
      options: {
        receipt: false,
        own_hand: false,
        collect: false
      }
    }

    const configuredServices = integration?.credentials?.services
      ? String(integration.credentials.services).trim()
      : ''
    if (configuredServices) {
      payload.services = configuredServices
    }

    // 6. Chamar API v2 do Melhor Envio (Cálculo de fretes por produtos)
    const response = await fetch(`${baseUrl}/api/v2/me/shipment/calculate`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'User-Agent': userAgent
      },
      body: JSON.stringify(payload),
      cache: 'no-store'
    })

    const rawText = await response.text()
    let data: any
    try {
      data = JSON.parse(rawText)
    } catch {
      return NextResponse.json(
        {
          free_shipping: false,
          options: [],
          error: `Resposta inesperada do Melhor Envio (status ${response.status}).`,
          code: 'API_ERROR'
        },
        { status: 502 }
      )
    }

    if (!response.ok) {
      const errMsg =
        data?.message ||
        data?.error ||
        (data?.errors ? Object.values(data.errors).flat().join(' ') : null) ||
        `Erro ao consultar Melhor Envio (status ${response.status}).`
      return NextResponse.json(
        {
          free_shipping: false,
          options: [],
          error: errMsg,
          code: 'API_ERROR'
        },
        { status: response.status >= 400 && response.status < 500 ? 400 : 502 }
      )
    }

    const list = Array.isArray(data) ? data : [data]
    const validOptions: ShippingQuoteOption[] = list
      .filter((opt: any) => opt && !opt.error && (opt.custom_price || opt.price))
      .map((opt: any) => ({
        id: Number(opt.id),
        name: String(opt.name || 'Envio'),
        company_name: String(opt.company?.name || 'Transportadora'),
        company_picture: opt.company?.picture ? String(opt.company.picture) : null,
        price: parseFloat(String(opt.custom_price ?? opt.price)),
        delivery_time: Number(opt.custom_delivery_time ?? opt.delivery_time ?? 0),
        delivery_range: opt.custom_delivery_range || opt.delivery_range || null
      }))
      .filter((opt) => !Number.isNaN(opt.price) && opt.price >= 0)
      .sort((a, b) => a.price - b.price)

    if (validOptions.length === 0) {
      return NextResponse.json({
        free_shipping: false,
        options: [],
        origin_postal_code: originCep,
        destination_postal_code: destCep,
        error: 'Nenhuma transportadora disponível para este CEP com os itens selecionados.',
        code: 'NO_OPTIONS'
      })
    }

    return NextResponse.json({
      free_shipping: false,
      options: validOptions,
      origin_postal_code: originCep,
      destination_postal_code: destCep
    })
  } catch (err: any) {
    console.error('[Melhor Envio API] Erro ao calcular frete:', err)
    return NextResponse.json(
      {
        free_shipping: false,
        options: [],
        error: err.message || 'Erro interno ao calcular o frete.',
        code: 'API_ERROR'
      },
      { status: 500 }
    )
  }
}

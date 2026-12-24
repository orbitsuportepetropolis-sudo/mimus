import { DEFAULT_SHIPPING_DIMENSIONS, sanitizePostalCode } from '@/lib/shipping'

export interface MelhorEnvioConfig {
  token: string
  baseUrl: string
  userAgent: string
  isStoreToken: boolean
}

export async function resolveMelhorEnvioConfig(
  supabaseAdmin: any,
  storeId: string
): Promise<MelhorEnvioConfig | null> {
  const { data: integration } = await supabaseAdmin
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

  if (!token) return null

  const useSandbox = storeToken
    ? Boolean(integration?.credentials?.sandbox)
    : (process.env.MELHOR_ENVIO_ENV || 'production').toLowerCase() === 'sandbox'

  const baseUrl = useSandbox
    ? 'https://sandbox.melhorenvio.com.br'
    : 'https://www.melhorenvio.com.br'

  const userAgent =
    process.env.MELHOR_ENVIO_USER_AGENT || 'Mimus Plataforma (adriano@mimus.com.br)'

  return {
    token,
    baseUrl,
    userAgent,
    isStoreToken: Boolean(storeToken)
  }
}

async function meFetch(config: MelhorEnvioConfig, path: string, options: RequestInit = {}) {
  const res = await fetch(`${config.baseUrl}${path}`, {
    ...options,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.token}`,
      'User-Agent': config.userAgent,
      ...(options.headers || {})
    },
    cache: 'no-store'
  })

  const text = await res.text()
  let data: any = null
  try {
    data = text ? JSON.parse(text) : {}
  } catch {
    data = { raw: text }
  }

  return { ok: res.ok, status: res.status, data }
}

function extractMeError(data: any, fallback: string): string {
  if (!data) return fallback
  if (typeof data === 'string') return data
  if (data.error && typeof data.error === 'string') return data.error
  if (data.message && typeof data.message === 'string') {
    if (data.errors && typeof data.errors === 'object') {
      const details = Object.values(data.errors).flat().join(' ')
      return details ? `${data.message}: ${details}` : data.message
    }
    return data.message
  }
  if (data.errors && typeof data.errors === 'object') {
    return Object.values(data.errors).flat().join(' ') || fallback
  }
  return fallback
}

export async function generateShippingLabelForSale(
  supabaseAdmin: any,
  params: {
    saleId: string
    storeId: string
    autoCheckout?: boolean
  }
) {
  const { saleId, storeId, autoCheckout = true } = params

  const config = await resolveMelhorEnvioConfig(supabaseAdmin, storeId)
  if (!config) {
    return {
      ok: false,
      error: 'Token do Melhor Envio não configurado para esta loja.'
    }
  }

  // 1. Buscar pedido completo com itens, produtos, cliente e loja
  const { data: sale, error: saleErr } = await supabaseAdmin
    .from('sales')
    .select(`
      id,
      store_id,
      total_value,
      discount,
      delivery_type,
      delivery_address,
      shipping_cost,
      shipping_service,
      shipping_service_id,
      shipping_postal_code,
      shipping_address_data,
      customer_document,
      customer_email,
      melhor_envio_order_id,
      shipping_label_url,
      shipping_tracking_code,
      shipping_label_status,
      customers(name, phone),
      sale_items(
        quantity,
        unit_price,
        products(id, name, weight, width, height, length, sale_price)
      )
    `)
    .eq('id', saleId)
    .eq('store_id', storeId)
    .maybeSingle()

  if (saleErr || !sale) {
    return { ok: false, error: 'Pedido não encontrado.' }
  }

  if (sale.delivery_type !== 'delivery') {
    return { ok: false, error: 'Este pedido é para retirada na loja e não requer etiqueta.' }
  }

  if (sale.shipping_label_url && sale.shipping_label_status === 'generated') {
    return {
      ok: true,
      label_url: sale.shipping_label_url,
      tracking_code: sale.shipping_tracking_code || null,
      melhor_envio_order_id: sale.melhor_envio_order_id
    }
  }

  const { data: store } = await supabaseAdmin
    .from('stores')
    .select('name, company_name, cnpj, origin_postal_code')
    .eq('id', storeId)
    .maybeSingle()

  let melhorEnvioOrderId: string | null = sale.melhor_envio_order_id || null

  // 2. Se ainda não foi inserido no carrinho do Melhor Envio, inserir agora
  if (!melhorEnvioOrderId) {
    // Buscar dados do remetente na conta Melhor Envio (users-read)
    const meUserRes = await meFetch(config, '/api/v2/me', { method: 'GET' })
    const meUser = meUserRes.ok ? meUserRes.data : {}
    const meAddr = meUser?.address || {}

    const originCep = sanitizePostalCode(store?.origin_postal_code || meAddr?.postal_code)
    if (originCep.length !== 8) {
      return { ok: false, error: 'CEP de origem da loja não configurado.' }
    }

    const destData = (sale.shipping_address_data || {}) as Record<string, any>
    const destCep = sanitizePostalCode(sale.shipping_postal_code || destData.cep)
    if (destCep.length !== 8) {
      return { ok: false, error: 'CEP de destino do cliente ausente neste pedido.' }
    }

    const rawFromDoc = String(store?.cnpj || meUser?.document || '').replace(/\D/g, '')
    const rawToDoc = String(sale.customer_document || '').replace(/\D/g, '')
    const customerName = sale.customers?.name || 'Cliente'
    const customerPhone = String(sale.customers?.phone || '').replace(/\D/g, '')

    const fromPayload: Record<string, any> = {
      name: store?.company_name || store?.name || `${meUser?.firstname || ''} ${meUser?.lastname || ''}`.trim() || 'Loja Mimus',
      phone: String(meUser?.phone?.phone || '').replace(/\D/g, '') || '11999999999',
      email: meUser?.email || 'contato@mimus.com.br',
      address: meAddr?.address || 'Rua Principal',
      number: String(meAddr?.number || 'S/N'),
      complement: meAddr?.complement || '',
      district: meAddr?.district || 'Centro',
      city: meAddr?.city?.city || meAddr?.city || 'São Paulo',
      state_abbr: meAddr?.city?.state?.state_abbr || meAddr?.state_abbr || 'SP',
      country_id: 'BR',
      postal_code: originCep
    }
    if (rawFromDoc.length === 14) {
      fromPayload.company_document = rawFromDoc
    } else if (rawFromDoc.length === 11) {
      fromPayload.document = rawFromDoc
    }

    const toPayload: Record<string, any> = {
      name: customerName,
      phone: customerPhone || '11999999999',
      email: sale.customer_email || 'cliente@mimus.com.br',
      address: destData.street || sale.delivery_address || 'Endereço informado no pedido',
      number: String(destData.number || 'S/N'),
      complement: destData.complement || '',
      district: destData.neighborhood || 'Centro',
      city: destData.city || 'São Paulo',
      state_abbr: destData.state || 'SP',
      country_id: 'BR',
      postal_code: destCep
    }
    if (rawToDoc.length === 14) {
      toPayload.company_document = rawToDoc
    } else if (rawToDoc.length === 11) {
      toPayload.document = rawToDoc
    }

    const items = Array.isArray(sale.sale_items) ? sale.sale_items : []
    const productsPayload = items.map((item: any) => ({
      name: item.products?.name || 'Produto Cosmético',
      quantity: String(Math.max(1, Number(item.quantity) || 1)),
      unitary_value: String(Math.max(0.01, Number(item.unit_price || item.products?.sale_price || 1)).toFixed(2))
    }))

    // Calcular volume consolidado a partir dos itens
    let totalWeight = 0
    let maxWidth: number = DEFAULT_SHIPPING_DIMENSIONS.width
    let maxLength: number = DEFAULT_SHIPPING_DIMENSIONS.length
    let totalHeight = 0
    let insuranceValue = 0

    for (const item of items) {
      const qty = Math.max(1, Number(item.quantity) || 1)
      const p = item.products || {}
      const w = Math.max(0.05, Number(p.weight) || DEFAULT_SHIPPING_DIMENSIONS.weight)
      const width = Math.max(1, Number(p.width) || DEFAULT_SHIPPING_DIMENSIONS.width)
      const height = Math.max(1, Number(p.height) || DEFAULT_SHIPPING_DIMENSIONS.height)
      const length = Math.max(1, Number(p.length) || DEFAULT_SHIPPING_DIMENSIONS.length)
      totalWeight += w * qty
      maxWidth = Math.max(maxWidth, width)
      maxLength = Math.max(maxLength, length)
      totalHeight += Math.min(height * qty, 40)
      insuranceValue += Math.max(0.01, Number(item.unit_price || p.sale_price || 1)) * qty
    }

    const cartPayload = {
      service: Number(sale.shipping_service_id) || 1,
      from: fromPayload,
      to: toPayload,
      products: productsPayload.length > 0 ? productsPayload : [{ name: 'Pedido Mimus', quantity: '1', unitary_value: '10.00' }],
      volumes: [
        {
          height: Math.max(2, Math.min(100, Math.round(totalHeight || DEFAULT_SHIPPING_DIMENSIONS.height))),
          width: Math.max(11, Math.min(100, Math.round(maxWidth))),
          length: Math.max(16, Math.min(100, Math.round(maxLength))),
          weight: Number(Math.max(0.1, totalWeight || DEFAULT_SHIPPING_DIMENSIONS.weight).toFixed(3))
        }
      ],
      options: {
        insurance_value: Number(Math.max(1, insuranceValue).toFixed(2)),
        receipt: false,
        own_hand: false,
        reverse: false,
        non_commercial: true,
        platform: 'Mimus',
        tags: [{ tag: sale.id.slice(0, 8).toUpperCase(), url: null }]
      }
    }

    const cartRes = await meFetch(config, '/api/v2/me/cart', {
      method: 'POST',
      body: JSON.stringify(cartPayload)
    })

    if (!cartRes.ok || !cartRes.data?.id) {
      const errMsg = extractMeError(cartRes.data, 'Erro ao inserir envio no carrinho do Melhor Envio.')
      await supabaseAdmin
        .from('sales')
        .update({
          shipping_label_status: 'error',
          shipping_label_error: errMsg
        })
        .eq('id', saleId)
      return { ok: false, error: errMsg }
    }

    melhorEnvioOrderId = String(cartRes.data.id)
    await supabaseAdmin
      .from('sales')
      .update({
        melhor_envio_order_id: melhorEnvioOrderId,
        shipping_label_status: 'in_cart',
        shipping_label_error: null
      })
      .eq('id', saleId)
  }

  if (!autoCheckout) {
    return {
      ok: true,
      in_cart: true,
      melhor_envio_order_id: melhorEnvioOrderId
    }
  }

  // 3. Checkout (compra da etiqueta usando saldo da carteira Melhor Envio)
  const checkoutRes = await meFetch(config, '/api/v2/me/shipment/checkout', {
    method: 'POST',
    body: JSON.stringify({ orders: [melhorEnvioOrderId] })
  })

  if (!checkoutRes.ok) {
    const errMsg = extractMeError(
      checkoutRes.data,
      'Etiqueta adicionada ao carrinho do Melhor Envio, mas não foi possível concluir a compra (verifique o saldo da carteira).'
    )
    await supabaseAdmin
      .from('sales')
      .update({
        shipping_label_status: 'in_cart',
        shipping_label_error: errMsg
      })
      .eq('id', saleId)
    return {
      ok: false,
      in_cart: true,
      melhor_envio_order_id: melhorEnvioOrderId,
      error: errMsg
    }
  }

  // 4. Gerar etiqueta
  await meFetch(config, '/api/v2/me/shipment/generate', {
    method: 'POST',
    body: JSON.stringify({ orders: [melhorEnvioOrderId] })
  })

  // 5. Obter URL de impressão (PDF)
  const printRes = await meFetch(config, '/api/v2/me/shipment/print', {
    method: 'POST',
    body: JSON.stringify({ mode: 'public', orders: [melhorEnvioOrderId] })
  })

  const labelUrl = printRes.ok && printRes.data?.url ? String(printRes.data.url) : null

  // 6. Tentar capturar código de rastreio (se já disponível)
  let trackingCode: string | null = null
  try {
    const trackRes = await meFetch(config, '/api/v2/me/shipment/tracking', {
      method: 'POST',
      body: JSON.stringify({ orders: [melhorEnvioOrderId] })
    })
    if (trackRes.ok && trackRes.data && melhorEnvioOrderId) {
      const info = trackRes.data[melhorEnvioOrderId]
      trackingCode = info?.tracking || info?.melhorenvio_tracking || null
    }
  } catch {
    // tracking pode levar alguns segundos para ficar disponível
  }

  await supabaseAdmin
    .from('sales')
    .update({
      shipping_label_url: labelUrl,
      shipping_tracking_code: trackingCode,
      shipping_label_status: 'generated',
      shipping_label_error: null,
      fulfillment_status: 'to_ship'
    })
    .eq('id', saleId)

  return {
    ok: true,
    label_url: labelUrl,
    tracking_code: trackingCode,
    melhor_envio_order_id: melhorEnvioOrderId
  }
}

export async function syncMelhorEnvioTracking(
  supabaseAdmin: any,
  storeId: string,
  saleId: string,
  melhorEnvioOrderId: string
) {
  const config = await resolveMelhorEnvioConfig(supabaseAdmin, storeId)
  if (!config) return { ok: false, error: 'Token do Melhor Envio não configurado.' }

  const trackRes = await meFetch(config, '/api/v2/me/shipment/tracking', {
    method: 'POST',
    body: JSON.stringify({ orders: [melhorEnvioOrderId] })
  })

  if (!trackRes.ok) {
    return { ok: false, error: extractMeError(trackRes.data, 'Erro ao consultar rastreio.') }
  }

  const info = trackRes.data?.[melhorEnvioOrderId] || {}
  const trackingCode = info?.tracking || info?.melhorenvio_tracking || null

  const updates: Record<string, any> = {}
  if (trackingCode) updates.shipping_tracking_code = trackingCode
  if (info?.status === 'delivered') updates.fulfillment_status = 'completed'
  else if (info?.status === 'posted' || info?.posted_at) updates.fulfillment_status = 'shipped'

  if (Object.keys(updates).length > 0) {
    await supabaseAdmin.from('sales').update(updates).eq('id', saleId)
  }

  return { ok: true, tracking_code: trackingCode, status: info?.status || null }
}

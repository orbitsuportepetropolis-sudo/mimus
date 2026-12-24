import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { generateShippingLabelForSale } from '@/lib/melhor-envio'

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) throw new Error('Supabase não configurado no servidor.')
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false }
  })
}

async function confirmStorefrontOrderPayment(
  supabaseAdmin: any,
  saleId: string,
  externalPaymentId?: string
) {
  const { data: sale } = await supabaseAdmin
    .from('sales')
    .select('id, store_id, status, delivery_type, shipping_label_status')
    .eq('id', saleId)
    .maybeSingle()

  if (!sale) return { ok: false, reason: 'sale_not_found' }
  if (sale.status === 'pago') return { ok: true, already_paid: true }

  await supabaseAdmin
    .from('sales')
    .update({
      status: 'pago',
      fulfillment_status: 'to_ship',
      ...(externalPaymentId ? { external_payment_id: externalPaymentId } : {})
    })
    .eq('id', saleId)

  // Gerar etiqueta automaticamente na Melhor Envio se a loja tiver a opção ativa
  if (sale.delivery_type === 'delivery' && sale.shipping_label_status !== 'generated') {
    const { data: store } = await supabaseAdmin
      .from('stores')
      .select('auto_generate_label')
      .eq('id', sale.store_id)
      .maybeSingle()

    if (store?.auto_generate_label !== false) {
      try {
        await generateShippingLabelForSale(supabaseAdmin, {
          saleId: sale.id,
          storeId: sale.store_id,
          autoCheckout: true
        })
      } catch (labelErr) {
        console.error('[Storefront Webhook] Erro ao gerar etiqueta automática:', labelErr)
      }
    }
  }

  return { ok: true, confirmed: true }
}

export async function POST(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const storeIdParam = searchParams.get('store_id') || ''
    const providerParam = (searchParams.get('provider') || '').toLowerCase()

    const body = await req.json().catch(() => ({}))
    const supabaseAdmin = getSupabaseAdmin()

    // =========================================================================
    // ASAAS WEBHOOK
    // =========================================================================
    if (providerParam === 'asaas' || body?.event?.startsWith?.('PAYMENT_')) {
      const event = String(body.event || '')
      const payment = body.payment || {}
      const saleId = String(payment.externalReference || '').trim()

      if (['PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED'].includes(event) && saleId) {
        const result = await confirmStorefrontOrderPayment(
          supabaseAdmin,
          saleId,
          payment.id ? String(payment.id) : undefined
        )
        return NextResponse.json({ received: true, ...result })
      }

      return NextResponse.json({ received: true, ignored: true })
    }

    // =========================================================================
    // MERCADO PAGO WEBHOOK
    // =========================================================================
    if (providerParam === 'mercadopago' || body?.type === 'payment' || body?.action?.startsWith?.('payment')) {
      const mpPaymentId = body?.data?.id || searchParams.get('data.id') || searchParams.get('id')
      if (!mpPaymentId) {
        return NextResponse.json({ received: true, ignored: true })
      }

      if (!storeIdParam) {
        return NextResponse.json({ error: 'store_id ausente na URL do webhook.' }, { status: 400 })
      }

      const { data: integration } = await supabaseAdmin
        .from('integrations')
        .select('credentials')
        .eq('store_id', storeIdParam)
        .eq('provider', 'storefront_payment')
        .maybeSingle()

      const accessToken = String(integration?.credentials?.api_key || '').trim()
      if (!accessToken) {
        return NextResponse.json({ error: 'Token do Mercado Pago não encontrado para a loja.' }, { status: 400 })
      }

      const mpRes = await fetch(`https://api.mercadopago.com/v1/payments/${mpPaymentId}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: 'no-store'
      })
      const mpPayment = await mpRes.json().catch(() => ({}))

      if (mpRes.ok && mpPayment?.status === 'approved' && mpPayment?.external_reference) {
        const result = await confirmStorefrontOrderPayment(
          supabaseAdmin,
          String(mpPayment.external_reference),
          String(mpPaymentId)
        )
        return NextResponse.json({ received: true, ...result })
      }

      return NextResponse.json({ received: true, status: mpPayment?.status || 'pending' })
    }

    return NextResponse.json({ received: true })
  } catch (err: any) {
    console.error('[Storefront Webhook] Erro:', err)
    return NextResponse.json({ error: err.message || 'Erro interno.' }, { status: 500 })
  }
}

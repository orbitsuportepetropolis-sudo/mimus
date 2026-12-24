import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) throw new Error('Supabase não configurado no servidor.')
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false }
  })
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const storeId = String(body.store_id || '').trim()
    const saleId = String(body.sale_id || '').trim()
    const paymentMethod = String(body.payment_method || 'pix')
    const customer = body.customer || {}

    if (!storeId || !saleId) {
      return NextResponse.json({ error: 'Dados do pedido incompletos.' }, { status: 400 })
    }

    const supabaseAdmin = getSupabaseAdmin()

    // 1. Buscar pedido auditado no banco
    const { data: sale, error: saleErr } = await supabaseAdmin
      .from('sales')
      .select('id, store_id, total_value, discount, shipping_cost, status')
      .eq('id', saleId)
      .eq('store_id', storeId)
      .maybeSingle()

    if (saleErr || !sale) {
      return NextResponse.json({ error: 'Pedido não encontrado.' }, { status: 404 })
    }

    const totalAmount = Number(Number(sale.total_value || 0).toFixed(2))
    if (totalAmount <= 0) {
      return NextResponse.json({ error: 'Valor total inválido para cobrança.' }, { status: 400 })
    }

    // 2. Buscar loja e credenciais do gateway configurado pela lojista
    const { data: store } = await supabaseAdmin
      .from('stores')
      .select('id, name, checkout_provider')
      .eq('id', storeId)
      .maybeSingle()

    const { data: paymentIntegration } = await supabaseAdmin
      .from('integrations')
      .select('credentials, active')
      .eq('store_id', storeId)
      .eq('provider', 'storefront_payment')
      .maybeSingle()

    const provider = String(
      store?.checkout_provider || paymentIntegration?.credentials?.provider || 'whatsapp'
    ).toLowerCase()

    const apiKey = String(paymentIntegration?.credentials?.api_key || '').trim()
    const isSandbox = Boolean(paymentIntegration?.credentials?.sandbox)

    if (provider === 'whatsapp' || !apiKey) {
      return NextResponse.json(
        { error: 'Checkout online não configurado para esta loja.', fallback_whatsapp: true },
        { status: 400 }
      )
    }

    const rawOrigin = req.headers.get('origin') || process.env.NEXT_PUBLIC_APP_URL || 'https://www.appmimus.com.br'
    const origin = rawOrigin.includes('localhost') ? 'https://www.appmimus.com.br' : rawOrigin
    const shortOrderId = saleId.slice(0, 8).toUpperCase()
    const description = `Pedido #${shortOrderId} - ${store?.name || 'Loja Mimus'}`
    const cleanDoc = String(customer.document || '').replace(/\D/g, '')
    const cleanPhone = String(customer.phone || '').replace(/\D/g, '')
    const customerName = String(customer.name || 'Cliente')
    const customerEmail = String(customer.email || `pedido-${shortOrderId.toLowerCase()}@mimus.com.br`)

    // =========================================================================
    // GATEWAY 1: ASAAS
    // =========================================================================
    if (provider === 'asaas') {
      const asaasBase = isSandbox ? 'https://sandbox.asaas.com/api/v3' : 'https://api.asaas.com/v3'
      const asaasHeaders = {
        'Content-Type': 'application/json',
        access_token: apiKey
      }

      if (cleanDoc.length !== 11 && cleanDoc.length !== 14) {
        return NextResponse.json(
          { error: 'Informe um CPF ou CNPJ válido para gerar o pagamento via Asaas.' },
          { status: 400 }
        )
      }

      // Buscar ou criar cliente no Asaas da lojista
      let asaasCustomerId: string | null = null
      const searchRes = await fetch(`${asaasBase}/customers?cpfCnpj=${cleanDoc}`, {
        headers: asaasHeaders,
        cache: 'no-store'
      })
      const searchData = await searchRes.json().catch(() => ({}))
      if (searchRes.ok && searchData?.data?.length > 0) {
        asaasCustomerId = searchData.data[0].id
      } else {
        const createCustRes = await fetch(`${asaasBase}/customers`, {
          method: 'POST',
          headers: asaasHeaders,
          body: JSON.stringify({
            name: customerName,
            cpfCnpj: cleanDoc,
            email: customerEmail,
            mobilePhone: cleanPhone || undefined
          })
        })
        const custData = await createCustRes.json().catch(() => ({}))
        if (!createCustRes.ok || !custData?.id) {
          return NextResponse.json(
            { error: custData?.errors?.[0]?.description || 'Erro ao cadastrar cliente no Asaas.' },
            { status: 400 }
          )
        }
        asaasCustomerId = custData.id
      }

      const billingType =
        paymentMethod === 'pix'
          ? 'PIX'
          : paymentMethod === 'credit_card'
            ? 'CREDIT_CARD'
            : 'UNDEFINED'

      const dueDate = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().split('T')[0]

      const payRes = await fetch(`${asaasBase}/payments`, {
        method: 'POST',
        headers: asaasHeaders,
        body: JSON.stringify({
          customer: asaasCustomerId,
          billingType,
          value: totalAmount,
          dueDate,
          description,
          externalReference: saleId
        })
      })

      const payData = await payRes.json().catch(() => ({}))
      if (!payRes.ok || !payData?.id) {
        return NextResponse.json(
          { error: payData?.errors?.[0]?.description || 'Erro ao gerar cobrança no Asaas.' },
          { status: 400 }
        )
      }

      let pixQrCode: string | null = null
      let pixCopyPaste: string | null = null

      if (billingType === 'PIX') {
        const qrRes = await fetch(`${asaasBase}/payments/${payData.id}/pixQrCode`, {
          headers: asaasHeaders,
          cache: 'no-store'
        })
        const qrData = await qrRes.json().catch(() => ({}))
        if (qrRes.ok) {
          pixQrCode = qrData?.encodedImage || null
          pixCopyPaste = qrData?.payload || null
        }
      }

      await supabaseAdmin
        .from('sales')
        .update({
          payment_provider: 'asaas',
          external_payment_id: String(payData.id),
          payment_checkout_url: payData.invoiceUrl || null
        })
        .eq('id', saleId)

      return NextResponse.json({
        ok: true,
        provider: 'asaas',
        payment_id: payData.id,
        invoice_url: payData.invoiceUrl || null,
        pix_qr_code: pixQrCode,
        pix_copy_paste: pixCopyPaste
      })
    }

    // =========================================================================
    // GATEWAY 2: MERCADO PAGO
    // =========================================================================
    if (provider === 'mercadopago') {
      const mpHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      }
      const webhookUrl = origin
        ? `${origin}/api/storefront/webhook?store_id=${encodeURIComponent(storeId)}&provider=mercadopago`
        : undefined

      if (paymentMethod === 'pix') {
        const nameParts = customerName.trim().split(/\s+/)
        const firstName = nameParts[0] || 'Cliente'
        const lastName = nameParts.slice(1).join(' ') || 'Mimus'

        const mpPayBody: Record<string, any> = {
          transaction_amount: totalAmount,
          description,
          payment_method_id: 'pix',
          external_reference: saleId,
          payer: {
            email: customerEmail,
            first_name: firstName,
            last_name: lastName,
            ...(cleanDoc.length === 11 || cleanDoc.length === 14
              ? {
                  identification: {
                    type: cleanDoc.length === 14 ? 'CNPJ' : 'CPF',
                    number: cleanDoc
                  }
                }
              : {})
          }
        }
        if (webhookUrl && !webhookUrl.includes('localhost')) {
          mpPayBody.notification_url = webhookUrl
        }

        const mpRes = await fetch('https://api.mercadopago.com/v1/payments', {
          method: 'POST',
          headers: {
            ...mpHeaders,
            'X-Idempotency-Key': `mimus-${saleId}`
          },
          body: JSON.stringify(mpPayBody)
        })

        const mpData = await mpRes.json().catch(() => ({}))
        if (!mpRes.ok || !mpData?.id) {
          return NextResponse.json(
            {
              error:
                mpData?.message ||
                mpData?.cause?.[0]?.description ||
                'Erro ao gerar PIX no Mercado Pago.'
            },
            { status: 400 }
          )
        }

        const txData = mpData?.point_of_interaction?.transaction_data || {}

        await supabaseAdmin
          .from('sales')
          .update({
            payment_provider: 'mercadopago',
            external_payment_id: String(mpData.id),
            payment_checkout_url: txData.ticket_url || null
          })
          .eq('id', saleId)

        return NextResponse.json({
          ok: true,
          provider: 'mercadopago',
          payment_id: String(mpData.id),
          invoice_url: txData.ticket_url || null,
          pix_qr_code: txData.qr_code_base64 || null,
          pix_copy_paste: txData.qr_code || null
        })
      }

      // Cartão / Checkout Pro do Mercado Pago
      const prefBody: Record<string, any> = {
        items: [
          {
            id: saleId,
            title: description,
            quantity: 1,
            currency_id: 'BRL',
            unit_price: totalAmount
          }
        ],
        payer: {
          name: customerName,
          email: customerEmail
        },
        external_reference: saleId
      }
      if (webhookUrl && !webhookUrl.includes('localhost')) {
        prefBody.notification_url = webhookUrl
      }

      const prefRes = await fetch('https://api.mercadopago.com/checkout/preferences', {
        method: 'POST',
        headers: mpHeaders,
        body: JSON.stringify(prefBody)
      })
      const prefData = await prefRes.json().catch(() => ({}))
      if (!prefRes.ok || !prefData?.id) {
        return NextResponse.json(
          { error: prefData?.message || 'Erro ao criar link de checkout no Mercado Pago.' },
          { status: 400 }
        )
      }

      const checkoutUrl = isSandbox ? prefData.sandbox_init_point || prefData.init_point : prefData.init_point

      await supabaseAdmin
        .from('sales')
        .update({
          payment_provider: 'mercadopago',
          external_payment_id: String(prefData.id),
          payment_checkout_url: checkoutUrl || null
        })
        .eq('id', saleId)

      return NextResponse.json({
        ok: true,
        provider: 'mercadopago',
        payment_id: String(prefData.id),
        invoice_url: checkoutUrl || null,
        pix_qr_code: null,
        pix_copy_paste: null
      })
    }

    return NextResponse.json({ error: 'Gateway de pagamento não suportado.' }, { status: 400 })
  } catch (err: any) {
    console.error('[Storefront Checkout API] Erro:', err)
    return NextResponse.json(
      { error: err.message || 'Erro interno ao gerar pagamento.' },
      { status: 500 }
    )
  }
}

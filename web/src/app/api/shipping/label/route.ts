import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { generateShippingLabelForSale, syncMelhorEnvioTracking } from '@/lib/melhor-envio'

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
    const serverSupabase = await createServerClient()
    const { data: { user } } = await serverSupabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 })
    }

    const { data: profile } = await serverSupabase
      .from('profiles')
      .select('store_id, role')
      .eq('id', user.id)
      .single()

    if (!profile?.store_id && profile?.role !== 'super_admin') {
      return NextResponse.json({ error: 'Loja não encontrada.' }, { status: 403 })
    }

    const body = await req.json()
    const saleId = String(body.sale_id || '').trim()
    const action = String(body.action || 'generate')
    const storeId = profile.role === 'super_admin' && body.store_id ? String(body.store_id) : profile.store_id

    if (!saleId || !storeId) {
      return NextResponse.json({ error: 'ID do pedido ausente.' }, { status: 400 })
    }

    const supabaseAdmin = getSupabaseAdmin()

    if (action === 'sync_tracking') {
      const { data: sale } = await supabaseAdmin
        .from('sales')
        .select('melhor_envio_order_id')
        .eq('id', saleId)
        .eq('store_id', storeId)
        .maybeSingle()

      if (!sale?.melhor_envio_order_id) {
        return NextResponse.json({ error: 'Etiqueta ainda não foi enviada ao Melhor Envio.' }, { status: 400 })
      }

      const result = await syncMelhorEnvioTracking(
        supabaseAdmin,
        storeId,
        saleId,
        sale.melhor_envio_order_id
      )
      return NextResponse.json(result, { status: result.ok ? 200 : 400 })
    }

    const result = await generateShippingLabelForSale(supabaseAdmin, {
      saleId,
      storeId,
      autoCheckout: body.auto_checkout !== false
    })

    return NextResponse.json(result, { status: result.ok ? 200 : 400 })
  } catch (err: any) {
    console.error('[Shipping Label API] Erro:', err)
    return NextResponse.json(
      { ok: false, error: err.message || 'Erro ao processar etiqueta.' },
      { status: 500 }
    )
  }
}

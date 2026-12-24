import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) throw new Error('Supabase não configurado.')
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false }
  })
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const saleId = searchParams.get('sale_id')
    if (!saleId) {
      return NextResponse.json({ error: 'sale_id obrigatório.' }, { status: 400 })
    }

    const supabaseAdmin = getSupabaseAdmin()
    const { data, error } = await supabaseAdmin
      .from('sales')
      .select('id, status, fulfillment_status, shipping_tracking_code')
      .eq('id', saleId)
      .maybeSingle()

    if (error || !data) {
      return NextResponse.json({ error: 'Pedido não encontrado.' }, { status: 404 })
    }

    return NextResponse.json(data)
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Erro ao consultar status.' }, { status: 500 })
  }
}

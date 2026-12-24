'use client'

import React, { useState, useEffect, useMemo } from 'react'
import { createClient } from '@/lib/supabase/client'
import {
  ClipboardList,
  Search,
  RefreshCw,
  Truck,
  Printer,
  Package,
  CheckCircle2,
  Clock,
  XCircle,
  ArrowLeft,
  MapPin,
  Phone,
  Store,
  Loader2,
  AlertCircle,
  ExternalLink,
  Send,
  Copy,
  Check
} from 'lucide-react'

interface OrderItem {
  id: string
  quantity: number
  unit_price: number
  products: {
    id: string
    name: string
    brand: string | null
    image_url: string | null
  } | null
}

interface OrderRecord {
  id: string
  created_at: string
  total_value: number
  discount: number
  payment_method: string
  status: string // 'pendente' | 'pago' | 'cancelado'
  fulfillment_status?: string | null // 'pending' | 'to_ship' | 'shipped' | 'completed' | 'cancelled'
  delivery_type?: string | null
  delivery_address?: string | null
  shipping_cost?: number | null
  shipping_service?: string | null
  shipping_service_id?: number | null
  shipping_delivery_time?: number | null
  shipping_postal_code?: string | null
  customer_document?: string | null
  customer_email?: string | null
  melhor_envio_order_id?: string | null
  shipping_label_url?: string | null
  shipping_tracking_code?: string | null
  shipping_label_status?: string | null
  shipping_label_error?: string | null
  payment_provider?: string | null
  external_payment_id?: string | null
  customers: {
    name: string
    phone: string | null
  } | null
  sale_items: OrderItem[]
}

type OrderTab = 'all' | 'to_ship' | 'shipped' | 'completed' | 'pending' | 'cancelled'

function resolveFulfillmentStatus(order: OrderRecord): Exclude<OrderTab, 'all'> {
  if (order.status === 'cancelado' || order.fulfillment_status === 'cancelled') return 'cancelled'
  if (order.fulfillment_status === 'completed') return 'completed'
  if (order.fulfillment_status === 'shipped') return 'shipped'
  if (order.status === 'pago' || order.fulfillment_status === 'to_ship') return 'to_ship'
  return 'pending'
}

const STATUS_BADGE: Record<Exclude<OrderTab, 'all'>, { label: string; className: string }> = {
  pending: {
    label: 'Aguardando pagamento',
    className: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/30 dark:text-amber-300 dark:border-amber-900/40'
  },
  to_ship: {
    label: 'Para enviar',
    className: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/30 dark:text-sky-300 dark:border-sky-900/40'
  },
  shipped: {
    label: 'Enviado',
    className: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/30 dark:text-indigo-300 dark:border-indigo-900/40'
  },
  completed: {
    label: 'Concluído',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-300 dark:border-emerald-900/40'
  },
  cancelled: {
    label: 'Cancelado',
    className: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/30 dark:text-rose-300 dark:border-rose-900/40'
  }
}

function formatPaymentMethod(method: string) {
  switch (method) {
    case 'pix': return 'Pix'
    case 'credit_card': return 'Cartão de Crédito'
    case 'debit_card': return 'Cartão de Débito'
    case 'money': return 'Dinheiro'
    default: return method || 'Não informado'
  }
}

export default function OrdersManagementPage() {
  const supabase = createClient()
  const [orders, setOrders] = useState<OrderRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<OrderTab>('all')
  const [search, setSearch] = useState('')
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null)
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [copiedId, setCopiedId] = useState(false)

  useEffect(() => {
    loadOrders()
  }, [])

  async function loadOrders(keepSelectedId?: string) {
    try {
      setLoading(true)
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const { data: profile } = await supabase
        .from('profiles')
        .select('store_id')
        .eq('id', user.id)
        .single()

      if (!profile?.store_id) return

      let { data, error } = await supabase
        .from('sales')
        .select(`
          id,
          created_at,
          total_value,
          discount,
          payment_method,
          status,
          fulfillment_status,
          delivery_type,
          delivery_address,
          shipping_cost,
          shipping_service,
          shipping_service_id,
          shipping_delivery_time,
          shipping_postal_code,
          customer_document,
          customer_email,
          melhor_envio_order_id,
          shipping_label_url,
          shipping_tracking_code,
          shipping_label_status,
          shipping_label_error,
          payment_provider,
          external_payment_id,
          customers(name, phone),
          sale_items(
            id,
            quantity,
            unit_price,
            products(id, name, brand, image_url)
          )
        `)
        .eq('store_id', profile.store_id)
        .order('created_at', { ascending: false })
        .limit(200)

      // Fallback caso migração nova ainda não tenha sido executada
      if (error && error.code === '42703') {
        const legacy = await supabase
          .from('sales')
          .select(`
            id,
            created_at,
            total_value,
            discount,
            payment_method,
            status,
            delivery_type,
            delivery_address,
            customers(name, phone),
            sale_items(
              id,
              quantity,
              unit_price,
              products(id, name, brand, image_url)
            )
          `)
          .eq('store_id', profile.store_id)
          .order('created_at', { ascending: false })
          .limit(200)
        data = legacy.data as any
        error = legacy.error
      }

      if (error) throw error

      const normalized = (data || []) as unknown as OrderRecord[]
      setOrders(normalized)

      if (keepSelectedId) {
        const updated = normalized.find((o) => o.id === keepSelectedId) || null
        setSelectedOrder(updated)
      }
    } catch (err: any) {
      console.error('Erro ao carregar pedidos:', err)
      setFeedback({ type: 'error', text: err.message || 'Erro ao carregar pedidos.' })
    } finally {
      setLoading(false)
    }
  }

  async function handleConfirmPayment(order: OrderRecord) {
    setActionLoadingId(order.id)
    setFeedback(null)
    try {
      let { error } = await supabase
        .from('sales')
        .update({ status: 'pago', fulfillment_status: 'to_ship' })
        .eq('id', order.id)

      if (error && error.code === '42703') {
        const fallback = await supabase
          .from('sales')
          .update({ status: 'pago' })
          .eq('id', order.id)
        error = fallback.error
      }

      if (error) throw error
      setFeedback({ type: 'success', text: `Pagamento do pedido #${order.id.slice(0, 8).toUpperCase()} confirmado!` })
      await loadOrders(selectedOrder?.id === order.id ? order.id : undefined)
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Erro ao confirmar pagamento.' })
    } finally {
      setActionLoadingId(null)
    }
  }

  async function handleUpdateFulfillment(order: OrderRecord, nextStatus: 'shipped' | 'completed' | 'cancelled') {
    setActionLoadingId(order.id)
    setFeedback(null)
    try {
      const updates: Record<string, any> = { fulfillment_status: nextStatus }
      if (nextStatus === 'cancelled') updates.status = 'cancelado'

      let { error } = await supabase
        .from('sales')
        .update(updates)
        .eq('id', order.id)

      if (error && error.code === '42703' && nextStatus === 'cancelled') {
        const fallback = await supabase
          .from('sales')
          .update({ status: 'cancelado' })
          .eq('id', order.id)
        error = fallback.error
      }

      if (error) throw error
      setFeedback({
        type: 'success',
        text:
          nextStatus === 'shipped'
            ? 'Pedido marcado como Enviado!'
            : nextStatus === 'completed'
              ? 'Pedido marcado como Concluído!'
              : 'Pedido cancelado e estoque estornado.'
      })
      await loadOrders(selectedOrder?.id === order.id ? order.id : undefined)
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Erro ao atualizar status do pedido.' })
    } finally {
      setActionLoadingId(null)
    }
  }

  async function handleGenerateLabel(order: OrderRecord) {
    setActionLoadingId(order.id)
    setFeedback(null)
    try {
      const res = await fetch('/api/shipping/label', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sale_id: order.id, action: 'generate' })
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.ok) {
        setFeedback({
          type: 'error',
          text: data.error || 'Não foi possível gerar a etiqueta na Melhor Envio.'
        })
        await loadOrders(selectedOrder?.id === order.id ? order.id : undefined)
        return
      }

      setFeedback({
        type: 'success',
        text: 'Etiqueta gerada na Melhor Envio com sucesso! Clique em "Imprimir Etiqueta" para abrir o PDF.'
      })
      await loadOrders(selectedOrder?.id === order.id ? order.id : undefined)
      if (data.label_url) {
        window.open(data.label_url, '_blank')
      }
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Erro ao comunicar com a Melhor Envio.' })
    } finally {
      setActionLoadingId(null)
    }
  }

  async function handleSyncTracking(order: OrderRecord) {
    setActionLoadingId(order.id)
    setFeedback(null)
    try {
      const res = await fetch('/api/shipping/label', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sale_id: order.id, action: 'sync_tracking' })
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.ok) {
        setFeedback({ type: 'error', text: data.error || 'Erro ao atualizar rastreio.' })
        return
      }
      setFeedback({
        type: 'success',
        text: data.tracking_code
          ? `Rastreio atualizado: ${data.tracking_code}`
          : 'Consulta realizada! O código de rastreio será exibido assim que a transportadora liberar.'
      })
      await loadOrders(selectedOrder?.id === order.id ? order.id : undefined)
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Erro ao consultar rastreio.' })
    } finally {
      setActionLoadingId(null)
    }
  }

  const counts = useMemo(() => {
    const c = { all: orders.length, pending: 0, to_ship: 0, shipped: 0, completed: 0, cancelled: 0 }
    for (const o of orders) {
      const st = resolveFulfillmentStatus(o)
      c[st] += 1
    }
    return c
  }, [orders])

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase()
    return orders.filter((o) => {
      const st = resolveFulfillmentStatus(o)
      if (activeTab !== 'all' && st !== activeTab) return false
      if (!q) return true
      const idMatch = o.id.toLowerCase().includes(q)
      const custMatch = (o.customers?.name || '').toLowerCase().includes(q) || (o.customers?.phone || '').toLowerCase().includes(q)
      const prodMatch = (o.sale_items || []).some((i) => (i.products?.name || '').toLowerCase().includes(q))
      const trackMatch = (o.shipping_tracking_code || '').toLowerCase().includes(q)
      return idMatch || custMatch || prodMatch || trackMatch
    })
  }, [orders, activeTab, search])

  // =========================================================================
  // VIEW 2: DETALHES COMPLETOS DO PEDIDO (Estilo TikTok Shop Seller Center)
  // =========================================================================
  if (selectedOrder) {
    const st = resolveFulfillmentStatus(selectedOrder)
    const badge = STATUS_BADGE[st]
    const itemsSubtotal = (selectedOrder.sale_items || []).reduce(
      (acc, it) => acc + Number(it.unit_price || 0) * Number(it.quantity || 1),
      0
    )
    const shippingCost = Number(selectedOrder.shipping_cost || 0)
    const discount = Number(selectedOrder.discount || 0)
    const cleanPhone = (selectedOrder.customers?.phone || '').replace(/\D/g, '')
    const isBusy = actionLoadingId === selectedOrder.id

    return (
      <div className="space-y-6 animate-in fade-in duration-200 max-w-6xl mx-auto">
        {/* Top bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSelectedOrder(null)}
              className="p-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-black text-slate-900 dark:text-white font-mono">
                  #{selectedOrder.id.slice(0, 8).toUpperCase()}
                </h1>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(selectedOrder.id)
                    setCopiedId(true)
                    setTimeout(() => setCopiedId(false), 1800)
                  }}
                  className="text-slate-400 hover:text-slate-600"
                  title="Copiar ID completo"
                >
                  {copiedId ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
                <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${badge.className}`}>
                  {badge.label}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Criado em {new Date(selectedOrder.created_at).toLocaleString('pt-BR')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {st === 'pending' && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleConfirmPayment(selectedOrder)}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm disabled:opacity-50"
              >
                {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                Confirmar Pagamento
              </button>
            )}

            {selectedOrder.delivery_type === 'delivery' && st !== 'cancelled' && (
              selectedOrder.shipping_label_url ? (
                <a
                  href={selectedOrder.shipping_label_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
                >
                  <Printer className="w-3.5 h-3.5" /> Imprimir Etiqueta (PDF)
                </a>
              ) : (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleGenerateLabel(selectedOrder)}
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm disabled:opacity-50"
                >
                  {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Truck className="w-3.5 h-3.5" />}
                  Gerar Etiqueta Melhor Envio
                </button>
              )
            )}

            {st === 'to_ship' && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleUpdateFulfillment(selectedOrder, 'shipped')}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" /> Marcar como Enviado
              </button>
            )}

            {st === 'shipped' && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleUpdateFulfillment(selectedOrder, 'completed')}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5" /> Concluir Entrega
              </button>
            )}

            {st !== 'cancelled' && st !== 'completed' && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  if (confirm('Deseja cancelar este pedido e devolver os itens ao estoque?')) {
                    handleUpdateFulfillment(selectedOrder, 'cancelled')
                  }
                }}
                className="px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900/40 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-bold"
              >
                Cancelar
              </button>
            )}
          </div>
        </div>

        {feedback && (
          <div className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-300 dark:border-emerald-900/40'
              : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/30 dark:text-rose-300 dark:border-rose-900/40'
          }`}>
            {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4 flex-shrink-0" /> : <AlertCircle className="w-4 h-4 flex-shrink-0" />}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Two-column layout (TikTok Shop Order Details) */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* Left 2 cols */}
          <div className="lg:col-span-2 space-y-6">
            {/* Logistics Summary Card */}
            <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-slate-100 dark:border-zinc-800 p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-extrabold text-slate-800 dark:text-white">{badge.label}</h2>
                {selectedOrder.melhor_envio_order_id && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleSyncTracking(selectedOrder)}
                    className="text-xs font-bold text-teal-600 hover:text-teal-500 flex items-center gap-1"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isBusy ? 'animate-spin' : ''}`} /> Atualizar rastreio
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs pt-2 border-t border-slate-100 dark:border-zinc-800">
                <div>
                  <span className="block text-[10px] text-slate-400 uppercase font-bold">Modalidade</span>
                  <p className="font-bold text-slate-800 dark:text-zinc-200 mt-1">
                    {selectedOrder.delivery_type === 'delivery' ? 'Envio em domicílio' : 'Retirada na loja'}
                  </p>
                </div>
                <div>
                  <span className="block text-[10px] text-slate-400 uppercase font-bold">Transportadora / Frete</span>
                  <p className="font-bold text-slate-800 dark:text-zinc-200 mt-1">
                    {selectedOrder.shipping_service || (selectedOrder.delivery_type === 'delivery' ? 'A combinar' : 'Retirada')}
                  </p>
                </div>
                <div>
                  <span className="block text-[10px] text-slate-400 uppercase font-bold">Prazo Estimado</span>
                  <p className="font-bold text-slate-800 dark:text-zinc-200 mt-1">
                    {selectedOrder.shipping_delivery_time ? `Até ${selectedOrder.shipping_delivery_time} dias úteis` : '—'}
                  </p>
                </div>
                <div>
                  <span className="block text-[10px] text-slate-400 uppercase font-bold">Status da Etiqueta</span>
                  <p className="font-bold text-slate-800 dark:text-zinc-200 mt-1">
                    {selectedOrder.shipping_label_status === 'generated'
                      ? 'Gerada (Pronta p/ imprimir)'
                      : selectedOrder.shipping_label_status === 'in_cart'
                        ? 'No carrinho Melhor Envio'
                        : selectedOrder.shipping_label_status === 'error'
                          ? 'Erro na emissão'
                          : 'Não gerada'}
                  </p>
                </div>
                <div className="col-span-2">
                  <span className="block text-[10px] text-slate-400 uppercase font-bold">Código de Rastreio</span>
                  <p className="font-mono font-bold text-slate-800 dark:text-zinc-200 mt-1">
                    {selectedOrder.shipping_tracking_code || 'Aguardando geração / postagem'}
                  </p>
                </div>
              </div>

              {selectedOrder.shipping_label_error && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 text-xs text-amber-800 dark:text-amber-200">
                  <strong>Aviso Melhor Envio:</strong> {selectedOrder.shipping_label_error}
                </div>
              )}
            </div>

            {/* Package & Items Card */}
            <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-slate-100 dark:border-zinc-800 p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-slate-800 dark:text-white flex items-center gap-2">
                  <Package className="w-4 h-4 text-rose-500" />
                  1 pacote, {(selectedOrder.sale_items || []).reduce((acc, i) => acc + i.quantity, 0)} item(ns) incluso(s)
                </h2>
              </div>

              {selectedOrder.delivery_type === 'delivery' && (
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-zinc-950/60 border border-slate-100 dark:border-zinc-800 text-xs text-slate-600 dark:text-zinc-400 space-y-1">
                  <p className="font-bold text-slate-700 dark:text-zinc-200">Instruções de envio</p>
                  <p>
                    Embale os produtos com segurança, cole a etiqueta do Melhor Envio impressa e leve até a agência ou ponto de coleta da transportadora selecionada ({selectedOrder.shipping_service || 'Melhor Envio'}).
                  </p>
                </div>
              )}

              <div className="divide-y divide-slate-100 dark:divide-zinc-800">
                {(selectedOrder.sale_items || []).map((item) => (
                  <div key={item.id} className="py-3.5 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-zinc-800 overflow-hidden flex items-center justify-center flex-shrink-0 border border-slate-200/60 dark:border-zinc-700">
                        {item.products?.image_url ? (
                          <img src={item.products.image_url} alt={item.products.name} className="w-full h-full object-cover" />
                        ) : (
                          <Package className="w-5 h-5 text-slate-400" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-800 dark:text-zinc-100 truncate">
                          {item.products?.name || 'Produto'}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {item.products?.brand || 'Padrão'}
                        </p>
                      </div>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p className="text-xs font-extrabold text-slate-800 dark:text-white">
                        R$ {Number(item.unit_price).toFixed(2)} × {item.quantity}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        R$ {(Number(item.unit_price) * item.quantity).toFixed(2)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right 1 col */}
          <div className="space-y-6">
            {/* Financial Card: O que o seu comprador pagou */}
            <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-slate-100 dark:border-zinc-800 p-6 shadow-sm space-y-4">
              <h2 className="text-sm font-extrabold text-slate-800 dark:text-white">
                O que o seu comprador pagou
              </h2>

              <div className="space-y-2.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400">Forma de pagamento</span>
                  <span className="font-bold text-slate-800 dark:text-zinc-200">
                    {formatPaymentMethod(selectedOrder.payment_method)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Canal / Gateway</span>
                  <span className="font-bold uppercase text-[10px] px-2 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300">
                    {selectedOrder.payment_provider || 'whatsapp'}
                  </span>
                </div>
                <div className="border-t border-slate-100 dark:border-zinc-800 pt-2.5 space-y-2">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Subtotal de itens</span>
                    <span className="font-semibold text-slate-700 dark:text-zinc-300">R$ {itemsSubtotal.toFixed(2)}</span>
                  </div>
                  {discount > 0 && (
                    <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                      <span>Desconto</span>
                      <span className="font-semibold">- R$ {discount.toFixed(2)}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-slate-400">Taxa de envio (Frete)</span>
                    <span className="font-semibold text-slate-700 dark:text-zinc-300">
                      {shippingCost > 0 ? `R$ ${shippingCost.toFixed(2)}` : 'R$ 0,00'}
                    </span>
                  </div>
                </div>
                <div className="border-t border-slate-100 dark:border-zinc-800 pt-3 flex justify-between items-center">
                  <span className="font-extrabold text-slate-800 dark:text-white text-sm">Total</span>
                  <span className="font-black text-emerald-600 dark:text-emerald-400 text-base">
                    R$ {Number(selectedOrder.total_value || 0).toFixed(2)}
                  </span>
                </div>
              </div>
            </div>

            {/* Customer Details Card */}
            <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-slate-100 dark:border-zinc-800 p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-slate-800 dark:text-white">
                  Detalhes do cliente
                </h2>
                {cleanPhone && (
                  <a
                    href={`https://wa.me/${cleanPhone.startsWith('55') ? cleanPhone : `55${cleanPhone}`}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-2 rounded-full bg-emerald-50 text-emerald-600 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-400 transition-colors"
                    title="Abrir WhatsApp da cliente"
                  >
                    <Phone className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <span className="block text-[10px] text-slate-400 uppercase font-bold">Nome completo</span>
                  <p className="font-bold text-slate-800 dark:text-zinc-200 mt-0.5">
                    {selectedOrder.customers?.name || 'Cliente'}
                  </p>
                </div>
                {selectedOrder.customers?.phone && (
                  <div>
                    <span className="block text-[10px] text-slate-400 uppercase font-bold">WhatsApp</span>
                    <p className="font-semibold text-slate-700 dark:text-zinc-300 mt-0.5">
                      {selectedOrder.customers.phone}
                    </p>
                  </div>
                )}
                {selectedOrder.customer_document && (
                  <div>
                    <span className="block text-[10px] text-slate-400 uppercase font-bold">CPF / CNPJ</span>
                    <p className="font-mono font-semibold text-slate-700 dark:text-zinc-300 mt-0.5">
                      {selectedOrder.customer_document}
                    </p>
                  </div>
                )}
                {selectedOrder.customer_email && (
                  <div>
                    <span className="block text-[10px] text-slate-400 uppercase font-bold">E-mail</span>
                    <p className="font-semibold text-slate-700 dark:text-zinc-300 mt-0.5 break-all">
                      {selectedOrder.customer_email}
                    </p>
                  </div>
                )}
                {selectedOrder.delivery_type === 'delivery' && (
                  <div className="pt-2 border-t border-slate-100 dark:border-zinc-800">
                    <span className="block text-[10px] text-slate-400 uppercase font-bold flex items-center gap-1">
                      <MapPin className="w-3 h-3" /> Endereço de envio
                    </span>
                    <p className="font-medium text-slate-700 dark:text-zinc-300 mt-1 leading-relaxed">
                      {selectedOrder.delivery_address || 'Não informado'}
                    </p>
                    {selectedOrder.shipping_postal_code && (
                      <p className="text-[11px] font-mono text-slate-400 mt-1">
                        CEP: {selectedOrder.shipping_postal_code}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // =========================================================================
  // VIEW 1: LISTA DE GESTÃO DE PEDIDOS (Estilo TikTok Shop Seller Center)
  // =========================================================================
  return (
    <div className="space-y-6 animate-in fade-in duration-200 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <ClipboardList className="w-6 h-6 text-rose-500" /> Gerenciar pedidos
          </h1>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
            Acompanhe pagamentos, gere etiquetas do Melhor Envio e gerencie a logística dos pedidos das suas clientes.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 md:w-72">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Pesquise ID, cliente ou produto..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
          </div>
          <button
            type="button"
            onClick={() => loadOrders()}
            className="p-2.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors"
            title="Atualizar pedidos"
          >
            <RefreshCw className={`w-4 h-4 text-slate-600 dark:text-zinc-300 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {feedback && (
        <div className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
          feedback.type === 'success'
            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-300 dark:border-emerald-900/40'
            : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/30 dark:text-rose-300 dark:border-rose-900/40'
        }`}>
          {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4 flex-shrink-0" /> : <AlertCircle className="w-4 h-4 flex-shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { key: 'to_ship' as OrderTab, label: 'Para enviar', value: counts.to_ship, icon: Truck, color: 'text-sky-600' },
          { key: 'pending' as OrderTab, label: 'Aguardando pgto', value: counts.pending, icon: Clock, color: 'text-amber-600' },
          { key: 'shipped' as OrderTab, label: 'Enviados', value: counts.shipped, icon: Send, color: 'text-indigo-600' },
          { key: 'completed' as OrderTab, label: 'Concluídos', value: counts.completed, icon: CheckCircle2, color: 'text-emerald-600' },
          { key: 'cancelled' as OrderTab, label: 'Cancelados', value: counts.cancelled, icon: XCircle, color: 'text-rose-600' }
        ].map((kpi) => {
          const Icon = kpi.icon
          return (
            <button
              key={kpi.key}
              type="button"
              onClick={() => setActiveTab(kpi.key)}
              className={`bg-white dark:bg-zinc-900 p-4 rounded-2xl border text-left transition-all hover:shadow-sm ${
                activeTab === kpi.key
                  ? 'border-rose-400 dark:border-rose-600 ring-1 ring-rose-400/30'
                  : 'border-slate-100 dark:border-zinc-800'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">{kpi.label}</span>
                <Icon className={`w-4 h-4 ${kpi.color}`} />
              </div>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-2">{kpi.value}</p>
            </button>
          )
        })}
      </div>

      {/* Tabs + Order Cards Container */}
      <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-slate-100 dark:border-zinc-800 shadow-sm overflow-hidden">
        {/* Tabs bar */}
        <div className="flex items-center gap-1 overflow-x-auto px-4 pt-3 border-b border-slate-100 dark:border-zinc-800">
          {([
            { id: 'all', label: 'Todos', count: counts.all },
            { id: 'to_ship', label: 'Para enviar', count: counts.to_ship },
            { id: 'shipped', label: 'Enviado', count: counts.shipped },
            { id: 'completed', label: 'Concluído', count: counts.completed },
            { id: 'pending', label: 'Pendente', count: counts.pending },
            { id: 'cancelled', label: 'Cancelado', count: counts.cancelled }
          ] as { id: OrderTab; label: string; count: number }[]).map((tab) => {
            const active = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2.5 text-xs font-bold border-b-2 transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                  active
                    ? 'border-teal-600 text-teal-700 dark:text-teal-400'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200'
                }`}
              >
                <span>{tab.label}</span>
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                  active
                    ? 'bg-teal-50 text-teal-700 dark:bg-teal-950/40 dark:text-teal-300'
                    : 'bg-slate-100 text-slate-500 dark:bg-zinc-800 dark:text-zinc-400'
                }`}>
                  {tab.count}
                </span>
              </button>
            )
          })}
        </div>

        {/* Orders List */}
        <div className="p-4 space-y-3">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin text-rose-500" />
              <span className="text-xs font-medium">Carregando pedidos...</span>
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="py-16 text-center space-y-2 text-slate-400">
              <ClipboardList className="w-10 h-10 mx-auto opacity-30" />
              <p className="text-xs font-semibold">Nenhum pedido encontrado nesta aba.</p>
            </div>
          ) : (
            filteredOrders.map((order) => {
              const st = resolveFulfillmentStatus(order)
              const badge = STATUS_BADGE[st]
              const firstItem = order.sale_items?.[0]
              const extraItemsCount = Math.max(0, (order.sale_items?.length || 0) - 1)
              const isBusy = actionLoadingId === order.id

              return (
                <div
                  key={order.id}
                  className="rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-950/30 overflow-hidden hover:border-slate-300 dark:hover:border-zinc-700 transition-colors"
                >
                  {/* Order Card Header */}
                  <div className="px-4 py-2.5 bg-slate-50/80 dark:bg-zinc-900/80 border-b border-slate-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="text-slate-400 font-medium">ID do pedido:</span>
                      <span className="font-mono font-extrabold text-slate-800 dark:text-white">
                        #{order.id.slice(0, 8).toUpperCase()}
                      </span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${badge.className}`}>
                        {badge.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-zinc-400">
                      <span className="font-bold text-slate-700 dark:text-zinc-200">
                        {order.customers?.name || 'Cliente'}
                      </span>
                      <span>•</span>
                      <span>{new Date(order.created_at).toLocaleString('pt-BR')}</span>
                    </div>
                  </div>

                  {/* Order Card Body */}
                  <div className="p-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-center text-xs">
                    {/* Product Info */}
                    <div className="md:col-span-4 flex items-center gap-3 min-w-0">
                      <div className="w-12 h-12 rounded-lg bg-slate-100 dark:bg-zinc-800 overflow-hidden flex items-center justify-center flex-shrink-0 border border-slate-200/50 dark:border-zinc-700">
                        {firstItem?.products?.image_url ? (
                          <img src={firstItem.products.image_url} alt={firstItem.products.name} className="w-full h-full object-cover" />
                        ) : (
                          <Package className="w-5 h-5 text-slate-400" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-slate-800 dark:text-zinc-100 truncate">
                          {firstItem?.products?.name || 'Pedido da Vitrine'}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          × {firstItem?.quantity || 1}
                          {extraItemsCount > 0 ? ` (+ ${extraItemsCount} outro${extraItemsCount > 1 ? 's' : ''} item)` : ''}
                        </p>
                      </div>
                    </div>

                    {/* Logistics & Label */}
                    <div className="md:col-span-3 space-y-0.5">
                      <p className="font-bold text-slate-700 dark:text-zinc-200 flex items-center gap-1.5">
                        {order.delivery_type === 'delivery' ? (
                          <>
                            <Truck className="w-3.5 h-3.5 text-teal-600" />
                            <span>{order.shipping_service || 'Entrega em domicílio'}</span>
                          </>
                        ) : (
                          <>
                            <Store className="w-3.5 h-3.5 text-blue-500" />
                            <span>Retirar na loja</span>
                          </>
                        )}
                      </p>
                      <p className="text-[11px] text-slate-400 font-mono truncate">
                        {order.shipping_tracking_code
                          ? `Rastreio: ${order.shipping_tracking_code}`
                          : order.shipping_label_status === 'generated'
                            ? 'Etiqueta pronta para impressão'
                            : order.shipping_label_status === 'in_cart'
                              ? 'Etiqueta no carrinho Melhor Envio'
                              : order.delivery_type === 'delivery'
                                ? 'Etiqueta pendente'
                                : 'Sem envio'}
                      </p>
                    </div>

                    {/* Total & Payment */}
                    <div className="md:col-span-2 space-y-0.5">
                      <p className="font-black text-slate-900 dark:text-white text-sm">
                        R$ {Number(order.total_value || 0).toFixed(2)}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {formatPaymentMethod(order.payment_method)}
                        {order.payment_provider && order.payment_provider !== 'whatsapp'
                          ? ` · ${order.payment_provider === 'asaas' ? 'Asaas' : 'MP'}`
                          : ''}
                      </p>
                    </div>

                    {/* Actions */}
                    <div className="md:col-span-3 flex flex-col gap-1.5">
                      {st === 'pending' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleConfirmPayment(order)}
                          className="w-full py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] flex items-center justify-center gap-1.5 disabled:opacity-50"
                        >
                          {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                          Confirmar Pagamento
                        </button>
                      )}

                      {order.delivery_type === 'delivery' && st !== 'cancelled' && st !== 'pending' && (
                        order.shipping_label_url ? (
                          <a
                            href={order.shipping_label_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full py-2 px-3 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-bold text-[11px] flex items-center justify-center gap-1.5"
                          >
                            <Printer className="w-3.5 h-3.5" /> Imprimir documentos
                          </a>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleGenerateLabel(order)}
                            className="w-full py-2 px-3 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-bold text-[11px] flex items-center justify-center gap-1.5 disabled:opacity-50"
                          >
                            {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Truck className="w-3.5 h-3.5" />}
                            Gerar etiqueta
                          </button>
                        )
                      )}

                      <button
                        type="button"
                        onClick={() => setSelectedOrder(order)}
                        className="w-full py-2 px-3 rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-200 font-bold text-[11px] flex items-center justify-center gap-1.5"
                      >
                        <ExternalLink className="w-3 h-3" /> Visualizar logística / detalhes
                      </button>
                    </div>
                  </div>
                </div>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}

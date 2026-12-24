'use client'

import React, { useState, useEffect } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import {
  ShoppingBag,
  ArrowLeft,
  Truck,
  ShieldCheck,
  Check,
  Copy,
  Share2,
  Loader2,
  ChevronRight,
  Sparkles,
  Package,
  Phone
} from 'lucide-react'
import {
  ShippingQuoteOption,
  formatPostalCode,
  sanitizePostalCode
} from '@/lib/shipping'

interface ProductRecord {
  id: string
  store_id: string
  name: string
  brand: string | null
  category: string | null
  sku: string | null
  barcode: string | null
  sale_price: number
  promotional_price: number | null
  quantity_in_stock: number
  image_url: string | null
  images?: string[] | null
  description: string | null
  has_free_shipping?: boolean
  is_launch?: boolean
  variations?: { name: string; options: any[] }[] | null
  weight?: number | null
  width?: number | null
  height?: number | null
  length?: number | null
  anvisa_registration?: string | null
  attributes?: {
    edition?: string
    finish?: string
    warranty?: string
    [key: string]: any
  } | null
}

export default function ProductDetailPage() {
  const params = useParams()
  const router = useRouter()
  const storeId = params.store_id as string
  const productParam = params.product_id as string
  const supabase = createClient()

  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)

  // Store branding
  const [storeName, setStoreName] = useState('')
  const [logoUrl, setLogoUrl] = useState<string | null>(null)
  const [primaryColor, setPrimaryColor] = useState('#b5127b')
  const [accentColor, setAccentColor] = useState('#1bbc9b')
  const [fontFamily, setFontFamily] = useState('Inter')
  const [whatsappNumber, setWhatsappNumber] = useState('')
  const [storeOriginCep, setStoreOriginCep] = useState('')
  const [storeFreeShippingActive, setStoreFreeShippingActive] = useState(false)
  const [storeFreeShippingMinValue, setStoreFreeShippingMinValue] = useState(0)

  // Product & gallery
  const [product, setProduct] = useState<ProductRecord | null>(null)
  const [relatedProducts, setRelatedProducts] = useState<ProductRecord[]>([])
  const [activeImageIndex, setActiveImageIndex] = useState(0)
  const [variationImage, setVariationImage] = useState<string | null>(null)
  const [selectedOptions, setSelectedOptions] = useState<{ [key: string]: string }>({})
  const [qty, setQty] = useState(1)

  // Cart sync
  const [cartCount, setCartCount] = useState(0)
  const [addedFeedback, setAddedFeedback] = useState(false)
  const [copiedLink, setCopiedLink] = useState(false)

  // Inline freight calculator
  const [cep, setCep] = useState('')
  const [shippingLoading, setShippingLoading] = useState(false)
  const [shippingOptions, setShippingOptions] = useState<ShippingQuoteOption[]>([])
  const [shippingError, setShippingError] = useState<string | null>(null)
  const [shippingFreeNotice, setShippingFreeNotice] = useState(false)

  // Load Google Font
  useEffect(() => {
    if (!fontFamily) return
    const linkId = 'pdp-dynamic-font'
    let link = document.getElementById(linkId) as HTMLLinkElement | null
    if (!link) {
      link = document.createElement('link')
      link.id = linkId
      link.rel = 'stylesheet'
      document.head.appendChild(link)
    }
    link.href = `https://fonts.googleapis.com/css2?family=${fontFamily.replace(/\s+/g, '+')}:wght@400;600;700;800;900&display=swap`
  }, [fontFamily])

  // Sync cart count & saved CEP from localStorage
  useEffect(() => {
    if (!storeId || typeof window === 'undefined') return
    try {
      const savedCart = localStorage.getItem(`mimus_cart_${storeId}`)
      if (savedCart) {
        const parsed = JSON.parse(savedCart)
        if (Array.isArray(parsed)) {
          setCartCount(parsed.reduce((acc: number, i: any) => acc + (Number(i.qty) || 1), 0))
        }
      }
      const savedDraft = localStorage.getItem(`mimus_checkout_draft_${storeId}`)
      if (savedDraft) {
        const draft = JSON.parse(savedDraft)
        if (draft?.destCep) setCep(formatPostalCode(draft.destCep))
      }
    } catch {}
  }, [storeId])

  useEffect(() => {
    if (storeId && productParam) {
      loadData()
    }
  }, [storeId, productParam])

  async function loadData() {
    try {
      setLoading(true)
      setNotFound(false)

      // 1. Load store branding
      const { data: store } = await supabase
        .from('stores')
        .select('name, logo_url, primary_color, accent_color, font_family, origin_postal_code, free_shipping_active, free_shipping_min_value')
        .eq('id', storeId)
        .maybeSingle()

      if (store) {
        setStoreName(store.name || '')
        setLogoUrl(store.logo_url || null)
        setPrimaryColor(store.primary_color || '#b5127b')
        setAccentColor(store.accent_color || '#1bbc9b')
        setFontFamily(store.font_family || 'Inter')
        setStoreOriginCep(sanitizePostalCode((store as any).origin_postal_code))
        setStoreFreeShippingActive(!!(store as any).free_shipping_active)
        setStoreFreeShippingMinValue(Number((store as any).free_shipping_min_value || 0))
      }

      // WhatsApp
      const { data: integration } = await supabase
        .from('integrations')
        .select('credentials')
        .eq('store_id', storeId)
        .eq('provider', 'storefront')
        .maybeSingle()

      if (integration?.credentials?.whatsapp) {
        setWhatsappNumber(integration.credentials.whatsapp)
      }

      // 2. Load product by ID or slug
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(productParam)
      let prodQuery = supabase
        .from('products')
        .select('*')
        .eq('store_id', storeId)

      prodQuery = isUuid ? prodQuery.eq('id', productParam) : prodQuery.eq('slug', productParam)
      const { data: prod } = await prodQuery.maybeSingle()

      if (!prod) {
        setNotFound(true)
        return
      }

      setProduct(prod as ProductRecord)
      setActiveImageIndex(0)
      setVariationImage(null)
      setSelectedOptions({})
      setQty(1)

      // 3. Load related products from same store
      const { data: rels } = await supabase
        .from('products')
        .select('id, store_id, name, brand, category, sale_price, promotional_price, quantity_in_stock, image_url, has_free_shipping, is_launch')
        .eq('store_id', storeId)
        .neq('id', prod.id)
        .gt('quantity_in_stock', 0)
        .limit(8)

      if (rels) {
        const filtered = (rels as any[])
          .filter((r) => r.active !== false && r.visible_in_storefront !== false)
          .sort((a, b) => {
            const aSameCat = a.category && a.category === prod.category ? 1 : 0
            const bSameCat = b.category && b.category === prod.category ? 1 : 0
            return bSameCat - aSameCat
          })
          .slice(0, 4)
        setRelatedProducts(filtered)
      }
    } catch (err) {
      console.error('Erro ao carregar página do produto:', err)
      setNotFound(true)
    } finally {
      setLoading(false)
    }
  }

  function addCurrentProductToCart(redirectToCart: boolean) {
    if (!product) return
    if (product.quantity_in_stock <= 0) {
      alert('Desculpe, este produto está esgotado.')
      return
    }

    const parsedVars = product.variations
      ? (typeof product.variations === 'string' ? JSON.parse(product.variations) : product.variations)
      : []

    if (Array.isArray(parsedVars) && parsedVars.length > 0) {
      const missing = parsedVars.filter((v: any) => !selectedOptions[v.name])
      if (missing.length > 0) {
        alert(`Por favor, selecione: ${missing.map((m: any) => m.name).join(', ')}`)
        return
      }
    }

    const effectivePrice =
      product.promotional_price && product.promotional_price > 0
        ? product.promotional_price
        : product.sale_price

    try {
      const key = `mimus_cart_${storeId}`
      const saved = localStorage.getItem(key)
      const currentCart: any[] = saved ? JSON.parse(saved) : []
      const varsStr = JSON.stringify(selectedOptions)

      const existingIdx = currentCart.findIndex(
        (item) => item.id === product.id && JSON.stringify(item.selected_variations || {}) === varsStr
      )

      if (existingIdx >= 0) {
        const nextQty = Math.min(product.quantity_in_stock, (currentCart[existingIdx].qty || 1) + qty)
        currentCart[existingIdx].qty = nextQty
      } else {
        currentCart.push({
          ...product,
          sale_price: effectivePrice,
          selected_variations: selectedOptions,
          qty
        })
      }

      localStorage.setItem(key, JSON.stringify(currentCart))
      setCartCount(currentCart.reduce((acc, i) => acc + (Number(i.qty) || 1), 0))

      if (redirectToCart) {
        router.push(`/store/${storeId}?openCart=1`)
      } else {
        setAddedFeedback(true)
        setTimeout(() => setAddedFeedback(false), 2500)
      }
    } catch (err) {
      console.error('Erro ao salvar item na sacola:', err)
    }
  }

  async function handleCalcFreight() {
    if (!product) return
    const cleanCep = sanitizePostalCode(cep)
    if (cleanCep.length !== 8) {
      setShippingError('Digite um CEP válido com 8 dígitos.')
      return
    }

    setShippingLoading(true)
    setShippingError(null)
    setShippingFreeNotice(false)
    setShippingOptions([])

    try {
      const effectivePrice =
        product.promotional_price && product.promotional_price > 0
          ? product.promotional_price
          : product.sale_price

      const res = await fetch('/api/shipping/calculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          store_id: storeId,
          to_postal_code: cleanCep,
          items: [{ product_id: product.id, quantity: qty, unit_price: effectivePrice }]
        })
      })

      const data = await res.json().catch(() => ({}))
      if (data.free_shipping) {
        setShippingFreeNotice(true)
        return
      }
      if (!res.ok || data.error) {
        setShippingError(data.error || 'Não foi possível calcular o frete para este CEP.')
        return
      }
      setShippingOptions(Array.isArray(data.options) ? data.options : [])
    } catch {
      setShippingError('Erro de conexão ao consultar frete.')
    } finally {
      setShippingLoading(false)
    }
  }

  const storeStyles = {
    '--primary-color': primaryColor,
    '--accent-color': accentColor,
    fontFamily: `${fontFamily}, sans-serif`
  } as React.CSSProperties

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF9FA] dark:bg-zinc-950 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-rose-500" />
      </div>
    )
  }

  if (notFound || !product) {
    return (
      <div className="min-h-screen bg-[#FAF9FA] dark:bg-zinc-950 flex flex-col items-center justify-center p-6 text-center space-y-4">
        <Package className="w-14 h-14 text-slate-300" />
        <h1 className="text-xl font-black text-slate-800 dark:text-white">Produto não encontrado</h1>
        <p className="text-xs text-slate-500">Este anúncio pode ter sido removido ou o link está incorreto.</p>
        <Link
          href={`/store/${storeId}`}
          className="px-5 py-2.5 rounded-full bg-slate-900 text-white text-xs font-bold"
        >
          Voltar para a vitrine
        </Link>
      </div>
    )
  }

  const imagesList =
    product.images && Array.isArray(product.images) && product.images.length > 0
      ? product.images
      : product.image_url
        ? [product.image_url]
        : []

  const activeImg = variationImage || imagesList[activeImageIndex] || null
  const effectivePrice =
    product.promotional_price && product.promotional_price > 0
      ? product.promotional_price
      : product.sale_price
  const discountPct =
    product.promotional_price && product.promotional_price > 0 && product.sale_price > 0
      ? Math.round((1 - product.promotional_price / product.sale_price) * 100)
      : 0

  const parsedVariations = product.variations
    ? (typeof product.variations === 'string' ? JSON.parse(product.variations) : product.variations)
    : []

  const attrs = product.attributes || {}
  const weightGrams = product.weight ? Math.round(Number(product.weight) * 1000) : null

  return (
    <div style={storeStyles} className="min-h-screen bg-[#FAF9FA] dark:bg-zinc-950 text-slate-800 dark:text-zinc-100 pb-20">
      {/* Header */}
      <header className="bg-white dark:bg-zinc-900 sticky top-0 z-40 border-b border-slate-200/80 dark:border-zinc-800 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href={`/store/${storeId}`}
              className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-600 dark:text-zinc-300 transition-colors"
              title="Voltar para a loja"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <Link href={`/store/${storeId}`} className="flex items-center gap-2.5">
              {logoUrl ? (
                <img src={logoUrl} alt={storeName} className="h-9 max-w-[130px] object-contain" />
              ) : (
                <div className="w-9 h-9 rounded-full bg-[var(--primary-color)] text-white font-black text-xs flex items-center justify-center">
                  {storeName.slice(0, 2).toUpperCase()}
                </div>
              )}
              <span className="text-sm font-black uppercase tracking-tight text-slate-900 dark:text-white">
                {storeName}
              </span>
            </Link>
          </div>

          <Link
            href={`/store/${storeId}?openCart=1`}
            className="flex items-center gap-2 px-3.5 py-2 rounded-full bg-slate-100 hover:bg-slate-200/80 dark:bg-zinc-800 dark:hover:bg-zinc-700 transition-all"
          >
            <div className="relative">
              <ShoppingBag className="w-5 h-5 text-slate-800 dark:text-zinc-100" />
              {cartCount > 0 && (
                <span className="absolute -top-2 -right-2 bg-[var(--primary-color)] text-white font-black text-[9px] min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center">
                  {cartCount}
                </span>
              )}
            </div>
            <span className="text-xs font-extrabold hidden sm:inline">Sacola</span>
          </Link>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-10">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-1.5 text-[11px] text-slate-400 flex-wrap">
          <Link href={`/store/${storeId}`} className="hover:text-[var(--primary-color)] font-semibold">
            Início
          </Link>
          {product.category && (
            <>
              <ChevronRight className="w-3 h-3" />
              <span className="font-semibold text-slate-500">{product.category}</span>
            </>
          )}
          <ChevronRight className="w-3 h-3" />
          <span className="text-slate-700 dark:text-zinc-300 font-bold truncate max-w-xs">{product.name}</span>
        </nav>

        {/* Product Hero 2-Column */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Gallery */}
          <div className="lg:col-span-6 space-y-3">
            <div className="aspect-square bg-white dark:bg-zinc-900 rounded-3xl border border-slate-200/70 dark:border-zinc-800 overflow-hidden relative flex items-center justify-center shadow-sm">
              <div className="absolute top-4 left-4 z-10 flex flex-col gap-1.5">
                {discountPct > 0 && (
                  <span className="bg-[var(--primary-color)] text-white text-[10px] font-black px-3 py-1 rounded-full shadow">
                    -{discountPct}% OFF
                  </span>
                )}
                {product.is_launch && (
                  <span className="bg-neutral-900 text-white text-[10px] font-black px-3 py-1 rounded-full shadow uppercase">
                    Novidade
                  </span>
                )}
                {product.has_free_shipping && (
                  <span className="bg-emerald-600 text-white text-[10px] font-black px-3 py-1 rounded-full shadow uppercase">
                    Frete Grátis
                  </span>
                )}
              </div>

              {activeImg ? (
                <img src={activeImg} alt={product.name} className="w-full h-full object-cover" />
              ) : (
                <Package className="w-16 h-16 text-slate-300" />
              )}
            </div>

            {imagesList.length > 1 && (
              <div className="flex gap-2.5 overflow-x-auto pb-1 scrollbar-none">
                {imagesList.map((img, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setActiveImageIndex(idx)
                      setVariationImage(null)
                    }}
                    className={`w-16 h-16 rounded-xl overflow-hidden border-2 flex-shrink-0 transition-all ${
                      activeImageIndex === idx && !variationImage
                        ? 'border-[var(--primary-color)] scale-95 shadow'
                        : 'border-slate-200 dark:border-zinc-800 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img src={img} alt={`Foto ${idx + 1}`} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right: Buy Box */}
          <div className="lg:col-span-6 bg-white dark:bg-zinc-900 rounded-3xl border border-slate-200/70 dark:border-zinc-800 p-6 md:p-8 shadow-sm space-y-6">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-widest text-[var(--primary-color)]">
                  {product.brand || storeName}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(window.location.href)
                    setCopiedLink(true)
                    setTimeout(() => setCopiedLink(false), 2000)
                  }}
                  className="text-[11px] font-bold text-slate-500 hover:text-[var(--primary-color)] flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-zinc-800"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Share2 className="w-3.5 h-3.5" />}
                  {copiedLink ? 'Link copiado!' : 'Compartilhar'}
                </button>
              </div>

              <h1 className="text-2xl md:text-3xl font-black text-slate-900 dark:text-white leading-tight">
                {product.name}
              </h1>

              <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-400 font-mono">
                {product.sku && <span>SKU: {product.sku}</span>}
                {product.barcode && <span>• GTIN: {product.barcode}</span>}
                {product.anvisa_registration && <span>• ANVISA: {product.anvisa_registration}</span>}
              </div>
            </div>

            {/* Pricing */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-zinc-950/60 border border-slate-100 dark:border-zinc-800 flex items-end justify-between gap-4">
              <div>
                {product.promotional_price && product.promotional_price > 0 && (
                  <span className="text-xs text-slate-400 line-through block">
                    De R$ {product.sale_price.toFixed(2)}
                  </span>
                )}
                <span className="text-3xl font-black text-slate-900 dark:text-white">
                  R$ {effectivePrice.toFixed(2)}
                </span>
                <span className="block text-xs text-slate-500 mt-0.5">
                  ou até <strong>3x de R$ {(effectivePrice / 3).toFixed(2)}</strong> sem juros
                </span>
              </div>
              <div className="text-right">
                <span className={`text-xs font-extrabold ${product.quantity_in_stock > 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                  {product.quantity_in_stock <= 0
                    ? 'Esgotado'
                    : product.quantity_in_stock <= 5
                      ? `Últimas ${product.quantity_in_stock} un.`
                      : 'Em estoque'}
                </span>
              </div>
            </div>

            {/* Variations */}
            {Array.isArray(parsedVariations) && parsedVariations.length > 0 && (
              <div className="space-y-4">
                {parsedVariations.map((v: any, vIdx: number) => (
                  <div key={vIdx} className="space-y-2">
                    <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500">
                      Selecione {v.name} *
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {v.options.map((opt: any, optIdx: number) => {
                        const optData = typeof opt === 'string' ? { value: opt } : opt
                        const optVal = optData?.value || ''
                        const optColor = optData?.color || ''
                        const optImage = optData?.image_url || ''
                        const isSel = selectedOptions[v.name] === optVal
                        return (
                          <button
                            key={optIdx}
                            type="button"
                            onClick={() => {
                              setSelectedOptions({ ...selectedOptions, [v.name]: optVal })
                              if (optImage) setVariationImage(optImage)
                            }}
                            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all ${
                              isSel
                                ? 'bg-[var(--primary-color)] border-[var(--primary-color)] text-white shadow'
                                : 'bg-white dark:bg-zinc-900 border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300 hover:bg-slate-50'
                            }`}
                          >
                            {optColor && (
                              <span
                                className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0"
                                style={{ backgroundColor: optColor }}
                              />
                            )}
                            {optImage && (
                              <img src={optImage} alt={optVal} className="w-4 h-4 rounded object-cover shrink-0" />
                            )}
                            <span>{optVal}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Quantity + Buy Buttons */}
            <div className="space-y-3">
              {product.quantity_in_stock > 0 && (
                <div className="flex items-center gap-3">
                  <span className="text-xs font-bold text-slate-500">Quantidade:</span>
                  <div className="flex items-center border border-slate-200 dark:border-zinc-800 rounded-xl overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setQty(Math.max(1, qty - 1))}
                      className="px-3 py-1.5 font-bold hover:bg-slate-100 dark:hover:bg-zinc-800"
                    >
                      -
                    </button>
                    <span className="px-4 py-1.5 text-xs font-black">{qty}</span>
                    <button
                      type="button"
                      onClick={() => setQty(Math.min(product.quantity_in_stock, qty + 1))}
                      className="px-3 py-1.5 font-bold hover:bg-slate-100 dark:hover:bg-zinc-800"
                    >
                      +
                    </button>
                  </div>
                </div>
              )}

              {product.quantity_in_stock <= 0 ? (
                <button
                  disabled
                  className="w-full py-4 rounded-2xl bg-slate-200 dark:bg-zinc-800 text-slate-400 font-black text-xs uppercase cursor-not-allowed"
                >
                  PRODUTO ESGOTADO
                </button>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => addCurrentProductToCart(true)}
                    style={{ backgroundColor: accentColor }}
                    className="w-full py-4 rounded-2xl text-white font-black text-xs uppercase tracking-wider shadow-lg hover:opacity-95 active:scale-[0.98] transition-all"
                  >
                    COMPRAR AGORA
                  </button>
                  <button
                    type="button"
                    onClick={() => addCurrentProductToCart(false)}
                    className="w-full py-4 rounded-2xl border-2 border-[var(--primary-color)] text-[var(--primary-color)] hover:bg-pink-50/40 dark:hover:bg-pink-950/20 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all"
                  >
                    {addedFeedback ? (
                      <>
                        <Check className="w-4 h-4" /> ADICIONADO!
                      </>
                    ) : (
                      <>
                        <ShoppingBag className="w-4 h-4" /> ADICIONAR À SACOLA
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>

            {/* Inline Shipping Calculator */}
            <div className="pt-4 border-t border-slate-100 dark:border-zinc-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-slate-700 dark:text-zinc-200 flex items-center gap-1.5">
                  <Truck className="w-4 h-4 text-[var(--primary-color)]" /> Calcular Frete e Prazo
                </span>
                {(product.has_free_shipping || (storeFreeShippingActive && storeFreeShippingMinValue <= 0)) && (
                  <span className="text-[10px] font-black text-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 px-2 py-0.5 rounded-full">
                    FRETE GRÁTIS
                  </span>
                )}
              </div>

              {storeOriginCep.length === 8 ? (
                <div className="space-y-2.5">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={9}
                      value={cep}
                      onChange={(e) => {
                        setCep(formatPostalCode(e.target.value))
                        setShippingError(null)
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          handleCalcFreight()
                        }
                      }}
                      placeholder="Digite seu CEP (00000-000)"
                      className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-xs font-mono font-bold focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                    />
                    <button
                      type="button"
                      onClick={handleCalcFreight}
                      disabled={shippingLoading || sanitizePostalCode(cep).length !== 8}
                      className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold disabled:opacity-50 flex items-center gap-1"
                    >
                      {shippingLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Calcular'}
                    </button>
                  </div>

                  {shippingFreeNotice && (
                    <p className="text-xs font-bold text-emerald-600">
                      🎉 Frete Grátis disponível para o seu CEP!
                    </p>
                  )}
                  {shippingError && <p className="text-[11px] text-rose-500 font-semibold">{shippingError}</p>}
                  {shippingOptions.length > 0 && (
                    <div className="space-y-1.5">
                      {shippingOptions.slice(0, 4).map((opt) => (
                        <div
                          key={opt.id}
                          className="p-2.5 rounded-xl border border-slate-100 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/40 flex items-center justify-between text-xs"
                        >
                          <div>
                            <p className="font-bold text-slate-800 dark:text-zinc-100">
                              {opt.company_name} · {opt.name}
                            </p>
                            <p className="text-[10px] text-slate-400">
                              Até {opt.delivery_time} dia{opt.delivery_time > 1 ? 's' : ''} {opt.delivery_time > 1 ? 'úteis' : 'útil'}
                            </p>
                          </div>
                          <span className="font-black text-slate-900 dark:text-white">
                            R$ {opt.price.toFixed(2)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-[11px] text-slate-400">
                  Calcule o frete ou selecione retirada na loja ao abrir sua sacola.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Description & Specifications Section */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-8 bg-white dark:bg-zinc-900 rounded-3xl border border-slate-200/70 dark:border-zinc-800 p-6 md:p-8 shadow-sm space-y-4">
            <h2 className="text-base font-black uppercase tracking-wide text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--primary-color)]" /> Sobre este produto
            </h2>
            <p className="text-sm text-slate-600 dark:text-zinc-300 leading-relaxed whitespace-pre-line">
              {product.description || 'Produto selecionado especialmente para realçar sua beleza e rotina de autocuidado.'}
            </p>
          </div>

          <div className="lg:col-span-4 bg-white dark:bg-zinc-900 rounded-3xl border border-slate-200/70 dark:border-zinc-800 p-6 shadow-sm space-y-4">
            <h2 className="text-sm font-black uppercase tracking-wide text-slate-900 dark:text-white">
              Especificações
            </h2>
            <dl className="divide-y divide-slate-100 dark:divide-zinc-800 text-xs">
              {[
                { label: 'Marca', value: product.brand },
                { label: 'Categoria', value: product.category },
                { label: 'Edição', value: attrs.edition },
                { label: 'Acabamento', value: attrs.finish },
                { label: 'Garantia', value: attrs.warranty },
                { label: 'Registro ANVISA', value: product.anvisa_registration },
                { label: 'Código de Barras (GTIN)', value: product.barcode },
                { label: 'Peso do pacote', value: weightGrams ? `${weightGrams} g` : null },
                {
                  label: 'Dimensões (C × L × A)',
                  value:
                    product.length && product.width && product.height
                      ? `${product.length} × ${product.width} × ${product.height} cm`
                      : null
                }
              ]
                .filter((row) => Boolean(row.value))
                .map((row) => (
                  <div key={row.label} className="py-2.5 flex justify-between gap-4">
                    <dt className="text-slate-400 font-medium">{row.label}</dt>
                    <dd className="font-bold text-slate-800 dark:text-zinc-200 text-right">{row.value}</dd>
                  </div>
                ))}
            </dl>
            <div className="pt-2 flex items-center gap-2 text-[11px] text-emerald-600 dark:text-emerald-400 font-bold">
              <ShieldCheck className="w-4 h-4 flex-shrink-0" />
              <span>Compra 100% segura garantida</span>
            </div>
          </div>
        </div>

        {/* Related Products */}
        {relatedProducts.length > 0 && (
          <section className="space-y-4">
            <h2 className="text-lg font-black uppercase tracking-tight text-slate-900 dark:text-white">
              Você também pode gostar
            </h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {relatedProducts.map((rel) => {
                const relPrice = rel.promotional_price && rel.promotional_price > 0 ? rel.promotional_price : rel.sale_price
                return (
                  <Link
                    key={rel.id}
                    href={`/store/${storeId}/product/${rel.id}`}
                    className="bg-white dark:bg-zinc-900 rounded-2xl border border-slate-200/70 dark:border-zinc-800 overflow-hidden hover:shadow-md transition-all flex flex-col"
                  >
                    <div className="aspect-square bg-slate-50 dark:bg-zinc-950 overflow-hidden">
                      {rel.image_url ? (
                        <img src={rel.image_url} alt={rel.name} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-xs font-bold text-slate-400">
                          {rel.name.slice(0, 3)}
                        </div>
                      )}
                    </div>
                    <div className="p-3.5 space-y-1">
                      <span className="text-[10px] font-bold text-slate-400 uppercase block">{rel.brand || storeName}</span>
                      <h3 className="text-xs font-bold text-slate-800 dark:text-zinc-100 line-clamp-2">{rel.name}</h3>
                      <p className="text-sm font-black text-slate-900 dark:text-white pt-1">R$ {relPrice.toFixed(2)}</p>
                    </div>
                  </Link>
                )
              })}
            </div>
          </section>
        )}
      </main>

      {/* Floating WhatsApp */}
      {whatsappNumber && (
        <a
          href={`https://wa.me/${whatsappNumber.replace(/\D/g, '')}?text=${encodeURIComponent(`Olá! Tenho uma dúvida sobre o produto "${product.name}" da loja ${storeName}.`)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="fixed bottom-6 right-6 z-40 bg-[#25D366] hover:bg-[#20BA5A] text-white p-3.5 rounded-full shadow-2xl transition-all hover:scale-110"
          title="Tirar dúvida no WhatsApp"
        >
          <Phone className="w-5 h-5 fill-white" />
        </a>
      )}
    </div>
  )
}

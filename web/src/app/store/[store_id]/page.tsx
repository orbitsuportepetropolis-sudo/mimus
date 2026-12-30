'use client'

import React, { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import {
  ShoppingBag,
  Search,
  X,
  ChevronRight,
  ChevronLeft,
  MapPin,
  Store,
  Phone,
  Clock,
  Mail,
  Lock,
  Sparkles,
  ArrowRight,
  Loader2,
  CheckCircle,
  Truck,
  ShieldCheck,
  Percent,
  CreditCard,
  Coins,
  DollarSign,
  Ticket,
  Gift,
  Tag,
  Check,
  Copy,
  ExternalLink,
  Play
} from 'lucide-react'
import { isCouponExpired } from '@/lib/coupons'
import {
  MarketingReel,
  getYouTubeThumbnailUrl,
  getYouTubeEmbedUrl
} from '@/lib/youtube'
import {
  ShippingQuoteOption,
  formatPostalCode,
  sanitizePostalCode
} from '@/lib/shipping'

interface Product {
  id: string
  name: string
  brand: string | null
  category: string | null
  sale_price: number
  quantity_in_stock: number
  image_url: string | null
  description: string | null
  promotional_price: number | null
  has_free_shipping: boolean
  images?: string[] | null
  variations?: { name: string; options: any[] }[] | null
  visible_in_storefront?: boolean
  is_launch?: boolean
}

interface CartItem extends Product {
  qty: number
  selected_variations?: { [key: string]: string }
  is_reward?: boolean
  reward_coupon_code?: string
}

interface Coupon {
  id: string
  store_id: string
  code: string
  description: string | null
  type: 'percentage' | 'fixed' | 'product_reward' | 'free_shipping'
  discount_value: number
  min_order_value: number
  reward_product_id: string | null
  reward_product_price: number | null
  max_uses: number | null
  uses_count: number
  active: boolean
  valid_until: string | null
  reward_product?: Product | null
}

interface Banner {
  title: string
  subtitle: string
  cta: string
  tag: string
  banner_url: string | null
}

export default function StorefrontPage() {
  const params = useParams()
  const router = useRouter()
  const storeId = params.store_id as string
  const supabase = createClient()

  // Branding & Configuration States
  const [storeName, setStoreName] = useState('')
  const [companyName, setCompanyName] = useState('')
  const [cnpj, setCnpj] = useState('')
  const [storeInstagram, setStoreInstagram] = useState('')
  const [logoUrl, setLogoUrl] = useState<string | null>(null)
  const [primaryColor, setPrimaryColor] = useState('#b5127b')
  const [accentColor, setAccentColor] = useState('#1bbc9b')
  const [fontFamily, setFontFamily] = useState('Inter')
  const [onlyOffers, setOnlyOffers] = useState(false)
  const [infoModal, setInfoModal] = useState<{ title: string; content: string } | null>(null)
  const [isScrolled, setIsScrolled] = useState(false)

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 40)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // Campaign Banners States
  const [banners, setBanners] = useState<Banner[]>([])
  const [activeBannerIndex, setActiveBannerIndex] = useState(0)
  const [marqueeText, setMarqueeText] = useState<string | null>(null)

  // Marketing Reels (YouTube Shorts / Reels) States
  const [marketingReels, setMarketingReels] = useState<MarketingReel[]>([])
  const [marketingReelsTitle, setMarketingReelsTitle] = useState('Assista e Compre · Reels')
  const [activeReelIndex, setActiveReelIndex] = useState<number | null>(null)

  // Products list
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null)
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null)
  const [activeImageIndex, setActiveImageIndex] = useState(0)
  const [variationImage, setVariationImage] = useState<string | null>(null)
  const [selectedOptions, setSelectedOptions] = useState<{ [key: string]: string }>({})

  // Cart State
  const [cart, setCart] = useState<CartItem[]>([])
  const [cartHydrated, setCartHydrated] = useState(false)
  const [cartOpen, setCartOpen] = useState(false)
  const [sendingOrder, setSendingOrder] = useState(false)
  const [clientName, setClientName] = useState('')
  const [clientPhone, setClientPhone] = useState('')
  const [clientDocument, setClientDocument] = useState('')
  const [clientEmail, setClientEmail] = useState('')
  const [isFirstPurchase, setIsFirstPurchase] = useState<boolean | null>(null)
  const [phoneChecking, setPhoneChecking] = useState(false)

  // Online Checkout States (Asaas / Mercado Pago)
  const [storeCheckoutProvider, setStoreCheckoutProvider] = useState<'whatsapp' | 'asaas' | 'mercadopago'>('whatsapp')
  const [activeCheckout, setActiveCheckout] = useState<{
    saleId: string
    provider: string
    total: number
    pixQrCode: string | null
    pixCopyPaste: string | null
    invoiceUrl: string | null
    whatsappUrl: string
    paid: boolean
  } | null>(null)
  const [copiedPix, setCopiedPix] = useState(false)

  // Dynamic Coupon Settings States
  const [couponFirstPurchaseActive, setCouponFirstPurchaseActive] = useState(false)
  const [couponFirstPurchaseCode, setCouponFirstPurchaseCode] = useState('BEMVINDA')
  const [couponFirstPurchasePct, setCouponFirstPurchasePct] = useState(10)
  const [deliveryType, setDeliveryType] = useState<'delivery' | 'pickup'>('delivery')
  const [address, setAddress] = useState('')
  const [addressStreet, setAddressStreet] = useState('')
  const [addressNumber, setAddressNumber] = useState('')
  const [addressComplement, setAddressComplement] = useState('')
  const [addressNeighborhood, setAddressNeighborhood] = useState('')
  const [addressCity, setAddressCity] = useState('')
  const [addressState, setAddressState] = useState('')
  const [cepLookupLoading, setCepLookupLoading] = useState(false)
  const [cepLookupError, setCepLookupError] = useState<string | null>(null)
  const [paymentMethod, setPaymentMethod] = useState<'pix' | 'credit_card' | 'debit_card' | 'money'>('pix')

  // Store Shipping & Melhor Envio States
  const [storeOriginPostalCode, setStoreOriginPostalCode] = useState('')
  const [storeFreeShippingActive, setStoreFreeShippingActive] = useState(false)
  const [storeFreeShippingMinValue, setStoreFreeShippingMinValue] = useState(0)
  const [destCep, setDestCep] = useState('')
  const [shippingOptions, setShippingOptions] = useState<ShippingQuoteOption[]>([])
  const [selectedShipping, setSelectedShipping] = useState<ShippingQuoteOption | null>(null)
  const [shippingLoading, setShippingLoading] = useState(false)

  // Hydrate cart and checkout draft from localStorage per store (persists across F5)
  useEffect(() => {
    if (!storeId || typeof window === 'undefined') return
    try {
      const savedCart = localStorage.getItem(`mimus_cart_${storeId}`)
      if (savedCart) {
        const parsed = JSON.parse(savedCart)
        if (Array.isArray(parsed)) {
          setCart(parsed)
        }
      }

      const savedDraft = localStorage.getItem(`mimus_checkout_draft_${storeId}`)
      if (savedDraft) {
        const draft = JSON.parse(savedDraft)
        if (draft && typeof draft === 'object') {
          if (typeof draft.clientName === 'string') setClientName(draft.clientName)
          if (typeof draft.clientPhone === 'string') setClientPhone(draft.clientPhone)
          if (typeof draft.clientDocument === 'string') setClientDocument(draft.clientDocument)
          if (typeof draft.clientEmail === 'string') setClientEmail(draft.clientEmail)
          if (draft.deliveryType === 'delivery' || draft.deliveryType === 'pickup') setDeliveryType(draft.deliveryType)
          if (typeof draft.destCep === 'string') setDestCep(draft.destCep)
          if (typeof draft.addressStreet === 'string') setAddressStreet(draft.addressStreet)
          if (typeof draft.addressNumber === 'string') setAddressNumber(draft.addressNumber)
          if (typeof draft.addressComplement === 'string') setAddressComplement(draft.addressComplement)
          if (typeof draft.addressNeighborhood === 'string') setAddressNeighborhood(draft.addressNeighborhood)
          if (typeof draft.addressCity === 'string') setAddressCity(draft.addressCity)
          if (typeof draft.addressState === 'string') setAddressState(draft.addressState)
          if (['pix', 'credit_card', 'debit_card', 'money'].includes(draft.paymentMethod)) {
            setPaymentMethod(draft.paymentMethod)
          }
        }
      }
    } catch (err) {
      console.warn('Erro ao restaurar sacola salva:', err)
    } finally {
      setCartHydrated(true)
    }
  }, [storeId])

  // Persist cart to localStorage
  useEffect(() => {
    if (!cartHydrated || !storeId || typeof window === 'undefined') return
    try {
      if (cart.length === 0) {
        localStorage.removeItem(`mimus_cart_${storeId}`)
      } else {
        localStorage.setItem(`mimus_cart_${storeId}`, JSON.stringify(cart))
      }
    } catch (err) {
      console.warn('Erro ao salvar sacola:', err)
    }
  }, [cart, cartHydrated, storeId])

  // Persist customer delivery draft to localStorage
  useEffect(() => {
    if (!cartHydrated || !storeId || typeof window === 'undefined') return
    try {
      localStorage.setItem(
        `mimus_checkout_draft_${storeId}`,
        JSON.stringify({
          clientName,
          clientPhone,
          clientDocument,
          clientEmail,
          deliveryType,
          destCep,
          addressStreet,
          addressNumber,
          addressComplement,
          addressNeighborhood,
          addressCity,
          addressState,
          paymentMethod
        })
      )
    } catch {
      // ignore storage quota errors
    }
  }, [
    clientName,
    clientPhone,
    clientDocument,
    clientEmail,
    deliveryType,
    destCep,
    addressStreet,
    addressNumber,
    addressComplement,
    addressNeighborhood,
    addressCity,
    addressState,
    paymentMethod,
    cartHydrated,
    storeId
  ])
  const [shippingError, setShippingError] = useState<string | null>(null)
  const [shippingFallbackToArrange, setShippingFallbackToArrange] = useState(false)

  // Dynamic Store Coupons System
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null)
  const [couponInput, setCouponInput] = useState('')
  const [couponLoading, setCouponLoading] = useState(false)
  const [couponError, setCouponError] = useState<string | null>(null)
  const [couponSuccess, setCouponSuccess] = useState<string | null>(null)

  // Verify first purchase on phone number change
  useEffect(() => {
    const checkPhone = async () => {
      const cleanedInput = clientPhone.replace(/\D/g, '')
      if (cleanedInput.length < 10) {
        setIsFirstPurchase(null)
        return
      }

      setPhoneChecking(true)
      try {
        const { data } = await supabase
          .from('customers')
          .select('phone')
          .eq('store_id', storeId)

        if (data) {
          const exists = data.some(cust => {
            if (!cust.phone) return false
            const cleanedDb = cust.phone.replace(/\D/g, '')
            const p1 = cleanedInput.startsWith('55') ? cleanedInput.slice(2) : cleanedInput
            const p2 = cleanedDb.startsWith('55') ? cleanedDb.slice(2) : cleanedDb
            return p1 === p2 || p1.endsWith(p2) || p2.endsWith(p1)
          })
          setIsFirstPurchase(!exists)
        } else {
          setIsFirstPurchase(true)
        }
      } catch (err) {
        console.error('Erro ao verificar telefone:', err)
      } finally {
        setPhoneChecking(false)
      }
    }

    const timer = setTimeout(checkPhone, 600)
    return () => clearTimeout(timer)
  }, [clientPhone, storeId, supabase])
  const [whatsappNumber, setWhatsappNumber] = useState('')

  // Load Custom Font Family from Google Fonts
  useEffect(() => {
    if (fontFamily) {
      const linkId = 'storefront-dynamic-font'
      let link = document.getElementById(linkId) as HTMLLinkElement | null
      if (!link) {
        link = document.createElement('link')
        link.id = linkId
        link.rel = 'stylesheet'
        document.head.appendChild(link)
      }
      link.href = `https://fonts.googleapis.com/css2?family=${fontFamily.replace(/\s+/g, '+')}:wght@300;400;500;600;700;800;900&display=swap`
    }
  }, [fontFamily])

  // Auto rotation of banners every 5 seconds
  useEffect(() => {
    if (banners.length <= 1) return

    const timer = setInterval(() => {
      setActiveBannerIndex((prev) => (prev + 1) % banners.length)
    }, 5000)

    return () => clearInterval(timer)
  }, [banners])

  useEffect(() => {
    if (storeId) {
      loadStorefrontData()
    }
  }, [storeId])

  async function loadStorefrontData() {
    try {
      setLoading(true)

      // Fetch Store details with fallback options for legacy database tables
      let store: any = null

      const firstQuery = await supabase
        .from('stores')
        .select('name, logo_url, primary_color, accent_color, font_family, campaign_title, campaign_subtitle, campaign_cta, campaign_tag, campaign_banner_url, marquee_text, banners, company_name, cnpj, instagram, coupon_first_purchase_active, coupon_first_purchase_code, coupon_first_purchase_pct, origin_postal_code, free_shipping_active, free_shipping_min_value, checkout_provider, marketing_reels, marketing_reels_title')
        .eq('id', storeId)
        .maybeSingle()

      if (firstQuery.error) {
        console.warn('Erro ao consultar novas colunas, tentando consulta legado...', firstQuery.error)

        // Fallback 1: Sem as colunas de frete novas
        const fallbackQuery = await supabase
          .from('stores')
          .select('name, logo_url, primary_color, accent_color, font_family, campaign_title, campaign_subtitle, campaign_cta, campaign_tag, campaign_banner_url, marquee_text, banners, company_name, cnpj, coupon_first_purchase_active, coupon_first_purchase_code, coupon_first_purchase_pct')
          .eq('id', storeId)
          .maybeSingle()

        if (fallbackQuery.error) {
          console.warn('Erro ao consultar banners, tentando sem banners...', fallbackQuery.error)

          // Fallback 2: Sem banners e sem colunas novas
          const fallbackLegacyQuery = await supabase
            .from('stores')
            .select('name, logo_url, primary_color, accent_color, font_family, campaign_title, campaign_subtitle, campaign_cta, campaign_tag, campaign_banner_url, marquee_text')
            .eq('id', storeId)
            .maybeSingle()

          if (fallbackLegacyQuery.error) {
            throw fallbackLegacyQuery.error
          }
          store = fallbackLegacyQuery.data
        } else {
          store = fallbackQuery.data
        }
      } else {
        store = firstQuery.data
      }

      if (!store) {
        setErrorMsg('Esta loja não foi encontrada ou o link está incorreto.')
        setLoading(false)
        return
      }
      if (store) {
        setStoreName(store.name)
        setLogoUrl(store.logo_url)
        setPrimaryColor(store.primary_color || '#b5127b')
        setAccentColor(store.accent_color || '#1bbc9b')
        setFontFamily(store.font_family || 'Inter')
        setMarqueeText(store.marquee_text || null)
        setCompanyName(store.company_name || '')
        setCnpj(store.cnpj || '')
        setStoreInstagram(store.instagram || '')
        setCouponFirstPurchaseActive(store.coupon_first_purchase_active || false)
        setCouponFirstPurchaseCode(store.coupon_first_purchase_code || 'BEMVINDA')
        setCouponFirstPurchasePct(Number(store.coupon_first_purchase_pct ?? 10))
        setStoreOriginPostalCode(sanitizePostalCode(store.origin_postal_code))
        setStoreFreeShippingActive(!!store.free_shipping_active)
        setStoreFreeShippingMinValue(Number(store.free_shipping_min_value ?? 0))
        setStoreCheckoutProvider((store.checkout_provider as any) || 'whatsapp')
        if (Array.isArray(store.marketing_reels)) {
          setMarketingReels(store.marketing_reels as MarketingReel[])
        }
        if (store.marketing_reels_title) {
          setMarketingReelsTitle(store.marketing_reels_title)
        }

        // Parse banners array with fallback to legacy fields
        let loadedBanners: Banner[] = []
        if (store.banners && Array.isArray(store.banners) && store.banners.length > 0) {
          loadedBanners = store.banners.map((b: any) => ({
            title: b.title || '',
            subtitle: b.subtitle || '',
            cta: b.cta || '',
            tag: b.tag || '',
            banner_url: b.banner_url || null
          }))
        } else if (store.campaign_title || store.campaign_banner_url) {
          loadedBanners = [{
            title: store.campaign_title || '',
            subtitle: store.campaign_subtitle || '',
            cta: store.campaign_cta || '',
            tag: store.campaign_tag || '',
            banner_url: store.campaign_banner_url || null
          }]
        }
        setBanners(loadedBanners)
      }

      // Fetch all Products (in-stock and sold-out)
      const { data: prods, error: prodsErr } = await supabase
        .from('products')
        .select('*')
        .eq('store_id', storeId)
        .order('name', { ascending: true })

      if (prodsErr) throw prodsErr
      if (prods) {
        const activeProds = prods.filter(
          p => p.active !== false && p.visible_in_storefront !== false && p.product_status !== 'draft' && p.product_status !== 'inactive'
        )
        // Sort products: in-stock first, sold-out at the end. Keep name alphabetical within groups.
        const sortedProds = activeProds.sort((a, b) => {
          const aInStock = (a.quantity_in_stock || 0) > 0;
          const bInStock = (b.quantity_in_stock || 0) > 0;
          if (aInStock && !bInStock) return -1;
          if (!aInStock && bInStock) return 1;
          return a.name.localeCompare(b.name, 'pt', { sensitivity: 'base' });
        });
        setProducts(sortedProds)

        console.log('DEBUG STOREFRONT:', {
          storeName: store?.name,
          campaignTitle: store?.campaign_title,
          campaignTag: store?.campaign_tag,
          productsCount: prods.length,
          campaignProducts: prods.filter(p => {
            if (!store?.campaign_tag) return false
            const tag = store.campaign_tag.toLowerCase()
            return (
              (p.category && p.category.toLowerCase().includes(tag)) ||
              (p.brand && p.brand.toLowerCase().includes(tag)) ||
              p.name.toLowerCase().includes(tag)
            )
          })
        })

        // Check if there is an 'openCart' or 'product' parameter in the URL on load
        const urlParams = new URLSearchParams(window.location.search)
        if (urlParams.get('openCart') === '1') {
          setCartOpen(true)
        }
        const productId = urlParams.get('product')
        if (productId) {
          const prod = prods.find(p => p.id === productId)
          if (prod) {
            setSelectedProduct(prod)
          }
        }
      }

      // Fetch WhatsApp storefront settings from integrations table
      const { data: integration } = await supabase
        .from('integrations')
        .select('credentials')
        .eq('store_id', storeId)
        .eq('provider', 'storefront')
        .single()

      if (integration) {
        setWhatsappNumber(integration.credentials?.whatsapp || '')
      }
    } catch (err: any) {
      console.error('Erro ao carregar vitrine:', err)
      setErrorMsg(err.message || 'Erro ao carregar os dados do banco.')
    } finally {
      setLoading(false)
    }
  }

  function addToCart(prod: Product, selectedOpts: { [key: string]: string } = {}) {
    if (prod.quantity_in_stock <= 0) {
      alert('Desculpe, este produto está esgotado.')
      return
    }

    const parsedVars = prod.variations ? (typeof prod.variations === 'string' ? JSON.parse(prod.variations) : prod.variations) : [];
    if (parsedVars && Array.isArray(parsedVars) && parsedVars.length > 0) {
      const missing = parsedVars.filter((v: any) => !selectedOpts[v.name]);
      if (missing.length > 0) {
        alert(`Por favor, selecione as seguintes opções: ${missing.map((m: any) => m.name).join(', ')}`);
        return;
      }
    }

    const finalPrice = (prod.promotional_price && prod.promotional_price > 0) ? prod.promotional_price : prod.sale_price
    const prodWithPrice = {
      ...prod,
      sale_price: finalPrice,
      selected_variations: selectedOpts
    }

    const varsStr = JSON.stringify(selectedOpts)
    const existing = cart.find(item =>
      item.id === prod.id &&
      JSON.stringify(item.selected_variations || {}) === varsStr
    )
    if (existing) {
      if (existing.qty >= prod.quantity_in_stock) {
        alert('Desculpe, quantidade máxima em estoque atingida.')
        return
      }
      setCart(cart.map(item =>
        (item.id === prod.id && JSON.stringify(item.selected_variations || {}) === varsStr)
          ? { ...item, qty: item.qty + 1 }
          : item
      ))
    } else {
      setCart([...cart, { ...prodWithPrice, qty: 1 }])
    }
  }

  // Navigate to dedicated product page with its own shareable URL
  function openProductDetails(prod: Product) {
    router.push(`/store/${storeId}/product/${prod.id}`)
  }

  function closeProductDetails() {
    setSelectedProduct(null)
    setActiveImageIndex(0)
    setVariationImage(null)
    setSelectedOptions({})
    const url = new URL(window.location.href)
    url.searchParams.delete('product')
    window.history.pushState({}, '', url.toString())
  }

  function updateQty(id: string, selectedVars: { [key: string]: string } = {}, delta: number) {
    const varsStr = JSON.stringify(selectedVars || {})
    const item = cart.find(i => i.id === id && JSON.stringify(i.selected_variations || {}) === varsStr)
    if (!item) return

    if (item.is_reward && delta > 0) {
      alert('Limite de 1 unidade promocional por cupom.')
      return
    }

    const newQty = item.qty + delta
    if (newQty <= 0) {
      setCart(cart.filter(i => !(i.id === id && JSON.stringify(i.selected_variations || {}) === varsStr)))
    } else {
      const prod = products.find(p => p.id === id)
      if (prod && newQty > prod.quantity_in_stock) {
        alert('Desculpe, limite de estoque atingido.')
        return
      }
      setCart(cart.map(i =>
        (i.id === id && JSON.stringify(i.selected_variations || {}) === varsStr)
          ? { ...i, qty: newQty }
          : i
      ))
    }
  }

  const activeBanner = banners[activeBannerIndex] || null
  const activeBannerTag = activeBanner ? activeBanner.tag : null

  // Filter products by Campaign Tag of the currently active banner
  const matchesCampaignTag = (p: Product) => {
    if (!activeBannerTag) return false
    const tag = activeBannerTag.toLowerCase()
    return (
      (p.category && p.category.toLowerCase().includes(tag)) ||
      (p.brand && p.brand.toLowerCase().includes(tag)) ||
      p.name.toLowerCase().includes(tag)
    )
  }

  const campaignProducts = activeBannerTag ? products.filter(matchesCampaignTag) : []
  const launchProducts = products.filter(p => p.is_launch)
  const otherProducts = products // Não esconde produtos em destaque do catálogo geral
  const categories = Array.from(new Set(products.map(p => p.category).filter(Boolean))) as string[]

  const filteredProducts = otherProducts.filter(p => {
    const matchesSearch = p.name.toLowerCase().includes(search.toLowerCase()) ||
      (p.brand && p.brand.toLowerCase().includes(search.toLowerCase())) ||
      (p.category && p.category.toLowerCase().includes(search.toLowerCase()))
    const matchesCategory = selectedCategory ? p.category === selectedCategory : true
    const matchesOffers = onlyOffers ? Boolean(p.promotional_price && p.promotional_price > 0) : true
    return matchesSearch && matchesCategory && matchesOffers
  })
  const hasAnyOffer = products.some(p => p.promotional_price && p.promotional_price > 0)

  // Cart items & totals calculations
  const standardCartTotal = cart.filter(i => !i.is_reward).reduce((acc, item) => acc + (item.sale_price * item.qty), 0)
  const rewardCartTotal = cart.filter(i => i.is_reward).reduce((acc, item) => acc + (item.sale_price * item.qty), 0)
  const cartTotal = standardCartTotal + rewardCartTotal
  const cartItemsCount = cart.reduce((acc, item) => acc + item.qty, 0)

  // Min order verification for applied coupon
  const minOrderMet = !appliedCoupon || standardCartTotal >= (appliedCoupon.min_order_value || 0)

  // Calculate coupon discount
  let couponDiscount = 0
  if (appliedCoupon && minOrderMet) {
    if (appliedCoupon.type === 'percentage') {
      couponDiscount = Math.round(standardCartTotal * (appliedCoupon.discount_value / 100) * 100) / 100
    } else if (appliedCoupon.type === 'fixed') {
      couponDiscount = Math.min(standardCartTotal, appliedCoupon.discount_value)
    }
  }

  // Fallback to first purchase discount if no explicit coupon is applied
  const firstPurchaseDiscount = (!appliedCoupon && isFirstPurchase && couponFirstPurchaseActive)
    ? Math.round(cartTotal * (couponFirstPurchasePct / 100) * 100) / 100
    : 0

  const discountAmount = couponDiscount > 0 ? couponDiscount : firstPurchaseDiscount

  // Free shipping rules (store toggle + optional min value, free_shipping coupon, or all products free shipping)
  const storeFreeShippingMet =
    storeFreeShippingActive &&
    (storeFreeShippingMinValue <= 0 || standardCartTotal >= storeFreeShippingMinValue)
  const couponFreeShippingMet =
    appliedCoupon?.type === 'free_shipping' && minOrderMet
  const productsFreeShippingMet =
    cart.length > 0 && cart.every(item => item.has_free_shipping)

  const isFreeShipping = storeFreeShippingMet || couponFreeShippingMet || productsFreeShippingMet
  const remainingForFreeShipping =
    storeFreeShippingActive && storeFreeShippingMinValue > 0 && standardCartTotal < storeFreeShippingMinValue
      ? Math.max(0, storeFreeShippingMinValue - standardCartTotal)
      : 0

  const hasShippingCalculator = storeOriginPostalCode.length === 8
  const shippingCost =
    deliveryType === 'delivery' && !isFreeShipping && selectedShipping
      ? selectedShipping.price
      : 0

  const finalTotal = Math.max(0, cartTotal - discountAmount) + shippingCost

  // Poll payment confirmation while online checkout modal is open
  useEffect(() => {
    if (!activeCheckout || activeCheckout.paid) return
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/storefront/order-status?sale_id=${encodeURIComponent(activeCheckout.saleId)}`)
        if (res.ok) {
          const data = await res.json()
          if (data.status === 'pago') {
            setActiveCheckout(prev => prev ? { ...prev, paid: true } : null)
          }
        }
      } catch {
        // ignore transient polling errors
      }
    }, 4000)
    return () => clearInterval(interval)
  }, [activeCheckout])

  // Reset calculated shipping quotes whenever cart composition changes
  const cartSignature = cart.map(i => `${i.id}:${i.qty}`).join('|')
  useEffect(() => {
    setShippingOptions([])
    setSelectedShipping(null)
    setShippingError(null)
    setShippingFallbackToArrange(false)
  }, [cartSignature])

  async function lookupAddressByCep(cleanCep: string) {
    setCepLookupLoading(true)
    setCepLookupError(null)
    try {
      const res = await fetch(`https://viacep.com.br/ws/${cleanCep}/json/`)
      const viaCep = await res.json()
      if (!viaCep || viaCep.erro) {
        setCepLookupError('CEP não encontrado. Você pode preencher o endereço manualmente abaixo.')
        return false
      }
      setAddressStreet(viaCep.logradouro || '')
      setAddressNeighborhood(viaCep.bairro || '')
      setAddressCity(viaCep.localidade || '')
      setAddressState(viaCep.uf || '')
      return true
    } catch {
      setCepLookupError('Não foi possível consultar o CEP agora. Preencha o endereço manualmente.')
      return false
    } finally {
      setCepLookupLoading(false)
    }
  }

  async function handleCalculateShipping(cepOverride?: string) {
    const cleanCep = sanitizePostalCode(cepOverride ?? destCep)
    if (cleanCep.length !== 8) {
      setShippingError('Digite um CEP válido com 8 dígitos.')
      return
    }

    if (cart.length === 0) return

    // Always lookup address via ViaCEP when CEP is entered
    lookupAddressByCep(cleanCep)

    // If free shipping applies or store hasn't configured origin CEP, no need to call Melhor Envio
    if (isFreeShipping || !hasShippingCalculator) {
      setShippingOptions([])
      setSelectedShipping(null)
      setShippingError(null)
      return
    }

    setShippingLoading(true)
    setShippingError(null)
    setSelectedShipping(null)
    setShippingFallbackToArrange(false)

    try {
      const res = await fetch('/api/shipping/calculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          store_id: storeId,
          to_postal_code: cleanCep,
          items: cart.map(item => ({
            product_id: item.id,
            quantity: item.qty,
            unit_price: item.sale_price
          }))
        })
      })

      const data = await res.json()

      if (data.free_shipping) {
        setShippingOptions([])
        setSelectedShipping(null)
        return
      }

      if (!res.ok || data.error) {
        if (data.code === 'NO_TOKEN' || data.code === 'NO_ORIGIN_CEP') {
          setShippingFallbackToArrange(true)
        }
        setShippingOptions([])
        setShippingError(data.error || 'Não foi possível calcular o frete para este CEP.')
        return
      }

      const opts: ShippingQuoteOption[] = Array.isArray(data.options) ? data.options : []
      setShippingOptions(opts)
      if (opts.length === 1) {
        setSelectedShipping(opts[0])
      }
    } catch (err: any) {
      console.error('Erro ao calcular frete:', err)
      setShippingError('Erro de conexão ao calcular o frete. Tente novamente.')
    } finally {
      setShippingLoading(false)
    }
  }

  function buildFormattedAddress(): string {
    if (addressStreet.trim() || addressCity.trim()) {
      const streetPart = [
        addressStreet.trim(),
        addressNumber.trim() ? `nº ${addressNumber.trim()}` : '',
        addressComplement.trim() ? `(${addressComplement.trim()})` : ''
      ].filter(Boolean).join(', ')
      const regionPart = [
        addressNeighborhood.trim(),
        addressCity.trim() && addressState.trim()
          ? `${addressCity.trim()} - ${addressState.trim()}`
          : addressCity.trim()
      ].filter(Boolean).join(', ')
      return [streetPart, regionPart].filter(Boolean).join(' — ')
    }
    return address.trim()
  }

  async function handleApplyCoupon(codeToApply?: string) {
    const rawCode = (codeToApply || couponInput).trim()
    if (!rawCode) {
      setCouponError('Digite um código de cupom.')
      return
    }

    const code = rawCode.toUpperCase()
    setCouponLoading(true)
    setCouponError(null)
    setCouponSuccess(null)

    try {
      const { data, error } = await supabase
        .from('coupons')
        .select('*')
        .eq('store_id', storeId)
        .ilike('code', code)
        .eq('active', true)
        .maybeSingle()

      if (error) {
        console.warn('Erro ao consultar cupom:', error)
      }

      if (!data) {
        // Fallback: check first purchase coupon code
        if (couponFirstPurchaseActive && code.toLowerCase() === couponFirstPurchaseCode.toLowerCase()) {
          if (!clientPhone || clientPhone.replace(/\D/g, '').length < 10) {
            setCouponError('Preencha seu WhatsApp abaixo para validar o cupom de primeira compra.')
            return
          }
          if (isFirstPurchase) {
            setCouponSuccess(`Cupom ${couponFirstPurchaseCode} de primeira compra ativado!`)
            return
          } else {
            setCouponError(`O cupom ${couponFirstPurchaseCode} é exclusivo para a primeira compra.`)
            return
          }
        }
        setCouponError('Cupom inválido ou não encontrado.')
        return
      }

      // Check expiry date
      if (isCouponExpired(data.valid_until)) {
        setCouponError('Este cupom já expirou.')
        return
      }

      // Check max uses
      if (data.max_uses && (data.uses_count || 0) >= data.max_uses) {
        setCouponError('Este cupom atingiu o limite de utilizações.')
        return
      }

      // Find reward product if product_reward
      let rewardProd: Product | null = null
      if (data.type === 'product_reward' && data.reward_product_id) {
        rewardProd = products.find(p => p.id === data.reward_product_id) || null
        if (!rewardProd) {
          const { data: prodData } = await supabase
            .from('products')
            .select('*')
            .eq('id', data.reward_product_id)
            .maybeSingle()
          if (prodData) {
            rewardProd = prodData
          }
        }
      }

      const fullCoupon: Coupon = {
        ...data,
        reward_product: rewardProd
      }

      setAppliedCoupon(fullCoupon)
      setCouponInput('')
      setCouponSuccess(`Cupom "${fullCoupon.code}" aplicado com sucesso!`)

      // If product_reward and min order is already reached, automatically offer or add to cart
      if (fullCoupon.type === 'product_reward' && rewardProd) {
        const hasReward = cart.some(i => i.is_reward)
        if (!hasReward && standardCartTotal >= (fullCoupon.min_order_value || 0)) {
          setCart(prev => [
            ...prev.filter(i => !i.is_reward),
            {
              ...rewardProd!,
              sale_price: Number(fullCoupon.reward_product_price ?? 0),
              qty: 1,
              is_reward: true,
              reward_coupon_code: fullCoupon.code
            }
          ])
        }
      }
    } catch (err: any) {
      console.error('Erro ao aplicar cupom:', err)
      setCouponError('Erro ao validar cupom. Tente novamente.')
    } finally {
      setCouponLoading(false)
    }
  }

  function handleRemoveCoupon() {
    setAppliedCoupon(null)
    setCouponSuccess(null)
    setCouponError(null)
    setCart(prev => prev.filter(i => !i.is_reward))
  }

  function handleAddRewardToCart() {
    if (!appliedCoupon || appliedCoupon.type !== 'product_reward') return
    const rewardProd = appliedCoupon.reward_product || products.find(p => p.id === appliedCoupon.reward_product_id)
    if (!rewardProd) {
      alert('Produto da promoção não encontrado no estoque.')
      return
    }

    if (standardCartTotal < (appliedCoupon.min_order_value || 0)) {
      alert(`Adicione mais R$ ${(appliedCoupon.min_order_value - standardCartTotal).toFixed(2)} em produtos para desbloquear este benefício!`)
      return
    }

    setCart(prev => [
      ...prev.filter(i => !i.is_reward),
      {
        ...rewardProd,
        sale_price: Number(appliedCoupon.reward_product_price ?? 0),
        qty: 1,
        is_reward: true,
        reward_coupon_code: appliedCoupon.code
      }
    ])
  }

  async function handleSendOrder() {
    if (!clientName) {
      alert('Por favor, informe seu nome para o pedido.')
      return
    }

    if (!clientPhone || clientPhone.replace(/\D/g, '').length < 10) {
      alert('Por favor, informe um número de WhatsApp válido.')
      return
    }

    const formattedAddress = buildFormattedAddress()
    if (deliveryType === 'delivery') {
      if (sanitizePostalCode(destCep).length !== 8) {
        alert('Por favor, informe um CEP de entrega válido.')
        return
      }
      if (!addressStreet.trim() && !formattedAddress) {
        alert('Por favor, informe o endereço de entrega.')
        return
      }
      if (addressStreet.trim() && !addressNumber.trim()) {
        alert('Por favor, informe o número do endereço de entrega (ou S/N).')
        return
      }
    }

    if (deliveryType === 'delivery' && !isFreeShipping && hasShippingCalculator && !shippingFallbackToArrange) {
      if (!selectedShipping) {
        alert('Por favor, selecione uma opção de frete para continuar.')
        return
      }
    }

    if (storeCheckoutProvider !== 'whatsapp') {
      const cleanDoc = clientDocument.replace(/\D/g, '')
      if (storeCheckoutProvider === 'asaas' && cleanDoc.length !== 11 && cleanDoc.length !== 14) {
        alert('Por favor, informe um CPF (11 dígitos) ou CNPJ (14 dígitos) válido para o pagamento.')
        return
      }
    }

    if (appliedCoupon && !minOrderMet) {
      alert(`O cupom ${appliedCoupon.code} requer um pedido mínimo de R$ ${(appliedCoupon.min_order_value || 0).toFixed(2)} em produtos regulares.`)
      return
    }

    setSendingOrder(true)
    try {
      // 1. Prepare items payload for database RPC
      const itemsPayload = cart.map(item => ({
        product_id: item.id,
        quantity: item.qty,
        unit_price: item.sale_price
      }))

      const totalValue = finalTotal
      const discount = discountAmount
      const resolvedShippingService =
        deliveryType === 'pickup'
          ? null
          : isFreeShipping
            ? 'Frete Grátis'
            : selectedShipping
              ? `${selectedShipping.company_name} - ${selectedShipping.name}`
              : 'Frete a combinar'
      const resolvedShippingDeliveryTime =
        deliveryType === 'delivery' && !isFreeShipping && selectedShipping
          ? selectedShipping.delivery_time
          : null
      const resolvedShippingPostalCode =
        deliveryType === 'delivery' ? sanitizePostalCode(destCep) || null : null
      const resolvedShippingServiceId =
        deliveryType === 'delivery' && !isFreeShipping && selectedShipping
          ? selectedShipping.id
          : null
      const resolvedAddressData =
        deliveryType === 'delivery'
          ? {
            cep: sanitizePostalCode(destCep),
            street: addressStreet.trim(),
            number: addressNumber.trim(),
            complement: addressComplement.trim(),
            neighborhood: addressNeighborhood.trim(),
            city: addressCity.trim(),
            state: addressState.trim()
          }
          : null

      // 2. Call Supabase RPC to create storefront order (registers customer + reserves stock)
      let { data: saleId, error: orderError } = await supabase
        .rpc('create_storefront_order', {
          p_store_id: storeId,
          p_client_name: clientName,
          p_client_phone: clientPhone,
          p_total_value: totalValue,
          p_discount: discount,
          p_items: itemsPayload,
          p_delivery_type: deliveryType,
          p_delivery_address: deliveryType === 'delivery' ? formattedAddress : null,
          p_payment_method: paymentMethod,
          p_shipping_cost: shippingCost,
          p_shipping_service: resolvedShippingService,
          p_shipping_delivery_time: resolvedShippingDeliveryTime,
          p_shipping_postal_code: resolvedShippingPostalCode,
          p_shipping_service_id: resolvedShippingServiceId,
          p_shipping_address_data: resolvedAddressData,
          p_customer_document: clientDocument.replace(/\D/g, '') || null,
          p_customer_email: clientEmail.trim() || null,
          p_payment_provider: storeCheckoutProvider
        })

      // Fallback for databases that haven't executed the latest RPC migration yet
      if (orderError && (orderError.code === 'PGRST202' || orderError.message?.includes('create_storefront_order'))) {
        const legacyRes = await supabase.rpc('create_storefront_order', {
          p_store_id: storeId,
          p_client_name: clientName,
          p_client_phone: clientPhone,
          p_total_value: totalValue,
          p_discount: discount,
          p_items: itemsPayload,
          p_delivery_type: deliveryType,
          p_delivery_address: deliveryType === 'delivery' ? formattedAddress : null,
          p_payment_method: paymentMethod
        })
        saleId = legacyRes.data
        orderError = legacyRes.error
      }

      if (orderError) {
        console.error('Error creating storefront order:', orderError)
        if (orderError.message && orderError.message.includes('estoque')) {
          alert('Ops! Algum item do seu carrinho acabou de ficar indisponível no estoque. Por favor, ajuste o carrinho e tente novamente.')
        } else {
          alert('Ocorreu um erro ao processar seu pedido. Por favor, tente novamente.')
        }
        return
      }

      console.log('Order created successfully in database. Sale ID:', saleId)

      // Increment coupon usage in database if applied
      if (appliedCoupon) {
        try {
          await supabase.rpc('increment_coupon_uses', { p_coupon_id: appliedCoupon.id })
        } catch {
          await supabase.from('coupons').update({ uses_count: (appliedCoupon.uses_count || 0) + 1 }).eq('id', appliedCoupon.id)
        }
      }

      // 3. Format WhatsApp message
      let message = `🌸 *NOVO PEDIDO - ${storeName.toUpperCase()}* 🌸\n\n`
      message += `👤 *Cliente:* ${clientName}\n`
      message += `📞 *WhatsApp:* ${clientPhone}\n`
      message += `🚚 *Método:* ${deliveryType === 'delivery' ? 'Entrega em Domicílio 🛵' : 'Retirar na Loja 🏪'}\n`
      if (deliveryType === 'delivery') {
        if (sanitizePostalCode(destCep).length === 8) {
          message += `📮 *CEP:* ${formatPostalCode(destCep)}\n`
        }
        message += `📍 *Endereço:* ${formattedAddress}\n`
        if (isFreeShipping) {
          message += `📦 *Frete:* GRÁTIS 🎉\n`
        } else if (selectedShipping) {
          const prazo = selectedShipping.delivery_time > 0
            ? ` (até ${selectedShipping.delivery_time} dia${selectedShipping.delivery_time > 1 ? 's' : ''} útil${selectedShipping.delivery_time > 1 ? 'eis' : ''})`
            : ''
          message += `📦 *Frete:* ${selectedShipping.company_name} - ${selectedShipping.name}${prazo} — R$ ${selectedShipping.price.toFixed(2)}\n`
        }
      }
      const paymentLabel =
        paymentMethod === 'pix' ? 'Pix ⚡' :
          paymentMethod === 'credit_card' ? 'Cartão de Crédito 💳' :
            paymentMethod === 'debit_card' ? 'Cartão de Débito 💳' :
              paymentMethod === 'money' ? 'Dinheiro 💵' : 'A combinar';
      message += `💳 *Forma de Pagamento:* ${paymentLabel}\n`
      message += `\n🛍️ *PRODUTOS SELECIONADOS:*\n`

      cart.forEach(item => {
        const varsText = item.selected_variations && Object.keys(item.selected_variations).length > 0
          ? ' (' + Object.entries(item.selected_variations).map(([k, v]) => `${k}: ${v}`).join(', ') + ')'
          : '';
        const promoTag = item.is_reward ? ` 🎁 [COMPRE E LEVE - Cupom ${item.reward_coupon_code || ''}]` : '';
        message += `- *${item.qty}x* ${item.name}${varsText}${promoTag} (${item.brand || 'Geral'}) — R$ ${(item.sale_price * item.qty).toFixed(2)}\n`
      })

      if (appliedCoupon && minOrderMet) {
        if (appliedCoupon.type === 'product_reward') {
          const rewardProdName = appliedCoupon.reward_product?.name || 'Item Especial'
          message += `\n🎟️ *Cupom Compre e Leve:* ${appliedCoupon.code}\n`
          message += `🎁 *Produto Promocional:* ${rewardProdName} por R$ ${Number(appliedCoupon.reward_product_price ?? 0).toFixed(2)}\n`
        } else if (appliedCoupon.type === 'percentage') {
          message += `\n🎟️ *Cupom de Desconto:* ${appliedCoupon.code} (-${appliedCoupon.discount_value}%)\n`
          message += `💸 *Desconto Aplicado:* - R$ ${couponDiscount.toFixed(2)}\n`
        } else if (appliedCoupon.type === 'fixed') {
          message += `\n🎟️ *Cupom de Desconto:* ${appliedCoupon.code} (-R$ ${Number(appliedCoupon.discount_value).toFixed(2)})\n`
          message += `💸 *Desconto Aplicado:* - R$ ${couponDiscount.toFixed(2)}\n`
        } else if (appliedCoupon.type === 'free_shipping') {
          message += `\n🎟️ *Cupom Aplicado:* ${appliedCoupon.code} (Frete Grátis 🚚)\n`
        }
        message += `💰 *VALOR TOTAL DO PEDIDO:* R$ ${finalTotal.toFixed(2)}\n\n`
      } else if (isFirstPurchase && couponFirstPurchaseActive && discountAmount > 0) {
        message += `\n🎟️ *Cupom Primeira Compra (${couponFirstPurchaseCode} - ${couponFirstPurchasePct}%):* - R$ ${firstPurchaseDiscount.toFixed(2)}\n`
        message += `💰 *VALOR TOTAL DO PEDIDO:* R$ ${finalTotal.toFixed(2)}\n\n`
      } else {
        if (deliveryType === 'delivery' && shippingCost > 0) {
          message += `\n📦 *Frete (${selectedShipping?.company_name} - ${selectedShipping?.name}):* R$ ${shippingCost.toFixed(2)}\n`
        }
        message += `\n💰 *VALOR TOTAL DO PEDIDO:* R$ ${finalTotal.toFixed(2)}\n\n`
      }
      message += `Olá! Gostaria de confirmar o meu pedido e combinar a forma de pagamento.`

      const phoneNum = whatsappNumber.replace(/\D/g, '') || '5500000000000'
      const encodedText = encodeURIComponent(message)
      const whatsappUrl = `https://wa.me/${phoneNum}?text=${encodedText}`

      // 4. Se a loja possui Checkout Online (Asaas ou Mercado Pago), gerar cobrança imediata
      if (storeCheckoutProvider !== 'whatsapp' && saleId) {
        const checkoutRes = await fetch('/api/storefront/checkout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            store_id: storeId,
            sale_id: saleId,
            payment_method: paymentMethod,
            customer: {
              name: clientName,
              phone: clientPhone,
              email: clientEmail.trim() || undefined,
              document: clientDocument.replace(/\D/g, '')
            }
          })
        })

        const checkoutData = await checkoutRes.json().catch(() => ({}))

        if (checkoutRes.ok && checkoutData.ok) {
          setActiveCheckout({
            saleId: String(saleId),
            provider: checkoutData.provider || storeCheckoutProvider,
            total: finalTotal,
            pixQrCode: checkoutData.pix_qr_code || null,
            pixCopyPaste: checkoutData.pix_copy_paste || null,
            invoiceUrl: checkoutData.invoice_url || null,
            whatsappUrl,
            paid: false
          })
          setCart([])
          setAppliedCoupon(null)
          setSelectedShipping(null)
          setShippingOptions([])
          return
        }

        if (!checkoutData.fallback_whatsapp) {
          alert(checkoutData.error || 'Não foi possível gerar o pagamento online. Você pode finalizar pelo WhatsApp.')
        }
      }

      // Clear cart on success (WhatsApp flow)
      setCart([])
      setAppliedCoupon(null)
      setSelectedShipping(null)
      setShippingOptions([])
      setCartOpen(false)

      window.open(whatsappUrl, '_blank')
    } catch (err: any) {
      console.error('Checkout error:', err)
      alert('Erro ao processar pedido: ' + (err.message || err))
    } finally {
      setSendingOrder(false)
    }
  }

  // Define dynamic style settings
  const storeStyles = {
    '--primary-color': primaryColor,
    '--accent-color': accentColor,
    fontFamily: `${fontFamily}, sans-serif`
  } as React.CSSProperties

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FCF8F9] dark:bg-zinc-950 pb-24 text-slate-800 dark:text-zinc-100 transition-colors duration-200 font-sans">
        {/* Ticker Promotional Bar Skeleton */}
        <div className="bg-neutral-900 h-8 w-full border-b border-white/5 animate-pulse" />

        {/* Header Skeleton */}
        <header className="bg-white/80 dark:bg-zinc-900/80 backdrop-blur-md sticky top-0 z-40 border-b border-pink-100/30 dark:border-zinc-800/50">
          <div className="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2">
                <div className="w-10 h-10 rounded-full bg-slate-200 dark:bg-zinc-850 animate-pulse" />
                <div>
                  <div className="w-24 h-4 bg-slate-200 dark:bg-zinc-850 rounded animate-pulse" />
                  <div className="w-16 h-2.5 bg-slate-200 dark:bg-zinc-850 rounded mt-1.5 animate-pulse" />
                </div>
              </div>
            </div>
            <div className="w-10 h-10 rounded-full bg-slate-200 dark:bg-zinc-850 animate-pulse" />
          </div>
        </header>

        {/* Main Content Skeleton */}
        <main className="max-w-5xl mx-auto px-4 py-6 space-y-8">
          {/* Banner Skeleton */}
          <div className="w-full bg-slate-200 dark:bg-zinc-900 rounded-[32px] min-h-[260px] md:min-h-[300px] animate-pulse" />

          {/* Categories Bar Skeleton */}
          <div className="flex gap-2 overflow-x-auto pb-2">
            {[1, 2, 3, 4].map(i => (
              <div key={i} className="w-28 h-8 bg-slate-200 dark:bg-zinc-900 rounded-xl animate-pulse flex-shrink-0" />
            ))}
          </div>

          {/* Products Grid Skeleton */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[1, 2, 3, 4, 5, 6, 7, 8].map(i => (
              <div key={i} className="bg-white dark:bg-zinc-900 rounded-[28px] border border-slate-100 dark:border-zinc-800/80 shadow-sm overflow-hidden flex flex-col p-4 space-y-3">
                <div className="aspect-square w-full bg-slate-100 dark:bg-zinc-950 rounded-2xl animate-pulse" />
                <div className="space-y-2">
                  <div className="w-12 h-3 bg-slate-200 dark:bg-zinc-850 rounded animate-pulse" />
                  <div className="w-full h-4 bg-slate-200 dark:bg-zinc-850 rounded animate-pulse" />
                  <div className="w-2/3 h-4 bg-slate-200 dark:bg-zinc-850 rounded animate-pulse" />
                </div>
                <div className="pt-2 space-y-2">
                  <div className="w-16 h-4 bg-slate-200 dark:bg-zinc-850 rounded animate-pulse" />
                  <div className="w-full h-9 bg-slate-200 dark:bg-zinc-850 rounded-xl animate-pulse" />
                </div>
              </div>
            ))}
          </div>
        </main>
      </div>
    )
  }

  if (errorMsg) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-slate-50 dark:bg-zinc-950 p-6 text-center">
        <h2 className="text-xl font-bold text-slate-800 dark:text-white">Loja não encontrada</h2>
        <p className="text-sm text-slate-400 mt-2">{errorMsg}</p>
        <p className="text-xs text-rose-500/80 mt-6 max-w-md bg-rose-500/5 dark:bg-rose-500/10 border border-rose-500/10 rounded-lg p-3">
          Se você for o proprietário desta loja, por favor certifique-se de que todas as tabelas e colunas adicionais foram criadas no painel do Supabase executando o arquivo de migração SQL.
        </p>
      </div>
    )
  }

  if (!storeName) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-slate-50 dark:bg-zinc-950 p-6 text-center">
        <h2 className="text-xl font-bold text-slate-800 dark:text-white">Loja não encontrada</h2>
        <p className="text-sm text-slate-400 mt-2">O link que você acessou parece estar incorreto ou a loja não existe.</p>
      </div>
    )
  }

  return (
    <div style={storeStyles} className="min-h-screen bg-[#FAF9FA] dark:bg-zinc-950 text-slate-800 dark:text-zinc-100 transition-colors duration-200 flex flex-col">

      {/* Dynamic Keyframe Style injection for Marquee */}
      <style>{`
        @keyframes marquee {
          0% { transform: translateX(0%); }
          100% { transform: translateX(-50%); }
        }
        .animate-marquee {
          display: inline-block;
          white-space: nowrap;
          animation: marquee 28s linear infinite;
        }
      `}</style>

      {/* Top Announcement Bar (shown at top only when there is no full-bleed Hero) */}
      {banners.length === 0 && (
        <div className="bg-neutral-950 text-[10px] md:text-[11px] text-white py-2 px-4 uppercase tracking-widest font-semibold text-center overflow-hidden whitespace-nowrap border-b border-white/10">
          <div className="inline-block animate-marquee">
            {marqueeText ? (
              <>
                {marqueeText} &nbsp;&nbsp;•&nbsp;&nbsp; {marqueeText} &nbsp;&nbsp;•&nbsp;&nbsp; {marqueeText} &nbsp;&nbsp;•&nbsp;&nbsp; {marqueeText}
              </>
            ) : (
              <>
                {storeFreeShippingActive && storeFreeShippingMinValue > 0
                  ? `🚚 FRETE GRÁTIS ACIMA DE R$ ${storeFreeShippingMinValue.toFixed(2)}`
                  : storeFreeShippingActive
                    ? '🚚 FRETE GRÁTIS PARA TODO O BRASIL'
                    : '🚚 ENVIAMOS PARA TODO O BRASIL'}
                &nbsp;&nbsp;•&nbsp;&nbsp; 💳 PARCELE EM ATÉ 3X SEM JUROS &nbsp;&nbsp;•&nbsp;&nbsp; ⚡ PAGAMENTO RÁPIDO NO PIX &nbsp;&nbsp;•&nbsp;&nbsp; 🛡️ COMPRA 100% SEGURA &nbsp;&nbsp;•&nbsp;&nbsp; 🌸 {storeName.toUpperCase()}
                &nbsp;&nbsp;•&nbsp;&nbsp;
                {storeFreeShippingActive && storeFreeShippingMinValue > 0
                  ? `🚚 FRETE GRÁTIS ACIMA DE R$ ${storeFreeShippingMinValue.toFixed(2)}`
                  : storeFreeShippingActive
                    ? '🚚 FRETE GRÁTIS PARA TODO O BRASIL'
                    : '🚚 ENVIAMOS PARA TODO O BRASIL'}
                &nbsp;&nbsp;•&nbsp;&nbsp; 💳 PARCELE EM ATÉ 3X SEM JUROS &nbsp;&nbsp;•&nbsp;&nbsp; ⚡ PAGAMENTO RÁPIDO NO PIX &nbsp;&nbsp;•&nbsp;&nbsp; 🛡️ COMPRA 100% SEGURA
              </>
            )}
          </div>
        </div>
      )}

      {/* Commercial E-commerce Header (Overlay over full-bleed Hero at top, solid white on scroll) */}
      {(() => {
        const hasHero = banners.length > 0
        const overlayMode = hasHero && !isScrolled
        return (
          <header
            className={`${hasHero ? 'fixed top-0 inset-x-0' : 'sticky top-0'} z-40 transition-all duration-300 ${
              overlayMode
                ? 'bg-gradient-to-b from-black/60 via-black/30 to-transparent text-white border-b border-white/10'
                : 'bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border-b border-slate-200/80 dark:border-zinc-800 shadow-sm text-slate-900 dark:text-white'
            }`}
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
              {/* Logo */}
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory(null)
                  setOnlyOffers(false)
                  setSearch('')
                  window.scrollTo({ top: 0, behavior: 'smooth' })
                }}
                className="flex items-center gap-3 flex-shrink-0 text-left group"
              >
                {logoUrl ? (
                  <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                    <img
                      src={logoUrl}
                      alt={storeName}
                      className="h-9 sm:h-10 md:h-11 max-w-[110px] sm:max-w-[140px] object-contain flex-shrink-0 rounded-lg"
                    />
                    <div className={`h-6 w-px flex-shrink-0 ${overlayMode ? 'bg-white/30' : 'bg-slate-200 dark:bg-zinc-800'}`} />
                    <h1 className={`text-sm md:text-base font-black uppercase tracking-tight leading-none truncate ${
                      overlayMode ? 'text-white drop-shadow-sm' : 'text-slate-900 dark:text-white'
                    }`}>
                      {storeName}
                    </h1>
                  </div>
                ) : (
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-full bg-[var(--primary-color)] text-white font-extrabold text-sm flex items-center justify-center shadow-md">
                      {storeName.slice(0, 2).toUpperCase()}
                    </div>
                    <h1 className={`text-base md:text-lg font-black uppercase tracking-tight leading-none ${
                      overlayMode ? 'text-white drop-shadow-sm' : 'text-slate-900 dark:text-white'
                    }`}>
                      {storeName}
                    </h1>
                  </div>
                )}
              </button>

              {/* Desktop Center Search Bar */}
              <div className="hidden md:flex flex-1 max-w-xl relative">
                <input
                  type="text"
                  placeholder="O que você está procurando hoje?"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      document.getElementById('products-catalog')?.scrollIntoView({ behavior: 'smooth' })
                    }
                  }}
                  className={`w-full pl-4 pr-11 py-2.5 rounded-full text-xs focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] transition-all ${
                    overlayMode
                      ? 'bg-white/90 text-slate-800 placeholder:text-slate-500 border border-white/40 backdrop-blur-md shadow-sm focus:bg-white'
                      : 'border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 text-slate-800 dark:text-zinc-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-zinc-900'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => document.getElementById('products-catalog')?.scrollIntoView({ behavior: 'smooth' })}
                  className="absolute right-1.5 top-1.5 bottom-1.5 px-3 rounded-full bg-[var(--primary-color)] text-white flex items-center justify-center hover:opacity-90 transition-opacity"
                  aria-label="Buscar"
                >
                  <Search className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Right Actions: Support + Cart */}
              <div className="flex items-center gap-3 flex-shrink-0">
                {whatsappNumber && (
                  <a
                    href={`https://wa.me/${whatsappNumber.replace(/\D/g, '')}?text=${encodeURIComponent(`Olá! Estou na loja ${storeName} e preciso de ajuda.`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`hidden lg:flex items-center gap-2 text-xs transition-colors pr-2 border-r ${
                      overlayMode
                        ? 'text-white/95 hover:text-white border-white/25'
                        : 'text-slate-600 dark:text-zinc-300 hover:text-[var(--primary-color)] border-slate-200 dark:border-zinc-800'
                    }`}
                  >
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
                      overlayMode ? 'bg-white/20 backdrop-blur-sm' : 'bg-slate-100 dark:bg-zinc-800'
                    }`}>
                      <Phone className={`w-3.5 h-3.5 ${overlayMode ? 'text-white' : 'text-[var(--primary-color)]'}`} />
                    </div>
                    <div className="leading-tight">
                      <span className={`block text-[10px] font-medium ${overlayMode ? 'text-white/75' : 'text-slate-400'}`}>Atendimento</span>
                      <span className={`font-bold ${overlayMode ? 'text-white' : 'text-slate-800 dark:text-zinc-100'}`}>WhatsApp</span>
                    </div>
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => setCartOpen(true)}
                  className={`flex items-center gap-2.5 px-3.5 py-2 rounded-full transition-all active:scale-95 ${
                    overlayMode
                      ? 'bg-white/20 hover:bg-white/30 text-white backdrop-blur-md border border-white/25'
                      : 'bg-slate-100 hover:bg-slate-200/80 dark:bg-zinc-800 dark:hover:bg-zinc-700'
                  }`}
                >
                  <div className="relative">
                    <ShoppingBag className={`w-5 h-5 ${overlayMode ? 'text-white' : 'text-slate-800 dark:text-zinc-100'}`} />
                    {cartItemsCount > 0 && (
                      <span className="absolute -top-2 -right-2 bg-[var(--primary-color)] text-white font-black text-[9px] min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center shadow">
                        {cartItemsCount}
                      </span>
                    )}
                  </div>
                  <div className="hidden sm:block text-left leading-tight">
                    <span className={`block text-[9px] uppercase font-bold tracking-wider ${overlayMode ? 'text-white/80' : 'text-slate-400'}`}>Sacola</span>
                    <span className={`text-xs font-black ${overlayMode ? 'text-white' : 'text-slate-900 dark:text-white'}`}>
                      R$ {cartTotal.toFixed(2)}
                    </span>
                  </div>
                </button>
              </div>
            </div>

            {/* Mobile Search Bar */}
            <div className="md:hidden px-4 pb-2.5">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3.5 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="O que você está procurando hoje?"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className={`w-full pl-10 pr-4 py-2 rounded-full text-xs focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] ${
                    overlayMode
                      ? 'bg-white/90 text-slate-800 border border-white/40 backdrop-blur-md shadow-sm'
                      : 'border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-slate-800 dark:text-zinc-100'
                  }`}
                />
              </div>
            </div>

            {/* Horizontal Category Nav Bar */}
            <nav className={`border-t transition-colors ${
              overlayMode
                ? 'border-white/15 bg-black/15 backdrop-blur-xs'
                : 'border-slate-100 dark:border-zinc-800/80 bg-white dark:bg-zinc-900'
            }`}>
              <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center gap-6 overflow-x-auto scrollbar-none py-2 text-[11px] font-bold uppercase tracking-wider">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory(null)
                    setOnlyOffers(false)
                    document.getElementById('products-catalog')?.scrollIntoView({ behavior: 'smooth' })
                  }}
                  className={`whitespace-nowrap pb-0.5 border-b-2 transition-colors ${
                    selectedCategory === null && !onlyOffers
                      ? overlayMode
                        ? 'border-white text-white'
                        : 'border-[var(--primary-color)] text-[var(--primary-color)]'
                      : overlayMode
                        ? 'border-transparent text-white/80 hover:text-white'
                        : 'border-transparent text-slate-600 dark:text-zinc-300 hover:text-[var(--primary-color)]'
                  }`}
                >
                  Todos
                </button>
                {hasAnyOffer && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory(null)
                      setOnlyOffers(true)
                      document.getElementById('products-catalog')?.scrollIntoView({ behavior: 'smooth' })
                    }}
                    className={`whitespace-nowrap pb-0.5 border-b-2 transition-colors flex items-center gap-1 ${
                      onlyOffers
                        ? overlayMode
                          ? 'border-white text-white'
                          : 'border-[var(--primary-color)] text-[var(--primary-color)]'
                        : overlayMode
                          ? 'border-transparent text-pink-200 hover:text-white'
                          : 'border-transparent text-rose-600 dark:text-rose-400 hover:text-[var(--primary-color)]'
                    }`}
                  >
                    🔥 Ofertas
                  </button>
                )}
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setOnlyOffers(false)
                      setSelectedCategory(cat)
                      document.getElementById('products-catalog')?.scrollIntoView({ behavior: 'smooth' })
                    }}
                    className={`whitespace-nowrap pb-0.5 border-b-2 transition-colors ${
                      selectedCategory === cat && !onlyOffers
                        ? overlayMode
                          ? 'border-white text-white'
                          : 'border-[var(--primary-color)] text-[var(--primary-color)]'
                        : overlayMode
                          ? 'border-transparent text-white/85 hover:text-white'
                          : 'border-transparent text-slate-600 dark:text-zinc-300 hover:text-[var(--primary-color)]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </nav>
          </header>
        )
      })()}

      {/* Full-Bleed Hero Banner extending all the way to the top edge */}
      {banners.length > 0 && (
        <section className="relative w-full overflow-hidden bg-neutral-900 min-h-[440px] md:min-h-[560px] flex flex-col justify-between">
          <div className="relative flex-1 flex items-center min-h-[440px] md:min-h-[560px]">
            {banners.map((banner, index) => {
              const isActive = activeBannerIndex === index
              return (
                <div
                  key={index}
                  style={{
                    backgroundImage: banner.banner_url
                      ? `linear-gradient(90deg, rgba(0,0,0,0.62) 0%, rgba(0,0,0,0.28) 58%, rgba(0,0,0,0.12) 100%), url(${banner.banner_url})`
                      : `linear-gradient(110deg, var(--primary-color) 0%, #111111 100%)`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                  }}
                  className={`absolute inset-0 w-full h-full pt-36 md:pt-32 pb-12 px-4 sm:px-6 flex items-center transition-all duration-700 ease-in-out ${
                    isActive
                      ? 'opacity-100 z-10 scale-100'
                      : 'opacity-0 z-0 scale-105 pointer-events-none'
                  }`}
                >
                  <div className="max-w-7xl w-full mx-auto">
                    <div className="max-w-xl z-10 space-y-4 text-left">
                      <div className="inline-flex items-center gap-1.5 bg-white/20 backdrop-blur-sm text-[10px] uppercase font-black tracking-widest px-3.5 py-1 rounded-full border border-white/15 text-white">
                        <Sparkles className="w-3 h-3" /> Coleção em Destaque
                      </div>
                      <h2 className="text-3xl md:text-5xl font-black leading-tight tracking-tight text-white drop-shadow-sm">
                        {banner.title || storeName}
                      </h2>
                      {banner.subtitle && (
                        <p className="text-xs md:text-base text-white/95 font-medium leading-relaxed max-w-md drop-shadow-sm">
                          {banner.subtitle}
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          const target = document.getElementById('launch-products') || document.getElementById('products-catalog')
                          target?.scrollIntoView({ behavior: 'smooth' })
                        }}
                        className="inline-flex items-center gap-2 bg-white text-slate-900 hover:bg-slate-100 text-xs font-black tracking-wider uppercase px-7 py-3.5 rounded-full shadow-lg hover:scale-[1.03] active:scale-95 transition-all"
                      >
                        {banner.cta || 'Conferir Agora'} <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>

          {banners.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => setActiveBannerIndex((prev) => (prev - 1 + banners.length) % banners.length)}
                className="hidden md:flex absolute left-5 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/35 hover:bg-black/65 text-white items-center justify-center backdrop-blur-sm transition-all"
                aria-label="Banner anterior"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => setActiveBannerIndex((prev) => (prev + 1) % banners.length)}
                className="hidden md:flex absolute right-5 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/35 hover:bg-black/65 text-white items-center justify-center backdrop-blur-sm transition-all"
                aria-label="Próximo banner"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
              <div className="absolute bottom-5 left-0 right-0 z-20 flex justify-center gap-1.5">
                {banners.map((_, index) => (
                  <button
                    key={index}
                    type="button"
                    onClick={() => setActiveBannerIndex(index)}
                    className={`rounded-full transition-all duration-300 ${
                      activeBannerIndex === index ? 'bg-white w-7 h-2' : 'bg-white/45 w-2 h-2 hover:bg-white/75'
                    }`}
                    aria-label={`Ir para slide ${index + 1}`}
                  />
                ))}
              </div>
            </>
          )}
        </section>
      )}

      {/* Announcement Ticker right below Full-Bleed Hero */}
      {banners.length > 0 && (
        <div className="bg-neutral-950 text-[10px] md:text-[11px] text-white py-2 px-4 uppercase tracking-widest font-semibold text-center overflow-hidden whitespace-nowrap border-b border-white/10">
          <div className="inline-block animate-marquee">
            {marqueeText ? (
              <>
                {marqueeText} &nbsp;&nbsp;•&nbsp;&nbsp; {marqueeText} &nbsp;&nbsp;•&nbsp;&nbsp; {marqueeText} &nbsp;&nbsp;•&nbsp;&nbsp; {marqueeText}
              </>
            ) : (
              <>
                {storeFreeShippingActive && storeFreeShippingMinValue > 0
                  ? `🚚 FRETE GRÁTIS ACIMA DE R$ ${storeFreeShippingMinValue.toFixed(2)}`
                  : storeFreeShippingActive
                    ? '🚚 FRETE GRÁTIS PARA TODO O BRASIL'
                    : '🚚 ENVIAMOS PARA TODO O BRASIL'}
                &nbsp;&nbsp;•&nbsp;&nbsp; 💳 PARCELE EM ATÉ 3X SEM JUROS &nbsp;&nbsp;•&nbsp;&nbsp; ⚡ PAGAMENTO RÁPIDO NO PIX &nbsp;&nbsp;•&nbsp;&nbsp; 🛡️ COMPRA 100% SEGURA &nbsp;&nbsp;•&nbsp;&nbsp; 🌸 {storeName.toUpperCase()}
                &nbsp;&nbsp;•&nbsp;&nbsp;
                {storeFreeShippingActive && storeFreeShippingMinValue > 0
                  ? `🚚 FRETE GRÁTIS ACIMA DE R$ ${storeFreeShippingMinValue.toFixed(2)}`
                  : storeFreeShippingActive
                    ? '🚚 FRETE GRÁTIS PARA TODO O BRASIL'
                    : '🚚 ENVIAMOS PARA TODO O BRASIL'}
                &nbsp;&nbsp;•&nbsp;&nbsp; 💳 PARCELE EM ATÉ 3X SEM JUROS &nbsp;&nbsp;•&nbsp;&nbsp; ⚡ PAGAMENTO RÁPIDO NO PIX &nbsp;&nbsp;•&nbsp;&nbsp; 🛡️ COMPRA 100% SEGURA
              </>
            )}
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-10">

        {/* E-commerce Benefits Strip (4 Columns) */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 bg-white dark:bg-zinc-900 rounded-2xl border border-slate-200/70 dark:border-zinc-800 p-4 shadow-sm">
          <div className="flex items-center gap-3 px-2">
            <div className="w-10 h-10 rounded-xl bg-slate-50 dark:bg-zinc-950 flex items-center justify-center flex-shrink-0">
              <Truck className="w-5 h-5 text-[var(--primary-color)]" />
            </div>
            <div>
              <h4 className="text-xs font-extrabold text-slate-800 dark:text-white">Envio para todo Brasil</h4>
              <p className="text-[10px] text-slate-400">
                {storeFreeShippingActive && storeFreeShippingMinValue > 0
                  ? `Grátis acima de R$ ${storeFreeShippingMinValue.toFixed(2)}`
                  : storeFreeShippingActive
                    ? 'Frete Grátis ativo'
                    : 'Calcule direto na sacola'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 px-2 lg:border-l border-slate-100 dark:border-zinc-800">
            <div className="w-10 h-10 rounded-xl bg-slate-50 dark:bg-zinc-950 flex items-center justify-center flex-shrink-0">
              <CreditCard className="w-5 h-5 text-[var(--primary-color)]" />
            </div>
            <div>
              <h4 className="text-xs font-extrabold text-slate-800 dark:text-white">Pagamento Facilitado</h4>
              <p className="text-[10px] text-slate-400">PIX rápido e Cartões</p>
            </div>
          </div>
          <div className="flex items-center gap-3 px-2 lg:border-l border-slate-100 dark:border-zinc-800">
            <div className="w-10 h-10 rounded-xl bg-slate-50 dark:bg-zinc-950 flex items-center justify-center flex-shrink-0">
              <ShieldCheck className="w-5 h-5 text-[var(--primary-color)]" />
            </div>
            <div>
              <h4 className="text-xs font-extrabold text-slate-800 dark:text-white">Compra 100% Segura</h4>
              <p className="text-[10px] text-slate-400">Seus dados protegidos</p>
            </div>
          </div>
          <div className="flex items-center gap-3 px-2 lg:border-l border-slate-100 dark:border-zinc-800">
            <div className="w-10 h-10 rounded-xl bg-slate-50 dark:bg-zinc-950 flex items-center justify-center flex-shrink-0">
              <Phone className="w-5 h-5 text-[var(--primary-color)]" />
            </div>
            <div>
              <h4 className="text-xs font-extrabold text-slate-800 dark:text-white">Atendimento Direto</h4>
              <p className="text-[10px] text-slate-400">Suporte rápido no WhatsApp</p>
            </div>
          </div>
        </section>

        {/* Campaign Tag Highlighted Products */}
        {campaignProducts.length > 0 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-pink-100/40 pb-2">
              <h2 className="text-sm font-extrabold text-slate-800 dark:text-white flex items-center gap-2 uppercase tracking-wide">
                <Sparkles className="w-4.5 h-4.5 text-[var(--primary-color)]" />
                {activeBannerTag || 'Ofertas Selecionadas'}
              </h2>
              <span className="text-[9px] font-black text-[var(--primary-color)] bg-[var(--primary-color)]/10 px-2.5 py-1 rounded-full uppercase tracking-wider">
                DESTAQUES 🔥
              </span>
            </div>

            <div className="flex items-center gap-4 overflow-x-auto pb-4 -mx-4 px-4 scrollbar-none">
              {campaignProducts.map(prod => {
                return (
                  <div
                    key={prod.id}
                    onClick={() => openProductDetails(prod)}
                    className="w-48 bg-white dark:bg-zinc-900 rounded-[24px] border border-slate-100 dark:border-zinc-800/80 shadow-sm overflow-hidden flex flex-col flex-shrink-0 relative group hover:shadow-md transition-shadow duration-300 cursor-pointer"
                  >
                    {/* Badge */}
                    <div className="absolute top-3 left-3 z-10 flex flex-col gap-1">
                      {prod.is_launch && (
                        <div className="bg-amber-500 text-white text-[9px] font-extrabold px-2.5 py-0.5 rounded-full shadow-sm">
                          LANÇAMENTO 🚀
                        </div>
                      )}
                      {prod.promotional_price && prod.promotional_price > 0 && (
                        <div className="bg-[var(--primary-color)] text-white text-[9px] font-extrabold px-2.5 py-0.5 rounded-full shadow-sm">
                          {Math.round((1 - prod.promotional_price / prod.sale_price) * 100)}% OFF
                        </div>
                      )}
                      {prod.has_free_shipping && (
                        <div className="bg-emerald-600 text-white text-[9px] font-extrabold px-2.5 py-0.5 rounded-full shadow-sm">
                          FRETE GRÁTIS
                        </div>
                      )}
                    </div>

                    <div className="aspect-square bg-slate-50 dark:bg-zinc-950 relative flex items-center justify-center text-slate-300 border-b border-slate-50 dark:border-zinc-950 overflow-hidden">
                      {prod.image_url ? (
                        <img
                          src={prod.image_url}
                          alt={prod.name}
                          className={`w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 ${prod.quantity_in_stock <= 0 ? 'opacity-40 grayscale' : ''}`}
                        />
                      ) : (
                        <span className="text-[10px] text-slate-400 font-extrabold uppercase bg-rose-50 dark:bg-zinc-900 w-full h-full flex items-center justify-center">
                          {prod.name.slice(0, 3)}
                        </span>
                      )}
                      {prod.quantity_in_stock <= 0 && (
                        <div className="absolute inset-0 bg-black/40 backdrop-blur-[1px] flex items-center justify-center">
                          <span className="bg-white/95 dark:bg-zinc-900/95 text-slate-800 dark:text-white text-[10px] font-black tracking-widest px-3.5 py-1.5 rounded-full shadow-md uppercase">
                            Esgotado
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                      <div>
                        <span className="text-[9px] font-bold text-[var(--primary-color)] uppercase tracking-wider block">
                          {prod.brand || 'Exclusivo'}
                        </span>
                        <h3 className="text-xs font-bold text-slate-700 dark:text-zinc-200 mt-0.5 line-clamp-2 leading-tight h-8">
                          {prod.name}
                        </h3>
                      </div>

                      <div className="space-y-3 pt-2">
                        <div className="flex flex-col">
                          {prod.promotional_price && prod.promotional_price > 0 ? (
                            <>
                              <span className="text-[10px] text-slate-400 line-through">
                                R$ {prod.sale_price.toFixed(2)}
                              </span>
                              <span className="text-sm font-black text-slate-900 dark:text-white">
                                R$ {prod.promotional_price.toFixed(2)}
                              </span>
                            </>
                          ) : (
                            <span className="text-sm font-black text-slate-900 dark:text-white">
                              R$ {prod.sale_price.toFixed(2)}
                            </span>
                          )}
                        </div>
                        {prod.quantity_in_stock <= 0 ? (
                          <button
                            disabled
                            className="w-full py-2.5 rounded-xl bg-slate-200 dark:bg-zinc-800 text-slate-400 dark:text-zinc-500 font-extrabold text-[10px] uppercase cursor-not-allowed"
                          >
                            ESGOTADO
                          </button>
                        ) : (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              openProductDetails(prod);
                            }}
                            className="w-full py-2.5 rounded-xl bg-[var(--accent-color)] hover:opacity-95 text-white font-extrabold text-[10px] uppercase transition-all active:scale-[0.97] shadow-sm shadow-[var(--accent-color)]/10"
                          >
                            COMPRAR AGORA
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Novidades e Lançamentos */}
        {launchProducts.length > 0 && (
          <div id="launch-products" className="space-y-4 scroll-mt-28">
            <div className="flex items-center justify-between border-b border-pink-100/40 pb-2">
              <h2 className="text-sm font-extrabold text-slate-800 dark:text-white flex items-center gap-2 uppercase tracking-wide">
                <Sparkles className="w-4.5 h-4.5 text-amber-500" />
                Novidades e Lançamentos 🚀
              </h2>
              <span className="text-[9px] font-black text-amber-600 bg-amber-500/10 px-2.5 py-1 rounded-full uppercase tracking-wider">
                LANÇAMENTOS
              </span>
            </div>

            <div className="flex items-center gap-4 overflow-x-auto pb-4 -mx-4 px-4 scrollbar-none">
              {launchProducts.map(prod => {
                return (
                  <div
                    key={prod.id}
                    onClick={() => openProductDetails(prod)}
                    className="w-48 bg-white dark:bg-zinc-900 rounded-[24px] border border-slate-100 dark:border-zinc-800/80 shadow-sm overflow-hidden flex flex-col flex-shrink-0 relative group hover:shadow-md transition-shadow duration-300 cursor-pointer"
                  >
                    {/* Badge */}
                    <div className="absolute top-3 left-3 z-10 flex flex-col gap-1">
                      <div className="bg-amber-500 text-white text-[9px] font-extrabold px-2.5 py-0.5 rounded-full shadow-sm">
                        LANÇAMENTO 🚀
                      </div>
                      {prod.promotional_price && prod.promotional_price > 0 && (
                        <div className="bg-[var(--primary-color)] text-white text-[9px] font-extrabold px-2.5 py-0.5 rounded-full shadow-sm">
                          {Math.round((1 - prod.promotional_price / prod.sale_price) * 100)}% OFF
                        </div>
                      )}
                      {prod.has_free_shipping && (
                        <div className="bg-emerald-600 text-white text-[9px] font-extrabold px-2.5 py-0.5 rounded-full shadow-sm">
                          FRETE GRÁTIS
                        </div>
                      )}
                    </div>

                    <div className="aspect-square bg-slate-50 dark:bg-zinc-950 relative flex items-center justify-center text-slate-350 border-b border-slate-50 dark:border-zinc-950 overflow-hidden">
                      {prod.image_url ? (
                        <img
                          src={prod.image_url}
                          alt={prod.name}
                          className={`w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 ${prod.quantity_in_stock <= 0 ? 'opacity-40 grayscale' : ''}`}
                        />
                      ) : (
                        <span className="text-[10px] text-slate-400 font-extrabold uppercase bg-rose-50 dark:bg-zinc-900 w-full h-full flex items-center justify-center">
                          {prod.name.slice(0, 3)}
                        </span>
                      )}
                      {prod.quantity_in_stock <= 0 && (
                        <div className="absolute inset-0 bg-black/40 backdrop-blur-[1px] flex items-center justify-center">
                          <span className="bg-white/95 dark:bg-zinc-900/95 text-slate-800 dark:text-white text-[10px] font-black tracking-widest px-3.5 py-1.5 rounded-full shadow-md uppercase">
                            Esgotado
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                      <div>
                        <span className="text-[9px] font-bold text-[var(--primary-color)] uppercase tracking-wider block">
                          {prod.brand || 'Exclusivo'}
                        </span>
                        <h3 className="text-xs font-bold text-slate-700 dark:text-zinc-200 mt-0.5 line-clamp-2 leading-tight h-8">
                          {prod.name}
                        </h3>
                      </div>

                      <div className="space-y-3 pt-2">
                        <div className="flex flex-col">
                          {prod.promotional_price && prod.promotional_price > 0 ? (
                            <>
                              <span className="text-[10px] text-slate-400 line-through">
                                R$ {prod.sale_price.toFixed(2)}
                              </span>
                              <span className="text-sm font-black text-slate-900 dark:text-white">
                                R$ {prod.promotional_price.toFixed(2)}
                              </span>
                            </>
                          ) : (
                            <span className="text-sm font-black text-slate-900 dark:text-white">
                              R$ {prod.sale_price.toFixed(2)}
                            </span>
                          )}
                        </div>
                        {prod.quantity_in_stock <= 0 ? (
                          <button
                            disabled
                            className="w-full py-2.5 rounded-xl bg-slate-200 dark:bg-zinc-800 text-slate-400 dark:text-zinc-500 font-extrabold text-[10px] uppercase cursor-not-allowed"
                          >
                            ESGOTADO
                          </button>
                        ) : (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              openProductDetails(prod);
                            }}
                            className="w-full py-2.5 rounded-xl bg-[var(--accent-color)] hover:opacity-95 text-white font-extrabold text-[10px] uppercase transition-all active:scale-[0.97] shadow-sm shadow-[var(--accent-color)]/10"
                          >
                            COMPRAR AGORA
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Marketing Section: YouTube Shorts / Reels (Vertical 9:16 Shoppable Cards) */}
        {marketingReels.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-zinc-800 pb-3">
              <div>
                <h2 className="text-lg md:text-xl font-black text-slate-900 dark:text-white uppercase tracking-tight flex items-center gap-2">
                  <Play className="w-5 h-5 text-[var(--primary-color)] fill-[var(--primary-color)]" />
                  {marketingReelsTitle}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">Toque em um vídeo para assistir em tela cheia</p>
              </div>
              <span className="text-[10px] font-black text-[var(--primary-color)] bg-[var(--primary-color)]/10 px-3 py-1 rounded-full uppercase tracking-wider">
                SHORTS · REELS
              </span>
            </div>

            <div className="flex items-stretch gap-4 overflow-x-auto pb-3 -mx-4 px-4 sm:mx-0 sm:px-0 scrollbar-none">
              {marketingReels.map((reel, idx) => {
                const linkedProd = reel.product_id ? products.find((p) => p.id === reel.product_id) : null
                const linkedPrice = linkedProd
                  ? linkedProd.promotional_price && linkedProd.promotional_price > 0
                    ? linkedProd.promotional_price
                    : linkedProd.sale_price
                  : null
                return (
                  <button
                    key={reel.id}
                    type="button"
                    onClick={() => setActiveReelIndex(idx)}
                    className="relative w-44 sm:w-52 aspect-[9/16] rounded-2xl overflow-hidden bg-neutral-950 flex-shrink-0 group shadow-md hover:shadow-xl transition-all text-left border border-slate-200/60 dark:border-zinc-800"
                  >
                    <img
                      src={getYouTubeThumbnailUrl(reel.video_id)}
                      alt={reel.title || 'Vídeo'}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-black/20" />

                    {/* Play Badge */}
                    <div className="absolute inset-0 flex items-center justify-center">
                      <div className="w-12 h-12 rounded-full bg-white/25 backdrop-blur-md border border-white/40 flex items-center justify-center group-hover:scale-110 transition-transform shadow-lg">
                        <Play className="w-5 h-5 text-white fill-white ml-0.5" />
                      </div>
                    </div>

                    {/* Top Pill */}
                    <span className="absolute top-3 left-3 px-2 py-0.5 rounded-full bg-black/55 backdrop-blur-sm text-[9px] font-black uppercase tracking-wider text-white">
                      REELS
                    </span>

                    {/* Bottom Info + Shoppable Product */}
                    <div className="absolute bottom-3 inset-x-3 space-y-2">
                      {reel.title && (
                        <p className="text-xs font-extrabold text-white line-clamp-2 drop-shadow">
                          {reel.title}
                        </p>
                      )}
                      {linkedProd && linkedPrice !== null && (
                        <div className="p-2 rounded-xl bg-white/95 dark:bg-zinc-900/95 backdrop-blur-sm flex items-center gap-2 shadow">
                          {linkedProd.image_url && (
                            <img
                              src={linkedProd.image_url}
                              alt={linkedProd.name}
                              className="w-8 h-8 rounded-lg object-cover flex-shrink-0"
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="text-[10px] font-bold text-slate-800 dark:text-zinc-100 truncate">
                              {linkedProd.name}
                            </p>
                            <p className="text-[10px] font-black text-[var(--primary-color)]">
                              R$ {linkedPrice.toFixed(2)}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  </button>
                )
              })}
            </div>
          </section>
        )}

        {/* Regular Catalog Section */}
        <div id="products-catalog" className="space-y-6">

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-slate-200/80 dark:border-zinc-800 pb-3">
            <div>
              <h2 className="text-lg md:text-xl font-black text-slate-900 dark:text-white uppercase tracking-tight">
                {onlyOffers
                  ? 'Seleção de Ofertas 🔥'
                  : selectedCategory
                    ? selectedCategory
                    : 'Nosso Catálogo'}
              </h2>
              <p className="text-xs text-slate-400 dark:text-zinc-500 mt-0.5">
                {filteredProducts.length} produto{filteredProducts.length === 1 ? '' : 's'} encontrado{filteredProducts.length === 1 ? '' : 's'}
              </p>
            </div>
            {(selectedCategory || onlyOffers || search) && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory(null)
                  setOnlyOffers(false)
                  setSearch('')
                }}
                className="text-xs font-bold text-[var(--primary-color)] hover:underline w-fit"
              >
                Limpar filtros
              </button>
            )}
          </div>

          {/* Products Grid (Fikbella Commercial Cards) */}
          {filteredProducts.length === 0 ? (
            <div className="text-center py-20 bg-white dark:bg-zinc-900 rounded-2xl border border-slate-200/70 dark:border-zinc-800 p-8 shadow-sm">
              <ShoppingBag className="w-12 h-12 text-slate-300 dark:text-zinc-700 mx-auto mb-3" />
              <h3 className="text-sm font-bold text-slate-700 dark:text-zinc-300">Nenhum produto encontrado</h3>
              <p className="text-xs text-slate-400 mt-1">Tente ajustar sua busca ou escolha outra categoria.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-5">
              {filteredProducts.map(prod => {
                const effectivePrice = (prod.promotional_price && prod.promotional_price > 0) ? prod.promotional_price : prod.sale_price
                const discountPct = (prod.promotional_price && prod.promotional_price > 0 && prod.sale_price > 0)
                  ? Math.round((1 - prod.promotional_price / prod.sale_price) * 100)
                  : 0
                return (
                  <div
                    key={prod.id}
                    onClick={() => openProductDetails(prod)}
                    className="bg-white dark:bg-zinc-900 rounded-2xl border border-slate-200/70 dark:border-zinc-800 shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 overflow-hidden flex flex-col group relative cursor-pointer"
                  >
                    {/* Badges */}
                    <div className="absolute top-3 left-3 z-10 flex flex-col gap-1">
                      {discountPct > 0 && (
                        <div className="bg-[var(--primary-color)] text-white text-[9px] font-black tracking-wider px-2.5 py-0.5 rounded-full shadow-sm">
                          -{discountPct}%
                        </div>
                      )}
                      {prod.is_launch && (
                        <div className="bg-neutral-900 text-white text-[8px] font-black tracking-widest px-2.5 py-0.5 rounded-full shadow-sm uppercase">
                          Novidade
                        </div>
                      )}
                      {prod.has_free_shipping && (
                        <div className="bg-emerald-600 text-white text-[8px] font-black tracking-widest px-2.5 py-0.5 rounded-full shadow-sm uppercase">
                          Frete Grátis
                        </div>
                      )}
                    </div>

                    <div className="aspect-square bg-white dark:bg-zinc-950 relative flex items-center justify-center text-slate-300 border-b border-slate-100 dark:border-zinc-800 overflow-hidden">
                      {prod.image_url ? (
                        <img
                          src={prod.image_url}
                          alt={prod.name}
                          className={`w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 ${prod.quantity_in_stock <= 0 ? 'opacity-40 grayscale' : ''}`}
                        />
                      ) : (
                        <span className="text-[11px] text-slate-400 font-extrabold uppercase bg-slate-50 dark:bg-zinc-900 w-full h-full flex items-center justify-center">
                          {prod.name.slice(0, 3)}
                        </span>
                      )}
                      {prod.quantity_in_stock <= 0 && (
                        <div className="absolute inset-0 bg-black/40 backdrop-blur-[1px] flex items-center justify-center">
                          <span className="bg-white/95 dark:bg-zinc-900/95 text-slate-800 dark:text-white text-[10px] font-black tracking-widest px-3.5 py-1.5 rounded-full shadow-md uppercase">
                            Esgotado
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                      <div>
                        <span className="text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-wider block">
                          {prod.brand || storeName}
                        </span>
                        <h3 className="text-xs md:text-[13px] font-bold text-slate-800 dark:text-zinc-100 mt-1 line-clamp-2 leading-snug min-h-[2.25rem]">
                          {prod.name}
                        </h3>
                      </div>

                      <div className="pt-1 space-y-2.5">
                        <div>
                          {prod.promotional_price && prod.promotional_price > 0 ? (
                            <span className="text-[11px] text-slate-400 line-through block">
                              De R$ {prod.sale_price.toFixed(2)}
                            </span>
                          ) : (
                            <span className="text-[11px] text-transparent select-none block">·</span>
                          )}
                          <span className="text-base md:text-lg font-black text-slate-900 dark:text-white leading-tight block">
                            R$ {effectivePrice.toFixed(2)}
                          </span>
                          <span className="text-[10px] text-slate-500 dark:text-zinc-400 block mt-0.5">
                            ou 3x de R$ {(effectivePrice / 3).toFixed(2)} sem juros
                          </span>
                        </div>

                        {prod.quantity_in_stock <= 0 ? (
                          <button
                            disabled
                            className="w-full py-2.5 rounded-xl bg-slate-200 dark:bg-zinc-800 text-slate-400 dark:text-zinc-500 font-extrabold text-[11px] uppercase cursor-not-allowed"
                          >
                            ESGOTADO
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              openProductDetails(prod)
                            }}
                            className="w-full py-2.5 rounded-xl bg-[var(--accent-color)] hover:opacity-95 text-white font-extrabold text-[11px] uppercase tracking-wider transition-all active:scale-[0.98] shadow-sm"
                          >
                            COMPRAR
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Promotional Pill Banner ("SELEÇÃO DE OFERTAS — CONFIRA", Fikbella Style) */}
        <section className="pt-4">
          <div
            style={{
              background: `linear-gradient(90deg, #0a0a0a 0%, #0a0a0a 52%, var(--primary-color) 58%, var(--primary-color) 100%)`
            }}
            className="w-full rounded-full px-6 md:px-12 py-4 md:py-5 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-lg"
          >
            <div className="text-center sm:text-left">
              <span className="text-lg md:text-2xl font-black tracking-tight text-white uppercase">
                SELEÇÃO DE <span className="font-extrabold text-white/90">OFERTAS</span>
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory(null)
                setOnlyOffers(hasAnyOffer)
                document.getElementById('products-catalog')?.scrollIntoView({ behavior: 'smooth' })
              }}
              className="px-10 py-2.5 rounded-full bg-neutral-950 hover:bg-black text-white text-xs md:text-sm font-black uppercase tracking-widest transition-transform hover:scale-105 active:scale-95 shadow-md"
            >
              CONFIRA
            </button>
          </div>
        </section>

      </main>

      {/* Rich 4-Column Commercial Footer (Fikbella Style) */}
      <footer className="mt-16 bg-white dark:bg-zinc-900 border-t border-slate-200/80 dark:border-zinc-800 text-slate-700 dark:text-zinc-300">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 text-xs">
          {/* Col 1: Institucional */}
          <div className="space-y-2.5">
            <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-900 dark:text-white mb-3">
              Institucional
            </h4>
            {[
              {
                label: 'Sobre a empresa',
                content: `${storeName}${companyName ? ` (${companyName})` : ''} é a sua loja online de beleza e cosméticos selecionados. Trabalhamos com produtos de qualidade e atendimento próximo pelo WhatsApp.`
              },
              {
                label: 'Como comprar',
                content: '1. Escolha seus produtos favoritos e clique em COMPRAR.\n2. Abra sua sacola, informe seu CEP para calcular o frete e preencha seus dados.\n3. Finalize o pagamento com segurança via PIX ou Cartão (ou confirme pelo WhatsApp).'
              },
              {
                label: 'Segurança',
                content: 'Nosso ambiente utiliza criptografia SSL e processadores de pagamento certificados. Seus dados pessoais e financeiros ficam 100% protegidos.'
              },
              {
                label: 'Envio e Frete',
                content: 'Enviamos para todo o Brasil via Correios e transportadoras parceiras (Melhor Envio), com cálculo de prazo e valor direto na sacola antes de finalizar o pedido.'
              },
              {
                label: 'Política de Privacidade',
                content: 'Seus dados (nome, telefone, CPF e endereço) são utilizados exclusivamente para processar seu pedido, emitir o pagamento e enviar sua compra com segurança.'
              },
              {
                label: 'Trocas e devoluções',
                content: 'Precisa trocar ou devolver algum item? Entre em contato com nosso atendimento pelo WhatsApp em até 7 dias após o recebimento que ajudaremos rapidamente.'
              }
            ].map((link) => (
              <button
                key={link.label}
                type="button"
                onClick={() => setInfoModal({ title: link.label, content: link.content })}
                className="block text-left text-slate-600 dark:text-zinc-400 hover:text-[var(--primary-color)] font-medium transition-colors"
              >
                {link.label}
              </button>
            ))}
          </div>

          {/* Col 2: Contato & Redes */}
          <div className="space-y-3.5">
            <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-900 dark:text-white mb-3">
              Atendimento
            </h4>
            {whatsappNumber ? (
              <a
                href={`https://wa.me/${whatsappNumber.replace(/\D/g, '')}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2.5 text-slate-700 dark:text-zinc-200 hover:text-[var(--primary-color)] font-semibold transition-colors"
              >
                <Phone className="w-4 h-4 text-slate-500 flex-shrink-0" />
                <span>{whatsappNumber}</span>
              </a>
            ) : (
              <div className="flex items-center gap-2.5 text-slate-500">
                <Phone className="w-4 h-4 flex-shrink-0" />
                <span>Atendimento Online</span>
              </div>
            )}

            {storeInstagram && (
              <a
                href={`https://instagram.com/${storeInstagram.replace(/^@/, '')}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2.5 text-slate-700 dark:text-zinc-200 hover:text-[var(--primary-color)] font-semibold transition-colors"
              >
                <svg className="w-4 h-4 text-slate-500 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                  <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                  <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
                </svg>
                <span>@{storeInstagram.replace(/^@/, '')}</span>
              </a>
            )}

            <div className="flex items-center gap-2.5 text-slate-500">
              <Mail className="w-4 h-4 flex-shrink-0" />
              <span>Suporte direto via WhatsApp</span>
            </div>
          </div>

          {/* Col 3: Loja Online & Horário */}
          <div className="space-y-3.5">
            <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-900 dark:text-white mb-3">
              Loja Online
            </h4>
            <div className="flex items-start gap-2.5 text-slate-600 dark:text-zinc-400">
              <Clock className="w-4 h-4 text-slate-500 mt-0.5 flex-shrink-0" />
              <div className="space-y-0.5">
                <p className="font-bold text-slate-800 dark:text-zinc-200">Horário de Atendimento</p>
                <p>Segunda a Sexta das 9h às 18h</p>
                <p>Sábado das 9h às 13h</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5 text-slate-600 dark:text-zinc-400">
              <MapPin className="w-4 h-4 text-slate-500 mt-0.5 flex-shrink-0" />
              <div>
                <p className="font-bold text-slate-800 dark:text-zinc-200">{storeName}</p>
                <p>
                  Envio para todo o Brasil
                  {storeOriginPostalCode.length === 8 ? ` · CEP origem ${formatPostalCode(storeOriginPostalCode)}` : ''}
                </p>
              </div>
            </div>
          </div>

          {/* Col 4: Formas de Pagamento & Selo Loja Protegida */}
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <span className="block text-[10px] font-bold text-slate-400 uppercase">À Vista</span>
                <div className="flex flex-wrap gap-1.5">
                  <span className="px-2.5 py-1 rounded border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 text-[10px] font-black text-teal-600">
                    PIX
                  </span>
                  <span className="px-2 py-1 rounded border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 text-[10px] font-bold text-slate-600 dark:text-zinc-300">
                    Boleto
                  </span>
                </div>
              </div>
              <div className="space-y-1.5">
                <span className="block text-[10px] font-bold text-slate-400 uppercase">Parcelado</span>
                <div className="flex flex-wrap gap-1.5">
                  <span className="px-2 py-1 rounded border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 text-[10px] font-black text-blue-700 dark:text-blue-400">
                    VISA
                  </span>
                  <span className="px-2 py-1 rounded border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 text-[10px] font-black text-rose-600">
                    Master
                  </span>
                  <span className="px-2 py-1 rounded border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 text-[10px] font-black text-amber-600">
                    Elo
                  </span>
                </div>
              </div>
            </div>

            {/* Selo Loja Protegida */}
            <div className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-neutral-950 text-white border border-amber-500/40 shadow-md">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-amber-400 to-amber-600 flex items-center justify-center text-neutral-950 flex-shrink-0">
                <Lock className="w-4 h-4" />
              </div>
              <div className="leading-tight">
                <span className="block text-[11px] font-black tracking-wider uppercase text-amber-400">
                  LOJA PROTEGIDA
                </span>
                <span className="block text-[9px] text-white/75">
                  Ambiente 100% seguro SSL
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Legal Strip (Fikbella Style) */}
        <div className="border-t border-slate-200/80 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/60">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 text-[11px] text-slate-500 dark:text-zinc-400 leading-relaxed">
            <div className="space-y-0.5 max-w-3xl">
              <p className="font-bold text-slate-700 dark:text-zinc-200">
                {storeName} — beleza que encanta, cuidado que faz bem!
              </p>
              {(companyName || cnpj) && (
                <p>
                  {companyName}{companyName && cnpj ? ' · ' : ''}{cnpj ? `CNPJ: ${cnpj}` : ''}
                </p>
              )}
              <p className="text-[10px] opacity-80">
                Cupons de desconto não cumulativos com outras promoções do site. Preços e promoções exclusivas para compras realizadas pela loja online.
              </p>
              <p className="text-[10px] pt-1 font-medium">
                Copyright © {new Date().getFullYear()} - {storeName}. Todos os direitos reservados.
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-zinc-300 flex-shrink-0">
              <span>Tecnologia Mimus 🌸</span>
            </div>
          </div>
        </div>
      </footer>

      {/* Vertical Reels / Shorts Video Player Modal */}
      {activeReelIndex !== null && marketingReels[activeReelIndex] && (() => {
        const currentReel = marketingReels[activeReelIndex]
        const linkedProd = currentReel.product_id ? products.find((p) => p.id === currentReel.product_id) : null
        const linkedPrice = linkedProd
          ? linkedProd.promotional_price && linkedProd.promotional_price > 0
            ? linkedProd.promotional_price
            : linkedProd.sale_price
          : null

        return (
          <div
            onClick={() => setActiveReelIndex(null)}
            className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-150"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-[380px] flex flex-col gap-3"
            >
              {/* Top Close Bar */}
              <div className="flex items-center justify-between text-white px-1">
                <span className="text-xs font-extrabold truncate pr-4">
                  {currentReel.title || `${storeName} · Reels`}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveReelIndex(null)}
                  className="p-2 rounded-full bg-white/15 hover:bg-white/25 text-white transition-colors"
                  aria-label="Fechar vídeo"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* 9:16 YouTube Embed */}
              <div className="relative w-full aspect-[9/16] rounded-3xl overflow-hidden bg-black shadow-2xl border border-white/15">
                <iframe
                  key={currentReel.video_id}
                  src={getYouTubeEmbedUrl(currentReel.video_id)}
                  title={currentReel.title || 'YouTube Reel'}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                  className="w-full h-full border-0"
                />

                {marketingReels.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setActiveReelIndex((activeReelIndex - 1 + marketingReels.length) % marketingReels.length)}
                      className="absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center"
                      aria-label="Vídeo anterior"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveReelIndex((activeReelIndex + 1) % marketingReels.length)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center"
                      aria-label="Próximo vídeo"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </>
                )}
              </div>

              {/* Linked Shoppable Product Bar */}
              {linkedProd && linkedPrice !== null && (
                <div className="p-3 rounded-2xl bg-white dark:bg-zinc-900 flex items-center justify-between gap-3 shadow-xl">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {linkedProd.image_url && (
                      <img
                        src={linkedProd.image_url}
                        alt={linkedProd.name}
                        className="w-11 h-11 rounded-xl object-cover flex-shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {linkedProd.name}
                      </p>
                      <p className="text-sm font-black text-[var(--primary-color)]">
                        R$ {linkedPrice.toFixed(2)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveReelIndex(null)
                      openProductDetails(linkedProd)
                    }}
                    style={{ backgroundColor: accentColor }}
                    className="px-4 py-2.5 rounded-xl text-white font-extrabold text-[11px] uppercase tracking-wider flex-shrink-0 hover:opacity-95"
                  >
                    Ver Produto
                  </button>
                </div>
              )}
            </div>
          </div>
        )
      })()}

      {/* Institutional Info Modal */}
      {infoModal && (
        <div
          onClick={() => setInfoModal(null)}
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-zinc-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 dark:border-zinc-800 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-zinc-800 pb-3">
              <h3 className="text-sm font-black uppercase text-slate-900 dark:text-white">
                {infoModal.title}
              </h3>
              <button
                type="button"
                onClick={() => setInfoModal(null)}
                className="p-1 rounded-full hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-zinc-300 leading-relaxed whitespace-pre-line">
              {infoModal.content}
            </p>
            <button
              type="button"
              onClick={() => setInfoModal(null)}
              className="w-full py-2.5 rounded-xl bg-[var(--primary-color)] text-white text-xs font-bold"
            >
              Entendi
            </button>
          </div>
        </div>
      )}

      {/* Floating Cart Drawer Indicator */}
      {cartItemsCount > 0 && !cartOpen && (
        <div className="fixed bottom-6 left-4 right-4 z-40 max-w-lg mx-auto animate-bounce-short">
          <button
            onClick={() => setCartOpen(true)}
            className="w-full bg-slate-900 hover:bg-black dark:bg-zinc-900 dark:hover:bg-zinc-950 text-white px-6 py-4 rounded-2xl flex items-center justify-between shadow-2xl transition-all"
          >
            <div className="flex items-center gap-2.5">
              <span className="bg-[var(--accent-color)] text-white text-[9px] font-black px-2 py-1 rounded-md">
                {cartItemsCount}
              </span>
              <span className="text-xs font-bold">Ver sacola de compras</span>
            </div>
            <div className="flex items-center gap-1 font-extrabold text-sm">
              R$ {cartTotal.toFixed(2)} <ChevronRight className="w-4 h-4" />
            </div>
          </button>
        </div>
      )}

      {/* Cart Drawer Modal */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex justify-end">
          <div className="bg-white dark:bg-zinc-900 w-full max-w-md h-full flex flex-col shadow-2xl animate-in slide-in-from-right duration-250">

            {/* Drawer Header */}
            <div className="p-5 border-b border-slate-100 dark:border-zinc-800 flex items-center justify-between bg-slate-50 dark:bg-zinc-950">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-5 h-5 text-[var(--primary-color)]" />
                <h2 className="text-sm font-bold text-slate-800 dark:text-white">Minha Sacola</h2>
              </div>
              <button
                onClick={() => setCartOpen(false)}
                className="p-1 rounded-full hover:bg-slate-200 dark:hover:bg-zinc-850 text-slate-400 hover:text-slate-600 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Drawer Body (Online Checkout Payment View OR Cart Items list) */}
            <div className="flex-1 overflow-y-auto p-5 space-y-6">
              {activeCheckout ? (
                <div className="space-y-5 py-2 animate-in fade-in duration-200">
                  {activeCheckout.paid ? (
                    <div className="p-6 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 text-center space-y-3">
                      <div className="w-14 h-14 rounded-full bg-emerald-600 text-white flex items-center justify-center mx-auto shadow-lg">
                        <Check className="w-8 h-8" />
                      </div>
                      <h3 className="text-lg font-black text-emerald-700 dark:text-emerald-300">
                        Pagamento Confirmado! 🎉
                      </h3>
                      <p className="text-xs text-emerald-700/80 dark:text-emerald-300/80 leading-relaxed">
                        Recebemos o pagamento do pedido <strong>#{activeCheckout.saleId.slice(0, 8).toUpperCase()}</strong> no valor de <strong>R$ {activeCheckout.total.toFixed(2)}</strong>. A loja já está preparando seu envio!
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveCheckout(null)
                          setCartOpen(false)
                        }}
                        className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold"
                      >
                        Voltar para a Loja
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="text-center space-y-1">
                        <span className="inline-block px-3 py-1 rounded-full bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 text-[10px] font-black uppercase tracking-wider border border-amber-200 dark:border-amber-900/40">
                          Pedido #{activeCheckout.saleId.slice(0, 8).toUpperCase()} · Aguardando Pagamento
                        </span>
                        <h3 className="text-xl font-black text-slate-900 dark:text-white pt-1">
                          R$ {activeCheckout.total.toFixed(2)}
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                          Pagamento processado com segurança via <strong>{activeCheckout.provider === 'asaas' ? 'Asaas' : 'Mercado Pago'}</strong>
                        </p>
                      </div>

                      {activeCheckout.pixQrCode && (
                        <div className="p-4 rounded-2xl bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 flex flex-col items-center gap-3 shadow-sm">
                          <img
                            src={
                              activeCheckout.pixQrCode.startsWith('data:')
                                ? activeCheckout.pixQrCode
                                : `data:image/png;base64,${activeCheckout.pixQrCode}`
                            }
                            alt="QR Code PIX"
                            className="w-48 h-48 rounded-xl border border-slate-100 p-2 bg-white"
                          />
                          {activeCheckout.pixCopyPaste && (
                            <div className="w-full space-y-2">
                              <span className="block text-[10px] font-bold text-slate-400 uppercase text-center">
                                PIX Copia e Cola
                              </span>
                              <div className="flex gap-2">
                                <input
                                  type="text"
                                  readOnly
                                  value={activeCheckout.pixCopyPaste}
                                  className="flex-1 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 font-mono text-[10px] select-all"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard.writeText(activeCheckout.pixCopyPaste || '')
                                    setCopiedPix(true)
                                    setTimeout(() => setCopiedPix(false), 2500)
                                  }}
                                  className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-black text-white text-[10px] font-bold flex items-center gap-1 flex-shrink-0"
                                >
                                  {copiedPix ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                                  {copiedPix ? 'Copiado!' : 'Copiar'}
                                </button>
                              </div>
                            </div>
                          )}
                          <div className="flex items-center gap-1.5 text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                            <Loader2 className="w-3 h-3 animate-spin" />
                            <span>Verificando pagamento automaticamente...</span>
                          </div>
                        </div>
                      )}

                      {activeCheckout.invoiceUrl && (
                        <a
                          href={activeCheckout.invoiceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full py-3.5 px-4 rounded-xl bg-[var(--primary-color)] hover:opacity-95 text-white font-extrabold text-xs flex items-center justify-center gap-2 shadow-lg transition-all"
                        >
                          <ExternalLink className="w-4 h-4" />
                          {activeCheckout.pixQrCode ? 'Abrir Fatura / Link de Pagamento' : 'Pagar com Segurança Agora'}
                        </a>
                      )}

                      <a
                        href={activeCheckout.whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full py-3 px-4 rounded-xl border border-emerald-200 dark:border-emerald-900/40 bg-emerald-50/50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-300 font-bold text-xs flex items-center justify-center gap-2 hover:bg-emerald-50 transition-all"
                      >
                        <Phone className="w-3.5 h-3.5" /> Falar com a loja no WhatsApp
                      </a>

                      <button
                        type="button"
                        onClick={() => {
                          setActiveCheckout(null)
                          setCartOpen(false)
                        }}
                        className="w-full py-2 text-[11px] font-semibold text-slate-400 hover:text-slate-600"
                      >
                        Fechar e continuar navegando
                      </button>
                    </>
                  )}
                </div>
              ) : cart.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-slate-400 py-12 gap-2">
                  <ShoppingBag className="w-12 h-12 text-slate-200 dark:text-zinc-800" />
                  <p className="text-xs">Sua sacola está vazia.</p>
                </div>
              ) : (
                <>
                  <div className="space-y-3">
                    {cart.map(item => (
                      <div
                        key={`${item.id}-${JSON.stringify(item.selected_variations || {})}`}
                        className="flex items-center justify-between p-3.5 rounded-xl border border-slate-100 dark:border-zinc-800/80 bg-slate-50/50 dark:bg-zinc-950/40 text-xs"
                      >
                        <div className="flex-1 pr-3">
                          <h4 className="font-bold text-slate-700 dark:text-zinc-200 line-clamp-1">{item.name}</h4>
                          <span className="text-[10px] text-slate-400">{item.brand || 'Geral'}</span>
                          {item.is_reward && (
                            <div className="inline-flex items-center gap-1 mt-1 text-[9px] font-bold px-2 py-0.5 rounded-md bg-pink-100 text-pink-700 dark:bg-pink-950/40 dark:text-pink-300 border border-pink-200 dark:border-pink-900/30">
                              <Gift className="w-2.5 h-2.5" /> Compre e Leve (Cupom {item.reward_coupon_code})
                            </div>
                          )}
                          {item.selected_variations && Object.keys(item.selected_variations).length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1">
                              {Object.entries(item.selected_variations).map(([key, val]) => (
                                <span key={key} className="text-[9px] bg-pink-100/20 text-[var(--primary-color)] dark:text-zinc-300 px-1.5 py-0.2 rounded font-bold border border-pink-100/30">
                                  {key}: {val}
                                </span>
                              ))}
                            </div>
                          )}
                          <p className="font-extrabold text-slate-800 dark:text-white mt-1">R$ {item.sale_price.toFixed(2)}</p>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => updateQty(item.id, item.selected_variations, -1)}
                            className="w-6 h-6 rounded-lg bg-slate-200 dark:bg-zinc-800 hover:bg-slate-300 dark:hover:bg-zinc-700 flex items-center justify-center font-bold text-slate-700 dark:text-zinc-300"
                          >
                            -
                          </button>
                          <span className="font-bold w-4 text-center">{item.qty}</span>
                          <button
                            onClick={() => updateQty(item.id, item.selected_variations, 1)}
                            className="w-6 h-6 rounded-lg bg-slate-200 dark:bg-zinc-800 hover:bg-slate-300 dark:hover:bg-zinc-700 flex items-center justify-center font-bold text-slate-700 dark:text-zinc-300"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Coupon Input & Promotion Card */}
                  <div className="p-3.5 rounded-2xl border border-slate-200/80 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/40 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-zinc-200">
                        <Ticket className="w-4 h-4 text-[var(--primary-color)]" />
                        <span>Cupom ou Oferta Especial</span>
                      </div>
                      {appliedCoupon && (
                        <button
                          type="button"
                          onClick={handleRemoveCoupon}
                          className="text-[10px] text-rose-500 hover:text-rose-600 font-bold flex items-center gap-0.5 transition-colors"
                        >
                          <X className="w-3 h-3" /> Remover
                        </button>
                      )}
                    </div>

                    {!appliedCoupon ? (
                      <div className="space-y-2">
                        <div className="flex gap-2">
                          <div className="relative flex-1">
                            <Tag className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                            <input
                              type="text"
                              value={couponInput}
                              onChange={(e) => {
                                setCouponInput(e.target.value.toUpperCase())
                                setCouponError(null)
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault()
                                  handleApplyCoupon()
                                }
                              }}
                              placeholder="Digite o cupom (ex: PROMO200)"
                              className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-bold tracking-wider uppercase placeholder:normal-case placeholder:font-normal placeholder:tracking-normal focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => handleApplyCoupon()}
                            disabled={couponLoading || !couponInput.trim()}
                            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-black dark:bg-zinc-800 dark:hover:bg-zinc-700 text-white text-xs font-bold transition-all disabled:opacity-50 flex items-center gap-1"
                          >
                            {couponLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Aplicar'}
                          </button>
                        </div>

                        {couponError && (
                          <p className="text-[10px] font-semibold text-rose-500 animate-in fade-in duration-150">
                            {couponError}
                          </p>
                        )}
                        {couponSuccess && (
                          <p className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 animate-in fade-in duration-150">
                            {couponSuccess}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-2.5 animate-in fade-in duration-150">
                        <div className="flex items-center justify-between p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/40 text-emerald-700 dark:text-emerald-300">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded-md bg-emerald-600 text-white font-black text-[10px] tracking-wider">
                              {appliedCoupon.code}
                            </span>
                            <span className="text-xs font-bold">
                              {appliedCoupon.type === 'product_reward' && 'Compre e Leve'}
                              {appliedCoupon.type === 'percentage' && `${appliedCoupon.discount_value}% OFF`}
                              {appliedCoupon.type === 'fixed' && `R$ ${Number(appliedCoupon.discount_value).toFixed(2)} OFF`}
                              {appliedCoupon.type === 'free_shipping' && 'Frete Grátis'}
                            </span>
                          </div>
                          <span className="text-[10px] font-medium opacity-80">Ativado</span>
                        </div>

                        {appliedCoupon.description && (
                          <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                            {appliedCoupon.description}
                          </p>
                        )}

                        {/* Special "Compre e Leve" Card */}
                        {appliedCoupon.type === 'product_reward' && (
                          <div className="p-3 rounded-xl bg-gradient-to-br from-pink-500/5 via-purple-500/5 to-pink-500/10 border border-pink-200/70 dark:border-pink-900/40 space-y-2.5">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--primary-color)]">
                              <Gift className="w-4 h-4" />
                              <span>Oferta Compre e Leve Desbloqueável</span>
                            </div>

                            {appliedCoupon.reward_product ? (
                              <div className="flex items-center gap-3">
                                {appliedCoupon.reward_product.image_url ? (
                                  <img
                                    src={appliedCoupon.reward_product.image_url}
                                    alt={appliedCoupon.reward_product.name}
                                    className="w-12 h-12 rounded-lg object-cover border border-pink-100 dark:border-zinc-800"
                                  />
                                ) : (
                                  <div className="w-12 h-12 rounded-lg bg-pink-100/50 dark:bg-zinc-800 flex items-center justify-center text-[var(--primary-color)]">
                                    <Gift className="w-6 h-6" />
                                  </div>
                                )}
                                <div className="flex-1 min-w-0">
                                  <h5 className="text-xs font-bold text-slate-800 dark:text-zinc-100 truncate">
                                    {appliedCoupon.reward_product.name}
                                  </h5>
                                  <div className="flex items-center gap-2 mt-0.5">
                                    <span className="text-[10px] text-slate-400 line-through">
                                      R$ {appliedCoupon.reward_product.sale_price.toFixed(2)}
                                    </span>
                                    <span className="text-xs font-black text-emerald-600 dark:text-emerald-400">
                                      por R$ {Number(appliedCoupon.reward_product_price ?? 0).toFixed(2)}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <p className="text-xs text-slate-600 dark:text-zinc-400">
                                Produto especial liberado por R$ {Number(appliedCoupon.reward_product_price ?? 0).toFixed(2)}!
                              </p>
                            )}

                            {minOrderMet ? (
                              <div>
                                {cart.some(i => i.is_reward) ? (
                                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-100/50 dark:bg-emerald-950/40 p-2 rounded-lg">
                                    <Check className="w-3.5 h-3.5" />
                                    <span>Produto promocional incluído na sua sacola!</span>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={handleAddRewardToCart}
                                    className="w-full py-2 px-3 rounded-lg bg-[var(--primary-color)] hover:opacity-90 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition-all"
                                  >
                                    <Gift className="w-3.5 h-3.5" />
                                    <span>Adicionar à Sacola por R$ {Number(appliedCoupon.reward_product_price ?? 0).toFixed(2)}</span>
                                  </button>
                                )}
                              </div>
                            ) : (
                              <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/30 text-[10px] text-amber-700 dark:text-amber-300 font-medium">
                                ⚠️ Compre mais <strong>R$ {(appliedCoupon.min_order_value - standardCartTotal).toFixed(2)}</strong> em produtos normais para liberar este item por R$ {Number(appliedCoupon.reward_product_price ?? 0).toFixed(2)}!
                              </div>
                            )}
                          </div>
                        )}

                        {appliedCoupon.type !== 'product_reward' && !minOrderMet && (
                          <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/30 text-[10px] text-amber-700 dark:text-amber-300 font-medium">
                            ⚠️ Pedido mínimo de <strong>R$ {appliedCoupon.min_order_value.toFixed(2)}</strong> para ativar este benefício. Faltam R$ {(appliedCoupon.min_order_value - standardCartTotal).toFixed(2)}.
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Customer information Form */}
                  <div className="pt-5 border-t border-slate-100 dark:border-zinc-850 space-y-4">
                    <h3 className="text-xs font-bold text-slate-800 dark:text-white flex items-center gap-1">
                      <CheckCircle className="w-4 h-4 text-[var(--primary-color)]" /> Detalhes da Entrega
                    </h3>

                    <div className="space-y-3 text-xs font-medium">
                      <div>
                        <label className="block text-slate-400 mb-1">Seu Nome *</label>
                        <input
                          type="text"
                          required
                          value={clientName}
                          onChange={(e) => setClientName(e.target.value)}
                          placeholder="Informe seu nome completo"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/50 dark:bg-zinc-950/20 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                        />
                      </div>

                      <div>
                        <label className="block text-slate-400 mb-1">Seu WhatsApp / Telefone *</label>
                        <div className="relative">
                          <input
                            type="tel"
                            required
                            value={clientPhone}
                            onChange={(e) => setClientPhone(e.target.value)}
                            placeholder="DDD + Número (ex: 11999999999)"
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/50 dark:bg-zinc-950/20 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                          />
                          {phoneChecking && (
                            <span className="absolute right-3 top-3 text-[10px] text-slate-400 flex items-center gap-1">
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--primary-color)]" /> Verificando...
                            </span>
                          )}
                        </div>
                        {isFirstPurchase === true && couponFirstPurchaseActive && (
                          <div className="mt-1.5 p-2.5 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/30 rounded-xl text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1.5 animate-in fade-in slide-in-from-top-1 duration-150">
                            <Percent className="w-3.5 h-3.5 text-emerald-500" />
                            <span>Parabéns! Identificamos que este é o seu primeiro pedido. Cupom <strong>{couponFirstPurchaseCode}</strong> de <strong>{couponFirstPurchasePct}%</strong> aplicado automaticamente! 🎉</span>
                          </div>
                        )}
                        {isFirstPurchase === false && (
                          <div className="mt-1.5 p-2.5 bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl text-[10px] text-slate-500 dark:text-zinc-400 font-medium">
                            Ficamos felizes em ver você de volta! 💕
                          </div>
                        )}
                      </div>

                      {storeCheckoutProvider !== 'whatsapp' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-slate-400 mb-1">CPF / CNPJ *</label>
                            <input
                              type="text"
                              inputMode="numeric"
                              value={clientDocument}
                              onChange={(e) => setClientDocument(e.target.value)}
                              placeholder="Somente números"
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/50 dark:bg-zinc-950/20 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] font-mono"
                            />
                          </div>
                          <div>
                            <label className="block text-slate-400 mb-1">E-mail (para recibo)</label>
                            <input
                              type="email"
                              value={clientEmail}
                              onChange={(e) => setClientEmail(e.target.value)}
                              placeholder="seu@email.com"
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/50 dark:bg-zinc-950/20 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                            />
                          </div>
                        </div>
                      )}


                      <div>
                        <label className="block text-slate-400 mb-1">Opção de Entrega</label>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setDeliveryType('pickup')}
                            className={`py-2.5 px-3 rounded-xl border flex items-center justify-center gap-1.5 transition-all font-semibold ${deliveryType === 'pickup'
                              ? 'border-[var(--primary-color)] bg-pink-50/30 dark:bg-pink-950/10 text-[var(--primary-color)] font-bold shadow-sm'
                              : 'border-slate-200 dark:border-zinc-800 text-slate-500 dark:hover:bg-zinc-850 hover:bg-slate-50'
                              }`}
                          >
                            <Store className="w-3.5 h-3.5" /> Retirar na Loja
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeliveryType('delivery')}
                            className={`py-2.5 px-3 rounded-xl border flex items-center justify-center gap-1.5 transition-all font-semibold ${deliveryType === 'delivery'
                              ? 'border-[var(--primary-color)] bg-pink-50/30 dark:bg-pink-950/10 text-[var(--primary-color)] font-bold shadow-sm'
                              : 'border-slate-200 dark:border-zinc-800 text-slate-500 dark:hover:bg-zinc-850 hover:bg-slate-50'
                              }`}
                          >
                            <MapPin className="w-3.5 h-3.5" /> Receber em Casa
                          </button>
                        </div>
                      </div>

                      {deliveryType === 'delivery' && (
                        <div className="space-y-3">
                          {/* CEP, Auto-fill Endereço (ViaCEP) & Melhor Envio Shipping Calculator */}
                          <div className="p-3.5 rounded-2xl border border-slate-200/80 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/40 space-y-3">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-slate-800 dark:text-zinc-200 flex items-center gap-1.5">
                                <Truck className="w-4 h-4 text-[var(--primary-color)]" />
                                CEP, Endereço & Frete
                              </span>
                              {isFreeShipping && (
                                <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-[10px] font-black">
                                  FRETE GRÁTIS
                                </span>
                              )}
                            </div>

                            {isFreeShipping && (
                              <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold flex items-center gap-2">
                                <Check className="w-4 h-4 flex-shrink-0" />
                                <span>
                                  {couponFreeShippingMet
                                    ? `Frete grátis garantido pelo cupom ${appliedCoupon?.code}!`
                                    : storeFreeShippingMet
                                      ? 'Frete grátis ativado pela loja para o seu pedido!'
                                      : 'Todos os produtos da sua sacola possuem frete grátis!'}
                                </span>
                              </div>
                            )}

                            {!isFreeShipping && remainingForFreeShipping > 0 && (
                              <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/30 text-[10px] text-amber-700 dark:text-amber-300 font-semibold">
                                ✨ Faltam <strong>R$ {remainingForFreeShipping.toFixed(2)}</strong> em produtos para ganhar <strong>Frete Grátis</strong>!
                              </div>
                            )}

                            {/* CEP Input (always visible for ViaCEP auto-fill + Melhor Envio) */}
                            <div>
                              <label className="block text-[10px] text-slate-400 mb-1">
                                CEP de Entrega *
                              </label>
                              <div className="flex gap-2">
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  maxLength={9}
                                  value={destCep}
                                  onChange={(e) => {
                                    const formatted = formatPostalCode(e.target.value)
                                    const digits = sanitizePostalCode(formatted)
                                    setDestCep(formatted)
                                    setShippingError(null)
                                    setCepLookupError(null)
                                    if (digits.length === 8) {
                                      handleCalculateShipping(digits)
                                    } else {
                                      setShippingOptions([])
                                      setSelectedShipping(null)
                                    }
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault()
                                      handleCalculateShipping()
                                    }
                                  }}
                                  placeholder="00000-000"
                                  className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-mono font-bold focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleCalculateShipping()}
                                  disabled={shippingLoading || cepLookupLoading || sanitizePostalCode(destCep).length !== 8}
                                  className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-black dark:bg-zinc-800 dark:hover:bg-zinc-700 text-white text-xs font-bold transition-all disabled:opacity-50 flex items-center gap-1.5 flex-shrink-0"
                                >
                                  {(shippingLoading || cepLookupLoading) ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    !isFreeShipping && hasShippingCalculator ? 'Calcular' : 'Buscar'
                                  )}
                                </button>
                              </div>
                            </div>

                            {cepLookupError && (
                              <p className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                                {cepLookupError}
                              </p>
                            )}

                            {/* Structured Address Fields (auto-filled by CEP; customer fills Number & Complement) */}
                            {(addressStreet || addressCity || cepLookupError || sanitizePostalCode(destCep).length === 8) && (
                              <div className="space-y-2 pt-1 border-t border-slate-200/60 dark:border-zinc-800/80 animate-in fade-in duration-150">
                                <div>
                                  <label className="block text-[10px] text-slate-400 mb-1">Rua / Logradouro *</label>
                                  <input
                                    type="text"
                                    value={addressStreet}
                                    onChange={(e) => setAddressStreet(e.target.value)}
                                    placeholder="Preenchido automaticamente pelo CEP"
                                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                                  />
                                </div>

                                <div className="grid grid-cols-3 gap-2">
                                  <div>
                                    <label className="block text-[10px] text-slate-400 mb-1">Número *</label>
                                    <input
                                      type="text"
                                      value={addressNumber}
                                      onChange={(e) => setAddressNumber(e.target.value)}
                                      placeholder="Ex: 123"
                                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                                    />
                                  </div>
                                  <div className="col-span-2">
                                    <label className="block text-[10px] text-slate-400 mb-1">Complemento / Ref.</label>
                                    <input
                                      type="text"
                                      value={addressComplement}
                                      onChange={(e) => setAddressComplement(e.target.value)}
                                      placeholder="Apto, bloco, ponto de ref."
                                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                                    />
                                  </div>
                                </div>

                                <div className="grid grid-cols-2 gap-2">
                                  <div>
                                    <label className="block text-[10px] text-slate-400 mb-1">Bairro</label>
                                    <input
                                      type="text"
                                      value={addressNeighborhood}
                                      onChange={(e) => setAddressNeighborhood(e.target.value)}
                                      placeholder="Bairro"
                                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[10px] text-slate-400 mb-1">Cidade / UF</label>
                                    <input
                                      type="text"
                                      value={addressCity && addressState ? `${addressCity} - ${addressState}` : addressCity}
                                      onChange={(e) => {
                                        const [c, uf] = e.target.value.split(' - ')
                                        setAddressCity(c || '')
                                        setAddressState(uf || '')
                                      }}
                                      placeholder="Cidade - UF"
                                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                                    />
                                  </div>
                                </div>
                              </div>
                            )}

                            {/* Shipping Options (Melhor Envio) */}
                            {!isFreeShipping && (
                              <>
                                {shippingError && (
                                  <p className="text-[10px] font-semibold text-rose-500">
                                    {shippingError}
                                  </p>
                                )}

                                {!hasShippingCalculator && (
                                  <p className="text-[10px] text-slate-500 dark:text-zinc-400 font-normal">
                                    O valor do frete será combinado diretamente com a loja via WhatsApp (configure o CEP de origem nas Configurações da loja para ativar o cálculo automático do Melhor Envio).
                                  </p>
                                )}

                                {hasShippingCalculator && shippingOptions.length > 0 && (
                                  <div className="space-y-2 pt-2 border-t border-slate-200/60 dark:border-zinc-800/80">
                                    <span className="block text-[10px] font-bold text-slate-500 dark:text-zinc-400 uppercase tracking-wider">
                                      Selecione a forma de envio *
                                    </span>
                                    <div className="space-y-1.5">
                                      {shippingOptions.map((opt) => {
                                        const isSel = selectedShipping?.id === opt.id
                                        const daysLabel =
                                          opt.delivery_range?.min && opt.delivery_range?.max && opt.delivery_range.min !== opt.delivery_range.max
                                            ? `${opt.delivery_range.min} a ${opt.delivery_range.max} dias úteis`
                                            : opt.delivery_time > 0
                                              ? `Até ${opt.delivery_time} dia${opt.delivery_time > 1 ? 's' : ''} ${opt.delivery_time > 1 ? 'úteis' : 'útil'}`
                                              : 'Prazo sob consulta'
                                        return (
                                          <button
                                            key={opt.id}
                                            type="button"
                                            onClick={() => setSelectedShipping(opt)}
                                            className={`w-full p-2.5 rounded-xl border text-left transition-all flex items-center justify-between gap-2.5 ${isSel
                                              ? 'border-[var(--primary-color)] bg-pink-50/40 dark:bg-pink-950/20 shadow-sm'
                                              : 'border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-850'
                                              }`}
                                          >
                                            <div className="flex items-center gap-2.5 min-w-0">
                                              <span
                                                className={`w-4 h-4 rounded-full border-2 flex items-center justify-center flex-shrink-0 ${isSel
                                                  ? 'border-[var(--primary-color)]'
                                                  : 'border-slate-300 dark:border-zinc-700'
                                                  }`}
                                              >
                                                {isSel && (
                                                  <span className="w-2 h-2 rounded-full bg-[var(--primary-color)]" />
                                                )}
                                              </span>
                                              {opt.company_picture ? (
                                                <img
                                                  src={opt.company_picture}
                                                  alt={opt.company_name}
                                                  className="w-8 h-5 object-contain flex-shrink-0 rounded bg-white p-0.5"
                                                />
                                              ) : (
                                                <Truck className="w-4 h-4 text-slate-400 flex-shrink-0" />
                                              )}
                                              <div className="min-w-0">
                                                <p className="text-[11px] font-bold text-slate-800 dark:text-zinc-100 truncate">
                                                  {opt.company_name} · {opt.name}
                                                </p>
                                                <p className="text-[10px] text-slate-400">
                                                  {daysLabel}
                                                </p>
                                              </div>
                                            </div>
                                            <span className="text-xs font-black text-slate-800 dark:text-white flex-shrink-0">
                                              R$ {opt.price.toFixed(2)}
                                            </span>
                                          </button>
                                        )
                                      })}
                                    </div>
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      )}

                      <div>
                        <label className="block text-slate-400 mb-1">Forma de Pagamento</label>
                        <div className="grid grid-cols-2 gap-2 text-xs">
                          {[
                            { value: 'pix', label: 'Pix', icon: Coins },
                            { value: 'credit_card', label: 'Crédito', icon: CreditCard },
                            { value: 'debit_card', label: 'Débito', icon: CreditCard },
                            { value: 'money', label: 'Dinheiro', icon: DollarSign }
                          ].map(m => {
                            const Icon = m.icon;
                            const isSel = paymentMethod === m.value;
                            return (
                              <button
                                key={m.value}
                                type="button"
                                onClick={() => setPaymentMethod(m.value as any)}
                                className={`py-2.5 px-3 rounded-xl border flex items-center justify-center gap-1.5 transition-all font-semibold ${isSel
                                  ? 'border-[var(--primary-color)] bg-pink-50/30 dark:bg-pink-950/10 text-[var(--primary-color)] font-bold shadow-sm'
                                  : 'border-slate-200 dark:border-zinc-800 text-slate-500 dark:hover:bg-zinc-850 hover:bg-slate-50'
                                  }`}
                              >
                                <Icon className="w-3.5 h-3.5" /> {m.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Drawer Footer (Total and Checkout/WhatsApp send) */}
            {!activeCheckout && cart.length > 0 && (
              <div className="p-5 border-t border-slate-100 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 space-y-3">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-400 font-medium">Subtotal dos produtos:</span>
                  <span className="font-bold text-slate-700 dark:text-zinc-300">R$ {cartTotal.toFixed(2)}</span>
                </div>

                {appliedCoupon && couponDiscount > 0 && (
                  <div className="flex justify-between items-center text-xs text-emerald-600 dark:text-emerald-400 font-bold animate-in fade-in duration-150">
                    <span className="flex items-center gap-1">
                      <Ticket className="w-3.5 h-3.5" /> Cupom {appliedCoupon.code}:
                    </span>
                    <span>- R$ {couponDiscount.toFixed(2)}</span>
                  </div>
                )}

                {deliveryType === 'delivery' && (
                  <div className="flex justify-between items-center text-xs animate-in fade-in duration-150">
                    <span className="flex items-center gap-1 text-slate-400 font-medium">
                      <Truck className="w-3.5 h-3.5" />
                      {isFreeShipping
                        ? 'Frete:'
                        : selectedShipping
                          ? `Frete (${selectedShipping.company_name} - ${selectedShipping.name}):`
                          : 'Frete:'}
                    </span>
                    {isFreeShipping ? (
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">
                        GRÁTIS{couponFreeShippingMet ? ` (${appliedCoupon?.code})` : ''}
                      </span>
                    ) : selectedShipping ? (
                      <span className="font-bold text-slate-700 dark:text-zinc-300">
                        R$ {selectedShipping.price.toFixed(2)}
                      </span>
                    ) : (
                      <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                        {hasShippingCalculator && !shippingFallbackToArrange ? 'Calcular acima' : 'A combinar'}
                      </span>
                    )}
                  </div>
                )}

                {!appliedCoupon && isFirstPurchase && couponFirstPurchaseActive && firstPurchaseDiscount > 0 && (
                  <div className="flex justify-between items-center text-xs text-emerald-600 dark:text-emerald-400 font-bold animate-in fade-in duration-150">
                    <span>Desconto Primeira Compra ({couponFirstPurchaseCode} - {couponFirstPurchasePct}%):</span>
                    <span>- R$ {firstPurchaseDiscount.toFixed(2)}</span>
                  </div>
                )}

                <div className="flex justify-between items-center text-slate-800 dark:text-white">
                  <span className="text-xs font-semibold text-slate-400">Total do pedido:</span>
                  <span className="text-lg font-black text-emerald-600 dark:text-emerald-400">R$ {finalTotal.toFixed(2)}</span>
                </div>

                {(() => {
                  const needsShippingSelection =
                    deliveryType === 'delivery' &&
                    !isFreeShipping &&
                    hasShippingCalculator &&
                    !shippingFallbackToArrange &&
                    !selectedShipping
                  return (
                    <>
                      {needsShippingSelection && (
                        <p className="text-[11px] text-center font-semibold text-amber-600 dark:text-amber-400">
                          {shippingOptions.length > 0
                            ? 'Selecione uma opção de frete acima para liberar o pagamento.'
                            : 'Informe seu CEP acima e escolha uma opção de frete para continuar.'}
                        </p>
                      )}
                      <button
                        onClick={handleSendOrder}
                        disabled={sendingOrder || needsShippingSelection}
                        className="w-full py-4 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/10 active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed disabled:bg-slate-400 dark:disabled:bg-zinc-700"
                      >
                        {sendingOrder ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" /> PROCESSANDO PEDIDO...
                          </>
                        ) : needsShippingSelection ? (
                          <>
                            <Truck className="w-4 h-4" /> SELECIONE O FRETE PARA CONTINUAR
                          </>
                        ) : storeCheckoutProvider !== 'whatsapp' ? (
                          <>
                            <CreditCard className="w-4 h-4" /> FINALIZAR E PAGAR AGORA <ArrowRight className="w-4 h-4" />
                          </>
                        ) : (
                          <>
                            <Phone className="w-4 h-4 fill-white" /> ENVIAR PEDIDO VIA WHATSAPP <ArrowRight className="w-4 h-4" />
                          </>
                        )}
                      </button>
                    </>
                  )
                })()}
              </div>
            )}

          </div>
        </div>
      )}

      {/* Product Details Drawer Modal */}
      {selectedProduct && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex justify-end animate-in fade-in duration-200">
          <div className="bg-white dark:bg-zinc-900 w-full max-w-md h-full flex flex-col shadow-2xl animate-in slide-in-from-right duration-250">

            {/* Drawer Header */}
            <div className="p-5 border-b border-slate-100 dark:border-zinc-800 flex items-center justify-between bg-slate-50 dark:bg-zinc-950">
              <span className="text-[10px] font-black uppercase text-[var(--primary-color)] tracking-wider">
                Detalhes do Produto
              </span>
              <button
                onClick={closeProductDetails}
                className="p-1.5 rounded-full hover:bg-slate-200 dark:hover:bg-zinc-850 text-slate-400 hover:text-slate-600 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Drawer Body (Product details) */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">

              {/* Product Image Gallery / Carousel */}
              {(() => {
                const prodImages = selectedProduct.images && Array.isArray(selectedProduct.images) && selectedProduct.images.length > 0
                  ? selectedProduct.images
                  : (selectedProduct.image_url ? [selectedProduct.image_url] : []);

                const activeImg = variationImage || prodImages[activeImageIndex] || null;

                return (
                  <div className="space-y-3">
                    <div className="aspect-square bg-slate-50 dark:bg-zinc-950 rounded-3xl overflow-hidden border border-slate-100 dark:border-zinc-850/85 relative flex items-center justify-center text-slate-355 shadow-inner group">
                      {/* Badges */}
                      <div className="absolute top-4 left-4 z-10 flex flex-col gap-1.5">
                        {selectedProduct.is_launch && (
                          <div className="bg-amber-500 text-white text-[10px] font-extrabold px-3 py-1 rounded-full shadow-md">
                            LANÇAMENTO 🚀
                          </div>
                        )}
                        {selectedProduct.promotional_price && selectedProduct.promotional_price > 0 && (
                          <div className="bg-[var(--primary-color)] text-white text-[10px] font-extrabold px-3 py-1 rounded-full shadow-md">
                            {Math.round((1 - selectedProduct.promotional_price / selectedProduct.sale_price) * 100)}% OFF
                          </div>
                        )}
                        {selectedProduct.has_free_shipping && (
                          <div className="bg-emerald-600 text-white text-[10px] font-extrabold px-3 py-1 rounded-full shadow-md">
                            FRETE GRÁTIS
                          </div>
                        )}
                      </div>

                      {activeImg ? (
                        <img
                          src={activeImg}
                          alt={selectedProduct.name}
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center gap-2">
                          <ShoppingBag className="w-12 h-12 text-slate-250 dark:text-zinc-800" />
                          <span className="text-[10px] font-extrabold text-slate-400 dark:text-zinc-550 uppercase tracking-widest">{selectedProduct.name.slice(0, 3)}</span>
                        </div>
                      )}
                    </div>

                    {/* Thumbnail slider */}
                    {prodImages.length > 1 && (
                      <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
                        {prodImages.map((img, idx) => (
                          <button
                            key={idx}
                            onClick={() => {
                              setActiveImageIndex(idx);
                              setVariationImage(null);
                            }}
                            className={`aspect-square w-14 rounded-xl overflow-hidden border-2 flex-shrink-0 transition-all ${activeImageIndex === idx
                              ? 'border-[var(--primary-color)] scale-95 shadow-md'
                              : 'border-slate-100 dark:border-zinc-800 opacity-60 hover:opacity-100'
                              }`}
                          >
                            <img src={img} alt={`Thumb ${idx + 1}`} className="w-full h-full object-cover" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Title & Brand */}
              <div className="space-y-1">
                <span className="text-[10px] font-bold text-[var(--primary-color)] uppercase tracking-widest block">
                  {selectedProduct.brand || 'Coleção Exclusiva'}
                </span>
                <h1 className="text-xl font-extrabold text-slate-800 dark:text-white leading-tight">
                  {selectedProduct.name}
                </h1>
                {selectedProduct.category && (
                  <span className="inline-block bg-slate-100 dark:bg-zinc-850 text-slate-600 dark:text-zinc-300 text-[9px] font-bold tracking-wider px-2.5 py-0.5 rounded-full mt-1.5 uppercase">
                    Categoria: {selectedProduct.category}
                  </span>
                )}
              </div>

              {/* Pricing section */}
              <div className="p-4 bg-slate-50 dark:bg-zinc-950/60 rounded-2xl border border-slate-100 dark:border-zinc-850/80 flex items-center justify-between">
                <div className="space-y-0.5">
                  {selectedProduct.promotional_price && selectedProduct.promotional_price > 0 ? (
                    <>
                      <span className="text-[10px] text-slate-400 line-through block">De: R$ {selectedProduct.sale_price.toFixed(2)}</span>
                      <span className="text-2xl font-black text-slate-900 dark:text-white">R$ {selectedProduct.promotional_price.toFixed(2)}</span>
                    </>
                  ) : (
                    <span className="text-2xl font-black text-slate-900 dark:text-white">R$ {selectedProduct.sale_price.toFixed(2)}</span>
                  )}
                </div>

                {/* Stock alert */}
                <div className="text-right">
                  <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block">Disponibilidade</span>
                  <span className={`text-[10px] font-extrabold ${selectedProduct.quantity_in_stock <= 5 ? 'text-rose-500' : 'text-emerald-500'}`}>
                    {selectedProduct.quantity_in_stock <= 5
                      ? `Apenas ${selectedProduct.quantity_in_stock} un. restantes!`
                      : 'Em estoque'}
                  </span>
                </div>
              </div>

              {/* Seletor de Variações */}
              {selectedProduct.variations && (() => {
                const parsed = typeof selectedProduct.variations === 'string'
                  ? JSON.parse(selectedProduct.variations)
                  : selectedProduct.variations;

                return Array.isArray(parsed) && parsed.length > 0 ? (
                  <div className="space-y-4 border-t border-slate-100 dark:border-zinc-850 pt-5">
                    {parsed.map((v: any, vIdx: number) => (
                      <div key={vIdx} className="space-y-2">
                        <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                          Selecione o(a) {v.name} *
                        </label>
                        <div className="flex flex-wrap gap-2">
                          {v.options.map((opt: any, optIdx: number) => {
                            const optData = typeof opt === 'string' ? { value: opt } : opt;
                            const optVal = optData?.value || '';
                            const optColor = optData?.color || '';
                            const optImage = optData?.image_url || '';
                            const isSelected = selectedOptions[v.name] === optVal;

                            return (
                              <button
                                key={optIdx}
                                type="button"
                                onClick={() => {
                                  setSelectedOptions({
                                    ...selectedOptions,
                                    [v.name]: optVal
                                  });
                                  if (optImage) {
                                    setVariationImage(optImage);
                                  }
                                }}
                                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all border ${isSelected
                                  ? 'bg-[var(--primary-color)] border-[var(--primary-color)] text-white shadow-md'
                                  : 'bg-white dark:bg-zinc-900 border-slate-200 dark:border-zinc-800 text-slate-650 dark:text-zinc-350 hover:bg-slate-50 dark:hover:bg-zinc-850'
                                  }`}
                              >
                                {optColor && (
                                  <span
                                    className="w-3.5 h-3.5 rounded-full border border-black/10 dark:border-white/10 shrink-0 shadow-sm"
                                    style={{ backgroundColor: optColor }}
                                  />
                                )}
                                {optImage && (
                                  <img
                                    src={optImage}
                                    alt={optVal}
                                    className="w-3.5 h-3.5 rounded object-cover shrink-0 border border-black/10 dark:border-white/10 shadow-sm"
                                  />
                                )}
                                <span>{optVal}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null;
              })()}

              {/* Description section */}
              <div className="space-y-2 border-t border-slate-100 dark:border-zinc-850 pt-5">
                <h3 className="text-xs font-black uppercase text-slate-800 dark:text-white tracking-wider flex items-center gap-1.5">
                  <Sparkles className="w-4.5 h-4.5 text-[var(--primary-color)]" /> Descrição do Cosmético
                </h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed font-medium whitespace-pre-line">
                  {selectedProduct.description ||
                    `Este cosmético exclusivo foi desenvolvido com ingredientes de alta performance para realçar sua beleza natural. Perfeito para complementar sua rotina diária de autocuidado com sofisticação e resultados visíveis desde a primeira aplicação.`}
                </p>
              </div>

            </div>

            {/* Drawer Footer (Buy button) */}
            <div className="p-5 border-t border-slate-100 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950">
              {selectedProduct.quantity_in_stock <= 0 ? (
                <button
                  disabled
                  className="w-full py-4 px-4 rounded-xl bg-slate-200 dark:bg-zinc-800 text-slate-400 dark:text-zinc-500 font-extrabold text-xs flex items-center justify-center gap-2 cursor-not-allowed"
                >
                  PRODUTO ESGOTADO
                </button>
              ) : (
                <button
                  onClick={() => {
                    const parsedVars = selectedProduct.variations
                      ? (typeof selectedProduct.variations === 'string' ? JSON.parse(selectedProduct.variations) : selectedProduct.variations)
                      : [];

                    if (parsedVars && Array.isArray(parsedVars) && parsedVars.length > 0) {
                      const missing = parsedVars.filter((v: any) => !selectedOptions[v.name]);
                      if (missing.length > 0) {
                        alert(`Por favor, selecione as seguintes opções: ${missing.map((m: any) => m.name).join(', ')}`);
                        return;
                      }
                    }

                    addToCart(selectedProduct, selectedOptions)
                    closeProductDetails()
                    setCartOpen(true)
                  }}
                  style={{ backgroundColor: accentColor }}
                  className="w-full py-4 px-4 rounded-xl text-white font-extrabold text-xs flex items-center justify-center gap-2 shadow-lg hover:opacity-95 active:scale-[0.98] transition-all"
                >
                  ADICIONAR À SACOLA — R$ {((selectedProduct.promotional_price && selectedProduct.promotional_price > 0) ? selectedProduct.promotional_price : selectedProduct.sale_price).toFixed(2)}
                </button>
              )}
            </div>

          </div>
        </div>
      )}

      {/* Floating WhatsApp Support Button */}
      {whatsappNumber && (
        <a
          href={`https://wa.me/${whatsappNumber.replace(/\D/g, '')}?text=${encodeURIComponent(`Olá! Estou na vitrine da loja ${storeName} e gostaria de tirar uma dúvida.`)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="fixed bottom-6 right-6 z-40 bg-[#25D366] hover:bg-[#20BA5A] text-white p-3.5 rounded-full shadow-2xl transition-all duration-300 hover:scale-110 active:scale-95 flex items-center justify-center group"
          title="Fale Conosco no WhatsApp"
        >
          <svg className="w-6.5 h-6.5 fill-current" viewBox="0 0 24 24">
            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L0 24l6.335-1.662c1.746.953 3.71 1.455 5.703 1.458h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
          </svg>
          <span className="absolute right-16 scale-0 transition-all rounded bg-slate-900 px-3 py-1.5 text-xs text-white group-hover:scale-100 whitespace-nowrap shadow-xl font-bold dark:bg-zinc-800">
            Dúvidas? Fale conosco!
          </span>
        </a>
      )}

    </div>
  )
}

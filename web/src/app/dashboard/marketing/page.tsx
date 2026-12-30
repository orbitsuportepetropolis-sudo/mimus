'use client'

import React, { useState, useEffect } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import {
  Megaphone,
  Sparkles,
  Loader2,
  Upload,
  Image as ImageIcon,
  Play,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Film,
  ShoppingBag
} from 'lucide-react'
import { hasProAccess } from '@/lib/permissions'
import {
  MarketingReel,
  extractYouTubeVideoId,
  getYouTubeThumbnailUrl
} from '@/lib/youtube'

interface BannerConfig {
  title: string
  subtitle: string
  cta: string
  tag: string
  banner_url: string | null
  file: File | null
  preview: string | null
}

interface SimpleProduct {
  id: string
  name: string
  sale_price: number
}

export default function MarketingPage() {
  const supabase = createClient()

  const [loading, setLoading] = useState(true)
  const [saveLoading, setSaveLoading] = useState(false)
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const [storeId, setStoreId] = useState('')
  const [isProUser, setIsProUser] = useState(true)
  const [products, setProducts] = useState<SimpleProduct[]>([])

  // Campaign Banners + Marquee
  const [marqueeText, setMarqueeText] = useState('')
  const [banners, setBanners] = useState<BannerConfig[]>([
    { title: '', subtitle: '', cta: '', tag: '', banner_url: null, file: null, preview: null },
    { title: '', subtitle: '', cta: '', tag: '', banner_url: null, file: null, preview: null },
    { title: '', subtitle: '', cta: '', tag: '', banner_url: null, file: null, preview: null }
  ])
  const [activeBannerIndex, setActiveBannerIndex] = useState(0)

  // Marketing Reels / YouTube Shorts
  const [reelsTitle, setReelsTitle] = useState('Assista e Compre · Reels')
  const [reels, setReels] = useState<MarketingReel[]>([])
  const [newReelUrl, setNewReelUrl] = useState('')
  const [newReelTitle, setNewReelTitle] = useState('')
  const [newReelProductId, setNewReelProductId] = useState('')
  const [reelUrlError, setReelUrlError] = useState<string | null>(null)

  useEffect(() => {
    loadMarketingData()
  }, [])

  async function loadMarketingData() {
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
      setStoreId(profile.store_id)

      const [{ data: store }, { data: prods }] = await Promise.all([
        supabase.from('stores').select('*').eq('id', profile.store_id).single(),
        supabase
          .from('products')
          .select('id, name, sale_price')
          .eq('store_id', profile.store_id)
          .order('name', { ascending: true })
      ])

      if (prods) {
        setProducts(prods as SimpleProduct[])
      }

      if (store) {
        setMarqueeText(store.marquee_text || '')
        setReelsTitle(store.marketing_reels_title || 'Assista e Compre · Reels')
        if (Array.isArray(store.marketing_reels)) {
          setReels(store.marketing_reels as MarketingReel[])
        }

        // Check Pro access
        let subPlan: string | null = null
        let subStatus: string | null = null
        let subTrialEnds: string | null = null
        try {
          const { data: sub } = await supabase
            .from('subscriptions')
            .select('plan_id, status, trial_ends_at')
            .eq('store_id', profile.store_id)
            .maybeSingle()
          if (sub) {
            subPlan = sub.plan_id
            subStatus = sub.status
            subTrialEnds = sub.trial_ends_at
          }
        } catch {}

        setIsProUser(
          hasProAccess({
            plan: subPlan || store.plan,
            status: subStatus || store.plan_status,
            trial_ends_at: subTrialEnds || store.trial_ends_at
          })
        )

        // Load banners
        let loadedBanners: any[] = []
        if (store.banners && Array.isArray(store.banners) && store.banners.length > 0) {
          loadedBanners = store.banners
        } else if (store.campaign_title || store.campaign_banner_url) {
          loadedBanners = [{
            title: store.campaign_title || '',
            subtitle: store.campaign_subtitle || '',
            cta: store.campaign_cta || '',
            tag: store.campaign_tag || '',
            banner_url: store.campaign_banner_url || null
          }]
        }

        const nextBanners: BannerConfig[] = [
          { title: '', subtitle: '', cta: '', tag: '', banner_url: null, file: null, preview: null },
          { title: '', subtitle: '', cta: '', tag: '', banner_url: null, file: null, preview: null },
          { title: '', subtitle: '', cta: '', tag: '', banner_url: null, file: null, preview: null }
        ]

        for (let i = 0; i < 3; i++) {
          if (loadedBanners[i]) {
            nextBanners[i] = {
              title: loadedBanners[i].title || '',
              subtitle: loadedBanners[i].subtitle || '',
              cta: loadedBanners[i].cta || '',
              tag: loadedBanners[i].tag || '',
              banner_url: loadedBanners[i].banner_url || null,
              file: null,
              preview: loadedBanners[i].banner_url || null
            }
          }
        }
        setBanners(nextBanners)
      }
    } catch (err) {
      console.error('Erro ao carregar Marketing:', err)
    } finally {
      setLoading(false)
    }
  }

  function handleBannerFieldChange(field: keyof BannerConfig, value: any) {
    setBanners((prev) => prev.map((b, idx) => (idx === activeBannerIndex ? { ...b, [field]: value } : b)))
  }

  function handleBannerFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0]
      setBanners((prev) =>
        prev.map((b, idx) => (idx === activeBannerIndex ? { ...b, file, preview: URL.createObjectURL(file) } : b))
      )
    }
  }

  function handleRemoveBanner() {
    setBanners((prev) =>
      prev.map((b, idx) => (idx === activeBannerIndex ? { ...b, file: null, preview: null, banner_url: null } : b))
    )
  }

  async function uploadBannerAtIndex(sid: string, index: number, banner: BannerConfig): Promise<string | null> {
    if (!banner.file) return banner.banner_url
    try {
      const fileExt = banner.file.name.split('.').pop()
      const fileName = `${sid}/banner-${index}-${Date.now()}.${fileExt}`
      const { error } = await supabase.storage
        .from('product-photos')
        .upload(fileName, banner.file, { cacheControl: '3600', upsert: true })
      if (error) throw error
      const { data: publicUrlData } = supabase.storage.from('product-photos').getPublicUrl(fileName)
      return publicUrlData.publicUrl
    } catch (err) {
      console.error(`Erro no upload do banner ${index + 1}:`, err)
      return null
    }
  }

  function handleAddReel() {
    setReelUrlError(null)
    const videoId = extractYouTubeVideoId(newReelUrl)
    if (!videoId) {
      setReelUrlError('Link do YouTube inválido. Cole um link de YouTube Shorts (youtube.com/shorts/...) ou vídeo normal do YouTube.')
      return
    }
    if (reels.some((r) => r.video_id === videoId)) {
      setReelUrlError('Este vídeo já foi adicionado na sua lista.')
      return
    }

    const newItem: MarketingReel = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      url: newReelUrl.trim(),
      video_id: videoId,
      title: newReelTitle.trim(),
      product_id: newReelProductId || null
    }
    setReels((prev) => [...prev, newItem])
    setNewReelUrl('')
    setNewReelTitle('')
    setNewReelProductId('')
  }

  function handleRemoveReel(id: string) {
    setReels((prev) => prev.filter((r) => r.id !== id))
  }

  function handleMoveReel(index: number, direction: -1 | 1) {
    const target = index + direction
    if (target < 0 || target >= reels.length) return
    setReels((prev) => {
      const copy = [...prev]
      const temp = copy[index]
      copy[index] = copy[target]
      copy[target] = temp
      return copy
    })
  }

  async function handleSaveAll(e: React.FormEvent) {
    e.preventDefault()
    if (!storeId) return
    setSaveLoading(true)
    setMessage(null)

    try {
      const finalBannersToSave: any[] = []
      const updatedBannersState = [...banners]

      for (let i = 0; i < banners.length; i++) {
        const b = banners[i]
        if (b.file) {
          const uploadedUrl = await uploadBannerAtIndex(storeId, i, b)
          if (uploadedUrl) {
            updatedBannersState[i] = {
              ...b,
              banner_url: uploadedUrl,
              file: null,
              preview: uploadedUrl
            }
          }
        }

        if (
          updatedBannersState[i].title ||
          updatedBannersState[i].subtitle ||
          updatedBannersState[i].banner_url ||
          updatedBannersState[i].cta ||
          updatedBannersState[i].tag
        ) {
          finalBannersToSave.push({
            title: updatedBannersState[i].title || '',
            subtitle: updatedBannersState[i].subtitle || '',
            cta: updatedBannersState[i].cta || '',
            tag: updatedBannersState[i].tag || '',
            banner_url: updatedBannersState[i].banner_url || null
          })
        }
      }
      setBanners(updatedBannersState)

      const firstBanner = finalBannersToSave[0] || null

      const { error } = await supabase
        .from('stores')
        .update({
          campaign_title: firstBanner ? firstBanner.title : null,
          campaign_subtitle: firstBanner ? firstBanner.subtitle : null,
          campaign_cta: firstBanner ? firstBanner.cta : null,
          campaign_tag: firstBanner ? firstBanner.tag : null,
          campaign_banner_url: firstBanner ? firstBanner.banner_url : null,
          banners: finalBannersToSave,
          marquee_text: marqueeText || null,
          marketing_reels: reels,
          marketing_reels_title: reelsTitle.trim() || 'Assista e Compre · Reels'
        })
        .eq('id', storeId)

      if (error) {
        if (error.code === '42703') {
          throw new Error(
            'Execute a migração supabase/migrations/20261230_add_store_marketing_reels.sql no SQL Editor do Supabase para salvar os vídeos Reels.'
          )
        }
        throw error
      }

      setMessage({ type: 'success', text: 'Campanhas, Banners e Reels salvos com sucesso na vitrine!' })
      setTimeout(() => setMessage(null), 4000)
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Erro ao salvar configurações de marketing.' })
    } finally {
      setSaveLoading(false)
    }
  }

  const previewVideoId = extractYouTubeVideoId(newReelUrl)

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-[60vh]">
        <Loader2 className="w-8 h-8 animate-spin text-rose-500" />
      </div>
    )
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6 animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-800 dark:text-white flex items-center gap-2">
            <Megaphone className="w-6 h-6 text-rose-500" /> Marketing & Campanhas
          </h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400">
            Gerencie os banners principais, barra promocional e os vídeos estilo Shorts / Reels exibidos na sua loja.
          </p>
        </div>

        {storeId && (
          <a
            href={`/store/${storeId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-slate-50 text-xs font-bold text-slate-700 dark:text-zinc-200 flex items-center gap-1.5 w-fit"
          >
            <ExternalLink className="w-3.5 h-3.5 text-rose-500" /> Ver Vitrine
          </a>
        )}
      </div>

      {message && (
        <div
          className={`p-4 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
            message.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-950/30 dark:border-emerald-900/40 dark:text-emerald-300'
              : 'bg-rose-50 border-rose-200 text-rose-700 dark:bg-rose-950/30 dark:border-rose-900/40 dark:text-rose-300'
          }`}
        >
          {message.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
          )}
          <span>{message.text}</span>
        </div>
      )}

      <form onSubmit={handleSaveAll} className="space-y-6">
        {/* SECTION 1: HERO BANNERS & MARQUEE */}
        <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-slate-100 dark:border-zinc-800/80 shadow-sm space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 border-b border-slate-50 dark:border-zinc-800/60 pb-2">
            <h2 className="text-sm font-bold text-slate-700 dark:text-zinc-200 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-rose-500" /> Carrossel de Campanhas (Banners Hero)
            </h2>
            <span className="text-[10px] text-slate-400">Configure até 3 banners rotativos de ponta a ponta</span>
          </div>

          <div className="flex items-center gap-1 bg-slate-50 dark:bg-zinc-950 p-1 rounded-xl w-fit border border-slate-100 dark:border-zinc-800">
            {[0, 1, 2].map((idx) => {
              const isActive = activeBannerIndex === idx
              const b = banners[idx]
              const isConfigured = b.title || b.preview
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveBannerIndex(idx)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                    isActive
                      ? 'bg-rose-600 text-white shadow-sm'
                      : 'text-slate-500 hover:text-slate-700 dark:text-zinc-400 hover:bg-slate-100/50 dark:hover:bg-zinc-900'
                  }`}
                >
                  <span>Banner {idx + 1}</span>
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isConfigured
                        ? isActive
                          ? 'bg-white'
                          : 'bg-emerald-500'
                        : 'bg-slate-300 dark:bg-zinc-700'
                    }`}
                  />
                </button>
              )
            })}
          </div>

          {activeBannerIndex > 0 && !isProUser ? (
            <div className="p-6 bg-slate-50 dark:bg-zinc-950 rounded-xl border border-slate-200/50 dark:border-zinc-800 text-center space-y-3">
              <Sparkles className="w-8 h-8 text-rose-500 mx-auto" />
              <h4 className="text-sm font-bold text-slate-800 dark:text-white">
                Banners Extras são Exclusivos do Plano Pro
              </h4>
              <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-sm mx-auto">
                No Plano Grátis você pode configurar 1 banner ativo. Atualize para o Plano Pro para liberar até 3 banners rotativos!
              </p>
              <Link
                href="/dashboard/billing"
                className="inline-block px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs"
              >
                Conhecer Plano Pro
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-semibold pt-2">
              <div className="col-span-2">
                <label className="block text-slate-400 dark:text-zinc-500 mb-1">
                  Título da Campanha (Banner {activeBannerIndex + 1})
                </label>
                <input
                  type="text"
                  placeholder="Ex: Coleção Especial Natal ✨"
                  value={banners[activeBannerIndex].title}
                  onChange={(e) => handleBannerFieldChange('title', e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50/50 dark:bg-zinc-950/50 focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div className="col-span-2">
                <label className="block text-slate-400 dark:text-zinc-500 mb-1">Subtítulo / Descrição</label>
                <textarea
                  rows={2}
                  placeholder="Ex: Descubra cosméticos com até 30% OFF selecionados especialmente."
                  value={banners[activeBannerIndex].subtitle}
                  onChange={(e) => handleBannerFieldChange('subtitle', e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50/50 dark:bg-zinc-950/50 focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div>
                <label className="block text-slate-400 dark:text-zinc-500 mb-1">Texto do Botão (CTA)</label>
                <input
                  type="text"
                  placeholder="Ex: Ver Coleção"
                  value={banners[activeBannerIndex].cta}
                  onChange={(e) => handleBannerFieldChange('cta', e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50/50 dark:bg-zinc-950/50 focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div>
                <label className="block text-slate-400 dark:text-zinc-500 mb-1">Filtrar por Categoria / Tag</label>
                <input
                  type="text"
                  placeholder="Ex: Boca"
                  value={banners[activeBannerIndex].tag}
                  onChange={(e) => handleBannerFieldChange('tag', e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50/50 dark:bg-zinc-950/50 focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div className="col-span-2">
                <label className="block text-slate-400 dark:text-zinc-500 mb-1">
                  Texto da Barra de Anúncios Rotativa
                </label>
                <input
                  type="text"
                  placeholder="Ex: ⚡ FRETE GRÁTIS ACIMA DE R$ 150 • 💳 PARCELE EM ATÉ 3X SEM JUROS"
                  value={marqueeText}
                  onChange={(e) => setMarqueeText(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50/50 dark:bg-zinc-950/50 focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div className="col-span-2 space-y-2 pt-2">
                <label className="block text-slate-400 dark:text-zinc-500">
                  Imagem do Banner {activeBannerIndex + 1} (Hero)
                </label>
                <div className="flex flex-col md:flex-row items-center gap-4">
                  <div className="w-full md:w-72 h-28 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 flex items-center justify-center overflow-hidden flex-shrink-0">
                    {banners[activeBannerIndex].preview ? (
                      <img
                        src={banners[activeBannerIndex].preview!}
                        alt={`Banner ${activeBannerIndex + 1}`}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="text-center p-2 text-slate-400">
                        <ImageIcon className="w-6 h-6 mx-auto mb-1 opacity-60" />
                        <span className="text-[10px]">Sem banner (usará gradiente)</span>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-col gap-2">
                    <label className="flex items-center gap-2 px-3 py-2 border border-dashed border-slate-300 hover:border-rose-500 rounded-xl cursor-pointer text-[11px] font-bold hover:text-rose-500 transition-colors w-fit">
                      <Upload className="w-3.5 h-3.5" /> Escolher Banner {activeBannerIndex + 1}
                      <input type="file" accept="image/*" onChange={handleBannerFileChange} className="hidden" />
                    </label>
                    {banners[activeBannerIndex].preview && (
                      <button
                        type="button"
                        onClick={handleRemoveBanner}
                        className="text-[10px] text-rose-500 hover:underline text-left w-fit"
                      >
                        Remover Banner {activeBannerIndex + 1}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* SECTION 2: YOUTUBE SHORTS / REELS MARKETING */}
        <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-slate-100 dark:border-zinc-800/80 shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-50 dark:border-zinc-800/60 pb-2">
            <h2 className="text-sm font-bold text-slate-700 dark:text-zinc-200 flex items-center gap-2">
              <Film className="w-4 h-4 text-rose-500" /> Seção de Vídeos (YouTube Shorts / Reels)
            </h2>
            <span className="text-[10px] text-slate-400">
              Suba seus vídeos no YouTube e cole os links aqui para exibir como Reels na loja
            </span>
          </div>

          <div className="text-xs font-semibold">
            <label className="block text-slate-400 dark:text-zinc-500 mb-1">
              Título da Seção na Vitrine
            </label>
            <input
              type="text"
              value={reelsTitle}
              onChange={(e) => setReelsTitle(e.target.value)}
              placeholder="Ex: Assista e Compre · Reels"
              className="w-full md:w-96 px-3 py-2 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50/50 dark:bg-zinc-950/50 focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
          </div>

          {/* Add new YouTube Reel box */}
          <div className="p-4 rounded-xl bg-slate-50/80 dark:bg-zinc-950/50 border border-slate-200/70 dark:border-zinc-800 space-y-3 text-xs">
            <span className="block text-[11px] font-bold text-slate-700 dark:text-zinc-200">
              Adicionar Novo Vídeo do YouTube / Shorts
            </span>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
              <div className="md:col-span-5">
                <label className="block text-[10px] text-slate-400 mb-1">URL do YouTube / Shorts *</label>
                <input
                  type="url"
                  value={newReelUrl}
                  onChange={(e) => {
                    setNewReelUrl(e.target.value)
                    setReelUrlError(null)
                  }}
                  placeholder="https://youtube.com/shorts/..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 focus:outline-none focus:ring-2 focus:ring-rose-500 font-mono text-[11px]"
                />
              </div>

              <div className="md:col-span-3">
                <label className="block text-[10px] text-slate-400 mb-1">Título curto (opcional)</label>
                <input
                  type="text"
                  value={newReelTitle}
                  onChange={(e) => setNewReelTitle(e.target.value)}
                  placeholder="Ex: Testando o Gloss ✨"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div className="md:col-span-4">
                <label className="block text-[10px] text-slate-400 mb-1">Produto vinculado (opcional)</label>
                <select
                  value={newReelProductId}
                  onChange={(e) => setNewReelProductId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 focus:outline-none focus:ring-2 focus:ring-rose-500"
                >
                  <option value="">Nenhum produto vinculado</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (R$ {Number(p.sale_price).toFixed(2)})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {previewVideoId && (
              <div className="flex items-center gap-3 p-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-emerald-200 dark:border-emerald-900/40">
                <img
                  src={getYouTubeThumbnailUrl(previewVideoId)}
                  alt="Miniatura YouTube"
                  className="w-12 h-16 rounded-lg object-cover bg-black flex-shrink-0"
                />
                <div className="text-[11px]">
                  <p className="font-bold text-emerald-600 dark:text-emerald-400">
                    ✓ Vídeo do YouTube reconhecido!
                  </p>
                  <p className="text-slate-400 font-mono text-[10px]">ID: {previewVideoId}</p>
                </div>
              </div>
            )}

            {reelUrlError && <p className="text-[11px] font-semibold text-rose-500">{reelUrlError}</p>}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleAddReel}
                disabled={!newReelUrl.trim()}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-black dark:bg-zinc-800 dark:hover:bg-zinc-700 text-white font-bold text-xs flex items-center gap-1.5 disabled:opacity-40"
              >
                <Plus className="w-3.5 h-3.5" /> Adicionar Vídeo à Vitrine
              </button>
            </div>
          </div>

          {/* List of added Reels */}
          {reels.length === 0 ? (
            <div className="py-10 text-center border border-dashed border-slate-200 dark:border-zinc-800 rounded-xl text-slate-400 space-y-1.5">
              <Play className="w-8 h-8 mx-auto opacity-30" />
              <p className="text-xs font-semibold">Nenhum vídeo adicionado ainda.</p>
              <p className="text-[11px]">Cole acima o link de um YouTube Shorts para ativar a seção Reels na sua loja.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {reels.map((reel, idx) => {
                const linkedProd = products.find((p) => p.id === reel.product_id)
                return (
                  <div
                    key={reel.id}
                    className="rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-slate-50/40 dark:bg-zinc-950/40 p-3 flex gap-3 items-start"
                  >
                    <div className="relative w-16 h-24 rounded-lg overflow-hidden bg-black flex-shrink-0">
                      <img
                        src={getYouTubeThumbnailUrl(reel.video_id)}
                        alt={reel.title || 'Reel'}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                        <Play className="w-5 h-5 text-white fill-white" />
                      </div>
                    </div>

                    <div className="flex-1 min-w-0 space-y-1.5 text-xs">
                      <p className="font-bold text-slate-800 dark:text-zinc-100 truncate">
                        {reel.title || `Vídeo #${idx + 1}`}
                      </p>
                      <p className="text-[10px] text-slate-400 font-mono truncate">{reel.video_id}</p>
                      {linkedProd && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 px-2 py-0.5 rounded-full max-w-full truncate">
                          <ShoppingBag className="w-2.5 h-2.5 flex-shrink-0" />
                          <span className="truncate">{linkedProd.name}</span>
                        </span>
                      )}

                      <div className="flex items-center gap-1 pt-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMoveReel(idx, -1)}
                          className="p-1 rounded border border-slate-200 dark:border-zinc-800 hover:bg-white disabled:opacity-30"
                          title="Mover antes"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === reels.length - 1}
                          onClick={() => handleMoveReel(idx, 1)}
                          className="p-1 rounded border border-slate-200 dark:border-zinc-800 hover:bg-white disabled:opacity-30"
                          title="Mover depois"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveReel(reel.id)}
                          className="p-1 rounded border border-rose-200 dark:border-rose-900/40 text-rose-600 hover:bg-rose-50 ml-auto"
                          title="Remover vídeo"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Save Button */}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saveLoading}
            className="px-6 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs uppercase tracking-wider shadow-lg shadow-rose-500/20 flex items-center gap-1.5 transition-all active:scale-[0.98]"
          >
            {saveLoading && <Loader2 className="w-4 h-4 animate-spin" />}
            Salvar Campanhas & Reels
          </button>
        </div>
      </form>
    </div>
  )
}

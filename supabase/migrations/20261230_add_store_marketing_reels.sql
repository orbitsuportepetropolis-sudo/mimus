-- =========================================================================
-- MIGRAÇÃO: SEÇÃO DE MARKETING (YOUTUBE SHORTS / REELS) NA VITRINE
-- =========================================================================

ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS marketing_reels jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS marketing_reels_title text;

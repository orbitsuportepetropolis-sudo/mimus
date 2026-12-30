export interface MarketingReel {
  id: string
  url: string
  video_id: string
  title: string
  product_id?: string | null
}

/**
 * Extracts a YouTube video ID from any standard YouTube URL:
 * - https://www.youtube.com/shorts/VIDEO_ID
 * - https://youtube.com/shorts/VIDEO_ID?feature=share
 * - https://youtu.be/VIDEO_ID
 * - https://www.youtube.com/watch?v=VIDEO_ID
 * - https://www.youtube.com/embed/VIDEO_ID
 */
export function extractYouTubeVideoId(rawUrl: string): string | null {
  const input = (rawUrl || '').trim()
  if (!input) return null

  // Direct 11-char ID fallback
  if (/^[a-zA-Z0-9_-]{11}$/.test(input)) {
    return input
  }

  try {
    const normalized = /^https?:\/\//i.test(input) ? input : `https://${input}`
    const url = new URL(normalized)
    const host = url.hostname.replace(/^www\./, '').toLowerCase()

    if (host === 'youtu.be') {
      const id = url.pathname.split('/').filter(Boolean)[0]
      return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null
    }

    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
      const parts = url.pathname.split('/').filter(Boolean)
      if (parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live') {
        const id = parts[1]
        return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null
      }
      const v = url.searchParams.get('v')
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) {
        return v
      }
    }
  } catch {
    // Fallback regex
    const match = input.match(/(?:shorts\/|youtu\.be\/|v=|embed\/)([a-zA-Z0-9_-]{11})/)
    if (match?.[1]) return match[1]
  }

  return null
}

export function getYouTubeThumbnailUrl(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
}

export function getYouTubeEmbedUrl(videoId: string): string {
  return `https://www.youtube.com/embed/${videoId}?autoplay=1&rel=0&playsinline=1&modestbranding=1`
}

export interface ShippingQuoteOption {
  id: number
  name: string
  company_name: string
  company_picture: string | null
  price: number
  delivery_time: number
  delivery_range?: {
    min: number
    max: number
  } | null
}

export interface ShippingCalculateResponse {
  free_shipping: boolean
  free_shipping_reason?: 'store_free_shipping' | 'products_free_shipping' | null
  options: ShippingQuoteOption[]
  origin_postal_code?: string
  destination_postal_code?: string
  error?: string
  code?: 'NO_ORIGIN_CEP' | 'NO_TOKEN' | 'INVALID_CEP' | 'API_ERROR' | 'NO_OPTIONS'
}

// Dimensões e peso padrão para cosméticos quando não preenchidos no cadastro do produto
export const DEFAULT_SHIPPING_DIMENSIONS = {
  weight: 0.3, // kg
  width: 11,   // cm
  height: 6,   // cm
  length: 16   // cm
} as const

export function sanitizePostalCode(cep: string | null | undefined): string {
  return (cep || '').replace(/\D/g, '').slice(0, 8)
}

export function formatPostalCode(cep: string): string {
  const digits = sanitizePostalCode(cep)
  if (digits.length <= 5) return digits
  return `${digits.slice(0, 5)}-${digits.slice(5)}`
}

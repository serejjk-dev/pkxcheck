import type { MetadataRoute } from 'next'
import { monetization } from '@/config/monetization.config'
import { SITE } from '@/config/site'

export const dynamic = 'force-static'

const PATHS = ['', '/method', '/learn', '/privacy', '/disclosure', '/report', ...(monetization.blocks.donations ? ['/support'] : []), '/business']

export default function sitemap(): MetadataRoute.Sitemap {
  return PATHS.map((p) => ({ url: `https://${SITE.domain}${p}` }))
}

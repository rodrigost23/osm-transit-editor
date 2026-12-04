import { useEffect, useState } from 'react'
import { networkLogo } from '@/core/data/logos'
import { logoFetch, logoStore } from './logo-store'

/** The Commons file of the small symbol (Wikidata P2910) of a line's network, or null while loading or when there is none. */
export function useNetworkSymbol(tags: Record<string, string> | undefined): string | null {
  const wikidata = tags?.['network:wikidata'] ?? ''
  const line = tags?.wikidata ?? ''
  const key = `${wikidata}|${line}`
  const [found, setFound] = useState<{ key: string; file: string | null }>({ key, file: null })
  useEffect(() => {
    if (!wikidata && !line) return
    let current = true
    void networkLogo({ 'network:wikidata': wikidata, wikidata: line }, logoStore, logoFetch, Date.now, 'P2910').then((file) => {
      if (current) setFound({ key, file })
    })
    return () => {
      current = false
    }
  }, [key, wikidata, line])
  return found.key === key ? found.file : null
}

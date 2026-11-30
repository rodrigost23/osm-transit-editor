import { useEffect, useState } from 'react'
import { IndexedDbStore } from '@/core/data/idb-store'
import { logoUrl, networkLogo } from '@/core/data/logos'
import { LayeredStore, MemoryStore } from '@/core/data/store'

const store = new LayeredStore(new MemoryStore(100), new IndexedDbStore())
const fetchFn = (url: string) => fetch(url)

interface NetworkLogoProps {
  /** The tags of the line, as shown: network, network:wikidata and wikidata. */
  tags: Record<string, string>
  /** The height of the logo in pixels. */
  size: number
  className?: string
}

/** The logo of the line's network. Shows nothing, and takes no room, when the network has none or it is still loading. */
export function NetworkLogo({ tags, size, className }: NetworkLogoProps) {
  const wikidata = tags['network:wikidata'] ?? ''
  const line = tags.wikidata ?? ''
  const key = `${wikidata}|${line}`
  // The result is kept with the item it was found for, so a change of line never shows the old logo.
  const [result, setResult] = useState<{ key: string; file: string | null; failed: boolean }>({ key, file: null, failed: false })
  useEffect(() => {
    let current = true
    void networkLogo({ 'network:wikidata': wikidata, wikidata: line }, store, fetchFn).then((found) => {
      if (current) setResult({ key: `${wikidata}|${line}`, file: found, failed: false })
    })
    return () => {
      current = false
    }
  }, [wikidata, line])
  const file = result.key === key && !result.failed ? result.file : null
  if (!file) return null
  return (
    <img
      src={logoUrl(file, size * 6)}
      alt={tags.network ? `${tags.network} logo` : ''}
      height={size}
      style={{ height: size, width: 'auto', maxWidth: size * 5 }}
      className={className}
      loading="lazy"
      decoding="async"
      onError={() => setResult({ key, file, failed: true })}
    />
  )
}

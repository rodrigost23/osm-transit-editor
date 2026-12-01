import { useEffect, useState, type ReactNode } from 'react'
import { IndexedDbStore } from '@/core/data/idb-store'
import { type ImageProperty, logoUrl, networkLogo, onLogoRevalidation } from '@/core/data/logos'
import { LayeredStore, MemoryStore } from '@/core/data/store'

const store = new LayeredStore(new MemoryStore(100), new IndexedDbStore())
const fetchFn = (url: string) => fetch(url)

interface NetworkImageProps {
  /** The tags of the line, as shown: network, network:wikidata and wikidata. */
  tags: Record<string, string>
  /** The height of the image in pixels. */
  size: number
  className?: string
  /** The image to show: the full logo, or the small symbol that replaces the mode icon. */
  property?: ImageProperty
  /** Shown instead when the network has no such image, or it is still loading. */
  fallback?: ReactNode
}

/** The network's logo or symbol. Shows the fallback, or nothing, when the network has none. */
export function NetworkLogo({ tags, size, className, property = 'P154', fallback = null }: NetworkImageProps) {
  const wikidata = tags['network:wikidata'] ?? ''
  const line = tags.wikidata ?? ''
  const key = `${property}|${wikidata}|${line}`
  // The result is kept with the item it was found for, so a change of line never shows the old image.
  const [result, setResult] = useState<{ key: string; file: string | null; failed: boolean }>({ key, file: null, failed: false })
  // Bumped by the Refresh button, so an image already on screen asks Wikidata again.
  const [revision, setRevision] = useState(0)
  useEffect(() => onLogoRevalidation(() => setRevision((n) => n + 1)), [])
  useEffect(() => {
    let current = true
    void networkLogo({ 'network:wikidata': wikidata, wikidata: line }, store, fetchFn, Date.now, property).then((found) => {
      if (current) setResult({ key, file: found, failed: false })
    })
    return () => {
      current = false
    }
  }, [key, wikidata, line, property, revision])
  const file = result.key === key && !result.failed ? result.file : null
  if (!file) return <>{fallback}</>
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

import { IndexedDbStore } from '@/core/data/idb-store'
import { LayeredStore, MemoryStore } from '@/core/data/store'

/** The cache of logo lookups shared by every place that shows a network's logo or symbol. */
export const logoStore = new LayeredStore(new MemoryStore(100), new IndexedDbStore())
export const logoFetch = (url: string) => fetch(url)

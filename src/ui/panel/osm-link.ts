import { config } from '@/core/config'

/** The OSM web page of an element, so its id can be opened and checked. */
export const osmLink = (kind: string, id: number) => `${config.osmWebUrl.replace(/\/$/, '')}/${kind}/${id}`

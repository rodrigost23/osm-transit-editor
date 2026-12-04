import { Route } from 'lucide-react'
import { MODE_ICONS } from './mode-icons'


/** The transport mode of a route as an icon in the current text colour. Its label is the mode's text, shown next to it. */
export function ModeIcon({ mode, className }: { mode: string; className?: string }) {
  const Icon = MODE_ICONS[mode] ?? Route
  return <Icon aria-hidden="true" focusable="false" size={14} strokeWidth={2} className={className} />
}

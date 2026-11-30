import * as React from 'react'
import { cn } from '@/lib/utils'

/** The one text field style. Modified fields add their own warning border on top. */
export const inputClass = 'h-8 min-w-0 w-full rounded-md border border-border bg-surface px-2 focus-visible:outline-none focus-visible:shadow-focus'

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  /** Shows the value as code, for OSM keys and values. */
  mono?: boolean
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(function Input({ mono = false, className, ...props }, ref) {
  return <input ref={ref} className={cn(inputClass, mono ? 'ui-code' : 'text-[13px]', className)} {...props} />
})

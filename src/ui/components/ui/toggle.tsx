import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'
import { Toggle as TogglePrimitive } from 'radix-ui'

const toggleVariants = cva(
  'inline-flex items-center justify-center gap-2 rounded-md text-[13px] leading-5 font-medium whitespace-nowrap cursor-pointer text-ink-muted transition-colors duration-120 ease-out outline-none hover:bg-surface-hover focus-visible:shadow-focus disabled:cursor-not-allowed disabled:text-ink-disabled aria-invalid:border-danger data-[state=on]:border-transparent data-[state=on]:bg-surface-inverse data-[state=on]:text-ink-inverse [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*=size-])]:size-4',
  {
    variants: {
      variant: {
        default: 'bg-transparent',
        outline:
          'border border-border bg-surface shadow-control hover:bg-surface-hover',
      },
      size: {
        default: 'h-8 min-w-8 px-2',
        sm: 'h-7 min-w-7 px-1.5',
        lg: 'h-9 min-w-9 px-2.5',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
)

function Toggle({
  className,
  variant,
  size,
  ...props
}: React.ComponentProps<typeof TogglePrimitive.Root> &
  VariantProps<typeof toggleVariants>) {
  return (
    <TogglePrimitive.Root
      data-slot='toggle'
      className={cn(toggleVariants({ variant, size, className }))}
      {...props}
    />
  )
}

// toggle-group reuses the variant helper, so this file exports it alongside the component.
// oxlint-disable-next-line react/only-export-components
export { Toggle, toggleVariants }

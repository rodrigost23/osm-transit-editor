import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

// One primary action per panel; the rest are neutral. Text is 13px, with a focus ring that stays visible over any colour.
const buttonVariants = cva(
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md border text-[13px] leading-5 transition-colors duration-120 ease-out cursor-pointer focus-visible:outline-none focus-visible:shadow-focus disabled:cursor-not-allowed disabled:border-border-subtle disabled:bg-surface-sunken disabled:text-ink-disabled aria-busy:cursor-progress',
  {
    variants: {
      variant: {
        neutral: 'border-border bg-surface text-ink hover:bg-surface-hover active:bg-surface-pressed',
        primary:
          'border-accent bg-accent font-semibold text-on-accent hover:border-accent-hover hover:bg-accent-hover active:border-accent-pressed active:bg-accent-pressed',
        ghost: 'border-transparent bg-transparent text-ink hover:bg-surface-hover active:bg-surface-pressed',
        danger: 'border-danger bg-surface text-danger hover:bg-danger-tint',
      },
      size: {
        sm: 'h-7 px-2',
        default: 'h-8 px-3',
        lg: 'h-9 px-4',
        icon: 'size-9 px-0',
      },
    },
    defaultVariants: { variant: 'neutral', size: 'default' },
  },
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button'
    return <Comp ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props} />
  },
)
Button.displayName = 'Button'

import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'

import { cn } from '@/lib/utils'

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-all disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive",
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary/90',
        /** The one main action of a sign-in page. */
        brand: 'bg-brand font-bold text-brand-foreground hover:bg-brand/85',
        destructive:
          'bg-destructive text-white hover:bg-destructive/90 focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40 dark:bg-destructive/60',
        outline:
          'border bg-background shadow-xs hover:bg-accent hover:text-accent-foreground dark:bg-input/30 dark:border-input dark:hover:bg-input/50 dark:hover:text-foreground',
        secondary:
          'bg-secondary text-secondary-foreground hover:bg-secondary/80',
        ghost:
          'hover:bg-accent hover:text-accent-foreground dark:hover:bg-accent/50 dark:hover:text-foreground',
        link: 'text-primary underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-9 px-4 py-2 has-[>svg]:px-3',
        sm: 'h-8 rounded-md gap-1.5 px-3 has-[>svg]:px-2.5',
        lg: 'h-10 rounded-md px-6 has-[>svg]:px-4',
        icon: 'size-9',
        'icon-sm': 'size-8',
        'icon-lg': 'size-10',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

// Hover text colours of the outline / ghost variants (accent-foreground = white in light mode).
const VARIANT_HOVER_TEXT = /(^|\s)(dark:)?hover:text-\S+/g

/** The variant's classes. A button that sets its own hover background (e.g. `hover:bg-destructive/10`,
 * a pale tint) but no hover text colour keeps its own text colour on hover: the variant's hover text
 * (white, made for the navy accent background) would make it invisible on the pale tint. */
function variantClasses(variant: VariantProps<typeof buttonVariants>['variant'],
                        size: VariantProps<typeof buttonVariants>['size'], className?: string) {
  const base = buttonVariants({ variant, size })
  const ownHoverBg = !!className && /(^|\s)(dark:)?hover:bg-/.test(className)
  const ownHoverText = !!className && /(^|\s)(dark:)?hover:text-/.test(className)
  return ownHoverBg && !ownHoverText ? base.replace(VARIANT_HOVER_TEXT, ' ') : base
}

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot : 'button'

  return (
    <Comp
      data-slot="button"
      className={cn(variantClasses(variant, size, className), className)}
      {...props}
    />
  )
}

export { Button, buttonVariants }

import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg text-sm font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#09090b]/15 disabled:pointer-events-none disabled:opacity-50 cursor-pointer',
  {
    variants: {
      variant: {
        default:
          'bg-[#09090b] text-white shadow-[0_1px_2px_rgba(9,9,11,0.12)] hover:bg-[#18181b] active:scale-[0.99]',
        secondary:
          'bg-[#f4f4f5] text-[#09090b] border border-[#e4e4e7] hover:bg-[#e4e4e7]/70',
        outline:
          'bg-white text-[#09090b] border border-[#e4e4e7] shadow-[0_1px_2px_rgba(9,9,11,0.03)] hover:bg-[#fafafa] hover:border-[#d4d4d8]',
        ghost: 'text-[#52525b] hover:bg-[#f4f4f5] hover:text-[#09090b]',
        destructive:
          'bg-rose-600 text-white hover:bg-rose-700 shadow-[0_1px_2px_rgba(225,29,72,0.18)]',
      },
      size: {
        sm: 'h-8 px-2.5 text-xs',
        default: 'h-9 px-3.5 text-sm',
        lg: 'h-10 px-4 text-sm',
        icon: 'h-8 w-8',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = 'button', ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
);
Button.displayName = 'Button';

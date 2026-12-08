import type { ButtonHTMLAttributes } from 'react'

type Variant = 'primary' | 'secondary' | 'quiet'

const VARIANT: Record<Variant, string> = {
  // Check: inverted text/bg (DESIGN.md).
  primary: 'bg-text text-bg hover:bg-text/85 font-medium',
  secondary: 'border border-muted text-text hover:bg-surface',
  quiet: 'text-text underline decoration-line underline-offset-4 hover:decoration-text',
}

export function Button({
  variant = 'secondary',
  className = '',
  type = 'button',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  const box = variant === 'quiet' ? 'h-auto px-0' : 'h-10 px-4 rounded-sm'
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 whitespace-nowrap text-base transition-[background-color,opacity,transform] active:translate-y-px disabled:opacity-50 ${box} ${VARIANT[variant]} ${className}`}
      {...props}
    />
  )
}

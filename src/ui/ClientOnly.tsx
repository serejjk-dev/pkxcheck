'use client'
import { useSyncExternalStore, type ReactNode } from 'react'

const subscribe = () => () => {}

// Renders children only after hydration. Used for Radix parts that emit inline style attributes
// during server rendering, which the static CSP (style-src 'self') would block.
export function ClientOnly({ children, fallback = null }: { children: ReactNode; fallback?: ReactNode }) {
  const mounted = useSyncExternalStore(subscribe, () => true, () => false)
  return mounted ? children : fallback
}

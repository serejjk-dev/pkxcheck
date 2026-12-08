// The key-layers mark: address, hash, then a hatched key plate.
export function Logo() {
  return (
    <span className="inline-flex items-center gap-2" translate="no">
      <span aria-hidden="true" className="inline-flex h-3 items-stretch gap-0.5">
        <span className="w-1.5 bg-text" />
        <span className="w-1.5 bg-text" />
        <span className="hatch w-3 text-exposed" />
      </span>
      <span className="text-lg font-semibold tracking-tight">PKX</span>
    </span>
  )
}

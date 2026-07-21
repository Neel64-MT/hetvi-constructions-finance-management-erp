/** Green square mark with white “F” — used in sidebar and auth screens. */
export default function BrandMark({ className = '' }: { className?: string }) {
  return (
    <span className={`brand-mark ${className}`.trim()} aria-hidden="true">
      F
    </span>
  )
}

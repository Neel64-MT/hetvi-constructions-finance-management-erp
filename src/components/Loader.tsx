/** Animated bars + ball indicator for page-level data fetches. */
export default function Loader() {
  return (
    <div className="loader" role="status" aria-label="Loading">
      <div className="loader__bar" />
      <div className="loader__bar" />
      <div className="loader__bar" />
      <div className="loader__bar" />
      <div className="loader__bar" />
      <div className="loader__ball" />
    </div>
  )
}

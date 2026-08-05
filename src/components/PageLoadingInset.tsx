import Loader from './Loader'

/** Full inset overlay while a page fetches data. */
export default function PageLoadingInset({ fullscreen = false }: { fullscreen?: boolean }) {
  return (
    <div
      className={`page-loading-inset${fullscreen ? ' page-loading-inset--fullscreen' : ''}`}
      aria-busy="true"
      aria-live="polite"
    >
      <Loader />
    </div>
  )
}

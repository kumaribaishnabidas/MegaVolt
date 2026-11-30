export default function LoadingSkeleton({ variant = "list", rows = 4 }) {
  const count = Math.max(1, Math.min(12, Number(rows) || 4));
  return (
    <div className="space-y-3 p-5" role="status" aria-label="Loading content" aria-busy="true">
      <span className="sr-only">Loading content…</span>
      {Array.from({ length: count }, (_, index) => (
        variant === "table" ? (
          <div key={index} className="grid grid-cols-2 gap-3 border-b border-white/[0.06] py-3 sm:grid-cols-6">
            <span className="skeleton-bar h-4 w-3/4" />
            <span className="skeleton-bar hidden h-4 w-2/3 sm:block" />
            <span className="skeleton-bar hidden h-4 w-1/2 sm:block" />
            <span className="skeleton-bar hidden h-4 w-3/4 sm:block" />
            <span className="skeleton-bar hidden h-4 w-1/2 sm:block" />
            <span className="skeleton-bar h-4 w-1/2 justify-self-end" />
          </div>
        ) : (
          <div key={index} className="flex items-center gap-4 rounded-xl border border-white/[0.06] p-4">
            <span className="skeleton-bar h-5 w-5 rounded-md" />
            <div className="min-w-0 flex-1 space-y-2">
              <span className="skeleton-bar block h-4 w-1/3" />
              <span className="skeleton-bar block h-3 w-2/3" />
            </div>
            <span className="skeleton-bar hidden h-8 w-24 sm:block" />
          </div>
        )
      ))}
    </div>
  );
}

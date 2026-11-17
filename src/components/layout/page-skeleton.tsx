/**
 * Placeholder shown instantly while a page's data loads.
 *
 * Used by the loading.tsx files. Each loading.tsx wraps the page in its
 * folder (and pages below) in a <Suspense> boundary. On a client-side
 * navigation only the part below the shared layout re-renders, so a
 * boundary higher up doesn't help. The dev server checks this for every
 * route.
 *
 * RULE: every page that reads data gets a loading.tsx in its own folder.
 */
export function PageSkeleton() {
  return (
    <div className="animate-pulse" aria-busy="true" aria-label="Loading">
      <div className="mb-6 space-y-2">
        <div className="h-7 w-48 rounded-lg bg-subtle" />
        <div className="h-4 w-72 max-w-full rounded bg-subtle" />
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-24 rounded-xl border border-border bg-surface"
          />
        ))}
      </div>
      <div className="mt-6 h-64 rounded-xl border border-border bg-surface" />
    </div>
  );
}

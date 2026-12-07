export function ResultSkeleton({
  count = 8,
  columns = 4,
}: {
  count?: number;
  columns?: 4 | 2;
}) {
  const gridClass =
    columns === 2
      ? "grid grid-cols-1 gap-3.5 sm:grid-cols-2"
      : "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4";

  return (
    <div className={gridClass} aria-busy="true" aria-label="Memuat hasil pencarian">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="animate-pulse overflow-hidden rounded-2xl border border-[#303540] bg-[#14171F]"
        >
          <div className="aspect-[16/10] w-full bg-[#20232A]" />
          <div className="space-y-2.5 p-3.5">
            <div className="flex justify-between gap-2">
              <div className="h-4 w-2/3 rounded bg-[#20232A]" />
              <div className="h-4 w-10 rounded bg-[#20232A]" />
            </div>
            <div className="h-3 w-1/2 rounded bg-[#20232A]" />
            <div className="h-3 w-4/5 rounded bg-[#20232A]" />
          </div>
        </div>
      ))}
    </div>
  );
}

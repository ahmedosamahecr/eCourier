import { Skeleton } from '@/components/ui/Primitives';
import { BrandedLoader } from '@/components/brand/BrandedLoader';

export default function DashboardLoading() {
  return (
    <div className="p-5 lg:p-8 space-y-8" aria-busy="true" aria-label="جارٍ التحميل">
      <BrandedLoader compact announce={false} />
      <div className="space-y-2">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-80" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-32 rounded-md" />
        ))}
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] gap-5">
        <Skeleton className="h-72 rounded-md" />
        <Skeleton className="h-72 rounded-md" />
      </div>
    </div>
  );
}

import { Skeleton } from '@/components/ui/Primitives';
import { BrandedLoader } from '@/components/brand/BrandedLoader';

export default function AdminLoading() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="جارٍ التحميل">
      <BrandedLoader compact announce={false} />
      <div className="space-y-2">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-72" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-32 rounded-md" />
        ))}
      </div>
      <Skeleton className="h-80 rounded-md" />
    </div>
  );
}

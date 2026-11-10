import { Skeleton } from '@/components/ui/Primitives';
import { BrandedLoader } from '@/components/brand/BrandedLoader';

export default function LandingLoading() {
  return (
    <div className="min-h-screen" aria-busy="true" aria-label="جارٍ التحميل">
      <BrandedLoader compact announce={false} />
      <div className="h-16 border-b bg-card" />
      <div className="max-w-6xl mx-auto px-5 pt-16 grid lg:grid-cols-2 gap-12 items-center">
        <div className="space-y-5">
          <Skeleton className="h-7 w-40 rounded-full" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-4/5" />
          <Skeleton className="h-5 w-3/4" />
          <div className="flex gap-3 pt-2">
            <Skeleton className="h-12 w-40" />
            <Skeleton className="h-12 w-32" />
          </div>
        </div>
        <Skeleton className="h-80 rounded-lg" />
      </div>
    </div>
  );
}

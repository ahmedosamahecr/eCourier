import type { Vendor } from '@/types';
import { Avatar } from '@/components/ui/Primitives';
import { cn } from '@/lib/utils';

const IMAGE_SIZE = { sm: 'size-8', md: 'size-10', lg: 'size-12' } as const;

/** Tenant logo with the same initials fallback across dashboard, landing, tracking and portal. */
export function TenantBrandMark({ vendor, size = 'md', className }: { vendor: Vendor; size?: keyof typeof IMAGE_SIZE; className?: string }) {
  if (vendor.logo_url) {
    return (
      // Internal, byte-sniffed image route. next/image would add no value for a small unknown logo.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={vendor.logo_url} alt={vendor.company_name} className={cn(IMAGE_SIZE[size], 'shrink-0 rounded-sm object-contain', className)} />
    );
  }
  return <Avatar name={vendor.company_name} color={vendor.theme_color} size={size} className={cn('rounded-sm', className)} />;
}

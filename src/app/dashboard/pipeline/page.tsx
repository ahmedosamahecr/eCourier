import { notFound } from 'next/navigation';
import {
  getApplicantsByVendor,
  getBranchesByVendor,
  getProjectsByVendor,
  getSupervisorsByVendor,
  getVendorById,
  getZonesByVendor,
  withoutCredentials,
} from '@/lib/repository';
import { DEMO_VENDOR_ID, PIPELINE_ORDER } from '@/lib/constants';
import { DOCS_FILTERS, type DocsFilter } from '@/lib/documents';
import { KanbanBoard } from '@/components/dashboard/KanbanBoard';
import type { ApplicantStatus } from '@/types';

export const metadata = { title: 'المتقدمين' };
// Reads the in-memory repository, so render per request.
export const dynamic = 'force-dynamic';

export default async function PipelinePage({
  searchParams,
}: {
  searchParams: { q?: string; zone?: string; status?: string; supervisor?: string; project?: string; docs?: string; open?: string };
}) {
  const [vendor, applicants, zones, supervisors, projects, branches] = await Promise.all([
    getVendorById(DEMO_VENDOR_ID),
    getApplicantsByVendor(DEMO_VENDOR_ID),
    getZonesByVendor(DEMO_VENDOR_ID),
    getSupervisorsByVendor(DEMO_VENDOR_ID),
    getProjectsByVendor(DEMO_VENDOR_ID),
    getBranchesByVendor(DEMO_VENDOR_ID),
  ]);
  if (!vendor) notFound();

  const status = PIPELINE_ORDER.includes(searchParams.status as ApplicantStatus)
    ? (searchParams.status as ApplicantStatus)
    : undefined;
  const docs = DOCS_FILTERS.some((option) => option.value === searchParams.docs)
    ? (searchParams.docs as DocsFilter)
    : 'all';

  return (
    <KanbanBoard
      initialApplicants={applicants.map(withoutCredentials)}
      zones={zones}
      supervisors={supervisors}
      projects={projects}
      branches={branches}
      vendorSlug={vendor.slug}
      initialFilters={{
        q: searchParams.q ?? '',
        zone: searchParams.zone ?? 'all',
        supervisor: searchParams.supervisor ?? 'all',
        project: searchParams.project ?? 'all',
        status,
        docs,
        open: searchParams.open,
      }}
    />
  );
}

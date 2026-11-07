import {
  getApplicantsByVendor,
  getBranchesByVendor,
  getProjectsByVendor,
  getSupervisorsByVendor,
  getZonesByVendor,
  withoutCredentials,
  withoutIdentity,
  withoutStaffCredentials,
} from '@/lib/repository';
import { requireStaffPage, staffForClient } from '@/lib/staff/session';
import { PIPELINE_ORDER } from '@/lib/constants';
import { DOCS_FILTERS, type DocsFilter } from '@/lib/documents';
import { KanbanBoard } from '@/components/dashboard/KanbanBoard';
import { ForbiddenPage } from '@/components/dashboard/ForbiddenPage';
import type { ApplicantStatus } from '@/types';

export const metadata = { title: 'المتقدمين' };
// Reads the in-memory repository, so render per request.
export const dynamic = 'force-dynamic';

export default async function PipelinePage({
  searchParams,
}: {
  searchParams: { q?: string; zone?: string; status?: string; supervisor?: string; project?: string; docs?: string; open?: string };
}) {
  const session = await requireStaffPage('/dashboard/pipeline');
  // The board carries names, phones and identity data: roles that only read payroll never get it.
  if (!session.permissions.has('applicants.manage')) return <ForbiddenPage />;
  const { vendor } = session;
  const canSeeDocuments = session.permissions.has('applicants.documents');

  const [applicants, zones, supervisors, projects, branches] = await Promise.all([
    getApplicantsByVendor(vendor.id),
    getZonesByVendor(vendor.id),
    getSupervisorsByVendor(vendor.id),
    getProjectsByVendor(vendor.id),
    getBranchesByVendor(vendor.id),
  ]);

  const status = PIPELINE_ORDER.includes(searchParams.status as ApplicantStatus)
    ? (searchParams.status as ApplicantStatus)
    : undefined;
  const docs = DOCS_FILTERS.some((option) => option.value === searchParams.docs)
    ? (searchParams.docs as DocsFilter)
    : 'all';

  return (
    <KanbanBoard
      initialApplicants={applicants.map((a) => (canSeeDocuments ? withoutCredentials(a) : withoutIdentity(withoutCredentials(a))))}
      zones={zones}
      supervisors={supervisors.map(withoutStaffCredentials)}
      projects={projects}
      branches={branches}
      vendorSlug={vendor.slug}
      staff={staffForClient(session)}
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

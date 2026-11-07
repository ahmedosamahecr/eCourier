import { getAllSupervisors, getVendors, withoutStaffCredentials } from '@/lib/repository';
import { requireAdminPage } from '@/lib/platform/session';
import { PAGE_SIZE, queryStaff, readStaffQuery } from '@/lib/platform/queries';
import { ROLE_META, SUPERVISOR_ROLES } from '@/lib/staff/permissions';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/Primitives';
import { AdminForbidden } from '@/components/admin/AdminForbidden';
import { ListFilters } from '@/components/admin/ListFilters';
import { PagerClient, SearchClient } from '@/components/admin/PagerClient';
import { StaffTable } from '@/components/admin/tenant/TenantStaff';

export const metadata = { title: 'فرق الشركات | إدارة المنصة' };
export const dynamic = 'force-dynamic';

/** Cross-tenant staff directory (screens.md §10): search by name or email across every tenant. */
export default async function StaffDirectoryPage({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  const session = await requireAdminPage('/admin/staff');
  if (!session.permissions.has('platform.view')) return <AdminForbidden />;
  const query = readStaffQuery(searchParams);
  const [staff, vendors] = await Promise.all([getAllSupervisors(), getVendors()]);
  const result = queryStaff(staff.map(withoutStaffCredentials), query);
  const names = Object.fromEntries(vendors.map((v) => [v.id, v.company_name]));

  return (
    <>
      <PageHeader title="فرق الشركات" description={`كل أعضاء فرق الشركات (${staff.length}). للعرض، مع إجراءين طارئين: إعادة تعيين كلمة المرور والتعطيل.`} />
      <Card className="overflow-hidden">
        <div className="p-4 flex flex-col xl:flex-row xl:items-center gap-3 border-b">
          <SearchClient placeholder="ابحث بالاسم أو البريد" className="xl:w-80" />
          <ListFilters
            values={{ tenant: query.tenant, role: query.role, state: query.state }}
            filters={[
              { key: 'tenant', label: 'الشركة', options: vendors.map((v) => ({ value: v.id, label: v.company_name })) },
              { key: 'role', label: 'الدور', options: SUPERVISOR_ROLES.map((r) => ({ value: r, label: ROLE_META[r].label })) },
              { key: 'state', label: 'الحالة', options: [{ value: 'active', label: 'نشط' }, { value: 'inactive', label: 'معطَّل' }, { value: 'owners', label: 'المالكون فقط' }] },
            ]}
          />
        </div>
        <StaffTable staff={result.rows} companyNames={names} canEmergency={session.permissions.has('staff.emergency')} showTenant />
        <PagerClient page={result.page} pages={result.pages} total={result.total} pageSize={PAGE_SIZE} />
      </Card>
    </>
  );
}

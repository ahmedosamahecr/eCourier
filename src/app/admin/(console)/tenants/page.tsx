import { getPlans } from '@/lib/repository';
import { requireAdminPage } from '@/lib/platform/session';
import { loadTenantRows } from '@/lib/platform/data';
import { PAGE_SIZE, queryTenants, readTenantQuery } from '@/lib/platform/queries';
import { PageHeader } from '@/components/ui/Primitives';
import { AdminForbidden } from '@/components/admin/AdminForbidden';
import { TenantsTable } from '@/components/admin/TenantsTable';

export const metadata = { title: 'الشركات | إدارة المنصة' };
export const dynamic = 'force-dynamic';

export default async function TenantsPage({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  const session = await requireAdminPage('/admin/tenants');
  if (!session.permissions.has('platform.view')) return <AdminForbidden />;
  const query = readTenantQuery(searchParams);
  const [rows, plans] = await Promise.all([loadTenantRows(), getPlans()]);
  const result = queryTenants(rows, query);

  return (
    <>
      <PageHeader title="الشركات" description="كل شركات التوصيل المشتركة في المنصة. اضغط على أي صف لفتح ملف الشركة." />
      <TenantsTable
        rows={result.rows}
        counts={result.counts}
        plans={plans.map((p) => ({ id: p.id, name: p.is_archived ? `${p.name} (مؤرشفة)` : p.name }))}
        query={{ ...query, page: result.page }}
        total={result.total}
        pages={result.pages}
        pageSize={PAGE_SIZE}
        canManage={session.permissions.has('tenants.manage')}
        canBill={session.permissions.has('billing.manage')}
      />
    </>
  );
}

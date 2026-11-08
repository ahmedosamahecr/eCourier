import Link from 'next/link';
import { getAuditEvents, getVendors } from '@/lib/repository';
import { requireAdminPage } from '@/lib/platform/session';
import { PLATFORM_AUDIT_ACTIONS, auditGroupOf, type AuditGroup } from '@/lib/platform/audit';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/Primitives';
import { Button } from '@/components/ui/Button';
import { AdminForbidden } from '@/components/admin/AdminForbidden';
import { AuditList } from '@/components/admin/AuditList';
import { ListFilters } from '@/components/admin/ListFilters';

export const metadata = { title: 'السجل | إدارة المنصة' };
export const dynamic = 'force-dynamic';

const GROUP_LABELS: Record<AuditGroup, string> = { tenant: 'الشركات', billing: 'الفوترة', catalog: 'الباقات والكوبونات', staff: 'فرق الشركات', site: 'الموقع', operator: 'المشغّلون' };
const PAGE = 100;

/** The full platform audit log, newest first, filtered by group and tenant, paged by time. */
export default async function ActivityPage({ searchParams }: { searchParams: Record<string, string | undefined> }) {
  const session = await requireAdminPage('/admin/activity');
  if (!session.permissions.has('platform.view')) return <AdminForbidden />;
  const group = (searchParams.group && searchParams.group in GROUP_LABELS ? searchParams.group : 'all') as AuditGroup | 'all';
  const tenant = searchParams.tenant || 'all';
  const before = searchParams.before && !Number.isNaN(Date.parse(searchParams.before)) ? searchParams.before : undefined;
  const actions = group === 'all' ? undefined : PLATFORM_AUDIT_ACTIONS.filter((a) => auditGroupOf(a) === group);
  const [events, vendors] = await Promise.all([getAuditEvents({ vendorId: tenant === 'all' ? undefined : tenant, actions, before, limit: PAGE }), getVendors()]);
  const names = Object.fromEntries(vendors.map((v) => [v.id, v.company_name]));
  const params = new URLSearchParams(Object.entries({ group, tenant }).filter(([, v]) => v !== 'all') as [string, string][]);

  return (
    <>
      <PageHeader title="سجل المنصة" description="كل إجراء نفّذه فريق المنصة أو النظام: من، ومتى، ولماذا، وما الذي تغيّر. السجل للإضافة فقط." />
      <Card className="overflow-hidden">
        <div className="p-4 border-b">
          <ListFilters
            values={{ group, tenant }}
            filters={[
              { key: 'group', label: 'النوع', options: Object.entries(GROUP_LABELS).map(([value, label]) => ({ value, label })) },
              { key: 'tenant', label: 'الشركة', options: vendors.map((v) => ({ value: v.id, label: v.company_name })) },
            ]}
          />
        </div>
        <AuditList events={events} companyNames={names} />
        {events.length === PAGE && (
          <div className="p-4 border-t flex justify-center">
            <Button asChild variant="outline">
              <Link href={`/admin/activity?${new URLSearchParams({ ...Object.fromEntries(params), before: events[events.length - 1].at }).toString()}`}>أقدم</Link>
            </Button>
          </div>
        )}
      </Card>
    </>
  );
}

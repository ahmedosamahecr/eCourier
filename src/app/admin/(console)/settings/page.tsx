import Link from 'next/link';
import { getSuperAdmins, withoutAdminCredentials } from '@/lib/repository';
import { requireAdminPage } from '@/lib/platform/session';
import { PageHeader } from '@/components/ui/Primitives';
import { Button } from '@/components/ui/Button';
import { AdminForbidden } from '@/components/admin/AdminForbidden';
import { OperatorsManager } from '@/components/admin/OperatorsManager';

export const metadata = { title: 'الإعدادات | إدارة المنصة' };
export const dynamic = 'force-dynamic';

export default async function AdminSettingsPage() {
  const session = await requireAdminPage('/admin/settings');
  if (!session.permissions.has('operators.manage')) return <AdminForbidden />;
  const operators = await getSuperAdmins();

  return (
    <>
      <PageHeader
        title="الإعدادات"
        description="فريق تشغيل المنصة وأدوارهم. كل تغيير في الدور أو الحالة يُسجَّل مع سببه."
        actions={
          <Button variant="outline" asChild>
            <Link href="/admin/change-password">تغيير كلمة مروري</Link>
          </Button>
        }
      />
      <OperatorsManager selfId={session.admin.id} initialOperators={operators.map(withoutAdminCredentials)} />
    </>
  );
}

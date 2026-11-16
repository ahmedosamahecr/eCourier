import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { KeyRound } from 'lucide-react';
import { getStaffSession, safeNextPath } from '@/lib/staff/session';
import { DEMO_STAFF_ACCOUNTS, DEMO_STAFF_PASSWORD } from '@/lib/mockData';
import { StaffLoginForm } from '@/components/dashboard/StaffAuthForms';
import { Logo } from '@/components/brand/Logo';

export const metadata: Metadata = { title: 'دخول الفريق' };
export const dynamic = 'force-dynamic';

/** The seeded team is only offered while the app runs on mock data (never against a real database). */
const isDemoMode = (process.env.NEXT_PUBLIC_DATA_SOURCE ?? 'mock') === 'mock';

export default async function StaffLoginPage({ searchParams }: { searchParams: { next?: string; reason?: string } }) {
  const next = safeNextPath(searchParams.next);
  const session = await getStaffSession();
  if (session) redirect(session.supervisor.must_change_password ? '/dashboard/change-password' : next);

  const reason = searchParams.reason === 'expired' || searchParams.reason === 'logged-out' ? searchParams.reason : undefined;
  const demo = isDemoMode ? { accounts: DEMO_STAFF_ACCOUNTS, password: DEMO_STAFF_PASSWORD } : null;

  return (
    <div className="rounded-lg border bg-card shadow-lg p-6 sm:p-8">
      <div className="mb-5 flex justify-center">
        <Logo variant="stacked" size="sm" />
      </div>
      <div className="size-12 rounded-md flex items-center justify-center mb-6 bg-primary-soft text-primary-strong">
        <KeyRound size={22} />
      </div>
      <h1 className="text-h2 font-bold mb-2">دخول فريق الشركة</h1>
      <p className="text-small text-muted-foreground mb-6">المتقدمون، التفعيل، المرتبات والإعدادات — كل ما يسمح به دورك في الفريق.</p>
      <StaffLoginForm next={next} reason={reason} demo={demo} />
    </div>
  );
}

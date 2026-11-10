import { KeyRound } from 'lucide-react';
import { requirePortalPage } from '@/lib/portal/session';
import { ChangePasswordForm } from '@/components/portal/ChangePasswordForm';
import { Avatar } from '@/components/ui/Primitives';
import { Pattern } from '@/components/ui/Pattern';
import { Logo } from '@/components/brand/Logo';

export const metadata = { title: 'تغيير كلمة المرور' };

/** First login: the one-time password from the team must be replaced before anything else opens. */
export default async function ChangePasswordPage({ params }: { params: { slug: string } }) {
  const { vendor, applicant } = await requirePortalPage(params.slug, { allowPendingPassword: true });
  return (
    <div className="min-h-screen flex flex-col">
      <header className="relative z-10 h-16 border-b bg-card/85 backdrop-blur">
        <div className="max-w-3xl mx-auto px-5 h-full flex items-center gap-3">
          <Avatar name={vendor.company_name} color={vendor.theme_color} size="md" className="rounded-sm" />
          <span className="min-w-0 flex-1 text-body font-bold truncate">{vendor.company_name}</span>
          <span className="shrink-0 border-s ps-2" aria-label="مدعوم من eCourier">
            <Logo variant="icon" size="md" decorative />
          </span>
        </div>
      </header>
      <div className="relative flex-1 overflow-hidden">
        <Pattern name="dots" fade="radial" className="text-navy/[0.09]" />
        <div className="relative max-w-md w-full mx-auto px-5 py-10 lg:py-16">
          <div className="rounded-lg border bg-card shadow-lg p-6 sm:p-8">
            <div className="size-12 rounded-md flex items-center justify-center mb-6 bg-primary-soft text-primary-strong">
              <KeyRound size={22} />
            </div>
            <h1 className="text-h2 font-bold mb-2">أهلًا {applicant.full_name.split(' ')[0]}، اختر كلمة مرور جديدة</h1>
            <p className="text-small text-muted-foreground mb-6">
              كلمة المرور التي استلمتها من الفريق تُستخدم مرة واحدة. اختر كلمة مرور خاصة بك لتدخل بها من موبايلك في أي وقت.
            </p>
            <ChangePasswordForm slug={vendor.slug} firstTime />
          </div>
        </div>
      </div>
    </div>
  );
}

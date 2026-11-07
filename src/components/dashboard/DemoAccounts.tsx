'use client';

import { Crown, FlaskConical } from 'lucide-react';
import type { SupervisorRole } from '@/types';
import { ROLE_META } from '@/lib/staff/permissions';

export interface DemoAccount {
  email: string;
  name: string;
  role: SupervisorRole;
  is_owner: boolean;
}

/**
 * Demo-mode helper under the login form: the seeded team and the shared password. Rendered only
 * when the app runs on mock data (the page decides), never against a real database.
 */
export function DemoAccounts({ accounts, password, onPick }: { accounts: DemoAccount[]; password: string; onPick: (email: string) => void }) {
  return (
    <section className="mt-6 rounded-md border border-dashed border-border-strong bg-subtle p-4" aria-labelledby="demo-accounts-title">
      <h2 id="demo-accounts-title" className="inline-flex items-center gap-2 text-small font-bold mb-1">
        <FlaskConical size={14} aria-hidden /> حسابات تجريبية (وضع العرض)
      </h2>
      <p className="text-caption font-normal text-muted-foreground mb-3">
        كلمة المرور لكل الحسابات: <bdi className="font-bold tabular-nums tracking-wider">{password}</bdi>. اختر حسابًا لتعبئة البريد.
      </p>
      <ul className="space-y-1">
        {accounts.map((account) => (
          <li key={account.email}>
            <button
              type="button"
              onClick={() => onPick(account.email)}
              className="w-full min-h-11 flex items-center justify-between gap-3 rounded-sm px-3 py-2 text-start hover:bg-accent transition-colors duration-150"
            >
              <span className="min-w-0">
                <span className="block text-small font-semibold truncate">
                  {account.name}
                  {account.is_owner && <Crown size={12} aria-label="المالك" className="inline-block ms-1 text-primary-strong align-[-1px]" />}
                </span>
                <bdi className="block text-caption font-normal text-muted-foreground truncate" dir="ltr">
                  {account.email}
                </bdi>
              </span>
              <span className="shrink-0 inline-flex items-center h-6 px-2 rounded-full bg-primary-soft text-primary-strong text-caption">
                {account.is_owner ? 'المالك' : ROLE_META[account.role].label}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

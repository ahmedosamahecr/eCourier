export const metadata = { title: 'دخول إدارة المنصة' };

/** Operator login and first-password pages: a centered card on a plain background, no sidebar or nav. */
export default function AdminAuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-5 py-10">
      <div className="w-full max-w-md">{children}</div>
    </div>
  );
}

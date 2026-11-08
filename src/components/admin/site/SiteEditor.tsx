'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { ArrowDown, ArrowUp, CircleCheck, ExternalLink, FilePlus2, History, Inbox, Rocket, RotateCcw, Settings2, TriangleAlert, Undo2 } from 'lucide-react';
import { cn, timeAgo } from '@/lib/utils';
import { pagePath } from '@/lib/site/operations';
import type { EditorState } from '@/lib/site/http';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Alert } from '@/components/ui/Alert';
import { ClientTime } from '@/components/ui/ClientTime';
import { Field, Input, Select, Textarea } from '@/components/ui/Input';
import { ConfirmDialog, Modal } from '@/components/ui/Modal';
import { Sheet } from '@/components/ui/Sheet';
import { useToast } from '@/components/ui/Toast';
import { PATHS_LIST_ID, type EditorEnv } from './FieldsEditor';
import { PageEditor, type Mutate, type PageTab } from './PageEditor';
import { SettingsEditor } from './SettingsEditor';
import { siteCall, type EditorAnswer } from './api';

const SETTINGS_VIEW = '__settings';
const TABS: readonly PageTab[] = ['sections', 'settings', 'preview'];

/** Date and time of a version (several can share a day). Rendered only in the open sheet, in the browser. */
const publishedAt = (iso: string) => new Date(iso).toLocaleString('ar-EG-u-nu-latn', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

/** App routes worth suggesting in link fields, next to the website's own pages. */
const APP_PATHS = [
  { href: '/dashboard/login', label: 'دخول الشركات' },
  { href: '/v/fast-delivery', label: 'صفحة تقديم تجريبية' },
  { href: '/v/fast-delivery/track', label: 'بوابة المتابعة التجريبية' },
  { href: '/v/fast-delivery/portal/login', label: 'بورتال المندوب التجريبي' },
];

/**
 * The website editor (design.md §5, D4, D5, D8): pages, sections and settings edit the draft; every
 * write carries the draft revision; publish, discard and restore act on the whole site.
 */
export function SiteEditor({ initial, plans, canEdit, newLeads }: { initial: EditorState; plans: { code: string; name: string }[]; canEdit: boolean; newLeads: number }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const toast = useToast();
  const [state, setState] = useState<EditorState>(initial);
  const [busy, setBusy] = useState(false);
  const [stale, setStale] = useState(false);
  const [previewKey, setPreviewKey] = useState(0);
  const [publishing, setPublishing] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const revision = useRef(initial.draft_revision);
  revision.current = state.draft_revision;

  const pages = state.draft.pages;
  const requested = params.get('page') ?? '';
  const selected = requested === SETTINGS_VIEW || pages.some((p) => p.id === requested) ? requested : pages[0]?.id ?? SETTINGS_VIEW;
  const tabParam = params.get('tab') as PageTab | null;
  const tab: PageTab = tabParam && TABS.includes(tabParam) ? tabParam : 'sections';
  const page = pages.find((p) => p.id === selected) ?? null;
  const env: EditorEnv = { plans, readOnly: !canEdit };

  // Native history is synced with useSearchParams (Next 14.1+), so switching pages and tabs is
  // instant: router.replace would re-render the whole editor page on the server for every click.
  const go = useCallback(
    (next: { page?: string; tab?: PageTab }) => {
      const query = new URLSearchParams(params.toString());
      if (next.page !== undefined) query.set('page', next.page);
      if (next.tab !== undefined) query.set('tab', next.tab);
      window.history.replaceState(null, '', `${pathname}?${query.toString()}`);
    },
    [params, pathname]
  );

  const mutate: Mutate = useCallback(
    async (url, method, body = {}, options = {}) => {
      setBusy(true);
      const result = await siteCall<EditorAnswer>(url, method, { ...body, revision: revision.current });
      setBusy(false);
      if (result.ok) {
        setState(result.data);
        setPreviewKey((k) => k + 1);
        setStale(false);
      } else if (result.code === 'stale_revision') {
        setStale(true);
      } else if (result.error && !options.quiet) {
        toast.error(result.error);
      }
      return result;
    },
    [toast]
  );

  async function reload() {
    const result = await siteCall<EditorState>('/api/admin/site', 'GET');
    if (!result.ok) return result.error && toast.error(result.error);
    setState(result.data);
    setPreviewKey((k) => k + 1);
    setStale(false);
    toast.success('تم تحميل آخر نسخة من المسودة');
  }

  async function movePage(index: number, delta: number) {
    const order = pages.map((p) => p.id);
    const target = index + delta;
    if (target < 0 || target >= order.length) return;
    [order[index], order[target]] = [order[target], order[index]];
    await mutate('/api/admin/site/pages/reorder', 'POST', { order });
  }

  // A page deleted elsewhere (or here) falls back to the first page.
  useEffect(() => {
    if (requested && requested !== selected) go({ page: selected });
  }, [requested, selected, go]);

  const latest = state.versions[0];

  return (
    <div className="space-y-5">
      <datalist id={PATHS_LIST_ID}>
        {pages.map((p) => (
          <option key={p.id} value={pagePath(p)}>
            {p.title}
          </option>
        ))}
        {APP_PATHS.map((p) => (
          <option key={p.href} value={p.href}>
            {p.label}
          </option>
        ))}
      </datalist>

      {stale && (
        <Alert
          tone="warning"
          icon={<TriangleAlert size={18} />}
          title="المسودة اتعدّلت من شاشة أخرى"
          action={
            <Button size="sm" variant="outline" onClick={() => void reload()}>
              <RotateCcw size={14} aria-hidden /> تحميل آخر نسخة
            </Button>
          }
        >
          لم يُحفظ آخر تعديل لك. حمّل آخر نسخة ثم أعد التعديل.
        </Alert>
      )}

      <Card className="p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <span className={cn('size-10 shrink-0 rounded-sm flex items-center justify-center', state.has_changes ? 'bg-warning-soft text-warning-strong' : 'bg-success-soft text-success-strong')}>
            {state.has_changes ? <TriangleAlert size={18} aria-hidden /> : <CircleCheck size={18} aria-hidden />}
          </span>
          <div className="min-w-0">
            <p className="text-small font-semibold">{state.has_changes ? 'تعديلات غير منشورة' : 'الموقع المنشور مطابق للمسودة'}</p>
            <p className="text-caption text-muted-foreground truncate">
              {state.has_changes ? (
                `على: ${state.changed_parts.join('، ')}`
              ) : (
                <>
                  آخر نشر <ClientTime iso={state.published_at} /> بواسطة <bdi dir="ltr">{state.published_by}</bdi>
                </>
              )}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild size="sm" variant="ghost">
            <a href="/" target="_blank" rel="noreferrer">
              <ExternalLink size={14} aria-hidden /> الموقع المنشور
            </a>
          </Button>
          <Button size="sm" variant="outline" onClick={() => setVersionsOpen(true)}>
            <History size={14} aria-hidden /> النسخ السابقة
          </Button>
          {canEdit && (
            <>
              <Button size="sm" variant="outline" onClick={() => setDiscarding(true)} disabled={!state.has_changes || busy}>
                <Undo2 size={14} aria-hidden /> تجاهل التعديلات
              </Button>
              <Button size="sm" onClick={() => setPublishing(true)} disabled={!state.has_changes || busy}>
                <Rocket size={14} aria-hidden /> نشر
              </Button>
            </>
          )}
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-[17rem_minmax(0,1fr)] gap-5 items-start">
        {/* Below lg the page list moves under the editor and a picker takes its place on top. */}
        <aside className="order-last lg:order-none space-y-4 lg:sticky lg:top-4">
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-4 py-3 border-b">
              <p className="text-small font-semibold">الصفحات</p>
              {canEdit && (
                <Button size="sm" variant="ghost" onClick={() => setCreating(true)} disabled={busy}>
                  <FilePlus2 size={14} aria-hidden /> صفحة جديدة
                </Button>
              )}
            </div>
            <ol className="p-1.5">
              {pages.map((p, index) => {
                const active = p.id === selected;
                return (
                  <li key={p.id} className={cn('group flex items-center gap-1 rounded-sm', active ? 'bg-primary-soft' : 'hover:bg-accent')}>
                    <button
                      type="button"
                      onClick={() => go({ page: p.id })}
                      aria-current={active ? 'page' : undefined}
                      className="flex-1 min-w-0 px-2.5 py-2 text-start rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span className={cn('block truncate text-small', active ? 'font-semibold text-primary-strong' : 'font-medium')}>{p.title}</span>
                      <span className="block truncate text-caption text-muted-foreground">
                        <bdi dir="ltr">{pagePath(p)}</bdi>
                        {!p.visible && ' · مخفية'}
                        {p.visible && p.show_in_nav && ' · في القائمة'}
                      </span>
                    </button>
                    {canEdit && (
                      <span className="flex shrink-0 opacity-60 group-hover:opacity-100">
                        <button type="button" aria-label={`نقل «${p.title}» لأعلى`} title="لأعلى" onClick={() => void movePage(index, -1)} disabled={busy || index === 0} className="size-7 rounded-xs flex items-center justify-center text-muted-foreground hover:bg-card disabled:opacity-30">
                          <ArrowUp size={13} />
                        </button>
                        <button type="button" aria-label={`نقل «${p.title}» لأسفل`} title="لأسفل" onClick={() => void movePage(index, 1)} disabled={busy || index === pages.length - 1} className="size-7 rounded-xs flex items-center justify-center text-muted-foreground hover:bg-card disabled:opacity-30">
                          <ArrowDown size={13} />
                        </button>
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
          </Card>
          <Card className="p-1.5">
            <button
              type="button"
              onClick={() => go({ page: SETTINGS_VIEW })}
              aria-current={selected === SETTINGS_VIEW ? 'page' : undefined}
              className={cn('w-full flex items-center gap-2 rounded-sm px-2.5 py-2 text-start text-small focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', selected === SETTINGS_VIEW ? 'bg-primary-soft font-semibold text-primary-strong' : 'font-medium hover:bg-accent')}
            >
              <Settings2 size={16} aria-hidden /> الإعدادات العامة
            </button>
            <Link href="/admin/website/leads" className="w-full flex items-center gap-2 rounded-sm px-2.5 py-2 text-small font-medium hover:bg-accent">
              <Inbox size={16} aria-hidden /> طلبات التواصل
              {newLeads > 0 && <span className="ms-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-caption font-semibold text-primary-foreground tabular-nums">{newLeads}</span>}
            </Link>
          </Card>
        </aside>

        <div className="min-w-0 space-y-4">
          <div className="lg:hidden">
            <Field label="الصفحة" hint="ترتيب الصفحات، وإضافة صفحة، وطلبات التواصل في آخر الشاشة.">
              {(a11y) => (
                <Select {...a11y} value={selected} onChange={(e) => go({ page: e.target.value })}>
                  {pages.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.visible ? p.title : `${p.title} (مخفية)`}
                    </option>
                  ))}
                  <option value={SETTINGS_VIEW}>الإعدادات العامة</option>
                </Select>
              )}
            </Field>
          </div>
          {selected === SETTINGS_VIEW ? (
            <SettingsEditor settings={state.draft.settings} mutate={mutate} env={env} busy={busy} />
          ) : page ? (
            <PageEditor key={page.id} page={page} tab={tab} onTab={(next) => go({ tab: next })} mutate={mutate} env={env} previewKey={previewKey} busy={busy} />
          ) : null}
        </div>
      </div>

      <PublishDialog open={publishing} onClose={() => setPublishing(false)} parts={state.changed_parts} mutate={mutate} busy={busy} />
      <ConfirmDialog
        open={discarding}
        onClose={() => setDiscarding(false)}
        onConfirm={async () => {
          const result = await mutate('/api/admin/site/discard', 'POST');
          setDiscarding(false);
          if (result.ok) toast.success('رجعت المسودة إلى المحتوى المنشور');
        }}
        loading={busy}
        tone="destructive"
        title="تجاهل كل التعديلات غير المنشورة؟"
        description={`ترجع المسودة كما هي على الموقع الآن. التعديلات على: ${state.changed_parts.join('، ') || '—'} ستضيع.`}
        confirmLabel="تجاهل التعديلات"
      />
      <VersionsSheet open={versionsOpen} onClose={() => setVersionsOpen(false)} versions={state.versions} latestId={latest?.id} canEdit={canEdit} mutate={mutate} busy={busy} />
      <NewPageDialog
        open={creating}
        onClose={() => setCreating(false)}
        mutate={mutate}
        busy={busy}
        onCreated={(id) => {
          setCreating(false);
          go({ page: id, tab: 'sections' });
        }}
      />
    </div>
  );
}

function PublishDialog({ open, onClose, parts, mutate, busy }: { open: boolean; onClose: () => void; parts: string[]; mutate: Mutate; busy: boolean }) {
  const toast = useToast();
  const [note, setNote] = useState('');
  async function publish() {
    const result = await mutate('/api/admin/site/publish', 'POST', { note });
    if (!result.ok) return;
    setNote('');
    onClose();
    toast.success('تم نشر الموقع', 'التعديلات ظاهرة للزوار الآن.');
  }
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="نشر التعديلات على الموقع؟"
      description="تظهر للزوار فورًا، وتُحفظ نسخة يمكنك الرجوع إليها."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            إلغاء
          </Button>
          <Button onClick={() => void publish()} loading={busy}>
            <Rocket size={16} aria-hidden /> نشر الآن
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded-md border bg-subtle p-3">
          <p className="text-caption text-muted-foreground mb-1">ما الذي تغيّر</p>
          <ul className="list-disc ps-5 text-small space-y-0.5">
            {parts.map((part) => (
              <li key={part}>{part}</li>
            ))}
          </ul>
        </div>
        <Field label="ملاحظة على النسخة (اختياري)" hint="تظهر في النسخ السابقة وفي سجل المنصة.">
          {(a11y) => <Textarea {...a11y} rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} className="min-h-0" placeholder="مثال: أسعار رمضان وصور العملاء الجدد" />}
        </Field>
      </div>
    </Modal>
  );
}

function VersionsSheet({ open, onClose, versions, latestId, canEdit, mutate, busy }: { open: boolean; onClose: () => void; versions: EditorState['versions']; latestId?: string; canEdit: boolean; mutate: Mutate; busy: boolean }) {
  const toast = useToast();
  const [restoring, setRestoring] = useState<EditorState['versions'][number] | null>(null);
  return (
    <>
      <Sheet open={open} onClose={onClose} title="النسخ المنشورة" description="آخر 20 نسخة. الاسترجاع ينسخ النسخة إلى المسودة؛ راجعها ثم انشر.">
        <ol className="space-y-2">
          {versions.map((version) => (
            <li key={version.id} className="rounded-md border p-3 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-small font-semibold">
                  {publishedAt(version.published_at)}
                  {version.id === latestId && <span className="ms-2 inline-flex h-5 items-center rounded-full bg-success-soft px-2 text-caption text-success-strong">المنشورة الآن</span>}
                </p>
                <p className="text-caption text-muted-foreground">
                  {timeAgo(version.published_at)} · <bdi dir="ltr">{version.published_by}</bdi>
                </p>
                {version.note && <p className="mt-1 text-caption">{version.note}</p>}
              </div>
              {/* The live version needs no restore: "discard" brings the draft back to it. */}
              {canEdit && version.id !== latestId && (
                <Button size="sm" variant="outline" onClick={() => setRestoring(version)} disabled={busy}>
                  <RotateCcw size={14} aria-hidden /> استرجاع
                </Button>
              )}
            </li>
          ))}
        </ol>
      </Sheet>
      <ConfirmDialog
        open={restoring !== null}
        onClose={() => setRestoring(null)}
        onConfirm={async () => {
          if (!restoring) return;
          const result = await mutate(`/api/admin/site/versions/${restoring.id}/restore`, 'POST');
          setRestoring(null);
          if (result.ok) {
            onClose();
            toast.success('استُرجعت النسخة إلى المسودة', 'راجعها ثم انشر لتظهر للزوار.');
          }
        }}
        loading={busy}
        tone="primary"
        title="استرجاع هذه النسخة إلى المسودة؟"
        description="تحل محل المسودة الحالية. الموقع المنشور لا يتغير حتى تنشر."
        confirmLabel="استرجاع"
      />
    </>
  );
}

function NewPageDialog({ open, onClose, mutate, busy, onCreated }: { open: boolean; onClose: () => void; mutate: Mutate; busy: boolean; onCreated: (id: string) => void }) {
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function create() {
    const result = await mutate('/api/admin/site/pages', 'POST', { title, slug }, { quiet: true });
    if (!result.ok) {
      setErrors(result.field && result.error ? { [result.field]: result.error } : { form: result.error ?? 'تعذر إنشاء الصفحة' });
      return;
    }
    setTitle('');
    setSlug('');
    setErrors({});
    if (result.data.page_id) onCreated(result.data.page_id);
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="صفحة جديدة"
      description="تبدأ برأس صفحة ونص، ولا تظهر في القائمة حتى تفعّل ذلك من إعداداتها."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            إلغاء
          </Button>
          <Button onClick={() => void create()} loading={busy}>
            إنشاء
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="عنوان الصفحة" required error={errors.title}>
          {(a11y) => <Input {...a11y} maxLength={60} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="مثال: الوظائف" />}
        </Field>
        <Field label="الرابط" required error={errors.slug} hint="حروف لاتينية صغيرة وأرقام وشرطات، مثل careers">
          {(a11y) => (
            <div dir="ltr" className="relative">
              <span aria-hidden className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-muted-foreground">
                /
              </span>
              <Input {...a11y} dir="ltr" className="ps-7" value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/\s+/g, '-'))} />
            </div>
          )}
        </Field>
        {errors.form && (
          <Alert tone="danger" compact role="alert">
            {errors.form}
          </Alert>
        )}
        <p className="text-caption text-muted-foreground">
          عنوانها على الموقع: <bdi dir="ltr">/{slug || '…'}</bdi>
        </p>
      </div>
    </Modal>
  );
}

'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Copy, ExternalLink, Eye, EyeOff, Monitor, Pencil, Plus, Smartphone, Tablet, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { SECTION_DEFINITIONS, sectionDefinition } from '@/lib/site/schema';
import { listOf, str } from '@/lib/site/read';
import { pagePath } from '@/lib/site/operations';
import { PREVIEW_BASE_PATH } from '@/lib/site/render';
import type { FieldRecord, SitePage, SiteSection } from '@/lib/site/types';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Alert } from '@/components/ui/Alert';
import { Field, Input, Textarea } from '@/components/ui/Input';
import { Modal, ConfirmDialog } from '@/components/ui/Modal';
import { Sheet } from '@/components/ui/Sheet';
import { Switch } from '@/components/ui/Switch';
import { EmptyState, SegmentedControl } from '@/components/ui/Primitives';
import { useToast } from '@/components/ui/Toast';
import { SiteIcon } from '@/components/site/primitives';
import { FieldsEditor, type EditorEnv } from './FieldsEditor';
import type { EditorAnswer, SiteCallResult } from './api';

export type Mutate = (url: string, method: string, body?: Record<string, unknown>, options?: { quiet?: boolean }) => Promise<SiteCallResult<EditorAnswer>>;
export type PageTab = 'sections' | 'settings' | 'preview';

const KIND_LABELS: Record<SitePage['kind'], string> = { home: 'الصفحة الرئيسية', builtin: 'صفحة أساسية', custom: 'صفحة مخصصة' };

/** A short line under each section row: its title, or the first item's. */
function summaryOf(section: SiteSection): string {
  const data = section.data;
  const direct = str(data, 'title') || str(data, 'eyebrow');
  if (direct) return direct;
  const first = listOf(data, 'items')[0];
  return first ? str(first, 'title') || str(first, 'name') || str(first, 'question') : '';
}

export function PageEditor({ page, tab, onTab, mutate, env, previewKey, busy }: { page: SitePage; tab: PageTab; onTab: (tab: PageTab) => void; mutate: Mutate; env: EditorEnv; previewKey: number; busy: boolean }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [library, setLibrary] = useState(false);
  const [deleting, setDeleting] = useState<SiteSection | null>(null);
  const toast = useToast();
  const base = `/api/admin/site/pages/${page.id}/sections`;
  const editingSection = page.sections.find((s) => s.id === editing) ?? null;

  async function add(type: string) {
    const result = await mutate(base, 'POST', { type });
    if (!result.ok) return;
    setLibrary(false);
    if (result.data.section_id) setEditing(result.data.section_id);
    toast.success('أُضيف السكشن إلى المسودة');
  }

  const action = (section: SiteSection, name: 'up' | 'down' | 'duplicate') => mutate(`${base}/${section.id}`, 'POST', { action: name });
  const toggle = (section: SiteSection) => mutate(`${base}/${section.id}`, 'PUT', { visible: !section.visible });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-h3">{page.title}</h2>
            <span className="inline-flex h-6 items-center rounded-full bg-muted px-2 text-caption">{KIND_LABELS[page.kind]}</span>
            {!page.visible && <span className="inline-flex h-6 items-center rounded-full bg-warning-soft px-2 text-caption text-warning-strong">مخفية</span>}
          </div>
          <p className="mt-1 text-caption text-muted-foreground">
            <bdi dir="ltr">{pagePath(page)}</bdi> · {page.sections.length} سكشن
          </p>
        </div>
        <SegmentedControl
          size="sm"
          ariaLabel="أقسام محرر الصفحة"
          value={tab}
          onChange={onTab}
          options={[
            { value: 'sections', label: 'السكاشن' },
            { value: 'settings', label: 'إعدادات الصفحة' },
            { value: 'preview', label: 'معاينة' },
          ]}
        />
      </div>

      {tab === 'sections' && (
        <Card className="overflow-hidden">
          {page.sections.length === 0 ? (
            <EmptyState compact className="m-4" title="الصفحة بلا سكاشن" description="أضف أول سكشن من المكتبة." />
          ) : (
            <ol className="divide-y">
              {page.sections.map((section, index) => {
                const definition = sectionDefinition(section.type);
                // On a phone the row actions wrap under the title instead of squeezing it.
                return (
                  <li key={section.id} className={cn('flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3', !section.visible && 'bg-subtle')}>
                    <button
                      type="button"
                      onClick={() => setEditing(section.id)}
                      className="flex-1 min-w-[12rem] flex items-center gap-3 text-start rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span className={cn('size-10 shrink-0 rounded-sm flex items-center justify-center', section.visible ? 'bg-brand-soft text-brand-strong' : 'bg-muted text-muted-foreground')}>
                        <SiteIcon name={definition?.icon ?? 'layers'} size={18} />
                      </span>
                      <span className="min-w-0">
                        <span className={cn('block text-small font-semibold', !section.visible && 'text-muted-foreground')}>
                          {definition?.label ?? section.type}
                          {!section.visible && <span className="ms-2 text-caption font-normal">(مخفي)</span>}
                        </span>
                        <span className="block truncate text-caption text-muted-foreground">{summaryOf(section) || '—'}</span>
                      </span>
                    </button>
                    {!env.readOnly && (
                      <div className="ms-auto flex items-center gap-0.5 shrink-0">
                        <RowButton label={section.visible ? 'إخفاء' : 'إظهار'} onClick={() => void toggle(section)} disabled={busy}>
                          {section.visible ? <Eye size={16} /> : <EyeOff size={16} />}
                        </RowButton>
                        <RowButton label="لأعلى" onClick={() => void action(section, 'up')} disabled={busy || index === 0}>
                          <ArrowUp size={16} />
                        </RowButton>
                        <RowButton label="لأسفل" onClick={() => void action(section, 'down')} disabled={busy || index === page.sections.length - 1}>
                          <ArrowDown size={16} />
                        </RowButton>
                        <RowButton label="تكرار" onClick={() => void action(section, 'duplicate')} disabled={busy}>
                          <Copy size={16} />
                        </RowButton>
                        <RowButton label="حذف" onClick={() => setDeleting(section)} disabled={busy} danger>
                          <Trash2 size={16} />
                        </RowButton>
                      </div>
                    )}
                    <RowButton label={env.readOnly ? 'عرض' : 'تعديل'} onClick={() => setEditing(section.id)}>
                      {env.readOnly ? <Eye size={16} /> : <Pencil size={16} />}
                    </RowButton>
                  </li>
                );
              })}
            </ol>
          )}
          {!env.readOnly && (
            <div className="border-t p-3">
              <Button variant="outline" onClick={() => setLibrary(true)} disabled={busy} className="w-full border-dashed">
                <Plus size={16} aria-hidden /> إضافة سكشن
              </Button>
            </div>
          )}
        </Card>
      )}

      {tab === 'settings' && <PageSettingsForm page={page} mutate={mutate} env={env} busy={busy} />}
      {tab === 'preview' && <PreviewFrame path={pagePath(page)} previewKey={previewKey} />}

      {editingSection && <SectionSheet key={editingSection.id} page={page} section={editingSection} mutate={mutate} env={env} onClose={() => setEditing(null)} />}

      <Modal open={library} onClose={() => setLibrary(false)} title="مكتبة السكاشن" description="اختر نوع السكشن؛ يُضاف في آخر الصفحة بمحتوى مبدئي تعدّله.">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[60vh] overflow-y-auto">
          {SECTION_DEFINITIONS.map((definition) => (
            <button
              key={definition.type}
              type="button"
              onClick={() => void add(definition.type)}
              disabled={busy}
              className="flex items-start gap-3 rounded-md border bg-card p-3 text-start hover:border-primary hover:bg-primary-soft/30 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="size-9 shrink-0 rounded-sm bg-brand-soft text-brand-strong flex items-center justify-center">
                <SiteIcon name={definition.icon} size={16} />
              </span>
              <span className="min-w-0">
                <span className="block text-small font-semibold">{definition.label}</span>
                <span className="block text-caption text-muted-foreground">{definition.description}</span>
              </span>
            </button>
          ))}
        </div>
      </Modal>

      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          const result = await mutate(`${base}/${deleting.id}`, 'DELETE');
          if (result.ok) toast.success('حُذف السكشن من المسودة');
          setDeleting(null);
        }}
        loading={busy}
        tone="destructive"
        title={`حذف «${deleting ? sectionDefinition(deleting.type)?.label : ''}»؟`}
        description="يُحذف من المسودة فقط؛ الموقع المنشور لا يتغير حتى تنشر."
        confirmLabel="حذف"
      >
        <DraftDeleteNote />
      </ConfirmDialog>
    </div>
  );
}

/** Replaces ConfirmDialog's "cannot be undone": a draft deletion comes back with a discard. */
function DraftDeleteNote() {
  return (
    <Alert tone="warning" compact>
      لا تراجع عن هذا الحذف وحده. زر «تجاهل التعديلات» يسترجعه، لكنه يلغي معه كل التعديلات غير المنشورة.
    </Alert>
  );
}

function RowButton({ label, onClick, disabled, danger, children }: { label: string; onClick: () => void; disabled?: boolean; danger?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={cn('size-9 rounded-sm flex items-center justify-center text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-30 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', danger && 'hover:text-danger-strong')}
    >
      {children}
    </button>
  );
}

function SectionSheet({ page, section, mutate, env, onClose }: { page: SitePage; section: SiteSection; mutate: Mutate; env: EditorEnv; onClose: () => void }) {
  const toast = useToast();
  const definition = sectionDefinition(section.type);
  const [data, setData] = useState<FieldRecord>(() => structuredClone(section.data));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const dirty = JSON.stringify(data) !== JSON.stringify(section.data);

  async function save() {
    setSaving(true);
    const result = await mutate(`/api/admin/site/pages/${page.id}/sections/${section.id}`, 'PUT', { data }, { quiet: true });
    setSaving(false);
    if (!result.ok) {
      if (result.errors) setErrors(result.errors);
      if (result.error) toast.error(result.error);
      return;
    }
    toast.success('حُفظ في المسودة', 'انشر التعديلات ليراها الزوار.');
    onClose();
  }

  const close = () => (dirty && !env.readOnly ? setConfirmClose(true) : onClose());

  return (
    <>
      <Sheet
        open
        onClose={close}
        className="max-w-2xl"
        title={definition?.label ?? section.type}
        description={definition?.description}
        footer={
          <div className="flex items-center justify-between gap-2">
            <span className="text-caption text-muted-foreground">{env.readOnly ? 'للعرض فقط' : dirty ? 'تعديلات لم تُحفظ' : 'لا تعديلات'}</span>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={close} disabled={saving}>
                {env.readOnly ? 'إغلاق' : 'إلغاء'}
              </Button>
              {!env.readOnly && (
                <Button onClick={() => void save()} loading={saving} disabled={!dirty}>
                  حفظ في المسودة
                </Button>
              )}
            </div>
          </div>
        }
      >
        {Object.keys(errors).length > 0 && (
          <Alert tone="danger" compact className="mb-5">
            راجع الحقول المعلَّمة بالأحمر.
          </Alert>
        )}
        {definition && <FieldsEditor fields={definition.fields} value={data} onChange={setData} errors={errors} env={env} />}
      </Sheet>
      <ConfirmDialog
        open={confirmClose}
        onClose={() => setConfirmClose(false)}
        onConfirm={() => {
          setConfirmClose(false);
          onClose();
        }}
        tone="destructive"
        title="إغلاق بدون حفظ؟"
        description="التعديلات التي لم تحفظها في هذا السكشن ستضيع."
        confirmLabel="إغلاق بدون حفظ"
      />
    </>
  );
}

function PageSettingsForm({ page, mutate, env, busy }: { page: SitePage; mutate: Mutate; env: EditorEnv; busy: boolean }) {
  const toast = useToast();
  const initial = { title: page.title, nav_label: page.nav_label, slug: page.slug, seo_title: page.seo_title, seo_description: page.seo_description, show_in_nav: page.show_in_nav, visible: page.visible };
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [deleting, setDeleting] = useState(false);
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);

  // Follow the draft after a save or a refresh, unless the operator is typing here.
  useEffect(() => {
    setForm({ title: page.title, nav_label: page.nav_label, slug: page.slug, seo_title: page.seo_title, seo_description: page.seo_description, show_in_nav: page.show_in_nav, visible: page.visible });
    setErrors({});
  }, [page.id, page.title, page.nav_label, page.slug, page.seo_title, page.seo_description, page.show_in_nav, page.visible]);

  async function save() {
    const body: Record<string, unknown> = { ...form };
    if (page.kind !== 'custom') delete body.slug;
    const result = await mutate(`/api/admin/site/pages/${page.id}`, 'PATCH', body, { quiet: true });
    if (!result.ok) {
      if (result.field && result.error) setErrors({ [result.field]: result.error });
      else if (result.error) toast.error(result.error);
      return;
    }
    toast.success('حُفظت إعدادات الصفحة في المسودة');
  }

  const text = (key: 'title' | 'nav_label' | 'seo_title', label: string, max: number, hint?: string) => (
    <Field label={label} hint={hint} error={errors[key]} required={key === 'title'}>
      {(a11y) => <Input {...a11y} maxLength={max} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} readOnly={env.readOnly} />}
    </Field>
  );

  return (
    <Card className="p-5 sm:p-6 space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {text('title', 'عنوان الصفحة', 60)}
        {text('nav_label', 'اسمها في القائمة', 30, 'فارغ = عنوان الصفحة')}
      </div>
      {page.kind === 'custom' ? (
        <Field label="رابط الصفحة" error={errors.slug} hint="حروف لاتينية صغيرة وأرقام وشرطات">
          {(a11y) => (
            <div dir="ltr" className="relative">
              <span aria-hidden className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-muted-foreground">
                /
              </span>
              <Input {...a11y} dir="ltr" className="ps-7" value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase().replace(/\s+/g, '-') })} readOnly={env.readOnly} />
            </div>
          )}
        </Field>
      ) : (
        <p className="text-small">
          <span className="text-muted-foreground">رابط الصفحة: </span>
          <bdi dir="ltr" className="font-semibold">
            {pagePath(page)}
          </bdi>
          <span className="text-caption text-muted-foreground"> (ثابت للصفحات الأساسية)</span>
        </p>
      )}
      <div className="flex flex-wrap gap-x-8 gap-y-1">
        <Switch checked={form.show_in_nav} onCheckedChange={(v) => !env.readOnly && setForm({ ...form, show_in_nav: v })} label="تظهر في القائمة العلوية" />
        {page.kind !== 'home' && <Switch checked={form.visible} onCheckedChange={(v) => !env.readOnly && setForm({ ...form, visible: v })} label="الصفحة منشورة للزوار" />}
      </div>
      <div className="space-y-4 rounded-md border bg-subtle p-4">
        <p className="text-small font-semibold">محركات البحث</p>
        {text('seo_title', 'العنوان في نتائج البحث', 70, 'فارغ = «عنوان الصفحة | اسم الموقع»')}
        <Field label="الوصف في نتائج البحث" error={errors.seo_description} hint={`${form.seo_description.length} / 160`}>
          {(a11y) => <Textarea {...a11y} rows={2} maxLength={160} value={form.seo_description} onChange={(e) => setForm({ ...form, seo_description: e.target.value })} readOnly={env.readOnly} className="min-h-0" />}
        </Field>
      </div>
      {!env.readOnly && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          {page.kind === 'custom' ? (
            <Button variant="ghost" className="text-danger-strong" onClick={() => setDeleting(true)} disabled={busy}>
              <Trash2 size={16} aria-hidden /> حذف الصفحة
            </Button>
          ) : (
            <span />
          )}
          <Button onClick={() => void save()} disabled={!dirty} loading={busy}>
            حفظ في المسودة
          </Button>
        </div>
      )}
      <ConfirmDialog
        open={deleting}
        onClose={() => setDeleting(false)}
        onConfirm={async () => {
          const result = await mutate(`/api/admin/site/pages/${page.id}`, 'DELETE');
          setDeleting(false);
          if (result.ok) toast.success('حُذفت الصفحة من المسودة');
        }}
        loading={busy}
        tone="destructive"
        title={`حذف صفحة «${page.title}»؟`}
        description="تُحذف من المسودة؛ تبقى على الموقع المنشور حتى تنشر."
        confirmLabel="حذف الصفحة"
      >
        <DraftDeleteNote />
      </ConfirmDialog>
    </Card>
  );
}

/** Each device renders at its real width and is scaled down to fit, so "desktop" shows the desktop layout. */
const DEVICES = [
  { value: 'desktop', label: 'كمبيوتر', width: 1280, icon: Monitor },
  { value: 'tablet', label: 'تابلت', width: 820, icon: Tablet },
  { value: 'phone', label: 'موبايل', width: 390, icon: Smartphone },
] as const;

export function PreviewFrame({ path, previewKey }: { path: string; previewKey: number }) {
  const [device, setDevice] = useState<(typeof DEVICES)[number]['value']>('desktop');
  const box = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(0);
  const width = DEVICES.find((d) => d.value === device)?.width ?? 1280;
  const scale = room > 0 ? Math.min(1, room / width) : 1;
  const src = `${PREVIEW_BASE_PATH}${path === '/' ? '' : path}`;

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setRoom(Math.floor(entry.contentRect.width)));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2">
        <div className="flex flex-wrap items-center gap-3">
          <SegmentedControl
            size="sm"
            ariaLabel="عرض المعاينة"
            value={device}
            onChange={setDevice}
            options={DEVICES.map((d) => ({
              value: d.value,
              label: (
                <span className="inline-flex items-center gap-1.5">
                  <d.icon size={14} aria-hidden /> {d.label}
                </span>
              ),
            }))}
          />
          <span className="text-caption text-muted-foreground tabular-nums" dir="ltr">
            {width}px · {Math.round(scale * 100)}%
          </span>
        </div>
        <a href={src} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-caption text-primary-strong hover:underline">
          فتح المعاينة في تبويب جديد <ExternalLink size={12} aria-hidden />
        </a>
      </div>
      <div ref={box} className="bg-subtle p-3 flex justify-center">
        <div className="relative h-[75vh] min-h-[520px] max-w-full overflow-hidden rounded-md bg-card shadow-sm ring-1 ring-border" style={{ width: Math.round(width * scale) }}>
          {room > 0 && (
            <iframe
              key={previewKey}
              title="معاينة المسودة"
              src={`${src}?embed=1`}
              className="absolute left-0 top-0 border-0"
              style={{ width, height: `${100 / scale}%`, transform: `scale(${scale})`, transformOrigin: '0 0' }}
            />
          )}
        </div>
      </div>
    </Card>
  );
}

'use client';

import { useState } from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, ExternalLink, Plus, RotateCcw, Trash2 } from 'lucide-react';
import type { LandingContent, LandingCustomSection, LandingFeature, LandingIcon, LandingSectionKey, LandingStep, Vendor } from '@/types';
import { DEFAULT_LANDING_CONTENT } from '@/lib/landing/defaults';
import { LANDING_ICONS, resolveLandingContent } from '@/lib/landing/content';
import { staffErrorMessage } from '@/lib/staff/client';
import { Button } from '@/components/ui/Button';
import { Card, SectionHeading } from '@/components/ui/Card';
import { Alert } from '@/components/ui/Alert';
import { Input, Select, Textarea } from '@/components/ui/Input';
import { ConfirmDialog } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';

const SECTION_LABELS: Record<string, string> = {
  calculator: 'حاسبة الدخل',
  why: 'لماذا نحن',
  how: 'كيف تبدأ',
  apply: 'نموذج التقديم',
  faq: 'الأسئلة الشائعة',
};
const ICON_LABELS: Record<LandingIcon, string> = {
  wallet: 'محفظة', 'calendar-clock': 'مواعيد', 'user-check': 'مشرف', radar: 'تتبع',
  'graduation-cap': 'تدريب', 'map-pinned': 'منطقة', 'clipboard-check': 'طلب',
  'shield-check': 'حماية', truck: 'توصيل', phone: 'هاتف', star: 'نجمة',
  'heart-handshake': 'خدمة', clock: 'وقت', bike: 'دراجة',
};

const move = <T,>(items: T[], index: number, delta: number): T[] => {
  const target = index + delta;
  if (target < 0 || target >= items.length) return items;
  const next = [...items];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
};

export function LandingContentEditor({ vendor }: { vendor: Vendor }) {
  const toast = useToast();
  const initial = resolveLandingContent(vendor.landing_content);
  const [saved, setSaved] = useState<LandingContent>(() => structuredClone(initial));
  const [draft, setDraft] = useState<LandingContent>(() => structuredClone(initial));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ field?: string; message: string } | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const dirty = JSON.stringify(saved) !== JSON.stringify(draft);

  const allSections: LandingSectionKey[] = [
    'calculator', 'why', 'how', 'apply', 'faq',
    ...draft.custom_sections.map((section) => `custom:${section.id}` as const),
  ];
  const visible = new Set(draft.sections_order);
  const labelOf = (key: LandingSectionKey) => key.startsWith('custom:')
    ? draft.custom_sections.find((section) => section.id === key.slice(7))?.title || 'قسم مخصص'
    : SECTION_LABELS[key];

  function toggleSection(key: LandingSectionKey) {
    if (key === 'apply') return;
    setDraft((current) => ({
      ...current,
      sections_order: current.sections_order.includes(key)
        ? current.sections_order.filter((item) => item !== key)
        : [...current.sections_order, key],
    }));
  }

  function moveVisible(key: LandingSectionKey, delta: number) {
    setDraft((current) => {
      const index = current.sections_order.indexOf(key);
      return { ...current, sections_order: move(current.sections_order, index, delta) };
    });
  }

  function addCustomSection() {
    if (draft.custom_sections.length >= 3) return;
    const id = `section-${Date.now().toString(36)}`.slice(0, 32);
    const section: LandingCustomSection = { id, title: 'قسم جديد', description: 'اكتب وصف القسم.', items: [] };
    setDraft((current) => ({ ...current, custom_sections: [...current.custom_sections, section], sections_order: [...current.sections_order, `custom:${id}`] }));
  }

  function updateCustom(index: number, section: LandingCustomSection) {
    setDraft((current) => ({ ...current, custom_sections: current.custom_sections.map((item, i) => i === index ? section : item) }));
  }

  function removeCustom(index: number) {
    const id = draft.custom_sections[index].id;
    setDraft((current) => ({ ...current, custom_sections: current.custom_sections.filter((_, i) => i !== index), sections_order: current.sections_order.filter((key) => key !== `custom:${id}`) }));
  }

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/vendors/${vendor.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ landing_content: draft }) });
      if (!response.ok) {
        const payload = (await response.clone().json().catch(() => ({}))) as { field?: string; error?: string };
        const message = await staffErrorMessage(response, 'راجع محتوى الصفحة وحاول مرة أخرى.');
        setError({ field: payload.field, message: message ?? payload.error ?? 'تعذر حفظ المحتوى' });
        return;
      }
      const payload = (await response.json()) as Vendor;
      const next = resolveLandingContent(payload.landing_content);
      setSaved(structuredClone(next));
      setDraft(structuredClone(next));
      toast.success('تم حفظ محتوى صفحة التقديم', 'التغييرات ظاهرة الآن على الصفحة العامة.');
    } catch {
      setError({ message: 'تعذر الاتصال بالخادم. حاول مرة أخرى.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {error && <Alert tone="danger" title="لم يُحفظ المحتوى">{error.message}{error.field ? ` (${error.field})` : ''}</Alert>}

      <Card className="p-5 sm:p-6">
        <SectionHeading title="ترتيب وظهور الأقسام" description="نموذج التقديم ثابت. أخفِ الأقسام الأخرى أو غيّر ترتيب الظاهر منها." action={<Button size="sm" variant="outline" onClick={addCustomSection} disabled={draft.custom_sections.length >= 3}><Plus size={14} /> قسم مخصص</Button>} />
        <div className="space-y-2">
          {allSections.map((key) => {
            const index = draft.sections_order.indexOf(key);
            const shown = visible.has(key);
            return (
              <div key={key} className="flex items-center gap-2 rounded-sm border bg-card p-2">
                <span className="flex-1 px-2 text-small font-semibold">{labelOf(key)}</span>
                <IconButton label={shown ? 'إخفاء' : 'إظهار'} disabled={key === 'apply'} onClick={() => toggleSection(key)}>{shown ? <Eye size={15} /> : <EyeOff size={15} />}</IconButton>
                <IconButton label="لأعلى" disabled={!shown || index <= 0} onClick={() => moveVisible(key, -1)}><ArrowUp size={15} /></IconButton>
                <IconButton label="لأسفل" disabled={!shown || index < 0 || index === draft.sections_order.length - 1} onClick={() => moveVisible(key, 1)}><ArrowDown size={15} /></IconButton>
              </div>
            );
          })}
        </div>
      </Card>

      <EditorSection title="الواجهة الرئيسية">
        <EditorField label="العنوان" hint="استخدم {company} لإدراج اسم الشركة."><Input value={draft.hero.title} maxLength={90} onChange={(event) => setDraft({ ...draft, hero: { ...draft.hero, title: event.target.value } })} /></EditorField>
        <EditorField label="النص التعريفي"><Textarea rows={3} value={draft.hero.subtitle} maxLength={320} onChange={(event) => setDraft({ ...draft, hero: { ...draft.hero, subtitle: event.target.value } })} /></EditorField>
      </EditorSection>

      <EditorSection title="لماذا نحن">
        <EditorField label="عنوان القسم"><Input value={draft.why_join_us.title} maxLength={90} onChange={(event) => setDraft({ ...draft, why_join_us: { ...draft.why_join_us, title: event.target.value } })} /></EditorField>
        <CardsEditor items={draft.why_join_us.items} min={1} max={9} itemLabel="ميزة" onChange={(items) => setDraft({ ...draft, why_join_us: { ...draft.why_join_us, items } })} />
      </EditorSection>

      <EditorSection title="كيف تبدأ">
        <EditorField label="عنوان القسم"><Input value={draft.how_it_works.title} maxLength={90} onChange={(event) => setDraft({ ...draft, how_it_works: { ...draft.how_it_works, title: event.target.value } })} /></EditorField>
        <EditorField label="الوصف"><Textarea rows={2} value={draft.how_it_works.description} maxLength={320} onChange={(event) => setDraft({ ...draft, how_it_works: { ...draft.how_it_works, description: event.target.value } })} /></EditorField>
        <CardsEditor items={draft.how_it_works.steps} min={2} max={6} itemLabel="خطوة" onChange={(steps) => setDraft({ ...draft, how_it_works: { ...draft.how_it_works, steps } })} />
      </EditorSection>

      <EditorSection title="الأسئلة الشائعة">
        <EditorField label="عنوان القسم"><Input value={draft.faq.title} maxLength={90} onChange={(event) => setDraft({ ...draft, faq: { ...draft.faq, title: event.target.value } })} /></EditorField>
        <FaqEditor items={draft.faq.items} onChange={(items) => setDraft({ ...draft, faq: { ...draft.faq, items } })} />
      </EditorSection>

      {draft.custom_sections.map((section, index) => (
        <EditorSection key={section.id} title={`قسم مخصص: ${section.title}`} action={<Button size="sm" variant="ghost" className="text-danger-strong" onClick={() => removeCustom(index)}><Trash2 size={14} /> حذف القسم</Button>}>
          <EditorField label="العنوان"><Input value={section.title} maxLength={90} onChange={(event) => updateCustom(index, { ...section, title: event.target.value })} /></EditorField>
          <EditorField label="الوصف"><Textarea rows={3} value={section.description} maxLength={320} onChange={(event) => updateCustom(index, { ...section, description: event.target.value })} /></EditorField>
          <SimpleItemsEditor items={section.items} onChange={(items) => updateCustom(index, { ...section, items })} />
        </EditorSection>
      ))}

      <div className="sticky bottom-0 z-20 flex flex-wrap items-center justify-between gap-3 rounded-md border bg-card/95 p-3 shadow-md backdrop-blur">
        <span className="text-caption text-muted-foreground">{dirty ? 'لديك تغييرات غير محفوظة؛ معاينة الصفحة تعرض آخر نسخة محفوظة.' : 'كل التغييرات محفوظة.'}</span>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" onClick={() => setResetOpen(true)}><RotateCcw size={14} /> النص الافتراضي</Button>
          <Button variant="ghost" disabled={!dirty || busy} onClick={() => setDraft(structuredClone(saved))}>تراجع</Button>
          <Button variant="outline" asChild><a href={`/v/${vendor.slug}`} target="_blank" rel="noreferrer">معاينة الصفحة <ExternalLink size={14} /></a></Button>
          <Button onClick={() => void save()} loading={busy} disabled={!dirty}>حفظ المحتوى</Button>
        </div>
      </div>

      <ConfirmDialog open={resetOpen} onClose={() => setResetOpen(false)} onConfirm={() => { setDraft(structuredClone(DEFAULT_LANDING_CONTENT)); setResetOpen(false); }} tone="primary" title="إعادة النص والترتيب الافتراضي؟" description="يُطبَّق على المسودة داخل هذه الشاشة؛ اضغط حفظ لتأكيده." confirmLabel="إعادة الافتراضي" />
    </div>
  );
}

function EditorField({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-2">
      <span className="block text-small font-semibold">{label}</span>
      {children}
      {hint && <span className="block text-caption text-muted-foreground">{hint}</span>}
    </label>
  );
}

function EditorSection({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return <Card className="p-5 sm:p-6 space-y-4"><SectionHeading title={title} action={action} />{children}</Card>;
}

function IconButton({ label, disabled, onClick, children }: { label: string; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className="flex size-9 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:bg-accent disabled:pointer-events-none disabled:opacity-30">{children}</button>;
}

function CardsEditor<T extends LandingFeature | LandingStep>({ items, min, max, itemLabel, onChange }: { items: T[]; min: number; max: number; itemLabel: string; onChange: (items: T[]) => void }) {
  const update = (index: number, patch: Partial<T>) => onChange(items.map((item, i) => i === index ? { ...item, ...patch } : item));
  return <div className="space-y-3">{items.map((item, index) => <div key={index} className="rounded-md border bg-subtle p-4 space-y-3"><div className="flex items-center justify-between"><span className="text-small font-bold">{itemLabel} {index + 1}</span><div className="flex"><IconButton label="لأعلى" disabled={index===0} onClick={()=>onChange(move(items,index,-1))}><ArrowUp size={14}/></IconButton><IconButton label="لأسفل" disabled={index===items.length-1} onClick={()=>onChange(move(items,index,1))}><ArrowDown size={14}/></IconButton><IconButton label="حذف" disabled={items.length<=min} onClick={()=>onChange(items.filter((_,i)=>i!==index))}><Trash2 size={14}/></IconButton></div></div><div className="grid grid-cols-1 sm:grid-cols-[10rem_1fr] gap-3"><EditorField label="الأيقونة"><Select value={item.icon} onChange={(event)=>update(index,{icon:event.target.value as LandingIcon} as Partial<T>)}>{LANDING_ICONS.map((value)=><option key={value} value={value}>{ICON_LABELS[value]}</option>)}</Select></EditorField><EditorField label="العنوان"><Input value={item.title} maxLength={60} onChange={(event)=>update(index,{title:event.target.value} as Partial<T>)}/></EditorField></div><EditorField label="الوصف"><Textarea rows={2} value={item.description} maxLength={320} onChange={(event)=>update(index,{description:event.target.value} as Partial<T>)}/></EditorField></div>)}{items.length<max&&<Button size="sm" variant="outline" onClick={()=>onChange([...items,{icon:'star',title:`${itemLabel} جديد`,description:'اكتب الوصف.'} as T])}><Plus size={14}/> إضافة {itemLabel}</Button>}</div>;
}

function FaqEditor({ items, onChange }: { items: LandingContent['faq']['items']; onChange: (items: LandingContent['faq']['items']) => void }) {
  return <div className="space-y-3">{items.map((item,index)=><div key={index} className="rounded-md border bg-subtle p-4 space-y-3"><div className="flex items-center justify-between"><span className="text-small font-bold">سؤال {index+1}</span><div className="flex"><IconButton label="لأعلى" disabled={index===0} onClick={()=>onChange(move(items,index,-1))}><ArrowUp size={14}/></IconButton><IconButton label="لأسفل" disabled={index===items.length-1} onClick={()=>onChange(move(items,index,1))}><ArrowDown size={14}/></IconButton><IconButton label="حذف" disabled={items.length<=1} onClick={()=>onChange(items.filter((_,i)=>i!==index))}><Trash2 size={14}/></IconButton></div></div><EditorField label="السؤال"><Input value={item.question} maxLength={160} onChange={(event)=>onChange(items.map((entry,i)=>i===index?{...entry,question:event.target.value}:entry))}/></EditorField><EditorField label="الإجابة"><Textarea rows={3} value={item.answer} maxLength={600} onChange={(event)=>onChange(items.map((entry,i)=>i===index?{...entry,answer:event.target.value}:entry))}/></EditorField></div>)}{items.length<12&&<Button size="sm" variant="outline" onClick={()=>onChange([...items,{question:'سؤال جديد',answer:'اكتب الإجابة.'}])}><Plus size={14}/> إضافة سؤال</Button>}</div>;
}

function SimpleItemsEditor({ items, onChange }: { items: LandingCustomSection['items']; onChange: (items: LandingCustomSection['items']) => void }) {
  return <div className="space-y-3">{items.map((item,index)=><div key={index} className="rounded-md border bg-subtle p-4 space-y-3"><div className="flex justify-end"><IconButton label="حذف" onClick={()=>onChange(items.filter((_,i)=>i!==index))}><Trash2 size={14}/></IconButton></div><EditorField label="عنوان العنصر"><Input value={item.title} maxLength={60} onChange={(event)=>onChange(items.map((entry,i)=>i===index?{...entry,title:event.target.value}:entry))}/></EditorField><EditorField label="الوصف"><Textarea rows={2} value={item.description} maxLength={320} onChange={(event)=>onChange(items.map((entry,i)=>i===index?{...entry,description:event.target.value}:entry))}/></EditorField></div>)}{items.length<8&&<Button size="sm" variant="outline" onClick={()=>onChange([...items,{title:'عنصر جديد',description:'اكتب الوصف.'}])}><Plus size={14}/> إضافة عنصر</Button>}</div>;
}

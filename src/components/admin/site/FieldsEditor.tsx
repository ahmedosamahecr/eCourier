'use client';

import { useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, Copy, ImagePlus, Plus, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { SITE_ICONS, type Field } from '@/lib/site/schema';
import { defaultsOf } from '@/lib/site/validate';
import type { FieldRecord, SiteImage, SiteLink } from '@/lib/site/types';
import { prepareImage } from '@/lib/uploads/client';
import { Field as FormField, FieldError, Input, Select, Textarea } from '@/components/ui/Input';
import { Switch } from '@/components/ui/Switch';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { SiteIcon } from '@/components/site/primitives';
import { uploadSiteImage } from './api';

/** What every field control may need besides its own value. */
export interface EditorEnv {
  plans: { code: string; name: string }[];
  readOnly: boolean;
}

/** The datalist of link suggestions (pages and app routes), rendered once by the editor. */
export const PATHS_LIST_ID = 'site-editor-paths';

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const IMAGE_MAX_BYTES = 5 * 1024 * 1024;

const join = (path: string, key: string) => (path ? `${path}.${key}` : key);
const asString = (value: unknown) => (typeof value === 'string' ? value : '');
const asLink = (value: unknown): SiteLink => ({ label: asString((value as SiteLink | undefined)?.label), href: asString((value as SiteLink | undefined)?.href) });
const asImage = (value: unknown): SiteImage => ({ media_id: typeof (value as SiteImage | undefined)?.media_id === 'string' ? (value as SiteImage).media_id : null, alt: asString((value as SiteImage | undefined)?.alt) });

/** A form generated from a field schema (design.md D3); errors are keyed by path, like the validator's. */
export function FieldsEditor({ fields, value, onChange, errors, env, path = '' }: { fields: readonly Field[]; value: FieldRecord; onChange: (next: FieldRecord) => void; errors: Record<string, string>; env: EditorEnv; path?: string }) {
  return (
    <div className="space-y-5">
      {fields.map((field) => (
        <FieldControl key={field.key} field={field} value={value[field.key]} onChange={(next) => onChange({ ...value, [field.key]: next })} errors={errors} env={env} path={join(path, field.key)} />
      ))}
    </div>
  );
}

function FieldControl({ field, value, onChange, errors, env, path }: { field: Field; value: unknown; onChange: (next: unknown) => void; errors: Record<string, string>; env: EditorEnv; path: string }) {
  const error = errors[path];
  switch (field.kind) {
    case 'text':
    case 'url':
      return (
        <FormField label={field.label} hint={field.hint} error={error} required={field.kind === 'text' && field.required}>
          {(a11y) => (
            <Input
              {...a11y}
              dir={field.kind === 'url' || (field.kind === 'text' && field.dir === 'ltr') ? 'ltr' : undefined}
              maxLength={field.kind === 'text' ? field.max : 300}
              placeholder={field.kind === 'text' ? field.placeholder : 'https://'}
              value={asString(value)}
              onChange={(e) => onChange(e.target.value)}
              readOnly={env.readOnly}
            />
          )}
        </FormField>
      );
    case 'textarea': {
      const text = asString(value);
      return (
        <FormField label={field.label} hint={field.hint} error={error} required={field.required}>
          {(a11y) => (
            <div>
              <Textarea {...a11y} rows={field.rows ?? 3} maxLength={field.max} placeholder={field.placeholder} value={text} onChange={(e) => onChange(e.target.value)} readOnly={env.readOnly} className="min-h-0" />
              {field.max >= 400 && (
                <p className="mt-1 text-end text-caption text-muted-foreground tabular-nums">
                  {text.length.toLocaleString('en-US')} / {field.max.toLocaleString('en-US')}
                </p>
              )}
            </div>
          )}
        </FormField>
      );
    }
    case 'link': {
      const link = asLink(value);
      return (
        <fieldset className="space-y-2">
          <legend className="text-small font-semibold mb-2">
            {field.label}
            {field.required && (
              <span className="text-danger-strong ms-1" aria-hidden>
                *
              </span>
            )}
          </legend>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <Input aria-label={`${field.label}: النص`} aria-invalid={error ? true : undefined} placeholder="نص الزر" maxLength={40} value={link.label} onChange={(e) => onChange({ ...link, label: e.target.value })} readOnly={env.readOnly} />
            <Input aria-label={`${field.label}: الرابط`} aria-invalid={error ? true : undefined} placeholder="/contact أو https://…" dir="ltr" list={PATHS_LIST_ID} value={link.href} onChange={(e) => onChange({ ...link, href: e.target.value })} readOnly={env.readOnly} />
          </div>
          {error ? <FieldError>{error}</FieldError> : field.hint ? <p className="text-caption text-muted-foreground">{field.hint}</p> : null}
        </fieldset>
      );
    }
    case 'image':
      return <ImageField field={field} value={asImage(value)} onChange={onChange} error={error} env={env} />;
    case 'toggle':
      return <Switch checked={value === true} onCheckedChange={(checked) => !env.readOnly && onChange(checked)} label={field.label} />;
    case 'select':
      return (
        <FormField label={field.label} hint={field.hint} error={error}>
          {(a11y) => (
            <Select {...a11y} value={asString(value) || field.options[0]?.value} onChange={(e) => onChange(e.target.value)} disabled={env.readOnly}>
              {field.options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          )}
        </FormField>
      );
    case 'plan':
      return (
        <FormField label={field.label} hint={field.hint} error={error}>
          {(a11y) => (
            <Select {...a11y} value={asString(value)} onChange={(e) => onChange(e.target.value)} disabled={env.readOnly}>
              <option value="">بدون تمييز</option>
              {env.plans.map((plan) => (
                <option key={plan.code} value={plan.code}>
                  {plan.name}
                </option>
              ))}
            </Select>
          )}
        </FormField>
      );
    case 'icon':
      return <IconPicker label={field.label} value={asString(value) || SITE_ICONS[0].value} onChange={onChange} env={env} error={error} />;
    case 'list':
      return <ListField field={field} value={value} onChange={onChange} errors={errors} env={env} path={path} />;
  }
}

function ImageField({ field, value, onChange, error, env }: { field: Field & { kind: 'image' }; value: SiteImage; onChange: (next: SiteImage) => void; error?: string; env: EditorEnv }) {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function pick(file: File | undefined) {
    if (!file) return;
    if (!IMAGE_TYPES.includes(file.type)) return toast.error('الصورة JPEG أو PNG أو WebP فقط');
    if (file.size > IMAGE_MAX_BYTES) return toast.error('حجم الصورة أكبر من 5 ميجابايت');
    setBusy(true);
    // Photos are resized and recompressed; PNG and WebP (logos) keep their transparency.
    const prepared = file.type === 'image/jpeg' ? await prepareImage(file) : file;
    const result = await uploadSiteImage(prepared);
    setBusy(false);
    if (!result.ok) {
      if (result.error) toast.error(result.error);
      return;
    }
    onChange({ ...value, media_id: result.id });
  }

  return (
    <div className="space-y-2">
      <p className="text-small font-semibold">{field.label}</p>
      <div className="flex items-start gap-3">
        <div className="size-20 shrink-0 rounded-sm border bg-subtle overflow-hidden flex items-center justify-center">
          {value.media_id ? (
            // Our own media route; next/image adds nothing in the editor.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/site/media/${value.media_id}`} alt={value.alt} className="size-full object-contain" />
          ) : (
            <ImagePlus size={22} aria-hidden className="text-muted-foreground" />
          )}
        </div>
        <div className="flex-1 min-w-0 space-y-2">
          {!env.readOnly && (
            <div className="flex flex-wrap gap-2">
              <input
                ref={fileRef}
                type="file"
                accept={IMAGE_TYPES.join(',')}
                className="hidden"
                onChange={(e) => {
                  void pick(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <Button type="button" size="sm" variant="outline" loading={busy} onClick={() => fileRef.current?.click()}>
                <ImagePlus size={14} aria-hidden /> {value.media_id ? 'تغيير الصورة' : 'رفع صورة'}
              </Button>
              {value.media_id && (
                <Button type="button" size="sm" variant="ghost" onClick={() => onChange({ ...value, media_id: null })}>
                  <Trash2 size={14} aria-hidden /> إزالة
                </Button>
              )}
            </div>
          )}
          <Input aria-label={`${field.label}: الوصف`} placeholder="وصف الصورة لمن لا يراها ولمحركات البحث" maxLength={160} value={value.alt} onChange={(e) => onChange({ ...value, alt: e.target.value })} readOnly={env.readOnly} className="h-9" />
        </div>
      </div>
      {error ? <FieldError>{error}</FieldError> : field.hint ? <p className="text-caption text-muted-foreground">{field.hint}</p> : null}
    </div>
  );
}

function IconPicker({ label, value, onChange, env, error }: { label: string; value: string; onChange: (next: string) => void; env: EditorEnv; error?: string }) {
  const [open, setOpen] = useState(false);
  const current = SITE_ICONS.find((icon) => icon.value === value);
  return (
    <div className="space-y-2">
      <p className="text-small font-semibold">{label}</p>
      <button
        type="button"
        onClick={() => !env.readOnly && setOpen((v) => !v)}
        aria-expanded={open}
        className="inline-flex h-11 items-center gap-2 rounded-sm border bg-card px-3 text-small hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="size-7 rounded-xs bg-brand-soft text-brand-strong flex items-center justify-center">
          <SiteIcon name={value} size={16} />
        </span>
        {current?.label ?? value}
        <ChevronDown size={14} aria-hidden className={cn('transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div role="radiogroup" aria-label={label} className="grid grid-cols-6 sm:grid-cols-8 gap-1.5 rounded-md border bg-subtle p-2">
          {SITE_ICONS.map((icon) => (
            <button
              key={icon.value}
              type="button"
              role="radio"
              aria-checked={icon.value === value}
              title={icon.label}
              aria-label={icon.label}
              onClick={() => {
                onChange(icon.value);
                setOpen(false);
              }}
              className={cn('size-10 rounded-sm flex items-center justify-center hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', icon.value === value ? 'bg-brand-soft text-brand-strong ring-1 ring-primary' : 'text-muted-foreground')}
            >
              <SiteIcon name={icon.value} size={18} />
            </button>
          ))}
        </div>
      )}
      {error && <FieldError>{error}</FieldError>}
    </div>
  );
}

function ListField({ field, value, onChange, errors, env, path }: { field: Field & { kind: 'list' }; value: unknown; onChange: (next: FieldRecord[]) => void; errors: Record<string, string>; env: EditorEnv; path: string }) {
  const items = Array.isArray(value) ? (value as FieldRecord[]) : [];
  const [open, setOpen] = useState<number | null>(null);

  const titleOf = (item: FieldRecord, index: number) => {
    const raw = item[field.titleKey];
    const text = typeof raw === 'string' ? raw : asLink(raw).label;
    return text || `${field.itemLabel} ${index + 1}`;
  };
  const move = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
    setOpen((current) => (current === index ? target : current === target ? index : current));
  };
  const add = () => {
    onChange([...items, defaultsOf(field.fields)]);
    setOpen(items.length);
  };
  const duplicate = (index: number) => {
    const next = [...items];
    next.splice(index + 1, 0, structuredClone(items[index]));
    onChange(next);
    setOpen(index + 1);
  };
  const remove = (index: number) => {
    onChange(items.filter((_, i) => i !== index));
    setOpen(null);
  };

  return (
    <div className="space-y-2">
      <p className="text-small font-semibold">
        {field.label}{' '}
        <span className="text-caption font-normal text-muted-foreground tabular-nums">
          ({items.length} / {field.max})
        </span>
      </p>
      {errors[path] && <FieldError>{errors[path]}</FieldError>}
      {items.length > 0 && (
        <ol className="space-y-2">
          {items.map((item, index) => {
            const itemPath = `${path}.${index}`;
            const hasError = Object.keys(errors).some((key) => key.startsWith(`${itemPath}.`));
            const expanded = open === index;
            return (
              <li key={index} className={cn('rounded-md border bg-card', hasError && 'border-danger')}>
                <div className="flex items-center gap-1 p-1.5">
                  <button
                    type="button"
                    onClick={() => setOpen(expanded ? null : index)}
                    aria-expanded={expanded}
                    className="flex-1 min-w-0 flex items-center gap-2 rounded-sm px-2 py-1.5 text-start hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <ChevronDown size={16} aria-hidden className={cn('shrink-0 text-muted-foreground transition-transform', expanded && 'rotate-180')} />
                    <span className="truncate text-small font-medium">{titleOf(item, index)}</span>
                    {hasError && <span className="shrink-0 text-caption text-danger-strong">فيه خطأ</span>}
                  </button>
                  {!env.readOnly && (
                    <>
                      <IconButton label="لأعلى" onClick={() => move(index, -1)} disabled={index === 0}>
                        <ArrowUp size={14} />
                      </IconButton>
                      <IconButton label="لأسفل" onClick={() => move(index, 1)} disabled={index === items.length - 1}>
                        <ArrowDown size={14} />
                      </IconButton>
                      <IconButton label="تكرار" onClick={() => duplicate(index)} disabled={items.length >= field.max}>
                        <Copy size={14} />
                      </IconButton>
                      <IconButton label="حذف" onClick={() => remove(index)} disabled={items.length <= field.min} danger>
                        <Trash2 size={14} />
                      </IconButton>
                    </>
                  )}
                </div>
                {expanded && (
                  <div className="border-t p-4">
                    <FieldsEditor fields={field.fields} value={item} onChange={(next) => onChange(items.map((it, i) => (i === index ? next : it)))} errors={errors} env={env} path={itemPath} />
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {!env.readOnly && items.length < field.max && (
        <Button type="button" size="sm" variant="outline" onClick={add}>
          <Plus size={14} aria-hidden /> إضافة {field.itemLabel}
        </Button>
      )}
    </div>
  );
}

function IconButton({ label, onClick, disabled, danger, children }: { label: string; onClick: () => void; disabled?: boolean; danger?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={cn(
        'size-8 shrink-0 rounded-sm flex items-center justify-center text-muted-foreground hover:bg-accent disabled:opacity-30 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        danger && 'hover:text-danger-strong'
      )}
    >
      {children}
    </button>
  );
}

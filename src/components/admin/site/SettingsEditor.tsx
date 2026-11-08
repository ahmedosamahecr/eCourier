'use client';

import { useEffect, useState } from 'react';
import { SETTINGS_GROUPS } from '@/lib/site/schema';
import type { FieldRecord } from '@/lib/site/types';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Alert } from '@/components/ui/Alert';
import { useToast } from '@/components/ui/Toast';
import { FieldsEditor, type EditorEnv } from './FieldsEditor';
import type { Mutate } from './PageEditor';

/** Brand, header, announcement, footer, contact, social and SEO settings, saved together. */
export function SettingsEditor({ settings, mutate, env, busy }: { settings: FieldRecord; mutate: Mutate; env: EditorEnv; busy: boolean }) {
  const toast = useToast();
  const [value, setValue] = useState<FieldRecord>(() => structuredClone(settings));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const dirty = JSON.stringify(value) !== JSON.stringify(settings);

  // Take the saved settings after a save, a discard or a restore (nothing is lost: they are what was saved).
  const saved = JSON.stringify(settings);
  useEffect(() => {
    setValue(JSON.parse(saved) as FieldRecord);
    setErrors({});
  }, [saved]);

  async function save() {
    const result = await mutate('/api/admin/site/settings', 'PUT', { settings: value }, { quiet: true });
    if (!result.ok) {
      if (result.errors) setErrors(result.errors);
      if (result.error) toast.error(result.error);
      return;
    }
    toast.success('حُفظت الإعدادات في المسودة');
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-h3">الإعدادات العامة</h2>
        <p className="mt-1 text-caption text-muted-foreground">تظهر في كل صفحات الموقع: الشعار، القائمة العلوية، شريط الإعلان، التذييل، وبيانات التواصل.</p>
      </div>
      {Object.keys(errors).length > 0 && (
        <Alert tone="danger" compact>
          راجع الحقول المعلَّمة بالأحمر.
        </Alert>
      )}
      {SETTINGS_GROUPS.map((group) => (
        <Card key={group.title} className="p-5 sm:p-6">
          <h3 className="text-body font-semibold mb-4">{group.title}</h3>
          <FieldsEditor fields={group.fields} value={value} onChange={(next) => setValue({ ...value, ...next })} errors={errors} env={env} />
        </Card>
      ))}
      {!env.readOnly && (
        <div className="sticky bottom-0 z-10 -mx-1 flex items-center justify-between gap-3 rounded-md border bg-card/95 px-4 py-3 shadow-md backdrop-blur">
          <span className="text-caption text-muted-foreground">{dirty ? 'تعديلات لم تُحفظ' : 'كل التعديلات محفوظة في المسودة'}</span>
          <div className="flex gap-2">
            <Button
              variant="ghost"
              disabled={!dirty || busy}
              onClick={() => {
                setValue(structuredClone(settings));
                setErrors({});
              }}
            >
              تراجع
            </Button>
            <Button onClick={() => void save()} disabled={!dirty} loading={busy}>
              حفظ في المسودة
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

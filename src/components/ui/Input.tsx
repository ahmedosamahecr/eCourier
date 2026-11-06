import * as React from 'react';
import { AlertCircle, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

// 16px text keeps iOS from zooming on focus; 44px height is the minimum touch target.
const controlBase =
  'w-full rounded-sm border border-input bg-card text-body text-foreground shadow-xs transition-[border-color,box-shadow] duration-150 ease-out placeholder:text-muted-foreground/80 hover:border-slate-400 focus:border-ring focus:outline-none focus:ring-4 focus:ring-ring/20 disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-danger aria-[invalid=true]:focus:ring-danger/20';

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type, ...props }, ref) => (
    <input type={type} className={cn(controlBase, 'h-11 px-4', className)} ref={ref} {...props} />
  )
);
Input.displayName = 'Input';

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => (
    <textarea className={cn(controlBase, 'min-h-[88px] px-4 py-3 resize-y', className)} ref={ref} {...props} />
  )
);
Textarea.displayName = 'Textarea';

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement> & {
    /** Classes for the wrapper (the element a grid or flex parent places), e.g. col-span-2. */
    wrapperClassName?: string;
  }
>(({ className, wrapperClassName, children, ...props }, ref) => (
  <div className={cn('relative', wrapperClassName)}>
    <select className={cn(controlBase, 'h-11 ps-4 pe-10 appearance-none cursor-pointer', className)} ref={ref} {...props}>
      {children}
    </select>
    <ChevronDown
      size={16}
      aria-hidden
      className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground"
    />
  </div>
));
Select.displayName = 'Select';

export const Label = React.forwardRef<HTMLLabelElement, React.LabelHTMLAttributes<HTMLLabelElement>>(
  ({ className, ...props }, ref) => (
    <label ref={ref} className={cn('text-small font-semibold text-foreground', className)} {...props} />
  )
);
Label.displayName = 'Label';

/** Field error line: icon plus text, so the error never relies on color alone. */
export function FieldError({ id, children, className }: { id?: string; children: React.ReactNode; className?: string }) {
  return (
    <p id={id} role="alert" className={cn('flex items-start gap-1 text-caption font-medium text-danger-strong', className)}>
      <AlertCircle size={14} className="shrink-0 translate-y-px" aria-hidden />
      <span>{children}</span>
    </p>
  );
}

/**
 * Field: label + control + hint/error, wired with ids for screen readers.
 * Usage: <Field label="الاسم" error={errors.name}>{(id) => <Input id={id} />}</Field>
 */
export function Field({
  label,
  hint,
  error,
  required,
  children,
  className,
}: {
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: (props: { id: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string }) => React.ReactNode;
  className?: string;
}) {
  const id = React.useId();
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className={cn('space-y-2', className)}>
      <Label htmlFor={id} className="flex items-center gap-1">
        {label}
        {required && (
          <span className="text-danger-strong" aria-hidden>
            *
          </span>
        )}
      </Label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': describedBy })}
      {error ? (
        <FieldError id={`${id}-error`}>{error}</FieldError>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-caption font-normal text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

import { useId, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

const controlClass =
  'w-full rounded-md border bg-background px-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-2 focus:ring-primary disabled:cursor-not-allowed disabled:opacity-60';

interface FieldProps {
  label: string;
  error?: string;
  hint?: ReactNode;
  counter?: string;
  /** Something shown at the end of the label row, such as the badge of the chosen option. */
  adornment?: ReactNode;
}

function FieldFrame({ id, label, error, hint, counter, adornment, children }: FieldProps & { id: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="font-semibold text-foreground">
          {label}
        </label>
        {counter && <span className="font-mono tabular-nums text-muted-foreground">{counter}</span>}
        {adornment}
      </div>
      {children}
      {hint && (
        <p id={`${id}-hint`} className="text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

const describedBy = (id: string, error?: string, hint?: ReactNode) => [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(' ') || undefined;

/** Labelled text input with an inline error, an optional hint and a character counter. */
export function TextField({
  label,
  error,
  hint,
  counter,
  value,
  onChange,
  onBlur,
  disabled,
  autoFocus,
  inputMode,
  type = 'text',
  max,
  min,
  placeholder,
}: FieldProps & {
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  disabled?: boolean;
  autoFocus?: boolean;
  inputMode?: 'decimal' | 'text' | 'numeric';
  type?: 'text' | 'date' | 'datetime-local';
  max?: string;
  min?: string;
  placeholder?: string;
}) {
  const id = useId();
  return (
    <FieldFrame id={id} label={label} error={error} hint={hint} counter={counter}>
      <input
        id={id}
        type={type}
        max={max}
        min={min}
        placeholder={placeholder}
        value={value}
        autoFocus={autoFocus}
        disabled={disabled}
        inputMode={inputMode}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy(id, error, hint)}
        className={cn(controlClass, 'h-9', error ? 'border-destructive' : 'border-input', inputMode === 'decimal' && 'font-mono')}
      />
    </FieldFrame>
  );
}

export function SelectInput({
  label,
  error,
  hint,
  value,
  onChange,
  options,
  disabled,
  adornment,
}: FieldProps & { value: string; onChange: (value: string) => void; options: Array<{ value: string; label: string }>; disabled?: boolean }) {
  const id = useId();
  return (
    <FieldFrame id={id} label={label} error={error} hint={hint} adornment={adornment}>
      <div className="relative">
        <select
          id={id}
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy(id, error, hint)}
          className={cn(controlClass, 'h-9 cursor-pointer appearance-none pr-9', error ? 'border-destructive' : 'border-input')}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
      </div>
    </FieldFrame>
  );
}

export function TextAreaField({
  label,
  error,
  hint,
  counter,
  value,
  onChange,
  disabled,
  rows = 3,
  placeholder,
}: FieldProps & { value: string; onChange: (value: string) => void; disabled?: boolean; rows?: number; placeholder?: string }) {
  const id = useId();
  return (
    <FieldFrame id={id} label={label} error={error} hint={hint} counter={counter}>
      <textarea
        id={id}
        rows={rows}
        placeholder={placeholder}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy(id, error, hint)}
        className={cn(controlClass, 'resize-y py-2 leading-5', error ? 'border-destructive' : 'border-input')}
      />
    </FieldFrame>
  );
}

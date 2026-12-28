import type { ReactNode } from 'react';
import { Field } from '@base-ui/react/field';
import { Input as BaseInput } from '@base-ui/react/input';
import type { InputProps as BaseInputProps } from '@base-ui/react/input';
import { cn } from './cn';

const inputBaseClasses = cn(
  'block w-full min-h-11 rounded-[10px] border border-line bg-canvas px-3.5 py-2.5 text-base text-ink placeholder:text-ink-subtle sm:text-[15px]',
  'transition-colors duration-150',
  'hover:border-line-strong',
  'focus-visible:border-accent focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-accent/30',
  'disabled:cursor-not-allowed disabled:bg-subtle disabled:opacity-60',
  'data-[invalid]:border-danger data-[invalid]:focus-visible:outline-danger/25',
);

export interface InputProps extends Omit<BaseInputProps, 'className'> {
  className?: string;
}

export function Input({ className, ...props }: InputProps) {
  return <BaseInput className={cn(inputBaseClasses, className)} {...props} />;
}

export interface TextFieldProps extends Omit<BaseInputProps, 'className'> {
  label: ReactNode;
  description?: ReactNode;
  error?: ReactNode;
  hideLabel?: boolean;
  className?: string;
  inputClassName?: string;
}

export function TextField({
  label,
  description,
  error,
  hideLabel = false,
  className,
  inputClassName,
  ...inputProps
}: TextFieldProps) {
  const hasError = Boolean(error);

  return (
    <Field.Root invalid={hasError} className={cn('flex flex-col gap-1.5', className)}>
      <Field.Label
        className={cn(
          'text-sm font-medium leading-5 text-ink',
          hideLabel && 'sr-only',
        )}
      >
        {label}
      </Field.Label>
      <Field.Control
        aria-invalid={hasError || undefined}
        className={cn(inputBaseClasses, inputClassName)}
        {...inputProps}
      />
      {description && !hasError ? (
        <Field.Description className="text-[13px] leading-5 text-ink-muted">
          {description}
        </Field.Description>
      ) : null}
      {hasError ? (
        <Field.Error match className="text-[13px] leading-5 text-danger">
          {error}
        </Field.Error>
      ) : null}
    </Field.Root>
  );
}

export { Field };

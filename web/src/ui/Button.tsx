import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { Button as BaseButton } from '@base-ui/react/button';
import type { ButtonProps as BaseButtonProps } from '@base-ui/react/button';
import { Loader2 } from 'lucide-react';
import { buttonClasses } from './buttonStyles';
import type {
  ButtonShape,
  ButtonSize,
  ButtonVariant,
} from './buttonStyles';
import { cn } from './cn';

export type { ButtonShape, ButtonSize, ButtonVariant };

export interface ButtonProps extends Omit<BaseButtonProps, 'className'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  shape?: ButtonShape;
  loading?: boolean;
  className?: string;
  children?: ReactNode;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  shape = 'default',
  loading = false,
  disabled,
  className,
  type = 'button',
  children,
  ...props
}: ButtonProps) {
  const isDisabled = disabled || loading;

  return (
    <BaseButton
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={buttonClasses(variant, size, shape, className)}
      {...props}
    >
      {loading ? (
        <Loader2
          className="size-4 shrink-0 animate-spin motion-reduce:animate-none"
          aria-hidden="true"
        />
      ) : null}
      {children}
    </BaseButton>
  );
}

export interface ButtonLinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  shape?: ButtonShape;
}

export function ButtonLink({
  variant = 'secondary',
  size = 'md',
  shape = 'default',
  className,
  children,
  ...props
}: ButtonLinkProps) {
  return (
    <a
      className={cn(
        buttonClasses(variant, size, shape, className),
        'no-underline',
      )}
      {...props}
    >
      {children}
    </a>
  );
}

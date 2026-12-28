import { cn } from './cn';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'ghost'
  | 'danger'
  | 'positive';
export type ButtonSize = 'xs' | 'sm' | 'md' | 'icon';
export type ButtonShape = 'default' | 'pill';

const variantStyles: Record<ButtonVariant, string> = {
  primary: 'tapok-clay-primary',
  secondary: 'tapok-clay-secondary',
  ghost:
    'border-transparent bg-transparent text-ink-muted hover:bg-subtle hover:text-ink active:bg-subtle',
  danger: 'tapok-clay-danger',
  positive:
    'border-positive-border bg-positive-soft text-positive-text hover:bg-positive-soft/80',
};

const sizeStyles: Record<ButtonSize, string> = {
  xs: 'min-h-8 px-3 text-xs gap-1.5 [@media(pointer:coarse)]:min-h-9',
  sm: 'min-h-10 px-3.5 text-sm gap-1.5 [@media(pointer:coarse)]:min-h-11',
  md: 'min-h-11 px-4 text-[15px] gap-2',
  icon: 'size-9 p-0 [@media(pointer:coarse)]:size-10',
};

const shapeStyles: Record<ButtonShape, string> = {
  default: 'rounded-[10px]',
  pill: 'rounded-full',
};

export interface ButtonStyleOptions {
  variant?: ButtonVariant;
  size?: ButtonSize;
  shape?: ButtonShape;
  className?: string;
}

export function buttonClasses(
  variant: ButtonVariant,
  size: ButtonSize,
  shape: ButtonShape,
  className?: string,
): string {
  return cn(
    'inline-flex shrink-0 cursor-pointer select-none items-center justify-center whitespace-nowrap border font-semibold leading-none transition-[background,box-shadow,color,border-color,transform] duration-150 ease-[var(--ease-out-expo)] [&_svg]:shrink-0',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
    'disabled:cursor-not-allowed disabled:opacity-50 disabled:pointer-events-none',
    'data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50',
    shapeStyles[shape],
    variantStyles[variant],
    sizeStyles[size],
    className,
  );
}

export function buttonClassName({
  variant = 'secondary',
  size = 'md',
  shape = 'default',
  className,
}: ButtonStyleOptions = {}): string {
  return cn(buttonClasses(variant, size, shape, className), 'no-underline');
}

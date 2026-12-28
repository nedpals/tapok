import type { ComponentProps } from 'react';
import { Menu as BaseMenu } from '@base-ui/react/menu';
import { cn } from './cn';

export const Menu = BaseMenu.Root;
export const MenuTrigger = BaseMenu.Trigger;
export const MenuGroup = BaseMenu.Group;

export interface MenuContentProps extends Omit<ComponentProps<typeof BaseMenu.Popup>, 'className'> {
  className?: string;
  align?: ComponentProps<typeof BaseMenu.Positioner>['align'];
  side?: ComponentProps<typeof BaseMenu.Positioner>['side'];
  sideOffset?: number;
}

export function MenuContent({
  className,
  align = 'end',
  side = 'bottom',
  sideOffset = 6,
  ...props
}: MenuContentProps) {
  return (
    <BaseMenu.Portal>
      <BaseMenu.Positioner align={align} side={side} sideOffset={sideOffset} className="z-50">
        <BaseMenu.Popup
          className={cn(
            'min-w-48 rounded-[var(--radius-panel)] border border-line bg-overlay p-1 text-ink shadow-[var(--shadow-overlay)]',
            'origin-[var(--transform-origin)] transition-[opacity,transform] duration-150 ease-out',
            'data-[starting-style]:scale-[0.98] data-[starting-style]:opacity-0',
            'data-[ending-style]:scale-[0.98] data-[ending-style]:opacity-0',
            'focus:outline-none',
            className,
          )}
          {...props}
        />
      </BaseMenu.Positioner>
    </BaseMenu.Portal>
  );
}

export interface MenuItemProps extends Omit<ComponentProps<typeof BaseMenu.Item>, 'className'> {
  variant?: 'default' | 'danger';
  className?: string;
}

export function MenuItem({
  variant = 'default',
  className,
  ...props
}: MenuItemProps) {
  return (
    <BaseMenu.Item
      className={cn(
        'flex min-h-9 cursor-pointer select-none items-center gap-2 rounded-[var(--radius-control)] px-2.5 py-1.5 text-sm leading-5 outline-none',
        'transition-colors duration-100',
        variant === 'danger'
          ? 'text-danger data-[highlighted]:bg-danger-soft data-[highlighted]:text-danger'
          : 'text-ink data-[highlighted]:bg-subtle data-[highlighted]:text-ink',
        'data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50',
        '[@media(pointer:coarse)]:min-h-11',
        className,
      )}
      {...props}
    />
  );
}

export interface MenuLinkItemProps extends Omit<ComponentProps<typeof BaseMenu.LinkItem>, 'className'> {
  className?: string;
}

export function MenuLinkItem({ className, ...props }: MenuLinkItemProps) {
  return (
    <BaseMenu.LinkItem
      className={cn(
        'flex min-h-9 cursor-pointer select-none items-center gap-2 rounded-[var(--radius-control)] px-2.5 py-1.5 text-sm leading-5 text-ink no-underline outline-none',
        'transition-colors duration-100 data-[highlighted]:bg-subtle data-[highlighted]:text-ink',
        '[@media(pointer:coarse)]:min-h-11',
        className,
      )}
      {...props}
    />
  );
}

export function MenuGroupLabel({
  className,
  ...props
}: Omit<ComponentProps<typeof BaseMenu.GroupLabel>, 'className'> & { className?: string }) {
  return (
    <BaseMenu.GroupLabel
      className={cn('px-2.5 py-1.5 text-xs font-medium text-ink-muted', className)}
      {...props}
    />
  );
}

export function MenuSeparator({
  className,
  ...props
}: Omit<ComponentProps<typeof BaseMenu.Separator>, 'className'> & { className?: string }) {
  return (
    <BaseMenu.Separator
      className={cn('my-1 h-px bg-line', className)}
      {...props}
    />
  );
}

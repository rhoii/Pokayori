import React from 'react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

const VARIANT_CLASSES: Record<NonNullable<ButtonProps['variant']>, string> = {
  primary: 'bg-accent text-accent-ink hover:bg-accent-hover font-semibold shadow-cozy-sm',
  secondary: 'bg-surface text-ink border border-border hover:bg-elevated',
  ghost: 'bg-transparent text-muted hover:bg-elevated hover:text-ink',
  danger: 'bg-rose/15 text-rose border border-rose/30 hover:bg-rose/25',
};

const SIZE_CLASSES: Record<NonNullable<ButtonProps['size']>, string> = {
  sm: 'px-3 py-1.5 text-xs rounded-lg gap-1.5 min-h-[34px]',
  md: 'px-4 py-2 text-sm rounded-[10px] gap-2 min-h-[38px]',
  lg: 'px-5 py-2.5 text-base rounded-[10px] gap-2 min-h-[44px]',
};

export function buttonClasses({
  variant = 'primary',
  size = 'md',
  className = '',
}: {
  variant?: ButtonProps['variant'];
  size?: ButtonProps['size'];
  className?: string;
} = {}): string {
  return `inline-flex items-center justify-center transition-all duration-150 ease-out active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`;
}

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClasses({ variant, size, className })}
      {...props}
    />
  );
}

import type { AircraftClass } from '@flight-tracker/shared';
import clsx from 'clsx';
import { motion } from 'motion/react';
import { useId, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { flagClass } from '../../lib/format';
import { SILHOUETTES } from '../../map/icons';

type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string;
  active?: boolean;
  size?: 'sm' | 'md' | 'lg';
};

export function IconButton({ label, active, size = 'md', className, children, ...rest }: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      className={clsx(
        'inline-flex shrink-0 items-center justify-center rounded-xl text-muted transition-all duration-200',
        'hover:bg-hover hover:text-fg active:scale-95 disabled:pointer-events-none disabled:opacity-40',
        size === 'sm' && 'size-8',
        size === 'md' && 'size-10',
        size === 'lg' && 'size-11',
        active && 'bg-accent/15 text-accent hover:bg-accent/20 hover:text-accent',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export interface SegmentOption<T extends string> {
  value: T;
  label: ReactNode;
  title?: string;
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  size = 'md',
  className,
}: {
  value: T;
  options: Array<SegmentOption<T>>;
  onChange: (v: T) => void;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const id = useId();
  return (
    <div role="radiogroup" className={clsx('relative inline-flex rounded-xl bg-fg/[0.06] p-1', className)}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            title={o.title}
            onClick={(e) => {
              e.stopPropagation();
              onChange(o.value);
            }}
            className={clsx(
              'relative z-0 flex flex-1 items-center justify-center gap-1.5 rounded-lg font-semibold whitespace-nowrap transition-colors',
              size === 'sm' ? 'h-7 px-2.5 text-xs' : 'h-8 px-3 text-[13px]',
              on ? 'text-fg' : 'text-muted hover:text-fg',
            )}
          >
            {on && (
              <motion.span
                layoutId={`seg-${id}`}
                className="absolute inset-0 -z-10 rounded-lg bg-solid shadow-sm ring-1 ring-line dark:bg-white/10"
                transition={{ type: 'spring', stiffness: 520, damping: 38 }}
              />
            )}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={clsx(
        'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-300',
        checked ? 'bg-accent shadow-[0_0_16px_-2px_var(--ft-accent)]' : 'bg-fg/15',
      )}
    >
      <motion.span
        layout
        transition={{ type: 'spring', stiffness: 600, damping: 34 }}
        className={clsx('block size-5 rounded-full bg-white shadow-md', checked ? 'ml-[22px]' : 'ml-0.5')}
      />
    </button>
  );
}

export function Slider({
  value,
  min,
  max,
  step = 1,
  onChange,
  label,
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  label: string;
}) {
  const fill = `${((value - min) / (max - min)) * 100}%`;
  return (
    <input
      type="range"
      aria-label={label}
      className="ft-range"
      min={min}
      max={max}
      step={step}
      value={value}
      style={{ ['--fill' as string]: fill }}
      onChange={(e) => onChange(Number(e.target.value))}
    />
  );
}

export function Flag({ iso, className }: { iso?: string; className?: string }) {
  const cls = flagClass(iso);
  if (!cls) return null;
  return (
    <span
      className={clsx(cls, 'shrink-0 rounded-[3px] shadow-[0_0_0_1px_var(--ft-line)]', className)}
      aria-hidden
    />
  );
}

export function Glyph({
  cls,
  color,
  rotate = 0,
  size = 22,
  className,
  rotor,
}: {
  cls: AircraftClass;
  color: string;
  rotate?: number;
  size?: number;
  className?: string;
  rotor?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={clsx('shrink-0 overflow-visible', className)}
      style={{ transform: `rotate(${rotate}deg)` }}
      aria-hidden
    >
      <path
        d={SILHOUETTES[cls]}
        fill={color}
        fillRule="nonzero"
        style={{ filter: `drop-shadow(0 0 4px ${color})` }}
      />
      {rotor && cls === 'helicopter' && (
        <g className="ft-sweep" style={{ transformOrigin: '32px 22px' }}>
          <path d={SILHOUETTES.rotor} fill={color} opacity={0.55} transform="translate(0 -10)" />
        </g>
      )}
    </svg>
  );
}

export function Stat({
  label,
  value,
  sub,
  icon,
  tone,
  className,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  icon?: ReactNode;
  tone?: 'accent' | 'ok' | 'warn' | 'danger';
  className?: string;
}) {
  return (
    <div className={clsx('min-w-0 rounded-xl bg-fg/[0.04] px-3 py-2 ring-1 ring-line ring-inset', className)}>
      <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.08em] text-faint uppercase">
        {icon}
        {label}
      </div>
      <div
        className={clsx(
          'tabular mt-0.5 truncate text-[15px] leading-tight font-semibold',
          tone === 'accent' && 'text-accent',
          tone === 'ok' && 'text-ok',
          tone === 'warn' && 'text-warn',
          tone === 'danger' && 'text-danger',
        )}
      >
        {value}
      </div>
      {sub !== undefined && <div className="tabular mt-0.5 truncate text-[11px] text-muted">{sub}</div>}
    </div>
  );
}

export function Pill({
  children,
  tone,
  className,
}: {
  children: ReactNode;
  tone?: 'accent' | 'ok' | 'warn' | 'danger' | 'muted';
  className?: string;
}) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-bold tracking-wide whitespace-nowrap uppercase',
        (!tone || tone === 'muted') && 'bg-fg/[0.07] text-muted',
        tone === 'accent' && 'bg-accent/15 text-accent',
        tone === 'ok' && 'bg-ok/15 text-ok',
        tone === 'warn' && 'bg-warn/15 text-warn',
        tone === 'danger' && 'bg-danger/15 text-danger',
        className,
      )}
    >
      {children}
    </span>
  );
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-2 flex items-center justify-between gap-2">
      <h3 className="text-[11px] font-bold tracking-[0.12em] text-faint uppercase">{children}</h3>
      {right}
    </div>
  );
}

export function Shimmer({ className }: { className?: string }) {
  return <div className={clsx('ft-shimmer rounded-lg', className)} />;
}

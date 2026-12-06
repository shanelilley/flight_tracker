import clsx from 'clsx';
import { CircleCheck, Eye, Info, TriangleExclamationPoint, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { flyToAircraft } from '../map/controller';
import { useToasts, type ToastTone } from '../state/toasts';
import { getUi } from '../state/ui';

const ICONS: Record<ToastTone, typeof Info> = {
  info: Info,
  success: CircleCheck,
  warn: TriangleExclamationPoint,
  danger: TriangleExclamationPoint,
  overhead: Eye,
};

const TONES: Record<ToastTone, string> = {
  info: 'text-accent bg-accent/15',
  success: 'text-ok bg-ok/15',
  warn: 'text-warn bg-warn/15',
  danger: 'text-danger bg-danger/15',
  overhead: 'text-accent-fg bg-linear-to-br from-accent to-accent-2 shadow-[0_0_18px_-2px_var(--ft-accent)]',
};

export function Toasts() {
  const toasts = useToasts((s) => s.toasts);
  const dismiss = useToasts((s) => s.dismiss);
  return (
    <div className="pointer-events-none absolute top-[84px] left-1/2 z-50 flex w-[380px] max-w-[calc(100vw-24px)] -translate-x-1/2 flex-col gap-2">
      <AnimatePresence initial={false}>
        {toasts.map((t) => {
          const Icon = ICONS[t.tone];
          return (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: -18, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.18 } }}
              transition={{ type: 'spring', stiffness: 420, damping: 30 }}
              role="status"
              className={clsx(
                'glass pointer-events-auto relative flex items-start gap-3 overflow-hidden rounded-2xl p-3 pr-9',
                t.hex && 'cursor-pointer',
              )}
              onClick={() => {
                if (!t.hex) return;
                getUi().select(t.hex);
                flyToAircraft(t.hex);
                dismiss(t.id);
              }}
            >
              <span className={clsx('grid size-9 shrink-0 place-items-center rounded-xl', TONES[t.tone])}>
                <Icon className="size-[18px]" />
              </span>
              <div className="min-w-0 pt-0.5">
                <div className="text-[13.5px] leading-tight font-bold">{t.title}</div>
                {t.body && <div className="mt-0.5 text-[12px] text-muted">{t.body}</div>}
              </div>
              <button
                type="button"
                aria-label="Dismiss"
                className="absolute top-2 right-2 rounded-lg p-1 text-faint hover:bg-hover hover:text-fg"
                onClick={(e) => {
                  e.stopPropagation();
                  dismiss(t.id);
                }}
              >
                <X className="size-3.5" />
              </button>
              {t.ttlMs > 0 && (
                <motion.span
                  className="absolute bottom-0 left-0 h-0.5 bg-accent/60"
                  initial={{ width: '100%' }}
                  animate={{ width: '0%' }}
                  transition={{ duration: t.ttlMs / 1000, ease: 'linear' }}
                />
              )}
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

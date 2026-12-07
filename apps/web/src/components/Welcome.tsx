import { useQueryClient } from '@tanstack/react-query';
import { Binoculars, Box, Radar, Route } from 'lucide-react';
import { motion, useIsPresent } from 'motion/react';
import { applyPlace } from '../lib/places';
import { LocationBar } from './LocationBar';
import { BrandMark } from './TopBar';

const SUGGESTIONS = ['Sydney Airport', 'London Heathrow', 'Times Square', 'Eiffel Tower'];

const FEATURES = [
  { icon: Radar, text: 'Live ADS-B & MLAT positions' },
  { icon: Route, text: 'Trails, routes & projected paths' },
  { icon: Binoculars, text: '“What’s overhead?” sky finder' },
  { icon: Box, text: '2D radar & 3D sky views' },
];

const rise = {
  hidden: { opacity: 0, y: 24, filter: 'blur(8px)' },
  show: { opacity: 1, y: 0, filter: 'blur(0px)' },
};

export function Welcome() {
  const qc = useQueryClient();
  // While fading out, the hero must not take clicks, focus or screen-reader attention from the live view.
  const present = useIsPresent();
  return (
    <motion.div
      className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center px-5"
      inert={!present}
      aria-hidden={!present || undefined}
      initial="hidden"
      animate="show"
      exit={{ opacity: 0, scale: 1.04, filter: 'blur(10px)', transition: { duration: 0.6 } }}
      transition={{ staggerChildren: 0.09, delayChildren: 0.15 }}
    >
      <div className="absolute inset-0 bg-[radial-gradient(60%_55%_at_50%_50%,transparent_0%,color-mix(in_oklab,var(--ft-bg)_55%,transparent)_100%)]" />
      <motion.div
        variants={rise}
        transition={{ duration: 0.8, ease: [0.2, 0.8, 0.2, 1] }}
        className="relative mb-5"
      >
        <div className="absolute inset-0 -z-10 scale-[2.2] rounded-full bg-accent/25 blur-3xl" />
        <BrandMark size={76} />
      </motion.div>
      <motion.h1
        variants={rise}
        transition={{ duration: 0.8, ease: [0.2, 0.8, 0.2, 1] }}
        className="relative text-center text-5xl font-black tracking-tight sm:text-7xl"
      >
        <span className="ft-gradient-text text-glow">Flight Tracker</span>
      </motion.h1>
      <motion.p
        variants={rise}
        transition={{ duration: 0.8 }}
        className="relative mt-4 max-w-xl text-center text-base font-medium text-muted [text-shadow:0_0_10px_var(--ft-bg),0_0_2px_var(--ft-bg)] sm:text-lg"
      >
        Look up. Know exactly what’s flying over you — live aircraft, routes and flight paths around any
        address or GPS point.
      </motion.p>
      <motion.div
        variants={rise}
        transition={{ duration: 0.8 }}
        className="pointer-events-auto relative z-10 mt-9 flex w-full justify-center"
      >
        <LocationBar hero />
      </motion.div>
      <motion.div
        variants={rise}
        transition={{ duration: 0.8 }}
        className="pointer-events-auto relative mt-5 flex flex-wrap justify-center gap-2"
      >
        <span className="py-1.5 text-xs font-semibold text-faint">Try</span>
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => void applyPlace(s).then(() => qc.invalidateQueries({ queryKey: ['locations'] }))}
            className="glass rounded-full px-3.5 py-1.5 text-xs font-semibold text-muted transition-all hover:-translate-y-0.5 hover:text-accent hover:glow"
          >
            {s}
          </button>
        ))}
      </motion.div>
      <motion.ul
        variants={rise}
        transition={{ duration: 0.8 }}
        className="relative mt-12 hidden flex-wrap justify-center gap-x-7 gap-y-3 md:flex"
      >
        {FEATURES.map(({ icon: Icon, text }) => (
          <li key={text} className="flex items-center gap-2 text-[13px] font-medium text-muted">
            <Icon className="size-4 text-accent" />
            {text}
          </li>
        ))}
      </motion.ul>
    </motion.div>
  );
}

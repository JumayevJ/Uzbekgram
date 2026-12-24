'use client';

import { createContext, useContext, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Snowflake } from 'lucide-react';

const STORAGE_KEY = 'uzbekgram-winter-snow';
const WinterContext = createContext<{ enabled: boolean; toggle: () => void } | null>(null);

function SnowBank() {
  const maskId = useId().replace(/:/g, '');
  const bank = useRef<SVGSVGElement>(null);
  const slots = useRef<(SVGRectElement | null)[]>([]);
  useEffect(() => {
    const erased = new Float32Array(80);
    const touched = new Float64Array(80);
    let frame = 0;
    let refill: ReturnType<typeof setTimeout> | undefined;
    let point: { x: number; y: number } | null = null;
    let previousX: number | null = null;
    const recover = () => {
      refill = undefined;
      let remaining = false;
      const now = performance.now();
      erased.forEach((amount, index) => {
        if (!amount) return;
        if (now - touched[index] > 1500) erased[index] = Math.max(0, amount - .035);
        slots.current[index]?.setAttribute('opacity', String(erased[index]));
        if (erased[index] > 0) remaining = true;
      });
      if (remaining) refill = setTimeout(recover, 250);
    };
    const brush = () => {
      frame = 0;
      if (!point || !bank.current) return;
      const bounds = bank.current.getBoundingClientRect();
      if (point.y < bounds.bottom - Math.max(bounds.height, 32) || point.y > bounds.bottom || bounds.width === 0) {
        document.documentElement.classList.remove('snow-brushing');
        previousX = null; return;
      }
      document.documentElement.classList.add('snow-brushing');
      const x = point.x - bounds.left;
      const start = previousX ?? x;
      const now = performance.now();
      for (let i = 0; i < 80; i++) {
        const center = (i + .5) * bounds.width / 80;
        const distance = Math.max(Math.min(start, x) - center, center - Math.max(start, x), 0);
        const strength = Math.max(0, Math.min(1, (48 - distance) / 18));
        if (!strength) continue;
        erased[i] = Math.max(erased[i], strength); touched[i] = now;
        slots.current[i]?.setAttribute('opacity', String(erased[i]));
      }
      previousX = x;
      if (!refill) refill = setTimeout(recover, 250);
    };
    const move = (event: PointerEvent) => {
      if (!event.isPrimary) return;
      point = { x: event.clientX, y: event.clientY };
      if (!frame) frame = requestAnimationFrame(brush);
    };
    const leave = () => { point = null; previousX = null; document.documentElement.classList.remove('snow-brushing'); };
    window.addEventListener('pointermove', move, { passive: true });
    document.addEventListener('pointerleave', leave);
    window.addEventListener('blur', leave);
    return () => {
      window.removeEventListener('pointermove', move);
      document.removeEventListener('pointerleave', leave);
      window.removeEventListener('blur', leave);
      cancelAnimationFrame(frame); clearTimeout(refill);
      leave();
    };
  }, []);
  return <svg ref={bank} className="snow-bank" viewBox="0 0 1200 48" preserveAspectRatio="none">
    <defs><mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="1200" height="48">
      <rect width="1200" height="48" fill="white" />
      {Array.from({ length: 80 }, (_, i) => <rect key={i} ref={element => { slots.current[i] = element; }} x={i * 15} y="0" width="15" height="48" fill="black" opacity="0" />)}
    </mask></defs>
    <g mask={`url(#${maskId})`}>
      <path d="M0 19 Q35 10 75 20 T155 19 Q200 9 250 19 T345 21 Q400 13 445 22 T540 20 Q600 8 650 19 T750 21 Q810 10 865 19 T970 22 Q1030 12 1080 20 T1200 16 V48 H0Z" fill="#d6eaf5" />
      <path d="M0 25 Q45 15 90 25 T180 24 Q225 16 275 25 T365 25 Q420 17 465 26 T560 25 Q610 15 665 24 T770 26 Q820 17 875 25 T980 27 Q1030 17 1090 24 T1200 22 V48 H0Z" fill="#f8fdff" />
    </g>
  </svg>;
}

export function WinterProvider({ children }: { children: ReactNode }) {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    const sync = () => {
      try { setEnabled(localStorage.getItem(STORAGE_KEY) === 'on'); } catch { /* storage can be disabled */ }
    };
    sync();
    const onStorage = (event: StorageEvent) => { if (event.key === STORAGE_KEY || event.key === null) sync(); };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  const toggle = () => {
    const next = !enabled;
    setEnabled(next);
    try { localStorage.setItem(STORAGE_KEY, next ? 'on' : 'off'); } catch { /* visual toggle still works */ }
  };

  return <WinterContext.Provider value={{ enabled, toggle }}>
    {children}
    {enabled && <div className="snow-layer" aria-hidden="true">
      {Array.from({ length: 36 }, (_, index) => <i key={index} style={{
        left: `${(index * 37) % 100}%`,
        '--fall-delay': `${-((index * 19) % 13)}s`,
        '--fall-duration': `${9 + ((index * 11) % 10)}s`,
        '--flake-scale': 0.55 + ((index % 4) * 0.16),
        opacity: 0.42 + ((index % 5) * 0.1),
      } as CSSProperties} />)}
      <SnowBank />
    </div>}
  </WinterContext.Provider>;
}

export default function WinterControl({ className = '' }: { className?: string }) {
  const winter = useContext(WinterContext);
  if (!winter) return null;
  return <button type="button" className={`winter-toggle ${className}`} onClick={winter.toggle}
    aria-label={winter.enabled ? 'Qor yog‘ishini o‘chirish' : 'Qor yog‘ishini yoqish'}
    aria-pressed={winter.enabled} title={winter.enabled ? 'Qorni o‘chirish' : 'Qorni yoqish'}>
    <Snowflake size={19} aria-hidden="true" />
  </button>;
}

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import usePlayOnce, { PlayCueContext, prefersReducedMotion } from '@site/src/components/home/usePlayOnce';
import styles from './styles.module.scss';

// Figure frames one animated drawing. It decides when the drawing plays: once,
// when it first scrolls into view, again on Replay, and never under reduced
// motion, where the drawing rests on its last frame. It cues the drawing
// through the homepage's PlayCueContext, so the drawing steps its phases with
// usePlayOnce. It also tells the drawing whether its column is narrow, so the
// drawing can switch to a stacked layout instead of shrinking its text.
export function Figure({ label, children, narrowAt = 560, className, frameless = false }) {
  const ref = useRef(null);
  const [cue, setCue] = useState({ waiting: true });
  const [reduced, setReduced] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [narrow, setNarrow] = useState(false);

  useEffect(() => {
    if (prefersReducedMotion()) {
      setReduced(true);
      setCue({ takes: 0 });
      return;
    }
    const el = ref.current;
    const start = () => setCue({ takes: 1 });
    if (!el || typeof IntersectionObserver === 'undefined') {
      start();
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          start();
          observer.disconnect();
        }
      },
      { threshold: 0.3 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Follow a reduced-motion change made while the page is open: turning it on
  // rests the drawing on its last frame and hides Replay.
  useEffect(() => {
    const mq = typeof window !== 'undefined' ? window.matchMedia?.('(prefers-reduced-motion: reduce)') : null;
    if (!mq?.addEventListener) {
      return;
    }
    const onChange = (e) => {
      setReduced(e.matches);
      if (e.matches) {
        setCue({ takes: 0 });
      }
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) {
      return;
    }
    const update = () => setNarrow(el.clientWidth > 0 && el.clientWidth < narrowAt);
    update();
    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [narrowAt]);

  // Replay snaps the drawing back to its first frame without animating the
  // way back, then plays it again.
  const replay = useCallback(() => {
    setResetting(true);
    setCue((c) => ({ takes: (c.takes || 0) + 1 }));
    setTimeout(() => setResetting(false), 80);
  }, []);

  const value = useMemo(() => cue, [cue]);
  return (
    <figure className={clsx(styles.figure, { [styles.frameless]: frameless, [styles.resetting]: resetting }, className)}>
      <div ref={ref} className={styles.stage} role="img" aria-label={label}>
        <PlayCueContext.Provider value={value}>{children(narrow)}</PlayCueContext.Provider>
      </div>
      {!reduced && (
        <button type="button" className={styles.replay} onClick={replay} aria-label="Replay the animation">
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M 13 8 A 5 5 0 1 1 11.5 4.4" />
            <path d="M 12 1.8 V 4.8 H 9" />
          </svg>
          Replay
        </button>
      )}
    </figure>
  );
}

// usePhase steps the drawing inside a Figure, and returns a test for whether
// a phase has been reached.
export function usePhase(last, stepMs) {
  const [, phase] = usePlayOnce(last, stepMs);
  return [phase, (k) => phase >= k];
}

export const Svg = ({ viewBox, children, className }) => (
  <svg className={clsx('dg', className)} viewBox={viewBox} aria-hidden="true" focusable="false">
    {children}
  </svg>
);

export const Label = ({ x, y, children, kind = '', anchor }) => (
  <text className={clsx('dg-text', kind)} x={x} y={y} textAnchor={anchor}>
    {children}
  </text>
);

// Flow is a connection: a faint track, and a line that draws along it when
// on. kind 'return' draws it green, 'drift' amber.
export const Flow = ({ d, on, kind, track = true }) => (
  <>
    {track && <path className="dg-edge" d={d} />}
    <path className={clsx('dg-flow', kind && `dg-${kind}`, { on })} d={d} pathLength={1} />
  </>
);

// Head is an arrowhead at (x, y) pointing in direction dir.
export const Head = ({ x, y, dir = 'right', on, kind }) => {
  const r = { right: 0, down: 90, left: 180, up: 270 }[dir];
  return (
    <path
      className={clsx('dg-head', kind && `dg-${kind}`, { on })}
      d="M -6 -3.5 L 0 0 L -6 3.5 Z"
      transform={`translate(${x} ${y}) rotate(${r})`}
    />
  );
};

// Pill is a status: '' neutral, 'wait' amber and pulsing, 'ok' green, 'warn'
// amber and still, 'accent' blue.
export const Pill = ({ x, y, state = '', label, width = 72 }) => (
  <g className={clsx('dg-pill', state)}>
    <rect x={x} y={y} width={width} height="16" rx="8" />
    <circle className="dg-pill-dot" cx={x + 10} cy={y + 8} r="3" />
    <text x={x + 17} y={y + 11.5}>
      {label}
    </text>
  </g>
);

export const Card = ({ x, y, w, h, className, children, style, r = 10 }) => (
  <g className={clsx('dg-card', className)} style={style}>
    <rect x={x} y={y} width={w} height={h} rx={r} />
    {children}
  </g>
);

// PLANES are the Acme Retail teams' planes, in the order they stack.
export const PLANES = [
  { name: 'networking', team: 'networking team', cls: 'net' },
  { name: 'security', team: 'security team', cls: 'sec' },
  { name: 'observability', team: 'observability team', cls: 'obs' },
];

// FLEET is the Acme Retail fleet. partner-apac is run by a partner and does
// not follow the production-standard blueprint.
export const FLEET = [
  { name: 'prod-us-east-1', platform: 'eks', blueprint: true },
  { name: 'prod-eu-west-1', platform: 'eks', blueprint: true },
  { name: 'staging-us-east-1', platform: 'eks', blueprint: true },
  { name: 'canary-us-west-2', platform: 'eks', blueprint: true },
  { name: 'partner-apac', platform: 'gke', blueprint: false },
];

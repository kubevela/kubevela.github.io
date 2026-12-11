import React, { useEffect, useState } from 'react';
import { prefersReducedMotion } from '@site/src/components/home/usePlayOnce';
import styles from './styles.module.scss';

// Head is the arrowhead marker an Arrow points with; each drawing defines it
// once under its own id.
export function Head({ id }) {
  return (
    <defs>
      <marker id={id} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path className={styles.head} d="M 0 0.5 L 7.5 4 L 0 7.5 Z" />
      </marker>
    </defs>
  );
}

// Arrow draws itself in along d when it first shows.
export function Arrow({ d, head, soft }) {
  return <path className={`${soft ? styles.flowSoft : styles.flow} ${styles.drawn}`} d={d} markerEnd={`url(#${head})`} />;
}

// Box is a card with a title and up to two lines under it, centred.
export function Box({ x, y, w, h, title, lines = [], kind = 'card' }) {
  const top = y + h / 2 - (lines.length * 16) / 2 + 4;
  return (
    <g>
      <rect className={styles[kind]} x={x} y={y} width={w} height={h} rx={10} />
      <text className={styles.title} x={x + w / 2} y={top} textAnchor="middle">
        {title}
      </text>
      {lines.map((l, i) => (
        <text key={l} className={styles.note} x={x + w / 2} y={top + 17 + i * 15} textAnchor="middle">
          {l}
        </text>
      ))}
    </g>
  );
}

// useStepper walks through count steps with back, next and play; play steps
// on its own every stepMs, or lands on the last step under reduced motion.
export function useStepper(count, stepMs = 2000) {
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) {
      return undefined;
    }
    if (at >= count - 1) {
      setPlaying(false);
      return undefined;
    }
    const timer = setTimeout(() => setAt(at + 1), stepMs);
    return () => clearTimeout(timer);
  }, [playing, at, count, stepMs]);
  return {
    at,
    reset: () => {
      setAt(0);
      setPlaying(false);
    },
    controls: (
      <>
        <button type="button" className={styles.button} onClick={() => setAt(at - 1)} disabled={at === 0}>
          Back
        </button>
        <button type="button" className={styles.button} onClick={() => setAt(at + 1)} disabled={at >= count - 1}>
          Next
        </button>
        <button
          type="button"
          className={styles.button}
          onClick={() => {
            if (prefersReducedMotion()) {
              setAt(count - 1);
              return;
            }
            setAt(0);
            setPlaying(true);
          }}>
          Play
        </button>
        <span className={styles.hint}>
          Step {at + 1} of {count}
        </span>
      </>
    ),
  };
}

// Segmented is a row of buttons choosing one of options, [key, label] pairs.
export function Segmented({ label, options, value, onChange }) {
  return (
    <span className={styles.segmented} role="group" aria-label={label}>
      {options.map(([key, text]) => (
        <button key={key} type="button" className={styles.segment} aria-pressed={value === key} onClick={() => onChange(key)}>
          {text}
        </button>
      ))}
    </span>
  );
}

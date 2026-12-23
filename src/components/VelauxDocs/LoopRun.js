import React, { useState } from 'react';
import { Arrow, Head, Segmented, useStepper } from './parts';
import styles from './styles.module.scss';

const ITEMS = ['us-east', 'eu-west', 'ap-south'];
const LOOP = { x: 20, y: 40, w: 220, h: 180 };
const LANE = { x: 290, w: 450, h: 44, y0: 40, gap: 58 };
const BAR = { x: 290, y: 246, w: 146, h: 14, gap: 6 };

// A pass's look and status line by state: not started, running, succeeded, failed.
const LOOK = {
  p: { box: styles.card, text: styles.note, label: 'Not started' },
  r: { box: styles.owner, text: styles.flowLabel, label: 'Running' },
  d: { box: styles.store, text: styles.keepText, label: 'Succeeded' },
  f: { box: styles.gone, text: styles.goneText, label: 'Failed' },
};

const START = 'The run reaches the loop scale. It reads its three items once, and the run view gives each item a lane, labelled by its key.';

// Each mode's steps: the state of each item's pass, and what is happening.
const MODES = {
  StepByStep: {
    label: 'One at a time',
    steps: [
      { states: 'ppp', text: START },
      { states: 'rpp', text: 'One at a time: scale-us-east runs first, and the others wait for it.' },
      { states: 'drp', text: 'us-east succeeded, so scale-eu-west starts. Had it failed, the items after it would be skipped.' },
      { states: 'ddr', text: 'eu-west succeeded, so scale-ap-south starts.' },
      { states: 'ddd', text: 'Every pass succeeded, and so has the loop. Closed, its card is a bar of segments, one per item: 3 of 3 done.' },
    ],
  },
  DAG: {
    label: 'All at once',
    steps: [
      { states: 'ppp', text: START },
      { states: 'rrr', text: 'All at once: every item starts together.' },
      { states: 'rfd', text: 'Each item finishes in its own time. eu-west failed, which affects only eu-west.' },
      { states: 'dfd', text: 'The other items run to the end. Closed, the loop\'s bar shows which item failed: 2 of 3 done.' },
    ],
  },
};

function Drawing({ mode, states }) {
  const done = states.split('').filter((s) => s === 'd').length;
  return (
    <svg
      className={styles.dg}
      viewBox="0 0 760 300"
      role="img"
      aria-label="A loop step called scale, repeating over three items, us-east, eu-west and ap-south, named by their name. In the run view each item gets a lane holding its pass, scale-us-east, scale-eu-west and scale-ap-south, each not started, running, succeeded or failed. One at a time runs the passes in turn; all at once starts them together, and a failed item affects only itself. Closed, the loop shows a bar with one segment per item and how many are done.">
      <Head id="vlr-head" />
      <rect className={styles.owner} x={LOOP.x} y={LOOP.y} width={LOOP.w} height={LOOP.h} rx={10} />
      <text className={styles.label} x={LOOP.x + 14} y={LOOP.y + 22}>
        LOOP
      </text>
      <text className={styles.title} x={LOOP.x + 14} y={LOOP.y + 44}>
        scale
      </text>
      <text className={styles.note} x={LOOP.x + 14} y={LOOP.y + 68}>
        for each of
      </text>
      {ITEMS.map((item, i) => (
        <g key={item}>
          <rect className={styles.chip} x={LOOP.x + 14 + i * 66} y={LOOP.y + 78} width={62} height={22} rx={5} />
          <text className={styles.chipText} x={LOOP.x + 45 + i * 66} y={LOOP.y + 93} textAnchor="middle">
            {item}
          </text>
        </g>
      ))}
      <text className={styles.note} x={LOOP.x + 14} y={LOOP.y + 126}>
        named by
      </text>
      <rect className={styles.chip} x={LOOP.x + 76} y={LOOP.y + 112} width={46} height={22} rx={5} />
      <text className={styles.chipText} x={LOOP.x + 99} y={LOOP.y + 127} textAnchor="middle">
        name
      </text>
      <text className={styles.flowLabel} x={LOOP.x + 14} y={LOOP.y + 160}>
        {MODES[mode].label}
      </text>

      <Arrow head="vlr-head" d={`M ${LOOP.x + LOOP.w + 2} ${LANE.y0 + LANE.gap + LANE.h / 2} H ${LANE.x - 6}`} />

      <text className={styles.label} x={LANE.x} y={LANE.y0 - 12}>
        OPEN: A LANE PER ITEM
      </text>
      {ITEMS.map((item, i) => {
        const look = LOOK[states[i]];
        const y = LANE.y0 + i * LANE.gap;
        return (
          <g key={`${item}-${states[i]}`}>
            <rect className={styles.group} x={LANE.x} y={y} width={LANE.w} height={LANE.h} rx={8} />
            <text className={styles.chipText} x={LANE.x + 12} y={y + 27}>
              {item}
            </text>
            <rect className={look.box} x={LANE.x + 96} y={y + 7} width={190} height={30} rx={6} />
            <text className={styles.chipText} x={LANE.x + 191} y={y + 27} textAnchor="middle">
              {`scale-${item}`}
            </text>
            {states[i] === 'r' && <circle className={styles.pulse} cx={LANE.x + 304} cy={y + 22} r={4} />}
            <text className={`${look.text} ${styles.shown}`} x={LANE.x + 316} y={y + 26}>
              {look.label}
            </text>
          </g>
        );
      })}

      <text className={styles.label} x={BAR.x} y={BAR.y - 10}>
        CLOSED: A SEGMENT PER ITEM
      </text>
      {ITEMS.map((item, i) => (
        <rect
          key={`${item}-bar-${states[i]}`}
          className={LOOK[states[i]].box}
          x={BAR.x + i * (BAR.w + BAR.gap)}
          y={BAR.y}
          width={BAR.w}
          height={BAR.h}
          rx={4}
        />
      ))}
      <text className={styles.note} x={BAR.x} y={BAR.y + 34}>
        {done} of {ITEMS.length} done
      </text>
    </svg>
  );
}

// LoopRun steps through a loop's passes in the run view, one item at a time or
// all at once.
export default function LoopRun() {
  const [mode, setMode] = useState('StepByStep');
  const { steps } = MODES[mode];
  const { at, controls, reset } = useStepper(steps.length, 1800);
  const step = steps[Math.min(at, steps.length - 1)];
  return (
    <figure className={styles.figure}>
      <div className={styles.bar}>
        <Segmented
          label="Run items"
          options={Object.entries(MODES).map(([k, m]) => [k, m.label])}
          value={mode}
          onChange={(k) => {
            setMode(k);
            reset();
          }}
        />
        {controls}
      </div>
      <div className={styles.scroll}>
        <Drawing mode={mode} states={step.states} />
      </div>
      <figcaption className={styles.caption} aria-live="polite">
        {step.text}
      </figcaption>
    </figure>
  );
}

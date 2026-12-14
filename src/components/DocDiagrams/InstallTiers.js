import React, { useEffect, useState } from 'react';
import { Arrow, Head, Segmented, useStepper } from './parts';
import kit from './styles.module.scss';
import own from './crates.module.scss';

const styles = { ...kit, ...own };

// The tiers of crate aws-s3 with lines v1 and v2: the crate-wide auxiliary tier,
// then each line's auxiliary tier and its definitions, the lines side by side.
const TIERS = {
  'aux': { x: 300, y: 40, name: 'aws-s3-aux', lines: ['auxiliary/', 'waits for kstatus Ready'] },
  'v1-aux': { x: 150, y: 140, name: 'aws-s3-v1-aux', lines: ['v1/auxiliary/', 'waits for kstatus Ready'] },
  'v2-aux': { x: 450, y: 140, name: 'aws-s3-v2-aux', lines: ['v2/auxiliary/', 'waits for kstatus Ready'] },
  'v1-defs': { x: 150, y: 240, name: 'aws-s3-v1-defs', lines: ['v1/definitions/', 'healthy once applied'] },
  'v2-defs': { x: 450, y: 240, name: 'aws-s3-v2-defs', lines: ['v2/definitions/', 'healthy once applied'] },
};
const ORDER = ['aux', 'v1-aux', 'v2-aux', 'v1-defs', 'v2-defs'];
const EDGES = [
  ['aux', 'v1-aux'],
  ['aux', 'v2-aux'],
  ['v1-aux', 'v1-defs'],
  ['v2-aux', 'v2-defs'],
];
const W = 200;
const H = 56;

// Each step sets every tier's state: '' not started, 'pending', 'healthy' or 'stuck'.
const RUNS = {
  healthy: [
    {
      tiers: { aux: 'pending' },
      caption: 'The crate-wide auxiliary tier goes first. Its objects are applied in file order, and the tier waits until kstatus reads every one of them ready.',
    },
    {
      tiers: { aux: 'healthy', 'v1-aux': 'pending', 'v2-aux': 'pending' },
      caption: 'Each line\'s auxiliary tier starts once the crate-wide tier is healthy. The lines are siblings: v2 never waits on v1.',
    },
    {
      tiers: { aux: 'healthy', 'v1-aux': 'healthy', 'v2-aux': 'healthy', 'v1-defs': 'pending', 'v2-defs': 'pending' },
      caption: 'A line\'s definitions install once what backs them is ready, so an Application can never pick up a type whose controller or CRD is not there yet.',
    },
    {
      tiers: { aux: 'healthy', 'v1-aux': 'healthy', 'v2-aux': 'healthy', 'v1-defs': 'healthy', 'v2-defs': 'healthy' },
      caption: 'A definitions tier is healthy once applied. With every tier healthy, vela crate deploy prints the version it installed.',
      done: 'Crate "aws-s3" (version 1.0.0) is installed in namespace "team-a"',
    },
  ],
  stuck: [
    {
      tiers: { aux: 'pending' },
      caption: 'The crate-wide auxiliary tier goes first, and waits until kstatus reads its objects ready.',
    },
    {
      tiers: { aux: 'healthy', 'v1-aux': 'pending', 'v2-aux': 'pending' },
      caption: 'Both lines\' auxiliary tiers start. v1 carries a Deployment that never becomes available, say from an image it cannot pull.',
    },
    {
      tiers: { aux: 'healthy', 'v1-aux': 'stuck', 'v2-aux': 'healthy', 'v2-defs': 'healthy' },
      caption: 'v2 carries on and its definitions install. v1\'s definitions are held back: nothing can use aws-s3/v1/bucket until its Deployment works.',
    },
    {
      tiers: { aux: 'healthy', 'v1-aux': 'stuck', 'v2-aux': 'healthy', 'v2-defs': 'healthy' },
      caption: 'At --timeout (90s here), vela crate deploy gives up and names the first tier, in install order, that is not ready, with the message of its first unready object.',
      done: 'Error: timed out after 1m30s waiting for crate "aws-s3": tier "aws-s3-v1-aux" is not ready: output (Deployment/aws-s3-v1-controller): Available: 0/1',
      failed: true,
    },
  ],
};

const STATUS = { '': 'Pending', pending: 'Pending', healthy: 'Healthy', stuck: 'Unhealthy' };
const KIND = { '': 'waiting', pending: 'card', healthy: 'store', stuck: 'stuckCard' };

function Tier({ id, state }) {
  const t = TIERS[id];
  const x = t.x - W / 2;
  return (
    <g className={state ? styles.shown : styles.faded}>
      <rect className={styles[KIND[state]] || styles.card} x={x} y={t.y} width={W} height={H} rx={10} />
      <text className={styles.title} x={t.x} y={t.y + 20} textAnchor="middle">
        {t.name}
      </text>
      {t.lines.map((l, i) => (
        <text key={l} className={styles.note} x={t.x} y={t.y + 36 + i * 13} textAnchor="middle">
          {l}
        </text>
      ))}
      {state === 'pending' && <circle className={styles.pulse} cx={x + W - 14} cy={t.y + 14} r={4} />}
    </g>
  );
}

// InstallTiers steps through a crate install: tiers waiting on kstatus, and
// what vela crate deploy prints, for a healthy install or one stuck on a tier.
export default function InstallTiers() {
  const [run, setRun] = useState('healthy');
  const steps = RUNS[run];
  const { at, controls, reset } = useStepper(steps.length, 2200);
  useEffect(() => reset(), [run]); // eslint-disable-line react-hooks/exhaustive-deps
  const step = steps[at];
  const state = (id) => step.tiers[id] || '';
  return (
    <figure className={styles.figure}>
      <div className={styles.bar}>
        <Segmented
          label="Install"
          options={[
            ['healthy', 'Every tier ready'],
            ['stuck', 'A tier never ready'],
          ]}
          value={run}
          onChange={setRun}
        />
        {controls}
      </div>
      <div className={styles.scroll}>
        <svg
          className={styles.dg}
          viewBox="0 0 760 310"
          role="img"
          aria-label="Crate aws-s3 installs in tiers: aws-s3-aux first, then aws-s3-v1-aux and aws-s3-v2-aux side by side, each followed by its line's definitions. Each auxiliary tier waits for kstatus to read its objects ready; a definitions tier is healthy once applied.">
          <Head id="ct-head" />
          {EDGES.map(([a, b]) => (
            <Arrow key={a + b} head="ct-head" soft={!state(b)} d={`M ${TIERS[a].x} ${TIERS[a].y + H + 2} L ${TIERS[b].x} ${TIERS[b].y - 6}`} />
          ))}
          {ORDER.map((id) => (
            <Tier key={id} id={id} state={state(id)} />
          ))}
          <rect className={styles.terminal} x={564} y={34} width={190} height={262} rx={8} />
          <text className={styles.termHead} x={574} y={56}>
            TIER            STATUS
          </text>
          {ORDER.map((id, i) => (
            <text key={id} className={state(id) === 'stuck' ? styles.termBad : styles.termText} x={574} y={78 + i * 20}>
              {TIERS[id].name.padEnd(15)} {STATUS[state(id)]}
            </text>
          ))}
          {step.done && (
            <foreignObject x={572} y={184} width={176} height={130}>
              <div className={step.failed ? styles.termBadBlock : styles.termBlock}>{step.done}</div>
            </foreignObject>
          )}
          <text className={styles.label} x={659} y={24} textAnchor="middle">
            vela crate deploy aws-s3
          </text>
        </svg>
      </div>
      <figcaption className={styles.caption} aria-live="polite">
        {step.caption}
      </figcaption>
    </figure>
  );
}

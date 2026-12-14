import React, { useState } from 'react';
import { Arrow, Box, Head, Segmented, useStepper } from './parts';
import styles from './styles.module.scss';

const CM = { x: 30, y: 84, w: 190, h: 70 };
const SRC = { x: 285, y: 84, w: 190, h: 70 };
const COMP = { x: 540, y: 84, w: 190, h: 70 };
const PIN = { x: 540, y: 28, w: 190, h: 28 };

const MODES = {
  default: { label: 'Default', autoUpdate: 'unset' },
  on: { label: 'On', autoUpdate: 'true' },
  off: { label: 'Off', autoUpdate: 'false' },
};

// Each step is the ConfigMap's value, the deploy's pin, the value the component
// runs with and whether the change reached it, per Auto Update setting.
function steps(mode) {
  const live = mode === 'on';
  return [
    {
      stored: 'info',
      pin: 'v3',
      runs: 'info',
      text: 'You deploy from VelaUX, which pins the deploy as v3. The api component reads source.settings and runs with LOG_LEVEL=info.',
    },
    {
      stored: 'debug',
      pin: 'v3',
      runs: live ? 'debug' : 'info',
      held: !live,
      refreshed: live,
      text: live
        ? 'Someone sets logLevel to debug in the ConfigMap. With On, the controller re-applies api on its next reconcile: same deploy, no new revision.'
        : 'Someone sets logLevel to debug in the ConfigMap. The source has not asked to stay live, so the v3 pin holds it: api keeps running with info.',
    },
    {
      stored: 'debug',
      pin: 'v4',
      runs: 'debug',
      text: 'The next deploy, v4, reads every source again, so api runs with debug whatever Auto Update says.',
    },
  ];
}

function Drawing({ mode, step }) {
  return (
    <svg
      className={styles.dg}
      viewBox="0 0 760 210"
      role="img"
      aria-label="A ConfigMap feeds a source, which feeds a component. VelaUX pins each deploy to a version. When the ConfigMap changes, a source with Auto Update On is re-applied to the component on the next reconcile without a new revision; with Default or Off the pin holds the old value until the next deploy, which reads every source again.">
      <Head id="vsa-head" />
      <Box {...CM} title="ConfigMap app-settings" lines={[`logLevel: ${step.stored}`]} />
      <Box {...SRC} kind="store" title="source settings" lines={['configmap-local', `autoUpdate: ${MODES[mode].autoUpdate}`]} />
      <Box {...COMP} kind="owner" title="component api" lines={[`LOG_LEVEL=${step.runs}`]} />
      <rect className={styles.chip} x={PIN.x} y={PIN.y} width={PIN.w} height={PIN.h} rx={6} />
      <text className={styles.chipText} x={PIN.x + PIN.w / 2} y={PIN.y + 18} textAnchor="middle">
        {`publishVersion: ${step.pin}`}
      </text>
      <g key={`a-${mode}-${step.pin}-${step.stored}`}>
        <Arrow head="vsa-head" d={`M ${CM.x + CM.w + 2} ${CM.y + CM.h / 2} H ${SRC.x - 3}`} />
        {step.held ? (
          <path className={styles.gone} d={`M ${SRC.x + SRC.w + 2} ${SRC.y + SRC.h / 2} H ${COMP.x - 3}`} />
        ) : (
          <Arrow head="vsa-head" d={`M ${SRC.x + SRC.w + 2} ${SRC.y + SRC.h / 2} H ${COMP.x - 3}`} />
        )}
      </g>
      {step.held && (
        <text className={`${styles.goneText} ${styles.shown}`} x={507} y={CM.y + CM.h + 26} textAnchor="middle">
          held by the pin
        </text>
      )}
      {step.refreshed && (
        <text className={`${styles.keepText} ${styles.shown}`} x={507} y={CM.y + CM.h + 26} textAnchor="middle">
          refreshed live
        </text>
      )}
      <text className={styles.note} x={380} y={196} textAnchor="middle">
        Auto Update: {MODES[mode].label}
      </text>
    </svg>
  );
}

// SourceAutoUpdate steps through a source's value changing under a deployed
// application, for each Auto Update setting.
export default function SourceAutoUpdate() {
  const [mode, setMode] = useState('default');
  const all = steps(mode);
  const { at, controls, reset } = useStepper(all.length, 2600);
  const step = all[Math.min(at, all.length - 1)];
  return (
    <figure className={styles.figure}>
      <div className={styles.bar}>
        <Segmented
          label="Auto Update"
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
        <Drawing mode={mode} step={step} />
      </div>
      <figcaption className={styles.caption} aria-live="polite">
        {step.text}
      </figcaption>
    </figure>
  );
}

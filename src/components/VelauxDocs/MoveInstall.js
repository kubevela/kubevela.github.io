import React, { useEffect, useState } from 'react';
import { prefersReducedMotion } from '@site/src/components/home/usePlayOnce';
import styles from './styles.module.scss';

const ADDON = { title: 'Application', name: 'addon-velaux' };
const HELM = { title: 'Helm release', name: 'velaux' };

// Each step names who owns VelaUX's objects then (none between the two), the
// command that got it there, and what the step does.
const MOVES = {
  toHelm: {
    button: 'Addon to Helm',
    steps: [
      { owner: ADDON, text: 'VelaUX runs as the velaux addon. Its records sit in the kubevela namespace.' },
      {
        owner: null,
        command: 'vela addon disable velaux',
        text: 'Disabling the addon deletes the Application and what it made in vela-system. The kubevela namespace and the records in it stay.',
      },
      {
        owner: HELM,
        command: 'helm install velaux kubevela/velaux -n vela-system \\\n  --set createStoreNamespace=false',
        text: 'The Helm release makes the same objects again. The kubevela namespace is already there, so the release leaves it alone, and the new server picks up the same records.',
      },
    ],
  },
  toAddon: {
    button: 'Helm to addon',
    steps: [
      { owner: HELM, text: 'VelaUX runs as the Helm release velaux. Its records sit in the kubevela namespace.' },
      {
        owner: null,
        command: 'helm uninstall velaux -n vela-system',
        text: 'Uninstalling the release deletes what it made in vela-system. The kubevela namespace and the records in it stay.',
      },
      {
        owner: ADDON,
        command: 'vela addon enable velaux',
        text: 'The addon makes the same objects again and takes on the existing kubevela namespace, and the new server picks up the same records.',
      },
    ],
  },
};

const OBJECTS = ['ServiceAccount + RBAC', 'Deployment velaux-server', 'Service velaux-server'];
const OWNER = { x: 20, y: 46, w: 190, h: 86 };
const NS = { x: 300, y: 30, w: 300, h: 150 };
const STORE = { x: 300, y: 204, w: 300, h: 62 };

function Drawing({ step }) {
  const { owner } = step;
  const present = owner !== null;
  return (
    <svg
      className={styles.dg}
      viewBox="0 0 640 282"
      role="img"
      aria-label={`${owner ? `${owner.title} ${owner.name} owns VelaUX's objects in vela-system.` : 'Nothing owns VelaUX in vela-system.'} The kubevela namespace holds VelaUX's records throughout.`}>
      <defs>
        <marker id="vxm-head" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path className={styles.head} d="M 0 0.5 L 7.5 4 L 0 7.5 Z" />
        </marker>
      </defs>
      <text className={styles.label} x={OWNER.x + OWNER.w / 2} y={18} textAnchor="middle">
        OWNED BY
      </text>
      <text className={styles.label} x={NS.x + NS.w / 2} y={18} textAnchor="middle">
        IN THE CLUSTER
      </text>

      <rect className={present ? styles.owner : styles.gone} x={OWNER.x} y={OWNER.y} width={OWNER.w} height={OWNER.h} rx={12} />
      <text className={present ? styles.title : styles.goneText} x={OWNER.x + OWNER.w / 2} y={OWNER.y + (present ? 38 : 48)} textAnchor="middle">
        {present ? owner.title : 'nothing'}
      </text>
      <text className={styles.chipText} x={OWNER.x + OWNER.w / 2} y={OWNER.y + 58} textAnchor="middle">
        {present ? owner.name : ''}
      </text>
      {present && (
        <path key={owner.title} className={`${styles.flow} ${styles.drawn}`} d={`M ${OWNER.x + OWNER.w + 2} ${OWNER.y + OWNER.h / 2} H ${NS.x - 3}`} markerEnd="url(#vxm-head)" />
      )}

      <rect className={styles.group} x={NS.x} y={NS.y} width={NS.w} height={NS.h} rx={12} />
      <text className={styles.title} x={NS.x + 14} y={NS.y + 22}>
        vela-system
      </text>
      {OBJECTS.map((o, i) => (
        <g key={o} className={styles.shown} style={{ opacity: present ? 1 : 0.9 }}>
          <rect className={present ? styles.chip : styles.gone} x={NS.x + 12} y={NS.y + 34 + i * 38} width={NS.w - 24} height={28} rx={6} />
          <text className={present ? styles.chipText : styles.goneText} x={NS.x + 24} y={NS.y + 53 + i * 38}>
            {present ? o : `${o}: deleted`}
          </text>
        </g>
      ))}

      <rect className={styles.store} x={STORE.x} y={STORE.y} width={STORE.w} height={STORE.h} rx={12} />
      <text className={styles.title} x={STORE.x + 14} y={STORE.y + 25}>
        kubevela
      </text>
      <text className={styles.note} x={STORE.x + 14} y={STORE.y + 45}>
        projects, users, applications, history
      </text>
      <text className={styles.keepText} x={STORE.x + STORE.w - 14} y={STORE.y + 25} textAnchor="end">
        kept
      </text>
      {present && <circle className={styles.pulse} cx={STORE.x + STORE.w - 22} cy={STORE.y + 42} r={4} />}
    </svg>
  );
}

// MoveInstall steps through moving VelaUX between the addon and Helm, showing
// that the objects in vela-system are made again while the records stay put.
export default function MoveInstall() {
  const [move, setMove] = useState('toHelm');
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const { steps } = MOVES[move];
  const step = steps[at];

  useEffect(() => {
    if (!playing) {
      return undefined;
    }
    if (at >= steps.length - 1) {
      setPlaying(false);
      return undefined;
    }
    const timer = setTimeout(() => setAt(at + 1), 2200);
    return () => clearTimeout(timer);
  }, [playing, at, steps.length]);

  const choose = (key) => {
    setMove(key);
    setAt(0);
    setPlaying(false);
  };
  const play = () => {
    if (prefersReducedMotion()) {
      setAt(steps.length - 1);
      return;
    }
    setAt(0);
    setPlaying(true);
  };

  return (
    <figure className={styles.figure}>
      <div className={styles.bar}>
        <span className={styles.segmented} role="group" aria-label="Move">
          {Object.entries(MOVES).map(([key, m]) => (
            <button key={key} type="button" className={styles.segment} aria-pressed={move === key} onClick={() => choose(key)}>
              {m.button}
            </button>
          ))}
        </span>
        <button type="button" className={styles.button} onClick={() => setAt(at - 1)} disabled={at === 0}>
          Back
        </button>
        <button type="button" className={styles.button} onClick={() => setAt(at + 1)} disabled={at === steps.length - 1}>
          Next
        </button>
        <button type="button" className={styles.button} onClick={play}>
          Play
        </button>
        <span className={styles.hint}>
          Step {at + 1} of {steps.length}
        </span>
      </div>
      <div className={styles.scroll}>
        <Drawing step={step} />
      </div>
      <figcaption className={styles.caption} aria-live="polite">
        {step.command && (
          <>
            <code style={{ whiteSpace: 'pre-wrap' }}>{step.command}</code>
            <br />
          </>
        )}
        {step.text}
      </figcaption>
    </figure>
  );
}

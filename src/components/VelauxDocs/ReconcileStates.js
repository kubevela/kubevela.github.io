import React, { useEffect, useState } from 'react';
import { Arrow, Head, Segmented } from './parts';
import styles from './styles.module.scss';

const APP = { x: 10, y: 20, w: 340, h: 140 };
const CTRL = { x: 430, y: 20, w: 320, h: 140 };
const WF = { x: 10, y: 204, w: 740, h: 76 };

const INTERVALS = [
  ['default', 'Default'],
  ['1m', '1m'],
];
const RESTARTS = [
  ['none', 'None'],
  ['now', 'Now'],
  ['every', 'Every 1h'],
];

// Row is one label or annotation on the Application, dimmed when it is not set.
function Row({ y, name, value }) {
  return (
    <text className={styles.chipText} x={APP.x + 16} y={y} style={value ? undefined : { opacity: 0.4 }}>
      {value ? `${name}: "${value}"` : `${name} (not set)`}
    </text>
  );
}

// workflowLines is what the workflow does in the state shown.
function workflowLines({ paused, restart, held, event }) {
  if (paused) {
    if (held) {
      return ['The deploy is written to the Application, and held:', 'it rolls out when you resume.'];
    }
    if (restart !== 'none') {
      return ['The restart is scheduled, and held:', 'nothing runs while reconciliation is paused.'];
    }
    return ['Nothing runs while reconciliation is paused.', 'A deploy is written, but waits for Resume.'];
  }
  if (event === 'resumed-held') {
    return ['Resumed: the held deploy rolls out now.', 'The workflow runs from the first step.'];
  }
  if (event === 'deploy') {
    return ['A new revision rolls out: the workflow runs now.'];
  }
  if (restart === 'now') {
    return ['Restarts once, straight away.', 'The controller removes the annotation as it picks it up.'];
  }
  if (event === 'restarted') {
    return ['Restarted once. The annotation is gone; nothing more is scheduled.'];
  }
  if (restart === 'every') {
    return [
      'Runs again 1h after each run completes, until you cancel it.',
      'The next time is kept in status.workflowRestartScheduledAt.',
    ];
  }
  return ['Last run succeeded. It runs again on a deploy or a restart.', 'A resync re-checks resources; it does not rerun the workflow.'];
}

// ReconcileStates lets a reader drive one environment's Application: pause and
// resume it, set its resync interval, restart its workflow and deploy, and see
// what the labels, the controller and the workflow do.
export default function ReconcileStates() {
  const [paused, setPaused] = useState(false);
  const [interval, setResync] = useState('default');
  const [restart, setRestart] = useState('none');
  const [held, setHeld] = useState(false);
  const [event, setEvent] = useState('');

  // A one-off restart is picked up and its annotation removed, unless paused.
  useEffect(() => {
    if (restart !== 'now' || paused) {
      return undefined;
    }
    const timer = setTimeout(() => {
      setRestart('none');
      setEvent('restarted');
    }, 1800);
    return () => clearTimeout(timer);
  }, [restart, paused]);

  const togglePause = () => {
    if (paused && held) {
      setHeld(false);
      setEvent('resumed-held');
    } else {
      setEvent('');
    }
    setPaused(!paused);
  };
  const deploy = () => {
    if (paused) {
      setHeld(true);
    } else {
      setEvent('deploy');
    }
  };

  const ctrlLines = paused
    ? ['Skips this Application: applies no changes,', 'corrects no drift, runs no workflow.', 'Resync and restart wait for Resume.']
    : [
        'Reconciling: applies changes, corrects drift',
        'and runs the workflow when it should.',
        interval === 'default' ? 'Re-checks on the controller default period.' : 'Re-checks this Application every 1m.',
      ];
  const wfLines = workflowLines({ paused, restart, held, event });
  const restartValue = restart === 'now' ? 'true' : restart === 'every' ? '1h' : '';
  const aria =
    'One environment\'s Application, the KubeVela controller and the workflow. ' +
    'The Application carries the pause label and the resync interval and restart-workflow annotations that VelaUX writes; the controller reads them. ' +
    `Now: reconciliation is ${paused ? 'paused' : 'active'}, the resync interval is ${interval === 'default' ? 'the controller default' : '1 minute'}, ` +
    `the workflow restart is ${restart === 'none' ? 'not set' : restart === 'now' ? 'set to restart now' : 'set to every hour'}. ` +
    `Controller: ${ctrlLines.join(' ')} Workflow: ${wfLines.join(' ')}`;

  return (
    <figure className={styles.figure}>
      <div className={styles.bar}>
        <button type="button" className={styles.button} onClick={togglePause} aria-pressed={paused}>
          {paused ? 'Resume' : 'Pause'}
        </button>
        <span className={styles.hint}>Resync</span>
        <Segmented label="Resync interval" options={INTERVALS} value={interval} onChange={(v) => { setResync(v); setEvent(''); }} />
        <span className={styles.hint}>Restart</span>
        <Segmented label="Workflow restart" options={RESTARTS} value={restart} onChange={(v) => { setRestart(v); setEvent(''); }} />
        <button type="button" className={styles.button} onClick={deploy}>
          Deploy
        </button>
      </div>
      <div className={styles.scroll}>
        <svg className={styles.dg} viewBox="0 0 760 290" role="img" aria-label={aria}>
          <Head id="vxr-head" />
          <rect className={styles.card} x={APP.x} y={APP.y} width={APP.w} height={APP.h} rx={10} />
          <text className={styles.title} x={APP.x + 16} y={APP.y + 24}>
            Application in prod
          </text>
          <text className={styles.note} x={APP.x + 16} y={APP.y + 48}>
            labels
          </text>
          <Row y={APP.y + 66} name="controller.core.oam.dev/pause" value={paused ? 'true' : ''} />
          <text className={styles.note} x={APP.x + 16} y={APP.y + 90}>
            annotations
          </text>
          <Row y={APP.y + 108} name="app.oam.dev/reconcile-interval" value={interval === '1m' ? '1m' : ''} />
          <Row y={APP.y + 126} name="app.oam.dev/restart-workflow" value={restartValue} />

          <Arrow head="vxr-head" d={`M ${APP.x + APP.w + 2} ${APP.y + APP.h / 2} H ${CTRL.x - 3}`} />
          <text className={styles.flowLabel} x={(APP.x + APP.w + CTRL.x) / 2} y={APP.y + APP.h / 2 - 8} textAnchor="middle">
            reads
          </text>

          <rect className={paused ? styles.gone : styles.owner} x={CTRL.x} y={CTRL.y} width={CTRL.w} height={CTRL.h} rx={10} />
          <text className={styles.title} x={CTRL.x + 16} y={CTRL.y + 24}>
            KubeVela controller
          </text>
          {!paused && <circle className={styles.pulse} cx={CTRL.x + CTRL.w - 22} cy={CTRL.y + 22} r={5} />}
          {paused && (
            <g className={styles.goneText}>
              <rect x={CTRL.x + CTRL.w - 28} y={CTRL.y + 15} width={4} height={14} rx={1} />
              <rect x={CTRL.x + CTRL.w - 20} y={CTRL.y + 15} width={4} height={14} rx={1} />
            </g>
          )}
          {ctrlLines.map((l, i) => (
            <text key={l} className={i === 0 && paused ? styles.goneText : styles.note} x={CTRL.x + 16} y={CTRL.y + 70 + i * 18}>
              {l}
            </text>
          ))}

          <Arrow head="vxr-head" soft={paused} d={`M ${CTRL.x + CTRL.w / 2} ${CTRL.y + CTRL.h + 2} V ${WF.y - 3}`} />

          <rect className={held || (paused && restart !== 'none') ? styles.group : styles.card} x={WF.x} y={WF.y} width={WF.w} height={WF.h} rx={10} />
          <text className={styles.title} x={WF.x + 16} y={WF.y + 24}>
            Workflow in prod
          </text>
          {wfLines.map((l, i) => (
            <text key={l} className={i === 0 && !paused && event ? styles.keepText : styles.note} x={WF.x + 16} y={WF.y + 46 + i * 17}>
              {l}
            </text>
          ))}
        </svg>
      </div>
      <figcaption className={styles.caption}>
        Each environment has its own Application, so pausing or restarting one leaves the others as they are.
      </figcaption>
    </figure>
  );
}

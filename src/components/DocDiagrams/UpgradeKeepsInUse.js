import React from 'react';
import { Arrow, Head, useStepper } from './parts';
import kit from './styles.module.scss';
import own from './crates.module.scss';

const styles = { ...kit, ...own };

const LINE_X = { v1alpha1: 200, v2alpha1: 560 };
const LINE_Y = 70;
const APP_Y = 230;

// Each step gives each line's state ('' absent, 'on', 'deprecated'), where each
// Application points, and the command or message that goes with it.
const STEPS = [
  {
    scenario: 'crossplane-1',
    lines: { v1alpha1: 'on', v2alpha1: '' },
    apps: { shop: 'v1alpha1' },
    command: 'vela addon enable crossplane version=1.20.3',
    caption: 'With Crossplane 1.20 the crossplane-1 scenario holds, so the addon installs line v1alpha1. The Application shop uses crossplane/v1alpha1/xrd.',
  },
  {
    scenario: 'crossplane-2',
    lines: { v1alpha1: 'deprecated', v2alpha1: 'on' },
    apps: { shop: 'v1alpha1' },
    command: 'vela addon upgrade crossplane version=2.0.2 --acknowledge crossplane-2',
    caption: 'The upgrade selects v2alpha1 instead. v1alpha1 is no longer selected, but shop still uses it, so the line stays installed whole, its definitions labelled deprecated, by addon:crossplane@1.0.0.',
  },
  {
    scenario: 'crossplane-2',
    lines: { v1alpha1: 'deprecated', v2alpha1: 'on' },
    apps: { shop: 'v1alpha1', cafe: 'refused' },
    message:
      'component type crossplane/v1alpha1/xrd is deprecated: addon crossplane@1.0.0, as it is enabled now, no longer installs it; to use it anyway, list it in the app.oam.dev/allow-deprecated annotation',
    caption: 'shop keeps working, with a warning on each change. A new Application, cafe, cannot start using the deprecated line: admission refuses it.',
  },
  {
    scenario: 'crossplane-2',
    lines: { v1alpha1: 'deprecated', v2alpha1: 'on' },
    apps: { shop: 'v2alpha1', cafe: 'v2alpha1' },
    caption: 'The teams move to crossplane/v2alpha1/xrd, one Application at a time. Nothing uses v1alpha1 now.',
  },
  {
    scenario: 'crossplane-2',
    lines: { v1alpha1: '', v2alpha1: 'on' },
    apps: { shop: 'v2alpha1', cafe: 'v2alpha1' },
    command: 'vela addon upgrade crossplane version=2.0.3',
    caption: 'The next upgrade finds nothing using v1alpha1 and removes the line, with its auxiliary objects.',
  },
];

const APPS = [
  { name: 'shop', x: 200 },
  { name: 'cafe', x: 560 },
];

function Line({ name, state }) {
  const x = LINE_X[name];
  const kind = state === 'on' ? styles.store : state === 'deprecated' ? styles.deprecatedCard : styles.waiting;
  return (
    <g className={state ? styles.shown : styles.faded}>
      <rect className={kind} x={x - 140} y={LINE_Y} width={280} height={70} rx={12} />
      <text className={styles.title} x={x} y={LINE_Y + 26} textAnchor="middle">
        crossplane/{name}
      </text>
      <text className={state === 'deprecated' ? styles.deprecatedText : styles.note} x={x} y={LINE_Y + 46} textAnchor="middle">
        {state === 'on' ? 'installed' : state === 'deprecated' ? 'kept: deprecated, still in use' : 'not installed'}
      </text>
      {state === 'deprecated' && (
        <text className={styles.note} x={x} y={LINE_Y + 62} textAnchor="middle">
          deprecated-by: addon:crossplane@1.0.0
        </text>
      )}
    </g>
  );
}

// UpgradeKeepsInUse steps an addon upgrade that stops selecting a crate line
// while an Application still uses it, until the line is collected.
export default function UpgradeKeepsInUse() {
  const { at, controls } = useStepper(STEPS.length, 2600);
  const step = STEPS[at];
  return (
    <figure className={styles.figure}>
      <div className={styles.bar}>{controls}</div>
      <div className={styles.scroll}>
        <svg
          className={styles.dg}
          viewBox="0 0 760 330"
          role="img"
          aria-label="An addon upgrade from Crossplane 1.20 to 2.0. Line v1alpha1 is kept, deprecated, while the Application shop uses it; a new Application is refused it; once shop moves to v2alpha1, the next upgrade removes v1alpha1.">
          <Head id="uk-head" />
          <text className={styles.label} x={20} y={30}>
            Scenario {step.scenario} holds
          </text>
          {Object.entries(step.lines).map(([name, state]) => (
            <Line key={name} name={name} state={state} />
          ))}
          {APPS.map((a) => {
            const target = step.apps[a.name];
            if (!target) {
              return null;
            }
            const refused = target === 'refused';
            return (
              <g key={a.name} className={styles.shown}>
                <rect className={refused ? styles.stuckCard : styles.card} x={a.x - 120} y={APP_Y} width={240} height={50} rx={10} />
                <text className={styles.title} x={a.x} y={APP_Y + 22} textAnchor="middle">
                  Application {a.name}
                </text>
                <text className={refused ? styles.goneText : styles.note} x={a.x} y={APP_Y + 39} textAnchor="middle">
                  {refused ? 'refused: v1alpha1 is deprecated' : `type: crossplane/${target}/xrd`}
                </text>
                {!refused && (
                  <Arrow head="uk-head" d={`M ${a.x} ${APP_Y - 2} C ${a.x} ${APP_Y - 50}, ${LINE_X[target]} ${LINE_Y + 120}, ${LINE_X[target]} ${LINE_Y + 76}`} />
                )}
              </g>
            );
          })}
          {(step.command || step.message) && (
            <foreignObject x={20} y={290} width={720} height={40}>
              <div className={step.message ? styles.termBadBlock : styles.commandLine}>{step.message || `$ ${step.command}`}</div>
            </foreignObject>
          )}
        </svg>
      </div>
      <figcaption className={styles.caption} aria-live="polite">
        {step.caption}
      </figcaption>
    </figure>
  );
}

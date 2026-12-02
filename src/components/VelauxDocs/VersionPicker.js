import React, { useState } from 'react';
import styles from './styles.module.scss';

const VERSIONS = ['1.10', '1.11', '1.12'];

// since is the first KubeVela minor with the feature; before is what VelaUX
// does on an older one.
const FEATURES = [
  { name: 'Everything not listed below', since: '1.10' },
  {
    name: 'Resync interval on an application',
    since: '1.11',
    before: 'The API refuses it, naming the version it needs.',
  },
  {
    name: 'Workflow restart on an application',
    since: '1.11',
    before: 'The API refuses it, naming the version it needs.',
  },
  {
    name: 'Sources (SourceDefinitions)',
    since: '1.12',
    before: 'The page stays, with an empty list: older KubeVela has no SourceDefinition CRD.',
    partial: true,
  },
  {
    name: 'Loops (forEach steps) in application workflows',
    since: '1.12',
    before: 'The studio offers no Loop, and the API refuses a looping step. Pipelines keep them.',
  },
  {
    name: 'Global shared workflows',
    since: '1.12',
    before: 'New Workflow has Global off, and the API refuses a reference that would resolve to one.',
  },
  {
    name: 'Redirected types',
    since: '1.12',
    before: 'Nothing shows: older KubeVela never redirects a type.',
  },
];

const minor = (v) => Number(v.split('.')[1]);

// VersionPicker shows what VelaUX 1.12 offers on the KubeVela version a reader
// picks.
export default function VersionPicker() {
  const [version, setVersion] = useState('1.12');
  return (
    <figure className={styles.figure}>
      <div className={styles.bar}>
        <span className={styles.hint}>VelaUX 1.12 on KubeVela</span>
        <span className={styles.segmented} role="group" aria-label="KubeVela version">
          {VERSIONS.map((v) => (
            <button key={v} type="button" className={styles.segment} aria-pressed={version === v} onClick={() => setVersion(v)}>
              {v}
            </button>
          ))}
        </span>
      </div>
      <ul className={styles.features} aria-live="polite">
        {FEATURES.map((f) => {
          const on = minor(version) >= minor(f.since);
          let badge = <span className={styles.badgeOn}>Yes</span>;
          if (!on) {
            badge = f.partial ? <span className={styles.badgePart}>Empty</span> : <span className={styles.badgeOff}>Hidden</span>;
          }
          return (
            <li key={f.name} className={on ? undefined : styles.featureOff}>
              {badge}
              <span>
                {f.name}
                {!on && (
                  <>
                    <br />
                    <span className={styles.hint}>
                      {f.before} Needs KubeVela {f.since}.
                    </span>
                  </>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </figure>
  );
}

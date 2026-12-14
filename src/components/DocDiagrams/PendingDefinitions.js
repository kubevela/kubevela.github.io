import React from 'react';
import { Arrow, Box, Head } from './parts';
import kit from './styles.module.scss';
import own from './crates.module.scss';

const styles = { ...kit, ...own };

const COL = [130, 380, 630];
const W = 220;

// PendingDefinitions shows an addon's definitions from enable to the end of
// its workflow: pending, usable only by the addon itself, then cleared.
export default function PendingDefinitions() {
  return (
    <figure className={styles.figure}>
      <div className={styles.scroll}>
        <svg
          className={styles.dg}
          viewBox="0 0 760 310"
          role="img"
          aria-label="Enabling an addon applies its workflow step definitions ahead of the addon Application, and every definition it adds is labelled pending. While the addon's workflow runs, only the addon's own Application may use them; another team's Application is refused. When the workflow succeeds, the label is cleared and anyone may use them, except a ComponentDefinition whose workload kind the cluster does not serve, which stays pending with its reason in addons.oam.dev/pending-reason.">
          <Head id="pd-head" />
          {['Enable', 'Addon workflow runs', 'Workflow succeeds'].map((t, i) => (
            <text key={t} className={styles.label} x={COL[i] - W / 2} y={26}>
              {i + 1}. {t}
            </text>
          ))}
          <rect className={styles.deprecatedCard} x={COL[0] - W / 2} y={40} width={W} height={74} rx={10} />
          <text className={styles.title} x={COL[0]} y={62} textAnchor="middle">
            Definitions applied
          </text>
          <text className={styles.note} x={COL[0]} y={80} textAnchor="middle">
            step definitions ahead of the Application
          </text>
          <text className={styles.deprecatedText} x={COL[0]} y={97} textAnchor="middle">
            labelled addons.oam.dev/pending
          </text>
          <Box x={COL[1] - W / 2} y={40} w={W} h={74} title="addon-crossplane" lines={['its workflow may use the', "addon's own definitions"]} kind="owner" />
          <Box x={COL[2] - W / 2} y={40} w={W} h={74} title="Label cleared" lines={['the definitions are', 'usable by every Application']} kind="store" />
          <Arrow head="pd-head" d={`M ${COL[0] + W / 2 + 2} 77 H ${COL[1] - W / 2 - 6}`} />
          <Arrow head="pd-head" d={`M ${COL[1] + W / 2 + 2} 77 H ${COL[2] - W / 2 - 6}`} />

          <path className={styles.divider} d="M 10 140 H 750" />
          <text className={styles.note} x={COL[0] - W / 2} y={170}>
            Another team's Application, team-a/shop
          </text>
          <rect className={styles.stuckCard} x={COL[0] - W / 2} y={180} width={W + COL[1] - COL[0]} height={58} rx={10} />
          <text className={styles.title} x={(COL[0] + COL[1]) / 2} y={204} textAnchor="middle">
            type: crossplane/v2alpha1/xrd is refused
          </text>
          <text className={styles.goneText} x={(COL[0] + COL[1]) / 2} y={222} textAnchor="middle">
            comes with addon crossplane, which is still being enabled
          </text>
          <Box x={COL[2] - W / 2} y={180} w={W} h={58} title="Admitted" lines={['type: crossplane/v2alpha1/xrd']} kind="store" />

          <text className={styles.note} x={COL[0] - W / 2} y={276}>
            A ComponentDefinition whose workload kind the cluster does not serve yet stays pending after the workflow,
          </text>
          <text className={styles.note} x={COL[0] - W / 2} y={294}>
            with the reason in addons.oam.dev/pending-reason.
          </text>
        </svg>
      </div>
      <figcaption className={styles.caption}>
        No Application reaches for a definition whose operator and CRDs are not running yet, while the addon's own workflow can still use the step
        definitions it ships.
      </figcaption>
    </figure>
  );
}

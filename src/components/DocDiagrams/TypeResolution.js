import React from 'react';
import { Arrow, Box, Head } from './parts';
import kit from './styles.module.scss';
import own from './crates.module.scss';

const styles = { ...kit, ...own };

// TypeResolution shows how an Application's type finds its definition: a
// definition that replaces it first, unless the type is pinned, then the
// exact name.
export default function TypeResolution() {
  return (
    <figure className={styles.figure}>
      <div className={styles.scroll}>
        <svg
          className={styles.dg}
          viewBox="0 0 760 290"
          role="img"
          aria-label="An Application's type kserve-inference first looks for a definition of the same kind that replaces kserve-inference, in the Application's namespace and then vela-system: one is used, with a warning and a Redirected condition; two in one namespace are refused. If none does, or the type is pinned to a revision such as kserve-inference@v1, the definition with that exact name is used.">
          <Head id="tr-head" />
          <Box x={10} y={40} w={170} h={64} title="Application" lines={['type: kserve-inference']} />

          <Box x={230} y={30} w={260} h={84} title="1. Replaced by" lines={['a definition of the same kind whose', 'replaces lists kserve-inference']} kind="owner" />
          <Box x={230} y={170} w={260} h={84} title="2. Exact name" lines={['kserve-inference in the', "Application's namespace, then vela-system"]} kind="owner" />

          <Box x={540} y={40} w={210} h={64} title="Redirected" lines={['to kserve/v1/inference, with a', 'warning and a Redirected condition']} kind="store" />
          <rect className={styles.stuckCard} x={540} y={118} width={210} height={56} rx={10} />
          <text className={styles.title} x={645} y={141} textAnchor="middle">
            Refused
          </text>
          <text className={styles.goneText} x={645} y={159} textAnchor="middle">
            two in one namespace, naming both
          </text>
          <Box x={540} y={190} w={210} h={64} title="Used" lines={['the definition of that name,', 'or the revision a pin names']} kind="store" />

          <Arrow head="tr-head" d="M 182 72 H 224" />
          <Arrow head="tr-head" d="M 492 72 H 534" />
          <text className={styles.flowLabel} x={513} y={64} textAnchor="middle">
            one
          </text>
          <Arrow head="tr-head" d="M 492 100 C 512 100, 512 146, 534 146" />
          <text className={styles.flowLabel} x={500} y={128}>
            two
          </text>
          <Arrow head="tr-head" d="M 360 116 V 164" />
          <text className={styles.flowLabel} x={368} y={145}>
            none
          </text>
          <Arrow head="tr-head" d="M 492 222 H 534" />
          <text className={styles.flowLabel} x={513} y={214} textAnchor="middle">
            found
          </text>
          <Arrow head="tr-head" d="M 95 106 V 212 H 224" />
          <text className={styles.flowLabel} x={103} y={160}>
            pinned, @v1
          </text>
        </svg>
      </div>
      <figcaption className={styles.caption}>
        A pinned type is never redirected. Only one hop is taken: a replacement that is itself replaced later is not followed on, and a trait never replaces a component type.
      </figcaption>
    </figure>
  );
}

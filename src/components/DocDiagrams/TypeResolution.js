import React from 'react';
import { Arrow, Box, Head } from './parts';
import kit from './styles.module.scss';
import own from './crates.module.scss';

const styles = { ...kit, ...own };

// TypeResolution shows how an Application's type finds its definition: the
// exact name first, then one redirect to a definition that replaces it.
export default function TypeResolution() {
  return (
    <figure className={styles.figure}>
      <div className={styles.scroll}>
        <svg
          className={styles.dg}
          viewBox="0 0 760 290"
          role="img"
          aria-label="An Application's type kserve-inference first looks for a definition with that exact name, in the Application's namespace and then vela-system; if one exists it is used. Otherwise it looks for a definition of the same kind that replaces kserve-inference, in the same namespaces: one is used, with a warning and a Redirected condition; two in one namespace are refused.">
          <Head id="tr-head" />
          <Box x={10} y={40} w={170} h={64} title="Application" lines={['type: kserve-inference']} />

          <Box x={230} y={30} w={260} h={84} title="1. Exact name" lines={['kserve-inference in the', "Application's namespace, then vela-system"]} kind="owner" />
          <Box x={230} y={170} w={260} h={84} title="2. Replaced by" lines={['a definition of the same kind whose', 'replaces lists kserve-inference']} kind="owner" />

          <Box x={540} y={40} w={210} h={64} title="Used" lines={['an exact name always wins']} kind="store" />
          <Box x={540} y={140} w={210} h={64} title="Redirected" lines={['to kserve/v1/inference, with a', 'warning and a Redirected condition']} kind="store" />
          <rect className={styles.stuckCard} x={540} y={222} width={210} height={56} rx={10} />
          <text className={styles.title} x={645} y={245} textAnchor="middle">
            Refused
          </text>
          <text className={styles.goneText} x={645} y={263} textAnchor="middle">
            two in one namespace, naming both
          </text>

          <Arrow head="tr-head" d="M 182 72 H 224" />
          <Arrow head="tr-head" d="M 492 72 H 534" />
          <text className={styles.flowLabel} x={513} y={64} textAnchor="middle">
            found
          </text>
          <Arrow head="tr-head" d="M 360 116 V 164" />
          <text className={styles.flowLabel} x={368} y={145}>
            none
          </text>
          <Arrow head="tr-head" d="M 492 200 C 512 200, 512 172, 534 172" />
          <Arrow head="tr-head" d="M 492 224 C 512 224, 512 250, 534 250" />
          <text className={styles.flowLabel} x={498} y={162}>
            one
          </text>
          <text className={styles.flowLabel} x={500} y={276}>
            two
          </text>
        </svg>
      </div>
      <figcaption className={styles.caption}>
        Only one hop is taken: a replacement that is itself replaced later is not followed on, and a trait never replaces a component type.
      </figcaption>
    </figure>
  );
}

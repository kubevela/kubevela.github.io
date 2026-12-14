import React, { useState } from 'react';
import { Segmented } from './parts';
import kit from './styles.module.scss';
import own from './crates.module.scss';

const styles = { ...kit, ...own };

const SCENARIO = { 1: 'crossplane-1', 2: 'crossplane-2' };

// decide is the rule for one line: the crate must enable it, and if the addon
// lists it, the scenario the addon names for it must hold.
function decide(crateOn, listed, scenario, holding) {
  if (!crateOn) {
    return { on: false, why: 'the crate leaves it out; an addon can never force a line on' };
  }
  if (!listed) {
    return { on: true, why: 'not listed by the addon, so the crate decides' };
  }
  if (scenario === holding) {
    return { on: true, why: `listed for ${scenario}, which holds` };
  }
  return { on: false, why: `listed for ${scenario}, which does not hold` };
}

function Row({ y, line, crate, addon, result }) {
  return (
    <g>
      <text className={styles.title} x={24} y={y}>
        {line}
      </text>
      <text className={styles.chipText} x={150} y={y}>
        {crate}
      </text>
      <text className={styles.chipText} x={330} y={y}>
        {addon}
      </text>
      <rect className={result.on ? styles.store : styles.waiting} x={520} y={y - 17} width={220} height={26} rx={8} />
      <text className={result.on ? styles.keepText : styles.note} x={630} y={y} textAnchor="middle">
        {result.on ? 'installs' : 'not installed'}
      </text>
      <text className={styles.note} x={24} y={y + 22}>
        {result.why}
      </text>
    </g>
  );
}

// LinePicker shows which lines of the crossplane crate install, from the
// crate's own enabled and the addon's line selection in metadata.cue.
export default function LinePicker() {
  const [major, setMajor] = useState('1');
  const [v2On, setV2On] = useState('on');
  const [v2Listed, setV2Listed] = useState('listed');
  const holding = SCENARIO[major];
  const v1 = decide(true, true, 'crossplane-1', holding);
  const v2 = decide(v2On === 'on', v2Listed === 'listed', 'crossplane-2', holding);
  const lines = [v1.on && 'v1alpha1', v2.on && 'v2alpha1'].filter(Boolean);
  return (
    <figure className={styles.figure}>
      <div className={styles.bar}>
        <span className={styles.control}>
        <span className={styles.hint}>Crossplane</span>
        <Segmented
          label="Crossplane major"
          options={[
            ['1', '1.20'],
            ['2', '2.0'],
          ]}
          value={major}
          onChange={setMajor}
        />
        </span>
        <span className={styles.control}>
        <span className={styles.hint}>crate enables v2alpha1</span>
        <Segmented
          label="The crate's enabled for v2alpha1"
          options={[
            ['on', 'true'],
            ['off', 'false'],
          ]}
          value={v2On}
          onChange={setV2On}
        />
        </span>
        <span className={styles.control}>
        <span className={styles.hint}>addon lists v2alpha1</span>
        <Segmented
          label="The addon lists v2alpha1"
          options={[
            ['listed', 'yes'],
            ['unlisted', 'no'],
          ]}
          value={v2Listed}
          onChange={setV2Listed}
        />
        </span>
      </div>
      <div className={styles.scroll}>
        <svg
          className={styles.dg}
          viewBox="0 0 760 196"
          role="img"
          aria-label={`With Crossplane ${major === '1' ? '1.20' : '2.0'}, scenario ${holding} holds. Lines that install: ${lines.join(', ') || 'none'}.`}>
          {[
            [24, 'Line'],
            [150, "Crate's enabled"],
            [330, 'Addon, in metadata.cue'],
            [520, 'Result'],
          ].map(([x, t]) => (
            <text key={t} className={styles.label} x={x} y={26}>
              {t}
            </text>
          ))}
          <path className={styles.divider} d="M 16 38 H 744" />
          <Row y={72} line="v1alpha1" crate="true" addon="scenario: crossplane-1" result={v1} />
          <Row
            y={136}
            line="v2alpha1"
            crate={v2On === 'on' ? 'true' : 'false'}
            addon={v2Listed === 'listed' ? 'scenario: crossplane-2' : 'not listed'}
            result={v2}
          />
          <text className={styles.flowLabel} x={24} y={186}>
            {`Scenario ${holding} holds. Installs: ${lines.join(' and ') || 'no line'}.`}
          </text>
        </svg>
      </div>
      <figcaption className={styles.caption}>
        The crate decides which of its lines it can install, and the addon can only narrow that set. Switch the Crossplane major, or the crate and
        addon settings for v2alpha1.
      </figcaption>
    </figure>
  );
}

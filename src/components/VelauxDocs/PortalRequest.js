import React, { useState } from 'react';
import usePlayOnce from '@site/src/components/home/usePlayOnce';
import { Arrow, Box, Head, Segmented } from './parts';
import styles from './styles.module.scss';

const HUBS = [
  { key: 'eu', name: 'eu-west', y: 24 },
  { key: 'us', name: 'us-east', y: 124 },
  { key: 'ap', name: 'ap-south', y: 224, down: true },
];
const BROWSER = { x: 10, y: 130, w: 104, h: 64 };
const PORTAL = { x: 206, y: 112, w: 156, h: 100 };
const HUB = { x: 528, w: 216, h: 76 };

const MODES = [
  ['eu', 'Open eu-west'],
  ['us', 'Open us-east'],
  ['all', 'All Hubs pages'],
];

function Drawing({ mode }) {
  const [ref, phase] = usePlayOnce(4, 520);
  const all = mode === 'all';
  const targets = all ? HUBS : HUBS.filter((h) => h.key === mode);
  const show = (p) => (phase >= p ? styles.shown : styles.hidden);
  const from = { x: PORTAL.x + PORTAL.w + 2, y: PORTAL.y + PORTAL.h / 2 };
  const aria = all
    ? 'The All Hubs pages: the portal calls every hub at once, each call carrying the hub\'s Portal Access Key and the signed-in user\'s identity. Hubs that answer within 15 seconds are shown; a hub that does not is shown as unreachable and the page carries on.'
    : `Opening a hub through the portal: the browser signs in once to the Global Portal, which sends the call on to the ${mode === 'eu' ? 'eu-west' : 'us-east'} hub's VelaUX with the hub's Portal Access Key and the signed-in user's identity. The hub checks both, finds the user by verified email, and acts as them on its cluster.`;
  return (
    <svg ref={ref} className={styles.dg} viewBox="0 0 760 320" role="img" aria-label={aria}>
      <Head id="vxp-head" />
      <Box {...BROWSER} title="Browser" lines={['one sign-in']} />
      <Arrow head="vxp-head" d={`M ${BROWSER.x + BROWSER.w + 2} ${BROWSER.y + BROWSER.h / 2} H ${PORTAL.x - 3}`} />
      <text className={styles.flowLabel} x={(BROWSER.x + BROWSER.w + PORTAL.x) / 2} y={BROWSER.y + BROWSER.h / 2 - 8} textAnchor="middle">
        {all ? '/all/…' : `/hubs/${targets[0].key}/…`}
      </text>
      <g className={show(1)}>
        <Box {...PORTAL} kind="owner" title="Global Portal" lines={['hub registry', 'no cluster credentials']} />
      </g>
      {HUBS.map((h) => {
        const target = targets.includes(h);
        const to = { x: HUB.x - 3, y: h.y + HUB.h / 2 };
        const dim = target ? undefined : { opacity: 0.35 };
        const unreachable = all && h.down;
        return (
          <g key={h.key}>
            {target && phase >= 2 && (
              <>
                <Arrow head="vxp-head" soft={unreachable} d={`M ${from.x} ${from.y} C ${from.x + 80} ${from.y}, ${to.x - 90} ${to.y}, ${to.x} ${to.y}`} />
                <g className={show(2)}>
                  <rect className={styles.chip} x={(from.x + to.x) / 2 - 52} y={(from.y + to.y) / 2 - 12} width={104} height={22} rx={11} />
                  <text className={styles.chipText} x={(from.x + to.x) / 2} y={(from.y + to.y) / 2 + 3} textAnchor="middle">
                    key + identity
                  </text>
                </g>
              </>
            )}
            <g style={dim}>
              <rect className={unreachable && phase >= 3 ? styles.gone : styles.card} x={HUB.x} y={h.y} width={HUB.w} height={HUB.h} rx={10} />
              <text className={styles.title} x={HUB.x + 14} y={h.y + 22}>
                VelaUX on {h.name}
              </text>
              {target && phase >= 3 && !unreachable && (
                <g className={styles.shown}>
                  <text className={styles.note} x={HUB.x + 14} y={h.y + 42}>
                    checks the key and the identity,
                  </text>
                  <text className={styles.keepText} x={HUB.x + 14} y={h.y + 59}>
                    acts as you, with your roles here
                  </text>
                </g>
              )}
              {unreachable && phase >= 3 && (
                <g className={styles.shown}>
                  <text className={styles.goneText} x={HUB.x + 14} y={h.y + 42}>
                    no answer in 15 seconds
                  </text>
                  <text className={styles.note} x={HUB.x + 14} y={h.y + 59}>
                    shown as unreachable, and left out
                  </text>
                </g>
              )}
              {!target && (
                <text className={styles.note} x={HUB.x + 14} y={h.y + 42}>
                  not called
                </text>
              )}
            </g>
          </g>
        );
      })}
      {phase >= 4 && (
        <text className={`${styles.keepText} ${styles.shown}`} x={PORTAL.x + PORTAL.w / 2} y={PORTAL.y + PORTAL.h + 24} textAnchor="middle">
          {all ? 'answers merged, cached briefly' : 'the hub\'s answer, as is'}
        </text>
      )}
    </svg>
  );
}

// PortalRequest shows a call through the Global Portal: to the one hub being
// opened, or to every hub at once for the All Hubs pages.
export default function PortalRequest() {
  const [mode, setMode] = useState('eu');
  return (
    <figure className={styles.figure}>
      <div className={styles.bar}>
        <Segmented label="Request" options={MODES} value={mode} onChange={setMode} />
        <span className={styles.hint}>The portal holds no credential for any cluster: each hub decides.</span>
      </div>
      <div className={styles.scroll}>
        <Drawing key={mode} mode={mode} />
      </div>
    </figure>
  );
}

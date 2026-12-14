import React from 'react';
import { Arrow, Head, useStepper } from './parts';
import styles from './styles.module.scss';

const HUB_X = 170;
const PORTAL_X = 590;
const TOP = 64;

// Each step adds a note on one side or a message between the two, at row y.
const STEPS = [
  {
    note: { side: 'hub', y: 96, text: 'join token, in a Secret' },
    caption: 'A join token from the portal\'s Manage Hubs page sits in the Secret that portal.joinTokenSecret names. The hub\'s VelaUX reads it as it starts.',
  },
  {
    note: { side: 'hub', y: 132, text: 'makes a Portal Access Key' },
    caption: 'The hub makes a Portal Access Key for the portal, usable only from portal.keyAllowedFrom.',
  },
  {
    message: { from: 'hub', y: 172, text: 'POST /api/v1/hub_join', sub: 'the key, name, address, labels, join token' },
    caption: 'It sends the key, its name, address and labels to the portal with the join token. A hub serving its own certificate sends its CA too.',
  },
  {
    message: { from: 'portal', y: 222, text: 'calls the hub back with the key', sub: 'at portal.hubURL' },
    caption: 'The portal checks the token, then calls the hub at its address with the key. Only if that works does it add the hub.',
  },
  {
    note: { side: 'portal', y: 262, text: 'adds the hub, uses the token up' },
    message: { from: 'portal', y: 292, text: 'what the hub should trust', sub: 'signing key; with SSO, issuer and client ID' },
    caption: 'The portal adds the hub, uses the token up, and answers with what the hub should trust. The hub saves it as its portal trust, and the join is done.',
  },
];

function Note({ side, y, text, current }) {
  const x = side === 'hub' ? HUB_X : PORTAL_X;
  return (
    <g className={styles.shown}>
      <rect className={current ? styles.owner : styles.chip} x={x - 125} y={y - 14} width={250} height={24} rx={12} />
      <text className={styles.chipText} x={x} y={y + 2} textAnchor="middle">
        {text}
      </text>
    </g>
  );
}

function Message({ from, y, text, sub }) {
  const [a, b] = from === 'hub' ? [HUB_X + 4, PORTAL_X - 6] : [PORTAL_X - 4, HUB_X + 6];
  return (
    <g className={styles.shown}>
      <Arrow head="vxj-head" d={`M ${a} ${y} H ${b}`} />
      <text className={styles.flowLabel} x={(HUB_X + PORTAL_X) / 2} y={y - 8} textAnchor="middle">
        {text}
      </text>
      <text className={styles.note} x={(HUB_X + PORTAL_X) / 2} y={y + 16} textAnchor="middle">
        {sub}
      </text>
    </g>
  );
}

// JoinFlow steps through a hub joining a Global Portal with a join token.
export default function JoinFlow() {
  const { at, controls } = useStepper(STEPS.length, 2200);
  return (
    <figure className={styles.figure}>
      <div className={styles.bar}>{controls}</div>
      <div className={styles.scroll}>
        <svg
          className={styles.dg}
          viewBox="0 0 760 320"
          role="img"
          aria-label="A hub joining a Global Portal: the hub reads its join token, makes a Portal Access Key, posts it to the portal's hub_join with its name, address and labels, the portal calls the hub back with the key, then adds the hub, uses the token up and answers with what the hub should trust.">
          <Head id="vxj-head" />
          {[
            [HUB_X, 'Hub\'s VelaUX'],
            [PORTAL_X, 'Global Portal'],
          ].map(([x, t]) => (
            <g key={t}>
              <rect className={styles.owner} x={x - 90} y={14} width={180} height={34} rx={10} />
              <text className={styles.title} x={x} y={36} textAnchor="middle">
                {t}
              </text>
              <path className={styles.divider} d={`M ${x} ${TOP - 14} V 314`} />
            </g>
          ))}
          {STEPS.slice(0, at + 1).map((s, i) => (
            <g key={i}>
              {s.note && <Note {...s.note} current={i === at} />}
              {s.message && <Message {...s.message} />}
            </g>
          ))}
        </svg>
      </div>
      <figcaption className={styles.caption} aria-live="polite">
        {STEPS[at].caption}
      </figcaption>
    </figure>
  );
}

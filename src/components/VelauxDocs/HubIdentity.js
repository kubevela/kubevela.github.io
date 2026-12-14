import React, { useState } from 'react';
import usePlayOnce from '@site/src/components/home/usePlayOnce';
import { Arrow, Box, Head, Segmented } from './parts';
import styles from './styles.module.scss';

const WAYS = {
  sso: {
    label: 'Signed in through SSO',
    token: 'your ID token',
    from: 'from the identity provider',
    checks: ['signature', 'audience', 'expiry', 'a verified email'],
    portal: 'passes it on',
    note: ['when the hub\'s portal trust', 'names the portal\'s identity provider'],
  },
  password: {
    label: 'Signed in any other way',
    token: 'a token the portal signs',
    from: 'lasts five minutes',
    checks: ['the portal\'s signature', 'at most 5 minutes old'],
    portal: 'signs it',
    note: ['such as a password'],
  },
};

const OUTCOMES = [
  { text: 'known to the hub', then: 'acts as them, with their roles', cls: 'keepText' },
  { text: 'new to the hub', then: 'made as portal-<hash>, no roles', cls: 'note' },
  { text: 'disabled on the hub', then: 'refused', cls: 'goneText' },
];

const PORTAL = { x: 16, y: 104, w: 150, h: 72 };
const HUB = { x: 418, y: 24, w: 326, h: 268 };

function Drawing({ way }) {
  const w = WAYS[way];
  const [ref, phase] = usePlayOnce(3, 600);
  const show = (p) => (phase >= p ? styles.shown : styles.hidden);
  const midY = PORTAL.y + PORTAL.h / 2;
  return (
    <svg
      ref={ref}
      className={styles.dg}
      viewBox="0 0 760 304"
      role="img"
      aria-label={`${w.label}: the portal sends the hub ${w.token}. The hub checks ${w.checks.join(', ')}, then finds the person by verified email, never by username. Someone it knows acts with their own roles; someone new is made with no roles; someone disabled is refused.`}>
      <Head id="vxh-head" />
      <Box {...PORTAL} kind="owner" title="Global Portal" lines={[w.portal]} />
      <Arrow head="vxh-head" d={`M ${PORTAL.x + PORTAL.w + 2} ${midY} H ${HUB.x - 3}`} />
      <rect className={styles.chip} x={186} y={midY - 40} width={212} height={28} rx={14} />
      <text className={styles.chipText} x={292} y={midY - 22} textAnchor="middle">
        {w.token}
      </text>
      <text className={styles.note} x={292} y={midY + 20} textAnchor="middle">
        {w.from}
      </text>
      {w.note.map((n, i) => (
        <text key={n} className={styles.note} x={292} y={midY + 36 + i * 15} textAnchor="middle">
          {n}
        </text>
      ))}

      <rect className={styles.group} x={HUB.x} y={HUB.y} width={HUB.w} height={HUB.h} rx={12} />
      <text className={styles.title} x={HUB.x + 14} y={HUB.y + 22}>
        The hub
      </text>
      <g className={show(1)}>
        <text className={styles.label} x={HUB.x + 14} y={HUB.y + 46}>
          CHECKS
        </text>
        {w.checks.map((c, i) => (
          <text key={c} className={styles.chipText} x={HUB.x + 14 + (i % 2) * 150} y={HUB.y + 66 + Math.floor(i / 2) * 18}>
            ✓ {c}
          </text>
        ))}
      </g>
      <g className={show(2)}>
        <text className={styles.label} x={HUB.x + 14} y={HUB.y + 120}>
          FINDS YOU BY VERIFIED EMAIL
        </text>
        <text className={styles.note} x={HUB.x + 14} y={HUB.y + 138}>
          never by username
        </text>
      </g>
      {OUTCOMES.map((o, i) => (
        <g key={o.text} className={show(3)}>
          <rect className={styles.chip} x={HUB.x + 12} y={HUB.y + 152 + i * 36} width={HUB.w - 24} height={30} rx={6} />
          <text className={styles.chipText} x={HUB.x + 24} y={HUB.y + 171 + i * 36}>
            {o.text}
          </text>
          <text className={styles[o.cls]} x={HUB.x + HUB.w - 24} y={HUB.y + 171 + i * 36} textAnchor="end">
            {o.then}
          </text>
        </g>
      ))}
    </svg>
  );
}

// HubIdentity shows how a hub learns who is signed in at the portal, for an
// SSO sign-in and for any other.
export default function HubIdentity() {
  const [way, setWay] = useState('sso');
  return (
    <figure className={styles.figure}>
      <div className={styles.bar}>
        <Segmented
          label="Signed in"
          options={Object.entries(WAYS).map(([k, w]) => [k, w.label])}
          value={way}
          onChange={setWay}
        />
      </div>
      <div className={styles.scroll}>
        <Drawing key={way} way={way} />
      </div>
    </figure>
  );
}

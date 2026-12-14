import React, { useState } from 'react';
import { Arrow, Box, Head, Segmented, useStepper } from './parts';
import styles from './styles.module.scss';

const PORTAL = { x: 40, y: 70, w: 210, h: 70 };
const HUB = { x: 510, y: 70, w: 210, h: 70 };
const TOKEN = { x: 290, y: 196, w: 180, h: 30, name: 'velaux-local-hub-join' };
const CERT = { x: 290, y: 238, w: 180, h: 30, name: 'velaux-portal-server-tls' };

// Each step says which parts are up: the portal, the hub, the two Secrets,
// the reads, the join and the call back, and whether the hub has joined.
const ORDERS = {
  portal: {
    label: 'Portal first',
    steps: [
      { portal: true, secrets: true, text: 'The portal starts with localHub. It makes its own certificate in velaux-portal-server-tls, and a join token for the hub in velaux-local-hub-join.' },
      { portal: true, secrets: true, hub: true, reads: true, text: 'The hub starts with joinLocalPortal. It reads the token and the portal\'s CA through the API: it mounts neither, so it starts whatever exists.' },
      { portal: true, secrets: true, hub: true, join: true, text: 'It joins the portal over https on 8443, and the portal calls it back on its own Service, both checking certificates VelaUX made.' },
      { portal: true, secrets: true, hub: true, joined: true, text: 'The hub is joined as local. The token is used up, and the Secret emptied.' },
    ],
  },
  hub: {
    label: 'Hub first',
    steps: [
      { hub: true, waiting: true, text: 'The hub starts with joinLocalPortal. There\'s no join token yet, so it logs that and tries again, at gaps of up to a minute. It serves its own pages meanwhile.' },
      { portal: true, secrets: true, hub: true, waiting: true, text: 'The portal starts with localHub, and writes its certificate and a join token for the hub.' },
      { portal: true, secrets: true, hub: true, reads: true, join: true, text: 'The hub\'s next try finds them, and it joins over https on 8443. No restart.' },
      { portal: true, secrets: true, hub: true, joined: true, text: 'The hub is joined as local. The token is used up, and the Secret emptied.' },
    ],
  },
};

function Secret({ x, y, w, h, name, up }) {
  return (
    <g style={{ opacity: up ? 1 : 0.25 }}>
      <rect className={styles.store} x={x} y={y} width={w} height={h} rx={6} />
      <text className={styles.chipText} x={x + w / 2} y={y + 19} textAnchor="middle">
        {name}
      </text>
    </g>
  );
}

function Drawing({ step }) {
  const portalOut = { x: PORTAL.x + PORTAL.w / 2, y: PORTAL.y + PORTAL.h };
  const hubOut = { x: HUB.x + HUB.w / 2, y: HUB.y + HUB.h };
  return (
    <svg
      className={styles.dg}
      viewBox="0 0 760 290"
      role="img"
      aria-label="A Global Portal and a hub on one cluster, in vela-system. The portal writes a join token and its certificate's CA to two Secrets; the hub reads them through the API and joins the portal over https on port 8443, and the portal calls the hub back on its Service.">
      <Head id="vxs-head" />
      <rect className={styles.group} x={14} y={10} width={732} height={272} rx={12} />
      <text className={styles.title} x={28} y={32}>
        one cluster, vela-system
      </text>
      <g style={{ opacity: step.portal ? 1 : 0.25 }}>
        <Box {...PORTAL} kind="owner" title="velaux-portal-server" lines={['localHub', ':8443 https']} />
      </g>
      <g style={{ opacity: step.hub ? 1 : 0.25 }}>
        <Box {...HUB} kind="owner" title="velaux-server" lines={[step.joined ? 'joined as local' : step.waiting ? 'no join token yet, retrying' : 'joinLocalPortal', ':8443 https']} />
      </g>
      <Secret {...TOKEN} up={step.secrets} />
      <Secret {...CERT} up={step.secrets} />
      {step.secrets && (
        <g key={`w-${step.text}`}>
          <Arrow head="vxs-head" soft d={`M ${portalOut.x} ${portalOut.y + 2} V ${TOKEN.y + TOKEN.h / 2} H ${TOKEN.x - 3}`} />
          <Arrow head="vxs-head" soft d={`M ${portalOut.x} ${TOKEN.y + TOKEN.h / 2} V ${CERT.y + CERT.h / 2} H ${CERT.x - 3}`} />
          <text className={styles.note} x={portalOut.x + 8} y={TOKEN.y - 10}>
            writes
          </text>
        </g>
      )}
      {step.reads && (
        <g key={`r-${step.text}`}>
          <Arrow head="vxs-head" soft d={`M ${hubOut.x} ${TOKEN.y + TOKEN.h / 2} H ${TOKEN.x + TOKEN.w + 3}`} />
          <Arrow head="vxs-head" soft d={`M ${hubOut.x} ${hubOut.y + 2} V ${CERT.y + CERT.h / 2} H ${CERT.x + CERT.w + 3}`} />
          <text className={styles.note} x={hubOut.x - 8} y={TOKEN.y - 10} textAnchor="end">
            reads, through the API
          </text>
        </g>
      )}
      {(step.join || step.joined) && (
        <g key={`j-${step.text}`}>
          <Arrow head="vxs-head" d={`M ${HUB.x - 2} ${HUB.y + 22} H ${PORTAL.x + PORTAL.w + 3}`} />
          <text className={styles.flowLabel} x={380} y={HUB.y + 14} textAnchor="middle">
            joins, https :8443
          </text>
          <Arrow head="vxs-head" d={`M ${PORTAL.x + PORTAL.w + 2} ${HUB.y + 50} H ${HUB.x - 3}`} />
          <text className={styles.flowLabel} x={380} y={HUB.y + 66} textAnchor="middle">
            calls back on velaux-server
          </text>
        </g>
      )}
      {step.joined && (
        <text className={`${styles.keepText} ${styles.shown}`} x={380} y={HUB.y + 104} textAnchor="middle">
          joined, no admin step
        </text>
      )}
    </svg>
  );
}

// SameClusterJoin steps through a portal and a hub on one cluster joining by
// themselves, installed in either order.
export default function SameClusterJoin() {
  const [order, setOrder] = useState('portal');
  const { steps } = ORDERS[order];
  const { at, controls, reset } = useStepper(steps.length, 2400);
  const step = steps[Math.min(at, steps.length - 1)];
  return (
    <figure className={styles.figure}>
      <div className={styles.bar}>
        <Segmented
          label="Install order"
          options={Object.entries(ORDERS).map(([k, o]) => [k, o.label])}
          value={order}
          onChange={(k) => {
            setOrder(k);
            reset();
          }}
        />
        {controls}
      </div>
      <div className={styles.scroll}>
        <Drawing step={step} />
      </div>
      <figcaption className={styles.caption} aria-live="polite">
        {step.text}
      </figcaption>
    </figure>
  );
}

import React from 'react';
import clsx from 'clsx';
import { Card, Figure, Flow, Label, PLANES, Pill, Svg, usePhase } from './Figure';

// The components each plane runs on prod-eu-west-1.
const COMPONENTS = {
  networking: ['cilium', 'ingress-nginx'],
  security: ['gatekeeper', 'cert-manager'],
  observability: ['prometheus', 'fluent-bit'],
};
const DRIFTED = 'ingress-nginx';
const LAST = 7;
// Phases: components start (1) and turn healthy (2), then their planes (3)
// and the cluster (4). ingress-nginx is edited by hand (5); the drift is
// flagged on its plane (6) and on the cluster (7).

const compState = (name, on) => {
  if (name === DRIFTED && on(5)) return ['warn', 'Drifted'];
  if (on(2)) return ['ok', 'Healthy'];
  if (on(1)) return ['wait', 'Starting'];
  return ['', 'Pending'];
};
const planeState = (name, on) => {
  if (name === 'networking' && on(6)) return ['warn', 'Drifted'];
  if (on(3)) return ['ok', 'Healthy'];
  if (on(1)) return ['wait', 'Starting'];
  return ['', 'Pending'];
};
const clusterState = (on) => {
  if (on(7)) return ['warn', 'Drifted'];
  if (on(4)) return ['ok', 'Healthy'];
  if (on(1)) return ['wait', 'Starting'];
  return ['', 'Pending'];
};
const line = (s) => ({ ok: 'okline', warn: 'warnline' }[s]);

function ClusterCard({ x, y, w, h, narrow, on }) {
  const [s, label] = clusterState(on);
  return (
    <Card x={x} y={y} w={w} h={h} className={line(s)} r={10}>
      <Label x={x + 14} y={y + 19} kind="strong">
        prod-eu-west-1
      </Label>
      <Label x={x + 14} y={y + 34} kind={on(7) ? 'warnt' : 'muted'}>
        {on(7) ? '1 component drifted' : 'production-standard v2.4.0'}
      </Label>
      <Pill x={x + w - 84} y={y + (narrow ? 12 : 15)} state={s} label={label} width={74} />
    </Card>
  );
}

function PlaneCard({ p, x, y, w, h, on }) {
  const [s, label] = planeState(p.name, on);
  return (
    <Card x={x} y={y} w={w} h={h} className={line(s)} r={8}>
      <rect className={clsx('dg-plane', p.cls)} x={x + 12} y={y + h / 2 - 5} width="10" height="10" rx="2.5" />
      <Label x={x + 28} y={y + h / 2 + 4} kind="strong small">
        {p.name}
      </Label>
      <Pill x={x + w - 82} y={y + h / 2 - 8} state={s} label={label} width={72} />
    </Card>
  );
}

function CompCard({ name, x, y, w, h, narrow, on }) {
  const [s, label] = compState(name, on);
  return (
    <Card x={x} y={y} w={w} h={h} className={line(s)} r={7}>
      <Label x={x + 12} y={y + h / 2 + 3.5} kind="small">
        {name}
      </Label>
      {narrow && name === DRIFTED && (
        <g className={clsx('dg-fade', { on: on(5) })}>
          <Label x={x + 100} y={y + h / 2 + 3.5} kind="warnt">
            edited by hand
          </Label>
        </g>
      )}
      <Pill x={x + w - 78} y={y + h / 2 - 8} state={s} label={label} width={70} />
    </Card>
  );
}

function Wide({ on }) {
  const px = (k) => 10 + k * 215;
  const pw = 190;
  const planeY = 96;
  const compY = (j) => 166 + j * 44;
  const net = px(0);
  return (
    <Svg viewBox="0 0 640 270">
      {PLANES.map((p, k) => (
        <g key={p.name}>
          <path className="dg-edge" d={`M 320 56 C 320 76, ${px(k) + 95} 76, ${px(k) + 95} ${planeY}`} />
          {COMPONENTS[p.name].map((c, j) => (
            <path key={c} className="dg-edge" d={`M ${px(k) + 8} ${planeY + 40} V ${compY(j) + 17} H ${px(k) + 16}`} />
          ))}
        </g>
      ))}
      <Flow d={`M ${net + 16} ${compY(1) + 17} H ${net + 8} V ${planeY + 40}`} on={on(6)} kind="drift" track={false} />
      <Flow d={`M ${net + 95} ${planeY} C ${net + 95} 76, 320 76, 320 56`} on={on(7)} kind="drift" track={false} />
      <ClusterCard x={170} y={10} w={300} h={46} on={on} />
      {PLANES.map((p, k) => (
        <g key={p.name}>
          <PlaneCard p={p} x={px(k)} y={planeY} w={pw} h={40} on={on} />
          {COMPONENTS[p.name].map((c, j) => (
            <CompCard key={c} name={c} x={px(k) + 16} y={compY(j)} w={pw - 16} h={34} on={on} />
          ))}
        </g>
      ))}
      <g className={clsx('dg-fade', { on: on(5) })}>
        <Label x={net + 16} y={262} kind="warnt">
          edited by hand
        </Label>
      </g>
    </Svg>
  );
}

function Narrow({ on }) {
  const rows = [];
  let y = 60;
  PLANES.forEach((p) => {
    const plane = { p, y };
    y += 38;
    plane.comps = COMPONENTS[p.name].map((c) => {
      const r = { name: c, y };
      y += 34;
      return r;
    });
    y += 6;
    rows.push(plane);
  });
  const net = rows[0];
  const drifted = net.comps[1];
  return (
    <Svg viewBox={`0 0 340 ${y + 4}`}>
      {rows.map((r) => (
        <g key={r.p.name}>
          <path className="dg-edge" d={`M 20 50 V ${r.y + 16} H 30`} />
          {r.comps.map((c) => (
            <path key={c.name} className="dg-edge" d={`M 40 ${r.y + 32} V ${c.y + 14} H 50`} />
          ))}
        </g>
      ))}
      <Flow d={`M 50 ${drifted.y + 14} H 40 V ${net.y + 32}`} on={on(6)} kind="drift" track={false} />
      <Flow d={`M 30 ${net.y + 16} H 20 V 50`} on={on(7)} kind="drift" track={false} />
      <ClusterCard x={10} y={10} w={320} h={40} narrow on={on} />
      {rows.map((r) => (
        <g key={r.p.name}>
          <PlaneCard p={r.p} x={30} y={r.y} w={300} h={32} on={on} />
          {r.comps.map((c) => (
            <CompCard key={c.name} name={c.name} x={50} y={c.y} w={280} h={28} narrow on={on} />
          ))}
        </g>
      ))}
    </Svg>
  );
}

function Drawing({ narrow }) {
  const [, on] = usePhase(LAST, 650);
  return narrow ? <Narrow on={on} /> : <Wide on={on} />;
}

// HealthDrift: health rolls up from components to planes to the cluster, and
// a component edited by hand is flagged as drift on its plane and cluster.
export default function HealthDrift() {
  return (
    <Figure label="Health of the cluster prod-eu-west-1 rolls up from its components to its planes to the cluster. The networking plane runs cilium and ingress-nginx, security runs gatekeeper and cert-manager, observability runs prometheus and fluent-bit. All turn healthy, then the planes, then the cluster. Then ingress-nginx is edited by hand: it is flagged as drifted, the networking plane shows the drift, and the cluster reports one component drifted.">
      {(narrow) => <Drawing narrow={narrow} />}
    </Figure>
  );
}

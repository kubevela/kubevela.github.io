import React from 'react';
import clsx from 'clsx';
import { Card, Figure, Flow, Head, Label, Svg, usePhase } from './Figure';

// MODES are the three ways a cluster joins the fleet, each with the Acme
// Retail cluster that came in that way.
const MODES = [
  { name: 'Connect', what: 'reach a cluster that runs elsewhere', how: 'kubeconfig or credential provider', cluster: 'partner-apac' },
  { name: 'Adopt', what: 'take over an existing cluster', how: 'its workloads keep running', cluster: 'legacy-us-east-1' },
  { name: 'Provision', what: 'create a new cluster', how: 'Cluster API, Crossplane or Terraform', cluster: 'prod-ap-southeast-1' },
];
const LAST = 10;
const at = (m) => m * 3;

function Mode({ m, i, x, y, w, h, on }) {
  return (
    <g className={clsx('dg-component', { on: on(at(i) + 1) })}>
      <Card x={x} y={y} w={w} h={h} className={clsx({ accent: on(at(i) + 1) && !on(at(i) + 3) })}>
        <Label x={x + 14} y={y + 22} kind="title">
          {m.name}
        </Label>
        <Label x={x + 14} y={y + 38} kind="small">
          {m.what}
        </Label>
        <Label x={x + 14} y={y + 52} kind="muted">
          {m.how}
        </Label>
      </Card>
    </g>
  );
}

function Row({ m, i, x, y, w, on }) {
  const ready = on(at(i) + 4);
  return (
    <g className={clsx('dg-component', { on: on(at(i) + 3) })}>
      <Card x={x} y={y} w={w} h={40} className={clsx({ okline: ready })} r={8}>
        <circle className={clsx('dg-dot', ready ? 'ok' : 'wait')} cx={x + 14} cy={y + 16} r="4" />
        <Label x={x + 26} y={y + 20} kind="strong">
          {m.cluster}
        </Label>
        <Label x={x + 26} y={y + 33} kind="muted">
          {`SpokeCluster · mode ${m.name.toLowerCase()}`}
        </Label>
      </Card>
    </g>
  );
}

function Fleet({ x, y, w, h, on }) {
  return (
    <Card x={x} y={y} w={w} h={h} className={clsx({ accent: on(LAST) })} r={12}>
      <Label x={x + 16} y={y + 24} kind="title">
        Fleet on acme-hub
      </Label>
      <Label x={x + 16} y={y + 40} kind="muted">
        one SpokeCluster per cluster
      </Label>
    </Card>
  );
}

function Wide({ on }) {
  const rowY = (i) => 76 + i * 52;
  const modeY = (i) => 14 + i * 82;
  return (
    <Svg viewBox="0 0 640 262">
      {/* The fleet card is a backdrop: draw it first so the connectors stay visible on top of it. */}
      <Fleet x={370} y={14} w={256} h={234} on={on} />
      {MODES.map((m, i) => {
        const y1 = modeY(i) + 32;
        const y2 = rowY(i) + 20;
        return (
          <g key={m.name}>
            <Flow d={`M 260 ${y1} C 310 ${y1}, 330 ${y2}, 380 ${y2}`} on={on(at(i) + 2)} />
            <Head x={381} y={y2} on={on(at(i) + 2)} />
          </g>
        );
      })}
      {MODES.map((m, i) => (
        <Mode key={m.name} m={m} i={i} x={20} y={modeY(i)} w={240} h={66} on={on} />
      ))}
      {MODES.map((m, i) => (
        <Row key={m.name} m={m} i={i} x={386} y={rowY(i)} w={224} on={on} />
      ))}
    </Svg>
  );
}

function Narrow({ on }) {
  const modeY = (i) => 10 + i * 72;
  const fleetY = 236;
  const rowY = (i) => fleetY + 54 + i * 48;
  return (
    <Svg viewBox="0 0 340 450">
      <Fleet x={30} y={fleetY} w={300} h={204} on={on} />
      {MODES.map((m, i) => {
        const rx = 24 - i * 6;
        const y1 = modeY(i) + 33;
        const y2 = rowY(i) + 20;
        return (
          <g key={m.name}>
            <Flow d={`M 30 ${y1} H ${rx} V ${y2} H 50`} on={on(at(i) + 2)} />
            <Head x={51} y={y2} on={on(at(i) + 2)} />
          </g>
        );
      })}
      {MODES.map((m, i) => (
        <Mode key={m.name} m={m} i={i} x={30} y={modeY(i)} w={300} h={62} on={on} />
      ))}
      {MODES.map((m, i) => (
        <Row key={m.name} m={m} i={i} x={52} y={rowY(i)} w={264} on={on} />
      ))}
    </Svg>
  );
}

function Drawing({ narrow }) {
  const [, on] = usePhase(LAST, 500);
  return narrow ? <Narrow on={on} /> : <Wide on={on} />;
}

// ModesFlow: connect, adopt and provision each bring a cluster into the same
// fleet, as one SpokeCluster each.
export default function ModesFlow() {
  return (
    <Figure label="Three ways into one fleet. Connect reaches a cluster that runs elsewhere, with a kubeconfig or a credential provider: partner-apac joins this way. Adopt takes over an existing cluster while its workloads keep running: legacy-us-east-1. Provision creates a new cluster through Cluster API, Crossplane or Terraform: prod-ap-southeast-1. Each ends up as one SpokeCluster in the fleet on acme-hub.">
      {(narrow) => <Drawing narrow={narrow} />}
    </Figure>
  );
}

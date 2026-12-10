import React from 'react';
import clsx from 'clsx';
import { Card, Figure, Flow, Head, Label, Pill, Svg, usePhase } from './Figure';

// WAVES of production-rollout, each with the phases at which its clusters
// start updating and are healthy on the new revision.
const WAVES = [
  { stage: 'Canary', clusters: ['canary-us-west-2'], reach: 1, update: 2, done: 3 },
  { stage: 'Staging', clusters: ['staging-us-east-1'], reach: 4, update: 5, done: 6 },
  { stage: 'Production', clusters: ['prod-us-east-1', 'prod-eu-west-1'], reach: 10, update: 11, done: 12 },
];
const GATE = { reach: 7, soaked: 8, approved: 9 };
const LAST = 12;

function Cluster({ name, w, x, y, h, wave, k, narrow, on }) {
  const state = on(wave.done) ? 'ok' : on(wave.update) ? 'wait' : '';
  const label = { ok: 'Healthy', wait: 'Updating', '': 'Waiting' }[state];
  const delay = { transitionDelay: `${k * 120}ms` };
  return (
    <Card x={x} y={y} w={w} h={h} className={clsx({ okline: state === 'ok', accent: state === 'wait' })} r={8} style={delay}>
      <Label x={x + 10} y={y + 17} kind="strong small">
        {name}
      </Label>
      <Label x={x + 10} y={y + 31} kind={on(wave.done) ? 'accent' : 'muted'}>
        {on(wave.done) ? 'v2.4.0' : 'v2.3.0'}
      </Label>
      <Pill x={narrow ? x + w - 82 : x + 10} y={narrow ? y + 13 : y + 38} state={state} label={label} width={72} />
    </Card>
  );
}

function Gate({ x, y, w, h, narrow, on }) {
  const soak = on(GATE.soaked) ? ['ok', 'Soaked'] : on(GATE.reach) ? ['wait', 'Soak 12h'] : ['', 'Soak'];
  const approval = on(GATE.approved) ? ['ok', 'Approved'] : on(GATE.soaked) ? ['wait', 'Approval'] : ['', 'Approval'];
  const pills = narrow
    ? [
        [x + 10, y + 13],
        [x + 92, y + 13],
      ]
    : [
        [x + 6, y + 30],
        [x + 6, y + 54],
      ];
  return (
    <Card x={x} y={y} w={w} h={h} className={clsx({ accent: on(GATE.reach) && !on(GATE.approved) })} r={8}>
      {!narrow && (
        <Label x={x + 8} y={y + 18} kind="muted">
          gate
        </Label>
      )}
      <Pill x={pills[0][0]} y={pills[0][1]} state={soak[0]} label={soak[1]} width={72} />
      <Pill x={pills[1][0]} y={pills[1][1]} state={approval[0]} label={approval[1]} width={72} />
      {narrow && (
        <Label x={x + 176} y={y + 25} kind="muted">
          platform team
        </Label>
      )}
    </Card>
  );
}

function Source({ x, y, w, h, narrow }) {
  return (
    <Card x={x} y={y} w={w} h={h} className="accent" r={10}>
      <Label x={x + 10} y={y + 20} kind="strong small">
        production-standard
      </Label>
      <Label x={narrow ? x + 128 : x + 10} y={narrow ? y + 20 : y + 35} kind="accent">
        v2.4.0
      </Label>
      <Label x={x + 10} y={narrow ? y + 35 : y + 50} kind="muted">
        production-rollout
      </Label>
    </Card>
  );
}

function Wide({ on }) {
  const cy = 150;
  const col = [150, 290, 515];
  const prodY = (k) => cy - 64 + k * 68;
  return (
    <Svg viewBox="0 0 640 240">
      {['Canary', 'Staging', 'Gate', 'Production'].map((s, i) => (
        <Label key={s} x={[150, 290, 420, 515][i]} y={30} kind="stage">
          {s}
        </Label>
      ))}
      <Flow d={`M 130 ${cy} H 150`} on={on(1)} />
      <Flow d={`M 270 ${cy} H 290`} on={on(4)} />
      <Flow d={`M 410 ${cy} H 420`} on={on(GATE.reach)} />
      {WAVES[2].clusters.map((c, k) => (
        <Flow key={c} d={`M 504 ${cy} C 510 ${cy}, 510 ${prodY(k) + 30}, 515 ${prodY(k) + 30}`} on={on(WAVES[2].reach)} />
      ))}
      <Source x={10} y={120} w={120} h={60} />
      <Cluster name={WAVES[0].clusters[0]} wave={WAVES[0]} k={0} x={col[0]} y={cy - 30} w={120} h={60} on={on} />
      <Cluster name={WAVES[1].clusters[0]} wave={WAVES[1]} k={0} x={col[1]} y={cy - 30} w={120} h={60} on={on} />
      <Gate x={420} y={cy - 40} w={84} h={80} on={on} />
      {WAVES[2].clusters.map((c, k) => (
        <Cluster key={c} name={c} wave={WAVES[2]} k={k} x={col[2]} y={prodY(k)} w={120} h={60} on={on} />
      ))}
    </Svg>
  );
}

function Narrow({ on }) {
  const x = 44;
  const w = 286;
  const rows = [
    { stage: 'Canary', y: 86 },
    { stage: 'Staging', y: 158 },
    { stage: 'Gate', y: 230 },
    { stage: 'Production', y: 302 },
  ];
  const prodY = (k) => 302 + k * 50;
  const mid = (y) => y + 22;
  return (
    <Svg viewBox="0 0 340 410">
      {rows.map((r) => (
        <Label key={r.stage} x={x} y={r.y - 8} kind="stage">
          {r.stage}
        </Label>
      ))}
      <Flow d={`M 24 56 V ${mid(86)} H ${x}`} on={on(1)} />
      <Flow d={`M 24 ${mid(86)} V ${mid(158)} H ${x}`} on={on(4)} />
      <Flow d={`M 24 ${mid(158)} V ${mid(230)} H ${x}`} on={on(GATE.reach)} />
      {WAVES[2].clusters.map((c, k) => (
        <Flow key={c} d={`M 24 ${mid(230)} V ${mid(prodY(k))} H ${x}`} on={on(WAVES[2].reach)} />
      ))}
      {[mid(86), mid(158), mid(230)].map((y, i) => (
        <Head key={y} x={x} y={y} on={on([1, 4, GATE.reach][i])} />
      ))}
      <Source x={10} y={10} w={320} h={46} narrow />
      <Cluster name={WAVES[0].clusters[0]} wave={WAVES[0]} k={0} x={x} y={86} w={w} h={44} narrow on={on} />
      <Cluster name={WAVES[1].clusters[0]} wave={WAVES[1]} k={0} x={x} y={158} w={w} h={44} narrow on={on} />
      <Gate x={x} y={230} w={w} h={44} narrow on={on} />
      {WAVES[2].clusters.map((c, k) => (
        <Cluster key={c} name={c} wave={WAVES[2]} k={k} x={x} y={prodY(k)} w={w} h={44} narrow on={on} />
      ))}
    </Svg>
  );
}

function Drawing({ narrow }) {
  const [, on] = usePhase(LAST, 520);
  return narrow ? <Narrow on={on} /> : <Wide on={on} />;
}

// RolloutWaves: revision v2.4.0 of production-standard moves through
// production-rollout: canary, then staging, then a soak and an approval, then
// production.
export default function RolloutWaves() {
  return (
    <Figure label="The production-rollout strategy moves revision v2.4.0 of the production-standard blueprint across the fleet in waves. First canary-us-west-2 updates from v2.3.0 and turns healthy, then staging-us-east-1. The rollout then waits for twelve healthy hours in staging and waits for the platform team's approval. Once approved, prod-us-east-1 and prod-eu-west-1 update and turn healthy. The rollout does not touch the partner cluster, partner-apac.">
      {(narrow) => <Drawing narrow={narrow} />}
    </Figure>
  );
}

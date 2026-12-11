import React from 'react';
import clsx from 'clsx';
import { Card, Figure, FLEET, Flow, Label, PLANES, Svg, usePhase } from './Figure';

const LAST = 10;

// Spoke is one cluster of the fleet: it joins, turns Connected, and then the
// blueprint's planes land on it one by one, networking at the bottom.
function Spoke({ c, i, x, y, w, on }) {
  const joined = on(i + 1);
  return (
    <g className={clsx('dg-component', { on: joined })} style={{ transitionDelay: joined ? '0.25s' : '0s' }}>
      <Card x={x} y={y} w={w} h={46} className={clsx({ okline: on(i + 2) })}>
        <circle className={clsx('dg-dot', { ok: on(i + 2) })} cx={x + 16} cy={y + 17} r="4" />
        <Label x={x + 28} y={y + 21} kind="strong">
          {c.name}
        </Label>
        <Label x={x + 28} y={y + 36} kind="muted">
          {`${c.platform} · connect`}
        </Label>
        {c.blueprint && PLANES.map((p, k) => (
          <rect
            key={p.name}
            className={clsx('dg-layer dg-plane', p.cls, { on: on(7 + k) })}
            x={x + w - 76}
            y={y + 32 - k * 10}
            width="62"
            height="8"
            rx="3"
            style={{ transitionDelay: `${i * 70}ms` }}
          />
        ))}
      </Card>
    </g>
  );
}

// Hub is acme-hub with the blueprint it sends: its planes light up as they
// land on the fleet.
function Hub({ x, y, w, h, narrow, on }) {
  const chipW = narrow ? 96 : w - 32;
  return (
    <Card x={x} y={y} w={w} h={h} className={clsx({ accent: on(LAST) })} r={12}>
      <Label x={x + 16} y={y + 24} kind="title">
        acme-hub
      </Label>
      <Label x={x + 16} y={y + 40} kind="muted">
        hub cluster · vela-system
      </Label>
      <Label x={x + 16} y={y + 64} kind="strong">
        production-standard
      </Label>
      <Label x={narrow ? x + 158 : x + 16} y={narrow ? y + 64 : y + 78} kind="accent">
        blueprint v2.4.0
      </Label>
      {PLANES.map((p, k) => {
        const cx = narrow ? x + 16 + k * 100 : x + 16;
        const cy = narrow ? y + 78 : y + 90 + k * 22;
        return (
          <g key={p.name}>
            <rect className={clsx('dg-slot on', { new: on(7 + k) })} x={cx} y={cy} width={chipW} height="18" rx="6" />
            <rect className={clsx('dg-plane', p.cls)} x={cx + 6} y={cy + 5} width="8" height="8" rx="2" />
            <Label x={cx + 20} y={cy + 12.5} kind="small">
              {p.name}
            </Label>
          </g>
        );
      })}
    </Card>
  );
}

function Wide({ on }) {
  const x = 330;
  const w = 290;
  return (
    <Svg viewBox="0 0 640 300">
      {FLEET.map((c, i) => {
        const y = 8 + i * 58;
        return <Flow key={c.name} d={`M 220 150 C 275 150, 275 ${y + 23}, ${x} ${y + 23}`} on={on(i + 1)} />;
      })}
      <Hub x={20} y={70} w={200} h={160} on={on} />
      {FLEET.map((c, i) => (
        <Spoke key={c.name} c={c} i={i} x={x} y={8 + i * 58} w={w} on={on} />
      ))}
    </Svg>
  );
}

function Narrow({ on }) {
  const x = 40;
  const w = 290;
  return (
    <Svg viewBox="0 0 340 432">
      {FLEET.map((c, i) => {
        const y = 156 + i * 54;
        return <Flow key={c.name} d={`M 22 118 V ${y + 23} H ${x}`} on={on(i + 1)} />;
      })}
      <Hub x={10} y={10} w={320} h={108} narrow on={on} />
      {FLEET.map((c, i) => (
        <Spoke key={c.name} c={c} i={i} x={x} y={156 + i * 54} w={w} on={on} />
      ))}
    </Svg>
  );
}

function Drawing({ narrow }) {
  const [, on] = usePhase(LAST, 520);
  return narrow ? <Narrow on={on} /> : <Wide on={on} />;
}

// FleetPicture: the hub acme-hub, the five Acme Retail clusters joining it one
// by one, and the planes of the production-standard blueprint landing on each
// cluster that follows it.
export default function FleetPicture() {
  return (
    <Figure label="The hub cluster acme-hub with the five Acme Retail clusters: prod-us-east-1, prod-eu-west-1, staging-us-east-1, canary-us-west-2 and partner-apac. Each cluster joins the hub and turns Connected. Then the networking, security and observability planes of the production-standard blueprint, version 2.4.0, land on the four Acme clusters, one layer at a time. partner-apac, which a partner runs, gets no planes.">
      {(narrow) => <Drawing narrow={narrow} />}
    </Figure>
  );
}

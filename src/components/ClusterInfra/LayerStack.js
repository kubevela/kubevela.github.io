import React from 'react';
import clsx from 'clsx';
import { Card, Figure, Flow, Label, Svg, usePhase } from './Figure';

// LAYERS, from the foundation up: each kind builds on the one below it.
const LAYERS = [
  { kind: 'SpokeCluster', what: "the hub's handle for one cluster", example: 'prod-us-east-1 · connect' },
  { kind: 'Cluster', what: 'the record each cluster keeps and reconciles itself', example: 'prod-us-east-1, on the spoke' },
  { kind: 'ClusterPlane', what: 'a layer of infrastructure that one team owns', example: 'networking · security · observability' },
  { kind: 'ClusterBlueprint', what: 'planes composed into one immutable revision', example: 'production-standard v2.4.0' },
  { kind: 'ClusterRolloutStrategy', what: 'moves a revision across the fleet in waves', example: 'production-rollout' },
];
const LAST = 6;

function Layer({ l, i, x, y, w, h, narrow, on }) {
  return (
    <g className={clsx('dg-component', { on: on(i + 1) })}>
      <Card x={x} y={y} w={w} h={h} className={clsx({ accent: on(i + 1) && !on(i + 2) && i < 4 })}>
        <rect className={`dg-type k${i}`} x={x + 14} y={y + 12} width="12" height="12" rx="3" />
        <Label x={x + 34} y={y + 22} kind="title">
          {l.kind}
        </Label>
        {narrow ? (
          <>
            <Label x={x + 14} y={y + 40} kind="muted">
              {l.what}
            </Label>
            <Label x={x + 14} y={y + 55} kind="accent">
              {l.example}
            </Label>
          </>
        ) : (
          <>
            <Label x={x + 34} y={y + 37} kind="muted">
              {l.what}
            </Label>
            <rect className="dg-block" x={x + w - 236} y={y + 12} width="222" height="22" rx="6" />
            <Label x={x + w - 226} y={y + 27} kind="small">
              {l.example}
            </Label>
          </>
        )}
      </Card>
    </g>
  );
}

function Drawing({ narrow }) {
  const [, on] = usePhase(LAST, 650);
  const g = narrow ? { w: 340, x: 10, bw: 320, h: 64, gap: 8 } : { w: 640, x: 20, bw: 600, h: 46, gap: 10 };
  const top = 10;
  const y = (i) => top + (LAYERS.length - 1 - i) * (g.h + g.gap);
  const H = top * 2 + LAYERS.length * (g.h + g.gap) - g.gap;
  const railX = g.x + 20;
  return (
    <Svg viewBox={`0 0 ${g.w} ${H}`}>
      {LAYERS.slice(1).map((l, k) => {
        // A short link between each layer and the one below it.
        const i = k + 1;
        return (
          <Flow
            key={l.kind}
            d={`M ${railX} ${y(i) + g.h} V ${y(i - 1)}`}
            on={on(LAST)}
            track={false}
          />
        );
      })}
      {LAYERS.map((l, i) => (
        <Layer key={l.kind} l={l} i={i} x={g.x} y={y(i)} w={g.bw} h={g.h} narrow={narrow} on={on} />
      ))}
    </Svg>
  );
}

// LayerStack: the Cluster Infrastructure kinds stack up from SpokeCluster to
// ClusterRolloutStrategy, each building on the one below.
export default function LayerStack() {
  return (
    <Figure label="Five layers stack up from the bottom. SpokeCluster, the hub's handle for one cluster. Cluster, the record each cluster keeps and reconciles itself. ClusterPlane, a layer of infrastructure that one team owns, such as networking, security or observability. ClusterBlueprint, planes composed into one immutable revision, such as production-standard v2.4.0. ClusterRolloutStrategy, which moves a revision across the fleet in waves, such as production-rollout.">
      {(narrow) => <Drawing narrow={narrow} />}
    </Figure>
  );
}

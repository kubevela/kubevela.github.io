import React from 'react';
import clsx from 'clsx';
import { Card, Figure, Flow, Head, Label, Pill, Svg, usePhase } from './Figure';

const LAST = 9;
// Phases: the request goes client -> hub API server (1) -> Cluster Gateway
// (2) -> credential provider (3) -> AWS (4); AWS answers (5) and the provider
// hands the gateway a short-lived token (6); the gateway calls the spoke (7),
// which answers (8), and the answer streams back to the client (9).

function Node({ x, y, w, h, title, sub, ok, accent, dot, small }) {
  return (
    <Card x={x} y={y} w={w} h={h} className={clsx({ okline: ok, accent: accent && !ok })} r={10}>
      <Label x={x + 12} y={y + h / 2 - 2} kind={small ? 'title sm' : 'title'}>
        {title}
      </Label>
      <Label x={x + 12} y={y + h / 2 + 14} kind="muted">
        {sub}
      </Label>
      {dot && <circle className={clsx('dg-dot', { ok })} cx={x + w - 14} cy={y + 14} r="4" />}
    </Card>
  );
}

// Hop is one leg of the path: a line and its arrowhead.
function Hop({ d, x, y, dir, on, kind }) {
  return (
    <>
      <Flow d={d} on={on} kind={kind} />
      <Head x={x} y={y} dir={dir} on={on} kind={kind} />
    </>
  );
}

function Wide({ on }) {
  const top = 34;
  const h = 56;
  const f = top + 20;
  const r = top + 38;
  return (
    <Svg viewBox="0 0 640 250">
      <rect className="dg-zone" x="2" y="4" width="490" height="242" rx="14" />
      <rect className="dg-zone plain" x="500" y="4" width="138" height="242" rx="14" />
      <Label x={14} y={22} kind="stage">
        acme-hub · 111122223333
      </Label>
      <Label x={512} y={22} kind="stage">
        444455556666
      </Label>

      <Hop d={`M 138 ${f} H 172`} x={172} y={f} on={on(1)} />
      <Hop d={`M 300 ${f} H 334`} x={334} y={f} on={on(2)} />
      <Hop d={`M 390 ${top + h} V 160`} x={390} y={160} dir="down" on={on(3)} />
      <Hop d="M 485 180 H 506" x={506} y={180} on={on(4)} />
      <Hop d="M 506 198 H 485" x={485} y={198} dir="left" on={on(5)} kind="return" />
      <Hop d={`M 410 160 V ${top + h}`} x={410} y={top + h} dir="up" on={on(6)} kind="return" />
      <Hop d={`M 462 ${f} H 506`} x={506} y={f} on={on(7)} />
      <Hop d={`M 506 ${r} H 462`} x={462} y={r} dir="left" on={on(8)} kind="return" />
      <Hop d={`M 334 ${r} H 300`} x={300} y={r} dir="left" on={on(9)} kind="return" />
      <Hop d={`M 172 ${r} H 138`} x={138} y={r} dir="left" on={on(9)} kind="return" />

      <Node x={10} y={top} w={128} h={h} title="Client" sub="vela CLI, vela-core" ok={on(9)} />
      <Node x={172} y={top} w={128} h={h} title="Hub API server" sub="authorizes the call" accent={on(1)} />
      <Node x={334} y={top} w={128} h={h} title="Cluster Gateway" sub="vela-system" accent={on(2)} />
      <Node x={315} y={160} w={170} h={h} title="Credential provider" sub="credential-provider-aws" accent={on(3)} ok={on(6)} />
      <Node x={506} y={160} w={124} h={h} title="AWS" sub="STS, EKS" accent={on(4)} ok={on(5)} />
      <Node x={506} y={top} w={124} h={h} title="Spoke API" sub="prod-us-east-1" accent={on(7)} ok={on(8)} dot />
      <g className={clsx('dg-component', { on: on(6) })}>
        <Pill x={418} y={114} state="accent" label="token" width={52} />
      </g>
    </Svg>
  );
}

function Narrow({ on }) {
  const h = 50;
  const ys = { client: 26, hub: 100, gw: 174, spoke: 334 };
  return (
    <Svg viewBox="0 0 340 400">
      <rect className="dg-zone" x="2" y="4" width="336" height="232" rx="14" />
      <rect className="dg-zone plain" x="2" y="244" width="336" height="152" rx="14" />
      <Label x={12} y={18} kind="stage">
        acme-hub · 111122223333
      </Label>
      <Label x={12} y={260} kind="stage">
        444455556666
      </Label>

      <Hop d={`M 80 ${ys.client + h} V ${ys.hub}`} x={80} y={ys.hub} dir="down" on={on(1)} />
      <Hop d={`M 80 ${ys.hub + h} V ${ys.gw}`} x={80} y={ys.gw} dir="down" on={on(2)} />
      <Hop d={`M 170 ${ys.gw + 18} H 196`} x={196} y={ys.gw + 18} on={on(3)} />
      <Hop d="M 253 224 V 278" x={253} y={278} dir="down" on={on(4)} />
      <Hop d="M 273 278 V 224" x={273} y={224} dir="up" on={on(5)} kind="return" />
      <Hop d={`M 196 ${ys.gw + 34} H 170`} x={170} y={ys.gw + 34} dir="left" on={on(6)} kind="return" />
      <Hop d={`M 80 ${ys.gw + h} V ${ys.spoke}`} x={80} y={ys.spoke} dir="down" on={on(7)} />
      <Hop d={`M 100 ${ys.spoke} V ${ys.gw + h}`} x={100} y={ys.gw + h} dir="up" on={on(8)} kind="return" />
      <Hop d={`M 100 ${ys.gw} V ${ys.hub + h}`} x={100} y={ys.hub + h} dir="up" on={on(9)} kind="return" />
      <Hop d={`M 100 ${ys.hub} V ${ys.client + h}`} x={100} y={ys.client + h} dir="up" on={on(9)} kind="return" />

      <Node x={10} y={ys.client} w={160} h={h} title="Client" sub="vela CLI, vela-core" ok={on(9)} />
      <Node x={10} y={ys.hub} w={160} h={h} title="Hub API server" sub="authorizes the call" accent={on(1)} />
      <Node x={10} y={ys.gw} w={160} h={h} title="Cluster Gateway" sub="vela-system" accent={on(2)} />
      <Node x={196} y={ys.gw} w={134} h={h} title="Credential provider" sub="AWS provider" small accent={on(3)} ok={on(6)} />
      <Node x={196} y={278} w={134} h={h} title="AWS" sub="STS, EKS" accent={on(4)} ok={on(5)} />
      <Node x={10} y={ys.spoke} w={160} h={h} title="Spoke API" sub="prod-us-east-1" accent={on(7)} ok={on(8)} dot />
      <g className={clsx('dg-component', { on: on(6) })}>
        <Pill x={112} y={154} state="accent" label="token" width={52} />
      </g>
    </Svg>
  );
}

function Drawing({ narrow }) {
  const [, on] = usePhase(LAST, 560);
  return narrow ? <Narrow on={on} /> : <Wide on={on} />;
}

// RequestPath: one request from a client on acme-hub to prod-us-east-1, through
// the hub API server and Cluster Gateway, with a token from the credential
// provider, and the answer back.
export default function RequestPath() {
  return (
    <Figure label="The path of one request from a client on acme-hub, such as the vela CLI or vela-core, to the cluster prod-us-east-1. The hub API server authorizes the call and forwards it to Cluster Gateway in vela-system. The gateway asks the credential provider, credential-provider-aws, for a credential; the provider gets it from AWS STS and EKS in account 444455556666 and hands back a short-lived token. The gateway calls the spoke's API server with the token, and the answer streams back to the client.">
      {(narrow) => <Drawing narrow={narrow} />}
    </Figure>
  );
}

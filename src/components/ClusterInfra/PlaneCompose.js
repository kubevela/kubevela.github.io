import React from 'react';
import clsx from 'clsx';
import { Card, Figure, Flow, Label, PLANES, Svg, usePhase } from './Figure';

// The planes' versions in revision v2.3.0; the networking team then publishes
// v2.4.0, which revision v2.4.0 of the blueprint picks up.
const VERSIONS = { networking: ['v2.3.1', 'v2.4.0'], security: ['v1.8.0', 'v1.8.0'], observability: ['v3.1.0', 'v3.1.0'] };
const LAST = 9;
// Phases: planes appear (1-3), revision v2.3.0 appears (4) and is composed
// (5) and published (6); networking publishes v2.4.0 and v2.3.0 steps aside
// (7); v2.4.0 is composed (8) and published (9).
const BUMP = 7;

function Plane({ p, k, x, y, w, h, narrow, on }) {
  const bumped = p.name === 'networking' && on(BUMP);
  const version = VERSIONS[p.name][bumped ? 1 : 0];
  return (
    <g className={clsx('dg-component', { on: on(k + 1) })}>
      <Card x={x} y={y} w={w} h={h} className={clsx({ accent: bumped && !on(LAST) })}>
        <rect className={clsx('dg-plane', p.cls)} x={x + 12} y={y + 13} width="11" height="11" rx="3" />
        <Label x={x + 29} y={y + 23} kind={narrow ? 'strong tiny' : 'strong'}>
          {p.name}
        </Label>
        {!narrow && (
          <Label x={x + 12} y={y + 42} kind="muted">
            {p.team}
          </Label>
        )}
        <g key={version} className={clsx({ 'dg-bump': bumped })}>
          <Label x={narrow ? x + 12 : x + w - 12} y={narrow ? y + 42 : y + 23} kind="accent" anchor={narrow ? undefined : 'end'}>
            {version}
          </Label>
        </g>
      </Card>
    </g>
  );
}

// Revision is one published revision of production-standard: three slots,
// one per plane, filled as it is composed, then sealed.
function Revision({ rev, x, y, w, shown, composed, sealed, dim, shift = 0 }) {
  const fresh = rev === 1;
  return (
    <g
      className={clsx('dg-component', { on: shown, 'dg-dim': dim })}
      style={{ transform: shown ? `translateX(${shift}px)` : undefined, transition: 'transform 0.6s cubic-bezier(0.3, 0.7, 0.2, 1), opacity 0.4s ease' }}>
      <Card x={x} y={y} w={w} h={176} className={clsx({ accent: sealed && !dim })} r={12}>
        <Label x={x + 12} y={y + 22} kind="strong">
          production-standard
        </Label>
        <Label x={x + 12} y={y + 38} kind="accent">
          {fresh ? 'v2.4.0' : 'v2.3.0'}
        </Label>
        {PLANES.map((p, k) => {
          const sy = y + 50 + k * 34;
          const isNew = fresh && p.name === 'networking';
          return (
            <g key={p.name}>
              <rect className={clsx('dg-slot', { on: composed, new: composed && isNew })} x={x + 10} y={sy} width={w - 20} height="26" rx="6" />
              <g className={clsx('dg-fade', { on: composed })} style={{ transitionDelay: `${k * 90 + 250}ms` }}>
                <rect className={clsx('dg-plane', p.cls)} x={x + 18} y={sy + 8} width="10" height="10" rx="2.5" />
                <Label x={x + 34} y={sy + 17} kind="small">
                  {`${p.name} ${VERSIONS[p.name][rev]}`}
                </Label>
              </g>
            </g>
          );
        })}
        <g className={clsx('dg-fade', { on: sealed })}>
          <rect className="dg-lock-body" x={x + w - 26} y={y + 27} width="12" height="9" rx="2" />
          <path className="dg-lock" d={`M ${x + w - 23} ${y + 27} v -3 a 3 3 0 0 1 6 0 v 3`} />
          <Label x={x + 12} y={y + 166} kind="muted">
            {dim ? 'kept for rollback' : 'published, immutable'}
          </Label>
        </g>
      </Card>
    </g>
  );
}

function Lines({ ends, onAt, goneAt, on }) {
  return ends.map(([d], k) => (
    <g key={k} className={clsx('dg-carry', { gone: goneAt && on(goneAt) })}>
      <Flow d={d} on={on(onAt)} track={false} />
    </g>
  ));
}

function Wide({ on }) {
  const px = 20;
  const pw = 200;
  const py = (k) => 22 + k * 74;
  const rx = 300;
  const rw = 160;
  const ry = 30;
  const ends = PLANES.map((p, k) => {
    const y1 = py(k) + 30;
    const y2 = ry + 63 + k * 34;
    return [`M ${px + pw} ${y1} C ${px + pw + 40} ${y1}, ${rx - 40} ${y2}, ${rx + 10} ${y2}`];
  });
  return (
    <Svg viewBox="0 0 640 240">
      {PLANES.map((p, k) => (
        <path key={p.name} className="dg-edge" d={ends[k][0]} />
      ))}
      <Lines ends={ends} onAt={5} goneAt={BUMP} on={on} />
      <Lines ends={ends} onAt={8} on={on} />
      {PLANES.map((p, k) => (
        <Plane key={p.name} p={p} k={k} x={px} y={py(k)} w={pw} h={56} on={on} />
      ))}
      <Revision rev={0} x={rx} y={ry} w={rw} shown={on(4)} composed={on(5)} sealed={on(6)} dim={on(BUMP)} shift={on(BUMP) ? 172 : 0} />
      <Revision rev={1} x={rx} y={ry} w={rw} shown={on(8)} composed={on(8)} sealed={on(9)} />
    </Svg>
  );
}

function Narrow({ on }) {
  const pw = 100;
  const px = (k) => 10 + k * 110;
  const py = 10;
  const rx = 10;
  const rw = 154;
  const ry = 112;
  const ends = PLANES.map((p, k) => {
    const x1 = px(k) + pw / 2;
    const y2 = ry + 63 + k * 34;
    const tx = rx + 30 + k * 47;
    return [`M ${x1} ${py + 54} C ${x1} ${py + 80}, ${tx} ${ry - 26}, ${tx} ${ry}`];
  });
  return (
    <Svg viewBox="0 0 340 300">
      {PLANES.map((p, k) => (
        <path key={p.name} className="dg-edge" d={ends[k][0]} />
      ))}
      <Lines ends={ends} onAt={5} goneAt={BUMP} on={on} />
      <Lines ends={ends} onAt={8} on={on} />
      {PLANES.map((p, k) => (
        <Plane key={p.name} p={p} k={k} x={px(k)} y={py} w={pw} h={54} narrow on={on} />
      ))}
      <Revision rev={0} x={rx} y={ry} w={rw} shown={on(4)} composed={on(5)} sealed={on(6)} dim={on(BUMP)} shift={on(BUMP) ? 166 : 0} />
      <Revision rev={1} x={rx} y={ry} w={rw} shown={on(8)} composed={on(8)} sealed={on(9)} />
    </Svg>
  );
}

function Drawing({ narrow }) {
  const [, on] = usePhase(LAST, 620);
  return narrow ? <Narrow on={on} /> : <Wide on={on} />;
}

// PlaneCompose: three teams' planes are composed into blueprint revision
// v2.3.0, which is sealed. When networking publishes a new version, a new
// revision v2.4.0 is composed beside it, and v2.3.0 is kept as it was.
export default function PlaneCompose() {
  return (
    <Figure label="Three team-owned planes, networking v2.3.1, security v1.8.0 and observability v3.1.0, are composed into revision v2.3.0 of the production-standard blueprint, which is then published and immutable. The networking team publishes networking v2.4.0. A new revision, v2.4.0, is composed with networking v2.4.0 and the same security and observability versions. Revision v2.3.0 stays unchanged, kept for rollback.">
      {(narrow) => <Drawing narrow={narrow} />}
    </Figure>
  );
}

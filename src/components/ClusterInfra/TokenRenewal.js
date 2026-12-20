import React from 'react';
import clsx from 'clsx';
import { Figure, Label, Svg, usePhase } from './Figure';

// A token lives 14 minutes; the gateway fetches the next one at 80% of its
// life, so requests switch to the new token before the old one expires.
const LIFE = 14;
const RENEW = 11;
const SPAN = 27;
const LAST = 10;
const TOKENS = [
  { n: 1, from: 0, row: 0 },
  { n: 2, from: RENEW, row: 1 },
  { n: 3, from: 2 * RENEW, row: 0 },
];
const REQUESTS = Array.from({ length: 17 }, (_, i) => 1 + i * 1.5);
const ROW_Y = [36, 70];

function Drawing({ narrow }) {
  const [phase] = usePhase(LAST, 600);
  const now = (phase / LAST) * SPAN;
  const g = narrow ? { w: 340, x0: 24, span: 296 } : { w: 640, x0: 40, span: 570 };
  const x = (m) => g.x0 + (Math.min(m, SPAN) / SPAN) * g.span;
  const inUse = (m) => (m >= 2 * RENEW ? 3 : m >= RENEW ? 2 : 1);
  return (
    <Svg viewBox={`0 0 ${g.w} 172`}>
      {TOKENS.map((t) => {
        const end = t.from + LIFE;
        const shown = now >= t.from;
        const spent = now >= end;
        const y = ROW_Y[t.row];
        const width = x(end) - x(t.from);
        return (
          <g key={t.n} className={clsx('dg-fade', { on: shown })}>
            <rect className={clsx('dg-bar', { spent }, t.row && 'b')} x={x(t.from)} y={y} width={width} height="22" rx="6" />
            <rect
              className={clsx('dg-bar-fill', { spent }, t.row && 'b')}
              x={x(t.from)}
              y={y}
              style={{ width: Math.max(0, x(Math.min(now, end)) - x(t.from)) }}
              height="22"
              rx="6"
            />
            <Label x={x(t.from) + 8} y={y + 15} kind="small">
              {t.n === 1 || narrow ? `token ${t.n}` : `token ${t.n} · fetched at 80%`}
            </Label>
            {end <= SPAN && (
              <g className={clsx('dg-fade', { on: spent })}>
                <Label x={x(end) + 6} y={y + 15} kind="muted">
                  expired
                </Label>
              </g>
            )}
          </g>
        );
      })}
      <Label x={g.x0} y={114} kind="muted">
        requests through Cluster Gateway
      </Label>
      {REQUESTS.map((m) => (
        <circle key={m} className={clsx('dg-req', inUse(m) === 2 ? 't2' : 't1', { on: now >= m })} cx={x(m)} cy={128} r="3.5" />
      ))}
      <path className="dg-edge" d={`M ${g.x0} 146 H ${g.x0 + g.span}`} />
      {[0, 5, 10, 15, 20, 25].map((m) => (
        <g key={m}>
          <line className="dg-tick" x1={x(m)} x2={x(m)} y1={142} y2={150} />
          <Label x={x(m)} y={164} kind="muted" anchor="middle">
            {`${m}m`}
          </Label>
        </g>
      ))}
      <g className="dg-cursor" style={{ transform: `translateX(${x(now) - g.x0}px)` }}>
        <line x1={g.x0} x2={g.x0} y1={30} y2={146} />
        <Label x={g.x0} y={24} kind="accent" anchor="middle">
          now
        </Label>
      </g>
    </Svg>
  );
}

// TokenRenewal: a short-lived token is replaced at 80% of its life, so every
// request uses a valid token and the old one expires unused.
export default function TokenRenewal() {
  return (
    <Figure label="A timeline of Cluster Gateway's tokens for one cluster. Each token lives 14 minutes. At 80% of its life, about 11 minutes, the gateway fetches the next token, and requests switch to it. The old token then expires unused, so no request waits for a new token.">
      {(narrow) => <Drawing narrow={narrow} />}
    </Figure>
  );
}

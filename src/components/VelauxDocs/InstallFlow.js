import React, { useState } from 'react';
import usePlayOnce from '@site/src/components/home/usePlayOnce';
import styles from './styles.module.scss';

const WAYS = {
  addon: {
    button: 'Addon',
    command: ['vela addon enable', 'velaux'],
    first: 'renders',
    owner: ['Application', 'addon-velaux'],
    ownerNote: 'run by KubeVela',
    second: 'applies',
    keep: 'kept on addon disable',
    aria: 'Installing with the addon. vela addon enable velaux renders the addon into the Application addon-velaux in vela-system, and KubeVela applies it: the kubevela-ux ServiceAccount and its RBAC, the velaux-server Deployment and Service, and an Ingress when a domain is set. The VelaUX server keeps its records in the kubevela namespace, which is kept when the addon is disabled.',
  },
  helm: {
    button: 'Helm',
    command: ['helm install velaux', 'kubevela/velaux'],
    first: 'installs',
    owner: ['Helm release', 'velaux'],
    ownerNote: 'run by Helm',
    second: 'applies',
    keep: 'kept on helm uninstall',
    aria: 'Installing with Helm. helm install velaux kubevela/velaux makes the Helm release velaux in vela-system, and Helm applies the same objects as the addon: the kubevela-ux ServiceAccount and its RBAC, the velaux-server Deployment and Service, and an Ingress when a domain is set. The VelaUX server keeps its records in the kubevela namespace, which is kept when the release is uninstalled.',
  },
};

const OBJECTS = [
  { kind: 'ServiceAccount', name: 'kubevela-ux + RBAC' },
  { kind: 'Deployment', name: 'velaux-server' },
  { kind: 'Service', name: 'velaux-server' },
  { kind: 'Ingress', name: 'with domain set', optional: true },
];

const CMD = { x: 16, y: 104, w: 176, h: 70 };
const OWNER = { x: 262, y: 100, w: 160, h: 78 };
const NS = { x: 494, y: 34, w: 262, h: 196 };
const STORE = { x: 494, y: 250, w: 262, h: 64 };
const LAST = 3 + OBJECTS.length + 1;
// The line from the server to its store runs down the right-hand edge.
const RAIL = 774;

function Arrow({ d, shown }) {
  return shown ? <path className={`${styles.flow} ${styles.drawn}`} d={d} markerEnd="url(#vxi-head)" /> : null;
}

function Drawing({ way }) {
  const w = WAYS[way];
  const [ref, phase] = usePlayOnce(LAST, 360);
  const show = (p) => (phase >= p ? styles.shown : styles.hidden);
  const midY = CMD.y + CMD.h / 2;
  const serverY = NS.y + 34 + 40 + 15;
  return (
    <svg ref={ref} className={styles.dg} viewBox="0 0 780 328" role="img" aria-label={w.aria}>
      <defs>
        <marker id="vxi-head" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path className={styles.head} d="M 0 0.5 L 7.5 4 L 0 7.5 Z" />
        </marker>
      </defs>
      {[
        { x: CMD.x + CMD.w / 2, text: 'YOU RUN' },
        { x: OWNER.x + OWNER.w / 2, text: 'OWNED BY' },
        { x: NS.x + NS.w / 2, text: 'IN THE CLUSTER' },
      ].map((h) => (
        <text key={h.text} className={styles.label} x={h.x} y={18} textAnchor="middle">
          {h.text}
        </text>
      ))}

      <rect className={styles.card} x={CMD.x} y={CMD.y} width={CMD.w} height={CMD.h} rx={10} />
      {w.command.map((line, i) => (
        <text key={line} className={styles.chipText} x={CMD.x + 14} y={CMD.y + 30 + i * 20}>
          {i === 0 ? '$ ' : '  '}
          {line}
        </text>
      ))}

      <Arrow shown={phase >= 1} d={`M ${CMD.x + CMD.w + 2} ${midY} H ${OWNER.x - 3}`} />
      <text className={`${styles.flowLabel} ${show(1)}`} x={(CMD.x + CMD.w + OWNER.x) / 2} y={midY - 8} textAnchor="middle">
        {w.first}
      </text>

      <g className={show(2)}>
        <rect className={styles.owner} x={OWNER.x} y={OWNER.y} width={OWNER.w} height={OWNER.h} rx={12} />
        <text className={styles.title} x={OWNER.x + OWNER.w / 2} y={OWNER.y + 28} textAnchor="middle">
          {w.owner[0]}
        </text>
        <text className={styles.chipText} x={OWNER.x + OWNER.w / 2} y={OWNER.y + 47} textAnchor="middle">
          {w.owner[1]}
        </text>
        <text className={styles.note} x={OWNER.x + OWNER.w / 2} y={OWNER.y + 65} textAnchor="middle">
          {w.ownerNote}
        </text>
      </g>

      <Arrow shown={phase >= 3} d={`M ${OWNER.x + OWNER.w + 2} ${midY} H ${NS.x - 3}`} />
      <text className={`${styles.flowLabel} ${show(3)}`} x={(OWNER.x + OWNER.w + NS.x) / 2} y={midY - 8} textAnchor="middle">
        {w.second}
      </text>

      <rect className={styles.group} x={NS.x} y={NS.y} width={NS.w} height={NS.h} rx={12} />
      <text className={styles.title} x={NS.x + 14} y={NS.y + 22}>
        vela-system
      </text>
      {OBJECTS.map((o, i) => (
        <g key={o.kind} className={show(4 + i)}>
          <rect
            className={o.optional ? styles.gone : styles.chip}
            style={o.optional ? { stroke: 'color-mix(in srgb, var(--dg-accent) 55%, transparent)' } : undefined}
            x={NS.x + 12}
            y={NS.y + 34 + i * 40}
            width={NS.w - 24}
            height={30}
            rx={6}
          />
          <text className={styles.chipText} x={NS.x + 24} y={NS.y + 54 + i * 40}>
            {o.kind}
          </text>
          <text className={styles.note} x={NS.x + NS.w - 24} y={NS.y + 54 + i * 40} textAnchor="end">
            {o.name}
          </text>
        </g>
      ))}

      <g className={show(LAST)}>
        <rect className={styles.store} x={STORE.x} y={STORE.y} width={STORE.w} height={STORE.h} rx={12} />
        <text className={styles.title} x={STORE.x + 14} y={STORE.y + 24}>
          kubevela
        </text>
        <text className={styles.note} x={STORE.x + 14} y={STORE.y + 44}>
          VelaUX's records, as ConfigMaps
        </text>
        <text className={styles.keepText} x={STORE.x + STORE.w - 14} y={STORE.y + 24} textAnchor="end">
          {w.keep}
        </text>
        <path
          className={styles.flowSoft}
          d={`M ${NS.x + NS.w - 10} ${serverY} H ${RAIL} V ${STORE.y + STORE.h / 2} H ${STORE.x + STORE.w + 2}`}
        />
        {phase >= LAST && <circle className={styles.pulse} cx={RAIL} cy={(serverY + STORE.y) / 2 + 20} r={4} />}
        <text className={styles.note} x={RAIL - 8} y={STORE.y - 6} textAnchor="end">
          reads and writes
        </text>
      </g>
    </svg>
  );
}

// InstallFlow shows what installing VelaUX makes, as the addon or with Helm:
// the same objects in vela-system, owned by an Application or a Helm release,
// with the records in a namespace of their own that outlives either.
export default function InstallFlow() {
  const [way, setWay] = useState('addon');
  return (
    <figure className={styles.figure}>
      <div className={styles.bar}>
        <span className={styles.segmented} role="group" aria-label="Install with">
          {Object.entries(WAYS).map(([key, w]) => (
            <button key={key} type="button" className={styles.segment} aria-pressed={way === key} onClick={() => setWay(key)}>
              {w.button}
            </button>
          ))}
        </span>
        <span className={styles.hint}>Same objects, same names. Only the owner differs.</span>
      </div>
      <div className={styles.scroll}>
        <Drawing key={way} way={way} />
      </div>
    </figure>
  );
}

import React from 'react';
import clsx from 'clsx';
import Link from '@docusaurus/Link';
import { Figure, FLEET, usePhase } from './Figure';
import styles from './ui.module.scss';

// StatusBadge says whether what a page describes is available today or
// planned.
export function StatusBadge({ status = 'planned', inline = false }) {
  const available = status === 'available';
  return (
    <span className={clsx(styles.badge, available ? styles.available : styles.planned, { [styles.inline]: inline })}>
      {available ? 'Available' : 'Planned'}
    </span>
  );
}

// Hero opens the docs set, inside the content column.
export function Hero({ title, lead, primary, secondary, eyebrow = 'KubeVela Cluster Infrastructure' }) {
  return (
    <section className={styles.hero}>
      <div className={styles.heroInner}>
        {eyebrow && <p className={styles.eyebrow}>{eyebrow}</p>}
        <h1 className={styles.heroTitle}>{title}</h1>
        {lead && <p className={styles.heroLead}>{lead}</p>}
        <div className={styles.heroActions}>
          {primary && (
            <Link className="button button--primary button--lg" to={primary.to}>
              {primary.label}
            </Link>
          )}
          {secondary && (
            <Link className="button button--secondary button--outline button--lg" to={secondary.to}>
              {secondary.label}
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}

// FeatureCards is a grid of cards; a card with a link is one big link.
export function FeatureCards({ cards = [] }) {
  return (
    <div className={styles.cards}>
      {cards.map((c) => {
        const body = (
          <>
            <div className={styles.cardHead}>
              <h3 className={styles.cardTitle}>{c.title}</h3>
              {c.status && <StatusBadge status={c.status} inline />}
            </div>
            {c.text && <p className={styles.cardText}>{c.text}</p>}
            {c.to && (
              <span className={styles.cardArrow} aria-hidden="true">
                Read more →
              </span>
            )}
          </>
        );
        return c.to ? (
          <Link key={c.title} className={styles.card} to={c.to}>
            {body}
          </Link>
        ) : (
          <div key={c.title} className={styles.card}>
            {body}
          </div>
        );
      })}
    </div>
  );
}

const STAGES = [
  { title: 'Connect', text: 'Register clusters, see the whole fleet', status: 'available' },
  { title: 'Dispatch', text: 'Blueprints and planes reconciled on each cluster', status: 'planned' },
  { title: 'Adopt and provision', text: 'Bring in or create clusters', status: 'planned' },
  { title: 'Rollouts, health and drift', text: 'Across the fleet', status: 'planned' },
];

// RoadmapView shows the stages of Cluster Infrastructure, available or
// planned; compact shows them as one strip.
export function RoadmapView({ compact = false }) {
  if (compact) {
    return (
      <ol className={styles.strip} aria-label="Cluster Infrastructure roadmap">
        {STAGES.map((s) => (
          <li key={s.title} className={clsx(styles.seg, { [styles.segOn]: s.status === 'available' })}>
            <span>
              {s.title}
              <span className="sr-only">{s.status === 'available' ? ', available' : ', planned'}</span>
            </span>
          </li>
        ))}
      </ol>
    );
  }
  return (
    <ol className={styles.roadmap} aria-label="Cluster Infrastructure roadmap">
      {STAGES.map((s, i) => (
        <li key={s.title} className={clsx(styles.stage, { [styles.stageOn]: s.status === 'available' })}>
          <div className={styles.stageTop}>
            <span className={styles.stageNum} aria-hidden="true">
              {s.status === 'available' ? '✓' : i + 1}
            </span>
            <StatusBadge status={s.status} inline />
          </div>
          <h3 className={styles.stageTitle}>{s.title}</h3>
          <p className={styles.stageText}>{s.text}</p>
        </li>
      ))}
    </ol>
  );
}

const COMMAND = 'vela cluster spokes list';
const COLUMNS = ['NAME', 'NAMESPACE', 'STATUS', 'VERSION', 'PLATFORM', 'READY', 'NODES', 'CPU%', 'MEM%', 'MODE', 'AUTH'];
// STATUS is the cell shown in the ok color.
const STATUS = COLUMNS.indexOf('STATUS');
// SIZES is the canonical Acme Retail fleet: nodes, CPU%, MEM% and age. Every
// sample output in the docs uses these numbers. The age is not a column of
// vela cluster spokes list; kubectl get spokeclusters shows it.
const SIZES = {
  'prod-us-east-1': [12, 45, 60, '200d'],
  'prod-eu-west-1': [10, 40, 55, '180d'],
  'staging-us-east-1': [4, 25, 35, '120d'],
  'canary-us-west-2': [3, 20, 30, '90d'],
  'partner-apac': [6, 35, 50, '45d'],
};
// The CLI lists clusters by name, like kubectl.
const ROWS = [...FLEET]
  .sort((a, b) => a.name.localeCompare(b.name))
  .map((c) => {
    const [nodes, cpu, mem] = SIZES[c.name];
    const auth = c.platform === 'eks' ? 'provider:aws' : 'kubeconfig';
    return [c.name, 'vela-system', 'Connected', 'v1.33.1', c.platform, nodes, nodes, cpu, mem, 'connect', auth].map(String);
  });
const WIDTHS = COLUMNS.map((h, k) => Math.max(h.length, ...ROWS.map((r) => r[k].length)) + 3);
const pad = (cells, from = 0) => cells.map((v, k) => v.padEnd(WIDTHS[from + k])).join('');

const TYPED = COMMAND.length;
const OUT = TYPED + 6;
const TERM_LAST = OUT + 4 * ROWS.length + 4;

function Terminal() {
  const [phase, on] = usePhase(TERM_LAST, 55);
  const shown = ROWS.filter((_, i) => on(OUT + 4 * (i + 1)));
  const typing = phase < TYPED;
  return (
    <div className={clsx(styles.term)}>
      <div className={styles.termBar} aria-hidden="true">
        <span />
        <span />
        <span />
        <em>acme-hub</em>
      </div>
      <pre className={styles.termBody} aria-hidden="true">
        <span className={styles.prompt}>$ </span>
        <span className={styles.cmd}>{COMMAND.slice(0, Math.min(phase, TYPED))}</span>
        {typing && <span className={styles.caret} />}
        {'\n'}
        {on(OUT) && <span className={clsx(styles.head, styles.row)}>{pad(COLUMNS).trimEnd()}</span>}
        {on(OUT) && '\n'}
        {shown.map((r) => {
          return (
            <span key={r[0]} className={styles.row}>
              {pad(r.slice(0, STATUS))}
              <span className={styles.ok}>{pad([r[STATUS]], STATUS)}</span>
              {pad(r.slice(STATUS + 1), STATUS + 1).trimEnd()}
              {'\n'}
            </span>
          );
        })}
        {on(TERM_LAST) && (
          <>
            <span className={styles.prompt}>$ </span>
            <span className={styles.caret} />
          </>
        )}
      </pre>
    </div>
  );
}

// TerminalDemo types vela cluster spokes list on acme-hub and shows the Acme
// Retail fleet.
export function TerminalDemo() {
  return (
    <Figure
      frameless
      label="A terminal on acme-hub runs vela cluster spokes list. It lists five clusters in the vela-system namespace, all in connect mode on Kubernetes v1.33.1 and Connected. Four are EKS clusters reached through the AWS credential provider: prod-us-east-1 with 12 nodes, prod-eu-west-1 with 10, staging-us-east-1 with 4 and canary-us-west-2 with 3. The fifth, partner-apac, is a GKE cluster with 6 nodes, reached with a kubeconfig.">
      {() => <Terminal />}
    </Figure>
  );
}

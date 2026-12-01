import React, { useState } from 'react';
import { Segmented } from './parts';
import styles from './styles.module.scss';
import own from './RestrictionCheck.module.scss';

// The two example definitions from the page: internal-db is restricted and has a
// two-entry quota; webservice has a quota alone.
const DEFINITIONS = {
  'internal-db': {
    restrict: { glob: 'tenant-*', label: ['team', 'platform'] },
    quota: [{ label: ['tier', 'gold'], warn: 8, limit: 10 }, { warn: 2, limit: 3 }],
  },
  webservice: {
    restrict: null,
    quota: [{ limit: 5 }],
  },
};

// The example namespaces: their labels, whether they opt out of quotas, and how
// many uses of each definition their Applications already hold.
const NAMESPACES = [
  { name: 'tenant-a', labels: { tier: 'gold' }, used: { 'internal-db': 9, webservice: 2 } },
  { name: 'tenant-b', labels: {}, used: { 'internal-db': 3, webservice: 5 } },
  { name: 'ops', labels: { team: 'platform' }, used: { 'internal-db': 1, webservice: 1 } },
  { name: 'tenant-c', labels: {}, exempt: true, used: { 'internal-db': 3, webservice: 6 } },
  { name: 'vela-system', labels: {}, system: true, used: { 'internal-db': 0, webservice: 7 } },
];

const globMatches = (glob, name) => (glob.endsWith('*') ? name.startsWith(glob.slice(0, -1)) : glob === name);
const hasLabel = (ns, label) => !!label && ns.labels[label[0]] === label[1];
const levels = (q) => [q.warn !== undefined && `warn at ${q.warn}`, q.limit !== undefined && `limit ${q.limit}`].filter(Boolean).join(', ');

// who decides whether the namespace may use the definition at all.
function who(def, ns, defName) {
  const r = def.restrict;
  if (!r) {
    return { ok: true, why: 'No namespaces or selector are set, so every namespace may use it. A quota on its own restricts no namespace.' };
  }
  if (globMatches(r.glob, ns.name)) {
    return { ok: true, why: `${ns.name} matches the name glob ${r.glob}.` };
  }
  if (hasLabel(ns, r.label)) {
    return { ok: true, why: `${ns.name} carries the label ${r.label.join('=')}, which the namespaceSelector asks for.` };
  }
  return {
    ok: false,
    why: `${ns.name} matches neither the name glob ${r.glob} nor the label ${r.label.join('=')}. VelaUX leaves ${defName} out of the type picker for an application deploying here.`,
  };
}

// entry picks the quota entry governing the namespace, first match wins.
function entry(def, ns) {
  if (ns.system) {
    return { why: `${ns.name} is the system namespace, which no quota applies to.` };
  }
  for (let i = 0; i < def.quota.length; i++) {
    const q = def.quota[i];
    if (!q.label) {
      const lead = def.quota.length === 1 ? 'The one entry has no matcher, so it applies to every namespace' : `Entry ${i + 1} has no matcher, so it is the default and applies`;
      const skipped = i > 0 ? `${ns.name} doesn't have ${def.quota[i - 1].label.join('=')}, so entry ${i} is passed over. ` : '';
      return { q, why: `${skipped}${lead}: ${levels(q)}.` };
    }
    if (hasLabel(ns, q.label)) {
      return { q, why: `Entry ${i + 1} matches ${ns.name} by its label ${q.label.join('=')}: ${levels(q)}.` };
    }
  }
  return { why: 'No entry matches, so there is no quota here.' };
}

// RestrictionCheck walks one namespace and one definition through the checks KubeVela's Application webhook makes,
// and shows what VelaUX shows for each.
export default function RestrictionCheck() {
  const [defName, setDefName] = useState('internal-db');
  const [nsName, setNsName] = useState('tenant-a');
  const def = DEFINITIONS[defName];
  const ns = NAMESPACES.find((n) => n.name === nsName);
  const used = ns.used[defName];
  const allowed = who(def, ns, defName);
  const governing = entry(def, ns);
  const q = ns.exempt ? undefined : governing.q;

  let state = { badge: styles.badgeOff, text: 'No quota' };
  let next = { badge: styles.badgeOn, text: 'Admitted', why: 'No quota counts against it.' };
  if (ns.exempt) {
    state = { badge: styles.badgeOff, text: 'Exempt' };
    next.why = `${ns.name} carries definition.oam.dev/quota-exempt: "true", which lifts every quota for it.`;
  } else if (q) {
    if (q.limit !== undefined && used > q.limit) {
      state = { badge: own.badgeGone, text: 'Over limit' };
    } else if (q.warn !== undefined && used >= q.warn) {
      state = { badge: styles.badgePart, text: 'At warn level' };
    } else {
      state = { badge: styles.badgeOn, text: 'Within quota' };
    }
    const total = used + 1;
    if (q.limit !== undefined && total > q.limit) {
      next = {
        badge: own.badgeGone,
        text: 'Refused',
        why: `${total} would pass the limit of ${q.limit}: this would exceed the quota for component type "${defName}" in namespace "${ns.name}".`,
      };
    } else if (q.warn !== undefined && total >= q.warn) {
      next = {
        badge: styles.badgePart,
        text: 'Warned',
        why: `${total} reaches the warn level of ${q.warn}, so the deploy goes through and VelaUX shows the warning in "Application deployed, with warnings".`,
      };
    } else {
      next.why = `${total} stays under ${levels(q)}.`;
    }
  }

  const labels = Object.entries(ns.labels).map(([k, v]) => `${k}=${v}`);
  return (
    <figure className={styles.figure}>
      <div className={styles.bar}>
        <span className={styles.hint}>Definition</span>
        <Segmented label="Definition" options={Object.keys(DEFINITIONS).map((d) => [d, d])} value={defName} onChange={setDefName} />
        <span className={styles.hint}>Namespace</span>
        <Segmented label="Namespace" options={NAMESPACES.map((n) => [n.name, n.name])} value={nsName} onChange={setNsName} />
      </div>
      <p className={own.facts}>
        <code>{ns.name}</code>: {labels.length ? `labels ${labels.join(', ')}` : 'no labels'}
        {ns.exempt && ', annotated quota-exempt'}
        {ns.system && ', the system namespace'}; its Applications hold {used} {used === 1 ? 'use' : 'uses'} of <code>{defName}</code>.
      </p>
      <ul className={styles.features} aria-live="polite">
        <li>
          <span className={allowed.ok ? styles.badgeOn : own.badgeGone}>{allowed.ok ? 'Allowed' : 'Refused'}</span>
          <span>
            <span className={own.step}>1. May this namespace use it?</span>
            <br />
            <span className={own.why}>
              {allowed.why}
              {!allowed.ok && ` A deploy is refused: ComponentDefinition "${defName}" is restricted and cannot be used from namespace "${ns.name}".`}
            </span>
          </span>
        </li>
        {allowed.ok && (
          <>
            <li>
              <span className={styles.badgeOff}>{governing.q ? `Entry ${def.quota.indexOf(governing.q) + 1}` : 'None'}</span>
              <span>
                <span className={own.step}>2. Which quota entry governs it?</span>
                <br />
                <span className={own.why}>
                  {governing.why}
                  {ns.exempt && governing.q && ' The quota-exempt annotation lifts it for this namespace.'}
                </span>
              </span>
            </li>
            <li>
              <span className={state.badge}>{state.text}</span>
              <span>
                <span className={own.step}>3. What the Usage dialog shows for {ns.name}</span>
                <br />
                <span className={own.why}>{used} used{q ? `, against ${levels(q)}` : ''}.</span>
              </span>
            </li>
            <li>
              <span className={next.badge}>{next.text}</span>
              <span>
                <span className={own.step}>4. Deploying an application that adds one more</span>
                <br />
                <span className={own.why}>{next.why}</span>
              </span>
            </li>
          </>
        )}
      </ul>
      <figcaption className={styles.caption}>
        Pick a definition and a namespace to see what the Application webhook decides, and what VelaUX shows for it. The namespaces and counts are
        made up for the example.
      </figcaption>
    </figure>
  );
}

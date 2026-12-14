import React, { useState } from 'react';
import { Segmented } from './parts';
import PLANS from './certManagerPlans';
import kit from './styles.module.scss';
import own from './crates.module.scss';

const styles = { ...kit, ...own };

// The entries of cert-manager's metadata.cue, each with the scenario it names.
const ENTRIES = [
  { text: '{name: "fluxcd", version: ">=4.0.0", scenario: "flux"}', group: 'dependencies', scenario: 'flux' },
  { text: '{name: "argocd", version: ">=1.0.0", scenario: "argo"}', group: 'dependencies', scenario: 'argo' },
  { text: '{featureGates: [...], scenario: "namespace-issuers"}', group: 'requirements', scenario: 'namespace-issuers' },
  { text: '{name: "cert-manager-default-issuer", scenario: "namespace-issuers"}', group: 'definitions', scenario: 'namespace-issuers' },
];

// PlanBuilder sets cert-manager's parameters and shows which metadata.cue
// entries apply and the plan vela addon plan prints for them.
export default function PlanBuilder() {
  const [installWith, setInstallWith] = useState('vela');
  const [issuers, setIssuers] = useState('false');
  const holding = new Set([installWith === 'flux' && 'flux', installWith === 'argo' && 'argo', issuers === 'true' && 'namespace-issuers'].filter(Boolean));
  const args = [installWith !== 'vela' && `installWith=${installWith}`, issuers === 'true' && 'namespaceIssuers=true'].filter(Boolean).join(' ');
  return (
    <figure className={styles.figure}>
      <div className={styles.bar}>
        <span className={styles.control}>
          <span className={styles.hint}>installWith</span>
          <Segmented
            label="installWith"
            options={[
              ['vela', 'vela'],
              ['flux', 'flux'],
              ['argo', 'argo'],
            ]}
            value={installWith}
            onChange={setInstallWith}
          />
        </span>
        <span className={styles.control}>
          <span className={styles.hint}>namespaceIssuers</span>
          <Segmented
            label="namespaceIssuers"
            options={[
              ['false', 'false'],
              ['true', 'true'],
            ]}
            value={issuers}
            onChange={setIssuers}
          />
        </span>
      </div>
      <div className={styles.planGrid}>
        <div className={styles.planEntries}>
          <div className={styles.planLabel}>metadata.cue</div>
          {ENTRIES.map((e) => (
            <div key={e.text} className={holding.has(e.scenario) ? styles.entryOn : styles.entryOff}>
              <span className={styles.entryGroup}>{e.group}</span>
              <span className={styles.entryCode}>{e.text}</span>
            </div>
          ))}
        </div>
        <pre className={styles.planTerminal} aria-live="polite">
          <span className={styles.planPrompt}>$ vela addon plan ./cert-manager --offline{args ? ` ${args}` : ''}</span>
          {'\n'}
          {PLANS[`${installWith}/${issuers}`]}
        </pre>
      </div>
      <figcaption className={styles.caption}>
        The output is what vela addon plan printed for each combination. An entry applies when the scenario it names holds; the rest of the addon
        installs either way.
      </figcaption>
    </figure>
  );
}

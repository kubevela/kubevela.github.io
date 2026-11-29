import React from 'react';
import {useHistory, useLocation} from '@docusaurus/router';
import styles from '@site/src/components/AddonVersion/styles.module.css';

// The patch-range picker on a generated definition page: each run of patches that shipped the definition unchanged,
// newest first, with its route relative to this page. `current` is the shown range's.
export default function DefinitionVersions({ranges, current}) {
  const history = useHistory();
  const location = useLocation();
  const go = (href) => history.push(new URL(href, `https://x${location.pathname}`).pathname);
  return (
    <div className={styles.bar}>
      <label className={styles.label} htmlFor="definition-version">Patches</label>
      <select
        id="definition-version"
        className={styles.select}
        value={current}
        disabled={ranges.length < 2}
        onChange={(e) => go(e.target.value)}>
        {ranges.map((r, i) => (
          <option key={r.href} value={r.href}>
            {r.label}
            {i === 0 && ranges.length > 1 ? ' (latest)' : ''}
            {r.issue ? ' · known issue' : ''}
          </option>
        ))}
      </select>
    </div>
  );
}

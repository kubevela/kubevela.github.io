import React from 'react';
import Link from '@docusaurus/Link';
import {useHistory} from '@docusaurus/router';
import {kubevelaList as kubevela} from '@site/src/components/addon-kubevela';
import styles from './styles.module.css';

// The version picker and older-version banner on a generated addon page. `data` is the addon's versions.json:
// the versions that have pages, which KubeVela releases each was for, which registry each is in, and which pages
// each has. `data.latest` is the version the addon's own pages show: its newest verified one, when it has one.
const href = (data, version, page) => {
  const v = data.versions.find((x) => x.version === version);
  const target = v && v.pages.includes(page) ? page : '';
  const base = `/addons/catalog/${data.name}/${version === data.latest ? '' : `${version}/`}`;
  return base + (target ? `${target}/` : '');
};

export default function AddonVersion({data, current, page}) {
  const history = useHistory();
  const v = data.versions.find((x) => x.version === current);
  const isLatest = current === data.latest;
  // An experimental version is named as one only beside a verified latest; when every version is experimental, the
  // older ones are just older.
  const latest = data.versions.find((x) => x.version === data.latest);
  const verifiedLatest = Boolean(latest) && !latest.experimental;
  const flags = (x) => [verifiedLatest && x.experimental && 'experimental', x.deprecated && 'deprecated'].filter(Boolean);
  return (
    <>
      <div className={styles.bar}>
        <label className={styles.label} htmlFor="addon-version">Version</label>
        <select
          id="addon-version"
          className={styles.select}
          value={current}
          onChange={(e) => history.push(href(data, e.target.value, page))}>
          {data.versions.map((x) => (
            <option key={x.version} value={x.version}>
              {x.version}
              {x.version === data.latest ? ' (latest)' : flags(x).length ? ` (${flags(x).join(', ')})` : ''}
              {` · ${kubevela(x.for)}`}
            </option>
          ))}
        </select>
      </div>
      {!isLatest && v && (
        <div className={`alert ${v.deprecated ? 'alert--warning' : 'alert--info'} ${styles.banner}`} role="note">
          {v.deprecated ? (
            <>
              <strong>{data.name} {current} is deprecated.</strong> It was the current
              {verifiedLatest && v.experimental ? ' experimental' : ''} version for {kubevela(v.for)}, which KubeVela
              no longer supports.{' '}
            </>
          ) : verifiedLatest && v.experimental ? (
            <>
              <strong>An experimental version:</strong> {data.name} {current}, in the catalog&apos;s experimental
              registry, for {kubevela(v.for)}.{' '}
            </>
          ) : (
            <>
              <strong>An older version:</strong> {data.name} {current}, for {kubevela(v.for)}.{' '}
            </>
          )}
          The {verifiedLatest && v.experimental ? 'verified' : 'latest'} version is{' '}
          <Link to={href(data, data.latest, page)}>{data.latest}</Link>.
        </div>
      )}
    </>
  );
}

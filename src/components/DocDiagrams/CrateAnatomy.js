import React from 'react';
import { Arrow, Head } from './parts';
import kit from './styles.module.scss';
import own from './crates.module.scss';

const styles = { ...kit, ...own };

// The aws-s3 crate's files, one row each; tier names the tier a row installs as.
const ROWS = [
  { depth: 0, text: 'aws-s3/' },
  { depth: 1, text: '_crate.cue', note: 'name, version, parameters' },
  { depth: 1, text: 'auxiliary/', tier: 'aws-s3-aux' },
  { depth: 1, text: 'v1/' },
  { depth: 2, text: '_version.cue', note: 'apiVersion: "v1"' },
  { depth: 2, text: 'auxiliary/', tier: 'aws-s3-v1-aux' },
  { depth: 2, text: 'definitions/', tier: 'aws-s3-v1-defs' },
  { depth: 3, text: 'bucket.cue' },
  { depth: 1, text: 'v2/' },
  { depth: 2, text: '_version.cue', note: 'apiVersion: "v2"' },
  { depth: 2, text: 'auxiliary/', tier: 'aws-s3-v2-aux' },
  { depth: 2, text: 'definitions/', tier: 'aws-s3-v2-defs' },
  { depth: 3, text: 'bucket.cue' },
];
const TOP = 78;
const ROW = 22;
const rowY = (i) => TOP + i * ROW;
const TIER_X = 318;
const TIER_W = 176;
const DEF_X = 560;
const DEF_W = 190;

// The definition each defs tier installs, and the Application that names it.
const LINES = [
  { defsRow: 6, def: 'aws-s3-v1-bucket', app: 'photos', type: 'aws-s3/v1/bucket', above: true },
  { defsRow: 11, def: 'aws-s3-v2-bucket', app: 'invoices', type: 'aws-s3/v2/bucket' },
];

// CrateAnatomy maps a crate's files to the tiers its Application installs and
// the definitions Applications then name by crate, line and capability.
export default function CrateAnatomy() {
  return (
    <figure className={styles.figure}>
      <div className={styles.scroll}>
        <svg
          className={styles.dg}
          viewBox="0 0 760 420"
          role="img"
          aria-label="The aws-s3 crate's files on the left: auxiliary/ installs as tier aws-s3-aux, v1/auxiliary/ as aws-s3-v1-aux, v1/definitions/ as aws-s3-v1-defs, and the same for v2. The defs tiers install the ComponentDefinitions aws-s3-v1-bucket and aws-s3-v2-bucket in team-a, which Applications name as aws-s3/v1/bucket and aws-s3/v2/bucket.">
          <Head id="ca-head" />
          {[
            [20, 'The crate'],
            [TIER_X, 'crate-aws-s3, in vela-system'],
            [DEF_X, 'In team-a'],
          ].map(([x, t]) => (
            <text key={t} className={styles.label} x={x} y={26}>
              {t}
            </text>
          ))}

          <rect className={styles.card} x={10} y={TOP - 22} width={268} height={ROWS.length * ROW + 14} rx={10} />
          {ROWS.map((r, i) => (
            <g key={i}>
              <text className={r.tier ? styles.title : styles.chipText} x={26 + r.depth * 18} y={rowY(i) + 4}>
                {r.text}
              </text>
              {r.note && (
                <text className={styles.note} x={268} y={rowY(i) + 4} textAnchor="end">
                  {r.note}
                </text>
              )}
            </g>
          ))}

          <rect className={styles.group} x={TIER_X - 12} y={TOP - 22} width={TIER_W + 24} height={ROWS.length * ROW + 14} rx={12} />
          {ROWS.map((r, i) =>
            r.tier ? (
              <g key={r.tier}>
                <Arrow head="ca-head" soft d={`M ${178} ${rowY(i)} H ${TIER_X - 4}`} />
                <rect className={r.tier.endsWith('defs') ? styles.store : styles.owner} x={TIER_X} y={rowY(i) - 10} width={TIER_W} height={20} rx={7} />
                <text className={styles.chipText} x={TIER_X + TIER_W / 2} y={rowY(i) + 4} textAnchor="middle">
                  {r.tier}
                </text>
              </g>
            ) : null,
          )}

          {LINES.map((l) => {
            const y = rowY(l.defsRow);
            const appY = l.above ? y - 70 : y + 70;
            return (
              <g key={l.def}>
                <Arrow head="ca-head" d={`M ${TIER_X + TIER_W + 2} ${y} H ${DEF_X - 6}`} />
                <rect className={styles.store} x={DEF_X} y={y - 22} width={DEF_W} height={44} rx={10} />
                <text className={styles.note} x={DEF_X + DEF_W / 2} y={y - 5} textAnchor="middle">
                  ComponentDefinition
                </text>
                <text className={styles.title} x={DEF_X + DEF_W / 2} y={y + 12} textAnchor="middle">
                  {l.def}
                </text>
                <rect className={styles.card} x={DEF_X} y={appY - 20} width={DEF_W} height={40} rx={10} />
                <text className={styles.note} x={DEF_X + DEF_W / 2} y={appY - 4} textAnchor="middle">
                  Application {l.app}
                </text>
                <text className={styles.chipText} x={DEF_X + DEF_W / 2} y={appY + 12} textAnchor="middle">
                  type: {l.type}
                </text>
                <Arrow head="ca-head" soft d={l.above ? `M ${DEF_X + DEF_W / 2} ${appY + 21} V ${y - 27}` : `M ${DEF_X + DEF_W / 2} ${appY - 21} V ${y + 27}`} />
              </g>
            );
          })}
        </svg>
      </div>
      <figcaption className={styles.caption}>
        Each folder installs as its own tier of the crate's Application, crate-aws-s3. A line's definitions are named crate-line-capability on the
        cluster, and Applications write them crate/line/capability.
      </figcaption>
    </figure>
  );
}

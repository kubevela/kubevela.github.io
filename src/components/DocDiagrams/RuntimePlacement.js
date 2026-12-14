import React from 'react';
import { Arrow, Box, Head } from './parts';
import kit from './styles.module.scss';
import own from './crates.module.scss';

const styles = { ...kit, ...own };

const SPOKES = [
  { name: 'east-1', y: 40, match: true },
  { name: 'east-2', y: 158, match: true },
  { name: 'west-1', y: 276, match: false },
];

// RuntimePlacement shows where an aws-s3 install with runtimeClusters
// region=east puts things: definitions and hub objects on the hub, runtime
// objects on the matching clusters, nothing on the others.
export default function RuntimePlacement() {
  return (
    <figure className={styles.figure}>
      <div className={styles.scroll}>
        <svg
          className={styles.dg}
          viewBox="0 0 760 350"
          role="img"
          aria-label="On the hub, crate-aws-s3 installs the crate; the aws-s3 definitions, the hub object aws-s3-catalog and the Application photos stay there. The runtime objects, the Crossplane provider, functions, XRD, Compositions and EnvironmentConfig, go to east-1 and east-2, which match runtimeClusters region=east. west-1 does not match and gets nothing. photos sends its ObjectBucket to the same clusters with a topology policy.">
          <Head id="rp-head" />
          <rect className={styles.group} x={10} y={20} width={290} height={318} rx={12} />
          <text className={styles.label} x={26} y={44}>
            Hub (local)
          </text>
          <Box x={30} y={60} w={250} h={60} title="crate-aws-s3" lines={['installs every tier of the crate']} kind="owner" />
          <Box x={30} y={136} w={250} h={70} title="Definitions and hub objects" lines={['aws-s3-v1-bucket, aws-s3-v2-bucket', 'ConfigMap aws-s3-catalog, from hub/']} kind="store" />
          <Box x={30} y={222} w={250} h={70} title="Application photos" lines={['type: aws-s3/v1/bucket', 'topology: region=east']} />

          <text className={styles.flowLabel} x={380} y={34} textAnchor="middle">
            runtime objects
          </text>
          <text className={styles.note} x={380} y={50} textAnchor="middle">
            runtimeClusters: region=east
          </text>
          <text className={styles.flowLabel} x={380} y={300} textAnchor="middle">
            ObjectBucket
          </text>
          <text className={styles.note} x={380} y={316} textAnchor="middle">
            the same clusters
          </text>

          {SPOKES.map((s) => (
            <g key={s.name} className={s.match ? undefined : styles.faded}>
              <rect className={s.match ? styles.group : styles.waiting} x={460} y={s.y} width={290} height={s.match ? 100 : 60} rx={12} />
              <text className={styles.label} x={476} y={s.y + 22}>
                {s.name} {s.match ? '(region=east)' : '(region=west)'}
              </text>
              {s.match ? (
                <>
                  <text className={styles.chipText} x={476} y={s.y + 46}>
                    Provider, Functions, XRD
                  </text>
                  <text className={styles.chipText} x={476} y={s.y + 64}>
                    Compositions, EnvironmentConfig
                  </text>
                  <rect className={styles.chip} x={476} y={s.y + 73} width={150} height={20} rx={10} />
                  <text className={styles.chipText} x={551} y={s.y + 87} textAnchor="middle">
                    ObjectBucket photos
                  </text>
                  <Arrow head="rp-head" d={`M 282 90 C 380 90, 380 ${s.y + 50}, 454 ${s.y + 50}`} />
                  <Arrow head="rp-head" soft d={`M 280 ${257} C 390 ${257}, 390 ${s.y + 83}, ${470} ${s.y + 83}`} />
                </>
              ) : (
                <text className={styles.note} x={476} y={s.y + 50}>
                  not selected: no crate objects
                </text>
              )}
            </g>
          ))}
        </svg>
      </div>
      <figcaption className={styles.caption}>
        The crate author decides which objects are hub and which are runtime; the installer decides, with runtimeClusters, which clusters the runtime
        objects go to. Applications send their workloads to the same clusters with a topology policy.
      </figcaption>
    </figure>
  );
}

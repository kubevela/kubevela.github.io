import React, { useState } from 'react';
import usePlayOnce from '@site/src/components/home/usePlayOnce';
import { Arrow, Head, Segmented } from './parts';
import styles from './styles.module.scss';

const CALLERS = [
  ['person', 'Signed-in person'],
  ['key', 'Access key'],
];
const PLACES = [
  ['project', 'In a project'],
  ['platform', 'Outside a project'],
];

const W = 178;
const H = 112;
const Y = 40;
const XS = [8, 216, 424, 632];

// gates are the four checks a call meets, in order, for the caller and place
// chosen: a title, the lines saying what is checked, the refusal if it fails,
// and whether the check applies at all.
function gates(caller, place) {
  const key = caller === 'key';
  const project = place === 'project';
  return [
    {
      title: '1. Who is calling',
      lines: key ? ['the key, then its holder:', 'maker or service account,', 'enabled'] : ['your session token,', 'not ended, you', 'enabled'],
      refused: '401',
    },
    {
      title: '2. VelaUX roles',
      lines: project ? ['your platform roles,', 'project roles here,', 'sets granted here'] : ['your platform roles,', 'sets granted in', 'every project'],
      refused: '403 forbidden',
    },
    {
      title: '3. The key',
      lines: key ? ["its permission sets", 'or rules, and its', 'maker may still do it'] : ['no key:', 'nothing more', 'to check'],
      refused: key ? '403 forbidden' : '',
      skipped: !key,
    },
    {
      title: '4. Kubernetes RBAC',
      lines: project ? ['as you, in groups', 'kubevela:project:<p>', 'kubevela:client'] : ['as you, in groups', 'kubevela:ux:reader', 'kubevela:ux:role:<role>'],
      refused: 'forbidden',
    },
  ];
}

function Drawing({ caller, place }) {
  const [ref, phase] = usePlayOnce(5, 520);
  const list = gates(caller, place);
  const key = caller === 'key';
  const aria =
    `How VelaUX decides a call from ${key ? 'an access key' : 'a signed-in person'} ${place === 'project' ? 'inside a project' : 'outside any project'}. ` +
    `First, who is calling: ${key ? "the key is checked, then the user it acts as, its maker or its service account, who must be enabled" : 'the session token must be valid and the user enabled'}; otherwise 401. ` +
    `Second, VelaUX roles: ${place === 'project' ? "the user's platform roles, their project roles in this project and the permission sets granted to them here" : "the user's platform roles and the permission sets granted to them in every project"} must allow the action; otherwise 403. ` +
    `Third, ${key ? "the key's own permission sets or rules must allow it, and its maker must still be allowed to do it; otherwise 403" : 'there is no key, so nothing more is checked'}. ` +
    `Fourth, VelaUX makes the call on the cluster as the user, in ${place === 'project' ? 'the groups kubevela:project:<project> and kubevela:client' : 'the group kubevela:ux:reader plus kubevela:ux:role:<role> for each platform role'}, so Kubernetes RBAC decides last. Admins act in kubevela:ux:admin.`;
  return (
    <svg ref={ref} className={styles.dg} viewBox="0 0 818 230" role="img" aria-label={aria}>
      <Head id="vxa-head" />
      <text className={styles.label} x={8} y={22}>
        {key ? 'Authorization: Bearer vsk_…' : 'Authorization: Bearer <session token>'}
      </text>
      {list.map((g, i) => {
        const x = XS[i];
        const on = phase >= i + 1;
        const dim = g.skipped ? { opacity: 0.4 } : undefined;
        return (
          <g key={g.title}>
            {i > 0 && phase >= i + 1 && <Arrow head="vxa-head" d={`M ${XS[i - 1] + W + 2} ${Y + H / 2} H ${x - 3}`} />}
            <g className={on ? styles.shown : styles.hidden} style={dim}>
              <rect className={i === 3 ? styles.store : styles.card} x={x} y={Y} width={W} height={H} rx={10} />
              <text className={styles.title} x={x + W / 2} y={Y + 24} textAnchor="middle">
                {g.title}
              </text>
              {g.lines.map((l, j) => (
                <text key={l} className={styles.note} x={x + W / 2} y={Y + 50 + j * 17} textAnchor="middle">
                  {l}
                </text>
              ))}
              {g.refused && (
                <text className={styles.goneText} x={x + W / 2} y={Y + H + 22} textAnchor="middle">
                  else {g.refused}
                </text>
              )}
            </g>
          </g>
        );
      })}
      {phase >= 5 && (
        <text className={`${styles.keepText} ${styles.shown}`} x={409} y={212} textAnchor="middle">
          all four pass: the change is made, as you
        </text>
      )}
    </svg>
  );
}

// AccessCheck shows the checks a VelaUX call meets in order, for a signed-in
// person or an access key, inside a project or outside one.
export default function AccessCheck() {
  const [caller, setCaller] = useState('person');
  const [place, setPlace] = useState('project');
  return (
    <figure className={styles.figure}>
      <div className={styles.bar}>
        <Segmented label="Caller" options={CALLERS} value={caller} onChange={setCaller} />
        <Segmented label="Where" options={PLACES} value={place} onChange={setPlace} />
      </div>
      <div className={styles.scroll}>
        <Drawing key={`${caller}-${place}`} caller={caller} place={place} />
      </div>
      <figcaption className={styles.caption}>
        Each check can only narrow what the one before allowed. Admins act in <code>kubevela:ux:admin</code> on the
        cluster.
      </figcaption>
    </figure>
  );
}

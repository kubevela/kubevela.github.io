import React, { useState } from 'react';
import CodeBlock from '@theme/CodeBlock';
import styles from './styles.module.scss';

// Each option is an addon parameter and a Helm value of the same name. show
// decides whether its field is offered, given the others.
const OPTIONS = [
  { name: 'serviceType', kind: 'select', choices: ['ClusterIP', 'NodePort', 'LoadBalancer'], def: 'ClusterIP' },
  { name: 'nodePort', kind: 'number', def: '30000', show: (v) => v.serviceType === 'NodePort' },
  { name: 'domain', kind: 'text', def: '', placeholder: 'velaux.example.com' },
  { name: 'gatewayDriver', kind: 'select', choices: ['nginx', 'traefik'], def: 'nginx', show: (v) => v.domain },
  { name: 'secretName', kind: 'text', def: '', placeholder: 'velaux-cert', show: (v) => v.domain },
  { name: 'dbType', kind: 'select', choices: ['kubeapi', 'mongodb', 'mysql', 'postgres'], def: 'kubeapi' },
  { name: 'dbURL', kind: 'text', def: '', placeholder: 'mongodb://user:pass@host:27017', show: (v) => v.dbType !== 'kubeapi' },
  { name: 'database', kind: 'text', def: '', placeholder: 'kubevela' },
  { name: 'replicas', kind: 'number', def: '1' },
  { name: 'repo', kind: 'text', def: '', placeholder: 'registry.example.com' },
  { name: 'initAdminSecret', kind: 'text', def: '', placeholder: 'velaux-admin' },
  { name: 'serviceTLS', kind: 'bool', def: false },
  { name: 'enableImpersonation', kind: 'bool', def: true },
  { name: 'sso', kind: 'bool', def: false },
  { name: 'publicURL', kind: 'text', def: '', placeholder: 'https://velaux.example.com', show: (v) => v.sso },
];

const DEFAULTS = Object.fromEntries(OPTIONS.map((o) => [o.name, o.def]));

// shell quotes a value that the shell would otherwise split or expand.
function shell(s) {
  return /^[A-Za-z0-9_.:/@=+-]*$/.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`;
}

// changed lists the options set away from their defaults, among those offered.
function changed(values) {
  return OPTIONS.filter((o) => (!o.show || o.show(values)) && values[o.name] !== o.def && values[o.name] !== '').map((o) => [
    o.name,
    String(values[o.name]),
  ]);
}

function commands(values, action) {
  const set = changed(values);
  const addonVerb = action === 'install' ? 'enable' : 'upgrade';
  // Both read values as Helm's --set does, which splits on commas, so a value
  // carrying one escapes it.
  const pairs = set.map(([k, v]) => shell(`${k}=${v.replace(/,/g, '\\,')}`));
  const addon = [`vela addon ${addonVerb} velaux`, ...pairs].join(' \\\n  ');
  const helmHead =
    action === 'install'
      ? 'helm install velaux kubevela/velaux -n vela-system'
      : 'helm upgrade velaux kubevela/velaux -n vela-system \\\n  --reuse-values';
  const helm = [helmHead, ...pairs.map((p) => `--set ${p}`)].join(' \\\n  ');
  return { addon, helm };
}

function Field({ option, value, onChange }) {
  const id = `vx-opt-${option.name}`;
  if (option.kind === 'bool') {
    return (
      <label className={styles.check} htmlFor={id}>
        <input id={id} type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} />
        <code>{option.name}</code>
      </label>
    );
  }
  return (
    <div className={styles.field}>
      <label htmlFor={id}>
        <code>{option.name}</code>
      </label>
      {option.kind === 'select' ? (
        <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
          {option.choices.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      ) : (
        <input
          id={id}
          type={option.kind}
          min={option.kind === 'number' ? 1 : undefined}
          value={value}
          placeholder={option.placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </div>
  );
}

// OptionsBuilder turns the options a reader picks into the addon command and
// the Helm command that install, or change, the same VelaUX.
export default function OptionsBuilder() {
  const [values, setValues] = useState(DEFAULTS);
  const [action, setAction] = useState('install');
  const { addon, helm } = commands(values, action);
  const offered = OPTIONS.filter((o) => !o.show || o.show(values));
  return (
    <figure className={styles.figure}>
      <div className={styles.bar}>
        <span className={styles.segmented} role="group" aria-label="Command for">
          {[
            ['install', 'Install'],
            ['change', 'Change a running VelaUX'],
          ].map(([key, label]) => (
            <button key={key} type="button" className={styles.segment} aria-pressed={action === key} onClick={() => setAction(key)}>
              {label}
            </button>
          ))}
        </span>
        <button type="button" className={styles.button} onClick={() => setValues(DEFAULTS)}>
          Reset
        </button>
        <span className={styles.hint}>Only options you change are passed; the rest keep their defaults.</span>
      </div>
      <div className={styles.builder}>
        {offered.map((o) => (
          <Field key={o.name} option={o} value={values[o.name]} onChange={(v) => setValues({ ...values, [o.name]: v })} />
        ))}
      </div>
      <div className={styles.commands}>
        <div>
          <strong>Addon</strong>
          <CodeBlock language="shell">{addon}</CodeBlock>
        </div>
        <div>
          <strong>Helm</strong>
          <CodeBlock language="shell">{helm}</CodeBlock>
        </div>
      </div>
    </figure>
  );
}

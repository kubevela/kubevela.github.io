// definition-reference.test.js checks that links to the replaced reference pages are pointed at the generated ones.
// Run it with `node scripts/definition-reference.test.js`.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { rewriteMovedLinks, referenceGuides } = require('./definition-reference');

const cases = [
  ['next, an anchor naming a definition', '[a](/docs/next/end-user/components/references#addon)', '[a](/docs/next/reference/definitions/component/addon/)'],
  ['next, a helm guide section', '[a](/docs/next/end-user/components/references#helm-registries)', '[a](/docs/next/end-user/components/helm-charts/#helm-registries)'],
  ['next, the helm guide limitations', '[a](/docs/next/end-user/components/references#known-limitations-helmchart)', '[a](/docs/next/end-user/components/helm-charts/#known-limitations)'],
  ['a version without the helm guide', '[a](/docs/v1.11/end-user/components/references#multicluster)', '[a](/docs/v1.11/reference/definitions/component/#multicluster)'],
  ['next, an anchor naming none', '[a](/docs/next/end-user/components/references#nope)', '[a](/docs/next/reference/definitions/component/#nope)'],
  ['latest, absolute', '[a](https://kubevela.io/docs/end-user/policies/references#topology)', '[a](/docs/reference/definitions/policy/#topology)'],
  ['a version, trailing slash', '[a](/docs/v1.10/platform-engineers/workflow/cue-actions/)', '[a](/docs/v1.10/reference/providers/)'],
  ['a .md link', '[a](/docs/end-user/workflow/built-in-workflow-defs.md)', '[a](/docs/reference/definitions/workflowstep/)'],
  ['a page that stayed', '[a](/docs/end-user/components/more)', '[a](/docs/end-user/components/more)'],
  ['workflow steps, a version', '[a](/workflow/0.6/reference/built-in-steps#notification)', '[a](/workflow/0.6/reference/definitions/workflowstep/#notification)'],
  ['workflow actions, latest', '[a](/workflow/guides/authoring/cue-actions)', '[a](/workflow/reference/providers/)'],
  ['a version without the generated pages', '[a](/docs/v1.8/end-user/components/references#addon)', '[a](/docs/v1.8/end-user/components/references#addon)'],
  ['a docs path only workflow had', '[a](/docs/reference/built-in-steps)', '[a](/docs/reference/built-in-steps)'],
];

// The site: versions, and the generated pages that say which definitions exist.
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'definition-reference-site-'));
fs.writeFileSync(path.join(root, 'versions.json'), JSON.stringify(['v1.11', 'v1.10', 'v1.8']));
fs.writeFileSync(path.join(root, 'workflow_versions.json'), JSON.stringify(['0.7', '0.6']));
// v1.8 keeps its hand-written pages, so it has no generated ones.
for (const d of [
  'docs/reference/definitions/component',
  'docs/end-user/components',
  'versioned_docs/version-v1.11/reference/definitions/component',
  'versioned_docs/version-v1.11/reference/definitions/policy',
  'versioned_docs/version-v1.11/reference/definitions/workflowstep',
  'versioned_docs/version-v1.10/reference/providers',
  'workflow_versioned_docs/version-0.7/reference/providers',
  'workflow_versioned_docs/version-0.6/reference/definitions/workflowstep',
]) {
  fs.mkdirSync(path.join(root, d), { recursive: true });
}
fs.writeFileSync(path.join(root, 'docs', 'reference', 'definitions', 'component', 'addon.md'), '');
fs.writeFileSync(path.join(root, 'docs', 'end-user', 'components', 'helm-charts.md'), '');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'definition-reference-test-'));
let failed = 0;
try {
  fs.mkdirSync(path.join(dir, 'addon', '1.0.0'), { recursive: true });
  for (const [name, input, want] of cases) {
    const file = path.join(dir, 'addon', '1.0.0', 'index.md');
    fs.writeFileSync(file, input);
    rewriteMovedLinks(dir, root);
    const got = fs.readFileSync(file, 'utf8');
    if (got !== want) {
      failed++;
      console.error(`FAIL ${name}: got ${got}, want ${want}`);
    }
  }
  // A Markdown symlink in the copied pages is left alone, and so is the file it points at.
  const outside = path.join(root, 'outside.md');
  const link = '[a](/docs/next/end-user/components/references#addon)';
  fs.writeFileSync(outside, link);
  fs.symlinkSync(outside, path.join(dir, 'addon', 'linked.md'));
  rewriteMovedLinks(dir, root);
  if (fs.readFileSync(outside, 'utf8') !== link) {
    failed++;
    console.error('FAIL a symlink: the file it points at was rewritten');
  }
  // Only the versions that have the guide send its anchors there.
  const bases = referenceGuides(root)[0].bases.join(',');
  if (bases !== '/docs/next/') {
    failed++;
    console.error(`FAIL guide bases: got ${bases}, want /docs/next/`);
  }
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.rmSync(root, { recursive: true, force: true });
}
console.log(`${cases.length + 2 - failed}/${cases.length + 2} passed`);
process.exit(failed ? 1 : 0);

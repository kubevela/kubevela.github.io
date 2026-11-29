// definition-reference.test.js checks that links to the replaced reference pages are pointed at the generated ones.
// Run it with `node scripts/definition-reference.test.js`.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { rewriteMovedLinks } = require('./definition-reference');

const cases = [
  ['next, with an anchor', '[a](/docs/next/end-user/components/references#addon)', '[a](/docs/next/reference/definitions/component/#addon)'],
  ['latest, absolute', '[a](https://kubevela.io/docs/end-user/policies/references#topology)', '[a](/docs/reference/definitions/policy/#topology)'],
  ['a version, trailing slash', '[a](/docs/v1.10/platform-engineers/workflow/cue-actions/)', '[a](/docs/v1.10/reference/providers/)'],
  ['a .md link', '[a](/docs/end-user/workflow/built-in-workflow-defs.md)', '[a](/docs/reference/definitions/workflowstep/)'],
  ['a page that stayed', '[a](/docs/end-user/components/more)', '[a](/docs/end-user/components/more)'],
];

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'definition-reference-test-'));
let failed = 0;
try {
  fs.mkdirSync(path.join(dir, 'addon', '1.0.0'), { recursive: true });
  for (const [name, input, want] of cases) {
    const file = path.join(dir, 'addon', '1.0.0', 'index.md');
    fs.writeFileSync(file, input);
    rewriteMovedLinks(dir);
    const got = fs.readFileSync(file, 'utf8');
    if (got !== want) {
      failed++;
      console.error(`FAIL ${name}: got ${got}, want ${want}`);
    }
  }
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log(`${cases.length - failed}/${cases.length} passed`);
process.exit(failed ? 1 : 0);

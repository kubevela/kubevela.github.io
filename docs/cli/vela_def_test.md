---
title: vela def test
---

Run CUE definition tests.

### Synopsis

Run the *_test.cue files at PATH, a file or a directory searched recursively; PATH defaults to the current directory.

A test file imports "vela/test" and declares each case with one of its functions: #ComponentRender and #TraitRender check what a definition renders from given parameters and context; #ComponentStatus and #TraitStatus check its health, message and details given the state the cluster reports for the rendered objects; #PolicyRender and #ApplicationPolicyRender render a policy; #AddonRender renders an addon as enabling it would, and #CrateRender a crate as installing it would; #WorkflowStepExec runs a workflow step and #SourceExec resolves a source. A case's definition is the path of its .cue file, relative to the test file, with ".cue" optional; a test file in a crate, or in an addon with inline crates, can name one of their definitions as an Application does, &lt;crate&gt;/&lt;line&gt;/&lt;name&gt;, tested as the crate install stamps it, under its installed name &lt;crate&gt;-&lt;line&gt;-&lt;name&gt;.

Cases are also generated, with no test written for them, and counted in the summary: for each scenario of a conditional addon, that it holds under its example; for each line of a crate (a directory with a _crate.cue, an addon's inline crates among them), that it installs with every definition stamped with its crate identity, under the crate's default parameters or, for a line off by default, under the example its _version.cue gives (example: \{parameter: ..., facts: ...\}); a line off by default with no example fails, as a scenario without one does. Installing a crate never reads a line's example. They cover the addons and crates under PATH, those a case names and the inline crates of an addon a case names, so a crate with no test files is still checked.

A case passes when its expectation subsumes the result. Label cases with @label(...) and select them with the Ginkgo-compatible --label-filter, --focus, --skip and --focus-file. A case marked @pending(reason) is not run, and is counted as pending; --check-pending runs it too, and fails it if it passes, since its marker is then stale.

Definitions are tested as written; --upgrade first applies every rewrite of KubeVela's CUE upgrader, to see whether it would rescue one. A case marked @upgrade(reason=...) is a known dependency on the upgrader: if it fails as written it is retried upgraded and counted as upgraded, and if it passes as written it fails until the marker is removed.

A crate line naming a definition module as its source (source: \{name, version, registry?\} in its _version.cue, or a line under modules in an addon's crates/_imports.cue) is fetched from the crate registries of the current cluster, the one registry access these cases need; --offline fetches none, and a crate or addon naming a module then fails to load, naming it.

Render, status, policy, addon and crate cases contact no cluster otherwise. Step and source cases run against a local API server with no controllers, started on first use and stopped on exit: its etcd and kube-apiserver binaries come from --envtest-assets or KUBEBUILDER_ASSETS, and its CRDs from --crds or, by default, the vela-core chart found above the test files.

```
vela def test [PATH] [flags]
```

### Examples

```
# Run every definition test under ./definitions
> vela def test ./definitions
# Every line of a crate, and its own tests
> vela def test ./crates/kit
# List passing cases too
> vela def test ./definitions -v
# Machine-readable results
> vela def test ./definitions --json
# Status tests that are not labelled slow, or one case by line
> vela def test --label-filter 'status && !slow'
> vela def test --focus-file webservice_test.cue:12
# Step and source cases, with envtest's binaries installed by setup-envtest
> vela def test ./workflowsteps --envtest-assets "$(setup-envtest use -p path)"
```

### Options

```
      --check-pending            run @pending cases too, and fail any that now pass, since their marker is stale
      --crds stringArray         CRD file or directory to install for step and source cases (default: the vela-core chart's, when found); repeatable
      --envtest-assets string    directory holding etcd and kube-apiserver for step and source cases (default: KUBEBUILDER_ASSETS)
      --fail-on-pending          fail if any selected case is @pending
      --fail-on-upgrade          fail @upgrade cases that fail as written, instead of retrying them upgraded
      --focus stringArray        run only cases whose full text ('<file> <definition> / <case>') matches this regexp; repeatable
      --focus-file stringArray   run only cases in files matching this regexp, optionally with lines: file:12, file:3,9 or file:1-20; repeatable
  -h, --help                     help for test
      --json                     print results as JSON
      --label-filter string      run only cases whose labels match this Ginkgo label query, e.g. 'status && !slow'
      --offline                  fetch no definition modules; a crate or addon whose line names one fails to load
      --skip stringArray         skip cases whose full text matches this regexp; repeatable
      --upgrade                  run definitions through KubeVela's CUE upgrader, with every rewrite pass on, instead of testing them as written
  -v, --verbose                  list passing cases as well as failures
```

### Options inherited from parent commands

```
  -V, --verbosity Level   number for the log level verbosity
  -y, --yes               Assume yes for all user prompts
```

### SEE ALSO

* [vela def](vela_def.md)	 - Manage definitions.

#### Go Back to [CLI Commands](vela.md) Homepage.


###### Auto generated by [spf13/cobra script in KubeVela](https://github.com/kubevela/kubevela/tree/master/hack/docgen).

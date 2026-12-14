---
title: Conditional Addons
---

import PlanBuilder from '@site/src/components/DocDiagrams/PlanBuilder';
import UpgradeKeepsInUse from '@site/src/components/DocDiagrams/UpgradeKeepsInUse';
import PendingDefinitions from '@site/src/components/DocDiagrams/PendingDefinitions';

What an addon installs often depends on how it is enabled. Crossplane 1 and Crossplane 2 need different definitions, cert-manager's default issuer only makes sense when namespaces name their own issuers, and an addon installed with Flux needs the fluxcd addon while one installed with Argo CD needs argocd. Until now only `template.cue` and `resources/` could see the parameters, so everything else an addon declared applied every time.

An optional `metadata.cue`, beside `metadata.yaml`, fixes that. It names the addon's **scenarios**, each a way the addon can be enabled, and lets a dependency, a system requirement, a definition or a crate's API line say which scenarios it applies in. Every scenario is evaluated once, after the parameters are validated and before anything touches the cluster, so `vela addon plan` and VelaUX can show what an enable will do before it happens.

This page covers the file, the entries it holds, the `upgrades` rules, the commands that show the plan, and what happens to definitions an upgrade stops selecting.

:::note
KubeVela v1.12 and later. It builds on [Make Your Own Addon](./intro.md) and [The Addon Application](./addon-cue.md); crates themselves are covered in [Crates](../crate/intro.md).
:::

## A first look

cert-manager's `metadata.cue` is short enough to read in one go:

```cue
// metadata.cue
scenarios: {
	flux: {label: "Installed with Flux", when: parameter.chartInstall && parameter.installWith == "flux", example: parameter: installWith: "flux"}
	argo: {label: "Installed with Argo CD", when: parameter.chartInstall && parameter.installWith == "argo", example: parameter: installWith: "argo"}
	"namespace-issuers": {
		label:       "A default issuer per namespace"
		description: "A namespace names its issuer in an annotation, and the certificate trait uses it"
		when:        parameter.namespaceIssuers
		example: parameter: namespaceIssuers: true
	}
}

dependencies: [
	{name: "fluxcd", version: ">=4.0.0", scenario: "flux"},
	{name: "argocd", version: ">=1.0.0", scenario: "argo"},
]

// The default issuer is a global Application-scoped policy, which vela-core runs only with both gates on.
requirements: [{featureGates: ["EnableApplicationScopedPolicies", "EnableGlobalPolicies"], scenario: "namespace-issuers"}]

definitions: [{name: "cert-manager-default-issuer", scenario: "namespace-issuers"}]

upgrades: {
	version: parameter.version
	chart: {repo: "https://charts.jetstack.io", name: "cert-manager"}
	defaults: {downgrade: "deny", patchDowngrade: "deny"}
}
```

Planned with its defaults, nothing conditional applies:

```shell
$ vela addon plan ./cert-manager --offline
Plan for cert-manager 3.0.0
  Scenarios     none hold; not: argo, flux, namespace-issuers
  Requirements  vela >=1.12.0, kubernetes >=1.33.0
  Definitions   none apply; left out: cert-manager-default-issuer
```

With `namespaceIssuers=true installWith=argo`, the issuer definition, its feature gates and the argocd dependency all come in:

```shell
$ vela addon plan ./cert-manager --offline namespaceIssuers=true installWith=argo
Plan for cert-manager 3.0.0
  Scenarios     argo (Installed with Argo CD), namespace-issuers (A default issuer per namespace); not: flux
  Requirements  vela >=1.12.0, kubernetes >=1.33.0, feature gates EnableApplicationScopedPolicies EnableGlobalPolicies (A default issuer per namespace)
  Dependencies  argocd >=1.0.0 (Installed with Argo CD)
  Definitions   all apply
```

Try the combinations. Each output is what `vela addon plan` printed for it:

<PlanBuilder />

## `metadata.cue` beside `metadata.yaml`

The two files merge. `metadata.yaml` keeps everything it held before; `metadata.cue` adds the scenarios and the entries that name them.

| File | Holds | Read by |
| --- | --- | --- |
| `metadata.yaml` | `name`, `version`, `description`, `icon`, `url`, `tags`, `deployTo`, `invisible`, unconditional `dependencies`, and the `system.vela`, `system.kubernetes` and `system.featureGates` floors | Every KubeVela version |
| `metadata.cue` (optional) | `scenarios`, conditional `dependencies`, `requirements`, `definitions`, `crates`, `upgrades` | KubeVela v1.12 and later; older versions skip the file |

`metadata.cue`'s dependencies are added to `metadata.yaml`'s, and its `requirements` are checked on top of the floors. An entry in `metadata.cue` with no `scenario` always applies, but anything unconditional reads better in `metadata.yaml`, where every reader sees it.

### Set the floor to v1.12

An older KubeVela skips `metadata.cue` entirely and would install every definition and line the addon ships. Set `system.vela: ">=1.12.0"` in `metadata.yaml` so older versions refuse the addon with the usual version message instead. `vela addon package` refuses an addon with a `metadata.cue` and a lower floor:

```shell
$ vela addon package ./cert-manager --offline
Error: fail to package /home/me/catalog/addons/cert-manager: addon cert-manager fails its lint:
  metadata.yaml: system.vela: an addon with metadata.cue needs vela >=1.12.0, since older KubeVela skips metadata.cue; found >=1.10.0
```

### What the file refuses

`metadata.cue` is parsed, not run. Only a scenario's `when` and the values under `crates.<name>.parameters` may be expressions, and `upgrades.version` a `parameter.<field>` path; everything else must be plain data, so the CLI, VelaUX and the docs generator can list every entry without any parameters. The addon is refused at load, before any parameter is read, when the file:

| Has | Message |
| --- | --- |
| A field that belongs in `metadata.yaml` (`name`, `version`, `description`, `tags`, ...) | `metadata.cue: name belongs in metadata.yaml` |
| `system` | `metadata.cue: system belongs in metadata.yaml; a requirement for some scenarios is written requirements: [{vela?, kubernetes?, featureGates?, scenario?}]` |
| `apis` in an example | `scenarios.llm.example.apis: a scenario cannot read the cluster's APIs; read a parameter instead` |
| An `if` field on an entry | `metadata.cue: definitions[0].if: conditions are written as scenarios; name one with scenario` |
| A `scenario` that is not declared | `metadata.cue: dependencies[0]: scenario "fluxx" is not declared; declared: argo, flux, namespace-issuers` |
| An `import`, or any other top-level field | `imports are not allowed`, `<field> is not a metadata.cue field` |

The file is limited to 64 KiB.

## Scenarios

A scenario is a named condition over the addon's parameters, written once and named by every entry it applies to.

```cue
scenarios: "crossplane-2": {
	label:   "Crossplane 2.x or later"
	when:    parameter.version =~ "^[^0-9]*([2-9][^0-9]|[2-9]$)"
	example: parameter: version: "^2"
}
```

| Field | Required | Meaning |
| --- | --- | --- |
| `when` | yes | A CUE expression over `parameter` that evaluates to a `bool`. |
| `label` | no | Display text, shown by the CLI and VelaUX in place of the expression: `Crossplane 2.x or later`. |
| `description` | no | A sentence more, for VelaUX and the docs. |
| `hidden` | no | `true` for a scenario that combines others; see [Hidden scenarios](#hidden-scenarios). |
| `example` | yes, for packaging | `example: parameter: {...}`, a parameter set under which the scenario holds. `vela addon package` checks it; nothing installs from it. |

A scenario name is a DNS label: lowercase letters, digits and `-`. Quote one with a `-` in it, as CUE needs: `"crossplane-2": {...}`.

### What `when` may read

`when` reads `parameter`, and nothing else: no `context`, no imports, no comprehensions. The same arguments give the same plan on any cluster, offline or not.

| Rule | Example |
| --- | --- |
| `parameter` is the arguments over `parameter.cue`'s defaults, exactly what `resources/` see. A defaulted parameter is set. | `parameter.chartInstall` reads `true` when it defaults to `true`. |
| Every `parameter.<path>` read must be declared in `parameter.cue`. | `scenarios.namespace-issuers: when: reads parameter.namespaceIssuer, which the parameters do not declare` |
| A term that reads a parameter left unset (with no default) is false; the rest of the expression still counts. | `parameter.a == "x" \|\| parameter.b` is true when `a` is `"x"` and `b` is unset. |
| Anything else reading outside `parameter` is refused. | `scenarios.namespace-issuers: when: may read only parameter; found context` |
| An expression that does not give a `bool` refuses the enable, naming the scenario. | |

The unset rule matters because in CUE `==` on a missing field is an error and `&&` does not short-circuit, so an author cannot guard it inside the expression; the evaluator handles it per term.

Arguments are checked against `parameter.cue` before any scenario reads them, so a bad argument is refused before anything installs, dependencies included:

```shell
$ vela addon plan ./kserve --offline llm=yes
Error: addon kserve: parameter llm: conflicting values "yes" and bool (mismatched types string and bool); conflicting values "yes" and false (mismatched types string and bool)
```

### Naming scenarios from an entry

Every entry takes an optional `scenario`, a name or a list of names. It applies when any of them holds:

```cue
dependencies: [
	{name: "fluxcd", version: ">=4.0.0", scenario: "flux"},
	{name: "gitops-tools", scenario: ["flux", "argo"]},
]
```

An entry with no `scenario` always applies.

### Hidden scenarios

A hidden scenario covers a combination of choices without offering it as a choice of its own. KServe's LLM path needs Envoy Gateway only when the addon is the one installing the Gateway API:

```cue
scenarios: {
	llm: {
		label:       "LLM serving"
		description: "LLMInferenceService for Hugging Face LLMs, behind the Gateway API"
		when:        parameter.llm
		example:     parameter: {llm: true, installWith: "flux", gatewayAPI: "existing"}
	}
	"llm-envoy-gateway": {
		hidden:    true
		qualifier: "unless gatewayAPI is existing"
		when:    parameter.llm && parameter.gatewayAPI == "envoy-gateway"
		example: parameter: {llm: true, installWith: "flux"}
	}
}
dependencies: [{name: "envoy-gateway", version: ">=1.0.0", scenario: "llm-envoy-gateway"}]
```

A hidden scenario is not a choice of its own, so it takes no `label`. Its `qualifier` says what it adds to the entries it names, and forms and docs list them under the scenarios it reads. A hidden scenario with a `label`, or a listed one with a `qualifier`, is refused, and `vela addon package` warns about a hidden scenario with no qualifier.

```shell
$ vela addon plan ./kserve --offline llm=true installWith=flux
Plan for kserve 1.0.0
  Scenarios     flux (Installed with Flux), llm (LLM serving), llm-envoy-gateway (unless gatewayAPI is existing); not: argo
  Requirements  vela >=1.12.0, kubernetes >=1.33.0
  Dependencies  cert-manager >=3.0.0, fluxcd >=4.0.0 (Installed with Flux), envoy-gateway >=1.0.0 (unless gatewayAPI is existing)
  Definitions   all apply

$ vela addon plan ./kserve --offline llm=true gatewayAPI=existing
Plan for kserve 1.0.0
  Scenarios     llm (LLM serving); not: argo, flux, llm-envoy-gateway
  Requirements  vela >=1.12.0, kubernetes >=1.33.0
  Dependencies  cert-manager >=3.0.0
  Definitions   all apply
```

What the cluster already runs is a parameter too, as `gatewayAPI` shows. A scenario never reads the cluster: what a hub can discover narrows as its permissions do, so the CLI and VelaUX would otherwise plan differently for the same arguments.

## Dependencies

```cue
dependencies: [
	{name: "fluxcd", version: ">=4.0.0", scenario: "flux"},
	{name: "argocd", version: ">=1.0.0", scenario: "argo"},
]
```

Each entry takes `name`, an optional `version` range, and `scenario`. Every dependency that applies is checked and, when missing, enabled before the addon; one that does not apply is neither required nor installed. The same addon may be listed twice under different scenarios, and every entry that applies must be met.

When an Application's `addon` component installs the addon, dependencies are not installed from inside the render: one that applies and is not enabled refuses the component, naming it.

A dependency that stops applying (say `installWith` moves from `flux` to `vela`) is left installed, since something else may use it. The enable says so:

```
Note: fluxcd was installed for Installed with Flux and crossplane no longer needs it; disable it if nothing else does
```

## System requirements

`requirements` adds requirements that hold only in some scenarios, on top of `metadata.yaml`'s floors.

```cue
// crossplane: the Crossplane 2 chart needs Kubernetes 1.31 or later.
requirements: [{kubernetes: ">=1.31.0", scenario: "crossplane-2-chart"}]

// cert-manager: the default issuer needs two vela-core feature gates.
requirements: [{featureGates: ["EnableApplicationScopedPolicies", "EnableGlobalPolicies"], scenario: "namespace-issuers"}]
```

An entry sets at least one of `vela`, `kubernetes` (version ranges) and `featureGates` (vela-core gates that must be on). `vela addon package` refuses a gate name that is not a KubeVela feature gate. An unmet requirement that applies is a refusal, not a warning, and it is checked before anything installs:

```
addon crossplane requires kubernetes >=1.31.0 for when the addon installs Crossplane 2: ...
```

`--skip-version-validating` (`-s`) skips these checks, as it skips the floors. `-y` only answers yes to the prompts: it skips `metadata.yaml`'s floors, as it always has, but not these, so a script's `vela addon enable -y` is refused where the same command typed by hand is.

## Definitions

`definitions` names a definition the addon ships and the scenarios it installs in. Definitions it does not name always install.

```cue
definitions: [{name: "cert-manager-default-issuer", scenario: "namespace-issuers"}]
```

The definition stays an ordinary file in `definitions/` (or a Go definition in `godef/`), so it is still listed in the docs, shown in VelaUX and conflict-checked like any other. Its UI schema in `schemas/` follows it: skipped when the definition is.

| `name` | Selects |
| --- | --- |
| `cert-manager-default-issuer` | A definition by its object name, from `definitions/` or `godef/`. |
| `kserve/v1alpha1/llm-inference-service` | One member of a crate the addon ships, as `<crate>/<line>/<name>`. |
| `kserve/*/llm-inference-service` | That member in every line that has it. |
| `crossplane/v2alpha1/*` | Every member of one line. |

A crate-backed definition in `definitions/` (one that sets `spec.crate` and `spec.apiVersion`) is named the way Applications write it, `<crate>/<line>/<name>`; naming it by object name is refused with the name to use.

Two entries that could select the same definition are refused, so no entry ever takes precedence over another. Give each definition one entry, with every scenario it needs:

```
metadata.cue: definitions[0] and definitions[1] can both select cert-manager-default-issuer; give each definition one entry, with every scenario it needs
```

A name the addon does not ship is refused too, with the crate members it may have meant:

```
metadata.cue: definitions[0] names xrd, which the addon does not ship; crate members: crossplane/v1alpha1/xrd, crossplane/v2alpha1/xrd
```

Views and config templates are not definitions and are not conditioned.

## Crates

An addon can ship its definitions as a crate, so Applications write `crossplane/v2alpha1/xrd` and a new major of the tool arrives as a new line rather than renamed definitions. `crates.<name>.lines` in `metadata.cue` names the scenario each line installs in, and `crates.<name>.parameters` passes the crate values for its own parameters:

```cue
crates: crossplane: lines: {
	v1alpha1: scenario: "crossplane-1"
	v2alpha1: scenario: "crossplane-2"
}
```

Inline crates, `crates/_imports.cue`, how line selection combines with the crate's own `enabled`, and where an addon's crates go are all in [Crates in Addons](../crate/crate-addon.md).

## Upgrade rules

An upgrade can be refused for the move itself, whatever the scenarios say. Crossplane goes from 1.20 to 2.0 and no further in one step, and a chart downgrade is rarely safe. `upgrades` says which moves an upgrade may make:

```cue
upgrades: {
	version: parameter.version
	chart: {repo: "https://charts.crossplane.io/stable", name: "crossplane"}
	defaults: {major: "deny", skipMinor: "deny", downgrade: "deny", patchDowngrade: "deny"}
	allow: [{
		from:   "~1.20.0"
		to:     "~2.0.0"
		reason: "Crossplane 2 upgrades from 1.20, and the crossplane/v1alpha1 definitions keep working"
	}]
}
```

| Field | Meaning |
| --- | --- |
| `version` | The parameter compared, written `parameter.<path>` and declared in `parameter.cue`. Absent compares the addon's own version. |
| `chart` | `{repo, name}`: the Helm chart whose published versions resolve a range such as `^2` to the version it installs, and supply the route in a refusal. Needs `version`. |
| `defaults` | Per kind of move, `"allow"` or `"deny"`. Every kind is allowed unless the addon says otherwise. |
| `allow`, `deny` | `{from, to, reason}`, all three required; `from` and `to` are semver ranges. |
| `breaking` | `{name, from, to, message}`: an allowed move that crosses it still needs acknowledging by name. |

The kinds of move:

| Kind | From 1.20.3 to |
| --- | --- |
| `patch` | 1.20.4 |
| `minor` | 1.21.0 |
| `skipMinor` | 1.22.0 |
| `major` | 2.0.0 |
| `patchDowngrade` | 1.20.2 |
| `downgrade` | 1.19.0, or a lower major |

A matching `deny` refuses; otherwise a matching `allow` permits, with its reason; otherwise the default for the kind of move decides. A refusal names the move and, when the chart's versions can be read, suggests a route through allowed moves:

```
Error: addon crossplane cannot upgrade from 1.19.3 to 2.0.2: a major version upgrade is not allowed
Upgrade through: 1.20.x, then 2.0.x
  1.19.3 -> 1.20.3: one minor version up
  1.20.3 -> 2.0.2: Crossplane 2 upgrades from 1.20, and the crossplane/v1alpha1 definitions keep working
```

```
Error: addon crossplane cannot upgrade from 2.0.2 to 1.20.3: a downgrade is not allowed
```

The rules apply to `vela addon upgrade` and to `vela addon enable` on an addon that is already installed; a fresh install is never checked. The version compared is recorded on the addon's Application, in the `addons.oam.dev/installed-version` annotation, once its workflow succeeds, so the next upgrade is checked from what is running rather than what was asked for. Until then, rules comparing a parameter are not applied, and the enable prints a note saying so. When the chart's versions cannot be read, a range is compared by its lower bound, with a note.

### Breaking boundaries and `--acknowledge`

A `breaking` entry marks a move the rules allow but which the person upgrading should know about:

```cue
upgrades: breaking: [{name: "crossplane-2", from: "<2.0.0", to: ">=2.0.0", message: "Crossplane 2 removes native patch-and-transform composition"}]
```

```
Error: addon crossplane upgrade from 1.20.3 to 2.0.2 crosses crossplane-2: Crossplane 2 removes native patch-and-transform composition
Acknowledge it to go ahead: --acknowledge crossplane-2
```

When the upgrade also leaves out definitions that Applications use, the message lists them and the Applications using each. Repeat `--acknowledge` for each boundary:

```shell
vela addon upgrade crossplane version=2.0.2 --acknowledge crossplane-2
```

## Seeing the plan

### `vela addon plan`

`vela addon plan` shows what an enable installs and requires for the arguments given, without enabling anything. It takes a local directory or an addon from the registries (`--version` picks the version). An addon that is already installed is planned with the parameters it was enabled with, the ones given overriding them, as `vela addon enable` and `vela addon upgrade` merge them. If it cannot read the cluster, it says so and plans with the arguments given:

```
Could not read the installed parameters of addon crossplane, planning with those given: ...
```

```shell
$ vela addon plan ./crossplane --offline version=2.0.1 installWith=flux
Plan for crossplane 1.0.0
  Scenarios     crossplane-2 (Crossplane 2.x or later), crossplane-2-chart (when the addon installs Crossplane 2), flux (Installed with Flux); not: argo, crossplane-1
  Requirements  vela >=1.12.0, kubernetes >=1.31.0 (when the addon installs Crossplane 2)
  Dependencies  fluxcd >=4.0.0 (Installed with Flux)
  Crates        crossplane: line v2alpha1 (Crossplane 2.x or later); v1alpha1 not selected
```

| Row | Shows |
| --- | --- |
| Scenarios | Those that hold, with their labels, then those that do not. |
| Requirements | `metadata.yaml`'s floors, then each `requirements` entry that applies, with the scenario it applies for. |
| Dependencies | Each dependency that applies. |
| Crates | Per crate, the lines selected and left out, and the parameters passed. |
| Definitions | `all apply`, or those that apply and those left out. Only definitions `metadata.cue` names are listed. |
| Deprecated | Crate lines and members kept while Applications use them. |

A crate the addon imports and passes parameters is fetched from the cluster's crate registries to check them; `--offline` skips the fetch, and the parameters are then checked at enable. `--offline` also leaves the installed parameters alone, so it plans with the arguments given only. Without `--offline`, planning an addon that passes an imported crate parameters needs a cluster.

### `vela addon enable --dry-run`

A dry run prints the plan as YAML comments ahead of the rendered objects, so the output still applies as it is. Requirements are checked against the cluster and marked `ok`, and each dependency says whether it is `enabled` (with its version) or `will install`:

```yaml
# Plan for cond-addon 1.0.0
#   Scenarios     extras (With the extra trait)
#   Requirements  vela >=1.12.0 ok
#   Definitions   all apply
apiVersion: core.oam.dev/v1beta1
kind: Application
...
```

For an addon that is already installed, it also says what the render changes from the installed Application, in cluster facts and in the plan:

```yaml
# Compared with the installed addon crossplane 1.0.0:
#   kubernetes v1.31.2 -> v1.32.0
#   the plan is unaffected
```

A plan change reads one line each: `scenario <name> turns on` or `turns off`, `definition <name> is added` or `is left out`, and the same for a dependency and a `crate line <crate>/<line>`. When nothing differs the header ends `the facts and the plan are unchanged`.

### `vela addon status`

The plan an addon was last enabled or upgraded with is recorded on its Application, in the `addons.oam.dev/plan` annotation, without crate parameters. VelaUX reads it, and `vela addon status <addon> -v` prints it:

```
==> Plan
  Scenarios     extras
  Requirements  vela >=1.12.0
  Definitions   all apply
```

The recorded plan names scenarios as written, without labels. An addon without a `metadata.cue` records no plan.

`vela addon status` also lists the definitions an upgrade [kept deprecated](#what-an-upgrade-does-to-definitions) and who uses them, and any [render drift](#render-drift).

## What an upgrade does to definitions

An upgrade, or an enable with changed parameters, plans again. What starts applying is installed; what stops applying is removed, or kept while Applications still use it.

Here is Crossplane's addon going from 1.20 to 2.0, with an Application still on the old line:

<UpgradeKeepsInUse />

| Change | Result |
| --- | --- |
| A definition starts applying | Installed. |
| A definition stops applying, unused | Deleted. |
| A definition stops applying, used by an Application | Kept, labelled `definition.oam.dev/deprecated` and annotated `definition.oam.dev/deprecated-by: addon:<addon>@<version>`. Admission refuses new uses of it. The next upgrade removes it once nothing uses it. |
| A crate line or member stops applying, unused | Removed, with the line's auxiliary objects. |
| A crate line or member stops applying, used | Kept, deprecated the same way; the next upgrade removes it once nothing uses it. |
| A deprecated definition, line or member applies again | Restored: the marks are cleared. |
| A dependency stops applying | Left installed, with a note. |
| A requirement stops applying | Nothing to do. |

"Used" means an Application's spec names the definition, resolved as admission resolves it: by its name, pinned to one of its revisions, or redirected to it from a name it replaced. A definition another one in the addon now replaces follows the same rules, so a rename chain across upgrades keeps every Application parsing; see [Replaced by an addon upgrade](../cue/definition-lifecycle.md#replaced-by-an-addon-upgrade). Only definitions the addon's Application installed are ever pruned. The same holds for `vela addon enable` on an installed addon, and for an addon an Application's `addon` component installs.

`vela addon upgrade` and `vela addon enable` print what is kept:

```
Deprecated definitions (kept while in use; the next upgrade removes them once unused):
  ComponentDefinition xbucket-v1: left out by crossplane@2.0.0, used by team-a/shop, team-b/tea
Deprecated crate definitions (kept while in use; the next upgrade removes them once unused):
  ComponentDefinition aws-s3/v1/bucket: left out by storage@2.0.0, used by team-a/shop
```

An Application that already used a deprecated definition carries on, with a warning. A new use is refused with:

```
component type crossplane/v1alpha1/xrd is deprecated: addon crossplane@1.0.0, as it is enabled now, no longer installs it; to use it anyway, list it in the app.oam.dev/allow-deprecated annotation
```

`app.oam.dev/allow-deprecated` takes a comma-separated list of definition names. See [Deprecating and retiring definitions](../cue/definition-lifecycle.md) for the lifecycle these marks share.

## Render drift

A scenario reads only parameters, so the plan never changes because the cluster did. The templates are a different matter: `template.cue` and `resources/` can read `context.cluster.kubernetesVersion`, `context.cluster.velaVersion` and `context.system.featureGates` (see [What else `context` holds](addon-cue.md#what-else-context-holds)), and render differently on a newer hub.

Each render records the facts it used on the addon's Application, in the `addons.oam.dev/rendered-with` annotation: the install namespace, the Kubernetes and KubeVela versions, and vela-core's feature gates. `vela addon status` compares them with the hub as it is now:

```
==> Rendered against an older cluster
  kubernetes v1.31.2 -> v1.32.0
  featureGates.EnableGlobalPolicies false -> true
The plan is unaffected: applying the cluster as it is now only re-renders the templates.
It applies at:
  - the next `vela addon upgrade kit`
  - the next `vela addon enable kit` with changed parameters
```

Nothing re-renders on its own. For an addon the CLI installed, the next `vela addon upgrade`, or `vela addon enable` with changed parameters, renders against the hub as it is then. For one an Application's `addon` component installed, the triggers are that Application's: the next change to its addon component, a restart of its workflow (`vela workflow restart <app> -n <namespace>`), and, when it has `app.oam.dev/autoUpdate`, the next change to a definition it uses.

When the hub no longer meets a requirement the plan applies, status says the next render will fail, and why:

```
The next render fails: addon system requirement not met: addon crossplane needs Kubernetes >=1.31.0; the cluster is v1.30.4 (system.conditional[0])
```

## Pending definitions

<PendingDefinitions />

A definition an addon adds is labelled `addons.oam.dev/pending: addon-<name>` until the addon's workflow succeeds. Until then only the addon's own Application may use it; anyone else's is refused:

```
component type crossplane/v2alpha1/xrd comes with addon crossplane, which is still being enabled; it can be used once the addon's workflow succeeds
```

So no Application reaches for a definition whose operator and CRDs are not running yet. A workflow step definition the addon adds is applied ahead of the addon's Application, so the addon's own workflow can use it.

When they finish, `vela addon enable` and `vela addon upgrade` list what is still held. For an addon `kit` adding a trait and a step:

```
Definitions held until addon kit's workflow succeeds (other Applications cannot use them yet; "vela def list" shows them PENDING, with the reason in addons.oam.dev/pending-reason):
  TraitDefinition kit-route
  WorkflowStepDefinition kit-step
```

Only definitions the enable adds are held. One the addon already had stays usable through an upgrade.

Once the workflow succeeds the label is cleared. A ComponentDefinition whose workload kind the cluster still does not serve stays pending, with the reason in `addons.oam.dev/pending-reason`. `vela def list` shows a `PENDING` column whenever a definition is pending: `waiting on addon <name>`, or the reason.

An enable refused before the addon's Application was created can leave pending definitions behind. The next enable of the same addon takes them over, and `vela addon disable <addon>` removes them.

## Disabling an addon others depend on

`vela addon disable` refuses while another addon's recorded plan depends on the one being disabled, in a scenario that holds:

```
Error: addon kserve depends on fluxcd (scenario flux); disable kserve first, or use --force
```

It refuses the same way while the dependent is still being deleted, telling you to wait for it to go. `--force` skips this check along with the check for Applications using the addon's definitions. Only a recorded plan names an addon's dependencies, so an addon without a `metadata.cue` is never counted as a dependent.

## Checking an addon before you publish it

`vela addon package` lints the addon before packaging it (`--skip-lint` skips it), beyond what loading the addon already refuses:

| Check | Severity |
| --- | --- |
| Every scenario has an `example`, and holds under it | error |
| `system.vela` is `>=1.12.0` or higher when there is a `metadata.cue` | error |
| Every feature gate in `metadata.yaml` and `requirements` is a KubeVela gate | error |
| An addon importing published crates declares `EnableCrateComponent` | error |
| `metadata.yaml`'s `version` is a semantic version, which templates can compare through [`context.addon`](addon-cue.md#what-else-context-holds) | warning |
| A hidden scenario has no `qualifier` | warning |
| Every scenario is named by an entry (one only the template reads is fine) | warning |
| A crate member selected in one line has an entry in the other lines that ship it | warning |

```shell
$ vela addon package ./cert-manager --offline
Error: fail to package /home/me/catalog/addons/cert-manager: addon cert-manager fails its lint:
  scenarios.namespace-issuers.example: the scenario does not hold under its example
```

`--offline` lints without fetching the definition modules crate lines name; an addon naming one is then refused.

## Migrating from `conditional/` and `optional/`

Addons in the catalog that rendered optional definitions into `resources/` through `hack/addon-optional` move to `metadata.cue`:

| Before | After |
| --- | --- |
| `optional/<param>/<name>.cue` | `definitions/<name>.cue`; a scenario with `when: parameter.<param>`, and `{name: "<name>", scenario: "<scenario>"}` in `definitions`. |
| `conditional/<name>.cue` with `// +if <expr>`, one optional definition | `definitions/<name>.cue` with the marker removed; the expression becomes a scenario's `when`. |
| `conditional/<name>.cue`, one name per tool major | A crate under `crates/<addon>/` with a line per major, and `crates.<addon>.lines` naming a scenario per line. |
| `+if-label`, `+if-text` | The scenario's `label` and `description`. |
| `resources/conditional.cue`, `resources/optional-<param>.cue` | Deleted. |
| `system.vela` | Raised to `>=1.12.0`. |

A plain move into `definitions/` changes nothing a user sees: the same definitions install under the same names, owned by the same addon Application. A move into crate lines changes the names Applications write, to `<crate>/<line>/<name>`.

---
title: Crates in Addons
---

import LinePicker from '@site/src/components/DocDiagrams/LinePicker';

An addon can ship its definitions as a crate. Applications then write `crossplane/v2alpha1/xrd`, and a new major of the tool arrives as a new line beside the old one rather than as renamed definitions. The addon installs the operator from `resources/`, then the crate brings the definitions and whatever they stand on.

This page is about what an addon does with a crate. The crate's own layout, lines and lifecycle are in [Build and Publish a Crate](./crate-author.md), and the rest of an addon's `metadata.cue`, such as scenarios and upgrade rules, is in [Conditional Addons](../addon/conditional-addons.md). If you're new to addons, read [Make Your Own Addon](../addon/intro.md) first.

An addon can also ship crate-backed definitions on their own, with no crate behind them. See [Crate-backed definitions in definitions/](#crate-backed-definitions-in-definitions). That needs no feature gate.

## Two ways to include a crate

| Way | Where | KubeVela fetches it | Needs |
| --- | --- | --- | --- |
| Inline crate | A crate directory, `crates/<name>/` | No: it's part of the addon | Nothing extra |
| Imported crate | An entry in `crates/_imports.cue` | Yes, from a crate registry | `EnableCrateComponent`, declared in `metadata.yaml` |

An addon can use both. `vela addon enable` and a [`type: addon` component](#install-from-an-application) both install an addon's crates.

An imported crate installs as a `type: crate` component, so the addon must declare the gate it needs, and enable refuses the addon on a cluster without it:

```yaml
# metadata.yaml
system:
  featureGates:
    - EnableCrateComponent
```

When the addon only needs the crate's definitions, and no auxiliary objects or tiers, it can skip the crate and write [crate-backed definitions](#crate-backed-definitions-in-definitions) in `definitions/`.

## Inline crates

Put the crate directory under `crates/`, in the same layout as a published crate. The Crossplane addon ships its definitions this way, one line per Crossplane major:

```text
addons/crossplane/
  metadata.yaml          system.vela >=1.12.0
  metadata.cue           scenarios, crates: crossplane: lines, requirements, upgrades
  parameter.cue
  template.cue
  resources/
  crates/crossplane/
    _crate.cue           crate: "crossplane", version: "1.0.0"
    v1alpha1/
      _version.cue       apiVersion: "v1alpha1"
      definitions/       composition, function, provider, runtime-config, xrd
    v2alpha1/
      _version.cue       apiVersion: "v2alpha1"
      definitions/       activation-policy, composition, function, provider, runtime-config, xrd
```

Each directory directly under `crates/` must contain `_crate.cue`, or the addon does not load:

```text
crates/broken: missing _crate.cue; every directory directly under crates/ must be an inline crate (external references belong in crates/_imports.cue instead)
```

| Use an inline crate when | Import a crate when |
| --- | --- |
| Only this addon uses the crate. | More than one addon, or a user, installs the crate. |
| The crate and the addon change and release together. | The crate has its own versions and its own release. |
| You don't want to run a crate registry. | The crate's runtime objects go to other clusters than the addon's. |

An inline crate changes only with the addon: change its files, bump the addon's `version` in `metadata.yaml`, and publish the addon. Bump the crate's `version` in `_crate.cue` too, so the installed definitions say which crate version they came from.

## Imported crates

`crates/_imports.cue` lists the crates the addon installs from a crate registry. It is literal data, with no `parameter` and no `context`: anything that depends on the addon's parameters goes in `metadata.cue` under `crates.<name>`.

```cue
// crates/_imports.cue
imports: [{
	crate:    "aws-s3"
	registry: "catalog"
	version:  "1.0.0"
}, {
	crate:    "aws-rds"
	enabled:  false
	registry: "catalog"
	version:  "2.3.0"
}]
```

| Field | Meaning |
| --- | --- |
| `crate` | Required. The crate name. |
| `enabled` | `false` skips the entry. The default is `true`. |
| `registry` | A configured registry name. Empty picks the default, as in [How KubeVela selects the registry](./crate-registry.md#how-kubevela-selects-the-registry). An address is refused: an import names a registry, never a URL. |
| `version` | An exact version, or a semver range resolved to the highest matching version. Empty is the highest. |
| `runtimeClusters` | Where the crate's runtime objects go. See [Where an addon's crates go](#where-an-addons-crates-go). |
| `modules` | Definition modules installed as the lines of a crate the addon names, below. |

Each enabled entry renders as a `type: crate` component named `crate-<crate>`, which depends on the addon's own components, so a crate never applies before the operator and CRDs it needs.

An entry can also build a crate out of published definition modules. `modules` is keyed by the line each module installs as, the entry has no `registry` or `version` of its own, and the addon's version is the crate's, so upgrading the addon is what moves it. Modules install definitions only, so they need no feature gate and take no `runtimeClusters`:

```cue
imports: [{
	crate: "kit"
	modules: {
		v1: {name: "kit-defs", version: "1.0.0", registry: "catalog"}
		v2: {name: "kit-defs", version: "2.0.0", registry: "catalog"}
	}
}]
```

Declare each crate name once in an addon, whether as an import, an inline crate, or a `type: crate` component in `template.cue`. A name declared twice fails the render, naming each place:

```text
crate "aws-s3" is declared more than once: crates/_imports.cue, inline crate "crates/aws-s3"
```

:::note Read until v1.13
KubeVela 1.12.0-alpha.3 wrote an import as `sources: [{registry, version}]`, with `placement` for `runtimeClusters`. That shape is still read until v1.13.
:::

## Selecting lines

An addon picks which of a crate's lines to install in `metadata.cue`, keyed by line, with the [scenario](../addon/conditional-addons.md#scenarios) each installs in:

```cue
crates: crossplane: lines: {
	v1alpha1: scenario: "crossplane-1"
	v2alpha1: scenario: "crossplane-2"
}
```

The crate stays independent of whoever installs it. It decides which lines it can install, with its own `enabled`, and the addon can only narrow that set:

<LinePicker />

| Crate's `enabled` | Addon's selection | Installed |
| --- | --- | --- |
| true | listed, and its scenario holds | yes |
| true | listed, and its scenario does not hold | no |
| true | not listed | yes |
| false | anything | no |

`vela addon plan` shows what an install would do:

```shell
vela addon plan ./crossplane --offline version=1.20.15
```

```text
Plan for crossplane 1.0.0
  Scenarios     crossplane-1 (Crossplane 1.x); not: argo, crossplane-2, crossplane-2-chart, flux
  Requirements  vela >=1.12.0
  Crates        crossplane: line v1alpha1 (Crossplane 1.x); v2alpha1 not selected
```

Lines are selected by crate name, for inline and imported crates alike. A line the crate does not have is refused, so a crate release that drops a line cannot quietly make the addon's entry mean nothing:

```text
metadata.cue: crates.crossplane.lines.v1 selects line v1, which crate crossplane does not have; it has v1alpha1, v2alpha1
```

An inline crate's single definitions are narrowed through the top-level `definitions` in `metadata.cue`, as `crate/line/name`. An imported crate's definitions can't be selected one by one, since they're not known until it is fetched; select its lines. For an imported crate the selection travels as the `type: crate` component's `skipLines`.

A line an addon upgrade stops selecting is kept, deprecated, while Applications still use it. See [Deprecated lines](./crate-install.md#deprecated-lines).

## Passing a crate its parameters

`crates.<name>.parameters` gives a crate values for the parameters it declares. Each value is a literal or an expression over the addon's `parameter`:

```cue
crates: "kit-inline": {
	lines: v2: scenario: "gadgets"
	parameters: tier: parameter.tier
}
```

```shell
vela addon plan ./kit --offline gadgets=true tier=premium
```

```text
Plan for kit 1.0.0
  Scenarios     gadgets (With gadgets); not: extras, own-gateway
  Requirements  vela >=1.12.0, kubernetes >=1.31.0 (With gadgets)
  Crates        kit-inline: line v2 (With gadgets); parameters tier=premium
                widget-kit: line v2 (With gadgets); parameters tier=premium
  Definitions   none apply; left out: kit-extra
Note: --offline fetches no crates, so the parameters of crate widget-kit are checked when the addon is enabled
```

- A value that reads an addon parameter left unset, with no default, is left out, and the crate's own default applies.
- An inline crate's values are checked against its `parameter` when the plan is made, and an imported crate's when it is fetched. A crate refuses a parameter it does not declare.
- A crate's `enabled` reads its own `parameter`, never the addon's.

## Crate-backed definitions in definitions/

An addon can ship definitions that look to users like they came from a crate, with no crate at all. Write them in `definitions/` like any other definition, and set `crate` and `apiVersion`. Users reference them as `<crate>/<apiVersion>/<name>`, and a new API line can sit beside the old one, the same as with a real crate.

Use this when the addon installs an operator and its definitions, and you want the type rules and API lines of a crate. There are no tiers, no auxiliary objects and no owned Application: `vela addon enable` applies the definitions like the rest of `definitions/`. It needs KubeVela 1.12 or later and no feature gate, so it works for an addon from any registry.

This is the `model` component of the KAITO addon, shortened:

```cue
// definitions/kaito-v1alpha1-model.cue
"kaito-v1alpha1-model": {
	type:        "component"
	description: "A model served by KAITO behind an OpenAI-compatible API."
	annotations: "definition.oam.dev/crate-full-name": "kaito-v1alpha1-model"
	labels: {
		"definition.oam.dev/crate":             "kaito"
		"definition.oam.dev/crate-api-version": "v1alpha1"
		"definition.oam.dev/name":              "model"
	}
	attributes: {
		crate:      "kaito"
		apiVersion: "v1alpha1"
		workload: type: "autodetects.core.oam.dev"
	}
}
template: {
	// ...
}
```

An Application uses it as `kaito/v1alpha1/model`:

```yaml
components:
  - name: phi3-mini
    type: kaito/v1alpha1/model
    properties:
      model: phi-3-mini-128k-instruct
```

| Field | Rule |
| --- | --- |
| The definition name | Must be `<crate>-<apiVersion>-<name>`. KubeVela derives it from the three parts of the type and looks for nothing else, so any other name is never found. |
| `attributes.crate` and `attributes.apiVersion` | Set both or neither. Admission refuses one without the other. `crate` is a DNS-1123 label, and `apiVersion` is the [API line](./intro.md#terms): `vN` for a stable line, `vNalphaN` or `vNbetaN` for a preview one. Don't make a breaking change to a line once it's published; put it in a new line. |
| `definition.oam.dev/name` label | The `<name>` part. With it, a user who writes the bare `model` gets an error that names the right type. Without it, they get a plain "not found". |
| `definition.oam.dev/crate` and `definition.oam.dev/crate-api-version` labels | The crate and the API line, as a crate install sets them, so `kubectl get componentdefinitions -l definition.oam.dev/crate=kaito` lists them. |
| `definition.oam.dev/crate-full-name` annotation | The full `<crate>-<apiVersion>-<name>`. KubeVela only needs it when that is longer than 253 characters and the name was shortened, but a crate install always sets it. |

The same [type rules](./crate-install.md#use-the-definitions) apply: `kaito/v1alpha1/model` works, and the bare `model` and the stored name `kaito-v1alpha1-model` are both refused. KubeVela 1.11 and earlier refuse the definition itself, with `unknown field "apiVersion"`, so set `system.vela` in `metadata.yaml` to `>=1.12.0`, the first release that reads them.

To add an API line, add a second file, for example `kaito-v1beta1-model.cue`, and keep the first until no Application uses it. See [Move to a new line](./crate-install.md#move-to-a-new-line).

To install one only in some scenarios, name it in `metadata.cue` as `<crate>/<line>/<name>`: see [Conditional Addons](../addon/conditional-addons.md).

## Install from an Application

Besides `vela addon enable`, an Application can install an addon with a `type: addon` component, which needs `EnableAddonComponent`. The addon's parameters go in `properties.properties`:

```yaml
apiVersion: core.oam.dev/v1beta1
kind: Application
metadata:
  name: storage-platform
  namespace: team-a
spec:
  components:
    - name: crossplane-storage
      type: addon
      properties:
        registry: addons
        version: "1.0.0"
        properties: {}
```

With the default chart values, only Applications in `vela-system` can use the `addon` component. To install from a team namespace:

1. Add the namespace to `definitionRestrictions.overrides.addon.namespaces` in the vela-core chart values. The default is `["vela-system"]`.

   ```shell
   helm upgrade kubevela kubevela/vela-core -n vela-system \
     --version <chart-version> \
     --reset-then-reuse-values \
     --set 'definitionRestrictions.overrides.addon.namespaces={vela-system,team-a}'
   ```

2. Make sure whoever applies the Application may create Applications in `vela-system`, where the addon Application installs. Admission refuses the `addon` component otherwise. This holds for every spelling of the type, such as `addon@v1`, and for a definition that extends `addon`.

The crates' definitions install into the namespace of the installing Application, `team-a` here.

## What KubeVela creates

| Object | Where | Notes |
| --- | --- | --- |
| Addon Application `addon-<addon>` | `vela-system` | One `type: crate` component per imported crate, and one `k8s-objects` component per inline crate, named after it. |
| Crate Application `crate-<crate>` | `vela-system` | One per crate, with the same tiers as a crate installed with `vela crate deploy`. |
| Definitions, such as `crossplane-v2alpha1-xrd` | The install namespace | `vela-system` for `vela addon enable`; the installing Application's namespace for a `type: addon` component. |

The crate components depend on every component from `resources/`, so a crate installs only after the addon's own resources are healthy, and then in its tiers, each waiting for kstatus. A component that wraps an inline crate waits, strictly, for the crate's Application to report `Ready`, so an addon is not installed until the definitions its crates bring are. See [Check the install](./crate-install.md#check-the-install) for the tiers.

The crate's Application records the crate version it installed in `crates.oam.dev/version`. For an inline crate, that is the `version` in its `_crate.cue`, not the addon's.

```shell
vela status crate-crossplane -n vela-system
kubectl -n vela-system get componentdefinitions -l definition.oam.dev/crate=crossplane
```

## One owner for each crate

A crate has one owner in a cluster, inline or imported. A second addon that includes a crate another addon installed fails on that crate's component, and its other crates still install:

```text
existing object Application vela-system/crate-aws-s3 is managed by other application vela-system/addon-crossplane-storage
```

After you remove the first owner, run the second addon's workflow again:

```shell
vela workflow restart addon-<second-addon> -n vela-system
```

## Where an addon's crates go

On a hub with managed clusters, a crate's runtime objects go where its addon goes unless the crate says otherwise. The addon Application's topology policies decide it:

| The addon has | Its crates' runtime objects go to |
| --- | --- |
| No topology policy | The hub, where the addon is. |
| One topology policy | Where that policy selects: the addon's own, the one a `type: addon` component's `placement` adds, or the one `vela addon enable --clusters` adds. |
| Several | Wherever each crate names. Enable refuses a crate that names none, listing the policies. |

The crate's own objects are still hub or runtime as its author marked them; see [Crate Multi-Cluster Placement](./crate-multicluster.md). The definitions and the crate's Application always stay on the hub.

An import names its own clusters with `runtimeClusters`: `clusters`, `clusterLabelSelector` and `allowEmpty`, as on a `type: crate` component, or `fromPolicy` naming one of the addon Application's topology policies:

```cue
// crates/_imports.cue
imports: [{
	crate:           "aws-s3"
	registry:        "catalog"
	version:         "1.1.0"
	runtimeClusters: fromPolicy: "deploy-topology"
}]
```

`fromPolicy` copies `clusters`, `clusterLabelSelector` and `allowEmpty` from the policy, not its `namespace`, and can't be combined with the other fields.

An inline crate names a policy in its own `_crate.cue`. `fromPolicy` is the only field `runtimeClusters` takes there, since the clusters are the installer's to choose, and `vela crate publish` refuses a crate that sets it:

```cue
// crates/edge-kit/_crate.cue
crate:           "edge-kit"
version:         "0.1.0"
runtimeClusters: fromPolicy: "spokes"
```

A wrong `fromPolicy` stops the addon's render:

| Problem | Error |
| --- | --- |
| No such policy | `crates/_imports.cue: crate "aws-s3": runtimeClusters.fromPolicy "<name>": no such policy` |
| Not a topology policy | `crates/_imports.cue: crate "aws-s3": runtimeClusters.fromPolicy "<name>" is a <type> policy, not topology` |
| The policy sets only the old `clusterSelector` | `... the policy sets the deprecated clusterSelector, which is ignored unless the DeprecatedPolicySpec feature gate is on; use clusterLabelSelector` |
| `fromPolicy` with other fields | `crates/_imports.cue: crate "aws-s3": runtimeClusters.fromPolicy cannot be combined with clusters, clusterLabelSelector or allowEmpty` |

### The crate components stay on the hub

A crate component creates the crate's Application, which must be on the hub where KubeVela runs. When an addon has a topology policy and no workflow, KubeVela adds these to the addon Application:

| Name | Kind | Contents |
| --- | --- | --- |
| `addon-components` | Override policy | Selects the components that are not crates |
| `addon-crates-hub` | Topology policy | Selects the cluster `local` |
| `addon-crates` | Override policy | Selects the crate components |
| `deploy-<policy>` | Workflow step | One per topology policy of the addon, deploying the components that are not crates |
| `deploy-addon-crates` | Workflow step | Deploys the crate components to the hub |

## Uninstall the addon

Disable the addon, or delete the installing Application. KubeVela deletes the addon Application, the crates' Applications, their definitions, and their objects on every cluster.

```shell
vela addon disable crossplane
```

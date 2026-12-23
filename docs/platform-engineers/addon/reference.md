---
title: Addon Reference
---

This page lists every file and directory an addon can carry, and every field of `metadata.yaml`. To build an addon step by step, start with [Make Your Own Addon](intro.md).

## Layout

```shell
my-addon/
├── metadata.yaml          # required
├── metadata.cue           # v1.12 and later
├── README.md              # required
├── template.cue           # or template.yaml
├── parameter.cue
├── NOTES.cue
├── resources/
│   ├── xxx.cue
│   └── xxx.yaml
├── definitions/
├── schemas/
├── docs/
├── godef/
│   ├── module.yaml
│   └── go.mod
├── crates/
│   ├── _imports.cue
│   └── <crate-name>/
├── config-templates/
└── views/
```

| Path | Required | What it holds |
| --- | --- | --- |
| `metadata.yaml` | yes | The addon's name, version, dependencies and requirements. See [metadata.yaml](#metadatayaml). |
| `metadata.cue` | no | Scenarios, and the dependencies, requirements, definitions and crate lines that apply in each, plus upgrade rules. KubeVela v1.12 and later. See [Conditional Addons](conditional-addons.md). |
| `README.md` | yes | What the addon does, shown to users in VelaUX and the CLI. See [README.md](#readmemd). |
| `template.cue` or `template.yaml` | no | The Application that installs the addon's operator. See [Application files](#application-files). |
| `parameter.cue` | no | The parameters a user sets with `vela addon enable <name> key=value`. |
| `NOTES.cue` | no | A `notes` string printed after the addon is enabled. |
| `resources/` | no | Components (CUE) or Kubernetes objects (YAML) added to the addon's Application. |
| `definitions/` | no | Definitions in CUE or YAML, applied to the hub. See [Definitions](#definitions). |
| `docs/` | no | The addon's pages on this site. See [Document Your Addon](/addons/developer/addon-docs). |
| `schemas/` | no | UI schemas for the addon's definitions, read by VelaUX. See [UI schemas](#ui-schemas). |
| `godef/` | no | Definitions written in Go with defkit. See [Go definitions](#go-definitions-godef). |
| `crates/` | no | Crates the addon installs. See [Crates](#crates-crates). |
| `config-templates/` | no | [Config templates](../../reference/config-template.md). |
| `views/` | no | [VelaQL views](../system-operation/velaql.md). |

`vela addon init <name>` creates the required files and a sample of most of the rest.

## metadata.yaml

`metadata.yaml` describes the addon so the CLI and VelaUX can list it. An example:

```yaml
name: example
version: 1.0.0
description: Example addon.
icon: https://example.com/icon.png
url: https://example.com

tags:
  - only_example

deployTo:
  runtimeCluster: false

dependencies:
  - name: fluxcd
    version: ">= 1.0.0, < 3.0.0"

needNamespace:
  - example-system

system:
  vela: ">=v1.4.0"
  kubernetes: ">=1.19.0-0"

annotations:
  example.com/owner: platform-team

invisible: false
```

| Field | Required | Type | Usage |
| --- | --- | --- | --- |
| `name` | yes | string | The name of the addon. |
| `version` | yes | string | The version of the addon. Increase it on every change, following [SemVer](https://semver.org/). |
| `description` | yes | string | A description of the addon. |
| `icon` | no | string | URL of the icon shown in VelaUX. |
| `url` | no | string | The website of the project behind the addon. |
| `tags` | no | []string | Tags to organise and display the addon. |
| `dependencies[]` | no | array of objects | Addons this one depends on. KubeVela enables them before this addon. |
| `dependencies[].name` | yes | string | The name of the addon dependency. |
| `dependencies[].version` | no | string | A version constraint for the dependency, such as `">= 1.0.0, < 2.0.0"`. KubeVela picks the latest version that matches, or the latest version if no constraint is given, from one registry: see [Where a dependency comes from](#where-a-dependency-comes-from). |
| `system.vela` | no | string | The vela-core versions the addon works with. Enabling it on any other version is refused, unless you pass `--skip-version-validating`. |
| `system.kubernetes` | no | string | The Kubernetes versions the addon works with. Enabling it on any other version is refused. |
| `deployTo.runtimeCluster` | no | bool | By default the addon is installed on the hub only. Set it to `true` to deliver it to every managed cluster too. Only read when the Application file is `template.yaml`. |
| `deployTo.disableControlPlane` | no | bool | Accepted in the file, but vela-core 1.12 doesn't read it, so setting it changes nothing. |
| `needNamespace` | no | []string | Namespaces to create wherever the addon is installed. Each one (other than `vela-system`) becomes a `raw` component of the addon's Application. |
| `uxPlugins` | no | map[string]string | [VelaUX plugins](/velaux/getting-started/install) that come with the addon, as plugin name to download URL. |
| `annotations` | no | map[string]string | Free-form annotations for addon maintainers' own tooling. KubeVela doesn't read them. |
| `invisible` | no | bool | Set to `true` to hide the addon from VelaUX's addon list. It can still be enabled by name. |

### Where a dependency comes from {#where-a-dependency-comes-from}

When `vela addon enable` or `vela addon upgrade` installs a dependency that is not enabled yet, it takes the dependency's version and source from one registry:

- If the registry the addon came from has the dependency, the version comes from there, even when another registry offers a higher one. If that registry has no version that matches, enable stops, naming the registry that has one and the command to install it from there:

  ```console
  addon parent has unresolvable dependency dep: ...; registry own, which addon parent comes from, has no matching version of dep; registry other has dep 1.5.0. To install it from there, run "vela addon enable other/dep --version 1.5.0" first
  ```

- Otherwise the highest matching version among the other registries is installed from the registry that has it, and the CLI prints a line naming that registry.
- The CLI asks `Install <dependency> from registry <other>? (y/n)` when more than one registry has the dependency, or when the addon's own registry could not be asked. No answer is a no, so in a script pass `-y` to `vela addon enable` (where it also skips the addon's system version check, though not its `metadata.cue` requirements, which only `-s` skips) or `vela addon upgrade`. VelaUX does not ask: where the CLI would, it stops with an error.
- A dependency already enabled, enabled again to reach more clusters, comes from the registry it was installed from.

Upgrading from v1.11: see [Definitions, crates and addons](../../upgrade-guides/v1.12/index.md#definitions-crates-and-addons).

## README.md

VelaUX shows the README to anyone about to enable the addon, so it should answer:

* What is the addon?
* Why would you use it? The use cases.
* How do you use it, as an end user? An end-to-end example is best.
* What does it install? The definitions and the controllers behind them.

An [experimental addon](https://github.com/kubevela/catalog/tree/master/experimental/addons) has no fixed rules for its README, but one that wants to be [verified](https://github.com/kubevela/catalog/tree/master/addons) is judged on it first.

## Definitions

`definitions/` holds ComponentDefinitions, TraitDefinitions, PolicyDefinitions and WorkflowStepDefinitions, as YAML manifests or as [CUE definitions](../../getting-started/definition.md). Enabling the addon renders the CUE files and applies everything here to the hub.

:::note
Definitions are applied to the hub only, never to managed clusters.
:::

A definition in `definitions/` can be crate-backed: it sets `crate` and `apiVersion`, and users reference it as `<crate>/<apiVersion>/<name>`, as if it came from a crate. That needs no feature gate, but KubeVela 1.11 and earlier refuse such a definition, so set `system.vela` in `metadata.yaml` to `>=1.12.0`. See [Crate-backed definitions in definitions/](/docs/next/platform-engineers/crate/crate-addon#crate-backed-definitions-in-definitions).

## UI schemas

`schemas/` holds [UI schema](/velaux/guides/extend/ui-schema) files that change how VelaUX shows a definition's parameters. Each file becomes a ConfigMap in `vela-system`, named after the file up to its first `.`, and VelaUX only looks up ConfigMaps named `<type>-uischema-<name>`. So the file name must be:

```
<type>-uischema-<name>.yaml
```

where `<type>` is `component`, `trait`, `workflowstep`, `policy`, `config` or `addon`, and `<name>` is the definition, config template or addon it belongs to. For example, the `fluxcd` addon ships `schemas/component-uischema-helm.yaml` for its `helm` component.

A file with any other name is installed but never read. That includes the `schemas/myschema.yaml` sample that `vela addon init` creates, so rename it before you rely on it.

## Go definitions (`godef/`)

`godef/` is a Go module of definitions written with [defkit](../defkit/overview.md), instead of or beside the CUE ones in `definitions/`. It holds `module.yaml`, `go.mod` and the Go sources.

When you enable the addon from a local directory, the CLI compiles the Go definitions to CUE and installs them with the rest. A Go definition with the same name as one in `definitions/` is refused, unless you pass `--override-definitions`, in which case the Go one wins.

`vela addon init <name> --godef` creates the module. Name the definitions to stub out with `--components`, `--traits`, `--policies` and `--workflowsteps`, each a comma-separated list:

```shell
vela addon init my-addon --godef --components api --traits scaler
```

## Crates (`crates/`)

`crates/` holds the [crates](../crate/intro.md) the addon installs, through its own Application. `vela addon enable` installs them with the rest of the addon.

- Every directory directly under `crates/` is an inline crate bundled with the addon, and must have a `_crate.cue`. A directory without one is refused. Inline crates need no feature gate.
- `crates/_imports.cue` names crates to fetch from a crate registry, each with an optional `registry`, a `version` (exact, or a semver range), `runtimeClusters` and `modules`. An imported crate installs as a `type: crate` component, so the addon must declare `EnableCrateComponent` under `system.featureGates` in `metadata.yaml`.

A crate name can be declared once per addon, either as an import or inline. Which lines install, and the parameters passed to each crate, are set in `metadata.cue`. The fields and examples are in [Crates in Addons](/docs/next/platform-engineers/crate/crate-addon).

## Application files

Most addons install an operator, and the operator is described as an ordinary KubeVela [Application](../../getting-started/core-concept.md). That Application comes from two places:

- `template.yaml` or `template.cue`: the Application itself, with any components, policies and workflow.
- `resources/`: extra components (CUE files) or Kubernetes objects (YAML files) added to it.

A YAML template is the simplest way to write a fixed Application. A CUE template can read the addon's parameters, so one addon can install different operators and definitions depending on what the user asks for.

- [Write the Application in YAML](addon-cue.md#write-it-in-yaml)
- [Write the Application in CUE](addon-cue.md)

The [example addon](https://github.com/kubevela/catalog/tree/master/experimental/addons/example) in the catalog uses every file on this page.

## Config templates (`config-templates/`)

`config-templates/` holds [config templates](../../reference/config-template.md), installed when the addon is enabled.

## Views (`views/`)

`views/` holds [VelaQL views](../system-operation/velaql.md), installed as ConfigMaps when the addon is enabled.

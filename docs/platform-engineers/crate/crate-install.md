---
title: Install and Use a Crate
---

import InstallTiers from '@site/src/components/DocDiagrams/InstallTiers';

This page installs a published crate and uses its definitions. Before you start, add the registry the crate lives in: see [Crate Registries](./crate-registry.md).

A crate installs in one of two ways, and both end in the same place:

| You run | What it does |
| --- | --- |
| `vela crate deploy aws-s3` | Writes an installer Application for you, applies it, and waits until the crate is healthy. |
| `kubectl apply` of an Application with a `type: crate` component | The same Application, written by hand or kept in Git. |

Either way the installer Application holds one `type: crate` component. That component fetches the crate, works out which of its API lines install, and renders the crate's own Application, `crate-<name>` in `vela-system`, which then installs the crate's objects and definitions.

:::info
The `type: crate` component is alpha in KubeVela 1.12, behind the `EnableCrateComponent` feature gate, which is off by default:

```shell
helm upgrade --install vela-core kubevela/vela-core -n vela-system \
  --reuse-values --set featureGates.enableCrateComponent=true
```
:::

## Select the install namespace

The install namespace is the namespace of the installer Application. KubeVela creates the crate's definitions there, and that decides which Applications can use them:

| Install namespace | Applications that can use the definitions |
| --- | --- |
| `vela-system` | Applications in every namespace |
| Any other, for example `team-a` | Applications in `team-a` only |

A namespaced auxiliary object that sets no `metadata.namespace` goes into the install namespace too. One that sets it keeps its own, and a cluster-scoped object, such as a CRD, stays cluster-scoped. The crate's own Application, `crate-<name>`, is always in `vela-system`.

The user who applies the installer Application must have the right to create Applications in `vela-system`, because the owned Application `crate-<name>` is created there. This holds for every install namespace. Admission refuses a `crate` component for a user without that right.

The install namespace must exist first; KubeVela does not create it. There is no `namespace` property on the component, and admission refuses one.

A cluster holds one install of each crate, so two teams cannot install `aws-s3` into two namespaces at once.

## Install with the CLI

```shell
kubectl create namespace team-a
vela crate deploy aws-s3 --registry catalog --version 1.0.0 -n team-a
```

```text
Applied Application team-a/crate-aws-s3-deploy
Rendering crate (install tiers are not known yet)...
TIER          	STATUS 	MESSAGE
aws-s3-aux    	Healthy
aws-s3-v1-aux 	Healthy
aws-s3-v1-defs	Healthy
aws-s3-v2-aux 	Healthy
aws-s3-v2-defs	Healthy
Crate "aws-s3" (version 1.0.0) is installed in namespace "team-a"
```

The installer Application is named `crate-<name>-deploy`, so `crate-aws-s3-deploy` here.

| Flag | Meaning | Default |
| --- | --- | --- |
| `--registry` | The registry to install from. | The only registry, or the one named `catalog` when there are several. See [How KubeVela selects the registry](./crate-registry.md#how-kubevela-selects-the-registry). |
| `--version` | The crate version: an exact version such as `1.0.0`, or a semver range such as `~1.0.0`. It is not the API line. | Empty, the highest published version. See [Pin the version](#pin-the-version). |
| `--set` | A parameter the crate declares, as `key=value`. Repeatable. | None |
| `--line` | Install only this API line. See [Choose the lines](#choose-the-lines). | Every line the crate enables |
| `--no-auxiliary` | Install the definitions without the auxiliary objects. | `false` |
| `--clusters`, `--cluster-selector`, `--allow-empty` | Send the crate's runtime objects to managed clusters. See [Crate Multi-Cluster Placement](./crate-multicluster.md). | Not set |
| `-n`, `--namespace` | The install namespace. | `vela-system` |
| `--timeout` | How long to wait for a healthy install. | `5m0s` |
| `--dry-run` | Print the installer Application without applying it. | `false` |

`vela crate deploy ./crates/aws-s3` installs from a directory instead, which is handy for trying a crate before you publish it. It renders the crate on your machine and needs no feature gate; see [Build and Publish a Crate](./crate-author.md).

### Save the Application for GitOps

`--dry-run` prints the Application. Save it and commit it:

```shell
vela crate deploy aws-s3 --registry catalog --version 1.0.0 -n team-a --dry-run > aws-s3-crate.yaml
```

```yaml
apiVersion: core.oam.dev/v1beta1
kind: Application
metadata:
  name: crate-aws-s3-deploy
  namespace: team-a
spec:
  components:
  - name: aws-s3
    properties:
      crate: aws-s3
      registry: catalog
      version: 1.0.0
    type: crate
status: {}
```

`--dry-run` still reads the registry, to check the crate (and any `--line`) exists, but changes nothing on the cluster.

### Pin the version

An empty `version` picks the highest published version when the installer's workflow runs, and a range picks the highest version that matches. A range is checked again at most every 10 minutes, so it can move an install on to a newer release without anyone touching the Application. An exact version never moves.

Pin an exact version in production, and change it to upgrade. A range that matches nothing fails the render and leaves what is installed alone.

## Install with an Application

The CLI only writes an Application, so you can write the same one yourself and apply it with `kubectl`, Argo CD or Flux. Use the name the CLI would, `crate-<name>-deploy`; a second installer Application for the same crate is refused.

```yaml
apiVersion: core.oam.dev/v1beta1
kind: Application
metadata:
  name: crate-aws-s3-deploy
  namespace: team-a
spec:
  components:
    - name: aws-s3
      type: crate
      properties:
        registry: catalog
        version: "1.0.0"
```

`crate` is the crate's name, and defaults to the component name. Every property is in the [crate component reference](/docs/next/reference/definitions/component/crate/).

### Parameters

A crate can declare parameters in its `_crate.cue`, and its lines' `enabled` conditions read them. Set them under `parameters`, or with `--set` on the CLI:

```yaml
      properties:
        registry: catalog
        version: "1.0.0"
        parameters:
          platformVersion: v2
```

A value the parameter's schema does not accept is refused, naming the field. Changing a parameter can switch a line on or off; a line switched off while Applications still use it is kept, as [deprecated](#deprecated-lines).

### Choose the lines

Every line the crate enables installs by default. Two properties narrow that; set one or the other, not both:

| Property | Meaning |
| --- | --- |
| `onlyLines` | Install only these lines. A line added in a later crate version does not install. |
| `skipLines` | Leave these lines out. Every other line is left to the crate, including one added later. |

```yaml
      properties:
        registry: catalog
        version: "1.0.0"
        onlyLines: [v2]
```

`vela crate deploy --line v2` writes the same `onlyLines`. Neither property can switch on a line the crate leaves out, and a line the crate does not have is refused.

## Check the install

A crate installs in tiers, and each one waits for the tier it hangs off:

| Tier | Holds | Healthy when |
| --- | --- | --- |
| `aws-s3-aux` | The crate's `auxiliary/` objects, shared by every line | kstatus reads each object ready |
| `aws-s3-v1-aux` | Line `v1`'s `v1/auxiliary/` objects | kstatus reads each object ready |
| `aws-s3-v1-defs` | Line `v1`'s definitions | Applied |

A tier is left out when the crate has nothing for it. Each line hangs off the crate-wide tier, not off the line before it, so the lines install side by side. Step through both cases:

<InstallTiers />

So a line's definitions only appear once what backs them works: a Deployment available, a CRD established, a Crossplane provider healthy. An Application can't pick up `aws-s3/v1/bucket` while the controller it needs is still pulling its image. The crate's author tunes how strictly each tier is read, and can leave an object out of the check; see [Health with kstatus](../status/kstatus-health.md#crates).

When `--timeout` passes first, the command names the first tier, in install order, that is not ready, with the message of its first unready object. Here line `v1` carries a Deployment whose image can't be pulled:

```text
Applied Application team-a/crate-aws-s3-deploy
Rendering crate (install tiers are not known yet)...
TIER          	STATUS   	MESSAGE
aws-s3-aux    	Healthy
aws-s3-v1-aux 	Unhealthy	output (Deployment/aws-s3-v1-controller): Available: 0/1
aws-s3-v1-defs	Pending
aws-s3-v2-aux 	Healthy
aws-s3-v2-defs	Healthy
Error: timed out after 1m30s waiting for crate "aws-s3": tier "aws-s3-v1-aux" is not ready: output (Deployment/aws-s3-v1-controller): Available: 0/1
```

Line `v2` installed regardless. The same tiers are there later:

```shell
vela status crate-aws-s3 -n vela-system
```

An Application that installs a crate is healthy only when the crate is. `vela status crate-aws-s3-deploy -n team-a` shows the crate component with a count of the crate's tiers:

| Message | Meaning |
| --- | --- |
| `Ready:5/5` | Every tier is healthy. |
| `Ready:3/4 aws-s3-v1-aux unhealthy` | One is not; the first unhealthy one is named. A tier that has not started yet is not counted. |
| `Ready:<n>/<total> <phase>` | Every tier is healthy, but `crate-aws-s3` has not finished, for example `workflowFailed`. |
| `pending` | `crate-aws-s3` has no status yet. |

`vela crate list` shows every installed crate with its version, lines and registry, and `vela crate describe aws-s3` shows one in full:

```shell
vela crate list
```

```text
NAME  	VERSION	LINES	REGISTRY	DEFINITIONS
aws-s3	1.0.0  	v1,v2	catalog 	4
```

The version actually fetched, even for a range, is on the crate's Application:

```shell
kubectl -n vela-system get application crate-aws-s3 \
  -o jsonpath='{.metadata.annotations.crates\.oam\.dev/version}{"\n"}'
```

## Use the definitions

An Application names a crate's definition as `<crate>/<line>/<name>`:

```yaml
apiVersion: core.oam.dev/v1beta1
kind: Application
metadata:
  name: photos
  namespace: team-a
spec:
  components:
    - name: photos
      type: aws-s3/v1/bucket
      properties:
        region: eu-west-1
```

Traits, policies, workflow steps and sources take the same form. On the cluster the definition is named `aws-s3-v1-bucket`, and that is what `kubectl get componentdefinitions` shows, but an Application never uses that name.

| `type` | Result |
| --- | --- |
| `aws-s3/v1/bucket` | Uses `aws-s3-v1-bucket`, once its crate, line and name match the reference. |
| `bucket` | Refused when `bucket` is a crate's definition. A one-part name is for definitions in no crate. |
| `v1/bucket` | Refused. A type has one part or three. |
| `aws-s3/1/bucket` | Refused. The line is `vN`, `vNalphaN` or `vNbetaN`. |
| `aws-s3-v1-bucket` | Refused, as the installed name of a crate's definition. |

The error for a one-part name lists the forms to use:

```text
no definition named "bucket"; crate-backed definitions of that name: aws-s3/v1/bucket, aws-s3/v2/bucket; write <crate>/<line>/<name>
```

The installed name gives the same advice:

```text
type "aws-s3-v1-bucket" resolves to crate-backed definition "aws-s3-v1-bucket" (spec.crate="aws-s3"); write <crate>/<line>/<name>
```

[Using Crates in Applications](../../end-user/crates.md) covers this from an application team's side.

### Move to a new line

`aws-s3/v1/bucket` and `aws-s3/v2/bucket` are two definitions, installed side by side, so moving an Application is a change to its `type` you can review like any other:

1. Read the `v2` definition's parameters. A new line can add, remove or rename them.
2. Change `type` to `aws-s3/v2/bucket`, and the properties to match.
3. Apply the Application.

Move one Application at a time. For a worked example, see [Move an Application to v2](./crate-crossplane.md#move-an-application-to-v2).

## Upgrade the crate

Change `version` on the installer Application, or deploy the new version:

```shell
vela crate deploy aws-s3 --registry catalog --version 1.1.0 -n team-a
```

KubeVela fetches the new version and updates `crate-aws-s3`: it installs the lines the new version enables, updates what changed, and removes what the new version no longer has. Once the tiers are healthy, the command prints the version it installed.

### Deprecated lines

A line the new version leaves out is removed only if no Application uses it. If one does, the line's definitions stay, **deprecated**:

- They carry the label `definition.oam.dev/deprecated: "true"`, and in `definition.oam.dev/deprecated-by` what left them out, such as `crate:aws-s3@1.1.0`.
- An Application already using one keeps working, and is admitted with a warning.
- A new use is refused, unless the Application lists the type in its `app.oam.dev/allow-deprecated` annotation.
- Once nothing uses the line, the next render of the crate removes it, auxiliary objects and all.

`vela crate describe aws-s3` shows the line's state, and why each definition is kept:

```text
aws-s3: installed (2.0.0)
Registry: catalog

LINE	STATE     	SOURCE
v1  	deprecated
v2  	installed

DEFINITION      	TYPE               	NAMESPACE	LIFECYCLE
aws-s3/v1/bucket	ComponentDefinition	team-a   	deprecated: left out by crate aws-s3@2.0.0
aws-s3/v1/tags  	TraitDefinition    	team-a   	deprecated: left out by crate aws-s3@2.0.0
aws-s3/v2/bucket	ComponentDefinition	team-a
aws-s3/v2/tags  	TraitDefinition    	team-a
```

The crate renders when its installer Application changes, such as a new `--version`, `--set` or `--line`. Moving the last Application off a line doesn't render it, and nor does `vela crate deploy` again with the same flags, since the installer Application is unchanged. To remove the line straight away, restart the installer's workflow:

```shell
vela workflow restart crate-aws-s3-deploy -n team-a
```

The same goes for a line `skipLines` or `onlyLines` leaves out, or a line whose `enabled` condition turns false. `vela def list-deprecated` lists every deprecated definition, across crates and addons. The whole lifecycle, including retiring a definition outright, is in [Deprecating and retiring definitions](../cue/definition-lifecycle.md).

## Change the namespace of an install

This removes the crate's definitions until the new install is done, so move every Application off them first.

1. Delete the installer Application:

   ```shell
   kubectl -n team-a delete application crate-aws-s3-deploy
   ```

2. Wait until the crate's Application is gone:

   ```shell
   kubectl -n vela-system get application crate-aws-s3
   ```

3. Install the crate in the new namespace.

## Uninstall a crate

Delete the installer Application. KubeVela deletes `crate-aws-s3` and every object of the crate, definitions included.

```shell
kubectl -n team-a delete application crate-aws-s3-deploy
```

Move every Application off the crate's definitions first.

## Troubleshooting

| Error or symptom | Cause | What to do |
| --- | --- | --- |
| `crate-as-component is disabled; enable the EnableCrateComponent feature gate` | The feature gate is off. | Turn it on, as at the top of this page. |
| `installing a crate needs the right to create Applications in namespace "vela-system"` | The user who applies the installer Application cannot create Applications in `vela-system`. | Ask a cluster admin to install the crate, or to give you that right. |
| `cannot create object: namespaces "team-a" not found` | The install namespace does not exist. | Create it and install again. |
| `is not a configured crate or addon registry; configured: [catalog]` | Admission refused the Application: `registry` names no configured registry. | Use a name from `vela crate registry list`. |
| `crate registry "photos-store" not found; configured registries: catalog` | `--registry` names no configured registry, or the registry was deleted after admission. | Use a name from `vela crate registry list`. |
| `namespace is no longer accepted` | The component sets `namespace`. | Remove it, and apply the installer Application in the namespace you want. |
| `existing object Application vela-system/crate-aws-s3 is managed by other application team-a/crate-aws-s3-deploy` | The crate is already installed by another installer Application. | Use that install, or uninstall it first. |
| `tier "aws-s3-v1-aux" is not ready: ...` | An object in that tier never became ready. | Run `vela status crate-aws-s3 -n vela-system` and read the tier's message. |
| `no definition named "<name>"; crate-backed definitions of that name` | The Application uses a crate definition's short name, such as `bucket`. | Use one of the `<crate>/<line>/<name>` forms the message lists. |
| `resolves to crate-backed definition` | The Application uses a crate definition's installed name, such as `aws-s3-v1-bucket`. | Use `<crate>/<line>/<name>`. |
| `is deprecated: crate aws-s3@1.1.0, as it is enabled now, no longer installs it` | A new use of a deprecated line. | Move to a current line, or list the type in `app.oam.dev/allow-deprecated` while you plan the move. |

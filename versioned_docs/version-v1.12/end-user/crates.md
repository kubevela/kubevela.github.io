---
title: Using Crates in Applications
---

A [crate](../platform-engineers/crate/intro.md) is a versioned bundle of definitions, with the objects they need, published by your platform team. This page covers installing one from an Application with the `type: crate` component, and using the definitions it brings.

:::info
The `type: crate` component is alpha in KubeVela 1.12, behind the `EnableCrateComponent` feature gate, which is off by default. Your platform team switches it on:

```shell
helm upgrade kubevela kubevela/vela-core -n vela-system --version 1.12.0 --reset-then-reuse-values \
  --set featureGates.enableCrateComponent=true --wait
```

`--reset-then-reuse-values` needs Helm 3.14 or later. It starts from the new chart's defaults, applies the values you set before, then the `--set` above, so the chart's new defaults are not lost the way they are with `--reuse-values`.
:::

## Before you start

You need a crate registry configured on the cluster, and the crate published to it. Registries are added with `vela crate registry add`, covered in [Crate Registries](../platform-engineers/crate/crate-registry.md), and crates published with `vela crate publish`, covered in [Build and Publish a Crate](../platform-engineers/crate/crate-author.md). `vela crate deploy` installs a crate from the command line instead of an Application, and is covered in [Install and Use a Crate](../platform-engineers/crate/crate-install.md).

## Installing a crate

This Application installs version `1.0.0` of the `store` crate from the registry named `crates`:

```yaml
apiVersion: core.oam.dev/v1beta1
kind: Application
metadata:
  name: store-deploy
  namespace: default
spec:
  components:
    - name: store
      type: crate
      properties:
        crate: store
        registry: crates
        version: "1.0.0"
```

```shell
kubectl apply -f application.yaml
```

The crate component fetches the crate, decides which of its lines install, and renders the crate's own Application, `crate-store` in `vela-system`, which `store-deploy` owns. That owned Application installs the crate's objects and definitions in order, and the `store` component is healthy once it is.

The definitions install into the namespace of the Application that installs the crate, `default` here. A crate installs once per cluster: installing the same crate again from an Application in another namespace fails, because `crate-store` already belongs to the first install.

## Properties

| Property | Type | Default | Meaning |
| --- | --- | --- | --- |
| `crate` | string | the component name | The crate's name, as in its `_crate.cue`. |
| `registry` | string | `""` | A crate registry added with `vela crate registry add`. Empty selects the only configured registry, or the one named `catalog` when there are several. |
| `version` | string | `""` | The crate version: an exact version (`1.0.0`), or a semver range (`~1.2.0`) that selects the highest matching published version, checked again at most every 10 minutes. Empty selects the highest published version when the Application's workflow runs. This is the crate's version, not an API line. |
| `parameters` | object | | Values for the parameters the crate declares. The crate's `enabled` conditions read them. A value its schema does not accept is refused, naming the field. |
| `onlyLines` | list of string | | Install only these API lines. Not with `skipLines`. See [Choosing lines](#choosing-lines). |
| `skipLines` | list of string | | Leave these API lines out. Not with `onlyLines`. See [Choosing lines](#choosing-lines). |
| `deprecatedLines` | map of string | | Lines kept for the Applications that use them although `onlyLines` or `skipLines` leaves them out, each with the `addon:<addon>@<version>` that first left it out. An addon upgrade sets it; don't write it by hand. |
| `auxiliary` | bool | `true` | `false` installs only the crate's definitions, not its auxiliary objects. |
| `runtimeClusters` | object | | Clusters for the crate's runtime objects. See [Placement](#placement). |
| `runtimeClusters.clusters` | list of string | | Cluster names, as `vela cluster list` shows them. `local` is the hub. Not with `clusterLabelSelector`. |
| `runtimeClusters.clusterLabelSelector` | map of string | | Cluster labels, all of which must match. Not with `clusters`. |
| `runtimeClusters.allowEmpty` | bool | `false` | Succeed when `clusterLabelSelector` matches no cluster. A name in `clusters` that is not a cluster always fails. |

There is no `namespace` property. Setting one fails the component: the definitions always install into the installing Application's namespace.

:::caution
`vela crate deploy --no-auxiliary` refuses to run while the crate has auxiliary objects installed, since it would delete them. The component does not check this, so set `auxiliary: false` on a fresh install, not on one that already has its auxiliary objects.
:::

### Versions and upgrades

A range or an empty `version` is resolved again when the Application's workflow runs (at most every 10 minutes, as the result is cached), so it can pick up a newer release without the properties changing. To upgrade deliberately, pin an exact `version` and change it. A range that matches nothing fails the render and leaves what is installed alone.

### Parameters

```yaml
      properties:
        crate: aws-s3
        registry: org-crates
        version: "~1.0.0"
        parameters:
          platformVersion: v2
```

Changing a parameter and re-applying can switch a line on or off. A line switched off while you still use its definitions is kept, deprecated; see [Deprecated and retired definitions](#deprecated-and-retired-definitions).

## Using the crate's definitions

Reference a crate's definitions by `<crate>/<line>/<name>`, the fully qualified form (Form 3):

```yaml
apiVersion: core.oam.dev/v1beta1
kind: Application
metadata:
  name: photos
  namespace: default
spec:
  components:
    - name: photos
      type: store/v1/bucket
      properties:
        bucketName: photos
```

The same form works for traits, policies, workflow steps and sources. The line is part of the type, so moving to a new line is an edit you can review in a pull request:

```yaml
# Before
type: store/v1/bucket
# After
type: store/v2/bucket
```

`store/v1/bucket` is installed as the `ComponentDefinition` `store-v1-bucket`, and that is the name `kubectl get componentdefinitions` shows. Use the reference in Applications, not the installed name.

| You write | What happens |
| --- | --- |
| `store/v1/bucket` | Resolves to `store-v1-bucket`, once its crate, line and name agree with the reference. |
| `bucket` | Only matches a definition named `bucket` that belongs to no crate. If `bucket` is a crate definition, it is refused with a message telling you to use the full form; if no such definition exists but crate definitions named `bucket` do, the message lists them. |
| `v1/bucket` | Refused: a reference has one segment or three, never two. |

## Choosing lines

By default every line the crate enables installs. Two properties narrow that; set one or the other:

| Property | Meaning |
| --- | --- |
| `onlyLines` | Install only these lines. A line added in a later crate version does not install. |
| `skipLines` | Leave these lines out. Every other line is left to the crate, including one added in a later version. |

Neither can switch on a line the crate leaves out. To install only `v2`:

```yaml
      properties:
        crate: store
        onlyLines: [v2]
```

`vela crate deploy --line v2` writes the same selection. A line name that is not `v<N>`, `v<N>alpha<N>` or `v<N>beta<N>` is refused, and so is a line the crate does not have.

## Placement

In a multi-cluster setup, each of a crate's auxiliary objects is either a hub object, which stays on the cluster where KubeVela runs, or a runtime object, which goes to the clusters `runtimeClusters` names. The crate's author decides which is which; see [Placement](../platform-engineers/crate/crate-multicluster.md). **The crate's definitions always install on the hub.**

```yaml
      properties:
        crate: store
        registry: crates
        version: "1.0.0"
        runtimeClusters:
          clusters:
            - spoke
```

Set `clusters` or `clusterLabelSelector`, not both. Without `runtimeClusters`, the runtime objects go to every cluster, the hub included, and to each cluster that joins later; on a single cluster that is the hub alone. An empty `clusterLabelSelector: {}` means the same.

`runtimeClusters` is the installer's choice of clusters; the crate's own `placement: "hub" | "runtime"` is its author's choice of class. 1.12.0-alpha.3 called this property `placement`, which is still read until v1.13; do not set both.

## Deprecated and retired definitions

A definition is deprecated when a crate keeps it only because Applications still use it: a newer crate version dropped its line, the line's `enabled` turned false, or `skipLines` or `onlyLines` left it out. It carries the label `definition.oam.dev/deprecated: "true"` and, in `definition.oam.dev/deprecated-by`, the crate or addon version that left it out, such as `crate:store@1.1.0`.

| Your Application | Admission |
| --- | --- |
| Already used the deprecated definition before this change | Admitted, with a warning |
| Lists it in `app.oam.dev/allow-deprecated` | Admitted, with a warning |
| The definition carries `definition.oam.dev/permit-deprecated-usage: "true"` | Admitted, with a warning |
| Starts using it otherwise | Refused |

A refused new use reads like this, naming the path, the reference and what left it out:

```text
Error from server: error when creating "reports.yaml": admission webhook "validating.core.oam.dev.v1beta1.applications" denied the request:
  1) "spec.components[0].type": component type store/v1/bucket is deprecated: crate store@1.1.0, as it is enabled now, no longer installs it; to use it anyway, list it in the app.oam.dev/allow-deprecated annotation.
```

To start using it anyway while you plan the move, list it in the annotation, comma separated, as you wrote it in `type` or by its installed name:

```yaml
apiVersion: core.oam.dev/v1beta1
kind: Application
metadata:
  name: photos
  annotations:
    app.oam.dev/allow-deprecated: store/v1/bucket
spec:
  components:
    - name: photos
      type: store/v1/bucket
      properties:
        bucketName: photos
```

The annotation is a per-definition escape hatch, meant for a migration window, not for good. A deprecated definition is removed once no Application uses it, the next time the crate renders: when `store-deploy` changes, or its workflow runs again. Moving the last Application off doesn't trigger that on its own; `vela workflow restart store-deploy` does.

A **retired** definition, labelled `definition.oam.dev/retired: "true"` by an operator, admits no new use at all: `component type store/v1/bucket is retired and cannot be used`. An Application already using it is admitted with a warning, and stops reconciling until it moves off.

See [Deprecating and retiring definitions](../platform-engineers/cue/definition-lifecycle.md) for the full lifecycle.

## Checking the install

`vela status store-deploy` shows the crate component's health and a message counting the owned Application's components:

| Message | Meaning |
| --- | --- |
| `Ready:5/5` | Every component of `crate-store` is healthy. |
| `Ready:3/4 store-v1-aux unhealthy` | One is not; the first unhealthy one is named. A tier that has not started yet is not counted. Look at it with `vela status crate-store -n vela-system`. |
| `Ready:<n>/<total> <phase>` | All components are healthy but the owned Application has not finished, for example `workflowFailed`. |
| `pending` | The owned Application has no status yet. |

The component is healthy only once `crate-store` is running with every component healthy, and the owned Application holds each line's definitions back until what backs them is ready. `vela crate list` and `vela crate describe store` show the installed version, lines and definitions; see [The crate CLI and registries](../platform-engineers/crate/crate-install.md).

## What the crate component records

The owned Application, `crate-<name>` in `vela-system`, is labelled `definition.oam.dev/crate: <name>` and records what it installed in its annotations. `json.Marshal` sorts the keys, so the values are stable across reconciles.

| Annotation | Value |
| --- | --- |
| `crates.oam.dev/version` | The crate version actually fetched, such as `1.0.0`, even when `version` was a range or empty. |
| `crates.oam.dev/lines` | Every line and whether it installed, as JSON: `{"v1":true,"v2":false}`. |
| `crates.oam.dev/origin` | Where the crate was read: `{"name":"store","version":"1.0.0","registry":"crates","range":"~1.0.0","revision":"1.0.0@sha256:..."}`. Absent for a crate rendered from a directory. |
| `crates.oam.dev/line-sources` | The definition module each installed line names, with the revision read: `{"v2":{"name":"kit-defs","version":"2.3.0","revision":"2.3.0@sha256:..."}}`. Absent when no line names one. |
| `app.oam.dev/publishVersion` | `crate-<name>-<version>-<hash>`: the Application's own, new whenever what it installs changes, so it never takes the installing Application's. |

1.12.0-alpha.3 wrote the version as `definition.oam.dev/crate-version`, which is still read until v1.13.

The `crate` definition itself carries `definition.oam.dev/redispatch-on-workflow-run: "true"`, which is what makes every workflow run fetch and apply the crate again.

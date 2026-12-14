---
title: Definition Version Control
---

Every [definition](../getting-started/definition.md) (component, trait, policy, workflow step and source) keeps its history as DefinitionRevisions. An Application can pin a revision, so a change to the definition doesn't reach it, or follow a version range, so it picks up compatible releases.

## When to use this

You change a definition in a way that would break the Applications already using it. Publish it as a new major version: Applications pinned to `@v1` keep the old behaviour, and those with `autoUpdate` move only within their range.

## How revisions are named

KubeVela cuts a new DefinitionRevision each time a definition's content changes. Applying the same content again, or upgrading KubeVela, doesn't cut one.

| The definition sets | Revision names | Pin it in an Application as |
| --- | --- | --- |
| No `spec.version` | Numbered: `webservice-v1`, `webservice-v2`, ... | `webservice@v2` |
| `spec.version: 1.2.5` ([Semantic Versioning](https://semver.org/), `MAJOR.MINOR.PATCH`) | By version: `configmap-component-v1.2.5` | `configmap-component@v1.2.5` |

A definition can't set both `spec.version` and the `definitionrevision.oam.dev/name` annotation.

List a definition's revisions with `vela def get`:

```shell
vela def get webservice --revisions
```

```console
NAME      	REVISION	TYPE     	HASH
webservice	1       	Component	dfa072dac5088ed8
webservice	2       	Component	519e11eb7cbe9cdd
```

To read the parameters of one revision, pass its number to `vela show`:

```shell
vela show webservice --revision 1
```

## Choosing a revision in an Application

The `type` of a component, trait, policy, workflow step or source picks the revision. On a definition that sets `spec.version`, `@v...` names a version (unless `--legacy-definition-revision-pins` is set, see [Controller settings](#controller-settings)); on one that does not, `@vN` names revision N:

| `type` | What the Application uses |
| --- | --- |
| `configmap-component` | The definition as it is now, each time the Application renders. |
| `configmap-component@v1.2.5` | Exactly version `1.2.5`, the revision `configmap-component-v1.2.5`. |
| `configmap-component@v1.2` | The highest `1.2.x` version. |
| `configmap-component@v1` | The highest `1.x.x` version. |
| `webservice@v2`, where `webservice` sets no `spec.version` | Revision 2, `webservice-v2`. |

A range resolves to the highest version it covers when the Application is rendered. `app.oam.dev/autoUpdate` decides whether a running Application moves when a new version in its range appears:

| `app.oam.dev/autoUpdate` | When a new matching version is applied |
| --- | --- |
| `"true"`, or unset while `--application-default-auto-update` is on and `app.oam.dev/publishVersion` is not set | The Application moves to it on its next resync (every 5 minutes by default) or its next change, and gets a new ApplicationRevision. |
| `"false"`, or unset while `--application-default-auto-update` is off or `app.oam.dev/publishVersion` is set | The Application stays on the version its current ApplicationRevision rendered, until its spec or `app.oam.dev/publishVersion` changes. |

A pin to a version no release matches, such as `configmap-component@v3` with no `3.x.x`, is refused. Without `--legacy-definition-revision-pins`, revisions named by number never match a version: `configmap-component@v2` is refused when there is no `2.x.x` release, even if a revision `configmap-component-v2` exists from before the definition set `spec.version`. An Application already running on such a pin keeps running from its current ApplicationRevision, with a `DefinitionPinRefused` Warning event, and its next spec change is refused; one that auto-updates stops rendering. Pin a release instead.

A pinned type only ever loads a revision of the definition named before the `@`, read from the namespace that definition is found in: the Application's namespace if it has a definition of that name, otherwise `vela-system`. A revision of another definition is refused even when its name matches: `my-comp@vault-v1` names `my-comp-vault-v1`, which belongs to `my-comp-vault`, so the Application is refused.

The webhook refuses an Application that sets both `app.oam.dev/autoUpdate: "true"` and `app.oam.dev/publishVersion`. Use one or the other.

## Controller settings

| Flag | Chart value | Default | What it does |
| --- | --- | --- | --- |
| `--application-default-auto-update` | `controllerArgs.defaultAutoUpdate` | `false` | The default for `app.oam.dev/autoUpdate`, for an Application that sets neither it nor `app.oam.dev/publishVersion`. Set the annotation to `"false"` to opt an Application out. Turning the default on cuts a new revision, and redeploys, each such Application whose definitions changed since its last revision. |
| `--allow-crate-revision-pins` | `controllerArgs.allowCrateRevisionPins` | `false` | Whether a [crate](../platform-engineers/crate/intro.md) type may take a pin. When false, `s3/v1/bucket@v3` is refused at admission and render: the line (`v1`) already pins the API, and the Application that installs the crate sets its version. |
| `--legacy-definition-revision-pins` | `controllerArgs.legacyDefinitionRevisionPins` | `false` | Deprecated, a migration aid: read `@vN` on a definition that sets `spec.version` as revision N where one exists, and a range only for an auto-updating Application, as KubeVela v1.11 did. |

vela-core publishes these settings in the ConfigMap `kubevela-controller-settings` in `vela-system`. `vela dry-run` takes its `--legacy-definition-revision-pins`, `--allow-crate-revision-pins` and `--application-default-auto-update` defaults from there, so it resolves types as the controller does.

The label vela-core puts on what a range rendered names the version it resolved to: `configmap-component@v1.2` is labelled `configmap-component-v1.2.7`.

Upgrading from v1.11: see [Definition version pins](../upgrade-guides/v1.12/index.md#definition-version-pins).

## Walkthrough

This publishes `configmap-component` at three versions and shows which one an Application with `autoUpdate` renders. Each version writes its own number into the ConfigMap, so you can read it back.

1. Create the namespace the Application runs in:

   ```shell
   kubectl create namespace test
   ```

2. Save this as `configmap-component-1.2.5.yaml` and apply it with `kubectl apply -f configmap-component-1.2.5.yaml`:

   ```yaml
   apiVersion: core.oam.dev/v1beta1
   kind: ComponentDefinition
   metadata:
     name: configmap-component
     namespace: vela-system
   spec:
     version: 1.2.5
     workload:
       definition:
         apiVersion: v1
         kind: ConfigMap
     schematic:
       cue:
         template: |
           output: {
             apiVersion: "v1"
             kind:       "ConfigMap"
             metadata: name: context.name
             data: version: "1.2.5"
           }
   ```

3. Publish version `2.5.0`, the breaking release. Apply the same file with `version: 2.5.0` and `data: version: "2.5.0"`:

   ```yaml
   apiVersion: core.oam.dev/v1beta1
   kind: ComponentDefinition
   metadata:
     name: configmap-component
     namespace: vela-system
   spec:
     version: 2.5.0
     workload:
       definition:
         apiVersion: v1
         kind: ConfigMap
     schematic:
       cue:
         template: |
           output: {
             apiVersion: "v1"
             kind:       "ConfigMap"
             metadata: name: context.name
             data: version: "2.5.0"
           }
   ```

4. List the revisions:

   ```shell
   kubectl get definitionrevision -n vela-system | grep configmap-component
   ```

   ```console
   configmap-component-v1.2.5   1          1a4f3ac77e4fcfef   Component
   configmap-component-v2.5.0   2          e61e9b5e55b01c2b   Component
   ```

5. Deploy an Application that follows the `v1` range:

   ```yaml
   apiVersion: core.oam.dev/v1beta1
   kind: Application
   metadata:
     name: test-app
     namespace: test
     annotations:
       app.oam.dev/autoUpdate: "true"
   spec:
     components:
       - name: comptest
         type: configmap-component@v1
   ```

   It renders `1.2.5`, the highest version in `v1`. `2.5.0` is outside the range:

   ```shell
   kubectl get cm comptest -n test -o jsonpath='{.data.version}'
   ```

   ```console
   1.2.5
   ```

6. Publish `1.2.7`, a fix inside the `v1` range. Apply the same definition again with `version: 1.2.7` and `data: version: "1.2.7"`.

   The Application moves to `1.2.7` on its next resync, up to 5 minutes later, or as soon as you change it. Then:

   ```shell
   kubectl get cm comptest -n test -o jsonpath='{.data.version}'
   ```

   ```console
   1.2.7
   ```

7. List the revisions again:

   ```shell
   kubectl get definitionrevision -n vela-system | grep configmap-component
   ```

   ```console
   configmap-component-v1.2.5   1          1a4f3ac77e4fcfef   Component
   configmap-component-v1.2.7   3          86d7fb1a36566dea   Component
   configmap-component-v2.5.0   2          e61e9b5e55b01c2b   Component
   ```

To clean up, run `kubectl delete application test-app -n test` and `kubectl delete componentdefinition configmap-component -n vela-system`.

## How long revisions are kept

vela-core keeps a limited number of unused revisions per definition, set by its `--definition-revision-limit` flag (the Helm chart's `definitionRevisionLimit`, 2 by default), and deletes the oldest beyond it. A revision that an Application pins with `@v...` is never deleted and doesn't count against the limit.

## Setting the version in a CUE definition

In a CUE definition, put `version` under `attributes`. Leave it out if you don't need semantic versions, and revisions are numbered instead.

```cue
"configmap-component": {
	type: "component"
	attributes: {
		workload: definition: {
			apiVersion: "v1"
			kind:       "ConfigMap"
		}
		version: "1.2.5"
	}
}

template: {
	output: {
		apiVersion: "v1"
		kind:       "ConfigMap"
		metadata: name: parameter.name
		data: version: "1.2.5"
	}

	parameter: {
		// +usage=Name of the ConfigMap.
		name: string
	}
}
```

:::tip
To stop Applications from following a definition's latest content by accident, an admission webhook of your own can add a revision to any `type` that doesn't set one.
:::

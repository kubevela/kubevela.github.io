---
title: Health with kstatus
---

A definition's `healthPolicy` can hand the question "is this ready?" to [kstatus](https://github.com/kubernetes-sigs/cli-utils/tree/master/pkg/kstatus), the readiness rules `kubectl rollout status`, Flux and Argo CD already use. It is opt-in per definition: a definition that does not ask behaves exactly as before.

This page covers the `kstatus` block in a health policy, its strict mode and exclusions, the `kstatus` parameter of the built-in `k8s-objects` component, the Application's `Ready` condition, and how crates use all of it to wait for their auxiliary objects.

:::note
KubeVela v1.12 and later. See [Definition Health & Status](./definition_health_status.md) for `isHealth`, `customStatus` and `details`, which this builds on.
:::

## Why

A component with no `healthPolicy` is healthy as soon as its objects are applied. That is most components, and `k8s-objects`, which wraps arbitrary objects, has no policy at all. So a Deployment stuck rolling out, a Job that failed, or a custom resource reporting `Ready=False` all read healthy, and the next workflow step runs against something that is not there.

Writing a correct `isHealth` for every kind does not scale. kstatus already knows the rules for the built-in kinds and the conventions custom resources follow.

## Switching it on

Add a `kstatus` block to the definition's `healthPolicy`:

```cue
"bucket": {
	type: "component"
	attributes: status: healthPolicy: #"""
		kstatus: enabled: true
		"""#
}
```

The block checks the definition's `output` and every `outputs` entry. Each one must read `Current` for the component to be healthy.

| Field | Default | Meaning |
|---|---|---|
| `enabled` | `false` | Switches kstatus on. Nothing else in the block does. |
| `strict` | `false` | Wait for positive evidence of readiness from kinds kstatus has no rules for. See [Strict mode](#strict-mode). |
| `exclude` | `[]` | Outputs or objects not checked. See [Leaving objects out](#leaving-objects-out). |

### With `isHealth`

The block and `isHealth` are ANDed: the component is healthy only when both are. A policy with an enabled block needs no `isHealth` of its own; without one, kstatus decides alone.

```cue
healthPolicy: #"""
	kstatus: enabled: true
	isHealth: context.output.status.readyReplicas >= 2
	"""#
```

A policy with neither an `isHealth` nor an enabled block fails to evaluate, as a policy without `isHealth` always has.

### From a parameter

The policy is evaluated with `parameter` in scope, so the block can follow one. The policy sees the parameters as the user wrote them, without the template's defaults, so guard the reference:

```cue
healthPolicy: #"""
	isHealth: true
	if parameter.kstatus != _|_ {
		kstatus: parameter.kstatus
	}
	"""#
```

The block's own defaults apply when it is read, so `kstatus: {enabled: true}` is enough. `isHealth: true` keeps the component healthy once applied when the parameter is left out.

### What kstatus says

| kstatus | Healthy |
|---|---|
| `Current` | Yes |
| `InProgress`, `Failed`, `Terminating`, `NotFound`, `Unknown` | No |

An object kstatus cannot read is `Unknown`, with the error as its message. It never fails the reconcile.

When the component is unhealthy and `customStatus` sets no message, the component's message is `<output> (<Kind>/<name>): <kstatus message>` for the first unhealthy output, the main output before `outputs` in name order (just `<output>:` when the object has no kind or name). A bucket named `orders` whose `Ready` condition says `waiting for the bucket` gives the message `output (Bucket/orders): waiting for the bucket`.

### Reading the results

`customStatus` and `details` see each result as `context.status.kstatus`:

```cue
customStatus: #"""
	message: "bucket \(context.status.kstatus.output.status): \(context.status.kstatus.output.message)"
	"""#
```

| Path | Holds |
|---|---|
| `context.status.kstatus.output` | `status` and `message` for the main output |
| `context.status.kstatus.outputs.<name>` | The same for each `outputs` entry |

An excluded output is left out. The block is read before `details`, so it can read `parameter` and the outputs, but not `context.status`.

## Strict mode

kstatus checks, in order: whether the object is being deleted, whether `status.observedGeneration` has caught up with `metadata.generation`, the `Reconciling` and `Stalled` conditions, its own rules for built-in kinds (Deployment, StatefulSet, DaemonSet, ReplicaSet, Pod, Job, PersistentVolumeClaim, Service, PodDisruptionBudget, CustomResourceDefinition; ConfigMap, Secret and CronJob are always ready), and a `Ready` condition.

**When none of those says anything, kstatus calls the object `Current`.** That is right for objects that never report status. It is wrong for a custom resource whose controller has not got to it yet: before the first reconcile there is no `observedGeneration` and no `Ready`, so a resource created a moment ago reads healthy.

Strict mode is for that case. For a kind kstatus has no rules for, it accepts only positive evidence:

| Evidence | Strict |
|---|---|
| A `Ready=True` condition | Healthy |
| An `Established=True` condition | Healthy |
| `status.observedGeneration` equal to `metadata.generation` | Healthy |
| None of these | Unhealthy: `InProgress`, "no readiness signal yet" |

A `Ready` condition is read before any of that, strict or not: `Ready=False` or `Ready=Unknown` is not ready, even with `observedGeneration` caught up. No other condition is read (`Established` counts only as evidence of readiness), so a resource that reports readiness only as, say, `Available` or `Synced` passes strict once its generation has caught up. Check those conditions in the definition's own health rule (`isHealth`).

Built-in kinds are judged by their own rules either way.

```cue
kstatus: {enabled: true, strict: true}
```

Use strict for objects you know report readiness. Plain kinds kstatus has no rules for, such as `ServiceAccount`, `Role` or `Namespace`, carry no status at all, so strict never calls them ready: exclude them.

## Leaving objects out

Each `exclude` entry matches when every field it sets matches:

| Field | Matches |
|---|---|
| `output` | The output's name. The main output is `output`. |
| `group`, `kind`, `name` | The object's API group, kind and name. |

```cue
kstatus: {
	enabled: true
	strict:  true
	exclude: [
		{output: "config"},
		{group: "rbac.authorization.k8s.io", kind: "Role"},
	]
}
```

An entry that sets nothing is an error.

## Mistakes in the block

The block is read strictly, so a typo cannot quietly switch it off. An unknown key, `kstatus: true` (there is no shorthand) or an empty `exclude` entry makes the component unhealthy, with a message naming the problem. The ComponentDefinition and TraitDefinition webhooks also refuse a block written out as a literal, at the top of the policy or inside an `if`; a block built from a parameter is checked when it is evaluated.

| Written | Refused with |
|---|---|
| `kstatus: {enabled: true, strcit: true}` | `healthPolicy: kstatus: unknown field "strcit"` |
| `kstatus: true` | `healthPolicy: kstatus must be a block such as {enabled: true}, not true` |
| `kstatus: {enabled: true, exclude: [{}]}` | `healthPolicy: kstatus.exclude[0] matches on nothing; set output, or group, kind and name` |

## Definitions that extend others

The block belongs to one level of an [`extends`](../cue/definition-inheritance.md) chain, as `isHealth` does. A child that says nothing about health, or adds its own `isHealth`, keeps its parent's kstatus check. A child that replaces its parent's health with `$inherit: false` brings its own block or none. `context.status.kstatus` holds the results of the nearest level whose block is enabled.

## `k8s-objects`

The built-in `k8s-objects` component takes the block as a parameter:

```yaml
apiVersion: core.oam.dev/v1beta1
kind: Application
metadata:
  name: infra
spec:
  components:
    - name: storage
      type: k8s-objects
      properties:
        kstatus:
          enabled: true
          strict: true
          exclude:
            - kind: ServiceAccount
        objects:
          - apiVersion: s3.aws.upbound.io/v1beta1
            kind: Bucket
            metadata:
              name: photos
            spec: {}
          - apiVersion: v1
            kind: ServiceAccount
            metadata:
              name: uploader
```

Without `kstatus`, the component stays healthy once its objects are applied. Output names are list positions (`output`, `objects-1`, `objects-2`, ...), which move when the list changes, so match exclusions on `group`, `kind` and `name` here.

## The Application's `Ready` condition

An Application's `Ready` condition follows its health, so kstatus, Flux and `kubectl wait --for=condition=Ready` can read whether an Application is actually ready:

| Application | `Ready` | Reason | Message |
|---|---|---|---|
| `running`, every component healthy | `True` | `ReconcileSuccess` | |
| A component not healthy | `False` | The phase, capitalised (`Unhealthy`, `RunningWorkflow`, ...) | `<component>: <its message>`, or `<component>: not healthy` when it has none |
| Any other phase | `False` | The phase, capitalised | |
| A reconcile error | `False` | `ReconcileError` | The error |
| Being deleted | `False` | `Deleting` | What it waits for |

```bash
kubectl wait application/shop --for=condition=Ready --timeout=5m
```

Before v1.12, `Ready` meant only that the last reconcile succeeded: it stayed `True` on an unhealthy Application and while its workflow ran again. A tool that waits on `Ready` now waits for a healthy Application.

An Application is a kind kstatus has no rules for, so wrap one in `k8s-objects` with `strict: true`: without it, the Application reads ready the moment it exists, before its first reconcile.

## Crates

A [crate](../crate/intro.md) installs in tiers: its auxiliary objects, then each line's definitions. **An auxiliary tier waits until kstatus reads its objects ready**, so a line's definitions install once what backs them works, not merely once it exists. A line whose auxiliary Deployment never becomes available holds its definitions back, and `vela crate deploy` names the tier when it gives up:

```text
Error: timed out after 1m30s waiting for crate "aws-s3": tier "aws-s3-v1-aux" is not ready: output (Deployment/aws-s3-v1-controller): Available: 0/1
```

The tier's message is the first unhealthy object's, in the `<output> (<Kind>/<name>): <kstatus message>` form above. The definitions tier is healthy once applied, and the [`type: crate` component](../../end-user/crates.md) that installs a crate in an Application waits on the same tiers.

### Tuning a tier

A `kstatus` block in `_crate.cue` sets the crate-wide tier, and one in `v<N>/_version.cue` that line's tier:

```cue
// v1/_version.cue
apiVersion: "v1"
kstatus: strict: true
```

| Field | Default | Meaning |
|---|---|---|
| `enabled` | `true` | `false` makes the tier healthy once applied |
| `strict` | `false` | As [Strict mode](#strict-mode) above |

The tier block has no `exclude`; mark the object instead. Any other key fails the crate's parse, naming the file.

### Marking an object

A comment `+kstatus=exclude` on a line of its own, among the comments at the top of a YAML document or a CUE file, leaves that object out of its tier's check:

```yaml
# auxiliary/compositions.yaml
# Compositions report no readiness of their own.
# +kstatus=exclude
apiVersion: apiextensions.crossplane.io/v1
kind: Composition
metadata:
  name: s3-bucket
---
apiVersion: apiextensions.crossplane.io/v1
kind: CompositeResourceDefinition # no marker: checked
metadata:
  name: xbuckets.aws.example.com
```

```cue
// v1/auxiliary/policy.cue
// +kstatus=exclude
apiVersion: "iam.aws.upbound.io/v1beta1"
kind:       "Policy"
metadata: name: "reader"
```

A marker after content, such as a trailing comment on a field, is not read. Files under `auxiliary/hub/` are marked the same way. Auxiliary objects are files in every crate, DefKit crates included, so this is the one way to mark them.

### Addons

A component that wraps an addon's inline crate waits, strictly, for the crate's Application to report `Ready`. So an addon is not installed until the definitions its crates bring are.

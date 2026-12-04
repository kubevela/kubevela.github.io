---
title: Deprecating and Retiring Definitions
---

import TypeResolution from '@site/src/components/DocDiagrams/TypeResolution';

A definition that is on its way out carries a lifecycle mark: a label or annotation that says whether new Applications may start using it, and whether the ones already using it keep reconciling. The admission webhook and the Application controller both act on these marks, so moving teams off an old definition is a matter of labelling it, not of deleting it and hoping nothing breaks.

This page covers the marks, what admission and the controller do with each, how an Application opts in to a deprecated definition, the marks an addon upgrade sets for you, how a definition takes over an older one's name, and `vela def list-deprecated`.

:::note
KubeVela v1.12 and later. Before v1.12, `custom.definition.oam.dev/deprecated` was informational only. It still only warns, so definitions of your own marked that way keep admitting new uses after the upgrade.
:::

## The marks

| Mark | Where | Meaning |
| --- | --- | --- |
| `definition.oam.dev/deprecated: "true"` | Label | Deprecated: a new use is refused unless the Application opts in. |
| `custom.definition.oam.dev/deprecated: "true"` | Label | The older mark. On its own it only warns: a new use is admitted with a warning, as with `permit-deprecated-usage`. Beside `definition.oam.dev/deprecated` or `deprecated-by`, those decide. |
| `definition.oam.dev/permit-deprecated-usage: "true"` | Label | With `deprecated`: a new use is admitted with a warning, no opt-in needed. On its own it does nothing. |
| `definition.oam.dev/retired: "true"` | Label | Retired: no new use is admitted, and an Application already using it stops reconciling. |
| `definition.oam.dev/deprecated-by: addon:<addon>@<version>` | Annotation | Deprecated by an addon upgrade, which names itself here (`crate:<crate>@<version>` when a crate did). Reads as deprecated with or without the label. See [Deprecated by an addon upgrade](#deprecated-by-an-addon-upgrade). |
| `app.oam.dev/allow-deprecated: <names>` | Annotation, on an **Application** | The deprecated definitions this Application may start using, comma separated. See [Opting in](#opting-in). |

A label counts only when its value is the string `"true"`; `"false"` or any other value is the same as no label. The marks apply to every definition kind an Application names: component types, traits, policies, workflow steps (sub-steps included) and sources. Built-in policy and workflow step types that have no definition object are never checked.

## Deprecating a definition

Label it:

```bash
kubectl label traitdefinition old-scaler -n vela-system definition.oam.dev/deprecated=true
```

From then on, admission treats an Application that names `old-scaler` like this:

| Case | Admission |
| --- | --- |
| The stored Application already used it | Admitted, with a warning |
| The Application lists it in `app.oam.dev/allow-deprecated` | Admitted, with a warning |
| The definition also carries `definition.oam.dev/permit-deprecated-usage: "true"` | Admitted, with a warning |
| Any other new use | Refused |

A use is **new** when the stored Application did not already name that type anywhere. So an Application that has used `old-scaler` all along can still be edited, and adding `old-scaler` to a second component of that Application is not a new use either; a brand new Application naming `old-scaler` is.

A refused write names the field and the way out:

```text
Error from server: error when creating "shop.yaml": admission webhook "validating.core.oam.dev.v1beta1.applications" denied the request:
  1) "spec.components[0].traits[0].type": trait old-scaler is deprecated; to use it anyway, list it in the app.oam.dev/allow-deprecated annotation.
```

An admitted use gets an admission warning on every write, which `kubectl` prints:

```text
Warning: spec.components[0].traits[0].type: trait old-scaler is deprecated
```

Nothing changes for the controller: an Application using a deprecated definition renders and reconciles as before.

### Deprecating without refusing

Where you want the warning but not the refusal, for a definition you plan to retire some time but that teams may still start on, add `permit-deprecated-usage` beside the deprecated label:

```yaml
metadata:
  labels:
    definition.oam.dev/deprecated: "true"
    definition.oam.dev/permit-deprecated-usage: "true"
```

KubeVela's own deprecated built-ins (`raw`, `pvc`, `ingress`, `envbinding` and the others; `vela def list-deprecated` lists them) are labelled this way, so they warn but are never refused.

## Opting in

An Application that must start using a deprecated definition, say while a team migrates, lists it in the `app.oam.dev/allow-deprecated` annotation:

```yaml
apiVersion: core.oam.dev/v1beta1
kind: Application
metadata:
  name: shop
  annotations:
    app.oam.dev/allow-deprecated: "old-scaler, aws-s3/v1/bucket"
spec:
  components:
    - name: web
      type: webservice
      properties:
        image: nginx
      traits:
        - type: old-scaler
          properties: {}
```

The value is a comma separated list, spaces allowed. Each entry matches a definition either as the Application writes it in `type` (`aws-s3/v1/bucket` for a [crate](../crate/intro.md) definition) or by its installed name (`aws-s3-v1-bucket`). The write is admitted, still with a warning for each deprecated use.

The opt-in is per definition, never "everything", and it is meant as a stop-gap: once the Application has moved off, take the name out of the annotation.

## Retiring a definition

When a definition must stop being used, label it retired:

```bash
kubectl label traitdefinition old-route -n vela-system definition.oam.dev/retired=true
```

Retiring is stronger than deprecating, and it reaches Applications that already use the definition.

| | New use | Application already using it |
| --- | --- | --- |
| Admission | Refused, with no opt-in: `app.oam.dev/allow-deprecated` does not apply | Admitted with a warning, so it can still be edited to move off |
| Controller | (never admitted) | Not reconciled while it names the definition |

The refusal reads:

```text
Error from server: error when creating "shop.yaml": admission webhook "validating.core.oam.dev.v1beta1.applications" denied the request:
  1) "spec.components[0].traits[0].type": trait old-route is retired and cannot be used.
```

and the warning on an Application that already used it:

```text
Warning: spec.components[0].traits[0].type: trait old-route is retired: the Application does not reconcile while it uses it
```

### What the controller does

Before it renders anything, the controller checks every component type, trait, policy and workflow step the Application names. If any is retired, it stops there:

- The Application's phase is `unhealthy`.
- A `DefinitionsActive` condition is set to `False`, with reason `DefinitionRetired` and a message naming each retired definition, for example `uses retired definitions: trait old-route; it is not reconciled until they are removed, and what it deployed keeps running`.
- `Ready` goes `False` with the same reason and message.
- A Warning event with reason `DefinitionRetired` is recorded on the Application.

Nothing is rendered, dispatched or garbage collected, so **what the Application deployed keeps running**, untouched, until the Application is edited off the retired definition. Deleting the Application still works as usual. Once it no longer uses a retired definition, `DefinitionsActive` turns `True`.

```bash
kubectl get application shop -o jsonpath='{.status.conditions[?(@.type=="DefinitionsActive")].message}'
```

:::caution
Retire a definition only once nothing uses it, or once you have told the owners of what does. Every Application still naming it freezes on the next reconcile. List those Applications first; [`vela def list-deprecated`](#listing-deprecated-definitions) shows which definitions are marked, not who uses them.
:::

To bring a definition back, remove the label (`kubectl label ... definition.oam.dev/retired-`). Applications using it reconcile again on their next reconcile.

## Deprecated by an addon upgrade

You rarely set these marks on an addon's definitions yourself. When an [addon](/addons/developer/make-your-own-addon) upgrade would leave out a definition that Applications on the hub still use, the addon keeps it installed and marks it deprecated instead:

| Left out | Kept as | Removed |
| --- | --- | --- |
| A definition from the addon's own `definitions/` | `definition.oam.dev/deprecated: "true"`, `definition.oam.dev/deprecated-by: addon:<addon>@<version>` | Automatically, by the next upgrade after nothing uses it |
| A crate line, or one definition of a line | The same marks, on each definition kept | Automatically, by the next upgrade after nothing uses it |

The same applies when an upgrade of a [conditional addon](/addons/developer/conditional-addons) leaves something out because its scenario no longer holds: the line or definition stays, deprecated, while it is in use. A refused new use then says which addon version left it out:

```text
Error from server: error when creating "batch-jobs.yaml": admission webhook "validating.core.oam.dev.v1beta1.applications" denied the request:
  1) "spec.components[0].type": component type aws-s3/v1/bucket is deprecated: addon aws@1.3.0, as it is enabled now, no longer installs it; to use it anyway, list it in the app.oam.dev/allow-deprecated annotation.
```

This holds whether the addon is upgraded with `vela addon upgrade` or `vela addon enable`, or installed by an Application's `addon` component. `vela addon status <addon>` lists what each upgrade deprecated and the Applications still using it:

```text
Deprecated crate definitions (kept while in use; the next upgrade removes them once unused):
  ComponentDefinition aws-s3/v1/bucket: left out by addon aws@1.3.0, used by production/data-processing, staging/batch-jobs
```

:::note
`definition.oam.dev/deprecated-by` holds `crate:<crate>@<version>` when a crate, not an addon, left the definition out, including a crate installed by a `type: crate` component with no addon involved. The CLI shows either as `addon aws@1.3.0` or `crate aws-s3@1.1.0`.
:::

## Replacing a definition

Deprecating asks every team to edit their Applications. When the new definition takes the same parameters as the old one, or near enough, there is a gentler road: the new definition declares the older names it replaces, and an Application that names an old type renders through the new definition instead. Nobody has to touch their Application, and the old definition can go.

Declare it in the definition's header, beside `type` and `description`:

```cue
"kserve/v1/inference": {
	type:        "component"
	description: "A KServe InferenceService."
	replaces: ["kserve-inference"]
}
template: {
	// ...
}
```

`replaces` is a list. Each entry is a definition name, such as `kserve-inference`, or a crate reference, `<crate>/<line>/<name>`, so a definition in one crate line can take over from one in an older line. A pinned entry such as `kserve-inference@v2` is refused: a pinned type always renders that revision, and is never redirected. The same header works for `vela def apply`, an addon's `definitions/`, and a crate line deployed by an addon or by `vela crate deploy`.

On the cluster, the definition carries one label per old name and an annotation holding the names exactly:

```yaml
metadata:
  labels:
    replaces.definition.oam.dev/kserve-inference: "true"
  annotations:
    definition.oam.dev/replaces: kserve-inference
```

A name that is not a valid label name of 63 characters or fewer, a crate reference among them, gets a label keyed by a short digest of the name instead. The annotation is what counts; the label is only how the controller finds it. Don't write either by hand: they are derived from `replaces`, and a definition whose labels and annotation disagree is refused.

### How a type resolves

An Application naming `kserve-inference` resolves like this:

<TypeResolution />

1. The type is **redirected** to a definition of the **same kind** that replaces `kserve-inference`, wherever the Application would find a definition: its own namespace, then `vela-system` (`vela dry-run --definition-namespace` adds the namespace it names in between). This holds while a definition named `kserve-inference` is still installed. A component type can be redirected to a ComponentDefinition or a WorkloadDefinition.
2. Two definitions replacing the same name in one namespace are refused, naming both, so the Application has to name the one it means.
3. Otherwise, the definition named `kserve-inference` is used, as always. **A pinned type, `kserve-inference@v1`, is never redirected**: it skips the first step and renders the revision it names.

Only one hop is taken: if `kserve/v1/inference` is itself replaced later, an Application naming `kserve-inference` does not follow it on. A trait never replaces a component type, and so on across kinds.

Admission warns at the path that names the old type:

```text
Warning: spec.components[0].type: type "kserve-inference" is redirected to "kserve/v1/inference"
```

The controller records a `TypeRedirected` event on the Application each time it renders through the replacement, with the message `type "kserve-inference" is redirected to "kserve/v1/inference"`, and the Application carries a `Redirected` condition listing every type it redirects:

```yaml
status:
  conditions:
    - type: Redirected
      status: "True"
      reason: TypeRedirected
      message: 'component type "kserve-inference" is redirected to "kserve/v1/inference"; trait "x" is redirected to "y"'
```

The condition goes once the Application no longer names an old type. It is for information only: it never makes the Application unready or unhealthy. `vela status` shows it beside the type:

```text
    Type: kserve-inference (redirected to kserve/v1/inference)
```

An error in the parameters says both names, so it is never a mystery. Admission refuses a new write:

```text
Error from server: error when creating "model.yaml": admission webhook "validating.core.oam.dev.v1beta1.applications" denied the request:
  1) "schematic": type "kserve-inference" (redirected to "kserve/v1/inference"): component "sentiment": missing parameters: storageUri.
```

and an Application admitted before the replacement arrived fails its `apply-component` step with:

```text
GenerateComponentManifest: type "kserve-inference" (redirected to "kserve/v1/inference"): cannot generate manifests from component sentiment:

Parameter errors:
  parameter.storageUri: incomplete value string
```

`vela def list` adds a `REPLACES` column when any listed definition replaces another, or carries a replaces label or annotation that is invalid.

### Access

With [definition RBAC](../auth/definition-rbac.md) on (`authorization.definitionValidationEnabled`), a user needs `get` on the replacement to use the old name, as if they had named the new type themselves. Admission checks every Application that is created or edited, and refuses a redirect the user cannot follow at the path that names the old type:

```text
Error from server: error when creating "model.yaml": admission webhook "validating.core.oam.dev.v1beta1.applications" denied the request:
  1) "spec.components[0].type": type "kserve-inference" is redirected to "kserve/v1/inference", which user "bob" cannot get.
```

An Application admitted before the replacement existed is not written again when it arrives, so admission never sees it. The controller checks it before rendering through the redirect, but only when it knows who the Application belongs to, that is with [authentication](../auth/basic.md#installation) enabled and `authentication.withUser=true`, which records the user on every Application it admits. A refused redirect stops the render with the same message on the `Parsed` condition, nothing is dispatched, and the `Redirected` condition marks that redirect:

```text
component type "kserve-inference" is redirected to "kserve/v1/inference" (not permitted)
```

Without that recorded user, the controller renders through the redirect unchecked. So before an upgrade that brings in a replacement, grant `get` on the replacement to whoever has it on the old name.

### One name, one definition

The definition webhook keeps a name pointing at one thing. It refuses a definition named `kserve-inference` while a definition of the same kind that it can see replaces `kserve-inference`, and it refuses a definition that replaces `kserve-inference` while one of that name exists. It also refuses a definition that replaces a name another definition it can see already replaces, since every Application on that name would then be ambiguous:

```text
TraitDefinition kit-b replaces "kit-gone", which TraitDefinition vela-system/kit-a already replaces; one name moves to one definition, so remove one of the claims
```

Two definitions see each other when they share a namespace, or when one of them is in `vela-system`.

The one exception is two definitions installed by the same Application: an addon or crate Application whose new version ships the replacement applies it before the old definition is collected, and a rollback to the earlier version brings the old name back while the replacement is still there. While both exist, an Application naming the old type is redirected, and only one pinned to it renders the old definition.

### Replaced by an addon upgrade

When an addon upgrade drops a definition from its `definitions/` that something it installs replaces, the dropped definition follows the same rule as any other it leaves out: it is kept, [deprecated](#deprecated-by-an-addon-upgrade), while an Application uses it, and the first upgrade after none does collects it. An Application that names it is redirected to the replacement, so it does not count. An Application uses it if it:

- pins one of its revisions, `name@v1`, which go with the definition;
- is redirected to it, written as a name the old definition itself replaced.

So a rename chain, `swap-old` to `swap-new` in one version and `swap-new` to `swap-newer` in the next, keeps every Application parsing: `swap-new` stays while Applications written as `swap-old` still reach it.

A crate line follows the same rule: a definition that one of an enabled line's definitions replaces is kept, deprecated, only while an Application pins one of its revisions, even in a line kept whole. `vela addon disable` still refuses while an Application names the old type, since that Application uses the replacement.

### Before you replace one

:::caution
- **Parameters pass through as written.** An Application's properties for `kserve-inference` are checked against the schema of `kserve/v1/inference`. A parameter the new definition requires but the Application does not set, one it renamed say, fails with the errors above. One it dropped is ignored, unless the `ValidateUndeclaredParameters` feature gate is on, which refuses it. Keep the new schema a superset of the old, or move the Applications first.
- **What the definition renders may change underneath a running workload.** If the new definition renders a different kind of resource, or names it differently, the Application deletes the old resource and creates the new one on its next render. That is harmless for a stateless Deployment and painful for a StatefulSet or a database. Check what the new definition renders before you replace one that runs anything stateful.
- **Restrictions and access checks apply to the replacement.** A team allowed to use `kserve-inference` but not `kserve/v1/inference` is refused, as if it had named the new type itself. See [Access](#access) for which Applications are checked, and when.
- **The Application still says the old type.** The Application keeps the type as written, `kserve-inference`; the warning, the `TypeRedirected` event, the `Redirected` condition and `vela status` are where the redirect shows. Ask teams to move to the new name when they next touch their Applications, so the old name can be retired for good.
:::

## Listing deprecated definitions

`vela def list-deprecated` lists every definition marked deprecated or retired:

```bash
vela def list-deprecated
vela def list-deprecated --type trait --namespace vela-system
```

| Flag | Description |
| --- | --- |
| `-t`, `--type` | Which definition type to list: `component`, `policy`, `source`, `trait`, `workflow-step` or `workload`. Every type when empty. |
| `-n`, `--namespace` | Which namespace to list. Every namespace when empty. |

Its columns:

| Column | Holds |
| --- | --- |
| `NAME` | The definition's name; a crate definition is named as Applications write it, `<crate>/<line>/<name>` |
| `TYPE` | The definition's kind |
| `NAMESPACE` | Where it is installed |
| `STATE` | `deprecated` or `retired` |
| `DEPRECATED-BY` | The addon or crate, with its version, that deprecated it, as `addon aws@2.0.0` |
| `NEW-USES` | Whether a new Application may use it: `allowed` (with a warning), `opt-in` (only when listed in `app.oam.dev/allow-deprecated`), or `refused` |

For example, with a retired `gone` trait, a deprecated-but-permitted `old-scaler`, an `older-scaler` carrying only the older label, and a crate definition an `aws` addon upgrade left out, the rows are:

| NAME | TYPE | NAMESPACE | STATE | DEPRECATED-BY | NEW-USES |
| --- | --- | --- | --- | --- | --- |
| `gone` | TraitDefinition | vela-system | retired | | refused |
| `old-scaler` | TraitDefinition | vela-system | deprecated | | allowed |
| `older-scaler` | TraitDefinition | team-a | deprecated | | allowed |
| `s3/v1/bucket` | ComponentDefinition | vela-system | deprecated | addon aws@2.0.0 | opt-in |

With nothing marked, it prints `No deprecated or retired definition found.`

`vela def list` shows the same marks in a `LIFECYCLE` column, added only when at least one listed definition is deprecated or retired: `retired`, `deprecated`, `deprecated, permitted`, or `deprecated: left out by addon <addon>@<version>`.

## A retirement, end to end

1. Label the definition deprecated, with `permit-deprecated-usage` if teams still need to start on it for a while. Every write that uses it now warns.
2. Drop `permit-deprecated-usage`. New Applications are refused unless they opt in with `app.oam.dev/allow-deprecated`; existing ones carry on, warned.
3. Move the remaining Applications off, and clear their `allow-deprecated` entries.
4. Label it retired once nothing should use it. Anything that still does stops reconciling, with a `DefinitionsActive=False` condition saying why, while what it deployed keeps running.
5. Delete the definition.

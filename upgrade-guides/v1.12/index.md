---
title: Upgrade from v1.11 to v1.12
sidebar_label: v1.11 to v1.12
---

:::caution Unreleased
v1.12.0 is not released yet. This guide tracks the `release-1.12` branch and may change before
the GA release. The commands use the latest pre-release, `1.12.0-alpha.2`; use `1.12.0` once it is
released.
:::

Read the [v1.12.0 release notes](../../release-notes/v1.12/v1.12.0.md) before you upgrade. They
list the CRD, controller, chart and admission changes in this release, including the
[breaking changes](../../release-notes/v1.12/v1.12.0.md#breaking-changes). If you run a v1.12
pre-release, read the release notes of each later release as well: this page does not list what
changed between pre-releases.

Read this page through before you start: a few steps have to happen **before** `helm upgrade`, and
some changes only show up on the first edit of each Application afterwards. As with any upgrade,
rehearse it on a copy of your cluster first.

## Check your cluster first

`hack/preupgrade-check-1.12.sh`, in the [kubevela repository](https://github.com/kubevela/kubevela),
reads your v1.11 cluster and lists what v1.12 would refuse or treat differently, each with the
object, the problem, the fix and the section of this page that covers it. It only reads: `kubectl get`
and `list`, `helm get values` and `helm list`. Run it before you upgrade, and again after you fix what
it finds:

```shell
curl -fsSLO https://raw.githubusercontent.com/kubevela/kubevela/master/hack/preupgrade-check-1.12.sh
bash preupgrade-check-1.12.sh
```

It needs `kubectl` pointed at the cluster and `jq`. With `helm` installed it also reads the
release's values, and judges what v1.12 will do with them: the feature gates, `controllerArgs`,
`workflow.http.maxTimeout`, `workflow.httpDeny` and `definitionRestrictions`, each falling back to
the v1.12 default. These are the values the release runs with now: if you upgrade with a different
values file, check it carries the same settings. Without `helm` it uses the gates the controller
runs with now. It takes `--release` and `--namespace` (default `kubevela` in `vela-system`),
`--json` for machine-readable output, `-q` for the summary line alone and `-v` to list every check.
It exits `0` when it finds no errors, `1` when it does, and `2` when it cannot run.

The HTTP check reads the deny list ConfigMaps the controller reads, and the host of a `webhook` or
`notification` URL kept in a Secret (only the host, never the rest of the value; a Secret it may not
read is listed as unchecked). `--resolve` also looks hostnames up and checks their addresses. It
resolves them from your machine, not from the cluster, so a name that only the cluster's DNS knows is
not resolved.

| Level | What it finds |
| --- | --- |
| error | Applications whose traits [conflict](#trait-conflicts), including through a pinned `type@vN` revision |
| error | Release values that pin `image.tag` or the cluster-gateway image tag |
| error | `helmchart` `valuesFrom` and chart credentials outside the Application's namespace, config steps reaching configs outside it (shared configs in `vela-system` stay readable), and Terraform module SSH keys outside the definition's namespace |
| error | `request`, `webhook` and `notification` steps calling addresses the HTTP guard refuses, or with a timeout it refuses |
| error | `vela-cli` steps outside the namespaces `definitionRestrictions` allows (`vela-system` by default) |
| error | Global policies outside `vela-system`, and `policy.oam.dev/skip-global`, with `enableGlobalPolicies` and `enableApplicationScopedPolicies` on |
| error | With [authentication](#authentication) on: admission webhooks off, a webhook `failurePolicy` of `Ignore`, or a group pattern that does not compile |
| error | An [`--allow-resource-types`](#allow-resource-types) value v1.12 refuses at start-up, and Applications that list a policy [named like a global policy](#global-policy-names) |
| error | Applications that auto-update and [pin a revision](#definition-version-pins) no release matches |
| error | Definitions whose templates [write, call the network](#definition-providers) or read the cluster; [Packages](#packages) v1.12 will not load; Applications that write into [`vela-system`](#system-namespace) or [cluster-scoped objects](#cluster-scoped-writes) their Namespace does not allow; `vela-addon` sources reading another namespace without a [grant](#definition-confinement); Applications [pinned](#pinned-revisions) to a revision the controller did not make |
| warn | Definitions outside `vela-system`, and reads outside the Application's namespace, that need a [grant](#definition-confinement) |
| warn | With authentication on: Applications whose recorded groups the group pattern no longer admits, and policies that write [identity annotations](#policy-identity-annotations) |
| warn | v1.11 [configs and templates](#config-templates-and-configs) that need RBAC, a new home or a Nacos mark, templates whose [outputs](#config-outputs) v1.12 refuses, and configs bound to another namespace's template that migration [will not record](#config-migration-evidence) |
| warn | [Addon registries](#addon-registries) that name a credential Secret other than their own, and [Helm repositories](#helm-repositories) the controller may not reach or whose certificate it may not trust |
| warn | Applications that [pin a numbered revision](#definition-version-pins) of a definition that now sets `spec.version` |
| error | ref-objects naming a cluster-scoped kind under `--ref-objects-available-scope=namespace`, and `service-account` traits outside `vela-system` that grant `escalate`, `bind`, `impersonate` or `*` on roles or identities ([other tenant isolation changes](#tenant-isolation-other)) |
| warn | [ApplicationRevisions](#application-revisions) KubeVela may not have written, to review before the upgrade, and the tools that [wrote revisions](#pinned-revisions) besides vela-core |
| warn | [Package](#packages) providers called over HTTPS, whose certificate v1.12 verifies; remote Terraform definitions that may have used a same-named definition's clone; Applications whose workflow context reference is not their own ([other tenant isolation changes](#tenant-isolation-other)) |
| warn | `resource` traits that set only `cpu` or only `memory`, which v1.11 ignored and v1.12 applies |
| warn | Applications using a definition whose `definition.oam.dev/restrict-namespaces` annotation or `definitionRestrictions` entry leaves out their namespace, and definitions whose annotation is not a valid pattern |
| warn | Anything above that your v1.11 release already refuses, because the change was backported to it (v1.11.1 or v1.11.2) |
| info | The CRDs to apply, `--reuse-values`, cert-manager, Argo CD, the images to mirror, and the custom step definitions to [vet](#2-check-applications-and-step-definitions-against-the-new-admission-rules) |
| info | With authentication on, the Applications to write again before you turn on [identity signatures](#authentication); `app.oam.dev/restart-workflow` intervals [below 10 seconds](#restart-workflow-interval); objects carrying a Flux release's labels that it does not manage, which the [resource tree](#tenant-isolation-other) leaves out |

An error is something that breaks on v1.12: an update it refuses, a step that fails, a policy that
stops applying. A warning keeps working but behaves differently, or is already broken on the version
you run, with the same fix. Info is worth knowing on any cluster.

The check reads what it can see statically. It does not compile definitions, render Applications or
read Secret values (beyond the URL hosts above), so it cannot tell you which built-in definition
changes restart a workload, or what a step returns when it runs. Work through the rest of this page
as well.

## Before you upgrade

Do these in order.

### 1. Apply the v1.12 CRDs, server side

v1.12 adds the `ConfigTemplate`, `Config` and `SourceDefinition` CRDs and changes several others,
and Helm does not upgrade the CRDs in a chart's `crds/` directory. Without them the new controller
crash-loops while the v1.11 pods keep serving.

```shell
helm repo remove kubevela 2>/dev/null || true
helm repo add kubevela https://kubevela.github.io/charts
helm repo update
helm pull kubevela/vela-core --version 1.12.0-alpha.2 --untar
kubectl apply --server-side --force-conflicts -f vela-core/crds/
```

Every line should say `serverside-applied`. Helm owns the fields of the CRDs it installed, so a
server-side apply without `--force-conflicts` reports conflicts instead of applying.

If you already upgraded without this step, apply the CRDs now and run the same `helm upgrade` again.

### 2. Check Applications and step definitions against the new admission rules

v1.12 validates more on admission. An update that leaves an object's spec as it is (a label,
`publishVersion`, an identical `kubectl apply`, a GitOps sync of an unchanged manifest) is not
refused for problems the stored object already had, so objects v1.11 accepted do not wedge; they
come back as admission warnings instead. A **change to the spec** has to pass the new rules, so fix
these before your next spec change:

- Applications with two traits that conflict (one lists the other in `conflictsWith`, directly or
  through `extends`): remove one of the pair. See [Trait conflicts](#trait-conflicts).
- Custom WorkflowStepDefinitions: run `vela def vet` with the v1.12 CLI and fix any that do not
  compile. v1.12 refuses a template that does not compile at admission, such as one with an
  undefined reference (v1.11 admitted it, and the step failed at run time). A template that
  compiles but names an action its package does not have, such as `op.#Nope`, is still admitted,
  and its step still shows `succeeded` **without running**. Re-run the workflows that use your
  custom steps on a staging cluster, and check that each step really did its work.

### 3. Upgrade the chart

```shell
helm upgrade -n vela-system --install kubevela kubevela/vela-core --version 1.12.0-alpha.2 --wait
```

:::caution
Don't add `--reuse-values`. With the values of v1.11.0 or v1.11.1 the chart fails to render.
With the values of v1.11.2 it renders but keeps the v1.11.2 image values, so the controller is
not upgraded. Pass your own values file, or use `--reset-then-reuse-values` (Helm 3.14 and
later), and make sure your values don't pin `image.tag`. A values file that pins
`multicluster.clusterGateway.image.tag` older than v1.10.0 fails to render while
`multicluster.clusterGateway.clientGroupIdentityPenetration` is on (the default); see
[User kubeconfigs on managed clusters](#cluster-gateway-client-identity).
:::

Helm v4 can upgrade with server-side apply. When it does, and someone edited an object the chart
manages by hand (for example, raised the webhook's `timeoutSeconds` with `kubectl patch`), the
upgrade stops with `conflict occurred while applying object`. Add `--force-conflicts` to take it
through, and know that the chart's value then overwrites the hand edit.

If your values pin `image.tag`, the pin survives the upgrade and the controller stays on v1.11.
A pinned `image.repository` (a mirror) survives too, so push the v1.12 image to it first. Drop the
tag pin, or pass `--set image.tag=v1.12.0-alpha.2`. Afterwards,
check the image the controller runs:

```shell
kubectl -n vela-system get deployment kubevela-vela-core \
  -o jsonpath='{.spec.template.spec.containers[0].image}'
```

Two chart defaults are stricter in v1.12:

- **Global policies (alpha).** `controllerArgs.allowNamespaceGlobalPolicies` and
  `controllerArgs.allowSkipGlobalPolicies` default to `false` in v1.12, where v1.11.x defaulted
  them to `true`. If you never set them, the upgrade takes the new defaults: global policies apply
  only from `vela-system`, and the `policy.oam.dev/skip-global` annotation is refused. Each flag
  keeps one of those: set `allowNamespaceGlobalPolicies: true` to keep global policies from other
  namespaces, and `allowSkipGlobalPolicies: true` to keep the skip annotation. Set both for the
  full v1.11 behaviour.
- **`addon` and `vela-cli` are restricted to `vela-system`.** The chart's `definitionRestrictions`
  lets only Applications in `vela-system` use the `addon` component type and the `vela-cli`
  workflow step. To allow other namespaces, list them, keeping `vela-system`:

  ```shell
  --set 'definitionRestrictions.overrides.vela-cli.namespaces={vela-system,platform}'
  ```

For an air-gapped cluster, mirror the new images first; they are listed under
[Built-in definitions](#built-in-definitions).

### 4. Upgrade every client

Upgrade the `vela` CLI and VelaUX with the controller. Older clients drop fields new in v1.12 when
they write (for example, `vela workflow rollback` from a v1.11 CLI removes `spec.sources`), and
are refused when they write a migrated config (see
[Config templates and configs](#config-templates-and-configs)). A v1.11 CLI or VelaUX also reads a
Helm addon registry that v1.12 saved without its password; see [Addon registry
credentials](#addon-registries).

The v1.12 CLI asks before it runs the Go code of a DefKit module it downloaded:
`vela def apply-module`, `validate-module` and `gen-module` on a remote module stop when there is no
terminal to answer. In CI, pass `--trust-module`, or list the modules you trust in
`VELA_TRUSTED_MODULES` (comma-separated, in `GOPRIVATE` pattern syntax). Local paths are not asked
about, but a local directory named like a module path (`github.com/org/defs`) needs a `./` prefix.
See [Share a module](/docs/next/platform-engineers/defkit/share-a-module/).

### 5. Do not edit built-in definitions in place

The upgrade replaces the built-in definitions in `vela-system`. An in-place edit to one is reverted
without a warning: an added parameter disappears and is ignored from then on. Customise a built-in
with your own definition, or with `extends`.

## Right after the upgrade

- **Every workload is applied once.** The v1.12 controller adds `owner.oam.dev/*` labels and a new
  render hash to every workload it manages, on managed clusters too. Each workload's `generation`
  goes up, but with an identical pod template its pods are not replaced. It is still an apply wave
  the size of your fleet, and drift tools watching `generation` will report a change everywhere.
  Pods are replaced only where a built-in definition now renders a different pod template; see
  [Changes to built-in definitions](#changes-to-built-in-definitions).
- **Helm components on managed clusters move themselves.** v1.11 installed a `helmchart` component
  placed on a managed cluster on the hub as well, and dispatched its objects to the managed cluster
  without Helm's ownership metadata. On the first workflow run after the upgrade, v1.12 adopts those
  objects into the release on the managed cluster, removes the placeholder release Secrets v1.11
  copied there, and then uninstalls the copy left on the hub. An Application that is not edited
  keeps its hub copy until its next run; to move it now, run
  `vela workflow restart <app> -n <namespace>`. With authentication enabled, the uninstall runs as
  the Application's user, who needs the rights to remove the chart's objects on the hub.
- **Every Application has a `Ready` condition.** v1.12 sets `Ready=True` when the Application is
  running and every component is healthy, and `Ready=False` otherwise, with the phase as the
  reason and the first unhealthy component in the message, for example
  `Ready=False RunningWorkflow -- unhealthy-web: Ready:0/1`. Anything that waits on `Ready`, such
  as Flux `dependsOn`, an Argo CD health check or `kubectl wait --for=condition=Ready`, now waits
  on an Application that is still running its workflow or has an unhealthy component, where v1.11
  showed it no `Ready` condition at all.
- **ApplicationRevisions** snapshot trait and step definitions only when the Application's spec
  changes, so each Application's latest revision renders with the **current** definitions,
  including on a rollback to it.
- **Webhook certificates:** an upgraded certificate Secret has no `ca.key`, so the first renewal
  rotates the CA. Natural rotation has no gap; do not replace the webhook certificate Secret by
  hand, which leaves admission failing closed for several seconds.

## Config templates and configs

v1.12 turns config templates and configs into Kubernetes resources, `ConfigTemplate` and `Config`,
reconciled by the controller; see [Config Template](/docs/next/reference/config-template/). Your v1.11
templates and configs keep working without changes.

(Optional) Move your v1.11 templates and configs to the new resources with
`vela config-template migrate`, or once at controller startup with the
`AutoMigrateLegacyConfigs` feature gate. See
[Migrate Configs to ConfigTemplate and Config](config-migration.md), which also covers rolling
back. If a GitOps tool applies your configs, commit the migrated `ConfigTemplate` and `Config`
resources to its repository, or it may revert the migration; see
[GitOps](config-migration.md#gitops).

Check these changes before you upgrade:

- **Users need permissions on the new resources.** The chart grants `config.oam.dev` permissions
  only to the controller, and Kubernetes' built-in `edit` and `admin` roles do not include them.
  Grant the people and service accounts that manage configs (and, with the
  `AuthenticateApplication` feature gate on, the users Applications run as) permissions on
  `configtemplates.config.oam.dev` and `configs.config.oam.dev`. In v1.11 they only needed
  permissions on Secrets and ConfigMaps.
- **Namespaced `outputs` objects are created in the Config's namespace.** A Config writes its
  template's namespaced `outputs` objects into its own namespace, whatever namespace the template
  gives them; cluster-scoped ones are only for a Config in `vela-system` (see
  [What a template's outputs may create](#config-outputs)). This
  applies to new Configs, including ones made from a v1.11 template that wrote objects into another
  namespace. Existing v1.11 configs are not changed, and migration reports one whose `outputs` are
  in another namespace as `conflict`. Some kinds can no longer be outputs at all; see
  [What a template's outputs may create](#config-outputs).
- **New configs and templates are resources.** `vela config create` and
  `vela config-template apply` create `Config` and `ConfigTemplate` resources, and fail if the CRDs
  are not installed. The `create-config` workflow step creates a `Config` owned by the Application,
  waits until it is `Available`, and fails if the Config goes to `Error`.
- **`system` scope only in `vela-system`.** A template with `scope: "system"` can be applied only
  in `vela-system`; `vela config-template apply -f <file> -n <other namespace>` is refused. A v1.11
  template ConfigMap outside `vela-system` is treated as namespace-scoped, whatever its label says.
- **Using a template from another namespace needs permission.** A new Config may use a
  namespace-scoped template from another namespace only if the user creating it can `get` that
  ConfigTemplate. Existing v1.11 configs keep working while they stay unmigrated. Migration records
  one as allowed only where it has evidence that KubeVela wrote it, typically a `create-config`
  step; configs the v1.11 CLI wrote are not recorded unless you say so. See
  [Configs bound to a template in another namespace](#config-migration-evidence) and
  [Scope](/docs/next/reference/config-template/#scope-who-may-use-a-template).
- **The controller publishes to Nacos.** For a template with a `nacos` block, the controller, not
  the CLI, now publishes each Config. The controller's pods must be able to reach the Nacos server
  at the address in the endpoint config; in v1.11 only the machine running the CLI had to. The
  result is in the Config's `NacosSynced` condition: a publish the server refuses shows `False`
  with reason `PublishFailed`. A Nacos outage shows only there, after the next write, not in the
  Config's phase or in `vela config list`, so monitor that condition. Deleting a Config does not
  delete its Nacos entry.
- **Nacos and image registries are reached through the outbound HTTP guard.** Every Nacos address
  the controller connects to (the servers, the address server and the addresses they resolve to)
  is checked against the [workflow HTTP deny lists](#workflow), and with
  `featureGates.blockPrivateHTTPAddresses` private addresses are refused. A Nacos server on a
  private address needs that gate off. `NacosSynced` shows only what was attempted; the controller
  log has the server's error. Validating an `image-registry` config follows the same rules, reads at
  most 1 MiB in 30 seconds, and reports only the registry and the status code.
- **Sensitive Nacos endpoints need a mark.** If the config that holds a Nacos server's address and
  credentials is sensitive, its owner must annotate it `config.oam.dev/nacos-endpoint: "true"`
  (the Config, or the v1.11 Secret if it was not migrated) before Configs can publish through it.
- **Sensitive rules are enforced.** A template's `sensitive` can be turned on, but not back off. A
  sensitive template takes properties only from a Secret (`propertiesFrom`); `vela config create`
  does this for you. A Config that reads its properties from a Secret is always sensitive, whatever
  its template says. A sensitive config's properties are never returned by `vela config` reads,
  the `read-config` and `list-config` workflow steps, or CueX; Applications can still mount its
  Secret. See [Sensitive templates](/docs/next/reference/config-template/#sensitive-templates).
- **Properties from a Secret are checked after the Config is stored.** A Config whose
  `propertiesFrom` Secret or key is missing, or whose properties do not match the template, is no
  longer refused when you apply it: it is created and shows `Error` in its status until the Secret
  is fixed. Check the Config's phase after applying it, not only the apply's result. Creating any
  Config with `propertiesFrom`, or pointing an existing one at another Secret, needs `get` on the
  Secret it names. When such a Config fails to render, its status names the Secret, key and field,
  never a value, and a namespace-scoped template's validation message is left out. See
  [Properties from a Secret](/docs/next/reference/config-template/#properties-from-a-secret).
- **Editing a legacy config migrates it.** `vela config create` on the name of an existing legacy
  config adopts it into a `Config` first, then applies your change. If it cannot be adopted (a
  `Config` of that name exists that migration did not create, or the config opted out of
  migration), the command fails and says why.
- **Older clients cannot write a migrated config.** A v1.11 CLI or VelaUX 1.9 editing a migrated
  config is refused with a message naming the `Config`. Upgrade the client, or edit the `Config`.
- **Addon config templates and VelaUX projects.** Migrating a template that lives in `vela-system`,
  which includes every addon's templates (`image-registry`, `helm-repository` and others), makes it
  a system-scope `ConfigTemplate`. Configs can still use it from any namespace, but VelaUX's project
  config pages list only namespace-scoped templates, so it no longer appears there. If your projects
  create configs from addon templates in VelaUX, leave those templates unmigrated; configs on an
  unmigrated template can still be edited in VelaUX.
- **Which configs a workflow can reach.** The config workflow steps (`read-config`, `list-config`,
  `create-config`, `delete-config`) and the `vela-config` source work on configs in the
  Application's own namespace, and can read shared system configs (in `vela-system`, or on a
  system-scope template) from anywhere. Anything else needs the `AuthenticateApplication` feature
  gate and RBAC for the Application's user. A `delete-config` step on a v1.11 config deletes only
  the outputs it recorded in the config's own namespace; any it recorded elsewhere, or
  cluster-scoped, are left in place and logged.
- After enabling `AutoMigrateLegacyConfigs`, check for Warning events with reason `MigrationFailed`
  or `MigrationConflict` on legacy config Secrets: the sweep reports problems only there and in the
  controller log. Its `kubevela_config_migration_total{result="adopted"}` metric can read 0 after
  successful adoptions. Malformed legacy configs are not shown by `vela config list`.
- Delete sensitive configs with `vela config delete`. Deleting the `Config` any other way (VelaUX,
  `kubectl`, a GitOps prune) leaves its `<name>-properties` Secret, with the values in it.
- Deleting a config template that configs still use is not refused; those configs go to `Error` and
  can only be deleted.
- A distributed config is a copy taken when it is distributed. Changes reach the target clusters
  only when you distribute it again. Deleting a config in VelaUX leaves its distribution and the
  copies; delete the distribution first.

### What a template's outputs may create {#config-outputs}

The Config controller writes a template's `outputs` with its own rights, so v1.12 limits what they
may be:

- **No kinds the cluster does not serve**, from any template. The Config goes to `Error` and
  nothing is written.
- **Cluster-scoped kinds only from a system template in `vela-system`, and only for a Config in
  `vela-system`.** Any namespace may use a system template, but a cluster-scoped object sits outside
  every namespace and outlives its Config. A namespace-scoped template gets `only a system template
  in vela-system may emit cluster-scoped objects`, and a Config in another namespace gets `only a
  Config in vela-system may have cluster-scoped outputs`. `vela config create` puts a Config in
  `vela-system` unless you name another namespace.
- **RBAC objects and KubeVela kinds only from a system template in `vela-system`.** A
  namespace-scoped template, including a v1.11 `config-template-*` ConfigMap outside
  `vela-system`, may not output `rbac.authorization.k8s.io` objects or kinds in `oam.dev` or any
  `*.oam.dev` group: `only a system template in vela-system may emit <group> objects`.
- **Service account tokens only from a system template in `vela-system`.** A namespace-scoped
  template may not emit a Secret of type `kubernetes.io/service-account-token`, as its `output` or
  among its `outputs`, which would mint a token for any ServiceAccount in its namespace.
- **No `config-template-*` ConfigMaps**, from any template: one would be read as a v1.11 config
  template, and in `vela-system` as a system one.
- **Outputs do not carry identity marks.** The `app.oam.dev/username`, `app.oam.dev/group` and
  `app.oam.dev/service-account-name` annotations and the `app.oam.dev/namespace` label are removed
  from every output.

A namespaced Config cannot own a cluster-scoped object, so the controller marks one with
`config.oam.dev/output-of: <namespace>/<name>` instead. A Config of that namespace and name may
update it, so a Config deleted and created again takes its object back, and an existing object
without the mark is refused. **Deleting the Config leaves its cluster-scoped outputs in place:
delete them by hand**, as you already do after the `delete-config` workflow step. Migration takes a
v1.11 config in `vela-system` that lists a cluster-scoped output, vets it as it vets a namespaced
one and marks it for the Config; a v1.11 config in another namespace with a cluster-scoped output
stays a legacy config.

A v1.11 config keeps working as long as it stays unmigrated. The rules apply to every new Config,
every `create-config` workflow step (which fails when its Config goes to `Error`) and every config
you migrate, since the controller then renders it again. So a template these rules refuse breaks
the next time it is used, not at the upgrade.

The pre-upgrade check reports, as `configs`, the templates whose outputs v1.12 refuses, the configs
made from them, the `create-config` steps that use them, and the configs and steps that would put a
cluster-scoped output in a Config outside `vela-system`. To fix one, have the template output a
namespaced kind. For RBAC objects, KubeVela kinds, service account tokens or cluster-scoped kinds,
apply the template in `vela-system` as a system template, and keep Configs with cluster-scoped
outputs in `vela-system`. The rules are in
[What outputs may be](/docs/next/reference/config-template/#what-outputs-may-be).

The catalog's `grafana` config template (o11y-definitions addon) is a system template that outputs
prism's cluster-scoped `Grafana`, so `grafana` Configs work in `vela-system`, where the grafana addon
and `vela config create` put them.

### Configs bound to a template in another namespace {#config-migration-evidence}

v1.11 let a config use a template from another namespace, and kept that binding on the config's
Secret. Whoever can write that Secret can change what it says, so migration takes the binding as
evidence only where it can check it:

- **Recorded:** a config whose Secret an Application's ResourceTracker lists (a `create-config` step
  wrote it), and that has not changed since v1.12 first started. Migration lists it in the new
  ConfigTemplate's `config.oam.dev/grandfathered-configs` annotation, and it keeps working without a
  grant.
- **Not recorded:** any other binding from another namespace, which in practice means configs the
  v1.11 CLI or VelaUX wrote. The template still migrates. The config is reported as `skipped`, with a
  `MigrationBindingNotGrandfathered` Warning event on it and on the template's ConfigMap, and stays a
  working v1.11 config. A Config for it from then on needs its author to be able to `get` the
  ConfigTemplate.

The same rule covers the objects a config's `objects-reference` lists. Migration never adopts one
that existed before the config's Secret, and adopts one created after the upgrade, or listed in a
Secret changed since v1.12 first started, only on your word. Each of those is a `conflict`.

The pre-upgrade check lists, as `configs`, the configs bound to a template in another namespace. It
cannot always read which of them an Application wrote (ResourceTrackers are usually compressed), so
treat each one as not recorded until the dry run below says otherwise. For each:

1. Check who wrote the config and what its `objects-reference` lists:

   ```shell
   kubectl -n <namespace> get secret <config> -o jsonpath='{.data.objects-reference}' | base64 -d
   ```

2. See what migration would record. The dry run names each binding it would leave out:

   ```shell
   vela config-template migrate <template> -n <template namespace> --dry-run
   ```

3. Once you have checked them, record them all the first time you migrate the template:

   ```shell
   vela config-template migrate <template> -n <template namespace> --grandfather-unverified
   ```

   With the `AutoMigrateLegacyConfigs` feature gate, set `configMigration.grandfatherUnverified: true`
   (`--config-migration-grandfather-unverified`) for the startup sweep instead. Either way, it counts
   only when the template is first migrated: the list of recorded bindings can lose entries
   afterwards, but never gain them.

If you would rather not vouch for a binding, leave it out: the config keeps working unmigrated, and
you can grant its author `get` on the ConfigTemplate before they write it again. The migration page
covers this in [Configs in other namespaces](config-migration.md#configs-in-other-namespaces).

:::caution Migrate soon after the upgrade
What a v1.11 config Secret says when v1.12 first starts is what migration takes as the config's
own, and migration does not yet check who created the objects it lists
([#7952](https://github.com/kubevela/kubevela/issues/7952)). Review the `objects-reference` of
configs in namespaces other teams can write, then migrate soon after the upgrade.
:::

## Trait conflicts

Admission now rejects an Application when an attached trait conflicts with another trait through
`TraitDefinition.spec.conflictsWith`. KubeVela 1.11.0 and earlier accepted these Applications. An existing
Application with conflicting traits keeps working, and an update that leaves its spec alone is
admitted with a warning. The next change to its spec is refused until one of the conflicting traits
is removed. Find and fix such Applications before you upgrade.

This change was also backported to v1.11.1 ([#7303](https://github.com/kubevela/kubevela/pull/7303)).
On v1.11.1 and v1.11.2 every update of such an Application is refused, including label and
annotation changes.

## Runtime certificates

vela-core now manages the serving certificates for admission webhooks and cluster-gateway. At
startup, it:

- creates or reuses the certificate Secrets (`<fullname>-admission` and
  `<fullname>-cluster-gateway-tls-v2`);
- sets the `caBundle` on webhook configurations and the cluster-gateway `APIService`;
- checks the certificates every minute and renews them when needed.

The old `kube-webhook-certgen` Jobs are no longer used. Existing Secrets from those Jobs are reused
during an upgrade, so the CA does not change.

vela-core manages each certificate when these chart values are set:

- admission webhook: `admissionWebhooks.enabled=true`, `admissionWebhooks.patch.enabled=true`, and
  `admissionWebhooks.certManager.enabled=false`;
- cluster-gateway: `multicluster.enabled=true`,
  `multicluster.clusterGateway.secureTLS.enabled=true`, and
  `multicluster.clusterGateway.secureTLS.certManager.enabled=false`.

If `admissionWebhooks.patch.enabled=false` and `admissionWebhooks.certManager.enabled=false`,
provide the `<fullname>-admission` Secret and the webhook `caBundle` yourself. Other
`admissionWebhooks.patch.*` settings only remain for compatibility with existing values files.

Tools that render the chart without cluster access, such as `helm template` or a GitOps tool that
applies rendered manifests, render the webhook `failurePolicy` as `Ignore`. vela-core sets the
configured policy at runtime, so such a tool can report drift on that field. Tell it to ignore
`.webhooks[].failurePolicy`. For Argo CD, add these `ignoreDifferences` entries:

```yaml
ignoreDifferences:
  - group: admissionregistration.k8s.io
    kind: MutatingWebhookConfiguration
    jqPathExpressions:
      - .webhooks[].failurePolicy
  - group: admissionregistration.k8s.io
    kind: ValidatingWebhookConfiguration
    jqPathExpressions:
      - .webhooks[].failurePolicy
```

This change was also backported to v1.11.1, v1.10.10 and v1.9.15
([#7477](https://github.com/kubevela/kubevela/pull/7477), backported as
[#7478](https://github.com/kubevela/kubevela/pull/7478),
[#7479](https://github.com/kubevela/kubevela/pull/7479) and
[#7480](https://github.com/kubevela/kubevela/pull/7480)). If you upgrade from one of those releases,
nothing changes here.

## Authentication {#authentication}

This section applies when authentication is on: `authentication.enabled: true` in the chart, which
turns on the `AuthenticateApplication` feature gate. vela-core then acts as the identity the
Application mutating webhook records on each Application, in the annotations
`app.oam.dev/username`, `app.oam.dev/group` and `app.oam.dev/service-account-name`. v1.12 makes that
webhook a requirement and checks the recorded groups again when it reads them. With authentication
off, only the last item here applies.

The pre-upgrade check reports these as `authentication`. How authentication works now is described
in [Bind Identity to Application](/docs/next/platform-engineers/auth/advance/#bind-identity-to-application).

- **Authentication needs the admission webhook, failing closed.** The v1.12 chart refuses to render
  `authentication.enabled: true` with `admissionWebhooks.enabled: false`, or with
  `admissionWebhooks.failurePolicy: Ignore` while vela-core manages the webhook certificate (the
  default), so `helm upgrade` stops before it changes anything. A vela-core started some other way
  with the gate on and without `--use-webhook`, or with `--webhook-failure-policy=Ignore`, exits at
  start-up and logs why, while the v1.11 pods keep serving. Worker shards do not serve the webhook
  and are exempt. Before you upgrade, set in your values file:

  ```yaml
  admissionWebhooks:
    enabled: true
    failurePolicy: Fail
  ```

  Or turn authentication off.
- **The Application webhook is always `Fail`.** With authentication on, the chart renders the
  Application mutating webhook (`mutating.core.oam.dev.v1beta1.applications`) with
  `failurePolicy: Fail` whatever `admissionWebhooks.failurePolicy` says, with cert-manager too, and
  also when it is rendered without the cluster, so GitOps tools see no drift on that entry. While no
  vela-core pod is ready, Applications cannot be created or changed, so run two or more replicas.
  The other webhooks follow `admissionWebhooks.failurePolicy` as before.
- **Recorded groups are held to the group pattern when they are read.** The webhook has always
  recorded only the groups that match `authentication.groupPattern` (`--authentication-group-pattern`,
  default `kubevela:*`). The controller now applies the pattern again when it reads
  `app.oam.dev/group`, and trims the spaces around each group. An Application whose groups were
  recorded under an older, wider pattern runs without the groups the current one leaves out, from
  its first reconcile on v1.12. Its next change to the spec, a label or an annotation records its
  groups again. The pattern still matches anywhere in a group, not the whole group: `kubevela:*` also
  admits `oidc:kubevela:devs`. To keep those rights, widen `authentication.groupPattern`, or have a
  member of an admitted group apply the Application again. The webhook also records only groups that
  read back as themselves: a group with a comma in it, or spaces around it, is left out, as one
  outside the pattern is.
- **Every shard needs the same group pattern.** With sharding, each worker shard applies its own
  `--authentication-group-pattern` when it reads groups, so give every shard the master's value. A
  pattern that does not compile stops vela-core at start-up.
- **Which updates change an Application's identity.** An update that changes the spec, a label or
  an annotation records the requester as the identity, as before. An update that changes only other
  metadata (finalizers, owner references, managed fields) keeps the identity already recorded, so a
  controller adding a finalizer no longer becomes the identity an Application runs as. Identity
  annotations written by hand are still discarded. To take an Application over, change its spec, a
  label or an annotation. The v1.11 and v1.10 release branches carry this too, for their next patch
  releases.
- **The live workload is read as the Application's user.** The live object traits read as
  `context.output` (PostDispatch traits, and every trait under `MultiStageComponentApply`, which is on
  by default), and the health and status reads around PostDispatch traits, are made as the
  Application's user. They read only an object the Application's ResourceTracker records for that
  component, and only if its read-only, take-over and shared-resource policies accept it. When the
  user may not `get` the workload, the trait renders without `context.output` and the Application
  says why. Grant the Application's user `get` on the kinds its components create. The pre-upgrade
  check cannot test this, since it would have to ask the API server as each user; check one with
  `kubectl auth can-i get deployments -n <namespace> --as <user> --as-group <group>`.
- **New: identity signatures, off until you turn them on.** The webhook now also signs the identity
  it records, in the annotation `app.oam.dev/identity-signature`, and vela-core publishes its public
  keys in the ConfigMap `vela-core-identity-keys` in its namespace. vela-core creates that ConfigMap at
  start-up, not Helm, so `helm uninstall` leaves it behind. The chart adds a ValidatingAdmissionPolicy
  that lets only vela-core write it (`authentication.protectIdentityKeys`, Kubernetes 1.30 and
  later), and gives the Application mutating webhook `reinvocationPolicy: IfNeeded`. Nothing is
  refused while `authentication.verifyIdentity` (the `VerifyApplicationIdentity` feature gate) is
  `false`, the default. With it on, an Application whose signature does not verify runs as
  `authentication.defaultUser`, and an Application nobody has written since the upgrade has no
  signature. Before you turn it on, write each Application again (any change to its spec, a label
  or an annotation), and wait for `max(kubevela_application_identity_unverified)` across the
  vela-core pods to read 0. The pre-upgrade check counts the Applications that need it. See
  [Application identity signatures](/docs/next/platform-engineers/auth/advance/#application-identity-signatures).
- **`vela auth gen-kubeconfig --serviceaccount` embeds only the ServiceAccount's own token**, with
  authentication on or off. It uses a Secret in the ServiceAccount's `secrets` only if it is that
  ServiceAccount's own `kubernetes.io/service-account-token` Secret, and stops with an error on
  another ServiceAccount's token. Otherwise it requests a token from the TokenRequest API, which needs
  `create` on `serviceaccounts/token` and `get` on the `kube-root-ca.crt` ConfigMap. An `Opaque`
  Secret with a `token` key is no longer used. The v1.11 and v1.10 CLIs get this in their next
  patch releases.

### Policy output and identity annotations {#policy-identity-annotations}

With authentication and `EnableApplicationScopedPolicies` on, an Application-scoped or global policy
can no longer set or remove `app.oam.dev/username`, `app.oam.dev/group` or
`app.oam.dev/service-account-name`. The controller drops those keys from the policy's output,
applies the rest of it, and records a `PolicyOutputIgnored` Warning event on the Application that
names them. The policy does not fail. With authentication off, nothing changes.

An Application whose identity a policy changed before the upgrade keeps that identity until someone
writes it: the webhook then records that user. The pre-upgrade check reports, as `policy-identity`,
the policies whose template writes one of these keys. Remove the keys from each policy's output,
then apply each Application it changed again, as the user it should run as. See
[Application-scoped policies](/docs/next/platform-engineers/policy/application-scoped-policy/).

## User kubeconfigs on managed clusters {#cluster-gateway-client-identity}

This applies with `multicluster.enabled` and authentication off. A user whose kubeconfig
`vela auth gen-kubeconfig` generated (group `kubevela:client`), a VelaUX CloudShell user, and a VelaUX
project user when VelaUX impersonation is on now reach managed clusters through cluster-gateway as
themselves, so each managed cluster's RBAC applies to them. v1.11 sent their requests with the
cluster's own stored credential. With authentication on, nothing changes: requests already went as
the caller.

- Grant these users what they need on each managed cluster, for example read and write in one
  namespace with
  `vela auth grant-privileges --user <name> --for-namespace <namespace> --for-cluster <cluster>`.
  Without `--for-namespace` the grant covers the whole cluster. Without a grant, their requests
  there get a 403.
- VelaUX grants a project's group on each target's namespace, so a project user's requests outside
  a target namespace on a managed cluster now get a 403.
- Each managed cluster must be joined with a credential that may impersonate (`impersonate` on
  `users`, `groups` and `userextras/*`). The admin kubeconfig usually given to `vela cluster join`
  can.
- The chart ships cluster-gateway v1.10.0, and while
  `multicluster.clusterGateway.clientGroupIdentityPenetration` is on (the default; an absent value
  counts as on) it refuses a `multicluster.clusterGateway.image.tag` older than v1.10.0, or a
  v1.10.0 prerelease, which would ignore it. Move the pin or drop it. The pre-upgrade check reports
  such a pin as a `helm-values` error.
- To keep the v1.11 behaviour, set `multicluster.clusterGateway.clientGroupIdentityPenetration=false`.
  Changing the value restarts cluster-gateway, which reads its proxy configuration only at start-up.

vela-core's own requests are unchanged. See
[Granting Privileges](/docs/next/platform-engineers/auth/advance/#granting-privileges).

## Built-in definitions

Helm no longer owns the built-in definitions directly. Hook Jobs now manage them:

- A pre-upgrade Job adds `helm.sh/resource-policy=keep` to existing definitions. This keeps the
  definitions and their `DefinitionRevision` objects during the change in ownership.
- A post-install, post-upgrade, and post-rollback Job waits for the new controller, then applies
  the definitions with server-side apply.
- A pre-delete Job removes the definitions during `helm uninstall`.

For an air-gapped cluster, mirror these images, along with vela-core and vela-cli:

- `alpine/k8s:1.34.13`, the Job image (`builtinDefinitions.job.image.*`);
- `oamdev/cluster-gateway:v1.10.0` (`multicluster.clusterGateway.image.*`);
- `ghcr.io/osscontainertools/kaniko:v1.29.1`, the default of the `build-push-image` step.

`oamdev/kube-webhook-certgen` is no longer pulled. These tags are the `release-1.12` values and
can change before the GA release.

The Job's chart values are listed under
[Helm chart changes](../../release-notes/v1.12/v1.12.0.md#helm-chart-changes) in the release notes. This
change was also backported to v1.11.1 ([#7436](https://github.com/kubevela/kubevela/pull/7436)).

### Changes to built-in definitions

Some built-in definitions render a different Pod template in v1.12, so Pods of the affected
Applications restart. Test them before you upgrade; each definition's parameters are in the
[Reference](/docs/next/reference/definitions/) pages.

These take effect on each Application's **first edit** after the upgrade, not at upgrade time.
Check a particular Application with `vela dry-run` from the v1.12 CLI against the v1.11 output.

| Definition | What changes |
| --- | --- |
| `resource` trait, `cpu` or `memory` alone | v1.11 ignored a single value and set no resources. v1.12 sets that value as both request and limit, and leaves the other resource as the workload already has it. |
| `task` component with probes | v1.12 renders `livenessProbe` and `readinessProbe` into the Job's pod template. A Job's pod template is immutable, so the update fails with "field is immutable" until the Job is deleted. Remove the probes first, or plan to delete the Job. |
| `cron-task` component with probes | The probes are now rendered into the CronJob's pod template. |
| `daemon` component, `hostPath` volumes | `readOnly` and `mountPropagation` are now applied. |
| `storage` trait | ConfigMap and Secret volumes marked `readOnly` are mounted read-only; block-mode PVCs are attached as devices and no longer mounted; a PVC `selector` is now written as `selector` (v1.11 wrote it as `dataSource`). |
| `hostalias` trait | Entries for the same IP are merged into one, and a hostname the IP already has is listed once. |
| `sidecar` trait | The sidecar's `ports` are now rendered. |
| `affinity` trait | v1.11 applied `podAffinity`, `podAntiAffinity`, `nodeAffinity` and `tolerations`, but ignored `nodeSelector`, the raw `affinity` object, `schedulerName`, `priorityClassName` and `topologySpreadConstraints`; v1.12 applies those five as well, so the workload rolls, and its new Pods stay `Pending` when no node matches. A `task` component's Job cannot roll: its pod template is immutable, so the update fails with "field is immutable" until the Job is deleted, and v1.12 then creates it again, which runs the task again. The pre-upgrade check flags these as `affinity-trait`: a warning, or an error when no node matches or the PriorityClass does not exist. |
| `pure-ingress` trait | The Ingress is `networking.k8s.io/v1` (was `v1beta1`), with `pathType: ImplementationSpecific`. |

Each of these rolls the workload on its first successful edit. A `task` Job cannot roll: one with
probes, or with an `affinity` trait setting any of the five fields v1.11 ignored, instead fails with
the immutable-template error until the Job is deleted. Several traits that failed to
render in v1.11 for some inputs (`container-ports`, `init-container`, `k8s-update-strategy`,
`securitycontext`, `startup-probe`) now render.

## CUE compatibility layer {#cue-compatibility-layer}

A v1.11 to v1.12 upgrade needs no CUE step. Both releases run CUE v0.14.1. The
[CUE 0.14 compatibility layer](../v1.11/cue-compatibility-layer.md) is the same in v1.12: the same
six rewrite passes, controller flags and chart values, with the same defaults. It is still on by
default (`workflow.enableCUEVersionCompatibility: true`), so a definition that relied on it in v1.11
keeps working in v1.12.

- Applying a definition that uses pre-v0.14 syntax still prints
  `Warning: CUE template uses legacy syntax that will be auto-upgraded at render time.`
  Its Applications are admitted and render as before.
- `vela def compatibility-check definitions` and `vela def compatibility-check applications` report
  what still relies on the layer. On a v1.12 install, the definitions report also lists the built-in
  `export-data` and `export-service` workflow steps, for `generic-default-guard-hazard`. Leave them
  as they are: see [Do not edit built-in definitions in place](#5-do-not-edit-built-in-definitions-in-place).
  In v1.12 the definitions report also covers SourceDefinitions.
- If you turn the layer off with `workflow.enableCUEVersionCompatibility=false`, an Application that
  uses such a definition is refused when it is applied, with the CUE v0.14 error. For a definition
  that adds lists with `+`:

  ```console
  Error from server: error when creating "app.yaml": admission webhook "validating.core.oam.dev.v1beta1.applications" denied the request:
    1) "schematic": cannot create the validation process context of app=legacy-list in namespace=default: evaluate base template app=legacy-list in namespace=default: validation failed for workload legacy-list:

  Template errors:
    output.data.items: Addition of lists is superseded by list.Concat; see https://cuelang.org/e/v0.11-list-arithmetic. (requestUID=...)
  ```

  Fix such definitions with `vela def upgrade` before you turn the layer off.
- Coming from v1.10 or earlier, upgrade to v1.11 first and follow its
  [Recommended upgrade path](../v1.11/cue-compatibility-layer.md#recommended-upgrade-path): v1.11 is
  the release that moved from CUE v0.9 to v0.14.
- A definition template nested deeper than 1,000 levels is refused before any rewrite; see
  [Definitions, crates and addons](#definitions-crates-and-addons).

## Helm components

- A `helmchart` release belongs to one Application. Installing a release another Application
  already owns, in the same namespace with the same `release.name` (which defaults to the component
  name), now fails with a message naming the owner, rather than taking over its workload. Give each
  release a unique name per namespace.
- A component placed by a topology policy into a namespace other than the Application's own now
  works, which is VelaUX's default environment layout. Definitions that need the Application's own
  namespace there can read the new `context.appNamespace`.
- `release.namespace` without `release.name` now names the release after the component.
- With authentication enabled, releases are installed as the Application's user, who needs rights
  to the chart's objects on every cluster the topology places it on.
- **Chart credentials and values are read from the Application's own namespace.** The Secret
  `chart.auth.secretRef` names, and every `valuesFrom` Secret and ConfigMap, must be in the
  Application's namespace, which is also the default when none is named. One in the release
  namespace, or anywhere else, is refused. Move them into the Application's namespace before the
  upgrade.
- `oci://` charts are pulled through the same outbound address checks as other chart sources.
- **Chart cache:** each Application caches its charts separately by default, so many Applications
  on one chart hold one copy each on every vela-core pod, and a new leader fetches them all again.
  Set `options.cache.key` to a shared value for widely used charts. A version-pinned chart stays
  cached for 24 hours even if it is re-pushed, and an OCI chart with the default `version: latest`
  needs a real `latest` tag.

### Helm repositories and releases {#helm-repositories}

These also ship in the next v1.11 patch release, and the repository rules in the next v1.10 one.
The pre-upgrade check reports the repositories they affect as `helm-repositories`. See also
[Connect Helm Repository](/docs/next/how-to/dashboard/config/helm-repo/) and the admission flags in
[Controller Flags and Feature Gates](/docs/next/platform-engineers/system-operation/bootstrap-parameters/).

- **A repository's certificate is verified.** Validating a Helm repository (the `helm-repository`
  config template, and `#HelmRepository` in CUE) now verifies its TLS certificate, trusting `caFile`
  (a PEM bundle, plain or base64) when one is given. v1.11 skipped verification and ignored
  `caFile`. A `helm-repository` Config for a repository with a self-signed or private-CA certificate
  and no `caFile` goes to `Error` once it is migrated or written again: add the CA as `caFile`. In
  CUE, `insecureSkipTLSVerify: true` opts out; the catalog's `helm-repository` template does not
  offer it yet.
- **Repository indexes are fetched through the outbound HTTP guard.** Validating a repository and
  checking an addon for upgrades fetch `index.yaml` only over `http` or `https`, from hosts the
  [workflow HTTP deny lists](#workflow) allow, never from loopback or metadata addresses, and refuse
  an index over 64 MiB. They no longer use `HTTP_PROXY` or `HTTPS_PROXY`, so a repository reachable
  only through a proxy fails validation.
- **Credentials stay with the repository.** A redirect to another scheme, host or port no longer
  carries the `Authorization` header, and an `https` repository whose index lists a chart at an
  `http` URL fails the render.
- **`options.timeout` is capped at 10 minutes** for each phase Helm waits in (hooks, readiness, an
  atomic rollback). A longer value is lowered, and the controller logs it.
- **A render acts for the Application being reconciled.** A custom definition whose `#Render` context
  names another Application or namespace is refused (`refusing helm render: the template's context
  names ...`). The built-in `helmchart` passes its own context, so only hand-written definitions can
  hit this.
- **With authentication on, credentials are read as the Application's user.** The Secret
  `chart.auth.secretRef` names, and every `valuesFrom` Secret and ConfigMap, are read only if the Application's
  user may `get` them; otherwise the render fails as Forbidden, at admission and at reconcile.
- **Releases are held to the controller's admission flags.** v1.11 installed a release before
  `--allow-cross-namespace-resource` and `--allow-resource-types` were checked, so neither applied to
  what a chart creates. v1.12 checks the whole release, hooks and `crds/` included, before Helm
  creates anything:
  - With `--allow-cross-namespace-resource=false`, `release.namespace` must be the Application's
    namespace, and a chart with cluster-scoped objects, objects in another namespace, or a `crds/`
    directory (unless `options.includeCRDs: false`) fails. Helm never creates the namespace.
  - With [`--allow-resource-types`](#allow-resource-types), every object in the release must pass the
    list, and the release namespace is created only if `Namespace.v1` passes it.
  - With either of those, or `--ref-objects-available-scope=namespace`, a chart's `lookup` reaches
    only the Application's namespace while vela-core acts as itself (authentication off).

  A release from a definition outside `vela-system` is also held to the
  [tenant write rule](#definition-confinement), and a release from any Application outside
  `vela-system` to the [system namespace](#system-namespace) and
  [cluster-scoped](#cluster-scoped-writes) rules; `--allow-cross-namespace-resource` lifts neither.

  A release already installed is not checked again until its next install or upgrade (a change to
  its values or chart), which then fails the workflow. Move cluster-scoped objects and CRDs out of
  such charts, or install them another way, before you change those releases.

## Resource admission {#resource-admission}

These change how vela-core applies its admission flags and limits. They also ship in the next v1.11
and v1.10 patch releases, apart from the global policy names, which v1.10 does not have.

### Allowed resource types {#allow-resource-types}

If you run vela-core with `--allow-resource-types`:

- **A value v1.12 cannot read stops vela-core at start-up.** The value must start with `whitelist:`
  or `blacklist:` (lower case), and each blacklist entry must be `Kind.version[.group]` with a valid
  kind, version and group (`core` names the core group). v1.11 accepted anything else and restricted
  nothing; v1.12 exits with, for example,
  `invalid allow resource types "Blacklist:Secret.v1": must start with whitelist: or blacklist:` or
  `entry "Deployment.v1.apps." must be Kind.version[.group]`. The v1.11 pods keep serving while the
  new one fails.
- **A blacklist entry refuses its kind in every version.** `HorizontalPodAutoscaler.v2.autoscaling`
  now refuses `autoscaling/v1` HPAs too, in any letter case, at dispatch and in the delete step. It
  covers only the group it names: `Event.v1` does not refuse `events.k8s.io` Events, so list each
  group you mean. A whitelist still matches the exact `Kind.version[.group]`, and spaces around
  entries are trimmed.
- **Helm releases are checked against it too**; see [Helm repositories and
  releases](#helm-repositories).

The chart has no value for this flag. If you added it to the vela-core Deployment's args yourself,
`helm upgrade` puts the chart's args back, so carry the flag through the upgrade (a post-renderer,
or patch it in again afterwards).

The pre-upgrade check reports a value v1.12 refuses, and objects of a blacklisted kind in another
version, as `resource-types`. The flag is described in
[Controller Flags and Feature Gates](/docs/next/platform-engineers/system-operation/bootstrap-parameters/).

### Global policy names {#global-policy-names}

With `EnableApplicationScopedPolicies` and `EnableGlobalPolicies` on, an Application that lists a
policy in `spec.policies` with the same name as a global policy that applies to it fails to
reconcile:

```text
policy '<name>' has the same name as a global policy that applies to this Application, so it cannot be explicitly referenced in Application spec
```

This catches, for example, a PolicyDefinition in the Application's namespace named like a global one
in `vela-system`. v1.11 let the listed policy take the global's place: the global applied once and
was then gone. An Application that skips global policies is not affected. Rename the
PolicyDefinition, and the policy type in each Application that uses it. The pre-upgrade check
reports these Applications as `global-policy-names`. See
[Application-scoped policies](/docs/next/platform-engineers/policy/application-scoped-policy/).

### Workflow restart interval and size limits {#restart-workflow-interval}

- **`app.oam.dev/restart-workflow` intervals are at least 10 seconds.** Setting or changing a
  recurring interval below 10s on an existing Application is refused
  (`a recurring restart interval must be at least 10s, got 1s`); a new Application with one is
  admitted with a warning. An interval already stored below 10s runs every 10s, with one Warning
  event. A value that does not parse is admitted with a warning and ignored. The pre-upgrade check
  lists these as `restart-interval`. See
  [Scheduled Restarts](/docs/next/end-user/workflow/operations/#scheduled-restarts).
- **Admission evaluates large objects in a bounded child process.** Definition and ConfigTemplate
  CUE, and Applications whose parameters pass 64 KiB, are evaluated in a child of vela-core limited
  to 256 MiB and 5 seconds (`admissionWebhooks.evalIsolation.*`). One that goes over is refused with
  a message saying so, rather than stalling vela-core. A 40-component Application of about 270 KB
  took 2 to 3.5 seconds on a busy machine; if your largest Applications are refused, raise
  `admissionWebhooks.evalIsolation.timeout` or `.memory`; see
  [Admission webhook timeout](/docs/next/platform-engineers/advanced-install/#admission-webhook-timeout).
- **Other limits.** A component with more than 1,000 traits, and override policy keys nested more
  than 1,000 deep, are refused. Helm chart downloads are capped by `helmChart.maxBytes` (32 MiB), and
  SourceDefinition values in memory by `sourceCache.maxBytes`.
- **Compressed ResourceTrackers and ApplicationRevisions decode to at most 64 MiB**
  (`compressedSpec.maxDecompressedBytes`). A larger one stops its Application with `Synced=False`
  naming the value, and a tracker that would grow past it is not written. Raise the value; do not
  delete the tracker, which leaves its resources untracked. The CLI reads them with its own limit,
  `VELA_MAX_DECOMPRESSED_SPEC_BYTES`.
- **A change to only the metadata of a definition or ConfigTemplate** no longer validates its stored
  template again.
- **Optional:** `admissionWebhooks.clientAuth.*` (mutual TLS) and `admissionWebhooks.networkPolicy.*`
  keep callers of the webhook to the API server. Both are off by default.

## Tenant isolation {#tenant-isolation}

v1.12 confines what definitions read and write, and what an Application outside `vela-system`
writes, to its own namespace and what an administrator grants. The rules are in
[Tenant Isolation](/docs/next/platform-engineers/auth/tenant-isolation/); the sections below say what each means for an upgrade.

Each rule has a `--legacy-*` flag (chart `legacy.*`) taking `off`, `audit` or `on`. On v1.12 they
default to `off`, so the new rule applies. The v1.11 and v1.10 patch releases that carry them<!-- pending kubevela#7916 (release-1.11), #7915 (release-1.10) --> take the same
flags (v1.10 has no `--legacy-platform-policy-helm`) defaulting to `audit`: the old behaviour stays,
and each use that v1.12 will refuse is reported in the `kubevela_legacy_behaviour_total` metric, a log
line and a Warning Event on the Application. Run that release for a while and fix what it reports.
If something still depends on the old behaviour after you upgrade, set its flag back to `audit` (or
`on`), one at a time, and turn it off again once it is fixed:

| Flag | Chart value | Keeps |
| --- | --- | --- |
| `--legacy-cross-namespace-reads` | `legacy.crossNamespaceReads` | Reads in any namespace and on other clusters |
| `--legacy-cluster-scoped-reads` | `legacy.clusterScopedReads` | Reads of cluster-scoped objects |
| `--legacy-cross-namespace-writes` | `legacy.crossNamespaceWrites` | Tenant definitions writing to any namespace and other clusters, and Applications outside `vela-system` writing into it |
| `--legacy-cluster-scoped-writes` | `legacy.clusterScopedWrites` | Cluster-scoped writes by tenant definitions, and by Applications their Namespace does not allow |
| `--legacy-workload-read-providers` | `legacy.workloadReadProviders` | `vela/kube` and `vela/velaconfig` reads in component, trait and default-scope policy templates |
| `--legacy-platform-policy-helm` | `legacy.platformPolicyHelm` | `vela/helm` in Application-scoped and global policies in `vela-system` |
| `--legacy-namespaced-packages` | `legacy.namespacedPackages` | CueX Packages loaded from every namespace |
| `--legacy-package-provider-insecure-tls` | `legacy.packageProviderInsecureTLS` | Package providers called without verifying TLS |
| `--legacy-ref-objects-cluster-scoped` | `legacy.refObjectsClusterScoped` | ref-objects naming cluster-scoped kinds under `--ref-objects-available-scope=namespace` |
| `--legacy-revision-writes` | `legacy.revisionWrites` | ApplicationRevisions written by users other than vela-core and `revisionWriters`, except revisions with a controller owner reference |
| `--legacy-pinned-revision-owner` | `legacy.pinnedRevisionOwner` | A pinned Application rendering from a revision the controller did not make for it |
| `--legacy-service-account-role-verbs` | `legacy.serviceAccountRoleVerbs` | The `service-account` trait granting `escalate`, `bind`, `impersonate`, or `*` on roles or identities, for Applications outside `vela-system` |
| `--legacy-flux-tree-labels` | `legacy.fluxTreeLabels` | Every Flux-labelled object counted as a Flux release's child in the resource tree |
| `--legacy-workflow-context-reference` | `legacy.workflowContextReference` | A revision copying a workflow context ConfigMap that is not the Application's own |
| `--legacy-terraform-shared-cache` | `legacy.terraformSharedCache` | A Terraform module read from a same-named definition's clone when its own fails |

The pre-upgrade check reads some of these values, but not yet every `legacy.*` set to `audit` or
`on`, so it may report as refused something your values would keep.

### Definition confinement {#definition-confinement}

- **Reads.** A `vela/kube` get or list from a template, source or workflow step must be in the
  Application's namespace, or in a namespace whose `definition.oam.dev/readable-from` annotation
  lists it. A Secret in another namespace needs that annotation on the Secret itself, and pod logs,
  lists across every namespace and cluster-scoped objects are not read. The shipped `read-object`,
  `depends-on-app`, `collect-service-endpoints` and `generate-jdbc-connection` steps, and the
  `vela-addon` source for Applications outside `vela-system`, need the same grants.
- **Tenant writes.** A definition installed outside `vela-system` writes only into the Application's
  namespace, the namespaces its topology places it in, and namespaces whose
  `definition.oam.dev/writable-from` lists it: never cluster-scoped objects, another cluster, or RBAC,
  ServiceAccounts, NetworkPolicies, quotas or Secrets in another namespace. `--allow-cross-namespace-resource`
  does not lift this.
- **Parameter names are read as written.** A workflow step's `vela/kube`, `vela/query` or `vela/ql`
  call with a parameter key that matches a known parameter only in case (`Namespace` for
  `namespace`, `$PARAMS` for `$params`) is refused rather than passed to the provider. Spell each
  parameter as documented.
- **Reads that name a cluster go to it.** A `vela/kube` get or list that names a managed cluster
  reads that cluster through cluster-gateway, as the Application's user when authentication is on,
  for every caller: sources (not only `configmap-local` with `from: placement`), crate conditions,
  and policies and definitions in `vela-system`. Until now the controller answered such a read from the
  hub. Check that each definition that names a cluster expects the managed cluster's object, and
  that the managed cluster lets the reader see it.
- A step that fails on a refusal stays failed once you add the grant: run `vela workflow restart`.

The pre-upgrade check lists the definitions and Applications affected as `tenant-definitions`,
`cross-namespace-reads` and `vela-addon-source`. Grant what they need before the upgrade:

```shell
kubectl annotate namespace shared definition.oam.dev/readable-from=team-a
kubectl annotate namespace team-a-jobs definition.oam.dev/writable-from=team-a
```

or set `legacy.crossNamespaceReads` / `legacy.crossNamespaceWrites` (and their `clusterScoped`
counterparts) to `audit` while you do. See
[What a definition may read](/docs/next/platform-engineers/auth/tenant-isolation/#reads) and [Granting access across namespaces](/docs/next/platform-engineers/auth/tenant-isolation/#grants).

### Template providers {#definition-providers}

Component, trait and default-scope policy templates render on every reconcile and at admission, so
v1.12 compiles them only with `helm`, `addon`, `crate`, `base64`, `cue` and `util`:

- A template calling `kube.#Apply` or `#Patch`, `vela/http`, `vela/config` or `vela/registry` is
  refused at admission, and every render of an existing one fails. No flag keeps this: move writes
  into a WorkflowStepDefinition and remote data into a SourceDefinition. The check lists these as
  `workload-writes`.
- A template reading with `vela/kube` or `vela/velaconfig` `#Read` fails to render unless
  `legacy.workloadReadProviders` is `audit` or `on`. The check lists these as `workload-reads`; move
  the read into a SourceDefinition.
- No Application-scoped or global policy may import `vela/helm` (`legacy.platformPolicyHelm` keeps it
  for those in `vela-system`): deploy the chart with a `helmchart` component.

See [What templates may call](/docs/next/platform-engineers/auth/tenant-isolation/#template-providers).

### CueX Packages {#packages}

- Packages load only from `vela-system`. A Package anywhere else is ignored, and definitions that
  import it fail to render. Review it (its provider runs inside the controller for every tenant)
  and move it to `vela-system`, or set `legacy.namespacedPackages: audit` while you do.
- A Package whose path is under `vela/`, whose name is a built-in provider's, or whose name or path
  another Package already uses, is never loaded. Rename it and update the definitions that use it.
- Provider calls go through the outbound HTTP guard, with a timeout and a response bound, and verify
  TLS (`legacy.packageProviderInsecureTLS` keeps unverified calls). The check lists each Package
  with an HTTPS provider as `package-provider-tls`: make sure its certificate is valid for the host
  and signed by a CA vela-core trusts.
- An Application-scoped PolicyDefinition outside `vela-system` cannot import Packages.

The check lists these as `packages` and `tenant-policy-packages`. See
[External Packages](/docs/next/platform-engineers/cue/external-packages/).

### The system namespace {#system-namespace}

An Application outside `vela-system` no longer writes into it, whatever definition renders the
object or policy places it, unless a system definition lists the kind in
`definition.oam.dev/allowed-system-namespace-types`. The shipped `crate` and `addon` types list
`Application`, so crates and addons still install from any namespace. Applications in `vela-system`
are unchanged.

The check reads each Application's ResourceTracker and lists the objects it wrote into `vela-system`
as `system-namespace-writes`. Move those objects out of `vela-system`, or the Application into it, or
set `legacy.crossNamespaceWrites: audit` while you move them. Trackers are compressed by default;
the check needs `zstd` to read them, and lists a tracker it cannot read as `resourcetrackers-unread`.
See [Applications outside vela-system](/docs/next/platform-engineers/auth/tenant-isolation/#applications-outside-vela-system).

### Cluster-scoped objects {#cluster-scoped-writes}

An Application outside `vela-system` writes a cluster-scoped object, or one of a kind no cluster
reports, only when its Namespace lists the kind in `app.oam.dev/allowed-cluster-scoped-types`
(`Kind.version.group`, comma-separated, no wildcard):

```shell
kubectl annotate namespace team-a app.oam.dev/allowed-cluster-scoped-types=ClusterIssuer.v1.cert-manager.io
```

With `controllerArgs.enableDefinitionClusterScopedTypes`, a ComponentDefinition or TraitDefinition in
`vela-system` can grant kinds for every namespace with `definition.oam.dev/allowed-cluster-scoped-types`.
A Helm release that already holds such an object keeps running, and its next install or upgrade is
refused. The check lists Applications as `cluster-scoped-writes`, and Helm releases as
`helm-cluster-scoped`; `legacy.clusterScopedWrites: audit` keeps them while you add the annotations.
See [Applications outside vela-system](/docs/next/platform-engineers/auth/tenant-isolation/#applications-outside-vela-system).

### Pinned revisions and revision writes {#pinned-revisions}

- An Application pinned with `app.oam.dev/publishVersion` renders only from a revision the controller
  made for it (its controller owner reference names the Application's UID as a `core.oam.dev`
  `Application`, and it carries the Application's name label), and otherwise fails instead of
  rendering it. That includes a latest revision that a v1.11 CLI rollback (`vela up --revision`)
  copied and the controller never reconciled. Set `app.oam.dev/publishVersion` to a new value to
  recover one, or `legacy.pinnedRevisionOwner: audit` while you do. The check lists these as
  `pinned-revision-owner`.
- Only vela-core and the chart's `revisionWriters` may create ApplicationRevisions or change their
  spec, owner references or `app.oam.dev/*` labels (`legacy.revisionWrites`). For a revision with a
  controller owner reference, of any kind, this holds whatever `legacy.revisionWrites` says; the flag
  keeps the v1.11 behaviour only for revisions without one. An update is held to this when the
  revision has a controller before or after it, so removing the owner in the same update does not
  lift it. Add a backup tool that restores revisions to `revisionWriters`. The check lists, as
  `revision-writes`, each field manager other than vela-core's (`kubevela`) that wrote a revision's
  spec, owner references or `app.oam.dev/*` labels. A field manager is a name the client chose,
  which hints at the tool but is not the account that wrote: confirm the account in the API
  server's audit log (writes to `applicationrevisions`) before adding it to `revisionWriters`.
  Upgrade the `vela` CLI with the server: a v1.11
  `vela up --revision` prints the webhook's refusal, though its rollback still applies.

#### Revisions that exist at the upgrade {#application-revisions}

The rule on revision writes applies from the upgrade on: v1.12 takes the ApplicationRevisions that
exist when it starts as the controller's own, and an Application can reuse one whose
`app.oam.dev/app-revision-hash` matches its spec. Review any revision KubeVela did not write before
you upgrade, and delete it if you cannot account for it. If a pinned Application renders from a
revision you delete, set a new `app.oam.dev/publishVersion` on it, so the controller writes a fresh
one. The check lists, as `application-revisions`
warnings, each revision named or labelled for an Application that:

- is not controlled by that Application (its UID, as a `core.oam.dev` `Application`), has no
  `app.oam.dev/name` label, or is not named
  `<app>-v<N>`;
- is numbered past the latest revision, `status.latestRevision.revision` (the controller also leaves
  one there when an apply has not yet succeeded);
- is the latest revision but carries a hash other than `status.latestRevision.revisionHash`, or
  carries the same hash as another of the Application's revisions;
- names an Application that does not exist, which one created with that name would take.

The check does not recompute the hash, which anyone can compute and which v1.12 works out
differently for a v1.11 revision, so a listed revision is for you to review, not a failure.

See [Version control](/docs/next/end-user/version-control/).

### Other tenant isolation changes {#tenant-isolation-other}

- With `--ref-objects-available-scope=namespace`, ref-objects cannot refer to cluster-scoped kinds
  (`legacy.refObjectsClusterScoped`); the check lists these as `ref-objects-cluster-scoped`. In every scope, an Application outside `vela-system` refers to
  a Secret in another namespace only when the Secret's `definition.oam.dev/readable-from` lists the
  Application's namespace (`legacy.crossNamespaceReads`).
- For an Application outside `vela-system`, the `service-account` trait refuses the `escalate`, `bind`
  and `impersonate` verbs, and `*` on roles or identities (`legacy.serviceAccountRoleVerbs`; the
  check lists these as `service-account-role-verbs`). It judges
  the Application's own namespace, not where its components are placed: a tenant Application whose
  components are placed into `vela-system` is refused, and a `vela-system` Application whose
  components are placed elsewhere is not.
- The resource tree, status and endpoints drop Flux-labelled objects the HelmRelease or Kustomization
  does not manage (`legacy.fluxTreeLabels`): those outside its inventory, or for a HelmRelease
  outside its namespace, `spec.targetNamespace` and the namespaces of its release history. The check
  lists them as `flux-tree-labels`.
- Each remote Terraform definition clones its module for itself, with its own credentials. In
  v1.11 same-named definitions shared one clone, so a definition without credentials could read a
  private repository through another's; in v1.12 it fails (`legacy.terraformSharedCache`). The check
  lists these as `terraform-shared-cache`: give the definition its own
  `gitCredentialsSecretReference`.
- An ApplicationRevision records only the Application's own workflow context: the ConfigMap the
  workflow engine made for it in its namespace, controlled by it. One that
  `status.workflow.contextBackend` names elsewhere is ignored (`legacy.workflowContextReference`).
  The check lists these as `workflow-context-reference`.
- A source binding with `onStaleFailure: useStale` fails when a read check refuses its refresh.
- The `configmap-local`, `vela-env`, `vela-app` and `vela-component` sources read the Application's
  namespace (v1.12 alpha only).

## Workflow

- **HTTP requests are bounded.** A workflow HTTP request with a timeout of `0`, a negative timeout,
  or one over the maximum is refused and the step fails; a response body over the maximum is
  refused rather than truncated. The maximum timeout is 60 seconds and the maximum body 1 MiB, set
  with the chart values `workflow.http.maxTimeout` and `workflow.http.maxResponseBytes`. The
  `request`, `notification` and `webhook` steps no longer accept a timeout of `"0"`. `vela/http`
  calls inside component, trait and policy definitions, which have no timeout parameter, time out
  at the maximum.
- **Completed steps with side effects run once in normal operation.** v1.11 could run a completed
  `webhook`, `notification` or `request` step again on a rollout, on any concurrent write to a
  running Application or WorkflowRun, or on resume. v1.12 no longer does. Delivery is still at
  least once across a controller crash or a restore from backup, so receivers should still
  de-duplicate, keying on the Application UID, revision and step name.
- **The `request` step** accepts any reply. The body is available as `responseBody`, and parsed as
  `response` only when it is JSON, so an empty or plain-text reply no longer fails the step. A
  status of 400 now fails the step, as other 4xx statuses already did.
- **`#HTTPPost`, `#HTTPPut` and `#HTTPDelete` from `vela/http` send their method.** In v1.10 and
  v1.11 they sent a GET, body included, without an error. A workflow step definition that calls
  them now sends a POST, PUT or DELETE, so check that each endpoint expects it: until now it
  received a GET. `http.#HTTPDo` with `$params.method`, the built-in steps and the legacy `vela/op`
  actions always sent the right method. Component, trait and policy definitions get a different
  `vela/http`, whose `#Post`, `#Put` and `#Delete` are not affected. The `vela-workflow` addon runs
  workflow v0.7, which still sends a GET.
- **A `$( )` step condition that cannot be evaluated fails the step**, with the evaluation error in
  its message, rather than skipping it. A CUE `if` that errors still skips the step, as in v1.11.
- A `dependsOn` cycle is admitted, and the Application waits without a message. Check your DAGs
  before applying them.
- An HTTP step's TLS Secret (`tls_config.secret`) is read from the Application's own namespace. A
  Secret in another namespace needs the `AuthenticateApplication` feature gate and RBAC for the
  Application's user to read it. A TLS setup error now fails the step instead of being ignored.
- **Behind a proxy, guarded HTTP goes direct.** The controller's guarded HTTP client ignores
  `HTTP_PROXY` and `HTTPS_PROXY`, so it checks the address it actually connects to. That covers
  workflow HTTP steps (`webhook`, `notification`, `request`), `vela/http` calls in definitions,
  Helm chart fetches (`oci://`, repository and URL sources), addon registries over HTTP and
  `ref-objects` URLs. Where the only way out of the cluster is the proxy, these requests now fail.
  v1.11.1 and later, and v1.10.10, behave the same.
- **The controller never fetches from itself.** Workflow HTTP requests, `ref-objects` URLs and
  chart sources are refused for loopback, the unspecified address (`0.0.0.0`) and NAT64 prefixes,
  whatever the deny list says. A controller run outside the cluster, as in local development, can
  no longer fetch from `localhost`.
- **The `vela-cli` step's Job runs in the Application's namespace,** as the service account the
  step names there, `default` unless set. It no longer runs as vela-core's own account in
  `vela-system`. A platform Application in `vela-system` can still name `kubevela-vela-core`. The
  chart restricts `vela-cli` to `vela-system`
  (`definitionRestrictions.overrides.vela-cli.namespaces`); give a tenant namespace a service
  account with the RBAC its commands need before allowing it there.
- **Shared Workflows.** `workflow.ref` finds a Workflow in the Application's namespace first, then
  in the system definition namespace (`vela-system` unless the controller sets
  `--system-definition-namespace`). Where definition permissions (`ValidateDefinitionPermissions`)
  or the `AuthenticateApplication` feature gate are on, the Application's author needs `get` on the
  Workflow it resolves to: admission refuses the Application otherwise, and with
  `AuthenticateApplication` it stops rendering. `status.workflow.ref` shows which Workflow an
  Application ran.
- Steps and views that collect Secrets from an Application's resource tree get each Secret's name
  and metadata, never its data.

## Definitions, crates and addons

- **Definition permission validation** (`authorization.definitionValidationEnabled`) now also
  covers what an Application reaches through references: the steps of the Workflow `workflow.ref`
  names, the Policy objects a `deploy` step loads, and the types and traits override policies set.
  Writing a Workflow or Policy object is checked the same way, so a user needs read access to every
  definition it names.
- **Definition restrictions and quotas** (new in v1.12) also apply to component types and traits
  that override policies bring in, to steps from a referenced Workflow (`workflow.ref`), and to
  [crate](/docs/next/platform-engineers/crate/intro/) types. An update that breaks a restriction is refused. An Application that already breaks
  one keeps running, and shows a `RestrictionViolation` condition and a Warning event until it is
  fixed. A use through an override policy counts against a quota as well, as one more use of that
  type.
- **Definition revisions:** a revision is cut only when a definition's content changes, and
  revisions an Application pins with `type@vN` are never garbage-collected, whatever
  `definitionRevisionLimit` says.
- Deleting a definition that Applications use is not refused. They can no longer be updated, and
  their pinned revisions are deleted with it. A definition created again under the same name never
  reuses a number for different content: its revision numbers are kept in the
  `definition-revision-numbers` ConfigMap in its namespace. Re-created with content it had (a
  GitOps replace, for example), it takes that content's number back, so pins on it keep working; a
  pin on content it no longer has fails as not found rather than binding to the new content. A
  definition edited back to earlier content still gets a new number. Remove consumers before
  deleting or re-creating a definition, including in GitOps prune and re-sync flows.
- `vela addon disable` checks only inline consumers, and `kubectl delete application addon-<name>`
  checks nothing. Either way the addon's definitions and their revisions are removed. Check for
  consumers first.
- [Uninstalling a crate](/docs/next/platform-engineers/crate/crate-install/#uninstall-a-crate) does
  not check for Applications using its definitions. They keep running, but cannot be updated until
  it is installed again.
- `vela delete --orphan` of an addon still deletes its definitions, through their owner references.
- Two hubs running the same addon with `clusterLabelSelector: {}` on a shared managed cluster adopt
  each other's workloads there, and disabling it on one hub removes the other's. Do not share
  managed clusters between hubs for all-cluster addons.
- Upgrading an addon from a local directory needs the directory named exactly as the addon
  (`velaux`, not `velaux-addon`).
- **Addon components** (alpha, `EnableAddonComponent`) need their author to be able to create
  Applications in `vela-system`, as installing an addon does. The chart also restricts the `addon`
  type to `vela-system` (`definitionRestrictions.overrides.addon.namespaces`).
- Definitions and config templates whose CUE nests deeper than 1,000 levels are refused at
  admission. Shipped definitions nest about 20 deep.
- **Remote Terraform modules** (`schematic.terraform.type: remote`) are read from Git without being
  checked out. A module's `gitCredentialsSecretReference` must be in the definition's own
  namespace, and the Secret's `known_hosts` must be valid.
- **An addon's dependencies come from the addon's own registry.** When `vela addon enable` or
  `vela addon upgrade` installs a missing dependency, it takes the version from the registry the
  addon came from if that registry has the dependency, even when another registry offers a higher
  version. If that registry has the dependency but no version that matches, enable stops and names
  the registry that has one, with the command to install it from there. A dependency that only
  another registry has is installed from it, and the CLI says so; it asks
  `Install <dependency> from registry <other>? (y/n)` when more than one registry has it, or when the
  addon's own registry could not be asked. No answer is a no, so a script that pipes nothing into
  `vela addon enable` stops there: pass `-y`, which `vela addon upgrade` now takes too. VelaUX stops
  with an error where the CLI would ask. See
  [Where a dependency comes from](/docs/next/platform-engineers/addon/reference/#where-a-dependency-comes-from).
- **Regenerated DefKit definitions keep their constraints.** DefKit used to drop the constraints and
  validators of helper types and map and list schemas, and some settings of raw-CUE definitions.
  Generating a definition again with the v1.12 CLI keeps them, so once you apply it, Applications
  with values outside those constraints are refused. Run `vela def test` and dry-run your
  Applications against regenerated definitions before you apply them.

### Addon registry credentials {#addon-registries}

v1.12 reads an addon registry's credential only from that registry's own Secret,
`addon-registry-<name>` in `vela-system`, where `<name>` is the registry's key in the
`vela-addon-registry` ConfigMap. This also ships in the next v1.11 patch release.

- **A reference to any other Secret is ignored.** A registry whose `tokenSecretRef` names another
  Secret is read without a credential, and `vela` warns:

  ```text
  Warning: registry <name> refers to token Secret "<other>", which is not its own ("addon-registry-<name>"); the reference is ignored.
  ```

  Deleting the registry no longer deletes that other Secret. The CLI always wrote the registry's own
  Secret, so only records edited by hand are affected.
- **Helm repository passwords move into the Secret.** The next time a Helm registry is saved, its
  password moves out of the ConfigMap into `addon-registry-<name>`. Until then it keeps working, with
  a warning. Saving one now needs `create` on Secrets in `vela-system`, as git and OCI tokens already
  did. Saving a registry without the credential it had deletes its own Secret.
- **Upgrade the CLI and VelaUX with the controller.** A v1.11 CLI or VelaUX reads a Helm registry
  that v1.12 saved with no password (and refuses an `http(s)` record with a `tokenSecretRef`), and
  saving any registry with one drops the references of the Helm records. v1.12 then finds each
  credential in the registry's own Secret again, and warns.

The pre-upgrade check reports registries whose `tokenSecretRef` names another Secret as
`addon-registries`. Copy the token into `addon-registry-<name>` in `vela-system` under the key
`token` and point `tokenSecretRef` at it, or after the upgrade save the registry again with its
credential. `vela addon registry update` replaces the whole record, so pass every flag you gave to
`vela addon registry add`:

```shell
vela addon registry update my-repo --type git --endpoint=<URL> --path=<path> --gitToken=<git token>
```

See [Where the credentials are kept](/docs/next/platform-engineers/addon/addon-registry/#where-the-credentials-are-kept).

### Definition version pins {#definition-version-pins}

On a definition that sets `spec.version`, `type@v...` now always names a version:

| `type` | Resolves to |
| --- | --- |
| `cm-comp@v1.2.3` | exactly 1.2.3 |
| `cm-comp@v1.2` | the highest 1.2.z |
| `cm-comp@v1` | the highest 1.y.z |
| `webservice@v3`, on a definition without `spec.version` | revision 3, as before |

A range resolves whether or not the Application auto-updates; `app.oam.dev/autoUpdate` only decides
whether a running Application moves when a new matching release appears. In v1.11 a range needed
`autoUpdate: "true"`, and a revision named by number won where one existed.

**The one change to a working Application:** `type@v1` written for revision 1 of a definition that
later set `spec.version`. v1.11 loaded revision 1; v1.12 loads the highest 1.y.z release, or refuses
the pin when there is none.

- An Application that auto-updates changes at the upgrade, and stops rendering if no release
  matches.
- Any other keeps running from its current ApplicationRevision, with a `DefinitionPinRefused` Warning
  event, until its spec or `app.oam.dev/publishVersion` changes. That change is refused.

The pre-upgrade check reports each such Application as `definition-revision-pins`, naming the release
it will load: a warning, or an error for one that auto-updates and matches no release. Pin a release
instead (`<name>@v<version>`), after releasing that revision's template as a version if no release
has it. While you move Applications over, `controllerArgs.legacyDefinitionRevisionPins: true`
(`--legacy-definition-revision-pins`, deprecated from the start) keeps the v1.11 reading.

Also new in v1.12:

- **`controllerArgs.defaultAutoUpdate`** (`--application-default-auto-update`, default `false`) is
  the default for `app.oam.dev/autoUpdate`, for Applications that set neither it nor
  `app.oam.dev/publishVersion`. Turning it on cuts a new revision, and redeploys, every such
  Application whose definitions changed since its last revision.
- **`app.oam.dev/autoUpdate: "false"`** no longer cuts a revision when a definition changes. v1.11
  treated any value of the annotation as `"true"` there.
- **Crate types take no `@` pin.** `s3/v1/bucket@v3` is refused at admission and render; the line
  already pins the API. `controllerArgs.allowCrateRevisionPins` allows it.
- **The type label of a range names the release that rendered**: `cm-comp@v1.2` is labelled
  `cm-comp-v1.2.3`.
- vela-core publishes these three settings in the ConfigMap `kubevela-controller-settings` in
  `vela-system`, and `vela dry-run` takes its defaults from there.

See [Definition Version Control](/docs/next/end-user/definition-version-control/).

## Sources and expressions

Sources and `$( )` expressions are alpha, behind the `EnableCelExpressions` feature gate.

- Do not set `requireCelExpressionOptIn=false` on a fleet that uses Kubernetes `$(VAR)` syntax.
- Turning the gate off later refuses every update to Applications that use it. Before disabling it,
  replace every `$(source.…)` and `$(component.…)` reference; removing `spec.sources` alone ships
  the literal expression text.
- A source change reaches Applications on their next reconcile (every 5 minutes by default), not
  when the source's TTL expires. Use the `app.oam.dev/reconcile-interval` annotation where faster
  pickup matters.
- A short source outage while a revision is being created can terminate the workflow, and it does
  not recover when the source does. Restart the workflow after an outage.
- The `use-stale` fallback expires about three TTLs into an outage, and the source then shows
  `Unused`.
- A missing step output renders as `NULL_VALUE` inside a string; validate outputs before using them.
- An expression's evaluation is limited to a cost of 1,000,000 (roughly one unit per operation, the
  per-expression limit Kubernetes sets for CRD validation rules). One that exceeds it fails with
  "expression exceeds the evaluation cost limit".
- Restrictions and quotas on a parent definition do not apply to definitions that `extends` it; use
  `abstract`. A `@vN` pin on an extending definition pins only its own template; its ancestors
  resolve live.
- **Sensitive source values stay in a Secret.** The `+sensitive` fields of a source a workflow step
  reads are pinned for the run in the Secret `workflow-<app>-sources`, which the Application owns.
  The workflow context ConfigMap holds a pointer to each instead, and ApplicationRevisions no longer
  keep a run's pinned sources.
- A `+sensitive` mark inside a `for` or `if` comprehension is now honoured, so `status.sources`
  masks that field too.

## VelaUX

- **With Dex login, VelaUX gives the Dex client its own secret.** Installs created before carry a
  secret shared by every install; VelaUX replaces it on its first start after the upgrade and
  restarts Dex once. A secret you set yourself is kept.
- **Everyone signs in again after the upgrade.** VelaUX now keeps its token signing key in the
  Secret `vela-system/velaux-token-signing-key`, created on first start, so existing sessions end.
- **An application or environment is created only in the project the request was authorized for.**
  A request whose body names another project is refused (403, code 30011).
- **Sessions end when they should.** Disabling a user, deleting them, or changing their password or
  roles ends all of their sessions, and **Log out** now ends them on the server too. A disabled user
  can no longer sign in with a password. Each token refresh issues a new refresh token.
- **Configs are created from templates in `vela-system` or the project's own namespace.** These are
  the only templates VelaUX lists; an API request naming a template anywhere else is refused.
- **Permission migrations.** Upgrading VelaUX runs three one-time permission migrations:
  - Each project's `project-view` is reset to a narrower template, and its reads move to new
    per-feature `*-view` permissions. Every role that held `project-view` gets them, so no read
    access is lost, but manual edits to `project-view` are overwritten.
  - `workflow-management` and `definition-management` go only to the built-in `project-admin` and
    `app-developer` roles. Custom roles keep what they had, but need these added to use shared
    workflows and project definitions.
  - The migrations run once per datastore (recorded in `vela_migration`) and log nothing.
- Definitions installed by crates (alpha) are not listed in VelaUX, and their component types
  cannot be used from it yet.
- The resource tree reads as the project's group. Resources in namespaces no target covers show as
  an empty tree, with no error.
- New environments default to the project's namespace. Deleting such an environment removes the
  project's own permissions there; restore the project's RoleBinding afterwards.
- With the `AuthenticateApplication` feature gate on, VelaUX's own health collection is refused, so
  VelaUX as shipped does not work with authentication on.

## Operations

- **Backup and restore:** do not restore `ResourceTracker`s, `ApplicationRevision`s or
  `DefinitionRevision`s. A restored ResourceTracker still names the Application's old uid, so
  creating the Application is refused until the tracker is either taken over (remove its
  `app.oam.dev/uid` label) or removed; the refusal gives both commands. Restore definitions
  **before** Applications: Velero's default order drops every Application with a custom type.
  Restored Applications run completed workflow steps again.
- **Most changes to an Application that is being deleted are refused.** Once it has a
  `deletionTimestamp`, an update that changes its spec, or a label or annotation other than those
  listed here, is refused. These are still admitted, so the deletion can always finish: removing
  finalizers or owner references, re-applying the same object, and changing the shard label, the
  pause label, `app.oam.dev/controller-version-require` or kubectl's last-applied record. A GitOps
  tool or script that applies a changed Application while it is being deleted now gets an error: let
  the deletion finish, then create the Application again. vela-core also no longer reconciles an
  Application that is being deleted without its finalizer, and ignores the
  `app.oam.dev/restart-workflow` annotation on an Application that is being deleted.
- Admission renders large Applications, and every definition and ConfigTemplate template, in a
  child process bounded in memory and time; see
  [Workflow restart interval and size limits](#restart-workflow-interval). Size the webhook's CPU for
  your largest Applications.
- **cert-manager webhook mode fails closed.** With `admissionWebhooks.certManager.enabled`, the
  webhooks are now rendered with `admissionWebhooks.failurePolicy` (`Fail` by default) instead of
  `Ignore`. Writes to Applications and definitions are refused until cert-manager has injected the
  CA, and whenever no vela-core pod is ready, so run two or more replicas. Check after upgrading:

  ```shell
  kubectl get validatingwebhookconfiguration kubevela-vela-core-admission \
    -o jsonpath='{.webhooks[*].failurePolicy}'
  ```

- **`authentication.withUser: false` runs Applications as the default user,** with the requester's
  groups, as documented. A username an Application's author wrote is removed when it is written,
  and one already stored is ignored, so an Application that ran as such a username now runs as the
  default user.
- **Cluster metrics:** with `multicluster.metrics.enabled`, control-plane and worker node counts
  change on Kubernetes 1.24 and later: control-plane nodes were counted as workers before.
- **Sharing a cluster between tenants needs the `AuthenticateApplication` feature gate.** Without
  it, the controller writes whatever an Application's components describe, wherever they place it,
  with its own rights. See
  [Authentication and authorization](/docs/next/platform-engineers/auth/advance/).

## Downgrading to v1.11

Do not use `helm rollback`: the v1.12 release no longer contains the built-in definitions (a hook
Job applies them), so the rollback fails on definitions the v1.11 release no longer owns. Going
back to v1.11.0 it fails part-way (`no ComponentDefinition "cron-task" found`), leaving the v1.11
controller running while Helm reports `failed`. Do not delete the admission webhook configuration
by hand either.

Remove Applications that use v1.12-only features first, such as a definition that `extends`
another, `sources` or `forEach` steps.

Then use `hack/downgrade-from-1.12.sh` from the
[kubevela repository](https://github.com/kubevela/kubevela), at the tag you are running, from
`v1.12.0` on. It downgrades the release to the v1.11 chart (1.11.2 unless you pass `--version`)
with your values and the v1.11 controller image, removes the admission webhooks only v1.12 serves
(for `SourceDefinition`, `Config`, `ConfigTemplate` and config Secrets), and checks the result. For
v1.11.1 and later, the v1.11 chart's own hook Job puts the v1.11 built-in definitions back. For
v1.11.0, whose chart owns the built-in definitions as part of the release, the script first puts
them back under Helm's ownership. A run that stops part-way can be run again.

```shell
# see what it would change
hack/downgrade-from-1.12.sh --dry-run
# downgrade the release "kubevela" in vela-system to the 1.11.2 chart
hack/downgrade-from-1.12.sh --version 1.11.2
```

It takes `--release`, `--namespace`, `--chart` (a chart reference or a local path) and
`--image-repository` (for a mirror), and needs `helm` and `kubectl` pointed at the cluster.

On `v1.12.0-alpha.2` the script handles only v1.11.0. To go back to v1.11.1 or v1.11.2 from it,
upgrade the release to that chart with your values file. Its hook Job puts back the v1.11 built-in
definitions, and Helm removes the webhooks only v1.12 serves. This works for v1.11.1 and v1.11.2
only: going back to v1.11.0 needs the script.

```shell
helm upgrade kubevela kubevela/vela-core --version 1.11.2 -n vela-system -f <your values file> --wait
```

Use a values file, not `--reuse-values`, which would keep the v1.12 images. Then check that the
controller runs `v1.11.2`.

- **Pinned definition revisions:** v1.11.0 and v1.11.1 garbage-collect revisions over
  `definitionRevisionLimit`, pinned ones included. Downgrade to v1.11.2 or later, which keeps
  pinned revisions, or raise `definitionRevisionLimit` above your largest revision count before
  downgrading.
- **Configs:** v1.11 reads and writes configs as Secrets, and migration kept each config's Secret,
  so migrated configs keep working after the downgrade. The CRDs and the `ConfigTemplate` and
  `Config` resources stay, but nothing reconciles them until you upgrade again; do not delete a
  `Config` while it still owns its Secret, or the Secret is deleted with it. See
  [Rolling back to v1.11](config-migration.md#rolling-back-to-v111).

---
title: Tenant Isolation
---

vela-core renders every Application itself, and applies it with its own permissions unless the `AuthenticateApplication` feature gate is on, so what a definition can read and write is decided by the controller, not only by the RBAC of whoever wrote the Application. With the gate on, the Application's identity must also be allowed each write (see [Underlying Mechanism](./advance.md)). This page describes the rules it applies: what definitions may read, where they may write, what an Application outside `vela-system` may create, and how to open a namespace to another: [annotations](#grants) on one namespace at a time, or [access rules](#access-rules) for every namespace they match.

The rules are on by default. Each has a temporary `--legacy-*` flag that keeps the v1.11 behaviour while you move over; see [Legacy flags](#legacy-flags). An access rule opens the same thing for the namespaces it matches rather than the whole cluster. Upgrading from v1.11: see [Definition confinement](../../upgrade-guides/v1.12/index.md#definition-confinement).

## Platform and tenant definitions {#tiers}

| Where the definition is installed | Tier | What it may do |
| --- | --- | --- |
| The system definition namespace (`--system-definition-namespace`, `vela-system` by default) | Platform | Write anywhere the Application's own rules allow (see [Applications outside vela-system](#applications-outside-vela-system)) |
| Any other namespace | Tenant | Write only into the Application's namespace, the namespaces its topology places it in, and namespaces that grant it |

Reads follow the same rule for every tier, except for Application-scoped and global policies installed in `vela-system` (see [What templates may call](#template-providers)). A workflow step whose definition cannot be identified is treated as tenant tier.

## What a definition may read {#reads}

From v1.12.1, a render or step for an Application in `vela-system` reads anything, Secrets and isolated namespaces included, as it may already write anything. For any other Application, a `vela/kube` get or list from a template, a source or a workflow step is allowed when it is:

- on the hub, or, on a managed cluster, in a namespace the Application's topology places it into there;
- of a namespaced type;
- in the Application's namespace, or in a namespace that grants it: a `definition.oam.dev/readable-from` annotation listing the Application's namespace (less the types its `definition.oam.dev/readable-except` lists), a [`namespace-access` rule](#namespace-access) or the namespace's own [`namespace-sharing` Config](#namespace-sharing).

Some reads no Namespace grant covers:

- **Secrets.** A Secret in another namespace is readable only when the Secret itself lists the Application's namespace in its own `definition.oam.dev/readable-from` annotation. Lists of Secrets across namespaces are refused.
- **Pod logs** are never read across namespaces.
- **Configs** (from v1.12.1) are read across namespaces only through [Config sharing](#configs): no object read grant covers a `Config`, through `vela/kube` either. In v1.12.0 a `readable-from` grant covered them.
- **Lists across every namespace** are refused.
- **Cluster-scoped objects** are refused unless a [`cluster-scoped-access` rule](#cluster-scoped-access) lets the Application's namespace read the kind (from v1.12.1). Reading one Namespace counts as a read in the namespace it names, so a definition can read its own Application's Namespace.

A workflow step's `vela/kube`, `query` and `ql` calls refuse a parameter key that matches a known parameter only in case, such as `Namespace` for `namespace`, so the check and the provider always read the same key. The workflow `query` and `ql` packages follow the same rule, and in vela-core a kube call that is not made for an Application is refused. The `vela` CLI runs as your own identity, so the CLI's own calls are unchanged.

The shipped steps that read need the same grants: `read-object` of another namespace, `depends-on-app` on an Application in another namespace, `collect-service-endpoints` and `vela/query` reading another Application's resources, and `generate-jdbc-connection` reading a Secret in another namespace (a grant on the Secret itself). A step's delete by filter, such as the shipped `clean-jobs`, is checked as a list read too.

## What a tenant definition may write {#tenant-writes}

The objects a tenant-tier component or trait renders are checked before they are placed, and a tenant-tier step's kube writes before they run. Each must be:

- in the Application's namespace, a namespace its topology places it in, or one that grants it: a `definition.oam.dev/writable-from` listing the Application's namespace (less the types `definition.oam.dev/writable-except` lists), a `namespace-access` rule or the namespace's `namespace-sharing` Config; or have no namespace (it is placed in the Application's);
- namespaced, and on the cluster the Application is placed on.

No write grant covers RBAC Roles and RoleBindings, ServiceAccounts, NetworkPolicies, ResourceQuotas, LimitRanges or Secrets in another namespace. `--allow-cross-namespace-resource` does not lift this rule. Helm releases rendered by tenant definitions follow it too, and do not create namespaces.

:::caution
A write grant for a kind that creates pods (Deployments, Jobs and the like) lets those pods run as the target namespace's ServiceAccounts and mount its Secrets. List such kinds in `definition.oam.dev/writable-except` unless that is what you mean to grant.
:::

## Granting access across namespaces {#grants}

The grants are annotations on Namespace objects, and for a Secret on the Secret itself, so only someone who can edit that Namespace or Secret can set them; an Application can never grant itself access.

| Annotation | On | Value |
| --- | --- | --- |
| `definition.oam.dev/readable-from` | Namespace, or a Secret | Application namespaces that may read here, comma-separated, or `*` |
| `definition.oam.dev/readable-except` | Namespace | Types the read grant does not cover, as `Kind.version[.group]` |
| `definition.oam.dev/writable-from` | Namespace | Application namespaces whose tenant definitions may write here, or `*` |
| `definition.oam.dev/writable-except` | Namespace | Types the write grant does not cover |
| `app.oam.dev/allowed-cluster-scoped-types` | Namespace | Cluster-scoped kinds this namespace's Applications may write, as `Kind.version[.group]`; no wildcard |

Types are matched on group and kind in any version, in the [`--allow-resource-types`](../system-operation/bootstrap-parameters.md) entry format. For example, to let Applications in `team-a` read ConfigMaps in `shared`, but nothing else there:

```shell
kubectl annotate namespace shared definition.oam.dev/readable-from=team-a
```

A refusal that fails a workflow step stays failed after you add the grant, as any failed workflow does. Run `vela workflow restart`, or change the Application's spec; every such refusal says so.

## Access rules {#access-rules}

:::note
Access rules are available from v1.12.1.
:::

An annotation opens one namespace at a time, and a `--legacy-*` flag opens the whole cluster. Access rules sit in between: an administrator writes a rule once and it applies to every namespace it matches, by label or by name. They are Configs of three ConfigTemplates the chart installs in `vela-system` (`accessRules.installConfigTemplates`, on by default):

| Template | Written by, where | Grants |
| --- | --- | --- |
| `namespace-access` | An administrator, in `vela-system` | Reads and writes into other namespaces, the reading of their Configs, and limits on what tenants may share |
| `cluster-scoped-access` | An administrator, in `vela-system` | Cluster-scoped kinds an Application may write, read, or refer to from ref-objects |
| `namespace-sharing` | A namespace administrator, in their own namespace | Who may read or write that namespace's objects, or read its Configs |

Without a Config of these templates nothing changes. The rules:

- **Only grant.** A rule, an annotation and a legacy flag each allow on their own; nothing takes a grant away, except [isolation](#isolation).
- **Match namespaces** with `matchLabels`, `names` or both (both must match). `names` takes exact names and globs such as `team-*`. A glob with no literal character in it (`*`, `?*`, `[a-z]*`) is refused. `vela-system` and `kube-*` namespaces are matched only when `names` lists them exactly, never by labels or a glob.
- **Name kinds** as `Kind.version[.group]`, matched on group and kind in any version. In `cluster-scoped-access`, `*.<group>` covers every kind in the groups under it: `*.aws.upbound.io` covers `s3.aws.upbound.io` but not `aws.upbound.io` itself. Kubernetes' and KubeVela's own groups, those under `k8s.io`, `oam.dev` and `kubevela.io`, take kinds one by one, except in an `except` list, which only narrows a grant. A pattern names a group, so `*.v1.apps` is refused.
- **Never cover** Secrets, pod logs, Configs, or the write exclusions above (RBAC, ServiceAccounts, NetworkPolicies, quotas, LimitRanges, Secrets). A `cluster-scoped-access` rule naming `ResourceTracker` or `ClusterGateway` is refused: a ResourceTracker records every object its Application renders, Secrets included, and a ClusterGateway holds a managed cluster's credentials.
- **Apply within 10 seconds** of a change to a rule or to a namespace's labels, the time Namespace grants are already cached for. While the Configs cannot be listed, the last rules stand for five minutes; after that none apply until listing works again.
- **Decide writes, not what is there.** Removing a rule, or its expiry, refuses the next write it would have allowed. Objects already written under it stay where they are; their Application's next write of them is refused.
- **Take their properties inline.** A Config of these templates may not use `spec.propertiesFrom`, whose Secret anyone with `edit` in the namespace could change.

Each admin rule has a `name`, which logs, Events and metrics use, and may set:

- `expires`: a date (`2027-03-01`, the end of that day in UTC) or an RFC 3339 time, after which the rule is ignored, with a Warning Event on its Config;
- `report: true`: each use is counted in `kubevela_access_rule_grants_total`, and logged with an `AccessRuleUsed` Event on the Config at most once a minute.

Admission refuses a Config that would grant other than its author meant: an unknown field, a bare `*`, a kind it cannot read, an admin template outside `vela-system`. One that got in some other way (the webhook off, say) grants nothing, with an `AccessRuleIgnored` Warning Event on it. A broken `namespace-access` Config in `vela-system` also turns off every `namespace-sharing` Config, for objects and Configs alike, until it is fixed, since it may have been limiting them.

:::caution
A name glob grants whoever can create a namespace that matches it. Where tenants create their own namespaces, match on labels that only whatever provisions namespaces sets.
:::

### Cluster-scoped kinds {#cluster-scoped-access}

```yaml
apiVersion: config.oam.dev/v1alpha1
kind: Config
metadata:
  name: crossplane-tenants
  namespace: vela-system
spec:
  templateRef:
    name: cluster-scoped-access
  properties:
    rules:
      - name: crossplane-tenants
        namespaces:
          matchLabels:
            platform.example.com/crossplane: "true"
          names: ["team-*"]
        write: [ClusterRole.v1.rbac.authorization.k8s.io, "*.aws.upbound.io"]
        read: [Namespace.v1, StorageClass.v1.storage.k8s.io]
        refObjects: [CustomResourceDefinition.v1.apiextensions.k8s.io]
        report: true
```

- `write` is checked where the `app.oam.dev/allowed-cluster-scoped-types` annotation is: at dispatch, at delete and at Helm install, for [Applications outside vela-system](#applications-outside-vela-system). A tenant definition still never writes cluster-scoped objects.
- `read` lets the namespace's renders and steps get and list the kind, which no annotation can grant.
- `refObjects` lets [ref-objects](../../end-user/components/ref-objects.md) components refer to the kind under `--ref-objects-available-scope=namespace`.

An Application may not create an Application in another namespace where a rule gives a cluster-scoped kind, to write, read or refer to, that its own namespace does not hold by a rule or its annotation: it would gain it. `--legacy-cross-namespace-writes` lifts this refusal, as it does for the annotation.

### Other namespaces {#namespace-access}

```yaml
apiVersion: config.oam.dev/v1alpha1
kind: Config
metadata:
  name: platform-namespace-access
  namespace: vela-system
spec:
  templateRef:
    name: namespace-access
  properties:
    rules:
      - name: monitoring-reads-tenants
        namespaces:                  # the namespaces being opened
          matchLabels:
            platform.example.com/tenant: "true"
        readableFrom:
          namespaces:
            names: [monitoring]
          except: [ConfigMap.v1]
      - name: ops-deploys-into-shop
        namespaces:
          names: ["shop-*"]
        writableFrom:
          namespaces:
            names: [platform-ops]
        expires: "2027-03-01"
    sharing:                         # what tenants may share
      within:
        matchLabels:
          platform.example.com/tenant: "true"
    configs:
      rules:
        - name: registry-for-platform-config
          namespaces:
            matchLabels:
              platform.example.com/tenant: "true"
          readableFrom:
            names: [platform-config]
          templates: [image-registry]
```

`rules` open the namespaces they match to the namespaces in `readableFrom` and `writableFrom`, less the `except` kinds, as the `readable-from` and `writable-from` annotations do. `sharing` limits [namespace-sharing](#namespace-sharing): `enabled: false` turns it off, and `within` is the only namespaces tenants may share with. Where several Configs set it, the strictest applies. `configs` is described in [Configs](#configs).

### Sharing a namespace {#namespace-sharing}

A namespace can open itself, and only itself, with a `namespace-sharing` Config:

```yaml
apiVersion: config.oam.dev/v1alpha1
kind: Config
metadata:
  name: sharing
  namespace: team-a
spec:
  templateRef:
    name: namespace-sharing
  properties:
    readableBy:
      namespaces:
        names: [team-b, team-c]
      except: [ConfigMap.v1]
    writableBy:
      namespaces:
        names: [team-a-preview]
      except: [Role.v1.rbac.authorization.k8s.io]
    configs:
      - namespaces:
          names: [team-b]
        templates: [image-registry]
      - namespaces:
          names: ["team-*"]
        configs: [shared-dns]
```

Writing one opens the namespace, so it needs `update` on that Namespace, a namespace administrator's right, not only the right to write Configs there; admission checks it. A namespace reaching in can never write one, so it cannot grant itself access. Sharing is on unless an administrator's `namespace-access` Config turns it off or limits it with `within`. Its `sharing` limits what tenants share of their objects and `configs.sharing` what they share of their Configs: turning one off leaves the other.

### Configs {#configs}

Reading a Config is its own permission: a rule or a sharing Config that opens a namespace's objects never covers its Configs. The `configs` section of `namespace-sharing`, and of an administrator's `namespace-access`, names the namespaces that may read the namespace's Configs, by template (`templates`, which are the templates in `vela-system`: a template of the same name in another namespace is not one of them), by Config name (`configs`), or both. It covers the reads in [Read and write configs in a pipeline](../../how-to/dashboard/config/read-write-config-in-pipeline.md) and `vela/velaconfig`, for Config resources and legacy config Secrets alike.

Configs are only ever shared for reading, and never a Config of a [sensitive template](../../reference/config-template.md#sensitive-templates) or one whose properties come from a Secret. A list of a shared template returns only the Configs a read of each would.

## Isolating a namespace {#isolation}

:::note
Isolation is available from v1.12.1.
:::

```shell
kubectl annotate namespace payments app.oam.dev/isolated=true
```

An isolated namespace is closed to every grant into it: access rules that match it, its own `namespace-sharing` Configs (admission refuses a new one), its `readable-from` and `writable-from` annotations, per-Secret grants, ref-objects from other namespaces in every `--ref-objects-available-scope`, and `--legacy-cross-namespace-reads` and `--legacy-cross-namespace-writes`. No other namespace's Application dispatches into it either, whether a topology, an override or the object itself names the namespace. It is the one case where a lock beats a grant.

Any value isolates except an empty one and those Go's `strconv.ParseBool` reads as false: `false`, `False`, `FALSE`, `f`, `F` and `0`. So `True`, `no`, or a typo, isolates too. Isolation is inbound only: the namespace's own Applications keep what other namespaces grant them. Applications in `vela-system` still reach it. Namespaces are cluster-scoped, so only someone who can edit Namespace objects can set or remove it.

## What templates may call {#template-providers}

Component, trait and default-scope policy templates are rendered on every reconcile and at admission, so they compile only with providers that have no side effects: `helm`, `addon`, `crate`, `base64`, `cue` and `util`.

- `kube.#Apply` and `#Patch`, `vela/http`, `vela/config` and `vela/registry` are refused at admission, wherever the call sits in the template. Move writes into a WorkflowStepDefinition and fetch remote data with a [SourceDefinition](../source/intro.md).
- `vela/kube` reads and `vela/velaconfig` `#Read` are refused unless `--legacy-workload-read-providers` keeps them.

Application-scoped policies run only with the `EnableApplicationScopedPolicies` feature gate on, and global policies also need `EnableGlobalPolicies`. Those installed in `vela-system` keep unconfined `vela/kube` and `vela/velaconfig` reads, guarded `vela/http`, and the CueX Packages in `vela-system`. The same policies in any other namespace get confined reads, no network and no Packages. No Application-scoped or global policy may import `vela/helm`, which installs a release on every render that nothing tracks: deploy the chart with a `helmchart` component. No policy may write.

SourceDefinitions may use HTTP `GET`, `HEAD` and `POST`. A source's cache key takes in the `context` fields its template reads, so one that reads `context.namespace` is cached per Application namespace and one that reads no context is shared: see [Caching](../source/caching-and-operations.md).

## Applications outside vela-system {#applications-outside-vela-system}

Whatever definition renders an object, or policy places it, vela-core checks what an Application outside `vela-system` writes, at dispatch, at delete and at Helm install:

- **Nothing in `vela-system`**, unless a system definition lists the kind in its `definition.oam.dev/allowed-system-namespace-types` annotation. The shipped `crate` and `addon` types list `Application`, so crates and addons still install from any namespace.
- **Cluster-scoped objects only when allowed.** A cluster-scoped object, or one of a kind no cluster reports, is refused unless the Application's Namespace lists its kind in `app.oam.dev/allowed-cluster-scoped-types` or a [`cluster-scoped-access` rule](#cluster-scoped-access) allows it. With `--enable-definition-cluster-scoped-types` (chart `controllerArgs.enableDefinitionClusterScopedTypes`), a ComponentDefinition or TraitDefinition in `vela-system` can also list kinds it may render for any namespace in `definition.oam.dev/allowed-cluster-scoped-types`. Such a grant covers the object only as that definition rendered it: patched by a trait, or applied by a step, it is decided by the usual rules.

- **No grant changed on a Namespace** (from v1.12.1). An Application allowed to write Namespaces writes them with their grant and isolation annotations as they are: `app.oam.dev/allowed-cluster-scoped-types`, the `readable-from`, `readable-except`, `writable-from` and `writable-except` annotations, and `app.oam.dev/isolated`. It may isolate its own namespace and a Namespace it creates, never another, and never lift isolation; no legacy flag changes this. Nor may it set a label an access rule selects namespaces on, so it cannot match itself into a rule. The Namespace is read as it is at that moment, so a grant an administrator has just removed is not written back, and the grant annotations the Application leaves out are kept, under a replace update strategy too. Granting it Namespace writes is therefore not a way to grant it anything else.

```shell
kubectl annotate namespace team-a app.oam.dev/allowed-cluster-scoped-types=ClusterIssuer.v1.cert-manager.io
```

Admission runs the same checks where its render stands for the controller's. Where it cannot (a workflow step input, an override or other policy that changes components, global policies), the deploy step's message carries the refusal. Whether a kind is namespaced comes from a catalogue vela-core keeps per cluster, in the `scope-catalogue-<cluster>` ConfigMaps in `vela-system`.

A Helm release always gets this check. One that already holds such an object keeps running, and its next install or upgrade is refused. Applications in `vela-system` (addons) are not confined, and an Application written into another namespace is refused when that Namespace allows a cluster-scoped kind the writer's Namespace does not.

:::note
Platform definitions that pass objects through, `k8s-objects` and `helmchart`, can still place objects into other namespaces (never `vela-system`) while `--allow-cross-namespace-resource` is `true` and `AuthenticateApplication` is off. On a cluster shared by tenants, turn on [authentication](./advance.md) or set `--allow-cross-namespace-resource=false`.
:::

## Managed clusters {#managed-clusters}

On a managed cluster, the namespaces the Application's topology places it into there count as its own, for reads and tenant writes. Grants are read on the hub only, and everything else on that cluster is refused. A cluster-scoped kind that an annotation or a `cluster-scoped-access` rule lets the Application's namespace write may be written on every cluster it dispatches to: the grant is read from the namespace of that name on the hub. `vela-system` and `kube-*` namespaces on a managed cluster count as an Application's own only for an Application in that same namespace on the hub. The `configmap-local` source takes `from: hub` (the default, the Application's namespace on the hub) or `from: placement` (the placement namespace on a managed cluster).

A `vela/kube` get or list that names a managed cluster reads that cluster through cluster-gateway, as the Application's user when authentication is on. That holds for every caller, policies and definitions in `vela-system` included. Until now the controller answered such a read from the hub.

## Other rules {#other-rules}

- [CueX Packages](../cue/external-packages.md) load only from `vela-system`, and their provider calls go through the outbound HTTP guard with verified TLS.
- Only vela-core, and the users or groups in the chart's `revisionWriters` (`--revision-writers`), may create ApplicationRevisions or change their spec, owner references or `app.oam.dev/*` labels. For a revision with a controller owner reference, of any kind, `--legacy-revision-writes` does not lift this.
- An Application pinned with `app.oam.dev/publishVersion` renders only from a revision the controller made for it; see [Version control](../../end-user/version-control.md).
- With `--ref-objects-available-scope=namespace`, [ref-objects](../../end-user/components/ref-objects.md) cannot refer to cluster-scoped kinds unless a [`cluster-scoped-access` rule](#cluster-scoped-access) lists them in `refObjects`, and in every scope a Secret in another namespace needs its own `definition.oam.dev/readable-from`.
- For an Application outside `vela-system`, judged by the Application's own namespace and not where its components are placed, the `service-account` trait refuses the `escalate`, `bind` and `impersonate` verbs, and `*` on roles, clusterroles, users, groups, serviceaccounts, uids, userextras or every resource.
- The resource tree, status and endpoints count a Flux HelmRelease's or Kustomization's children only from what it manages.
- A source binding with `onStaleFailure: useStale` fails, rather than serving its stored value, when a read check refuses its refresh.

## Legacy flags {#legacy-flags}

Each rule has a `--legacy-*` controller flag, set from the chart's `legacy.<name>` value. Each takes:

- `off` (the default) applies the rule;
- `audit` keeps the v1.11 behaviour and reports each use: the `kubevela_legacy_behaviour_total` metric, an hourly log line naming the Application, and a Warning Event on the Application;
- `on` keeps the v1.11 behaviour without reporting it.

The flags are temporary and will be removed in a later release. To open one of these for some namespaces only, use an [access rule](#access-rules): `namespace-access` for the cross-namespace flags, `cluster-scoped-access` for the cluster-scoped flags and `--legacy-ref-objects-cluster-scoped`. `vela dry-run`, `vela live-diff` and `vela debug` take the same flags, so they render as the controller does.

| Flag | Chart value | Keeps |
| --- | --- | --- |
| `--legacy-cluster-scoped-reads` | `legacy.clusterScopedReads` | Kube get and list reaching cluster-scoped objects |
| `--legacy-cluster-scoped-writes` | `legacy.clusterScopedWrites` | Cluster-scoped writes by tenant definitions, and by Applications outside `vela-system` that their Namespace does not allow |
| `--legacy-cross-namespace-reads` | `legacy.crossNamespaceReads` | Kube get and list reaching any namespace and other clusters |
| `--legacy-cross-namespace-writes` | `legacy.crossNamespaceWrites` | Tenant definitions writing to any namespace and other clusters, Applications outside `vela-system` writing into it, and an Application writing an Application into a namespace that allows cluster-scoped kinds its own does not |
| `--legacy-workload-read-providers` | `legacy.workloadReadProviders` | `vela/kube` reads and `vela/velaconfig` `#Read` in component, trait and default-scope policy templates |
| `--legacy-platform-policy-helm` | `legacy.platformPolicyHelm` | `vela/helm` in Application-scoped and global policies in `vela-system` |
| `--legacy-namespaced-packages` | `legacy.namespacedPackages` | CueX Packages loaded from every namespace |
| `--legacy-package-provider-insecure-tls` | `legacy.packageProviderInsecureTLS` | Package providers called without verifying their certificate |
| `--legacy-ref-objects-cluster-scoped` | `legacy.refObjectsClusterScoped` | ref-objects referring to cluster-scoped kinds under `--ref-objects-available-scope=namespace` |
| `--legacy-revision-writes` | `legacy.revisionWrites` | ApplicationRevisions written by users other than vela-core and `revisionWriters`, except revisions with a controller owner reference, which no mode opens |
| `--legacy-pinned-revision-owner` | `legacy.pinnedRevisionOwner` | A pinned Application rendering from a revision the controller did not create for it |
| `--legacy-service-account-role-verbs` | `legacy.serviceAccountRoleVerbs` | The `service-account` trait granting `escalate`, `bind` or `impersonate`, or `*` on roles or identities, for Applications outside `vela-system` |
| `--legacy-flux-tree-labels` | `legacy.fluxTreeLabels` | Every object carrying a Flux release's labels counted as its child in the resource tree |
| `--legacy-workflow-context-reference` | `legacy.workflowContextReference` | A revision copying a workflow context ConfigMap that is not the Application's own |
| `--legacy-terraform-shared-cache` | `legacy.terraformSharedCache` | A Terraform module read from a same-named definition's clone when its own clone fails |

Reads and writes have separate switches for other namespaces and for cluster-scoped objects; lifting one never lifts the other. For example, to keep tenant definitions writing to other namespaces while you add `writable-from` grants, and see which Applications still need them:

```shell
helm upgrade kubevela kubevela/vela-core -n vela-system --reuse-values --set legacy.crossNamespaceWrites=audit
```

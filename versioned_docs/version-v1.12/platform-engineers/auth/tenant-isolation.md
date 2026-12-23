---
title: Tenant Isolation
---

vela-core renders every Application itself, and applies it with its own permissions unless the `AuthenticateApplication` feature gate is on, so what a definition can read and write is decided by the controller, not only by the RBAC of whoever wrote the Application. With the gate on, the Application's identity must also be allowed each write (see [Underlying Mechanism](./advance.md)). This page describes the rules it applies: what definitions may read, where they may write, what an Application outside `vela-system` may create, and the namespace annotations an administrator uses to open a namespace to another.

The rules are on by default. Each has a temporary `--legacy-*` flag that keeps the v1.11 behaviour while you move over; see [Legacy flags](#legacy-flags). Upgrading from v1.11: see [Definition confinement](../../upgrade-guides/v1.12/index.md#definition-confinement).

## Platform and tenant definitions {#tiers}

| Where the definition is installed | Tier | What it may do |
| --- | --- | --- |
| The system definition namespace (`--system-definition-namespace`, `vela-system` by default) | Platform | Write anywhere the Application's own rules allow (see [Applications outside vela-system](#applications-outside-vela-system)) |
| Any other namespace | Tenant | Write only into the Application's namespace, the namespaces its topology places it in, and namespaces that grant it |

Reads follow the same rule for every tier, except for Application-scoped and global policies installed in `vela-system` (see [What templates may call](#template-providers)). A workflow step whose definition cannot be identified is treated as tenant tier.

## What a definition may read {#reads}

A `vela/kube` get or list from a template, a source or a workflow step is allowed when it is:

- on the hub, or, on a managed cluster, in a namespace the Application's topology places it into there;
- of a namespaced type;
- in the Application's namespace, or in a namespace whose `definition.oam.dev/readable-from` annotation lists the Application's namespace (less the types its `definition.oam.dev/readable-except` lists).

Some reads no Namespace grant covers:

- **Secrets.** A Secret in another namespace is readable only when the Secret itself lists the Application's namespace in its own `definition.oam.dev/readable-from` annotation. Lists of Secrets across namespaces are refused.
- **Pod logs** are never read across namespaces.
- **Lists across every namespace** are refused.
- **Cluster-scoped objects** are refused, except that reading a Namespace counts as a read in the namespace it names, so a definition can read its own Application's Namespace.

A workflow step's `vela/kube`, `query` and `ql` calls refuse a parameter key that matches a known parameter only in case, such as `Namespace` for `namespace`, so the check and the provider always read the same key. The workflow `query` and `ql` packages follow the same rule, and in vela-core a kube call that is not made for an Application is refused. The `vela` CLI runs as your own identity, so the CLI's own calls are unchanged.

The shipped steps that read need the same grants: `read-object` of another namespace, `depends-on-app` on an Application in another namespace, `collect-service-endpoints` and `vela/query` reading another Application's resources, and `generate-jdbc-connection` reading a Secret in another namespace (a grant on the Secret itself). A step's delete by filter, such as the shipped `clean-jobs`, is checked as a list read too.

## What a tenant definition may write {#tenant-writes}

The objects a tenant-tier component or trait renders are checked before they are placed, and a tenant-tier step's kube writes before they run. Each must be:

- in the Application's namespace, a namespace its topology places it in, or one whose `definition.oam.dev/writable-from` lists the Application's namespace (less the types `definition.oam.dev/writable-except` lists), or have no namespace (it is placed in the Application's);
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

## What templates may call {#template-providers}

Component, trait and default-scope policy templates are rendered on every reconcile and at admission, so they compile only with providers that have no side effects: `helm`, `addon`, `crate`, `base64`, `cue` and `util`.

- `kube.#Apply` and `#Patch`, `vela/http`, `vela/config` and `vela/registry` are refused at admission, wherever the call sits in the template. Move writes into a WorkflowStepDefinition and fetch remote data with a [SourceDefinition](../source/intro.md).
- `vela/kube` reads and `vela/velaconfig` `#Read` are refused unless `--legacy-workload-read-providers` keeps them.

Application-scoped policies run only with the `EnableApplicationScopedPolicies` feature gate on, and global policies also need `EnableGlobalPolicies`. Those installed in `vela-system` keep unconfined `vela/kube` and `vela/velaconfig` reads, guarded `vela/http`, and the CueX Packages in `vela-system`. The same policies in any other namespace get confined reads, no network and no Packages. No Application-scoped or global policy may import `vela/helm`, which installs a release on every render that nothing tracks: deploy the chart with a `helmchart` component. No policy may write.

SourceDefinitions may use HTTP `GET`, `HEAD` and `POST`. A source's cache key takes in the `context` fields its template reads, so one that reads `context.namespace` is cached per Application namespace and one that reads no context is shared: see [Caching](../source/caching-and-operations.md).

## Applications outside vela-system {#applications-outside-vela-system}

Whatever definition renders an object, or policy places it, vela-core checks what an Application outside `vela-system` writes, at dispatch, at delete and at Helm install:

- **Nothing in `vela-system`**, unless a system definition lists the kind in its `definition.oam.dev/allowed-system-namespace-types` annotation. The shipped `crate` and `addon` types list `Application`, so crates and addons still install from any namespace.
- **Cluster-scoped objects only when allowed.** A cluster-scoped object, or one of a kind no cluster reports, is refused unless the Application's Namespace lists its kind in `app.oam.dev/allowed-cluster-scoped-types`. With `--enable-definition-cluster-scoped-types` (chart `controllerArgs.enableDefinitionClusterScopedTypes`), a ComponentDefinition or TraitDefinition in `vela-system` can also list kinds it may render for any namespace in `definition.oam.dev/allowed-cluster-scoped-types`. Such a grant covers the object only as that definition rendered it: patched by a trait, or applied by a step, it is decided by the usual rules.

```shell
kubectl annotate namespace team-a app.oam.dev/allowed-cluster-scoped-types=ClusterIssuer.v1.cert-manager.io
```

Admission runs the same checks where its render stands for the controller's. Where it cannot (a workflow step input, an override or other policy that changes components, global policies), the deploy step's message carries the refusal. Whether a kind is namespaced comes from a catalogue vela-core keeps per cluster, in the `scope-catalogue-<cluster>` ConfigMaps in `vela-system`.

A Helm release always gets this check. One that already holds such an object keeps running, and its next install or upgrade is refused. Applications in `vela-system` (addons) are not confined, and an Application written into another namespace is refused when that Namespace allows a cluster-scoped kind the writer's Namespace does not.

:::note
Platform definitions that pass objects through, `k8s-objects` and `helmchart`, can still place objects into other namespaces (never `vela-system`) while `--allow-cross-namespace-resource` is `true` and `AuthenticateApplication` is off. On a cluster shared by tenants, turn on [authentication](./advance.md) or set `--allow-cross-namespace-resource=false`.
:::

## Managed clusters {#managed-clusters}

On a managed cluster, the namespaces the Application's topology places it into there count as its own, for reads and tenant writes. Grants are read on the hub only, and everything else on that cluster is refused. `vela-system` and `kube-*` namespaces on a managed cluster count as an Application's own only for an Application in that same namespace on the hub. The `configmap-local` source takes `from: hub` (the default, the Application's namespace on the hub) or `from: placement` (the placement namespace on a managed cluster).

A `vela/kube` get or list that names a managed cluster reads that cluster through cluster-gateway, as the Application's user when authentication is on. That holds for every caller, policies and definitions in `vela-system` included. Until now the controller answered such a read from the hub.

## Other rules {#other-rules}

- [CueX Packages](../cue/external-packages.md) load only from `vela-system`, and their provider calls go through the outbound HTTP guard with verified TLS.
- Only vela-core, and the users or groups in the chart's `revisionWriters` (`--revision-writers`), may create ApplicationRevisions or change their spec, owner references or `app.oam.dev/*` labels. For a revision with a controller owner reference, of any kind, `--legacy-revision-writes` does not lift this.
- An Application pinned with `app.oam.dev/publishVersion` renders only from a revision the controller made for it; see [Version control](../../end-user/version-control.md).
- With `--ref-objects-available-scope=namespace`, [ref-objects](../../end-user/components/ref-objects.md) cannot refer to cluster-scoped kinds, and in every scope a Secret in another namespace needs its own `definition.oam.dev/readable-from`.
- For an Application outside `vela-system`, judged by the Application's own namespace and not where its components are placed, the `service-account` trait refuses the `escalate`, `bind` and `impersonate` verbs, and `*` on roles, clusterroles, users, groups, serviceaccounts, uids, userextras or every resource.
- The resource tree, status and endpoints count a Flux HelmRelease's or Kustomization's children only from what it manages.
- A source binding with `onStaleFailure: useStale` fails, rather than serving its stored value, when a read check refuses its refresh.

## Legacy flags {#legacy-flags}

Each rule has a `--legacy-*` controller flag, set from the chart's `legacy.<name>` value. Each takes:

- `off` (the default) applies the rule;
- `audit` keeps the v1.11 behaviour and reports each use: the `kubevela_legacy_behaviour_total` metric, an hourly log line naming the Application, and a Warning Event on the Application;
- `on` keeps the v1.11 behaviour without reporting it.

The flags are temporary and will be removed in a later release. `vela dry-run`, `vela live-diff` and `vela debug` take the same flags, so they render as the controller does.

| Flag | Chart value | Keeps |
| --- | --- | --- |
| `--legacy-cluster-scoped-reads` | `legacy.clusterScopedReads` | Kube get and list reaching cluster-scoped objects |
| `--legacy-cluster-scoped-writes` | `legacy.clusterScopedWrites` | Cluster-scoped writes by tenant definitions, and by Applications outside `vela-system` that their Namespace does not allow |
| `--legacy-cross-namespace-reads` | `legacy.crossNamespaceReads` | Kube get and list reaching any namespace and other clusters |
| `--legacy-cross-namespace-writes` | `legacy.crossNamespaceWrites` | Tenant definitions writing to any namespace and other clusters, and Applications outside `vela-system` writing into it |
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

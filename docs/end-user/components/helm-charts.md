---
title: Deploy Helm Charts
---

Render and deploy Helm charts directly using the Helm Go SDK, without requiring the FluxCD addon. Charts can be sourced from HTTP(S) repositories, OCI registries, or direct `.tgz` URLs, and integrate with KubeVela's standard features including multi-cluster placement, workflow steps, and Application revision tracking.

This page is the guide to the built-in `helmchart` component type. Its parameters are in the [`helmchart` reference](/docs/next/reference/definitions/component/helmchart/).

> **Note:** `pre-delete` and `post-delete` Helm hooks do not execute. KubeVela's GC deletes resources directly via the Kubernetes API and never calls `helm uninstall`, so delete-phase hooks are bypassed entirely. Install and upgrade hooks (`pre-install`, `post-install`, `pre-upgrade`, `post-upgrade`) work correctly.

## Examples

```yaml
apiVersion: core.oam.dev/v1beta1
kind: Application
metadata:
  name: sample-helmchart
spec:
  components:
    - name: my-chart
      type: helmchart
      properties:
        chart:
          source: oci://ghcr.io/org/charts/app
          version: "1.0.0"
```

After the Application is reconciled you will see a ConfigMap named `{releaseName}-helm-release` in the release namespace. KubeVela creates this as its stable primary output to track release metadata. It is managed by the controller and should not be edited or deleted manually.

Merge values from a ConfigMap and a Secret, with inline values taking precedence over both:

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: podinfo-base
  namespace: default
data:
  values.yaml: |
    replicaCount: 3
    resources:
      limits:
        cpu: 100m
        memory: 256Mi
---
apiVersion: v1
kind: Secret
metadata:
  name: podinfo-overrides
  namespace: default
stringData:
  values.yaml: |
    resources:
      limits:
        memory: 512Mi
---
apiVersion: core.oam.dev/v1beta1
kind: Application
metadata:
  name: podinfo-layered
spec:
  components:
    - name: podinfo
      type: helmchart
      properties:
        chart:
          source: podinfo
          repoURL: https://stefanprodan.github.io/podinfo
          version: "6.11.1"
        release:
          name: podinfo
          namespace: default
        values:
          # Inline values win over everything in valuesFrom.
          replicaCount: 5
        valuesFrom:
          - kind: ConfigMap
            name: podinfo-base
          - kind: Secret
            name: podinfo-overrides
            # key defaults to "values.yaml"; optional defaults to false.
        options:
          createNamespace: true
          skipTests: true
```

The rendered chart sees `replicaCount: 5` (from inline), `resources.limits.memory: 512Mi` (Secret overlay wins over the ConfigMap on the conflict), and `resources.limits.cpu: 100m` (preserved from the ConfigMap; the Secret didn't touch it).

## Authenticating with private chart registries

Add `chart.auth.secretRef` to point at a Secret in the Application's namespace. You can leave out `secretRef.namespace`. If you set it, it must be the Application's namespace. Any other namespace is refused, the release namespace included, so an Application can't read a shared Secret from `vela-system`. The refusal looks like this:

```text
auth secret reference "<ns>/<name>" rejected: namespace MUST be in the Application namespace "<app-ns>" (the release namespace "<release-ns>" is not a source)
```

Chart and `oci://` pulls go through the same outbound HTTP guard as workflow steps. A registry on a loopback or link-local address is refused. A private address is refused too when `featureGates.blockPrivateHTTPAddresses` is on. The Secret type controls how credentials are extracted:

| Secret type | Keys read | Use case |
|---|---|---|
| `kubernetes.io/basic-auth` | `username`, `password` | HTTPS Helm repo, OCI registry |
| `kubernetes.io/dockerconfigjson` | `.dockerconfigjson` | OCI registry (Docker-format config) |
| `Opaque` with `username`/`password` | `username`, `password` | HTTPS Helm repo, OCI registry |
| `Opaque` with `token` | `token` | Bearer token auth (Nexus, Artifactory) |

```yaml
apiVersion: v1
kind: Secret
metadata:
  name: registry-creds
  namespace: default
type: kubernetes.io/basic-auth
stringData:
  username: my-username
  password: my-password-or-token
---
apiVersion: core.oam.dev/v1beta1
kind: Application
metadata:
  name: private-chart
  namespace: default
spec:
  components:
    - name: my-app
      type: helmchart
      properties:
        chart:
          source: oci://ghcr.io/my-org/charts/my-app
          version: "1.0.0"
          auth:
            secretRef:
              name: registry-creds
        release:
          name: my-app
          namespace: my-app
```

The Secret is in the Application's namespace, `default`, so `secretRef.namespace` can be left out. The release goes to `my-app`, but the Secret stays with the Application. The same `auth` block works for HTTPS repos (`source` + `repoURL`) and direct `.tgz` URLs. When you rotate the Secret, the cache key updates and the next reconcile pulls a fresh copy of the chart.

## Helm registries

Instead of a `secretRef` in every Application, a platform operator can add a private registry once with [`vela helm registry add`](../../cli/vela_helm_registry_add.md). A `helmchart` component that pulls from the registry and sets no `chart.auth` uses the registry's credentials.

```shell
# An OCI registry that Applications in team-a and team-b may use
printf '%s' "$TOKEN" | vela helm registry add jfrog oci://acme.jfrog.io/helm \
  --username ci --password-stdin --namespaces team-a,team-b

# A Helm repository for every namespace, with a Secret you created in vela-system
vela helm registry add charts https://charts.example.com --secret charts-creds --all-namespaces

vela helm registry list
```

The Application needs no `auth` block:

```yaml
apiVersion: core.oam.dev/v1beta1
kind: Application
metadata:
  name: my-app
  namespace: team-a
spec:
  components:
    - name: my-app
      type: helmchart
      properties:
        chart:
          source: oci://acme.jfrog.io/helm/my-app
          version: "1.0.0"
```

- **Matching.** The chart URL is the `oci://` source, the direct `.tgz` URL, or the `repoURL` of a repository source. A registry matches when it has the same scheme and host (the default port counts as the same) and its path is a whole-segment prefix of the chart URL. `oci://acme.jfrog.io/helm` matches `oci://acme.jfrog.io/helm/my-app`, not `oci://acme.jfrog.io/helm-private/my-app`. The longest match wins. Credentials are never sent to another host or scheme.
- **Scope.** Each registry lists the Application namespaces that may use it (`--namespaces`), or all of them (`--all-namespaces`). There is no default. An Application outside the scope pulls without credentials.
- **Precedence.** `chart.auth.secretRef` on the component always wins over a registry.
- **Storage.** Registries are kept in the `vela-helm-registry` ConfigMap in `vela-system`, and their credentials in a Secret there. The Secret can be any type `chart.auth` accepts. `--username` with `--password` or `--password-stdin` creates an Opaque Secret named `helm-registry-<name>`, and `--plain-http` and `--insecure-skip-tls-verify` are written into it.
- **Rotation.** The chart cache is keyed by the credentials, so a change to the registry Secret takes effect on the next pull.
- **Changes.** vela-core watches the `vela-helm-registry` ConfigMap, so a registry you add, change or delete applies to the next pull.
- **Unreadable entries.** If an entry in the ConfigMap cannot be read, vela-core skips it, logs a warning, and still uses the other registries. `vela helm registry list` shows the other registries and names the entry. `vela helm registry add` with its name replaces it, and `delete` removes it. Until then, deleting another registry keeps that registry's Secret, in case the unreadable entry uses it.
- **Deleting.** `vela helm registry delete` removes the registry, and its Secret only when the command created it.

## Multicluster

When the Application has a [topology policy](/docs/next/reference/definitions/policy/topology/), KubeVela installs the Helm release on each selected target cluster. The hub cluster is skipped unless it is one of the targets (for example `clusters: ["local"]`). It reaches the managed cluster through cluster-gateway, as it does for the Application's other resources.

```yaml
apiVersion: core.oam.dev/v1beta1
kind: Application
metadata:
  name: podinfo-on-worker
spec:
  components:
    - name: podinfo
      type: helmchart
      properties:
        chart:
          source: podinfo
          repoURL: https://stefanprodan.github.io/podinfo
          version: "6.7.1"
        release:
          name: podinfo
          namespace: podinfo
  policies:
    - name: topology-worker
      type: topology
      properties:
        clusters: ["cluster-worker"]
```

- **Release location.** `helm list -n podinfo` on the managed cluster shows the release. The hub cluster has no release for the component.
- **Hooks.** A chart hook that sets no namespace goes to the release namespace.
- **What stays on the hub cluster.** KubeVela reads `valuesFrom` sources and chart credentials (`chart.auth.secretRef`) on the hub cluster, not on the managed cluster. Create those ConfigMaps and Secrets on the hub cluster, in the Application's namespace.
- **Permissions.** The install runs as an identity, and that identity needs RBAC for every resource in the chart. This includes creating the release namespace, unless you set `options.createNamespace` to `false`. The identity depends on the `AuthenticateApplication` feature gate:
  - **Gate off (the default).** The install uses the controller's own permissions. If the Application sets `app.oam.dev/service-account-name`, it installs as that ServiceAccount instead.
  - **Gate on** (`authentication.enabled: true` in the chart). If `authentication.withUser` is false (flag `--authentication-with-user`), the install always uses `authentication.defaultUser` (flag `--authentication-default-user`). If it is true, the install uses the Application's user, else `defaultUser`. With the gate on, the webhook refuses `app.oam.dev/service-account-name` on an Application anyone but vela-core writes, so the annotation applies only to Applications vela-core itself writes. The chart sets `withUser` to `true` by default. The bare flag defaults to `false`.

  The Application's groups (`app.oam.dev/group`) are impersonated in both cases, so you can grant RBAC to a group. Grant these rights on every cluster the topology places the component on, because the install impersonates on the managed cluster as well. See [Underlying Mechanism](../../platform-engineers/auth/advance.md) for the identity settings.

:::note
In KubeVela v1.11 and earlier, a `helmchart` component with a topology policy installed its release on the hub cluster, and only the chart's resources reached the managed cluster. On the first successful workflow run after the upgrade, KubeVela installs the release on the managed cluster and uninstalls the copy on the hub. An Application you don't edit keeps its hub copy until its next run. To move it now, run `vela workflow restart <app> -n <namespace>`. The uninstall runs as the same identity as the install (see Permissions above), so that identity needs rights to delete the chart's resources on the hub.
:::

## Customizing rendered resources (post-render)

Use `options.postRender` to change what a chart renders when the chart has no value for it. For example, add a sidecar, a toleration, a label, or pin an image digest. KubeVela runs Kustomize inside the controller, so you don't need the `kustomize` CLI. The patches are part of the Helm release, so `helm get manifest` shows them.

```yaml
apiVersion: core.oam.dev/v1beta1
kind: Application
metadata:
  name: podinfo-patched
spec:
  components:
    - name: podinfo
      type: helmchart
      properties:
        chart:
          source: podinfo
          repoURL: https://stefanprodan.github.io/podinfo
          version: "6.11.1"
        release:
          name: podinfo
          namespace: demo
        options:
          postRender:
            kustomize:
              patches:
                # JSON 6902 patch, matched by target.
                - target:
                    kind: Deployment
                    name: podinfo
                  patch: |
                    - op: add
                      path: /spec/template/spec/tolerations
                      value:
                        - key: dedicated
                          operator: Equal
                          value: infra
                          effect: NoSchedule
                # Strategic-merge patch. It names its resource, so no target.
                - patch: |
                    apiVersion: apps/v1
                    kind: Deployment
                    metadata:
                      name: podinfo
                      namespace: demo
                    spec:
                      template:
                        spec:
                          containers:
                            - name: echo-sidecar
                              image: ghcr.io/stefanprodan/podinfo:6.11.1
                              command: ["./podinfo", "--port=8080", "--port-metrics=0", "--grpc-port=0"]
              # Rewrites every container that uses this image, the sidecar included.
              images:
                - name: ghcr.io/stefanprodan/podinfo
                  newTag: "6.11.0"
              replicas:
                - name: podinfo
                  count: 2
```

You can also write the change as a CUE template with `postRender.cue`. The template is evaluated once for each rendered resource, with the resource in `context.resource`. Its `patch` field is merged into the resource with the same rules as a trait patch, so `// +patchKey=name` merges a list by key. A resource the template produces no `patch` for is left as is.

```yaml
        options:
          postRender:
            cue:
              template: |
                if context.resource.kind == "Deployment" {
                  patch: spec: template: spec: {
                    // +patchKey=name
                    containers: [{
                      name: "podinfo"
                      // +patchKey=name
                      env: [{name: "DEPLOY_ENV", value: "prod"}]
                    }]
                  }
                }
```

Besides `context.resource`, the template can read `context.appName`, `context.appNamespace`, `context.name` and `context.namespace`. You can set `kustomize` and `cue` together.

- **Order.** KubeVela sets the release namespace on resources that have none, then runs the `kustomize` patches, then the `cue` template (which sees the result of the patches), then adds its own `app.oam.dev/*` and `owner.oam.dev/*` labels. Neither can remove or change those labels.
- **Upgrades.** A change to only `postRender` upgrades the release. A short hash of it is kept in the release label `app.oam.dev/postRenderHash`. Removing `postRender` upgrades it again and reverts the patches.
- **Pinned releases.** If a release held by `app.oam.dev/publishVersion` is changed with the `helm` CLI, KubeVela puts the post-render back by upgrading it with the chart fetched again at the same version, because Helm does not keep a chart's subcharts in the release. The pin holds the version, not the content: a chart published again under the same version is deployed with what it contains now.
- **Errors.** A patch that does not apply, or a template that does not compile, is rejected when you apply the Application, with the error in the message.
- **Namespaces.** A strategic-merge patch must use the namespace the chart renders, or Kustomize reports `no matches for Id`. A `target` without `namespace` matches any namespace.
- **No file references.** Patches are inline only. An entry in `patches` or `patchesJson6902` may set only `patch`, `target` and `options`, and `patch` must not be empty. An entry with `path`, or any other field, is rejected when you apply the Application, so Kustomize never reads a file or a URL.
- **Time limit.** A `cue` template has 5 seconds to compile and 5 seconds for each resource. A template that takes longer is rejected with `the template did not finish within 5s`. At most 4 evaluations run at the same time.

More examples are in [docs/examples/helmchart-postrender](https://github.com/kubevela/kubevela/tree/master/docs/examples/helmchart-postrender), and for CUE in its [cue](https://github.com/kubevela/kubevela/tree/master/docs/examples/helmchart-postrender/cue) folder.

## Chart credentials

Leave `auth` out to use a matching [Helm registry](#helm-registries).

Supported Secret types:

| Secret type | Credentials read | Use case |
|---|---|---|
| `kubernetes.io/basic-auth` | `username` + `password` keys | HTTPS Helm repo, OCI registry username/password |
| `kubernetes.io/dockerconfigjson` | `.dockerconfigjson` key (standard Docker config) | OCI registry with Docker-format credentials |
| `kubernetes.io/tls` | `tls.crt`, `tls.key`, optional `ca.crt` | Mutual TLS client authentication |
| `Opaque` with `username`/`password` | `username` + `password` keys | HTTPS Helm repo, OCI registry |
| `Opaque` with `token` | `token` key | Bearer token auth (HTTPS Helm repos and direct `.tgz` URLs only; see note below) |

An `Opaque` Secret can also include these optional TLS fields: `caFile` (custom CA bundle), `certFile` + `keyFile` (client certificate), `insecureSkipTLS` (skip server certificate verification), and `insecurePlainHTTP` (OCI sources only; use plain HTTP instead of HTTPS).

> **Note on Bearer tokens:** Bearer tokens work on HTTPS Helm repositories and direct `.tgz` URLs only. They must not be used with OCI registries (OCI performs its own Basic-to-Bearer exchange per the Distribution Spec). They must not be combined with `insecureSkipTLS` (RFC 6750 requires TLS) and must not appear alongside `username`/`password` keys in the same Secret.

## Release ownership

A Helm release belongs to the Application that installed it. KubeVela won't take over a release that another Application owns. Two Applications with a component of the same name in one namespace will hit this, and the install fails with:

```text
helm release <ns>/<name> belongs to Application <ns>/<app> (component <c>); set release.name to give this component its own release
```

Set `release.name` on one of the components to give it a separate release. If the owning Application no longer exists, KubeVela adopts the release.

## Health checks

Each entry in the `healthStatus` array names one Kubernetes resource and the condition that must be `True` for that resource to be considered healthy. All entries must pass for the component to be marked healthy. If omitted, the component is considered healthy immediately after dispatch.

Only use resource kinds that expose `.status.conditions` (Deployment, StatefulSet, Job, Pod, Node, and most CRD-based resources). Resources that do not expose conditions such as Service or ConfigMap will always evaluate to unhealthy.

## `wait` and `atomic` with single-replica deployments

The Helm SDK's readiness probe for a Deployment checks `status.readyReplicas >= spec.replicas - maxUnavailable`. When a chart pins `strategy.rollingUpdate.maxUnavailable: 1` (common for staging/dev defaults) and `replicas: 1`, the right-hand side resolves to `0` and the probe is trivially satisfied even when the pod is broken. Consequence: `wait: true` returns immediately, and `atomic: true` never triggers a rollback on broken pods. The arithmetic only kicks in once `replicas > maxUnavailable`. For single-replica workloads where you actually want the wait/atomic safety net, either raise `replicas` to at least 2, lower `maxUnavailable` to `0`, or use a KubeVela `healthStatus` policy (see [Health checks](#health-checks)) to gate the workflow step on a specific resource condition.

## Chart cache

The chart cache is in-memory and scoped to the vela-core controller pod. It resets on controller restart. By default each Application component gets its own cache namespace; set `key` to share a cache entry across components that use the same chart.

### Cluster-wide cache

The component-level `options.cache` settings apply to one component. An operator can also set cache defaults for the whole cluster. Set them as vela-core chart values, or pass the matching flags to the controller. A value of `0` selects the built-in default.

| vela-core chart value | Controller flag | Default | Description |
|---|---|---|---|
| `helmCache.maxBytes` | `--helm-cache-max-bytes` | `268435456` (256MiB) | Maximum size of the chart cache. When the cache is full, KubeVela evicts the least recently used charts. Lower it on controllers with little memory. |
| `helmCache.sweepInterval` | `--helm-cache-sweep-interval` | `60s` | How often the cache removes expired entries. A very small interval increases lock contention. |
| `helmCache.immutableTTL` | `--helm-cache-immutable-ttl` | `24h` | Default TTL for pinned (immutable) chart versions. |
| `helmCache.mutableTTL` | `--helm-cache-mutable-ttl` | `5m` | Default TTL for floating (mutable) chart tags. |

The component's `options.cache` values override the cluster-wide TTLs. The cluster-wide `immutableTTL` and `mutableTTL` apply only to components that do not set their own.

```shell
helm upgrade kubevela kubevela/vela-core -n vela-system --reuse-values \
  --set helmCache.maxBytes=134217728 \
  --set helmCache.mutableTTL=1m
```

### Cache metrics

The controller exposes these Prometheus metrics for the chart cache:

| Metric | Type | Description |
|---|---|---|
| `kubevela_helm_chart_cache_hits_total` | Counter | Chart fetches served from the cache. |
| `kubevela_helm_chart_cache_misses_total` | Counter | Chart fetches that missed the cache. The `reason` label is `absent`, `expired`, `evicted` or `corrupt`. |
| `kubevela_helm_chart_cache_evictions_total` | Counter | Entries removed from the cache. The `reason` label is `capacity`, `ttl`, `delete`, `replace`, `purge` or `unknown`. |
| `kubevela_helm_chart_cache_bytes` | Gauge | Bytes now stored in the cache. |

A value of `kubevela_helm_chart_cache_bytes` that stays near `helmCache.maxBytes`, together with a rising count of `capacity` evictions, means the charts in use are larger than the cache. Raise `helmCache.maxBytes`.

## Known limitations

**Delete hooks do not fire**

`pre-delete` and `post-delete` Helm hooks are never executed. KubeVela's GC deletes resources individually via the Kubernetes API without calling `helm uninstall`. Charts that rely on cleanup Jobs (database migrations, deregistration webhooks) will not run them on Application deletion. As a workaround, run those Jobs manually before deleting the Application.

**CRDs from the `crds/` directory are not cleaned up on deletion**

Helm never deletes CRDs installed from a chart's `crds/` directory. This is Helm's own design to prevent data loss. When you delete a helmchart Application, any CRDs that came from the `crds/` directory are left behind and must be cleaned up manually. CRDs that a chart ships as regular template resources are tracked by KubeVela and deleted with the Application.

**Chart cache is in-memory only**

The chart cache lives in the vela-core controller pod's memory. A controller restart clears it, causing the next reconcile for each component to re-fetch its chart. This produces a short burst of chart downloads after a controller upgrade or pod eviction.

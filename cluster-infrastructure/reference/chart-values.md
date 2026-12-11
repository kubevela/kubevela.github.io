---
title: Chart Values and Flags
description: The vela-core chart values for Cluster Infrastructure, the flags of vela-cluster-core, and the Cluster Gateway flags and values that provider spokes depend on.
---

import {StatusBadge} from '@site/src/components/ClusterInfra';

<StatusBadge status="available" />

You configure Cluster Infrastructure on the hub through the vela-core chart: turn the feature on, size and place vela-cluster-core, tune how often spokes are inventoried, limit what it may read and reach, and choose the Cluster Gateway image and its provider defaults. This page lists those values, the flags they set, and the Cluster Gateway flags that provider spokes depend on. A provider has its own chart; see the [AWS provider's README](https://github.com/kubevela/aws-auth-provider) for its values. How often a spoke is probed is not a chart value: each `SpokeCluster` sets it in [`spec.probeIntervalSeconds`](./spokecluster-api.md#spec).

## vela-core chart values

### Feature gates

| Value | Default | Meaning |
| --- | --- | --- |
| `featureGates.enableClusterInfrastructure` | `false` | Deploys vela-cluster-core with the `SpokeCluster` controller and webhooks, and its RBAC. The CRD is installed either way. Requires `multicluster.enabled=true`. |
| `multicluster.clusterGateway.credentialProviders.enabled` | `false` | Starts Cluster Gateway with the `ClusterCredentialProviders` feature gate, which provider spokes need, and lets the gateway request tokens for its own ServiceAccount. Requires a gateway build that knows the gate, which the default image tag does not; see [Cluster Gateway](#cluster-gateway). |

### vela-cluster-core

| Value | Default | Meaning |
| --- | --- | --- |
| `clusterCore.replicaCount` | `2` | Replicas, with leader election. With more than one, the default affinity requires different nodes; set `1` on a single-node hub. |
| `clusterCore.affinity` | `{}` | Pod affinity. Empty falls back to the top-level `affinity`, then to hostname anti-affinity. |
| `clusterCore.topologySpreadConstraints` | unset | Unset gives the chart's default spread; `[]` turns it off. |
| `clusterCore.podDisruptionBudget.enabled` | `true` | A PodDisruptionBudget when there is more than one replica. |
| `clusterCore.podDisruptionBudget.minAvailable` | `1` | Pods kept during voluntary disruptions. |
| `clusterCore.concurrentReconciles` | `5` | `SpokeCluster` objects reconciled at once. |
| `clusterCore.credentialCacheTTLSeconds` | `900` | The longest a parsed kubeconfig credential is reused before its Secret is read again. A credential is never reused past its own expiry. `0` reads the Secret on every pass. Provider spokes are not affected. |
| `clusterCore.inventoryInterval` | `5m` | How often the inventory of a connected spoke is read. `0s` reads it on every probe. |
| `clusterCore.spokeEndpoint.denyPrivate` | `false` | Also refuse kubeconfig endpoints and `proxy-url` values in private ranges (RFC 1918 and CGNAT). When it is `true` and `multicluster.clusterGateway.credentialProviders.enabled` or `manageServingCert` is on, it also starts Cluster Gateway with `--spoke-dial-policy=private`, unless `multicluster.clusterGateway.spokeDialPolicy` is set. With the default `false`, the chart passes no dial policy. |
| `clusterCore.kubeconfigSecretNamespaces` | `[]` | Namespaces where vela-cluster-core may read the Secrets a `SpokeCluster` refers to. Empty grants Secret reads in every namespace; a list grants them only there (the release namespace is always readable). |
| `clusterCore.webhook.enabled` | `true` | Serve the `SpokeCluster` admission webhooks. |
| `clusterCore.webhook.port` | `9445` | Webhook port. |
| `clusterCore.healthCheck.port` | `9441` | Health probe port. |
| `clusterCore.metricsPort` | `8080` | Metrics port. |
| `clusterCore.networkPolicy.enabled` | `false` | A NetworkPolicy for vela-cluster-core ingress and egress. See [Security](../operate/security.md#network-policy). |
| `clusterCore.networkPolicy.extraIngress`, `.extraEgress` | `[]` | Rules appended to that policy. |
| `clusterCore.resources` | requests `50m`, `64Mi`; limits `500m`, `512Mi` | Container resources. |

vela-cluster-core uses the chart's `image` value, the same image as vela-core.

### Cluster Gateway

| Value | Default | Meaning |
| --- | --- | --- |
| `multicluster.clusterGateway.image.repository`, `.tag` | `oamdev/cluster-gateway`, the released tag pinned by digest | The gateway image. The default tag works for the default install and for kubeconfig spokes. Provider spokes need a gateway build with the `Provider` credential type: set `.tag` to such a build before you turn on `credentialProviders.enabled`. |
| `multicluster.clusterGateway.manageServingCert` | `false` | Off: vela-core creates the gateway's serving certificate and sets the APIService CA bundle, as in earlier releases. On: Cluster Gateway creates and renews its own certificate and sets the CA bundle. Applies only with `secureTLS.enabled` on and `secureTLS.certManager.enabled` off, and needs a gateway build that has the serving-certificate flags, which the default tag does not. |
| `multicluster.clusterGateway.spokeDialPolicy` | `""` | `--spoke-dial-policy` of the gateway: `none`, `metadata` or `private`. The gateway checks the IP address it connects to and refuses a connection to loopback, link-local and cloud metadata addresses (`metadata`), and also to the private ranges (`private`), with `403` and the cause `DialDenied`. `none` refuses nothing for kubeconfig spokes; provider spokes always keep the `metadata` checks, whatever the policy. See [Endpoint checks](../operate/security.md#endpoint-checks). Empty renders no flag, except as described for `clusterCore.spokeEndpoint.denyPrivate`. Any value needs a gateway build that has the flag, which the default tag does not. Another value fails the install. |
| `multicluster.clusterGateway.credentialProviders.tokenRefreshInterval` | `""` | Hub default for `--token-refresh-interval`, as a Go duration of at least `1m`. Empty keeps the gateway default, 80% of the credential's life; a longer value is capped there. |
| `multicluster.clusterGateway.credentialProviders.describeInterval` | `""` | Hub default for `--describe-interval`, as a Go duration of at least `1m`. Empty keeps the gateway default, `5m`. |
| `multicluster.clusterGateway.credentialProviders.caRetention` | `""` | Hub default for `--ca-retention`, as a Go duration. `0` drops a CA at once. Empty keeps the gateway default, `168h`. |

The three interval values are rendered only when `credentialProviders.enabled` is true, and each only when it is not empty. The per-spoke annotations override them.

### Values that apply as for vela-core

* `admissionWebhooks.patch.enabled` and `admissionWebhooks.certManager.enabled` decide where the webhook's serving certificate comes from. By default vela-cluster-core makes it itself, in the Secret `<fullname>-cluster-core-admission`, sets the webhook configurations' CA bundle, and raises their failure policy from `Ignore` to `admissionWebhooks.failurePolicy` once its webhook serves.

## vela-cluster-core flags

The chart sets these from the values above. They are listed here to help with reading logs, or with running the controller outside the chart.

| Flag | Default | Meaning |
| --- | --- | --- |
| `--feature-gates` | | `EnableClusterInfrastructure=true` turns the controller on. Without it the process starts and reconciles nothing. |
| `--use-webhook` | `false` | Serve the admission webhooks. |
| `--webhook-port` | `9445` | Webhook port. |
| `--webhook-cert-dir` | `/k8s-webhook-server/serving-certs` | Directory of the webhook's certificate and key. |
| `--webhook-tls-secret` | | `<namespace>/<name>` of a Secret where the controller creates and renews its own serving certificate. |
| `--webhook-configuration` | | The webhook configurations whose CA bundle the controller sets. |
| `--webhook-failure-policy` | | The failure policy set once the webhook serves. |
| `--cluster-gateway-secret-namespace` | `vela-system` | Where gateway Secrets and provider registrations live. The chart sets the release namespace. |
| `--concurrent-reconciles` | `5` | Parallel reconciles. |
| `--credential-cache-ttl` | `15m` | The longest a kubeconfig credential is reused. `0` turns the cache off. |
| `--inventory-interval` | `5m` | Inventory read interval. `0` reads on every probe. |
| `--spoke-endpoint-deny-private` | `false` | Refuse private-range kubeconfig endpoints and `proxy-url` values. |
| `--enable-leader-election` | `false` | The chart turns it on. |
| `--leader-election-namespace`, `--leader-election-lease-duration`, `--leader-election-renew-deadline`, `--leader-election-retry-period` | pod namespace, `30s`, `20s`, `5s` | Leader election tuning. |
| `--metrics-bind-address` | `:8080` | Metrics endpoint. |
| `--health-probe-bind-address` | `:9440` | Health endpoint. The chart sets `:9441`. |

## Cluster Gateway flags for provider spokes

These set the gateway's defaults for every provider spoke, and the per-spoke annotations override them. The vela-core chart sets the last three from the `multicluster.clusterGateway.credentialProviders` values above; when a value is empty, the flag is left out and the built-in default applies.

| Flag | Default | Meaning |
| --- | --- | --- |
| `--feature-gates=ClusterCredentialProviders=true` | off | Serve gateway Secrets of type `Provider`. |
| `--token-refresh-interval` | `0` | How often a provider spoke's credential is renewed. `0` renews at 80% of its life. A longer value is capped at 80%. A nonzero value under 1 minute is refused at startup. |
| `--describe-interval` | `5m` | How often the provider is asked for the endpoint, CA and cloud status. A value under 1 minute is refused at startup. |
| `--ca-retention` | `168h` | How long a CA the provider stopped returning is still trusted. `0` drops it at once. |

The gateway refuses `--token-refresh-interval` and `--describe-interval` under 1 minute at startup (`0` for the token refresh interval keeps its meaning, 80% of the life), the same minimum the `SpokeCluster` webhook enforces for those annotations. A shorter one of these two annotations in a gateway Secret edited by hand is raised to 1 minute. `--ca-retention` and its annotation take any duration that is not negative, and `0` drops a CA at once.

## Example values

A typical production setup for `acme-hub`, with provider spokes on a gateway build that supports them, the network policy on, and Secret reads narrowed to the namespaces that hold kubeconfig Secrets:

```yaml
featureGates:
  enableClusterInfrastructure: true
multicluster:
  enabled: true
  clusterGateway:
    image:
      tag: <a cluster-gateway build with the Provider credential type>
    credentialProviders:
      enabled: true
      describeInterval: 10m
clusterCore:
  replicaCount: 2
  inventoryInterval: 5m
  kubeconfigSecretNamespaces:
    - vela-system
    - team-payments
  networkPolicy:
    enabled: true
```

## Current limits

* A token refresh interval longer than 80% of the credential's life has no effect. The gateway renews at 80% at the latest, so on EKS anything over about 11 minutes behaves like 11 minutes.

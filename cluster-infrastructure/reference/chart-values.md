---
title: Chart Values and Flags
description: The vela-core chart values for Cluster Infrastructure, the flags of vela-cluster-core, and the Cluster Gateway flags and values that provider spokes depend on.
---

import {StatusBadge} from '@site/src/components/ClusterInfra';

<StatusBadge status="available" />

You configure Cluster Infrastructure on the hub through the vela-core chart: turn the feature on, size and place vela-cluster-core, tune how often spokes are probed and inventoried, and limit what it may read and reach. This page lists those values, the flags they set, and the Cluster Gateway flags that provider spokes depend on. A provider has its own chart; see the [AWS provider's README](https://github.com/kubevela/aws-auth-provider) for its values.

## vela-core chart values

### Feature gates

| Value | Default | Meaning |
| --- | --- | --- |
| `featureGates.enableClusterInfrastructure` | `false` | Deploys vela-cluster-core with the `SpokeCluster` controller and webhooks, and its RBAC. The CRD is installed either way. Requires `multicluster.enabled=true`. |
| `multicluster.clusterGateway.credentialProviders.enabled` | `false` | Starts Cluster Gateway with the `ClusterCredentialProviders` feature gate, which provider spokes need, and lets the gateway request tokens for its own ServiceAccount. Requires a gateway image that knows the gate. |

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
| `clusterCore.spokeEndpoint.denyPrivate` | `false` | Also refuse kubeconfig endpoints in private ranges (RFC 1918 and CGNAT). |
| `clusterCore.kubeconfigSecretNamespaces` | `[]` | Namespaces where vela-cluster-core may read the Secrets a `SpokeCluster` refers to. Empty grants Secret reads in every namespace; a list grants them only there (the release namespace is always readable). |
| `clusterCore.webhook.enabled` | `true` | Serve the `SpokeCluster` admission webhooks. |
| `clusterCore.webhook.port` | `9445` | Webhook port. |
| `clusterCore.healthCheck.port` | `9441` | Health probe port. |
| `clusterCore.metricsPort` | `8080` | Metrics port. |
| `clusterCore.networkPolicy.enabled` | `false` | A NetworkPolicy for vela-cluster-core ingress and egress. See [Security](../operate/security.md#network-policy). |
| `clusterCore.networkPolicy.extraIngress`, `.extraEgress` | `[]` | Rules appended to that policy. |
| `clusterCore.resources` | requests `50m`, `64Mi`; limits `500m`, `512Mi` | Container resources. |

vela-cluster-core uses the chart's `image` value, the same image as vela-core.

### Values that apply as for vela-core

* `admissionWebhooks.patch.enabled` and `admissionWebhooks.certManager.enabled` decide where the webhook's serving certificate comes from. By default vela-cluster-core makes it itself, in the Secret `<fullname>-cluster-core-admission`, sets the webhook configurations' CA bundle, and raises their failure policy from `Ignore` to `admissionWebhooks.failurePolicy` once its webhook serves.
* `multicluster.clusterGateway.image.repository` and `.tag` choose the gateway image. It must know the flags the chart passes, including the `ClusterCredentialProviders` gate when provider spokes are on.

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
| `--spoke-endpoint-deny-private` | `false` | Refuse private-range kubeconfig endpoints. |
| `--enable-leader-election` | `false` | The chart turns it on. |
| `--leader-election-namespace`, `--leader-election-lease-duration`, `--leader-election-renew-deadline`, `--leader-election-retry-period` | pod namespace, `30s`, `20s`, `5s` | Leader election tuning. |
| `--metrics-bind-address` | `:8080` | Metrics endpoint. |
| `--health-probe-bind-address` | `:9440` | Health endpoint. The chart sets `:9441`. |

## Cluster Gateway flags for provider spokes

These set the gateway's defaults for every provider spoke, and the per-spoke annotations override them. The vela-core chart does not set them, so the built-in defaults apply unless you edit the gateway Deployment's arguments yourself.

| Flag | Default | Meaning |
| --- | --- | --- |
| `--feature-gates=ClusterCredentialProviders=true` | off | Serve gateway Secrets of type `Provider`. |
| `--token-refresh-interval` | `0` | How often a provider spoke's credential is renewed. `0` renews at 80% of its life. A longer value is capped at 80%, a value under 5 seconds is raised to 5 seconds. |
| `--describe-interval` | `5m` | How often the provider is asked for the endpoint, CA and cloud status. At least 30 seconds. |
| `--ca-retention` | `168h` | How long a CA the provider stopped returning is still trusted. `0` drops it at once. |

The gateway's own minimums (5 seconds and 30 seconds) are lower than what the `SpokeCluster` webhook accepts for the annotations (1 minute each).

## Example values

A typical production setup for `acme-hub`, with provider spokes, the network policy on, and Secret reads narrowed to the namespaces that hold kubeconfig Secrets:

```yaml
featureGates:
  enableClusterInfrastructure: true
multicluster:
  enabled: true
  clusterGateway:
    credentialProviders:
      enabled: true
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

* The hub-wide gateway defaults are not chart values. `--token-refresh-interval`, `--describe-interval` and `--ca-retention` can only be changed in the gateway Deployment's arguments. Use the per-spoke annotations instead.
* A token refresh interval longer than 80% of the credential's life has no effect. The gateway renews at 80% at the latest, so on EKS anything over about 11 minutes behaves like 11 minutes.

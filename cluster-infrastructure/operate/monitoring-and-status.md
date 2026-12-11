---
title: Monitoring and Status
description: Every SpokeCluster condition and reason with its meaning and fix, the inventory in status.clusterInfo, the cloud status, the printer columns, and the events, metrics and labels the controller emits.
---

import {StatusBadge} from '@site/src/components/ClusterInfra';

<StatusBadge status="available" />

Every connected cluster reports how it is doing in its `SpokeCluster` status on the hub. This page shows how to read that status: the four conditions that name a failing step, the inventory, the cloud status, and the events and Prometheus metrics you can alert on.

vela-cluster-core is the only thing that writes the status. The hub pulls state from the spoke; the spoke pushes nothing. When Acme Retail's platform team wants to know how `prod-us-east-1` is doing, it asks the hub:

```shell
kubectl describe spokecluster prod-us-east-1 -n vela-system
vela cluster spokes show prod-us-east-1
```

## Conditions and reasons

The controller runs its steps in a fixed order and stops at the first failure. Read the conditions from the top, and the first one that is not `True` names the problem.

```mermaid
flowchart TD
    a["Check the spec and the credential<br>CredentialValid: SpecInvalid, MaterializeFailed,<br>ConfigRefNotFound"] -- ok --> b["Write the gateway Secret<br>Registered: SecretMaterialized or RegisterFailed"]
    b -- ok --> c["Probe the spoke through the gateway<br>Connected: ProbeSucceeded, ProbeFailed, CAMismatch<br>CredentialValid: provider reasons"]
    c -- ok --> d["Read the inventory when due<br>InfoSynced: DiscoveryOK or a failure reason"]
    a -- fails --> stop["The pass stops.<br>Later steps are not run, and their<br>conditions keep their value or turn Unknown"]
    b -- fails --> stop
    c -- fails --> stop
```

When the spec or the credential fails its checks, the pass writes no gateway Secret and sends no probe. When the probe fails, no inventory is read, so `InfoSynced` keeps its last value.

### Registered

| Status | Reason | Meaning | Fix |
| --- | --- | --- | --- |
| `True` | `SecretMaterialized` | The gateway Secret is up to date. For a provider spoke whose `configFrom` cannot be read, the message says that the Secret keeps the last config that could be built. | |
| `False` | `RegisterFailed` | The gateway Secret could not be written. Most often a Secret with that name already exists that this `SpokeCluster` did not write: a cluster joined with `vela cluster join`, another `SpokeCluster`, or a provider registration. | Pick another name, or remove the other registration. The message names the owner. |
| `False` | `MaterializeFailed` | A kubeconfig credential failed its checks, so the controller revoked the gateway Secret. | See `CredentialValid`. |
| `False` | `ConfigRefNotFound` | A `configFrom` reference cannot be read, and there is no provider gateway Secret to keep. This happens for a new spoke, for a spoke that switches from a kubeconfig credential (its old Secret is revoked), and when the Secret with that name belongs to someone else. An existing provider spoke stays `True` with `SecretMaterialized`, as above. | Create the ConfigMap or Secret, or fix the reference. |

### CredentialValid

| Status | Reason | Meaning | Fix |
| --- | --- | --- | --- |
| `True` | `Materialized` | The kubeconfig credential passed its checks. | |
| `True` | `ProviderResolved` | The provider gave a credential that the spoke accepted. | |
| `Unknown` | `ProviderPending` | No probe has an answer yet, or the last probe failed for a reason that says nothing about the credential (see `Connected`). | Wait one probe interval, then read `Connected`. |
| `False` | `SpecInvalid` | The stored spec breaks a rule that admission enforces, for example because it was written while the webhook was off. | Fix the spec. The message lists every broken rule. |
| `False` | `MaterializeFailed` | The kubeconfig could not be used: Secret or key missing, an exec block, an EKS token, no embedded credential, no inline CA, `insecure-skip-tls-verify`, or a refused endpoint. | See [What is refused](../connect/kubeconfig.md#what-is-refused-and-why). |
| `False` | `NoProvider` | No credential handler exists for the credential type. | Use `kubeconfig` or `credentialProvider`. |
| `False` | `ConfigRefNotFound` | A `configFrom` object or key does not exist. | Create it, or fix the reference. |
| `False` | `FeatureDisabled` | Cluster Gateway's `ClusterCredentialProviders` feature gate is off. | Set `multicluster.clusterGateway.credentialProviders.enabled=true`. |
| `False` | `ProviderNotRegistered` | The gateway finds no registration Secret for the provider name, or more than one, or one it cannot use. | Install the provider in the gateway's namespace, or remove the duplicate. |
| `False` | `ProviderIncompatible` | The provider and the gateway share no protocol version, or the provider returned a malformed credential. | Use matching versions of the gateway and the provider. |
| `False` | `ProviderUnavailable` | The gateway could not reach the provider's leader, or the provider had a temporary failure. The gateway answers `503` with `Retry-After`. | Check the provider's pods, its Lease and its log. |
| `False` | `AccessDenied` | The provider or the cloud refused: a role not on `allowedRoles`, a wrong external ID, a session tag the trust policy does not allow, or a hub identity that may not assume the role. The gateway answers `403`. | Read the message: it quotes the cloud's error. |
| `False` | `ConfigInvalid` | The merged config does not match the provider's schema, or asks for an identity the provider pod does not have. | Fix the config. The webhook gives the same error at apply time. |

### Connected

| Status | Reason | Meaning | Fix |
| --- | --- | --- | --- |
| `True` | `ProbeSucceeded` | The last authenticated request to the spoke through the gateway succeeded. | |
| `False` | `ProbeFailed` | The probe failed. The message names the spoke, the endpoint and the cause: a timeout, `401` (credential rejected), `403` (RBAC refused), no route in the gateway, a gateway `5xx` (spoke gone or unreachable), connection refused, a name that does not resolve, or a TLS failure. For a provider spoke that got no credential, it says so and `CredentialValid` has the cause. | See [Troubleshooting](./troubleshooting.md). |
| `False` | `CAMismatch` | The spoke's serving certificate does not verify against the CA the provider returned. | Check that the config names the right cluster and region. |
| `False` | `ClusterIDChanged` | The spoke answered with a different `kube-system` UID: the endpoint now reaches another cluster. The previous inventory is kept. | If the new cluster is the one you want, change the spec, for example the `secretRef` or `probeIntervalSeconds`. |
| `Unknown` | the earlier failure's reason | The spoke was not probed in this pass, because an earlier step failed. | Fix the earlier condition. |

### InfoSynced

| Status | Reason | Meaning | Fix |
| --- | --- | --- | --- |
| `True` | `DiscoveryOK` | The last inventory read succeeded. | |
| `False` | `MetricsUnavailable` | The `metrics.k8s.io` node list failed: metrics-server is missing on the spoke, or the hub's identity may not list it. Nodes and capacity are still reported, usage is not. | Install metrics-server on the spoke, and grant `list` on `nodes.metrics.k8s.io`. |
| `False` | `InventoryForbidden` | The spoke refused `/version`, the `kube-system` namespace, the node list or the pod list. The spoke stays `Connected`. | Bind the [least-privilege role](./security.md#least-privilege-on-the-spoke). |
| `False` | `InventoryTooLarge` | The spoke has more than 100,000 nodes or running pods, past which the inventory does not count. | Nothing to fix; it is retried once per inventory interval. |
| `False` | `DiscoveryFailed` | Any other inventory read failure. | Read the message. |
| `False` | `ClusterIDChanged` | As on `Connected`. | As on `Connected`. |

`InfoSynced` does not change while a spoke is disconnected, because no inventory read is made, so it can stay `True` over old data. To judge how old the inventory is, read `status.clusterInfo.lastSyncedTime`, which moves only on a successful read.

## The inventory: status.clusterInfo

After a successful probe, at most once per inventory interval (`clusterCore.inventoryInterval`, 5 minutes by default), the controller reads the spoke's inventory through the gateway. No cloud API is involved.

| Field | Source |
| --- | --- |
| `clusterID` | The UID of the spoke's `kube-system` namespace |
| `kubernetesVersion` | `/version` |
| `platform` | Inferred from node labels: `eks`, `gke`, `aks`, `kind` or `k3s` |
| `region` | The nodes' region label, or `N/A` when the nodes carry none |
| `nodes` | `total`, `ready`, and counts `byZone`, `byOSArch`, `kubeletVersions`, `containerRuntimes` |
| `cpu`, `memory` | `capacity` and `allocatable` summed over the nodes; `usage` and `usagePercent` from `metrics.k8s.io` |
| `pods` | `running` (pods in phase Running) and `allocatable` (pod slots) |
| `apiServerEndpoint` | The endpoint from the kubeconfig, or for a provider spoke the one the gateway holds |
| `latencyMillis` | The round trip of the last successful probe |
| `lastSyncedTime` | When the inventory was last read successfully |

To keep status writes down, `status.lastProbeTime` is written on every failed probe but at most every 5 minutes on success.

Every list is paged (500 items a page), each request has the probe timeout as its deadline, and a whole read is bounded to one minute. Pods are listed as metadata only.

## The cloud status: status.cloud

Only provider spokes have `status.cloud`. Cluster Gateway asks the provider to describe the cluster once per describe interval and shows the answer on its `ClusterGateway` object, and the controller copies it here at each inventory pass.

| Field | Meaning |
| --- | --- |
| `phase` | `Ready`, `Updating`, `Degraded`, `Unavailable` (being created or deleted) or `Unknown` |
| `version` | The control plane version, as the cloud reports it |
| `issues` | Up to 20 issues the cloud reports, each with `code`, `message` and `severity` |
| `observedAt` | When the cloud observed this status |

## Printer columns

`kubectl get spokeclusters` shows:

The columns come in four groups, then `AGE`. Columns marked wide appear only with `-o wide`.

| Group | Column | Field | Shown |
| --- | --- | --- | --- |
| Health | `STATUS` | `status.connection` | always |
| | `CLOUD` | `status.cloud.phase` | wide |
| | `LATENCY` | `status.clusterInfo.latencyMillis` | wide |
| | `LAST PROBE` | `status.lastProbeTime` | wide |
| What it is | `VERSION` | `status.clusterInfo.kubernetesVersion` | always |
| | `PLATFORM` | `status.clusterInfo.platform` | always |
| | `REGION` | `status.clusterInfo.region` | wide |
| Size and load | `READY`, `NODES` | `status.clusterInfo.nodes.ready`, `.total` | always |
| | `CPU%` | `status.clusterInfo.cpu.usagePercent` | always |
| | `CPU` | `status.clusterInfo.cpu.allocatable` | wide |
| | `MEM%` | `status.clusterInfo.memory.usagePercent` | always |
| | `MEMORY` | `status.clusterInfo.memory.allocatable` | wide |
| | `SYNCED` | `status.clusterInfo.lastSyncedTime` | wide |
| How the hub reaches it | `MODE` | `spec.mode` | always |
| | `AUTH` | `spec.credential.type` | wide |
| | `ENDPOINT` | `status.clusterInfo.apiServerEndpoint` | wide |
| Then | `AGE` | `metadata.creationTimestamp` | always |

The CPU and memory in use are not columns. They stay in `status.clusterInfo.cpu.usage` and `.memory.usage`, and `vela cluster spokes show` prints used, total and percent.

`vela cluster spokes list` shows the same data with a `NAMESPACE` column, and its `AUTH` column says `provider:<name>` for a provider spoke instead of the credential type. See [CLI reference](../reference/cli.md).

## Events

The controller records events on the `SpokeCluster` only when something changes, so a healthy spoke stays quiet.

| Type | Reason | When |
| --- | --- | --- |
| Normal | `GatewaySecretCreated` | The gateway Secret was created. |
| Normal | `GatewaySecretUpdated` | The gateway Secret was rewritten with new content. |
| Normal | `ProbeSucceeded` | `status.connection` became `Connected`. |
| Warning | the `Connected` reason (`ProbeFailed`, `CAMismatch`, `ClusterIDChanged`) | `status.connection` became `Disconnected`. |
| Warning | the condition's reason | `CredentialValid`, `Registered` or `InfoSynced` became `False`. |
| Normal | `Detached` | The registration was removed on delete. |

## Metrics

vela-cluster-core serves Prometheus metrics on port `8080` (`clusterCore.metricsPort`), path `/metrics`. Every series has the labels `namespace` and `name` of its `SpokeCluster`, and a spoke's series are dropped when it is deleted.

| Metric | Type | Extra labels | Meaning |
| --- | --- | --- | --- |
| `vela_cluster_connected` | gauge | | `1` when the last probe reached the spoke, `0` otherwise |
| `vela_cluster_connection_transitions_total` | counter | `to` | Changes of `status.connection` |
| `vela_cluster_condition_failures_total` | counter | `condition`, `reason` | Conditions that became `False` |
| `vela_cluster_probe_latency_seconds` | histogram | | Round trip of successful probes |
| `vela_cluster_node_count` | gauge | | Nodes at the last successful inventory |
| `vela_cluster_credential_refresh_total` | counter | `type`, `result` | Kubeconfig credentials read and checked, not counting cache hits |
| `vela_cluster_detach_total` | counter | `result` | Detach outcomes on delete |

Nothing appears on `/metrics` until the first `SpokeCluster` is reconciled.

## Ownership labels on gateway Secrets

Every gateway Secret that vela-cluster-core writes, for both arms, carries:

| Label | Value |
| --- | --- |
| `app.kubernetes.io/managed-by` | `vela-cluster-core` |
| `spokecluster.core.oam.dev/name` | The `SpokeCluster`'s name. Left off when the name is longer than 63 characters, the limit for a label value. |
| `spokecluster.core.oam.dev/namespace` | The `SpokeCluster`'s namespace |

and the annotations `spokecluster.core.oam.dev/owner: <namespace>/<name>` and `spokecluster.core.oam.dev/deletion-policy`. Labels and annotations that others set on the Secret are left in place. To list the gateway Secrets of all `SpokeCluster` objects:

```shell
kubectl get secrets -n vela-system -l app.kubernetes.io/managed-by=vela-cluster-core --show-labels
```

The labels exist on the Secrets only; Cluster Gateway does not copy them to its `ClusterGateway` objects. The owner annotation, not the labels, is what `vela cluster join` and `vela cluster rename` check before they refuse to overwrite a Secret.

## Current limits

* `InfoSynced` can stay `True` with old data while a spoke is disconnected. No inventory read is made while the probe fails, so the condition keeps its last value. `status.clusterInfo.lastSyncedTime` says how old the data is.
* The cloud status is only as fresh as the describe interval. `status.cloud` is copied at each inventory pass from what the gateway last heard.
* The `ClusterGateway` healthy status stays `false` for provider spokes. It belongs to a separate Cluster Gateway health check feature. The `SpokeCluster` conditions are the status to read.

---
title: SpokeCluster API Reference
sidebar_label: SpokeCluster API
description: Every field of the SpokeCluster spec and status, its annotations, the defaults, and the validation rules of the CRD and the admission webhook with their messages.
---

import {StatusBadge} from '@site/src/components/ClusterInfra';

<StatusBadge status="available" />

This page lists every field of the `SpokeCluster` resource, its defaults, and the messages its validation rules return, so you know before you apply a manifest what the hub will accept. It covers the CRD as it ships today. Fields that exist only in the planned full model, such as `patches`, `maintenance` and `managementScope`, are not in the CRD yet; see [In the full model](../concepts/spokecluster.md#in-the-full-model). For what a `SpokeCluster` is and how it fits the model, see [SpokeCluster](../concepts/spokecluster.md).

`SpokeCluster` is in the API group `core.oam.dev`, version `v1beta1`. It is namespaced, its short name is `spc`, and it is in the category `oam`.

## spec

| Field | Type | Default | Rules |
| --- | --- | --- | --- |
| `mode` | string | `connect` | One of `connect`, `provision`, `adopt`. The CRD accepts only `connect`; see [Modes](../concepts/modes.md). |
| `credential` | object | | Required. See [credential](#speccredential). |
| `probeIntervalSeconds` | integer | `30` | 10 to 600. How often the hub probes the spoke. |
| `probeTimeoutSeconds` | integer | `10` | 1 to 120. The timeout of each probe, and of each request of an inventory read. |
| `deletionPolicy` | string | `detach` | `detach` removes the registration on delete; `orphan` keeps it. |
| `infraProvisioning` | object | | Reserved for provision mode. Refused in connect mode. It has one field, `blueprintRef`. |
| `blueprintRef` | object | | Reserved for [blueprints](../concepts/blueprints.md). Accepted; connect mode does not act on it. `name` (required) and `revision`. |
| `rolloutStrategyRef` | object | | Reserved for [rollouts](../concepts/rollouts.md). Accepted; connect mode does not act on it. `name` (required) and `revision`. |

### spec.credential

| Field | Type | Rules |
| --- | --- | --- |
| `type` | string | Required. `kubeconfig` or `credentialProvider`. |
| `kubeconfig` | object | Required when `type` is `kubeconfig`, forbidden otherwise. |
| `kubeconfig.secretRef.name` | string | Required. The Secret holding the kubeconfig. |
| `kubeconfig.secretRef.namespace` | string | Optional. Defaults to the `SpokeCluster`'s namespace, and must equal it if set. |
| `kubeconfig.secretRef.key` | string | The data key. Defaulted to `kubeconfig` by the mutating webhook. |
| `credentialProvider` | object | Required when `type` is `credentialProvider`, forbidden otherwise. |
| `credentialProvider.name` | string | Required. A DNS label: 1 to 63 lower-case letters, digits and `-`, starting and ending with a letter or digit. Not `kubeconfig`. |
| `credentialProvider.config` | object | Optional. The provider's own config. Fields not in the CRD are kept. Merged over `configFrom`. |
| `credentialProvider.configFrom` | list | Optional, at most 16 items. Merged in list order, under `config`. |
| `credentialProvider.configFrom[].configMapRef` | object | One of `configMapRef` and `secretRef`, exactly. |
| `credentialProvider.configFrom[].secretRef` | object | As above. |
| `...Ref.name` | string | Required, 1 to 253 characters. An object in the `SpokeCluster`'s namespace. |
| `...Ref.key` | string | Default `config`, at most 253 characters. Its value is a JSON or YAML object. |

## Annotations

These apply to provider spokes. Each takes a Go duration, overrides Cluster Gateway's default for this spoke, and is copied to the gateway Secret. Changing one makes no new generation.

| Annotation | Rules | Gateway default |
| --- | --- | --- |
| `cluster.core.oam.dev/token-refresh-interval` | At least `1m` | 80% of the credential's life, which is also the longest interval that has effect |
| `cluster.core.oam.dev/describe-interval` | At least `1m` | `5m` |
| `cluster.core.oam.dev/ca-retention` | `0` or more | `168h` |

## status

| Field | Type | Meaning |
| --- | --- | --- |
| `observedGeneration` | integer | The generation the controller last acted on. |
| `connection` | string | `Connected`, `Disconnected` or `Unknown`. |
| `conditions` | list | `Registered`, `CredentialValid`, `Connected`, `InfoSynced`. See [Monitoring and status](../operate/monitoring-and-status.md#conditions-and-reasons). |
| `lastProbeTime` | time | When a probe result was last written: on every failure, and at most every 5 minutes while healthy. |
| `clusterInfo` | object | The inventory read from the spoke, below. |
| `cloud` | object | The control plane as the cloud reports it. Provider spokes only. |
| `dispatchedRevision` | string | Reserved for blueprint dispatch. Empty in connect mode. |
| `health` | object | Reserved for [plane health](../concepts/health-and-drift.md). Empty in connect mode. Fields `status`, `planesHealthy`, `planesTotal`, `lastPulledAt`. |

### status.clusterInfo

| Field | Type | Meaning |
| --- | --- | --- |
| `clusterID` | string | UID of the spoke's `kube-system` namespace |
| `kubernetesVersion` | string | Spoke API server version |
| `platform` | string | `eks`, `gke`, `aks`, `kind` or `k3s` |
| `region` | string | Cloud region from the node labels, or `N/A` |
| `nodes.total`, `nodes.ready` | integer | Node count, and nodes whose `Ready` condition is `True` |
| `nodes.byZone`, `nodes.byOSArch`, `nodes.kubeletVersions`, `nodes.containerRuntimes` | map of string to integer | Node counts per zone, `os/arch`, kubelet version and container runtime |
| `cpu`, `memory` | object | `capacity`, `allocatable` (summed over nodes), `usage` (from `metrics.k8s.io`, empty without it), `usagePercent` (usage over allocatable, rounded down). `kubectl get` shows `usagePercent` as `CPU%` and `MEM%`; `usage` is not a column, and `vela cluster spokes show` prints it |
| `pods.running`, `pods.allocatable` | integer | Pods in phase Running, and the nodes' pod slots |
| `apiServerEndpoint` | string | The spoke API server endpoint |
| `latencyMillis` | integer | Round trip of the last successful probe |
| `lastSyncedTime` | time | Last successful inventory read. Use it to judge staleness. |

### status.cloud

| Field | Type | Meaning |
| --- | --- | --- |
| `phase` | string | `Ready`, `Updating`, `Degraded`, `Unavailable` or `Unknown` |
| `version` | string | Control plane version |
| `issues` | list, at most 20 | Each with `code`, `message` and `severity` (`Error` or `Warning`) |
| `observedAt` | time | When the cloud observed this status |

## Validation

### CRD rules

The CRD carries these rules, so they hold even when the admission webhook is off. The messages are shown exactly as the API server returns them:

| Rule | Message |
| --- | --- |
| The name is not `local` | `name must not be the reserved local cluster name` |
| The name does not start with `cluster-credential-provider-` | `name must not start with cluster-credential-provider-, which is reserved for credential provider registrations` |
| `mode` is `connect` | `mode must be 'connect' in Phase 1 (provision and adopt are not supported yet)` |
| No `infraProvisioning` in connect mode | `infraProvisioning is not supported in connect mode (Phase 2)` |
| `type: kubeconfig` has the `kubeconfig` arm only | `when type is 'kubeconfig', the kubeconfig arm is required and credentialProvider must not be set` |
| `type: credentialProvider` has the `credentialProvider` arm only | `when type is 'credentialProvider', the credentialProvider arm is required and kubeconfig must not be set` |
| The provider name is not `kubeconfig` | `kubeconfig is reserved and cannot be a credential provider name; use type kubeconfig instead` |
| A `configFrom` item has one reference | `exactly one of configMapRef and secretRef must be set` |

### Admission webhook rules

The webhook repeats the rules above and adds the ones that need to read other objects:

| Rule | Message |
| --- | --- |
| The name is not used in another namespace | `SpokeCluster name "<name>" is already used by <namespace>/<name>; names must be unique cluster-wide because the gateway Secret is keyed by name alone` |
| `secretRef.namespace` is empty or the `SpokeCluster`'s namespace | `cross-namespace secretRef is not permitted (SpokeCluster is in "<ns>", secretRef.namespace is "<ns>"); omit namespace to use the SpokeCluster's namespace` |
| The kubeconfig has no exec block, no EKS token, and an embedded credential | For example `kubeconfig user "<user>" has no embedded token or client cert/key; exec and file-path credentials are not supported for connect` |
| The merged provider config matches the provider's schema | `spec.credential.credentialProvider.config: does not match the schema of provider "<name>": <errors>` |
| Setting annotations are durations | `annotation <key> must be a Go duration such as 10m or 1h30m` |
| Token refresh and describe intervals are long enough | `annotation <key> must be at least 1m0s` |
| The CA retention is not negative | `annotation cluster.core.oam.dev/ca-retention must be 0 or more` |

The webhook admits with a warning, instead of refusing, when the kubeconfig Secret or key does not exist yet, when a `configFrom` reference cannot be read yet, when the provider is not registered or has more than one registration, when its schema cannot be used, and when `identity` names an identity the registration does not list.

An update that changes neither the spec nor the setting annotations is always admitted, so the controller can release its finalizer from an object that no longer validates. An update that changes only the setting annotations is checked for those alone.

The endpoint checks (https, refused addresses, CA, `tls-server-name`) need DNS, so the controller runs them instead of the webhook. A failure shows as `CredentialValid=False` with `MaterializeFailed`.

## Example

```yaml
apiVersion: core.oam.dev/v1beta1
kind: SpokeCluster
metadata:
  name: prod-eu-west-1
  namespace: vela-system
  annotations:
    cluster.core.oam.dev/describe-interval: 10m
spec:
  mode: connect
  probeIntervalSeconds: 30
  probeTimeoutSeconds: 10
  deletionPolicy: detach
  credential:
    type: credentialProvider
    credentialProvider:
      name: aws
      configFrom:
        - configMapRef:
            name: aws-account-444455556666
      config:
        clusterName: prod-eu-west-1
        region: eu-west-1
        roleArn: arn:aws:iam::444455556666:role/acme-vela-spoke-prod-eu-west-1
        identity: irsa
```

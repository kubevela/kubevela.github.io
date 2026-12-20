---
title: SpokeCluster
sidebar_label: SpokeCluster
description: The SpokeCluster is the hub's handle for one cluster in the fleet. How it names a cluster, how the hub reaches it, what happens when it is created and deleted, what its status reports, and what it carries in the full model.
---

import {StatusBadge, FleetPicture} from '@site/src/components/ClusterInfra';

<StatusBadge status="available" />

A `SpokeCluster` is the hub's handle for one cluster. It is the object you list to see your fleet, the place where you say how the hub reaches the cluster, and, in the full model, the place where you set which blueprint revision the cluster should run. One `SpokeCluster` per cluster, all on the hub.

<FleetPicture />

`SpokeCluster` is in the API group `core.oam.dev/v1beta1`. It is namespaced, and its short name is `spc`, so `kubectl get spc -A` lists the whole fleet and `kubectl get spc -n vela-system` lists one namespace.

## Two ways to reach a cluster

`spec.credential` says how the hub authenticates to the spoke. `type` picks one of two arms, and exactly that arm is set.

### A kubeconfig

Acme Retail's partner runs `partner-apac` and hands the platform team a kubeconfig with an embedded token. The platform team stores it in a Secret next to the `SpokeCluster`:

```yaml
apiVersion: core.oam.dev/v1beta1
kind: SpokeCluster
metadata:
  name: partner-apac
  namespace: vela-system
spec:
  mode: connect
  credential:
    type: kubeconfig
    kubeconfig:
      secretRef:
        name: partner-apac-kubeconfig
```

The kubeconfig must carry its credential inline, as a token or a client certificate. Exec plugins and file paths are refused, because the hub has to keep the connection working without running anything. See [Connect with a kubeconfig](../connect/kubeconfig.md).

### A credential provider

For its EKS clusters, Acme stores no credential on the hub at all. A credential provider on the hub gets a short-lived token from AWS each time Cluster Gateway needs one:

```yaml
apiVersion: core.oam.dev/v1beta1
kind: SpokeCluster
metadata:
  name: prod-us-east-1
  namespace: vela-system
  labels:
    environment: production
    region: us-east-1
spec:
  mode: connect
  credential:
    type: credentialProvider
    credentialProvider:
      name: aws
      config:
        clusterName: prod-us-east-1
        region: us-east-1
        roleArn: arn:aws:iam::444455556666:role/acme-vela-spoke-prod-us-east-1
        externalId: us-east-1/111122223333/acme-hub/vela-system/credential-provider-aws
        identity: podIdentity
```

The hub keeps only the provider name and this config. See [Credential providers](../connect/credential-providers.md) and [Amazon EKS](../connect/aws-eks.md).

## Names

The name of a `SpokeCluster` is the cluster's name everywhere in KubeVela: in `topology` policies, in `vela cluster list`, and in the Cluster Gateway proxy path. That is why these rules apply:

- **Names are unique across all namespaces.** A second `SpokeCluster` with a name already used elsewhere is refused.
- **`local` is reserved** for the hub itself.
- **Names starting with `cluster-credential-provider-` are reserved** for credential provider registrations.
- **A name already taken by a joined cluster is not taken over.** If `vela cluster join` registered a cluster under the same name, the `SpokeCluster` reports `RegisterFailed` instead of overwriting it.
- **A kubeconfig Secret stays in the `SpokeCluster`'s namespace.** A `secretRef` that points to another namespace is refused.

## Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Validated: kubectl apply
    Validated --> Registered: gateway Secret written
    Registered --> Connected: probe succeeds
    Connected --> Disconnected: probe fails
    Disconnected --> Connected: probe succeeds
    Connected --> Detached: delete, policy detach
    Disconnected --> Detached: delete, policy detach
    Connected --> Orphaned: delete, policy orphan
    Detached --> [*]
    Orphaned --> [*]
```

**Create.** Admission checks the object and the credential it names. A Secret or provider that does not exist yet gives a warning instead of a refusal, so you can apply objects in any order. The hub then writes the cluster Secret that Cluster Gateway reads and probes the spoke in the same pass, so a reachable spoke shows `Connected` within seconds.

**Run.** The hub probes each spoke every `probeIntervalSeconds` (30 by default) and reads its inventory every few minutes: Kubernetes version, nodes, CPU, memory and pods. If the endpoint suddenly reaches a different cluster, the hub reports `ClusterIDChanged` and keeps the previous inventory until you confirm the change by editing the `SpokeCluster`.

**Delete.** `spec.deletionPolicy` decides what happens to the registration:

| Policy | On delete |
| --- | --- |
| `detach` (default) | The cluster stops being a KubeVela cluster. Its registration is removed. Workloads already deployed on it keep running. |
| `orphan` | The `SpokeCluster` goes away and the registration stays, so the cluster remains usable through Cluster Gateway. |

The hub never deletes your kubeconfig Secret.

## Status

`status.connection` gives the one-word answer: `Connected`, `Disconnected` or `Unknown`. Four conditions explain it, in the order the hub checks them:

| Condition | `True` means |
| --- | --- |
| `CredentialValid` | The credential passed its checks. For a provider spoke, it also means the spoke accepted the credential the provider gave. Whether the spoke accepts a kubeconfig credential shows in `Connected`. |
| `Registered` | The cluster Secret for Cluster Gateway exists and is current. |
| `Connected` | The last probe through Cluster Gateway succeeded. |
| `InfoSynced` | The last inventory read succeeded. |

`status.clusterInfo` holds the inventory, and `status.cloud` holds the control plane status reported by the cloud for provider spokes. [Monitoring and status](../operate/monitoring-and-status.md) lists every reason with its meaning and fix.

## In the full model

<StatusBadge status="planned" />

In the full model, the `SpokeCluster` is also where the desired state of the cluster's infrastructure lives. It names the blueprint revision the hub dispatches to the spoke, any per-cluster patches on top of it, the rollout strategy that decides when a new revision may be dispatched, and the maintenance windows that bound when it may happen.

:::info Design preview
This manifest shows the planned API. Field names may change before release.
:::

```yaml
apiVersion: core.oam.dev/v1beta1
kind: SpokeCluster
metadata:
  name: prod-us-east-1
  namespace: vela-system
  labels:
    environment: production
    tier: production
spec:
  mode: connect
  credential:
    type: credentialProvider
    credentialProvider:
      name: aws
      config:
        clusterName: prod-us-east-1
        region: us-east-1
        roleArn: arn:aws:iam::444455556666:role/acme-vela-spoke-prod-us-east-1
  blueprintRef:
    name: production-standard
    revision: production-standard-v2.3.0
  patches:
    - plane: networking
      component: ingress-nginx
      properties:
        values:
          controller:
            replicaCount: 5
  rolloutStrategyRef:
    name: production-rollout
  maintenance:
    windows:
      - name: weekend
        start: "02:00"
        end: "06:00"
        timezone: America/New_York
        days: [Sat, Sun]
    enforceWindow: true
    allowEmergencyUpdates: true
```

`blueprintRef` belongs to you or your GitOps tool; no controller ever edits it. The hub records the revision it last sent in `status.dispatchedRevision`, and a health summary it pulls from the spoke in `status.health`.

Every field, its default and its validation rule are in the [SpokeCluster API reference](../reference/spokecluster-api.md).

## Next

- [Modes](./modes.md): connect, adopt and provision.
- [Connect quick start](../connect/quick-start.md): create a first `SpokeCluster`.
- [Blueprints](./blueprints.md): what `blueprintRef` points to.
- [SpokeCluster API reference](../reference/spokecluster-api.md): every field.

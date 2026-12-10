---
title: Cluster
sidebar_label: Cluster
description: The Cluster is the spoke's own, self-reconciling record of what it runs. It is built from the blueprint the hub dispatched, kept converged on the spoke with or without the hub, and read by the hub on demand.
---

import {StatusBadge, LayerStack} from '@site/src/components/ClusterInfra';

<StatusBadge status="planned" />

A `Cluster` is the spoke's own record of itself. It lives on the spoke, not on the hub. `vela-cluster-core` on the spoke builds it from the blueprint the hub dispatched, keeps it converged, and writes into its status what the cluster runs: every plane and every component, with its version and its health.

If the `SpokeCluster` on the hub is the intent ("this cluster should run `production-standard-v2.3.0`"), the `Cluster` on the spoke is the truth ("this cluster runs it, and here is every piece").

<LayerStack />

## Why the spoke owns reconciliation

The hub could apply every resource to every spoke itself. Cluster Infrastructure does not, for three reasons:

- **A spoke keeps working when the hub does not.** Reconciliation runs entirely on the spoke and never calls back to the hub. If `acme-hub` is down for maintenance, `prod-eu-west-1` keeps its ingress controller, its policies and its monitoring converged, and repairs them if they drift.
- **The hub stays small as the fleet grows.** The hub dispatches one blueprint revision per cluster and reads status when it needs it. The work of applying hundreds of resources happens on each spoke, in parallel.
- **There is no feedback loop.** The spoke never writes hub objects, so no controller on one side can fight a controller on the other.

```mermaid
sequenceDiagram
    participant hub as acme-hub
    participant gw as Cluster Gateway<br/>(acme-hub)
    participant core as vela-cluster-core<br/>(prod-eu-west-1)
    participant cl as Cluster<br/>(prod-eu-west-1)
    hub->>gw: dispatch production-standard-v2.3.0
    gw->>core: forward with the spoke credential
    core->>cl: resolve planes, apply in order
    loop every resync, hub or no hub
        core->>cl: keep converged, update status
    end
    hub->>gw: read health on demand
    gw->>cl: forward the read
    cl-->>hub: Healthy, 4 of 4 planes
```

## What a Cluster holds

A `Cluster` has a small `spec`. It carries only the phases the spoke reconciles, each driven by a blueprint:

- **`clusterInit`**: the foundation the planes depend on, such as the CNI, base operators and CRDs.
- **`planeProvisioning`**: the blueprint revision whose planes run on this cluster.
- **`healthValidation`**: acceptance and smoke checks that decide whether the cluster is ready.

Everything about reaching, scheduling or creating the cluster, such as the credential, patches, rollout strategy and maintenance windows, lives on the hub's `SpokeCluster` instead.

Most of what a `Cluster` tells you is in its status:

- **Cluster information**, discovered automatically: Kubernetes version, platform, region, nodes, CPU, memory and pods.
- **The applied blueprint**: its name, revision, when it was applied, and whether it is `Synced`, `OutOfSync`, `Updating` or `Failed`.
- **Every plane**: its revision and status, and inside it every component with its type, version, health and the resources it created.
- **Aggregated health**: how many planes and components are healthy.
- **Drift**: whether anything differs from the blueprint, and what.
- **Conditions** such as `BlueprintApplied`, `Healthy` and `DriftFree`.
- **History**: which revisions were applied, when, and by which rollout.

:::info Design preview
This manifest shows the planned API. Field names may change before release.
:::

```yaml
apiVersion: core.oam.dev/v1beta1
kind: Cluster
metadata:
  name: prod-eu-west-1
  namespace: vela-system
spec:
  clusterInit:
    blueprintRef:
      name: cluster-foundation
  planeProvisioning:
    blueprintRef:
      name: production-standard
      revision: production-standard-v2.3.0
  healthValidation:
    blueprintRef:
      name: cluster-validation
status:
  blueprint:
    name: production-standard
    revision: production-standard-v2.3.0
    status: Synced
  planes:
    - name: networking
      revision: networking-v2.3.1
      status: Running
      components:
        - name: ingress-nginx
          type: helm-release
          version: "4.8.3"
          healthy: true
  health:
    status: Healthy
    planesHealthy: 4
    planesTotal: 4
  drift:
    detected: false
  conditions:
    - type: BlueprintApplied
      status: "True"
```

## How the hub sees it

The hub reads a `Cluster` through the same Cluster Gateway connection that connect mode maintains today. It copies a summary onto the `SpokeCluster`: the connection state, the inventory, and a health roll-up with the number of healthy planes and when it was last pulled. Rollout strategies use that summary to decide whether a wave may continue.

Today, with connect mode, the hub already reads a spoke's inventory (version, nodes, CPU, memory, pods) and writes it to `SpokeCluster.status.clusterInfo`. The `Cluster` extends that with everything the blueprint put on the cluster.

## The same engine on hub and spoke

`vela-cluster-core` is one engine with two roles, chosen by what a cluster holds. A cluster with `SpokeCluster` objects is a hub for those clusters. A cluster with its own `Cluster` is a spoke. A cluster in the middle of a larger tree can be both, a spoke to its parent and a hub to its children.

## Next

- [SpokeCluster](./spokecluster.md): the hub-side intent.
- [Blueprints](./blueprints.md): what the spoke reconciles.
- [Health and drift](./health-and-drift.md): how health rolls up and drift is caught.

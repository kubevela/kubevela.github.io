---
title: Roadmap
sidebar_label: Roadmap
description: Every part of Cluster Infrastructure with its status, the stages the model grows through from connect to provision, and the current limits of connect mode.
---

import {StatusBadge, RoadmapView} from '@site/src/components/ClusterInfra';

<StatusBadge status="available" />

Cluster Infrastructure grows in stages. Each stage is useful on its own, and each one builds on the last without changing how earlier clusters work.

<RoadmapView />

## Stages

| Stage | On the hub | On the spoke | What you get |
| --- | --- | --- | --- |
| **Today, without Cluster Infrastructure** | Nothing | A kubeconfig joined by hand | Clusters joined with `vela cluster join` |
| **Connect** | `SpokeCluster` with `mode: connect` | A credential for the hub and a read-only role; no KubeVela component | The hub registers and probes every spoke; fleet listing and inventory work |
| **Dispatch** | `SpokeCluster` with a `blueprintRef` | `vela-cluster-core` installed | The hub dispatches a blueprint revision; the spoke reconciles its own `Cluster` |
| **Provision** | `SpokeCluster` with `mode: provision` | `vela-cluster-core` installed at bootstrap | The hub creates the cluster, then dispatches the blueprint to it |

Connect is available today. Dispatch and Provision are planned.

```mermaid
flowchart LR
    s0[Joined by hand] --> s1[Connect]
    s1 --> s2[Dispatch]
    s2 --> s3[Provision]
    style s1 fill:#d1fae5,stroke:#059669
```

## Every part

| Part | What it does | Status | Read more |
| --- | --- | --- | --- |
| SpokeCluster, connect mode | Registers an existing cluster on the hub and keeps checking it | <StatusBadge status="available" /> | [SpokeCluster](../concepts/spokecluster.md) |
| Fleet listing and inventory | Lists every spoke with version, nodes, CPU, memory, pods and connection | <StatusBadge status="available" /> | [Monitoring and status](../operate/monitoring-and-status.md) |
| Credential providers | Short-lived cloud credentials per spoke, none stored on the hub; an AWS provider for Amazon EKS | <StatusBadge status="available" /> | [Credential providers](../connect/credential-providers.md) |
| CLI for spokes | `vela cluster spokes` to create, list, show and detach spokes | <StatusBadge status="available" /> | [CLI](../reference/cli.md) |
| Adopt mode | Brings a cluster built elsewhere under blueprint management, gradually | <StatusBadge status="planned" /> | [Modes](../concepts/modes.md) |
| Provision mode | Creates a new cluster from a blueprint through a provider definition | <StatusBadge status="planned" /> | [Modes](../concepts/modes.md) |
| Cluster on the spoke | The spoke's self-reconciling record of what it runs | <StatusBadge status="planned" /> | [Cluster](../concepts/cluster.md) |
| Planes | Team-owned, versioned infrastructure layers | <StatusBadge status="planned" /> | [Planes](../concepts/planes.md) |
| Blueprints | Immutable compositions of plane revisions | <StatusBadge status="planned" /> | [Blueprints](../concepts/blueprints.md) |
| Rollout strategy | Waves, batching, maintenance windows, approvals and rollback | <StatusBadge status="planned" /> | [Rollouts](../concepts/rollouts.md) |
| Health | Health rolled up from resources to component, plane and cluster | <StatusBadge status="planned" /> | [Health and drift](../concepts/health-and-drift.md) |
| Drift | Detects and explains differences from the blueprint, with exceptions | <StatusBadge status="planned" /> | [Health and drift](../concepts/health-and-drift.md) |
| Infrastructure definitions | Component, trait, policy and workflow step types scoped to clusters | <StatusBadge status="planned" /> | [Definitions](../concepts/definitions.md) |
| Fleet CLI | `vela plane`, `vela blueprint` and drift commands | <StatusBadge status="planned" /> | [CLI](../reference/cli.md) |

The `SpokeCluster` API already carries fields for the planned parts, such as `blueprintRef` and `rolloutStrategyRef`, so manifests can be written ahead of time. The [SpokeCluster API reference](../reference/spokecluster-api.md) says how each one is treated today.

## Current limits of connect mode

- **Connect is the only mode.** `provision` and `adopt` are refused, and `infraProvisioning` is refused in connect mode.
- **One credential provider so far.** The provider model is generic, and the AWS provider for Amazon EKS is the first one. Clusters on other clouds connect with a kubeconfig.
- **`vela cluster list` shows `Const` as the endpoint of a provider spoke.** Use `vela cluster spokes list -o wide` or `status.clusterInfo.apiServerEndpoint` instead.
- **The `ClusterGateway` healthy flag stays `false` for provider spokes.** It belongs to a separate Cluster Gateway feature. Read the `SpokeCluster` conditions instead.
- **Inventory can be older than the connection state.** No inventory is read while a spoke is unreachable, so `InfoSynced` keeps its last value. `status.clusterInfo.lastSyncedTime` says how old the data is.
- **Cloud status follows the describe interval.** A short control plane update that starts and ends between two describes may not show as `Updating`.
- **Per-spoke intervals apply to provider spokes only.** Kubeconfig spokes ignore the token refresh, describe interval and CA retention annotations. The webhook refuses interval values under `1m`. A token refresh interval longer than 80% of the credential's life has no effect.
- **The hub-wide gateway defaults are chart values.** Set them under `multicluster.clusterGateway.credentialProviders` (`tokenRefreshInterval`, `describeInterval`, `caRetention`); the per-spoke annotations override them.
- **A spoke with no cached credential waits for the provider leader.** During a leader change, connected spokes keep working from the gateway's cache.
- **The provider allowlist is read at start-up.** Change `allowedRoles` with a `helm upgrade`.
- **Nothing renews a kubeconfig credential.** The hub reads the Secret again before the token or certificate expires; putting a new credential in it is up to you.
- **Joined clusters are not adopted in place.** To move a cluster joined with `vela cluster join` to a `SpokeCluster`, detach it first, then create the `SpokeCluster`.

## Next

- [Quick start](../connect/quick-start.md): connect a first cluster.
- [How it works](./how-it-works.md): how the stages fit together.
- [Modes](../concepts/modes.md): connect, adopt and provision.

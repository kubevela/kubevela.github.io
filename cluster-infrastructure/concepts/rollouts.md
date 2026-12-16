---
title: Rollouts
sidebar_label: Rollouts
description: How a new blueprint revision moves across the fleet. ClusterRolloutStrategy groups clusters into waves with batching, pauses and approvals, respects each cluster's maintenance window, gates on health and rolls back on SLO breach. ClusterRollout handles emergencies.
---

import {StatusBadge, RolloutWaves} from '@site/src/components/ClusterInfra';

<StatusBadge status="planned" />

A new blueprint revision should never reach every cluster at once. A `ClusterRolloutStrategy` moves it through the fleet in waves, a canary first, then staging, then production. It pauses where you want to watch, waits for approvals where people must decide, and rolls back on its own when the numbers go wrong.

<RolloutWaves />

## What, when and how

A rollout separates three decisions, and gives each one an owner:

| Decision | Who makes it | Where it lives |
| --- | --- | --- |
| **What** to run | You or your GitOps tool | `SpokeCluster.spec.blueprintRef` |
| **When** each cluster gets it | The rollout controller | Gates the hub's dispatch to each spoke |
| **How** the fleet progresses | The platform team | `ClusterRolloutStrategy.spec` |

The rollout controller never edits a `SpokeCluster` or a blueprint. It only decides when the hub may dispatch the revision a cluster already asks for. Clusters opt in with `spec.rolloutStrategyRef`, so one strategy coordinates many clusters and rollout behavior is defined in one place.

## Waves

Acme Retail's `production-rollout` has three waves, selected by label:

:::info Design preview
This manifest shows the planned API. Field names may change before release.
:::

```yaml
apiVersion: core.oam.dev/v1beta1
kind: ClusterRolloutStrategy
metadata:
  name: production-rollout
  namespace: vela-system
spec:
  waves:
    - name: canary
      order: 1
      clusterSelector:
        matchLabels: {tier: canary}
      pause: {duration: 4h}
    - name: staging
      order: 2
      clusterSelector:
        matchLabels: {tier: staging}
      waitFor:
        wave: canary
        healthyDuration: 4h
        healthChecks:
          - type: allClustersHealthy
    - name: production
      order: 3
      clusterSelector:
        matchLabels: {tier: production}
      waitFor: {wave: staging, healthyDuration: 12h}
      batching: {size: 1, interval: 2h}
      approval:
        required: true
        approvers:
          - group: platform-leads
        timeout: 48h
  maintenanceWindows:
    respectClusterWindows: true
    skipIfOutsideWindow: true
    inProgressUpdateStrategy: graceful
  rollback:
    automatic: true
    scope: wave
```

- **`canary-us-west-2`** gets the revision first, then the rollout pauses for four hours.
- **`staging-us-east-1`** goes next, once the canary has stayed healthy for four hours.
- **`prod-us-east-1` and `prod-eu-west-1`** wait for twelve healthy hours in staging and an approval from `platform-leads`, then go one at a time, two hours apart.

`partner-apac` does not follow `production-standard`, so it carries no `tier` label the strategy selects, and the rollout never touches it.

## Maintenance windows across time zones

Each `SpokeCluster` declares its own windows in its own time zone. `prod-us-east-1` opens Saturday and Sunday from 02:00 to 06:00 `America/New_York`; `prod-eu-west-1` opens the same hours in `Europe/Dublin`. The hub works out whether each cluster is in its window right now, and the rollout respects it.

The strategy decides what to do at the edges:

- **Outside the window**, `skipIfOutsideWindow: true` moves on with the clusters that are in their window instead of holding the whole wave. `maxWaitTime` caps how long a cluster may wait.
- **When a window ends mid-update**, `inProgressUpdateStrategy` picks `continue` (finish the update), `graceful` (finish the current step, then pause) or `checkpoint` (pause now and resume in the next window).
- **For emergencies**, a cluster with `allowEmergencyUpdates: true` can take an emergency rollout outside its window.

Daylight saving changes are handled per window with a `dstPolicy` of `extend`, `shrink` or `skip`.

## Health gates and automatic rollback

Between waves, the rollout reads the health the hub pulled from each spoke, and can run analysis against an observability provider: error rate, p99 latency, pod restarts, each with a threshold and a number of failures it tolerates. A wave only completes when its clusters stay healthy for `healthyDuration`.

When a threshold is breached, `rollback.automatic: true` returns the affected wave, cluster or the whole fleet (`scope`) to the previous revision and notifies the team. Because blueprint revisions are immutable, the previous revision is exactly what ran before. See [Health and drift](./health-and-drift.md).

## The rollout state machine

```mermaid
stateDiagram-v2
    [*] --> Pending
    Pending --> Initializing: start
    Initializing --> Updating: select first batch
    Updating --> Analyzing
    Analyzing --> Paused: pause configured
    Paused --> NextBatch: resume or approval
    Analyzing --> NextBatch: SLO pass
    Analyzing --> RollingBack: SLO fail
    NextBatch --> Updating: more batches
    NextBatch --> Succeeded: all batches done
    RollingBack --> RolledBack
    Succeeded --> [*]
    RolledBack --> [*]
```

At any point an operator can pause, resume, abort (stop and stay where the fleet is), roll back by hand, or promote (skip the remaining batches and apply to all).

## ClusterRollout for emergencies

Normal changes need no rollout object at all: you set the new revision, and the strategy takes it from there. For the exceptions, such as an urgent security patch, a manual override for a few clusters or a one-time operation, a `ClusterRollout` drives a specific revision across a specific set of clusters with its own steps, bypassing the normal wave progression. See [Emergency rollback](../use-cases/emergency-rollback.md).

## Fleet scale

The same model holds from a handful of clusters to hundreds. As the fleet grows, a few controls keep the load on the hub and the provisioning tools in check:

| Fleet size | What helps |
| --- | --- |
| Fewer than 50 clusters | A single controller is enough |
| 50 to 200 | Rate limiting on dispatch |
| 200 to 500 | Shard controllers by label, two to five replicas |
| 500 and more | Sharding plus status aggregation; consider several hubs |

A strategy can also cap `maxConcurrentUpdates` across all waves, limit `maxUpdatesPerMinute`, and add jitter so a fleet-wide rollout never arrives as a thundering herd.

## Next

- [Blueprints](./blueprints.md): the revisions a rollout moves.
- [Health and drift](./health-and-drift.md): the signals that gate each wave.
- [Platform upgrade](../use-cases/platform-upgrade.md) and [Emergency rollback](../use-cases/emergency-rollback.md): two rollouts at Acme Retail.

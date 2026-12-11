---
title: Emergency Rollback
sidebar_label: Emergency rollback
description: A bad ingress controller version reaches production at Acme Retail. Roll the affected clusters back to the last good blueprint revision in minutes, outside the maintenance window, then roll forward with a fix. Why rollback works per blueprint, not per plane.
---

import {StatusBadge} from '@site/src/components/ClusterInfra';

<StatusBadge status="planned" />

When a change goes wrong in production, going back should take one decision. Without blueprints it takes an afternoon of reverting Helm releases cluster by cluster. Every blueprint revision is immutable, so going back always lands on a known state: the plane versions that ran before.

## The situation

Acme Retail is halfway through the [platform upgrade](./platform-upgrade.md) to `production-standard` 2.4.0. Canary and staging went through cleanly, the production wave was approved, and `prod-us-east-1` took the new revision in its Saturday window. On Monday morning, under real checkout traffic, the on-call engineer sees long-lived connections dropping: a bug in ingress-nginx 4.9.0 that only shows with websocket clients. The error-rate check stays under its threshold, so no automatic rollback fired. `prod-eu-west-1` is due to get 2.4.0 next weekend.

## What the team does

```mermaid
flowchart TD
    bug[Bug found in production] --> stop[Roll back the affected clusters<br/>to production-standard-v2.3.0]
    stop --> where{Which plane is at fault?}
    where -->|only networking| fwd[Roll forward: publish 2.4.1<br/>with networking pinned back]
    where -->|unclear or several| stay[Stay on 2.3.0<br/>until the cause is known]
    fwd --> fix[Networking team publishes a fixed plane]
    fix --> next[Next blueprint revision<br/>through the normal waves]
    stay --> next
```

### 1. Roll back now

The platform team rolls back the production clusters without waiting for a maintenance window. A `ClusterRollout` drives one revision across a chosen set of clusters and bypasses the normal wave progression:

:::info Design preview
This manifest shows the planned API. Field names may change before release.
:::

```yaml
apiVersion: core.oam.dev/v1beta1
kind: ClusterRollout
metadata:
  name: rollback-ingress-4-9-0
  namespace: vela-system
spec:
  targetBlueprint:
    name: production-standard
    revision: production-standard-v2.3.0
  sourceBlueprint:
    name: production-standard
    revision: production-standard-v2.4.0
  overrideStrategy: true
  strategy:
    type: canary
    canary:
      steps:
        - weight: 100
          clusterSelector:
            matchLabels:
              tier: production
```

`overrideStrategy: true` sets aside the clusters' `production-rollout` strategy for this one change. The on-call engineer applies the object and follows it from the CLI:

```shell
kubectl apply -f rollback-ingress-4-9-0.yaml
vela rollout status rollback-ingress-4-9-0
```

Every production `SpokeCluster` sets `maintenance.allowEmergencyUpdates: true`, so `prod-us-east-1` goes back right away. `vela-cluster-core` on the spoke reconciles `networking-v2.3.1` again and ingress-nginx returns to 4.8.3. `prod-eu-west-1` never ran 2.4.0, so nothing changes there. Its `SpokeCluster` still asks for 2.4.0, though, and the next step fixes that.

### 2. Make Git match

The `ClusterRollout` records the rollback, but the desired state in Git still says 2.4.0. The platform team opens a pull request that sets `blueprintRef.revision` back to `production-standard-v2.3.0` on the production `SpokeCluster` objects, so a later sync does not try the bad revision again.

### 3. Roll forward

The fleet is now split: canary and staging still run 2.4.0, and production runs 2.3.0. The fault is in one plane, so the team leaves the other planes alone and publishes a new revision that pins only `networking` back:

:::info Design preview
This manifest shows the planned API. Field names may change before release.
:::

```yaml
apiVersion: core.oam.dev/v1beta1
kind: ClusterBlueprint
metadata:
  name: production-standard
  namespace: vela-system
  annotations:
    blueprint.oam.dev/publishVersion: "2.4.1"
spec:
  description: Standard Acme production cluster
  planes:
    - name: aws-foundation
      ref: {name: aws-foundation, revision: aws-foundation-v1.2.0}
    - name: networking
      ref: {name: networking, revision: networking-v2.3.1}
      dependsOn: [aws-foundation]
    - name: security
      ref: {name: security, revision: security-v1.8.0}
      dependsOn: [aws-foundation]
    - name: observability
      ref: {name: observability, revision: observability-v3.1.0}
      dependsOn: [networking, security]
```

The team sets 2.4.1 on canary and staging through Git. Once it is healthy there, the team sets 2.4.1 on the production `SpokeCluster` objects too, and the production wave takes them off 2.3.0. Then the whole fleet runs one current revision again. Meanwhile, the networking team reproduces the bug, ships ingress-nginx 4.9.1 in `networking-v2.4.1`, and the next blueprint revision carries it through canary, staging and production in the usual waves.

## Rollback granularity: blueprint, not plane

Rollout and rollback work on blueprint revisions, never on single planes. A `ClusterBlueprintRevision` is the exact combination of plane revisions that canary and staging tested together. Rolling back one plane inside a running blueprint would make a combination that no cluster ever ran.

That leaves two ways back:

| Approach | What it does | Use it when |
| --- | --- | --- |
| **Roll back the blueprint** | Returns clusters to a previous revision, every plane included | You need a known-good state now, or the cause is unclear |
| **Roll forward** | Publishes a new revision that pins only the faulty plane to its older revision | One plane is at fault and the others carry changes you want to keep |

Here 2.4.0 changed only `networking`, so both give the same result. If 2.4.0 had also carried a security policy update, rolling back the blueprint would have undone that too. Rolling forward is the recommended default:

- **Auditable.** Every change is a new revision; history only grows.
- **Owned.** Each team answers for its own plane and publishes its fix on its own schedule.
- **No side effects.** Good changes from other teams stay in place.

## Why it is safe

- **The target is exact.** `production-standard-v2.3.0` is immutable, so the clusters return to precisely what they ran on Friday.
- **Emergencies are explicit.** Only clusters that allow emergency updates change outside their window, and the `ClusterRollout` object is a record of the rollback.
- **The spoke does the work.** Each spoke reconciles the old revision itself, so a slow or unreachable cluster does not hold up the others.

## Next

- [Rollouts](../concepts/rollouts.md): automatic rollback, scopes and `ClusterRollout`.
- [Blueprints](../concepts/blueprints.md): why a revision is the unit of rollback.
- [Health and drift](../concepts/health-and-drift.md): checks that catch a problem before people do.

---
title: Platform Upgrade
sidebar_label: Platform upgrade
description: Acme Retail's networking team ships a new ingress controller version to every production cluster. A new plane revision, a new blueprint revision, and a rollout that moves it from canary to production in waves, gated on health.
---

import {StatusBadge, RolloutWaves} from '@site/src/components/ClusterInfra';

<StatusBadge status="planned" />

A team that owns one layer of infrastructure can ship a change to the whole fleet without logging in to any cluster, and the clusters do not all change at once. The change goes in as a new plane revision, travels inside a blueprint revision, and reaches clusters one wave at a time.

<RolloutWaves />

## The situation

Acme Retail's networking team needs ingress-nginx 4.9.0 on every production cluster, because it fixes a header handling bug that the checkout service runs into. Today the fleet runs `production-standard` 2.3.0, which pins `networking-v2.3.1` with ingress-nginx 4.8.3. The networking team owns the `networking` plane. The platform team owns the blueprint and the `production-rollout` strategy.

## What the teams do

### 1. The networking team publishes a plane version

They raise the chart version in their plane and bump `publishVersion`:

:::info Design preview
This manifest shows the planned API. Field names may change before release.
:::

```yaml
apiVersion: core.oam.dev/v1beta1
kind: ClusterPlane
metadata:
  name: networking
  namespace: vela-system
  labels:
    plane.oam.dev/owner: networking-team
  annotations:
    plane.oam.dev/publishVersion: "2.4.0"
spec:
  description: CNI, ingress and DNS for every Acme cluster
  components:
    - name: cilium
      type: helm-release
      properties: {chart: cilium, version: "1.14.4", namespace: kube-system}
    - name: ingress-nginx
      type: helm-release
      dependsOn: [cilium]
      properties: {chart: ingress-nginx, version: "4.9.0", namespace: ingress-nginx}
    - name: external-dns
      type: helm-release
      dependsOn: [cilium]
      properties: {chart: external-dns, version: "1.14.3", namespace: external-dns}
  inputs:
    - {name: vpcId, fromPlane: aws-foundation, output: vpcId, required: true}
  outputs:
    - name: ingressClass
      valueFrom: {component: ingress-nginx, fieldPath: status.ingressClassName}
```

Applying it records the immutable revision `networking-v2.4.0`. No cluster changes yet, because a plane is a template and no blueprint uses this revision.

### 2. The platform team publishes a blueprint revision

The platform team moves the `networking` entry to the new revision and publishes `production-standard` 2.4.0. Every other plane stays where it was:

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
    blueprint.oam.dev/publishVersion: "2.4.0"
spec:
  description: Standard Acme production cluster
  planes:
    - name: aws-foundation
      ref: {name: aws-foundation, revision: aws-foundation-v1.2.0}
      patches:
        - component: node-pool-workload
          properties:
            values: {min_size: 5, max_size: 50}
    - name: networking
      ref: {name: networking, revision: networking-v2.4.0}
      dependsOn: [aws-foundation]
      patches:
        - component: ingress-nginx
          properties:
            values: {controller: {replicaCount: 3}}
    - name: security
      ref: {name: security, revision: security-v1.8.0}
      dependsOn: [aws-foundation]
    - name: observability
      ref: {name: observability, revision: observability-v3.1.0}
      dependsOn: [networking, security]
```

Before anything moves, the team checks how big the change is:

```shell
vela cluster drift --all --blueprint production-standard-v2.4.0
```

The answer is one component on each cluster: `ingress-nginx`, from 4.8.3 to 4.9.0. Nothing else in the revision differs from what the clusters run.

### 3. GitOps sets the desired revision

A pull request sets `blueprintRef.revision: production-standard-v2.4.0` on the `SpokeCluster` objects of `canary-us-west-2`, `staging-us-east-1`, `prod-us-east-1` and `prod-eu-west-1`. When it merges, Flux applies it to `acme-hub`. This is the only edit to the clusters' desired state, and it gets the same review as any other change.

### 4. The strategy moves the revision

Each of those clusters names `production-rollout` in `spec.rolloutStrategyRef`, so the strategy decides when the hub may dispatch the new revision to each one:

1. **Canary.** `canary-us-west-2` gets 2.4.0 first. Its spoke upgrades ingress-nginx, and the rollout pauses for four hours.
2. **Staging.** Once the canary has stayed healthy for four hours, `staging-us-east-1` goes.
3. **Approval.** After twelve healthy hours in staging, the production wave waits for a member of `platform-leads` to approve.
4. **Production.** `prod-us-east-1` and `prod-eu-west-1` go one at a time, two hours apart, each inside its own weekend window: 02:00 to 06:00 in `America/New_York` and in `Europe/Dublin`.

## What happens on each cluster

The hub dispatches the revision through the same Cluster Gateway connection that connect mode uses. `vela-cluster-core` on the spoke resolves the blueprint, sees that only the `networking` plane changed, and upgrades ingress-nginx after Cilium is confirmed healthy. It records the result on its local `Cluster`, and the hub pulls a health summary onto the `SpokeCluster`.

Between waves, the strategy reads that health, including the networking team's own check on the ingress error rate: below 1% of requests answered with a `5xx`, for five minutes. If a wave breaches it, `rollback.automatic: true` returns that wave to `production-standard-v2.3.0`. See [Emergency rollback](./emergency-rollback.md) for what to do when a problem shows up later.

When the last production cluster is healthy, the blueprint's status reports every cluster on 2.4.0.

## Why it is safe

- **Small blast radius first.** The new version reaches one canary cluster before it reaches real customers, and production gets it one cluster at a time.
- **Each team changes only its own layer.** The networking team never edits the blueprint; the platform team never edits the plane. See [Ownership](../concepts/ownership.md).
- **Nothing moves outside a window.** Production clusters change only in their own maintenance hours, in their own time zone.
- **The way back is exact.** Revisions are immutable, so `production-standard-v2.3.0` is precisely what every cluster ran before.
- **The controller never rewrites intent.** The rollout only decides when to dispatch; `blueprintRef` stays what Git says.

## Next

- [Rollouts](../concepts/rollouts.md): every option of `production-rollout`.
- [Planes](../concepts/planes.md) and [Blueprints](../concepts/blueprints.md): revisions and how they compose.
- [Health and drift](../concepts/health-and-drift.md): the checks that gate each wave.

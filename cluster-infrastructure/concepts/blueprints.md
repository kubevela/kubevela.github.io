---
title: Blueprints
sidebar_label: Blueprints
description: A ClusterBlueprint composes plane revisions into one complete cluster specification. Plane order and conditions, patches, version constraints, immutability, and why a blueprint revision is the unit of rollout and rollback.
---

import {StatusBadge, PlaneCompose} from '@site/src/components/ClusterInfra';

<StatusBadge status="planned" />

A `ClusterBlueprint` answers one question: what does a cluster of this kind look like? It lists the planes the cluster needs, the revision of each, the order they go in, and any adjustments for this kind of cluster. Acme Retail's platform team owns `production-standard`, the blueprint every production cluster follows.

<PlaneCompose />

## Composing planes

A blueprint refers to plane revisions, not to their contents. The networking team's work arrives in the blueprint as `networking-v2.3.1`, the security team's as `security-v1.8.0`. The platform team decides which revisions go together, and in what order.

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
    blueprint.oam.dev/publishVersion: "2.3.0"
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
      ref: {name: networking, revision: networking-v2.3.1}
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

Planes without `dependsOn` start together; the rest wait. For `production-standard` that gives this order:

```mermaid
flowchart LR
    aws[aws-foundation] --> net[networking]
    aws --> sec[security]
    net --> obs[observability]
    sec --> obs
```

Like a plane, a blueprint can replace the generated order with an explicit workflow: apply a plane, pause for it to settle, run validation checks, ask for an approval. See [Definitions](./definitions.md) for the workflow steps.

## Conditions

A plane entry can carry a `when` condition that is checked against the cluster it is dispatched to. One blueprint can then serve clusters that differ in small ways:

:::info Design preview
This manifest shows the planned API. Field names may change before release.
:::

```yaml
planes:
  - name: storage
    ref: {name: storage}
    dependsOn: [aws-foundation]
    when: "context.cluster.labels.provider == 'aws'"
```

## Patches, at two levels

Patches adjust a plane's component properties without forking the plane:

- **In the blueprint**, for every cluster of this kind. `production-standard` runs three ingress replicas, where the networking team's default is two.
- **On the `SpokeCluster`**, for one cluster. `prod-us-east-1` takes the most traffic and runs five. See [SpokeCluster](./spokecluster.md#in-the-full-model).

The plane stays the networking team's, the blueprint stays the platform team's, and a one-off stays visible on the one cluster that needs it.

## Version constraints

A plane entry can pin an exact revision, or follow a semantic version range:

:::info Design preview
This manifest shows the planned API. Field names may change before release.
:::

```yaml
planes:
  - name: networking
    ref:
      name: networking
      versionConstraint: ">=2.0.0 <3.0.0"
      resolution:
        strategy: highest
        fallback: fail
        autoUpgrade:
          enabled: true
          allowedBumps: [patch]
          requireApproval: {minor: true, major: true}
```

With this, new patch releases of `networking` are picked up on their own, while minor and major releases wait for someone to approve them. The constraint is resolved when the blueprint is applied, when a new plane version is published, or on demand, and the resolved plane versions are recorded in the blueprint's status.

## Immutable revisions

A blueprint without a `blueprint.oam.dev/publishVersion` annotation is a draft. Adding the annotation publishes an immutable `ClusterBlueprintRevision`, such as `production-standard-v2.3.0`, which records the exact plane revision of every plane. The same rules apply as for planes: the same version with different content is refused, and a revision a cluster still uses cannot be deleted.

No controller ever modifies a blueprint. Only people and GitOps automation create and publish them.

## The unit of rollout and rollback

A revision never changes, so it is the unit of change for the fleet:

- **Rolling out** means moving clusters from one revision to another. Each `SpokeCluster` names the revision it should run, and a [rollout strategy](./rollouts.md) decides when it gets it.
- **Rolling back** means pointing a cluster back at the previous revision. The previous revision is exactly what ran before, plane by plane.
- **Auditing** means reading the revision history. Every revision records what changed, who published it, and which plane revisions it contained.

The blueprint's status shows how many clusters run each revision, for example three clusters of `production-standard` on 2.3.0 and one still updating from 2.2.0.

## Next

- [Rollouts](./rollouts.md): moving a new revision across the fleet.
- [Planes](./planes.md): what a blueprint is made of.
- [Platform upgrade](../use-cases/platform-upgrade.md): a blueprint revision from publish to production.

---
title: How It Works
sidebar_label: How it works
description: The layered model of Cluster Infrastructure from SpokeCluster to rollout, the split between hub and spoke, the rules that keep the model safe, and one Acme Retail change followed from a plane edit to every production cluster.
---

import {StatusBadge, LayerStack, FleetPicture} from '@site/src/components/ClusterInfra';

Cluster Infrastructure is a small set of layers. Each layer answers one question, and the people who answer it own it.

<LayerStack />

## The layers

| Layer | Answers | Owned by | Status |
| --- | --- | --- | --- |
| [SpokeCluster](../concepts/spokecluster.md) | Which clusters are in the fleet, and how does the hub reach each one? | Platform team, on the hub | <StatusBadge status="available" /> |
| [Cluster](../concepts/cluster.md) | What is this cluster actually running? | The spoke itself | <StatusBadge status="planned" /> |
| [ClusterPlane](../concepts/planes.md) | What does one layer of infrastructure contain? | One team per plane | <StatusBadge status="planned" /> |
| [ClusterBlueprint](../concepts/blueprints.md) | Which planes, at which versions, make up a cluster? | Platform team | <StatusBadge status="planned" /> |
| [ClusterRolloutStrategy](../concepts/rollouts.md) | When does each cluster get a new blueprint revision? | Platform team | <StatusBadge status="planned" /> |

Read the table bottom up and it tells the story of a change: a team edits a plane, the platform team publishes a blueprint revision that uses it, the rollout strategy decides when each cluster gets it, and each cluster reconciles it.

## Hub and spoke

<FleetPicture />

Every fleet has one **hub**: the cluster where KubeVela and Cluster Gateway run, and where the platform team declares what the fleet should look like. Every managed cluster is a **spoke**. At Acme Retail the hub is `acme-hub`, and the spokes are `prod-us-east-1`, `prod-eu-west-1`, `staging-us-east-1`, `canary-us-west-2` and `partner-apac`.

The split between them is deliberate:

- **Desired state lives on the hub.** Each spoke has one `SpokeCluster` on the hub. It says how to reach the spoke and, in the full model, which blueprint revision the spoke should run.
- **Reconciliation happens on the spoke.** The spoke runs `vela-cluster-core`, which takes the blueprint the hub dispatched, builds its local `Cluster` from it and keeps it converged. The hub does not apply plane resources to spokes.
- **Status is pulled, never pushed.** When the hub needs to know how a spoke is doing, it asks the spoke through Cluster Gateway. The spoke never writes to the hub.

Because of these rules, a hub outage never stops a spoke from reconciling, and an outage of one spoke never breaks the hub's view of the rest of the fleet.

```mermaid
flowchart TB
    subgraph hub["acme-hub (hub)"]
        bp[ClusterBlueprint<br/>production-standard]
        spc[SpokeCluster<br/>prod-us-east-1]
        strat[ClusterRolloutStrategy<br/>production-rollout]
        cg[Cluster Gateway]
    end
    subgraph spoke["prod-us-east-1 (spoke)"]
        core[vela-cluster-core]
        cl[Cluster]
        planes[networking, security,<br/>observability resources]
    end
    spc -->|refers to| bp
    strat -->|gates when| spc
    spc -->|dispatches revision| cg
    cg --> core
    core --> cl --> planes
    cg -. reads status on demand .-> cl
```

## The rules that keep it safe

A few invariants hold everywhere in the model:

- **Published blueprints never change.** A change to a blueprint makes a new revision. A revision that a cluster runs is the exact set of plane versions it was published with.
- **The desired revision belongs to people.** Only a user or a GitOps tool sets `blueprintRef` on a `SpokeCluster`. No controller edits it.
- **The spoke owns reconciliation.** Only `vela-cluster-core` on the spoke turns a blueprint into running resources.
- **No status push-back.** The spoke never writes hub objects.
- **Rollout controls timing, not state.** The rollout strategy decides when the hub dispatches a revision to a cluster. It never edits a `SpokeCluster` spec or a blueprint.

## One change, end to end

Acme's networking team needs a new ingress controller version on every cluster that follows `production-standard`. Each step below is marked available or planned.

1. <StatusBadge status="planned" /> **The networking team publishes a plane version.** They raise the ingress chart version in the `networking` plane and publish it as `2.4.0`. Publishing makes an immutable revision, `networking-v2.4.0`. Nothing changes on any cluster yet; a plane is a template.
2. <StatusBadge status="planned" /> **The platform team publishes a blueprint revision.** `production-standard` 2.4.0 now pins `networking-v2.4.0` next to the existing `security`, `observability` and `aws-foundation` revisions.
3. <StatusBadge status="planned" /> **GitOps sets the desired revision.** A pull request sets `blueprintRef.revision: production-standard-v2.4.0` on the `SpokeCluster` objects of the four clusters that follow the blueprint. Flux or Argo CD applies it to `acme-hub`.
4. <StatusBadge status="planned" /> **The rollout strategy decides the order.** `production-rollout` lets `canary-us-west-2` go first, waits for it to stay healthy, then lets `staging-us-east-1` go, then holds the production wave for an approval and for each cluster's weekend maintenance window.
5. <StatusBadge status="available" /> **The hub reaches each spoke.** Every dispatch and every status read goes through the `SpokeCluster` connection that connect mode already maintains, with a short-lived credential for each EKS cluster.
6. <StatusBadge status="planned" /> **Each spoke reconciles.** `vela-cluster-core` on the spoke resolves the blueprint into planes and upgrades the ingress controller, in dependency order, then reports the result on its local `Cluster`.
7. <StatusBadge status="planned" /> **Health gates the next wave.** The hub reads each spoke's health on demand. If error rates breach the SLO, the strategy rolls the wave back to `production-standard-v2.3.0`. The rollback does not edit `blueprintRef`, so Git still asks for 2.4.0 until a pull request sets the revision back, as in [Emergency rollback](../use-cases/emergency-rollback.md).
8. <StatusBadge status="available" /> **The fleet stays visible.** `vela cluster spokes list` shows every cluster, its version, size and connection, from the inventory connect mode already reads.

## Next

- [Roadmap](./roadmap.md): which parts are available and which come next.
- [SpokeCluster](../concepts/spokecluster.md): the hub-side handle, available today.
- [Cluster](../concepts/cluster.md): the spoke-side truth.
- [Rollouts](../concepts/rollouts.md): waves, windows, approvals and rollback.

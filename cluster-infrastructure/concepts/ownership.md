---
title: Ownership
sidebar_label: Ownership
description: Who owns what in a Cluster Infrastructure fleet. Plane ownership labels, RBAC roles for plane owners and blueprint composers, team namespaces, and how shared planes are owned by the clusters that use them.
---

import {StatusBadge, PlaneCompose} from '@site/src/components/ClusterInfra';

<StatusBadge status="planned" />

Infrastructure under a fleet is rarely one team's job. At Acme Retail the networking team knows Cilium and ingress, the security team knows cert-manager and admission policy, and the observability team knows the metrics stack. Cluster Infrastructure gives each team its own layer, and the platform team puts the layers together.

<PlaneCompose />

## Who owns what at Acme

```mermaid
flowchart TB
    subgraph teams["Teams"]
        net[Networking team]
        sec[Security team]
        obs[Observability team]
        plat[Platform team]
    end
    subgraph hub["acme-hub"]
        pnet[ClusterPlane networking]
        psec[ClusterPlane security]
        pobs[ClusterPlane observability]
        paws[ClusterPlane aws-foundation]
        bp[ClusterBlueprint production-standard]
        rs[ClusterRolloutStrategy production-rollout]
        spc[SpokeCluster objects]
    end
    net --> pnet
    sec --> psec
    obs --> pobs
    plat --> paws
    plat --> bp
    plat --> rs
    plat --> spc
    pnet & psec & pobs & paws -.->|revisions composed into| bp
```

| Who | Owns | Can read |
| --- | --- | --- |
| Networking, security and observability teams | Their own plane, its drafts and its published versions | Infrastructure definitions |
| Platform team | `aws-foundation`, the blueprints, the rollout strategy, the `SpokeCluster` objects and the hub | Every plane |
| Application teams, such as payments in `team-payments` | Their Applications | The clusters they deploy to |

A team can publish a new plane version whenever it likes. The version reaches no cluster until the platform team puts it in a blueprint revision and the rollout strategy moves that revision across the fleet. Teams move fast within their layer, and the fleet changes only through one reviewed path.

## Ownership labels

Every plane says who owns it and how to reach them:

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
    plane.oam.dev/category: networking
  annotations:
    plane.oam.dev/contact: networking@acme.example
    plane.oam.dev/oncall: https://oncall.acme.example/networking
spec:
  description: CNI, ingress and DNS for every Acme cluster
```

When the `networking` plane turns unhealthy on a cluster, the health view names the team that owns it and links to its on-call page.

## RBAC

Ownership is enforced with ordinary Kubernetes RBAC on the hub. Two roles cover most fleets:

- **Plane owner.** Full rights on the team's own planes, and read access to the infrastructure definitions their components use.
- **Blueprint composer.** Full rights on blueprints and rollouts, and read access to planes: composers can reference a plane revision but not change it.

:::info Design preview
This manifest shows the planned API. Field names may change before release.
:::

```yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRole
metadata:
  name: blueprint-composer
rules:
  - apiGroups: ["core.oam.dev"]
    resources: ["clusterblueprints", "clusterrollouts", "clusterrolloutstrategies"]
    verbs: ["*"]
  - apiGroups: ["core.oam.dev"]
    resources: ["clusterplanes", "clusterplanerevisions"]
    verbs: ["get", "list", "watch"]
```

Acme binds `blueprint-composer` to the platform team, and a plane owner role to each plane team, scoped to their plane.

## Team namespaces

A team can also keep its planes in a namespace of its own and get a namespaced `plane-owner` Role there, so the boundary is the namespace rather than a list of names. Infrastructure definitions always stay in `vela-system`, where every plane can read them and only the platform team can change them.

Application teams are unaffected by any of this. The payments team keeps deploying its Applications from `team-payments`, to clusters whose infrastructure the other teams maintain.

## Shared planes

A shared plane, such as a VPC used by both `prod-ap-southeast-1` and `staging-ap-southeast-1`, raises a question: who owns resources that several clusters use? Like any plane, a shared plane and the resources it creates belong to the team that owns the plane, not to whichever cluster came first. The clusters that use it are its consumers, and the consumer list decides its lifecycle.

- The first cluster that needs the shared plane triggers its creation.
- Each further cluster that uses it is recorded as a consumer and reads its outputs without creating anything.
- While any consumer exists, the shared plane cannot be deleted.
- When the last consumer goes, a cleanup policy decides whether its resources are deleted or kept.

There is no separate object to keep in sync: the plane's owner label names the owning team, the [RBAC](#rbac) roles decide who may change the plane, and the consumer list records who uses it and keeps it alive. Changing the label does not change who may edit the plane. Which clusters may consume a shared plane at all is controlled by a label selector on the plane.

## Next

- [Planes](./planes.md): what a team owns.
- [Blueprints](./blueprints.md): what the platform team composes.
- [Security](../operate/security.md): how the hub reaches the fleet today.

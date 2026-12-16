---
title: Why Cluster Infrastructure
sidebar_label: Why Cluster Infrastructure
description: The gap under the application layer, how Acme Retail runs its fleet before and after Cluster Infrastructure, what KubeVela orchestrates and what it delegates, and the goals and non-goals of the design.
---

import {FleetPicture} from '@site/src/components/ClusterInfra';

KubeVela's `Application` deploys workloads well, and it assumes that the clusters it deploys to already exist and are ready. Someone has to build those clusters, install the CNI, the ingress controller, cert-manager, the policy engine and the monitoring stack, and keep all of it current across every cluster in the fleet. Cluster Infrastructure gives that work a model of its own.

## The problem

Under every application sits a stack of infrastructure:

- **The cluster itself:** the VPC, the managed control plane, the node pools.
- **Networking:** the CNI, ingress, DNS, often a service mesh.
- **Security:** cert-manager, admission policies, network policies.
- **Observability:** metrics, dashboards, logging.

Most organizations stitch this together from Terraform modules, Helm charts, a GitOps tool and a folder of scripts. Each tool handles its own piece. None of them answers the questions that come up once there is a fleet:

1. **Composability.** How do networking, security and observability combine into one coherent definition of "a production cluster"?
2. **Team ownership.** How does the networking team own its layer without stepping on the security team's?
3. **Versioned rollouts.** How does a change reach fifty clusters gradually, canary first, instead of all at once?
4. **Cross-cluster dependencies.** How does a cluster get a VPC ID, a Vault endpoint or a metrics endpoint that another cluster or another layer produces?

## Acme Retail, before

Acme Retail runs its storefront and payments on Kubernetes in AWS, in production, staging and canary clusters across three regions. A partner runs one more cluster, `partner-apac`, for the Asia-Pacific stores. The platform team owns the hub, `acme-hub`. Three other teams own pieces of every Acme cluster: networking, security and observability.

Before Cluster Infrastructure, a new ingress controller version meant:

- The networking team updated a Helm values file in their repository.
- Someone opened pull requests against each cluster's GitOps folder, one per cluster.
- The team merged the canary first, watched dashboards by hand, then merged staging, then waited for the weekend window to merge production in both regions.
- Nobody could answer "which clusters run which ingress version right now?" without logging in to each one.

When a security patch and a networking change landed in the same week, the two teams had to coordinate their merges across four folders by chat.

## Acme Retail, after

With Cluster Infrastructure, each team publishes its layer as a versioned **plane**: `networking`, `security`, `observability`, and the platform team's `aws-foundation`. The platform team composes them into one **blueprint**, `production-standard`. Every production cluster's `SpokeCluster` on the hub points at a revision of that blueprint, and one rollout strategy, `production-rollout`, decides when each cluster gets a new revision.

The same ingress change now looks like this:

- The networking team publishes `networking` 2.4.0.
- The platform team publishes a new `production-standard` revision that uses it.
- `production-rollout` moves the revision to `canary-us-west-2`, waits for it to stay healthy, then to `staging-us-east-1`, then to `prod-us-east-1` and `prod-eu-west-1` inside their maintenance windows, after an approval.
- If error rates rise, the rollout stops and rolls the affected wave back.
- The hub shows which revision every cluster runs, and which have drifted from it.

<FleetPicture />

## The orchestration gap

Tools that create clusters and cloud resources already exist. The missing piece is the layer that composes them and moves changes across a fleet.

| Problem | Existing tools | Cluster Infrastructure |
| --- | --- | --- |
| Cluster provisioning | Cluster API, Crossplane, Terraform, KRO | Delegates to them |
| Cloud resource management | ACK, Config Connector, Azure Service Operator | Delegates to them |
| Fleet blueprint composition | Stitched together by hand | Solves it |
| Team-owned infrastructure layers | No clear boundaries | Solves it |
| Rollouts across a fleet | Application-level only | Solves it |
| Cross-cluster dependencies | Wired by hand | Solves it |

```mermaid
flowchart LR
    subgraph kv["KubeVela orchestrates"]
        c[Composition]
        o[Ordering]
        r[Rollout]
        w[Ownership]
        s[Fleet status]
    end
    subgraph tools["Provisioning tools do the work"]
        capi[Cluster API]
        xp[Crossplane]
        tf[Terraform]
        cloud[Cloud operators]
    end
    kv -->|definitions wrap| tools
    tools -->|create| infra[Clusters and cloud resources]
```

KubeVela sequences components, gates rollouts, enforces ownership boundaries and aggregates status. A definition that wraps a Crossplane resource lets Crossplane call the cloud; a definition that wraps a Terraform module lets the Terraform controller run Terraform. KubeVela never provisions machines or manages Terraform state itself.

## Goals

- **Infrastructure as OAM.** Describe cluster infrastructure with components, traits, policies and workflows, as you already do for apps.
- **The full cluster lifecycle.** Connect clusters that exist, adopt clusters built elsewhere, and provision new ones.
- **Team ownership.** Each plane belongs to one team and is versioned on its own.
- **Composable blueprints.** Combine planes into complete cluster specifications.
- **Progressive rollout.** Move infrastructure changes through the fleet in waves, with automatic rollback on SLO breach.
- **Fleet management.** Apply blueprints to groups of clusters selected by label.
- **Minimal bootstrapping.** Create a cluster from a cloud credential and a blueprint.
- **Compatibility.** Reuse the KubeVela definition system, workflow engine and policy framework.

## Non-goals

- **Replacing Application.** Workloads stay in `Application`. Cluster Infrastructure is the layer under it.
- **Node-level configuration.** The model manages Kubernetes API objects, not operating system settings on nodes.
- **A GitOps engine.** Cluster Infrastructure provides the resources. Flux, Argo CD or any other GitOps tool can manage them from Git.
- **Cloud provider APIs.** Cluster Infrastructure integrates with Crossplane, Terraform, KRO and cloud operators instead of reimplementing them.

## Next

- [How it works](./how-it-works.md): the layered model and the hub and spoke split.
- [Roadmap](./roadmap.md): what is available today and what comes next.
- [Planes](../concepts/planes.md) and [Blueprints](../concepts/blueprints.md): the two ideas at the heart of the model.

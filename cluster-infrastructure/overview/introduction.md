---
title: Cluster Infrastructure
sidebar_label: Introduction
hide_title: true
description: Cluster Infrastructure extends KubeVela from the apps to the clusters under them. Connect your fleet today, and grow into team-owned planes, versioned blueprints and fleet rollouts.
---

import {StatusBadge, Hero, FleetPicture, FeatureCards, TerminalDemo, RoadmapView} from '@site/src/components/ClusterInfra';

<StatusBadge status="available" />

<Hero
  title="Cluster Infrastructure"
  lead="Manage the clusters under your apps the way KubeVela manages the apps: declared on one hub, owned by the teams who know them, and rolled out across the fleet in safe, versioned steps."
  primary={{label: 'Connect your first cluster', to: '/cluster-infrastructure/next/connect/quick-start'}}
  secondary={{label: 'See how it works', to: '/cluster-infrastructure/next/overview/how-it-works'}}
/>

KubeVela's `Application` deploys workloads to clusters that already exist. Cluster Infrastructure brings the clusters themselves, and the networking, security and observability stacks on them, into the same model. One hub knows the whole fleet, each team owns its layer, and every change moves through the fleet as a versioned, gated rollout.

<FleetPicture />

## What you get

<FeatureCards
  cards={[
    {title: 'One model for apps and clusters', text: 'Components, traits, policies and workflows describe infrastructure the same way they describe apps.', to: '/cluster-infrastructure/next/concepts/definitions', status: 'planned'},
    {title: 'Team-owned planes', text: 'Networking, security and observability each own a versioned layer and ship it on their own schedule.', to: '/cluster-infrastructure/next/concepts/planes', status: 'planned'},
    {title: 'Versioned blueprints', text: 'Compose planes into an immutable cluster specification. Every revision is a unit you can roll out and roll back.', to: '/cluster-infrastructure/next/concepts/blueprints', status: 'planned'},
    {title: 'Fleet rollouts in waves', text: 'Canary first, then staging, then production, inside maintenance windows and behind approvals.', to: '/cluster-infrastructure/next/concepts/rollouts', status: 'planned'},
    {title: 'Health and drift', text: 'Health rolls up from resources to the cluster, and drift from the blueprint is caught and explained.', to: '/cluster-infrastructure/next/concepts/health-and-drift', status: 'planned'},
    {title: 'Three ways in', text: 'Connect a cluster you already run today. Adopt or provision clusters as the model grows.', to: '/cluster-infrastructure/next/concepts/modes', status: 'available'},
  ]}
/>

## Available today: connect your fleet

Connect mode puts every cluster you already run on one hub. Acme Retail's platform team runs its hub, `acme-hub`, and connects five clusters: four EKS clusters reached with short-lived cloud credentials, and `partner-apac`, a partner-run cluster reached with a kubeconfig. One command lists the whole fleet with its version, size and health.

<TerminalDemo />

```shell
vela cluster spokes list
```

```console
NAME                NAMESPACE     MODE      AUTH           VERSION   READY   NODES   CPU%   MEM%   PLATFORM   STATUS
canary-us-west-2    vela-system   connect   provider:aws   v1.33.1   3       3       20     30     eks        Connected
partner-apac        vela-system   connect   kubeconfig     v1.33.1   6       6       35     50     gke        Connected
prod-eu-west-1      vela-system   connect   provider:aws   v1.33.1   10      10      40     55     eks        Connected
prod-us-east-1      vela-system   connect   provider:aws   v1.33.1   12      12      45     60     eks        Connected
staging-us-east-1   vela-system   connect   provider:aws   v1.33.1   4       4       25     35     eks        Connected
```

Each cluster is a `SpokeCluster` on the hub. KubeVela checks it keeps answering, reads its inventory, and makes it a deploy target for your Applications. With a credential provider, the hub stores no cluster credential at all.

## Where it is going

<RoadmapView compact />

Connect is the first stage. Next, the hub hands each cluster a blueprint and the cluster reconciles it on its own. After that, the hub can create new clusters from the same blueprints. The [roadmap](./roadmap.md) shows every part and its status.

## How it relates to KubeVela

- **Application stays for workloads.** Cluster Infrastructure manages what runs under your apps. Your apps keep using `Application`, and a connected cluster is a deploy target like any other.
- **Cluster Gateway stays the connection layer.** Every request from the hub to a cluster still goes through Cluster Gateway. Cluster Infrastructure writes the cluster Secrets it reads and supplies the credentials.
- **Joined clusters keep working.** Clusters added with `vela cluster join` work side by side with `SpokeCluster` objects. Neither takes over the other's registration.

## Where to go next

- [Why Cluster Infrastructure](./why.md): the problem it solves and what it leaves to other tools.
- [How it works](./how-it-works.md): the layered model, hub and spoke, end to end.
- [Quick start](../connect/quick-start.md): connect a first cluster in a few minutes.
- [SpokeCluster](../concepts/spokecluster.md): the object at the center of the fleet.

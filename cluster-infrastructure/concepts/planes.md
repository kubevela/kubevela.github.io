---
title: Planes
sidebar_label: Planes
description: A ClusterPlane is one team-owned, versioned layer of cluster infrastructure. Its components and their order, how planes pass outputs to each other and across clusters, shared and per-cluster planes, and how a draft becomes an immutable revision.
---

import {StatusBadge, PlaneCompose} from '@site/src/components/ClusterInfra';

<StatusBadge status="planned" />

A `ClusterPlane` is one layer of cluster infrastructure, owned by one team. Acme Retail's networking team owns the `networking` plane: Cilium, the ingress controller and external-dns. The security team owns `security`, the observability team owns `observability`, and the platform team owns `aws-foundation`, the VPC, control plane and node pools underneath.

Each team changes its plane on its own schedule and publishes it as a version. The platform team then composes plane versions into a [blueprint](./blueprints.md).

<PlaneCompose />

## A plane is a template

Creating a plane creates no infrastructure. A plane is a template: applying it validates it and, when you publish, records a revision. A per-cluster plane reaches a cluster only when a blueprint that includes it is dispatched to a spoke, and the spoke reconciles it. A shared plane is reconciled once on the hub, through the `infraProvisioning` blueprint of the first `SpokeCluster` that needs it.

That keeps every resource tied to a cluster that asked for it. A per-cluster plane runs only where a blueprint sends it, and deleting the cluster cleans up what the plane put there. A shared plane stays while any cluster still uses it; see [Per-cluster and shared planes](#per-cluster-and-shared-planes).

## Components, traits and order

A plane is built like an `Application`. It has components, each with a type and properties, traits that add to them, policies that apply to the whole plane, and `dependsOn` to order them.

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
    plane.oam.dev/publishVersion: "2.3.1"
spec:
  description: CNI, ingress and DNS for every Acme cluster
  components:
    - name: cilium
      type: helm-release
      properties:
        chart: cilium
        version: "1.14.4"
        namespace: kube-system
    - name: ingress-nginx
      type: helm-release
      dependsOn: [cilium]
      properties:
        chart: ingress-nginx
        version: "4.8.3"
        namespace: ingress-nginx
      traits:
        - type: resource-quota
          properties: {cpu: "2", memory: 4Gi}
    - name: external-dns
      type: helm-release
      dependsOn: [cilium]
      properties:
        chart: external-dns
        version: "1.14.3"
        namespace: external-dns
        values:
          txtOwnerId: "{{ inputs.vpcId }}"
  inputs:
    - name: vpcId
      fromPlane: aws-foundation
      output: vpcId
      required: true
  outputs:
    - name: ingressClass
      valueFrom:
        component: ingress-nginx
        fieldPath: status.ingressClassName
```

With no explicit workflow, components without `dependsOn` deploy in parallel and the rest wait for what they depend on. Here Cilium goes first, then ingress and external-dns together:

```mermaid
flowchart LR
    cilium[cilium] --> ingress[ingress-nginx]
    cilium --> dns[external-dns]
```

When a plane needs more, such as a validation script between two steps or an approval before a change, it can declare an explicit workflow, exactly as an `Application` can.

The component and trait types come from [infrastructure definitions](./definitions.md): `helm-release`, `terraform-module`, `k8s-objects`, `resource-quota` and others, all written in the same CUE as application definitions.

## Outputs and inputs

Planes pass values to each other. A plane declares **outputs**, values read from its components' status, and other planes declare **inputs** that consume them. Acme's `networking` plane needs the VPC ID that `aws-foundation` creates, and publishes the ingress class that application teams use.

Inputs resolve from planes reconciled for the same cluster, including shared planes. Components refer to an input as `{{ inputs.<name> }}`, as `external-dns` does with `{{ inputs.vpcId }}` above. A `required` input that cannot be resolved blocks the plane instead of letting it deploy with a missing value.

### Inputs from other clusters

Sometimes a value comes from a different cluster entirely: a central Vault endpoint, a metrics remote-write endpoint, a registry mirror. `crossClusterInputs` names the cluster, the plane and the output:

:::info Design preview
This manifest shows the planned API. Field names may change before release.
:::

```yaml
crossClusterInputs:
  - name: remoteWriteEndpoint
    fromCluster: prod-us-east-1
    fromPlane: observability
    output: remoteWriteEndpoint
    required: true
    cacheTTL: 5m
```

The hub resolves it through Cluster Gateway, caches it for resilience, and re-reconciles the consumer when the source output changes. Components refer to it as `{{ inputs.remoteWriteEndpoint }}`. A cluster that other clusters depend on cannot be decommissioned until those dependencies are dealt with.

## Per-cluster and shared planes

`spec.scope` says how many copies of a plane exist:

| Scope | Behavior | Acme example |
| --- | --- | --- |
| `perCluster` (default) | Reconciled once for each cluster that uses it | `networking`, `security`, `aws-foundation` |
| `shared` | Created once, its outputs used by every cluster in scope | A VPC shared by `prod-ap-southeast-1` and `staging-ap-southeast-1` |

A shared plane is created by the first cluster that needs it and consumed by the next ones. It tracks its consumers, and it cannot be deleted while any cluster still uses it. When the last consumer goes away, a cleanup policy decides whether its resources are deleted or kept.

## Drafts, versions and revisions

A plane without a `plane.oam.dev/publishVersion` annotation is a draft: the team can edit it freely and nothing is recorded. Adding the annotation publishes it.

```mermaid
flowchart LR
    d[Draft<br/>no annotation] -->|"publishVersion: 2.3.1"| r1[ClusterPlaneRevision<br/>networking-v2.3.1]
    r1 -->|"edit, publishVersion: 2.4.0"| r2[ClusterPlaneRevision<br/>networking-v2.4.0]
```

Publishing creates an immutable `ClusterPlaneRevision`, such as `networking-v2.3.1`. Versions follow semantic versioning, with these rules:

| You apply | Result |
| --- | --- |
| The same version with the same content | Accepted. Applying twice is safe for GitOps. |
| The same version with different content | Refused. Bump the version. |
| A deletion of a revision a blueprint still uses | Refused. |

Earlier revisions stay available, so a blueprint can keep pinning `networking-v2.3.1` while another moves to `networking-v2.4.0`. Rolling a plane back means publishing a new version with the old content, so history only ever grows.

## Next

- [Blueprints](./blueprints.md): composing plane revisions into a cluster specification.
- [Ownership](./ownership.md): who may change which plane.
- [Definitions](./definitions.md): the component and trait types planes are built from.
- [Shared network](../use-cases/shared-network.md): a shared plane used by several clusters.

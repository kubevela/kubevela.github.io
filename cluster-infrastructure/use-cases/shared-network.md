---
title: Shared Network
sidebar_label: Shared network
description: Acme Retail's provisioned clusters in ap-southeast-1 share one VPC, its subnets and NAT gateways through a shared plane, while each keeps its own control plane and node pools. How the shared plane is created once, consumed by every cluster, and protected from deletion.
---

import {StatusBadge, PlaneCompose} from '@site/src/components/ClusterInfra';

<StatusBadge status="planned" />

Clusters in the same region often do better without a network each. One VPC means one set of NAT gateways to pay for, one address plan, and clusters that reach each other directly. A shared plane declares the network once and creates it once, and every cluster that needs it uses it. Each cluster still owns its control plane and nodes.

<PlaneCompose />

## The situation

Acme Retail is opening in Southeast Asia, and this time the hub creates the clusters. The platform team provisions `prod-ap-southeast-1` and `staging-ap-southeast-1` from blueprints. A VPC each would mean two sets of NAT gateways, two CIDR ranges to keep apart, and peering so that staging can reach shared test data. The platform team wants one VPC across three availability zones, owned by a plane rather than by either cluster.

```mermaid
flowchart TB
    subgraph vpc["shared-vpc-ap-southeast-1 (shared plane): VPC 10.0.0.0/16"]
        nat[NAT gateways, one per zone]
        subgraph subnets["Private subnets in ap-southeast-1a, 1b, 1c"]
            p[prod-ap-southeast-1<br/>control plane and nodes]
            s[staging-ap-southeast-1<br/>control plane and nodes]
        end
    end
    p --> nat
    s --> nat
```

## What the team does

### 1. Declare the shared plane

The platform team writes a plane with `scope: shared` and limits which clusters may use it:

:::info Design preview
This manifest shows the planned API. Field names may change before release.
:::

```yaml
apiVersion: core.oam.dev/v1beta1
kind: ClusterPlane
metadata:
  name: shared-vpc-ap-southeast-1
  namespace: vela-system
  labels:
    plane.oam.dev/owner: platform-team
  annotations:
    plane.oam.dev/publishVersion: "1.0.0"
spec:
  description: Shared VPC for Acme clusters in ap-southeast-1
  scope: shared
  sharedWith:
    clusterSelector:
      matchLabels:
        region: ap-southeast-1
  components:
    - name: vpc
      type: terraform-module
      properties:
        source: terraform-aws-modules/vpc/aws
        version: "5.1.0"
        values:
          cidr: 10.0.0.0/16
          azs: [ap-southeast-1a, ap-southeast-1b, ap-southeast-1c]
          private_subnets: [10.0.0.0/20, 10.0.16.0/20, 10.0.32.0/20]
          public_subnets: [10.0.100.0/24, 10.0.101.0/24, 10.0.102.0/24]
          enable_nat_gateway: true
          single_nat_gateway: false
  outputs:
    - name: vpcId
      valueFrom: {component: vpc, fieldPath: outputs.vpc_id}
    - name: privateSubnets
      valueFrom: {component: vpc, fieldPath: outputs.private_subnets}
```

### 2. Let the per-cluster foundation consume it

Each cluster still gets its own copy of `aws-foundation`, with its EKS control plane and its node pools. In ap-southeast-1 the foundation takes its network as inputs instead of creating one:

:::info Design preview
This manifest shows the planned API. Field names may change before release.
:::

```yaml
inputs:
  - name: vpcId
    fromPlane: shared-vpc-ap-southeast-1
    output: vpcId
    required: true
  - name: privateSubnets
    fromPlane: shared-vpc-ap-southeast-1
    output: privateSubnets
    required: true
```

Components then use `{{ inputs.vpcId }}` and `{{ inputs.privateSubnets }}`. A `required` input that cannot be resolved blocks the plane, so no cluster is built into a network that does not exist.

### 3. Point the clusters at it

The shared network belongs to the hub-side phase that runs before a cluster exists, so each `SpokeCluster` names it in `infraProvisioning`. The platform team wraps the plane in a small blueprint, `shared-infrastructure-ap-southeast`:

:::info Design preview
This manifest shows the planned API. Field names may change before release.
:::

```yaml
apiVersion: core.oam.dev/v1beta1
kind: SpokeCluster
metadata:
  name: prod-ap-southeast-1
  namespace: vela-system
  labels:
    environment: production
    region: ap-southeast-1
spec:
  mode: provision
  credential:
    type: credentialProvider
    credentialProvider:
      name: aws
      config:
        clusterName: prod-ap-southeast-1
        region: ap-southeast-1
        roleArn: arn:aws:iam::444455556666:role/acme-vela-spoke-prod-ap-southeast-1
  infraProvisioning:
    blueprintRef:
      name: shared-infrastructure-ap-southeast
  blueprintRef:
    name: production-standard
```

`staging-ap-southeast-1` carries the same `infraProvisioning` reference. A cluster's VPC is fixed when the cluster is created, so a cluster joins a shared network when it is provisioned. A cluster built elsewhere can only move into one through a replacement, as in a [blue-green upgrade](./blue-green-kubernetes-upgrade.md).

## What happens

Shared planes are the exception to the rule that a spoke reconciles its own planes. A plane with `scope: shared` is referenced through `infraProvisioning`, so the hub reconciles it, before the cluster exists, and never dispatches it to a spoke.

The first cluster that needs the network triggers its creation. The hub reconciles `shared-vpc-ap-southeast-1` once: the VPC, subnets and NAT gateways come up, and the plane records its outputs. A later cluster finds the plane already reconciled, consumes its outputs and adds itself as a consumer. Each cluster's own `aws-foundation` builds its control plane and node pools inside the shared subnets, and its spoke then reconciles `networking`, `security` and `observability` as usual.

```shell
vela plane status shared-vpc-ap-southeast-1
```

```console
SHARED PLANE: shared-vpc-ap-southeast-1
SCOPE:        shared
CONSUMERS:    2

CLUSTER                  REFERENCED VIA
prod-ap-southeast-1      infraProvisioning
staging-ap-southeast-1   infraProvisioning

OUTPUTS:
  vpcId:          vpc-0a1b2c3d4e5f60718
  privateSubnets: [subnet-0a1b2c3d, subnet-1a2b3c4d, subnet-2a3b4c5d]
```

## Why it is safe

- **The network cannot disappear under a cluster.** A shared plane with consumers cannot be deleted. The hub refuses and names the clusters that still use it.
- **Deleting a cluster deletes only its own parts.** If `staging-ap-southeast-1` is retired, its control plane and node pools go, and the VPC stays with one consumer. When the last consumer goes, the plane's cleanup policy decides whether the network is deleted or kept.
- **Only the right clusters can join.** `sharedWith` limits the plane to clusters labelled `region: ap-southeast-1`.
- **Clear ownership.** The VPC belongs to a plane the platform team owns, not to whichever cluster came first. See [Ownership](../concepts/ownership.md).

## Next

- [Planes](../concepts/planes.md): scopes, inputs and outputs.
- [Modes](../concepts/modes.md): provision mode and `infraProvisioning`.
- [Blue-green Kubernetes upgrade](./blue-green-kubernetes-upgrade.md): replacing a cluster with a new one.

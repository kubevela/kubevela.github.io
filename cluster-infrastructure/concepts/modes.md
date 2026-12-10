---
title: Modes
sidebar_label: Modes
description: The three ways a cluster joins the fleet. Connect attaches a cluster that exists, adopt takes over a cluster built elsewhere, and provision creates a new one. The lifecycle phases each mode goes through, and how a cluster leaves the fleet.
---

import {StatusBadge, ModesFlow} from '@site/src/components/ClusterInfra';

<StatusBadge status="available" />

Clusters reach a fleet in different ways. Some you already run and want to see and deploy to. Some were built by hand years ago and need to be brought in line. Some do not exist yet. `spec.mode` on the `SpokeCluster` says which case you are in, and all three end up in the same fleet.

<ModesFlow />

| Mode | In one line | Status |
| --- | --- | --- |
| `connect` | Attach a cluster that already exists. Never create one. | <StatusBadge status="available" /> |
| `adopt` | Take over a cluster built by other tools and bring it under a blueprint. | <StatusBadge status="planned" /> |
| `provision` | Create a new cluster from a blueprint. | <StatusBadge status="planned" /> |

Acme Retail uses all three:

- **`partner-apac` is connected.** A partner runs it. Acme wants it in the fleet listing and as a deploy target, and does not manage its infrastructure.
- **`legacy-us-east-1` is adopted.** Acme's first cluster was built by hand before the platform team existed. Adopting it lets the team bring its add-ons under `production-standard` step by step.
- **`prod-ap-southeast-1` is provisioned.** When Acme opens in a new AWS region, the platform team creates the cluster from the same blueprint as every other production cluster.

## Connect

<StatusBadge status="available" />

Connect asserts that the cluster exists and attaches to it. The hub registers the cluster with Cluster Gateway, probes it, reads its inventory, and makes it a deploy target for Applications. You supply a kubeconfig, or the name and config of a credential provider; see [SpokeCluster](./spokecluster.md#two-ways-to-reach-a-cluster).

`mode: connect` is the default and is available today. In the full model, a connected cluster can also take a blueprint. The hub dispatches it, and `vela-cluster-core` on the spoke reconciles it within the cluster's management scope, which `spec.managementScope` can limit to some namespaces or to resources with a label. Connect still never creates the cluster, and the hub runs no `infraProvisioning` for it. [Onboard a cluster](../use-cases/onboard-a-cluster.md) shows a new cluster connected and then given `production-standard`.

## Adopt

<StatusBadge status="planned" />

Adopt takes over a cluster that other tools built. It starts with discovery: the hub compares what the cluster already runs with the blueprint and reports what it found, without changing anything. After you review the result, you switch to reconcile and let the spoke bring itself in line, in an order you choose.

:::info Design preview
This manifest shows the planned API. Field names may change before release.
:::

```yaml
apiVersion: core.oam.dev/v1beta1
kind: SpokeCluster
metadata:
  name: legacy-us-east-1
  namespace: vela-system
spec:
  mode: adopt
  credential:
    type: kubeconfig
    kubeconfig:
      secretRef:
        name: legacy-us-east-1-kubeconfig
  adoption:
    existingResources:
      mode: discover        # later: reconcile
  blueprintRef:
    name: production-standard
    reconcileMode: gradual
    gradualReconcile:
      order:
        - action: upgrade
          components: [ingress-nginx, cert-manager]
        - action: install
          components: [gatekeeper]
      pauseBetweenPhases: 1h
      progression: manual
```

Gradual reconcile upgrades what is already there before it installs what is missing, with a pause between steps, so a cluster that serves traffic is never changed all at once.

## Provision

<StatusBadge status="planned" />

Provision creates a cluster that does not exist yet. KubeVela does not call cloud APIs to do it: a `ClusterProviderDefinition` wraps the tool that does, such as Crossplane, Cluster API, the Terraform controller, KRO or a cloud operator. The cloud foundation itself, the VPC, control plane and node pools, is a plane in the blueprint, so a new cluster needs little more than a credential, a region and a blueprint.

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

`infraProvisioning` names the shared cloud infrastructure the hub prepares before the cluster exists, such as the VPC, IAM roles and DNS. When several clusters name the same one, it is created once and shared.

## Lifecycle phases

Every managed cluster moves through up to four phases. Only the first runs on the hub; the rest run on the spoke.

```mermaid
flowchart LR
    ip["infraProvisioning<br/>(hub)<br/>VPC, IAM, DNS,<br/>the cluster itself"] --> ci["clusterInit<br/>(spoke)<br/>CNI, base operators,<br/>CRDs"]
    ci --> pp["planeProvisioning<br/>(spoke)<br/>networking, security,<br/>observability"]
    pp --> hv["healthValidation<br/>(spoke)<br/>smoke tests,<br/>readiness checks"]
```

| Mode | Phases |
| --- | --- |
| `provision` | All four. The cluster is created during `infraProvisioning`. |
| `adopt` | All four. `infraProvisioning` prepares access, such as IAM roles and RBAC, rather than the cluster. |
| `connect` | No `infraProvisioning`. Without a blueprint, the hub only probes the cluster. With one, the spoke reconciles it within the management scope, and the hub reads the `healthValidation` verdict. |

The hub reads the result of `healthValidation` on demand. The spoke never pushes it.

## Leaving the fleet

Today, deleting a `SpokeCluster` detaches or orphans its registration; see [SpokeCluster](./spokecluster.md#lifecycle). In the full model, decommissioning becomes a gated, reversible process:

```mermaid
stateDiagram-v2
    direction LR
    Active --> Cordoned: new deployments blocked
    Cordoned --> Draining: workloads evicted
    Draining --> Snapshotted: state backed up
    Snapshotted --> Deprovisioning: approval
    Deprovisioning --> Decommissioned: infrastructure deleted
    Cordoned --> Active: roll back
    Draining --> Active: roll back
    Snapshotted --> Active: roll back
```

Every phase up to `Snapshotted` can be rolled back. `Deprovisioning` needs a manual approval and cannot be undone. A decommission is blocked while another cluster still reads outputs from this one. That check is on by default; `crossClusterDependencies.action` can relax it to `warn` or `ignore` when you have moved the dependency yourself. Three strategies cover the common cases: `graceful` runs every phase, `force` skips drain and snapshot for emergencies, and `drain-only` empties a cluster without deleting it, for example before a replacement.

On delete, phases are cleaned up in reverse order: validation first, then planes, then the foundation, and last the shared infrastructure, which stays as long as another cluster uses it. Only what KubeVela created is deleted. For an adopted or connected cluster, the cluster itself and any infrastructure built outside KubeVela stay in place.

## Next

- [SpokeCluster](./spokecluster.md): the object every mode starts from.
- [Cluster](./cluster.md): what the spoke reconciles in each phase.
- [Onboard a cluster](../use-cases/onboard-a-cluster.md): a new cluster joining the fleet, start to finish.

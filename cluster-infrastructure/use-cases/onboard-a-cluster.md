---
title: Onboard a Cluster
sidebar_label: Onboard a cluster
description: A new EKS cluster joins Acme Retail's fleet. Connect it to the hub in minutes with a credential provider, then give it the same production-standard blueprint as every other production cluster.
---

import {StatusBadge, ModesFlow} from '@site/src/components/ClusterInfra';

<StatusBadge status="available" />

A new cluster should be useful on its first day: visible in the fleet, reachable for deployments, and running the same infrastructure as its peers. Onboarding takes two steps. You connect the cluster, which is available today, and then give it a blueprint, which is planned.

<ModesFlow />

## The situation

Acme Retail is opening a store front in India. The cloud team has built a new EKS cluster, `prod-ap-south-1`, in the workloads account `444455556666` with its usual Terraform pipeline. The cluster is empty. The platform team needs it in the fleet today, and by the end of the week it must run the same ingress, policies and monitoring as `prod-us-east-1` and `prod-eu-west-1`.

## Connect the cluster

<StatusBadge status="available" />

The hub already reaches the other EKS clusters through the AWS credential provider, so the platform team repeats what it did for them. [Amazon EKS](../connect/aws-eks.md) has the full walk-through. For one more cluster it comes down to three steps.

### 1. Let the hub in

The team creates the role `acme-vela-spoke-prod-ap-south-1` in account `444455556666`, trusted by the hub's role in `111122223333` with the hub's external ID. An access entry maps the role to the user `vela-hub` in the group `vela:spoke-connect`, and the team applies the same read-only `ClusterRole` and binding as on the other spokes. It also installs metrics-server, so the inventory includes CPU and memory usage.

### 2. Create the SpokeCluster

The account-wide settings already live in the ConfigMap `aws-account-444455556666`, so the command names only what is specific to this cluster:

```shell
vela cluster spokes create prod-ap-south-1 --provider aws \
  --config-from configmap/aws-account-444455556666 \
  --config clusterName=prod-ap-south-1 --config region=ap-south-1 \
  --config roleArn=arn:aws:iam::444455556666:role/acme-vela-spoke-prod-ap-south-1
```

In a GitOps setup the team commits the same object instead:

```yaml
apiVersion: core.oam.dev/v1beta1
kind: SpokeCluster
metadata:
  name: prod-ap-south-1
  namespace: vela-system
  labels:
    environment: production
    region: ap-south-1
spec:
  mode: connect
  credential:
    type: credentialProvider
    credentialProvider:
      name: aws
      configFrom:
        - configMapRef:
            name: aws-account-444455556666
      config:
        clusterName: prod-ap-south-1
        region: ap-south-1
        roleArn: arn:aws:iam::444455556666:role/acme-vela-spoke-prod-ap-south-1
```

### 3. Check it

```shell
kubectl get spokecluster prod-ap-south-1 -n vela-system
```

```console
NAME              MODE      VERSION   READY   NODES   CPU%   MEM%   PLATFORM   STATUS      AGE
prod-ap-south-1   connect   v1.33.1   3       3       5      10     eks        Connected   1m
```

Within a minute the cluster is `Connected`, its inventory is on the hub, and it shows up in `vela cluster spokes list` next to the other five. Application teams can already target it by name in a `topology` policy. If a step fails, the first condition that is not `True` names it; see [Troubleshooting](../operate/troubleshooting.md).

## Apply the blueprint

<StatusBadge status="planned" />

A connected cluster is visible and reachable, but it runs only what the cloud team installed. To bring it to `production-standard`, the platform team gives the `SpokeCluster` a blueprint and keeps it in connect mode. In connect mode the hub never creates or takes over the cluster itself. With a blueprint set, the hub dispatches the blueprint, and `vela-cluster-core` on the spoke reconciles it within the cluster's management scope. Adopt mode is for a cluster whose existing add-ons must first be discovered and brought under the blueprint. This cluster is empty, so connect is enough. See [Modes](../concepts/modes.md).

### 4. Set the blueprint

The team adds `blueprintRef` to the `SpokeCluster` in Git:

:::info Design preview
This manifest shows the planned API. Field names may change before release.
:::

```yaml
apiVersion: core.oam.dev/v1beta1
kind: SpokeCluster
metadata:
  name: prod-ap-south-1
  namespace: vela-system
  labels:
    environment: production
    region: ap-south-1
spec:
  mode: connect
  credential:
    type: credentialProvider
    credentialProvider:
      name: aws
      configFrom:
        - configMapRef:
            name: aws-account-444455556666
      config:
        clusterName: prod-ap-south-1
        region: ap-south-1
        roleArn: arn:aws:iam::444455556666:role/acme-vela-spoke-prod-ap-south-1
  blueprintRef:
    name: production-standard
    revision: production-standard-v2.4.0
```

The management scope is optional. `spec.managementScope` can limit what the blueprint manages to some namespaces or to resources with a label. Without it, the blueprint applies to the whole cluster, which is what an empty production cluster needs.

### 5. Watch it reconcile

The hub dispatches `production-standard-v2.4.0`, and `vela-cluster-core` on the spoke works through the planes in the blueprint's order. `aws-foundation` matches what the cloud team's Terraform built, so it is healthy from the start. Then `networking` and `security` go in together, and `observability` after them. The hub pulls the progress from the spoke:

:::info Design preview
This manifest shows the planned API. Field names may change before release.
:::

```yaml
status:
  connection: Connected
  dispatchedRevision: production-standard-v2.4.0
  health:
    status: Progressing
    planesHealthy: 2
    planesTotal: 4
```

When all four planes are healthy, the cluster runs the same plane revisions as its production peers.

### 6. Join the production wave

Last, the team adds the label `tier: production` and `rolloutStrategyRef: {name: production-rollout}`, along with the cluster's maintenance window in `Asia/Kolkata`. From now on, `prod-ap-south-1` gets each new revision of `production-standard` with the production wave, after canary and staging have proven it. See [Platform upgrade](./platform-upgrade.md).

## Why it is safe

- **Connecting changes nothing on the cluster.** Until a blueprint is set, the hub only reads, through a role that can list and nothing more.
- **The cluster stays the cloud team's.** Connect mode never creates, replaces or deletes the cluster. The blueprint adds the planes on top.
- **The same revision as production.** A blueprint revision is immutable, so the new cluster runs the exact plane versions the rest of production runs.
- **The desired state is in Git.** Every step above is a reviewed change to one `SpokeCluster`.

## Next

- [Connect quick start](../connect/quick-start.md) and [Amazon EKS](../connect/aws-eks.md): the connect steps in full.
- [Blueprints](../concepts/blueprints.md): what `production-standard` contains.
- [Fleet inventory](./fleet-inventory.md): the fleet view the new cluster joins.

---
title: Blue-Green Kubernetes Upgrade
sidebar_label: Blue-green Kubernetes upgrade
description: Acme Retail moves the work of prod-us-east-1 to a new Kubernetes minor version without an in-place upgrade. A green cluster is provisioned from the same blueprint, tested, and takes the traffic through DNS, while the blue cluster stays ready for rollback.
---

import {StatusBadge} from '@site/src/components/ClusterInfra';

<StatusBadge status="planned" />

Some upgrades cannot be undone in place. A managed control plane can move up a Kubernetes minor version but never back down, so an in-place upgrade that goes wrong has no rollback. A blue-green upgrade avoids that. You build a new cluster on the new version next to the old one, prove it, move the traffic, and keep the old cluster until you are sure.

## The situation

Acme Retail's busiest cluster, `prod-us-east-1`, runs Kubernetes v1.33. The cloud team built it with Terraform, and the hub reaches it in connect mode. The platform team wants its traffic on v1.34 before the holiday season, with no window in which a failed upgrade could take checkout down. The cluster has twelve nodes and serves its traffic behind DNS records in Route 53.

## What the team does

### 1. Publish a blueprint revision for the new version

For clusters the hub provisions, the Kubernetes version lives in the platform team's `aws-foundation` plane, with the control plane and node pools. The team publishes `aws-foundation` 2.0.0 for v1.34 and a blueprint revision that uses it, `production-standard-v3.0.0`. It is a major version because clusters cannot move to it in place. Every other plane stays at the revision production already runs.

### 2. Start a blue-green rollout

A `ClusterRollout` drives the whole switch for `prod-us-east-1`:

:::info Design preview
This manifest shows the planned API. Field names may change before release.
:::

```yaml
apiVersion: core.oam.dev/v1beta1
kind: ClusterRollout
metadata:
  name: prod-us-east-1-k8s-1-34
  namespace: vela-system
spec:
  targetBlueprint:
    name: production-standard
    revision: production-standard-v3.0.0
  strategy:
    type: blueGreen
    blueGreen:
      blueCluster:
        name: prod-us-east-1
      greenClusters:
        provision:
          count: 1
          template:
            inheritLabels: true    # start from the blue cluster's labels
            labels:
              role: green
              k8sVersion: "1.34"
      trafficSwitch:
        type: dns
        provider: route53
      preSwitch:
        - type: smoke-test
          properties:
            testSuite: production-smoke
        - type: load-test
          properties:
            rps: 1000
            duration: 10m
      blueRetention: 72h
```

`blueCluster` names the cluster the rollout replaces. `inheritLabels: true` copies the labels of `prod-us-east-1` onto the green cluster first, and the labels listed under `template` are added on top. Applications that select the blue cluster by label then also select the green cluster.

### 3. Watch it go

```mermaid
sequenceDiagram
    participant H as acme-hub
    participant B as prod-us-east-1 (blue, v1.33)
    participant G as prod-us-east-1-green (v1.34)
    participant D as Route 53
    H->>G: provision from production-standard-v3.0.0
    G->>G: reconcile every plane
    H->>G: smoke test, then load test
    H->>D: move traffic from blue to green
    Note over B: kept for 72 hours,<br/>still reachable
    H->>B: drain after retention
```

1. **Provision.** The hub creates a `SpokeCluster` in provision mode for the green cluster, `prod-us-east-1-green`, in the same account `444455556666` and region. Its foundation comes from `aws-foundation-v2.0.0`, so the control plane starts on v1.34.
2. **Reconcile.** `vela-cluster-core` on the green cluster installs `networking`, `security` and `observability` from the same revisions the blue cluster runs. The two clusters differ only in the foundation.
3. **Prove.** The rollout runs the `production-smoke` suite against the green cluster, then holds 1,000 requests per second for ten minutes. Every plane's health checks must pass too, including the ingress error rate.
4. **Switch.** The rollout moves the Route 53 records from blue to green. Customers reach v1.34, and no application team has to deploy anything.
5. **Retain.** The blue cluster keeps running and stays reachable for `blueRetention: 72h`. Rolling back during that time means moving DNS back to blue, which takes minutes.
6. **Retire.** After 72 quiet hours, the blue cluster goes through the gated decommission with the `drain-only` strategy: cordon, drain and snapshot. The hub did not create `prod-us-east-1`, so it does not delete it. The cloud team removes it with the Terraform pipeline that built it, and the platform team then deletes its `SpokeCluster`.

Application teams keep their workloads in Git as before. Their `Application` objects that select clusters by label also select the green cluster, which joins with the same labels, so the same deployments land on it before the switch. An `Application` that names `prod-us-east-1` directly needs a one-line change to name the green cluster.

## What the team sees

Throughout the rollout, `vela cluster spokes list` shows both clusters, side by side:

```console
NAME                   NAMESPACE     MODE        AUTH           VERSION   READY   NODES   CPU%   MEM%   PLATFORM   STATUS
prod-us-east-1         vela-system   connect     provider:aws   v1.33.1   12      12      45     60     eks        Connected
prod-us-east-1-green   vela-system   provision   provider:aws   v1.34.0   12      12      10     15     eks        Connected
```

Before the switch, the green cluster carries test load only. After it, the green cluster's CPU and memory climb as traffic moves over, and the blue cluster's fall.

## Why it is safe

- **No in-place point of no return.** The running cluster is never upgraded, so a working cluster on the old version stays until the team lets it go.
- **Same infrastructure, new version.** Both clusters run the same plane revisions, so the only variable in the test is Kubernetes itself.
- **Proof before traffic.** Smoke tests, load tests and plane health must pass before a single customer request moves.
- **Fast rollback.** For 72 hours, going back is a DNS change.

## Next

- [Modes](../concepts/modes.md): provision mode and the decommission phases.
- [Rollouts](../concepts/rollouts.md): `ClusterRollout` and how it differs from a strategy.
- [Shared network](./shared-network.md): provisioned clusters that share one VPC.

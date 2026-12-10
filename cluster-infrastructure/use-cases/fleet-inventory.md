---
title: Fleet Inventory
sidebar_label: Fleet inventory
description: One view of every cluster. How Acme Retail's platform team answers what runs where, on which Kubernetes version, and how full each cluster is, with vela cluster spokes and kubectl, from the inventory connect mode reads.
---

import {StatusBadge, TerminalDemo} from '@site/src/components/ClusterInfra';

<StatusBadge status="available" />

Every connected cluster reports its version, size and connection to the hub, and its load where metrics-server runs on the spoke. One command then answers the questions a platform team gets every week: what runs where, on which version, and how full it is.

<TerminalDemo />

## The situation

Acme Retail's platform team has connected five clusters to `acme-hub`. Four are EKS clusters in account `444455556666`, reached through the AWS credential provider. The fifth, `partner-apac`, is run by a partner and reached with a kubeconfig. Before this, answering "which clusters are still on an old Kubernetes version?" meant logging in to five clusters with five sets of credentials. Now the hub keeps the answer current.

## What the team does

### 1. List the fleet

```shell
vela cluster spokes list
```

```console
NAME                NAMESPACE     STATUS      VERSION   PLATFORM   READY   NODES   CPU%   MEM%   MODE      AUTH
canary-us-west-2    vela-system   Connected   v1.33.1   eks        3       3       20     30     connect   provider:aws
partner-apac        vela-system   Connected   v1.33.1   gke        6       6       35     50     connect   kubeconfig
prod-eu-west-1      vela-system   Connected   v1.33.1   eks        10      10      40     55     connect   provider:aws
prod-us-east-1      vela-system   Connected   v1.33.1   eks        12      12      45     60     connect   provider:aws
staging-us-east-1   vela-system   Connected   v1.33.1   eks        4       4       25     35     connect   provider:aws
```

One line per cluster answers most questions. `READY` against `NODES` shows a node that is not ready. `CPU%` and `MEM%` are usage over allocatable, so `prod-us-east-1` at 60% memory is the cluster to watch before the holiday peak. `AUTH` shows how the hub reaches each spoke.

`-o wide` adds, in the same groups: the cloud's own view of the control plane, the probe latency and the time of the last probe (health); the region (what the cluster is); the allocatable CPU and memory and the time of the last inventory read (size and load); and the API endpoint (how the hub reaches it). The CPU and memory in use are not columns: `vela cluster spokes show` prints them with the total and the percent. `-A` lists every namespace, for teams that keep `SpokeCluster` objects outside `vela-system`.

### 2. Look into one cluster

```shell
vela cluster spokes show prod-us-east-1
```

```console
Name:       prod-us-east-1
Namespace:  vela-system
Mode:       connect
Auth:       provider:aws
Connection: Connected

Cluster Info:
  Cluster ID:         0a1b2c3d-0000-4000-8000-0000000000b2
  Kubernetes Version: v1.33.1
  Platform:           eks
  Region:             us-east-1
  Nodes:              12/12 ready
  Zones:              us-east-1a=4, us-east-1b=4, us-east-1c=4
  OS/Arch:            linux/amd64=12
  Kubelet:            v1.33.1=12
  Runtime:            containerd://2.0.0=12
  CPU:                96000m allocatable of 96, usage 43200m (45%)
  Memory:             384Gi allocatable of 400Gi, usage 230Gi (60%)
  Pods:               400 running, 1320 allocatable
  Endpoint:           https://A1B2C3D4E5F60718293A4B5C6D7E8F90.gr7.us-east-1.eks.amazonaws.com
  Latency:            10ms
  Last Synced:        2m

Cloud:
  Phase:              Ready
  Version:            1.33
  Observed:           2m ago
  Issues:             -
```

The zone counts show the nodes are spread evenly. The kubelet and runtime counts show whether a node group lags behind after an upgrade. The `Cloud` block is what EKS itself reports about the control plane, so an `Updating` phase or a cloud issue shows up here next to the inventory. `partner-apac` has no `Cloud` block, because the hub reaches it with a kubeconfig and asks no cloud about it.

### 3. Ask fleet-wide questions

`SpokeCluster` is an ordinary Kubernetes resource, so `kubectl` slices the fleet any way the team needs. The labels the team put on each `SpokeCluster` select a group, and custom columns pick the fields:

```shell
kubectl get spokeclusters -n vela-system -l environment=production \
  -o custom-columns=NAME:.metadata.name,VERSION:.status.clusterInfo.kubernetesVersion,REGION:.status.clusterInfo.region,PODS:.status.clusterInfo.pods.running,SYNCED:.status.clusterInfo.lastSyncedTime
```

The short name works too: `kubectl get spc -n vela-system` prints the same columns as the list above, with `AGE` in place of `NAMESPACE` and `AUTH`. Because the data lives in `status`, any tool that reads Kubernetes objects, from a GitOps dashboard to a weekly report script, can use it without new credentials.

### 4. Alert on it

vela-cluster-core exports the same facts as Prometheus metrics, labelled with the `SpokeCluster`'s namespace and name. Acme's observability team pages on `vela_cluster_connected == 0` for longer than five minutes, and graphs `vela_cluster_node_count` per cluster next to its traffic.

## What happens behind the list

By default, the hub probes each spoke every 30 seconds through Cluster Gateway, and reads its inventory at most every 5 minutes. Each `SpokeCluster` can change the first with `spec.probeIntervalSeconds`, and the chart value `clusterCore.inventoryInterval` changes the second for the hub; see [Chart values](../reference/chart-values.md#vela-cluster-core). The inventory read covers `/version`, the nodes, the running pods and, where metrics-server runs, the node metrics. The hub writes the result to `status.clusterInfo` on the `SpokeCluster`. The CLI and `kubectl` read that status from the hub's API server, so listing the fleet makes no call to any spoke and works even while a spoke is unreachable.

## Why it is safe

- **The hub only reads.** The spoke role the hub uses is read-only: it reads the API version, the `kube-system` namespace, and lists nodes, pods and node metrics. See [least privilege on the spoke](../operate/security.md#least-privilege-on-the-spoke).
- **No long-lived credentials for the EKS clusters.** The credential provider gets a short-lived token each time it is needed; the hub stores only the provider name and its config.
- **Stale data is visible.** `Last Synced` and `status.clusterInfo.lastSyncedTime` move only on a successful read, so a cluster that has gone quiet shows its age instead of looking current.

## Next

- [Monitoring and status](../operate/monitoring-and-status.md): every field, condition and metric behind this view.
- [CLI reference](../reference/cli.md): all flags of `vela cluster spokes`.
- [Onboard a cluster](./onboard-a-cluster.md): add a sixth cluster to the list.

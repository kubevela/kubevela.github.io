---
title: Upgrade
description: Upgrade Cluster Gateway with KubeVela or on its own, and what changed from 1.9.0-alpha.2 to 1.9.2.
---

The gateway stores nothing, so an upgrade is a rollout of the new image: cluster Secrets stay as they are, and the new pods read them as they start. Requests in flight on an old pod are cut off when it stops, so run more than one replica (see [High Availability](./high-availability.md)) if a watch or `exec` dropping mid-upgrade matters.

## With KubeVela

The vela-core chart pins the gateway's version, so upgrading KubeVela upgrades the gateway. [Versions](../reference/versions.md) lists which one each KubeVela release ships. If you set `multicluster.clusterGateway.image.tag` yourself, clear it or set it to the new version when you upgrade, or the old gateway keeps running beside the new controller.

```shell
helm get values kubevela --namespace vela-system | grep -A3 clusterGateway
```

## On its own

Upgrade from a checkout of the new release, setting `tag` to match:

```shell
git clone --depth 1 --branch v1.9.2 https://github.com/oam-dev/cluster-gateway.git
helm upgrade cluster-gateway ./cluster-gateway/charts/cluster-gateway \
  --namespace cluster-gateway --reuse-values \
  --set tag=v1.9.2 \
  --wait
kubectl wait --for=condition=Available apiservice/v1alpha1.cluster.core.oam.dev --timeout=2m
```

## 1.9.0-alpha.2 to 1.9.2

KubeVela 1.10.10 and 1.11.2 ship 1.9.2; earlier 1.10 and 1.11 patches (1.10.0 to 1.10.9, 1.11.0, 1.11.1) and KubeVela 1.9 run 1.9.0-alpha.2. Nothing changes for you: the API, the cluster Secret format and the gateway's flags are the same. 1.9.2 adds the `Dynamic` credential type, moves to Kubernetes 0.31 libraries and Go 1.23, and accepts the removed `APIPriorityAndFairness` gate instead of failing on it.

## Checking it

After any upgrade:

```shell
kubectl get apiservice v1alpha1.cluster.core.oam.dev
kubectl get clustergateways
kubectl get --raw /apis/cluster.core.oam.dev/v1alpha1/clustergateways/<cluster>/proxy/version
```

If the APIService isn't `True`, see [Troubleshooting](./troubleshooting.md#the-apiservice-isnt-available).

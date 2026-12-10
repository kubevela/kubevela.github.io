---
title: Manage SpokeClusters with GitOps
sidebar_label: GitOps
description: Keep SpokeCluster manifests in Git and let Flux or Argo CD apply them to the hub, with no secret material in Git for provider spokes.
---

import {StatusBadge} from '@site/src/components/ClusterInfra';

<StatusBadge status="available" />

Your fleet can live in Git. A `SpokeCluster` is an ordinary namespaced resource on the hub, so any GitOps tool that applies manifests to the hub can manage it: a pull request adds a cluster, a review approves it, and the merge connects it.

Acme Retail's platform team keeps one folder per hub:

```
fleet/
  clusters/acme-hub/
    aws-account-444455556666.yaml   # ConfigMap shared through configFrom
    prod-us-east-1.yaml             # SpokeCluster, credentialProvider
    prod-eu-west-1.yaml             # SpokeCluster, credentialProvider
    staging-us-east-1.yaml          # SpokeCluster, credentialProvider
    canary-us-west-2.yaml           # SpokeCluster, credentialProvider
    partner-apac.yaml               # SpokeCluster, kubeconfig
```

```mermaid
flowchart LR
    git["Git repository<br>fleet/clusters/acme-hub"] --> tool["Flux or Argo CD<br>on acme-hub"]
    tool -- applies --> spc["SpokeCluster objects<br>and ConfigMaps"]
    vault["Your secret manager"] -- creates --> sec["kubeconfig Secret<br>partner-apac-kubeconfig"]
    spc --> ctrl["vela-cluster-core"]
    sec --> ctrl
    ctrl --> gw["Gateway Secrets"]
```

## What goes in Git

**Provider spokes: everything.** A [credential provider](./credential-providers.md) `SpokeCluster` holds a config that names a role, an external ID and a cluster. It grants nothing by itself, so the whole manifest, its `configFrom` ConfigMap and its [per-spoke settings](./credential-providers.md#per-spoke-settings) annotations can be committed. No secret material is involved.

**Kubeconfig spokes: the SpokeCluster, not the Secret.** The kubeconfig Secret holds a credential for the spoke. Keep it out of Git and create it with the tool you already use for secrets. The order does not matter: if the `SpokeCluster` arrives first, the webhook admits it with a warning and the controller connects as soon as the Secret appears.

## Flux

```yaml
apiVersion: kustomize.toolkit.fluxcd.io/v1
kind: Kustomization
metadata:
  name: acme-fleet
  namespace: flux-system
spec:
  interval: 5m
  sourceRef:
    kind: GitRepository
    name: fleet
  path: ./clusters/acme-hub
  prune: true
  targetNamespace: vela-system
```

## Argo CD

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: acme-fleet
  namespace: argocd
spec:
  project: platform
  source:
    repoURL: https://git.example.com/acme-retail/fleet.git
    targetRevision: main
    path: clusters/acme-hub
  destination:
    server: https://kubernetes.default.svc
    namespace: vela-system
  syncPolicy:
    automated:
      prune: true
      selfHeal: true
```

## Things to plan for

* **Deleting from Git detaches the cluster.** With pruning on, removing a file deletes the `SpokeCluster`. With the default `deletionPolicy: detach`, the controller then removes the gateway Secret, and KubeVela can no longer reach that cluster. Set `deletionPolicy: orphan` on spokes you want to survive an accidental removal.
* **Names are unique across the hub.** The gateway Secret is keyed by name alone, so two folders cannot both define `prod-us-east-1`, even in different namespaces. The webhook refuses the second one.
* **Status stays on the hub.** Git holds the desired state; the controller writes `status`. Read it with `kubectl get spokeclusters -n vela-system` or `vela cluster spokes list`, see [Monitoring and status](../operate/monitoring-and-status.md).

The rest of the model is designed the same way. A `SpokeCluster` refers to its [ClusterBlueprint](../concepts/blueprints.md) with `blueprintRef`, a field in the same file, so changing what runs under a cluster becomes a pull request too. Blueprints are planned: connect mode accepts `blueprintRef` today but does not act on it, so a merged change to it takes effect only once dispatch is available.

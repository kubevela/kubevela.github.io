---
title: Health and Drift
sidebar_label: Health and drift
description: How health rolls up from resources to components, planes and the cluster, how observability providers feed it, and how drift from the blueprint is detected, compared, excused and remediated.
---

import {StatusBadge, HealthDrift} from '@site/src/components/ClusterInfra';

<StatusBadge status="planned" />

Two questions matter for every cluster in a fleet: is it healthy, and is it still what its blueprint says? Cluster Infrastructure answers both on the spoke, where the truth is, and lets the hub read the answer whenever it needs it.

<HealthDrift />

:::tip Available today
Connect mode already reports each spoke's connection, conditions and inventory: Kubernetes version, nodes, CPU, memory and pods. See [Monitoring and status](../operate/monitoring-and-status.md).
:::

## The health hierarchy

Health rolls up through four levels, and you can drill down through them to find the cause:

```mermaid
flowchart TB
    c["Cluster prod-us-east-1<br/>Degraded: 1 of 4 planes"]
    c --> n["networking: Healthy"]
    c --> s["security: Degraded<br/>1 of 3 components"]
    c --> o["observability: Healthy"]
    c --> a["aws-foundation: Healthy"]
    s --> g["gatekeeper: Healthy"]
    s --> cm["cert-manager: Unhealthy<br/>renewal errors above 5%"]
    s --> es["external-secrets: Healthy"]
    cm --> d1["Deployment cert-manager 3/3"]
    cm --> d2["Deployment cert-manager-webhook 1/1"]
```

- **Resources** report Kubernetes readiness.
- **Components** combine their resources with their own health checks.
- **Planes** aggregate their components.
- **The cluster** aggregates its planes.

At Acme Retail, every Deployment of cert-manager is ready, yet certificate renewals are failing. A readiness check alone would call that healthy. The component's functional check catches it, the security plane turns `Degraded`, and so does `prod-us-east-1`. The security team sees which component to look at.

Health is local truth on the spoke `Cluster`. The hub pulls a summary onto `SpokeCluster.status.health` when it needs one, for example to decide whether a rollout wave may continue.

## Health checks

Each component in a plane can declare checks of several kinds:

| Type | Checks |
| --- | --- |
| `kubernetes` | A condition on a resource, such as a Deployment being `Available` |
| `metrics` | A query against an observability provider, with a threshold and a duration |
| `http` | An endpoint answering with an expected status |
| `cue` | A KubeVela health policy written in CUE |

The plane then says how to aggregate them: all components healthy, any, a majority, or a weighted score with a threshold. A grace period keeps a brief blip from marking a plane unhealthy.

:::info Design preview
This fragment of a `ClusterPlane` spec shows the planned API. Field names may change before release.
:::

```yaml
# ClusterPlane.spec (fragment)
components:
  - name: ingress-nginx
    type: helm-release
    healthChecks:
      - name: deployment-ready
        type: kubernetes
        kubernetes:
          resourceRef:
            apiVersion: apps/v1
            kind: Deployment
            name: ingress-nginx-controller
            namespace: ingress-nginx
          condition: {type: Available, status: "True"}
      - name: error-rate-slo
        type: metrics
        metrics:
          providerRef: {name: acme-prometheus}
          query: sum(rate(nginx_ingress_controller_requests{status=~"5.."}[5m])) / sum(rate(nginx_ingress_controller_requests[5m])) * 100
          threshold: {operator: "<", value: 1}
          for: 5m
health:
  aggregation: {strategy: all}
  gracePeriod: 2m
```

## Observability providers

Metric checks and rollout analysis run against an `ObservabilityProvider`, an instance of an `ObservabilityProviderDefinition`. Definitions describe how to connect and query a backend, such as Prometheus, Datadog, New Relic, Dynatrace or CloudWatch, and can ship built-in metrics like an error rate. Acme's observability team registers `acme-prometheus` once, and every plane and rollout strategy can use it.

## Drift

Drift is any difference between what a cluster runs and what its blueprint says: a replica count changed by hand, a ConfigMap key deleted, a memory limit edited by another controller. The spoke records it in `Cluster.status.drift`, and the hub keeps a `ClusterDriftReport` per check, broken down by plane, component, resource and field.

```shell
vela cluster drift prod-eu-west-1
```

```console
Cluster:   prod-eu-west-1
Blueprint: production-standard-v2.3.0
Status:    Drift detected in 1 of 4 planes

networking / ingress-nginx
  Deployment/ingress-nginx-controller   spec.replicas   expected 3, actual 2
```

### What-if comparison

The same command compares a cluster against any blueprint as well as its own. Before a rollout, `vela cluster drift --all --blueprint production-standard-v2.4.0` shows which clusters already comply and what would change on each of the others, which tells you how big the rollout is.

### Exceptions

Some differences are intended. Acme runs fewer ingress replicas in `prod-eu-west-1` to save cost. A `ClusterDriftException` records the field, the reason, who approved it and, optionally, when the exception expires, so it stops raising alerts without being forgotten.

:::info Design preview
This manifest shows the planned API. Field names may change before release.
:::

```yaml
apiVersion: core.oam.dev/v1beta1
kind: ClusterDriftException
metadata:
  name: prod-eu-west-1-ingress-replicas
  namespace: vela-system
spec:
  clusterRef:
    kind: SpokeCluster
    name: prod-eu-west-1
  exceptions:
    - resource:
        apiVersion: apps/v1
        kind: Deployment
        name: ingress-nginx-controller
        namespace: ingress-nginx
      fields:
        - path: spec.replicas
          reason: Reduced for cost in the EU region
          approvedBy: platform-team
          expiresAt: "2026-12-31T00:00:00Z"
```

### Remediation

When drift is not intended, there are three ways out:

- **Remediate.** `vela cluster remediate prod-eu-west-1` restores the blueprint's values. `--dry-run` shows what would change first.
- **Accept.** `vela cluster drift accept` turns the difference into an exception.
- **Update the blueprint.** If the cluster is right and the blueprint is wrong, publish a new blueprint revision instead.

## Next

- [Rollouts](./rollouts.md): how health gates each wave.
- [Cluster](./cluster.md): where health and drift are recorded.
- [Monitoring and status](../operate/monitoring-and-status.md): what connect mode reports today.

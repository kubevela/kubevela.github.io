---
title: Definitions
sidebar_label: Definitions
description: Cluster infrastructure is built from the same KubeVela definitions as applications. The definition.oam.dev/scope marker, the built-in component, trait, policy and workflow step types, reuse of the CUE engine and workflow, and how this relates to Application.
---

import {StatusBadge, PlaneCompose} from '@site/src/components/ClusterInfra';

<StatusBadge status="planned" />

If you have written a KubeVela `ComponentDefinition`, you already know how to extend Cluster Infrastructure. Planes are built from four of the definition kinds applications use: components, traits, policies and workflow steps. Other kinds, such as `SourceDefinition`, are not part of the plane design. Planes use the same CUE, the same CRDs and the same `vela def` commands. One marker says which definitions are for infrastructure.

<PlaneCompose />

## One definition system, one marker

A definition carries `definition.oam.dev/scope`, as both a label (so controllers can filter on it) and an annotation (so `kubectl describe` shows it):

| Value | Used by |
| --- | --- |
| `application` | Applications. The default when the marker is absent, so every existing definition keeps working. |
| `cluster` | Planes and blueprints. |
| `both` | Both. |

:::info Design preview
This manifest shows the planned API. Field names may change before release.
:::

```yaml
apiVersion: core.oam.dev/v1beta1
kind: ComponentDefinition
metadata:
  name: helm-release
  namespace: vela-system
  labels:
    definition.oam.dev/scope: cluster
  annotations:
    definition.oam.dev/scope: cluster
    definition.oam.dev/description: Deploy a Helm chart as a plane component
spec:
  workload:
    type: autodetect
  schematic:
    cue:
      template: |
        output: {
          apiVersion: "helm.toolkit.fluxcd.io/v2beta1"
          kind:       "HelmRelease"
          metadata: name: context.name
          spec: chart: spec: {
            chart:   parameter.chart
            version: parameter.version
          }
        }
        parameter: {
          chart:   string
          version: string
        }
```

Infrastructure definitions live only in `vela-system`. A plane looks its types up there and accepts only definitions marked `cluster` or `both`. Naming an application-only definition is an error that says so. Infrastructure definitions use names of their own, such as `helm-release` next to the application-level `helm`, so the two never collide.

## Built-in types

Cluster Infrastructure ships a set of definitions that cover most planes:

| Kind | Examples | What they do |
| --- | --- | --- |
| Component | `helm-release`, `kustomization`, `k8s-objects` | Install charts, Kustomize overlays and plain manifests on the spoke |
| Component | `terraform-module`, `crossplane-resource` | Wrap cloud infrastructure for the Terraform controller or Crossplane, such as Acme's `aws-foundation` VPC and node pools |
| Trait | `resource-quota`, `namespace-labels` | Add quotas and labels to a component's namespace |
| Policy | `apply-order`, `health-check` | Order components and configure plane health |
| Workflow step | `apply-plane`, `validate-plane`, `suspend` | Apply a plane, check it, or pause for time or approval |

Each one delegates to the tool that does the work. `terraform-module` hands a module to the Terraform controller, which runs Terraform; `crossplane-resource` hands a resource to Crossplane, which calls the cloud. KubeVela renders, orders and watches.

Acme's platform team, for example, can add a `scope: cluster` component type for the observability team's log shipper, and the observability team uses it in its plane, without any change to KubeVela.

## What carries over unchanged

Because infrastructure reuses the existing definition CRDs, everything built around them works as it is:

- **The CUE engine.** The same `spec.schematic.cue.template`, the same parameter schema generation, the same `context` values.
- **Tooling.** `vela def list`, `vela def get` and the defkit Go SDK work on infrastructure definitions.
- **Revisions.** `DefinitionRevision` tracks infrastructure definitions exactly as it tracks application ones.
- **RBAC.** Who may create or change definitions is decided by the same roles as today.

A few `TraitDefinition` fields only make sense for application workloads, such as `podDisruptive`, `manageWorkload`, `controlPlaneOnly` and `stage`. A `scope: cluster` trait that sets them is refused. `appliesToWorkloads` and `conflictsWith` keep their meaning.

## Workflows and policies

Planes and blueprints run on the KubeVela workflow engine. Without an explicit workflow, one deploy step is generated per component or plane and ordered by `dependsOn`. With one, the usual building blocks are there, plus plane-level steps:

:::info Design preview
This manifest shows the planned API. Field names may change before release.
:::

```yaml
workflow:
  steps:
    - name: deploy-networking
      type: apply-plane
      properties: {plane: networking, waitForHealthy: true, timeout: 10m}
    - name: validate-networking
      type: validate-plane
      properties:
        plane: networking
        checks:
          - type: pods-ready
            namespace: ingress-nginx
    - name: production-approval
      type: suspend
      if: context.clusters[0].labels.environment == "production"
      properties:
        message: Approve the networking change for production
    - name: deploy-remaining
      type: step-group
      subSteps:
        - name: security
          type: apply-plane
          properties: {plane: security}
        - name: observability
          type: apply-plane
          properties: {plane: observability}
```

Conditions, approvals, step groups and parallel steps behave as they do in an `Application` workflow.

## How this relates to Application

`Application` stays the way to deploy workloads, and application-scoped infrastructure such as a database or a queue still belongs in an `Application`. Planes manage what sits under every workload on a cluster: the CNI, ingress, policy engines, the metrics stack.

```mermaid
flowchart TB
    subgraph defs["Definitions in vela-system"]
        appdefs["scope: application<br/>webservice, helm, ..."]
        infradefs["scope: cluster<br/>helm-release, terraform-module, ..."]
    end
    appdefs --> app["Application<br/>payments API in team-payments"]
    infradefs --> plane["ClusterPlane<br/>networking, security, observability"]
    plane --> spoke["Spoke cluster"]
    app --> spoke
```

When spokes run Applications of their own, a plane, `vela-runtime`, delivers the KubeVela application runtime and its definitions. The runtime is then declared, versioned and rolled out like every other plane.

## Next

- [Planes](./planes.md): where components, traits and workflows come together.
- [Blueprints](./blueprints.md): blueprint-level policies and workflows.
- [Why Cluster Infrastructure](../overview/why.md): what KubeVela orchestrates and what it delegates.

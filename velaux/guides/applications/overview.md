---
title: The Application Page
description: Find your way around an application in VelaUX, from its tabs and environments to its status, dependencies, policies and graphs.
---

Everything about one application sits on one page: what it's made of, where it's deployed, how each environment is doing, and why. This page is a map of it. For the tasks themselves (deploying, editing a workflow, rolling back, recycling) see [UI Console Operations](operations.md).

Open an application from **Applications** in the sidebar, or press <kbd>Cmd</kbd>+<kbd>K</kbd> (<kbd>Ctrl</kbd>+<kbd>K</kbd> off macOS) and type its name.

![The Payments application on its Overview tab: the header with its Healthy badge and Deploy, the one row of tabs grouped under Configure and Deploy, and the summary below](../../resources/velaux-applications-page.png)

## The header

The header names the application, with its project in the breadcrumb above and **Deploy** on the right. Beside the name, badges say what you need to know at a glance, followed by how many of its components are healthy:

| Badge | Means |
| --- | --- |
| Health (**Healthy**, **Unhealthy** and so on) | The worst health across the application's environments. |
| **Paused** | Reconciliation is paused in at least one environment; hover to see which. See [Reconciliation](reconciliation.md). |
| **Changed outside VelaUX** | The Application in the cluster was changed after its last deploy from VelaUX, and the change isn't rolled out. Hover to see where. Deploy from VelaUX to roll out what VelaUX holds. |
| **Read-only** | The application belongs to an addon. Change it from the Addons page; the edit and add buttons are hidden here. |
| **Synced from cluster** | The application is managed as an Application in the cluster, created with `vela` or `kubectl`, and VelaUX picks up its changes. Deploying from VelaUX makes VelaUX its source of truth. |

## The tabs

The tabs run in one row, in the order you'd build an application up: what it reads, what it runs, its rules and what starts it, then how it's delivered and where.

| Tab | Group | Shows |
| --- | --- | --- |
| **Overview** | | A summary: the description, project, when it was created and updated, its labels, counts of environments, targets, components, workflows and revisions, and each environment with its health. |
| **Sources** | Configure | The data the application reads when it deploys, as `$(source.<name>)`. Needs KubeVela 1.12; see [Application Sources](sources.md). |
| **Components** | Configure | What the application runs, and the traits on each. |
| **Policies** | Configure | Where it deploys, what it overrides there, and the policies applied to it from outside. |
| **Triggers** | Configure | Webhooks that start a workflow from outside VelaUX. |
| **Workflows** | Deploy | Each environment's workflow. |
| **Environments** | Deploy | The environments the application is bound to, with their health, components, workflow and targets. Open one for its live views. |
| **Revisions** | Deploy | Every deploy, to inspect, compare or roll back to. |

The counts on **Overview** are links to their tabs, and so is each environment in its list.

### Add and edit in a modal

Each **Configure** tab has a **+** beside its name. Click it to add a source, component, policy or trigger straight away, in a modal over the page, without leaving where you are. The tab's own **New** button does the same.

Every row has its actions as icon buttons at its end: **Edit** opens the same modal with the row's values, **Delete** removes it after asking. Click a row's name, or the arrow before it, to expand it in place for its properties and status.

![A component's edit modal open over the Components tab, with its type, version, name, alias and Depends On, and the start of its properties](../../resources/velaux-applications-modal.png)

## Components and their dependencies

The **Components** tab lists one row per component:

| Column | Shows |
| --- | --- |
| **Name** | The component, with its type. |
| **Health** | Each environment it's deployed to, with a dot coloured by its health there. Hover for the message. |
| **Traits** | Each trait, by type. Click one to edit it, or **+** to add one. |
| **Depends on** | What the component waits for before it deploys. |

**Depends on** shows two kinds of dependency:

- **Written**: the components in its `dependsOn`, and those whose outputs its `inputs` read.
- **Inferred**: a component its properties read with an expression, such as `$(component.db.output.metadata.name)`. These are marked with a link icon, and hover says what reads it and where. A read of a component in the same cluster and namespace orders the deploy after it, as `dependsOn` would; one that names another cluster or namespace is left to the workflow to order. See the [Expression Editor](expressions.md).

`dependsOn` always shows. The rest come from the Application's status, which KubeVela reports from 1.12.

When you set **Depends On** in a component's modal, the picker leaves out any component that already depends on this one, directly or through others, since choosing it would make a cycle. A component this one already reads through an expression is marked **inferred**: picking it only writes the order down.

![The Components tab of an application with three components: worker depends on api, written in dependsOn, and api depends on db, inferred from an expression and marked with a link icon](../../resources/velaux-applications-components.png)

## Policies, including the ones applied from outside

The **Policies** tab lists the application's own policies, then the policies its environments received from outside it, such as global policies set by your platform team:

| Column | Shows |
| --- | --- |
| **Name** | The policy, with its type. A policy from outside is tagged **Global**. |
| **Scope** | How KubeVela applies it. Hover the tag for what it means. |
| **Environment** | Where it applies. |
| **State** | How it fared on the last render: **Applied**, **Skipped** (it rendered as not enabled), or **Failed**. Hover for the reason. |

The scopes are:

| Scope | KubeVela |
| --- | --- |
| **Builtin** | Consumes the policy directly. |
| **Workload** | Renders it with the application's components. |
| **Application** | Applies it to the Application as a whole, before it renders. |

A global policy has no properties to edit here: it's managed outside the application, and expanding it says where it came from. KubeVela reports which application-scoped policies were applied, and their state, from 1.11.

## Redirected types

Your platform team can ship a definition that replaces an older one, such as `webservice-v2` declaring that it replaces `webservice`. Once `webservice` is gone, KubeVela renders an application that still says `webservice` with `webservice-v2`, and the application keeps running. VelaUX shows where that's happening, so you can finish the move when it suits you:

| Where | What you see |
| --- | --- |
| **The row** | A **redirected to webservice-v2** tag beside the type, linking to the new definition. When environments differ, it says which ones. |
| **The edit modal** | The new definition's form, with a note saying the type is redirected. Your properties stay as you wrote them. |
| **Use webservice-v2** | Names the new definition in the application in place of the old one, keeping its properties. It goes out with your next deploy. |

This covers components, traits, policies, workflow steps and sources. A redirect is working as intended, so it doesn't change the application's health. The one exception is a redirect your application isn't permitted to follow, when KubeVela's definition permissions are on: the tag then reads **not permitted** in red, there's no **Use**, and the deploy is refused with KubeVela's reason.

![The Components tab of an application whose component type docs-web is tagged redirected to docs-web-v2 and whose trait docs-labels is tagged redirected to docs-labels-v2, each with a Use link](../../resources/velaux-applications-redirected.png)

![The edit modal of the web component, typed docs-web, showing docs-web-v2's form with the note that no definition is named docs-web, so KubeVela renders it with docs-web-v2](../../resources/velaux-applications-redirected-form.png)

## An environment's live views

Open an environment from the **Environments** tab, or from the Overview. The environment bar along the top holds everything about that environment in one place:

- **All Environments** to go back, the environment's name, its health, and the Application's phase. **Paused** shows here too when reconciliation is paused.
- One row of views: **Overview**, **Resource Graph**, **Application Graph**, **Instances**, **Logs**, **Workflow** and **YAML**.
- The view's filters, such as **Target** and **Component**, and its actions: **Diff** when the running Application differs from VelaUX's, refresh, **Service Endpoint**, **Pause** or **Resume**, and **Recycle**.

The status reloads itself while you watch, and says when it last did.

![The Production environment's bar: All Environments, its Healthy health and Running phase, the Target and Component filters, the row of views, when it last updated, and the refresh, Pause and Recycle actions](../../resources/velaux-applications-environment-bar.png)

**YAML** shows the environment's Application as YAML: **Running** is the one in the cluster, **Next deploy** the one a deploy from here would apply. Copy either with the button beside them.

[UI Console Operations](operations.md#check-the-application-in-an-environment) covers **Instances**, **Logs** and **Workflow**. The rest is below.

### The Overview view

The environment's **Overview** has, top to bottom:

- **Reconciliation**: whether the controller is reconciling it, how often it resyncs, and any workflow restart. See [Reconciliation](reconciliation.md).
- **Component Status**: each component with its cluster, health, traits and message.
- **Sources**: each source the Application read, when it has any.
- **Applied Resources**: every Kubernetes object the Application applied, and where.
- **Conditions**: the Application's own conditions.

Two things in **Component Status** are worth knowing:

- **Status details.** A component or trait definition can report details of its own, such as a replica count or an endpoint (`status.details`). A component row with details expands to show them, under the component and each trait. The graphs show them on hover too.
- **Pending traits.** A trait that waits for its workload to be healthy before it applies shows as pending, with *Pending: waits for the workload to be healthy* on hover, rather than as failed.

KubeVela reports status details and pending traits from 1.11.

## The graphs

Both graphs draw the environment as it runs. Hover any node for its status, message and details, and use the zoom buttons to fit a large one.

### The resource graph

**Resource Graph** draws every object the Application applied, under the objects that own it, so you can follow an Application down to its pods. Each object names the component, and the trait where a trait made it, that applied it, with their health on that cluster.

For a kind KubeVela has no health check of its own for, VelaUX reads its health with [kstatus](https://github.com/kubernetes-sigs/cli-utils/blob/master/pkg/kstatus/README.md), which reads the standard status fields and conditions most controllers set. Hover such an object and its health carries a small circled **k**; hover the **k** for a link to kstatus.

![The resource graph of an environment, from the application through its cluster to each object and the objects they own, labelled with the component and trait that made them; the hover on a ConfigMap shows Healthy with the circled k](../../resources/velaux-applications-resource-graph.png)

### The application graph

**Application Graph** draws the application one level up: its components and its sources, with what passes between them. A marker sits on each link, with a count of the values that pass along it; hover it for each value, what read it and which property received it.

| Link | What passes |
| --- | --- |
| **Source values** | Values a component or trait read from a source, as `$(source.<name>)`. The values KubeVela recorded are shown. |
| **Expressions** | Values a component's properties read from another component, as `$(component.<name>)`. |
| **Outputs to inputs** | A component's `outputs`, read by another's `inputs`. |
| **Order only** | A `dependsOn` with no data: the reader waits for the other to be healthy. |

Readers that aren't components on the graph, such as a workflow step or a policy, are listed on the source's hover instead.

![The application graph with two sources, three components and a marker on each link; the hover on one lists the source value it passes and the property that receives it](../../resources/velaux-applications-application-graph.png)

## What needs which KubeVela

| Feature | Needs KubeVela |
| --- | --- |
| The tabs, the environment bar, modals, `dependsOn`, both graphs | 1.10 |
| Status details, pending traits, applied policies and their state | 1.11 |
| Resync interval and workflow restart | 1.11. See [Reconciliation](reconciliation.md). |
| Sources, dependencies from `inputs` and expressions, and source and expression flows on the graph | 1.12 |
| Redirected types | 1.12 |

On an older KubeVela the field isn't in the Application's status, so the part that shows it is simply empty. See [Versions](../../reference/versions.md).

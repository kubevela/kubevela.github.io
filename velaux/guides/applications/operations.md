---
title: UI Console Operations
description: Create, deploy, check, roll back, recycle and remove an application in VelaUX.
---

This page walks through an application's life in VelaUX: create it, add components and traits, bind environments, deploy, check how it's running, roll it back, and clean it up. For a tour of the application page itself (its tabs, the environment bar, the graphs and status details) see [The Application Page](overview.md).

## Create the application

Open **Applications** and click **New Application**. One form sets who owns the application, where it deploys, and how it's kept:

| Field | What it sets |
| --- | --- |
| **Name** | The application's name: lower-case letters, digits and hyphens. |
| **Alias**, **Description** | A display name and a note, shown in VelaUX only. |
| **Project** | The project that owns the application. Fixed when you start from a project's own page. |
| **Environment** | One or more environments to deploy to. A project with only one environment has it picked for you. You can add more later. |
| **Expressions** | Lets properties read sources, context and other components with `$( )`. See the [Expression Editor](expressions.md). |
| **Workflow mode** | **Step by step** or **DAG**, for the workflows VelaUX makes for each environment. You can change it per workflow later. |
| **Start paused** | Deploys the application but leaves the controller from reconciling it until you resume. See [Reconciliation](reconciliation.md). |
| **Resync interval** | How often the controller reconciles it, such as `5m`. Empty means the controller's default. Shown only when VelaUX finds KubeVela 1.11 or later. |
| **Labels**, **Annotations** | Metadata for the Application. |

Click **Create**. VelaUX saves the application with no components yet and opens its page. Nothing is deployed until you deploy it.

![The New Application form filled in for docs-ops in the Shop project with the Production environment, and the Settings section below with Expressions, Workflow mode and Start paused](../../resources/velaux-operations-new-application.png)

## Add components and traits

An application runs any number of components. Open the **Components** tab and click **New Component**, or the **+** beside the tab's name, to add one in a modal:

- Pick its **Type**, such as `webservice` for a container service or `helm` for a chart. The types on offer are the ones the project may use. **Version** picks a version of that type; pinning one is recommended, so a new version of the type doesn't change the component under you. If the type you want isn't listed, **Go to enable addon** opens the Addons page.
- Give it a **Name**, and optionally an **Alias** and **Description**. VelaUX starts the name with the application's, so `web` in `docs-ops` becomes `docs-ops-web`.
- Set **Depends On** if it must wait for another component.
- Fill in its properties. VelaUX builds the form from the component type, so a `webservice` asks for an image and ports, and a `helm` component asks for a chart.

![The New Component modal with the webapp type, its latest version picked and the pinning hint, the name prefixed with docs-ops-, an alias and a description, and the start of the Deployment Properties](../../resources/velaux-operations-new-component.png)

To attach a trait, click the **+** in the component's **Traits** column. The **Add Trait** modal asks for the trait's type and its properties, for example `gateway` to give the component a domain. Click a trait to edit it.

The other **Configure** tabs work the same way: **Sources** for the data the application reads ([Application Sources](sources.md)), **Policies** for where it deploys and what it overrides there, and **Triggers** for webhooks that start a workflow from outside VelaUX, such as a CI job. [The Application Page](overview.md#the-tabs) describes each one.

## Bind environments {#bind-environments}

The **Environments** tab, under **Deploy**, lists the environments the application is bound to, with their health, components, workflow and targets. To deploy somewhere new, click **Add Environment**, pick an **Environment** (or create one with **New Environment**) and click **Bind**.

![The Bind Environment dialog with the Staging environment picked and the New Environment link](../../resources/velaux-operations-bind-environment.png)

VelaUX makes a workflow for each environment you bind, so the application is ready to deploy there straight away. If the environment was bound before and you kept its workflow when you removed it, VelaUX uses that one again.

## Deploy the application {#deploy-application}

Click **Deploy** at the top right of the application's page. It opens **Select Workflow**: pick the **Environment**, which shows its **Status**, and, where it has more than one, the workflow to run, then click **Deploy**. **DryRun** shows what would be applied without applying it, with **Review the result** for the detail. **Enable Canary Rollout** makes a canary copy of the chosen workflow and opens it in the studio for you to adjust.

![The Select Workflow dialog with the docs-staging environment, its status Undeployed, Enable Canary Rollout, and Staging Workflow chosen, with DryRun and Deploy](../../resources/velaux-operations-select-workflow.png)

An environment that has never been deployed says **Not Deploy** on its views, with a **Deploy** button that runs that environment's workflow straight away.

Either way, VelaUX opens the environment's **Workflow** view on the new run. Each step shows its status, and a step that fails says why. A `suspend` step waits for you: **Approve** carries on, **Terminate** stops the run, and **Rollback** goes back to the last revision that was ready. [Workflow Studio](../delivery/workflow-studio.md#follow-a-run) covers the run view in full.

VelaUX asks before a deploy in two cases:

- Reconciliation is paused in that environment: the deploy is written but doesn't roll out until you resume. See [Reconciliation](reconciliation.md).
- The application was applied outside VelaUX: deploying from VelaUX makes it the source of truth from then on.

You can deploy again at any time. If a workflow is still running, VelaUX asks whether to force a restart.

## Edit a workflow

Each environment deploys with its own workflow. The **Workflows** tab, under **Deploy**, lists them with their environment, mode and step count. Click **Edit** on one, or **Launch Workflow Studio** on an environment's **Workflow** view, to open it in the studio.

There you add steps with the **+** on each card, set **Steps run** to **In order** or **In parallel** in **Settings**, and click **Save**. [Workflow Studio](../delivery/workflow-studio.md) covers it all. The changed workflow runs on the next deploy.

## Check the application in an environment {#check-the-application-in-an-environment}

Open an environment from the **Environments** tab. The environment bar holds seven views:

| View | Shows |
| --- | --- |
| **Overview** | Reconciliation, each component's health, cluster and traits, the sources read, the **Applied Resources** and the Application's **Conditions**. |
| **Resource Graph** | Every object the Application applied, under the objects that own it. |
| **Application Graph** | The components and sources, and what passes between them. |
| **Instances** | The pods, with their target, component, status, revision, workload type and node. |
| **Logs** | A container's logs. See [View application logs](#view-application-logs). |
| **Workflow** | The workflow runs in this environment. Pick an earlier run from the list. |
| **YAML** | The Application in the cluster (**Running**) and the one a deploy would apply (**Next deploy**). |

[The Application Page](overview.md#an-environments-live-views) explains **Overview**, both graphs and **YAML**.

On **Instances**, filter by **Target** or **Component** in the environment bar. Expand a pod for its containers and events; each container has a **Log** action, and a **Console Shell** action that opens it in the [Cloud Shell](cloud-shell.md). A cloud resource shows instead as **Instances of the cloud service**, with a **Console** link to the cloud provider.

![The Instances view with one pod expanded to its container, with the Log and Console Shell actions, and its events](../../resources/velaux-operations-instances.png)

From the command line, `vela status <app_name> -n <namespace> --tree` lists the same resources.

### View application logs {#view-application-logs}

Open the **Logs** view and pick the **Component**, **Pod** and **Container**. The logs refresh every 5 seconds while **Auto-refresh(every5 s.)** is ticked. Tick **Show timestamps** if your logs don't carry their own, and the menu beside it has **Show previous logs** for a container that restarted. The download button saves what's shown.

![The Logs view with the Web component, its pod and container picked, Show timestamps unticked, Auto-refresh ticked, and the download button and menu beside them](../../resources/velaux-operations-logs.png)

From the command line:

```bash
vela logs <app_name> -n <namespace>
```

### Get the service endpoint {#get-the-service-endpoint}

When a component exposes a service, **Service Endpoint** appears among the environment bar's actions on the **Overview**, graph, **Instances** and **Workflow** views. Open it for the addresses: an outside address is a link, and an address only reachable inside the cluster is marked `(Inner)` with a copy button.

![The Service Endpoint menu open on the Resource Graph view, with the outside address http://docs-ops.localhost and an inner address marked (Inner) with a copy button](../../resources/velaux-operations-service-endpoint.png)

There are two common ways to expose a component:

- On a `webservice` component, set **ExposeType** to `LoadBalancer` or `NodePort`, and turn on **Expose** for the ports to publish.

  ![webservice](../../resources/webservice-port.jpg)

- Add a `gateway` trait with the routes under **Http** (for example `/` to port `80`) and, under **Advanced Parameters**, a **Domain**. **Class** defaults to `nginx`: set it to the ingress class your cluster runs, such as `traefik` on k3s. It works on `webservice`, `worker` and `task` components, for HTTP and HTTPS, and needs an ingress controller in the cluster. Point your DNS for the domain at the cluster's gateway.

  ![The Add Trait modal with a gateway trait aliased HTTP Route, the domain docs-ops.localhost, an Http route to port 80, and Class set to nginx](../../resources/velaux-operations-gateway-trait.png)

Other component types expose services their own way; a Helm chart, for example, does it through its values.

## Roll back to a revision

Every deploy records a revision. The **Revisions** tab, under **Deploy**, lists them with their deploy user, status, trigger type, publish time and environment. Filter by **Environment** or **Status** at the top.

![The Revisions tab with three revisions and the Diff menu open on one, offering Diff With Deployed Application and Diff With Latest Configuration](../../resources/velaux-operations-revisions.png)

Each revision has three icon buttons at the end of its row:

- **Detail** shows the configuration it deployed, with **Copy** to take it away.
- **Diff** compares it with **Diff With Deployed Application** (what runs in the cluster) or **Diff With Latest Configuration** (what VelaUX holds now).
- **Rollback**, on a revision that completed or was terminated, deploys that revision's configuration to its environment again and opens the workflow run so you can follow it. Rolling back to a terminated revision asks you to confirm first.

When the deploy came from a CI system through a trigger, the revision also shows the commit, branch and user it came from.

## Recycle an environment

Recycle deletes every resource the application created in that environment. Back up any data you need first; it can't be undone.

Open the environment, click **Recycle** in the environment bar and confirm. The environment stays bound, so you can deploy there again later. If the application is synchronizing from the cluster rather than created in VelaUX, recycling deletes the application too, and the confirmation says so.

## Remove an environment

Once an environment isn't deployed, **Delete** takes the place of **Recycle** in its environment bar. It opens **Remove the environment**, which lists the workflow steps and policies kept for that environment. Leave **Keep them for when the environment is added back** ticked to have them back when you bind it again, or untick it to remove them too. Click **Remove**.

## Remove the application

VelaUX refuses to remove an application that is still deployed anywhere, so recycle every environment first. Then open the **Overview** tab, click **Remove** beside **Edit**, and confirm.

![The Overview tab with the About card's Edit and Remove buttons, above the application's counts and its environments](../../resources/velaux-operations-remove.png)

An application that belongs to an addon is read-only here: change or remove it from the Addons page.

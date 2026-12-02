---
title: Workflow Studio
description: Build an application's or pipeline's workflow as a graph of step cards, share workflows between applications, repeat steps over a list with loops, and follow every run.
---

import LoopRun from '@site/src/components/VelauxDocs/LoopRun';

A workflow is the order an application's deploy happens in: deploy here, wait for an approval, deploy there, tell someone. In VelaUX you build it in the **Workflow Studio**, where each step is a card and the cards are laid out by what they wait on, so the picture is the order. The same cards show each run as it happens, with the status on every step and an **Approve** button on the one that's waiting for you.

This page covers the studio and the run view, workflows shared between applications, and loops, which run a step once per item in a list.

![The Workflow Studio with steps in parallel: a deploy step, a Checks group of two steps, a Sign-off step with its tools and + showing, and a loop over three regions](../../resources/velaux-workflow-studio-studio.png)

## Open the studio

Each environment of an application deploys with its own workflow.

- The application's **Workflows** tab, under **Deploy**, lists them: one per environment, with its mode and step count. Click **Edit** on one.
- Or open an environment's **Workflow** view and click **Launch Workflow Studio**.

The toolbar shows the environment's **Available Targets**, a **VISUAL** and **YAML** switch, **More** (with **Canary Rollout Setting**), **Settings** with a one-line summary of how the workflow runs, and **Save**. Nothing you change is kept until you click **Save**, and leaving with changes asks first. A saved workflow runs on the next deploy.

[Pipelines](#pipelines) use the same studio.

## Add steps

At the bottom of the graph, **Add** adds a step at the end. On each card, the **+** adds one after it, two ways:

| Click | Adds | Preview |
| --- | --- | --- |
| The arrow (**Add inline**) | A step that runs after this one, before whatever followed it. | **Runs after this step**, or **Runs before what followed** |
| The fork (**Add a branch**) | A step beside what follows, that nothing waits on. Only when steps run in parallel. | **Runs alongside, nothing waits on it** |

Hover either one to pick a **Step**, a **Group** or a **Loop** instead, with a preview of where it will land.

Adding opens a short wizard, a stage at a time:

1. **Type**: pick the step type, by category or with **Search step types**. Skipped when only one type is on offer.
2. **Details**: **Name**, **Alias** and **Description**. A group also asks **How the steps in this group run**.
3. **Items**, for a loop only. See [Loops](#loops).
4. **Properties**: the step type's form. In an application, values here can be [`$( )` expressions](../applications/expressions.md) reading other steps' outputs, the application's sources and the context.

**Cancel** at any stage adds nothing.

![The Add Step wizard on its Type stage, with Search step types and the step types grouped under Process Control and Application Delivery](../../resources/velaux-workflow-studio-add.png)

Click a card to change it: its properties, and under **Advanced Configs** its **Inputs**, **Outputs**, **If**, **Timeout** and **DependsOn**. **If** takes CUE, such as `status.<step>.succeeded`, or one whole `$( )` expression, which must give a bool. Hover a card for its tools: **Move earlier** and **Move later** (steps in order only), **Repeat this once per item**, and **Delete**.

## Order the steps

**Settings** opens **Workflow settings**, where **Steps run** chooses the order:

| Steps run | KubeVela mode | Order |
| --- | --- | --- |
| **In order** | `StepByStep` | One after another, as the cards are laid out. |
| **In parallel** | `DAG` | Each step as soon as what it waits on is done. Steps with nothing to wait on start together. |

**Steps in groups run** is the default for groups, for a group that doesn't choose its own; each group card has its own **In order** or **In parallel** choice too. **Default workflow for this environment** marks the workflow the environment deploys with.

In parallel, each card has a handle. Drag it onto another card and that step waits on this one (its `dependsOn`), and the graph redraws with the new order. Click a line to select it, then remove it to drop the dependency.

In order, a step can still wait on another with **DependsOn**. If it waits on one that comes after it, the run could never finish, so **Save** warns you, **This run would never finish**, and names the steps, before it saves anyway.

## Follow a run

An environment's **Workflow** view shows its runs in the same layout: a card per step, coloured by its status, with when it ran or why it failed. A group card lists its steps, or opens to show them as a graph. Pick an earlier run from the **Run** list at the top.

- Click a step for its details: **Properties**, **Inputs**, **Outputs** and **Step Logs**.
- A step waiting for approval (a `suspend` step) has **Approve** on its card, which resumes the workflow from there.
- **Terminate** stops the run, and **Rollback** goes back to the last ready revision.

![A run waiting for approval: the deploy and Smoke test steps succeeded, Soak running, Sign-off waiting with Rollback, Terminate and Approve on its card, and a loop still pending](../../resources/velaux-workflow-studio-run.png)

## Shared workflows

Most teams end up with a handful of release shapes: deploy to staging, wait for approval, deploy to production. A shared workflow keeps one of those in one place, and an application's workflow runs its steps by reference. Change the shared workflow, and every workflow using it runs the new steps on its next run.

### Where they live

| Kind | Kept in | Who can use it | Who can change it |
| --- | --- | --- | --- |
| **Project** | The project's namespace | The project's applications | Anyone with permission to change the project's workflows |
| **Global** | `vela-system` | Every project | Admins only |

A project's shared workflow hides a global one of the same name, as KubeVela does when it looks the name up: the Application's own namespace first, then `vela-system`. Global shared workflows need KubeVela 1.12, whose controller falls back to `vela-system` for a workflow reference (kubevela/kubevela#7421). On older KubeVela, **Global** is off in **New Workflow**, the picker marks global ones as needing KubeVela 1.12, and VelaUX refuses a reference that would resolve to one.

A project's shared workflows are in its namespace, so an environment that deploys to another namespace can't use them. The picker shows them, disabled, as **not reachable from this environment**.

### Manage them

**Workflows**, under **Delivery** in the sidebar, lists the shared workflows of the project picked in the top bar, then the global ones. With **All projects** picked, it asks you to pick one. Each row says where it is (**Project** or **Global**, and **hidden by the project's** for a global one a project workflow hides), how it runs, and what uses it, or **Not used**. Filter by **Project** or **Global**, and by **In use** or **Not used**; the row's icons edit, copy and delete it.

- **New Workflow** asks for a **Name**, an **Alias** and **Where**: **Project** or **Global**. It opens in the studio, where you build it like any other workflow and click **Create**.
- **Copy** starts a new one from an existing one, such as a project copy of a global workflow you want to change.
- **Delete** is refused for a workflow anything runs. Point those workflows elsewhere first.
- Saving one that's in use says what runs it, including how many workflows in other projects: their next run uses the change.

People who can't change a global workflow see it read-only, with the reason.

![The Workflows page for the Shop project: a project workflow release-standard, a global release-global, and a global release-standard hidden by the project's, none of them in use](../../resources/velaux-workflow-studio-shared.png)

### Use one in an application

1. Open the application's workflow in the studio and click **Settings**.
2. Set **Steps from** to **A shared workflow**, and pick it under **Shared workflow**.
3. **Steps run** and **Steps in groups run** start as **Use the shared workflow's**; pick an order to override it for this workflow.
4. Click **Apply**, then **Save**.

The studio then shows the shared steps read-only, under a banner naming the workflow. **Change them there** opens it on the **Workflows** page, and **use a copy instead** copies its steps into this workflow so you can change them here alone.

## Loops

A loop runs a step, or a group of steps, once per item in a list: deploy to each region, scale in each cluster, notify each team. Adding a region adds an item, not another copy of the step.

Loops are KubeVela's `forEach` steps. They need KubeVela 1.12, with its CRDs applied, and no feature gate; a pipeline's loop needs the `vela-workflow` addon at vela-workflow 0.8. On an older KubeVela the studio doesn't offer **Loop**, and VelaUX refuses a looping step; a pipeline's loops run on the workflow addon, so the Pipeline studio offers them whatever vela-core runs. See [Repeating Steps with forEach](/workflow/next/guides/steps/for-each) for how the engine runs them.

### Make a loop

- **Add**, or a card's **+**, then **Loop**. The wizard has an extra **Items** stage, and its **Type** stage offers `step-group` as well as the step types, for looping several steps together.
- Or **Repeat this once per item** on an existing card, which makes that step a loop where it stands.

Only a top-level step or group can repeat, so **Loop** is greyed out inside a group.

**Items** says what to repeat over:

| What to repeat over | The items are |
| --- | --- |
| **List** | Typed in, as a table (a row per item, a column per field) or, with **Edit as YAML**, as YAML. |
| **From a step** | An earlier step's output, read when the loop starts and kept for the rest of the run. The loop waits for that step. |
| **Expression** | One whole `$( )` expression that gives a list, such as `$(source.inventory.regions)`. In an application only: pipelines have no expressions. |

**Run items** is **One at a time** (the next item starts once this one succeeds) or **All at once** (every item starts together). One at a time, a failed item skips the ones after it. All at once, a failed item affects only itself.

**Name each item by** picks fields of the item to name its steps after, joined with `-`. Without it, the steps run for each item are numbered: `scale-0`, `scale-1`. With `name`, they're `scale-us-east`, `scale-eu-west`, which is a lot easier to read in a run. The fields are offered from the list's columns and checked the way the controller checks them: every item must have them, as a string or a whole number, the joined name must be a valid step name of 63 characters or fewer, and no two items may share one.

More than 50 typed-in items gets a warning, not an error. 50 is the controller's default limit (`--max-for-each-items`), and the run fails over it unless your cluster raised it.

![The Add Loop wizard on its Items stage: a List of three regions with name, cluster and replicas columns, Name each item by name, and Run items One at a time](../../resources/velaux-workflow-studio-items.png)

### Read the current item

A step inside a loop reads the item it's running for through its **Inputs**, which offer `each.item`, `each.index` and `each.key`, plus `each.item.<field>` for each column of a typed-in list. With expressions on, its properties and **If** can read `$(each.item.name)` and the rest directly.

### In the graph

A loop's card has a strip across the top: **Loop**, what it repeats over (the first few items, the step it reads from, or the expression), **named by** and its key, and how the items run. Click the strip to change any of it, or **Stop repeating** to make it a plain step again.

### In a run

A loop is a stacked card. Closed, it's a bar with a segment per item, coloured by how that item went, and a count of how many are done. Click **Show each item** and it opens to a lane per item, labelled by the item (its key, else its `name` field, the value itself, or its place in the list), holding that item's steps. A step waiting for approval in one lane has its own **Approve**, so you can let one region through at a time.

<LoopRun />

The items aren't known until the loop starts, and the card says so until then.

## Pipelines

A pipeline is a workflow that runs on its own, without an application, as a KubeVela WorkflowRun. It needs the `vela-workflow` addon, and lives under **Pipelines**.

A pipeline's studio and its runs are the same as an application's: step cards, groups, the settings panel, loops, and **Approve** on a waiting step. What's different:

- A pipeline has no shared workflows and no environment, so **Settings** has no **Steps from** and no default.
- Pipelines have no `$( )` expressions, so a loop's items are a **List** or **From a step**.

## Next

- [Repeating Steps with forEach](/workflow/next/guides/steps/for-each): loops in YAML, restarting from a failed item, and limits.
- [Expression Editor](../applications/expressions.md): writing `$( )` in step properties and conditions.
- [Integrate with CI system](./triggers.md): start a workflow from a webhook.
- [Clusters, Targets and Environments](./targets.md): where an environment's workflow deploys to.

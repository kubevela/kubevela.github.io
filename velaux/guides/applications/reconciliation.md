---
title: Reconciliation
description: Pause and resume an application in one environment, set how often it resyncs, and restart its workflow now, at a time or on a schedule.
---

import ReconcileStates from '@site/src/components/VelauxDocs/ReconcileStates';

The KubeVela controller keeps each environment's Application in the state it describes: it applies changes, puts back anything that drifts, and runs the workflow. Most of the time that's what you want. Sometimes it isn't: you're debugging a pod by hand in staging and don't want it put back under you, production needs drift checked every minute rather than every few, or a job-like workflow should run again every night.

VelaUX gives you three controls for that, set per environment:

| Control | Where | Writes on the Application | Needs KubeVela |
| --- | --- | --- | --- |
| **Pause** and **Resume** | The environment bar | The `controller.core.oam.dev/pause: "true"` label | 1.10 |
| **Resync interval** | The **Reconciliation** section of the environment's Overview | The `app.oam.dev/reconcile-interval` annotation | 1.11 |
| **Restart workflow** | The **Reconciliation** section of the environment's Overview | The `app.oam.dev/restart-workflow` annotation | 1.11 |

These are the controller's own label and annotations, so the same Application behaves the same way whether you set them from VelaUX, with `kubectl` or through GitOps, and VelaUX shows them whichever way they were set. Each environment has its own Application, so pausing or restarting one leaves the rest as they are.

Try them here. The buttons do what the ones in VelaUX do to one environment's Application:

<ReconcileStates />

## Pause and resume

Pausing stops the controller working on the environment's Application. It applies no changes, corrects no drift and runs no workflow there until you resume. The resources already running stay as they are.

1. Open the application, then the environment from the **Environments** tab.
2. Click **Pause** in the environment bar. VelaUX asks first: *Pause reconciliation here? The controller stops applying changes, correcting drift and running the workflow in this environment until you resume.*
3. Click **Resume** in the same place when you're done. It resumes straight away.

![An application paused in its Default environment: Paused beside the application's name and in the environment bar, with Resume where Pause was](../../resources/velaux-reconciliation-paused.png)

**Pause** shows once the application is deployed to the environment. While it's paused, a **Paused** badge shows in the environment bar, on the environment's row in the **Environments** tab, and in the application's header, where hovering names the paused environments.

Deploying to a paused environment still works, but VelaUX asks first: *Reconciliation is paused in this environment: the deploy is written but does not roll out until you resume.* The new revision is written to the Application, and the controller picks it up on **Resume**.

## Set the resync interval

The controller re-checks every Application on a fixed period, putting back anything that drifted since. That period is the controller's `--application-re-sync-period` flag, the same for every Application. The resync interval overrides it for one environment's Application: shorter to catch drift sooner on something that matters, longer to spare the API server on something quiet.

1. Open the environment's **Overview** view. **Reconciliation** is at the top.
2. Click **Edit** (the pencil) on the **Resync interval** row.
3. Enter a duration of at least `10s`, such as `30s`, `5m` or `1h`, and click **Save**. **Use the default** removes the interval and goes back to the controller's period.

The row reads **Every** and the interval, or **Controller default** when none is set. A resync re-checks the resources; it doesn't run the workflow again. The KubeVela docs cover [how the interval is applied](/docs/next/end-user/workflow/suspending-application-reconciliation#per-application-reconcile-interval).

![The Reconciliation section with State Active, a resync interval of every 1m, and a workflow restart every 1h with the next one due in 51m, each row with its action buttons](../../resources/velaux-reconciliation-card.png)

## Restart the workflow

A restart runs the environment's workflow again from the first step, whatever state it's in. You can restart once now, once at a time you choose, or every time after it completes.

1. On the environment's **Overview** view, click **Restart workflow** (the circular arrow) on the **Workflow restart** row.
2. Pick when:

   | Option | Restarts | Annotation value |
   | --- | --- | --- |
   | **Now** | Once, straight away. | `"true"` |
   | **Once, at a time** | Once, at the date and time you pick, in your browser's time zone. | The time in UTC, such as `"2026-12-02T18:00:00Z"` |
   | **After every completion** | Again each time the workflow completes, after the interval you enter, such as `1h` or `24h`. | The interval, such as `"1h"` |

3. Click **Restart**.

The row shows what's scheduled: **Restarting** for a restart now, or **Every** and the interval for a recurring one, with when the next run is due (*next in 51m*). With nothing scheduled it reads **None scheduled**. The controller keeps that time in the Application's `status.workflowRestartScheduledAt`, and removes the annotation of a one-off restart as it schedules it.

To stop a scheduled or recurring restart, click **Cancel the restart** (the crossed circle) on the same row. VelaUX removes the annotation and clears the scheduled time, so nothing more runs.

From the command line, `vela workflow restart` does the same as **Now**; see [Restart Workflow](/docs/next/end-user/workflow/operations#restart-workflow) in the KubeVela docs.

## Set them when you create an application

The **New Application** dialog has two of these under **Settings**:

- **Start paused** deploys the application, but leaves the controller from reconciling it until you resume.
- **Resync interval** sets the interval, such as `5m`. Leave it empty for the controller's default. It shows only when the cluster runs KubeVela 1.11 or later.

They're written to the application's own labels and annotations, so they apply to every environment it's bound to, and each deploy from VelaUX writes them again. That means an application created with **Start paused** is paused again by its next deploy, even after **Resume**, and its creation interval comes back over one set on the **Reconciliation** section. To drop either for good, remove `controller.core.oam.dev/pause` from **Labels**, or `app.oam.dev/reconcile-interval` from **Annotations**, under **Edit** on the application's **Overview** tab, then deploy.

## Definition auto-update

If the Application carries KubeVela's `app.oam.dev/autoUpdate: "true"` annotation, so it follows changes to its definitions, the **Reconciliation** section says so: *On: VelaUX deploys are refused while it is on*. KubeVela refuses that annotation beside the `publishVersion` every VelaUX deploy sets, so remove it to deploy from VelaUX again.

## Who can change them

The controls follow the environment's permissions in the application's project:

| To | Needs the action on the environment binding |
| --- | --- |
| Pause | `pause` |
| Resume | `resume` |
| Set the resync interval | `update` |
| Restart the workflow, or cancel a restart | `restart` |

People without the action see the state but not the button. An application its addon manages is read-only: its settings show, and can't be changed here. See [RBAC](../users/rbac.md) for roles and actions.

## On an older KubeVela

The resync interval and workflow restart need KubeVela 1.11 or later, as earlier controllers ignore both annotations. On KubeVela 1.10, the **Reconciliation** section shows only whether the environment is paused, and the API refuses the other two with an error naming the version: *this needs KubeVela v1.11.0 or later; the cluster runs v1.10.x*. Pause and resume work on every KubeVela VelaUX 1.12 runs on. See [Versions](../../reference/versions.md).

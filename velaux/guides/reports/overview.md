---
title: Reports
description: Run built-in and custom CUE reports over a project in VelaUX, with headline tiles, a chart and a table, and write reports of your own.
---

import ReportFlow from '@site/src/components/VelauxDocs/ReportFlow';

A report answers one question about a project: which environments have drifted, what's restarting, who deployed what last week, which images still run on `latest`. Each one is a short CUE file that reads the project's applications and namespaces and works out a table, with headline numbers and a chart where they help. VelaUX ships a set of them, and you can write your own for the questions your platform keeps getting asked.

Reports work on any KubeVela VelaUX runs on.

## Run a report

Open **Reports** under **Operations** and pick a project in the top bar. Reports run over one project at a time, so with **All projects** picked the page asks you to choose one.

The left side lists the reports you can run in two groups:

| Group | Holds |
| --- | --- |
| **This project** | The project's own reports. |
| **Global** | Reports every project can run. A global report with the same name as one of the project's is greyed out, marked **Hidden by this project's report of the same name**. |

Pick one and it runs straight away. The result shows the number of rows and when it was generated, then:

- **Tiles** with the report's headline numbers, coloured where the number is good or bad news.
- A **chart**, bar, line or pie, for reports that have one.
- The **table**. Some cells link to the application, environment or run they're about.

The refresh button (**Run again**) runs it again, and **Export CSV** downloads the table.

A report with parameters shows a form above the result, such as how many deploys **Recent changes** should list. Change the values and choose **Run**.

![The Reports page for the Shop project with Running images picked: tiles for Images, Using latest and Several tags in use, a Containers by tag pie chart, and the table of repositories, tags, applications and containers](../../resources/velaux-reports-running-images.png)

A report whose CUE isn't valid stays in the list, marked **Not a valid report**; pick it to see why.

## What a report can see

A report runs as you. It sees only what you'd see on the project's own pages:

- **Applications, workflow runs and environments** come from VelaUX, for the picked project.
- **Kubernetes objects** are listed in the project's namespaces (those of its environments and its targets, on each cluster) as you. A namespace you can't read is left out of the result, not refused.
- **Definitions** are the platform's component and trait definitions, which every project picks from.

Running reports needs the **Report View** permission in the project, which **Project View** includes; see [VelaUX RBAC](../users/rbac.md).

<ReportFlow />

## The built-in reports

VelaUX installs these as global reports in `vela-system` when it starts:

| Report | Answers |
| --- | --- |
| Autoscaler saturation | Autoscalers at their maximum, with no room to grow, or running above their CPU target. |
| Delivery | Workflow runs per day by how they ended, the success rate, how long a deploy takes, and where runs fail. |
| Environment drift | Environments whose last deploy failed, running an older deploy than another, or not running the application as it is now. |
| Quota usage | How much of each ResourceQuota in the project's namespaces is used. |
| Recent changes | Who deployed what, and when, with the note and what triggered it. |
| Requests and limits | CPU and memory each workload requests across its replicas, and workloads that set no requests or limits. |
| Restarting pods | Containers crash looping, failing to pull or start, or restarting often. |
| Running images | The images and tags running in the project, flagging latest tags and images running at more than one tag. |
| Type versions | Components and traits pinned to a definition version that no longer exists, which cannot render, or behind the latest. |
| Unhealthy applications | Applications with a component or trait that is not healthy, or a workflow that failed, and why. |
| Waiting on someone | Workflows suspended for an approval or input, and how long they have waited. |
| Warning events | Warnings Kubernetes recorded in the project's namespaces, latest first. Kubernetes keeps events for about an hour. |

They're yours to change. VelaUX upgrades a built-in report only while it's exactly as VelaUX installed it: once you edit one, it's left alone, and one you delete stays deleted.

## Write a report

A report is a ConfigMap labelled `velaux.oam.dev/report: "true"`, with its CUE under the key `template`. Put it in the project's namespace for a report of that project's own, or in `vela-system` for a global one. The ConfigMap's name is the report's ID, which is how a project's report hides a global one of the same name.

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: image-tags
  namespace: vela-system
  labels:
    velaux.oam.dev/report: "true"
data:
  template: |
    // +title=Image tags
    // +description=Containers by the tag they run
    // +chart=pie
    // +chart:x=tag
    import (
      "strings"
      "vela/report"
    )

    template: {
      pods: report.#List & {$params: {apiVersion: "v1", kind: "Pod"}}

      rows: [...{
        // +title=Application
        // +link=/applications/{app}/config
        app: string
        // +title=Image
        image: string
        // +title=Tag
        tag: string
      }]
      rows: [for p in pods.$returns if p.object.spec.containers != _|_
        for c in p.object.spec.containers
        let colon = strings.LastIndex(c.image, ":")
        let slash = strings.LastIndex(c.image, "/") {
          app:   [if p.object.metadata.labels != _|_ if p.object.metadata.labels["app.oam.dev/name"] != _|_ {p.object.metadata.labels["app.oam.dev/name"]}, ""][0]
          image: [if colon > slash {strings.SliceRunes(c.image, 0, colon)}, c.image][0]
          tag:   [if colon > slash {strings.SliceRunes(c.image, colon+1, len(c.image))}, "latest"][0]
        }]

      stats: [{label: "Containers", value: len(rows)}]
    }
```

Apply it, and the next time someone opens **Reports** it's in the list. The built-in reports are in `vela-system` too: `kubectl get configmap -n vela-system -l velaux.oam.dev/report=true` lists them, and they're the best examples to start from.

A report may import `vela/report` and CUE's own packages (`list`, `strings`, `math` and the like), nothing else.

### What `template` holds

| Field | Is |
| --- | --- |
| `rows` | Required. Declare the row as `rows: [...{...}]`, then give its value. Each field with a `+title` marker is a column. |
| `stats` | Optional. A list of tiles, each `{label, value}`, with an optional `format` and `tone` (`healthy`, `unhealthy`, `progressing` or `neutral`). |
| `parameter` | Optional. The report's parameters, written as a definition's are; VelaUX draws the form from them, and the report reads `parameter.<name>`. |

### What `vela/report` reads

| Call | Returns |
| --- | --- |
| `report.#Apps` | The project's applications: name, alias, description. |
| `report.#Components` | Each application's components and traits, with their properties and the `$( )` expressions they hold. |
| `report.#Runs` | Workflow runs: application, environment, status, start and finish, how long they took, the revision deployed, who ran them, the note and trigger, and each step. |
| `report.#Environments` | Each application's environments: the revision last deployed, its status, when and by whom, and `edited`, whether the application differs from what runs there. |
| `report.#Definitions` | Component and trait definitions, with the latest version and the versions still kept. |
| `report.#List` | Objects of `$params.apiVersion` and `$params.kind` in the project's namespaces, each with its cluster and namespace. |

Each call's result is under `$returns`. `report.#CPU` and `report.#Memory` turn Kubernetes quantities into cores and MiB, for sums and percentages.

### Markers

Markers are `// +key=value` comments. These go at the top of the file:

| Marker | Sets |
| --- | --- |
| `+title` | The report's name in the list. The ConfigMap's name without it. |
| `+description` | The line under its name. |
| `+chart` | `bar`, `line`, `pie` or `none`. |
| `+chart:x` | The row field the chart plots along. Required with a chart. |
| `+chart:y` | The field summed for each `x`. Without it, the chart counts rows. |
| `+chart:group` | A field whose values become a series each. |
| `+chart:title` | A title over the chart. |

And these go on a row field:

| Marker | Sets |
| --- | --- |
| `+title` | Makes the field a column, with this heading. Fields without one are left out of the table and the CSV, but the chart can still use them. |
| `+format` | `time`, `duration` (seconds, shown as `2h 5m`), `percent` or `badge` (a status badge). |
| `+link` | Where the cell links to, with `{field}` filled from the row, such as `/applications/{app}/config`. A row missing a field it names gets no link. |

A pie shows its seven largest slices and folds the rest into **Other**.

## Feature gates from the controller

Some of what VelaUX shows is worked out by KubeVela code running inside VelaUX itself: comparing an application with what runs, a dry-run, the **Environment drift** report. That code has feature gates of its own, and if they differ from the controller's, VelaUX and the controller disagree about the same application.

So VelaUX follows the controller. KubeVela 1.12's controller publishes its gates when it starts, in the ConfigMap `kubevela-feature-gates` in `vela-system`, and VelaUX reads it when it starts and every minute after, setting each gate it knows to the controller's value. A controller restarted with different gates is picked up within the minute, with nothing to restart on the VelaUX side.

KubeVela 1.10 and 1.11 don't publish their gates, so VelaUX keeps its own defaults there. VelaUX's log says which it's doing.

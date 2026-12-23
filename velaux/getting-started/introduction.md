---
title: Introduction
description: What VelaUX is, who it's for, how it sits on top of KubeVela, and a tour of the console.
---

VelaUX is the web console for KubeVela. It gives the people who ship applications a place to create them, deploy them to their environments, watch them run and roll them back, without writing Application YAML or running `vela` themselves. Platform teams get users, projects, roles and single sign-on on top, so one KubeVela install can serve many teams.

These pages describe VelaUX 1.12, which runs on KubeVela 1.10, 1.11 and 1.12. A few features need a newer KubeVela; [Versions](../reference/versions.md) lists them.

![The VelaUX console on the Applications page: the sidebar on the left with its Delivery, Operations and Extension sections, the quick search bar and project picker across the top, and the applications as cards with their health](../resources/velaux-introduction-console.png)

## Who it's for

| You are | VelaUX gives you |
| --- | --- |
| An application developer | A form for each component type, one-click deploys per environment, the workflow as it runs, logs, pods, the resource and application graphs, and revisions to roll back to. |
| A platform engineer | Projects to keep teams apart, delivery targets that pin where each environment deploys, addons, definitions and packages managed from one place, branding for your own platform, and UI schemas to shape the forms your definitions get. |
| A CI pipeline | A webhook per application (a trigger) to redeploy on a new image, and the REST API behind every screen. |

## How it relates to KubeVela

VelaUX is an addon. It runs as one server in `vela-system` beside the KubeVela controller, and it never deploys anything itself: what you build in the console becomes a KubeVela `Application`, and the controller does the rest.

```mermaid
flowchart LR
  user[Browser or API client] --> velaux[VelaUX server]
  velaux --> store[(VelaUX data<br/>kubeapi, MongoDB,<br/>MySQL or PostgreSQL)]
  velaux -- Application per environment --> core[KubeVela controller]
  core --> clusters[Clusters and namespaces<br/>of the delivery targets]
  core -. status .-> velaux
```

- **VelaUX keeps its own records** of projects, environments, targets, users and applications. By default they are stored in the cluster itself (`dbType=kubeapi`); see [Install options](../operate/install-options.md#use-an-external-database) for a database.
- **Each environment an application is bound to becomes one `Application`** in the environment's namespace. Deploying runs that Application's workflow.
- **Applications you create with `vela` or `kubectl` show up too.** VelaUX syncs them into a project, so the console and the CLI can work side by side.
- **The forms come from the definitions.** VelaUX builds each component, trait and workflow step form from the definition's parameter schema, so a new definition gets a form without any VelaUX change.

## A tour of the console

### The sidebar

Everything you can open sits in one sidebar on the left, in sections:

| Section | Pages |
| --- | --- |
| **Delivery** | Applications, Workflows, Configs, Environments, Targets |
| **Operations** | Pipelines, Reports |
| **Extension** | Addons, DefKit, Definitions, Packages |

You only see the pages your roles let you open, so a section can be shorter for you than for an admin. When Grafana is configured as an integration, a **Grafana** section links to each instance.

The admin pages (Clusters, Global Configs, Projects, Users, Platform Roles, Permission Sets, Service Keys, Integrations, Settings and the rest) aren't in the sections. Hover over your name at the foot of the sidebar: they're listed under **Admin** in that menu, above **Logout**. The foot of the sidebar also has [Cloud Shell](../guides/applications/cloud-shell.md) (if your roles allow it), **Documentation** and **Language**.

The button beside the logo, **Minimise**, shrinks the sidebar to its icons; hover over an icon for its name, and click **Expand** to bring the names back.

![The sidebar expanded, with the menu under the user's name open on its Admin items and Logout, beside the same sidebar minimised to its icons](../resources/velaux-introduction-sidebar.png)

A platform can show a few greyed-out entries for pages that aren't built yet (such as Fleets and Clusters under Provisioning, Operations and Operation Templates, and Modules). They're hidden by default; [Branding](../operate/branding.md#show-the-coming-soon-items) shows how to list them.

### Quick search

The search bar across the top of every page finds applications, projects, environments, targets, definitions, configs and the console's own pages. Press <kbd>Cmd</kbd>+<kbd>K</kbd> on macOS, or <kbd>Ctrl</kbd>+<kbd>K</kbd> elsewhere, to open it from anywhere.

- Before you type, it lists under **Recent** the last six things you opened, applications you visited included. They're kept in this browser only.
- As you type, results come in groups, at most five a group, with names that start with what you typed first.
- Use the arrow keys to move, <kbd>Enter</kbd> to open, and <kbd>Esc</kbd> to close.

Results only include what you're allowed to see.

![The quick search palette open before anything is typed: three applications under Recent, then results grouped under Applications, Projects and Environments](../resources/velaux-introduction-quick-search.png)

### The project picker

The picker at the top right sets the project every view works in: the application list, environments, workflows, configs and the rest follow it, so you pick once rather than on each page. People who may list every project also get **All projects**. Your choice is remembered in this browser, and a link can carry one with `?project=<name>`.

When the hub is joined to a [Global Portal](../guides/global-portal/overview.md), a hub picker sits at the top left as well.

### The application list

**Applications** shows each application with how it's doing right now:

| Column | Shows |
| --- | --- |
| **Health** | One badge for the application: the worst of its environments. |
| **Workflow** | The phase of the workflow behind that health, such as `Executing` or `Succeeded`. |
| **Components** | How many components are deployed, and how many of them are healthy, as a bar. |
| **Environments** | Each environment it's bound to, with its own health. |

The filter bar above the list searches by name or description, narrows by environment and labels, and switches between **Card** and **Table** view. Under it, a chip per health counts the applications in it; click one to show only those.

![The application list in Table view, with the health chips above it counting Healthy, Suspended, Failed and Not deployed applications, and one application Failed](../resources/velaux-introduction-application-list.png)

**New Application** asks for the name, project and environments, and a few settings, then opens the new application's page, where you add its components. The [application page](../guides/applications/overview.md) covers the rest.

### Status badges

The same badges are used everywhere a status shows, so a colour means one thing across the console:

| Badge | Means |
| --- | --- |
| **Healthy** | Running, and every component reports healthy. |
| **Progressing** | The workflow is still running, or the application is starting. |
| **Suspended** | The workflow is waiting, for example at a `suspend` step for approval. A paused environment shows **Paused** in the same colour. |
| **Unhealthy** | Running, but at least one component isn't healthy. |
| **Failed** | The workflow failed or was terminated. |
| **Not deployed** | Nothing is deployed yet. |

## Next steps

- [Install VelaUX](install.md), then follow the [Quick Start](quick-start.md) to deploy your first application from it.
- [Concepts](../concepts/overview.md) explains projects, environments, delivery targets and the application lifecycle.
- [The application page](../guides/applications/overview.md) walks through an application's tabs, its environments and its graphs.
- [Branding](../operate/branding.md) puts your own name, logo and colours on the console.

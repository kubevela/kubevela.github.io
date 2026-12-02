---
title: VelaUX RBAC
description: Decide who can see and change each part of VelaUX with roles built from a View and a Management permission per feature, and how that meets Kubernetes RBAC.
---

import AccessCheck from '@site/src/components/VelauxDocs/AccessCheck';

VelaUX roles decide what each user can see and do, in the UI and through the API. A role is a set of permissions, and it's either a **platform role**, which applies everywhere, or a **project role**, which applies inside one project. Every feature has its own **View** permission (read it) and **Management** permission (change it), so you can give a team exactly the pages it needs: read the configs but not change them, run pipelines but not touch roles.

VelaUX roles aren't the only check. VelaUX acts on the cluster as the person signed in, so their Kubernetes RBAC applies too, and an [access key](./access-keys.md) is held to its [permission sets](./permission-sets.md) on top of both.

:::caution
By default vela-core runs as `cluster-admin`, so anyone who can create an Application can create anything in any cluster KubeVela manages. Turn on `authentication.enabled` to apply each Application with its submitter's permissions: see [Run Applications as their submitter](/docs/next/platform-engineers/auth/basic).
:::

## How a call is decided

Every call to VelaUX meets the same checks, in order, and each can only narrow what the one before allowed. Pick a caller and where they're working:

<AccessCheck />

1. **Who is calling.** A session token must still be live and its user enabled. A key must be valid, unexpired, used from a network it allows, and the user it acts as must still exist and be enabled.
2. **VelaUX roles.** The user's platform roles, their roles in the project the call is about, and any permission sets granted to them or their groups, must allow the action on the resource.
3. **The key**, for a call made with one. The key's own permission sets or rules must allow it too, and so must its maker's roles at the time of the call.
4. **Kubernetes RBAC.** VelaUX makes the call on the cluster as the user, in groups that say where they're working, so the cluster has the last word.

## Permissions

A permission allows (or denies) a set of actions on a set of resources. Resources are paths like `project:shop/application:*`, and actions are `list`, `detail`, `create`, `update`, `delete` and a few more, or `*` for all of them. A deny wins over any allow.

Some actions cover others:

| Action | Also allows |
| --- | --- |
| `detail` | `health`, `status`, `resources`, `schema`, `spec` |
| `update` | `apply` (applying a definition's spec) |

Reading a config's values is its own action, `properties`, which `detail` doesn't cover. Every **View** below is `list` and `detail`, and every **Management** is `*`.

### Project permissions

Every project has these, where `<project>` is the project's name:

| Feature | Pages | View | Management | Resources |
| --- | --- | --- | --- | --- |
| The project | the project's **Summary**, **Members** and **Roles** tabs (read) | Project View | (Role Management) | `project:<project>`, and its roles, members and permissions |
| Applications | **Delivery > Applications**, and the queries behind an application's pages | App View | App Management | `project:<project>/application:*/*`; App View also reads `project:<project>/query:*` |
| Environments | **Delivery > Environments** | Environment View | Environment Management | `project:<project>/environment:*` |
| Workflows | **Delivery > Workflows** | Workflow View | Workflow Management | `project:<project>/workflow:*` |
| Definitions | **Extension > Definitions**, the project's own | Definition View | Definition Management | `project:<project>/definition:*` |
| Configs | **Delivery > Configs** | Config View, which also reads values (`properties`) | Config Management | `project:<project>/config:*`, `project:<project>/provider:*` |
| Pipelines | **Operations > Pipelines** | Pipeline View | Pipeline Management | `project:<project>/pipeline:*/*` |
| Reports | **Operations > Reports** | Report View | | `project:<project>/report:*` |
| Roles and members | the **Roles**, **Permission Sets** and **Members** tabs | | Role Management | the project's roles, members, permissions and permission set grants |

### Platform permissions

| Feature | Pages | View | Management | Resources |
| --- | --- | --- | --- | --- |
| Clusters | **Clusters** | Cluster View | Cluster Management | `cluster:*/*` |
| Delivery targets | **Delivery > Targets** | Target View | Target Management | `target:*`, `cluster:*/namespace:*` |
| Projects | **Projects**, **Project Access** | Project List (`list` only) | Project Management | `project:*` |
| Users | **Users** | User View | User Management | `user:*` |
| Roles | **Platform Roles**, **Permission Sets**, **Group Mappings** | Role View (roles and permissions only) | Platform Role Management | `role:*`, `permission:*`, `permissionSet:*` |
| Platform configs | **Global Configs** | Config View, which also reads values | Config Management | `config:*/*` |
| Addons | **Extension > Addons** | Addon View | Addon Management | `addon:*`, `addonRegistry:*` |
| Global definitions | **Extension > Definitions**, the global ones | Global Definition View | Global Definition Management | `definition:*` |
| Shared workflows | workflows every project can use | | Global Workflow Management | `sharedWorkflow:*` |
| DefKit modules | **Extension > DefKit** | DefKit View | DefKit Management | `defkit:*` |
| CueX packages | **Extension > Packages** | Package View | | `package:*` |
| Everything | | | Admin | `*` |

**Disable CloudShell** is a deny: everyone may open Cloud Shell unless a role they hold includes it. **Service Keys**, **Integrations** and **Settings** (resources `serviceKey`, `tokenIntegration` and `systemSetting`) have no built-in permission, so only admins see them, unless you make a platform permission for them with `POST /api/v1/permissions` or grant a [permission set](./permission-sets.md) whose rules cover them.

## Built-in roles

| Role | Scope | Permissions |
| --- | --- | --- |
| Admin | platform | Admin. |
| Project Viewer | project | Project View and every View: App, Environment, Workflow, Definition, Config, Pipeline, Report. |
| App Developer | project | Everything Project Viewer has, plus App, Workflow, Definition, Environment, Config and Pipeline Management. |
| Project Admin | project | Everything App Developer has, plus Role Management. |

Every new project gets its own Project Admin, App Developer and Project Viewer, and its owner is a Project Admin.

### After an upgrade

On its first start after an upgrade, VelaUX brings existing projects and roles up to date once, and records that it has, so a restart never repeats it:

- every project gains the View permissions, and Workflow and Definition Management, it lacks, and App Management stops covering workflows and definitions;
- every project role holding Project View gains every View, so nobody loses what they could read;
- each project's built-in Project Admin and App Developer gain Workflow and Definition Management, as a new project's do;
- the platform gains the platform permissions it lacks.

Your own project roles don't gain Workflow or Definition Management: give them to the roles that should have them. What the upgrade changed is yours to change after.

## Custom roles

Add roles for the platform or for a project to fit your teams.

### Platform roles

**Platform Roles** is in the **Admin** section of the user menu (your name, at the bottom of the sidebar). Click **New Role**, give it a name and an alias, tick **View** or **Manage** for each feature it covers, and click **Create**.

![The New Role dialog on Platform Roles: a View and a Manage checkbox per feature, with Admin and Disable CloudShell below](../../resources/velaux-rbac-new-platform-role.png)

A platform role that changes something on the cluster (clusters, addons, configs, definitions, shared workflows, DefKit modules or packages) needs its Kubernetes group bound before its members can use it: see [Platform roles that write](../../operate/narrow-role.md#platform-roles-that-write).

### Project roles

Open the project from **Projects**, or from one of its applications if you can't list projects, and go to its **Roles** tab to add or change the project's roles.

![A project's Roles tab: a custom Release Manager role above the built-in Project Viewer, Project Admin and App Developer, each with its permissions](../../resources/velaux-rbac-project-roles.png)

## Give users roles

- **Platform roles**: on **Users**, in the user's **Platform Roles** when you create or edit them. A user can hold several.
- **Project roles**: on the project's **Members** tab, when you add a member or edit one.
- **From your identity provider**: map groups to project roles and platform roles, and VelaUX keeps them in step at each sign-in. See [Group Mappings](./group-mappings.md).
- **Permission sets**: grant a [permission set](./permission-sets.md) to a user, a group or a service account, in one project or in every project, beside their roles.

## Working with Kubernetes RBAC

VelaUX acts on the cluster as the person signed in (impersonation, the `enableImpersonation` install option, on by default), so their Kubernetes RBAC applies to everything they do through it. Which groups they act in depends on where they're working:

| Caller | Groups on the cluster |
| --- | --- |
| An admin | `kubevela:ux:admin` |
| Anyone, inside a project | `kubevela:project:<project>` and `kubevela:client` |
| A non-admin, outside any project | `kubevela:ux:reader`, plus `kubevela:ux:role:<role>` for each platform role |

So inside a project, Kubernetes sees the project, not the project role: everyone working in `shop` acts in `kubevela:project:shop`, and VelaUX's project roles decide what each of them may try. VelaUX binds each project's group in the project's namespace, and in its environments' and targets' namespaces, as it makes them.

[VelaUX's Narrow Role and Impersonation](../../operate/narrow-role.md) covers the rest: what VelaUX's own ServiceAccount may do, the groups it binds, and how to switch impersonation off, after which VelaUX roles are the only check.

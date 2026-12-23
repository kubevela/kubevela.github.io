---
title: Project Management
description: Use projects as tenants in VelaUX, each with its own namespace, members, roles, definitions, configs and queries.
---

A project is VelaUX's tenant. It holds a team's applications, environments and delivery targets, and it's the boundary for what the team can see and use: its own definitions beside the platform's, its own configs, and queries that only read what the project may read. Use one project per team (or per product) when several teams share a VelaUX, and give each team roles in its own project.

A project gives you:

- a namespace of its own on the hub, with the project's name;
- members, each holding one or more [project roles](./rbac.md#built-in-roles), and [permission sets](./permission-sets.md) granted in it;
- control over where its applications deploy (its environments and delivery targets) and which configs they can use;
- definitions, configs and VelaQL views that belong to the project alone, beside the global ones.

## The Default Project

Once installed, VelaUX has one project, **Default**, owned by the administrator, with a default delivery target and environment bound to it.

## Pick a project

The pages under **Delivery**, **Operations** and **Extension** work inside one project at a time. Pick it in the top bar; each page then shows that project's applications, workflows, configs, environments, pipelines, reports or definitions.

![The project picker in the top bar, open over Applications, offering All projects, Docs Team, Shop, System and Default, with Shop picked](../../resources/velaux-projects-picker.png)

## Create a project

Users whose platform roles include **Project Management** create and delete projects on **Projects**, in the **Admin** section of the user menu (your name, at the bottom of the sidebar).

Click **New Project** and set:

| Field | |
| --- | --- |
| Name | The project's name. Its namespace on the hub has the same name, and VelaUX creates it if it doesn't exist. |
| Alias | A display name. |
| Owner | A user, who becomes the project's Project Admin. |
| Description | Optional. |

VelaUX gives every new project its built-in roles (Project Admin, App Developer and Project Viewer) and binds the project's Kubernetes group, `kubevela:project:<project>`, in its namespace. That group is what VelaUX acts in on the cluster for anyone working in the project: see [Working with Kubernetes RBAC](./rbac.md#working-with-kubernetes-rbac).

![The New Project dialog on Projects, with Name, Alias, Owner and Description filled in](../../resources/velaux-projects-new.png)

### Environments

A project can have several environments. An environment points at a namespace on one or more delivery targets. Left unset, that's the project's own namespace (so the environment can use the project's definitions), unless another environment already has it; then it's the environment's name. Each environment belongs to exactly one project.

![](../../resources/env-project.png)

## Members and roles

Open a project from **Projects** to manage it. Its tabs are **Summary**, **Applications** and **Pipelines**, plus **Roles**, **Permission Sets** and **Members** for those allowed to manage them:

- **Members**: **Add Member** adds a user with one or more of the project's roles. Change a member's roles with **Edit Member**.
- **Roles**: the project's own roles. The built-in ones can be changed, and you can add your own. See [RBAC](./rbac.md#custom-roles).
- **Permission Sets**: [permission sets](./permission-sets.md) granted in this project, and those granted in every project.

With SSO, members can also come from your identity provider's groups: see [Group Mappings](./group-mappings.md).

## Definitions

A project has definitions of its own beside the platform's. The global definitions live in `vela-system` and every project can use them. A project's own definitions are the X-Definitions in its namespace, and only that project sees them.

On **Extension > Definitions**, with a project picked, the **Where** column says whose each definition is: **Project** or **Global**. A global definition that the project has one of the same name for is marked **overridden by the project's**, since KubeVela looks for a definition in the Application's namespace first and in `vela-system` second (see [Two-Namespace Lookup](/docs/next/platform-engineers/auth/definition-rbac#two-namespace-lookup)).

That lookup is also why a project's definitions only work for applications that run in the project's namespace. An environment pointing at another namespace can't use them, and the pickers for components, traits, policies and workflow steps say so rather than offering a definition that would fail there.

![Extension > Definitions with the Docs Team project picked: the project's worker marked Project in the Where column, and the global worker below it marked Global, overridden by the project's](../../resources/velaux-projects-definitions.png)

To add a definition to a project, apply it to the project's namespace:

```shell
vela def apply my-webservice.cue -n team-a
```

Reading the project's definitions takes **Definition View**; changing them (their UI schema, enabling or disabling them, applying a new spec) takes **Definition Management**. Changing a global definition takes the platform's **Global Definition Management** instead.

## Configs

**Delivery > Configs** lists the picked project's configs, and the global ones it can use. The **Where** column says which is which. The **Template** filter groups the templates as **Project** (templates in the project's namespace) and **Global** (templates in `vela-system`). **New Config** offers both, with a project template's namespace in front of its name. A project's configs live in its namespace.

![Delivery > Configs for the Docs Team project: two Project configs and the Global cluster-info config, with the Template filter open, grouped as Project and Global](../../resources/velaux-projects-configs.png)

Platform configs, the ones every project can use, stay on **Global Configs** in the **Admin** section of the user menu.

Reading configs takes **Config View**, which includes their values; creating, changing, distributing and deleting them takes **Config Management**.

## Queries

VelaQL views (the queries behind an application's resources, pods, logs and graphs) run in the project you're in:

- They read **as you, in the project's group**, so Kubernetes decides what the project may see. A few things a project's group can't read for itself are read by VelaUX on its behalf: the ResourceTrackers of the project's own Applications, the list of namespaces (so a project can pick one for an environment), and the resource topology rules in `vela-system`.
- They only read. A view that tries to write is refused.
- A view in the project's namespace wins over a global view of the same name in `vela-system`, so a project can bring its own.

Running a query in no project, across every project, is for admins only. See [VelaQL](/docs/next/platform-engineers/system-operation/velaql) for writing views.

## Update a project

The owner, alias and description can be changed. A new owner who isn't a member yet is added as a Project Admin; one who is already a member keeps the roles they have, and so does the previous owner. Change either on **Members**.

## Delete a project

A project with applications, delivery targets or environments in it can't be deleted: remove those first. Deleting a project removes its members and roles.

The access VelaUX granted the project's group on the cluster can outlive the project. **Project Access**, in the **Admin** section of the user menu, lists the namespaces that still grant access to deleted projects, with the RoleBinding and role for each. Remove them there: a new project with the same name would otherwise get that access.

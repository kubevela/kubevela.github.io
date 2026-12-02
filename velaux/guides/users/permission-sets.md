---
title: Permission Sets
description: Define a named list of rules once, then grant it to users, groups and service accounts beside their roles, or hold an access key to it.
---

A **permission set** is a named list of rules, defined once and used in two ways:

- **granted** to a user, group or service account, in one project or in every project, beside their [roles](./rbac.md);
- **named by an [access key](./access-keys.md)**, to hold the key to it.

Where a role is the whole job (App Developer, Project Viewer), a set is a narrow slice of it that you can hand out on its own: "read every application's health", "read the definition schemas for a form". That's what a dashboard, a developer portal or a CI job usually needs, and nothing more.

Sets are managed on **Permission Sets**, in the **Admin** section of the user menu, by anyone whose platform roles include **Platform Role Management**.

![The Permission Sets page, listing the built-in sets with their rules, how many grants each has, and Check Access and New Set at the top](../../resources/velaux-permission-sets.png)

## Rules

A rule allows or denies actions on resources:

```json
{
  "name": "release-bot",
  "alias": "Release bot",
  "rules": [
    { "resources": ["project:{projectName}/application:*"], "actions": ["list", "detail", "deploy"] },
    { "resources": ["project:{projectName}/application:payments"], "actions": ["deploy"], "effect": "Deny" }
  ]
}
```

| Field | Value |
| --- | --- |
| `resources` | Resource paths, such as `definition:*` or `project:{projectName}/application:*`. `{projectName}` stands for the project the set is granted in. |
| `actions` | What may be done, such as `list`, `detail`, `create`, `update`, `delete`. `*` is every action. |
| `effect` | `Allow` (default) or `Deny`. A deny wins over any allow. |

Some actions cover others: `detail` also allows `health`, `status`, `resources`, `schema` and `spec`, and `update` also allows `apply`. `GET /api/v1/permission_actions` lists every resource and action a rule can name, with what each action also allows. The set editor uses the same list.

## Built-in sets

These ship with VelaUX and can't be changed:

| Set | Allows |
| --- | --- |
| `health-reader` | Each application's health, and the projects it's in |
| `catalog-reader` | Projects, applications and environments as entities, with health; no specs or values |
| `schema-reader` | Definition and config template schemas, for forms and validation |
| `applications-read`, `projects-read`, `clusters-read`, `definitions-read`, `addons-read` | Reading those. `projects-read` excludes members, configs and secrets; `addons-read` excludes status, which holds an addon's args. |
| `definitions-write` | Applying a global definition's spec, and staging and moving releases |
| `hubs-read`, `hubs-write`, `hubs-delete`, `hubs-join` | A Global Portal's hubs: read, add and edit, remove, and mint join tokens. Only a portal's keys may name them. |

Keys made before permission sets named `applications:read` and so on. Each reads as the set of the same name, so they carry on working.

## Grant a set

Open a set from the list and choose **Grant**, pick a user, group or service account, and a project or every project. Inside a project, its **Permission Sets** tab lists the sets granted there and in every project, and **Grant a Set** grants one in that project; that takes the project's **Role Management**. A grant in a project carries only the set's rules on that project.

![A project's Permission Sets tab: Catalog Reader granted to a group in this project, and Health Reader granted to a user in every project, marked Granted on the platform](../../resources/velaux-permission-sets-project.png)

From the API:

```shell
curl -s -X POST "https://velaux.example.com/api/v1/permission_sets/catalog-reader/grants?project=shop" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"subject": {"kind": "group", "name": "backstage"}}'
```

Use `project=*` for every project. A group grant applies to the identity provider's group, so people get it when they sign in with SSO, or when SCIM puts them in the group. To give a group whole roles instead, use [Group Mappings](./group-mappings.md).

## Effective permissions

To see what someone ends up with, use **Check Access** on **Permission Sets**, for a user, a group, a service account or a key, or ask the API:

```shell
curl -s "https://velaux.example.com/api/v1/effective_permissions?kind=user&name=aoife&project=shop" \
  -H "Authorization: Bearer $TOKEN"
```

`kind` is `user`, `serviceAccount`, `group` or `serviceKey` (with the key's ID as `name`). Leave out `project` for the platform alone. The answer lists each role and set that applies, and the rules they add up to. For a key, it also lists the sets the key names and its own rules, and flags a set the key names that doesn't exist here.

![Check Access for a user in a project: the app-developer project role and the health-reader set under From, and the rules they add up to under Rules](../../resources/velaux-permission-sets-check-access.png)

## Behind a Global Portal

Sets live on each VelaUX. A key made on a [Global Portal](../global-portal/overview.md) that names a set is held to it on every hub, so that set must exist on each hub it reaches, by the same name. Built-in sets always do. Make custom sets on each hub, or the hub refuses the call.

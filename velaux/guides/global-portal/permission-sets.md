---
title: Permission Sets
---

A **permission set** is a named list of rules, defined once and used in two ways:

- **granted** to a user, group or service account, in one project or in every project, beside their roles;
- **named by an access key**, to hold the key to it.

Sets are managed on **Permission Sets**.

![Permission Sets, with the built-in sets](../../resources/global-portal-permission-sets.png)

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

From a set's page, choose **Grant**, pick a user, group or service account, and a project or every project. From the API:

```shell
curl -s -X POST "https://velaux.example.com/api/v1/permission_sets/catalog-reader/grants?project=shop" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"subject": {"kind": "group", "name": "backstage"}}'
```

Use `project=*` for every project. A group grant applies to the identity provider's group, so people get it when they sign in.

## Effective permissions

To see what someone ends up with, use **Check Access** on **Permission Sets**, or ask the API:

```shell
curl -s "https://velaux.example.com/api/v1/effective_permissions?kind=user&name=aoife&project=shop" \
  -H "Authorization: Bearer $TOKEN"
```

`kind` is `user`, `serviceAccount`, `group` or `serviceKey` (with the key's ID as `name`). Leave out `project` for the platform alone. The answer lists each role and set that applies, and the rules they add up to.

## Across a Global Portal

Sets live on each VelaUX. A key on the portal that names a set is held to it on every hub, so that set must exist on each hub it reaches by the same name. Built-in sets always do. Make custom sets on each hub, or the hub refuses the call.

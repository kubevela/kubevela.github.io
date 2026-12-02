---
title: Configs
description: Create and manage configs from templates in VelaUX, for the whole platform or for one project, whether they are Config resources or the older Secret-backed configs.
---

A config is a named, templated set of settings your applications and workflows read: a Helm repository's address and credentials, an image registry login, a Nacos endpoint. The template decides what a config holds and checks the values; the config is one filled-in copy. Keeping them as configs means a team picks "the staging registry" from a list rather than pasting credentials into every application.

VelaUX has two Configs pages:

| Page | Where | Lists | Permission |
| --- | --- | --- | --- |
| **Global Configs** | **Admin** | The platform's configs, in `vela-system`. | **Config Management** (platform) |
| **Configs** | **Delivery** | The configs of the project picked in the top bar, in its namespace, and the global ones shared with it. | **Config Management** (project) |

See [VelaUX RBAC](../users/rbac.md) for the permissions.

## Two kinds of config

KubeVela 1.12 turned config templates and configs into resources of their own, `ConfigTemplate` and `Config`, checked on admission and with a status of their own. Earlier releases kept a template in a ConfigMap and each config in a Secret. VelaUX lists both, side by side, so a cluster part-way through the [migration](/docs/next/upgrade-guides/v1.12/config-migration) shows everything it has.

| | `Config` resource | Secret-backed (legacy) |
| --- | --- | --- |
| KubeVela | 1.12 | 1.10, 1.11, and 1.12 until migrated |
| In the list | A **Status**, the Config's phase, such as **Available** or **Error**. Hover it for the controller's message. | A **Legacy** tag on the template, and no status. |
| On save | VelaUX renders the values against the template first, so a value the template refuses is refused there and then, not later in the Config's status. | Written as a Secret. |
| Distribute to targets | Not offered. | **Distribute**, on a project's page. |

On KubeVela 1.10 and 1.11 there are no `Config` resources, and the pages show the legacy configs alone. Where a `ConfigTemplate` and a legacy template have the same name, VelaUX offers the `ConfigTemplate`, as KubeVela itself does.

For what a template can hold, its scopes and the admission checks, see [Config Template](/docs/next/reference/config-template).

## Create a config

Choose **New Config**, pick a **Template**, and fill in:

| Field | Sets |
| --- | --- |
| **Name** | The config's name, unique in its namespace. |
| **Alias** | A display name, shown in its own column. |
| **Description** | A note for whoever picks it later. |
| **Properties** | The template's parameters as a form. The icon at the top right switches to a code editor and back. |

Choose **Create**. A config from a `ConfigTemplate` is written as a `Config` resource; one from a legacy template, as a Secret.

![The New Config dialog with the Helm Repository template picked, the name docs-charts, an alias and description, and the template's URL, Username, Password and CaFile properties](../../resources/velaux-configs-new.png)

To change a config, click its name. **Update** saves new properties, alias and description; the template stays as it was written. **Delete** on its row removes it.

## Find a config

Search by name, alias, template or description, or pick one **Template** to see only its configs. The template filter is kept in the page's address (`?template=helm-repository`), so you can link a colleague straight to it.

![Global Configs listing cluster-info, a Config resource with the Status Available, and docs-charts and docs-prometheus, whose templates are tagged Legacy and which have no status](../../resources/velaux-configs-global.png)

## Configs in a project

A project is its own tenant: its configs live in its namespace, apart from every other project's. Open **Configs** under **Delivery** and pick the project in the top bar. With **All projects** picked, the page asks you to choose one, since each project has configs of its own.

The list has a **Where** column:

| Where | Is | You can |
| --- | --- | --- |
| **Project** | The project's own config, in its namespace. | Open, change and delete it; **Distribute** a legacy one to the project's targets. |
| **Global** | A platform config shared with every project. | Use it. It's changed on **Global Configs**, so it has no actions here and its name doesn't open it. |

**New Config** here creates the config in the project's namespace. The templates it offers are the project's own, from its namespace, and the global ones meant for projects; the **Template** filter groups them as **Project** and **Global**.

![The Shop project's Configs page: docs-staging marked Project and cluster-info and docs-charts marked Global, with the Template filter open on its Project and Global groups](../../resources/velaux-configs-project.png)

## Sensitive configs

A template can be sensitive, for configs that hold secrets: their values are never read back, by VelaUX or anything else.

- A sensitive config is listed with its name only. The name doesn't open it, since there's nothing VelaUX may show.
- VelaUX can't write a config from a sensitive `ConfigTemplate`. KubeVela takes such a config's properties only from a Secret (`propertiesFrom`), so create the Secret and the `Config` with `kubectl`; see [Sensitive templates](/docs/next/reference/config-template#sensitive-templates). It then shows up in the list like any other.

A config you may list but whose values you may not read behaves the same way: listed, but its name doesn't open it.

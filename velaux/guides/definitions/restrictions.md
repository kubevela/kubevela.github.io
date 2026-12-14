---
title: Restrictions and Projects
description: See which namespaces may use a definition and how often, keep users from picking what they can't deploy, and give a project definitions of its own.
---

import RestrictionCheck from '@site/src/components/VelauxDocs/RestrictionCheck';

A definition in `vela-system` is open to every Application in the cluster unless it says otherwise. KubeVela 1.12 lets a definition say otherwise: **restrictions** name the namespaces whose Applications may use it, and a **quota** caps how many uses one namespace may hold. KubeVela's Application webhook enforces both. VelaUX shows them on the Definitions page, counts each namespace's usage against the quota, and leaves a definition out of the type pickers where the application couldn't deploy it, so your users find out while they're building rather than when the deploy fails.

A project can also have definitions of its own, beside the global ones, for the applications that run in its namespace.

Restrictions and quotas are written on the definition, not in VelaUX. [Restricting Definitions by Namespace](/docs/next/platform-engineers/auth/definition-restrictions) in the KubeVela docs covers writing them, the built-in definitions, and the `RestrictDefinitionNamespaces` feature gate that enforces them (Beta, on by default). On KubeVela 1.10 and 1.11 there are none to show.

## See a definition's restrictions

On **Extension > Definitions**, the **Restrictions** column tags each definition that has any:

| Tag | Hover shows |
| --- | --- |
| **Namespaces** | **Usable from**: each namespace name or glob, then the label selector, as `labels team=platform`. Matching any one is enough. |
| **Quota** | **Quota, first match applies**: each entry in order, as the namespaces it matches and its levels, for example `labels tier=gold: warn at 8, limit 10`. An entry with no matcher reads `any other namespace`, or `every namespace` when it's the only one. A `limit` of 0 reads `not allowed`. |

![The docs-db row's Namespaces and Quota tags, with the Quota hover open: "Quota, first match applies", then labels tier=gold: warn at 3, limit 5, and any other namespace: warn at 1, limit 1](../../resources/velaux-definitions-restriction-tags.png)

Take a component definition restricted to tenant namespaces and the platform team, with a tighter quota for everyone but the gold tier:

```yaml
apiVersion: core.oam.dev/v1beta1
kind: ComponentDefinition
metadata:
  name: internal-db
  namespace: vela-system
spec:
  restrictions:
    namespaces: ["tenant-*"]
    namespaceSelector:
      matchLabels:
        team: platform
    quota:
      - namespaceSelector:
          matchLabels:
            tier: gold
        warn: 8
        limit: 10
      - warn: 2      # the default entry, last
        limit: 3
```

Beside it, `webservice` here carries a quota alone, `quota: [{limit: 5}]`, which limits how much but not who. Pick a definition and a namespace to follow what KubeVela decides and what VelaUX shows:

<RestrictionCheck />

A few rules the example shows:

- The namespace list and the selector are alternatives. `ops` isn't a `tenant-*` namespace, but its `team=platform` label lets it in.
- The first quota entry that matches the namespace is the one that counts. An entry with no matcher catches everything left, so it goes last.
- The system namespace, `vela-system`, is never under a quota, since addons install their own Applications there. Restrictions still apply to it.
- A namespace annotated `definition.oam.dev/quota-exempt: "true"` is free of every quota. It doesn't change which definitions it may use.

## In an application {#in-an-application}

An application's environments decide the namespaces its Applications are created in, and those are the namespaces VelaUX checks a definition's restrictions against. When you add a component, trait, policy, source or workflow step, the type picker leaves out any definition that one of those namespaces may not use. The component picker stays empty until the application's environments have loaded, rather than offer types KubeVela would then refuse.

A quota doesn't hide anything: it depends on how many uses the namespace holds when you deploy. When you deploy:

- **Over the limit**, KubeVela refuses the deploy, and VelaUX shows its message, naming the definition and the namespace.
- **At or past the warn level**, the deploy goes through, and VelaUX shows **Application deployed, with warnings**, listing each warning with the definition and namespace picked out. It stays until you close it.

VelaUX reads a namespace's labels with its own identity when a selector needs them, as the webhook does, so what you're allowed to read never changes the answer. A namespace that can't be read matches no selector.

## Check a definition's usage

For a component or trait definition with a quota, the **Usage** button (the chart icon) in its row's actions opens a dialog listing each namespace that uses it:

| Column | What it is |
| --- | --- |
| **Namespace** | A namespace with at least one use. |
| **Used** | Its uses, counted as the webhook counts them: each component of the type once, each trait once for every component carrying it, a pinned version such as `internal-db@v2` as a use of `internal-db`. |
| **Warn at**, **Limit** | The levels of the quota entry that governs the namespace, or `-` where it sets none. |
| **State** | **Within quota**, **At warn level**, **Over limit**, **Exempt** for a namespace with the quota-exempt annotation, or **No quota** where no entry applies, as in `vela-system`. |

![The Usage dialog for docs-db: its Namespaces and Quota tags above a table where docs-tenant-blue has 2 uses against a limit of 1, Over limit, and docs-tenant-gold has 3 against a warn level of 3, At warn level](../../resources/velaux-definitions-usage-dialog.png)

A namespace can be over its limit when the quota was lowered after its Applications were deployed. KubeVela leaves them running, and still lets you edit them as long as the edit adds no uses.

## Definitions of a project's own {#project-definitions}

A project can have its own definitions: put them in the project's namespace, which is the project's name unless the project was created with another. VelaUX doesn't create definitions; apply them as you would any other, for example:

```shell
kubectl apply -n team-shop -f internal-db.yaml
```

KubeVela looks for a definition in the Application's own namespace first, then in `vela-system`. So a project's definition is used by the Applications in the project's namespace, and a project's definition with the same name as a global one takes its place there.

On the Definitions page, the project picked in the top bar decides what's listed:

| Top bar | Listed |
| --- | --- |
| A project | The project's own definitions and the global ones, by name, the project's first where both have a name. **Where** says **Project** or **Global**, and a global definition the project's own replaces reads **overridden by the project's**. |
| **All projects** | The global definitions alone. |

![The Definitions page with the Shop project picked and the list searched for docs: a Project docs-db row above a Global docs-db row marked "overridden by the project's"](../../resources/velaux-definitions-project-scope.png)

In an application, the type picker offers the project's definition, in place of the global one, when the application's environments deploy to the project's namespace. Elsewhere, KubeVela wouldn't find it, so it's not offered. An application whose environments deploy both to the project's namespace and to another isn't offered either definition of a name the project overrides.

Project definitions have project permissions of their own, so you can let a team manage its definitions without platform rights:

| Permission | Allows | In the built-in roles |
| --- | --- | --- |
| **Definition View** | List and read the project's definitions. | Project Viewer, App Developer, Project Admin |
| **Definition Management** | Everything on the project's definitions, such as enabling and disabling them. | App Developer, Project Admin |

Enabling, disabling or changing a global definition needs the platform permission **Global Definition Management**. See [VelaUX RBAC](../users/rbac.md) for roles and permissions.

## Related

- [Definitions](./overview.md): the Definitions page and the forms built from definitions.
- [Restricting Definitions by Namespace](/docs/next/platform-engineers/auth/definition-restrictions): writing restrictions and quotas in KubeVela.
- [Projects](../users/projects.md)

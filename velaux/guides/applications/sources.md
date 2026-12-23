---
title: Application Sources
description: Add sources to an application in VelaUX, read them from components with $( ) expressions, and choose whether a change to a source reaches what reads it without a deploy.
---

import SourceAutoUpdate from '@site/src/components/VelauxDocs/SourceAutoUpdate';

A source is data an application reads when it deploys: a ConfigMap's values, a Config's properties, another application's status, a file from a URL. The platform team says how to fetch it, once, in a SourceDefinition; the application names the source and reads its fields with `$(source.<name>...)` wherever a property needs them. Nobody copies a registry address or a database host into every component by hand, and when it changes there's one place it changes.

The **Sources** tab of an application lists its sources, lets you add and edit them with the definition's own form, and shows exactly which fields each one gives you to read.

![An application's Sources tab with two sources, catalog of type service-catalog-demo expanded to its properties, and clusterInfo of type cluster-info, with their Auto Update and Read with columns](../../resources/velaux-sources-list.png)

## What you need

Sources are a KubeVela 1.12 feature. On KubeVela 1.10 and 1.11 there are no SourceDefinitions, so the **Source Type** list is empty and there's nothing to add.

On KubeVela 1.12, two things have to line up:

| Where | What | Who sets it |
| --- | --- | --- |
| The vela-core controller | The `EnableCelExpressions` feature gate. Sources can't be read without expressions, and VelaUX offers expressions while it's on. | Platform team. See [Enable the feature](/docs/next/platform-engineers/source/intro#enable-the-feature). |
| The application | **Expressions** switched on, where the cluster runs in opt-in mode (`RequireCelExpressionOptIn`, the default). | You. See [Let the application read expressions](#let-the-application-read-expressions). |

KubeVela ships eight SourceDefinitions in `vela-system`, such as `configmap-local`, `vela-config` and `http-get`, so there's usually one to start with. See [Built-in Sources](/docs/next/platform-engineers/source/built-in-sources) for what each reads, and [Authoring a SourceDefinition](/docs/next/platform-engineers/source/authoring-source-definition) for writing your own.

## Add a source

1. Open the application and pick the **Sources** tab, under **Configure**.
2. Click **New Source** (or the **+** beside the tab).
3. Pick the **Source Type**. The list holds only the types the application may use in every namespace it deploys to, so an application with no environment yet is offered none. **Version** pins a revision of the definition; leave it empty for the latest.
4. Check the **Name**. VelaUX fills it in from the type (`configmap-local` becomes `configmapLocal`); change it to whatever reads well in an expression. It has to be letters, digits and underscores, as in `clusterInfo`, because `cluster-info` in an expression would be read as a subtraction. The name can't be changed once the source is saved.
5. Choose **Auto Update**. See [Choose when a change arrives](#choose-when-a-change-arrives).
6. Fill in the **Source Properties**, the form the definition asks for. A type that takes no parameters says so.
7. Click **Create**.

![The New Source dialog for a service-catalog-demo source named catalog, with Auto Update on its default, the Source Properties filled in, and the Readable Fields table listing $(source.catalog...) paths](../../resources/velaux-sources-dialog.png)

Under the form, **Readable Fields** lists every path the source gives, with its type and description, written as the expression that reads it. For a `configmap-local` source named `settings`, that's `$(source.settings.data)`, the ConfigMap's data. It's the list to copy from when you go to use the source.

A source on its own fetches nothing. It's read when a component, trait or workflow step reads it, so a source nobody reads costs nothing.

Each row says how the source auto updates and, under **Read with**, the expression that reads it. To change a source later, click **Edit** on its row. **Delete** removes it, so check nothing still reads it first.

## Read a source from a component

In a component's or trait's properties form, a field that can take an expression has a small **ƒx** beside it. Click it, and the field becomes an expression editor:

```
$(source.settings.data.logLevel)
```

Start typing `$(source.` and the editor offers the application's sources, then each source's fields, with their types. Text around an expression is kept, so `https://$(source.registry.host)/v2` works too. The [Expression Editor](./expressions.md) page covers completion, checking and the rest of what an expression can do.

![A component's Image field switched to ƒx, holding $(source.catalog.image), with the editor offering the catalog source's fields and their types](../../resources/velaux-sources-read.png)

### Chain one source into another

A source's own properties can read the sources declared before it, so one can build on another: read a cluster's region from one source, then pass it to a second that looks up that region's registry. In the source form, the expression editor offers only the sources above the one you're editing; a new source can read all the existing ones.

## Let the application read expressions

In opt-in mode, KubeVela reads `$( )` only in an application that asks for it, and refuses an application that declares sources without asking, since its sources could never be read. The ask is the `app.oam.dev/cel-expressions: "true"` annotation, and VelaUX sets it for you with the **Expressions** switch at the top of a component's (or trait's, or source's) properties form.

- Switching it on lets the application read expressions from its next deploy, and the **ƒx** toggles appear.
- Switched off, any `$( )` already in the form shows a note: it will be read as plain text.
- A new application created with an expression in its first component is switched on for you; one with none is left off.
- An application synced in from the cluster keeps the annotation it has.

Only you know whether any of the application's values mean `$(VAR)` the Kubernetes way, in `env`, `command` or `args`. Check before you switch it on, and write such a value as `$$(VAR)` to keep it literal. See [Turning them on](/docs/next/end-user/cel-expressions#turning-them-on) and [Escaping](/docs/next/end-user/cel-expressions#escaping).

## Choose when a change arrives

A source's value can change after you deploy: someone edits the ConfigMap, a Config is updated, another application's status moves on. **Auto Update** says whether that change reaches what reads it without a deploy.

| Auto Update | What VelaUX writes | When a component sees a new value |
| --- | --- | --- |
| **Default: the cluster setting, held by a deploy** | nothing (`autoUpdate` unset) | At the next deploy. |
| **On: refresh live** | `autoUpdate: true` | Soon after it changes: the component is re-applied on the controller's next reconcile, with no new deploy and no new revision. |
| **Off: wait for the next deploy** | `autoUpdate: false` | At the next deploy. |

Default and Off behave the same for an application VelaUX deploys. VelaUX pins every deploy to a version (the `app.oam.dev/publishVersion` annotation), and a pin holds a source that hasn't asked for anything, whatever the controller's `EnableSourceAutoUpdate` gate says. Only an explicit **On** keeps a source live under the pin. Pick **Off** when you want that written down, so the application means the same thing if it's ever deployed outside VelaUX.

<SourceAutoUpdate />

Auto update reaches components and traits. A workflow step reads each source once per run and keeps that value for the rest of it, so a changed source never re-runs a step or repeats an approval. More in [Re-dispatch when a value changes](/docs/next/platform-engineers/source/using-sources#re-dispatch-when-a-value-changes).

Turn **On** for values that are meant to move under a running application, such as a registry mirror or a feature flag, and leave the rest to deploys, where a change shows up in a revision you can roll back.

## Next

- [Expression Editor](./expressions.md): writing, completing and checking `$( )` expressions, and reading another component.
- [Using Sources](/docs/next/platform-engineers/source/using-sources): the same feature from the Application's YAML, with optional fields, status and what admission checks.
- [Built-in Sources](/docs/next/platform-engineers/source/built-in-sources): the SourceDefinitions KubeVela ships.

---
title: Expression Editor
description: Write $( ) expressions in VelaUX's forms, with completion, hover and checks as you type, and read another component's live output with $(component.<name>).
---

Some values aren't known when you write an application: the database host another component will publish, the region of the cluster it lands on, a registry address the platform team keeps in a Config. A `$( )` expression reads them at deploy time instead, so the application says where the value comes from rather than carrying a copy of it.

VelaUX's forms have an editor for these expressions. It offers what you can read as you type, shows the type of what you've written, checks it against the field it's going into, and offers a one-click fix where it knows one. An expression that doesn't check can't be saved.

![A component's Image field in ƒx mode holding $(component.db.output.data.), with the editor offering the db component's fields engine, host and port](../../resources/velaux-expressions-completion.png)

## What you need

Expressions are a KubeVela 1.12 feature. VelaUX reads the controller's feature gates, so the editor shows wherever the controller has them on:

| Where | What |
| --- | --- |
| The vela-core controller | The `EnableCelExpressions` feature gate. Off by default. See [Turning them on](/docs/next/end-user/cel-expressions#turning-them-on). |
| The application | **Expressions** switched on in the form, where the cluster runs in opt-in mode (`RequireCelExpressionOptIn`, the default). |

With the gate off, the forms show no **ƒx** and no **Expressions** switch. VelaUX picks a change to the gate up within a minute or so of the controller restarting with it.

## Write an expression

1. Open a component, trait or source, or a step in the [Workflow Studio](../delivery/workflow-studio.md).
2. If the form shows an **Expressions** switch at the top, switched off, switch it on. That sets `app.oam.dev/cel-expressions: "true"` on the application, and its expressions are read from its next deploy. Check first that none of its values mean `$(VAR)` the Kubernetes way, in `env`, `command` or `args`; write those as `$$(VAR)`.
3. Click the **ƒx** beside a field. The field becomes an expression editor. Typing `$(` into a plain field switches it too.
4. Write the expression. Click **ƒx** again to go back to a plain value; that clears the expression.

**ƒx** is offered on text, number, switch and select fields. A definition can keep a field literal with `+ui:expression=never`, and that field has no **ƒx**. A number or a switch that already holds a value becomes an expression of that value, so `3` becomes `$(3)` and keeps its type.

A whole-field expression keeps its type: `$(source.limits.replicas)` gives an integer to an integer field. An expression inside other text is turned into a string, as in `https://$(source.registry.host)/v2`.

## What you can read

What an expression can read depends on where it is. The editor only offers what's readable at that spot.

| Form | `context` | `source` | `component` | `steps` | `each` |
| --- | --- | --- | --- | --- | --- |
| Component properties | yes | yes | yes, every other component | | |
| Trait properties | yes | yes | yes, every component but the one it's on | | |
| Source properties | yes | the sources declared before it | | | |
| Workflow step properties, and a step's **If** | yes | yes | | yes | in a loop |
| A loop's **Expression** items | yes | yes | | yes | |

- `context` is the application, component and cluster the value is rendered for, such as `context.appName` and `context.namespace`.
- `source` is the application's [sources](./sources.md), by name.
- `component` is the application's other components. See [Read another component](#read-another-component).
- `steps` and `each` are other steps' outputs and a loop's current item. See [Loops](../delivery/workflow-studio.md#loops).

The full list for each root, and what KubeVela allows where, is in [Where they work](/docs/next/end-user/cel-expressions#where-they-work).

## Completion and hover

- `$`, `.` and `(` bring up suggestions: the roots, then fields under each, then the functions (`has`, `size`, `int`, `double`, `string`, `bool` and the string and list methods). Each comes with its type.
- Hover a path to see its type, its description and, where a definition declares it in CUE, the declaration with its constraints and default.
- Each `$( )` is shaded, so you can see where an expression stops and the literal text starts.

## Checks as you type

A moment after you stop typing, VelaUX checks the expression the way KubeVela will and puts a mark at the end of the field. Hover it for the message.

| Mark | Means |
| --- | --- |
| Green tick | It checks. The message says what it gives, such as `Evaluates to string`. |
| Red cross | It won't deploy: an unknown field, a syntax error, a type the field can't take (`this value is int, but the parameter expects string`), or a read KubeVela refuses. |
| Yellow warning | It may work, but VelaUX can't tell: the value's type isn't known, so a wrong one would only fail at render. Convert it, for example `int(...)`, and it's checked. |

The error is also underlined in place. Where VelaUX knows the fix, the message has a **Write ...** button that makes it, and the same fix is a quick fix on the underline.

A form with an expression that has an error won't save: its **Create** or **Update** button is disabled with **Fix the highlighted properties first**. The API refuses it too, so nothing that doesn't check reaches the application from another client either.

A read that may be absent going into a required field is flagged as well: guard it with `has()`, as in `$(has(source.flags.mirror) ? source.flags.mirror : "none")`.

## Read another component

`$(component.<name>)` reads another component of the same application, live, once that component is running. The reading component waits for it to be healthy before it renders, so a read also puts the two in order.

```
$(component.db.output.data.host)
$(component.db.outputs.webserviceExpose.metadata.name)
$(component["my-db"].output.metadata.name)
```

| Read | Gives |
| --- | --- |
| `component.<name>.output` | The component's workload, the resource its definition calls `output`. |
| `component.<name>.outputs.<resource>` | Another resource it renders, such as a trait's, by the name in the definition's `outputs`. |

The editor knows what's in each:

- **From the definitions.** KubeVela 1.12 stores the schema of each definition's `output` and `outputs` beside its parameter schema, and VelaUX types the fields from it, traits included. `status` is always there, typed as anything, since its controller decides what it holds.
- **From what's deployed.** Once the application has been deployed, the fields of the objects it actually applied are offered on top, so fields the definition doesn't declare show up too.

A definition with no stored output schema (one applied before KubeVela 1.12 or written without one) still works: its reads are typed as anything, so they're checked when you deploy rather than as you type.

After the name, `cluster("<name>")` and `namespace("<name>")` read the component in one particular place, where it's deployed to more than one. The editor offers them right after the component name, each once, with `cluster` before `namespace` when you use both.

### A name with a hyphen

`component.my-db` reads as `component.my` minus `db`. Read it by index: `component["my-db"]`. The editor completes hyphenated names that way, and a dotted one gets a red cross with the message `a component whose name has a hyphen is read by index` and a **Write component["my-db"]** fix.

### What it needs

`$(component.<name>)` needs KubeVela 1.12 (kubevela/kubevela#7397, first in v1.12.0-alpha.1) with `EnableCelExpressions` on, and the application opted in where the cluster asks for it. There's no gate of its own.

Read [Reading Other Components](/docs/next/end-user/reading-components) before relying on it: a read is answered while the workflow runs, so a change in the other component afterwards, such as a load balancer IP assigned later, doesn't reach the reader until the workflow runs again.

## Next

- [Application Sources](./sources.md): data from outside the application, read as `$(source.<name>)`.
- [Workflow Studio](../delivery/workflow-studio.md): expressions in workflow steps and loops.
- [Property Expressions](/docs/next/end-user/cel-expressions): the expression language itself, its functions, types and escaping.

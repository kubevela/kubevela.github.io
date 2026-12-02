---
title: Enable Addons
description: Find an addon in VelaUX, check what it needs and what it will install, then enable, upgrade or disable it, and install DefKit modules.
---

Addons are how a KubeVela platform picks up new capabilities: a controller, the definitions that use it, and the settings to wire them together. In VelaUX you can browse the addons your registries offer, see what an addon needs from your cluster and what it will put there before you commit to anything, and then enable it with a form rather than a string of `key=value` pairs.

Everything on this page needs the **Addon Management** permission (or **Admin**); see [VelaUX RBAC](../users/rbac.md). For the same work from the command line, see [Install Addons](/addons/getting-started/install).

## Find an addon

Open **Addons** under **Extension**. The page has three tabs:

| Tab | Shows |
| --- | --- |
| **Addons** | Every addon your registries offer, as cards, each with a badge: **Enabled**, **Enabling**, **Disabling**, **Suspended** or **Not enabled**. |
| **Installed** | The Applications enabled addons have installed. See [Addon applications](#addon-applications). |
| **VelaUX Plugins** | Plugins that extend VelaUX itself, not KubeVela. |

On **Addons**, narrow the list by registry with the picker (**All** by default), search by name and description, or tick one or more **Tags**. **Addon Registries** opens the registries this VelaUX reads from; see [Addon Registries](registries.md).

![The Addons tab with the registry picker on All, the search box, the Observability tag ticked, and addon cards such as o11y-definitions marked Enabled and grafana marked Not enabled](../../resources/velaux-addons-list.png)

Click a card to open the addon's drawer.

## Read the drawer

The drawer is everything VelaUX knows about the addon, top to bottom:

| Part | What it tells you |
| --- | --- |
| Warning bar | Shown for an addon from the `experimental` registry: it isn't meant for production. |
| **Version** | The versions the registry holds. Picking one reloads the drawer for that version, form and all. Under it, **This version requires** names the KubeVela and Kubernetes versions the addon asks for, where it declares them. |
| **Deployed Clusters** | For an addon that installs into member clusters, which clusters to put it on. `local` (the hub) is always included. |
| **Properties** | The addon's parameters as a form. The icon at the top right switches to a code editor and back, for values the form doesn't suit. |
| **Requirements** | What the addon needs from this cluster, each one **Met** or **Incompatible**. Hover a row for the reason. |
| **What will be installed** | The addons, crates and definitions enabling it will install, with the values you've entered. |
| **Dependencies** | Other addons this one needs, each a link to its own drawer. |
| **Definitions** | The component, trait, policy and workflow step types the addon brings. |
| **README** | The addon's own documentation. For an addon from the `KubeVela` or `experimental` registry, **Full docs on kubevela.io** opens its page in the [Addon Catalog](/addons/catalog). |

![The kruise-rollout drawer, not enabled: Version 1.5.2 with "This version requires KubeVela >=1.8.0-alpha.3, Kubernetes >=1.19.0-0", the Properties form, Requirements marked ready to enable, and What will be installed listing fluxcd as Installed](../../resources/velaux-addons-drawer.png)

## Check what an enable will do

Before an addon is enabled, VelaUX plans the enable against your cluster with the values in the form, and installs nothing while it does. The plan runs again shortly after you stop typing, so the two cards below the form always match what you've entered.

**Requirements** carries a badge for the whole card: **ready to enable**, or **can't enable** when anything is **Incompatible**. A requirement can depend on your values (an addon may need a newer KubeVela only for one way of installing it), so changing a property can change what's listed.

**What will be installed** splits into up to three lists:

| List | Each row |
| --- | --- |
| **Addons** | An addon this one enables first: **Install**, or **Installed** with the version you already have. |
| **Crates** | A crate the addon brings, with the values it passes the crate, and under it each of the crate's API lines. |
| **Definitions** | A definition the addon installs. |

A row marked **Skip** is part of the addon but doesn't apply to the values you've entered: a crate line or dependency used only for another option, say. Hover a row to see why it's in or out. If the values can't be planned at all, such as a parameter that doesn't match the addon's schema, the card shows the error instead.

## Enable an addon

Fill in the properties, pick a version if you want something other than the latest, and choose **Enable**.

Beside the button, one line sums up the plan, for example `Will enable fluxcd first · 4 definitions`. When a requirement isn't met, it says so (`Can't enable: a requirement is not met`) and **Enable** stays off until the cluster or your values change.

While the addon installs, its badge reads **Enabling** and the drawer checks back every few seconds. Once it's running:

- A status bar reads **Addon status is** followed by the state of the addon's Application, with **Check the details** linking to that Application.
- **Endpoints**, where the addon exposes any addresses outside the cluster, lists them.

![The fluxcd drawer, enabled: "Addon status is running" with Check the details, its version and properties, the definitions it brings, and the Disable and Upgrade buttons](../../resources/velaux-addons-enabled.png)

## Upgrade an addon

To move an enabled addon to another version, or to change its properties, make the change in the drawer and choose **Upgrade**.

Some addons mark versions that change how they work, such as definitions that are dropped or renamed. When an upgrade crosses one of those, VelaUX stops and asks first: the dialog lists each breaking change with its message and the versions it sits between, and the definitions the new version leaves out that your Applications still use, with those Applications named. Tick each change to accept it, then **Upgrade**.

<!-- screenshot: velaux-addons-upgrade-check.png: the "This upgrade changes how ... works" dialog with one breaking change ticked and the definitions still in use listed -->

## When the cluster changes after an enable

An addon is rendered against the cluster as it was when you enabled or last upgraded it. If the cluster changes since, for instance an API the addon looks for is added or removed, the drawer of an enabled addon shows **Cluster changed since this addon rendered**, with:

- **Changes**: what changed, from and to.
- **Requirements**: a requirement the cluster no longer meets, with the badge **next render fails**.
- **Applies at**: what renders the addon again, such as an upgrade or saving changed properties.

Nothing re-renders on its own; the addon keeps running as it was until one of those happens.

## Disable an addon

Choose **Disable** and confirm. Disabling removes the addon's Application and with it what the addon installed. VelaUX refuses while an Application still uses one of the addon's definitions, and it doesn't check other addons, so disable the ones that depend on it first.

An addon that another Application installed can't be enabled, upgraded or disabled here; the drawer shows **Managed by application** with that Application's namespace and name, and the buttons are off. Change it in that Application instead; see [Addons an Application installs](registries.md#addons-an-application-installs).

## Addon applications

The Applications enabled addons install, `addon-fluxcd` and the like, are kept out of the Applications list so they don't crowd your own. Find them on the **Installed** tab, with the addon each belongs to, its health, how many of its components are healthy, and when it was last updated.

Click one to open it. An addon's Application is read-only in VelaUX: you can look at its configuration, status and resources, but changes go through the addon's drawer.

![The Installed tab listing addon Applications, such as addon-velaux and addon-fluxcd, with their addon, a Healthy status, healthy components out of all, and when each was updated](../../resources/velaux-addons-installed.png)

## DefKit modules (experimental)

[DefKit](/docs/next/platform-engineers/defkit/overview) lets you write definitions in Go. A [module](/docs/next/platform-engineers/defkit/modules) is a set of them in a repository, and VelaUX can install one for you, show what it would change, and keep it up to date.

DefKit in VelaUX is experimental, and it needs the `defkit` addon, which renders modules in a Job. Until that addon is enabled, the **DefKit** page says so and **Add module** is off.

### Add a module

Open **DefKit** under **Extension** and choose **Add module**:

| Field | Sets |
| --- | --- |
| **Name** | The module's name: lower-case letters, digits and hyphens. It can't be changed later. |
| **Source** | Pick a built-in repository, or type any git repository URL or Go module path. |
| **Version** | A branch, tag or commit for a repository; a module version otherwise. Latest when empty. |
| **Name prefix** | Added to every definition name, to keep a module's definitions apart from others of the same name. |
| **Definition types** | Components, Traits, Policies, Workflow steps. All of them when none is ticked. |
| **Deletion policy** | **Retain** keeps a definition when the module drops it or is uninstalled; **Delete** removes it with them. A definition can override this. |
| **Auto update** | Render and apply on a schedule, without review, **Every** so often (at least `5m`, such as `10m` or `1h`). Definitions the module doesn't own are never taken over. |

With **Auto update** off the button reads **Render and review**; with it on, **Render and apply**.

![The Add DefKit module dialog with the name docs-example, the built-in KubeVela definitions repository picked as Source and main as Version, above the Name prefix, Definition types and Deletion policy fields](../../resources/velaux-defkit-add.png)

### Review and apply

A module renders in a Job first, so its page shows **Rendering** for a moment. When it's ready, the **Review** tab shows what applying it would do, grouped:

| Group | Means |
| --- | --- |
| **New** | Definitions the cluster doesn't have yet. |
| **Changed** | Definitions this module owns that would change. |
| **Unchanged** | Definitions that are already as the module has them. |
| **Already exists, not from this module** | Definitions of the same name that something else installed. They're skipped unless you tick them to take them over, which makes this module their owner. |
| **No longer in the module** | Definitions the module used to install. They're kept unless you tick them, except those whose deletion policy is delete. |

Choose **Apply**. If the module rendered again since you opened the review, VelaUX asks you to review the new render first. A module with pre- or post-apply hooks says so, since VelaUX doesn't run them; use `vela def apply-module` for those.

![A module's Review tab reading "8 changes · 8 definitions", with the Apply button and the group Already exists, not from this module, each row with a Take over box](../../resources/velaux-defkit-review.png)

Each module installs through its own Application in `vela-system`, so its definitions are tracked and garbage collected like any other resource. The **Definitions** tab lists what it installed and what happens to each on removal; **Status** shows that Application's workflow and the resources it tracks. **Update** changes the module's source or options, and **Uninstall** removes it.

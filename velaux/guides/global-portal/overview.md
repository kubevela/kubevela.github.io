---
title: Global Portal
---

import PortalRequest from '@site/src/components/VelauxDocs/PortalRequest';

Most organisations running KubeVela in more than one region end up with a hub per region, each with its own VelaUX. That's one tab, one sign-in and one set of bookmarks per hub, and no page that answers "what's unhealthy anywhere right now?".

The **Global Portal** is a VelaUX started in portal mode, in front of those hubs. People sign in once, pick a hub from the top of the sidebar, and work on it exactly as they would on that hub's own VelaUX. The All Hubs pages read every hub at once.

<PortalRequest />

## Portals and hubs

| Term | Is |
| --- | --- |
| **Hub** | A KubeVela control plane with its own VelaUX, installed with the `velaux` addon. It's what you have today. |
| **Global Portal** | A VelaUX installed with the `velaux-portal` addon. It has no KubeVela behind it: it holds the list of hubs and signs people in, and every page it shows comes from a hub. |
| **Join token** | A one-hour, one-use token made on the portal. A hub that has it adds itself to the portal. |
| **Portal Access Key** | A key a hub makes for the portal. The portal sends it with every call to that hub. |
| **Portal trust** | What a hub believes about the portal: the portal's signing key, and its identity provider if it has one. |

## When to use one

A Global Portal is worth it when you run **more than one hub** and want:

- one sign-in, and one place to find any application on any hub;
- the All Hubs pages: what's unhealthy now, which definition versions differ between hubs;
- each hub to keep its own users, roles and admins, rather than merging them into one big VelaUX.

With a single hub you don't need one. VelaUX on its own does everything a hub does, and a hub keeps working on its own after it joins a portal.

## What stays on each hub

The portal holds no Kubernetes credential for any hub. Each hub's VelaUX is still the only thing that talks to its hub and spokes, and still decides who may do what there:

| On the Global Portal | On each hub |
| --- | --- |
| Sign-in, for everyone | Users, projects, roles and permission sets |
| The hub registry and each hub's Portal Access Key | What each user may see and change |
| The All Hubs pages, and [Rollouts](./rollouts.md) (experimental, off by default) | Applications, clusters, addons, definitions |
| Its own admins, keys and integrations | Its own admins, keys and integrations |

Being an admin on one hub grants nothing on another, and being a portal admin grants nothing on any hub.

## How a request reaches a hub

When you open a hub's page through the portal, say `/hubs/eu/applications`, the portal sends the call on to that hub's VelaUX with two things:

- the hub's **Portal Access Key**, proving the call comes from the portal;
- an **identity**, proving who is signed in: your own ID token from the identity provider where the portal signs in through one, or a token the portal signs, which lasts five minutes.

The hub checks both, finds you by your verified email, and handles the call as if you had signed in to it. Someone the hub hasn't seen before is added with no roles, so they see nothing there until the hub's admin grants access. Your portal session token never leaves the portal.

## The security model in plain words

- **A hub trusts the portal to say who is signed in, and nothing more.** Platform roles that reach a hub on a portal-signed identity are held to that hub's [portal roles setting](./portal-trust.md#platform-roles), which allows none by default.
- **A stolen Portal Access Key is only as strong as the users it can prove.** It acts as nobody on its own, and it can be limited to the portal's networks.
- **People are matched by email, never by username**, so "aoife" on one hub can't be mistaken for a different Aoife on another.
- **Each hub's VelaUX runs on a [narrow role](../../operate/narrow-role.md)** and acts as the user on the cluster, so a request through the portal can do no more than that user could with `kubectl`.
- **A hub can choose whose sign-ins it takes**, by sign-in provider or group, and the portal leaves that hub out for everyone else.

## All Hubs pages

| Page | Shows |
| --- | --- |
| Hubs | Every hub: reachable or not, its address, labels and KubeVela version. **Manage Hubs** adds when each hub's key ends. |
| Applications | Every application on every hub, with health; filter to what's unhealthy now |
| Projects, Clusters | The same lists, across hubs |
| Definitions, Addons | Grouped by name, showing when hubs run different versions |

![Applications across every hub](../../resources/global-portal-all-applications.png)

![Definitions across hubs, flagging the ones that differ](../../resources/global-portal-all-definitions.png)

Each hub has 15 seconds to answer. A hub that's down shows as unreachable on its row and the page carries on without it. Rows link to the hub's own page, where any change is made. Answers are cached for a short while, so most pages don't wait on the hubs at all.

Hubs may run different KubeVela releases side by side. Each hub's pages show only what that hub supports.

## In this guide

Read these in order the first time:

1. [Plan a Global Portal](./plan.md): where the portal goes, and what has to reach what.
2. [Install the Global Portal](./install.md): the `velaux-portal` addon, the first admin and sign-in.
3. [Connect hubs](./connect-hubs.md): with a join token, or by adding a hub by hand.
4. [TLS between the portal and hubs](./tls.md): public certificates, a private CA, or certificates VelaUX makes itself.
5. [A portal and a hub on one cluster](./same-cluster.md): the whole thing on one cluster, step by step.
6. [Manage hubs](./manage-hubs.md): labels, keys and their lifetimes, moving and removing hubs.

Then, as you need them:

- [Portal trust on a hub](./portal-trust.md): what a hub takes on the portal's word.
- [Sign-in and users across hubs](./sign-in.md): SSO, how users are matched, SCIM.
- [Access keys](../users/access-keys.md) and [permission sets](../users/permission-sets.md): for scripts and CI.
- [VelaUX's narrow role](../../operate/narrow-role.md) and [upgrading to it](../../operate/upgrade-narrow-role.md).
- [Set up without the UI](./headless.md): install, join and sign in from scripts and CI alone.
- [Rollouts across hubs](./rollouts.md) (experimental).
- [Troubleshooting](./troubleshooting.md): the errors you might see, and what to do about each.

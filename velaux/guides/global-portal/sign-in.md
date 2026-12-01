---
title: Sign-in and Users Across Hubs
---

import HubIdentity from '@site/src/components/VelauxDocs/HubIdentity';

People sign in once, to the Global Portal, and each hub sees them as if they had signed in to it. This page covers single sign-on, how a hub matches the person it's given, and provisioning users and groups from your identity provider with SCIM.

## Single sign-on

The portal and each hub sign in through [Dex](https://dexidp.io/docs/), like any VelaUX. Enable the `dex` addon and add a connector for your identity provider first:

```shell
vela addon enable dex
vela config create my-idp --template dex-connector -n vela-system type=oidc ...
```

Then set sign-in when you install, so it's applied at every start and locked in **Platform settings**:

```shell
vela addon enable velaux-portal sso=true publicURL=https://portal.example.com dexConfigSecret=dex-config
```

The dex addon reads its config from the Secret `dex-config`. The portal writes its own to `velaux-portal-dex-config` unless `dexConfigSecret` says otherwise, so that it never overwrites a hub's on the same cluster; name `dex-config` to sign in through the dex addon.

| Parameter | Does |
| --- | --- |
| `sso` | `true` signs in through Dex; `false` sets local sign-in the same way. Unset leaves it to **Platform settings**. Needs `publicURL` and a Dex connector. |
| `disablePasswordLogin` | With `sso`, no password sign-in anywhere: Dex holds no passwords and the setup page is never offered. |
| `publicURL` | The address users reach VelaUX at. Dex's issuer and callback are built from it. |
| `dexConfigSecret` | The Secret in `vela-system` the portal writes Dex's config to: `dex-config` for the dex addon. The install makes it empty, and the portal fills it in. |
| `dexServer` | Dex's Service, which the portal proxies `/dex` to. Unset is the dex addon's. |
| `initAdminSecret` | A Secret in `vela-system`, with the keys `username`, `password` and `email`, the first admin is made from at the first start. Set, the first visitor can't set up the admin. See [Install the Global Portal](./install.md#2-make-the-first-admin). |
| `platformRoles` | Identity provider groups whose members hold platform roles, kept in step at every SSO sign-in, such as `{"platform-admins": ["admin"]}`. Roles given by hand are kept. |

The `velaux` addon on each hub takes the same parameters. A hub doesn't need SSO of its own for its users to come through the portal.

`publicURL` must be https, and each hub must be able to reach the portal's Dex at `<publicURL>/dex`, with a certificate the hub's own system trusts: that's where a hub checks the ID tokens the portal passes on. On a portal beside a hub on [one cluster](./same-cluster.md), the two share one Dex, so run SSO on the portal only.

Without `sso`, an admin can still switch sign-in in **Platform settings**, under **User authentication configuration**. **Password sign-in** can be switched off there once an admin has signed in through SSO.

## How a hub knows who you are

Each request the portal sends a hub carries a token saying who is signed in. Which token depends on how you signed in:

<HubIdentity />

| You signed in | The hub is given | The hub checks |
| --- | --- | --- |
| Through SSO, and the hub's [portal trust](./portal-trust.md) names the portal's identity provider and client ID | Your own ID token from the identity provider | Its signature, audience, expiry and a verified email |
| Any other way, such as a password | A token the portal signs | The portal's signature, and that it's at most 5 minutes old |

The portal keeps each SSO user's refresh token so it can renew their ID token. When the SSO session has ended, you're asked to sign in again.

The hub then finds you:

1. **By verified email, never by username.** Someone the hub hasn't seen before is made as `portal-<hash of the email>`, with no roles, so they see nothing until the hub's admin grants access.
2. **A disabled user is refused**, as they would be at the hub's own sign-in.
3. From there the request goes through the hub's normal permissions, and VelaUX acts as you on the cluster. Nothing on the hub can tell a portal request from a sign-in.

A hub may take only some of the portal's users, by how they signed in or by group: see [Choosing whose sign-ins to take](./portal-trust.md#choosing-whose-sign-ins-to-take). The portal leaves that hub out for everyone else.

Platform and project roles that reach a hub on the portal's word are limited by the hub's portal trust, and none are taken by default: see [Platform roles](./portal-trust.md#platform-roles) and [Project roles](./portal-trust.md#project-roles).

## Users and groups with SCIM

Every VelaUX serves SCIM 2.0 at `/scim/v2`, so your identity provider can create, disable and group users before they ever sign in. Set it up on **Platform settings**, under **User provisioning (SCIM)**:

1. Choose how long the secret lives (**Never**, **90 days** or **1 year**) and click **Generate secret**.
2. Copy the secret when it's shown. It isn't shown again.
3. Give your identity provider the **SCIM endpoint** and the secret as its bearer token.

![SCIM settings on the Global Portal](../../resources/global-portal-scim.png)

Two secrets may work at once, so you can move the provider to a new one before revoking the old. When every secret has ended, VelaUX says SCIM has stopped.

**Personal details:** VelaUX always keeps a provisioned user's display name, email and groups. Anything more the provider sends (given name, family name, full name, job title, department) is kept only where you switch it on under **Store personal details**; the rest is dropped as it arrives. Switching a detail off erases it from every user when you save.

**When the identity provider deletes a user,** the user is disabled and kept, so they come back as themselves if the provider brings them back. You choose what else happens:

| Choice | Does |
| --- | --- |
| Keep everything | Nothing more |
| Clear personal details | Erases the details above |
| Mask who they were | Also shows their name and email masked, such as `K*** T***` and `k***@example.com`, until the provider brings them back |

A change that would leave no admin able to sign in is refused.

### Behind a Global Portal

Point your identity provider at the **portal**, not at each hub. A hub that trusts a portal won't make SCIM secrets of its own:

![A hub's SCIM settings once it trusts a portal](../../resources/global-portal-hub-scim.png)

The portal sends each user's groups to the hub on every request, signed. Each hub turns them into roles through its own **Group Mappings** page, so one group can mean a different role on each hub. Roles a hub gives through a group are recorded as such: leaving the group takes them away, and roles given by hand stay.

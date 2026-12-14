---
title: Portal Trust on a Hub
---

A hub that has joined a Global Portal keeps a **portal trust**: what it believes about the portal, and what it lets the portal's users do. It's saved when the hub joins with a join token, and a hub admin can review and change it on **Service Keys**, under **Portal trust**, or with `GET` and `PUT /api/v1/portal_trust`.

| Setting | Says |
| --- | --- |
| Login provider (issuer) | The identity provider the portal signs people in with |
| Portal client ID (audience) | The portal's client ID at that provider |
| Portal key | The public key the portal signs identities with |
| Let the Global Portal name users without proving who they are | Development only: the hub takes a bare name from the portal, with no token at all. Off by default, and off on every hub that joins with a token. |
| Platform roles on the Global Portal's word | How far a portal-signed identity's platform roles are taken |
| Project roles from the Global Portal's groups | How far the project roles the portal's groups give are taken |
| Sign-ins taken through the Global Portal | Which of the portal's sign-in connectors this hub takes |
| Groups required through the Global Portal | Groups someone must be in for this hub to take them |
| CI jobs through the Global Portal | Job token issuers this hub checks itself, and the accounts jobs may act as |

![Portal trust on a hub's Service Keys page](../../resources/global-portal-portal-trust.png)

## How the hub knows who you are

Every call from the portal carries the hub's Portal Access Key and an identity. The identity is one of:

- **Your own ID token from the identity provider**, when its issuer and audience match the first two settings. The hub checks the signature with the provider itself and needs a verified email. The portal can't forge this one.
- **A token the portal signs**, for everyone else: local users, and people whose provider the hub doesn't trust directly. It's checked against the portal key, is good for that hub only, and lasts five minutes. The hub has the portal's word for this one.

Either way the hub finds you by email, adds you with no roles if you're new, and refuses you if you've been disabled there.

## Platform roles

Platform roles, admin among them, are where a portal's word counts most. This setting decides how far platform roles are taken when they reach the hub on a **portal-signed** identity, for example from the portal's groups:

| Choice | Platform roles from the portal |
| --- | --- |
| None (default) | Allow nothing. Project roles still apply. |
| View only | List and read definitions, clusters, namespaces, targets, addons, addon registries and projects |
| All, admin included | Taken in full |

:::caution
**All, admin included** means anyone who controls the portal can make themselves an admin on this hub. Choose it only if this hub's admins trust the portal's admins with exactly that.
:::

An identity checked against your own identity provider isn't held to this setting, since the hub didn't take the portal's word for it.

## Project roles

Project roles that the portal's groups give through this hub's group mappings have a setting of their own, **Project roles from the Global Portal's groups**:

| Choice | Project roles from the portal's groups |
| --- | --- |
| None (default) | None are given |
| View only | Only roles whose every permission lists or views. The built-in `project-viewer` reads config values, so it isn't one. |
| All | Taken in full |

Project roles given by hand are always taken, and so are roles from a group in your own identity provider token, since the hub checks that token itself. So with SCIM through the portal, set this to **View only** or **All** for the portal's groups to put anyone in this hub's projects.

## Choosing whose sign-ins to take

By default a hub takes everyone the portal signs in. Two settings narrow that. Both can also be set from the addon, which applies them at every start.

| Setting | Addon parameter | Example |
| --- | --- | --- |
| Sign-ins taken | `portalAllowedConnectors` | `["okta-eu"]`; `local` is the portal's own password users |
| Groups required | `portalRequiredGroups` | `["eu-access"]` |

Anyone else is refused before the hub keeps any record of them, and the portal leaves the hub out of what they see. The portal's own password users carry no groups, so a hub that requires a group never takes them. Neither setting applies to service accounts or CI jobs.

## CI jobs

A CI job signed in to the portal through a token integration reaches hubs as a service account. A hub may check the job's own token as well, rather than taking the portal's word for it:

- **CI providers** (**Add CI provider**): the issuer and audience of job tokens this hub checks itself, such as GitHub Actions' `https://token.actions.githubusercontent.com`. A job from a provider not listed here acts as the portal's own account of that name, on the portal's word.
- **Accounts CI jobs may act as**: the service accounts a job may reach this hub as. Others are refused. Each acts with its own roles here, so grant them only what a job should do.

A job account must exist on the hub before you can name it here. It's made the first time the portal calls as it, so run the job once, then come back and add it.

## When the trust drifts

The portal checks each hub's trust against what it needs, such as after its identity provider or signing key changed. A hub that no longer matches is flagged in the **Trust** column of the portal's **Manage Hubs**. Update the issuer, audience or portal key here to match, with the values under **What each hub should trust** on the portal's **Manage Hubs**. [Manage hubs](./manage-hubs.md#when-the-portal-changes) lists each flag and what it means.

A hub trusts one portal at a time. A hub added with **Add Hub** rather than a join token has its trust set here by its admin: see [Connect hubs](./connect-hubs.md#2-set-the-hubs-portal-trust-on-the-hub).

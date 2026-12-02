---
title: Access Keys
description: Give scripts, CI jobs and dashboards their own credential for the VelaUX API, held to the permission sets you name, or let them sign in with a token their platform already gives them.
---

An access key is a credential for a machine, not a person: a script, a CI job, a dashboard. It's sent the same way a session token is:

```shell
curl -s https://velaux.example.com/api/v1/applications \
  -H "Authorization: Bearer vsk_..."
```

Use a key rather than a user's password: it names exactly what it may do, it can be limited to a network and an expiry, and revoking it touches nothing else. A machine whose platform already hands it a token can skip the key altogether with a [token integration](#token-integrations).

## Kinds

| Kind | Acts as | May do |
| --- | --- | --- |
| Personal Access Key | The person who made it | What its [permission sets](./permission-sets.md) name, never more than that person may do at the time of each call |
| Service Access Key | A service account | What its permission sets name, never more than the account's roles, or than its maker may do |

Making a key of either kind takes permission to make keys (`serviceKey` `create`), which by default only admins have. Admins see every key on **Service Keys**.

A **service account** is a user for machines. Make one on **Users** with **New User**, choosing **Service account** as its **Kind**: it has no password or email, and never signs in. Grant it roles as you would anyone. Disabling or deleting it stops its keys.

## Make a key

On **Service Keys**, in the **Admin** section of the user menu, choose **New Key** and pick its **Kind**. On a hub, an admin also sees **Portal Access Key**, and the dialog opens on it: see [Behind a Global Portal](#behind-a-global-portal). A key names at least one [permission set](./permission-sets.md) under **Permission sets**, or rules of its own under **More permissions**. It may also carry:

![The New Service Key dialog for a Personal Access Key: Kind, Name, Expires, Permission sets and More permissions, with Allowed from further down](../../resources/velaux-access-keys-new.png)

| Limit | Does |
| --- | --- |
| **Expires** | When it stops working. At most the VelaUX's key lifetime (the `serviceKeyLifetime` install option, 90 days by default), which is also the default. |
| **Allowed from** | Networks (CIDRs) it may be used from. |

The key is shown once: copy it then. VelaUX keeps only a hash of it. The `vsk_` prefix makes a leaked key easy to scan for.

From the API, with a session or a key allowed to make keys:

```shell
curl -s -X POST https://velaux.example.com/api/v1/service_keys \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"name": "nightly-report", "scope": "personal", "permissions": ["applications-read"], "allowedFrom": ["10.20.0.0/16"]}'
```

For a service key, set `"scope": "service"` and `"account": "<service account>"`.

To see what a key may do, use **Check Access** on **Permission Sets**: see [Effective permissions](./permission-sets.md#effective-permissions).

## Rotate a key

A key rotates itself, keeping every limit:

```shell
curl -s -X POST https://velaux.example.com/api/v1/service_keys/self/rotate \
  -H "Authorization: Bearer vsk_..."
```

The answer holds the new key, which lives as long as the old one was made to. The old one keeps working for an hour, so whatever holds it can switch over, then stops. **Service Keys** shows when and from where each key was last used, which helps find a key that should have been retired.

## Revoke a key

On **Service Keys** with **Revoke**, or `DELETE /api/v1/service_keys/<id>`. It stops at once.

## Switch keys off

Once machines sign in with [token integrations](#token-integrations) instead, you can switch Personal or Service Access Keys off on **Integrations**, under **How machines sign in here**, each kind by itself:

| | Allowed (default) | Switched off |
| --- | --- | --- |
| Making a key of that kind | Works | Refused |
| Existing keys of that kind | Work | Refused, not deleted. Switching back restores them until they expire. |
| Token integrations | Work | Work |

The same settings can name users and groups whose keys may only read, whatever their permission sets allow. Keys they already made are held to it too.

![How machines sign in here, on Integrations: personal access keys allowed, service access keys switched off, and the auditors group under Read-only keys for](../../resources/velaux-access-keys-machine-access.png)

## Token integrations

A machine whose platform already gives it a token can sign in with that, so there's no secret to keep: a GitHub Actions job, a pod's projected ServiceAccount token, an Okta API service app, or any other OIDC issuer.

On **Integrations**, add the issuer, then rules: claims to match (such as GitHub's `repository` and `ref`) and the service account and permission sets a match acts with. No rule, no access. **Test** shows which rule a pasted token would match, and why, without signing anything in.

Integrations can also be set at install, with the `tokenIntegrations` option; those can only be changed there. See [Token integrations](../../operate/install-options.md#token-integrations).

## Behind a Global Portal

A hub joined to a [Global Portal](../global-portal/overview.md) has a third kind, the **Portal Access Key**. The hub makes one when it joins, or a hub admin mints one for [Add Hub](../global-portal/connect-hubs.md#with-add-hub). It carries the portal's calls for whoever the portal proves is signed in, with that person's roles on the hub. It names no permission sets, and switching keys off never stops it.

Keys made on the portal itself work across hubs. On the portal's **New Key**, **Only hubs labelled** limits a key to hubs with labels such as `env=dev`; other hubs are not found to it. The key reaches each hub as its maker, or as its service account, and each hub's own roles still decide what comes back:

```shell
# every application on every hub the key may reach
curl -s https://portal.example.com/api/v1/all/applications \
  -H "Authorization: Bearer vsk_..."

# one hub's applications
curl -s https://portal.example.com/hubs/eu/api/v1/applications \
  -H "Authorization: Bearer vsk_..."
```

A portal's service account reaches each hub as that hub's copy of it, made with no roles the first time. The hub's admin grants it project roles there; a copy can't hold platform roles. The permission sets a portal key names must exist on every hub it reaches: see [Behind a Global Portal](./permission-sets.md#behind-a-global-portal). Keys on the portal last up to the portal's own `serviceKeyLifetime`: see [Keys and how long they last](../global-portal/manage-hubs.md#keys-and-how-long-they-last).

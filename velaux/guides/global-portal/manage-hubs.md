---
title: Manage Hubs
---

Once hubs are connected, the portal looks after most of it: it checks each hub every 30 seconds, replaces each hub's key before it ends, and flags a hub whose portal trust no longer fits. This page covers what's left for you.

Everything here is on the portal's **Manage Hubs** page, for its admins, or for an [access key](../users/access-keys.md) holding the `hubs-read`, `hubs-write`, `hubs-delete` or `hubs-join` permission sets.

## Edit a hub

**Edit** on a hub's row changes its alias, labels, URL and CA bundle, and can swap its key. The name can't change: it's the hub's address in the portal. Leave **Service key** empty to keep the key it has.

```shell
curl -s -X PUT https://portal.example.com/api/v1/hubs/eu-west \
  -H "Authorization: Bearer $PORTAL_KEY" -H "Content-Type: application/json" \
  -d '{"alias": "EU West", "labels": {"region": "eu-west-1", "env": "prod"}, "url": "https://velaux.eu.example.com"}'
```

A `PUT` sets the hub's alias, labels, URL and CA bundle all at once, so send the ones you're keeping too.

## Group the hub switcher

Hubs are grouped by their `region` label until you choose otherwise. **Group hubs by** on **Manage Hubs** takes any label key, or none:

```shell
curl -s -X PUT https://portal.example.com/api/v1/hub_settings \
  -H "Authorization: Bearer $PORTAL_KEY" -H "Content-Type: application/json" \
  -d '{"groupBy": "env"}'
```

## Keys and how long they last

| Credential | Made by | Lasts | Replaced |
| --- | --- | --- | --- |
| Join token | The portal | One hour, one use | Make a new one |
| Portal Access Key | Each hub, for the portal | The hub's `serviceKeyLifetime` (90 days by default) | By the portal, at `hubKeyRenewAt` (67%) of its life |
| A portal-signed identity | The portal, per call | Five minutes, for one hub | On every call |
| Access keys on the portal | People and admins | Up to the portal's `serviceKeyLifetime` | By [rotating](../users/access-keys.md#rotate-a-key) |

The portal keeps each hub's key in a Secret named `velaux-hub-<hub>` in its datastore namespace, `velaux-portal` by default. Of everything the addons install, only the portal's ServiceAccount may read Secrets there.

### How the portal renews a hub's key

When a hub's key is `hubKeyRenewAt` percent through its life (60 days into 90, with the defaults), the portal asks the hub for a replacement with the key itself (`POST /api/v1/service_keys/self/rotate` on the hub). The hub makes a new key with the same limits and lifetime, and ends the old one an hour later. The portal stores the new one and logs:

```text
the portal's key for hub eu-west was replaced; the new one ends 2027-03-01T10:00:00Z
```

**Key ends**, on **Manage Hubs**, shows when each hub's current key ends. A key made before keys had an end says so; mint a new one on the hub and set it on the hub (below).

To change how soon keys are replaced:

```shell
vela addon upgrade velaux-portal hubKeyRenewAt=50
```

### Replace a hub's key by hand

After a leak, or for a key that never ends:

1. On the hub, **Service Keys**, **New Key**, kind **Portal Access Key**, as in [Connect hubs](./connect-hubs.md#1-mint-a-portal-access-key-on-the-hub).
2. On the portal, **Edit** the hub and paste it into **Service key**.
3. On the hub, **Revoke** the old Portal Access Key on **Service Keys**. It stops at once.

## When the portal changes

Each hub's portal trust holds a copy of the portal's signing key and, with SSO, its issuer and client ID. If those change on the portal (it moves to SSO, its `publicURL` changes, or its signing key is replaced, say on a reinstall), hubs no longer match. Every 30 seconds the portal reads each hub's trust, and flags a hub that doesn't fit with **Needs fixing** in the **Trust** column. Hover over it to see why:

| The hub | Means |
| --- | --- |
| does not trust this portal's login provider, so refuses everyone signed in with it | Its issuer or client ID differs from the portal's |
| does not trust this portal's key, so refuses everyone with a local account here | Its portal key differs from the portal's |
| lets the portal name users without proof of who they are | **Let the Global Portal name users...** is on. Development only. |
| takes every platform role, admin included, on this portal's word, so whoever controls this portal controls it | Its platform roles setting is **All, admin included** |

To fix the first two, copy the values from **What each hub should trust** on **Manage Hubs** into the hub's **Service Keys**, **Portal trust**, and save. The other two are choices for the hub's admin: see [Portal trust on a hub](./portal-trust.md).

A hub on a VelaUX too old to say what it trusts shows `Not told`.

## Move a hub to another URL

Change **URL** on **Edit**. If the new address has a certificate from another CA, change **CA bundle** with it. The hub's addon parameters don't need to match: `portal.hubURL` is only sent when the hub joins.

## Remove a hub

On the portal, **Remove** on the hub's row, or:

```shell
curl -s -X DELETE https://portal.example.com/api/v1/hubs/eu-west \
  -H "Authorization: Bearer $PORTAL_KEY"
```

The portal deletes its record of the hub and the hub's key. The hub is gone from the switcher and the All Hubs pages straight away.

On the hub, to finish the job:

1. **Revoke** the Portal Access Key on **Service Keys** (a joined hub names it `portal`), so the key is dead even if a copy survived somewhere.
2. Clear **Portal trust**, if this hub won't be used through a portal again.
3. Take the `portal` parameters out of the addon with `vela addon enable velaux` and the hub's other parameters, then delete the join token Secret. (`vela addon upgrade` keeps parameters, so it can't remove them.)

## Reconnect a hub

A hub joins a given portal once. After you remove it, restarting it with a fresh join token does nothing, since it has joined that `portal.url` already. Reconnect it with [Add Hub](./connect-hubs.md#with-add-hub) instead: mint a new Portal Access Key on the hub and add it on the portal. Its portal trust is still in place, unless you cleared it.

## Move a hub to another portal

A hub trusts one portal at a time. To move it, join the new portal with a token from it, and a new `portal.url`:

```shell
kubectl -n vela-system create secret generic velaux-join-new --from-literal=token=vjt_...
vela addon upgrade velaux portal.url=https://portal-new.example.com portal.joinTokenSecret=velaux-join-new
```

Since `portal.url` is new to it, the hub joins at start, and its portal trust is replaced with the new portal's. The old portal can no longer prove anyone to it: remove the hub there, and revoke the old portal's key on the hub.

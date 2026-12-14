---
title: Connect Hubs
---

import JoinFlow from '@site/src/components/VelauxDocs/JoinFlow';

A hub is any KubeVela control plane with VelaUX installed from the `velaux` addon, on the same VelaUX release as the portal or later. There are two ways to connect one:

- **With a join token** (recommended): the portal admin makes a token, and the hub's install uses it to add itself at start. The portal checks it can reach the hub before taking it, and the hub's [portal trust](./portal-trust.md) is set for you.
- **With Add Hub**: the hub's admin mints a Portal Access Key on the hub and sets its portal trust by hand, and the portal's admin adds the hub on **Manage Hubs**.

Either way, the end state is the same: the portal holds the hub's address and a key the hub made for it, and the hub knows how to check who the portal says is signed in.

## The hub's address

Whichever way you choose, the portal calls the hub at its **hub URL**. It must be:

- `https://`, since the portal sends the hub's key with every call (plain `http://` only to `localhost`, for development);
- the hub's VelaUX at the root, with no path or query: `https://velaux.eu.example.com`, not `https://example.com/velaux`;
- reachable from the portal, with a certificate the portal trusts, or one whose CA you give it. See [TLS](./tls.md).

The hub's **name** is lower case letters, digits and `-`, 2 to 31 characters, such as `eu-west`. It's the hub's address in the portal (`/hubs/eu-west/...`) and can't be changed later.

## With a join token

### 1. Make a join token, on the portal

On **Manage Hubs**, choose **Join Token**. Copy the token: it starts `vjt_`, works for one hour, lets one hub join, and isn't shown again. The dialog also gives the commands for the hub's cluster, with the token filled in.

![The Join Token dialog](../../resources/global-portal-join-token.png)

:::tip
The dialog fills in `portal.url` from the address your browser is on. If you opened the portal by port-forward, that's `http://localhost:8000`, which a hub can't use: replace it with the portal's real address.
:::

From a script, with an [access key](../users/access-keys.md) made on the portal holding the `hubs-join` permission set:

```shell
curl -s -X POST https://portal.example.com/api/v1/hubs/join_tokens \
  -H "Authorization: Bearer $PORTAL_KEY"
```

```json
{ "token": "vjt_...", "expiresAt": "2026-12-01T15:04:05Z" }
```

A token made by a key limited to hub labels (such as `env=dev`) lets only a hub joining with those labels in.

### 2. Put the token in a Secret, on the hub's cluster

The Secret goes in `vela-system`, with the token under the key `token`:

```shell
kubectl -n vela-system create secret generic velaux-join --from-literal=token=vjt_...
```

Make it before the next step: the hub's VelaUX reads it as an environment variable, and won't start while the Secret is missing.

### 3. Point the hub's addon at the portal

For a hub that already runs VelaUX, `vela addon upgrade` adds the `portal` parameters and keeps the ones you set before:

```shell
vela addon upgrade velaux \
  portal.url=https://portal.example.com \
  portal.hubName=eu-west \
  portal.hubURL=https://velaux.eu.example.com \
  portal.hubAlias="EU West" \
  portal.hubLabels.region=eu-west-1 \
  portal.hubLabels.env=prod \
  portal.keyAllowedFrom="{203.0.113.0/28}" \
  portal.joinTokenSecret=velaux-join
```

For a new hub, use `vela addon enable velaux` with the same parameters, plus the hub's own (`domain`, `secretName` and so on).

| Parameter | Required | Does |
| --- | --- | --- |
| `portal.url` | Yes | The portal's address: https, with no path |
| `portal.hubName` | Yes | The hub's name in the portal |
| `portal.hubURL` | Yes | Where the portal reaches this hub's VelaUX: https, with no path |
| `portal.joinTokenSecret` | Yes | The Secret in `vela-system` holding the join token, under `token` |
| `portal.hubAlias` | No | The name people see in the hub switcher |
| `portal.hubLabels` | No | The hub's labels, such as `region` and `env` |
| `portal.keyAllowedFrom` | No | The networks (CIDRs) the key this hub makes for the portal may be used from: the portal's egress addresses |
| `portal.hubCABundle` | No | A PEM CA bundle the portal checks this hub's certificate against, if the portal doesn't already trust its issuer |
| `portal.portalCASecret` | No | A Secret in `vela-system` whose `ca.crt` this hub checks the portal's certificate against, if the hub's system doesn't already trust its issuer |

:::note
`portal.keyAllowedFrom` is checked against the address each call to the hub comes from. If the hub sits behind an ingress, that's the ingress controller, unless the hub's `trustedProxies` names the ingress controller's network, so VelaUX believes its `X-Forwarded-For`.
:::

### What happens when the hub starts

<JoinFlow />

1. The hub makes a **Portal Access Key** for the portal, limited to `portal.keyAllowedFrom`.
2. It sends the key, its name, address and labels to the portal, with the join token, at `POST <portal.url>/api/v1/hub_join`. A hub serving its own certificate with `serviceTLS` sends its CA too, unless `portal.hubCABundle` is set.
3. The portal checks the token, then calls the hub at `portal.hubURL` with the key. Only if that works does it add the hub and use the token up.
4. The portal answers with what the hub should trust: its signing key, and, with SSO, its issuer and client ID. The hub saves these as its [portal trust](./portal-trust.md).

When the join fails:

| The portal | The hub |
| --- | --- |
| Can't be reached, or can't reach the hub yet | Tries again, 10 seconds later and then at longer gaps, up to a minute apart. The token stays usable until its hour is up. |
| Refuses the join (the token is used or expired, the name is taken, the URL is wrong) | Logs why and stops. Fix the cause, put a new token in the Secret, and restart the hub's VelaUX. |

A refused join leaves no key behind on the hub. See [Troubleshooting](./troubleshooting.md#joining) for each message.

A hub joins a portal once per join token. Later starts with the same token don't join again; a new token in the Secret joins it again, which is how a hub the portal removed comes back (see [Reconnecting a hub](./headless.md#reconnecting-a-hub)). A hub still listed on the portal is refused a second join under its name and keeps working as it was.

### 4. Check it

On the hub:

```shell
kubectl -n vela-system logs deploy/velaux-server | grep -i portal
```

```text
joined the portal at https://portal.example.com as hub eu-west
```

On the portal's **Manage Hubs**, the hub is listed with:

- **CA bundle**: `Own CA` when the portal checks the hub against a CA it was given, `System` when it uses its own trust store;
- **Trust**: `As needed` once the portal has checked the hub's portal trust (within 30 seconds);
- **Key ends**: when the portal's key for this hub ends. The portal replaces it well before then.

On **Hubs**, it shows as reachable, with its KubeVela version.

![Hubs, each reachable with its KubeVela version](../../resources/global-portal-hubs.png)

### Leave the token Secret in place

The used token is worth nothing to anyone, but the hub's VelaUX still reads the Secret at every start while `portal.joinTokenSecret` is set. Delete the Secret and the next restart fails. To tidy up, take the `portal` parameters out of the addon first (with `vela addon enable velaux` and the hub's other parameters), then delete the Secret. The hub stays joined: its portal trust is kept in its own records.

## With Add Hub

Use this for a hub you can't redeploy, or to reconnect a hub that joined the portal before (it won't join the same portal twice).

### 1. Mint a Portal Access Key, on the hub

On the hub's VelaUX, open **Service Keys** and choose **New Key**:

| Field | Value |
| --- | --- |
| Kind | **Portal Access Key** |
| Name | Such as `portal` |
| Expires | Leave it for the longest the hub allows (its `serviceKeyLifetime`, 90 days by default). The portal replaces it before then. |
| Allowed from | The portal's egress addresses, such as `203.0.113.0/28` |

Copy the key when it's shown: it starts `vsk_` and isn't shown again.

From the API, with an admin's session or key on the hub:

```shell
curl -s -X POST https://velaux.eu.example.com/api/v1/service_keys \
  -H "Authorization: Bearer $HUB_TOKEN" -H "Content-Type: application/json" \
  -d '{"name": "portal", "scope": "portal", "allowedFrom": ["203.0.113.0/28"]}'
```

The answer's `key` is the Portal Access Key.

### 2. Set the hub's portal trust, on the hub

The hub needs to know the portal's signing key, and, with SSO, its identity provider. Get the values from the portal's **Manage Hubs**, under **What each hub should trust**, or from its API:

```shell
curl -s https://portal.example.com/api/v1/hub_settings/trust \
  -H "Authorization: Bearer $PORTAL_TOKEN"
```

```json
{ "issuer": "https://portal.example.com/dex", "audience": "velaux", "portalKey": "vQI9PHQC..." }
```

On the hub's **Service Keys** page, under **Portal trust**, fill in **Portal key**, and with SSO **Login provider (issuer)** and **Portal client ID (audience)**, then **Save**. Leave **Let the Global Portal name users without proving who they are** off. The other settings are covered in [Portal trust on a hub](./portal-trust.md).

![Portal trust on a hub's Service Keys page](../../resources/global-portal-portal-trust.png)

:::caution
`PUT /api/v1/portal_trust` sets the whole portal trust at once: every field you leave out is cleared. Read it with `GET /api/v1/portal_trust` first and send it back with your changes.
:::

### 3. Add the hub, on the portal

On **Manage Hubs**, choose **Add Hub**:

| Field | Value |
| --- | --- |
| Name | The hub's name, such as `eu-west` |
| Alias | The name people see, such as `EU West` |
| Labels | `key=value`, such as `region=eu-west-1` and `env=prod` |
| URL | The hub URL, such as `https://velaux.eu.example.com` |
| Service key | The Portal Access Key from step 1 |
| CA bundle | Only if the hub's certificate isn't from a CA the portal trusts |

From the API, with a key holding `hubs-write`:

```shell
curl -s -X POST https://portal.example.com/api/v1/hubs \
  -H "Authorization: Bearer $PORTAL_KEY" -H "Content-Type: application/json" \
  -d '{"name": "eu-west", "alias": "EU West", "labels": {"region": "eu-west-1", "env": "prod"},
       "url": "https://velaux.eu.example.com", "key": "vsk_..."}'
```

Unlike a join, Add Hub doesn't call the hub first. The hub shows as unreachable on **Hubs** until the portal can reach it with the key, which it tries every 30 seconds.

### 4. Check it

As for a join: on **Hubs** the hub is reachable, and on **Manage Hubs** its **Trust** column says `As needed`. If it says **Needs fixing**, hover over it to see what the hub's portal trust is missing.

## After a hub connects

Open the hub from the hub switcher. You land on its pages as yourself, and the first time the portal acts for you, the hub adds you as a user with **no roles**, named `portal-<hash>`, unless it already has a user with your email, who you then are.

So a portal admin sees nothing on a new hub at first. That's by design: roles on a hub come from the hub. Its admin grants access the usual ways:

- by hand, on the hub's **Users** page;
- through the hub's **Group Mappings**, from your identity provider's groups, as far as the hub's [portal trust](./portal-trust.md#project-roles) allows.

![The hub switcher, grouped by region](../../resources/global-portal-switcher.png)

The switcher lists only the hubs that take you: a hub that [requires a group](./portal-trust.md#choosing-whose-sign-ins-to-take) you aren't in is left out.

Next: [TLS between the portal and hubs](./tls.md), or [Manage hubs](./manage-hubs.md).

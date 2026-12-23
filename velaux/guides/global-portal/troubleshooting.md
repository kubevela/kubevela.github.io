---
title: Troubleshooting the Global Portal
---

Most problems show up in one of three places: the hub's log while it joins, the portal's **Hubs** and **Manage Hubs** pages, or an error with a code when someone opens a hub through the portal. API errors come as JSON with a code and a message:

```json
{ "BusinessCode": 27004, "Message": "the hub's URL must be an https address with no path (http only for localhost)" }
```

The logs to read:

```shell
kubectl -n vela-system logs deploy/velaux-server          # a hub
kubectl -n vela-system logs deploy/velaux-portal-server   # the portal
```

## Installing

**The addon fails to enable on a fresh cluster**, on a Role in the datastore namespace (`velaux-portal` or `kubevela`). The addon makes the namespace in the same step as the Role, and the Role is checked first. A fix is planned in the addons. Until then, make the namespace first, labelled as the addon's:

```shell
kubectl create namespace velaux-portal
kubectl label namespace velaux-portal app.oam.dev/name=addon-velaux-portal app.oam.dev/namespace=vela-system
```

For the hub's addon, the namespace is `kubevela` and the name label `addon-velaux`.

**The hub's pod sits in `CreateContainerConfigError`.** The Secret named by `portal.joinTokenSecret` or `portal.portalCASecret` doesn't exist in `vela-system`, or lacks its key (`token`, `ca.crt`). Make it; the pod starts on its own. This also happens if you delete the token Secret while the `portal` parameters are still set: see [Leave the token Secret in place](./connect-hubs.md#leave-the-token-secret-in-place).

**No one can set up the admin.** With `initAdminSecret` or `sso=true` the setup page is never offered. Look in the log for `the first admin is not made from the Secret`, which says what's wrong with the Secret. With `sso=true`, give your admins' group the `admin` role with `platformRoles`.

## Joining

The hub tries to join at every start until it has joined. Look for lines with `portal` in the hub's log.

| The hub logs | Means | Do |
| --- | --- | --- |
| `joined the portal at <url> as hub <name>` | It worked | Nothing |
| `joining the portal at <url>, trying again in 10s: ...` | Not refused, just not done yet. The reason follows; the next rows cover the usual ones. | Fix the reason; the hub keeps trying |
| `... x509: certificate signed by unknown authority` | The hub doesn't trust the portal's certificate | Give the hub the portal's CA with `portal.portalCASecret`. See [TLS](./tls.md#a-private-ca). |
| `... no such host`, `connection refused`, `i/o timeout` | The hub can't reach `portal.url` | Check DNS and the network path from the hub to the portal |
| `the portal URL "<url>" must be https (http only for localhost)` | `portal.url` is http | Use the portal's https address |
| `the Global Portal cannot reach the hub at <url> with the key it brought: ...` | The portal took the token but couldn't call the hub back. The token is kept for another try. | See [Reaching hubs](#reaching-hubs): the same causes apply |
| `not joining the portal at <url>: the portal refused the join: ...` | Refused. The hub stops trying. | Fix what the message says, put a new token in the Secret, and restart the hub's VelaUX |

The reasons a portal refuses a join:

| Code | Message | Do |
| --- | --- | --- |
| 27008 | the join token is invalid, has ended, or has been used; ask the portal's admin for a new one | Make a new token. Tokens last an hour and work once. |
| 27002 | a hub with this name already exists | Choose another `portal.hubName`, or remove the old hub on the portal first |
| 27004 | the hub's URL must be an https address with no path (http only for localhost) | Fix `portal.hubURL`: `https://host[:port]`, nothing after it |
| 27007 | hub labels follow Kubernetes label syntax: ... | Fix `portal.hubLabels` |
| 26017 | this service key only manages hubs carrying its labels | The token was made by a key limited to hub labels. Join with those labels, or use a token from an unlimited key. |

**The hub restarts but doesn't join again.** A hub joins a given `portal.url` once, and remembers it. If it was removed from the portal since, reconnect it with [Add Hub](./connect-hubs.md#with-add-hub).

## Reaching hubs

A hub shows as **Unreachable** on **Hubs** when the portal's last check (every 30 seconds, 10 seconds each) failed. The reason is in the hub's health, from the API:

```shell
curl -s https://portal.example.com/api/v1/hubs/eu-west -H "Authorization: Bearer $PORTAL_TOKEN"
```

| `health.error` | Means | Do |
| --- | --- | --- |
| `... x509: certificate signed by unknown authority` | The portal doesn't trust the hub's certificate | Give the portal the hub's CA: **Edit** the hub, **CA bundle**. See [TLS](./tls.md#a-private-ca). |
| `... x509: certificate is valid for ..., not ...` | The certificate doesn't name the hub URL's host | Use a URL the certificate names, or a certificate that names it |
| `the hub refused the portal's service key` | The hub answered 401 or 403 to the key: it was revoked, it ended, or the call came from outside its **Allowed from** | Check the key on the hub's **Service Keys**. Behind an ingress, see the note on [`keyAllowedFrom`](./connect-hubs.md#3-point-the-hubs-addon-at-the-portal). Mint a new key and set it on the hub if need be. |
| `the hub answered <status>` | The hub answered, but not with its system info | Check that the hub URL is the root of the hub's VelaUX, not another service |
| `... context deadline exceeded`, `connection refused` | No answer within 10 seconds | Check the network path from the portal to the hub, and the hub's VelaUX |

## Opening a hub through the portal

These come back from the hub, through the portal, when someone opens its pages.

| Code | Message | Means | Do |
| --- | --- | --- | --- |
| 26009 | the user's identity token is not one this hub trusts; sign in again | The hub couldn't check who the portal says you are. Its portal trust has the wrong portal key or issuer, or, with SSO, it can't reach the issuer to check your token. The hub's log says which: `identity token refused: ...`, `identity token from <issuer> refused: ...` or `portal-signed identity refused: ...`. | Fix the hub's **Portal trust** with the values from the portal's **What each hub should trust**. With SSO, check the hub reaches `<publicURL>/dex` over https with a certificate its system trusts. |
| 26013 | your sign-in has ended; sign in again to read hubs | Your SSO session ended, so the portal can't renew your ID token | Sign in to the portal again |
| 26012 | your account has no email address, and hubs know people by email; ask an admin to add one | Hubs match people by email | Add an email to the user on the portal, or have the identity provider send a verified one |
| 26018 | this hub does not take sign-ins from the login provider you used | The hub's `portalAllowedConnectors` leaves your connector out | Expected, if the hub is meant for others. See [Choosing whose sign-ins to take](./portal-trust.md#choosing-whose-sign-ins-to-take). |
| 26025 | this hub takes only members of certain groups, and you are in none of them | The hub's `portalRequiredGroups` names groups you aren't in. Local portal users carry no groups. | As above |
| 26023 | the Global Portal maps this CI job to an account this hub does not let it act as: ... | A CI job reached a hub that doesn't list its account | Add the account under **Accounts CI jobs may act as** on the hub |
| 26020 | this hub has a user of its own with the Global Portal service account's name; rename one of them | A portal service account and a hub user share a name | Rename one |
| 26001 | the service key is invalid | The portal's key for this hub doesn't work any more | See `the hub refused the portal's service key`, above |

**You get in, but see nothing.** That's a hub doing its job: you arrived as a new user with no roles. The hub's admin grants roles on the hub's **Users** page or through its **Group Mappings**. A portal admin is not an admin on any hub. If you're an admin on the hub already, under the same email, and still see nothing outside projects, your platform roles are being held to the hub's [platform roles setting](./portal-trust.md#platform-roles), which takes none on a portal-signed identity by default. Signing in to the portal through SSO, with the hub trusting the portal's issuer, brings them in full.

**A hub is missing from the switcher.** It requires a group you aren't in, or doesn't take your sign-in provider. See [Choosing whose sign-ins to take](./portal-trust.md#choosing-whose-sign-ins-to-take).

## Managing hubs

| Code | Message | Do |
| --- | --- | --- |
| 27001 | the hub does not exist | Check the name. A key limited to hub labels also gets this for hubs outside them. |
| 27003 | the hub's key must be a service key from that hub (vsk_...) | Paste a Portal Access Key minted on the hub |
| 27004 | the hub's URL must be an https address with no path (http only for localhost) | Use `https://host[:port]` |
| 27005 | the hub cannot be reached | The hub didn't answer in time. Check it on **Hubs**. |
| 26011 | the portal trust needs https issuers with their audiences, a base64 Ed25519 portal key, ... | On a hub's **Portal trust**: the issuer must be https and needs a client ID; the portal key is the value from **What each hub should trust** |
| 26024 | the login providers and groups this hub takes are set by the install; change them there | Change `portalAllowedConnectors` or `portalRequiredGroups` on the hub's addon |
| 26006 | a service key may live at most 90 days; rotate it before then | The expiry asked for is past the VelaUX's `serviceKeyLifetime` |

## Still stuck

Turn up nothing in the logs? Check the basics from inside each cluster:

```shell
# from the hub's cluster: can it reach the portal?
kubectl -n vela-system run portal-check --rm -it --restart=Never --image=curlimages/curl -- \
  curl -sv https://portal.example.com/api/v1/system_info

# from the portal's cluster: can it reach the hub?
kubectl -n vela-system run hub-check --rm -it --restart=Never --image=curlimages/curl -- \
  curl -sv https://velaux.eu.example.com/api/v1/system_info
```

A JSON refusal for want of a sign-in is a good sign here: the address is right and TLS works, and only the token is missing. A TLS error or no answer at all points at the network or the certificate.

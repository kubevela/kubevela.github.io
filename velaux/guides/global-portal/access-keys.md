---
title: Access Keys
---

An access key is a credential for a machine, not a person: a script, a CI job, a dashboard. It's sent the same way a session token is:

```shell
curl -s https://velaux.example.com/api/v1/applications \
  -H "Authorization: Bearer vsk_..."
```

## Kinds

| Kind | Made by | Acts as | May do |
| --- | --- | --- | --- |
| Personal Access Key | Anyone, for themselves | The person who made it | What its permission sets name, never more than that person may do at the time of each call |
| Service Access Key | An admin | A service account | What its permission sets name, never more than the account's roles |
| Portal Access Key | A hub, on joining a Global Portal, or a hub admin, for [Add Hub](./connect-hubs.md#with-add-hub) | Whoever the portal proves is signed in | That user's roles on the hub. It names no permission sets, and can't be switched off. |

A **service account** is a user for machines, made on **Users**, with no password or email. It never signs in. Grant it roles as you would anyone. Disabling or deleting it stops its keys.

## Make a key

On **Service Keys**, choose **New Key**. A Personal or Service key names at least one [permission set](./permission-sets.md), or rules of its own. It may also carry:

![The New Key dialog](../../resources/global-portal-new-key.png)

| Limit | Does |
| --- | --- |
| Expires | When it stops working. At most the VelaUX's key lifetime (`serviceKeyLifetime`, 90 days by default). |
| Allowed from | Networks (CIDRs) it may be used from |
| Hub labels | On a Global Portal, the hubs it may reach, such as `env=dev`. Other hubs are not found to it. |

The key is shown once. VelaUX keeps only a hash of it. The `vsk_` prefix makes a leaked key easy to scan for.

From the API, with a session or a key allowed to make keys:

```shell
curl -s -X POST https://velaux.example.com/api/v1/service_keys \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"name": "nightly-report", "scope": "personal", "permissions": ["applications-read"], "allowedFrom": ["10.20.0.0/16"]}'
```

For a service key, set `"scope": "service"` and `"account": "<service account>"`.

## Through a Global Portal

A key made on the portal reaches each hub as its maker, or as its service account. The portal proves who that is to each hub, as it does for a signed-in person, so each hub's own roles still decide what comes back:

```shell
# every application on every hub the key may reach
curl -s https://portal.example.com/api/v1/all/applications \
  -H "Authorization: Bearer vsk_..."

# one hub's applications
curl -s https://portal.example.com/hubs/eu/api/v1/applications \
  -H "Authorization: Bearer vsk_..."
```

A service account reaches each hub as that hub's copy of it, made with no roles the first time. The hub's admin grants it project roles there. A copy may not hold platform roles.

## Rotate a key

A key rotates itself, keeping every limit:

```shell
curl -s -X POST https://velaux.example.com/api/v1/service_keys/self/rotate \
  -H "Authorization: Bearer vsk_..."
```

The answer holds the new key. The old one stops working. Last-used time and address are shown on **Service Keys**, which helps find a key that should have been retired.

## Revoke a key

On **Service Keys**, or `DELETE /api/v1/service_keys/<id>`. It stops at once.

## Switching keys off

Once machines sign in with [token integrations](#token-integrations) instead, you can switch Personal or Service Access Keys off on **Integrations**, under **How machines sign in here**, each kind by itself:

| | Allowed (default) | Switched off |
| --- | --- | --- |
| Making a key of that kind | Works | Refused |
| Existing keys of that kind | Work | Refused, not deleted. Switching back restores them until they expire. |
| Portal Access Keys | Work | Work |
| Token integrations | Work | Work |

The same settings can name users and groups whose keys may only read, whatever their permission sets allow. Keys they already made are held to it too.

![How machines sign in here, on Integrations](../../resources/global-portal-integrations.png)

## Token integrations

A machine whose platform already gives it a token can sign in with that, so there's no secret to keep: a GitHub Actions job, a pod's projected ServiceAccount token, an Okta API service app, or any other OIDC issuer.

On **Integrations**, add the issuer, then rules: claims to match (such as GitHub's `repository` and `ref`) and the service account and permission sets a match acts with. No rule, no access. **Test** shows which rule a pasted token would match, and why, without signing anything in.

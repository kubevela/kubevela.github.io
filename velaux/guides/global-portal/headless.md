---
title: Set Up Without the UI
---

A Global Portal and its hubs can be installed and joined from a pipeline, with nobody signing in to either. The portal trusts your pipeline's own identity, so there's no password, access key or join token to store anywhere:

1. The portal's install names the tokens it trusts, and what they may do.
2. Your pipeline signs in to the portal with its own short-lived token and asks for a join token.
3. It puts the join token in a Secret on the hub's cluster and installs the hub, which joins the portal as it starts.

Everything here works the same with the `velaux` and `velaux-portal` addons: the values are the addons' parameters.

## 1. Install the portal, trusting your pipeline

A token integration names a provider whose tokens machines sign in with, and rules saying which tokens act as which service account. Declared at install, the portal makes the service account, grants it the permission sets its rules name, and keeps it that way at every start. An integration set by the install can't be changed in the UI or the API, only in the install.

For GitHub Actions in the repository `acme/platform`:

```yaml
# portal-values.yaml
mode: portal
publicURL: https://portal.example.com
domain: portal.example.com
secretName: portal-tls
tokenIntegrations:
  - name: ci
    type: github
    issuer: https://token.actions.githubusercontent.com
    audience: velaux-portal
    rules:
      - claims:
          - {claim: repository, value: acme/platform}
          - {claim: ref, value: refs/heads/main}
        account: hub-joiner
        permissions: [hubs-join]
```

```shell
helm install velaux-portal kubevela/velaux -n vela-system -f portal-values.yaml
```

| Field | What |
| --- | --- |
| `type` | `github`, `okta`, `kubernetes` or `oidc`. Each suggests the claims worth matching on. |
| `issuer` | The tokens' `iss`. The portal finds the provider's signing keys by OIDC discovery there, or at `jwksURL`. |
| `audience` | What the tokens' `aud` must hold. Ask your provider for tokens with this audience. |
| `caBundle` | The PEM CA to trust when fetching the signing keys, for a provider whose certificate isn't publicly trusted. |
| `rules` | Checked in order; the first whose claims all match wins. A claim matches by `equals` unless it sets `op: prefix`, or `op: glob` where globs are switched on. |
| `account` | The service account a matching token acts as. The install makes it; an account of that name made by hand is never taken over. |
| `permissions` | The [permission sets](../users/permission-sets.md) the account holds and its tokens may use. `hubs-join` mints join tokens and nothing else. |

Drop an integration from the values and the next start removes it and disables its service account, kept for what it did.

## 2. Get a join token from your pipeline

The pipeline asks its platform for a token with the portal's audience and sends it as the bearer token. Nothing secret is stored: the token lasts minutes.

GitHub Actions, with `permissions: id-token: write` on the job:

```shell
OIDC=$(curl -s -H "Authorization: Bearer $ACTIONS_ID_TOKEN_REQUEST_TOKEN" \
  "$ACTIONS_ID_TOKEN_REQUEST_URL&audience=velaux-portal" | jq -r .value)
JOIN=$(curl -sf -X POST -H "Authorization: Bearer $OIDC" \
  https://portal.example.com/api/v1/hubs/join_tokens | jq -r .token)
```

A join token joins one hub, once, within the hour.

## 3. Install the hub

```shell
kubectl --context eu-1 -n vela-system create secret generic portal-join --from-literal=token="$JOIN"
helm --kube-context eu-1 install velaux kubevela/velaux -n vela-system \
  --set portal.url=https://portal.example.com \
  --set portal.hubName=eu-1 \
  --set portal.hubURL=https://velaux-eu-1.example.com \
  --set portal.joinTokenSecret=portal-join
```

The hub joins as it starts, and logs `joined the portal at https://portal.example.com as hub eu-1`. Leave the Secret in place: the hub reads it at every start, and joins again only when the token in it changes.

## Reconnecting a hub

A hub the portal removed joins again when given a new join token: run step 2, replace the Secret's token, and restart the hub with `kubectl -n vela-system rollout restart deploy/velaux-server`. The hub drops the key it made for its earlier join.

A hub still listed on the portal is refused a second join under the same name: remove it first, with a service account that also holds `hubs-delete`.

## A Kubernetes ServiceAccount instead

A Job, or anything with `kubectl`, can sign in as a ServiceAccount, with no CI provider at all. Trust the cluster's ServiceAccount issuer and name the account in a rule:

```yaml
tokenIntegrations:
  - name: cluster
    type: kubernetes
    issuer: https://kubernetes.default.svc.cluster.local   # kubectl get --raw /.well-known/openid-configuration
    audience: velaux-portal
    caBundle: |                                              # the cluster's CA, from the kube-root-ca.crt ConfigMap
      -----BEGIN CERTIFICATE-----
      ...
    rules:
      - claims:
          - {claim: sub, value: system:serviceaccount:vela-system:hub-bootstrap}
        account: hub-joiner
        permissions: [hubs-join]
```

```shell
OIDC=$(kubectl -n vela-system create token hub-bootstrap --audience velaux-portal --duration 10m)
```

The portal reads the issuer's signing keys without credentials. Managed clusters such as EKS and GKE publish them; on other clusters, let anyone read them:

```shell
kubectl create clusterrolebinding service-account-issuer-discovery-public \
  --clusterrole=system:service-account-issuer-discovery --group=system:unauthenticated
```

and make sure the API server allows anonymous requests (`--anonymous-auth=true`, the Kubernetes default, which some distributions turn off).

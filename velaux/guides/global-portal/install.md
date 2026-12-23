---
title: Install the Global Portal
---

The Global Portal is the `velaux-portal` addon: the same VelaUX image as a hub, started in portal mode. This page installs it, makes its first admin and sets up sign-in. [Connect hubs](./connect-hubs.md) comes next.

If you haven't yet, read [Plan a Global Portal](./plan.md) first: it covers where the portal goes and what needs to reach it.

## Before you start

| You need | Why |
| --- | --- |
| A cluster, with KubeVela installed for the addon | The addon is installed through KubeVela; the Helm chart needs nothing from it. The portal reads nothing from KubeVela either way. |
| An address for the portal, such as `https://portal.example.com` | People sign in there, and hubs join there |
| A certificate for that address, from a CA your browsers and hubs trust | Hubs only join a portal over https. See [TLS](./tls.md). |
| For SSO, the `dex` addon and a connector for your identity provider | The portal signs people in through Dex, like any VelaUX |

To run the portal beside a hub on one cluster, follow [A portal and a hub on one cluster](./same-cluster.md) instead.

## 1. Enable the addon

The smallest install, reached by port-forward:

```shell
vela addon enable velaux-portal
```

The `velaux` Helm chart installs the same portal, with the same parameters as values (see [Install VelaUX](../../getting-started/install.md) to add the chart repository):

```shell
helm install velaux-portal kubevela/velaux -n vela-system --set mode=portal
```

Each install of the chart is one VelaUX: a hub and a portal on one cluster are two releases. The chart refuses to change an installed release's `mode`; uninstall it and install again instead.

For a real install, expose it on its address with an ingress, and sign in through SSO:

```shell
vela addon enable velaux-portal \
  domain=portal.example.com \
  gatewayDriver=traefik \
  secretName=portal-tls \
  sso=true \
  dexConfigSecret=dex-config \
  publicURL=https://portal.example.com \
  platformRoles.platform-admins="{admin}"
```

`secretName` names a TLS Secret in `vela-system` for the ingress, which you make yourself, by hand or with cert-manager.

### Parameters

These are the ones that matter for a portal. Every one can be changed later with `vela addon upgrade velaux-portal <parameter>=<value>`, which keeps the parameters you set before. `vela addon enable` with new parameters replaces them all.

| Parameter | Default | Does |
| --- | --- | --- |
| `domain` | none | Makes an ingress for this host, to the server's port 8000 |
| `gatewayDriver` | `nginx` | `nginx` or `traefik`, for the ingress |
| `secretName` | none | The TLS Secret for the ingress |
| `serviceType` | `ClusterIP` | `ClusterIP`, `NodePort` or `LoadBalancer`, for the `velaux-portal-server` Service |
| `nodePort` | `30001` | The node port, with `serviceType=NodePort` |
| `serviceTLS` | `false` | Also serve https on port 8443, for hubs on this cluster. See [TLS](./tls.md#servicetls-https-inside-the-cluster). |
| `localHub` | `false` | Keep a join token for the hub on this cluster, which joins with `joinLocalPortal`. See [A portal and a hub on one cluster](./same-cluster.md). |
| `replicas` | `1` | Server replicas |
| `dbType` | `kubeapi` | Where the portal keeps its records: `kubeapi`, `mongodb`, `mysql` or `postgres` |
| `database` | `velaux-portal` | With `kubeapi`, the namespace its records and Secrets live in; never `vela-system` |
| `dbURL` | none | The connection URL for the other database types |
| `sso` | unset | `true` signs in through Dex, `false` sets local sign-in. Applied at every start and locked in **Platform settings**. Unset leaves it to **Platform settings**. |
| `disablePasswordLogin` | unset | With `sso`, no password sign-in at all |
| `dexConfigSecret` | `velaux-portal-dex-config` | The Secret in `vela-system` the portal writes Dex's config to: `dex-config` for the dex addon |
| `publicURL` | none | The address people reach the portal at. Dex's issuer is `<publicURL>/dex`, which hubs check SSO sign-ins against. Needed with `sso`. |
| `initAdminSecret` | none | A Secret in `vela-system` the first admin is made from. See below. |
| `platformRoles` | none | Identity provider groups whose members hold platform roles, such as `{"platform-admins": ["admin"]}`, kept in the ConfigMap `velaux-portal-platform-roles` |
| `tokenIntegrations` | none | Providers whose tokens machines sign in with, set only here. See [Install with no UI](./headless.md). |
| `serviceKeyLifetime` | `2160h` | The longest a key made on the portal lives (90 days), at least `2h` |
| `hubKeyRenewAt` | `67` | How far through its life, in percent, each hub's key is replaced (1 to 99) |
| `allHubsCacheSize` | `512` | MiB of hubs' answers each replica keeps for the All Hubs pages |
| `trustedProxies` | none | Networks (CIDRs) of proxies in front of the portal, whose `X-Forwarded-For` is believed |
| `rateLimits` | VelaUX's defaults | Calls and sign-in tries each caller may make, per replica |
| `enableRollouts` | `false` | Offer the experimental [Rollouts](./rollouts.md) |
| `serviceAccountName` | `kubevela-ux-portal` | The portal's ServiceAccount |

What the portal's ServiceAccount may do, so you know what you're installing:

- in its datastore namespace, read and write ConfigMaps (its records) and Secrets (each hub's key, its signing key and its users' sign-ins);
- in `vela-system`, read ConfigMaps, update its own branding ConfigMap, read and update the Secrets it names (its Dex config, with `serviceTLS` its serving certificate, with `localHub` the local hub's join token, and `initAdminSecret`), and hold one Lease. It creates nothing there: the install makes each of these empty for it to fill, since a Secret create would let it mint a token for any ServiceAccount in `vela-system`.

It reads nothing from KubeVela, impersonates no one, and holds no credential for any hub's cluster.

## 2. Make the first admin

Choose one of three:

| Way | When | How |
| --- | --- | --- |
| The setup page | Local sign-in, trying it out | Open the portal: the first visitor sets up the admin |
| `initAdminSecret` | Installs as code; anything reachable before you are | Make the Secret, then name it at install |
| `platformRoles` | `sso=true` | Your identity provider's admin group gets the `admin` role at sign-in |

With `initAdminSecret` or `sso=true`, the setup page is never offered, so nobody can take the admin account by getting there first.

For `initAdminSecret`, make the Secret in `vela-system` with the keys `username`, `password` and `email`:

```shell
kubectl -n vela-system create secret generic portal-admin \
  --from-literal=username=admin \
  --from-literal=password='Choose-One-123' \
  --from-literal=email=admin@example.com

vela addon upgrade velaux-portal initAdminSecret=portal-admin
```

The admin is made from it at the first start where the portal has no users at all. The username is lower case letters, digits and `-`, 2 to 31 characters; the password 8 to 16 characters with a letter and a number. If the Secret can't be read or used, the portal logs why (`the first admin is not made from the Secret ...`) and starts with no admin. Fix the Secret and restart the portal.

## 3. Set up single sign-on

Skip this for local accounts. With SSO, hubs check each person's own ID token rather than taking the portal's word for who they are, which is why it's the recommended setup.

```shell
vela addon enable dex
vela config create my-idp --template dex-connector -n vela-system type=oidc ...
vela addon upgrade velaux-portal sso=true publicURL=https://portal.example.com dexConfigSecret=dex-config
```

`dexConfigSecret=dex-config` points the portal at the Secret the dex addon reads; without it, the portal keeps its Dex config in `velaux-portal-dex-config`, apart from any hub's.

`publicURL` must be https: Dex's issuer is built from it, and a hub refuses an issuer that isn't. Each hub must be able to reach `https://portal.example.com/dex` and trust its certificate. [Sign-in and users across hubs](./sign-in.md) has the rest: connectors, `platformRoles`, SCIM.

## 4. Open it

Through the address you gave it, or by port-forward:

```shell
vela port-forward -n vela-system addon-velaux-portal 8000:8000
```

Sign in as the admin and open **Manage Hubs**. It's empty for now.

![Manage Hubs, with three hubs joined](../../resources/global-portal-manage-hubs.png)

Expand **What each hub should trust** to see the portal's key, and, with SSO, its issuer and client ID. A hub that joins with a join token takes these by itself; a hub you add by hand needs them copied to it.

## Check it

```shell
vela status addon-velaux-portal -n vela-system
kubectl -n vela-system logs deploy/velaux-portal-server | grep -i 'serv'
```

The application is `running`, and the log shows `HTTP APIs are being served on: 0.0.0.0:8000` (and, with `serviceTLS`, `HTTPS APIs are being served on: 0.0.0.0:8443`).

Next: [Connect hubs](./connect-hubs.md).

## Removing it

Disabling the addon (or `helm uninstall` of the chart) removes what the install made. It leaves what the portal keeps as it runs, so enabling it again picks up where it left off:

- its datastore namespace (`velaux-portal` by default), holding its records, each hub's key and its users' sign-ins;
- in `vela-system`, the Secret `velaux-token-signing-key-<install>` its sessions are signed with, and its group mappings ConfigMap `velaux-portal-rbac-cm`;
- the Secrets, branding ConfigMap and Lease the install made for it in `vela-system`, which are kept on purpose so a reinstall reuses its serving certificate and Dex config.

To remove it for good, delete those too. Hubs that joined it keep its key until they are pointed elsewhere; remove the `portal` settings from each hub.

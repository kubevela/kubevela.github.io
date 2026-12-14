---
title: A Portal and a Hub on One Cluster
---

import SameClusterJoin from '@site/src/components/VelauxDocs/SameClusterJoin';

The Global Portal can run beside a hub on the same cluster. It's the quickest way to try it, and a fair choice for a small setup or a management cluster that already runs a hub. The portal reaches the hub over the hub's Service, and both serve https with certificates VelaUX makes itself, so there's no DNS, ingress or certificate to set up for the join.

<SameClusterJoin />

Read [Plan a Global Portal](./plan.md#a-portal-beside-a-hub-on-one-cluster) first for what sharing a cluster means. In short:

:::caution
- The portal's ServiceAccount reads and updates the few Secrets in `vela-system` it names, and creates none. Beside a hub, that namespace also holds KubeVela's Secrets, cluster credentials among them, which it never reads.
- The dex addon serves one config, `dex-config`. To sign in to the portal through it, set the portal's `dexConfigSecret` to `dex-config` and leave the hub's sign-in local: people reach the hub through the portal anyway.
:::

Each addon keeps everything else apart: its own Service, ServiceAccount, datastore namespace (`kubevela` for the hub, `velaux-portal` for the portal), group mappings (`velaux-rbac-cm`, `velaux-portal-rbac-cm`), platform roles (`velaux-platform-roles`, `velaux-portal-platform-roles`), Dex config (`dex-config`, `velaux-portal-dex-config`) and branding (`velaux-configuration`, `velaux-portal-configuration`).

Neither needs a join token from you: the portal, started with `localHub`, keeps one for the hub in the Secret `velaux-local-hub-join`, and the hub, started with `joinLocalPortal`, joins with it and trusts the portal's certificate. Both serve https on their Services, with certificates they make themselves. Install them in either order, with the addons or the Helm chart.

## 1. Install the portal

With the addon:

```shell
vela addon enable velaux-portal localHub=true
```

Or with the chart:

```shell
helm install velaux-portal kubevela/velaux -n vela-system \
  --set mode=portal \
  --set localHub=true
```

Add whatever else the portal needs, such as `domain` for people to reach it, `sso` or `initAdminSecret`: see [Install the Global Portal](./install.md#parameters).

## 2. Install the hub, or upgrade it

With the addon, on a new hub:

```shell
vela addon enable velaux joinLocalPortal=true
```

For a hub already running the addon, `vela addon upgrade velaux joinLocalPortal=true` keeps its other parameters.

Or with the chart:

```shell
helm install velaux kubevela/velaux -n vela-system --set joinLocalPortal=true
```

| Parameter | Where | What |
| --- | --- | --- |
| `localHub` | portal | Serves https on its Service and keeps a join token for the hub on this cluster until it has joined |
| `joinLocalPortal` | hub | Serves https on its Service and joins the portal on this cluster with that token, trusting the portal's CA |
| `localHubName` | both | The name the hub joins as, `local` by default. Set the same on both. |

Add `portal.hubAlias` and `portal.hubLabels` on the hub as you would for any hub.

## 3. Check it

```shell
kubectl -n vela-system logs deploy/velaux-server | grep -i portal
```

```text
joined the portal at https://velaux-portal-server.vela-system.svc:8443 as hub local
```

On the portal's **Manage Hubs**, `local` is listed at `https://velaux-server.vela-system.svc:8443`, with `Own CA` in the **CA bundle** column. On **Hubs**, it's reachable with its KubeVela version. Once it has joined, the portal clears the token from `velaux-local-hub-join`.

Open it from the hub switcher. You arrive as a new user on the hub with **no roles**, so its projects and addons are refused for now: roles on a hub come from the hub. If the hub has no admin yet, set one up on the hub's own VelaUX first (coming through the portal doesn't count as one), then grant yourself what you need on **Users**, or map your groups on **Group Mappings**:

```shell
kubectl -n vela-system port-forward svc/velaux-server 8001:8000
```

If the hub is ever removed from the portal, restart the portal: it writes a new token, and the hub joins with it at its next start.

## More hubs

Hubs on other clusters join this portal like any other, through the portal's public address rather than its Service. See [Connect hubs](./connect-hubs.md) and [TLS](./tls.md).

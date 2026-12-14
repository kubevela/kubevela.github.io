---
title: Install Options
description: Every VelaUX option as an addon parameter and a Helm value, and how to expose VelaUX, store its data in a database, serve TLS and sign in through SSO.
---

import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';
import OptionsBuilder from '@site/src/components/VelauxDocs/OptionsBuilder';

[Install VelaUX](../getting-started/install.md) uses the defaults: one replica, data kept in the cluster, reachable only by port-forward. This page covers the rest.

Every option has one name, whether you install with the addon or the chart. With the addon it's a parameter, `vela addon enable velaux name=value`. With Helm it's a value, `--set name=value` or a key in a values file. Both read `name=value` the same way, Helm's `--set` syntax, so lists, maps and escapes are written alike. Pick the options below to get both commands:

<OptionsBuilder />

To change an option on a running VelaUX, use **Change a running VelaUX** above: `vela addon upgrade` and `helm upgrade --reuse-values` keep what you set before and change only what you pass. See [Upgrade VelaUX](upgrade.md).

## Options

| Option | Default | What it does |
| --- | --- | --- |
| `serviceType` | `ClusterIP` | The Service type: `ClusterIP`, `NodePort` or `LoadBalancer`. |
| `nodePort` | `30000` | The node port, with `serviceType=NodePort`. |
| `domain` | | Serve VelaUX on this domain, through an Ingress (or a traefik route, see `gatewayDriver`). |
| `gatewayDriver` | `nginx` | `nginx` or `traefik`. |
| `secretName` | | The TLS certificate Secret for `domain`. Set it to serve the domain over HTTPS. |
| `serviceTLS` | `false` | Also serve HTTPS on the Service's port 8443. See [Serve TLS from VelaUX](#serve-tls-from-velaux). |
| `dbType` | `kubeapi` | Where VelaUX keeps its data: `kubeapi`, `mongodb`, `mysql` or `postgres`. |
| `dbURL` | | The database's connection URL. Not used with `kubeapi`. |
| `database` | `kubevela` | The database name. With `kubeapi`, the namespace the data is kept in. |
| `repo` | | A registry to pull the VelaUX image from, in place of Docker Hub. |
| `imagePullSecrets` | | Image pull Secrets for a private registry, such as `{a,b}`. |
| `replicas` | `1` | The number of VelaUX server replicas. |
| `serviceAccountName` | `kubevela-ux` | The ServiceAccount the server runs as. |
| `enableImpersonation` | `true` | Act on the cluster as the signed-in user, so their RBAC applies. See [What VelaUX may do in the cluster](#what-velaux-may-do-in-the-cluster). |
| `initAdminSecret` | | A Secret in `vela-system` with the keys `username`, `password` and `email`, the administrator is made from at the first start. See [Create the administrator](../getting-started/install.md#create-the-administrator). |
| `sso` | | `true` signs in through Dex; `false` signs in with passwords. Applied at every start, and locked in Platform settings. Unset leaves the choice to Platform settings. |
| `publicURL` | | The address users reach VelaUX at, such as `https://velaux.example.com`. Needed with `sso`: Dex's issuer and callback are built from it. |
| `disablePasswordLogin` | | With `sso`, no password sign-in anywhere. |
| `dexServer` | `http://dex.vela-system:5556` | The address of Dex's Service, which VelaUX proxies `/dex` to. |
| `dexConfigSecret` | `dex-config` | The Secret in `vela-system` VelaUX writes Dex's config to, and Dex reads it from. |
| `platformRoles` | | Identity provider groups whose members hold platform roles, such as `{platform-admins: [admin]}`, kept in step at every SSO sign-in. |
| `tokenIntegrations` | | Providers whose tokens machines sign in with, such as GitHub Actions, a Kubernetes ServiceAccount or Okta. Changed only here. |
| `trustedProxies` | | The networks (CIDRs) of proxies in front of VelaUX, whose `X-Forwarded-For` header is trusted. |
| `serviceKeyLifetime` | `2160h` | The longest a service access key made in VelaUX lives, as a Go duration (90 days). |
| `rateLimits` | | How often each caller may call and try to sign in, per replica. See [Rate limits](#rate-limits). |

A hub that joins a Global Portal has more options: `portal`, `joinLocalPortal`, `localHubName`, `portalAllowedConnectors`, `portalRequiredGroups` and `enableRollouts`. They're covered with the Global Portal.

### Helm only

The chart has a few values the addon doesn't:

| Value | Default | What it does |
| --- | --- | --- |
| `mode` | `hub` | `hub` installs VelaUX; `portal` installs a Global Portal. A release keeps the mode it was installed with. |
| `image.repository`, `image.tag`, `image.pullPolicy` | `oamdev/velaux`, the chart's version, `IfNotPresent` | The server's image. `repo` still puts a registry in front. |
| `createStoreNamespace` | `true` | Make the `kubeapi` data namespace. Set it to `false` when the namespace exists already, as it does after the addon. |
| `resources`, `nodeSelector`, `tolerations`, `affinity` | | For the server's pod. |
| `podAnnotations`, `podLabels` | | Added to the server's pod. |

With `domain`, the chart makes a plain Kubernetes Ingress of class `gatewayDriver`, with TLS from `secretName`.

## Expose VelaUX with a Service type

`serviceType` takes the Kubernetes Service types `ClusterIP` (the default), `NodePort` and `LoadBalancer`.

- `LoadBalancer` needs a cloud load balancer in your cluster.
- `NodePort` needs you to reach the Kubernetes node IPs. VelaUX listens on node port `30000` unless you set `nodePort`.

<Tabs groupId="velaux-install">
<TabItem value="addon" label="Addon" default>

```shell
vela addon enable velaux serviceType=NodePort
```

Then get the address:

```shell
vela status addon-velaux -n vela-system --endpoint
```

Expected output:

```
+-----------------------------------+---------------------+
|     REF(KIND/NAMESPACE/NAME)      |      ENDPOINT       |
+-----------------------------------+---------------------+
| Service/vela-system/velaux-server | http://<IP address> |
+-----------------------------------+---------------------+
```

</TabItem>
<TabItem value="helm" label="Helm">

```shell
helm install velaux kubevela/velaux -n vela-system --set serviceType=NodePort
```

Then get the address:

```shell
kubectl -n vela-system get service velaux-server
```

</TabItem>
</Tabs>

## Expose VelaUX on a domain

If your cluster has an ingress controller and a domain pointing at it, set `domain`. To serve it over HTTPS, put the certificate for the domain in a TLS Secret in `vela-system` and name it in `secretName`.

<Tabs groupId="velaux-install">
<TabItem value="addon" label="Addon" default>

```shell
vela addon enable velaux domain=velaux.example.com
```

Expected output:

```
Addon velaux enabled successfully.
Please access addon-velaux from the following endpoints:
+-----------------------------------+-----------------------------+
|     REF(KIND/NAMESPACE/NAME)      |          ENDPOINT           |
+-----------------------------------+-----------------------------+
| Ingress/vela-system/velaux-server | http://velaux.example.com   |
+-----------------------------------+-----------------------------+
```

With the traefik addon, set `gatewayDriver=traefik` to route through the Gateway API instead. Its `tls-certificate` config template makes the certificate Secret:

```shell
vela config create velaux-cert -t tls-certificate -n vela-system cert=<CERT_BASE64> key=<KEY_BASE64>
vela addon enable velaux domain=velaux.example.com gatewayDriver=traefik secretName=velaux-cert
```

</TabItem>
<TabItem value="helm" label="Helm">

```shell
kubectl -n vela-system create secret tls velaux-cert --cert=tls.crt --key=tls.key
helm install velaux kubevela/velaux -n vela-system \
  --set domain=velaux.example.com \
  --set secretName=velaux-cert
```

The chart's Ingress takes any ingress class: set `gatewayDriver` to the class name, such as `traefik`.

</TabItem>
</Tabs>

## Use an external database

VelaUX keeps its data in Kubernetes by default (`dbType=kubeapi`), as ConfigMaps in the `kubevela` namespace. For production, use a MongoDB, MySQL or PostgreSQL database that you run or rent, and pass its URL in `dbURL`. For MySQL and PostgreSQL, create the database first.

<Tabs groupId="db">
<TabItem label="MongoDB" value="mongodb">

```shell
# Addon
vela addon enable velaux dbType=mongodb dbURL='mongodb://<USER>:<PASSWORD>@<HOST>:<PORT>'
# Helm
helm install velaux kubevela/velaux -n vela-system --set dbType=mongodb --set dbURL='mongodb://<USER>:<PASSWORD>@<HOST>:<PORT>'
```

</TabItem>
<TabItem label="MySQL" value="mysql">

```shell
# Addon
vela addon enable velaux dbType=mysql dbURL='mysql://<USER>:<PASSWORD>@<HOST>:<PORT>/<DB_NAME>'
# Helm
helm install velaux kubevela/velaux -n vela-system --set dbType=mysql --set dbURL='mysql://<USER>:<PASSWORD>@<HOST>:<PORT>/<DB_NAME>'
```

The URL takes the [Go MySQL driver's connection parameters](https://github.com/go-sql-driver/mysql#parameters). Write any comma in it as `\,`, for the addon and for Helm.

</TabItem>
<TabItem label="PostgreSQL" value="postgresql">

```shell
# Addon
vela addon enable velaux dbType=postgres dbURL='postgres://<USER>:<PASSWORD>@<HOST>:<PORT>/<DB_NAME>'
# Helm
helm install velaux kubevela/velaux -n vela-system --set dbType=postgres --set dbURL='postgres://<USER>:<PASSWORD>@<HOST>:<PORT>/<DB_NAME>'
```

</TabItem>
</Tabs>

## Serve TLS from VelaUX

`domain` with `secretName` puts TLS on the ingress, in front of VelaUX. `serviceTLS=true` has VelaUX serve HTTPS itself as well, on the Service's port 8443, so traffic inside the cluster is encrypted too. Port 8000 keeps serving plain HTTP, for the ingress and for port-forwards.

VelaUX serves the certificate in the Secret `velaux-server-tls` in `vela-system`:

- Put your own `tls.crt` and `tls.key` there, and VelaUX serves them.
- Leave the Secret out, and VelaUX makes a CA and a certificate for its Service names (`velaux-server.vela-system.svc` and `velaux-server.vela-system.svc.cluster.local`), and keeps them there. Clients inside the cluster trust it through the Secret's `ca.crt`.

## Sign in through SSO

VelaUX signs in through [Dex](https://dexidp.io/), which the `dex` addon installs. Setting `sso` at install chooses the sign-in for good: it's applied at every start, and Platform settings shows it locked. Without it, an administrator switches to SSO in Platform settings; see [SSO Login](../guides/users/sso.md).

SSO needs `publicURL`, the address people open VelaUX at, and at least one Dex connector in `vela-system`:

```shell
vela addon enable dex
vela config create github -t dex-connector -n vela-system \
  type=github github.clientID=<ID> github.clientSecret=<SECRET> github.redirectURI=https://velaux.example.com/dex/callback
```

<Tabs groupId="velaux-install">
<TabItem value="addon" label="Addon" default>

```shell
vela addon enable velaux sso=true publicURL=https://velaux.example.com
```

</TabItem>
<TabItem value="helm" label="Helm">

```shell
helm install velaux kubevela/velaux -n vela-system --set sso=true --set publicURL=https://velaux.example.com
```

</TabItem>
</Tabs>

Add `disablePasswordLogin=true` to turn passwords off everywhere: Dex holds none, and the setup page is never offered. Make the administrator from `initAdminSecret` first, or map an identity provider group to the admin role with `platformRoles`, or no one can administer VelaUX.

### Platform roles from groups

`platformRoles` maps identity provider groups to VelaUX's platform roles. Members get the role at every SSO sign-in, and lose it when they leave the group. Roles given by hand in VelaUX stay.

<Tabs groupId="velaux-install">
<TabItem value="addon" label="Addon" default>

```shell
vela addon enable velaux sso=true publicURL=https://velaux.example.com \
  'platformRoles.platform-admins={admin}'
```

</TabItem>
<TabItem value="helm" label="Helm">

```yaml title="values.yaml"
sso: true
publicURL: https://velaux.example.com
platformRoles:
  platform-admins: [admin]
```

```shell
helm install velaux kubevela/velaux -n vela-system -f values.yaml
```

</TabItem>
</Tabs>

## Token integrations

A token integration lets a machine call VelaUX with a token it already has, such as a GitHub Actions OIDC token or a Kubernetes ServiceAccount token, rather than a stored access key. Each rule matches claims in the token and acts as a service account VelaUX makes, holding the permission sets the rule names.

Integrations set at install are applied at every start and every 5 minutes, and can be changed only there: VelaUX's Integrations page shows them as set by the install, and the Users page shows their service accounts the same way. An integration you drop is removed, and its service account disabled.

```yaml title="values.yaml"
tokenIntegrations:
  - name: ci
    type: github            # okta, github, kubernetes or oidc
    issuer: https://token.actions.githubusercontent.com
    audience: velaux
    rules:
      - claims:
          - {claim: repository, value: acme/platform}   # op: equals (the default), prefix or glob
        account: ci-deployer
        permissions: [app-deployer]
```

With Helm, pass the file with `-f values.yaml`. With the addon, pass the same list in `--set` syntax, one field at a time: `tokenIntegrations[0].name=ci`, `tokenIntegrations[0].rules[0].account=ci-deployer`, and so on.

Only one integration may trust each issuer and audience.

## What VelaUX may do in the cluster

With `enableImpersonation=true`, the default, VelaUX acts on the cluster as the person signed in, so their Kubernetes RBAC applies to what they do through it. The ServiceAccount VelaUX runs as may impersonate any user or group, so it can still do whatever any of them can, and gets only what VelaUX itself reads and writes besides.

With `enableImpersonation=false`, the ServiceAccount is bound to `cluster-admin` and every request runs as it. VelaUX's own projects and roles are then the only check on what people do.

## Rate limits

VelaUX limits how often each caller may call it, and how often anyone may try to sign in. The limits are per replica; `0` turns one off.

| Key | Default | What it limits |
| --- | --- | --- |
| `rateLimits.calls` | `20` | Calls a second for each signed-in caller. |
| `rateLimits.callBurst` | `60` | Calls each signed-in caller may make at once. |
| `rateLimits.signIns` | `5` | Sign-in tries a minute for one name from one address. |
| `rateLimits.signInBurst` | `10` | Sign-in tries at once for one name from one address. |
| `rateLimits.sourceSignIns` | `30` | Sign-in tries a minute from one address, for any name. |
| `rateLimits.sourceSignInBurst` | `30` | Sign-in tries at once from one address, for any name. |

Behind a proxy or load balancer, set `trustedProxies` to its networks so VelaUX sees each caller's own address rather than the proxy's.

## Pull the image from your own registry

The image comes from Docker Hub by default. To pull it from your own registry, copy the image there and set `repo`: the image becomes `<repo>/oamdev/velaux:<version>`. Add `imagePullSecrets` if the registry needs credentials.

<Tabs groupId="velaux-install">
<TabItem value="addon" label="Addon" default>

```shell
vela addon enable velaux repo=registry.example.com imagePullSecrets={regcred}
```

</TabItem>
<TabItem value="helm" label="Helm">

```shell
helm install velaux kubevela/velaux -n vela-system \
  --set repo=registry.example.com \
  --set 'imagePullSecrets={regcred}'
```

</TabItem>
</Tabs>

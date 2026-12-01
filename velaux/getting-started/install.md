---
title: Install VelaUX
description: Install VelaUX as the velaux addon or with its Helm chart, open it and create its administrator.
---

import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';
import InstallFlow from '@site/src/components/VelauxDocs/InstallFlow';

VelaUX runs in the cluster beside KubeVela, so install KubeVela first; see [Install KubeVela](/docs/installation/kubernetes). VelaUX 1.12 runs on KubeVela 1.10, 1.11 and 1.12; see [Versions](../reference/versions.md) for what needs the newer ones.

There are two ways to install it, and they put the same thing in the cluster:

- **The `velaux` addon**, from KubeVela's addon registry. It's one command if you already use `vela`, and it's upgraded and changed like any other addon.
- **The `velaux` Helm chart**, from the KubeVela chart repository. Use it where everything else in the cluster goes in through Helm, or through a GitOps tool that renders Helm charts. It also takes a few settings the addon doesn't: resources, node selectors, tolerations and affinity for the server's pod.

<InstallFlow />

Pick one per cluster: the addon and the chart make objects of the same names, and Helm refuses to install over what the addon made. To switch from one to the other later, see [Move between the addon and Helm](../operate/upgrade.md#move-between-the-addon-and-helm).

## Install

<Tabs groupId="velaux-install">
<TabItem value="addon" label="Addon" default>

```shell
vela addon enable velaux
```

Expected output:

```
Addon velaux enabled successfully.
Please access addon-velaux from the following endpoints:
+---------+---------------+-----------------------------------+--------------------------------+-------+
| CLUSTER |   COMPONENT   |     REF(KIND/NAMESPACE/NAME)      |            ENDPOINT            | INNER |
+---------+---------------+-----------------------------------+--------------------------------+-------+
| local   | velaux-server | Service/vela-system/velaux-server | velaux-server.vela-system:8000 | true  |
+---------+---------------+-----------------------------------+--------------------------------+-------+
    To open the dashboard directly by port-forward:

    vela port-forward -n vela-system addon-velaux 8000:8000

    Please refer to https://kubevela.io/docs/reference/addons/velaux for more VelaUX addon installation and visiting method.
```

The addon is an Application, `addon-velaux`, in `vela-system`.

</TabItem>
<TabItem value="helm" label="Helm">

Add the KubeVela chart repository, if you haven't already:

```shell
helm repo add kubevela https://kubevela.github.io/charts
helm repo update
```

Then install the chart into `vela-system`, the namespace KubeVela runs in:

```shell
helm install velaux kubevela/velaux -n vela-system
```

The chart installs only into `vela-system`, and refuses any other namespace: VelaUX reads its sign-in and serving Secrets there. Each VelaUX release publishes a chart of the same version, so chart `1.12.0` installs VelaUX `v1.12.0`. To pin one, add `--version 1.12.0`.

</TabItem>
</Tabs>

By default VelaUX keeps its data in the cluster, in ConfigMaps in the `kubevela` namespace, and is reachable only from inside the cluster. To put it on a node port, a load balancer or a domain, or to keep its data in a database, see [Install Options](../operate/install-options.md).

## Wait for it to start

<Tabs groupId="velaux-install">
<TabItem value="addon" label="Addon" default>

```shell
vela status addon-velaux -n vela-system
```

It's ready once the status reads `running` and every component shows `healthy`.

</TabItem>
<TabItem value="helm" label="Helm">

```shell
kubectl -n vela-system rollout status deployment/velaux-server
```

It's ready once the rollout reports `successfully rolled out`. Adding `--wait` to `helm install` does the same wait for you.

</TabItem>
</Tabs>

## Open VelaUX

Port-forward the VelaUX Service to your machine:

<Tabs groupId="velaux-install">
<TabItem value="addon" label="Addon" default>

```shell
vela port-forward -n vela-system addon-velaux 8000:8000
```

</TabItem>
<TabItem value="helm" label="Helm">

```shell
kubectl -n vela-system port-forward svc/velaux-server 8000:8000
```

</TabItem>
</Tabs>

Then open [http://127.0.0.1:8000](http://127.0.0.1:8000). Leave the port-forward running while you use VelaUX.

## Create the administrator

The first time VelaUX opens, it asks you to create the administrator account: a username, a password (8 to 16 characters, with at least one letter and one digit) and an email. After that, sign in with that username and password.

Creating the administrator also creates the `default` project, with a `default` environment and a `default` delivery target that deploys to the `default` namespace of the cluster VelaUX runs in. That's enough to deploy your first application.

Until someone creates the administrator, whoever opens VelaUX first gets to. On a cluster others can reach, create it at install instead, from a Secret in `vela-system` with the keys `username`, `password` and `email`:

```shell
kubectl -n vela-system create secret generic velaux-admin \
  --from-literal=username=admin \
  --from-literal=password='<a password>' \
  --from-literal=email=admin@example.com
```

<Tabs groupId="velaux-install">
<TabItem value="addon" label="Addon" default>

```shell
vela addon enable velaux initAdminSecret=velaux-admin
```

</TabItem>
<TabItem value="helm" label="Helm">

```shell
helm install velaux kubevela/velaux -n vela-system --set initAdminSecret=velaux-admin
```

</TabItem>
</Tabs>

VelaUX makes the administrator from the Secret when it first starts, and the setup page is never offered.

You can also create the administrator from a script, which is handy for a cluster you build and throw away:

```shell
curl -s -X PUT http://127.0.0.1:8000/api/v1/auth/init_admin \
  -H 'Content-Type: application/json' \
  -d '{"name": "admin", "password": "VelaUX12345", "email": "admin@example.com"}'
```

Expected output:

```json
{"success":true}
```

Everything the UI does goes through the VelaUX REST API, which you can call yourself; see [VelaUX REST API](../reference/rest-api.md).

## Next steps

- [Quick Start](quick-start.md): deploy an application from VelaUX, end to end.
- [Install Options](../operate/install-options.md): expose VelaUX, store its data in a database, sign in through SSO.
- [Concepts](../concepts/overview.md): projects, environments, delivery targets and the application lifecycle.

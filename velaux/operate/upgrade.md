---
title: Upgrade VelaUX
description: Upgrade VelaUX, change its options, move it between the addon and Helm, and remove it.
---

import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';
import MoveInstall from '@site/src/components/VelauxDocs/MoveInstall';

VelaUX keeps its data apart from what installs it: the projects, environments, targets, users and application records sit in ConfigMaps in the `kubevela` namespace, or in your database. Upgrading, changing an option, moving between the addon and Helm, and removing VelaUX all leave that data where it is.

## Upgrade

<Tabs groupId="velaux-install">
<TabItem value="addon" label="Addon" default>

```shell
vela addon upgrade velaux
```

This installs the version the addon registry holds now, keeping the parameters you enabled it with. To pick a version:

```shell
vela addon upgrade velaux --version v1.12.0
```

`vela addon list` shows the version that's installed and the versions the registry offers.

</TabItem>
<TabItem value="helm" label="Helm">

```shell
helm repo update
helm upgrade velaux kubevela/velaux -n vela-system --reuse-values
```

`--reuse-values` keeps the values you installed with. To pick a version, add `--version 1.12.0`.

A release keeps the mode it was installed with: an upgrade that changes `mode` is refused. Install a Global Portal as a release of its own.

</TabItem>
</Tabs>

Which VelaUX runs on which KubeVela, and the notes for each upgrade, are in [Versions](../reference/versions.md).

## Change an option

<Tabs groupId="velaux-install">
<TabItem value="addon" label="Addon" default>

`vela addon upgrade` also changes parameters. The ones you pass are merged with the ones you set before:

```shell
vela addon upgrade velaux serviceType=NodePort
```

Running `vela addon enable velaux` again with new parameters works too, but it applies only the parameters on that command line: anything you set before and don't repeat goes back to its default. That includes `repo`, so a VelaUX pulling from your own registry would go back to Docker Hub.

</TabItem>
<TabItem value="helm" label="Helm">

```shell
helm upgrade velaux kubevela/velaux -n vela-system --reuse-values --set serviceType=NodePort
```

Without `--reuse-values`, Helm applies only the values on that command line and the chart's defaults.

</TabItem>
</Tabs>

The options are listed in [Install Options](install-options.md#options), which also builds these commands for you.

## Move between the addon and Helm

The addon and the chart install the same objects with the same names, so one can't install over the other. To move, remove one and install the other. The data stays in the `kubevela` namespace throughout, and the new VelaUX picks it up: the same users, passwords, projects and applications.

<MoveInstall />

Use the same options on the way in as you had on the way out: the names are the same for both. VelaUX is unavailable between the two steps, for as long as the new one takes to start.

<Tabs groupId="velaux-install">
<TabItem value="addon" label="Addon to Helm" default>

```shell
vela addon disable velaux
helm install velaux kubevela/velaux -n vela-system --set createStoreNamespace=false
```

`createStoreNamespace=false` leaves the existing `kubevela` namespace to itself. Without it, Helm refuses to install, since the namespace isn't its own:

```
Error: INSTALLATION FAILED: unable to continue with install: Namespace "kubevela" in namespace "" exists and cannot be imported into the current release: invalid ownership metadata; ...
```

</TabItem>
<TabItem value="helm" label="Helm to addon">

```shell
helm uninstall velaux -n vela-system
vela addon enable velaux
```

The addon takes on the `kubevela` namespace the release left.

</TabItem>
</Tabs>

## Remove VelaUX

<Tabs groupId="velaux-install">
<TabItem value="addon" label="Addon" default>

```shell
vela addon disable velaux
```

This deletes the `addon-velaux` Application and with it the VelaUX server, its Service and its RBAC.

</TabItem>
<TabItem value="helm" label="Helm">

```shell
helm uninstall velaux -n vela-system
```

This deletes the VelaUX server, its Service and its RBAC.

</TabItem>
</Tabs>

Neither touches what VelaUX deployed: the Applications it created for your environments keep running, and the controller keeps reconciling them. Both leave the `kubevela` namespace and VelaUX's data in it, so installing VelaUX again later picks it up.

Both also leave what VelaUX made for itself while it ran, so that a reinstall finds the same keys and settings:

- in `vela-system`, the Secrets `dex-config` and `velaux-token-signing-key-*`, the ConfigMap `velaux-rbac-cm`, and the dashboard ConfigMaps it made;
- the ClusterRole and ClusterRoleBinding `kubevela:ux:reader`.

To remove the data as well, with the default `kubeapi` store:

```shell
kubectl delete namespace kubevela
```

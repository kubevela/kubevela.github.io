---
title: VelaUX's Narrow Role and Impersonation
---

VelaUX used to run as `cluster-admin` and do everything as its own ServiceAccount, so what you could do was decided by VelaUX's roles alone. Now it **acts as you on the cluster** (impersonation is on by default), and its own ServiceAccount is held to a narrow role. That matters on any VelaUX, and more so once a Global Portal makes it reachable from further away.

Upgrading from a VelaUX that acted in `kubevela:ux`? See [Upgrading to the narrow role](./upgrade-narrow-role.md).

## Who VelaUX acts as

Every call VelaUX makes to a cluster is made as one of three identities:

| Who | Acts as | For |
| --- | --- | --- |
| VelaUX itself | its ServiceAccount, not impersonated | its own records and the reads its sync needs |
| VelaUX's admin | user `kubevela:ux:server` in the group `kubevela:ux:admin` | privileged work VelaUX does after its own check: grants, namespaces, its own Secrets, cluster credentials |
| You | your user name, in the groups below | everything you ask for |

Which groups you act in depends on where you are:

| Caller | Groups |
| --- | --- |
| An admin | `kubevela:ux:admin` |
| Anyone, inside a project | `kubevela:project:<project>` and `kubevela:client` |
| A non-admin, outside any project | `kubevela:ux:reader`, plus `kubevela:ux:role:<role>` for each of their platform roles |
| An application trigger (webhook) | user `kubevela:ux:trigger:<trigger>`, in its application's project groups |

So Kubernetes RBAC applies to you as it would with `kubectl`, and VelaUX's roles decide what it lets you try.

## The groups VelaUX binds

VelaUX binds its own groups at start, on the hub and on every joined cluster it can reach, and on each cluster as it joins:

| Binding | Role | Gives |
| --- | --- | --- |
| `kubevela:ux:admin` | `cluster-admin` | admins, and VelaUX's own privileged work |
| `kubevela:ux:reader` | `kubevela:ux:reader` | read-only: Applications, ResourceTrackers, definitions and their revisions, configs and config templates, CueX packages, and the `vela-addon-registry` ConfigMap; never Secrets |

Platform roles that change the cluster need their own group bound. See [Platform roles that write](#platform-roles-that-write).

## What VelaUX's own account may do

The addon binds VelaUX's ServiceAccount to `kubevela:ux:server`, which may:

- impersonate users, groups and service accounts, so it can act as you or as its admin;
- read namespaces, Applications, ApplicationRevisions, ResourceTrackers, definitions and CueX packages, for its own sync and the platform catalogue;
- read and write ConfigMaps in `vela-system` and in its datastore namespace, where its settings, reports and records live;
- read shared Workflows and the controller's Deployment in `vela-system`;
- hold its leader Lease;
- reach joined clusters through the gateway, to bind its groups as they join.

It may read no Secrets itself. What VelaUX does on its own behalf with something more sensitive, it does as its admin:

- writes RBAC for projects, environments, targets and the admin role (`kubevela:writer` and its bindings);
- creates and removes the namespaces of projects, environments and targets;
- keeps its session signing key and its Dex config, and restarts Dex;
- reads cluster credentials, to list clusters and reach them;
- reads configs before filtering out what is sensitive, checks whether a config name is taken, and reads DefKit's render records;
- reads an Application's workflow context, and the access deleted projects left behind.

:::caution
VelaUX's ServiceAccount may impersonate any group, including `kubevela:ux:admin`, and Kubernetes RBAC can't limit impersonation to a set of names that VelaUX makes up as it goes (one group per project and per role). So a leaked ServiceAccount token can still reach `cluster-admin`. The narrow role keeps VelaUX's everyday calls from carrying more than they need; it doesn't make the token safe to lose. Guard it as you would a cluster-admin credential.
:::

## Platform roles that write

A platform role (one outside any project) that changes the cluster acts in `kubevela:ux:role:<role>`, and that group has no rights until it's bound. VelaUX counts a role as writing when it allows any action other than `detail`, `list` or `properties` on clusters, addons, addon registries, configs, definitions, shared workflows, DefKit modules or CueX packages. Users and roles themselves are VelaUX's own records, and project, environment and target namespaces are made by VelaUX's admin, so those roles need nothing.

At start, VelaUX names each writing role whose group is bound to nothing:

```text
platform role deployer changes the cluster, but its group kubevela:ux:role:deployer is bound to nothing there: bind it to a ClusterRole holding what the role needs
```

Bind it to what the role needs. For a role holding `config-management`:

```shell
kubectl create clusterrole velaux-config-writer \
  --verb=get,list,watch,create,update,delete \
  --resource=secrets,configmaps,configs.config.oam.dev,configtemplates.config.oam.dev
kubectl create clusterrolebinding kubevela:ux:role:deployer \
  --clusterrole=velaux-config-writer --group=kubevela:ux:role:deployer
```

Until then, its members get a plain refusal (`forbidden`), and VelaUX's log names the user, the verb and the resource they were refused, which is the list of what to grant.

## Spokes

VelaUX binds `kubevela:ux:admin` and `kubevela:ux:reader` on each cluster as it joins, and again on every joined cluster at start, through the cluster's own credentials. A cluster that can't be reached at start is bound at the next start, or when it's joined again.

## A Global Portal

A portal has no KubeVela behind it, so it never impersonates: it acts on its own cluster as its ServiceAccount, for its records and signing key in its datastore namespace, and in `vela-system` only for the Secrets, branding ConfigMap and Lease the install makes for it. It creates nothing in `vela-system`. It holds no credential for any hub's cluster. Each hub it reaches still acts as the person behind the request.

## Turning it off

To go back to VelaUX running everything as itself:

```shell
vela addon enable velaux enableImpersonation=false
```

The ServiceAccount is then bound to `cluster-admin` again, and VelaUX's roles alone decide what anyone may do. A hub joined to a Global Portal should keep impersonation on: it's what makes a request through the portal no stronger than the person making it.

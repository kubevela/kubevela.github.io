---
title: Upgrading to the Narrow Role
---

Earlier VelaUX releases made every call outside a project, admin or not, in one group, `kubevela:ux`, bound to `cluster-admin`. This release splits it: admins act in `kubevela:ux:admin`, everyone else outside a project reads in `kubevela:ux:reader` and writes in a group per platform role. [VelaUX's narrow role](./narrow-role.md) covers the identities themselves; this page is what the upgrade does and what it might need from you.

For most installs, it needs nothing.

## What the upgrade does on its own

| On the first start after the upgrade | So that |
| --- | --- |
| VelaUX binds `kubevela:ux:admin` to `cluster-admin`, and makes and binds `kubevela:ux:reader`, on the hub. Where only `kubevela:ux` is bound, it does this through that group. | No binding needs making by hand, even on an install that never had the new addon. |
| It binds both groups on every joined cluster it can reach. | Spokes joined before the upgrade answer an admin as they did. |
| It binds each existing platform role that writes to the cluster to `cluster-admin`, through its group `kubevela:ux:role:<role>`. This runs once. | Its members keep exactly what they had through `kubevela:ux`. |
| The addon binds `kubevela:ux:admin` itself, and leaves `kubevela:ux` bound. | A rollback works without touching RBAC. |

Nothing is taken away from anyone by the upgrade. Project members act in their project's groups as before.

## What might need a hand

### A platform role made after the upgrade

New writing roles start with no rights on the cluster, rather than inheriting `cluster-admin`. VelaUX names each one at start, and its members are refused until its group is bound. See [Platform roles that write](./narrow-role.md#platform-roles-that-write) for what counts and an example.

### `kubevela:ux` bound to less than `cluster-admin`

If you bound `kubevela:ux` yourself to a narrower role, and nothing binds `kubevela:ux:admin`, VelaUX can't make its bindings and refuses to start:

```text
VelaUX could not give its groups their rights on this cluster: bind the group kubevela:ux:admin to cluster-admin, or start VelaUX with --feature-gates=EnableImpersonation=false
```

Bind it, then restart VelaUX:

```shell
kubectl create clusterrolebinding kubevela:ux:admin \
  --clusterrole=cluster-admin --group=kubevela:ux:admin
```

Admins need `cluster-admin`: granting RBAC, which VelaUX does for every project, environment and target, needs at least what it grants.

### A spoke that can't be reached at start

It gets its bindings at the next start, or when you join it again. Until then, an admin's calls to it are refused.

## Narrowing what the upgrade kept

The role bindings the upgrade made keep what each role had, which was `cluster-admin`. Once you know what a role needs, swap its binding:

```shell
kubectl get clusterrolebinding -o name | grep 'kubevela:ux:role:'
kubectl delete clusterrolebinding kubevela:ux:role:deployer
kubectl create clusterrolebinding kubevela:ux:role:deployer \
  --clusterrole=<what it needs> --group=kubevela:ux:role:deployer
```

VelaUX never rebinds a role group that's already bound, so your choice stays.

Once every VelaUX in use is on this release, nothing acts in `kubevela:ux` any more, and you can remove its binding.

## Checking the upgrade

```shell
kubectl get clusterrolebinding kubevela:ux:admin kubevela:ux:reader
kubectl get clusterrolebinding -o name | grep 'kubevela:ux:role:'
kubectl -n vela-system logs deploy/velaux-server | grep 'platform role'
```

The first lists both groups, the second each writing role the upgrade kept, and the third prints nothing when every writing role is bound.

## Rolling back

Downgrade the addon as usual. An earlier VelaUX acts in `kubevela:ux` again, which stays bound, and ignores the new groups. Their bindings are harmless left in place: only VelaUX's ServiceAccount may act in them.

## Impersonation off

With `enableImpersonation=false`, VelaUX makes every call as its ServiceAccount, bound to `cluster-admin`, so none of this changes what anyone can do. VelaUX still makes the bindings, so turning impersonation on later needs no step.

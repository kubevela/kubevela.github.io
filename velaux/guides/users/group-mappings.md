---
title: Group Mappings
description: Give people project roles and platform roles from their identity provider groups, kept in step every time they sign in.
---

With SSO, your identity provider already knows who's on which team. Group mappings let VelaUX use that: map a group to a role in a project, or to a platform role, and everyone in the group gets the role when they sign in, and loses it when they leave the group. Nobody has to add people to projects by hand as teams change.

| Mapping | Set on | Kept in |
| --- | --- | --- |
| Group to project role | the **Group Mappings** page, or its API | the `velaux-rbac-cm` ConfigMap, key `groups` |
| Group to platform role | the `platformRoles` install option | the `velaux-platform-roles` ConfigMap, key `platformRoles` |

## Before you start

Group mappings need [SSO](./sso.md): password sign-ins carry no groups. VelaUX asks Dex for the `groups` scope at every sign-in, so the groups VelaUX sees are whatever your connector reports, named as the connector names them. Not every connector reports groups, and some only do once configured to: check the [Dex connector docs](https://dexidp.io/docs/connectors/) for yours.

Users provisioned over SCIM carry the groups your identity provider pushes as well, and VelaUX applies the mappings when those change too, without waiting for a sign-in. See [Users and groups with SCIM](../global-portal/sign-in.md#users-and-groups-with-scim).

## Map groups to project roles

**Group Mappings** is in the **Admin** section of the user menu (your name, at the bottom of the sidebar), for anyone whose platform roles include **Platform Role Management**.

1. Click **Add Mapping**.
2. Type the group's name, as your identity provider sends it, in the **OIDC Group Name** box.
3. Pick the project, then one of its roles. Add a row per role: one group can give roles in several projects, and several roles in one.
4. Click **Save**.

![The OIDC Group Mappings page with three rows: platform-team to Project Admin in shop, shop-devs to App Developer in shop, auditors to Project Viewer in shop](../../resources/velaux-group-mappings.png)

VelaUX checks every project and role exists before saving, and refuses the lot if one doesn't. A mapping takes effect at each person's next sign-in.

From a script, with a session or a key allowed to update roles:

```shell
curl -s -X PUT https://velaux.example.com/api/v1/group_mappings \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"groups": {"shop-devs": [{"project": "shop", "role": "app-developer"}]}}'
```

A `PUT` replaces every mapping, so send them all. `GET /api/v1/group_mappings` returns them in the same shape.

### What a sign-in does

At each SSO sign-in, VelaUX works out the project roles the person's groups grant now and brings their memberships in line:

| Before the sign-in | The person's groups now | After |
| --- | --- | --- |
| Not in `shop` | `shop-devs` | A member of `shop`, as App Developer |
| In `shop` as App Developer, from `shop-devs` | `shop-devs`, `auditors` | App Developer and Project Viewer |
| In `shop` as App Developer from `shop-devs`, and Project Admin given by hand | none of the mapped groups | Project Admin only: roles given by hand stay |
| In `shop` as App Developer, from `shop-devs` only | none of the mapped groups | No longer a member of `shop` |

VelaUX remembers which of a member's roles came from groups, so it only ever takes away those. A mapping that names a project deleted since is skipped. A failure to read the mappings never stops anyone signing in; the person keeps the roles they had, and VelaUX's log says why.

## Map groups to platform roles

Platform roles from groups are set at install, with the `platformRoles` option: see [Platform roles from groups](../../operate/install-options.md#platform-roles-from-groups).

```shell
vela addon enable velaux sso=true publicURL=https://velaux.example.com \
  'platformRoles.platform-admins={admin}' \
  'platformRoles.release-managers={release-manager}'
```

They follow the same rules as project roles: members of a group hold its platform roles from their next sign-in, lose them when they leave the group, and keep any platform role given by hand on **Users**. Name roles that exist on **Platform Roles**: VelaUX doesn't check the names.

If someone signs in holding `admin` through a group while there are no projects yet, VelaUX makes the **Default** project for them, as the setup page does for the first administrator.

Keep the install as the only place these are set. Changing them means re-running the install with new values, which keeps them in your values file or GitOps repository, where a review sees who's made an admin.

## Where the mappings live

Both are ConfigMaps in `vela-system`:

| ConfigMap | Key | Written by | Server flag |
| --- | --- | --- | --- |
| `velaux-rbac-cm` | `groups` | the Group Mappings page and API; VelaUX makes the ConfigMap, empty, at its first start | `--rbac-configmap` |
| `velaux-platform-roles` | `platformRoles` | the install, from `platformRoles` | `--platform-roles-configmap` |

A Global Portal's install names them `velaux-portal-rbac-cm` and `velaux-portal-platform-roles`, so a portal and a hub on one cluster never share them. A portal uses only its platform roles, having no projects to map. The install passes both flags; set them yourself only if you run the server another way. Without `--platform-roles-configmap`, VelaUX reads `platformRoles` from the first ConfigMap instead.

To manage project mappings with GitOps rather than the page, write the ConfigMap yourself:

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: velaux-rbac-cm
  namespace: vela-system
data:
  groups: |
    groups:
      shop-devs:
        - project: shop
          role: app-developer
      auditors:
        - project: shop
          role: project-viewer
        - project: payments
          role: project-viewer
```

The page and the API check projects and roles exist; a ConfigMap written by hand isn't checked. A role that doesn't exist gives no permissions, a project that doesn't exist is skipped, and YAML VelaUX can't read leaves everyone's group roles as they were until it's fixed. Saving on the page rewrites the whole `groups` key, so pick one place to manage it.

## Behind a Global Portal

A Global Portal has no projects, so it has no **Group Mappings** page: each hub maps groups to its own projects, and one group can mean a different role on each hub. The portal sends each person's groups to the hub, signed, and the hub applies its own mappings. How far a hub takes roles that come from the portal's groups is the hub's choice: see [Portal trust](../global-portal/portal-trust.md).

---
title: Addon Registries
description: Add and remove the registries VelaUX reads addons from, change one without losing its credentials, and see addons that an Application installs.
---

An addon registry is where VelaUX finds addons: a Helm repository, a git repository or an object storage bucket. The vela-core chart registers the community catalog as the `KubeVela` registry, so most clusters start with one. Add your own when your team publishes addons of its own, or when the cluster can't reach the public catalog.

VelaUX and the `vela` CLI share one list of registries, kept in the cluster, so a registry added in one shows up in the other. To build and fill a registry, see [Host an Addon Registry](/addons/examples/host-an-addon-registry).

Listing, adding, changing and removing registries need the **Addon Management** permission (or **Admin**); see [VelaUX RBAC](../users/rbac.md).

## See the registries

On **Addons** under **Extension**, choose **Addon Registries**. The **Registry Management** dialog lists each registry's **Name**, **Type**, **URL** and **Path(Bucket)**, plus **Repository Name** for a GitLab one.

![The Registry Management dialog listing the KubeVela Helm registry, with a new row being filled in below it for a Github registry named private, with its URL, Path and Token](../../resources/velaux-addon-registries.png)

The registry picker on the **Addons** tab filters the addon list to one registry.

## Add a registry

Choose **New**, fill in the row that opens, and **Submit**:

| Type | Fields |
| --- | --- |
| Helm Repository | **Name**, **URL** |
| Github | **Name**, **URL**, **Path** (the addons' folder in the repository), **Token** |
| Gitee | As Github |
| Gitlab | As Github, plus **Repository Name** |
| Aliyun OSS | **Name**, **URL** (the endpoint), **Bucket** |

The token is a personal access token, needed for a private repository and worth setting for a public one too, since unauthenticated requests are rate limited. VelaUX stores it the way the CLI does: in a Secret named `addon-registry-<name>` in `vela-system`, which the registry refers to, rather than in the registry list itself.

A Helm repository that needs a username and password isn't covered by the form; add it with the CLI, and it shows up in VelaUX like any other:

```shell
vela addon registry add private-charts --type helm --endpoint=https://charts.example.com \
  --username=bot --password-stdin
```

Experimental addons sit in their own registry. **Add Experimental Registry** in the registry dialog adds it, or from the CLI:

```shell
vela addon registry add experimental --type helm --endpoint=https://kubevela.github.io/catalog/experimental
```

## Change a registry

The dialog has no edit; change a registry through the VelaUX API, or with `vela addon registry update`. Send the registry's source in full, as you want it:

```shell
curl -s -X PUT https://velaux.example.com/api/v1/addon_registries/private \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"git": {"url": "https://github.com/example/addons", "path": "catalog"}}'
```

You don't need to send the credentials again. VelaUX never hands a registry's credentials back, so an update that leaves them out keeps the ones stored:

| The update | The credentials |
| --- | --- |
| Same type, no token (or no Helm username and password) | Kept as they were, Secret and all. |
| Same type, a new token | The new one replaces the old. |
| A different type, such as GitHub to GitLab | Nothing carries over; send the new type's credentials. |

See [VelaUX REST API](../../reference/rest-api.md) for how to get a token.

## Remove a registry

Choose **Remove** (the bin icon) on its row and confirm. Addons you already enabled from it keep running; only the registry entry goes.

## Addons an Application installs

KubeVela 1.12 can install an addon as a component of an Application, `type: addon`, so an addon can ship with the platform that needs it, through the same review and GitOps flow as everything else. It needs the `EnableAddonComponent` feature gate on the controller; see [Controller Flags and Feature Gates](/docs/next/platform-engineers/system-operation/bootstrap-parameters).

```yaml
apiVersion: core.oam.dev/v1beta1
kind: Application
metadata:
  name: platform-delivery
  namespace: vela-system
spec:
  components:
    - name: fluxcd
      type: addon
      properties:
        version: "3.0.2"
        registry: KubeVela
```

For the component's full set of properties, see [the addon component](/docs/next/reference/definitions/component/addon/).

VelaUX leaves an addon installed this way to its Application. In the addon's drawer:

- **Managed by application**, with the Application's namespace and name, says who owns it. Hover it for why.
- **Enable**, **Upgrade** and **Disable** are off. The Application would only put its own version back, or be left pointing at an addon that's gone.

The API refuses the same changes, with an error naming the Application: `addon fluxcd is managed by application vela-system/platform-delivery; change it there`. To upgrade or remove the addon, change or remove the component.

<!-- screenshot: velaux-addons-managed.png: the drawer of an addon installed by an Application, with "Managed by application vela-system/platform-delivery" and the buttons off -->

The addon's own Application is listed on the **Installed** tab like any other; see [Addon applications](enable.md#addon-applications).

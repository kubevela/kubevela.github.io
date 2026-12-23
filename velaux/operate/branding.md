---
title: Branding
description: Put your own name, logo, colours and words on VelaUX with the velaux-configuration ConfigMap.
---

Most teams put VelaUX in front of people as part of their own platform, under their own name. Branding lets you set the browser tab's title, the logo and icon, the sidebar's colours, and the words the console uses for its concepts (so "Applications" can read "Services"), without building your own image.

All of it lives in one ConfigMap, `velaux-configuration` in `vela-system`. Without it, VelaUX looks as it ships. You can write the ConfigMap with `kubectl` or GitOps, or edit it from the **Customisation** card in the console; both end up in the same place.

![The same Applications page twice: on the left as VelaUX ships, and on the right with a custom logo, a pale sidebar colour, a blue accent and Application renamed to Service, so the page and its sidebar entry read Services, and a small Powered by KubeVela link at the foot of its sidebar](../resources/velaux-branding-before-after.png)

## What you can set

| Key | Sets | Accepted values |
| --- | --- | --- |
| `pageTitle` | The browser tab's title. | One line, up to 100 characters. |
| `logoURL` | The logo at the top of the sidebar, and on the sign-in page. | An `https://` or `http://` URL, a `data:image/...` URL, or a path on VelaUX's own address starting with `/`. |
| `iconURL` | The icon at the top of the minimised sidebar, and the browser tab's icon. | As `logoURL`. |
| `sidebarColor` | The sidebar's background, also used on the sign-in page and modal headers. | A hex colour, `#rgb` or `#rrggbb`. |
| `accentColor` | The current page and highlights in the sidebar. | A hex colour, `#rgb` or `#rrggbb`. |
| `terminology` | Words the console renames, as JSON. See [Rename the console's words](#rename-the-consoles-words). | A JSON object. |
| `showComingSoon` | Whether the sidebar lists pages that aren't built yet. | `"true"` shows them; anything else, or no key, hides them. |

Every key is optional; leave one out and that part keeps its default. A few things follow from what you set:

- **Text on the sidebar follows its colour.** On a pale `sidebarColor` the text turns dark, and the default logo swaps to its dark version; on a dark one the text stays light.
- **A custom logo or icon adds a small "Powered by KubeVela" link** at the foot of the sidebar; a minimised sidebar shows only its mark.
- **The sign-in page is branded too**: it uses the logo and the sidebar colours. The branding is read without signing in for that reason, so don't put anything in the ConfigMap you wouldn't show on a login screen.

## Set it with kubectl

Write the ConfigMap and apply it:

```yaml title="velaux-configuration.yaml"
apiVersion: v1
kind: ConfigMap
metadata:
  name: velaux-configuration
  namespace: vela-system
data:
  pageTitle: Acme Platform
  logoURL: https://example.com/acme-logo.svg
  iconURL: https://example.com/acme-icon.svg
  sidebarColor: "#e6f1f6"
  accentColor: "#00739d"
  terminology: |
    {"Application": {"singular": "Service", "plural": "Services"}}
```

```bash
kubectl apply -f velaux-configuration.yaml
```

Reload the console to see it. Quote the colours in YAML: a bare `#` starts a comment.

VelaUX checks each value as it reads it. A value it won't accept (a logo URL with another scheme, a title longer than one line or 100 characters, a colour that isn't hex, terminology that isn't valid JSON) is ignored, and that part keeps its default. A single term that isn't one capitalised word with both a singular and a plural is dropped by itself, and the rest of the terminology still applies. Nothing fails: the Customisation card names each ignored key and why, and the server logs a warning.

## Edit it in the console

Platform admins can edit the branding from the console. Hover over your name at the foot of the sidebar, choose **Settings** under **Admin**, and scroll to the **Customisation** card. The card's subtitle names the ConfigMap it writes.

![The Customisation card on the Settings page, naming the velaux-configuration ConfigMap: the page title, logo and icon URLs with previews, the sidebar and accent colours, the Show coming soon switch on, the terminology table with Application, Pipeline and Target renamed, and Reset to defaults and Save](../resources/velaux-branding-customisation-card.png)

- The page shows your changes as you make them: the sidebar colours, logo, icon, title and coming soon items change while you type, so you see what a save would do. Leave the page without saving and it goes back to what's stored. Terminology is the exception, as it shows once each page draws again.
- **Save** writes the card's values to the ConfigMap. It replaces only the keys in the table above, so anything else you keep in the ConfigMap stays.
- **Reset to defaults** clears every value, after asking first.
- If someone else saved, or the ConfigMap changed with `kubectl`, since you opened the card, your save is refused with *the customisation has changed since it was read; reload it and save again*. Reload and make the change again, so nobody's edit is overwritten without them knowing.

Saving needs the `update` action on `systemSetting`, which the built-in admin role has. See [RBAC](../guides/users/rbac.md).

## Rename the console's words

`terminology` maps a word the console uses to the singular and plural it should show instead. The key is the word as the console writes it, in the singular, capitalised:

```json
{
  "Application": {"singular": "Service", "plural": "Services"},
  "Environment": {"singular": "Stage", "plural": "Stages"}
}
```

With that, **Applications** in the sidebar reads **Services**, **New Application** reads **New Service**, and "environment" in a sentence reads "stage". VelaUX swaps whole words only, in any case, and writes the replacement in the case of the word it replaces.

- The Customisation card lists **Application**, **Pipeline**, **Environment**, **Target**, **Project** and **Cluster** to rename. Type another word (one capitalised word, such as `Addon`) and click **Add** to rename that too.
- In the card, a word is renamed once you give it a singular; leave the plural empty and the card makes one from the singular. In the ConfigMap, always give both, and the API refuses a term with either missing.
- Only the console's own text changes: the API, the Kubernetes objects and their names stay as they are.

## Show the coming soon items

The sidebar can list a few pages that aren't built yet, greyed out with a **Coming Soon** hint: Fleets, Clusters, Cluster Blueprints and Cluster Planes under Provisioning; Operations and Operation Templates under Operations; and Modules under Extension. They're hidden unless `showComingSoon` is exactly `"true"`, which is what the card's **Show coming soon** switch writes. With them hidden, the Provisioning section goes too, as nothing is left in it.

## Install with the addon or the chart

Neither the `velaux` addon nor the Helm chart takes branding as a parameter: apply the ConfigMap beside the install, before or after it. VelaUX reads it on each page load, so there's nothing to restart.

The ConfigMap name is fixed per install:

| Installed as | ConfigMap in `vela-system` |
| --- | --- |
| The `velaux` addon, or the chart with `mode: hub` (the default) | `velaux-configuration` |
| The `velaux-portal` addon, or the chart with `mode: portal` | `velaux-portal-configuration` |

So a [Global Portal](../guides/global-portal/overview.md) on the same cluster as a hub keeps its own branding. The server takes the name from its `--customisation-configmap` flag; the addons and the chart set it for you.

## Set it through the API

The card uses the REST API, and so can a script:

| Call | Does |
| --- | --- |
| `GET /api/v1/customisation` | Returns the branding, the values it ignored and why, and the ConfigMap's `resourceVersion`. No sign-in needed. |
| `PUT /api/v1/customisation` | Replaces the branding, with the same checks the card makes; a value it won't accept is refused with `400`. Send the `resourceVersion` you read to have a save refused with `409` when the branding changed in between; leave it out and the save goes through regardless. |

The body uses the key names above, except that `showComingSoon` is a boolean and `terminology` is an object rather than a JSON string. See the [REST API](../reference/rest-api.md) for how to authenticate.

---
title: Document Your Addon
---

Every addon in [kubevela/catalog](https://github.com/kubevela/catalog) gets its own pages in the [Addon Catalog](/addons/catalog) on this site. They're generated from the addon itself each time it's published, so you document an addon by writing in the addon, not in this repository. This page says what each file becomes, and how to see the result before you open a pull request.

## What each file becomes

| In the addon | On the site |
| --- | --- |
| `metadata.yaml` | The overview: the description, the facts table (version, the KubeVela and Kubernetes versions from `system`, upstream `url`, dependencies, tags) and the install commands. |
| `parameter.cue` | The Parameters page. Each parameter's `// +usage=` comment is its description, so write one for every parameter. |
| Each definition in `definitions/` | A page of its own, named for the definition, with its description and a parameter table from its own `+usage` comments. |
| `docs/_intro.md` | Extra prose on the overview, after the description. |
| `docs/index.md` | The Guide: how to use the addon. |
| Any other `docs/<page>.md` | A page of its own. Its `title` front matter names it; without one, the file name does. |
| `docs/definitions/<definition>.md` | Extra prose on that definition's page. |
| `README.md` | The Guide, but only when the addon has no `docs/`. |
| The `release/<addon>/<version>` tags | The Versions page, and the version picker on every page. |

A minimal `docs/` looks like this:

```text
my-addon/
├── metadata.yaml
├── parameter.cue
├── definitions/
│   └── my-addon-app.cue
└── docs/
    ├── _intro.md
    ├── index.md
    ├── troubleshooting.md
    └── definitions/
        └── my-addon-app.md
```

## Writing docs/

- **The README is still required.** VelaUX and the CLI show it, not the site. Once an addon has `docs/`, the site stops using its README, so keep both.
- **Use absolute links**, such as `/docs/end-user/components/more` or `/addons/catalog/fluxcd/`. The generator publishes `docs/` as written and doesn't rewrite them.
- **Don't reuse a generated name.** `parameters.md` and `versions.md` are taken, and `docs/index.md` and `docs/guide.md` can't both exist.
- **Name definition pages after the definition**, not its file. `docs/definitions/<name>.md` for a definition the addon doesn't have fails the addon.

### Extra prose on a definition's page

`docs/definitions/<definition>.md` goes after the generated parameter table by default. To put it above, for an example readers should see first, set `placement` in its front matter:

```markdown
---
placement: before
---

The quickest way to use it is with one replica:
...
```

## What a definition's metadata shows

The same labels and annotations VelaUX reads show on the definition's page and in the overview's table of definitions:

| On the definition | On the site |
| --- | --- |
| `labels: {"deprecated": "true"}` | A Deprecated badge, and a warning on its page. |
| `labels: {"ui-hidden": "true"}` | A note that VelaUX doesn't offer it. |
| `annotations: {"definition.oam.dev/alias": "<name>"}` | "Also called" the alias. |
| `annotations: {"definition.oam.dev/example-url": "https://..."}` | A link to the example. It must be https. |

A [crate-backed definition](/docs/next/platform-engineers/crate/crate-addon#crate-backed-definitions-in-definitions) is named on the site the way an Application references it, `kaito/v1alpha1/model`, not by its installed name.

## Check it before you open a pull request

Generate the addon's pages from your catalog checkout:

```shell
cd hack/addon-docs
go run . -out /tmp/addon-docs my-addon
```

`go run . -check` runs the same rules the catalog's pull request checks run, without generating anything. To see the pages on the site, build this repository against the generated directory:

```shell
ADDON_CATALOG_DIR=/tmp/addon-docs yarn build
```

The generator's [README](https://github.com/kubevela/catalog/tree/master/hack/addon-docs) has the full set of rules, including definitions that an addon installs only for some parameters.

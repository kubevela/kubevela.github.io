---
title: Update Reference Docs
---

This guide is an introduction of how to generate docs automatically from Golang scripts.

## CLI Reference

This section introduce how to update [CLI reference doc](../cli/vela.md) in the website.
The whole process was done by script automatically. You need to follow this guide to build your environment.

1. Check out both repositories side by side:

```shell
$ tree -L 1
.
├── kubevela
└── kubevela.io
```

2. Run generate command in kubevela root dir.

```shell
cd kubevela/
go run ./hack/docgen/cli/gen.go
```

3. Update more docs such as i18n zh

```shell
go run ./hack/docgen/cli/gen.go ../kubevela.io/i18n/zh/docusaurus-plugin-content-docs/current/cli
```

4. Then you can check the difference in kubevela.io.

```shell
cd ../kubevela.io
git status
```

5. Check in the changes and send pull request.

## Built-in Definition Reference

The [definition](/docs/v1.10/reference/definitions/) and [provider](/docs/v1.10/reference/providers/) reference pages are generated from the KubeVela repository by `hack/docgen/defref`, and published to its `docs-site` branch. The site copies them into each version's docs when it builds, so nothing in this repository needs regenerating. A change in KubeVela reaches the site in two steps. First kubevela publishes the pages, on each merge to master, each release tag and once a day. Then the site rebuilds, every three hours, or straight after a publish once kubevela's publish job has a `DOCS_DISPATCH_TOKEN` to ask it with.

Each released minor gets its own pages, read from that line's tags: a definition that changed within a line has a page per run of patches, chosen from the dropdown at the top of the page. The next docs are generated from the default branch.

To preview the pages locally, check out `kubevela`, `workflow` and `pkg` beside this repository and run the generator from `kubevela`. `-next HEAD` generates the next docs from your checkout as it stands:

```shell
cd kubevela/
go run ./hack/docgen/defref -next HEAD -out /tmp/defref
```

Then build the site from those pages instead of the published branch:

```shell
cd ../kubevela.github.io
DEFINITION_REFERENCE_DIR=/tmp/defref yarn start
```

`DEFINITION_REFERENCE=skip yarn start` builds without the reference, for working offline.

### Where the content comes from

| On the page | Source |
| --- | --- |
| Description and parameters | The definition's CUE: its `description` and the `parameter` fields with their `// +usage=` comments. |
| Provider functions a definition calls | The imports and `#Function` references in the definition's template. |
| Provider parameters and results | The provider package's CUE in the version that line pins. |
| Provider examples | `hack/docgen/defref` in kubevela, checked against every patch they are shown for. |
| Known issues | `hack/docgen/defref/known-issues/`, one folder per issue, each with a reproduction the generator checks against the affected patches. |

To change a description or a parameter's text, change the definition. To add an example or a known issue, open a pull request against kubevela.

## Terraform Based Cloud Resource Reference

This section introduce how to update [terraform based cloud resource reference doc](../end-user/components/cloud-services/cloud-resources-list.md) in the website.

Most of the steps are done by script automatically. You need to follow this guide to build your environment.

1. Check out both repositories side by side:

```shell
$ tree -L 1
.
├── kubevela
└── kubevela.io
```

2. Run generate command in kubevela root dir.

```shell
cd kubevela/
go run ./hack/docgen/terraform/generate.go --i18n ../kubevela.io/static/reference-i18n.json
```

3. Update the resource catalog list if there're new cloud resources
  - Resource Catalog(English): `kubevela.io/docs/end-user/components/cloud-services/cloud-resources-list.md`
  - Resource Catalog(Chinese): `kubevela.io/i18n/zh/docusaurus-plugin-content-docs/current/end-user/components/cloud-services/cloud-resources-list.md`

4. Then you can check the difference in kubevela.io.

```shell
cd ../kubevela.io
git status
```

5. Check in the changes and send pull request.

## Translate for the reference docs

You need to translate into this file if you want to contribute for internationalization(i18n):

- File path: `kubevela.io/static/reference-i18n.json`
- URL for public access: https://kubevela.io/reference-i18n.json

After any translate, run the commands above to update all these reference docs.
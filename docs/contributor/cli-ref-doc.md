---
title: Update Reference Docs
---

This guide is an introduction of how to generate docs automatically from Golang scripts.

:::tip
Regenerate the CLI reference docs from the release branch for every `minor` release, before the docs version is cut; see the [Release SOP](./release-process.md#release-sop). The definition and provider reference is generated and published from the KubeVela repository instead (see [below](#built-in-definition-reference)).
:::

## CLI Reference

This section shows how to update the [CLI reference doc](../cli/vela.md) in the website.
The whole process was done by script automatically. You need to follow this guide to build your environment.

1. Check out both repositories side by side:

   ```shell
   $ tree -L 1
   .
   ├── kubevela
   └── kubevela.github.io
   ```

2. Run generate command in kubevela root dir.

   ```shell
   cd kubevela/
   go run ./hack/docgen/cli/gen.go
   ```

3. Update more docs such as i18n zh

   ```shell
   go run ./hack/docgen/cli/gen.go ../kubevela.github.io/i18n/zh/docusaurus-plugin-content-docs/current/cli
   ```

4. Then you can check the difference in kubevela.github.io.

   ```shell
   cd ../kubevela.github.io
   git status
   ```

5. Check in the changes and send pull request.

The generator does not delete pages. Remove the page of a removed or deprecated command by hand.

## vela mcp Tool Reference

The [vela mcp tool reference](../reference/vela-mcp-tools.md) is built from the tool descriptions and schemas that the MCP server publishes. Change those in `pkg/mcp` in the KubeVela repository, not the page. Then run this in the kubevela root dir. It writes `docs/reference/vela-mcp-tools.md` in a `kubevela.github.io` checkout next to it, or in the path you pass as the first argument.

```shell
go run ./hack/docgen/mcp
```

## Built-in Definition Reference

The [definition](/docs/next/reference/definitions/) and [provider](/docs/next/reference/providers/) reference pages are generated from the KubeVela repository by `hack/docgen/defref`, and published to its `docs-site` branch. The site copies them into each version's docs when it builds, so nothing in this repository needs regenerating. A change in KubeVela reaches the site in two steps. First kubevela publishes the pages, on each merge to master, each release tag and once a day. Then the site picks them up on its next rebuild, which runs every three hours.

Each released minor from v1.9 on gets its own pages, read from that line's tags (v1.8 and older keep their hand-written reference): a definition that changed within a line has a page per run of patches, chosen from the dropdown at the top of the page. The next docs are generated from the default branch.

To preview the pages locally, check out `kubevela`, `workflow` and `pkg` beside this repository and run the generator from `kubevela`. `-next HEAD` generates the next docs from your checkout's current commit, so commit a change before previewing it:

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

This section shows how to update the [terraform based cloud resource reference doc](/terraform/reference/cloud-resources-list) in the website.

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

The Terraform generator writes to `../kubevela.io`. Until `hack/docgen/terraform/generate.go` is changed, name the docs checkout `kubevela.io` (or symlink it) for this command.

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

- File path: `kubevela.github.io/static/reference-i18n.json`
- URL for public access: https://kubevela.io/reference-i18n.json

After any translate, run the commands above to update all these reference docs.
---
title: Crate Registries
---

This page prepares a cluster for crates. You install the CLI, turn on the feature, and tell KubeVela where your crates are stored.

## Install the vela CLI

The `vela crate` commands are part of the vela CLI. Use a CLI with the same version as vela-core.

```shell
curl -fsSL https://kubevela.io/script/install.sh | bash
vela version
```

For other install methods, see [Install KubeVela CLI](../../installation/kubernetes.mdx#install-vela-cli).

## Turn the feature on

The `crate` component works only when the feature gate `EnableCrateComponent` is true. The gate is false by default.

To install KubeVela with the gate on:

```shell
helm repo add kubevela https://kubevela.github.io/charts
helm repo update
helm install --create-namespace -n vela-system kubevela kubevela/vela-core \
  --set featureGates.enableCrateComponent=true \
  --wait
```

To turn the gate on in an installation that you have:

```shell
helm upgrade kubevela kubevela/vela-core -n vela-system \
  --version <chart-version> \
  --reset-then-reuse-values \
  --set featureGates.enableCrateComponent=true \
  --wait
```

`--reset-then-reuse-values` needs Helm 3.14 or later. Helm starts from the default values of the chart, applies the values that you set on the current release, then applies the `--set` flags. The gates that are on stay on. Do not use `--reuse-values`, which can fail or keep the images of an older release. Set `--version` to the chart version that `helm list -n vela-system` shows, so that Helm does not install a different chart.

If you do not use Helm, add this argument to the vela-core controller:

```text
--feature-gates=EnableCrateComponent=true
```

To install crates from an addon, also set `featureGates.enableAddonComponent=true`. See [Crates in Addons](./crate-addon.md).

If the gate is off, admission rejects an Application with a `type: crate` component. The error contains this text:

```text
crate-as-component is disabled; enable the EnableCrateComponent feature gate to use type: crate components
```

## What a crate registry is

A crate registry is a name the cluster gives to a place that holds crates. For example, the name `catalog` can point to `oci://ghcr.io/myorg/crates`; the crate `aws-s3` is then stored at `ghcr.io/myorg/crates/aws-s3`, and each version is a tag.

The name belongs to the cluster, not to the crate. Each cluster can point `catalog` somewhere different, and since a `type: crate` component, an addon's `_imports.cue` and the `vela crate` commands only ever use the name, the same Application works on every cluster. vela-core fetches crates and definition modules only from the registries in that list, which includes every addon registry, the built-in `KubeVela` one too (see [One list with the addon registries](#one-list-with-the-addon-registries)).

KubeVela stores the registries in the ConfigMap `vela-crate-registry` in `vela-system`, and each registry's credential in its own Secret, `crate-registry-<name>`. A new installation has no crate registries of its own, but it does have the addon registry `KubeVela`, so a crate or import that names `registry: KubeVela` is fetched from `https://kubevela.github.io/catalog/official` with nothing configured. Delete that addon registry if crates must come only from registries you added.

```shell
vela crate registry add NAME [URL | --git URL] [flags]
vela crate registry update NAME [URL | --git URL] [flags]
vela crate registry list
vela crate registry get NAME
vela crate registry delete NAME
```

### One list with the addon registries

Crate registries and [addon registries](../addon/addon-registry.md) are one list of names. Each is stored where the command that added it writes (`vela crate registry` or `vela addon registry`), and remembers which it was added as, but a crate can name either:

- A crate looks a name up in the crate registries, then the addon registries. So an addon registry you already have, such as a ChartMuseum or a GitHub repository, can hold crates with no extra setup.
- An addon looks a name up in the addon registries, then the crate registries of the kinds addons can read.
- A name can only be in one of the two. Adding it to the other is refused: `registry "team" is already a crate registry`.
- Each command changes only its own registries. Updating or deleting an addon registry through `vela crate registry` is refused, with the command to use instead.

`vela crate registry list` shows both, crate registries first:

```text
NAME    	TYPE	URL                                        	PATH	ADDED AS
catalog 	oci 	oci://ghcr.io/myorg/crates                 	    	crate
KubeVela	helm	https://kubevela.github.io/catalog/official	    	addon
```

The default registry, used when nothing names one, is chosen from the crate registries only, so adding an addon registry never changes it. See [How KubeVela selects the registry](#how-kubevela-selects-the-registry).

## Registry kinds

A crate or definition module can come from every kind of registry addons use, plus plain git:

| Kind | Add with | A version is | Publish by |
| --- | --- | --- | --- |
| OCI registry | `vela crate registry add <name> oci://<host>/<repo>` | the chart tagged with the version | `vela crate publish` |
| Helm chart repository | `vela crate registry add <name> https://<host> --type helm` | the chart at that version in the repository index | `vela crate publish` (ChartMuseum) |
| git repository | `vela crate registry add <name> --git https://<host>/<repo>.git` | `<path>/<name>` at the version's tag | tagging the repository |
| GitHub, Gitee, GitLab | `vela addon registry add <name> --type git` (or `gitee`, `gitlab`) | `<path>/<name>` at the tag `<name>-<version>`, read through the host's API | tagging the repository |
| OSS bucket | `vela addon registry add <name> --type OSS` | the one copy in `<path>/<name>` | uploading the crate |

A version range chooses from the versions each kind lists: OCI tags, the chart index, or the repository's tags. An OSS bucket holds one copy of each crate, at whatever version its `_crate.cue` declares, so asking for any other version fails, and it cannot hold definition modules.

### OCI registry

```shell
vela crate registry add catalog oci://ghcr.io/myorg/crates
```

Use `oci://`. `http://` is accepted for a registry served without TLS, such as a local test registry, and refuses credentials:

```text
Error: credentials are not supported for http:// crate registries; use oci:// for authenticated registries
```

Each crate is its own repository under the URL, `<url>/<crate>`, tagged with its versions.

### Helm chart repository

```shell
vela crate registry add museum https://charts.example.com/crates --type helm
```

A crate is a chart in the repository's `index.yaml`. `vela crate registry add` takes only `https://` chart repositories, because in the crate list an `http://` URL is an OCI registry. Add an `http://` chart repository, such as an in-cluster ChartMuseum, with `vela addon registry add --type helm`; crates read it all the same.

### git repository

```shell
# Many crates under crates/, each tagged <name>-<version>, such as aws-s3-1.2.0
vela crate registry add team --git https://github.com/myorg/platform.git --path crates

# A private repository released as a whole, tagged v<version>, token from stdin
printf '%s' "$TOKEN" | vela crate registry add kit --git https://github.com/myorg/kit.git --tag-format 'v{version}' --token-stdin
```

A crate is the directory `<path>/<name>` at a tag. With the default `--tag-format '{name}-{version}'`, one repository holds many crates, each tagged on its own. With `--tag-format 'v{version}'`, everything in the repository is released together, and a one-crate repository can keep its crate at `<path>` itself.

The fetch is a shallow clone over https, refused above 50 MiB, with no submodules or Git LFS content. Addons cannot read a git registry added this way; for a repository that holds both addons and crates, add it as a GitHub, Gitee or GitLab addon registry, one per path.

## Registry flags

`add` and `update` take the same flags:

| Flag | For | Meaning |
| --- | --- | --- |
| `--type` | all | `oci`, `helm` or `git`. `oci://` and `http://` are read as `oci`; an `https://` URL needs `--type helm` or `--git`. |
| `--username`, `--password`, `--password-stdin` | OCI, Helm | Registry credentials. Give both or neither. |
| `--git` | git | The repository's https URL, in place of the positional URL. |
| `--path` | git | The directory holding a directory per crate. Empty is the repository root. |
| `--tag-format` | git | `{name}-{version}` (the default) or `v{version}`. |
| `--token`, `--token-stdin` | git | A token for a private repository, sent over https. |

The registry name becomes part of a Secret name, so it must be a lowercase RFC 1123 subdomain, for example `catalog` or `team-a.crates`. Read secrets from stdin: `--password` and `--token` are visible in the process list and your shell history. A URL that carries a username or password, such as `https://user:token@host/...`, is refused: pass them with the flags, which keep them in the Secret rather than in the registry's record.

### Example: private packages on GHCR

A private package on GitHub Container Registry needs a GitHub token with the `read:packages` scope to install, and `write:packages` to publish. Use your GitHub user name as the username:

```shell
printf '%s' "$GITHUB_TOKEN" | vela crate registry add ghcr oci://ghcr.io/myorg/crates \
  --username my-github-user --password-stdin
```

KubeVela stores the token in the Secret `crate-registry-ghcr` in `vela-system`. Without it, the controller cannot pull a private package, and the `type: crate` component's step fails:

```text
failed to pull addon chart ghcr.io/myorg/crates/aws-s3:1.0.0: failed to authorize: failed to fetch anonymous token: unexpected status from GET request to https://ghcr.io/token?scope=repository%3Amyorg%2Fcrates%2Faws-s3%3Apull&service=ghcr.io: 401 Unauthorized
```

`vela crate deploy` also reads the registry from your workstation, where it can fall back on your Docker credentials from `docker login ghcr.io`. So a registry with no credentials can work on your workstation and fail in the controller: always give the registry its credentials.

## Look at, change or delete a registry

```shell
vela crate registry get ghcr
```

```text
NAME	TYPE	URL                       	USERNAME      	ADDED AS
ghcr	oci 	oci://ghcr.io/myorg/crates	my-github-user	crate
```

`update` changes a registry and fails if the name does not exist; `add` over an existing name replaces it in place:

```shell
vela crate registry update catalog oci://ghcr.io/myorg/crates-mirror
```

A credential you do not pass again is kept, as long as the registry stays the same kind on the same host. Moving a registry to another host drops its credential and deletes the Secret, so a token is never sent somewhere it was not issued for.

```shell
vela crate registry delete catalog
```

`delete` removes the registry and its Secret.

## How KubeVela selects the registry

A `type: crate` component and `vela crate deploy` take an optional registry name.

| Registry name | Result |
| --- | --- |
| A name from `vela crate registry list`, crate or addon | KubeVela uses that registry. |
| A name that is not configured | Admission rejects the Application. See the error below. |
| Empty, and the cluster has one crate registry | KubeVela uses that registry. |
| Empty, and the cluster has two or more crate registries | KubeVela uses the one named `catalog`. If none has that name, the install fails. Addon registries never count here. |

Admission checks a registry name that you set. If the name is not configured, admission rejects the Application. The message lists the names that you can use:

```text
"spec.components[0].properties.registry": is not a configured crate or addon registry; configured: [catalog]
```

Admission does not check these two cases. KubeVela resolves the registry when it fetches the package, and the workflow step of the `type: crate` component fails.

An empty `registry` on a cluster that has two or more registries, none of them named `catalog`:

```text
several crate registries are configured and none is named "catalog"; pass --registry with one of: one, two
```

A name that admission could not check, because it could not read the ConfigMap `vela-crate-registry`. The same message shows when you delete a registry after admission:

```text
crate registry "photos-store" not found; configured registries: catalog (crate registry not found)
```

`vela crate deploy` prints that last message for a `--registry` name that is not configured. It does not apply the Application.

## Publish credentials

`vela crate publish` pushes from your workstation or from CI. You can give the target in two ways.

With `--registry`, the CLI reads the URL and the credentials of that registry from the cluster. `--username` and `--password` replace the stored credentials for this push.

```shell
vela crate publish ./aws-s3 --registry catalog
```

If you give neither `--registry` nor a repository prefix, the CLI selects the registry with the rules in [How KubeVela selects the registry](#how-kubevela-selects-the-registry).

With a repository prefix as the second argument, the CLI does not read the registry from the cluster. Do not use `--registry` together with a repository prefix. Give `--username` with `--password-stdin`, or give neither and use your Docker credentials, for example from `docker login`.

```shell
docker login ghcr.io
vela crate publish ./aws-s3 oci://ghcr.io/myorg/crates
vela crate publish ./aws-s3 123456789012.dkr.ecr.us-west-2.amazonaws.com/crates
```

### A registry URL must work from two places

`vela crate deploy` fetches the package from your workstation before it applies the Application. Then the vela-core controller fetches the package from the cluster. Both fetches use the URL of the registry. If a URL works only inside the cluster, the command fails on your workstation:

```text
Error: registry "catalog": crate "aws-s3": pull OCI chart: failed to pull addon chart oci-registry.crate-registry.svc.cluster.local:5000/crates/aws-s3:1.0.0: failed to do request: Head "http://oci-registry.crate-registry.svc.cluster.local:5000/v2/crates/aws-s3/manifests/1.0.0": dial tcp: lookup oci-registry.crate-registry.svc.cluster.local: no such host
```

Use a host name that resolves on your workstation and in the cluster.

## Next steps

- [Install and Use a Crate](./crate-install.md)
- [Build and Publish a Crate](./crate-author.md)

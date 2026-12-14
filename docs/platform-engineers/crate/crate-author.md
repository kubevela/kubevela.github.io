---
title: Build and Publish a Crate
---

This page is for crate authors. It describes the package layout, the files in it, and how to publish a package version. For a full example, see [Example: S3 Buckets with Crossplane](./crate-crossplane.md).

## Create the directory

`vela crate init` creates a crate directory that the parser accepts:

```shell
vela crate init aws-s3
vela crate init aws-s3 --path ./crates
```

```text
aws-s3/
  _crate.cue           version "0.1.0", with TODO markers
  README.md
  auxiliary/           empty
  v1/
    _version.cue       apiVersion "v1"
    auxiliary/         empty
    definitions/
      example.cue
```

Edit the `TODO` markers. Rename `example.cue` and its `"example"` key to the name of your capability. Put supporting objects in `auxiliary/` and `v1/auxiliary/`, or delete the empty directories.

If the target directory exists and is not empty, the command fails.

## The layout

```text
aws-s3/
  _crate.cue           Crate name and package version. Required.
  auxiliary/           Objects for all API lines. Optional.
  v1/                  API line v1.
    _version.cue       Line name and enabled flag. Required for each line.
    auxiliary/         Objects for line v1 only. Optional.
    definitions/       Definitions of line v1. One or more files.
  v2/
    _version.cue
    definitions/
```

KubeVela installs the parts in tiers: `auxiliary/` first, then each line's `auxiliary/`, then each line's definitions. Lines don't wait for each other, so `v2` never waits on `v1`. [Check the install](./crate-install.md#check-the-install) steps through it.

This order gives you two guarantees:

- Objects in `auxiliary/` are ready before a line's objects that use them. For example, a Crossplane XRD is established before a Composition that refers to it.
- A line's objects are ready before its definitions install, so Application teams can't use a definition whose controller or CRD is not there yet.

Ready means kstatus reads the object ready, not merely applied: a Deployment available, a CRD established, a Crossplane provider healthy. You tune how strictly each tier is read, and leave an object out of the check, in [Readiness](#readiness). With runtime clusters, the guarantees hold on every cluster a tier goes to; see [Crate Multi-Cluster Placement](./crate-multicluster.md).

## _crate.cue

```cue
crate:       "aws-s3"
version:     "1.0.0"
description: "S3 buckets through Crossplane"
owners: ["team-storage"]
parameter: platformVersion: *"v1" | "v2"
system: vela: ">=1.12.0"
```

| Field | Type | Meaning |
| --- | --- | --- |
| `crate` | string | Required. A DNS-1123 label: 1 to 63 characters, lowercase letters, digits and `-`, starting and ending with a letter or digit. It is the first part of every type that names the crate's definitions. |
| `version` | string | Required. Strict semver, `major.minor.patch`, with no `v` in front. It is the tag `vela crate publish` pushes. |
| `type` | string | `"cue"` (the default) or `"defkit"`. See [DefKit crates](#defkit-crates). |
| `parameter` | CUE schema | What an installer may set. `enabled` conditions read only these paths, with their defaults. |
| `enabled` | bool or expression | `false` switches the whole crate off: no auxiliary objects, no lines, no definitions. The default is `true`. See [Lines and conditions](#lines-and-conditions). |
| `placement` | string | `"runtime"` (the default) or `"hub"`: where auxiliary objects with no mark of their own go. See [Crate Multi-Cluster Placement](./crate-multicluster.md). |
| `system` | object | What the hub must have: `vela` and `kubernetes` (semver constraints) and `featureGates` (vela-core gates that must be on). An unmet requirement refuses the install, naming what is missing. |
| `kstatus` | object | How the crate-wide auxiliary tier is read ready. See [Readiness](#readiness). |
| `runtimeClusters` | object | Only for a crate inside an addon. See [Crates in Addons](./crate-addon.md). `vela crate publish` refuses it. |

Every field but `enabled` must be a literal. Other fields, such as `description` and `owners`, are not read, but people reading the crate still use them.

There is no `system.apis`: whether a cluster serves an API is not something a crate can require. A crate that depends on one takes it as a parameter, and its installer sets it.

## _version.cue

Each directory at the root of the crate whose name starts with `v` is an API line, and must contain `_version.cue`. KubeVela does not read other directories at the root, such as `x1`.

```cue
apiVersion: "v1"
```

| Field | Type | Meaning |
| --- | --- | --- |
| `apiVersion` | string | Required. The line's name, in the form `vN`, `vNalphaN` or `vNbetaN`. |
| `enabled` | bool or expression | `false` leaves the line out. The default is `true`. See [Lines and conditions](#lines-and-conditions). |
| `placement` | string | `"runtime"` or `"hub"`: the default for this line's auxiliary objects. It wins over the crate's. |
| `system` | object | As in `_crate.cue`, added to the crate's requirements for this line only. |
| `kstatus` | object | How this line's auxiliary tier is read ready. See [Readiness](#readiness). |
| `source` | object | A published definition module the line installs as its definitions. See [A line from a definition module](#a-line-from-a-definition-module). |
| `example` | object | Read only by `vela def test`: the parameters under which a line that is off by default installs, so its definitions are tested. |

:::note
The `apiVersion` in `_version.cue` is the name of the line, not the directory name, which only has to start with `v`. KubeVela uses `apiVersion` in the type and in the installed names. Give the directory the same name as the line, so people can find a line's files.

A line name is `v` and a number, then optionally `alpha` or `beta` and a second number, with no hyphen: `v1`, `v2`, `v10`, `v1alpha1`, `v1beta1`.
:::

Use `vN` for a stable contract, and an `alpha` or `beta` line for a preview of a new one, such as `v2beta1` before `v2`. A breaking change goes into a new line, even when the line is a preview. Each name is a separate line, so `aws-s3/v2beta1/bucket` and `aws-s3/v2/bucket` are different definitions.

Publish stops when `apiVersion` has another form, such as `"1"`, `"one"` or `"v1-alpha1"`:

```text
apiVersion "1" in v1/_version.cue is invalid, must match ^v\d+(alpha\d+|beta\d+)?$
```

It also stops when two lines have the same `apiVersion`, even in directories with different names:

```text
Error: parse crate: duplicate line "v1" (from directory v2)
```

## Lines and conditions

A line installs when the crate's `enabled` is true, the line's `enabled` is true, and the installer has not left it out with `onlyLines`, `skipLines` or `--line`. An installer can narrow the lines, never force on one the crate leaves out.

`enabled` is a literal `true` or `false`, or a CUE expression evaluated when the crate renders on the hub. An expression may read:

| Path | What it is |
| --- | --- |
| `parameter.<path>` | The installer's values over the defaults `_crate.cue` declares. A path `parameter` does not declare is refused when the crate is parsed. |
| `context.crate` | The crate's `{name, version}`. |
| `context.namespace` | Where the definitions install. |
| `context.apiVersion` | The line's own `apiVersion`, in `_version.cue` only. |
| `context.cluster.kubernetesVersion` | `{major, minor, gitVersion}` of the hub. |
| `context.cluster.velaVersion` | The vela-core version. |

It may also import `vela/kube`, read only, to look at the hub. A term that reads a parameter left unset, with no default, is false. A condition never reads the parameters of an addon that installs the crate, so a crate behaves the same whoever installs it.

Gating `v2` on a parameter:

```cue
// v2/_version.cue
apiVersion: "v2"
enabled:    parameter.platformVersion == "v2"
```

Gating a line on something the hub has:

```cue
// v2/_version.cue
import "vela/kube"

apiVersion: "v2"
_compositions: kube.#Get & {$params: resource: {
	apiVersion: "apiextensions.k8s.io/v1"
	kind:       "CustomResourceDefinition"
	metadata: name: "compositions.apiextensions.crossplane.io"
}}
enabled: _compositions.$returns != _|_
```

`enabled` leaves a line out quietly, and `system` refuses the whole install. Use `system` when installing without the line would be wrong, and `enabled` when the crate is still useful without it.

:::caution
`context.cluster.kubernetesVersion.minor` is `0` where KubeVela renders without reading a cluster, such as `vela def test` with no `facts`, or an offline `vela addon plan`. A condition written as `_minor >= 30` then switches the line off in every offline render. Allow for the unknown version:

```cue
apiVersion: "v2"
_minor:     context.cluster.kubernetesVersion.minor
enabled:    parameter.next && (_minor == 0 || _minor >= 30)
```
:::

A line a later version leaves out, or switches off, is never removed from under the Applications using it. It stays installed, its definitions deprecated, until nothing uses it; see [Deprecated lines](./crate-install.md#deprecated-lines). So `enabled: false` is how to ship a line before it's ready, and how to retire one once its users have moved.

### A line from a definition module

A line can install a definition module, published with `vela def publish-module`, instead of or as well as files in `definitions/`:

```cue
// v2/_version.cue
apiVersion: "v2"
source: {
	name:     "aws-s3-defs"
	version:  "~1.5.0"
	registry: "myorg-crates" // default: the registry the crate came from
}
```

`version` is an exact version or a semver range. A range picks the highest matching version, checked again at most every 10 minutes, so a patch release of the module reaches installs without a new crate version. A range that matches nothing fails the render and leaves what is installed alone. The module's definitions install as the line's, beside its own files, and a name both define is refused.

## Definitions

Each file in `<line>/definitions/` is one definition. A line must have one or more definitions.

### CUE format

A CUE file has a key and a `template` block. The key is the capability name.

```cue
"bucket": {
	type:        "component"
	description: "AWS S3 bucket. Crossplane creates the bucket."
	attributes: workload: type: "autodetects.core.oam.dev"
}

template: {
	output: {
		apiVersion: "storage.example.org/v1alpha1"
		kind:       "ObjectBucket"
		metadata: name: context.name
		spec: region: parameter.region
	}
	parameter: region: *"us-east-1" | string
}
```

`type` is `component`, `trait`, `policy`, `workflow-step`, or `workload`. The format is the same as the format of `vela def`. See [Manage Definition](../cue/definition-edit.md).

:::tip
Use `workload: type: "autodetects.core.oam.dev"` when the output kind comes from a CRD that the crate creates. With `workload: definition`, the CRD must exist when KubeVela applies the definition. A CRD that a controller creates later, such as the CRD that Crossplane creates from an XRD, can be absent at that time. The definitions tier then fails with an error like this:

```text
admission webhook "mutating.core.oam-dev.v1beta1.componentdefinitions" denied the request: no matches for kind "ObjectBucket" in version "storage.example.org/v1alpha1"
```
:::

### YAML format

A YAML file is a full definition object, the same object that you can apply with `kubectl`. `metadata.name` is the capability name. Use this format when another tool generates the definition.

```yaml
apiVersion: core.oam.dev/v1beta1
kind: TraitDefinition
metadata:
  name: tags
  annotations:
    definition.oam.dev/description: Add tags to a bucket.
spec:
  appliesToWorkloads:
    - "*"
  schematic:
    cue:
      template: |
        patch: spec: tags: parameter.tags
        parameter: tags: [string]: string
```

The parser checks that `metadata.name` is a valid name. The cluster checks the rest of a YAML definition when KubeVela applies it.

### The installed name

KubeVela installs each definition as `<crate>-<apiVersion>-<capability>`, for example `aws-s3-v1-bucket`. It also adds the labels `definition.oam.dev/crate`, `definition.oam.dev/crate-api-version`, and `definition.oam.dev/name`. Application teams use the type `aws-s3/v1/bucket`.

The installed definition also has the fields `spec.crate` and `spec.apiVersion`, for example `aws-s3` and `v1`, and the annotation `definition.oam.dev/crate-full-name`. The annotation holds the full `<crate>-<apiVersion>-<capability>` name, because KubeVela shortens an installed name that is too long.

`spec.crate` is the field that makes a definition crate-backed. The check on a one-part type reads this field. If the definition that a one-part type names has `spec.crate`, admission rejects the Application.

You can apply a definition with these fields yourself. Admission accepts it when `spec.crate` and `spec.apiVersion` are both set, and rejects it when only one of them is set. KubeVela then handles the definition as crate-backed. An Application cannot use its name as a one-part type. The three-part type works only when the name of the definition is `<crate>-<apiVersion>-<capability>`.

## Auxiliary objects

Put an object in `auxiliary/` when all lines use it. Put an object in `<line>/auxiliary/` when only that line uses it.

| Use | Location |
| --- | --- |
| Crossplane XRD. One XRD serves all versions of a composite type. | `auxiliary/` |
| Crossplane Provider and Function packages | `auxiliary/` |
| Crossplane Composition for one API line | `<line>/auxiliary/` |
| KRO ResourceGraphDefinition | `<line>/auxiliary/` |
| ConfigMap or Crossplane EnvironmentConfig with defaults | `auxiliary/`, or `<line>/auxiliary/` when the defaults are different for each line |
| RBAC rules | The location of the objects that need them |

A file is `.yaml`, `.yml`, or `.cue`. Publish stops on a file with a different extension.

- A YAML file contains one or more Kubernetes objects, separated by `---`.
- A CUE file contains one object at its root. Do not put the object under a key.

```cue
apiVersion: "v1"
kind:       "ConfigMap"
metadata: name: "aws-s3-v1-settings"
data: line: "v1"
```

KubeVela installs every file directly in `auxiliary/` and in `<line>/auxiliary/`. It does not read subdirectories, with one exception: a `hub/` directory. KubeVela reads `auxiliary/hub/` and `<line>/auxiliary/hub/`. See [Crate Multi-Cluster Placement](./crate-multicluster.md).

If a namespaced object does not set `metadata.namespace`, KubeVela creates it in the install namespace. If the object sets a namespace, KubeVela keeps that namespace. A cluster-scoped object, such as an XRD, has no namespace.

## Readiness

Each auxiliary tier waits until kstatus reads its objects ready, not merely applied. A definitions tier is healthy once applied.

| Tier | Tuned by |
| --- | --- |
| `auxiliary/` | `kstatus` in `_crate.cue` |
| A line's `auxiliary/` | `kstatus` in `v<N>/_version.cue` |
| A line's definitions | Healthy once applied |

```cue
// v1/_version.cue
apiVersion: "v1"
kstatus: strict: true
```

`kstatus` takes `enabled` (the default is `true`; `false` makes the tier ready once applied) and `strict` (the default is `false`; `true` also waits for `Ready=True` or a caught-up `observedGeneration` on kinds kstatus has no rules for). Any other key fails the crate's parse.

To leave one object out of its tier's check, put `+kstatus=exclude` on a line of its own among the comments at the top of its YAML document or CUE file:

```yaml
# v1/auxiliary/compositions.yaml
# Compositions report no readiness of their own.
# +kstatus=exclude
apiVersion: apiextensions.crossplane.io/v1
kind: Composition
metadata:
  name: aws-s3-v1
```

Strict mode, the marker's rules and what the messages look like are in [Health with kstatus](../status/kstatus-health.md#crates).

## DefKit crates

A crate can be written in Go with [DefKit](../defkit/overview.md). Set `type: "defkit"` in `_crate.cue`: the crate's root is then a Go module, and each `v<N>/` directory is a DefKit Go package whose functions return the line's definitions.

```shell
vela crate init kit --type defkit --go-module github.com/myorg/kit
```

```text
kit/
  _crate.cue        type: "defkit"
  go.mod
  v1/
    _version.cue
    kit.go          package v1: one function per definition
```

The vela CLI compiles each Go line to CUE when it runs `vela crate publish`, `vela crate deploy ./kit`, `vela addon package` and `vela def test`, and publishes the result as an ordinary crate. The Go never leaves your machine, and vela-core never builds it. A line's own `definitions/` files, if it has any, install beside the compiled ones, and a definition defined in both is refused.

## Inspect a crate

`vela crate describe` reads a crate directory, with no cluster, and shows each line's state and the definitions it offers, by the type an Application writes:

```shell
vela crate describe ./aws-s3
```

```text
aws-s3: local (1.0.0)
Type: cue

LINE	STATE	SOURCE	REQUIRES
v1  	on   	      	        
v2  	on   	      	        

DEFINITION      	TYPE               	LIFECYCLE
aws-s3/v1/bucket	ComponentDefinition	         
aws-s3/v2/bucket	ComponentDefinition	         
```

Given a name instead of a directory, it reads the installed crate. Pass a path, such as `./aws-s3`, when a directory of the same name is beside you.

## Publish

`vela crate publish` checks the directory, packages it, and pushes it. The tag is the `version` in `_crate.cue`, unless `--version` says otherwise.

```shell
# To a configured registry
vela crate publish ./aws-s3 --registry ghcr

# Straight to an OCI repository prefix, with no cluster involved: the form for CI
vela crate publish ./aws-s3 oci://ghcr.io/myorg/crates
```

With `--registry`, the registry must be one publish can write to: an OCI registry, or a Helm chart repository served by [ChartMuseum](https://chartmuseum.com/) or a server with the same upload API, such as Harbor. For a git, GitHub, Gitee or GitLab registry, publish by tagging the repository, as `<name>-<version>`; for an OSS bucket, upload the crate. Credentials are in [Publish credentials](./crate-registry.md#publish-credentials).

Check the target first. `--dry-run` does not push:

```shell
vela crate publish ./aws-s3 --registry ghcr --dry-run
```

```text
Would publish ghcr.io/myorg/crates/aws-s3:1.0.0
  crates.oam.dev/crate: aws-s3
  crates.oam.dev/enabled-lines: v1,v2
  crates.oam.dev/published-lines: v1,v2
```

`published-lines` lists every line in the crate, and `enabled-lines` the ones not switched off by a literal `enabled: false`. A line with an expression counts as enabled here; whether it installs is decided on the cluster.

An omitted `--registry` uses the default registry, which is the wrong one when you publish somewhere else, so pass it. Tests stay with the source: `*_test.cue` files and the crate's top-level `tests/` folder are never published. Publish also warns about things that are valid but probably not what you meant, such as a file under `auxiliary/hub/` whose own annotation says `runtime`.

### Version rules

A published tag is immutable. To publish a change, increase `version` in `_crate.cue` and publish again. If the tag exists, publish stops with this error:

```text
ghcr.io/myorg/crates/aws-s3:1.0.0 is already published; bump version in ./aws-s3/_crate.cue and publish again, or pass --force to overwrite
```

| Flag | Use |
| --- | --- |
| `--version 1.1.0-rc1` | Push with a different tag. The `version` inside the package does not change. The value must be semver. |
| `--force` | Replace a tag that exists. Use it only for test tags, for example a release candidate. |

### Select a package version

Use the package version to show the operator what changed:

| Change | Package version | API line |
| --- | --- | --- |
| Fix a template. The parameters do not change. | Increase the patch number, for example `1.0.1`. | Same line |
| Add an optional parameter. | Increase the minor number, for example `1.1.0`. | Same line |
| Rename a parameter, or add a required parameter. | Increase the minor number. | New line, for example `v2`. Keep `v1`. |
| Retire line `v1`. | Increase the major number, for example `2.0.0`. | Delete the `v1` directory, or set `enabled: false`. It stays, deprecated, while Applications use it. |

An API line is a promise to Application teams. Do not make a breaking change to a line that you published. KubeVela does not check that a change to a line is compatible.

Install a new version with `--version`. For the reason, see [Pin the version](./crate-install.md#pin-the-version).

```shell
vela crate deploy aws-s3 --registry ghcr --version 2.0.0 -n crate-test
```

## Test a crate

Test a crate before you publish it, with no cluster: `vela def test ./aws-s3` checks the crate parses, renders each line's definitions, and runs the crate's own tests. Then try it on a test cluster without publishing, straight from the directory:

```shell
kubectl create namespace crate-test
vela crate deploy ./aws-s3 -n crate-test
```

To test the published crate end to end:

1. Add the registry with the command in [Publish](#publish).
2. Publish the package to that registry.
3. Install the crate with `vela crate deploy` into a test namespace.
4. Apply an Application that uses the `bucket` definition.
5. Run `vela status` on your Application, on the installer, and on the owned Application.

Pass `--version` on each install. See [Pin the version](./crate-install.md#pin-the-version).

```shell
printf '%s' "$GITHUB_TOKEN" | vela crate registry add ghcr oci://ghcr.io/myorg/crates \
  --username my-github-user --password-stdin
vela crate publish ./aws-s3 --registry ghcr
kubectl create namespace crate-test
vela crate deploy aws-s3 --registry ghcr --version 1.0.0 -n crate-test
```

For a registry with no TLS, pass an `http://` URL and no password:

```shell
vela crate registry add dev http://registry.local:5000/crates
vela crate publish ./aws-s3 --registry dev
vela crate deploy aws-s3 --registry dev -n crate-test
```

The registry URL must work from your workstation and from the cluster. See [A registry URL must work from two places](./crate-registry.md#a-registry-url-must-work-from-two-places).

An omitted `--registry` uses the selected default. That default is the wrong registry when you publish somewhere else. See [How KubeVela selects the registry](./crate-registry.md#how-kubevela-selects-the-registry).

The `bucket` definition takes a `region` property. Apply this Application in the install namespace:

```yaml
apiVersion: core.oam.dev/v1beta1
kind: Application
metadata:
  name: photos
  namespace: crate-test
spec:
  components:
    - name: photos
      type: aws-s3/v1/bucket
      properties:
        region: eu-west-1
```

Pass `-n` on each `vela status` command. The CLI prints the Application name and the namespace.

```shell
vela status photos -n crate-test
vela status crate-aws-s3-deploy -n crate-test
vela status crate-aws-s3 -n vela-system
```

`photos` is your Application in `crate-test`. The installer Application is `crate-aws-s3-deploy` in that same namespace. The owned Application name is `crate-aws-s3` in `vela-system`.

```text
About:

  Name:      	photos
  Namespace: 	crate-test
```

```text
About:

  Name:      	crate-aws-s3-deploy
  Namespace: 	crate-test
```

```text
About:

  Name:      	crate-aws-s3
  Namespace: 	vela-system
```

To check that the install is complete, use the tier table that `vela crate deploy` prints, or `vela status crate-aws-s3 -n vela-system`. See [Check the install](./crate-install.md#check-the-install).

---
title: Crates
---

import CrateAnatomy from '@site/src/components/DocDiagrams/CrateAnatomy';

A crate is a versioned package of KubeVela definitions. The package also carries the Kubernetes objects that those definitions need to work. Examples of these objects are Crossplane XRDs, Compositions, ConfigMaps, and RBAC rules.

You publish a crate to an OCI registry, the same type of registry that holds container images and Helm charts. You install the crate into a namespace with one component of type `crate`. KubeVela then installs the objects in a fixed order and makes the definitions available to the Applications in that namespace.

:::note
Crates are new in KubeVela v1.12. The feature is alpha and off by default. To turn it on, see [Turn the feature on](./crate-registry.md#turn-the-feature-on).
:::

A crate is not a defkit Go definition module. A crate has a `_crate.cue` file, and you use it with the `vela crate` commands. A defkit module has a `module.yaml` file, and you apply it with `vela def apply-module`. For those modules, see [Module Hooks](../defkit/module-hooks.md).

## Why crates

Definitions are the contract between a platform team and the application teams. An application team writes `type: bucket` and gives some parameters. The platform team owns the template behind that type.

Without crates, this contract is difficult to change safely:

- An addon upgrade replaces its definitions in place. A running Application does not change until its spec changes. After the upgrade, a breaking change to a parameter applies to every new Application and to every Application that you update.
- To prevent this, teams copy a definition to a new name, such as `bucket-v2`. Over time, the cluster collects many copies with no clear owner and no clear version.
- A definition often needs other objects to work, such as a Crossplane Composition. You must install those objects separately, and in the necessary order.
- An Application cannot tell which release of a definition it uses.

A crate solves these problems with three ideas:

1. **API lines.** A crate has one or more API lines, for example `v1` and `v2`. Each line is a stable contract. A breaking change goes into a new line. When a later version leaves the old line out, it stays installed, deprecated, until no Application uses it.
2. **One package for each release.** The definitions and the objects that they need are in one package with one version tag. Install a tag, and you receive all the parts of that release.
3. **Ordered install.** KubeVela installs the supporting objects first, waits until they are ready, and installs the definitions last.

## Inspiration

Crates use patterns that Kubernetes and Go users already know.

| Pattern | Where you know it from | How a crate uses it |
| --- | --- | --- |
| More than one served version | A CRD can serve more than one version at the same time. Each client selects one. | A crate can install API lines `v1` and `v2` at the same time. An Application selects one in its `type`, for example `aws-s3/v1/bucket`. Line names use the Kubernetes version format, for example `v1` or `v1beta1`. |
| Major version in the import path | A Go module puts a breaking release at a new path, for example `example.com/lib/v2`. | A breaking change goes into a new API line, so the `type` changes from `aws-s3/v1/bucket` to `aws-s3/v2/bucket`. |
| OCI artifacts | Container images and Helm charts are stored in OCI registries, with tags. | A crate release is an OCI artifact. The tag is the package version, for example `1.2.0`. |

## Terms

| Term | Meaning |
| --- | --- |
| Crate | A package with a name, for example `aws-s3`. The name is a DNS-1123 label. |
| Package version | The release of the package, for example `1.2.0`. It is the OCI tag. It tells you which files are in the package. |
| API line | A contract in the crate. A stable line has a name of the form `vN`, for example `v1`. A preview line has a name of the form `vNalphaN` or `vNbetaN`, for example `v2beta1`. Applications bind to an API line, not to a package version. |
| Capability | One definition in an API line, for example `bucket`. |
| Auxiliary object | A Kubernetes object that the crate installs to support its definitions. Examples are an XRD, a Composition, or a ConfigMap. |
| Crate registry | A name for an OCI location that holds crates. You add it with `vela crate registry add`. |
| Installer Application | The Application that contains the `type: crate` component. You create it with YAML or with `vela crate deploy`. Its namespace is the install namespace. |
| Owned Application | The Application `crate-<name>` in `vela-system`. KubeVela creates it from the installer Application. It installs the objects of the crate. |

The package version and the API line are different numbers. Package `1.0.0` of `aws-s3` contains lines `v1` and `v2`. Package `1.0.1` can fix a bug in line `v1`. Publishing `1.0.1` does not change an install. After you upgrade the install to `1.0.1`, Applications that use `aws-s3/v1/bucket` receive the fix, and their YAML does not change.

## How a crate is deployed

Each folder of a crate installs as its own tier, and each line's definitions get a name on the cluster that Applications never write:

<CrateAnatomy />

1. The crate author runs `vela crate publish`. The CLI checks the directory and pushes it to the registry as one OCI artifact, tagged with the `version` in `_crate.cue` unless `--version` says otherwise.
2. You create the installer Application in a namespace, for example `team-a`, by writing the YAML or running `vela crate deploy`.
3. KubeVela fetches the crate from the registry, works out which lines install, and renders the crate's own Application, `crate-aws-s3` in `vela-system`.
4. `crate-aws-s3` installs the crate in tiers:
   - `<crate>-aux`: the objects every line shares, from `auxiliary/`. For `aws-s3`, the Crossplane provider, functions, XRD and EnvironmentConfig.
   - `<crate>-<line>-aux`: one line's objects, from `v1/auxiliary/` or `v2/auxiliary/`. For `aws-s3`, each line's Composition.
   - `<crate>-<line>-defs`: that line's definitions.
5. Applications in `team-a` can now use `type: aws-s3/v1/bucket` and `type: aws-s3/v2/bucket`.

An auxiliary tier is done once kstatus reads its objects ready, not merely applied, so a line's definitions only appear once what backs them works. The lines don't wait for each other. [Check the install](./crate-install.md#check-the-install) steps through it, including a tier that never becomes ready.

With runtime clusters, each auxiliary tier is split: its runtime objects keep the tier name, and its hub objects go in a tier with the suffix `-hub`, such as `aws-s3-aux-hub`. Definitions always install on the hub. See [Crate Multi-Cluster Placement](./crate-multicluster.md).

KubeVela creates the definitions in the install namespace. A namespaced auxiliary object that does not set `metadata.namespace` also goes into the install namespace. A cluster-scoped object, for example an XRD, stays cluster-scoped.

The owned Application keeps the state of the installed objects. If a person deletes one of these objects, KubeVela applies it again at the next reconcile.

A cluster holds one install of each crate name. To install the crate in a different namespace, uninstall it first. See [Change the namespace of an install](./crate-install.md#change-the-namespace-of-an-install).

## What a crate can contain

A crate can carry any Kubernetes object and any type of KubeVela definition. These are some typical crates:

| Crate | Auxiliary objects | Definitions |
| --- | --- | --- |
| Cloud resources with Crossplane | Provider, Functions, XRD, Composition, EnvironmentConfig | A component that creates a composite resource, for example a bucket or a database |
| Resource graphs with KRO | ResourceGraphDefinition | A component that creates an instance of the graph |
| Team conventions | ConfigMaps with defaults, RBAC rules | Traits that add labels or annotations, and policies |
| Delivery steps | Secrets or ConfigMaps for an external system | Workflow steps that call that system |

## Example: S3 buckets with Crossplane

The next pages use this example. A platform team gives application teams an S3 bucket. Crossplane creates the bucket in AWS. The crate has two API lines, and one cluster serves both lines at the same time:

- Line `v1` takes an optional `region` and some tags.
- Line `v2` changes the name of `region` to `location`, and it adds the required parameter `owner`. These are breaking changes, so they are in a new line.

```text
aws-s3/
  _crate.cue                   crate: "aws-s3", version: "1.0.0"
  auxiliary/                   Objects that both lines share
    packages.yaml              Crossplane Provider and Functions
    xrd.yaml                   Crossplane XRD: the ObjectBucket API
    settings.yaml              EnvironmentConfig: default region and tags
  v1/
    _version.cue               apiVersion: "v1"
    auxiliary/
      composition.yaml         Composition aws-s3-v1
    definitions/
      bucket.cue               ComponentDefinition: region, tags
  v2/
    _version.cue               apiVersion: "v2"
    auxiliary/
      composition.yaml         Composition aws-s3-v2
    definitions/
      bucket.cue               ComponentDefinition: location, owner, tags
```

Two application teams in `team-a` use the two lines at the same time. Each Application selects its line in `type`:

```yaml
apiVersion: core.oam.dev/v1beta1
kind: Application
metadata:
  name: photos
  namespace: team-a
spec:
  components:
    - name: photos
      type: aws-s3/v1/bucket
      properties:
        region: eu-west-1
        tags:
          team: photos
---
apiVersion: core.oam.dev/v1beta1
kind: Application
metadata:
  name: invoices
  namespace: team-a
spec:
  components:
    - name: invoices
      type: aws-s3/v2/bucket
      properties:
        location: eu-central-1
        owner: team-billing
        tags:
          team: invoices
```

Each definition selects the Composition of its line, so each Application receives its own bucket. Later, the `photos` team can move to `v2`. The platform team can leave `v1` out of a new package version at any point: it stays, deprecated, while `photos` still uses it, and goes once nothing does.

The full crate, with every file and each of these steps, is in [Example: S3 Buckets with Crossplane](./crate-crossplane.md).

## Quick start

These commands publish a crate and install it. To use its definitions in an Application, see [Use the definitions](./crate-install.md#use-the-definitions). The next pages explain each command.

```shell
# Register the OCI location of your crates. Do this one time for each cluster.
vela crate registry add catalog oci://ghcr.io/myorg/crates

# Create a crate. Edit the files, and set version: "1.0.0" in _crate.cue.
vela crate init aws-s3
vela crate publish ./aws-s3 --registry catalog

# Install the crate into the namespace team-a. The namespace must exist.
kubectl create namespace team-a
vela crate deploy aws-s3 --registry catalog --version 1.0.0 -n team-a

# Check the install.
vela status crate-aws-s3-deploy -n team-a
```

## Next steps

- [Crate Registries](./crate-registry.md): turn on the feature, install the CLI, add a registry, and set publish credentials.
- [Install and Use a Crate](./crate-install.md): install with the CLI or with YAML, use the definitions, upgrade, and uninstall.
- [Build and Publish a Crate](./crate-author.md): the package layout, the files, and the publish rules.
- [Example: S3 Buckets with Crossplane](./crate-crossplane.md): a full crate, from files to a bucket.
- [Crate Multi-Cluster Placement](./crate-multicluster.md): send the supporting objects to managed clusters.
- [Crates in Addons](./crate-addon.md): include crates in an addon.
- [Using Crates in Applications](../../end-user/crates.md): the same from an application team's side.
- [Deprecating and Retiring Definitions](../cue/definition-lifecycle.md): what happens to a line a later version leaves out.
- [Health with kstatus](../status/kstatus-health.md#crates): how each tier decides it is ready.
- The `crate` component fields: [built-in components](/docs/next/reference/definitions/component/crate/).

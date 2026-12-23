---
title: Versions
description: Which KubeVela each VelaUX release runs on, what needs a newer KubeVela, and how VelaUX is released.
---

import VersionPicker from '@site/src/components/VelauxDocs/VersionPicker';

VelaUX is released on its own, apart from KubeVela. Each release reaches a cluster two ways: as the `velaux` addon in KubeVela's addon registry, and as the `velaux` Helm chart of the same version in the KubeVela chart repository.

## VelaUX 1.12 on each KubeVela

VelaUX 1.12 runs on KubeVela 1.10, 1.11 and 1.12. A few features need a newer KubeVela. Pick the version your cluster runs:

<VersionPicker />

Where the cluster is too old for a feature, VelaUX hides it, and its API refuses it with an error naming the version it needs. Sources are the exception: the page stays, with an empty list.

VelaUX reads the KubeVela version the controller publishes on the `kubevela-feature-gates` ConfigMap in `vela-system`, then the vela-core chart's version label, then its image tag. If none is a release (a branch build, a dev chart's `0.1.0`, or an image pinned by digest), it assumes every feature is there.

KubeVela 1.9 is no longer maintained, and VelaUX 1.12 isn't tested on it. Stay on VelaUX 1.9.5 there, or upgrade KubeVela first.

## Addon and chart versions

| VelaUX | Addon | Chart | Runs on KubeVela |
| --- | --- | --- | --- |
| v1.12 | `velaux` v1.12.x | `kubevela/velaux` 1.12.x | 1.10, 1.11, 1.12 |
| v1.9.5 | `velaux` v1.9.5 | none | 1.9 to 1.12, without the 1.12 additions |

The chart's version is VelaUX's without the `v`: chart `1.12.0` installs the image `oamdev/velaux:v1.12.0`. Earlier VelaUX releases have no published chart.

The addon registry holds one version of each addon at a time, so `vela addon enable velaux` installs whatever the registry holds when you run it. To pin one, pass `--version`. The same table, with the other products, is in the [release notes overview](/docs/next/release-notes/overview#docs-for-the-other-products).

## VelaUX releases

Each VelaUX server is built against a KubeVela and Workflow release, which sets the API it understands.

| VelaUX | Released | Built with | KubeVela | Workflow |
| --- | --- | --- | --- | --- |
| [v1.9.5](https://github.com/kubevela/velaux/releases/tag/v1.9.5) | 2025-03-13 | Go 1.22 | v1.9.4 | v0.6.0 |
| [v1.9.4](https://github.com/kubevela/velaux/releases/tag/v1.9.4) | 2024-07-11 | Go 1.22 | v1.9.4 | v0.6.0 |
| [v1.9.3](https://github.com/kubevela/velaux/releases/tag/v1.9.3) | 2023-09-06 | Go 1.19 | v1.9.4 | v0.6.0 |
| [v1.9.2](https://github.com/kubevela/velaux/releases/tag/v1.9.2) | 2023-07-24 | Go 1.19 | v1.9.1 | v0.6.0 |
| [v1.9.1](https://github.com/kubevela/velaux/releases/tag/v1.9.1) | 2023-06-26 | Go 1.19 | v1.9.1 | v0.6.0 |
| [v1.9.0](https://github.com/kubevela/velaux/releases/tag/v1.9.0) | 2023-06-20 | Go 1.19 | v1.9.0-alpha.1 (pre-release commit) | v0.5.1 (pre-release commit) |

VelaUX skipped 1.10 and 1.11: the release after 1.9.5 is 1.12, lined up with KubeVela 1.12.

## Upgrade notes

Upgrading VelaUX keeps its data: projects, users, applications and their history stay where `dbType` put them. See [Upgrade VelaUX](../operate/upgrade.md) for the commands.

- **To 1.12 from 1.9.5:** upgrade the addon, or move to the chart. VelaUX now acts on the cluster as the signed-in user by default (`enableImpersonation=true`); set it to `false` to keep the 1.9 behaviour, where every request runs as VelaUX's ServiceAccount.
- **Upgrading KubeVela to 1.12 with VelaUX 1.9.5 installed:** nothing to do for VelaUX. Applications that use the 1.12 additions still deploy, but VelaUX shows only what 1.9.5 knows about.

---
title: Example Files
description: The SpokeCluster example manifests in the KubeVela repository, what each one shows, and where each one is applied.
---

import {StatusBadge} from '@site/src/components/ClusterInfra';

<StatusBadge status="available" />

The KubeVela repository has a ready-made manifest for every common Connect setup in [docs/examples/spokecluster-connect](https://github.com/kubevela/kubevela/tree/master/docs/examples/spokecluster-connect). Copy the one closest to what you need, replace the names, endpoints and account IDs with your own, and apply it. The guides show the parts that matter inline, so you can follow them without the files.

| File | What it contains | Applied to | Related page |
| --- | --- | --- | --- |
| [`00-credential-secret-kubeconfig.yaml`](https://github.com/kubevela/kubevela/blob/master/docs/examples/spokecluster-connect/00-credential-secret-kubeconfig.yaml) | The input Secret for a kubeconfig spoke, in a token variant and a client-certificate variant. The base64 values are placeholders. | Hub | [Connect with a kubeconfig](../connect/kubeconfig.md) |
| [`01-spokecluster-kubeconfig-minimal.yaml`](https://github.com/kubevela/kubevela/blob/master/docs/examples/spokecluster-connect/01-spokecluster-kubeconfig-minimal.yaml) | The smallest valid kubeconfig `SpokeCluster`, with the default of every other field in its comments. | Hub | [Connect with a kubeconfig](../connect/kubeconfig.md) |
| [`02-spokecluster-kubeconfig-full.yaml`](https://github.com/kubevela/kubevela/blob/master/docs/examples/spokecluster-connect/02-spokecluster-kubeconfig-full.yaml) | A kubeconfig `SpokeCluster` with every optional field set (labels, `secretRef.namespace` and `key`, probe interval and timeout, `deletionPolicy`). | Hub | [SpokeCluster API](./spokecluster-api.md) |
| [`03-spokecluster-aws.yaml`](https://github.com/kubevela/kubevela/blob/master/docs/examples/spokecluster-connect/03-spokecluster-aws.yaml) | Two EKS spokes through the `aws` provider, one with `identity: podIdentity` and one with `identity: irsa`, with notes on the external ID and `defaultIdentity`. | Hub | [Amazon EKS](../connect/aws-eks.md) |
| [`04-credential-provider-aws-install.yaml`](https://github.com/kubevela/kubevela/blob/master/docs/examples/spokecluster-connect/04-credential-provider-aws-install.yaml) | A values file for the `credential-provider-aws` chart, used with `helm install -f`. | Hub, through Helm | [Amazon EKS](../connect/aws-eks.md#5-install-the-aws-provider) |
| [`05-spokecluster-tenant-namespace.yaml`](https://github.com/kubevela/kubevela/blob/master/docs/examples/spokecluster-connect/05-spokecluster-tenant-namespace.yaml) | A `detach` `SpokeCluster` in a team namespace, and the owner annotations and labels its gateway Secret carries. | Hub | [Tenant namespaces](../connect/kubeconfig.md#spokeclusters-in-tenant-namespaces) |
| [`06-spokecluster-orphan.yaml`](https://github.com/kubevela/kubevela/blob/master/docs/examples/spokecluster-connect/06-spokecluster-orphan.yaml) | `deletionPolicy: orphan`, what the kept Secret carries, that `vela cluster join` and `vela cluster rename` refuse it while `vela cluster detach` still deletes it, and how to take it over by hand. | Hub | [SpokeCluster](../concepts/spokecluster.md) |
| [`07-spokecluster-phase2-stubs.yaml`](https://github.com/kubevela/kubevela/blob/master/docs/examples/spokecluster-connect/07-spokecluster-phase2-stubs.yaml) | `blueprintRef` and `rolloutStrategyRef`, which a connect-mode `SpokeCluster` accepts. | Hub | [SpokeCluster API](./spokecluster-api.md#spec) |
| [`08-invalid-examples.yaml`](https://github.com/kubevela/kubevela/blob/master/docs/examples/spokecluster-connect/08-invalid-examples.yaml) | Eighteen `SpokeCluster` objects that admission refuses, each with what refuses it and the message. A last commented case lists kubeconfigs that pass admission and fail at registration. | Hub, as a dry run | [Troubleshooting](../operate/troubleshooting.md#admission-refusals) |
| [`09-spoke-least-privilege-rbac.yaml`](https://github.com/kubevela/kubevela/blob/master/docs/examples/spokecluster-connect/09-spoke-least-privilege-rbac.yaml) | The ClusterRole for the probe and the inventory, bound to a ServiceAccount or a Group, and an optional role to list Deployments. | Spoke | [Security](../operate/security.md#least-privilege-on-the-spoke) |
| [`10-networkpolicy.yaml`](https://github.com/kubevela/kubevela/blob/master/docs/examples/spokecluster-connect/10-networkpolicy.yaml) | A NetworkPolicy for vela-cluster-core. The chart renders the same policy with `clusterCore.networkPolicy.enabled=true`. | Hub | [Security](../operate/security.md#network-policy) |
| [`11-spokecluster-provider-configfrom.yaml`](https://github.com/kubevela/kubevela/blob/master/docs/examples/spokecluster-connect/11-spokecluster-provider-configfrom.yaml) | Shared provider settings in a ConfigMap merged with `configFrom`, with the merged result spelled out, and a role shared by several spokes. | Hub | [Shared settings](../connect/credential-providers.md#shared-settings-with-configfrom) |
| [`12-aws-iam-trust-policies.md`](https://github.com/kubevela/kubevela/blob/master/docs/examples/spokecluster-connect/12-aws-iam-trust-policies.md) | The trust and permission policies of the hub roles and a spoke role, the shared-role variant, and the optional `accountRoleArn` chain. | AWS IAM | [Amazon EKS](../connect/aws-eks.md#1-create-the-iam-roles) |
| [`13-eks-spoke-authorization.yaml`](https://github.com/kubevela/kubevela/blob/master/docs/examples/spokecluster-connect/13-eks-spoke-authorization.yaml) | The spoke role's Kubernetes identity through an `aws-auth` entry or an EKS access entry, and the group binding. | Spoke | [Amazon EKS](../connect/aws-eks.md#4-authorize-the-hub-on-the-spokes) |
| [`14-spokecluster-settings-annotations.yaml`](https://github.com/kubevela/kubevela/blob/master/docs/examples/spokecluster-connect/14-spokecluster-settings-annotations.yaml) | The three per-spoke settings annotations with their defaults, their precedence and the 80% rule, followed by a sample `status.cloud` and `status.clusterInfo`. | Hub | [Per-spoke settings](../connect/credential-providers.md#per-spoke-settings) |
| [`15-kubeconfig-from-serviceaccount.yaml`](https://github.com/kubevela/kubevela/blob/master/docs/examples/spokecluster-connect/15-kubeconfig-from-serviceaccount.yaml) | A non-expiring ServiceAccount token Secret, and how to build a kubeconfig from it and revoke it. | Spoke | [Connect with a kubeconfig](../connect/kubeconfig.md#1-make-a-serviceaccount-on-the-spoke) |
| [`spokecluster-create-and-delete.drawio`](https://github.com/kubevela/kubevela/blob/master/docs/examples/spokecluster-connect/spokecluster-create-and-delete.drawio) and `.drawio.png` | A diagram of create, probe, inventory and delete for both credential types. | | [How Connect works](../connect/architecture.md) |
| [`README.md`](https://github.com/kubevela/kubevela/blob/master/docs/examples/spokecluster-connect/README.md) | An overview of the files, the two credential types, and migration from `vela cluster join`. | | |

## Applying them

Copy the file you need, replace its placeholders, and apply it to the hub:

```shell
git clone --depth 1 https://github.com/kubevela/kubevela.git
cp kubevela/docs/examples/spokecluster-connect/01-spokecluster-kubeconfig-minimal.yaml partner-apac.yaml
# edit partner-apac.yaml: the name and the Secret it refers to
kubectl apply -f partner-apac.yaml
```

To see what admission refuses without writing anything, apply a file as a server-side dry run. Every object in `08` is refused:

```shell
kubectl apply --dry-run=server -f kubevela/docs/examples/spokecluster-connect/08-invalid-examples.yaml
```

Not every file goes to the hub. `09`, `13` and `15` go to the spoke, `04` is a values file for `helm install`, and the policies in `12` go to AWS IAM.

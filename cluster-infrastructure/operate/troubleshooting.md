---
title: Troubleshoot Cluster Infrastructure
sidebar_label: Troubleshooting
description: What to check first, and the symptom, cause and fix for the failures a SpokeCluster reports and the problems seen in practice with kubeconfig and provider spokes.
---

import {StatusBadge} from '@site/src/components/ClusterInfra';

<StatusBadge status="available" />

When a cluster does not connect, the hub usually knows why. This page goes from what you see to the fix: first three checks that locate most problems, then symptom tables for install, admission, kubeconfig spokes, provider spokes and the inventory.

```mermaid
flowchart TD
    a["Read the conditions"] --> b{"First condition<br>that is not True?"}
    b -- CredentialValid --> c["Credential, config or provider:<br>see the kubeconfig or provider tables"]
    b -- "Registered (RegisterFailed)" --> r["Gateway Secret write or name conflict:<br>the message names the owner"]
    b -- Connected --> d["Send the probe yourself<br>through the gateway"]
    b -- InfoSynced --> e["Spoke RBAC or metrics-server:<br>see Inventory"]
    d --> f["Read the vela-cluster-core leader log,<br>and the provider leader log"]
```

Start with the conditions. The first one that is not `True` names the failing step, and its message has the detail. The hub checks them in the order `CredentialValid`, `Registered`, `Connected`, `InfoSynced`. `Registered=False` with `RegisterFailed` means the gateway Secret could not be written, most often because a Secret with that name belongs to something else, such as a cluster joined with `vela cluster join`. Its other reasons repeat a `CredentialValid` failure.

```shell
kubectl get spokecluster prod-us-east-1 -n vela-system \
  -o jsonpath='{range .status.conditions[*]}{.type}={.status} {.reason}: {.message}{"\n"}{end}'
```

Then send the controller's probe request yourself, through the gateway:

```shell
kubectl get --raw /apis/cluster.core.oam.dev/v1alpha1/clustergateways/prod-us-east-1/proxy/apis
```

If that works but the `SpokeCluster` still fails, read vela-cluster-core's log. Only the leader of its two pods reconciles, so the useful lines come from that pod:

```shell
kubectl logs -n vela-system -l controller.oam.dev/name=vela-cluster-core --prefix --tail=100
```

For a provider spoke, the provider leader's log has one line per call, with the result code:

```shell
LEADER=$(kubectl -n vela-system get lease credential-provider-aws -o jsonpath='{.spec.holderIdentity}')
kubectl -n vela-system logs "$LEADER" | grep 'credential provider call' | tail -20
```

[Monitoring and status](./monitoring-and-status.md#conditions-and-reasons) lists every reason. The tables below start from what you see and lead to the fix.

## Install and start-up

| Symptom | Cause | Fix |
| --- | --- | --- |
| `helm install` fails with `featureGates.enableClusterInfrastructure is true but multicluster.enabled is false` | vela-cluster-core reaches every spoke through Cluster Gateway. | Keep `multicluster.enabled=true`. |
| One vela-cluster-core pod stays `Pending` | Two replicas with required anti-affinity need two nodes. | On a single-node hub, set `clusterCore.replicaCount=1`. |
| The cluster-gateway pod exits with an unknown flag or an unknown feature gate | `multicluster.clusterGateway.credentialProviders.enabled` or `multicluster.clusterGateway.manageServingCert` is on, and the gateway image is the default tag or another build without the `ClusterCredentialProviders` gate or the serving-certificate flags. The default install and kubeconfig spokes work with the default tag. | Set `multicluster.clusterGateway.image.tag` to a build that has them, or turn those values off. See [Chart Values](../reference/chart-values.md#cluster-gateway). |
| `kubectl get spokeclusters` works but nothing ever gets a status | The feature gate is off, so nothing reconciles the CRD. | Set `featureGates.enableClusterInfrastructure=true`. |
| `kubectl apply` of a `SpokeCluster` fails with `failed calling webhook` | The webhook's failure policy is `Fail` and no vela-cluster-core pod serves. | Check the vela-cluster-core pods and their log. |

## Admission refusals

| Error | Cause | Fix |
| --- | --- | --- |
| `mode must be 'connect' ...` | The cluster accepts only connect mode. | Remove `mode`, or set `connect`. |
| `SpokeCluster name "prod-us-east-1" is already used by team-payments/prod-us-east-1; names must be unique cluster-wide ...` | The gateway Secret is keyed by name alone. | Pick another name. |
| `name must not be the reserved local cluster name`, or `... must not start with cluster-credential-provider-` | Reserved names. | Pick another name. |
| `cross-namespace secretRef is not permitted ...` | A kubeconfig Secret must be in the `SpokeCluster`'s namespace. | Move the Secret, or drop `secretRef.namespace`. |
| `... uses the exec credential helper "aws"; exec credentials are not supported for connect ...` | The kubeconfig runs a command to get a token. | For EKS, use the [AWS provider](../connect/aws-eks.md). Otherwise embed a ServiceAccount token, see [Connect with a kubeconfig](../connect/kubeconfig.md). |
| `... carries an EKS token (prefix "k8s-aws-v1.") ...` | A token from `aws eks get-token`, which expires in 15 minutes. | Use the AWS provider. |
| `... does not match the schema of provider "aws": config.region: Required value` | The config misses a required field. A misspelled field shows as `forbidden property`. | Fix the config. |
| `annotation cluster.core.oam.dev/describe-interval must be at least 1m0s` | Setting annotations must be durations of at least one minute (the CA retention may be 0). | Use a larger value. |
| A warning, not an error: `provider "aws" is not registered ...` or `kubeconfig Secret ... does not exist yet` | The object it needs is not there yet. The `SpokeCluster` is admitted. | Create the provider or the Secret; the controller then connects. |

## Kubeconfig spokes

| Symptom | Cause | Fix |
| --- | --- | --- |
| `CredentialValid=False MaterializeFailed`, message `spoke endpoint "https://127.0.0.1:6443" is not permitted: host "127.0.0.1" is in blocked range 127.0.0.0/8`, or `... is hub in-cluster DNS ...` | The kubeconfig's server is an address only your machine can reach, or the hub itself. | Use an address the hub's pods can reach. |
| `MaterializeFailed`, `... is in private range ... (spoke-endpoint-deny-private is enabled)` | The hub is configured to refuse private addresses, for the server and the `proxy-url`. | Use a public endpoint and, if there is one, a public proxy. To reach a private address, turn off `clusterCore.spokeEndpoint.denyPrivate`. |
| A proxied request fails with `403` and `DialDenied: cluster ...: the gateway refuses the address of this cluster under --spoke-dial-policy=...` | The spoke's endpoint, or the proxy in front of it, resolved into a range that Cluster Gateway's dial policy refuses, at the moment the gateway connected. | Find the `Refused a spoke dial` line in the cluster-gateway log: it names the host, the address and the range. Check what the host name resolves to now. Use a public endpoint or proxy, or lower `multicluster.clusterGateway.spokeDialPolicy`. See [Endpoint checks](./security.md#endpoint-checks). |
| `MaterializeFailed`, `has no certificate-authority-data` or `uses a file-path certificate-authority` | The CA is not inline. | Rebuild the kubeconfig with `--embed-certs=true`. |
| `Connected=False ProbeFailed`, `the spoke rejected the credential (401)` | The token expired, or was deleted or revoked on the spoke. | Write a new kubeconfig into the Secret. The controller reads it on the next pass. |
| `ProbeFailed`, `TLS verification failed; the endpoint host must match the spoke certificate SAN` | The server's host is not in the spoke's serving certificate, for example a load balancer address the certificate does not list. | Use a host the certificate lists. |
| `RegisterFailed`, `... already exists and is not managed by a SpokeCluster (likely a manually joined cluster)` | `vela cluster join` already registered a cluster with this name. | Run `vela cluster detach <name>` first, or use another name. |
| A rotated Secret is not picked up at once | Only Secrets in the gateway namespace are watched. Others are read on each probe. | Wait one probe interval. |

## Provider spokes

| Symptom | Cause | Fix |
| --- | --- | --- |
| `CredentialValid=False FeatureDisabled` | The gateway runs without `ClusterCredentialProviders`. | Set `multicluster.clusterGateway.credentialProviders.enabled=true`. |
| `ProviderNotRegistered`, `no registration Secret` | The provider is not installed, is in another namespace, or its leader has not started. The gateway checks this on every call, so it shows at once after an uninstall. | Install the provider in the gateway's namespace and check `cluster-credential-provider-<name>`. |
| `ProviderUnavailable` | The gateway cannot reach the provider's leader, or the provider hit a temporary failure, for example its own hub identity. | Check the provider pods, the Lease holder, and the registration's `endpoint`. With `networkPolicy.gatewayPodLabels`, check that the labels match the gateway pods. |
| Provider pods restart and log that no identity was found | The Pod Identity association or the IRSA role was bound after the pods started. | `kubectl -n vela-system rollout restart deployment/credential-provider-aws`. |
| IRSA spokes fail with `ConfigInvalid`, and the registration's `identities` is only `podIdentity` | The pod has no IRSA identity: EKS does not inject IRSA next to a Pod Identity association. | Set `irsa.roleArn` in the provider values, so the chart wires IRSA itself. |
| `AccessDenied`, `... is not allowed for cluster prod-us-east-1` | The `roleArn` is not on the provider's `allowedRoles`. | Add it and `helm upgrade` the provider. |
| `AccessDenied`, `... is not authorized to perform: sts:TagSession on resource: ...role/acme-vela-spoke-prod-us-east-1` | The session tag was refused. Either the spoke role's trust policy refused it, because the `SpokeCluster` name is not the `vela-cluster` value there, or the hub role's own policy does not allow `sts:TagSession` on the spoke role. A hub identity that the role does not trust fails the same way. | Make the trust policy's tag match the `SpokeCluster` name, allow `sts:AssumeRole` and `sts:TagSession` on the spoke role in the hub role's policy (see [step 1](../connect/aws-eks.md#1-create-the-iam-roles)), and check `identity`. |
| `AccessDenied`, `... is not authorized to perform: sts:AssumeRole on resource: ...` | The tag matched, but the external ID is wrong, or the hub role's own policy does not allow the assume. | Use the [external ID convention](../connect/aws-eks.md#the-external-id) in both places. |
| `Connected=False ProbeFailed` with `403`, and `CredentialValid` is not `False` | The spoke maps the role, but its RBAC refuses the probe. | Bind the [least-privilege role](./security.md#least-privilege-on-the-spoke) to the mapped group. |
| `Connected=False ProbeFailed` with `401` | The spoke does not map the role at all. | Add the `aws-auth` entry or the access entry. |
| `Connected=False CAMismatch` | The spoke's certificate does not verify against the CA from `DescribeCluster`. | Check that `clusterName` and `region` name the cluster the endpoint belongs to. |
| `ConfigRefNotFound` | A `configFrom` object or key does not exist. | Create it in the `SpokeCluster`'s namespace. |

## Inventory

| Symptom | Cause | Fix |
| --- | --- | --- |
| `InfoSynced=False MetricsUnavailable`, `CPU%` and `MEM%` empty | No metrics-server on the spoke, or no `list` on `nodes.metrics.k8s.io`. | Install metrics-server, grant the rule. The spoke stays `Connected`. |
| `InfoSynced=False InventoryForbidden` | The hub's identity may not read `/version`, `kube-system`, nodes or pods. | Bind the least-privilege role. |
| `Connected=False ClusterIDChanged` | The endpoint now reaches a different cluster. | If that is intended, change the spec to accept it. |
| `InfoSynced=True` on a disconnected spoke | No inventory read is made while the spoke is unreachable, so the condition keeps its last value. | Read `status.clusterInfo.lastSyncedTime`. |

## Expected behaviour

| What you see | Why |
| --- | --- |
| The second provider pod is Ready but receives no calls | It is the standby. Only the leader is in the registration Secret. |
| A token refresh interval longer than about 11 minutes has no effect on EKS | The gateway renews at 80% of the token's life at the latest. |

## Current limits

* `vela cluster list` shows `Const` in the `ENDPOINT` column of a provider spoke, because the gateway Secret of a provider spoke has no endpoint and the listing shows the endpoint-type label instead. Use `vela cluster spokes list -o wide`, or `status.clusterInfo.apiServerEndpoint`.
* `kubectl get clustergateways` shows the healthy status `false` for provider spokes. That status belongs to a separate Cluster Gateway health check feature. Use the `SpokeCluster` conditions.
* `status.cloud.phase` does not show `Updating` for a short EKS update that finishes between two describe calls, which are at least a minute apart for a `SpokeCluster` setting.

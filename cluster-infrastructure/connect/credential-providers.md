---
title: Connect with a Credential Provider
sidebar_label: Credential Providers
description: Connect clusters with no credential stored on the hub. Turning provider support on, installing a provider, how the config is checked and merged from configFrom, per-spoke settings, the cloud status, and what each failure means.
---

import {StatusBadge, TokenRenewal} from '@site/src/components/ClusterInfra';

<StatusBadge status="available" />

With a credential provider, the hub stores no credential for a spoke, so there is no token in a Secret to leak, rotate or forget. The `SpokeCluster` names a provider and gives it a config. When Cluster Gateway proxies a request to the spoke, it asks the provider for the endpoint, the CA and a short-lived credential, keeps the answer in memory, and renews it well before it expires.

<TokenRenewal />

Acme Retail connects its EKS fleet this way. This is the `SpokeCluster` for `prod-us-east-1`:

```yaml
apiVersion: core.oam.dev/v1beta1
kind: SpokeCluster
metadata:
  name: prod-us-east-1
  namespace: vela-system
spec:
  credential:
    type: credentialProvider
    credentialProvider:
      name: aws
      config:
        clusterName: prod-us-east-1
        region: us-east-1
        roleArn: arn:aws:iam::444455556666:role/acme-vela-spoke-prod-us-east-1
        externalId: us-east-1/111122223333/acme-hub/vela-system/credential-provider-aws
```

Today there is one provider, the AWS provider for Amazon EKS, [kubevela/aws-auth-provider](https://github.com/kubevela/aws-auth-provider), and [Amazon EKS](./aws-eks.md) walks through it end to end. This page describes the model, which is the same for any provider.

## How it works

* A provider is a small gRPC service that runs as a pod on the hub, in the namespace where Cluster Gateway reads its cluster Secrets. The provider holds the cloud identity; vela-cluster-core and Cluster Gateway hold none.
* The provider's leader writes a registration Secret, `cluster-credential-provider-<name>`, which tells the gateway where to dial it, which CA to trust, and which config schema it accepts. See [Finding the provider](./architecture.md#finding-the-provider).
* vela-cluster-core writes a gateway Secret for each provider spoke with two keys: `provider` (the name) and `provider-config` (the merged config as JSON).
* Cluster Gateway calls the provider with a token of its own ServiceAccount, `kubevela-cluster-gateway`. The provider accepts calls from that ServiceAccount only.

## 1. Turn provider support on in the gateway

Cluster Gateway serves provider spokes only when its `ClusterCredentialProviders` feature gate is on. Turn it on through the vela-core chart, together with the Cluster Infrastructure gate:

```shell
GATEWAY_TAG="<cluster-gateway tag>" # replace with a Cluster Gateway build that has the Provider credential type
helm upgrade kubevela kubevela/vela-core -n vela-system --reuse-values \
  --set multicluster.enabled=true \
  --set featureGates.enableClusterInfrastructure=true \
  --set multicluster.clusterGateway.credentialProviders.enabled=true \
  --set multicluster.clusterGateway.image.tag="$GATEWAY_TAG" \
  --wait
```

`GATEWAY_TAG` is a Cluster Gateway build with the `Provider` credential type. The chart's default gateway tag is older and exits on the unknown feature gate; kubeconfig spokes do not need it. See [Chart Values](../reference/chart-values.md#cluster-gateway).

With the gate on, the chart also lets the gateway's ServiceAccount request tokens for itself, which the gateway sends to the provider.

## 2. Install a provider

Providers are not part of the vela-core chart. Install one from its own chart into the release namespace of vela-core. For the AWS provider:

```shell
git clone --depth 1 https://github.com/kubevela/aws-auth-provider.git
helm install credential-provider-aws ./aws-auth-provider/charts/credential-provider-aws \
  -n vela-system -f provider-values.yaml
```

[Amazon EKS](./aws-eks.md#5-install-the-aws-provider) shows the values file. Then check that the provider registered:

```shell
kubectl get secret -n vela-system -l cluster.core.oam.dev/cluster-credential-provider
```

```console
NAME                              TYPE     DATA   AGE
cluster-credential-provider-aws   Opaque   6      1m
```

The provider name you use in a `SpokeCluster` (`credentialProvider.name`) is the value of that label. It must be a DNS label, and `kubeconfig` is reserved.

## 3. Write the config

`config` is free-form in the CRD. Each provider defines its own fields in its schema, so a new provider or a new field needs no CRD change. The AWS provider has these fields:

| Field | Required | Meaning |
| --- | --- | --- |
| `clusterName` | yes | The EKS cluster name in AWS. |
| `region` | yes | The AWS region of the cluster. |
| `roleArn` | yes | The spoke role to assume. It must be on the provider's `allowedRoles` list. |
| `externalId` | yes | Sent as the external ID on every `sts:AssumeRole`. The spoke role's trust policy requires it. |
| `accountRoleArn` | no | A role to assume first, before `roleArn`. |
| `identity` | no | `podIdentity` or `irsa`: which hub identity starts the role chain. Defaults to the provider's `defaultIdentity`. |

It allows no other fields.

### Shared settings with configFrom

Settings that many spokes share can live in a ConfigMap or a Secret in the `SpokeCluster`'s namespace. Each spoke then gives only what differs. Acme keeps the external ID, which is the same for every spoke of `acme-hub`, in one ConfigMap, and each EKS spoke names its own cluster, region and role:

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: aws-account-444455556666
  namespace: vela-system
data:
  config: |
    externalId: us-east-1/111122223333/acme-hub/vela-system/credential-provider-aws
---
apiVersion: core.oam.dev/v1beta1
kind: SpokeCluster
metadata:
  name: prod-eu-west-1
  namespace: vela-system
spec:
  credential:
    type: credentialProvider
    credentialProvider:
      name: aws
      configFrom:
        - configMapRef:
            name: aws-account-444455556666
      config:
        clusterName: prod-eu-west-1
        region: eu-west-1
        roleArn: arn:aws:iam::444455556666:role/acme-vela-spoke-prod-eu-west-1
        identity: irsa
```

The sources merge in a fixed order, and the last one wins:

```mermaid
flowchart LR
    c1["configFrom[0]<br>ConfigMap or Secret"] --> c2["configFrom[1]"]
    c2 --> cn["... up to 16 items"]
    cn --> inline["inline config<br>(wins on every key)"]
    inline --> merged["merged config"]
    merged --> pc["provider-config<br>in the gateway Secret"]
```

* The `configFrom` items are merged in list order, then the inline `config` on top, so an inline key wins.
* Objects merge key by key. Lists and plain values are replaced.
* Each item has exactly one of `configMapRef` and `secretRef`. `key` defaults to `config`, and its value is a JSON or YAML object. At most 16 items.
* References stay in the `SpokeCluster`'s namespace.
* The gateway Secret holds the merged result. The gateway never follows a reference.
* A ConfigMap change reaches every `SpokeCluster` that uses it at once, because ConfigMaps are watched. A Secret change is picked up at once in the gateway namespace (`vela-system`), where Secrets are watched, and at the next probe in any other namespace.
* A value from a `secretRef` still ends up in `provider-config` in the gateway Secret. Do not put a credential in it.

If a reference cannot be resolved, the controller writes no gateway Secret for a new spoke and keeps the last good config for an existing one. In both cases `CredentialValid` is `False` with the reason `ConfigRefNotFound`.

### Where the config is checked

The config is checked in three places:

1. **At admission**, by the vela-cluster-core webhook, against `schema.json` from the registration. A config that does not match is refused:

   ```console
   admission webhook "validating.core.oam.dev.v1beta1.spokeclusters" denied the request: spec.credential.credentialProvider.config: does not match the schema of provider "aws": config.region: Required value
   ```

   A misspelled field shows up as `config.<field>: forbidden property`, and an unknown identity as `config.identity: Unsupported value`. If the provider is not registered yet, or its schema cannot be used, the `SpokeCluster` is admitted with a warning instead. The webhook also warns when `identity` names an identity that the registration does not list.
2. **By Cluster Gateway**, before every call to the provider, so a gateway Secret written by hand is checked too.
3. **By the provider**, on every call.

## Per-spoke settings

Three annotations on a provider `SpokeCluster` tune how Cluster Gateway caches its credential. Each takes a Go duration and overrides the gateway's default for that one spoke:

| Annotation | What it sets | Default |
| --- | --- | --- |
| `cluster.core.oam.dev/token-refresh-interval` | How often the gateway renews the credential | 80% of the credential's life |
| `cluster.core.oam.dev/describe-interval` | How often it asks the provider to describe the cluster (endpoint, CA, cloud status) | `5m` |
| `cluster.core.oam.dev/ca-retention` | How long a CA that the provider stopped returning is still trusted. `0` drops it at once. | `168h` |

```shell
kubectl annotate spokecluster prod-us-east-1 -n vela-system \
  cluster.core.oam.dev/token-refresh-interval=5m cluster.core.oam.dev/describe-interval=10m
```

* The webhook refuses a value that is not a duration, a token refresh interval or describe interval under `1m`, and a negative CA retention.
* They are annotations, not spec fields, so a change makes no new generation. The controller copies them to the same annotations on the gateway Secret within a few seconds, and removes them there when you remove them from the `SpokeCluster`.
* A token refresh interval longer than 80% of the credential's life has no effect: the gateway renews at 80% and logs `Using 80% of the credential's life instead of a longer token refresh interval`.
* A kubeconfig spoke ignores them.

The hub-wide defaults are the Cluster Gateway flags `--token-refresh-interval`, `--describe-interval` and `--ca-retention`. The vela-core chart sets them from `multicluster.clusterGateway.credentialProviders.tokenRefreshInterval`, `.describeInterval` and `.caRetention` when `credentialProviders.enabled` is true. An empty value leaves the flag out, so the built-in default in the table applies. See [Chart Values](../reference/chart-values.md#cluster-gateway).

## The cloud status

The gateway shows the provider's last description of each cluster on its `ClusterGateway` object, and vela-cluster-core copies it into `status.cloud` at each inventory pass. vela-cluster-core never calls the cloud itself.

```yaml
status:
  cloud:
    phase: Ready          # Ready, Updating, Degraded, Unavailable or Unknown
    version: "1.33"
    observedAt: "2026-06-01T09:00:00Z"
```

`status.cloud` is the control plane as the cloud sees it; `status.clusterInfo` is what the spoke itself reports. A kubeconfig spoke has no `status.cloud`.

## When something fails

When the gateway cannot get a credential, it does not dial the spoke. Instead it answers the proxied request with `503 Service Unavailable` (or `403 Forbidden` for `AccessDenied`) and names the cause, which the controller copies into `CredentialValid`:

| Reason | Meaning |
| --- | --- |
| `ProviderPending` | No probe has an answer yet (status `Unknown`). |
| `ProviderResolved` | The provider gave a credential that the spoke accepted. |
| `FeatureDisabled` | The gateway's `ClusterCredentialProviders` feature gate is off. |
| `ProviderNotRegistered` | No registration Secret for the name, more than one, or one with a missing or unusable key. |
| `ProviderIncompatible` | The provider speaks no protocol version the gateway knows, or returned a malformed credential. |
| `ProviderUnavailable` | The gateway could not reach the provider's leader, or the provider had a temporary failure. |
| `AccessDenied` | The provider or the cloud refused, for example a role that is not on the allowlist, a wrong external ID, or a session tag the trust policy does not allow. |
| `ConfigInvalid` | The config does not match the provider's schema, or asks for an identity that the provider does not have. |
| `ConfigRefNotFound` | A `configFrom` object or key does not exist. |

`Connected` is then `False` with `ProbeFailed`, and its message says that the spoke was not probed because no credential could be had. When the spoke's serving certificate does not verify against the CA that the provider returned, `Connected` is `False` with the reason `CAMismatch` instead.

If the provider is briefly away, for example during a leader change or a provider upgrade, the gateway keeps serving a cached credential until 30 seconds before it expires. A spoke with nothing cached fails until the provider is back. [Troubleshooting](../operate/troubleshooting.md) has the fix for each reason.

## Current limits

* The AWS provider for Amazon EKS is the only provider so far. The model is generic; clusters on other clouds connect with a [kubeconfig](./kubeconfig.md).
* A token refresh interval longer than 80% of the credential's life has no effect, so on EKS anything over about 11 minutes behaves like 11 minutes.
* One minute is the shortest token refresh and describe interval. The `SpokeCluster` webhook refuses shorter annotations, the gateway flags refuse shorter values, and the gateway raises a shorter value in a gateway Secret edited by hand to one minute.
* A spoke with nothing cached waits for the provider during a leader change or a provider upgrade.

---
title: How Connect Works
description: The components of Connect on the hub, the identity each one runs as, what each one stores, the path of a proxied request, and how credentials are cached and renewed.
---

import {StatusBadge, RequestPath} from '@site/src/components/ClusterInfra';

<StatusBadge status="available" />

This page explains what happens on the hub when you connect a cluster: which components take part, what each one stores, how a request reaches the spoke, and how credentials are renewed without anyone touching them.

Connect is the first layer of the [Cluster Infrastructure model](../overview/how-it-works.md). A `SpokeCluster` is the hub's handle for one cluster, and Connect mode gives that handle to a cluster that already exists: Acme's partner-run `partner-apac`, or its EKS clusters `prod-us-east-1` and `prod-eu-west-1`. Everything the model adds later (planes, blueprints, rollouts) reaches a cluster through this same handle, so the way Connect reaches a spoke is the way the whole feature reaches it.

Connect adds one controller to the hub and, for provider spokes, one provider deployment (two replicas by default, one of them the leader). Requests to a spoke still go through Cluster Gateway, as they do for any KubeVela cluster.

## Components

| Component | What it does | Runs as | What it holds |
| --- | --- | --- | --- |
| **vela-core** | The application controller. It deploys Applications to spokes through Cluster Gateway. It does not reconcile `SpokeCluster` objects. | The vela-core ServiceAccount | Nothing new |
| **vela-cluster-core** | A separate Deployment from the same image, two replicas with leader election. It runs the `SpokeCluster` controller and its admission webhooks. | `<release fullname>-cluster-core` | Writes the gateway Secrets. Holds no cloud identity. |
| **Cluster Gateway** | The aggregated API server for `clustergateways/<name>/proxy`. It reads the gateway Secrets, and for a provider spoke it calls the provider. | `kubevela-cluster-gateway` | In memory only: the endpoint, CA and short-lived credential of each provider spoke |
| **Credential provider** | A pod on the hub, installed from its own chart, that turns a spoke's config into a credential. The AWS provider assumes an IAM role and mints an EKS token. | `credential-provider-aws` for the AWS provider | The cloud identity (EKS Pod Identity or IRSA). Credentials in memory. |

vela-cluster-core only runs when `featureGates.enableClusterInfrastructure` is `true`. Helm always installs the chart's CRDs, so the `SpokeCluster` CRD is there either way; with the gate off, nothing reconciles it.

The provider must run in the namespace where Cluster Gateway reads cluster Secrets, which is `vela-system` with the vela-core chart. For provider spokes, Cluster Gateway also needs its `ClusterCredentialProviders` feature gate, turned on by the chart value `multicluster.clusterGateway.credentialProviders.enabled`, and a gateway build with the `Provider` credential type, set with `multicluster.clusterGateway.image.tag`. Kubeconfig spokes work with the default gateway image.

## Two Secrets for a kubeconfig spoke

A kubeconfig spoke such as `partner-apac` involves two Secrets with opposite owners. You own the input; the controller owns what the gateway reads.

```mermaid
flowchart LR
    you["Platform team<br>or vela cluster spokes create"]
    cred["Credential Secret<br>partner-apac-kubeconfig<br>(SpokeCluster's namespace)"]
    spc["SpokeCluster<br>partner-apac"]
    ctrl["vela-cluster-core"]
    gw["Gateway Secret<br>partner-apac<br>(vela-system)"]
    cg["Cluster Gateway"]
    you -- writes --> cred
    you -- writes --> spc
    spc -- secretRef --> cred
    ctrl -- reads and checks --> cred
    ctrl -- writes and deletes --> gw
    cg -- reads --> gw
```

| | Credential Secret | Gateway Secret |
| --- | --- | --- |
| Who writes it | You, or `vela cluster spokes create --kubeconfig` | vela-cluster-core |
| Namespace | The `SpokeCluster`'s own namespace | The Cluster Gateway Secret namespace, the release namespace (`vela-system`) |
| Name | Your choice | The `SpokeCluster`'s name |
| Contents | A kubeconfig under the key `kubeconfig` | `endpoint`, `ca.crt`, and `token` or `tls.crt` and `tls.key`, plus `proxy-url` if the kubeconfig sets one |

The controller reads and checks your kubeconfig, then writes the gateway Secret for Cluster Gateway to read. A provider spoke has no credential Secret at all.

## What the hub stores

| | kubeconfig spoke | Provider spoke |
| --- | --- | --- |
| Gateway Secret data | `endpoint`, `ca.crt`, `token` (or `tls.crt` and `tls.key`) | `provider` (the provider name) and `provider-config` (its config as JSON) |
| Gateway Secret labels | `cluster.core.oam.dev/cluster-credential-type: ServiceAccountToken` or `X509Certificate` | `cluster.core.oam.dev/cluster-credential-type: Provider`, `cluster.core.oam.dev/cluster-endpoint-type: Const` |
| Credential at rest on the hub | Yes, in both Secrets | None |
| Endpoint and CA | In the gateway Secret | Only in Cluster Gateway's memory, from the provider |

Both kinds of gateway Secret also carry ownership labels and annotations that tie them to their `SpokeCluster`; see [Ownership labels](../operate/monitoring-and-status.md#ownership-labels-on-gateway-secrets). For a provider spoke, Cluster Gateway shows the endpoint and CA on its `ClusterGateway` object, built from memory. They are never written to etcd.

## The path of a proxied request

<RequestPath />

A request for a provider spoke, as vela-core or `kubectl get --raw` sends it:

```mermaid
sequenceDiagram
    participant client as Client on the hub<br>(vela-core, vela-cluster-core, kubectl)
    participant kas as Hub kube-apiserver
    participant cg as Cluster Gateway
    participant p as Credential provider<br>(leader pod)
    participant cloud as Cloud APIs<br>(STS, EKS)
    participant spoke as Spoke kube-apiserver
    client->>kas: GET /apis/cluster.core.oam.dev/v1alpha1/<br>clustergateways/prod-us-east-1/proxy/version
    kas->>kas: authenticate, authorize<br>clustergateways/proxy
    kas->>cg: forward (APIService)
    cg->>cg: read gateway Secret prod-us-east-1:<br>provider aws, provider-config
    alt nothing cached, or due for renewal
        cg->>p: GetCredential and DescribeCluster (gRPC, TLS)<br>with a token of kubevela-cluster-gateway
        p->>cloud: AssumeRole with external ID and<br>session tag vela-cluster=prod-us-east-1
        p->>cloud: DescribeCluster, presign GetCallerIdentity
        p-->>cg: endpoint, CA, token with expiry
    end
    cg->>spoke: GET /version with the token,<br>TLS checked against the CA
    spoke-->>client: response, streamed back
```

A kubeconfig spoke skips the middle part: the gateway reads the endpoint, CA and credential from the gateway Secret and dials the spoke directly.

Each hop checks its caller:

* The hub kube-apiserver authorizes `clustergateways/proxy` for the client, as for any cluster. See [Whose identity the member sees](/cluster-gateway/concepts/proxy-path#whose-identity-the-member-sees).
* The gateway calls the provider with a token of its own ServiceAccount, with the audience `cluster-gateway.cluster.core.oam.dev/credential-provider/<provider name>`. The provider checks it with a TokenReview and accepts only the one ServiceAccount it was installed for.
* The provider and the gateway both check the config against the provider's schema before any cloud call.
* The cloud checks the role chain: the trust policy of the spoke role names the hub role, the external ID and the session tag.
* The spoke maps the role to a Kubernetes user and groups, and its RBAC decides what that user may do.

## Finding the provider

At start-up the provider's leader writes a registration Secret, `cluster-credential-provider-<name>`, labelled `cluster.core.oam.dev/cluster-credential-provider: <name>`, in the gateway's Secret namespace. It holds:

| Key | Contents |
| --- | --- |
| `endpoint` | The `host:port` the gateway dials. The AWS provider writes its own pod IP, so only the leader receives calls. |
| `ca.crt` | The CA of the provider's serving certificate. By default a self-signed certificate for that pod IP. |
| `protocolVersions` | The protocol versions it speaks, `v1alpha1`. |
| `capabilities` | `credential`, and `describe` when it can describe a cluster. |
| `schema.json` | The JSON Schema of the per-spoke config. |
| `identities` | The cloud identities the pod has, for example `podIdentity,irsa` (AWS provider). |

The gateway reads this Secret on every call. When the leader changes, the new leader writes its own IP and CA, and the gateway opens a new connection to it. The provider's Deployment owns the registration Secret, so uninstalling the provider removes it.

## Caching and renewal

A provider credential is cached in two places. Cluster Gateway keeps one entry per spoke and serves every request from it. The provider keeps each credential it minted while at least half of its life is left, so a gateway that restarts with an empty cache gets its first credentials from the provider's cache, without a cloud call.

| Setting | Cluster Gateway | Credential provider |
| --- | --- | --- |
| Renewal | At 80% of the credential's life, or at the spoke's token refresh interval if that is shorter | |
| Shortest time between fetches | 5 seconds | |
| Describe (endpoint, CA, cloud status) | Every 5 minutes by default, at least 30 seconds apart | |
| When a renewal fails | Keeps serving the cached credential until 30 seconds before it expires | |
| Cache life | One entry per spoke | Each credential while at least half of its life is left |
| CA retention | An old CA stays trusted for 168 hours by default after the provider stops returning it | |

For EKS, the provider reports a token life of 14 minutes, so the gateway renews about every 11 minutes and describes each cluster every 5 minutes. Both can be changed per spoke with [provider spoke settings](./credential-providers.md#per-spoke-settings).

When the provider stops returning a CA, for example after a CA rotation, the gateway keeps trusting the old CA for the CA retention period. Connections signed by either CA keep working during the change.

A kubeconfig credential is cached in vela-cluster-core instead:

| Credential | When the controller reads the source Secret again |
| --- | --- |
| A JWT token with `exp`, or a client certificate with `NotAfter` | Two minutes before that time |
| Any credential | At the latest after 15 minutes (`clusterCore.credentialCacheTTLSeconds`), however far off the expiry is |
| An opaque token with no expiry | On each pass |

## What the controller does on each pass

For each `SpokeCluster`, every probe interval (30 seconds by default):

```mermaid
flowchart TD
    a["1. Check the spec<br>(same rules as the webhook)"] --> b["2. Read and check the credential<br>or merge configFrom and config"]
    b --> c["3. Write the gateway Secret<br>if it changed"]
    c --> d["4. GET /apis on the spoke<br>through the gateway"]
    d --> e{"Inventory due?<br>(every 5 minutes)"}
    e -- yes --> f["5. Read /version, kube-system,<br>nodes, pods, node metrics,<br>cloud status"]
    e -- no --> g
    f --> g["6. Write status if an<br>operator-visible field changed"]
    a -. failure .-> g
    b -. failure .-> g
    d -. failure .-> g
```

1. Check the spec with the same rules as the admission webhook, in case the webhook was off when the object was written.
2. For a kubeconfig spoke, read and check the credential. For a provider spoke, merge `configFrom` and `config`.
3. Write the gateway Secret if it changed.
4. Send `GET /apis` to the spoke through the gateway. `/apis` needs authentication on common distributions, so a success proves that the credential works, not only that the API server is up.
5. When the inventory is due (every 5 minutes by default), read `/version`, the `kube-system` namespace, nodes, running pods and node metrics through the gateway. For a provider spoke, copy the cloud status from the `ClusterGateway` object.
6. Write status, only when something an operator reads has changed.

The pass stops at the first failure, so the conditions read in order: if the credential fails, that pass registers nothing and sends no probe. [Monitoring and status](../operate/monitoring-and-status.md#conditions-and-reasons) lists the conditions.

## Current limits

* The cloud status in `status.cloud` is only as fresh as the describe interval: it is copied at each inventory pass from what the gateway last heard.
* The provider has no stable Service name by default. The leader advertises its own pod IP in the registration Secret, and the gateway dials that. To dial a Service name instead, give the provider a certificate for that name (`tls.secretName` in its chart); a standby is then not Ready, which tools that wait for all replicas report as degraded.

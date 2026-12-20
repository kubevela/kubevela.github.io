---
title: Security
description: The trust boundaries of connect mode, what a credential at rest means for each arm, least-privilege RBAC on the spoke, the AWS provider's allowlist, external ID and session tag, network policies, the policy on Secret writes, and the feature gates.
---

import {StatusBadge} from '@site/src/components/ClusterInfra';

<StatusBadge status="available" />

A hub that connects clusters can reach into all of them, so Connect keeps that reach narrow. Provider spokes keep no credential on the hub, every hop checks its caller, and the spoke's own RBAC has the last word. This page covers where the hub keeps its access to each spoke, who can use it, and how to limit each path.

```mermaid
flowchart LR
    user["Hub user or controller"] -- "hub RBAC on<br>clustergateways/proxy" --> cg["Cluster Gateway"]
    cg -- "ServiceAccount token,<br>TokenReview" --> p["Credential provider"]
    p -- "allowedRoles, then<br>trust policy" --> cloud["Cloud role"]
    cg -- "short-lived token" --> spoke["Spoke API server"]
    spoke -- "spoke RBAC" --> res["What the hub may do"]
```

## Trust boundaries

| Boundary | Who decides | What it checks |
| --- | --- | --- |
| A hub user or controller reaching a spoke | The hub's RBAC on `clustergateways/proxy` | Who may use the proxy for which cluster. Whoever may use it gets what the spoke grants the hub's identity. See [Whose identity the member sees](/cluster-gateway/concepts/proxy-path#whose-identity-the-member-sees). |
| Who may create or change a `SpokeCluster` | The hub's RBAC on `spokeclusters` | A `SpokeCluster` decides which credential and which cloud role the hub uses. Treat this permission like cluster-admin on the spokes it can reach. |
| The gateway calling a provider | The provider's caller check | A token of one ServiceAccount (`kubevela-cluster-gateway`), with the audience of that provider, checked with a TokenReview. Any other caller is refused. |
| The provider assuming a cloud role | The provider's `allowedRoles`, then the role's trust policy | The role must be on the list. The trust policy checks the hub role, the external ID and the session tag. |
| The hub's identity on the spoke | The spoke's authentication and RBAC | What the mapped user and groups may do. |

## Credentials at rest

| Arm | On the hub | Lifetime |
| --- | --- | --- |
| kubeconfig | The credential is in your kubeconfig Secret and in the gateway Secret, in etcd. Anyone who can read either Secret can act on the spoke as the hub. | Whatever you issued. A long-lived ServiceAccount token lives until you delete it. |
| credentialProvider | No credential. The gateway Secret holds the provider name and the config, which names a role but grants nothing. The token, endpoint and CA are in the memory of the gateway and the provider. | The provider's token life, 14 minutes for EKS. |

For a kubeconfig spoke:

* Prefer a short-lived ServiceAccount token or a client certificate with a near expiry. The controller reads `exp` or `NotAfter` and reads the Secret again before that time, so a job of your own can rotate it.
* Limit who can read Secrets in `vela-system` and in the namespaces that hold kubeconfig Secrets.
* Limit where vela-cluster-core may read Secrets with `clusterCore.kubeconfigSecretNamespaces`. By default it may read Secrets in every namespace, so that a `SpokeCluster` in any namespace works.

A provider spoke has no credential on the hub to leak. What you protect instead is the cloud role; see [The AWS provider's controls](#the-aws-providers-controls).

vela-cluster-core holds no cloud identity. Its ServiceAccount has no role annotation and no Pod Identity association; only the provider's ServiceAccount has those.

## Least privilege on the spoke

The hub needs only these permissions to connect and monitor a spoke:

```yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRole
metadata:
  name: kubevela-spoke-connect
rules:
  - nonResourceURLs: ["/apis", "/version"]   # the probe, and the Kubernetes version
    verbs: ["get"]
  - apiGroups: [""]
    resources: ["namespaces"]
    resourceNames: ["kube-system"]            # its UID is the cluster ID
    verbs: ["get"]
  - apiGroups: [""]
    resources: ["nodes", "pods"]              # node summary and running pod count
    verbs: ["list"]
  - apiGroups: ["metrics.k8s.io"]
    resources: ["nodes"]                      # CPU and memory usage
    verbs: ["list"]
```

Bind it to the ServiceAccount of a kubeconfig spoke, or to the group that a provider spoke's role is mapped to. Without the pod rule the spoke reports `InventoryForbidden`, and without the metrics rule it reports `MetricsUnavailable`. Kubernetes' default `system:discovery` role usually allows `/apis` and `/version` to every authenticated user already, but the explicit rule keeps the role working on clusters where that binding was removed.

Do not bind `cluster-admin`. Every hub user and controller allowed to use that cluster's proxy can do whatever the hub's identity may do on the spoke. To let KubeVela deploy Applications to the spoke, bind only the permissions those Applications need.

## The AWS provider's controls

Four controls apply to every request. They are layers: each one stops a different misuse, and they protect a spoke only together.

* **`allowedRoles`.** The provider refuses a role that is not on its list before any AWS call. An entry with `{cluster}`, such as `arn:aws:iam::444455556666:role/acme-vela-spoke-{cluster}`, ties each role to the `SpokeCluster` of that name. Admission does not check which role a config names; the allowlist does.
* **The external ID.** Every spoke role's trust policy requires `sts:ExternalId`, by convention `<region>/<hub account>/<hub cluster>/<namespace>/credential-provider-aws`. It names the one provider ServiceAccount on one hub that may use the role. Every spoke of that hub uses the same value, so the external ID alone does not stop a config copied from one of them to another.
* **The session tag.** The provider tags every session with `vela-cluster=<SpokeCluster name>`, and the trust policy requires that value, with `sts:TagSession` allowed for it. A config copied to a `SpokeCluster` with another name is refused by AWS, even with the right role and external ID.
* **The hub role's policy.** Each hub role may assume only the spoke roles named in its permission policy.

A spoke role shared by several spokes lists several tag values, which weakens the isolation between those spokes and leaves the allowlist as the main control. Prefer one role per spoke, and have platform administrators, not tenants, create provider `SpokeCluster` objects.

## Endpoint checks

A `SpokeCluster` must not turn the gateway into a way into the hub's own network. For a kubeconfig spoke, the controller refuses endpoints on loopback, link-local and cloud metadata addresses, unspecified addresses, and hub cluster DNS names, and it requires `https` with an inline CA. On every pass it resolves host names and checks every address, and it revokes the gateway Secret when a name starts to resolve into a refused range.

`clusterCore.spokeEndpoint.denyPrivate=true` also refuses private ranges (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `100.64.0.0/10`), for the server and for a kubeconfig `proxy-url`. Turn it on when every spoke, and every proxy in front of one, has a public address.

These checks run when the controller registers the spoke and on every pass, not when the gateway connects. A name can resolve to an allowed address at the check and to a refused one a moment later (DNS rebinding). Cluster Gateway closes that window with `--spoke-dial-policy`: it checks the IP address it is about to connect to, each time it opens a connection, and refuses the request with `403 Forbidden` and the cause `DialDenied`.

| Policy | Refuses |
| --- | --- |
| `none` (gateway default) | Nothing for kubeconfig spokes. Provider spokes always refuse what `metadata` refuses. |
| `metadata` | Loopback, link-local (including `169.254.169.254`), unspecified and multicast addresses, `0.0.0.0/8`, and the cloud metadata addresses `fd00:ec2::/32` and `100.100.100.200`. |
| `private` | Everything `metadata` refuses, plus `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `100.64.0.0/10` and `fc00::/7`. |

Set it with `multicluster.clusterGateway.spokeDialPolicy`. The flag needs a gateway build that has it, so the chart renders nothing by default. With `clusterCore.spokeEndpoint.denyPrivate=true`, the chart passes `private` by itself once `credentialProviders.enabled` or `manageServingCert` is on, because those already need such a build. With a `proxy-url`, the gateway checks the proxy's address; the proxy resolves the spoke's name itself. See [Chart Values](../reference/chart-values.md#cluster-gateway).

## Network policy

* **vela-cluster-core.** `clusterCore.networkPolicy.enabled=true` renders a NetworkPolicy that allows ingress to the health, webhook and metrics ports, and egress only to DNS, the API server and the gateway. It is off by default: an egress allowlist has to name everything the controller talks to, an outbound proxy for example, and a wrong one fails closed. `10-networkpolicy.yaml` in the [example files](../reference/examples.md) is a starting point.
* **The AWS provider.** Its chart renders a NetworkPolicy by default. The gRPC port accepts traffic only from the gateway's namespace, or only from the gateway pods with `networkPolicy.gatewayPodLabels`. The health port is plaintext, open for the kubelet, and serves only health. Pods on the host network usually bypass a NetworkPolicy, so the caller check stays the main control.

A NetworkPolicy has effect only when the cluster's network plugin enforces it.

## The policy on Secret writes

vela-cluster-core may create, update and delete Secrets in the release namespace, because it writes the gateway Secrets. The chart limits that with a ValidatingAdmissionPolicy, `<fullname>-cluster-core-secret-write`, on the release namespace:

* the controller's ServiceAccount may write only Secrets labelled `cluster.core.oam.dev/cluster-credential-type`, and its own webhook serving certificate,
* it may never touch the vela-core webhook certificate or the cluster-gateway serving certificate.

Independently of that policy, the controller refuses to write or delete a Secret that it did not write, or one that carries a provider registration label.

## Feature gates

| Gate | Where | Default | Effect |
| --- | --- | --- | --- |
| `EnableClusterInfrastructure` | vela-cluster-core, chart value `featureGates.enableClusterInfrastructure` | off (alpha) | Deploys vela-cluster-core, its RBAC and webhooks. With it off, the `SpokeCluster` CRD is installed and inert. |
| `ClusterCredentialProviders` | Cluster Gateway, chart value `multicluster.clusterGateway.credentialProviders.enabled` | off (alpha) | Lets the gateway serve gateway Secrets of type `Provider`. With it off, provider spokes report `FeatureDisabled`. |

The admission webhook is on with the first gate (`clusterCore.webhook.enabled`, default `true`). With it off, the CRD's validation rules and the controller's own check of every spec still refuse the main mistakes.

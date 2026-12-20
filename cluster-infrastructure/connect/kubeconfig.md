---
title: Connect with a Kubeconfig
description: Connect a cluster with a kubeconfig held in a Secret, end to end, with a ServiceAccount token. What the controller refuses and why, tenant namespaces, and how to rotate the credential.
---

import {StatusBadge} from '@site/src/components/ClusterInfra';

<StatusBadge status="available" />

A kubeconfig connects any Kubernetes cluster the hub can reach: on-premises clusters, clusters on a cloud that has no credential provider yet, or a cluster someone else runs. You put a kubeconfig in a Secret, point a `SpokeCluster` at it, and the controller copies the endpoint, CA and credential into the gateway Secret that Cluster Gateway reads.

Acme Retail connects `partner-apac` this way. A partner runs that cluster, so Acme gets a ServiceAccount token from the partner instead of a cloud role.

The cost is a credential for the spoke at rest on the hub, in both Secrets. If a provider covers your cloud, prefer [a credential provider](./credential-providers.md), which stores no credential on the hub.

```mermaid
flowchart LR
    sa["ServiceAccount token<br>on partner-apac"] --> kc["kubeconfig<br>(CA inline, token embedded)"]
    kc --> sec["Secret<br>partner-apac-kubeconfig"]
    sec --> spc["SpokeCluster<br>partner-apac"]
    spc --> gw["Gateway Secret<br>written by vela-cluster-core"]
    gw --> cg["Cluster Gateway<br>dials partner-apac"]
```

## The kubeconfig the controller accepts

The controller is stricter than kubectl. It uses the kubeconfig's `current-context`, and that context's cluster and user must:

* have the CA inline, as `certificate-authority-data`,
* point at an `https` server that the hub's pods can reach,
* carry an embedded credential: a `token`, or `client-certificate-data` with `client-key-data`.

A ServiceAccount token on the spoke meets these requirements and is the usual choice.

## 1. Make a ServiceAccount on the spoke

```shell
HUB_CONTEXT=acme-hub
SPOKE_CONTEXT=partner-apac
SPOKE_NAME=partner-apac
SPOKE_NAMESPACE=vela-system
SPOKE_SERVER=https://api.partner-apac.example.com:6443
```

`HUB_CONTEXT` is the hub in your kubeconfig, and `SPOKE_NAMESPACE` is the hub namespace for the `SpokeCluster` and its kubeconfig Secret.

Apply the ServiceAccount and its permissions, the same as in the [Quick Start](./quick-start.md#2-make-a-credential-on-the-spoke). [Least privilege on the spoke](../operate/security.md#least-privilege-on-the-spoke) explains each rule, and `09-spoke-least-privilege-rbac.yaml` in the [example files](../reference/examples.md) has the same manifest. Bind more roles to the same ServiceAccount for what your Applications deploy.

Then decide how long the token should live.

**A long-lived token**, valid until you delete its Secret:

```shell
kubectl --context "$SPOKE_CONTEXT" apply -f - <<'YAML'
apiVersion: v1
kind: Secret
metadata:
  name: kubevela-spoke-connect-token
  namespace: kube-system
  annotations:
    kubernetes.io/service-account.name: kubevela-spoke-connect
type: kubernetes.io/service-account-token
YAML
TOKEN=$(kubectl --context "$SPOKE_CONTEXT" -n kube-system get secret kubevela-spoke-connect-token \
  -o jsonpath='{.data.token}' | base64 -d)
kubectl --context "$SPOKE_CONTEXT" -n kube-system get secret kubevela-spoke-connect-token \
  -o jsonpath='{.data.ca\.crt}' | base64 -d > "$SPOKE_NAME-ca.crt"
```

**A short-lived token**, which expires on its own:

```shell
TOKEN=$(kubectl --context "$SPOKE_CONTEXT" -n kube-system create token kubevela-spoke-connect --duration=24h)
kubectl --context "$SPOKE_CONTEXT" config view --raw --minify --flatten \
  -o jsonpath='{.clusters[0].cluster.certificate-authority-data}' | base64 -d > "$SPOKE_NAME-ca.crt"
```

A short-lived token limits the damage if the hub's copy leaks, but nothing on the hub renews it. You have to write a new one into the Secret before it expires; see [Rotate the credential](#rotate-the-credential). The API server may also cap `--duration` at its own maximum.

## 2. Write the kubeconfig

```shell
kubectl config --kubeconfig="$SPOKE_NAME.kubeconfig" set-cluster "$SPOKE_NAME" \
  --server="$SPOKE_SERVER" --certificate-authority="$SPOKE_NAME-ca.crt" --embed-certs=true
kubectl config --kubeconfig="$SPOKE_NAME.kubeconfig" set-credentials vela-hub --token="$TOKEN"
kubectl config --kubeconfig="$SPOKE_NAME.kubeconfig" set-context "$SPOKE_NAME" --cluster="$SPOKE_NAME" --user=vela-hub
kubectl config --kubeconfig="$SPOKE_NAME.kubeconfig" use-context "$SPOKE_NAME"
unset TOKEN
```

## 3. Create the Secret and the SpokeCluster

The rest of this page runs against the hub, so switch to it first:

```shell
kubectl config use-context "$HUB_CONTEXT"
```

With the CLI, in one step:

```shell
vela cluster spokes create "$SPOKE_NAME" -n "$SPOKE_NAMESPACE" --kubeconfig "./$SPOKE_NAME.kubeconfig"
```

Or with kubectl, which suits [GitOps](./gitops.md):

```shell
kubectl create secret generic "$SPOKE_NAME-kubeconfig" -n "$SPOKE_NAMESPACE" \
  --from-file=kubeconfig="./$SPOKE_NAME.kubeconfig"
kubectl apply -f - <<YAML
apiVersion: core.oam.dev/v1beta1
kind: SpokeCluster
metadata:
  name: $SPOKE_NAME
  namespace: $SPOKE_NAMESPACE
spec:
  mode: connect
  credential:
    type: kubeconfig
    kubeconfig:
      secretRef:
        name: $SPOKE_NAME-kubeconfig
        key: kubeconfig
YAML
rm "./$SPOKE_NAME.kubeconfig" "./$SPOKE_NAME-ca.crt"
```

`key` defaults to `kubeconfig`, and `secretRef.namespace` defaults to the `SpokeCluster`'s own namespace. If you apply the `SpokeCluster` before its Secret, the webhook admits it with a warning and the controller connects as soon as the Secret appears:

```console
Warning: kubeconfig Secret vela-system/partner-apac-kubeconfig does not exist yet; its kubeconfig was not checked at admission
```

## 4. Check it

```shell
kubectl get spokecluster "$SPOKE_NAME" -n "$SPOKE_NAMESPACE"
kubectl get secret "$SPOKE_NAME" -n vela-system -o jsonpath='{.metadata.labels}{"\n"}'
```

The gateway Secret has the `SpokeCluster`'s name, the data keys `endpoint`, `ca.crt` and `token`, and the label `cluster.core.oam.dev/cluster-credential-type: ServiceAccountToken` (`X509Certificate` for a client certificate).

## What is refused, and why

If the Secret exists when you apply the `SpokeCluster`, the webhook checks the credential then. The controller repeats every check on each pass and reports a failure as `CredentialValid=False` with the reason `MaterializeFailed`. When a check fails after a spoke was connected, the controller also deletes the gateway Secret, so the gateway stops using a credential that no longer passes.

| Refused | Why |
| --- | --- |
| A user with an `exec` block, even with a token next to it | Nothing on the hub runs exec plugins, and using the embedded token instead would ignore what the kubeconfig asks for. For `aws`, `aws-iam-authenticator`, `gke-gcloud-auth-plugin` and `kubelogin`, the error names the credential provider to use instead. |
| A token that starts with `k8s-aws-v1.` | That is an EKS token from `aws eks get-token`, a presigned URL that is valid for 15 minutes. Nothing can renew it from a kubeconfig. Use the AWS credential provider. |
| No embedded token and no embedded client certificate and key | File paths in a kubeconfig refer to the machine that made it, not to the hub. |
| `certificate-authority` as a file path, or no `certificate-authority-data` | Same reason as above. Also, without a CA the gateway would skip TLS verification. |
| `insecure-skip-tls-verify: true` | It would turn off TLS verification of the spoke. Put the real CA in the kubeconfig. |
| A server that is not `https` | The gateway only dials spokes over TLS. |
| A server on loopback (`localhost`, `127.0.0.0/8`), link-local or cloud metadata addresses (`169.254.0.0/16` and others), `0.0.0.0`, or hub cluster DNS (`*.svc`, `*.cluster.local`, `kubernetes.default`) | A `SpokeCluster` must not make the gateway dial the hub itself or its metadata service. Host names are resolved, and every address is checked. |
| A server or `proxy-url` in a private range, only with `clusterCore.spokeEndpoint.denyPrivate=true` | Off by default, so clusters and proxies in the same network keep working. |
| `tls-server-name` that differs from the server's host | The gateway always checks the certificate against the server's host, so the spoke would fail every TLS handshake. |
| `secretRef.namespace` other than the `SpokeCluster`'s namespace | Otherwise anyone who can create a `SpokeCluster` could make the controller read a Secret from any namespace. |

An exec kubeconfig is refused like this:

```console
admission webhook "validating.core.oam.dev.v1beta1.spokeclusters" denied the request: spec.credential.kubeconfig.secretRef: kubeconfig Secret vela-system/prod-us-east-1-kubeconfig key "kubeconfig": kubeconfig user "arn:aws:eks:us-east-1:444455556666:cluster/prod-us-east-1" uses the exec credential helper "aws"; exec credentials are not supported for connect; use credential type "credentialProvider" with provider "aws" instead
```

DNS is checked on every pass. If the server's name starts to resolve into a refused range, the controller deletes the gateway Secret and reports `MaterializeFailed` with `possible DNS rebinding`. With `multicluster.clusterGateway.spokeDialPolicy` set to `metadata` or `private`, the gateway also checks the address each time it connects, so it never reaches an address in the ranges that policy refuses in between. `none` checks nothing. See [Endpoint checks](../operate/security.md#endpoint-checks).

## Rotate the credential

Write the new kubeconfig into the same Secret, in the `SpokeCluster`'s namespace:

```shell
kubectl create secret generic "$SPOKE_NAME-kubeconfig" -n "$SPOKE_NAMESPACE" \
  --from-file=kubeconfig="./$SPOKE_NAME.kubeconfig" --dry-run=client -o yaml | kubectl apply -f -
```

The controller rewrites the gateway Secret and records a `GatewaySecretUpdated` event. How soon it notices the change depends on where the Secret is:

* A Secret in the gateway namespace (`vela-system`) is watched, so the change is picked up at once.
* A Secret in another namespace is read again on every probe, so within one probe interval.
* For a token with an expiry (a JWT with `exp`) or a client certificate, the controller also reads the Secret again two minutes before that expiry.

If the spoke rejects the credential, the probe fails with `the spoke rejected the credential (401)`. On the next pass the controller reads the Secret again instead of reusing its cached copy, so a fixed Secret is picked up without a restart.

To revoke the hub's access, delete the token on the spoke (the token Secret, or the ServiceAccount). The spoke turns `Disconnected` at the next probe.

## SpokeClusters in tenant namespaces

A `SpokeCluster` and its kubeconfig Secret can live in a team's namespace, such as `team-payments`, instead of `vela-system`. The gateway Secret is still written to the gateway namespace, and the name must still be unique across namespaces. By default, vela-cluster-core may read Secrets in every namespace. To narrow that, set `clusterCore.kubeconfigSecretNamespaces` to the namespaces where `SpokeCluster` objects may refer to Secrets; the chart then grants Secret reads only there. Example file `05` in the [example files](../reference/examples.md) shows the layout.

## Current limits

* Nothing renews a kubeconfig credential. The controller reads the Secret again before a token or certificate expires, but writing the new credential into it is up to you.
* A rotated Secret outside the gateway namespace is picked up at the next probe, not at once, because only the gateway namespace's Secrets are watched.
* A gateway Secret is not adopted. A cluster joined with `vela cluster join` cannot be turned into a `SpokeCluster` in place: detach it first, then create the `SpokeCluster`.

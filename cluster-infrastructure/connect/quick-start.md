---
title: Quick Start
description: Turn on Cluster Infrastructure on a KubeVela hub and connect a first cluster with a ServiceAccount kubeconfig in about ten minutes.
---

import {StatusBadge, TerminalDemo} from '@site/src/components/ClusterInfra';

<StatusBadge status="available" />

At the end of this guide your hub knows a second cluster by name. It probes that cluster every 30 seconds, keeps its inventory (Kubernetes version, nodes, CPU and memory) in a `SpokeCluster` status, and can send requests to it through Cluster Gateway. The spoke role in this guide is read-only; to deploy KubeVela Applications there, you bind more permissions later. Plan on about ten minutes.

Acme Retail's platform team runs its hub, `acme-hub`, and wants to bring in `partner-apac`, a cluster that a partner runs for the Asia-Pacific stores. The partner hands over API access, and nothing on the partner side runs KubeVela. Connect is made for this case.

<TerminalDemo />

## Before you start

You need:

* a hub cluster where you can install the vela-core Helm chart,
* a second cluster you can reach with kubectl, which becomes the spoke,
* a network path from the hub's pods to the spoke's API server over HTTPS,
* kubectl, Helm 3 or later, and the `vela` CLI.

## 0. Set the variables

```shell
HUB_CONTEXT=acme-hub                                       # kubeconfig context for the hub
SPOKE_CONTEXT=partner-apac                                 # kubeconfig context for the spoke
SPOKE_SERVER=https://api.partner-apac.example.com:6443     # the spoke API server, as the hub's pods reach it
kubectl config use-context "$HUB_CONTEXT"
```

`SPOKE_SERVER` must be an address that the hub's pods can reach. A kubeconfig made on a laptop for a local cluster often points at `https://127.0.0.1:<port>` or `https://0.0.0.0:<port>`, which works from your machine but not from a pod. The controller refuses loopback and other hub-internal addresses on purpose; see [What is refused](./kubeconfig.md#what-is-refused-and-why).

## 1. Turn the feature on

Install the vela-core chart with the feature gate on:

```shell
helm repo add kubevela https://kubevela.github.io/charts
helm repo update
helm install kubevela kubevela/vela-core \
  --namespace vela-system --create-namespace \
  --set featureGates.enableClusterInfrastructure=true \
  --wait
```

If KubeVela is already installed from this chart, first apply the chart's CRDs. `helm upgrade` installs a CRD only on the first install, so an upgrade from an older chart would leave out the `SpokeCluster` CRD:

```shell
helm repo update
helm show crds kubevela/vela-core | kubectl apply --server-side --force-conflicts -f -
```

Then turn the gate on with an upgrade that keeps your current values:

```shell
helm upgrade kubevela kubevela/vela-core \
  --namespace vela-system --reuse-values \
  --set featureGates.enableClusterInfrastructure=true \
  --wait
```

The gate adds a second Deployment, vela-cluster-core, next to vela-core. It runs the `SpokeCluster` controller and its admission webhook, with two replicas by default that the chart places on two different nodes. On a single-node hub, add `--set clusterCore.replicaCount=1`, or the second pod stays `Pending`.

```shell
kubectl get deployments -n vela-system
kubectl get crd spokeclusters.core.oam.dev
```

```console
NAME                              READY   UP-TO-DATE   AVAILABLE   AGE
kubevela-cluster-gateway          1/1     1            1           2m
kubevela-vela-core                1/1     1            1           2m
kubevela-vela-core-cluster-core   2/2     2            2           2m
NAME                         CREATED AT
spokeclusters.core.oam.dev   2026-06-01T09:00:00Z
```

## 2. Make a credential on the spoke

The hub needs only a few read permissions on the spoke. This creates a ServiceAccount with those permissions and a long-lived token for it:

```shell
kubectl --context "$SPOKE_CONTEXT" apply -f - <<'YAML'
apiVersion: v1
kind: ServiceAccount
metadata:
  name: kubevela-spoke-connect
  namespace: kube-system
---
apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRole
metadata:
  name: kubevela-spoke-connect
rules:
  - nonResourceURLs: ["/apis", "/version"]
    verbs: ["get"]
  - apiGroups: [""]
    resources: ["namespaces"]
    resourceNames: ["kube-system"]
    verbs: ["get"]
  - apiGroups: [""]
    resources: ["nodes", "pods"]
    verbs: ["list"]
  - apiGroups: ["metrics.k8s.io"]
    resources: ["nodes"]
    verbs: ["list"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRoleBinding
metadata:
  name: kubevela-spoke-connect
roleRef:
  apiGroup: rbac.authorization.k8s.io
  kind: ClusterRole
  name: kubevela-spoke-connect
subjects:
  - kind: ServiceAccount
    name: kubevela-spoke-connect
    namespace: kube-system
---
apiVersion: v1
kind: Secret
metadata:
  name: kubevela-spoke-connect-token
  namespace: kube-system
  annotations:
    kubernetes.io/service-account.name: kubevela-spoke-connect
type: kubernetes.io/service-account-token
YAML
```

With these permissions the hub can check that the spoke answers and read its inventory. To deploy Applications to the spoke later, bind more permissions to the same ServiceAccount. [Least privilege on the spoke](../operate/security.md#least-privilege-on-the-spoke) explains each rule.

## 3. Write the kubeconfig

Build a kubeconfig with the CA inline and the token embedded, which is the only form the controller accepts. The spoke fills the token Secret a moment after it is created, so wait until it holds both the token and the CA first:

```shell
until kubectl --context "$SPOKE_CONTEXT" -n kube-system get secret kubevela-spoke-connect-token \
  -o jsonpath='{.data.token} {.data.ca\.crt}' | grep -q '. .'; do sleep 1; done
kubectl --context "$SPOKE_CONTEXT" -n kube-system get secret kubevela-spoke-connect-token \
  -o jsonpath='{.data.ca\.crt}' | base64 -d > partner-apac-ca.crt
TOKEN=$(kubectl --context "$SPOKE_CONTEXT" -n kube-system get secret kubevela-spoke-connect-token \
  -o jsonpath='{.data.token}' | base64 -d)
kubectl config --kubeconfig=partner-apac.kubeconfig set-cluster partner-apac \
  --server="$SPOKE_SERVER" --certificate-authority=partner-apac-ca.crt --embed-certs=true
kubectl config --kubeconfig=partner-apac.kubeconfig set-credentials vela-hub --token="$TOKEN"
kubectl config --kubeconfig=partner-apac.kubeconfig set-context partner-apac --cluster=partner-apac --user=vela-hub
kubectl config --kubeconfig=partner-apac.kubeconfig use-context partner-apac
unset TOKEN
```

The file holds a credential for the spoke, so keep it out of version control and delete it after the next step.

## 4. Connect the spoke

```shell
vela cluster spokes create partner-apac --kubeconfig ./partner-apac.kubeconfig
rm partner-apac.kubeconfig partner-apac-ca.crt
```

```console
Created Secret vela-system/partner-apac-kubeconfig.
Created SpokeCluster vela-system/partner-apac. Watch status with: vela cluster spokes show partner-apac -n vela-system
```

The command wrote two objects, the Secret `partner-apac-kubeconfig` with your kubeconfig and this `SpokeCluster`:

```yaml
apiVersion: core.oam.dev/v1beta1
kind: SpokeCluster
metadata:
  name: partner-apac
  namespace: vela-system
spec:
  mode: connect
  credential:
    type: kubeconfig
    kubeconfig:
      secretRef:
        name: partner-apac-kubeconfig
        key: kubeconfig
  deletionPolicy: detach
```

You can also apply the same two objects with kubectl, or from Git; [Connect with a kubeconfig](./kubeconfig.md) and [GitOps](./gitops.md) show how.

## 5. Check it

```shell
kubectl get spokeclusters -n vela-system
vela cluster spokes show partner-apac
```

```console
NAME           STATUS      VERSION   PLATFORM   READY   NODES   CPU%   MEM%   MODE      AGE
partner-apac   Connected   v1.33.1   gke        6       6       35     50     connect   1m
```

```console
Name:       partner-apac
Namespace:  vela-system
Mode:       connect
Auth:       kubeconfig
Connection: Connected

Cluster Info:
  Cluster ID:         0a1b2c3d-0000-4000-8000-0000000000b1
  Kubernetes Version: v1.33.1
  Platform:           gke
  Region:             asia-southeast1
  Nodes:              6/6 ready
  ...

Conditions:
TYPE           	STATUS	REASON            	MESSAGE                                               	AGE
Registered     	True  	SecretMaterialized	gateway secret is up to date                          	1m
CredentialValid	True  	Materialized      	credential materialized for endpoint https://...      	1m
Connected      	True  	ProbeSucceeded    	spoke answered the authenticated probe                	1m
InfoSynced     	True  	DiscoveryOK       	cluster inventory refreshed                           	1m
```

`CPU%` and `MEM%` need metrics-server on the spoke. Without it they stay empty and `InfoSynced` is `False` with the reason `MetricsUnavailable`; the spoke is still `Connected`.

KubeVela now knows the spoke by name. A request through the gateway confirms it:

```shell
kubectl get --raw /apis/cluster.core.oam.dev/v1alpha1/clustergateways/partner-apac/proxy/version
```

## 6. Clean up

```shell
vela cluster spokes detach partner-apac
kubectl delete secret partner-apac-kubeconfig -n vela-system
kubectl --context "$SPOKE_CONTEXT" delete secret kubevela-spoke-connect-token -n kube-system
kubectl --context "$SPOKE_CONTEXT" delete clusterrolebinding kubevela-spoke-connect
kubectl --context "$SPOKE_CONTEXT" delete clusterrole kubevela-spoke-connect
kubectl --context "$SPOKE_CONTEXT" delete serviceaccount kubevela-spoke-connect -n kube-system
```

`detach` deletes the `SpokeCluster`, and the controller then deletes the gateway Secret it wrote. Your kubeconfig Secret is left alone, so you delete that yourself. Deleting the token Secret on the spoke revokes the token.

## Where next

* [How Connect works](./architecture.md): what each component stores and how a request reaches the spoke.
* [Connect with a credential provider](./credential-providers.md), which keeps no credential on the hub. Acme uses it for its EKS fleet in [Amazon EKS](./aws-eks.md).
* [Monitoring and status](../operate/monitoring-and-status.md): every condition and reason.
* [How it works](../overview/how-it-works.md): where Connect sits in the Cluster Infrastructure model.

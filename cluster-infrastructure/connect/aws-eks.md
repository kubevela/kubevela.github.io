---
title: Connect Amazon EKS Clusters
sidebar_label: Amazon EKS
description: Connect EKS clusters in a workloads account to an EKS hub in a platform account with the AWS credential provider, one through EKS Pod Identity and aws-auth, one through IRSA and an access entry, with no credential stored on the hub.
---

import {StatusBadge} from '@site/src/components/ClusterInfra';

<StatusBadge status="available" />

At the end of this guide, Acme Retail's hub `acme-hub` reaches two production EKS clusters without holding a single token, kubeconfig or AWS key for them. The AWS credential provider on the hub assumes a narrow IAM role per cluster, mints a short-lived EKS token, and Cluster Gateway renews it before it expires.

Acme keeps its hub in the platform account `111122223333` and its workload clusters in the account `444455556666`. The two spokes use a different hub identity and a different way to authorize the hub, so this guide covers both:

| Spoke | Region | Hub identity | Spoke authorization |
| --- | --- | --- | --- |
| `prod-us-east-1` | `us-east-1` | EKS Pod Identity | `aws-auth` ConfigMap |
| `prod-eu-west-1` | `eu-west-1` | IRSA | EKS access entry with a Kubernetes group and no access policy |

The pairing is only for the example: any spoke can use either identity with either kind of authorization, and one provider pod holds both identities at once. The same steps work when the hub and the spokes share one account; use the same account ID in both places. The provider's [README](https://github.com/kubevela/aws-auth-provider) lists every chart value and describes the role chain with an intermediate account role.

## How the chain works

```mermaid
flowchart LR
    subgraph hub["Account 111122223333 (platform)"]
        pod["credential-provider-aws<br>pod on acme-hub"]
        podid["acme-vela-credential-provider-podid<br>(EKS Pod Identity)"]
        irsa["acme-vela-credential-provider-irsa<br>(IRSA)"]
        pod --> podid
        pod --> irsa
    end
    subgraph wl["Account 444455556666 (workloads)"]
        east["acme-vela-spoke-prod-us-east-1"]
        west["acme-vela-spoke-prod-eu-west-1"]
        eksE["EKS prod-us-east-1<br>user vela-hub, group vela:spoke-connect"]
        eksW["EKS prod-eu-west-1<br>user vela-hub, group vela:spoke-connect"]
        east --> eksE
        west --> eksW
    end
    podid -- "sts:AssumeRole<br>external ID + tag vela-cluster=prod-us-east-1" --> east
    irsa -- "sts:AssumeRole<br>external ID + tag vela-cluster=prod-eu-west-1" --> west
```

For each spoke, the provider:

1. gets AWS credentials for its hub role, from EKS Pod Identity or from IRSA, as the spoke's `identity` says,
2. assumes the spoke role with the external ID from the config and the session tag `vela-cluster=<SpokeCluster name>`, as the session `vela-<SpokeCluster name>`,
3. calls `eks:DescribeCluster` for the endpoint, CA, version and status, and presigns an EKS token, which it reports as valid for 14 minutes.

The spoke role's trust policy accepts the assume only from the hub role, with the right external ID and with the session tag of that one spoke. The spoke maps the role to a Kubernetes user and group, and its RBAC decides what the hub may do.

## Prerequisites

* An EKS hub and the EKS spokes. The hub's pods must reach the spokes' API endpoints.
* On the hub: the EKS Pod Identity Agent add-on, and an IAM OIDC provider for the hub cluster (for IRSA).
* The AWS CLI with rights to create IAM roles, Pod Identity associations, access entries and add-ons, as two profiles: one for the platform account and one for the workloads account. kubectl contexts for the three clusters. Helm, git and `jq`.
* KubeVela on the hub with Cluster Infrastructure turned on, see the [Quick Start](./quick-start.md#1-turn-the-feature-on).

```shell
HUB_ACCOUNT=111122223333
SPOKE_ACCOUNT=444455556666
HUB_PROFILE=acme-platform          # AWS CLI profile for the platform account
SPOKE_PROFILE=acme-workloads       # AWS CLI profile for the workloads account
HUB_REGION=us-east-1
HUB_CLUSTER=acme-hub
NAMESPACE=vela-system
GATEWAY_TAG="<cluster-gateway tag>" # replace with a Cluster Gateway build that has the Provider credential type
HUB_CONTEXT=acme-hub
EAST_CONTEXT=prod-us-east-1
WEST_CONTEXT=prod-eu-west-1
EXTERNAL_ID="$HUB_REGION/$HUB_ACCOUNT/$HUB_CLUSTER/$NAMESPACE/credential-provider-aws"
OIDC=$(aws --profile "$HUB_PROFILE" --region "$HUB_REGION" eks describe-cluster --name "$HUB_CLUSTER" \
  --query 'cluster.identity.oidc.issuer' --output text | sed 's|^https://||')
kubectl config use-context "$HUB_CONTEXT"
```

### The external ID

The external ID names the provider's ServiceAccount on the hub, in this form:

```
<region>/<hub account ID>/<hub cluster name>/<namespace>/credential-provider-aws
```

For Acme it is `us-east-1/111122223333/acme-hub/vela-system/credential-provider-aws`. The provider runs as the ServiceAccount `credential-provider-aws` in the namespace it is installed in. Nothing generates or checks this value for you; it is a convention. You write it into each spoke role's trust policy and into each spoke's config, and AWS compares the two and refuses a config with another value.

## 1. Create the IAM roles

You need four roles: one hub role per identity in the platform account, and one role per spoke in the workloads account. In this example each hub role may assume only its own spoke role, which keeps the two paths apart.

The hub role for EKS Pod Identity trusts the EKS Pod Identity service:

```shell
cat > trust-hub-podid.json <<EOF
{"Version":"2012-10-17","Statement":[{"Effect":"Allow",
  "Principal":{"Service":"pods.eks.amazonaws.com"},
  "Action":["sts:AssumeRole","sts:TagSession"]}]}
EOF
aws --profile "$HUB_PROFILE" iam create-role --role-name acme-vela-credential-provider-podid \
  --assume-role-policy-document file://trust-hub-podid.json
```

The hub role for IRSA trusts the hub's OIDC provider, for the provider's ServiceAccount only:

```shell
cat > trust-hub-irsa.json <<EOF
{"Version":"2012-10-17","Statement":[{"Effect":"Allow",
  "Principal":{"Federated":"arn:aws:iam::$HUB_ACCOUNT:oidc-provider/$OIDC"},
  "Action":"sts:AssumeRoleWithWebIdentity",
  "Condition":{"StringEquals":{
    "$OIDC:sub":"system:serviceaccount:$NAMESPACE:credential-provider-aws",
    "$OIDC:aud":"sts.amazonaws.com"}}}]}
EOF
aws --profile "$HUB_PROFILE" iam create-role --role-name acme-vela-credential-provider-irsa \
  --assume-role-policy-document file://trust-hub-irsa.json
```

Each spoke role trusts one hub role, requires the external ID and the spoke's session tag, and allows the tag itself with `sts:TagSession`. The loop also lets the role describe its own cluster, and lets its hub role assume it:

```shell
for entry in prod-us-east-1:us-east-1:acme-vela-credential-provider-podid \
             prod-eu-west-1:eu-west-1:acme-vela-credential-provider-irsa; do
  spoke=${entry%%:*}; rest=${entry#*:}; region=${rest%%:*}; hub_role=${rest#*:}
  cat > "trust-$spoke.json" <<EOF
{"Version":"2012-10-17","Statement":[
  {"Effect":"Allow","Principal":{"AWS":"arn:aws:iam::$HUB_ACCOUNT:role/$hub_role"},
   "Action":"sts:AssumeRole",
   "Condition":{"StringEquals":{"sts:ExternalId":"$EXTERNAL_ID","aws:RequestTag/vela-cluster":"$spoke"}}},
  {"Effect":"Allow","Principal":{"AWS":"arn:aws:iam::$HUB_ACCOUNT:role/$hub_role"},
   "Action":"sts:TagSession",
   "Condition":{"StringEquals":{"aws:RequestTag/vela-cluster":"$spoke"}}}]}
EOF
  aws --profile "$SPOKE_PROFILE" iam create-role --role-name "acme-vela-spoke-$spoke" \
    --assume-role-policy-document "file://trust-$spoke.json"
  cat > "describe-$spoke.json" <<EOF
{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Action":"eks:DescribeCluster",
  "Resource":"arn:aws:eks:$region:$SPOKE_ACCOUNT:cluster/$spoke"}]}
EOF
  aws --profile "$SPOKE_PROFILE" iam put-role-policy --role-name "acme-vela-spoke-$spoke" \
    --policy-name describe-cluster --policy-document "file://describe-$spoke.json"
  cat > "assume-$spoke.json" <<EOF
{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Action":["sts:AssumeRole","sts:TagSession"],
  "Resource":"arn:aws:iam::$SPOKE_ACCOUNT:role/acme-vela-spoke-$spoke"}]}
EOF
  aws --profile "$HUB_PROFILE" iam put-role-policy --role-name "$hub_role" \
    --policy-name "assume-acme-vela-spoke-$spoke" --policy-document "file://assume-$spoke.json"
done
```

The `vela-cluster` tag is the `SpokeCluster`'s name, not the EKS cluster name, although here they are the same. To let one spoke role serve several spokes, list several names in both conditions. Isolation between those spokes is then weaker, and the provider's `allowedRoles` list becomes the main control.

## 2. Bind the Pod Identity role to the provider's ServiceAccount

The provider chart creates the ServiceAccount `credential-provider-aws`. Associate the Pod Identity hub role with it before you install the provider: EKS injects the identity only when a pod is created.

```shell
aws --profile "$HUB_PROFILE" --region "$HUB_REGION" eks create-pod-identity-association \
  --cluster-name "$HUB_CLUSTER" --namespace "$NAMESPACE" --service-account credential-provider-aws \
  --role-arn "arn:aws:iam::$HUB_ACCOUNT:role/acme-vela-credential-provider-podid"
```

The chart binds the IRSA role in step 5.

## 3. Turn on provider support in KubeVela

```shell
helm upgrade kubevela kubevela/vela-core -n "$NAMESPACE" --reuse-values \
  --set featureGates.enableClusterInfrastructure=true \
  --set multicluster.clusterGateway.credentialProviders.enabled=true \
  --set multicluster.clusterGateway.image.tag="$GATEWAY_TAG" \
  --wait
kubectl get deploy kubevela-cluster-gateway -n "$NAMESPACE" \
  -o jsonpath='{.spec.template.spec.containers[0].args}' | tr ',' '\n' | grep ClusterCredentialProviders
```

```console
ClusterCredentialProviders=true"
```

## 4. Authorize the hub on the spokes

On each spoke, map the spoke role to the user `vela-hub` in the group `vela:spoke-connect`, then use RBAC to grant that group what the hub needs.

### prod-us-east-1: the aws-auth ConfigMap

`prod-us-east-1` keeps the authentication mode `CONFIG_MAP`. Back up its `aws-auth` ConfigMap, then add one entry to `mapRoles`:

```shell
kubectl --context "$EAST_CONTEXT" -n kube-system get configmap aws-auth -o yaml > aws-auth-prod-us-east-1-backup.yaml
kubectl --context "$EAST_CONTEXT" -n kube-system edit configmap aws-auth
```

```yaml
    - rolearn: arn:aws:iam::444455556666:role/acme-vela-spoke-prod-us-east-1
      username: vela-hub
      groups:
        - vela:spoke-connect
```

:::caution
Add the entry to the existing list. Do not replace `mapRoles`: it also maps the node roles, and nodes that lose their entry leave the cluster. Keep the backup until the spoke is connected.
:::

### prod-eu-west-1: an access entry

An access entry needs the authentication mode `API` or `API_AND_CONFIG_MAP`. Moving away from `CONFIG_MAP` cannot be undone, so check the mode first, and change it only when it is still `CONFIG_MAP`:

```shell
WEST="--profile $SPOKE_PROFILE --region eu-west-1"
MODE=$(aws $WEST eks describe-cluster --name prod-eu-west-1 --query 'cluster.accessConfig.authenticationMode' --output text)
echo "$MODE"
if [ "$MODE" = CONFIG_MAP ]; then
  aws $WEST eks update-cluster-config --name prod-eu-west-1 --access-config authenticationMode=API_AND_CONFIG_MAP
  aws $WEST eks wait cluster-active --name prod-eu-west-1
fi
aws $WEST eks create-access-entry --cluster-name prod-eu-west-1 \
  --principal-arn "arn:aws:iam::$SPOKE_ACCOUNT:role/acme-vela-spoke-prod-eu-west-1" \
  --type STANDARD --username vela-hub --kubernetes-groups vela:spoke-connect
```

Do not associate an access policy. The group is enough, because RBAC on the spoke decides what `vela-hub` may do. `aws eks list-associated-access-policies` stays empty.

### RBAC on both spokes

Bind the least-privilege role to the group:

```shell
for ctx in "$EAST_CONTEXT" "$WEST_CONTEXT"; do
kubectl --context "$ctx" apply -f - <<'YAML'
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
  - kind: Group
    apiGroup: rbac.authorization.k8s.io
    name: vela:spoke-connect
YAML
done
kubectl --context "$EAST_CONTEXT" auth can-i list nodes --as vela-hub --as-group vela:spoke-connect
kubectl --context "$EAST_CONTEXT" auth can-i create deployments --as vela-hub --as-group vela:spoke-connect
```

```console
yes
no
```

That is enough for KubeVela to connect and monitor the spokes. For what your Applications deploy, bind more to `vela:spoke-connect`.

### metrics-server

CPU and memory usage come from `metrics.k8s.io`, so each spoke needs metrics-server:

```shell
aws --profile "$SPOKE_PROFILE" --region us-east-1 eks create-addon --cluster-name prod-us-east-1 --addon-name metrics-server
aws --profile "$SPOKE_PROFILE" --region eu-west-1 eks create-addon --cluster-name prod-eu-west-1 --addon-name metrics-server
```

## 5. Install the AWS provider

The provider holds both hub identities. EKS does not inject IRSA into a pod whose ServiceAccount also has a Pod Identity association, so when `irsa.roleArn` is set, the chart mounts the IRSA token itself and sets `AWS_ROLE_ARN` and `AWS_WEB_IDENTITY_TOKEN_FILE`. With a Pod Identity association, EKS sets `AWS_REGION`. A provider that uses IRSA only, with no Pod Identity association, needs `AWS_REGION` in `extraEnv`.

```shell
cat > provider-values.yaml <<EOF
gateway:
  secretNamespace: $NAMESPACE
  serviceAccount: kubevela-cluster-gateway
networkPolicy:
  enabled: true
  gatewayPodLabels:
    app.kubernetes.io/name: vela-core-cluster-gateway
allowedRoles:
  - arn:aws:iam::$SPOKE_ACCOUNT:role/acme-vela-spoke-prod-us-east-1
  - arn:aws:iam::$SPOKE_ACCOUNT:role/acme-vela-spoke-prod-eu-west-1
defaultIdentity: podIdentity
irsa:
  roleArn: arn:aws:iam::$HUB_ACCOUNT:role/acme-vela-credential-provider-irsa
EOF
git clone --depth 1 https://github.com/kubevela/aws-auth-provider.git
helm install credential-provider-aws ./aws-auth-provider/charts/credential-provider-aws \
  -n "$NAMESPACE" -f provider-values.yaml --wait
```

* `gateway.serviceAccount` is the only caller the provider accepts. With the vela-core chart it is `kubevela-cluster-gateway`.
* `allowedRoles` lists the roles a config may name. A config with any other role is refused before any AWS call. An entry may use `{cluster}` for the `SpokeCluster` name, for example `arn:aws:iam::444455556666:role/acme-vela-spoke-{cluster}`.
* `networkPolicy.gatewayPodLabels` limits the provider's gRPC port to the gateway pods. The label shown is the one the vela-core chart sets on them.

Check the install:

```shell
kubectl -n "$NAMESPACE" get deployment credential-provider-aws
kubectl -n "$NAMESPACE" get secret cluster-credential-provider-aws -o json \
  | jq '.data | {endpoint, identities, capabilities} | map_values(@base64d)'
```

```console
NAME                      READY   UP-TO-DATE   AVAILABLE   AGE
credential-provider-aws   2/2     2            2           1m
{
  "endpoint": "10.0.1.20:8443",
  "identities": "podIdentity,irsa",
  "capabilities": "credential,describe"
}
```

Both provider replicas are Ready. They elect a leader with the Lease `credential-provider-aws`, and the leader writes its own pod IP into the registration Secret, so only the leader receives calls. There is no Service in this mode. `identities` is `podIdentity,irsa` when the pod holds both; if it shows only `podIdentity`, the IRSA wiring is missing, so check `irsa.roleArn`.

If you associated the Pod Identity role after the install, restart the pods with `kubectl -n "$NAMESPACE" rollout restart deployment/credential-provider-aws`. The provider exits when it finds no identity, and a restarted container does not pick up an identity bound later; only a new pod does.

## 6. Create the SpokeClusters

Each spoke picks its hub identity with `identity`:

```shell
for entry in prod-us-east-1:us-east-1:podIdentity prod-eu-west-1:eu-west-1:irsa; do
  spoke=${entry%%:*}; rest=${entry#*:}; region=${rest%%:*}; identity=${rest#*:}
  kubectl apply -f - <<EOF
apiVersion: core.oam.dev/v1beta1
kind: SpokeCluster
metadata:
  name: $spoke
  namespace: $NAMESPACE
spec:
  mode: connect
  credential:
    type: credentialProvider
    credentialProvider:
      name: aws
      config:
        clusterName: $spoke
        region: $region
        roleArn: arn:aws:iam::$SPOKE_ACCOUNT:role/acme-vela-spoke-$spoke
        externalId: $EXTERNAL_ID
        identity: $identity
EOF
done
```

The CLI equivalent, for one spoke:

```shell
vela cluster spokes create prod-us-east-1 --provider aws \
  --config clusterName=prod-us-east-1 --config region=us-east-1 \
  --config roleArn="arn:aws:iam::$SPOKE_ACCOUNT:role/acme-vela-spoke-prod-us-east-1" \
  --config externalId="$EXTERNAL_ID" --config identity=podIdentity
```

## 7. Check it

Both spokes connect within seconds:

```shell
kubectl get spokeclusters -n "$NAMESPACE"
kubectl get spokecluster prod-us-east-1 -n "$NAMESPACE" \
  -o jsonpath='{range .status.conditions[*]}{.type}={.status} {.reason}{"\n"}{end}'
```

```console
NAME             MODE      VERSION   READY   NODES   CPU%   MEM%   PLATFORM   STATUS      AGE
prod-eu-west-1   connect   v1.33.1   10      10      40     55     eks        Connected   1m
prod-us-east-1   connect   v1.33.1   12      12      45     60     eks        Connected   1m
Registered=True SecretMaterialized
CredentialValid=True ProviderResolved
Connected=True ProbeSucceeded
InfoSynced=True DiscoveryOK
```

The spoke sees the hub as `vela-hub`, through the spoke role's session:

```shell
echo '{"apiVersion":"authentication.k8s.io/v1","kind":"SelfSubjectReview"}' > ssr.json
kubectl create --raw /apis/cluster.core.oam.dev/v1alpha1/clustergateways/prod-us-east-1/proxy/apis/authentication.k8s.io/v1/selfsubjectreviews \
  -f ssr.json | jq '.status.userInfo | {username, groups, arn: .extra.arn}'
```

```console
{
  "username": "vela-hub",
  "groups": ["vela:spoke-connect", "system:authenticated"],
  "arn": ["arn:aws:sts::444455556666:assumed-role/acme-vela-spoke-prod-us-east-1/vela-prod-us-east-1"]
}
```

A write is refused by the spoke's RBAC:

```shell
echo '{"apiVersion":"v1","kind":"ConfigMap","metadata":{"name":"probe"}}' > cm.json
kubectl create --raw /apis/cluster.core.oam.dev/v1alpha1/clustergateways/prod-us-east-1/proxy/api/v1/namespaces/default/configmaps -f cm.json
```

```console
Error from server (Forbidden): configmaps is forbidden: User "vela-hub" cannot create resource "configmaps" in API group "" in the namespace "default"
```

The hub stores no credential; the gateway Secret holds only the provider name and the config:

```shell
kubectl get secret prod-us-east-1 -n "$NAMESPACE" -o json | jq -r '.data | keys[]'
kubectl get secret prod-us-east-1 -n "$NAMESPACE" -o jsonpath='{.data.provider-config}' | base64 -d; echo
```

```console
provider
provider-config
{"clusterName":"prod-us-east-1","externalId":"us-east-1/111122223333/acme-hub/vela-system/credential-provider-aws","identity":"podIdentity","region":"us-east-1","roleArn":"arn:aws:iam::444455556666:role/acme-vela-spoke-prod-us-east-1"}
```

The inventory and the cloud status:

```shell
vela cluster spokes list -o wide
kubectl get spokecluster prod-us-east-1 -n "$NAMESPACE" -o jsonpath='{.status.cloud}{"\n"}'
```

```console
NAME          	NAMESPACE  	MODE   	AUTH        	VERSION	READY	NODES	CPU%	MEM%	PLATFORM	STATUS   	REGION   	ENDPOINT                                                       	CPU USED	CPU   	MEM USED	MEMORY	LATENCY	CLOUD	LAST PROBE
prod-eu-west-1	vela-system	connect	provider:aws	v1.33.1	10   	10   	40  	55  	eks     	Connected	eu-west-1	https://0F9E8D7C6B5A49382716F5E4D3C2B1A0.gr7.eu-west-1.eks.a...	32000m  	80000m	176Gi   	320Gi 	20ms   	Ready	2m
prod-us-east-1	vela-system	connect	provider:aws	v1.33.1	12   	12   	45  	60  	eks     	Connected	us-east-1	https://A1B2C3D4E5F60718293A4B5C6D7E8F90.gr7.us-east-1.eks.a...	43200m  	96000m	230Gi   	384Gi 	10ms   	Ready	2m
{"observedAt":"2026-06-01T09:00:00Z","phase":"Ready","version":"1.33"}
```

The provider leader logs each call it serves. Tokens are renewed about every 11 minutes, at 80% of their 14 minute life, and each cluster is described every 5 minutes:

```shell
LEADER=$(kubectl -n "$NAMESPACE" get lease credential-provider-aws -o jsonpath='{.spec.holderIdentity}')
kubectl -n "$NAMESPACE" logs "$LEADER" | grep 'credential provider call'
```

```console
INFO credential provider call method=DescribeCluster request_id=... cluster=prod-us-east-1 code=OK from_cache=false
INFO credential provider call method=GetCredential request_id=... cluster=prod-us-east-1 triggered_by=system:serviceaccount:vela-system:kubevela-vela-core-cluster-core code=OK from_cache=false
```

## High availability

The provider runs two replicas, and a standby replica takes over when the leader stops. The new leader takes the Lease `credential-provider-aws`, writes its own IP and CA into the registration Secret, and the gateway connects to it. A leader that stops cleanly hands the Lease back at once; a leader that crashes holds it for up to one lease duration, 15 seconds by default. Meanwhile the gateway serves the credentials it has cached, so connected spokes do not notice; a spoke with nothing cached fails until the new leader serves.

## Clean up

```shell
kubectl delete spokecluster prod-us-east-1 prod-eu-west-1 -n "$NAMESPACE"
helm uninstall credential-provider-aws -n "$NAMESPACE"
kubectl delete lease credential-provider-aws -n "$NAMESPACE"
for ctx in "$EAST_CONTEXT" "$WEST_CONTEXT"; do
  kubectl --context "$ctx" delete clusterrolebinding kubevela-spoke-connect
  kubectl --context "$ctx" delete clusterrole kubevela-spoke-connect
done
aws --profile "$SPOKE_PROFILE" --region eu-west-1 eks delete-access-entry --cluster-name prod-eu-west-1 \
  --principal-arn "arn:aws:iam::$SPOKE_ACCOUNT:role/acme-vela-spoke-prod-eu-west-1"
ASSOC=$(aws --profile "$HUB_PROFILE" --region "$HUB_REGION" eks list-pod-identity-associations \
  --cluster-name "$HUB_CLUSTER" --namespace "$NAMESPACE" --service-account credential-provider-aws \
  --query 'associations[0].associationId' --output text)
aws --profile "$HUB_PROFILE" --region "$HUB_REGION" eks delete-pod-identity-association \
  --cluster-name "$HUB_CLUSTER" --association-id "$ASSOC"
aws --profile "$HUB_PROFILE" iam delete-role-policy --role-name acme-vela-credential-provider-podid \
  --policy-name assume-acme-vela-spoke-prod-us-east-1
aws --profile "$HUB_PROFILE" iam delete-role-policy --role-name acme-vela-credential-provider-irsa \
  --policy-name assume-acme-vela-spoke-prod-eu-west-1
for role in acme-vela-credential-provider-podid acme-vela-credential-provider-irsa; do
  aws --profile "$HUB_PROFILE" iam delete-role --role-name "$role"
done
for spoke in prod-us-east-1 prod-eu-west-1; do
  aws --profile "$SPOKE_PROFILE" iam delete-role-policy --role-name "acme-vela-spoke-$spoke" --policy-name describe-cluster
  aws --profile "$SPOKE_PROFILE" iam delete-role --role-name "acme-vela-spoke-$spoke"
done
```

Remove the `acme-vela-spoke-prod-us-east-1` entry from the `aws-auth` ConfigMap of `prod-us-east-1` with `kubectl edit`, the same way you added it. Uninstalling the provider removes its registration Secret, which its Deployment owns. Nothing owns the Lease, which is why it needs its own delete. The authentication mode of `prod-eu-west-1` stays `API_AND_CONFIG_MAP`, because that change cannot be undone.

## Current limits

* EKS does not rotate a cluster's CA, so the gateway's CA retention, which keeps an old CA trusted after a new one appears, does not come into play on EKS.
* The provider's allowlist is read at start-up. To change `allowedRoles`, run a `helm upgrade`, which restarts the provider pods.
* `status.cloud` is read once per describe interval, which is at least a minute for a `SpokeCluster`, so a short EKS control plane update that finishes in between does not show as `Updating`.

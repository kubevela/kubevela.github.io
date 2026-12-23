---
title: Dedicated Nodes
---

By default KubeVela's pods run on any node in the hub cluster, beside your teams' workloads. This page gives them nodes of their own, and stops other pods getting onto those nodes. It needs Kubernetes 1.30 or later, for ValidatingAdmissionPolicy, and KubeVela 1.12 with `legacy.crossNamespaceWrites` at its default, `off`: that is what limits what Applications in other namespaces can write to `vela-system`. It was tested with the `vela-core` 1.12.0 chart on Kubernetes 1.36.

## Why it matters

Someone with root on a node, for example after breaking out of a container, can read the ServiceAccount token of every pod running there. On the hub, two pods are worth more than the rest:

| Pod | What its token can do |
| --- | --- |
| vela-core | Everything: the chart binds it to `cluster-admin` unless `authentication.enabled` is `true` |
| cluster-gateway | It runs with vela-core's ServiceAccount, and reads the stored credentials of every managed cluster |

A node cannot ask the API server for the Secrets of pods it does not run, so a takeover of one node is mostly a takeover of what runs on it. Keep KubeVela off the nodes that run team workloads, and a breakout there finds neither token.

The setup has four parts, and each covers a gap the others leave:

| Part | What it does |
| --- | --- |
| Label and `nodeSelector` | Keeps KubeVela's pods on its own nodes |
| Taint and toleration | Keeps other pods off them |
| Admission policies | Stop other pods asking for the toleration |
| Pod Security levels | Make a breakout harder on the other nodes |

## Set up the nodes

Use at least two nodes, so KubeVela can move when one is drained. Label and taint each one:

```shell
kubectl label node <node> node-restriction.kubernetes.io/kubevela=true
kubectl taint node <node> platform.example.com/kubevela=true:NoExecute
```

- **The label prefix matters.** With the `NodeRestriction` admission plugin on, a node's own credentials cannot set labels under `node-restriction.kubernetes.io/`. With any other prefix, a node that has been taken over can label itself and attract KubeVela's pods. Check that your cluster has the plugin on; kubeadm turns it on by default.
- **`NoExecute` evicts as well as blocks.** A pod that sets `spec.nodeName` skips the scheduler, so a `NoSchedule` taint does not stop it. `NoExecute` evicts it. The taint also evicts pods already on the node that do not tolerate it, so start with empty nodes.

On a managed Kubernetes service, set the taint in the node pool's own configuration, so that replacement nodes come with it. Some services refuse labels under `node-restriction.kubernetes.io/` there, and you then need to label new nodes with an administrator's credentials.

Then point the chart at the nodes:

```yaml title="dedicated-nodes.yaml"
nodeSelector:
  node-restriction.kubernetes.io/kubevela: "true"
tolerations:
  - key: platform.example.com/kubevela
    operator: Exists
    effect: NoExecute
```

Use the chart version you already run (`helm list -n vela-system` shows it), so that this only moves the pods. Do a KubeVela upgrade separately.

```shell
helm upgrade kubevela kubevela/vela-core --version <installed version> -n vela-system --reuse-values -f dedicated-nodes.yaml --wait
kubectl get pods -n vela-system -o wide
```

Both values apply to vela-core, cluster-gateway and the Job that installs the built-in definitions, which runs with vela-core's ServiceAccount. You need the two together: a toleration only permits a pod onto the nodes, and the selector is what sends it there.

Other controllers with wide permissions, such as Flux, cert-manager and VelaUX, are worth the same treatment. Installing them as addons does not give their pods the selector or the toleration: set those through each addon's own parameters where it has them.

## Refuse pods that ask for these nodes

A taint only stops pods that do not tolerate it, and anyone who can create a pod can add a toleration. On KubeVela that includes anyone who can write an Application, for example with the `affinity` trait. Two ValidatingAdmissionPolicies close that.

### Pods in team namespaces

This policy refuses a pod that tolerates the KubeVela taint, tolerates every taint, or names its node:

```yaml title="kubevela-nodes.yaml"
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicy
metadata:
  name: kubevela-nodes
spec:
  failurePolicy: Fail
  matchConstraints:
    resourceRules:
      - apiGroups: [""]
        apiVersions: ["v1"]
        operations: ["CREATE", "UPDATE"]
        resources: ["pods"]
  variables:
    - name: tolerations
      expression: "object.spec.?tolerations.orValue([])"
    - name: tolerationsChanged
      expression: "request.operation == 'CREATE' || variables.tolerations != oldObject.spec.?tolerations.orValue([])"
  validations:
    - expression: >-
        !variables.tolerationsChanged || variables.tolerations.all(t,
        t.?key.orValue('') != '' && t.key != 'platform.example.com/kubevela')
      message: >-
        This pod tolerates the taint on the KubeVela nodes. Remove the platform.example.com/kubevela
        toleration, and give any toleration with no key the key it is meant for.
    - expression: "request.operation != 'CREATE' || object.spec.?nodeName.orValue('') == ''"
      message: "Pods in this namespace may not set spec.nodeName. Use nodeSelector or affinity."
---
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicyBinding
metadata:
  name: kubevela-nodes
spec:
  policyName: kubevela-nodes
  validationActions: [Deny]
  matchResources:
    namespaceSelector:
      matchExpressions:
        - key: kubernetes.io/metadata.name
          operator: NotIn
          values: [vela-system, kube-system]
```

Kubernetes adds some tolerations to every pod, each with its own key, and the policy allows those. An update is only checked when it changes the tolerations, so pods that were running before you added the policy can still be updated.

`kubectl debug node/<node>` names its node, so with the policy in place it has to run in an exempt namespace.

### Exempt namespaces

`kube-system` is exempt above because network, storage and other node agents run there and have to tolerate every taint. The exemption needs a second policy. While authentication is off, an Application in any namespace can use `k8s-objects` or `helmchart` to place a DaemonSet in `kube-system`, and that DaemonSet would run on the KubeVela nodes.

This policy lets vela-core write to `kube-system` only for Applications in `vela-system`, such as addons:

```yaml title="kubevela-node-agent-namespaces.yaml"
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicy
metadata:
  name: kubevela-node-agent-namespaces
spec:
  failurePolicy: Fail
  matchConstraints:
    resourceRules:
      - apiGroups: ["*"]
        apiVersions: ["*"]
        operations: ["CREATE", "UPDATE"]
        resources: ["*"]
        scope: Namespaced
  matchConditions:
    - name: from-vela-core
      expression: "request.userInfo.username == 'system:serviceaccount:vela-system:kubevela-vela-core'"
  variables:
    - name: owner
      expression: "object.metadata.?labels[?'app.oam.dev/namespace'].orValue('')"
    - name: released
      expression: >-
        request.operation == 'UPDATE' && variables.owner == '' &&
        oldObject.metadata.?labels[?'app.oam.dev/namespace'].orValue('') == 'vela-system'
  validations:
    - expression: "variables.owner == 'vela-system' || variables.released"
      message: "Only Applications in vela-system may write to this namespace."
---
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicyBinding
metadata:
  name: kubevela-node-agent-namespaces
spec:
  policyName: kubevela-node-agent-namespaces
  validationActions: [Deny]
  matchResources:
    namespaceSelector:
      matchExpressions:
        - key: kubernetes.io/metadata.name
          operator: In
          values: [kube-system]
```

- `system:serviceaccount:vela-system:kubevela-vela-core` is vela-core's ServiceAccount for a Helm release named `kubevela`. Check yours with `kubectl get deploy -n vela-system -o custom-columns=NAME:.metadata.name,SA:.spec.template.spec.serviceAccountName`.
- vela-core sets `app.oam.dev/namespace` itself, over any value in the Application.
- `released` lets KubeVela strip its labels when an Application is deleted and its resources are kept. Without it, KubeVela retries that delete every few minutes and is refused each time, so the Application stays.
- If node agents run in other namespaces, for example `monitoring`, add each one to both lists: `NotIn` in the first binding and `In` in the second.

`vela-system` is exempt because KubeVela's own pods need the toleration. Applications there are not confined, so anyone who can create an Application or a pod in `vela-system` can use these nodes. Give that access to platform administrators only.

KubeVela limits what an Application in another namespace can do here:

- **Writing to `vela-system`** is refused, except for the kinds a system definition allows. The `addon` and `crate` component types allow `Application`, so where `featureGates.enableAddonComponent` or `featureGates.enableCrateComponent` is on (both are off by default), a team can install an addon or a crate, and the Application it creates in `vela-system` is not confined. Leave them off, or treat whoever can use those types as able to reach these nodes.
- **Changing these policies, or a Namespace's labels,** is refused unless an administrator has allowed those kinds on its Namespace.

Both depend on the chart's `legacy` settings: `legacy.crossNamespaceWrites` for the first and `legacy.clusterScopedWrites` for the second. Set to `audit` or `on`, they let the writes through. Check that neither is set with `helm get values kubevela -n vela-system`. See [Applications outside vela-system](../auth/tenant-isolation.md#applications-outside-vela-system).

:::note
With [authentication](../auth/advance.md) on, vela-core writes as the Application's user, so the second policy does not match and the user's RBAC decides instead. Make sure that team users cannot create workloads in the exempt namespaces.
:::

### Where a refusal shows

| Refused object | Where to look |
| --- | --- |
| A pod from a Deployment, Job or other controller | Events on the ReplicaSet or Job: `kubectl get events -n <namespace>`. The Application only shows as unhealthy, for example `Ready:0/1`. |
| Anything the Application writes itself, such as a DaemonSet in `kube-system` | The Application's workflow step: `vela status <app> -n <namespace>` |

To see what the policies would refuse before turning them on, set `validationActions: [Warn, Audit]` in the bindings.

## Make a breakout harder

Dedicated nodes limit what a breakout reaches. Pod Security levels make one less likely. `baseline` refuses privileged containers, host namespaces and `hostPath` volumes:

```shell
kubectl label namespace <namespace> pod-security.kubernetes.io/enforce=baseline
```

This works whether or not authentication is on, since the API server checks the pod itself and not who created it. `restricted` is stricter, and also refuses containers that are not set to run as non-root. For code you do not trust, a sandboxed runtime such as gVisor or Kata Containers, set through a RuntimeClass, puts another boundary between the container and the node.

## What this does not cover

- **A takeover of a KubeVela node.** Its tokens are still there. Turning on [authentication](../auth/advance.md) takes `cluster-admin` away from vela-core, though it can still impersonate users.
- **A takeover of a control plane node.** Root there controls the whole cluster. Keep the control plane's own taint, and do not run team workloads on those nodes.
- **DaemonSets.** Their pods run on every node, team nodes included. Check what your network and storage agents' ServiceAccounts can do, since a breakout on a team node finds those tokens.
- **Vulnerabilities in KubeVela itself,** or anyone who already has administrator rights on the hub.
- **Managed clusters.** These steps are for the hub. The policies do not apply on the clusters it deploys to.

## If a node is taken over

1. Cordon the node to stop new pods landing on it, then isolate it from the network.
2. Force delete its pods, then delete the Node. The tokens Kubernetes mounts into pods stop working once the pod is gone from the API server.
3. Rotate every Secret its pods used. That includes Secrets of type `kubernetes.io/service-account-token`: those tokens have no expiry date, and keep working after the pod is gone. Delete the Secret to revoke one.
4. If it ran vela-core or cluster-gateway, treat the hub and every managed cluster as exposed. Rotate the credential stored for each managed cluster, on that cluster as well as on the hub, and look for RBAC, webhooks and workloads you do not recognise.

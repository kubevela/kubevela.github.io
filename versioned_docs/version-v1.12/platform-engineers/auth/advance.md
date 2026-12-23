---
title: Underlying Mechanism
---

import ImpersonationArch from '@site/src/components/ImpersonationArch';

KubeVela introduces Authentication & Authorization for application delivery and management from v1.4. This article will deep dives in the underlying mechanism and demonstrates how it works.

:::caution
By default vela-core runs as `cluster-admin`, so anyone who can create an Application can create anything in any cluster KubeVela manages. Turn on `authentication.enabled` to apply each Application with its submitter's permissions.
:::

> This underlying mechanism mainly focuses on the KubeVela application. VelaUX builds additional authentication and authorization layer on top of it.

> This article discusses the KubeVela Authentication & Authorization in a relatively wide range, including the design, implementation and advanced usage. Reading through all of them and comprehend the materials are not required to use it.

## Background Knowledge

KubeVela Authentication & Authorization mechanism is coherent with the native Kubernetes [Authentication mechanism](https://kubernetes.io/docs/reference/access-authn-authz/authentication/) and [RBAC Authorization mechanism](https://kubernetes.io/docs/reference/access-authn-authz/rbac/). KubeVela developers and operators can directly reuse the identity and access control from the underlying Kubernetes system without the need of learning or setting up new configurations.

To fully understand the working mechanism of KubeVela Authentication and Authorization, learning basic Kubernetes concepts would be helpful.

### Identity

KubeVela mainly works on two types of identity, one is the User/Groups and the other one is the ServiceAccount.

Usually, User/Groups information are embedded in the X.509 Certificates, where CN (Common Name) and O (Organization) in the Certificate indicate User and Groups [respectively](https://kubernetes.io/docs/reference/access-authn-authz/authentication/#x509-client-certs).

On the other hand, ServiceAccount is usually indicated by the Bearer Token of your KubeConfig, different from the X.509 Certificate. The ServiceAccount identity requires a real entity in Kubernetes cluster while User/Groups do not need that.

If you want to use the ServiceAccount identity in KubeVela applications, you need to create the ServiceAccount in Kubernetes first. But to use the User/Groups, you only need a proper X.509 Certificate based KubeConfig carrying the User/Groups fields (which you can generate by OpenSSL or Vela CLI). 

For the most time, when you setup your own Kubernetes cluster through either tools like KinD/Minikube/K3s or cloud providers like EKS(Amazon) / ACK (Alibaba) / GKE (Google), you will get a KubeConfig based on X.509 Certificate which embeds User/Groups like `system:admin`, `kuberetes-amdin`, `system:users`, `system:masters`, etc. They will be bound to the `cluster-admin` ClusterRole which gives you the full privileges to manage your Kubernetes cluster.

### Privileges

The access control for identity in KubeVela application is totally based on the native Kubernetes RBAC (Role-Based Access Control) mechanism. That means the RoleBinding/ClusterRoleBinding entities define what the identities can & cannot do. You could use either native ways such as using `kubectl` to apply YAML files or using Vela CLI to bind pre-defined privileges to identities.

No matter which way you use, the source of truth is always the Kubernetes objects, including Roles, RoleBindings, ClusterRoles and ClusterRoleBindings, depending on the scope of the privileges. KubeVela does not introduce any additional privilege objects. So there is no consistency problem between KubeVela and the backing Kubernetes.

## Managing through Vela CLI

In KubeVela, Vela CLI provides a series of convenient commands to help you manage these identities and their privileges.

### Generating KubeConfig

If you ever tried to generate your own KubeConfig using OpenSSL or based on existing ServiceAccount, you will find the process is a bit complex and hard to remember. You can write shell scripts to automate the process but if you do not have that script yet, you can try the Vela CLI commands.

The `vela auth gen-kubeconfig` command can generate X.509 based KubeConfig or ServiceAccount token based KubeConfig.
```bash
# This will generate a kubeconfig for user `new-user`
$ vela auth gen-kubeconfig --user new-user

# This will generate a kubeconfig for user `new-user` in group `kubevela:developer` and `my-org:my-team`
$ vela auth gen-kubeconfig --user new-user --group kubevela:developer --group my-org:my-team

# This will generate a kubeconfig for the ServiceAccount default in demo namespace
$ vela auth gen-kubeconfig --serviceaccount default -n demo
```

For the X.509 based KubeConfig, the command will generate a pair of RSA Public Key and Private Key first, and create a CSR (CertificateSigningRequest) in the Kubernetes. The CSR carries a subject that uses the Kubernetes User as the Common Name and the Kubernetes Groups as the Organizations. After the CSR is created, the Vela CLI command will approve it automatically and the signed certificate in the CSR will then be extracted into the newly generated KubeConfig. Finally, you will get a new KubeConfig that will be properly recognized by your Kubernetes.

For the ServiceAccount based KubeConfig, the command embeds a token of that ServiceAccount, which must exist first. It goes through the Secrets the ServiceAccount lists in `secrets`, in order, and uses the first that is its own token Secret: type `kubernetes.io/service-account-token`, in the ServiceAccount's namespace, annotated with its name (and its UID, when the annotation is there). It skips, with a note, a Secret that does not exist, is not a token Secret (an image-pull Secret, or an `Opaque` Secret with a `token` key) or holds no token yet. It stops with an error on a token Secret in another namespace, without the ServiceAccount name annotation, or naming another ServiceAccount or UID, telling you to remove it from the ServiceAccount's `secrets` or use `kubectl create token` instead. When no listed Secret is usable, it requests a token from the TokenRequest API, which needs `create` on `serviceaccounts/token` and `get` on the `kube-root-ca.crt` ConfigMap.

KubeVela recommends you to use the User/Groups based KubeConfig, since this method will not bother you creating or recycling ServiceAccount objects.

### Listing Privileges

In Kubernetes, if you want to know the privileges somebody has, you need to go through the RoleBindings/ClusterRoleBindings and find out all Roles/ClusterRoles that bound to it. Then you need to check all these role objects and see the privileges inside. This laborious process is more painful in KubeVela, since KubeVela supports multi-clusters which means the same work has to be done repeatedly.

Fortunately for KubeVela users, to alleviate the burden of looping over all the related role/rolebinding objects, Vela CLI provides `vela auth list-privileges` command to help you inspect privileges across multi-clusters. All you need is to give `--cluster` args. With this command, you can not only check the privileges of a single User or ServiceAccount, it is also possible to detect the identity in your KubeConfig and show the related privileges to the KubeConfig as well.

```bash
# This will show all the privileges User alice has
$ vela auth list-privileges --user alice
  
# This will show all the privielges Group org:dev-team has
$ vela auth list-privileges --group org:dev-team
  
# This will show all the privileges User alice has in two managed clusters
$ vela auth list-privileges --user alice --cluster managedcluster1,managedcluster2
 
# This will show all the privileges ServiceAccount demo/default has
$ vela auth list-privileges --serviceaccount default -n demo
  
# This will show all the privileges for the given kubeconfig
$ vela auth list-privileges --kubeconfig ./example.kubeconfig
```

The Vela CLI command will display the roles/rolebindings in the tree format, which provides a direct and transparent view for all the privileges the target identity has.

```bash
$ vela auth list-privileges --kubeconfig ~/.kube/config
User=system:admin Groups=system:masters
└── [Cluster]  local
    └── [ClusterRole]  cluster-admin
        ├── [Scope]  
        │   └── [Cluster]  (ClusterRoleBinding cluster-admin)
        └── [PolicyRules]  
            ├── APIGroups:       *
            │   Resources:       *
            │   Verb:            *
            └── NonResourceURLs: *
                Verb:            *
```

### Granting Privileges

One of the most common way for system operators to manage users is to divide the cluster resources by namespaces and assign users to their namespaces. To achieve that, system operators usually create a namespace first, and then create roles and rolebindings in the namespace for the target user. For multi-cluster scenario, this operation also need to be repeated several times. With `vela auth grant-privileges`, you can automate these operations in multi-clusters and use only one single command to grant all required privileges.

```bash
# Grant privileges for User alice in the namespace demo in managed clusetrs, create demo namespace if not exist
$ vela auth grant-privileges --user alice --for-namespace demo --for-cluster managedcluster1,managedcluster2 --create-namespace
  
# Grant cluster-scoped privileges for Group org:dev-team
$ vela auth grant-privileges --group org:dev-team
```

The `grant-privileges` command will first check the existence of the target namespace. The namespace will be created if not exists and `--create-namespace` flag is used. Then it will create a ClusterRole that allows user to do Read/Write actions to any resources in that namespace. The target identity will be bound to that ClusterRole through a RoleBinding or ClusterRoleBinding, depending on which scope would like to be granted. Finally, the whole process will be repeated in all the specified clusters.

Privileges granted with `--for-cluster` apply to the requests cluster-gateway sends to a managed cluster as the caller, so grant them to the identity actually sent: for an Application with authentication on, that is the Application's user only with `authentication.withUser` true, and otherwise `authentication.defaultUser`, with the admitted groups. The requests sent as the caller are those of users in the group `kubevela:client` (the kubeconfigs `vela auth gen-kubeconfig` generates for a user, and VelaUX CloudShell), and all requests when authentication is on, except VelaUX's own requests in the group `kubevela:ux`, which use the cluster's stored credential. With `multicluster.clusterGateway.clientGroupIdentityPenetration=false` and authentication off, `kubevela:client` users reach managed clusters with each cluster's stored credential instead, and these grants do not limit them. Join each managed cluster with a credential that may impersonate `users`, `groups` and `userextras/*`, as the admin kubeconfig usually given to `vela cluster join` can. Upgrading from v1.11: see [User kubeconfigs on managed clusters](../../upgrade-guides/v1.12/index.md#cluster-gateway-client-identity).

Sometimes, you might want to grant readonly access to user. In this case, you need to use the `--readonly` flag.

```bash
# Grant read privileges for ServiceAccount observer in test namespace
$ vela auth grant-privileges --serviceaccount observer -n test --for-namespace test --readonly
```

Notice that Vela CLI only provides coarse-grained privileges management. If you would like to manage fine-grained privileges such as grant specific resource privileges, you can refer to the native Kubernetes RBAC managements. KubeVela also provides `vela kube apply --cluster` command to help you propagate your YAML object files into multi-clusters.

> Vela CLI does not provide commands for revoking privileges by now. If you need to revoke privileges, you can edit the corresponding RoleBindings/ClusterRoleBindings and remove the bound identity from them. If you just want to delete those bindings, you could use `vela kube delete --cluster` to delete in multi-clusters quickly.


## Diving into the Application

When Application Authentication is enabled in KubeVela, applications will not use KubeVela Controller's privileges to dispatch resources anymore. Instead, it will use the privileges of the identity who created it, or who last changed its spec, a label or an annotation (see [Bind Identity to Application](#bind-identity-to-application)). It will prevent users to escalate their privileges through creating applications that manage resources outside their own privileges.

<ImpersonationArch />

The whole implementation process is based on the Kubernetes [impersonation mechanism](https://kubernetes.io/docs/reference/access-authn-authz/authentication/#user-impersonation).

### Bind Identity to Application

When users create requests for applications (such as creating a new application or modifying existing applications), the mutating request will be firstly handled by Application MutatingAdmissionWebhook in KubeVela. The webhook will extract the UserInfo from the request and record it in the Application annotations `app.oam.dev/username`, `app.oam.dev/group` and `app.oam.dev/service-account-name`. Identity annotations an author writes by hand are discarded.

- **Which writes record an identity.** A create records the requester. An update records the requester when it changes the spec, a label or an annotation. An update that changes only other metadata (finalizers, owner references, managed fields), such as a controller adding a finalizer, keeps the identity already recorded.
- **The webhook is required.** Authentication works only through this webhook, so vela-core does not start with the `AuthenticateApplication` feature gate on and `--use-webhook` off, or with `--webhook-failure-policy=Ignore`, and the chart refuses to render `authentication.enabled: true` with `admissionWebhooks.enabled: false`, or with `admissionWebhooks.failurePolicy: Ignore` while vela-core manages the webhook certificate. Worker shards, which serve no webhook, are exempt. With authentication on, the chart renders the Application mutating webhook with `failurePolicy: Fail` whatever `admissionWebhooks.failurePolicy` says, so no Application is admitted unrecorded while vela-core is down: run two or more replicas.
- **Groups are filtered twice.** The webhook records only the groups that match the [group pattern](#partial-identity-impersonation), and the controller applies the pattern again when it reads them, so a group recorded under an older, wider pattern is not used. Each group is trimmed of surrounding spaces.
- **Policies cannot change the identity.** Where they run (Application-scoped policies need the `EnableApplicationScopedPolicies` feature gate, and global ones also `EnableGlobalPolicies`), the output of an Application-scoped or global policy may not set or remove the three identity annotations. The controller drops those keys, applies the rest of the policy's output, and records a `PolicyOutputIgnored` Warning event naming them. See [Application-scoped policies](../policy/application-scoped-policy.md).
- **Optionally, the identity is signed.** See [Application identity signatures](#application-identity-signatures).

> Theoretically, if the user has the privileges to impersonate as other users, it could create applications through `kubectl apply --as=other-user`. The identity will first be handled by the kube-apiserver, where impersonation will be handled. Then the application webhook will receive the impersonated request from the kube-apiserver as the user `other-user`. At this time, the application will be bound to `other-user` instead of the original one. This can be useful when admin users want to debug/test as other users.

### Impersonate as bound Identity

When handling resources, KubeVela controller will send requests with impersonation header targeting at the bound identity, which means the kube-apiserver will process those resource requests using the impersonated identity. As for the single cluster scenario, the request will be handled properly by now.

For the multi-cluster scenario, the process is more complex. After the request is impersonated in the kube-apiserver of the control plane, it will be redirected to the cluster-gateway service.

The cluster-gateway service will then put the identity of the request (which carries the impersonated identity from the kube-apiserver, in other word, the original user) in the impersonation header again. The request from cluster-gateway to the kube-apiserver in the managed cluster will use the registered identity which is used when joining that managed cluster (this is usually an admin identity in managed cluster). Finally the request will be impersonated and handled in the managed cluster kube-apiserver properly. 

### Identity Flow

The whole process is shown in the following figure in detail.

```mermaid
%%{init:{"theme":""}}%%
sequenceDiagram
    actor alice
    participant kas as control plane<br><br>kube-apiserver
    participant wh as control plane<br><br>kubevela webhook
    participant ctrl as control plane<br><br>kubevela controller
    participant cg as control plane<br><br>cluster gateway
    participant mkas as managed cluster<br><br>kube-apiserver
    alice->>kas: 1. create/update <br><br> application
    kas->>wh: 2. calling webhook
    wh->>kas: 3. webhook extract <br><br> identity, write <br><br> it in application
    kas-->>ctrl: 4. notify ctrl to handle
    ctrl->>kas: 5. act as controller to <br><br> impersonate as alice <br><br> (read from application) <br><br> and apply resources
    kas-->>kas: 6. controller <br><br> impersonate as alice
    kas->>cg: 7. act as alice to <br><br> apply resources <br><br> in managed cluster
    cg->>mkas: 8. act as <br><br> managed cluster <br><br> registered identity <br><br> and impersonate  <br><br> as alice and <br><br> apply resources
    mkas-->>mkas: 9. managed cluster <br><br> registered identity <br><br> impersonate as alice
    mkas->>mkas: 10. act as alice <br><br> and handle apply <br><br> resources request
```

## Application identity signatures {#application-identity-signatures}

The controller acts as the identity an Application records. With authentication on, the webhook also signs that identity, so the controller can tell an identity the webhook recorded from one written another way (an Application restored from a backup, written while the webhook was not called, or changed by a client that bypasses it).

- **What is signed.** Each vela-core process makes an Ed25519 key pair when it starts. The webhook writes the annotation `app.oam.dev/identity-signature`, covering the Application's namespace and name, the identity annotations and a digest of its spec, and on an update its UID. A create has no UID yet, so its signature covers the time of signing, which must be within two minutes of the creation time; the leader then signs it again bound to the UID. Other labels and annotations are not covered, since vela-core writes them with its own account.
- **Where the keys are.** vela-core publishes the public keys in the ConfigMap `vela-core-identity-keys` in its namespace, and every replica verifies against all of them. A restart makes a new key; the leader signs Applications again with it and drops keys nothing uses. vela-core creates the ConfigMap at start-up, so `helm uninstall` leaves it behind: delete it by hand after an uninstall.
- **Who may write the keys.** With `authentication.protectIdentityKeys` (default `true`), the chart adds a ValidatingAdmissionPolicy that lets only vela-core's ServiceAccount write that ConfigMap. The policy needs Kubernetes 1.30 or later; on an older cluster, set it to `false` and make sure only vela-core can write ConfigMaps in its namespace.
- **Verification is off by default.** `authentication.verifyIdentity` (the `VerifyApplicationIdentity` feature gate, Alpha) makes the controller act as an Application's identity only when its signature verifies. An Application without a valid signature runs as `authentication.defaultUser`, and the controller removes the signature from it.
- **Turning it on.** An Application nobody has written since signing began has no signature. Before you turn verification on, write each such Application again (any change to its spec, a label or an annotation), and watch the metric `kubevela_application_identity_unverified`, which counts the Applications whose identity the controller would not act as. Only the leader sets it, so read `max(kubevela_application_identity_unverified)` across the vela-core pods. Turn verification on when it reads 0.
- **GitOps.** With `authentication.verifyIdentity=true`, rendering the chart without a cluster needs `--api-versions admissionregistration.k8s.io/v1/ValidatingAdmissionPolicy`, or `authentication.protectIdentityKeys=false`.
- **What it does not cover.** A new Application with the same name, spec and identity as one created less than two minutes before; labels and annotations other than the identity ones; and a write by anyone who holds vela-core's own credentials.

The chart also gives the Application mutating webhook `reinvocationPolicy: IfNeeded`, so it signs again when a later webhook changes the spec.

Upgrading from v1.11: see [Authentication](../../upgrade-guides/v1.12/index.md#authentication) in the upgrade guide.

## Discussion

### Limited Controller Access

When application authentication is enabled in KubeVela, the privileges of KubeVela controller are also restricted. Without it, the chart binds the controller's ServiceAccount to the `cluster-admin` ClusterRole, as the caution at the top of this page says.

After the application authentication is enabled, the privileges of the KubeVela controller is also reducted. Since all the resource dispatch action will use the identity of the application, the KubeVela controller only needs the privileges to impersonate as the specified ideneity. Apart from that, there are still some other privileges that are required for KubeVela controller to manage system-level resources, like ResourceTracker.

In detail, for different operations of KubeVela application controller, some are impersonated and some are not. For example, the privileges such as accessing all the ResourceTrackers can be overlarge for ordinary users to have, so usually we do not give that privilege to users and keep this privilege to be limited for the controller. Below is a list of operations and whether they are impersonated.

- Reading X-Definitions for Rendering: Not Impersonated 
- Reading Kubernetes Objects for Reference: Impersonated
- Reading the live workload that traits receive as `context.output`, and the health and status reads around PostDispatch traits: Impersonated, and only for an object the Application's ResourceTracker records for that component and its read-only, take-over and shared-resource policies accept. A user who may not `get` the workload gets no `context.output`, and the Application reports why.
- Dispatching and Managing Resources (Create/Update/Delete): Impersonated
- StateKeeping and Recycling Resources: Impersonated
- Collecting Resources Health Status: Impersonated
- Creating and Recycling ComponentRevisions: Impersonated
- Creating and Recycling ApplicationRevisions: Not Impersonated
- Creating, Updating and Recycling ResourceTrackers: Not Impersonated

The not impersonated operations will still use the controller's identity, while the impersonated ones will use the bound identity in each Application.

So a user who may create Applications can't use them to reach objects their own RBAC denies, but the controller still reads every definition and writes every ResourceTracker for them.

### Identity Penetration

The multi-cluster application impersonation in KubeVela relies on the ClientIdentityPeneration in ClusterGateway. With this feature, ClusterGateway will always extract the identity from the incoming request and put it in the impersonation header on the request that is redirected to the managed cluster. With authentication off, cluster-gateway does the same for callers in the group `kubevela:client` only, while `multicluster.clusterGateway.clientGroupIdentityPenetration` is on (the default).

This can not only help KubeVela application to reuse the same identity across clusters, but also prevents any unauthorizationed access to managed clusters through ClusterGateway and secures the managed cluster access on the control plane.

However, there are limitations for this feature that identity used across multi-clusters must be consistent. For example, you cannot let the KubeVela application to act as alice in the cluster-1 but act as bob in cluster-2. That will require identity exchange or projection, which is supported in neither ClusterGateway nor KubeVela controller by now.

### Partial Identity Impersonation

KubeVela can hold back part of the identity from the impersonation header. You control it through the controller's flags, or the Helm values that set them. The flags and the chart have different defaults for `withUser`.

| Controller Flags             | Helm Values                  | Type    | Flag default       | Chart default      | Explanation |
|------------------------------|------------------------------|---------|--------------------|--------------------|-------------|
| authentication-with-user     | .authentication.withUser     | boolean | false              | true               | If this flag is set to false, the User field in the identity will not be passed in the impersonation. Only selected groups will be passed. In the cases that managed clusters and the control plane are operated by different people, the control plane operator might not want to let the managed cluster knows the projection relationship between its Users and Groups. |
| authentication-default-user  | .authentication.defaultUser  | string  | kubevela:vela-core | kubevela:vela-core | If User field in the identity is not used for the impersonation, this field will be used for impersonated user as alternative. |
| authentication-group-pattern | .authentication.groupPattern | string  | kubevela:*         | kubevela:*         | This field defines the pattern of groups that will be passed in the impersonation header from the identity. This will help the control plane operator to limit which groups should be passed into the request to the managed cluster. `*` matches any text, and the pattern matches anywhere in a group, not the whole group: `kubevela:*` also admits `oidc:kubevela:devs`. The webhook applies it when it records the groups and the controller again when it reads them, so with sharding every shard needs the master's value. The webhook also leaves out a group with a comma in it, or spaces around it, since it would read back as other groups. A pattern that does not compile stops vela-core at start-up. |

In brief, if you have the lowest requirements to the transparency of your identity information (for example the hub cluster and managed clusters are operated by the same team), you can set `--authentication-with-user=true` and `--authentication-group-pattern=*`. The flag defaults are the most opaque options: no User, and only groups matching `kubevela:*`. The Helm chart sets `withUser: true`, so a chart install passes the User through unless you set `authentication.withUser=false`. The chart passes these three flags only when `authentication.enabled` is true.

### Access Resources with Limited Privileges

Some resources in KubeVela are data sensitive. For example, the ResourceTracker object in KubeVela records all the objects that are dispatched in the application. The secrets that records the managed clusters contain the credential information for accessing. Usually, the system operator may not want to expose all these information to ordinary users.

[vela-prism](https://github.com/kubevela/prism) is a project that aims to solve this problem. Install it as the [Prism install page](/prism/getting-started/install) shows.

The vela-prism provides alternative access to the data sensitive objects like ResourceTrackers and Cluster Secrets.

The [Prism](/prism/getting-started/introduction) section has the full RBAC patterns and worked examples.

![vela-prism](https://raw.githubusercontent.com/kubevela/prism/master/hack/prism-arch.jpg)

The original ResourceTracker in KubeVela is a cluster-scoped resource which records all the applied resources of the application and tracks them during application updating and recycling. 

Allowing user to access cluster-scoped ResourceTrackers can be dangerous, since users will have privileges to read objects dispatched by other users' applications. The ApplicationResourceTracker, served by vela-prism, provides a namespaced-scoped access to the ResourceTracker object, which means access can be restricted by namespaces. One of the benefit of using vela-prism is that you could run `vela status <appname> -n <namespace> --tree --detail` to see the details of applied resources, even with limited privileges.

The vela-cluster object similarly provides an alternative access to the cluster secret. It removed the sensitive credential fields which allows users to see what managed clusters are joined, without knowing the credentials to access them. You can run `kubectl get vela-clusters` after installing vela-prism, you could get all the joined clusters the same as `vela cluster list` (which needs the privileges of accessing cluster secret directly).

### Design Principles

The overall design of the KubeVela's authentication & authorization in controllers follows the principles of reusing and being coherent to the native Kubernetes mechanism. KubeVela do not do extra authentication by itself since that will increase the learning burden of KubeVela users. Instead, by leveraing the impersonation mechanism, KubeVela controller defers the admission check to Kubernetes api-server, and so does the cluster-gateway.

The authentication & authorization in VelaUX, on the other hand, focus more on the admission checks of upper layer entities, like Projects or Targets. It reuses the underlying admission check for Applications and their resources.

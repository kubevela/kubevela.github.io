---
title: vela debug
---

Debug running application.

### Synopsis

Debug running application with debug policy. The --legacy-* render flags apply to Applications rendered without workflow steps; with steps, debug shows what the controller rendered.

```
vela debug [flags]
```

### Examples

```
vela debug <application-name>
```

### Options

```
  -e, --env string                                    specify environment name for application
  -f, --focus string                                  specify the focus value to debug, only valid for application with workflow
  -h, --help                                          help for debug
      --legacy-cluster-scoped-reads off|audit|on      Keeps kube get and list from templates, sources and workflow steps reaching cluster-scoped objects. off enforces the new rule; audit keeps the old behaviour and reports each use as a metric (kubevela_legacy_behaviour_total), a log line naming the object that relies on it (the Application, for a use in its render, workflow or dispatch) and, from the controller, a Warning Event on that object (Application admission only logs: the Application may not exist yet); on keeps the old behaviour silently. Temporary: this flag will be removed in a later release. With off, a read of a cluster-scoped object, or a list of a cluster-scoped kind, is refused; reading the Application's own Namespace object, or one whose definition.oam.dev/readable-from annotation lists it, is a namespaced read. --legacy-cross-namespace-reads does not lift this. (default off)
      --legacy-cluster-scoped-writes off|audit|on     Keeps cluster-scoped writes: by definitions installed outside the system definition namespace, and by Applications outside the system definition namespace whatever definition renders the object. off enforces the new rule; audit keeps the old behaviour and reports each use as a metric (kubevela_legacy_behaviour_total), a log line naming the object that relies on it (the Application, for a use in its render, workflow or dispatch) and, from the controller, a Warning Event on that object (Application admission only logs: the Application may not exist yet); on keeps the old behaviour silently. Temporary: this flag will be removed in a later release. With off, such an Application writes a cluster-scoped kind only when its Namespace lists the kind in the app.oam.dev/allowed-cluster-scoped-types annotation (Kind.version[.group], comma separated, no wildcard), or a system definition granted it; a tenant-tier definition never does. Applications in the system definition namespace are not confined. --legacy-cross-namespace-writes does not lift this. (default off)
      --legacy-cross-namespace-reads off|audit|on     Keeps kube get and list calls from definition templates, sources and workflow steps reaching any namespace and other clusters. Cluster-scoped objects have their own flag, --legacy-cluster-scoped-reads. off enforces the new rule; audit keeps the old behaviour and reports each use as a metric (kubevela_legacy_behaviour_total), a log line naming the object that relies on it (the Application, for a use in its render, workflow or dispatch) and, from the controller, a Warning Event on that object (Application admission only logs: the Application may not exist yet); on keeps the old behaviour silently. Temporary: this flag will be removed in a later release. With off, a read must be in the Application's namespace, or in a namespace whose definition.oam.dev/readable-from annotation lists it; Secrets are never readable across namespaces. (default off)
      --legacy-cross-namespace-writes off|audit|on    Keeps definitions installed outside the system definition namespace writing to any namespace and to other clusters, and keeps Applications outside the system definition namespace writing into it. Cluster-scoped objects have their own flag, --legacy-cluster-scoped-writes. off enforces the new rule; audit keeps the old behaviour and reports each use as a metric (kubevela_legacy_behaviour_total), a log line naming the object that relies on it (the Application, for a use in its render, workflow or dispatch) and, from the controller, a Warning Event on that object (Application admission only logs: the Application may not exist yet); on keeps the old behaviour silently. Temporary: this flag will be removed in a later release. With off, such a definition's writes must be in the Application's namespace, or in a namespace whose definition.oam.dev/writable-from annotation lists it, and never RBAC, ServiceAccount, NetworkPolicy, ResourceQuota, LimitRange or Secret objects across namespaces. Whatever definition renders an object and whatever topology or override policy places it, an Application outside the system definition namespace never writes into that namespace. Where else system definitions and the Application's topology may place objects stays governed by --allow-cross-namespace-resource. (default off)
      --legacy-platform-policy-helm off|audit|on      Keeps Application-scoped and global policies installed in the system definition namespace importing vela/helm. off enforces the new rule; audit keeps the old behaviour and reports each use as a metric (kubevela_legacy_behaviour_total), a log line naming the object that relies on it (the Application, for a use in its render, workflow or dispatch) and, from the controller, a Warning Event on that object (Application admission only logs: the Application may not exist yet); on keeps the old behaviour silently. Temporary: this flag will be removed in a later release. With off, such a policy is refused at admission and at render: its #Render installs or upgrades a Helm release on every render, with nothing to track or remove it. Deploy the chart with a helmchart component instead. (default off)
      --legacy-workload-read-providers off|audit|on   Keeps vela/kube #Get and #List and vela/velaconfig #Read callable from component, trait and default-scope policy templates; reads stay confined as --legacy-cross-namespace-reads says. off enforces the new rule; audit keeps the old behaviour and reports each use as a metric (kubevela_legacy_behaviour_total), a log line naming the object that relies on it (the Application, for a use in its render, workflow or dispatch) and, from the controller, a Warning Event on that object (Application admission only logs: the Application may not exist yet); on keeps the old behaviour silently. Temporary: this flag will be removed in a later release. Calling providers such as vela/kube from component, trait or default-scope policy templates is not recommended and has never been documented. This flag is a temporary way to keep existing definitions working while that use is removed. Workload-safe functionality for these templates will be added in a future release. (default off)
  -n, --namespace string                              specify the Kubernetes namespace to use
  -s, --step string                                   specify the step or component to debug
```

### Options inherited from parent commands

```
  -V, --verbosity Level   number for the log level verbosity
  -y, --yes               Assume yes for all user prompts
```

### SEE ALSO



#### Go Back to [CLI Commands](vela.md) Homepage.


###### Auto generated by [spf13/cobra script in KubeVela](https://github.com/kubevela/kubevela/tree/master/hack/docgen).

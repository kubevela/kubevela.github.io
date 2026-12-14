---
title: vela mcp tool reference
---

This page lists every tool that `vela mcp` serves, with its inputs and the top-level
fields of its result. Agents read the same descriptions and full JSON schemas from the
server when they connect, so this page is for people: to see what an agent can do and
what it gets back. To set the server up, see [AI agents with vela mcp](../tutorials/vela-mcp.md).

Tools come in three classes:

- **Read** tools are always registered and never change the cluster.
- **Plan** tools prepare a change without writing: they render or compare an Application, or stage an input for later calls.
- **Write** tools exist only when the server is started with `--allow-write`; without `--direct-namespace` they return YAML for a pull request instead of applying it.

| Tool | Class | Summary |
|---|---|---|
| [`get_platform_info`](#get_platform_info) | read | Report the KubeVela versions and configuration this session runs against: vela CLI version, vela-core version and health, Kubernetes server version, enabled feature gates, and any version skew. |
| [`list_definitions`](#list_definitions) | read | List the KubeVela definitions (components, traits, policies, workflow steps) available on this cluster, with their type, namespace, version, one-line description, the capability each provides and whether it is the platform default for the namespace. |
| [`describe_definition`](#describe_definition) | read | Return one KubeVela definition's parameter schema as JSON Schema, with required fields, defaults and description, plus its current revision. |
| [`list_applications`](#list_applications) | read | List KubeVela Applications with phase, health, components, workflow state and whether the recorded status is stale. |
| [`get_application`](#get_application) | read | Read one Application live: its declared components, traits, policies and workflow with secret-like values removed, plus the controller's status for every service, the conditions, applied resources and the workflow steps. |
| [`get_workflow`](#get_workflow) | read | Read an Application's workflow: declared steps, each step's phase, reason, message and timing, which steps are suspended or failed, and the exact vela command that moves it forward. |
| [`get_managed_resource`](#get_managed_resource) | read | Read the objects an Application manages, from its ResourceTrackers, with the live resource tree and health of each (Deployment, ReplicaSet, Pod and so on) in the cluster where it runs. |
| [`get_logs`](#get_logs) | read | Return a bounded, redacted tail of container logs for an Application's pods, found through its managed resources. |
| [`explain_definition`](#explain_definition) | read | Explain one KubeVela definition from its live object: what kinds its template produces, which parameters flow into which fields, its parameter schema, health and custom status rules, trait behaviour and restrictions, revision history, and how many Applications use it. |
| [`explain_application`](#explain_application) | read | Explain an Application end to end: each component with its definition, declared dependencies and data flow, recorded status per cluster, live managed resources with unhealthy descendants and pod phases, workflow state, recent events, and a list of findings ordered by severity, each citing the object it came from. |
| [`diagnose_application`](#diagnose_application) | read | Root-cause an unhealthy Application: reads family-owned resources live, a bounded number per call, and interprets their conditions by the conventions of the controller family that owns their API group — ACK (Terminal, then ReferencesResolved ahead of a possibly stale ResourceSynced, including the convergence-loop signature of a field the cloud service computes differently), Config Connector (Ready with reason UpToDate), Crossplane (Ready and Synced), and standard-conditions for any other custom resource whose status carries conditions (Ready True is ready; no Ready condition is unknown, never healthy). |
| [`list_clusters`](#list_clusters) | read | List the clusters KubeVela can deploy to, with alias, credential type, endpoint and labels. |
| [`list_addons`](#list_addons) | read | List the addons enabled on this control plane with version, registry, phase, health and the clusters they reach, read from the Applications the addons installed. |
| [`stage_definition`](#stage_definition) | plan | Parse and stage a local definition — CUE as vela def gen-module writes it for a defkit module, or a definition object as YAML — and get back a content-hash handle that dryrun_application, diff_application and diff_definition_impact accept wherever they accept inline definitions. |
| [`dryrun_application`](#dryrun_application) | plan | Render an Application document the way vela dry-run does, without saving it: every Kubernetes object each component and trait would produce, plus policy objects. |
| [`diff_application`](#diff_application) | plan | Compare an Application document with what runs: renders both, lists every resource added, modified or removed with the fields that differ, flags placement, policy, component and approval-gate changes, and classifies risk LOW, MEDIUM or HIGH with every rule that fired. |
| [`diff_definition_impact`](#diff_definition_impact) | plan | Blast radius of a definition change before vela def apply: scans the allowed namespaces for Applications using the definition, renders the first consumers found — a bounded number per call, with the result marked truncated when more exist — against the cluster's current copy and against a proposed copy supplied the way dryrun_application accepts local definitions, and returns a per-Application result: a change set and risk class when both renders succeed, an unchanged marker, or a render error. |
| [`apply_application`](#apply_application) | write | Deliver an Application after diff_application, using the token it returned for the same document. |

## The meta block

Every result carries a `meta` block that says which system the data came from and when it was read.

| Field | Type | Description |
|---|---|---|
| `featureGates` | object | vela-core feature gates set to a value other than their default. Absent gates are at their defaults; get_platform_info lists every gate set on the controller. |
| `kubernetes` | object | Kubernetes API server version per cluster name. |
| `observedAt` | string | When the data in this response was read, UTC. |
| `source` | string | live for an API server read, rendered for dry-run or diff output, cached for served data, mixed when a live read and a render, or a live read and a cache read, both contributed; the evidence or warnings say which parts are which. |
| `truncated` | boolean | True when a size or count limit cut the data; narrow the request to see the rest. |
| `velaCLI` | string | Version of the vela binary serving this session. |
| `velaCore` | string | vela-core controller version found on the cluster, or unknown. |
| `warnings` | array of string | Version skew, identity and completeness notes that apply to this response. |


## get_platform_info

Read. Always registered.

Report the KubeVela versions and configuration this session runs against: vela CLI version, vela-core version and health, Kubernetes server version, enabled feature gates, and any version skew. Call once per session before other tools so explanations match the running system. Pass the namespace the user is working in to learn how it delivers workloads today, so new work follows that practice. Before writing a definition for a cloud service, pass the provider (aws, gcp or azure; aws is the default), the service, and the kind you will emit: the result names the installed provisioner to build on with its CRD's spec schema, or says that nothing serves the service and what to install. The cloud's own controller is chosen first — ACK on AWS, Config Connector on GCP, Azure Service Operator on Azure — and when Crossplane also serves the service it is listed under also; then ask the user which one the platform builds on, or follow the one the user named.

### Input

| Field | Type | Required | Description |
|---|---|---|---|
| `kind` | string | no | Resource kind of that service, such as Table or Bucket. When set, the result includes the installed CRD's spec schema. |
| `namespace` | string | no | Namespace the user is about to work in. When set, the result reports how that namespace delivers workloads today. |
| `provider` | string | no | Cloud of the service: aws, gcp or azure. Defaults to aws. |
| `service` | string | no | Cloud service to find a provisioner for, in the cloud's own lower-case naming: dynamodb, s3 or rds on AWS, sql or storage on GCP, sql or dbforpostgresql on Azure. The cloud's own controller is chosen first, then Crossplane. |

### Result

| Field | Type | Description |
|---|---|---|
| `addons` | array of object | Enabled addons with their versions and health, as list_addons reports them. |
| `cloudProvisioners` | object | Cloud services that the installed provisioners can create on this cluster, per cloud and family, from the installed CRDs. |
| `clusterGateway` | object | Whether cluster-gateway was found and whether it forwards the caller's identity to other clusters. |
| `controller` | object | Whether the vela-core Deployment was found, with its image and ready replicas. |
| `featureGates` | object | Feature gates set on the vela-core controller's --feature-gates flag, with their values. |
| `gitRevision` | string | Git revision the vela binary was built from. |
| `kubernetes` | object | Kubernetes API server version per cluster name. |
| `meta` | object | Versions and read time for this result. See [the meta block](#the-meta-block). |
| `practice` | object | How the namespace delivers workloads today. Follow it: keep existing workloads in their form and match it for new work unless the user asks otherwise. |
| `provisioner` | object | For the service in the request: the provisioner to build on, its kinds, and the schema of the kind asked for; or why the service cannot be provisioned. |
| `servedData` | string | Where tool descriptions and risk rules come from: builtin means this vela binary. |
| `velaCLI` | string | Version of the vela binary serving this session. |
| `velaCore` | string | vela-core controller version found on the cluster, or unknown. |
| `warnings` | array of string | Version skew and other notes about this platform. |


## list_definitions

Read. Always registered.

List the KubeVela definitions (components, traits, policies, workflow steps) available on this cluster, with their type, namespace, version, one-line description, the capability each provides and whether it is the platform default for the namespace. Filter by provides to compare alternatives; when several fit and none is default, ask the user to choose.

### Input

| Field | Type | Required | Description |
|---|---|---|---|
| `namespace` | string | no | Namespace to list in addition to the system namespace. Empty lists every namespace (requires cluster-wide list permission on definitions), or the server's allowed namespaces when it is restricted. Also decides which definition is marked default. |
| `provides` | string | no | Keep definitions that provide this capability, such as postgres, to compare alternatives: those the platform labels with it, and unlabelled ones whose name or description mentions it, which matchedBy marks. |
| `type` | string | no | Limit to one definition type: component, trait, policy or workflow-step. Empty lists all four. |

### Result

| Field | Type | Description |
|---|---|---|
| `definitions` | array of object | Definitions sorted by type, namespace and name. |
| `meta` | object | Versions and read time for this result. See [the meta block](#the-meta-block). |


## describe_definition

Read. Always registered.

Return one KubeVela definition's parameter schema as JSON Schema, with required fields, defaults and description, plus its current revision. Use the returned schema as the only source of parameter names.

### Input

| Field | Type | Required | Description |
|---|---|---|---|
| `name` | string | yes | Definition name as returned by list_definitions. |
| `namespace` | string | no | Namespace to look in before the system namespace. |
| `type` | string | no | Definition type: component, trait, policy or workflow-step. When empty every type is tried in that order. |

### Result

| Field | Type | Description |
|---|---|---|
| `default` | boolean | True when this is the platform default for the namespace in the request. Use it and name the alternatives; when several fit and none is default, ask the user to choose. |
| `defaultFor` | array of string | Namespaces where the platform made this the default among definitions providing the same capability; * means every namespace. |
| `description` | string | One-line description the definition declares. |
| `example` | object | Minimal usage generated from the parameter schema, with the parameters that need a real value listed. |
| `latestRevision` | string | Name of the definition's latest DefinitionRevision. |
| `matchedBy` | string | Set by list_definitions when it filters by provides: label when the definition carries the provides label, name or description when it has no label but mentions the capability there. Confirm the latter from its description before relying on it. |
| `meta` | object | Versions and read time for this result. See [the meta block](#the-meta-block). |
| `name` | string | Name of the object this result describes. |
| `namespace` | string | Namespace of the object this result describes. |
| `parameters` | object | The definition's parameters as JSON Schema. |
| `provides` | string | Capability the platform labels this definition as providing, such as postgres. Definitions with the same value are alternatives. |
| `required` | array of string | Parameter names the definition requires. |
| `type` | string | Definition type: component, trait, policy or workflow-step. |
| `version` | string | Version the definition declares, if any. |


## list_applications

Read. Always registered.

List KubeVela Applications with phase, health, components, workflow state and whether the recorded status is stale. Namespace narrows the list; the server's namespace restriction always applies.

### Input

| Field | Type | Required | Description |
|---|---|---|---|
| `namespace` | string | no | Namespace to list. Empty lists every namespace the server allows. |

### Result

| Field | Type | Description |
|---|---|---|
| `applications` | array of object | Applications the server may read, sorted by namespace and name. |
| `meta` | object | Versions and read time for this result. See [the meta block](#the-meta-block). |


## get_application

Read. Always registered.

Read one Application live: its declared components, traits, policies and workflow with secret-like values removed, plus the controller's status for every service, the conditions, applied resources and the workflow steps. Use get_managed_resource for the live objects and get_workflow for step detail.

### Input

| Field | Type | Required | Description |
|---|---|---|---|
| `name` | string | yes | Application name. |
| `namespace` | string | yes | Application namespace. |

### Result

| Field | Type | Description |
|---|---|---|
| `annotations` | object | Application annotations. Values that embed a serialized object are dropped. |
| `components` | array of object | Components with their types. |
| `createdAt` | string | When the Application was created, UTC. |
| `endpoints` | array of object | Addresses the Application serves on, read live from the Services, Ingresses and HTTPRoutes it manages, the way vela status --endpoint reads them. Addresses reachable from outside the cluster come first. |
| `evidence` | array of string | Objects this answer was derived from. |
| `handles` | object | Exact identifiers for queries to other tools: clusters, namespace, pods, labels and the time window. Use them verbatim; do not guess label names or time ranges. |
| `healthy` | boolean | False when the phase or a workflow step failed, when no service has reported status yet, or when any service or non-pending trait is unhealthy. |
| `labels` | object | Application labels. |
| `meta` | object | Versions and read time for this result. See [the meta block](#the-meta-block). |
| `name` | string | Name of the object this result describes. |
| `namespace` | string | Namespace of the object this result describes. |
| `phase` | string | Application phase as the controller recorded it, such as running or runningWorkflow. |
| `revision` | string | Latest ApplicationRevision name. |
| `spec` | object | Declared components, traits, policies and workflow, with secret-like values removed. |
| `status` | object | Status as the controller last wrote it: services, conditions, applied resources and workflow. |
| `statusStale` | boolean | True when the controller has not observed the latest spec, so status describes an older generation. |
| `unknowns` | array of string | What could not be read, such as endpoints or resources outside the allowed namespaces. Report these as unknown rather than guessing. |
| `workflow` | object | Workflow progress: mode, phase, and whether it is suspended, terminated or finished. |


## get_workflow

Read. Always registered.

Read an Application's workflow: declared steps, each step's phase, reason, message and timing, which steps are suspended or failed, and the exact vela command that moves it forward. The server never resumes.

### Input

| Field | Type | Required | Description |
|---|---|---|---|
| `name` | string | yes | Application name. |
| `namespace` | string | yes | Application namespace. |

### Result

| Field | Type | Description |
|---|---|---|
| `application` | string | Application name. |
| `evidence` | array of string | Objects this answer was derived from. |
| `meta` | object | Versions and read time for this result. See [the meta block](#the-meta-block). |
| `namespace` | string | Namespace of the object this result describes. |
| `spec` | object | Workflow steps as the Application declares them. |
| `status` | object | Each step's recorded phase, reason, message and timing, and the vela command that moves the workflow forward. |


## get_managed_resource

Read. Always registered.

Read the objects an Application manages, from its ResourceTrackers, with the live resource tree and health of each (Deployment, ReplicaSet, Pod and so on) in the cluster where it runs. Narrow by component, cluster, kind and resourceName; a single match also returns the live object. Secrets return metadata only and objects the Application does not manage are refused. Under a namespace allowlist, children the tree finds by listing are looked for in the allowed namespaces only, so children in other namespaces are left out and not counted.

### Input

| Field | Type | Required | Description |
|---|---|---|---|
| `name` | string | yes | Application name. |
| `namespace` | string | yes | Application namespace. |
| `cluster` | string | no | Only resources in this cluster. Use local for the control plane. |
| `component` | string | no | Only resources created by this component. |
| `kind` | string | no | Only resources of this kind, for example Deployment. |
| `resourceName` | string | no | Only the resource with this name. With kind this selects one object and returns its live content. |

### Result

| Field | Type | Description |
|---|---|---|
| `application` | string | Application name. |
| `evidence` | array of string | Objects this answer was derived from. |
| `meta` | object | Versions and read time for this result. See [the meta block](#the-meta-block). |
| `namespace` | string | Namespace of the object this result describes. |
| `resources` | array of object | Managed objects with cluster, health and the live resource tree. A single match also carries the live object. |


## get_logs

Read. Always registered.

Return a bounded, redacted tail of container logs for an Application's pods, found through its managed resources. Narrow by component, cluster, pod and container; use previous for crash loops. Default 200 lines per pod, at most five pods per call.

### Input

| Field | Type | Required | Description |
|---|---|---|---|
| `name` | string | yes | Application name. |
| `namespace` | string | yes | Application namespace. |
| `cluster` | string | no | Only pods in this cluster. Use local for the control plane. |
| `component` | string | no | Only pods of this component. |
| `container` | string | no | Container name. Empty uses the first container and lists the others. |
| `pod` | string | no | One pod by name. Empty tails up to five pods. |
| `previous` | boolean | no | Read the previous container instance, for crash loops. |
| `sinceSeconds` | integer | no | Only lines newer than this many seconds. |
| `tailLines` | integer | no | Lines per pod from the end. Default 200, maximum 2000. |

### Result

| Field | Type | Description |
|---|---|---|
| `application` | string | Application name. |
| `evidence` | array of string | Objects this answer was derived from. |
| `handles` | object | Exact identifiers for the pods this call selected, their labels and the time window, for an observability server that holds older logs, metrics and traces. Use them verbatim. |
| `meta` | object | Versions and read time for this result. See [the meta block](#the-meta-block). |
| `namespace` | string | Namespace of the object this result describes. |
| `pods` | array of object | One entry per pod read, with its lines and whether they were cut. |


## explain_definition

Read. Always registered.

Explain one KubeVela definition from its live object: what kinds its template produces, which parameters flow into which fields, its parameter schema, health and custom status rules, trait behaviour and restrictions, revision history, and how many Applications use it. Static inspection; nothing is rendered or applied.

### Input

| Field | Type | Required | Description |
|---|---|---|---|
| `name` | string | yes | Definition name as returned by list_definitions. |
| `namespace` | string | no | Namespace to look in before the system namespace. |
| `type` | string | no | Definition type: component, trait, policy or workflow-step. When empty every type is tried in that order. |

### Result

| Field | Type | Description |
|---|---|---|
| `abstract` | boolean | True when the definition is abstract and is only extended, never used directly. |
| `alias` | string | Short alias the definition declares. |
| `consumers` | object | Applications that use this definition, within the namespaces the server may read. |
| `default` | boolean | True when this is the platform default for the namespace in the request. Use it and name the alternatives; when several fit and none is default, ask the user to choose. |
| `defaultFor` | array of string | Namespaces where the platform made this the default among definitions providing the same capability; * means every namespace. |
| `deprecated` | boolean | True when the definition is marked deprecated. |
| `description` | string | One-line description the definition declares. |
| `evidence` | array of string | Objects this answer was derived from. |
| `extends` | string | Definition this one extends, if any. |
| `findings` | array of object | Observations about the definition's own rules, such as a health policy that ignores the auxiliary outputs the template emits. Each cites the definition object. |
| `health` | object | Health and custom status rules, verbatim CUE. |
| `hidden` | boolean | True when the definition asks to be hidden from listings. |
| `inspectionError` | string | Set when the template could not be parsed; the schema and metadata are still valid. |
| `latestRevision` | string | Name of the definition's latest DefinitionRevision. |
| `matchedBy` | string | Set by list_definitions when it filters by provides: label when the definition carries the provides label, name or description when it has no label but mentions the capability there. Confirm the latter from its description before relying on it. |
| `meta` | object | Versions and read time for this result. See [the meta block](#the-meta-block). |
| `name` | string | Name of the object this result describes. |
| `namespace` | string | Namespace of the object this result describes. |
| `parameterUsage` | array of object | Which template fields each parameter flows into. |
| `parameters` | object | JSON Schema of the parameter block. |
| `produces` | array of object | Kinds the template emits or patches, read from the template without rendering. An entry with no kind is built by an expression and is known only at render. |
| `provides` | string | Capability the platform labels this definition as providing, such as postgres. Definitions with the same value are alternatives. |
| `required` | array of string | Top-level parameters with no default, which must be supplied. |
| `restrictedBySelector` | string | Label selector that namespaces must match to use the definition, when the platform restricts it that way. |
| `restrictedToNamespaces` | array of string | Namespaces the definition may be used in, when the platform restricts it. |
| `revisions` | array of object | DefinitionRevisions, newest first. |
| `trait` | object | For traits: the workloads and component types it applies to, what it conflicts with, and whether it restarts pods or manages the workload. |
| `type` | string | Definition type: component, trait, policy or workflow-step. |
| `version` | string | Version the definition declares, if any. |
| `workload` | object | For components: the workload type, apiVersion and kind the template declares. |


## explain_application

Read. Always registered.

Explain an Application end to end: each component with its definition, declared dependencies and data flow, recorded status per cluster, live managed resources with unhealthy descendants and pod phases, workflow state, recent events, and a list of findings ordered by severity, each citing the object it came from. Start here when asked why an application is not working.

### Input

| Field | Type | Required | Description |
|---|---|---|---|
| `name` | string | yes | Application name. |
| `namespace` | string | yes | Application namespace. |

### Result

| Field | Type | Description |
|---|---|---|
| `components` | array of object | Each component joined with its definition, status and live resources. |
| `createdAt` | string | When the Application was created, UTC. |
| `events` | array of object | Recent events on the Application or its resources, newest first. |
| `evidence` | array of string | Objects this answer was derived from. |
| `findings` | array of object | Observations ordered error, warning, info, each citing an object. |
| `handles` | object | Exact identifiers for queries to other tools: clusters, namespace, pods, labels and the time window. Use them verbatim; do not guess label names or time ranges. |
| `healthy` | boolean | False when the phase or a workflow step failed, when no service has reported status yet, or when any service or non-pending trait is unhealthy. |
| `meta` | object | Versions and read time for this result. See [the meta block](#the-meta-block). |
| `name` | string | Name of the object this result describes. |
| `namespace` | string | Namespace of the object this result describes. |
| `phase` | string | Application phase as the controller recorded it, such as running or runningWorkflow. |
| `policies` | array of object | Policies the Application declares, with their types and properties. |
| `revision` | string | Latest ApplicationRevision name. |
| `statusStale` | boolean | True when the controller has not observed the latest spec, so status describes an older generation. |
| `unknowns` | array of string | What could not be read. Report these as unknown rather than guessing. |
| `workflow` | object | Workflow state with suspended and failed steps and the next command. |


## diagnose_application

Read. Always registered.

Root-cause an unhealthy Application: reads family-owned resources live, a bounded number per call, and interprets their conditions by the conventions of the controller family that owns their API group — ACK (Terminal, then ReferencesResolved ahead of a possibly stale ResourceSynced, including the convergence-loop signature of a field the cloud service computes differently), Config Connector (Ready with reason UpToDate), Crossplane (Ready and Synced), and standard-conditions for any other custom resource whose status carries conditions (Ready True is ready; no Ready condition is unknown, never healthy). Plain Kubernetes resources, and custom resources that write no conditions, keep the resource tree's pod-corrected health; Secrets are never diagnosed and, as with every tool here, their content is never returned. Adds recent events and findings that each cite the object they came from; anything unread is named in unknowns. The resource tree defaults unknown kinds to Healthy, so use this, not explain_application alone, when a managed resource looks fine but the application is not. A family-owned resource that is not ready carries a cause when its family's condition, or for Crossplane a matching Cannot warning event, holds error text: classified by the external system's own error code, a transport or lower-camel phrase, a googleapi status, or the family's own condition type (ACK.ReferencesResolved for an unresolved ACK reference) into throttled, quota-exhausted, auth, invalid, dependency-missing, conflict or unreachable, with a single owner (application-spec, external or platform; controller is reserved) and the owning controller as a handle when this server can identify it; text no rule recognises, including an explicit code no rule names, is unclassified with no owner; a ready resource carries none. The ACK rules were exercised with a running ACK controller against an emulated endpoint; the Config Connector and Crossplane rules come from their controllers' message formats only; the standard-conditions family from cert-manager's and the Gateway API's documented conditions only. No family is verified against a cloud account.

### Input

| Field | Type | Required | Description |
|---|---|---|---|
| `name` | string | yes | Application name. |
| `namespace` | string | yes | Application namespace. |
| `component` | string | no | Only diagnose resources created by this component. |

### Result

| Field | Type | Description |
|---|---|---|
| `application` | string | Application name. |
| `events` | array of object | Recent events on the Application or its resources, newest first. |
| `evidence` | array of string | Objects this answer was derived from. |
| `findings` | array of object | Observations ordered error, warning, info, each citing an object. |
| `healthy` | boolean | True only when the controller reports the Application healthy, the managed-resource inventory was read completely, and every diagnosed resource is ready. |
| `meta` | object | Versions and read time for this result. See [the meta block](#the-meta-block). |
| `namespace` | string | Namespace of the object this result describes. |
| `nextChecks` | array of string | Where to look next when the findings are not conclusive, such as the owning controller's logs. Suggestions, not commands to run blindly. |
| `phase` | string | Application phase the controller recorded. |
| `resources` | array of object | One verdict per managed resource, from its live conditions interpreted by its provisioner's conventions. |
| `unknowns` | array of string | What could not be read. Report these as unknown rather than guessing. |


## list_clusters

Read. Always registered.

List the clusters KubeVela can deploy to, with alias, credential type, endpoint and labels. Credentials are never returned.

### Input

This tool takes no input.

### Result

| Field | Type | Description |
|---|---|---|
| `clusters` | array of object | Clusters with alias, credential type, endpoint and labels. |
| `evidence` | array of string | Objects this answer was derived from. |
| `meta` | object | Versions and read time for this result. See [the meta block](#the-meta-block). |


## list_addons

Read. Always registered.

List the addons enabled on this control plane with version, registry, phase, health and the clusters they reach, read from the Applications the addons installed. Registry catalogues are not queried.

### Input

This tool takes no input.

### Result

| Field | Type | Description |
|---|---|---|
| `addons` | array of object | Enabled addons. |
| `evidence` | array of string | Objects this answer was derived from. |
| `meta` | object | Versions and read time for this result. See [the meta block](#the-meta-block). |


## stage_definition

Plan. Always registered; prepares a change without writing: renders, compares, or stages an input for later calls.

Parse and stage a local definition — CUE as vela def gen-module writes it for a defkit module, or a definition object as YAML — and get back a content-hash handle that dryrun_application, diff_application and diff_definition_impact accept wherever they accept inline definitions. Stage once per edit and pass the handle on every later call, so the definition's text does not travel with each request; restage after any edit, since the handle names the exact content. Handles expire and the result says when. Nothing is sent to the cluster.

### Input

| Field | Type | Required | Description |
|---|---|---|---|
| `definition` | string | yes | The definition to stage, as CUE the way vela def gen-module writes it for a defkit module, or as a definition object in YAML. Validated exactly as the plan tools validate inline definitions. |

### Result

| Field | Type | Description |
|---|---|---|
| `apiVersion` | string | API version of the staged definition object. |
| `evidence` | array of string | What was parsed and staged. |
| `expiresAt` | string | When the handle stops resolving, UTC. Stage the definition again after an edit or after expiry. |
| `handle` | string | Content-hash handle the plan tools accept wherever they accept an inline definition. The same content stages to the same handle. |
| `kind` | string | Definition kind that was staged, such as ComponentDefinition. |
| `meta` | object | Versions and read time for this result. See [the meta block](#the-meta-block). |
| `name` | string | Name of the staged definition. |


## dryrun_application

Plan. Always registered; prepares a change without writing: renders, compares, or stages an input for later calls.

Render an Application document the way vela dry-run does, without saving it: every Kubernetes object each component and trait would produce, plus policy objects. Pass local definitions to render against definitions not yet on the cluster, such as the CUE vela def gen-module generates from a defkit module. Set serverCheck to have the API server validate every rendered object against the installed CRDs without storing it. Use it until the draft renders clean, then diff_application.

### Input

| Field | Type | Required | Description |
|---|---|---|---|
| `application` | string | yes | The Application as YAML or JSON, exactly as it would be applied. |
| `definitions` | array of string | no | Optional local definitions, one per entry, used instead of the cluster's copy of the same name. Each is a CUE definition as vela def gen-module writes it for a defkit module, a definition object as YAML, or a handle from stage_definition. |
| `namespace` | string | no | Namespace to render in when the document has none. The document's own namespace wins. |
| `serverCheck` | boolean | no | Also send each rendered object to the API server as a dry run with strict field validation, so it is checked against the installed CRDs and admission. Nothing is stored. Needs the CRDs installed and permission to create the objects. Acceptance means this API server accepted the request now; RBAC, admission and live state at apply time can still differ. |

### Result

| Field | Type | Description |
|---|---|---|
| `application` | string | Application name. |
| `components` | array of object | Components in the document, with their types. |
| `evidence` | array of string | What was rendered and with which definitions. |
| `findings` | array of object | Observations about the rendered objects that a render alone cannot settle, such as a workload reading a Secret another component produces without dependsOn on it. Each cites the rendered object. |
| `meta` | object | Versions and read time for this result. See [the meta block](#the-meta-block). |
| `namespace` | string | Namespace of the object this result describes. |
| `policies` | array of object | Objects rendered by policies. |
| `resources` | array of object | Every object the components and traits would create. |
| `serverCheck` | object | The API server's verdict on each rendered object, when serverCheck was requested. Acceptance means the checked API server accepted the dry-run request; it is strong evidence the shape is right, not a promise that a later apply succeeds. |


## diff_application

Plan. Always registered; prepares a change without writing: renders, compares, or stages an input for later calls.

Compare an Application document with what runs: renders both, lists every resource added, modified or removed with the fields that differ, flags placement, policy, component and approval-gate changes, and classifies risk LOW, MEDIUM or HIGH with every rule that fired. Returns a token that apply_application requires, so show this result to the user before any apply.

### Input

| Field | Type | Required | Description |
|---|---|---|---|
| `application` | string | yes | The Application as YAML or JSON, exactly as it would be applied. |
| `definitions` | array of string | no | Optional local definitions, one per entry, used instead of the cluster's copy of the same name. Each is a CUE definition as vela def gen-module writes it for a defkit module, a definition object as YAML, or a handle from stage_definition. |
| `namespace` | string | no | Namespace to render in when the document has none. The document's own namespace wins. |
| `revision` | string | no | ApplicationRevision to compare against. Empty uses the latest revision; a missing Application compares against nothing. |

### Result

| Field | Type | Description |
|---|---|---|
| `application` | string | Application name. |
| `base` | string | ApplicationRevision the document was compared with, or new when the Application does not exist. |
| `changeSet` | object | Everything that would change, computed from both renders. |
| `evidence` | array of string | Objects and renders this answer was derived from. |
| `expiresAt` | string | When the token stops being accepted, UTC. |
| `meta` | object | Versions and read time for this result. See [the meta block](#the-meta-block). |
| `namespace` | string | Namespace of the object this result describes. |
| `risk` | object | Risk class with the rules that fired. Show it to the user with the change set. |
| `token` | string | Required by apply_application. Binds this exact document to the base revision; it does not record that anyone reviewed the diff. |


## diff_definition_impact

Plan. Always registered; prepares a change without writing: renders, compares, or stages an input for later calls.

Blast radius of a definition change before vela def apply: scans the allowed namespaces for Applications using the definition, renders the first consumers found — a bounded number per call, with the result marked truncated when more exist — against the cluster's current copy and against a proposed copy supplied the way dryrun_application accepts local definitions, and returns a per-Application result: a change set and risk class when both renders succeed, an unchanged marker, or a render error. The consumer scan is bounded too and its count says when it stopped early. A consumer the proposed definition no longer renders is reported as that Application's render error and carries no risk class; that absence is blocking, not safe. With no proposed copy it lists the consumers without rendering. Nothing is applied.

### Input

| Field | Type | Required | Description |
|---|---|---|---|
| `name` | string | yes | Definition name whose change is being assessed. |
| `definition` | string | no | Optional proposed definition, as CUE the way vela def gen-module writes it, as a definition object in YAML, or as a handle from stage_definition. Its kind and name must match type and name. When set, every consumer is rendered against the cluster's current copy and against this one, and the diffs are returned. When empty, consumers are listed without rendering. |
| `type` | string | no | Definition type: component, trait, policy or workflow-step. Empty means component. |

### Result

| Field | Type | Description |
|---|---|---|
| `consumers` | object | Applications using the definition across the scanned namespaces: the count, the first consumers by name, and what was scanned. |
| `definition` | string | Definition name that was assessed. |
| `definitionChanged` | boolean | True when the proposed definition's spec differs from the cluster's current copy, false when they are identical. Absent when the cluster's copy could not be read, so the comparison is unknown; a warning says why. |
| `evidence` | array of string | What was scanned and rendered to produce this answer. |
| `impacts` | array of object | Per-Application impact for the assessed consumers, in the order they were found. |
| `meta` | object | Versions and read time for this result. See [the meta block](#the-meta-block). |
| `type` | string | Definition type that was assessed. |


## apply_application

Write. Registered only when the server starts with `--allow-write`.

Deliver an Application after diff_application, using the token it returned for the same document. Policy decides the mode and can only make it stricter: gitops returns YAML to commit and writes nothing; direct asks the user to confirm in their client with a prompt the server writes, and writes only after they accept. Never answer that prompt for the user. Report the mode used.

### Input

| Field | Type | Required | Description |
|---|---|---|---|
| `application` | string | yes | The same Application document that was passed to diff_application, byte for byte. |
| `token` | string | yes | The token diff_application returned for this document. |
| `mode` | string | no | Requested write mode: gitops, gated or direct. Default gated, which is applied as gitops: the server does not hold a written change for approval outside the Application's own workflow. Policy may make the mode stricter, never looser. |
| `namespace` | string | no | Namespace when the document has none, as for diff_application. |

### Result

| Field | Type | Description |
|---|---|---|
| `application` | string | Application name. |
| `applied` | boolean | True only when the Application was written to the cluster. |
| `declined` | boolean | True when the user declined the confirmation prompt; nothing was written. |
| `evidence` | array of string | Objects this answer was derived from. |
| `generation` | integer | Generation of the Application as written. Empty when nothing was written. |
| `meta` | object | Versions and read time for this result. See [the meta block](#the-meta-block). |
| `mode` | string | The mode actually used after policy: gitops or direct. Report it to the user. |
| `modeReasons` | array of string | Why the mode differs from the one requested, one line per policy that applied. |
| `namespace` | string | Namespace of the object this result describes. |
| `next` | string | What to do next, such as open a pull request or poll get_application. |
| `resourceVersion` | string | resourceVersion of the Application as written. Empty when nothing was written. |
| `risk` | object | Risk class and rules from the diff this token was issued for. |
| `yaml` | string | In gitops mode, the Application to commit to the delivery repository. Nothing was written to the cluster. |


###### Auto generated by [hack/docgen/mcp](https://github.com/kubevela/kubevela/tree/master/hack/docgen/mcp) in KubeVela.

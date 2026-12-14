---
title: Run a Workflow without an Application
---

A WorkflowRun runs a list of workflow steps once, outside any Application: a release pipeline that deploys several Applications in turn, a database migration, a scheduled check. Deleting a WorkflowRun does not delete what its steps created.

## Before you start

WorkflowRuns are reconciled by the `vela-workflow` controller, not by vela-core. Install it from its chart or the `vela-workflow` addon: see [Install](../getting-started/install.md).

:::caution
The `vela-workflow` addon runs workflow v0.7 (addon version `v0.7.3`), while KubeVela 1.12 runs workflow v0.8 inside vela-core. The 0.8 step features, such as `forEach` and `$( )` expressions, work in a WorkflowRun only under a 0.8 controller: install the `vela-workflow` chart at `0.8.0` or later. A 0.7 controller doesn't know them, and its WorkflowRun CRD drops the fields.
:::

The example below uses `apply-app`, which applies a KubeVela Application, so it also needs KubeVela installed.

## Example: a release pipeline

This WorkflowRun deploys the same Application to staging, waits for someone to approve it, then deploys it to production. `apply-app` comes with the `vela-workflow` chart and addon: it applies an Application and waits until it is running.

```yaml
apiVersion: core.oam.dev/v1alpha1
kind: WorkflowRun
metadata:
  name: release
  namespace: default
spec:
  workflowSpec:
    steps:
      - name: deploy-staging
        type: apply-app
        properties:
          data:
            apiVersion: core.oam.dev/v1beta1
            kind: Application
            metadata:
              name: hello-staging
              namespace: default
            spec:
              components:
                - name: hello
                  type: webservice
                  properties:
                    image: crccheck/hello-world
                    ports:
                      - port: 8000
      - name: approve
        type: suspend
      - name: deploy-prod
        type: apply-app
        properties:
          data:
            apiVersion: core.oam.dev/v1beta1
            kind: Application
            metadata:
              name: hello-prod
              namespace: default
            spec:
              components:
                - name: hello
                  type: webservice
                  properties:
                    image: crccheck/hello-world
                    ports:
                      - port: 8000
```

Save it as `release.yaml` and apply it:

```shell
kubectl apply -f release.yaml
```

### Check how it's going

Once `hello-staging` is running, the WorkflowRun stops at the `approve` step:

```shell
kubectl get workflowrun release
```

```console
NAME      PHASE        AGE
release   suspending   40s
```

To see each step, read `status.steps`:

```shell
kubectl get workflowrun release -o jsonpath='{range .status.steps[*]}{.name}{"\t"}{.phase}{"\n"}{end}'
```

```console
deploy-staging	succeeded
approve	suspending
```

Resume it to deploy to production:

```shell
vela workflow resume release
```

When the last step finishes, the phase is `succeeded`:

```console
NAME      PHASE       AGE
release   succeeded   2m
```

`vela workflow logs release --step <step>` prints a step's logs, but only for steps whose definition writes them with [op.#Log](/workflow/next/reference/providers/step/util/#log). `apply-app` and `suspend` don't, so this example has none.

### Phases

The phase is `initializing`, `executing`, `suspending`, `terminated`, `failed` or `succeeded`, and each step has a phase of its own. What each one means, and the reasons a step fails, are in [Phases and the WorkflowRun Lifecycle](../concepts/lifecycle.md).

## The WorkflowRun spec

```yaml
apiVersion: core.oam.dev/v1alpha1
kind: WorkflowRun
metadata:
  name: <name>
  namespace: <namespace>
spec:
  mode:                  # optional; default is StepByStep for steps, DAG for sub-steps
    steps: <DAG or StepByStep>
    subSteps: <DAG or StepByStep>
  context:               # optional custom context values
    <key>: <value>
  workflowRef: <optional name of a Workflow to run>
  workflowSpec:          # optional steps to run
    steps:
      - name: <name>
        type: <type>
        dependsOn: <optional list of step names this step waits for>
        meta:
          alias: <optional alias of the step>
        properties:
          <parameter values>
        if: <optional condition to decide whether this step runs>
        forEach:             # optional: run the step once per item; needs a 0.8 controller
          items: <the list>  # or from: <a workflow variable holding the list>
          key: <optional list of item fields that name each item's sub-step>
          mode: <optional StepByStep or DAG>
        timeout: <optional timeout for the step>
        outputs:
          - name: <output name>
            valueFrom: <value source of the output>
        inputs:
          - from: <output name>
            parameterKey: <optional parameter to set from the input>
        subSteps: <optional sub-steps, if the type is step-group>
```

## How steps behave

Steps behave as they do in an Application: suspend and resume, step groups, `dependsOn`, inputs and outputs, timeouts and `if` conditions all work the same way. See the [step guides](/workflow/next/guides/steps) for each of them. What differs:

- **Which steps you can use.** Each step in the [step reference](/workflow/next/reference/definitions/workflowstep/) has a **Scope** section. A WorkflowRun can use the steps marked "valid in both Application and WorkflowRun" or "only valid in WorkflowRun". Steps that work on an Application's components, such as `deploy` and `apply-component`, need an Application and don't work here. In a [custom step](authoring/step-definition.md), you can't use the [application operations](/docs/next/reference/providers/step/op/).
- **`workflowRef`.** Instead of listing steps in `workflowSpec`, you can run a `Workflow` object by name. If you set both, the steps in `workflowSpec` win. If both the WorkflowRun and the Workflow set `mode`, the WorkflowRun's `mode` wins. The Workflow is looked up in the WorkflowRun's namespace, then in `vela-system`: see [Share a Workflow from vela-system](#share-a-workflow-from-vela-system).
- **Step types from crates.** A step can name a step type a crate installed, as `<crate>/<line>/<name>`: see [Step types from crates](#step-types-from-crates).
- **`context`.** Steps and `if` conditions read the context described below, and you can add your own values to it.
- **`vela workflow`.** The `vela workflow` commands (`suspend`, `resume`, `terminate`, `restart`, `logs`) work on WorkflowRuns too; only `rollback` is for Applications alone. They look for an Application with the name first, then a WorkflowRun; pass `--type workflow` to go straight to the WorkflowRun.

### Step types from crates {#step-types-from-crates}

KubeVela's [crates](/docs/next/platform-engineers/crate/intro) install definitions in versioned lines, and a WorkflowRun step can use a workflow step a crate installed, written as `<crate>/<line>/<name>`, as an Application names it. KubeVela installs the crate; the WorkflowRun only reads what is installed, so this needs KubeVela on the same cluster, or definitions applied as KubeVela installs them.

```yaml
apiVersion: core.oam.dev/v1alpha1
kind: WorkflowRun
metadata:
  name: notify
  namespace: default
spec:
  workflowSpec:
    steps:
      - name: announce
        type: kit/v1/note
        properties:
          message: released
```

- The definition is looked up in the WorkflowRun's namespace, then in `vela-system`, under the name the crate stored it as (`kit-v1-note`, shortened with a hash when it would be too long).
- What is found must carry the crate's identity (`spec.crate`, `spec.apiVersion` and the crate's labels and annotation), so a definition you wrote yourself under the same name is refused rather than run.
- Top-level steps, steps in a step group and `forEach` steps all accept a crate reference.
- A version pin (`kit/v1/note@v2`) is not supported in a WorkflowRun: no definition is found.

When the step type is missing, the message says what is installed:

```text
no definition kit/v1/note: crate kit is not installed
no definition kit/v1/note: crate kit has no line v1 installed (installed: v2)
no definition kit/v1/note: line v1 of crate kit has no workflow step note
```

A bare name that matches no definition, while crates have installed a step of that name, lists the references you probably meant:

```text
no definition named "note"; crate-backed definitions of that name: kit/v1/note, kit/v2/note; use {crate}/{apiVersion}/{name} (Form 3)
```

This needs workflow 0.8.0 and its WorkflowStepDefinition CRD, which carries `spec.crate` and `spec.apiVersion`. An older CRD drops both fields, and every crate reference is then refused: apply the CRDs when you upgrade, as [Upgrade](../getting-started/install.md#upgrade) shows.

### Context

Steps in a WorkflowRun can read the run's name and namespace, the current step, and the values you set in `spec.context`: see [Context](../concepts/context.md). A value with the same name as a built-in one replaces it.

With `if`, a custom value lets one Workflow serve several environments. This WorkflowRun runs the `deploy-template` Workflow with `env: test`, so only the `apply-test` step runs:

```yaml
apiVersion: core.oam.dev/v1alpha1
kind: WorkflowRun
metadata:
  name: deploy-run
  namespace: default
spec:
  context:
    env: test
  workflowRef: deploy-template
---
apiVersion: core.oam.dev/v1alpha1
kind: Workflow
metadata:
  name: deploy-template
  namespace: default
steps:
  - name: apply
    type: apply-deployment
    if: context.env == "dev"
    properties:
      image: nginx
  - name: apply-test
    type: apply-deployment
    if: context.env == "test"
    properties:
      image: crccheck/hello-world
```

### forEach and expressions

Under a 0.8 controller (see the caution in [Before you start](#before-you-start)), a WorkflowRun's steps can use [forEach](steps/for-each.md) and [`$( )` expressions](steps/expressions.md), as they do in an Application.

- **forEach with a literal list** needs nothing else.
- **`$( )` expressions**, in properties, `forEach.items` or `if`, need two things:
  - the controller's `EnableCelExpressions` gate, set with the `vela-workflow` chart value `workflow.enableCelExpressions=true` (alpha, off by default; see [Install](../getting-started/install.md));
  - the annotation `workflowrun.oam.dev/cel-expressions: "true"` on the WorkflowRun. The Application annotation, `app.oam.dev/cel-expressions`, does not count here.

A WorkflowRun has no `source` to read, and its expressions are not type-checked when you apply it: a wrong type or a missing `has()` guard shows up when the step runs. See [Standalone WorkflowRun](steps/expressions.md#workflowrun) for the differences from an Application.

This WorkflowRun writes one ConfigMap per item, naming each from the item, then runs a last step only if the loop succeeded:

```yaml title="loop.yaml"
apiVersion: core.oam.dev/v1alpha1
kind: WorkflowRun
metadata:
  name: loop
  namespace: team-a
  annotations:
    workflowrun.oam.dev/cel-expressions: "true"
spec:
  workflowSpec:
    steps:
      - name: cms
        type: apply-object
        forEach:
          items:
            - {name: alpha}
            - {name: beta}
          key: [name]
        properties:
          value:
            apiVersion: v1
            kind: ConfigMap
            metadata:
              name: '$("wr-" + each.item.name)'
              namespace: team-a
      - name: gated
        type: apply-object
        if: '$(steps.cms.succeeded)'
        properties:
          value:
            apiVersion: v1
            kind: ConfigMap
            metadata:
              name: wr-gated
              namespace: team-a
```

`key: [name]` names each item's sub-step by its `name` instead of its position ([Naming items by a key](steps/for-each.md#key)):

```shell
kubectl create namespace team-a
kubectl apply -f loop.yaml
kubectl get workflowrun loop -n team-a -o jsonpath='{.status.status}'
kubectl get workflowrun loop -n team-a -o jsonpath='{range .status.steps[*]}{.name}{"\t"}{.phase}{"\n"}{range .subSteps[*]}{"  "}{.name}{"\t"}{.phase}{"\n"}{end}{end}'
```

```console
succeeded
cms	succeeded
  cms-alpha	succeeded
  cms-beta	succeeded
gated	succeeded
```

The run wrote the ConfigMaps `wr-alpha`, `wr-beta` and `wr-gated`. A WorkflowRun's phase is in `status.status`, not `status.phase`; `kubectl get workflowrun` shows it in the `PHASE` column.

### Share a Workflow from vela-system

A WorkflowRun's `workflowRef` names a Workflow in its own namespace. If there is none there, the controller looks in `vela-system`, so a platform team can keep one Workflow there and teams can run it from any namespace. A Workflow with the same name in the WorkflowRun's namespace wins.

This Workflow lives in `vela-system` and writes a ConfigMap into `team-a`:

```yaml title="shared-deploy.yaml"
apiVersion: core.oam.dev/v1alpha1
kind: Workflow
metadata:
  name: shared-deploy
  namespace: vela-system
steps:
  - name: write
    type: apply-object
    properties:
      value:
        apiVersion: v1
        kind: ConfigMap
        metadata:
          name: wr-shared
          namespace: team-a
        data:
          from: shared-deploy
```

A WorkflowRun in `team-a` (create the namespace first if you skipped the example above) runs it by name. `team-a` has no Workflow called `shared-deploy`, so the one in `vela-system` is used:

```yaml title="from-system.yaml"
apiVersion: core.oam.dev/v1alpha1
kind: WorkflowRun
metadata:
  name: from-system
  namespace: team-a
spec:
  workflowRef: shared-deploy
```

```shell
kubectl apply -f shared-deploy.yaml
kubectl apply -f from-system.yaml
kubectl get workflowrun from-system -n team-a -o jsonpath='{.status.status}'
```

```console
succeeded
```

Anyone who can edit Workflows in `vela-system` changes what these runs do in every namespace, so give that permission only to the people who own the shared Workflows.

#### A reference to no Workflow is refused

When `workflowSpec` is not set, the controller's admission webhook looks up the Workflow the same way, in the WorkflowRun's namespace and then in `vela-system`. If neither has it, the WorkflowRun is refused when you apply it:

```yaml title="missing-ref.yaml"
apiVersion: core.oam.dev/v1alpha1
kind: WorkflowRun
metadata:
  name: missing-ref
  namespace: team-a
spec:
  workflowRef: no-such-workflow
```

```console
Error from server: error when creating "missing-ref.yaml": admission webhook "validating.core.oam.dev.v1alpha1.workflowruns" denied the request: field "spec.workflowRef": Invalid value error encountered, failed to get workflow ref: workflows.core.oam.dev "no-such-workflow" not found.
```

Create the Workflow first, then the WorkflowRun.

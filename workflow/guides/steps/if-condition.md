---
title:  If Conditions
---

This section introduces how to add if conditions to workflow steps.

In the KubeVela workflow, each step can specify an `if`, in which you can determine whether the step should be executed. An `if` is CUE, as in most of this page, or a single `$( )` expression: see [Conditions as expressions](#conditions-as-expressions).

## No If specified

In the case where a step does not specify an If, KubeVela will determine whether to execute the step based on the status of the previous steps. By default a step runs only if every step before it succeeded.

This also means that if step A fails, step B after step A will be skipped and will not be executed.

Apply the following example:

```yaml
apiVersion: core.oam.dev/v1beta1
kind: Application
metadata:
  name: err-with-no-if
  namespace: default
spec:
  components:
  - name: express-server
    type: webservice
    properties:
      image: oamdev/hello-world
      ports:
        - port: 8000
  workflow:
    steps:
      - name: apply-err
        type: apply-object
        properties:
          value:
            test: err
      - name: apply-comp
        type: apply-component
        properties:
          component: express-server
```

Use `vela status` to check the status of the Application:

```bash
$ vela status err-with-no-if
About:

  Name:      	err-with-no-if
  Namespace: 	default
  Created at:	2022-06-24 18:14:46 +0800 CST
  Status:    	workflowTerminated

Workflow:

  mode: StepByStep
  finished: true
  Suspend: false
  Terminated: true
  Steps
  - id:bztlmifsjl
    name:apply-err
    type:apply-object
    phase:failed
    message:step apply: run step(provider=kube,do=apply): Object 'Kind' is missing in '{"test":"err"}'
  - id:el8quwh8jh
    name:apply-comp
    type:apply-component
    phase:skipped
    message:

Services:
```

As you can see, the step `apply-err` will fail due to an attempt to deploy an invalid resource, and the step `apply-comp` will be skipped because the previous step failed.

## If Always

If you want a step to be executed anyway, you can specify `if` to `always` for this step.

Apply the following example:

```yaml
apiVersion: core.oam.dev/v1beta1
kind: Application
metadata:
  name: err-with-always
  namespace: default
spec:
  components:
  - name: invalid
    type: webservice
    properties:
      image: invalid
      ports:
        - port: 8000
  workflow:
    steps:
      - name: comp
        type: apply-component
        timeout: 5s
        outputs:
          - name: status
            valueFrom: output.status.conditions[0].type + output.status.conditions[0].status
        properties:
          component: invalid
      - name: notification
        type: notification
        inputs:
          - from: status
            parameterKey: slack.message.text
        if: always
        properties:
          slack:
            url:
              value: <your slack url>
```

Use `vela status` to check the status of the Application:

```bash
$ vela status err-with-always
About:

  Name:      	err-with-always
  Namespace: 	default
  Created at:	2022-06-27 17:30:29 +0800 CST
  Status:    	workflowTerminated

Workflow:

  mode: StepByStep
  finished: true
  Suspend: false
  Terminated: true
  Steps
  - id:loeqr6dlcn
    name:comp
    type:apply-component
    phase:failed
    message:
  - id:hul9tayu82
    name:notification
    type:notification
    phase:succeeded
    message:

Services:

  - Name: invalid
    Cluster: local  Namespace: default
    Type: webservice
    Unhealthy Ready:0/1
    No trait applied
```

You can see that step `comp` will try to deploy a component whose image is `invalid`, and the component will fail due to timeout after five seconds because the image cannot be pulled. In the meanwhile, this step passes the component's `status` as outputs. The step `notification` will be executed because `if: always` is specified. At the same time, the content of the message notification is the status of the component in the previous step. Therefore, we can see the message notification carrying the status information in slack.

## Custom If conditions


You can also write your own judgment logic to determine whether the step should be executed. Note: The value in `if` will be executed as CUE codes. KubeVela provides some built-in variables in `if`, they are:

* `status`: `status` contains status information for all workflow steps. You can use `status.<step-name>.phase == "succeeded"` to determine the status of a step, or you can use the simplified `status.<step-name>.succeeded` to determine. The other shorthands are `.failed`, `.skipped`, `.timeout`, `.failedAfterRetries` and `.terminate`.
* `inputs`: `inputs` contains all the inputs parameters of the step. You can use `inputs.<input-name> == "value"` to get input for the step.
* `context`: the workflow context, for example `context.name` or `context.namespace`.

:::note
With the `EnableSuspendOnFailure` feature gate on, a step that fails after its retries run out suspends the workflow instead of failing it, and `if` is not evaluated at all: a step with an `if` runs whatever its condition says.
:::

> Note that if your step name or inputs name is not a valid CUE variable name (eg: contains `-`, or starts with a number, etc.), you can refer to it as follows: `status["invalid-name"].failed`

Apply the following example:

```yaml
apiVersion: core.oam.dev/v1beta1
kind: Application
metadata:
  name: custom-if
  namespace: default
spec:
  components:
  - name: comp-custom-if
    type: webservice
    properties:
      image: crccheck/hello-world
      port: 8000
  workflow:
    steps:
    - name: apply
      type: apply-component
      properties:
        component: comp-custom-if
      outputs:
        - name: comp-output
          valueFrom: context.name
    - name: notification
      type: notification
      inputs:
        - from: comp-output
          parameterKey: slack.message.text
      if: inputs["comp-output"] == "custom-if"
      properties:
        slack:
          url:
            value: <your slack url>
    - name: notification-skip
      type: notification
      if: status.notification.failed
      properties:
        slack:
          url:
            value: <your slack url>
          message:
            text: this notification should be skipped
    - name: notification-succeeded
      type: notification
      if: status.notification.succeeded
      properties:
        slack:
          url:
            value: <your slack url>
          message:
            text: the notification is succeeded
```

Use `vela status` to check the status of the Application:

```bash
$ vela status custom-if
About:

  Name:      	custom-if
  Namespace: 	default
  Created at:	2022-06-25 00:37:14 +0800 CST
  Status:    	running

Workflow:

  mode: StepByStep
  finished: true
  Suspend: false
  Terminated: false
  Steps
  - id:un1zd8qc6h
    name:apply
    type:apply-component
    phase:succeeded
    message:
  - id:n5xbtgsi68
    name:notification
    type:notification
    phase:succeeded
    message:
  - id:2ufd3v6n78
    name:notification-skip
    type:notification
    phase:skipped
    message:
  - id:h644x6o8mb
    name:notification-succeeded
    type:notification
    phase:succeeded
    message:

Services:

  - Name: comp-custom-if
    Cluster: local  Namespace: default
    Type: webservice
    Healthy Ready:1/1
    No trait applied
```

As you can see, after the first step `apply` succeeded, the outputs `comp-output` will be output. The second step `notification` refers to the outputs of the first step as inputs and makes a judgment. After the condition is met, the notification is successfully sent. The third step `notification-skip` judges whether the second step is in a failed state. If the condition is not met, this step is skipped. The fourth step `notification-succeeded` judges whether the second step is successful, if the condition is met, the step is successfully executed.

## Conditions as expressions

An `if` that is exactly one `$( )` expression is a condition written in CEL, the language of [property expressions](/docs/next/end-user/cel-expressions). Any other `if` is CUE, as above, so existing workflows are unaffected. A condition reads `steps` where CUE reads `status`, and can also read `context`, the Application's `source`s and, in a [forEach](for-each.md) loop, `each`:

| CUE | Condition |
|---|---|
| `status.deploy.failed` | `$(steps.deploy.failed)` |
| `status.deploy.failed \|\| status.deploy.timeout` | `$(steps.deploy.failed \|\| steps.deploy.timeout)` |
| `context.namespace == "prod"` | `$(context.namespace == "prod")` |

Conditions need expressions turned on: the `EnableCelExpressions` gate, plus the `app.oam.dev/cel-expressions: "true"` annotation where your platform requires opt-in. See [Turning them on](/docs/next/end-user/cel-expressions#turning-them-on).

This step runs only when the ConfigMap the `cfg` source reads has `mode: on`:

```yaml
apiVersion: core.oam.dev/v1beta1
kind: Application
metadata:
  name: if-bool
  namespace: default
  annotations:
    app.oam.dev/cel-expressions: "true"
spec:
  sources:
    - name: cfg
      type: configmap-local
      properties:
        name: mode-cm
  components: []
  workflow:
    steps:
      - name: maybe
        type: suspend
        if: '$(has(source.cfg.data.mode) && source.cfg.data.mode == "on")'
```

When you apply an Application, admission checks the conditions whose reads it can type: `context` and `source` reads, `each.index`, and `each.item` when the loop's items are a literal list or come from a source:

- **The result must be a bool.** With `if: '$(source.cfg.data.mode)'`, a string, the Application is refused:

  ```console
  "spec.workflow.steps[0].if": type mismatch: expression $(source.cfg.data.mode) is string but if expects bool. (requestUID=...)
  ```

- **A read that may be absent needs a `has()` guard.** A condition decides whether the step runs, so it cannot fall back to a default. Without the guard, `if: '$(source.cfg.data.mode == "on")'` is refused:

  ```console
  "spec.workflow.steps[0].if": source.cfg.data.mode may be absent and decides the step; guard it with has(source.cfg.data.mode) ? source.cfg.data.mode : <fallback>. (requestUID=...)
  ```

A `steps` read is not typed when you apply the Application. If it does not give a bool when the step runs, the step fails rather than being skipped. How conditions wait for an answer, behave in loops, and report a skip or a failure is in [Conditions: `$( )` in `if`](expressions.md#conditions).

## Run a step only when something failed

To clean up or send a notification only when a step fails, give that step an `if` on the failed step's status:

```yaml
apiVersion: core.oam.dev/v1beta1
kind: Application
metadata:
  name: notify-on-failure
  namespace: default
spec:
  components:
  - name: invalid
    type: webservice
    properties:
      image: invalid
      ports:
        - port: 8000
  workflow:
    steps:
      - name: deploy
        type: apply-component
        timeout: 1m
        properties:
          component: invalid
      - name: notify-failure
        type: notification
        if: status.deploy.failed
        properties:
          slack:
            url:
              value: <your slack url>
            message:
              text: invalid failed to deploy
```

`notify-failure` runs only when `deploy` fails, and is skipped when it succeeds. Steps after a failed step that have no `if` of their own are still skipped.

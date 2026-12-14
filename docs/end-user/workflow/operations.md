---
title:  Workflow Operations
---

The `vela workflow` commands operate an Application's workflow, and a WorkflowRun's, the same way: `list`, `suspend`, `resume`, `terminate`, `restart`, `logs` and `debug` are in [Workflow Operations](/workflow/next/guides/operations) in the Workflow docs. This page covers what only an Application has: restarts on a schedule, and rollback.

Each command takes the Application's name, and `-n <namespace>` for its namespace (the current env's namespace if you leave it out).

## Terminate Workflow

Once an Application's workflow is terminated with `vela workflow terminate my-app`, the KubeVela controller stops reconciling the Application's resources, so changes you make to them by hand are not reverted. You can't resume a terminated workflow, only restart it.

## Restart Workflow

`vela workflow restart my-app` runs the whole workflow again from the first step, whatever state it is in; add `--step <name>` to restart from that step, which must be one that failed (a step that succeeded or is still running is refused). See [Restart Workflow](/workflow/next/guides/operations#restart-workflow).

### A restart refreshes passed data

A restart runs the steps again, so the values they pass to components through [`inputs`](./component-dependency-parameter.md#inputs) are read again too. A component whose value has changed is dispatched again with the new value, even though the Application itself is unchanged; one whose properties come out the same is left as it is.

In this Application the `read` step reads a value from the ConfigMap `redispatch-src` and passes it to the `echo` component, which writes it into the ConfigMap `redispatch-echo`:

```yaml
apiVersion: core.oam.dev/v1beta1
kind: Application
metadata:
  name: redispatch
  namespace: default
spec:
  components:
    - name: echo
      type: k8s-objects
      inputs:
        - from: val
          parameterKey: objects[0].data.value
      properties:
        objects:
          - apiVersion: v1
            kind: ConfigMap
            metadata:
              name: redispatch-echo
            data:
              value: placeholder
  workflow:
    steps:
      - name: read
        type: read-object
        properties:
          apiVersion: v1
          kind: ConfigMap
          name: redispatch-src
          namespace: default
        outputs:
          - name: val
            valueFrom: output.value.data["value"]
      - name: apply
        type: apply-component
        properties:
          component: echo
```

With `redispatch-src` holding `value: v1`, the first run writes `v1` into `redispatch-echo`. Change the source to `v2` and restart:

```bash
kubectl create configmap redispatch-src -n default --from-literal=value=v2 --dry-run=client -o yaml | kubectl apply -f -
vela workflow restart redispatch -n default
kubectl get configmap redispatch-echo -n default -o jsonpath='{.data.value}'
```

```console
v2
```

### Scheduled Restarts

An Application's workflow can schedule its own re-execution with the `restart-workflow` step. This enables periodic tasks, delayed execution, or time-based orchestration. See the [restart-workflow step documentation](/docs/next/reference/definitions/workflowstep/restart-workflow/) for examples.

You can also schedule restarts by adding the `app.oam.dev/restart-workflow` annotation to an Application:

```bash
# One-time restart at specific time (RFC3339 format)
kubectl annotate application my-app app.oam.dev/restart-workflow="2025-01-20T15:00:00Z"

# Recurring restart every 24 hours
kubectl annotate application my-app app.oam.dev/restart-workflow="24h"

# Immediate restart
kubectl annotate application my-app app.oam.dev/restart-workflow="true"
```

The annotation accepts three formats:
- **RFC3339 timestamp**: One-time restart at the specified time
- **Duration** (e.g., "5m", "1h", "24h"): Recurring restarts at the specified interval, of at least `10s`
- **"true"**: Immediate restart

How the controller handles it:

- A scheduled restart does not hold up an Application's first run, or the run of a new revision: both start at once. An Application created with `app.oam.dev/restart-workflow: "1h"` runs its workflow straight away, and the first restart comes an hour after that run finishes.
- A timestamp or `"true"` is copied to `status.workflowRestartScheduledAt` and the annotation is removed, so it fires once.
- A duration below 10 seconds is refused when you set or change it on an existing Application (`a recurring restart interval must be at least 10s, got 1s`), and admitted with a warning on a new one. One already stored below 10s runs every 10 seconds, with one Warning event. A value that does not parse is admitted with a warning and ignored. Upgrading from v1.11: see [Workflow restart interval and size limits](../../upgrade-guides/v1.12/index.md#restart-workflow-interval).
- A duration stays on the Application. Each next restart is counted from the end of the last finished run, so `24h` means 24 hours after the previous run finished, not every 24 hours on the clock.
- A restart that comes due while a run is still executing or suspended waits for that run to finish, then runs. If the run started after the requested time, it already answered the request and no extra run happens.

## Roll Back Workflow

`vela workflow rollback` puts the Application back on an earlier revision.

```bash
vela workflow rollback my-app -n default
```

It refuses a workflow that is still running (`can not rollback a running workflow`); suspend or terminate it first, or wait for it to finish. Where it goes back to depends on whether the Application uses [publish versions](../version-control.md):

- **Without `app.oam.dev/publishVersion`**, it restores the spec of the Application's latest revision (`status.latestRevision`), which undoes spec changes made since that revision was created.
- **With `app.oam.dev/publishVersion`**, it finds the latest revision that succeeded and has a publish version, restores its spec, status and resources, and deletes the newer revisions that never succeeded.

---
title: Install an Addon as a Component
---

:::caution
The `addon` component needs KubeVela v1.12 or later. It is an alpha feature, and it is off by default. Turn it on with the `EnableAddonComponent` feature gate. See [Turn the feature on](#turn-the-feature-on).
:::

`vela addon enable`, VelaUX and a WorkflowRun install an addon from outside an Application. The `addon` component type lets you declare the addon as a component of an ordinary Application instead. The controller fetches the addon from an addon registry and installs it. There is no new CRD and no extra controller. The Application that declares the addon tracks everything the addon installs.

Use it when you want to:

- Keep addons in Git next to the Applications that need them, and reconcile them with Flux or Argo CD.
- Install, upgrade and remove an addon by changing or deleting one Application.
- Keep the same addons, at the same versions, in each environment.
- Test an application together with the addons it needs in a CI/CD pipeline.

## Compare with vela addon enable

| | `vela addon enable` | `type: addon` component |
| --- | --- | --- |
| Where you declare the addon | A CLI command, VelaUX, or a WorkflowRun | An Application, which you can keep in Git |
| What applies it | The CLI, with your kubeconfig | The controller, from the Application |
| Feature gate | None | `EnableAddonComponent` |
| Registries | All registry types | OCI registries and Helm repositories. Not GitHub, GitLab or Gitee. |
| Definitions of the addon | The CLI applies them next to the addon Application | Components of the addon Application. KubeVela puts them back if they are deleted. |
| Addon dependencies | Enabled for you | Not enabled for you. See [Dependencies](#dependencies). |
| Upgrade | `vela addon upgrade` | Change `version` |
| Uninstall | `vela addon disable` | Delete the component or the Application |
| Clusters | `--clusters` | `placement` |
| Pod scheduling | `--nodeSelector`, `--scheduling-file` | The `affinity` trait on the component |

Both use the same addon packages. An addon that you publish for `vela addon enable` installs as a component without changes. Only one of them can manage a given addon. See [Use it next to vela addon enable](#use-it-next-to-vela-addon-enable).

## Before you start

### Turn the feature on

The vela-core chart installs the `addon` ComponentDefinition. The controller renders it only when the `EnableAddonComponent` feature gate is on:

```shell
helm upgrade kubevela kubevela/vela-core -n vela-system \
  --version <chart-version> \
  --reset-then-reuse-values \
  --set featureGates.enableAddonComponent=true
```

`--reset-then-reuse-values` (Helm 3.14 or later) starts from the default values of the chart, applies the values that you set on the current release, then applies the `--set` flags. The gates that are already on stay on. `--version` stops Helm from moving the installation to a different chart version.

Without the chart, pass `--feature-gates=EnableAddonComponent=true` to the controller. See [Feature Gates](/docs/next/platform-engineers/system-operation/bootstrap-parameters#feature-gates).

When the gate is off, admission refuses an Application that has a `type: addon` component. The message contains:

```text
addon-as-component is disabled; enable the EnableAddonComponent feature gate to use type: addon components
```

### Who can install an addon

Two rules apply. The examples on this page meet both, because they install from `vela-system` as a cluster administrator.

1. **The namespace.** The chart restricts the `addon` component to Applications in `vela-system`. Admission refuses an Application in a different namespace:

   ```text
   "spec.components[0].type": ComponentDefinition "addon" is restricted and cannot be used from namespace "team-a".
   ```

   To allow a different namespace, add it to `definitionRestrictions.overrides.addon.namespaces` in the chart values. The default is `["vela-system"]`.

   ```shell
   helm upgrade kubevela kubevela/vela-core -n vela-system \
     --version <chart-version> \
     --reset-then-reuse-values \
     --set 'definitionRestrictions.overrides.addon.namespaces={vela-system,team-a}'
   ```

   See [Restricting Definitions by Namespace](/docs/next/platform-engineers/auth/definition-restrictions#for-built-in-definitions).

2. **The right to create Applications in `vela-system`.** The controller writes the addon Application into `vela-system`, and the cluster-scoped resources of the addon, with its own identity. So the user who applies the Application must have the right to create Applications in `vela-system`. If the user does not have it, admission refuses the Application:

   ```text
   installing an addon needs the right to create Applications in namespace "vela-system", which user "alice" does not have
   ```

### An addon registry

The component reads addons from the addon registries that are configured on the cluster. See [Build your Own Registry](/docs/next/platform-engineers/addon/addon-registry). It reads OCI registries and Helm repositories. The `KubeVela` registry that the chart adds is a Helm repository, so the community catalog works with no extra setup.

A registry backed by GitHub, GitLab or Gitee does not work here. Admission refuses a component that names one, and a component that names no registry does not search them. `vela addon enable` still installs from them.

## Quick start

The shortest form uses the component name as the addon name. KubeVela installs the latest stable version from the first configured registry, by name, that has the addon:

```yaml
apiVersion: core.oam.dev/v1beta1
kind: Application
metadata:
  name: kubevela-io-addon
  namespace: vela-system
spec:
  components:
    - name: kubevela-io
      type: addon
```

For an addon that you keep, set the addon, the version and the registry:

```yaml
apiVersion: core.oam.dev/v1beta1
kind: Application
metadata:
  name: fluxcd-addon
  namespace: vela-system
spec:
  components:
    - name: fluxcd
      type: addon
      properties:
        addon: fluxcd
        version: "3.0.2"
        registry: KubeVela
```

Apply it:

```shell
kubectl apply -f fluxcd-addon.yaml
```

KubeVela creates two Applications in `vela-system`. `fluxcd-addon` is the Application that you applied. `addon-fluxcd` is the addon Application, which `fluxcd-addon` manages as the output of its `fluxcd` component.

```shell
kubectl -n vela-system get applications fluxcd-addon addon-fluxcd
```

```console
NAME           COMPONENT   TYPE          PHASE     HEALTHY   STATUS        AGE
fluxcd-addon   fluxcd      addon         running   true      Ready:11/11   61s
addon-fluxcd   fluxcd-ns   k8s-objects   running   true      Ready:1/1     52s
```

To remove the addon, delete the Application that declares it. See [Uninstall the addon](#uninstall-the-addon).

## Parameters

| Field | Default | Description |
| --- | --- | --- |
| `addon` | The component name | The name of the addon. |
| `version` | Empty | An exact addon version. Empty selects the latest stable version. See [Pin the version](#pin-the-version). |
| `registry` | Empty | The name of an addon registry, as `vela addon registry list` shows it. Empty searches the configured registries in name order, except Git-backed ones. |
| `properties` | `{}` | The parameters of the addon itself. The keys are the ones that the `parameter.cue` of the addon declares. |
| `skipVersionValidation` | `false` | If true, skip the check of the KubeVela and Kubernetes versions that the addon requires. See [System requirements](#system-requirements). |
| `placement` | Not set | The clusters that the addon installs on. See [Place the addon on clusters](#place-the-addon-on-clusters). |
| `acknowledge` | Not set | The breaking upgrade boundaries, named in the upgrade rules of the addon, that this upgrade may cross. |

The full field reference is in the [built-in component reference](/docs/next/reference/definitions/component/addon/).

This example passes parameters to the `velaux` addon:

```yaml
apiVersion: core.oam.dev/v1beta1
kind: Application
metadata:
  name: velaux-addon
  namespace: vela-system
spec:
  components:
    - name: velaux
      type: addon
      properties:
        addon: velaux
        version: "v1.9.5"
        registry: KubeVela
        properties:
          serviceType: NodePort
          nodePort: 30080
          replicas: 1
```

## Check the health

The `addon` component is healthy only when the addon Application is `running` and all of its components are healthy. Its status message counts the healthy components of the addon Application and names the first one that is not healthy, for example `Ready:10/11 fluxcd-helm-controller unhealthy`. Before the addon Application has components, the message is its phase, or `pending`.

```shell
vela status fluxcd-addon -n vela-system
```

To see why a component is not healthy, read the addon Application:

```shell
vela status addon-fluxcd -n vela-system
```

## Pin the version

An empty `version` selects the latest stable version when the workflow of the Application runs. KubeVela applies the addon again on each workflow run, even when the properties did not change. A new release in the registry does not start a workflow run, so the installed version stays until the next run, for example when you change the Application. The installed version then depends on when the workflow last ran. Set `version` in anything you keep.

`version` is an exact version. A range, such as `>=2.0.0`, is not resolved.

A pinned version names a tag in the registry. The controller caches the render of a pinned version, so if someone pushes the same tag again, the controller can keep installing the earlier content until it restarts. Use a registry that keeps tags immutable, and publish a change as a new version.

### Upgrade

Set a new `version` and apply the Application. KubeVela renders the new version and updates the addon Application.

If the addon has upgrade rules and the move crosses a breaking boundary that the rules name, the render fails until you list that boundary in `acknowledge`.

## Addons that install by parameter

From KubeVela v1.12, an addon can declare in its `metadata.cue` which definitions, dependencies and crate lines it installs for which parameters, and which upgrades it allows. See [Conditional Addons](/docs/next/platform-engineers/addon/conditional-addons). Through the component, `properties` are those parameters, so changing them can change what installs as well as how it renders.

To see what a set of `properties` installs before you apply it, plan the addon with the same version and values:

```shell
vela addon plan crossplane --version 1.0.0 version=2.0.1 installWith=flux
```

The component applies the same rules as `vela addon enable`:

- A dependency the plan needs must already be enabled; the component does not enable it for you. See [Dependencies](#dependencies).
- A move the addon's [upgrade rules](/docs/next/platform-engineers/addon/conditional-addons#upgrade-rules) refuse fails the render, and a breaking boundary needs `acknowledge`. See [Upgrade](#upgrade).
- A definition the new plan no longer installs is kept while Applications use it, marked deprecated. See [What an upgrade does to definitions](/docs/next/platform-engineers/addon/conditional-addons#what-an-upgrade-does-to-definitions).

The component renders only when its Application's workflow runs, so an addon that reads the cluster's versions or feature gates is not re-rendered when the hub changes. [Render drift](/docs/next/platform-engineers/addon/conditional-addons#render-drift) covers how `vela addon status` shows it, and what starts the next render.

## System requirements

The `metadata.yaml` of an addon can declare the `vela` and `kubernetes` versions, and the vela-core feature gates (`system.featureGates`), that it needs. The controller checks them against the cluster when it renders the addon. A mismatch fails the workflow step of the component, and the error is in the Application status:

```text
addon "<name>" does not meet system requirements: ...
```

Admission does not fetch the addon, so it does not check these requirements. To skip the check, set `skipVersionValidation: true`. Use it only when a requirement is wrong for your cluster.

## Dependencies

The component does not install the addons that an addon depends on. If a dependency is not enabled, the render fails:

```text
addon kruise-rollout needs addon fluxcd, which is not enabled; enable it first, or install it with an addon component this one dependsOn
```

Install the dependency in the same Application and order the components with `dependsOn`:

```yaml
apiVersion: core.oam.dev/v1beta1
kind: Application
metadata:
  name: rollout-addons
  namespace: vela-system
spec:
  components:
    - name: fluxcd
      type: addon
      properties:
        version: "3.0.2"
        registry: KubeVela
    - name: kruise-rollout
      type: addon
      dependsOn:
        - fluxcd
      properties:
        version: "1.5.2"
        registry: KubeVela
```

`dependsOn` orders the install only. When you delete the Application, KubeVela deletes both addons at the same time. An addon that needs its dependency to clean up can then stay in the `deleting` phase. For example, `kruise-rollout` installs a Flux `HelmRelease`, and its finalizer waits for the Flux controllers that `fluxcd` removes. To uninstall, delete the dependent addon first: remove the `kruise-rollout` component, wait until the Application `addon-kruise-rollout` is gone, then delete the Application.

## Place the addon on clusters

On a hub with managed clusters, `placement` selects the clusters that the addon installs on. It takes `clusters`, `clusterLabelSelector` and `allowEmpty`, with the same meaning as in a topology policy. Set `clusters` or `clusterLabelSelector`, not both.

```yaml
apiVersion: core.oam.dev/v1beta1
kind: Application
metadata:
  name: kubevela-io-addon
  namespace: vela-system
spec:
  components:
    - name: kubevela-io
      type: addon
      properties:
        version: "1.3.0"
        registry: KubeVela
        placement:
          clusterLabelSelector:
            region: east
```

KubeVela adds the topology policy `addon-placement` to the addon Application, so the components from `resources/` go to the selected clusters. The inline crates of the addon, and its imported crates that set no placement of their own, follow the same placement and keep their hub objects on the hub. See [Crates in Addons](/docs/next/platform-engineers/crate/crate-addon).

Many addons select their own clusters through a parameter, such as `clusters`. KubeVela refuses `placement` for those addons:

| The addon has | Error |
| --- | --- |
| A topology policy | `addon "<name>" places itself with its topology policy "<policy>", so placement cannot be set; use the addon's own parameters instead` |
| A workflow | `addon "<name>" defines its own workflow, so placement cannot be set; use the addon's own parameters instead` |

For those addons, pass the clusters in `properties`, as the parameters of the addon describe.

## Schedule the pods of the addon

Put the `affinity` trait on the `type: addon` component to schedule the pods that the addon creates. The examples in this section use `kube-state-metrics`, and set its `image`, because the default image of that addon can no longer be pulled from Docker Hub.

```yaml
apiVersion: core.oam.dev/v1beta1
kind: Application
metadata:
  name: kube-state-metrics-addon
  namespace: vela-system
spec:
  components:
    - name: kube-state-metrics
      type: addon
      properties:
        registry: KubeVela
        properties:
          image: registry.k8s.io/kube-state-metrics/kube-state-metrics:v2.13.0
      traits:
        - type: affinity
          properties:
            nodeSelector:
              disktype: ssd
            tolerations:
              - key: dedicated
                value: infra
                effect: NoSchedule
```

The trait copies itself onto each component of the addon Application. Each of those components then applies the scheduling fields to its pod template: a `webservice` or `worker` to its workload, a `helmchart` to each chart resource that has a pod template, and a `crate` to the controllers in its auxiliary objects. A `k8s-objects` component also gets the fields on each object that embeds a pod template, such as a Deployment or a CronJob. The trait skips `raw` components, and `k8s-objects` components whose name ends in `-ns` or `-namespace`, which addons use for namespaces.

The trait sets `nodeSelector`, `affinity`, `tolerations`, `schedulerName`, `priorityClassName` and `topologySpreadConstraints`. Instead of `affinity`, you can use the shorter `nodeAffinity`, `podAffinity` and `podAntiAffinity` fields of the trait. The trait ignores them when `affinity` is set. A value that the trait sets wins over the same value that the addon sets, for example a `nodeSelector` key in Helm chart values. See the [affinity trait reference](/docs/next/reference/definitions/trait/affinity/).

The same trait works on a `type: crate` component and on a `helmchart` component.

### With vela addon enable

`vela addon enable` and `vela addon upgrade` take the same fields as flags:

```shell
vela addon enable kube-state-metrics \
  image=registry.k8s.io/kube-state-metrics/kube-state-metrics:v2.13.0 \
  --nodeSelector disktype=ssd
vela addon upgrade kube-state-metrics --scheduling-file scheduling.yaml
```

The scheduling file holds standard Kubernetes PodSpec fields:

```yaml
# scheduling.yaml
nodeSelector:
  disktype: ssd
tolerations:
  - key: dedicated
    operator: Equal
    value: infra
    effect: NoSchedule
priorityClassName: system-cluster-critical
```

It accepts `nodeSelector`, `affinity`, `tolerations`, `topologySpreadConstraints`, `schedulerName` and `priorityClassName`. With both flags, the `--nodeSelector` pairs are added to the `nodeSelector` of the file and win over it. The CLI adds the `affinity` trait to the components of the addon Application, with the same skip rules as above.

The CLI records the scheduling with the parameters of the addon, so `vela addon upgrade` without the flags keeps it. Flags that you give to `vela addon upgrade` are merged into the recorded values: a `nodeSelector` key that you give replaces the recorded one, and the recorded keys that you leave out stay. To clear the recorded scheduling, disable the addon and enable it again.

## Use an addon from an OCI registry

Add the OCI registry, then name it in `registry`:

```shell
printf '%s' "$REGISTRY_PASSWORD" | vela addon registry add my-oci \
  --type oci --endpoint=oci://registry.example.com/addons \
  --username=myuser --password-stdin
```

```yaml
apiVersion: core.oam.dev/v1beta1
kind: Application
metadata:
  name: sample-addon
  namespace: vela-system
spec:
  components:
    - name: sample-addon
      type: addon
      properties:
        version: "1.0.0"
        registry: my-oci
```

See [Build an addon registry with an OCI registry](/docs/next/platform-engineers/addon/addon-registry#build-an-addon-registry-with-an-oci-registry) for pushing addons and for Amazon ECR.

## What KubeVela creates

When the controller renders an `addon` component, the `addon` ComponentDefinition calls the `vela/addon` CUE provider. The provider fetches the addon from the registry, renders it, and returns the addon Application as the output of the component. The addon Application is named `addon-<addon name>` and is in `vela-system`.

The addon Application holds the components from `resources/` of the addon, and one `k8s-objects` component for each kind of other content in the addon:

| Component | Contents |
| --- | --- |
| `addon-step-definitions` | The WorkflowStepDefinitions of the addon. |
| `addon-definitions` | The other definitions of the addon. If the addon has no workflow of its own, this component waits for the components from `resources/` and for `addon-auxiliaries`, so a definition can name a kind that the addon installs. |
| `addon-config-templates` | Config templates. |
| `addon-schemas` | UI schemas. |
| `addon-views` | VelaQL views. |
| `addon-secret` | The Secret that holds the parameters of the addon. KubeVela renders it only when `properties` is not empty. |
| `addon-auxiliaries` | The other objects that the template of the addon outputs. |

KubeVela leaves out a component when the addon has no content for it. The crates of an addon are components of the addon Application too. See [Crates in Addons](/docs/next/platform-engineers/crate/crate-addon).

The definitions are components of the addon Application, so they carry its labels, and KubeVela puts a definition back if something deletes it. With `vela addon enable`, the CLI applies the definitions itself, next to the Application, so the Application does not put them back.

```shell
kubectl get componentdefinitions,traitdefinitions -A -l app.oam.dev/name=addon-fluxcd
```

Other behavior:

- KubeVela applies the addon again on each workflow run of the installing Application. See [Pin the version](#pin-the-version).
- An addon that declares no `apply-once` policy gets the policy `addon-component-state-keep`, which turns apply-once off, so KubeVela corrects drift in its resources. An addon that declares its own `apply-once` policy keeps it.
- The addon Application has the label `addons.oam.dev/registry` with the name of the registry that the addon came from.

## Use it next to vela addon enable

Both ways of installing can be used in one cluster, for different addons. Each addon has one owner, because both create the Application `addon-<name>` in `vela-system`.

| The addon was installed by | The `type: addon` component fails with |
| --- | --- |
| `vela addon enable` | `Application vela-system/addon-<name> exists but not managed by any application now` |
| A different Application | `existing object Application vela-system/addon-<name> is managed by other application <namespace>/<name>` |

To move an addon from `vela addon enable` to a component, run `vela addon disable <name>`, then apply the Application. If you applied the Application first, its workflow retries and installs the addon after the disable. `vela addon disable` refuses while an Application uses a definition of the addon. `--force` skips that check, but those Applications fail until the component installs the addon again.

After an Application owns the addon, change or remove the addon through that Application. From v1.12.0-alpha.1, VelaUX shows "Managed by application `<namespace>/<name>`" on the addon and refuses to enable, upgrade or disable it there, because the Application would put its own version back.

## Uninstall the addon

Delete the Application that declares the addon, or delete the component from it. KubeVela deletes the addon Application, and with it the definitions and the resources that the addon Application manages, on each cluster that the addon was placed on:

```shell
kubectl -n vela-system delete application fluxcd-addon
```

Resources that the addon keeps with its own `garbage-collect` policy stay, such as the CRDs of `fluxcd`.

Before you uninstall, move all Applications away from the definitions of the addon. If one Application installs an addon and the addons that depend on it, delete the dependent addons first. See [Dependencies](#dependencies).

## Limitations

- `version` is an exact version. Ranges are not resolved.
- There is no parameter to install only part of an addon, such as only its definitions.
- The addons that an addon depends on are not installed for you. See [Dependencies](#dependencies).
- You cannot change the namespaces that the addon installs its resources into, except through its own parameters.
- There is no Addon CRD and no addon controller. Drift correction is the usual Application behavior.
- The name `addon-<name>` is not reserved. A different Application with that name in `vela-system` collides with the addon Application.

## Troubleshooting

| Error or symptom | Cause | What to do |
| --- | --- | --- |
| `addon-as-component is disabled` | The feature gate is off. | Turn the gate on. See [Turn the feature on](#turn-the-feature-on). |
| `ComponentDefinition "addon" is restricted and cannot be used from namespace "<namespace>"` | The Application is not in a namespace that the chart allows. | Install from `vela-system`, or allow the namespace. See [Who can install an addon](#who-can-install-an-addon). |
| `installing an addon needs the right to create Applications in namespace "vela-system"` | The user who applied the Application cannot create Applications in `vela-system`. | Grant that right, or ask someone who has it to apply the Application. |
| `is not a configured addon registry; configured: [...]` | Admission refused the Application. `registry` is not the name of a configured registry. | Use a name from `vela addon registry list`. |
| `is a git source, which this component cannot read; use an OCI registry or a Helm repository` | `registry` names a GitHub registry. The message says `gitee` or `gitlab` for those. | Publish the addon to an OCI registry or a Helm repository. |
| `addon "<name>" not found in registries [...]` | No searched registry has the addon. | Check the name with `vela addon list`. |
| `addon "<name>" version "<version>" not found in registries [...]` | No searched registry has that version. | Check the versions with `vela addon status <name> -v`. |
| `addon "<name>" does not meet system requirements` | The cluster does not meet the `vela` or `kubernetes` version, or a feature gate, that the addon requires. | Choose a different addon version. If the requirement is wrong for your cluster, set `skipVersionValidation: true`. |
| `needs addon <dependency>, which is not enabled` | A dependency of the addon is not installed. | Install it first. See [Dependencies](#dependencies). |
| `exists but not managed by any application now` | `vela addon enable` installed the addon. | Run `vela addon disable <name>`, then apply the Application again. |
| `is managed by other application <namespace>/<name>` | A different Application installed the addon. | Use the install that exists, or remove it from the other Application. |
| `places itself with its topology policy` or `defines its own workflow, so placement cannot be set` | The addon selects its own clusters. | Remove `placement`, and use the parameters of the addon. |
| The component stays unhealthy | A component of the addon Application is not healthy. | Run `vela status addon-<name> -n vela-system`. The status message of the `addon` component names the first component that is not healthy. |

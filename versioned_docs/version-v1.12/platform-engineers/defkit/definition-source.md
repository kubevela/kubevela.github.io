---
title: SourceDefinition
---

import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

`defkit.NewSource(name string) *SourceDefinition` creates a SourceDefinition builder. A [source](../source/intro.md) fetches a value once, caches it in the controller, and lets Applications read it with `$(source.<name>.<field>)`. This page covers writing one in Go. For what each block means at runtime, see [Author a SourceDefinition](../source/authoring-source-definition.md).

## Chain Methods

### Source-specific

| Method | Description |
|---|---|
| `.Schema(fields ...Param)` | Declares the fields of the resolved `output` that an Application may read, written as the `schema:` block. Admission checks every `$(source...)` read against it, and the controller checks the resolved output against it as a closed struct. A source must declare at least one field. |
| `.StorageTTL(ttl string)` | Sets how long a resolved value stays fresh, as a Go duration such as `"5m"`. Written as `storageTTL` inside the `storage:` block. Leave it out for the controller default (`15m`). |
| `.OnStaleFailure(policy StaleFailurePolicy)` | Sets what a read does when a refresh fails and only a stale value is cached: `defkit.StaleUseStale` (`"use-stale"`, the default) serves the stale value; `defkit.StaleFail` (`"fail"`) fails the read. See [When a refresh fails](../source/caching-and-operations.md#when-a-refresh-fails). |
| `.TemplateBody(body string)` | The fetch logic, as CUE: the `output:` the source resolves to and the CueX calls that produce it. It runs only on a cache miss or when the entry has expired. |
| `.Deprecated()` | Marks the source deprecated. See [Deprecate a definition](./definition-register.md#deprecate-a-definition). |
### Shared base methods

These are the same shape as on `ComponentDefinition`. See the [ComponentDefinition page](./definition-component.md) for the longer descriptions.

| Method | Description |
|---|---|
| `.Description(desc string)`, `.Labels(map[string]string)`, `.Annotations(map[string]string)`, `.Version(v string)` | Metadata on the SourceDefinition. |
| `.Params(params ...Param)`, `.Param(param Param)` | The inputs an Application supplies in `spec.sources[].properties`, written as the `parameter:` block. |
| `.WithImports(imports ...string)` | CUE imports the template body needs, such as `"vela/kube"` or `"vela/http"`. |
| `.Helper(name string, param Param)` | A named schema type (`#Name`) the parameters can refer to. |
| `.RunOn(...)`, `.NotRunOn(...)` | [Cluster placement](./cluster-placement.md) for `vela def apply-module`. |
| `.RestrictNamespaces(...)`, `.RestrictNamespaceSelector(...)` | Limits the namespaces whose Applications may use the source. |
| `.ToCue() string`, `.ToYAML() ([]byte, error)` | The generated definition. |

## Example

A `team-settings` source that reads the data of a ConfigMap in the namespace being rendered for (`context.namespace`). That is usually the Application's namespace. It differs when a topology or override policy places the component in another namespace; `context.appNamespace` is always the Application's own namespace (see [`context`](../source/authoring-source-definition.md#context)). Put it in your module's `sources/` folder, and import that package in `cmd/register/main.go` (see the [module layout](./modules.md#package-structure); `vela def init-module` creates neither); `vela def gen-module` writes the generated CUE under `sources/` too.

<Tabs groupId="defkit-example">
<TabItem value="go" label="Go (defkit)">

```go
package sources

import "github.com/oam-dev/kubevela/pkg/definition/defkit"

func TeamSettings() *defkit.SourceDefinition {
	return defkit.NewSource("team-settings").
		Description("Reads a ConfigMap's data from the namespace being rendered for.").
		WithImports("vela/kube").
		Schema(defkit.Map("data").Of(defkit.ParamTypeString)).
		StorageTTL("5m").
		OnStaleFailure(defkit.StaleUseStale).
		Params(defkit.String("name").Description("Name of the ConfigMap")).
		TemplateBody(`_cm: kube.#Get & {
	$params: {
		cluster: context.cluster
		resource: {
			apiVersion: "v1"
			kind:       "ConfigMap"
			metadata: {
				name:      parameter.name
				namespace: context.namespace
			}
		}
	}
}

output: data: _cm.$returns.data`)
}

func init() { defkit.Register(TeamSettings()) }
```

</TabItem>
<TabItem value="cue" label="CUE (generated)">

```cue
import (
	"vela/kube"
)

"team-settings": {
	type: "source"
	annotations: {}
	labels: {}
	description: "Reads a ConfigMap's data from the namespace being rendered for."
}

template: {
	schema: {
		data: [string]: string
	}

	storage: {
		storageTTL:     "5m"
		onStaleFailure: "use-stale"
	}

	parameter: {
		// +usage=Name of the ConfigMap
		name: string
	}

	_cm: kube.#Get & {
		$params: {
			cluster: context.cluster
			resource: {
				apiVersion: "v1"
				kind:       "ConfigMap"
				metadata: {
					name:      parameter.name
					namespace: context.namespace
				}
			}
		}
	}

	output: data: _cm.$returns.data
}
```

</TabItem>
</Tabs>

`defkit.Sources()` returns every registered SourceDefinition, as `defkit.Components()` does for components.

`Register` checks a source before it registers it, and panics on a source it would refuse:

| Problem | Panic |
|---|---|
| No `Schema` field | `defkit: invalid definition 'no-schema': a source must declare at least one schema field` |
| `StorageTTL` is not a Go duration | `defkit: invalid definition 'bad-ttl': storageTTL "five minutes": time: invalid duration "five minutes"` |
| An unknown stale policy | `defkit: invalid definition 'bad-policy': onStaleFailure "retry": expected "use-stale" or "fail"` |

## Use the source

Sources need the `EnableCelExpressions` feature gate; see [Enable the feature](../source/intro.md#enable-the-feature). Apply the module with `vela def apply-module`. It generates the cache key (`$internal`) that a SourceDefinition needs, as `vela def apply` does for a CUE file:

```shell
vela def apply-module ./my-platform
```

An Application binds the source in `spec.sources` and reads it with `$(source.<name>.<field>)`. In the default opt-in mode it also carries the `app.oam.dev/cel-expressions: "true"` annotation:

```yaml
metadata:
  annotations:
    app.oam.dev/cel-expressions: "true"
spec:
  sources:
    - name: settings
      type: team-settings
      properties:
        name: platform-settings
  components:
    - name: backend
      type: webservice
      properties:
        image: '$(source.settings.data.image)'
```

See [Using Sources](../source/using-sources.md) for the expression syntax and [Caching and operations](../source/caching-and-operations.md) for `vela status <app> --sources`.

## Related

- [Author a SourceDefinition](../source/authoring-source-definition.md): the blocks of a SourceDefinition, the cache key and versioning
- [Register & Output](./definition-register.md): `defkit.Register()` and the output methods
- [Definition Modules](./modules.md): module layout and the `vela def` commands
- [Test definitions with vela def test](../cue/definition-testing.md): `test.#SourceExec` resolves a source with mocked providers

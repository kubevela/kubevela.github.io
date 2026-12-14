---
title: Register & Output
---

import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

`defkit.Register(def)` auto-registers a definition when its package is imported. Call it in `init()` so the registration happens automatically when the package is blank-imported. The output methods generate different representations of the definition. The [Complete Example](#complete-example) at the end of the page shows a real, cluster-verified component together with each output method's actual rendered output.

## defkit.Register and init()

The registration pattern relies on Go's `init()` function, which runs automatically when a package is imported. By calling `defkit.Register()` inside `init()`, each definition self-registers without any explicit wiring:

```go title="Go (defkit)"
func Webservice() *defkit.ComponentDefinition {
    // ...
    return defkit.NewComponent("webservice").
        Workload("apps/v1", "Deployment").
        Params(image, replicas).
        Template(webserviceTemplate)
}

// Auto-register when package is imported
func init() { defkit.Register(Webservice()) }
```

The `cmd/register/main.go` entry point uses blank imports to trigger all `init()` calls across every package, then writes the serialized registry to stdout:

```go title="cmd/register/main.go"
package main

import (
    "fmt"
    "os"

    "github.com/oam-dev/kubevela/pkg/definition/defkit"

    // Blank imports trigger init() in each package,
    // registering all definitions automatically.
    _ "my-platform/components"
    _ "my-platform/policies"
    _ "my-platform/traits"
    _ "my-platform/workflowsteps"
    _ "my-platform/sources"
)

func main() {
    output, err := defkit.ToJSON()
    if err != nil {
        fmt.Fprintf(os.Stderr, "failed to serialize registry: %v\n", err)
        os.Exit(1)
    }
    fmt.Print(string(output))
}
```

`defkit.ToJSON() ([]byte, error)` serializes every registered definition into a JSON payload that `vela def apply-module` reads to apply definitions to the cluster. Always check the error — there is no panic path; a malformed definition surfaces as a non-nil error here.

## Output Methods

`ComponentDefinition` exposes four output methods; `TraitDefinition`, `PolicyDefinition`, `WorkflowStepDefinition` and `SourceDefinition` expose only the two universal ones (`ToCue` and `ToYAML`).

| Method | Return | Applies to | Description |
|---|---|---|---|
| `.ToCue() string` | `string` | All kinds | Generate the CUE definition as a string. |
| `.ToCueWithImports(imports ...string) string` | `string` | `ComponentDefinition` only | Generate CUE with explicit import declarations prepended. Use `defkit.CUEImports.Strings`, `defkit.CUEImports.Strconv`, etc. for the standard CUE imports. |
| `.ToParameterSchema() string` | `string` | `ComponentDefinition` only | Generate only the `parameter: { ... }` CUE block (without the full definition wrapper). |
| `.ToYAML() ([]byte, error)` | `[]byte, error` | All kinds | Generate the Kubernetes YAML manifest for the X-Definition CRD; the CUE template is embedded in `spec.schematic.cue.template`. |

:::tip
`ToCue()` and `ToYAML()` are useful in unit tests to assert on the generated output without a live cluster. Use them with `go test` to verify that parameter defaults, types, and structure match expectations.
:::

## Deprecate a definition

`.Deprecated()` is on every kind: `ComponentDefinition`, `TraitDefinition`, `PolicyDefinition`, `WorkflowStepDefinition` and `SourceDefinition`. It writes the `definition.oam.dev/deprecated: "true"` label on the definition:

```go
package components

import "github.com/oam-dev/kubevela/pkg/definition/defkit"

func OldWeb() *defkit.ComponentDefinition {
	return defkit.NewComponent("old-web").
		Description("Use webservice instead").
		Workload("apps/v1", "Deployment").
		Deprecated()
}

func init() { defkit.Register(OldWeb()) }
```

After you apply it, the admission webhook treats the definition as follows:

- An Application that already uses it keeps working, and an update to it is admitted with a warning.
- An Application that starts using it is refused with `... is deprecated; to use it anyway, list it in the app.oam.dev/allow-deprecated annotation`.
- To admit a new use anyway, the Application lists the definition in the `app.oam.dev/allow-deprecated` annotation, comma separated, for example `app.oam.dev/allow-deprecated: "old-web,old-labels"`.

`vela def list-deprecated` lists the deprecated and retired definitions in the cluster. `.IsDeprecated()` reports whether a definition built in Go is marked.

## Complete Example

The `register-output-demo` component below is a minimal `ComponentDefinition` (Deployment workload, two parameters) that self-registers via `init()` and exercises all four output methods. Drop the file into the `components/` directory of a defkit module scaffolded via [Quick Start](./quick-start.md), then `vela def apply-module ./my-platform` to register the definition with the cluster. The output panes show the actual bytes that `comp.ToCue()`, `comp.ToCueWithImports(...)`, `comp.ToParameterSchema()`, and `comp.ToYAML()` return for this component — generated by running `go run ./cmd/dump` (or any small driver that calls these methods) against the module and pasted verbatim.

<Tabs groupId="defkit-register-output">
<TabItem value="go" label="Go (defkit)">

```go
// my-platform/components/register_output_demo.go
package components

import "github.com/oam-dev/kubevela/pkg/definition/defkit"

func RegisterOutputDemo() *defkit.ComponentDefinition {
    image := defkit.String("image").Description("Container image")
    replicas := defkit.Int("replicas").Default(1).Description("Replica count")

    return defkit.NewComponent("register-output-demo").
        Description("Minimal component demonstrating defkit.Register and the four output methods").
        Workload("apps/v1", "Deployment").
        Params(image, replicas).
        Template(registerOutputDemoTemplate)
}

func registerOutputDemoTemplate(tpl *defkit.Template) {
    vela := defkit.VelaCtx()
    image := defkit.String("image")
    replicas := defkit.Int("replicas")

    dep := defkit.NewResource("apps/v1", "Deployment").
        Set("metadata.name", vela.Name()).
        Set("spec.replicas", replicas).
        Set("spec.selector.matchLabels[app.oam.dev/component]", vela.Name()).
        Set("spec.template.metadata.labels[app.oam.dev/component]", vela.Name()).
        Set("spec.template.spec.containers[0].name", vela.Name()).
        Set("spec.template.spec.containers[0].image", image)
    tpl.Output(dep)
}

// Auto-register when this package is blank-imported by cmd/register.
func init() { defkit.Register(RegisterOutputDemo()) }
```

```go
// cmd/register-output-demo/main.go — exercises every output method on the component.
package main

import (
    "fmt"
    "os"

    "github.com/oam-dev/kubevela/pkg/definition/defkit"
    "my-platform/components"
)

func main() {
    comp := components.RegisterOutputDemo()

    fmt.Println(comp.ToCue())

    fmt.Println(comp.ToCueWithImports(
        defkit.CUEImports.Strings,
        defkit.CUEImports.Strconv,
    ))

    fmt.Println(comp.ToParameterSchema())

    yamlBytes, err := comp.ToYAML()
    if err != nil {
        fmt.Fprintf(os.Stderr, "ToYAML: %v\n", err)
        os.Exit(1)
    }
    fmt.Print(string(yamlBytes))
}
```

</TabItem>
<TabItem value="tocue" label="ToCue()">

```cue
"register-output-demo": {
    type: "component"
    annotations: {}
    labels: {}
    description: "Minimal component demonstrating defkit.Register and the four output methods"
    attributes: {
        workload: {
            definition: {
                apiVersion: "apps/v1"
                kind:       "Deployment"
            }
            type: "deployments.apps"
        }
    }
}
template: {
    output: {
        apiVersion: "apps/v1"
        kind:       "Deployment"
        metadata: {
            name: context.name
        }
        spec: {
            replicas: parameter.replicas
            selector: {
                matchLabels: {
                    "app.oam.dev/component": context.name
                }
            }
            template: {
                metadata: {
                    labels: {
                        "app.oam.dev/component": context.name
                    }
                }
                spec: {
                    containers: [{
                        name:  context.name
                        image: parameter.image
                    }]
                }
            }
        }
    }
    parameter: {
        // +usage=Container image
        image: string
        // +usage=Replica count
        replicas: *1 | int
    }
}
```

</TabItem>
<TabItem value="tocueimp" label="ToCueWithImports(...)">

```cue
import (
    "strings"
    "strconv"
)

"register-output-demo": {
    type: "component"
    annotations: {}
    labels: {}
    description: "Minimal component demonstrating defkit.Register and the four output methods"
    attributes: {
        workload: {
            definition: {
                apiVersion: "apps/v1"
                kind:       "Deployment"
            }
            type: "deployments.apps"
        }
    }
}
template: {
    output: {
        apiVersion: "apps/v1"
        kind:       "Deployment"
        metadata: {
            name: context.name
        }
        spec: {
            replicas: parameter.replicas
            selector: {
                matchLabels: {
                    "app.oam.dev/component": context.name
                }
            }
            template: {
                metadata: {
                    labels: {
                        "app.oam.dev/component": context.name
                    }
                }
                spec: {
                    containers: [{
                        name:  context.name
                        image: parameter.image
                    }]
                }
            }
        }
    }
    parameter: {
        // +usage=Container image
        image: string
        // +usage=Replica count
        replicas: *1 | int
    }
}
```

> The body is identical to `ToCue()`; `ToCueWithImports(...)` only prepends the `import (...)` block. Use it when the template body references CUE standard-library packages (`strings.ToLower`, `strconv.FormatInt`, `list.Concat`, etc.) that aren't auto-detected.

</TabItem>
<TabItem value="toparam" label="ToParameterSchema()">

```cue
parameter: {
    // +usage=Container image
    image: string
    // +usage=Replica count
    replicas: *1 | int
}
```

</TabItem>
<TabItem value="toyaml" label="ToYAML()">

```yaml
apiVersion: core.oam.dev/v1beta1
kind: ComponentDefinition
metadata:
  annotations:
    definition.oam.dev/description: Minimal component demonstrating defkit.Register
      and the four output methods
  labels: {}
  name: register-output-demo
spec:
  schematic:
    cue:
      template: "output: {\n\tapiVersion: \"apps/v1\"\n\tkind:       \"Deployment\"\n\tmetadata:
        name: context.name\n\tspec: {\n\t\treplicas: parameter.replicas\n\t\tselector:
        matchLabels: \"app.oam.dev/component\": context.name\n\t\ttemplate: {\n\t\t\tmetadata:
        labels: \"app.oam.dev/component\": context.name\n\t\t\tspec: containers: [{\n\t\t\t\tname:
        \ context.name\n\t\t\t\timage: parameter.image\n\t\t\t}]\n\t\t}\n\t}\n}\nparameter:
        {\n\t// +usage=Container image\n\timage: string\n\t// +usage=Replica count\n\treplicas:
        *1 | int\n}\n"
  workload:
    definition:
      apiVersion: apps/v1
      kind: Deployment
    type: deployments.apps
```

> `spec.schematic.cue.template` holds only the template body, the `output` and `parameter` blocks, as one quoted string (newlines escaped as `\n`, tabs as `\t`). The definition's name, description and workload are written to the YAML's own fields instead. Run `go run ./cmd/register-output-demo` to dump the YAML yourself.

</TabItem>
</Tabs>

Apply the registered definition with the conventional pipeline:

```shell
vela def apply-module ./my-platform        # discovers every Register() via the cmd/register entry point
vela up -f probe-application.yaml           # deploys an Application that references the component
```

## Related

- [Architecture](./architecture.md) — how the registration pipeline works end-to-end
- [Definition Modules](./modules.md): `cmd/register/main.go` and `vela def apply-module`
- [ComponentDefinition](./definition-component.md) — component-specific output methods
- [SourceDefinition](./definition-source.md): sources, listed with `defkit.Sources()`

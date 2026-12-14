---
title: Packages
description: Browse the CUE packages a definition can import, built into KubeVela or registered as Package resources, and the functions each one offers.
---

A definition's CUE can import packages: the ones built into KubeVela, such as `vela/kube` or `vela/http`, and your own, registered as `Package` resources that send each call to a provider service you run. The **Packages** page lists them all in one place, with each function's parameters, what it returns and a call you can copy, so you can write a definition against a package without going looking for its source.

Open it from the sidebar, at **Extension > Packages**. It needs the platform permission **Package View**, which the Admin role has.

## Find a package

![The Packages page with the All, Custom and Built-in filter: two Package resources, mysql with an HTTP provider and strings-ext with CueX, then built-in packages such as vela/addon and vela/base64 with KubeVela](../../resources/velaux-packages-list.png)

The list starts with the `Package` resources in the cluster, then the packages built into KubeVela. Search by name or import path, and narrow it with **All**, **Custom** (Package resources) or **Built-in**.

| Column | What it shows |
| --- | --- |
| **Name** | The package's name. Under it, a Package resource shows its namespace; a built-in one shows **Built-in** and what imports it: **components** (components, traits and sources compile with it) or **workflow steps**. |
| **Import path** | What a definition writes after `import`, such as `ext/example`. |
| **Provider** | What runs its functions: the protocol, **HTTP** or **HTTPS**, for a Package with a provider (its endpoint on hover); **KubeVela** for a built-in package; **CueX** for a Package of CUE alone. |
| **Functions** | How many functions it declares. |

A path can show up twice among the built-in packages when components and workflow steps are given different packages under it. Each entry says which one it is.

The built-in packages are the ones in the KubeVela release VelaUX was built against. A controller of another version may offer a few more or a few fewer.

## Read a package

Click a package to open it. The top of the page has the facts you need to use it:

| Field | What it is |
| --- | --- |
| **Import** | The import line, `import "ext/example"`, with a **Copy** button. |
| **Call as** | How a function is named once imported, `example.#Function`, from the `package` clause of its files. |
| **Provider** | The protocol and endpoint calls are sent to, or **Runs in KubeVela** for a built-in package, or **CUE only, no provider**. |
| **Headers** | The names of the headers sent to the provider. Their values are never shown. |
| **Imported by** | For a built-in package: components, workflow steps, or both. |

Below them are three tabs, each with a count:

- **Functions**: each function, with the operation it asks its provider for (its `#do`) and the provider (its `#provider`). Expand one to see its **Parameters** (`$params`), what it **Returns** (`$returns`), and a **Usage** example with **Copy**: the call with every required parameter left empty, ready to fill in.
- **Types**: the package's other definitions, the structs its functions take and return, with their fields. A field typed by another definition in the package is shown with that definition's fields.
- **Files**: the package's CUE files as written, each with **Copy**.

![The mysql package on its Functions tab, with its import line, Call as and Provider at the top, and #ListTables expanded to show its Parameters, Returns and Usage](../../resources/velaux-packages-function.png)

A function is any definition in the package that holds a `#do`. VelaUX reads the files as written rather than compiling them, since they may import packages only the controller has. If they don't parse, the page still lists the files, under **Its files could not be read**, with the reason.

## From the package to a definition

Take a Package like this one, from [External CUE Packages](/docs/next/platform-engineers/cue/external-packages):

```yaml
apiVersion: cue.oam.dev/v1alpha1
kind: Package
metadata:
  name: external-package
spec:
  path: ext/example
  provider:
    protocol: http
    endpoint: http://my-cuex-server:8443
  templates:
    utils.cue: |
      package example

      #ExampleFunctionName: {
        #do: "api/example-fn-name"
        #provider: "external-package"
        $params: {
          example_param: string
        }
        $returns: {
          example_result: number
        }
      }
```

Its page shows **Import** `import "ext/example"`, **Provider** **HTTP** `http://my-cuex-server:8443`, and one function, `#ExampleFunctionName`, whose **Usage** is:

```cue
example.#ExampleFunctionName & {
	$params: {
		example_param: ""
	}
}
```

Copy the import line and the usage into your definition's template, fill in the parameters, and read the result from `$returns`:

```cue
import "ext/example"

template: {
	lookup: example.#ExampleFunctionName & {
		$params: {
			example_param: parameter.name
		}
	}
	output: {
		apiVersion: "v1"
		kind:       "ConfigMap"
		metadata: name: context.name
		data: result: "\(lookup.$returns.example_result)"
	}
	parameter: name: string
}
```

[External CUE Packages](/docs/next/platform-engineers/cue/external-packages) covers registering a Package and writing the provider behind it.

## Related

- [Definitions](./overview.md): the Definitions page, including each definition's CUE source.
- [External CUE Packages](/docs/next/platform-engineers/cue/external-packages), in the KubeVela docs.

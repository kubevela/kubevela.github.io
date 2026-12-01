---
title: Definition Plugins
description: Replace the properties form VelaUX generates for a definition with a React component of your own.
---

VelaUX draws the properties form of every component, trait, policy, workflow step and source from the definition's parameters, and a [UI schema](../extend/ui-schema.md) can tune that form: field order, labels, which widget each field uses. Sometimes a definition deserves more than that. The `topology` policy, for example, asks for a list of cluster names, and the generated form gives you a text list to type them into from memory.

A **definition plugin** replaces the properties form for the definitions it names with your own React component. It writes the same `properties` the generated form would, so nothing changes in the Application; only the editing does. Every other definition keeps the generated form.

## What it looks like

VelaUX ships an example, `topology-picker`. With it enabled, adding a Topology policy shows the clusters VelaUX knows about as checkboxes, plus the namespace, in place of the generated form. Whichever form you use, the policy saved is the same:

```yaml
policies:
  - name: topology
    type: topology
    properties:
      clusters: [local]
      namespace: prod
```

<!-- screenshot: velaux-definition-plugins-topology.png: the Add Policy dialog for a topology policy, showing the plugin's cluster checkboxes and Namespace field in place of the generated form -->

Its full source is in the VelaUX repository under [`plugins/topology-picker`](https://github.com/kubevela/velaux/tree/main/plugins/topology-picker).

## Where the plugin's form shows

VelaUX looks for a plugin wherever it draws a definition's properties form: adding or editing a component, trait, policy or source in an application, and a step in the workflow editor. For each form:

| Situation | What you see |
| --- | --- |
| No enabled plugin names the definition | The generated form. |
| An enabled plugin names it | The plugin's form. If two do, the first one listed is used. |
| The YAML mode is on | The YAML editor, as always. The coding button on the properties card switches to it, and it edits the same properties. |
| The plugin fails to load, sets no form, or throws while rendering | The generated form, under a one-line notice naming the plugin. A broken plugin never locks anyone out of a definition. |

VelaUX loads the plugin list and each plugin's module once per session. After enabling or updating a plugin, reload the page to pick it up.

## Write a definition plugin

A definition plugin is a VelaUX plugin like any other: a `plugin.json`, a `module.ts` and your components, built with the same webpack setup as the other plugins in the VelaUX repository's `plugins/` folder. Copying `plugins/topology-picker` is the quickest start.

### plugin.json

```json
{
  "type": "definition",
  "id": "topology-picker",
  "name": "Topology Picker",
  "definitions": [{ "kind": "policy", "name": "topology" }],
  "info": {
    "description": "Pick the clusters of a topology policy from the clusters VelaUX knows about",
    "author": { "name": "KubeVela" },
    "version": "%VERSION%",
    "updated": "%TODAY%"
  },
  "dependencies": {
    "velauxDependency": ">=1.12.0",
    "plugins": []
  }
}
```

| Field | Description |
| --- | --- |
| `type` | `definition`. |
| `definitions` | The definitions the plugin replaces the properties form of. At least one. |
| `definitions[].kind` | `component`, `trait`, `policy`, `workflow-step` or `source`. |
| `definitions[].name` | The definition's name, as it appears in the type picker, for example `topology` or `webservice`. |

VelaUX refuses to load a definition plugin that names no definition, an unknown kind or an empty name, and a plugin of any other type that names one.

### module.ts

The module exports `plugin`, a `DefinitionPlugin` with the form and, optionally, a validator:

```ts
import { DefinitionPlugin } from '@velaux/data';
import { TopologyForm, validateTopology } from './components/TopologyForm';

export const plugin = new DefinitionPlugin().setForm(TopologyForm).setValidator(validateTopology);
```

### The form

The form is a React component that gets `DefinitionFormProps`:

| Prop | Description |
| --- | --- |
| `value` | The current properties, or nothing for a new one. |
| `onChange(value)` | Call it on every change with the whole properties object. Keep the keys your form doesn't edit, so values set elsewhere, in the YAML mode for example, aren't lost. |
| `definition` | `{ kind, name, description }` of the definition being filled in. |
| `context` | `{ project, appName }` where the form is open. A field is absent where the form has no such scope: a step in an application's workflow gets only `appName`, and a step in a pipeline or a shared workflow gets neither. |

`@velaux/ui` gives the plugin VelaUX's own components and services, so the form looks at home and can call the VelaUX API. A trimmed version of the example:

```tsx
import * as React from 'react';
import { DefinitionFormProps } from '@velaux/data';
import { Checkbox, getBackendSrv } from '@velaux/ui';

type State = { clusters: Array<{ name: string }> };

export class TopologyForm extends React.Component<DefinitionFormProps, State> {
  state: State = { clusters: [] };

  componentDidMount() {
    getBackendSrv()
      .get('/api/v1/clusters')
      .then((res: any) => this.setState({ clusters: (res && res.clusters) || [] }));
  }

  toggle = (name: string, checked: boolean) => {
    const picked = new Set<string>(this.props.value?.clusters || []);
    checked ? picked.add(name) : picked.delete(name);
    this.props.onChange({ ...(this.props.value || {}), clusters: Array.from(picked) });
  };

  render() {
    const picked = new Set<string>(this.props.value?.clusters || []);
    return this.state.clusters.map((c) => (
      <label key={c.name}>
        <Checkbox checked={picked.has(c.name)} onChange={(checked: boolean) => this.toggle(c.name, checked)} />
        {c.name}
      </label>
    ));
  }
}
```

### Validation

A validator takes the properties and returns a message to block saving, or nothing:

```ts
export function validateTopology(value?: { clusters?: string[] }): string | undefined {
  if (!value || !value.clusters || value.clusters.length === 0) {
    return 'Pick at least one cluster';
  }
  return undefined;
}
```

The message shows under the form when someone presses Create or Update. Without a validator, anything the form produces is accepted, and KubeVela still checks the properties against the definition when the application deploys. In the YAML mode the plugin's validator doesn't run; the generated form's checks do.

## Build and install it

Build the plugin from the VelaUX repository:

```shell
yarn workspace @velaux-plugins/topology-picker build
```

The build lands in the plugin's `dist/` folder. Then get it to VelaUX one of two ways:

- **From a folder.** The VelaUX server loads every plugin it finds in its plugin folders: `plugins` beside the server by default, or the folders you pass with `--plugin-path`. While developing, start a local server with `--plugin-path` pointing at the built plugin.
- **From a URL.** Package `dist/` as a `.tar.gz`, put it where VelaUX can download it, and install it through the API. VelaUX downloads it into its first plugin folder and enables it:

  ```shell
  tar -czf topology-picker.tar.gz -C dist .
  curl -X POST https://velaux.example.com/api/v1/manage/plugins/topology-picker/install \
    -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
    -d '{"url": "https://example.com/plugins/topology-picker.tar.gz"}'
  ```

A plugin VelaUX has loaded shows on the **Addons** page, under the **VelaUX Plugins** tab. Click it, then **Enable**. Managing plugins needs an admin.

<!-- screenshot: velaux-definition-plugins-enable.png: the VelaUX Plugins tab on the Addons page with the Topology Picker card, and its page with the Enable button -->

Once it's enabled, reload VelaUX, open any application, add a Topology policy, and the plugin's form shows in place of the generated one.

## Related

- [Definitions](./overview.md): the forms VelaUX generates from definitions.
- [UX of Definition](../extend/ui-schema.md): tune the generated form instead of replacing it.

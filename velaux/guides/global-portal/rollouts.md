---
title: Rollouts Across Hubs
---

:::caution
Rollouts are experimental and may change.
:::

A rollout takes a definition, or an addon or crate at a pinned version, to your hubs in order: first to a canary step, say, then to production. Each step is a set of hubs chosen by their labels.

## Switch them on

Rollouts are off unless VelaUX is started with them. Set `enableRollouts=true` on the portal, and on each hub that should take them:

```shell
vela addon enable velaux-portal enableRollouts=true
vela addon enable velaux enableRollouts=true
```

Then an admin switches them on in the portal's **Platform settings**, under **Experimental features**. Switching them off again hides them and keeps what they hold.

![Experimental features in Platform settings](../../resources/global-portal-experimental.png)

A hub without `enableRollouts` refuses the installs a rollout makes. Hubs below KubeVela 1.12, and hubs whose version isn't known yet, are skipped and say why.

## Set the rollout path

On **Rollouts**, click **Set the path** and add a step for each stage, each with a name and the hub labels that pick its hubs, such as `env=staging`. A hub's labels are set when it [joins](./connect-hubs.md#3-point-the-hubs-addon-at-the-portal).

![Rollouts, with the path and what's been staged](../../resources/global-portal-rollouts.png)

## Stage

Click **Stage a rollout** and give one whole definition, as `kubectl` would apply it. CI stages the same way, with `POST /api/v1/releases`. An addon or crate at a pinned version is staged through that API, or by a [watch](#watch-a-registry).

![Stage a rollout](../../resources/global-portal-stage-rollout.png)

Staging applies nothing. It dry-runs the change on every hub on the path, shows what each would create or change, and lists the conflicts:

| Conflict | Means |
| --- | --- |
| Drift | The hub's copy has been changed since it was last rolled out |
| Another rollout in flight | Something else is on its way to that hub |
| Won't apply | The hub would refuse it, with its reason: it doesn't take your sign-in, say, or its registry doesn't hold that version |

Each conflict must be acknowledged before the rollout goes on.

![A staged rollout with its conflicts](../../resources/global-portal-rollout-detail.png)

## Deploy and promote

**Deploy to** the first step applies it to that step's hubs, through each hub's own API as you. **Promote to** the next step does the same there, and **Retry** runs a failed step again. Each hub checks every apply against your permissions there, as it would if you'd made the change on the hub yourself.

**Stop** ends a rollout. It goes no further, and hubs it was applied to keep what they were given.

## Watch a registry

A watch stages a rollout for each new version of an addon or crate that appears in an OCI registry:

1. On **Registries**, click **Add a registry** and give it a name, its address (such as `oci://ghcr.io/acme`) and credentials if it needs them.
2. On **Watches**, click **Add a watch**: the kind and name of what to watch, the registry and repository, an optional version range (such as `^1.4`), the addon registry each hub installs it from, the service account it stages as, and how often to check.

A watch stages as a service account on the portal; deploying stays with people. **Check now** reads the repository at once, and **Stage a version** stages an older version it holds.

## Who may do what

Only admins hold rollouts, registries and watches by default. Each hub still checks every apply itself, so a rollout can do no more on a hub than the person deploying it could do there.

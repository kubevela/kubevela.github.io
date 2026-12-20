---
title: "State of KubeVela 2026: From Explorations to Shipping Code"
author: Anoop Gopalakrishnan
author_title: KubeVela Team
author_url: https://github.com/anoop2811
author_image_url: https://avatars.githubusercontent.com/u/2038273?v=4
tags: [KubeVela, "2026", community, roadmap, CNCF, year-in-review]
description: "Looking back at KubeVela in 2026: DefKit in 1.11, Vela MCP and the largest release in years with 1.12, a contributor community that nearly doubled, and where we want to go in 2027"
image: https://raw.githubusercontent.com/oam-dev/KubeVela.io/main/docs/resources/KubeVela-03.png
hide_table_of_contents: false
---

Last December, we wrote that [2025 was about maturity](/blog/2025/12/20/state-of-kubevela-2025/). We also described three things we wanted to explore in 2026, and we were careful to call them "explorations, not promises."

A year later, two of the three are shipping code: DefKit in [1.11](https://github.com/kubevela/kubevela/releases/tag/v1.11.0) and Vela MCP in [1.12](https://github.com/kubevela/kubevela/releases/tag/v1.12.0).

<!--truncate-->

Seventy-two people had pull requests merged across the KubeVela and oam-dev repositories this year, almost double last year's 37. Together they merged 1,096 pull requests, more than four times last year's count, and about half of those landed outside the core repository. 1.11 came out in July. 1.12 followed on December 14, and it's the largest release we've put together in a long time.

This post covers what shipped, how it lines up with what we said a year ago, and where we want to go next. First, though, we want to remember Reetika Malhotra, a contributor and friend whose work is part of 1.12.

## Remembering Reetika Malhotra

With this release, we remember **Reetika Malhotra ([@Reetika2509](https://github.com/Reetika2509))**, an active member of our community who has passed away. [KubeVela 1.12 is dedicated to her](https://github.com/kubevela/kubevela/releases/tag/v1.12.0).

Reetika's contributions are part of this release. She helped [make reusable definitions install through addons](https://github.com/kubevela/kubevela/pull/7438) and worked on giving those definitions [the right identity and namespace](https://github.com/kubevela/kubevela/pull/7456).

We are grateful for the time and care she gave to KubeVela. Our thoughts are with her family, friends and everyone who worked alongside her. We will miss her.

## 2026 by the numbers

If we'd counted only the core repository, we'd have missed **22 of the 72 people** whose pull requests we merged this year. **538 of 1,096 merged pull requests (PRs)** landed outside core, including 125 in the docs and website, 99 in Workflow, 42 in VelaUX and 42 in cluster-gateway.

| Public repositories across both organizations | 2025 | 2026 | Change |
| --- | ---: | ---: | ---: |
| Repositories with a merged PR | 18 | 26 | +44.4% |
| Merged PRs, all branches | 234 | 1,096 | +368.4% |
| PRs by non-bot accounts | 218 | 908 | +316.5% |
| PRs outside the core repository | 108 | 538 | +398.1% |
| Distinct non-bot PR author accounts | 37 | 72 | +94.6% |
| Commits on default branches | 404 | 1,766 | +337.1% |
| Published GitHub releases | 10 | 66 | +560.0% |

_Both years run from January 1 through December 13 across all 52 public repositories in the [kubevela](https://github.com/orgs/kubevela/repositories) and [oam-dev](https://github.com/orgs/oam-dev/repositories) organizations. Fifteen of this year's releases are automated [AWS Emulator packaging builds](https://github.com/kubevela/cloud-emulators/releases)._

![Monthly merged pull requests across kubevela and oam-dev in 2025 and 2026. The totals are 234 and 1,096, and both years stop on December 13.](/img/blog/state-of-kubevela-2026/monthly-merged-prs.svg)

We'd published nine stable core releases by December 13, up from seven a year earlier. **The recently released 1.12 makes ten.**

[Vortexa](https://github.com/kubevela/community/pull/265) and [Guidewire](https://github.com/kubevela/community/pull/270) both added their names to our [list of production users](https://github.com/kubevela/community/blob/main/ADOPTERS.md) this year. If your team uses KubeVela, [tell us how](https://github.com/kubevela/kubevela/issues/1662). Even a few lines can help someone deciding whether to try it.

## What we said last year, and what happened

| What we wanted to explore | Where we are now |
| --- | --- |
| Use AI to help people work with their platform | **An implementation to try.** Vela MCP ships in 1.12. An assistant can inspect definitions and Applications, explain failures and preview changes. |
| Make platform building blocks easier to write using familiar tools and languages | **Shipped in 1.11.** DefKit lets teams write definitions in Go and generate the CUE that KubeVela runs. |
| Help teams operate applications with more proactive guidance | **Still an exploration.** The new diagnosis and admission checks help with parts of it. Cost awareness and performance advice remain open work. |

Two ideas now have software behind them. The third still needs work.

## v1.11: platform definitions in Go

A definition is some of the most consequential code a platform team writes. Change one and you change how every application on the platform gets delivered. Until this year, it also had to be written in CUE, a language most platform teams use nowhere else.

On July 20, [KubeVela 1.11](https://github.com/kubevela/kubevela/releases/tag/v1.11.0) introduced [DefKit](/blog/2026/09/09/why-we-write-kubevela-definitions-in-go/). A team that already writes Go can use its usual tools to write and test definitions. DefKit generates the CUE that KubeVela understands, so what reaches the cluster stays the same.

### From Atlanta to Salt Lake City

[In Atlanta last year](https://www.youtube.com/watch?v=0yW79y48U3k), we talked about how a database team, a security team or a storage team could each build and maintain a piece of the platform. This year we brought that idea to KubeCon North America in Salt Lake City, with DefKit as one of the ways to build those pieces.

At the booth, a sample product catalog needed a bucket to store its data. We deployed it four times on a laptop with local cloud emulators: with CUE and Crossplane, with a DefKit definition written in Go, with AWS Controllers for Kubernetes (ACK), and with Crossplane and Google Cloud Storage. Every time, the application asked for its bucket with the same three properties.

![A bucket request can reach S3 through ACK or Crossplane, or Google Cloud Storage through Crossplane.](/img/blog/state-of-kubevela-2026/bucket-request-paths.svg)

The application team kept asking for a bucket in the same way, while the platform team changed how it provided one. That's the idea behind KubeVela: application teams describe what they need, and the teams who know the infrastructure decide how to deliver it. Thank you to everyone who stopped by our booth. The [walkthroughs and code are online](https://github.com/guidewire-oss/kubecon-na-2026).

1.11 also introduced a native Helm component as a preview, scheduled workflows, fixed definition parameters and compatibility tools for the CUE engine update. The [1.11 release notes](/docs/release-notes/v1.11/v1.11.0/) cover the rest.

## v1.12: the big one

[KubeVela 1.12 shipped on December 14](https://github.com/kubevela/kubevela/releases/tag/v1.12.0), with [229 commits since 1.11.0](https://github.com/kubevela/kubevela/compare/v1.11.0...v1.12.0). There is a lot in it, but the questions behind it are familiar. What happens when delivery stops halfway through? How do we change a platform capability without breaking the applications that use it? How do we find out why an application is unhealthy?

### Three teams, one missing namespace

One of our [Salt Lake City demos](https://github.com/guidewire-oss/kubecon-na-2026/blob/main/vela1.12-preview-demo/loops/06-failure-and-restart.sh) gives three teams a quota each, with Team B's namespace left out on purpose. A single `forEach` step works through the teams in order. Team A gets its quota. Team B fails. Team C gets skipped. Do we have to run the whole thing again?

![The first pass succeeds for A, fails for B and skips C. After creating the missing namespace, restart at B. A keeps its quota while B and C get theirs.](/img/blog/state-of-kubevela-2026/foreach-restart.svg)

Not anymore. Create the namespace and [restart from Team B](/workflow/guides/steps/for-each/#restarting):

```bash
kubectl create namespace demo-loops-6-team-b
vela workflow restart team-quotas -n demo-loops-6 --step quota-1
```

B runs again and C gets its turn, while A keeps its result. Imagine doing that for the 47th namespace in a list of 50. The feature took four repositories: the [shared API](https://github.com/kubevela/pkg/pull/142), [KubeVela](https://github.com/kubevela/kubevela/pull/7396), [Vela Workflow](https://github.com/kubevela/workflow/pull/261) and a [VelaUX preview](https://github.com/kubevela/velaux/pull/978) that shows where a loop stopped, item by item.

### What if the bucket API itself has to change?

Back to the catalog. The storage team wants to rename `region` to `location` and require an `owner`. That would break the catalog, along with every other application that asks for a bucket. The usual way out has been to copy the definition to a new name like `bucket-v2`, until the cluster is full of copies with no clear owner.

With [Crates](/docs/platform-engineers/crate/intro/) (alpha, off by default), one package can carry both versions of the API, together with the resources they need. An application picks one in its component type.

```yaml
# An existing application stays on v1
- name: photos
  type: aws-s3/v1/bucket
  properties:
    region: eu-west-1

# A new application starts on v2
- name: invoices
  type: aws-s3/v2/bucket
  properties:
    location: eu-central-1
    owner: team-billing
```

Nobody has to move on the day v2 arrives. When the storage team later drops v1 from the package, it stays installed and marked as deprecated while any application still uses it.

![Teams can author definitions in Go or CUE, test them, and distribute a versioned crate through an OCI registry.](/img/blog/state-of-kubevela-2026/crate-distribution.svg)

A crate is published to an OCI registry, like container images and Helm charts. KubeVela installs the supporting resources first, waits until they are ready and makes the definitions available last. DefKit and crates fit together: DefKit is a way to write and test a definition, and a crate is how you version and ship it, whether it's written in Go or in CUE. The [Crossplane example](/docs/platform-engineers/crate/crate-crossplane/) walks through both versions. If you tried an alpha, crates were called _modules_; the [upgrade notes](https://github.com/kubevela/kubevela/releases/tag/v1.12.0#upgrade-notes) cover the rename.

### An assistant that knows your platform

For many teams, the hardest part of adopting KubeVela was never the application model. It was writing the first definitions. Which cloud controller is installed? What does its custom resource expect? Does the template actually produce something the cluster will accept?

The 1.12 CLI includes a Model Context Protocol server, [Vela MCP](/docs/tutorials/vela-mcp/), that lets an AI assistant answer those questions from your cluster instead of from memory. Paired with our [DefKit authoring skill](https://github.com/kubevela/skills/tree/main/kubevela-defkit-author), a platform engineer can ask for something like this:

> Give our developers a bucket component backed by whatever provisioner we run here.

The assistant asks the platform which provisioner is installed, ACK or Crossplane, and reads the schema of the resource it will create. It writes the definition in Go with DefKit, renders a sample application and has the API server check every object against the installed CRDs, without storing anything. What happens next is up to you. The assistant can open a pull request with the same git tools your team already uses, or install the definition on a test cluster with the `vela` CLI, just as you would. Our [DynamoDB example](https://github.com/kubevela/skills/tree/4115180c27475002169396cbc8151e391f49eabf/kubevela-defkit-author/assets/aws-dynamodb) went one step further and checked what the controller actually created in a [local emulator](https://github.com/kubevela/cloud-emulators).

That changes the pace at which a platform can grow. If writing definitions was what kept your team from trying KubeVela, an afternoon can now produce a tested one. And because developers only see the component, not the provisioner behind it, the platform team can move from one cloud or controller to another, just as we did at the booth, without asking anyone to rewrite their applications.

Changing a definition later is safer too:

> Before I change this bucket definition, which applications would be affected, and what would change?

`diff_definition_impact` counts the applications that use the definition in the namespaces you can read, renders the first ten before and after the proposed edit, and warns you when there were more than it rendered. The platform team gets an early look at the blast radius before anyone merges.

And when something does break, application developers get answers in their own terms:

> Why is my Application unhealthy? Which resource led you to that conclusion?

The diagnosis [follows the cloud controller's resources](https://github.com/kubevela/kubevela/pull/7744), including ACK and Crossplane objects, and cites the object behind every claim. A developer learns that the bucket is missing a permission or has hit a quota, not just that a Pod never became ready. To try it, point your 1.12 CLI at a test cluster and run `vela mcp config`. Writes are off by default.

![An assistant can inspect an Application through Vela MCP. Platform teams can also use KubeVela to deliver AI workloads.](/img/blog/state-of-kubevela-2026/vela-mcp-and-ai-platform.svg)

This is only the first part. Today Vela MCP helps you build and run what lives on your clusters. The [Cluster Infrastructure KEP](https://github.com/kubevela/kubevela/blob/master/design/vela-core/kep-cluster-infrastructure.md) aims to do the same for the clusters themselves: describe a cluster as versioned layers owned by different teams, and create, adopt or upgrade a fleet from that description. Most clusters today are pets, each with its own name, history and quirks that only a few people remember. We want them to be cattle, so that asking an assistant to roll a change across fifty clusters, or to explain why one of them drifted, is as ordinary as asking about one application.

### Also in 1.12

- **Sources.** An Application can read the data it needs with an expression such as `$(source.settings.data.team)`, on the hub or on each target cluster. See the [sources guide](/docs/getting-started/sources/).
- **Reading another component.** An API can [read the address its database publishes](/docs/end-user/reading-components/), and KubeVela waits for the database to become healthy.
- **Configuration as Kubernetes resources.** [Config now has its own CRDs and controller](https://github.com/kubevela/kubevela/pull/7211). Anish Bista [wrote about building it](/blog/2026/11/24/lfx-mentorship-secure-config/), and there is a [migration guide](/docs/upgrade-guides/v1.12/config-migration/).
- **Version selection.** Two teams can both ask for `bucket@v1`, and [one can follow compatible releases](https://github.com/kubevela/kubevela/pull/7974) while the other waits for its change window.
- **Definition governance.** Authors can [limit where a definition is used](https://github.com/kubevela/kubevela/pull/7388), [cap how often](https://github.com/kubevela/kubevela/pull/7390), and let teams [extend it](/docs/platform-engineers/cue/definition-inheritance/). A trait can [name the component types it applies to](https://github.com/kubevela/kubevela/pull/7953).
- **Helm, policies and readiness.** [Post-render Helm charts](https://github.com/kubevela/kubevela/tree/v1.12.0/docs/examples/helmchart-postrender) with Kustomize or CUE, choose [how policy changes reach existing Applications](https://github.com/kubevela/kubevela/pull/7530), and judge readiness with kstatus.
- **Operations.** Rollbacks [preserve older revisions](https://github.com/kubevela/kubevela/pull/7817) and the controller [renews its own certificates](https://github.com/kubevela/kubevela/pull/7477).

## Beyond the core repository

The work outside core grew from **281 to 1,416 default-branch commits** and from **3 to 47 published releases**. Here is some of what it gives teams.

| Project | Release | What you can use or try |
| --- | --- | --- |
| **Workflow and pkg** | [Workflow 0.8.0](https://github.com/kubevela/workflow/releases/tag/v0.8.0), [pkg 1.12.0](https://github.com/kubevela/pkg/releases/tag/v1.12.0) | Loop over a list, inspect each result and restart from a failed item. |
| **VelaUX** | [1.12.0-alpha.1](https://github.com/kubevela/velaux/releases/tag/v1.12.0-alpha.1) | See sources and data flow on the application graph and inspect loop items. |
| **cluster-gateway** | [1.10.0](https://github.com/oam-dev/cluster-gateway/releases/tag/v1.10.0) | Carry callers' identity into managed clusters so each target cluster enforces their permissions. |
| **Terraform Controller** | [0.9.2](https://github.com/kubevela/terraform-controller/releases/tag/v0.9.2) | Fixes for numeric variables, state backends during deletion and connection Secrets. |
| **docker-terraform** | [1.3.0-alpha.1](https://github.com/oam-dev/docker-terraform/releases/tag/v1.3.0-alpha.1) | A preview with OpenTofu and native Arm support. |

The [catalog](https://github.com/kubevela/catalog), [Go definitions](https://github.com/kubevela/vela-go-definitions) and [assistant skills](https://github.com/kubevela/skills) also grew this year, and a new [AWS credential provider](https://github.com/kubevela/aws-auth-provider) is ready for early testers who want short-lived EKS access through IAM roles.

## Before you upgrade

From 1.11, run the read-only [pre-upgrade check](https://github.com/kubevela/kubevela/blob/v1.12.0/hack/preupgrade-check-1.12.sh) against your cluster first, then follow the [1.12 upgrade guide](/docs/upgrade-guides/v1.12/#1-apply-the-v112-crds-server-side) to apply the new CRDs server-side before upgrading the chart; Helm does not upgrade CRDs for you. Read the [upgrade notes](https://github.com/kubevela/kubevela/releases/tag/v1.12.0#upgrade-notes) and [known issues](https://github.com/kubevela/kubevela/releases/tag/v1.12.0#known-issues). In particular, the chart now [forwards the identity of `kubevela:client` users](https://github.com/kubevela/kubevela/pull/8000) to managed clusters, which needs cluster-gateway 1.10.0 or later.

## The people behind the work

Across both organizations, 72 people had a PR merged this year. Some worked in core; others improved documentation, workflows, examples and the tools around it. Thank you to all of them, and to everyone who reviewed, tested and helped others use the work.

Mentorship became working software. [Kavish Parikh](/blog/2026/08/25/lfx-helm-lru-cache/), mentored by **Ayush Kumar and Vishal Kumar**, built the cache that keeps native Helm charts within a memory budget. Ayush also [tried the application model for AI inference](/blog/2026/07/22/oam-ai-inference-with-kubevela/). [Anish Bista](/blog/2026/11/24/lfx-mentorship-secure-config/), mentored by **Chaitanya Reddy and Jerrin Francis**, worked on Secret-backed HTTP headers and the first Config CRDs, and Jerrin's follow-up work brought the Config changes into 1.12.

A special thank you to [Ayush Kumar](https://github.com/kubevela/community/pull/272), [Jerrin Francis](https://github.com/kubevela/community/pull/275) and [Vishal Kumar](https://github.com/kubevela/community/pull/279) for joining the project's reviewers, and to **Jerrin Francis and Gowtham S** for bringing KubeVela to [KubeCon India](https://kccncind2026.sched.com/2026-06-18/list/descriptions/) in June.

## What this year taught us

Last year's lessons still hold up: listen to users, keep production use in mind, and treat documentation as part of the product. The [native Helm](https://github.com/kubevela/kubevela/issues/6973) work started as a question about an extra installation dependency and became a capability teams use. A bigger release also made reviewability matter more, so the Config and MCP work landed as a series of smaller changes with tests. And if a guide leaves you guessing, tell us. The explanation you needed is often the best first contribution.

## What we'd like to show you next year

The first job is to give 1.12 time in real clusters. Some parts are still alpha and opt-in, and we need to hear where the defaults are awkward and what makes an upgrade hard.

Back to our catalog. It can save a product. What would it take to restore the database after a bad migration? In 2027, we'd like the team that publishes the database component to be able to [ship restore, backup and failover operations with it](/docs/roadmap/2027-03-roadmap/), so a developer can request a restore and follow it through approval and completion.

With [Open Cluster Management now CNCF Incubating](https://www.cncf.io/blog/2026/11/10/open-cluster-management-ocm-becomes-a-cncf-incubating-project/), our [multi-cluster proposal](/docs/roadmap/2027-06-roadmap/) explores running more of the work, including workflows and health checks, on each target cluster, while the hub decides what belongs where.

![Proposed 2027 architecture with placement on the hub and component execution and health checks on each target cluster.](/img/blog/state-of-kubevela-2026/multicluster-proposal-2027.svg)

We're also exploring [cluster blueprints](/docs/roadmap/2027-12-roadmap/) that let the teams responsible for each layer of a cluster version it independently, and we want to [repeat our 2021 performance tests](/docs/roadmap/2027-09-roadmap/). The [roadmap](/docs/roadmap/) lays out these plans quarter by quarter, and the [vNext proposals](https://github.com/kubevela/kubevela/blob/v1.12.0/design/vela-core/keps/README.md) describe where they lead toward KubeVela 2.0. If you run KubeVela today, tell us which of these would help you most, and what would make a migration hard.

## Join the KubeVela community

Our Salt Lake City demo started with a team that needed a bucket. What was the last thing a developer on your team had to open a ticket for? If it was a database restore, we'd love to hear who approved it and what you did by hand. Those are exactly the details we need as we design the restore workflow.

**Bring that story to our [community call](https://github.com/kubevela/community#community-meetings)** on the third Thursday of every month at **8 a.m. Pacific**, or say hello in [#kubevela](https://cloud-native.slack.com/archives/C01BLQ3HTJA) on CNCF Slack ([get an invite](https://slack.cncf.io/)). You're welcome on your very first day with KubeVela.

### Make your first contribution

- **Try 1.12 on your laptop.** Run the [definition test from our booth](https://github.com/guidewire-oss/kubecon-na-2026/blob/main/vela1.12-preview-demo/testing/01-component-render.sh). It needs no cluster, and it deliberately breaks one test. Could you tell what went wrong from the error alone? Tell us in [GitHub Discussions](https://github.com/kubevela/kubevela/discussions).
- **Help the next person get started.** If a guide confused you, [show us which step](https://github.com/kubevela/kubevela.github.io/issues/new).
- **Write some code.** Pick a [good first issue](https://github.com/kubevela/kubevela/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22), or [open one](https://github.com/kubevela/kubevela/issues/new/choose) for the change you have in mind, and ask a maintainer to assign it to you before you open a pull request. The [contributor guide](https://github.com/kubevela/kubevela/blob/master/CONTRIBUTING.md) has the details.

About that last step. AI assistants have made writing a pull request wonderfully fast. Reviewing one still runs at the speed of a maintainer and a cup of coffee. So, as a team, we've agreed to start with an issue: it lets us talk through the idea together, make sure nobody else is already halfway through it, and give your PR the attention it deserves when it arrives. Unless you're a maintainer, a PR without an assigned issue won't be picked up and may be closed. That's not a closed door, just a knock first. We really do want your contribution, and we'd rather spend our time helping you land it than finding out three people fixed the same bug.

Thank you to everyone who spent time with us this year, at the booth, on a call or in a pull request. We'd love to build next year's booth demo around a problem you bring us.

See you in 2027.

---

_The KubeVela Team_

_December 2026_

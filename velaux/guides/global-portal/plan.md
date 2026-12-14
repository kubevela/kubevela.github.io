---
title: Plan a Global Portal
---

A Global Portal is quick to install. Most of the work is deciding where it sits and making sure the right things can reach each other, so it's worth ten minutes here before you start.

## What talks to what

Three kinds of traffic flow between the portal and its hubs:

| From | To | When | Over |
| --- | --- | --- | --- |
| People's browsers | The portal | Always | Whatever you expose: usually an ingress with a public certificate |
| The portal | Each hub's VelaUX | Every page, every 30 seconds for health, and once to check a joining hub | https, to the hub URL you register. Plain http only to `localhost`. |
| Each hub | The portal | Once, to join with a join token | https, to the portal URL you give the hub |
| Each hub | The portal's identity provider | When someone signed in through SSO reaches the hub | https, to the provider's issuer, which for the portal's Dex is `<publicURL>/dex` |

A hub never needs to reach the portal again after it joins, unless people sign in through SSO: then the hub checks their ID tokens with the issuer itself, so it must reach the issuer and trust its certificate with the hub's own system trust store.

:::note
The portal must be able to call each hub. A hub that can only reach out, behind a firewall that lets nothing in, can't be added yet.
:::

## Topologies

### A portal on a cluster of its own

```
   portal cluster              eu cluster                 us cluster
 ┌───────────────┐          ┌───────────────┐          ┌───────────────┐
 │ velaux-portal │ ───────▶ │ velaux        │          │ velaux        │
 │               │ ───────────────────────────────────▶│               │
 └───────────────┘   https  │ KubeVela      │          │ KubeVela      │
                            └───────────────┘          └───────────────┘
```

The recommended shape for production. The portal's cluster needs KubeVela only to install the addon: the portal reads nothing from it but its own records. Keeping it apart means a problem on any hub's cluster never takes the portal with it, and the portal's ServiceAccount shares `vela-system` with nothing else.

You need:

- a DNS name for the portal, such as `portal.example.com`, with a certificate browsers and hubs trust;
- a DNS name for each hub's VelaUX, such as `velaux.eu.example.com`, with a certificate the portal trusts;
- network paths: portal to each hub, each hub to the portal.

### A portal beside a hub, on one cluster

Handy for trying it out, for a small setup, or for a management cluster that already runs a hub. The portal reaches the hub over the hub's Service, `https://velaux-server.vela-system.svc:8443`, with certificates VelaUX makes itself, so there's no DNS or ingress to set up for the join. [A portal and a hub on one cluster](./same-cluster.md) walks through it.

Two things to know before choosing it:

- The portal's ServiceAccount reads and updates only the Secrets in `vela-system` it names, made for it by the install, and creates none. Beside a hub, `vela-system` also holds KubeVela's Secrets, such as cluster credentials, which the portal never reads.
- The dex addon serves one config, `dex-config`, so only one VelaUX on a cluster can sign in through it. The portal keeps its Dex config apart (`velaux-portal-dex-config`) so the two never overwrite each other; to run single sign-on on the portal through the dex addon, set its `dexConfigSecret` to `dex-config` and leave the hub's sign-in local.

Other hubs on other clusters can join a portal like this as well, the same way as for a portal on its own cluster.

### Many regions

```
                       ┌──────────────────┐
                       │  Global Portal   │
                       └──┬──────┬──────┬─┘
          ┌───────────────┘      │      └───────────────┐
          ▼                      ▼                      ▼
   eu-west (prod)         us-east (prod)          dev (dev)
   region=eu-west-1       region=us-east-1        env=dev
   env=prod               env=prod
```

The same as a portal on its own cluster, with more hubs. Plan the **labels** each hub joins with, since they do a lot of work later:

| Labels are used for | Example |
| --- | --- |
| Grouping and filtering in the hub switcher | Group by `region` (the default), or any label key, on **Manage Hubs** |
| Limiting access keys and join tokens to some hubs | A key that reaches only `env=dev` |
| Picking the hubs in each [rollout](./rollouts.md) step | Staging first, then `env=prod` |

Labels follow Kubernetes label syntax, and can be changed later on **Manage Hubs**.

Put the portal where it has a good network path to every hub. Each page through the portal is one call to one hub, and an All Hubs page waits up to 15 seconds on each.

## Choosing how hubs connect

| | Join token | Add Hub by hand |
| --- | --- | --- |
| Who does it | The hub's install, at start | A portal admin, on **Manage Hubs** |
| What moves between teams | A join token, one hour, one use | A Portal Access Key minted on the hub, and the portal's trust values copied to the hub |
| The portal checks it can reach the hub first | Yes | No: it shows as unreachable until it can |
| The hub's portal trust | Set for you | Set by the hub's admin |
| Best for | Installs as code, GitOps, most cases | A hub you can't redeploy, or reconnecting a hub that joined once already |

Both are covered in [Connect hubs](./connect-hubs.md).

## Choosing TLS

| Option | Use it when | See |
| --- | --- | --- |
| A public certificate on an ingress | The portal and hubs are reached by DNS names, and you already issue certificates for ingresses | [Public certificates](./tls.md#public-certificates-on-an-ingress) |
| A private CA | Your certificates come from an internal CA the other side doesn't trust by default | [A private CA](./tls.md#a-private-ca) |
| `serviceTLS` | The caller is on the same cluster, and reaches VelaUX over its Service | [serviceTLS](./tls.md#servicetls-https-inside-the-cluster) |

## Sign-in

Decide how people sign in to the portal before hubs join, since each hub's portal trust is set from it when it joins:

| Portal sign-in | What hubs check | Hubs need |
| --- | --- | --- |
| SSO through Dex, with `publicURL` | Your own ID token, against the portal's Dex | To reach `<publicURL>/dex` over https with a publicly trusted certificate |
| Local accounts on the portal | A token the portal signs | Nothing more: the portal's key is given to them when they join |

SSO is the stronger choice: a hub then checks who you are with the identity provider, rather than taking the portal's word for it. See [Sign-in and users across hubs](./sign-in.md).

:::tip
If you switch the portal to SSO after hubs have joined, each hub's portal trust needs the new issuer and client ID. **Manage Hubs** flags each hub that doesn't match, and [Manage hubs](./manage-hubs.md#when-the-portal-changes) says how to fix it.
:::

## Checklist

- [ ] Where the portal runs, and its address (`https://portal.example.com`).
- [ ] Each hub's name (lower case, 2 to 31 characters, such as `eu-west`), display name, labels and address.
- [ ] The certificate each side presents, and whether the other side trusts its issuer.
- [ ] The portal can reach each hub's address; each hub can reach the portal's.
- [ ] How people sign in to the portal, and, with SSO, that hubs can reach `<publicURL>/dex`.
- [ ] Who on each hub grants roles to people arriving from the portal.

Next: [Install the Global Portal](./install.md).

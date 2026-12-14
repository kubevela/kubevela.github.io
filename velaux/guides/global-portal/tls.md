---
title: TLS Between the Portal and Hubs
---

The portal sends a hub's key with every call, and a hub sends its new key to the portal when it joins, so both directions are https. VelaUX refuses plain http to anything but `localhost`.

Two certificates matter:

| Certificate | Presented by | Checked by | Checked against |
| --- | --- | --- | --- |
| The portal's | The portal, at `portal.url` | Each hub, once, when it joins | The hub's system trust store, or `portal.portalCASecret` |
| Each hub's | The hub, at its hub URL | The portal, on every call | The portal's system trust store, or the hub's CA bundle |

There are three ways to give each side a certificate the other trusts. You can mix them: a portal on a public certificate, say, with one hub on a private CA.

## Public certificates on an ingress

The usual setup for a portal and hubs on different clusters. Each VelaUX is reached through an ingress on its DNS name, with a certificate from a public CA (Let's Encrypt, say, through cert-manager), so the other side trusts it with no extra step.

On the portal:

```shell
vela addon enable velaux-portal domain=portal.example.com gatewayDriver=traefik secretName=portal-tls
```

On each hub:

```shell
vela addon enable velaux domain=velaux.eu.example.com gatewayDriver=traefik secretName=velaux-tls
```

`secretName` is a TLS Secret in `vela-system` for the ingress, which you make. Then join with `portal.url=https://portal.example.com` and `portal.hubURL=https://velaux.eu.example.com`, and no CA parameters.

:::caution
The addons only put `secretName` on the ingress with `gatewayDriver=traefik`. With the default `nginx` driver, the ingress they make has no TLS. Use traefik, or leave `domain` unset and put your own Ingress with TLS in front of the Service (`velaux-server` or `velaux-portal-server`, port 8000).
:::

The ingress ends TLS and forwards plain http to the server's port 8000, inside the cluster.

## A private CA

When the certificates come from an internal CA, give each side that CA. Both are PEM bundles.

**The portal trusting a hub.** Either set it when the hub joins:

```shell
vela addon upgrade velaux portal.hubCABundle="$(cat internal-ca.crt)" ...
```

or, after it has joined, on the portal's **Manage Hubs**: **Edit** the hub and paste the bundle into **CA bundle**. That's also where it goes for a hub added with **Add Hub**. The portal then checks that hub's certificate against this bundle only, not its system trust store, and **Manage Hubs** shows the hub's CA bundle as `Own CA`.

**A hub trusting the portal.** Put the CA in a Secret on the hub's cluster, under the key `ca.crt`, and name it when the hub joins:

```shell
kubectl -n vela-system create secret generic portal-ca --from-file=ca.crt=internal-ca.crt
vela addon upgrade velaux portal.portalCASecret=portal-ca ...
```

The hub checks the portal against it only while joining, since it never calls the portal after that. The Secret must hold `ca.crt` and exist before the hub's VelaUX starts.

:::note
With SSO, hubs also check people's ID tokens with the portal's Dex, at `<publicURL>/dex`, using their own system trust store. `portal.portalCASecret` isn't used for that, so the portal's public address needs a certificate the hubs' systems trust.
:::

## serviceTLS: https inside the cluster

When the caller is on the same cluster, as with [a portal beside a hub](./same-cluster.md), it can reach VelaUX over its Service rather than out through an ingress and back. `serviceTLS=true` has VelaUX serve https itself:

| Addon | Serves https at | From the Secret in `vela-system` |
| --- | --- | --- |
| `velaux` | `https://velaux-server.vela-system.svc:8443` | `velaux-server-tls` |
| `velaux-portal` | `https://velaux-portal-server.vela-system.svc:8443` | `velaux-portal-server-tls` |

Plain http stays on port 8000, so an ingress keeps working beside it. The Service gets port 8443 as well.

```shell
vela addon upgrade velaux serviceTLS=true
vela addon upgrade velaux-portal serviceTLS=true
```

What VelaUX serves from the Secret:

- **If you put a certificate there** (`tls.crt` and `tls.key`, a `kubernetes.io/tls` Secret, from cert-manager or by hand), VelaUX serves it as it is. Make the Secret before enabling `serviceTLS`.
- **If the Secret doesn't exist**, VelaUX makes it at start: a CA of its own (`ca.crt`, lasting 10 years), and a certificate from it for the Service's names, `<service>.vela-system.svc` and `<service>.vela-system.svc.cluster.local` (lasting a year). It renews the certificate under the same CA 30 days before it ends, so anything trusting the CA keeps working.

VelaUX reads the Secret again every hour, so a certificate cert-manager renews there is served within the hour, with no restart. A Secret VelaUX made carries the annotation `velaux.oam.dev/generated-tls: "true"`; only those are ever renewed by VelaUX. To swap a generated certificate for your own, delete the Secret, make yours, and restart the server.

**How each side learns the other's CA:**

- A hub with `serviceTLS` sends the `ca.crt` from `velaux-server-tls` to the portal when it joins, unless `portal.hubCABundle` is set. Nothing to copy.
- A hub trusts a portal's generated certificate through `portal.portalCASecret=velaux-portal-server-tls`, when both are on one cluster.

:::caution
A generated certificate names only the Service, so it's for callers on the same cluster. For a portal on another cluster, use an ingress, or put a certificate for the address the portal uses in `velaux-server-tls` yourself.
:::

## Server flags

The addons set these for you. They're listed for anyone running the VelaUX server another way.

| Flag | Default | Does |
| --- | --- | --- |
| `--tls-secret` | none | A Secret in `vela-system` to also serve https from. Unset serves plain http only. |
| `--tls-bind-addr` | `0.0.0.0:8443` | Where https is served, beside `--bind-addr` (`0.0.0.0:8000`) |
| `--tls-hosts` | none | The names a certificate VelaUX makes is issued for. Needed when the Secret doesn't exist yet. |
| `--hub-ca-bundle` | none | On a hub, the PEM CA bundle the portal checks this hub against |
| `--portal-ca-bundle` | none | On a hub, the PEM CA bundle the portal is checked against when joining. Unset reads `VELAUX_PORTAL_CA_BUNDLE`. |

---
title: CLI Reference
sidebar_label: CLI
description: The vela cluster spokes commands, list, show, create and detach, with their flags and sample output.
---

import {StatusBadge} from '@site/src/components/ClusterInfra';

<StatusBadge status="available" />

`vela cluster spokes` manages `SpokeCluster` objects on the hub: list every connected cluster with its health and capacity, look into one, connect a new one, or detach it. Its aliases are `spoke`, `spokecluster` and `spokeclusters`. The commands talk to the hub's API server directly with your current kubeconfig context, so they work whether or not Cluster Gateway is reachable. They act on `vela-system` unless `-n` says otherwise.

For new clusters, prefer `vela cluster spokes create` over `vela cluster join`.

## vela cluster spokes list

List `SpokeCluster` objects. Alias `ls`.

| Flag | Default | Meaning |
| --- | --- | --- |
| `-n`, `--namespace` | `vela-system` | Namespace to list. |
| `-A`, `--all-namespaces` | `false` | List every namespace. Needs cluster-wide list permission on `spokeclusters`. Cannot be combined with `-n`. |
| `-o`, `--output` | `table` | `table`, `wide`, `json`, `yaml` or `name`. |
| `--timeout` | `30s` | Deadline for the API request. |

```shell
vela cluster spokes list
```

```console
NAME             	NAMESPACE  	STATUS   	VERSION	PLATFORM	READY	NODES	CPU%	MEM%	MODE   	AUTH
canary-us-west-2 	vela-system	Connected	v1.33.1	eks     	3    	3    	20  	30  	connect	provider:aws
partner-apac     	vela-system	Connected	v1.33.1	gke     	6    	6    	35  	50  	connect	kubeconfig
prod-eu-west-1   	vela-system	Connected	v1.33.1	eks     	10   	10   	40  	55  	connect	provider:aws
prod-us-east-1   	vela-system	Connected	v1.33.1	eks     	12   	12   	45  	60  	connect	provider:aws
staging-us-east-1	vela-system	Connected	v1.33.1	eks     	4    	4    	25  	35  	connect	provider:aws
```

`AUTH` is `kubeconfig`, or `provider:<name>` for a provider spoke. After `NAME` and `NAMESPACE`, the columns come in four groups: health (`STATUS`), what the cluster is (`VERSION`, `PLATFORM`), size and load (`READY`, `NODES`, `CPU%`, `MEM%`), and how the hub reaches it (`MODE`, `AUTH`). `-o wide` adds `CLOUD`, `LATENCY` and `LAST PROBE` to health, `REGION` to what it is, `CPU` and `MEMORY` (allocatable) and `SYNCED` to size and load, and `ENDPOINT` to how the hub reaches it, so the wide order is `NAME`, `NAMESPACE`, `STATUS`, `CLOUD`, `LATENCY`, `LAST PROBE`, `VERSION`, `PLATFORM`, `REGION`, `READY`, `NODES`, `CPU%`, `CPU`, `MEM%`, `MEMORY`, `SYNCED`, `MODE`, `AUTH`, `ENDPOINT`. The CPU and memory in use are not columns; `vela cluster spokes show` prints used, total and percent. A value that is not known yet shows as `-`.

## vela cluster spokes show

Show one `SpokeCluster`: its spec summary, inventory, cloud status and conditions.

| Flag | Default | Meaning |
| --- | --- | --- |
| `-n`, `--namespace` | `vela-system` | Namespace of the `SpokeCluster`. |
| `-o`, `--output` | `table` | `table`, `wide`, `json` or `yaml`. |
| `--timeout` | `30s` | Deadline for the API request. |

```shell
vela cluster spokes show prod-eu-west-1
```

```console
Name:       prod-eu-west-1
Namespace:  vela-system
Mode:       connect
Auth:       provider:aws
Connection: Connected

Cluster Info:
  Cluster ID:         0a1b2c3d-0000-4000-8000-0000000000b3
  Kubernetes Version: v1.33.1
  Platform:           eks
  Region:             eu-west-1
  Nodes:              10/10 ready
  Zones:              eu-west-1a=4, eu-west-1b=3, eu-west-1c=3
  OS/Arch:            linux/amd64=10
  Kubelet:            v1.33.1=10
  Runtime:            containerd://2.0.0=10
  CPU:                80000m allocatable of 80, usage 32000m (40%)
  Memory:             320Gi allocatable of 333Gi, usage 176Gi (55%)
  Pods:               330 running, 1100 allocatable
  Endpoint:           https://0F9E8D7C6B5A49382716F5E4D3C2B1A0.gr7.eu-west-1.eks.amazonaws.com
  Latency:            20ms
  Last Synced:        2m

Cloud:
  Phase:              Ready
  Version:            1.33
  Observed:           2m ago
  Issues:             -

Conditions:
TYPE           	STATUS	REASON            	MESSAGE                                                     	AGE
Registered     	True  	SecretMaterialized	gateway secret is up to date                                	1h
CredentialValid	True  	ProviderResolved  	provider "aws" resolved a credential that the spoke accepted	1h
Connected      	True  	ProbeSucceeded    	spoke answered the authenticated probe                      	1h
InfoSynced     	True  	DiscoveryOK       	cluster inventory refreshed                                 	1h
```

A kubeconfig spoke has no `Cloud` block.

## vela cluster spokes create

Create a connect-mode `SpokeCluster` from a kubeconfig file, an existing Secret, or a credential provider.

| Flag | Default | Meaning |
| --- | --- | --- |
| `-n`, `--namespace` | `vela-system` | Namespace of the `SpokeCluster` and its Secret. |
| `--kubeconfig` | | A kubeconfig file. Writes it into a Secret, unless `--secret` names an existing one. |
| `--secret` | `<name>-kubeconfig` | An existing Secret to use, or the name to write with `--kubeconfig`. |
| `--provider` | | A credential provider name. Writes no Secret. Cannot be combined with `--kubeconfig` or `--secret`. |
| `--config` | | A provider config entry, `key=value`, with a string value. Repeatable. Wins over `--config-file`. |
| `--config-file` | | A YAML or JSON object used as the provider config. |
| `--config-from` | | `configmap/<name>[:key]` or `secret/<name>[:key]`, a `configFrom` item. Repeatable, kept in order. |
| `--deletion-policy` | `detach` | `detach` or `orphan`. |
| `--timeout` | `30s` | Deadline for the API requests. |

One of `--kubeconfig`, `--secret` and `--provider` is required. `--config`, `--config-file` and `--config-from` need `--provider`.

```shell
vela cluster spokes create partner-apac --kubeconfig ./partner-apac.kubeconfig
```

```console
Created Secret vela-system/partner-apac-kubeconfig.
Created SpokeCluster vela-system/partner-apac. Watch status with: vela cluster spokes show partner-apac -n vela-system
```

Point at a Secret that already exists:

```shell
vela cluster spokes create partner-apac --secret partner-apac-kubeconfig
```

With a provider, the config inline, from a file, or shared from a ConfigMap:

```shell
vela cluster spokes create prod-us-east-1 --provider aws \
  --config clusterName=prod-us-east-1 --config region=us-east-1 \
  --config roleArn=arn:aws:iam::444455556666:role/acme-vela-spoke-prod-us-east-1 \
  --config externalId=us-east-1/111122223333/acme-hub/vela-system/credential-provider-aws
vela cluster spokes create prod-eu-west-1 --provider aws \
  --config-from configmap/aws-account-444455556666 --config-file ./prod-eu-west-1.yaml
```

`create` refuses a name that already has a `SpokeCluster`, and, with `--kubeconfig`, a Secret name that already exists. If it then fails to create the `SpokeCluster`, it deletes the Secret it just wrote.

## vela cluster spokes detach

Delete a `SpokeCluster`. The controller then removes the gateway Secret if `deletionPolicy` is `detach`, or leaves it if it is `orphan`. The kubeconfig Secret is never deleted.

| Flag | Default | Meaning |
| --- | --- | --- |
| `-n`, `--namespace` | `vela-system` | Namespace of the `SpokeCluster`. |
| `--timeout` | `30s` | Deadline for the API request. |

```shell
vela cluster spokes detach partner-apac
```

```console
Deleted SpokeCluster vela-system/partner-apac (deletionPolicy=detach). Source Secret is left in place.
```

---
title: Quick Start
description: Install terraform-controller with Helm, run one Terraform resource from a Configuration, and read its output from a Secret. No cloud account needed.
---

One complete run, start to finish: install the controller, give it a piece of Terraform, read what Terraform produced, then destroy it. It uses the `random` provider, which needs no credentials, so it works on any cluster, a laptop k3d one included.

You need `kubectl` and `helm` (v3), and a cluster `kubectl` points at.

## 1. Install the controller

```shell
helm repo add kubevela https://kubevela.github.io/charts
helm repo update
helm upgrade --install terraform-controller kubevela/terraform-controller \
  --version 0.9.1 --namespace terraform --create-namespace \
  --set backend.namespace=terraform --wait
```

```shell
kubectl get pods -n terraform
```

```console
NAME                                   READY   STATUS    RESTARTS   AGE
terraform-controller-d44c4bf5f-9bhjt   1/1     Running   0          13s
```

`backend.namespace=terraform` keeps the Terraform state in the controller's namespace; the default, `vela-system`, only exists alongside KubeVela. On an arm64 machine (an Apple silicon laptop, say), also set `terraformImage` as [Install](install.md#without-kubevela-the-helm-chart) shows: the default Terraform image is amd64 only.

## 2. Apply a Configuration

Save this as `random.yaml`:

```yaml
apiVersion: terraform.core.oam.dev/v1beta2
kind: Configuration
metadata:
  name: random-id
  namespace: default
spec:
  hcl: |
    resource "random_id" "server" {
      byte_length = 8
    }

    output "random_id" {
      value = random_id.server.hex
    }
  # The random provider takes no credentials, so no Provider object is needed.
  inlineCredentials: true
  writeConnectionSecretToRef:
    name: random-conn
    namespace: default
```

```shell
kubectl apply -f random.yaml
kubectl wait configuration/random-id --for=jsonpath='{.status.apply.state}'=Available --timeout=10m -n default
kubectl get configuration random-id -n default
```

The controller starts a Job that runs `terraform init` and `terraform apply`. It shows `ProvisioningAndChecking` while that runs; the first run pulls the Terraform image and the provider, so give it a minute or two. `Available` means the apply finished and the outputs are written:

```console
NAME        APPLY       DESTROY   AGE
random-id   Available             87s
```

## 3. Read the output

Each Terraform `output` becomes a key in the connection Secret:

```shell
kubectl get secret random-conn -o jsonpath='{.data.random_id}' -n default | base64 -d; echo
```

```console
8ada6ec5c220af65
```

The same value is on the Configuration's status:

```shell
kubectl get configuration random-id -o jsonpath='{.status.apply.outputs}' -n default; echo
```

```console
{"random_id":{"value":"8ada6ec5c220af65"}}
```

Along the way the controller made the objects [How It Works](../concepts/how-it-works.md#what-the-controller-creates) describes: the `tf-random-id` ConfigMap, the `variable-random-id` Secret and the `random-id-apply` Job in `default`, and the state Secret `tfstate-default-random-id` in `terraform`.

## 4. Clean up

Deleting the Configuration runs `terraform destroy`, then removes the Secret, the state and the Jobs:

```shell
kubectl delete -f random.yaml
helm uninstall terraform-controller -n terraform
```

## Next

- [How It Works](../concepts/how-it-works.md): what the controller created along the way.
- The [examples](/terraform/examples): the same thing from a KubeVela Application, a module from git, state in a namespace of your choice.
- [Provision a real cloud resource](../guides/consume-cloud-services.md) once a provider is set up.

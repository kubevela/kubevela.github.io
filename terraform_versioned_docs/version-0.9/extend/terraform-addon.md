---
title: Extend Terraform Addon
---

[Terraform Controller](https://github.com/kubevela/terraform-controller) is the core controller to provision and manage
cloud resources for KubeVela. It has supported [some cloud providers](https://github.com/oam-dev/terraform-controller#supported-cloud-providers), including AWS, Azure, GCP, Alibaba Cloud,
Tencent Cloud, etc. But only [a few](../getting-started/install.md#enable-a-cloud-provider) has been supported as Terraform Addons in KubeVela.

This guide will show you how to extend a Terraform Addon to support your cloud provider.

## Choose a Cloud Provider

If the cloud provider you want to support is none of supported cloud providers in Terraform Controller, you have to support it first.
If it has been supported by Terraform Controller, you can continue to extend the addon.

## Prepare metadata for the Cloud Provider

- Clone kubevela/catalog, and work from its root

```bash
$ git clone https://github.com/kubevela/catalog.git
$ cd catalog
```
  
- Prepare a metadata file

Edit the metadata file `hack/addons/terraform/terraform-provider-scaffold/metadata.yaml` for your cloud provider.

```yaml
...

# -------------------------------------Configuration Metadata for a Terraform Addon-------------------------------------
# provider short name
shortCloudName: tencent

# The Cloud name of the provider
completeCloudName: Tencent Cloud

# When enabling a Terraform provider, these properties need to set for authentication. For Tencent Cloud,
# name: Environment variable name when authenticating Terraform, like https://github.com/oam-dev/terraform-controller/blob/master/controllers/provider/credentials.go#L59
# secretKey: Secret key when storing authentication information in a Kubernetes, like https://github.com/oam-dev/terraform-controller/blob/master/controllers/provider/credentials.go#L109.
cloudProperties:
  - name: TENCENTCLOUD_SECRET_ID
    secretKey: secretID
    description: Get TENCENTCLOUD_SECRET_ID per this guide https://cloud.tencent.com/document/product/1213/67093
  - name: TENCENTCLOUD_SECRET_KEY
    secretKey: secretKey
    description: Get TENCENTCLOUD_SECRET_KEY per this guide https://cloud.tencent.com/document/product/1213/67093
    # If one property is region, please set `isRegion` to true
  - name: TENCENTCLOUD_REGION
    description: Get TENCENTCLOUD_REGION by picking one RegionId from Tencent Cloud region list https://cloud.tencent.com/document/api/1140/40509#.E5.9C.B0.E5.9F.9F.E5.88.97.E8.A1.A8
    isRegion: true
```

## Generate a Terraform Addon

Generate a Terraform Addon for your cloud provider. The generated addon code will be stored in `addons/terraform-tencent`.

```shell
$ make terraform-addon-gen
go run hack/addons/terraform/gen.go
Generating addon for provider tencent in addons/terraform-tencent
Rendering hack/addons/terraform/terraform-provider-scaffold/metadata.yaml
Rendering hack/addons/terraform/terraform-provider-scaffold/readme.md
Create directory addons/terraform-tencent/resources
Rendering hack/addons/terraform/terraform-provider-scaffold/resources/account-creds.cue
Rendering hack/addons/terraform/terraform-provider-scaffold/resources/parameter.cue
Rendering hack/addons/terraform/terraform-provider-scaffold/resources/provider.cue
Rendering hack/addons/terraform/terraform-provider-scaffold/template.yaml

$ ls addons/terraform-tencent
metadata.yaml readme.md     resources     template.yaml
```

## Verify the Terraform Addon

Enable the addon Check whether a `Provider` is created whose name is the same as your cloud provider.

`vela addon enable` takes the credentials as parameters only. Read them into variables first, so they aren't saved in your shell history; they are still in the command's arguments while it runs, so do this on a machine only you use:

```shell
$ read -rs TENCENTCLOUD_SECRET_ID; read -rs TENCENTCLOUD_SECRET_KEY
$ vela addon enable ./addons/terraform-tencent TENCENTCLOUD_SECRET_ID="$TENCENTCLOUD_SECRET_ID" TENCENTCLOUD_SECRET_KEY="$TENCENTCLOUD_SECRET_KEY" TENCENTCLOUD_REGION=ap-chengdu
I0207 10:15:14.005269   32481 apply.go:106] "patching object" name="addon-terraform-tencent" resource="core.oam.dev/v1beta1, Kind=Application"
I0207 10:15:14.138645   32481 apply.go:106] "patching object" name="addon-secret-terraform-tencent" resource="/v1, Kind=Secret"
Addon: terraform-tencent enabled Successfully.

$ kubectl get provider
NAME      STATE   AGE
tencent   ready   1d
```

You are encouraged to further verify the provider by [provision a cloud resource of your cloud provider](../guides/consume-cloud-services.md).

## Submit the Terraform Addon

Push the code generated in `./addons` and make a pull request.

## Contribute documentation

Write a readme for your provider's addon in the [catalog](https://github.com/kubevela/catalog), which is where `vela addon list` reads it from. Add it to the console sample on [Install](../getting-started/install.md#enable-a-cloud-provider) only if your provider wants a row there.

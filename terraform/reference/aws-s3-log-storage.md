---
title:  AWS S3-LOG-STORAGE
---

## Description

This module creates an S3 bucket suitable for receiving logs from other AWS services such as S3, CloudFront, and CloudTrail

## Specification


### Properties

 Name | Description | Type | Required | Default 
 ------------ | ------------- | ------------- | ------------- | ------------- 
 access_log_bucket_name | Name of the S3 bucket where S3 access logs will be sent to | string | false |  
 access_log_bucket_prefix | Prefix to prepend to the current S3 bucket name, where S3 access logs will be sent to | string | false |  
 acl | The canned ACL to apply. We recommend log-delivery-write for compatibility with AWS services | string | false |  
 allow_encrypted_uploads_only | Set to `true` to prevent uploads of unencrypted objects to S3 bucket | bool | false |  
 allow_ssl_requests_only | Set to `true` to require requests to use Secure Socket Layer (HTTPS/SSL). This will explicitly deny access to HTTP requests | bool | false |  
 block_public_acls | Set to `false` to disable the blocking of new public access lists on the bucket | bool | false |  
 block_public_policy | Set to `false` to disable the blocking of new public policies on the bucket | bool | false |  
 bucket_key_enabled | Set this to true to use Amazon S3 Bucket Keys for SSE-KMS, which reduce the cost of AWS KMS requests.<br /><br />For more information, see: https://docs.aws.amazon.com/AmazonS3/latest/userguide/bucket-key.html  | bool | false |  
 bucket_name | Bucket name. If provided, the bucket will be created with this name instead of generating the name from the context.  | string | false |  
 bucket_notifications_enabled | Send notifications for the object created events. Used for 3rd-party log collection from a bucket | bool | false |  
 bucket_notifications_prefix | Prefix filter. Used to manage object notifications | string | false |  
 bucket_notifications_type | Type of the notification configuration. Only SQS is supported. | string | false |  
 force_destroy | When `true`, permits a non-empty S3 bucket to be deleted by first deleting all objects in the bucket. THESE OBJECTS ARE NOT RECOVERABLE even if they were versioned and stored in Glacier. Must be set `false` unless `force_destroy_enabled` is also `true`.  | bool | false |  
 force_destroy_enabled | When `true`, permits `force_destroy` to be set to `true`. This is an extra safety precaution to reduce the chance that Terraform will destroy and recreate your S3 bucket, causing COMPLETE LOSS OF ALL DATA even if it was stored in Glacier.<br /><br />WARNING: Upgrading this module from a version prior to 0.27.0 to this version   will cause Terraform to delete your existing S3 bucket CAUSING COMPLETE DATA LOSS   unless you follow the upgrade instructions on the Wiki [here](https://github.com/cloudposse/terraform-aws-s3-log-storage/wiki/Upgrading-to-v0.27.0-(POTENTIAL-DATA-LOSS)).   See additional instructions for upgrading from v0.27.0 to v0.28.0 [here](https://github.com/cloudposse/terraform-aws-s3-log-storage/wiki/Upgrading-to-v0.28.0-and-AWS-provider-v4-(POTENTIAL-DATA-LOSS)).<br /><br /> | bool | false |  
 ignore_public_acls | Set to `false` to disable the ignoring of public access lists on the bucket | bool | false |  
 kms_master_key_arn | The AWS KMS master key ARN used for the SSE-KMS encryption. This can only be used when you set the value of sse_algorithm as aws:kms. The default aws/s3 AWS KMS master key is used if this element is absent while the sse_algorithm is aws:kms | string | false |  
 lifecycle_configuration_rules | A list of S3 bucket v2 lifecycle rules. Each rule should be an object with the following structure:

```typescript
{
  enabled: boolean,
  id: string,
  abort_incomplete_multipart_upload_days?: number,
  filter_and?: {
    prefix?: string,
    tags?: Record<string, string>
  },
  expiration?: {
    date?: string,
    days?: number,
    expired_object_delete_marker?: boolean
  },
  transition?: Array<{
    date?: string,
    days?: number,
    storage_class: string
  }>,
  noncurrent_version_expiration?: {
    days: number
  },
  noncurrent_version_transition?: Array<{
    days: number,
    storage_class: string
  }>
}
```

Example:
```json
[
  {
    "enabled": true,
    "id": "log-rotation",
    "filter_and": {
      "prefix": "logs/"
    },
    "transition": [
      {
        "days": 30,
        "storage_class": "STANDARD_IA"
      },
      {
        "days": 90,
        "storage_class": "GLACIER"
      }
    ],
    "expiration": {
      "days": 365
    }
  }
]
```

[terraform-aws-s3-bucket](https://github.com/cloudposse/terraform-aws-s3-bucket)

[More details on S3 Lifecycle Rules](https://docs.aws.amazon.com/AmazonS3/latest/userguide/object-lifecycle-mgmt.html)

**NOTE:** These rules are not affected by the deprecated `lifecycle_rule_enabled` flag. Unless you set `lifecycle_rule_enabled = false`, default deprecated rules will also be applied.
 | `list<{
  enabled: boolean,
  id: string,
  abort_incomplete_multipart_upload_days?: number,
  filter_and?: {
    prefix?: string,
    tags?: Record<string, string>
  },
  expiration?: {
    date?: string,
    days?: number,
    expired_object_delete_marker?: boolean
  },
  transition?: Array<{
    date?: string,
    days?: number,
    storage_class: string
  }>,
  noncurrent_version_expiration?: {
    days: number
  },
  noncurrent_version_transition?: Array<{
    days: number,
    storage_class: string
  }>
}>` | false |  
 restrict_public_buckets | Set to `false` to disable the restricting of making the bucket public | bool | false |  
 s3_object_ownership | Specifies the S3 object ownership control. Valid values are `ObjectWriter`, `BucketOwnerPreferred`, and 'BucketOwnerEnforced'. | string | false |  
 source_policy_documents | List of IAM policy documents that are merged together into the exported document. Statements defined in source_policy_documents must have unique SIDs. Statement having SIDs that match policy SIDs generated by this module will override them.  | list(string) | false |  
 sse_algorithm | The server-side encryption algorithm to use. Valid values are AES256 and aws:kms | string | false |  
 versioning_enabled | Enable object versioning, keeping multiple variants of an object in the same bucket | bool | false |  
 writeConnectionSecretToRef | The secret which the cloud resource connection will be written to | [writeConnectionSecretToRef](#writeconnectionsecrettoref) | false |  


#### writeConnectionSecretToRef

 Name | Description | Type | Required | Default 
 ------------ | ------------- | ------------- | ------------- | ------------- 
 name | The secret name which the cloud resource connection will be written to | string | true |  
 namespace | The secret namespace which the cloud resource connection will be written to | string | false |  

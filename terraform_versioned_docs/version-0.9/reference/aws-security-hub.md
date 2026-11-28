---
title:  AWS SECURITY-HUB
---

## Description

Terraform module to provision AWS Security Hub

## Specification


### Properties

 Name | Description | Type | Required | Default 
 ------------ | ------------- | ------------- | ------------- | ------------- 
 cloudwatch_event_rule_pattern_detail_type | The detail-type pattern used to match events that will be sent to SNS. <br /><br />For more information, see: https://docs.aws.amazon.com/AmazonCloudWatch/latest/events/CloudWatchEventsandEventPatterns.html  | string | false |  
 create_sns_topic | Flag to indicate whether an SNS topic should be created for notifications<br /><br />If you want to send findings to a new SNS topic, set this to true and provide a valid configuration for subscribers  | bool | false |  
 enabled_standards | A list of standards/rulesets to enable<br /><br />See https://registry.terraform.io/providers/hashicorp/aws/latest/docs/resources/securityhub_standards_subscription#argument-reference<br /><br />The possible values are:<br />- `standards/aws-foundational-security-best-practices/v/1.0.0`<br />- `ruleset/cis-aws-foundations-benchmark/v/1.2.0`<br />- `standards/pci-dss/v/3.2.1`  | list(any) | false |  
 imported_findings_notification_arn | The ARN for an SNS topic to send findings notifications to. This is only used if create_sns_topic is false.<br /><br />If you want to send findings to an existing SNS topic, set the value of this to the ARN of the existing topic and set  create_sns_topic to false.  | string | false |  
 subscribers | Configuration for SNS topic subscribers. See [AWS SNS Subscription documentation](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/resources/sns_topic_subscription) for details. | `map(any)` | false |  
 writeConnectionSecretToRef | The secret which the cloud resource connection will be written to | [writeConnectionSecretToRef](#writeconnectionsecrettoref) | false |  


#### writeConnectionSecretToRef

 Name | Description | Type | Required | Default 
 ------------ | ------------- | ------------- | ------------- | ------------- 
 name | The secret name which the cloud resource connection will be written to | string | true |  
 namespace | The secret namespace which the cloud resource connection will be written to | string | false |  

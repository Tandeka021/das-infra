#!/usr/bin/env node
import "source-map-support/register";
import * as cdk from "aws-cdk-lib";
import { DasRdsStack } from "../lib/das-rds-stack";

const app = new cdk.App();

// Default false: `cdk deploy` with no flags creates only the free VPC
// networking shell, no RDS instance. Switch on with:
//   cdk deploy -c enableRds=true
const enableRds = app.node.tryGetContext("enableRds") === "true";

new DasRdsStack(app, "DasRdsStack", {
  enableRds,
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.AWS_REGION ?? "eu-west-1",
  },
});

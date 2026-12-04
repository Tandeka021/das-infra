import * as cdk from "aws-cdk-lib";
import { Construct } from "constructs";
import * as ec2 from "aws-cdk-lib/aws-ec2";
import * as rds from "aws-cdk-lib/aws-rds";

export interface DasRdsStackProps extends cdk.StackProps {
  // Off by default. `cdk deploy` with enableRds=false (the default) creates
  // only the VPC and security group below, neither of which has an hourly
  // cost, so deploying costs nothing. Flip it on with:
  //   cdk deploy -c enableRds=true
  // when we're actually ready to migrate off Convex, per the AWS Budget &
  // Convex Migration Costing doc: stay on Convex until a real trigger hits
  // (a Development-tier ceiling, a partner/compliance need for
  // infrastructure we directly control, or wanting vendor portability).
  enableRds: boolean;
}

export class DasRdsStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: DasRdsStackProps) {
    super(scope, id, props);

    // A VPC itself has no hourly charge, only the things inside it do (NAT
    // gateways, instances). This stack doesn't need internet egress: RDS
    // sits in an isolated private subnet, reachable only from inside the
    // VPC, so there are no NAT gateways here at all. The future Lambda bot
    // migration (reaching WhatsApp/weather APIs) is a separate stack with
    // its own NAT gateway decision, not part of this one.
    const vpc = new ec2.Vpc(this, "DasVpc", {
      maxAzs: 2,
      natGateways: 0,
      subnetConfiguration: [
        {
          name: "private-db",
          subnetType: ec2.SubnetType.PRIVATE_ISOLATED,
          cidrMask: 24,
        },
      ],
    });

    const dbSecurityGroup = new ec2.SecurityGroup(this, "DbSecurityGroup", {
      vpc,
      description: "DAS Africa RDS Postgres. Inbound only from inside the VPC.",
      allowAllOutbound: false,
    });

    if (!props.enableRds) {
      // Networking only past this point. Nothing billed per hour exists
      // until enableRds=true: no RDS instance, no Secrets Manager secret.
      return;
    }

    const instance = new rds.DatabaseInstance(this, "DasPostgres", {
      engine: rds.DatabaseInstanceEngine.postgres({
        version: rds.PostgresEngineVersion.VER_16,
      }),
      // db.t4g.micro: the smallest usable instance, matches the ~$12-15/mo
      // figure in the AWS Budget & Convex Migration Costing doc.
      instanceType: ec2.InstanceType.of(
        ec2.InstanceClass.BURSTABLE4_GRAVITON,
        ec2.InstanceSize.MICRO
      ),
      vpc,
      vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_ISOLATED },
      securityGroups: [dbSecurityGroup],
      // Generates a Secrets Manager secret for the admin credentials rather
      // than a hardcoded password. Secrets Manager costs $0.40/secret/month,
      // so this is the one small recurring cost that comes with enableRds.
      credentials: rds.Credentials.fromGeneratedSecret("das_admin", {
        secretName: "das-africa/rds/admin-credentials",
      }),
      allocatedStorage: 20,
      storageType: rds.StorageType.GP3,
      // Single-AZ: matches the lean estimate, no automatic failover.
      // Multi-AZ roughly doubles this line; flip this when real uptime
      // requirements for launch are set, not before.
      multiAz: false,
      // AWS-managed encryption key, not a customer-managed KMS key: real
      // encryption at rest with no extra per-key cost. A customer-managed
      // key (+$1/month) is a further option if a partner or compliance
      // review specifically requires it, not a default.
      storageEncrypted: true,
      deletionProtection: true,
      removalPolicy: cdk.RemovalPolicy.SNAPSHOT,
      databaseName: "das_africa",
      publiclyAccessible: false,
    });

    new cdk.CfnOutput(this, "DbEndpoint", {
      value: instance.dbInstanceEndpointAddress,
      description: "RDS endpoint. Only reachable from inside this VPC.",
    });
    new cdk.CfnOutput(this, "DbSecretArn", {
      value: instance.secret!.secretArn,
      description: "Secrets Manager ARN holding the generated admin credentials.",
    });
  }
}

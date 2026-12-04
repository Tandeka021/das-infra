# das-infra

Shared AWS infrastructure for DAS Africa, as code (AWS CDK, TypeScript).
Shared because the one thing it provisions so far, a Postgres database to
replace Convex, would serve both das-repo (the web app) and
das-supplier-engagement-tool (the WhatsApp bot), not just one of them.

## Architecture

![DasRdsStack architecture](docs/architecture.png)

Editable source: `docs/architecture.drawio` (open at [diagrams.net](https://app.diagrams.net)).

## What's here

`DasRdsStack` (`lib/das-rds-stack.ts`): a VPC plus, gated behind a flag, an
RDS PostgreSQL instance.

- `npx cdk synth` (default `enableRds=false`): synthesizes only the VPC and
  a security group. Neither has an hourly cost, so deploying this costs
  nothing.
- `npx cdk synth -c enableRds=true`: additionally synthesizes the RDS
  instance (db.t4g.micro, single-AZ, encrypted at rest, not publicly
  accessible) and a Secrets Manager secret for its generated admin
  credentials. This is the point where deploying starts costing real money,
  so only flip it on when we're actually ready to migrate off Convex.

See the "AWS Budget & Convex Migration Costing" doc for the reasoning on
when that trigger should actually fire, and the cost numbers behind each
line here.

## Commands

```
npm install
npx tsc --noEmit        # type-check
npx cdk synth            # see what would be created, default flag
npx cdk synth -c enableRds=true   # see what would be created, flag on
npx cdk deploy            # actually deploy (needs AWS credentials, costs money once enableRds=true)
```

`cdk deploy` was deliberately not run as part of setting this up. Run it
yourself with your own AWS credentials when you're ready.

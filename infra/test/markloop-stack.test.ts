import { App, type Stack } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { API_FUNCTION_NAME } from '../lib/api';
import { buildConfig, readEnvFile, type EnvValues } from '../lib/config';
import { CERTIFICATE_STACK_ID, createStacks } from '../lib/stacks';

const EXAMPLE_ENV_FILE = join(__dirname, '..', '.env.production.example');
const REGION = 'ap-southeast-1';
const CACHING_DISABLED_POLICY_ID = '4135ea2d-6df8-44a3-9df3-4b5a84be39ad';
const ALL_VIEWER_EXCEPT_HOST_POLICY_ID = 'b689b0a8-53d0-40ab-baf2-68738e2966ac';
const ALARM_EMAIL = 'alerts@example.com';

const FILE_KEYS = [
  'DATABASE_URL',
  'ORIGIN_VERIFY_SECRET',
  'CRON_SECRET',
  'REALTIME_TOKEN_SECRET',
  'S3_BUCKET',
];
const ADDED_KEYS = [
  'APPSYNC_HTTP_DOMAIN',
  'APPSYNC_REALTIME_DOMAIN',
  'AI_SWEEP_SCHEDULER_ROLE_ARN',
  'AI_SWEEP_TARGET_ARN',
];
const FIXED_VARIABLES = {
  PORT: '8080',
  AWS_LWA_INVOKE_MODE: 'response_stream',
  AWS_LWA_READINESS_CHECK_PATH: '/health',
  AWS_LWA_PASS_THROUGH_PATH: '/internal/events',
  DATABASE_IAM_AUTH: 'true',
};
const EXCLUDED_KEYS = [
  'AWS_REGION',
  'AWS_ACCESS_KEY_ID',
  'AWS_SECRET_ACCESS_KEY',
  'AWS_SESSION_TOKEN',
  'DB_CLUSTER_RESOURCE_ID',
  'ALARM_EMAIL',
  'API_DOMAINS',
  'APP_DOMAINS',
  'ADMIN_DOMAINS',
  'LANDING_DOMAINS',
  'API_KEY',
];
const RESERVED_VALUES: EnvValues = {
  AWS_REGION: REGION,
  AWS_ACCESS_KEY_ID: 'local-key',
  AWS_SECRET_ACCESS_KEY: 'local-secret',
  AWS_SESSION_TOKEN: 'local-token',
  PORT: '3000',
  DATABASE_IAM_AUTH: 'false',
};

interface ResourceShape {
  readonly Type: string;
  readonly Properties: Record<string, unknown>;
}

interface DistributionConfig {
  readonly Aliases?: string[];
  readonly DefaultRootObject?: string;
  readonly Origins: Array<{ S3OriginConfig?: object; CustomOriginConfig?: { OriginReadTimeout: number } }>;
  readonly CustomErrorResponses?: Array<{ ResponseCode: number; ResponsePagePath: string }>;
  readonly DefaultCacheBehavior: { FunctionAssociations?: object[] };
}

const NO_SITE_DOMAINS: EnvValues = { APP_DOMAINS: '', ADMIN_DOMAINS: '', LANDING_DOMAINS: '' };
const NO_DOMAINS: EnvValues = { ...NO_SITE_DOMAINS, API_DOMAINS: '' };

const createApp = (overrides: EnvValues = {}): { app: App; template: Template } => {
  const config = buildConfig({ ...readEnvFile(EXAMPLE_ENV_FILE), ...RESERVED_VALUES, ...overrides });
  const app = new App();
  return { app, template: Template.fromStack(createStacks(app, config)) };
};

const synthesize = (overrides: EnvValues = {}): Template => createApp(overrides).template;

const countAliasedDistributions = (candidate: Template): number =>
  Object.values(candidate.findResources('AWS::CloudFront::Distribution')).filter(
    (distribution) => distribution.Properties.DistributionConfig.Aliases,
  ).length;

const template = synthesize();
const resources = Object.values(template.toJSON().Resources as Record<string, ResourceShape>);

const apiFunctions = template.findResources('AWS::Lambda::Function', {
  Properties: { FunctionName: API_FUNCTION_NAME },
});
const [apiFunctionId] = Object.keys(apiFunctions);
const apiVariables = apiFunctions[apiFunctionId].Properties.Environment.Variables as Record<string, unknown>;

const distributions = resources
  .filter((resource) => resource.Type === 'AWS::CloudFront::Distribution')
  .map((resource) => resource.Properties.DistributionConfig as DistributionConfig);
const siteDistributions = distributions.filter((distribution) => distribution.Origins[0].S3OriginConfig);

describe('api function', () => {
  test('is an arm64 container image with the designed size and timeout', () => {
    template.hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: API_FUNCTION_NAME,
      PackageType: 'Image',
      Architectures: ['arm64'],
      MemorySize: 1024,
      Timeout: 90,
    });
  });

  test('has a public function URL that streams responses', () => {
    template.hasResourceProperties('AWS::Lambda::Url', { AuthType: 'NONE', InvokeMode: 'RESPONSE_STREAM' });
  });

  test('receives the env file, the fixed values and the wired values', () => {
    for (const key of [...FILE_KEYS, ...ADDED_KEYS]) assert.ok(key in apiVariables, `${key} is missing`);
    for (const [key, value] of Object.entries(FIXED_VARIABLES)) assert.equal(apiVariables[key], value, key);
  });

  test('never receives reserved, infra-only or empty variables', () => {
    for (const key of EXCLUDED_KEYS) assert.equal(key in apiVariables, false, `${key} must not be passed`);
  });

  test('names its own ARN without referencing itself', () => {
    const targetArn = JSON.stringify(apiVariables.AI_SWEEP_TARGET_ARN);
    assert.match(targetArn, new RegExp(`:function:${API_FUNCTION_NAME}"`));
    assert.equal(targetArn.includes(apiFunctionId), false);
  });

  test('may connect to the database, create sweep schedules and pass the scheduler role', () => {
    const statements = JSON.stringify(template.findResources('AWS::IAM::Policy'));
    assert.match(statements, /rds-db:connect/);
    assert.match(statements, /:dbuser:cluster-X+\/postgres"/);
    assert.match(statements, /iam:PassRole/);
    assert.match(statements, /s3:PutObject/);
  });

  test('may create schedules only inside the ai sweep group', () => {
    template.hasResourceProperties('AWS::IAM::Policy', {
      PolicyDocument: {
        Statement: Match.arrayWith([
          {
            Action: 'scheduler:CreateSchedule',
            Effect: 'Allow',
            Resource: { 'Fn::Join': ['', Match.arrayWith([':schedule/markloop-ai-sweep/*'])] },
          },
        ]),
      },
    });
  });

  test('keeps logs for seven days', () => {
    template.resourcePropertiesCountIs('AWS::Logs::LogGroup', { RetentionInDays: 7 }, 2);
  });
});

describe('api distribution', () => {
  test('forwards everything uncached to the function URL with the origin secret', () => {
    template.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: {
        Aliases: ['api.markloop.tech'],
        Origins: [
          {
            CustomOriginConfig: { OriginReadTimeout: 60, OriginProtocolPolicy: 'https-only' },
            OriginCustomHeaders: [{ HeaderName: 'x-origin-verify', HeaderValue: Match.anyValue() }],
          },
        ],
        DefaultCacheBehavior: {
          CachePolicyId: CACHING_DISABLED_POLICY_ID,
          OriginRequestPolicyId: ALL_VIEWER_EXCEPT_HOST_POLICY_ID,
          AllowedMethods: Match.arrayWith(['PUT', 'PATCH', 'POST', 'DELETE']),
          Compress: false,
          ViewerProtocolPolicy: 'https-only',
        },
      },
    });
  });
});

describe('static sites', () => {
  test('are three private buckets behind origin access control', () => {
    assert.equal(distributions.length, 4);
    assert.equal(siteDistributions.length, 3);
    template.resourceCountIs('AWS::CloudFront::OriginAccessControl', 3);
    template.resourcePropertiesCountIs(
      'AWS::S3::Bucket',
      {
        PublicAccessBlockConfiguration: {
          BlockPublicAcls: true,
          BlockPublicPolicy: true,
          IgnorePublicAcls: true,
          RestrictPublicBuckets: true,
        },
      },
      3,
    );
    for (const site of siteDistributions) assert.equal(site.DefaultRootObject, 'index.html');
  });

  test('answer missing objects with index.html for the two single-page apps', () => {
    const singlePage = siteDistributions.filter((site) =>
      site.CustomErrorResponses?.every(
        (response) => response.ResponseCode === 200 && response.ResponsePagePath === '/index.html',
      ),
    );
    assert.equal(singlePage.length, 2);
    assert.deepEqual(singlePage.map((site) => site.Aliases?.[0]).sort(), [
      'admin.markloop.tech',
      'app.markloop.tech',
    ]);
  });

  test('resolve extensionless pages for the landing export', () => {
    const landing = siteDistributions.filter(
      (site) => site.DefaultCacheBehavior.FunctionAssociations?.length === 1,
    );
    assert.equal(landing.length, 1);
    assert.deepEqual(landing[0].Aliases, ['markloop.tech']);
    assert.ok(
      landing[0].CustomErrorResponses?.every(
        (response) => response.ResponseCode === 404 && response.ResponsePagePath === '/404.html',
      ),
    );
    template.resourceCountIs('AWS::CloudFront::Function', 1);
  });
});

describe('realtime', () => {
  test('is an event api that authorizes every operation with the lambda authorizer', () => {
    const lambdaAuth = [{ AuthType: 'AWS_LAMBDA' }];
    template.hasResourceProperties('AWS::AppSync::Api', {
      EventConfig: {
        AuthProviders: [
          { AuthType: 'AWS_LAMBDA', LambdaAuthorizerConfig: { AuthorizerResultTtlInSeconds: 300 } },
        ],
        ConnectionAuthModes: lambdaAuth,
        DefaultPublishAuthModes: lambdaAuth,
        DefaultSubscribeAuthModes: lambdaAuth,
      },
    });
  });

  test('has the markloop namespace', () => {
    template.hasResourceProperties('AWS::AppSync::ChannelNamespace', { Name: 'markloop' });
    template.resourceCountIs('AWS::AppSync::ChannelNamespace', 1);
  });

  test('gives the authorizer the token secret and lets AppSync invoke it', () => {
    template.hasResourceProperties('AWS::Lambda::Function', {
      Runtime: 'nodejs22.x',
      Environment: { Variables: { REALTIME_TOKEN_SECRET: Match.anyValue() } },
    });
    template.hasResourceProperties('AWS::Lambda::Permission', { Principal: 'appsync.amazonaws.com' });
  });
});

describe('scheduling', () => {
  test('runs daily maintenance at 04:00 Vietnam time with the job payload', () => {
    template.hasResourceProperties('AWS::Scheduler::Schedule', {
      ScheduleExpression: 'cron(0 4 * * ? *)',
      ScheduleExpressionTimezone: 'Asia/Ho_Chi_Minh',
      Target: {
        Input: Match.serializedJson({ job: 'daily-maintenance', secret: Match.anyValue() }),
        RetryPolicy: { MaximumRetryAttempts: 2 },
      },
    });
  });

  test('creates the ai sweep group', () => {
    template.hasResourceProperties('AWS::Scheduler::ScheduleGroup', { Name: 'markloop-ai-sweep' });
  });

  test('lets EventBridge Scheduler assume the invoke role', () => {
    template.hasResourceProperties('AWS::IAM::Role', {
      AssumeRolePolicyDocument: {
        Statement: [Match.objectLike({ Principal: { Service: 'scheduler.amazonaws.com' } })],
      },
    });
  });
});

describe('cost guards', () => {
  test('creates no VPC resources and attaches no function to a VPC', () => {
    assert.deepEqual(
      resources.filter((resource) => resource.Type.startsWith('AWS::EC2::')),
      [],
    );
    for (const resource of resources.filter((item) => item.Type === 'AWS::Lambda::Function')) {
      assert.equal('VpcConfig' in resource.Properties, false);
    }
  });

  test('creates nothing with a fixed monthly price', () => {
    const fixedPrice = /^AWS::(WAFv2|SecretsManager|Route53|RDS|ElastiCache|ElasticLoadBalancingV2)::/;
    assert.deepEqual(
      resources.filter((resource) => fixedPrice.test(resource.Type)),
      [],
    );
  });
});

describe('alarms', () => {
  test('are skipped without an alarm email', () => {
    template.resourceCountIs('AWS::SNS::Topic', 0);
    template.resourceCountIs('AWS::CloudWatch::Alarm', 0);
  });

  test('notify the alarm email about errors and throttles', () => {
    const withAlarms = synthesize({ ALARM_EMAIL });
    withAlarms.resourceCountIs('AWS::SNS::Topic', 1);
    withAlarms.hasResourceProperties('AWS::SNS::Subscription', { Protocol: 'email', Endpoint: ALARM_EMAIL });
    withAlarms.hasResourceProperties('AWS::CloudWatch::Alarm', {
      MetricName: 'Errors',
      Namespace: 'AWS/Lambda',
    });
    withAlarms.hasResourceProperties('AWS::CloudWatch::Alarm', {
      MetricName: 'Throttles',
      Namespace: 'AWS/Lambda',
    });
    withAlarms.resourceCountIs('AWS::CloudWatch::Alarm', 2);
  });
});

describe('custom domains', () => {
  test('are optional: without them there is no certificate stack and no alias', () => {
    const { app, template: withoutDomains } = createApp(NO_DOMAINS);
    assert.equal(app.node.tryFindChild(CERTIFICATE_STACK_ID), undefined);
    assert.equal(countAliasedDistributions(withoutDomains), 0);
    withoutDomains.resourceCountIs('AWS::CloudFront::Distribution', 4);
  });

  test('can be set for the api alone', () => {
    assert.equal(countAliasedDistributions(synthesize(NO_SITE_DOMAINS)), 1);
  });

  test('share one certificate in us-east-1 that lists every name', () => {
    const { app } = createApp();
    const certificateStack = app.node.findChild(CERTIFICATE_STACK_ID) as Stack;
    assert.equal(certificateStack.region, 'us-east-1');
    Template.fromStack(certificateStack).hasResourceProperties('AWS::CertificateManager::Certificate', {
      DomainName: 'api.markloop.tech',
      SubjectAlternativeNames: ['app.markloop.tech', 'admin.markloop.tech', 'markloop.tech'],
      ValidationMethod: 'DNS',
    });
    assert.equal(countAliasedDistributions(template), 4);
  });
});

describe('outputs', () => {
  test('expose what the deploy scripts and the server configuration need', () => {
    const outputs = Object.keys(template.toJSON().Outputs as Record<string, unknown>);
    const expected = [
      'ApiDomain',
      'ApiFunctionName',
      'AppSyncHttpDomain',
      'AppSyncRealtimeDomain',
      'AppDomain',
      'AppBucket',
      'AppDistributionId',
      'AdminDomain',
      'AdminBucket',
      'AdminDistributionId',
      'LandingDomain',
      'LandingBucket',
      'LandingDistributionId',
    ];
    for (const name of expected) assert.ok(outputs.includes(name), `${name} output is missing`);
  });
});

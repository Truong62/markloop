import { ArnFormat, Duration, RemovalPolicy, Stack } from 'aws-cdk-lib';
import {
  AllowedMethods,
  CachePolicy,
  Distribution,
  OriginRequestPolicy,
  ViewerProtocolPolicy,
} from 'aws-cdk-lib/aws-cloudfront';
import { FunctionUrlOrigin } from 'aws-cdk-lib/aws-cloudfront-origins';
import { Platform } from 'aws-cdk-lib/aws-ecr-assets';
import { PolicyStatement } from 'aws-cdk-lib/aws-iam';
import {
  Architecture,
  DockerImageCode,
  DockerImageFunction,
  FunctionUrlAuthType,
  InvokeMode,
} from 'aws-cdk-lib/aws-lambda';
import { LogGroup, RetentionDays } from 'aws-cdk-lib/aws-logs';
import { Bucket } from 'aws-cdk-lib/aws-s3';
import { Construct } from 'constructs';
import { join } from 'node:path';
import { customDomainSettings, type CustomDomainProps } from './custom-domain';

export const API_FUNCTION_NAME = 'markloop-api';

const SERVER_DIRECTORY = join(__dirname, '..', '..', 'server');
const MEMORY_MEGABYTES = 1024;
const FUNCTION_TIMEOUT = Duration.seconds(90);
const ORIGIN_READ_TIMEOUT = Duration.seconds(60);
const ORIGIN_VERIFY_HEADER = 'x-origin-verify';

const RUNTIME_ENVIRONMENT: Readonly<Record<string, string>> = {
  PORT: '8080',
  AWS_LWA_INVOKE_MODE: 'response_stream',
  AWS_LWA_READINESS_CHECK_PATH: '/health',
  AWS_LWA_PASS_THROUGH_PATH: '/internal/events',
  DATABASE_IAM_AUTH: 'true',
};

export interface ApiProps extends CustomDomainProps {
  readonly environment: Readonly<Record<string, string>>;
  readonly databaseUser: string;
  readonly databaseClusterResourceId: string;
  readonly uploadsBucketName: string;
  readonly originVerifySecret: string;
}

export const formatApiFunctionArn = (scope: Construct): string =>
  Stack.of(scope).formatArn({
    service: 'lambda',
    resource: 'function',
    resourceName: API_FUNCTION_NAME,
    arnFormat: ArnFormat.COLON_RESOURCE_NAME,
  });

export class Api extends Construct {
  readonly handler: DockerImageFunction;
  readonly distribution: Distribution;

  constructor(scope: Construct, id: string, props: ApiProps) {
    super(scope, id);
    this.handler = this.createHandler(props.environment);
    this.grantDatabaseConnect(props.databaseClusterResourceId, props.databaseUser);
    Bucket.fromBucketName(this, 'Uploads', props.uploadsBucketName).grantReadWrite(this.handler);
    this.distribution = this.createDistribution(props);
  }

  private createHandler(environment: Readonly<Record<string, string>>): DockerImageFunction {
    return new DockerImageFunction(this, 'Function', {
      functionName: API_FUNCTION_NAME,
      code: DockerImageCode.fromImageAsset(SERVER_DIRECTORY, { platform: Platform.LINUX_ARM64 }),
      architecture: Architecture.ARM_64,
      memorySize: MEMORY_MEGABYTES,
      timeout: FUNCTION_TIMEOUT,
      environment: { ...environment, ...RUNTIME_ENVIRONMENT },
      logGroup: new LogGroup(this, 'Logs', {
        retention: RetentionDays.ONE_WEEK,
        removalPolicy: RemovalPolicy.DESTROY,
      }),
    });
  }

  private grantDatabaseConnect(clusterResourceId: string, databaseUser: string): void {
    const databaseUserArn = Stack.of(this).formatArn({
      service: 'rds-db',
      resource: 'dbuser',
      resourceName: `${clusterResourceId}/${databaseUser}`,
      arnFormat: ArnFormat.COLON_RESOURCE_NAME,
    });
    this.handler.addToRolePolicy(
      new PolicyStatement({ actions: ['rds-db:connect'], resources: [databaseUserArn] }),
    );
  }

  private createDistribution(props: ApiProps): Distribution {
    const functionUrl = this.handler.addFunctionUrl({
      authType: FunctionUrlAuthType.NONE,
      invokeMode: InvokeMode.RESPONSE_STREAM,
    });
    return new Distribution(this, 'Distribution', {
      defaultBehavior: {
        origin: new FunctionUrlOrigin(functionUrl, {
          customHeaders: { [ORIGIN_VERIFY_HEADER]: props.originVerifySecret },
          readTimeout: ORIGIN_READ_TIMEOUT,
        }),
        allowedMethods: AllowedMethods.ALLOW_ALL,
        cachePolicy: CachePolicy.CACHING_DISABLED,
        originRequestPolicy: OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
        viewerProtocolPolicy: ViewerProtocolPolicy.HTTPS_ONLY,
        compress: false,
      },
      ...customDomainSettings(props),
    });
  }
}

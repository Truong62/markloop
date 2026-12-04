import { Duration, RemovalPolicy } from 'aws-cdk-lib';
import { AppSyncAuthorizationType, EventApi } from 'aws-cdk-lib/aws-appsync';
import { Architecture, Runtime } from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import { LogGroup, RetentionDays } from 'aws-cdk-lib/aws-logs';
import { Construct } from 'constructs';
import { join } from 'node:path';
import { RESULT_CACHE_TTL_SECONDS } from '../realtime-authorizer';

const REALTIME_NAMESPACE = 'markloop';

const EVENT_API_NAME = 'markloop';
const AUTHORIZER_ENTRY = join(__dirname, '..', 'realtime-authorizer.ts');
const LAMBDA_AUTH = [AppSyncAuthorizationType.LAMBDA];

export interface RealtimeProps {
  readonly tokenSecret: string;
}

export class Realtime extends Construct {
  readonly httpDomain: string;
  readonly realtimeDomain: string;

  constructor(scope: Construct, id: string, props: RealtimeProps) {
    super(scope, id);
    const eventApi = new EventApi(this, 'EventApi', {
      apiName: EVENT_API_NAME,
      authorizationConfig: {
        authProviders: [
          {
            authorizationType: AppSyncAuthorizationType.LAMBDA,
            lambdaAuthorizerConfig: {
              handler: this.createAuthorizer(props.tokenSecret),
              resultsCacheTtl: Duration.seconds(RESULT_CACHE_TTL_SECONDS),
            },
          },
        ],
        connectionAuthModeTypes: LAMBDA_AUTH,
        defaultPublishAuthModeTypes: LAMBDA_AUTH,
        defaultSubscribeAuthModeTypes: LAMBDA_AUTH,
      },
    });
    eventApi.addChannelNamespace(REALTIME_NAMESPACE);
    this.httpDomain = eventApi.httpDns;
    this.realtimeDomain = eventApi.realtimeDns;
  }

  private createAuthorizer(tokenSecret: string): NodejsFunction {
    return new NodejsFunction(this, 'Authorizer', {
      entry: AUTHORIZER_ENTRY,
      runtime: Runtime.NODEJS_22_X,
      architecture: Architecture.ARM_64,
      environment: { REALTIME_TOKEN_SECRET: tokenSecret },
      logGroup: new LogGroup(this, 'AuthorizerLogs', {
        retention: RetentionDays.ONE_WEEK,
        removalPolicy: RemovalPolicy.DESTROY,
      }),
    });
  }
}

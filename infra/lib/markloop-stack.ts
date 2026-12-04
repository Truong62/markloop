import { CfnOutput, Stack, type StackProps } from 'aws-cdk-lib';
import type { ICertificate } from 'aws-cdk-lib/aws-certificatemanager';
import type { Construct } from 'constructs';
import { ApiAlarms } from './alarms';
import { Api, formatApiFunctionArn } from './api';
import type { DeploymentConfig } from './config';
import { Realtime } from './realtime';
import { Scheduling } from './scheduling';
import { StaticSite, type SiteRouting } from './static-site';

const SITE_ROUTING = {
  App: 'single-page',
  Admin: 'single-page',
  Landing: 'static-export',
} as const satisfies Record<string, SiteRouting>;

type SiteId = keyof typeof SITE_ROUTING;

export interface MarkloopStackProps extends StackProps {
  readonly config: DeploymentConfig;
  readonly certificate?: ICertificate;
}

export class MarkloopStack extends Stack {
  constructor(scope: Construct, id: string, props: MarkloopStackProps) {
    super(scope, id, props);
    const { config, certificate } = props;

    const api = new Api(this, 'Api', {
      environment: config.apiEnvironment,
      databaseUser: config.databaseUser,
      databaseClusterResourceId: config.databaseClusterResourceId,
      uploadsBucketName: config.uploadsBucketName,
      originVerifySecret: config.originVerifySecret,
      domainNames: config.domainNames.api,
      certificate,
    });
    const realtime = new Realtime(this, 'Realtime', { tokenSecret: config.realtimeTokenSecret });
    const scheduling = new Scheduling(this, 'Scheduling', {
      target: api.handler,
      cronSecret: config.cronSecret,
    });

    api.handler.addEnvironment('APPSYNC_HTTP_DOMAIN', realtime.httpDomain);
    api.handler.addEnvironment('APPSYNC_REALTIME_DOMAIN', realtime.realtimeDomain);
    api.handler.addEnvironment('AI_SWEEP_SCHEDULER_ROLE_ARN', scheduling.invokeRole.roleArn);
    api.handler.addEnvironment('AI_SWEEP_TARGET_ARN', formatApiFunctionArn(this));

    if (config.alarmEmail) new ApiAlarms(this, 'Alarms', { target: api.handler, email: config.alarmEmail });

    this.addOutputs({
      ApiDomain: api.distribution.distributionDomainName,
      ApiFunctionName: api.handler.functionName,
      AppSyncHttpDomain: realtime.httpDomain,
      AppSyncRealtimeDomain: realtime.realtimeDomain,
      ...this.createSite('App', config.domainNames.app, certificate),
      ...this.createSite('Admin', config.domainNames.admin, certificate),
      ...this.createSite('Landing', config.domainNames.landing, certificate),
    });
  }

  private createSite(
    siteId: SiteId,
    domainNames: readonly string[],
    certificate: ICertificate | undefined,
  ): Record<string, string> {
    const site = new StaticSite(this, siteId, { routing: SITE_ROUTING[siteId], domainNames, certificate });
    return {
      [`${siteId}Domain`]: site.distribution.distributionDomainName,
      [`${siteId}Bucket`]: site.bucket.bucketName,
      [`${siteId}DistributionId`]: site.distribution.distributionId,
    };
  }

  private addOutputs(outputs: Record<string, string>): void {
    for (const [name, value] of Object.entries(outputs)) new CfnOutput(this, name, { value });
  }
}

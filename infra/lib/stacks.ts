import type { App } from 'aws-cdk-lib';
import { CertificateStack } from './certificate-stack';
import { listDomainNames, type DeploymentConfig } from './config';
import { MarkloopStack } from './markloop-stack';

export const CERTIFICATE_STACK_ID = 'MarkloopCertificateStack';

const STACK_ID = 'MarkloopStack';
const REGION = 'ap-southeast-1';
const CERTIFICATE_REGION = 'us-east-1';

export const createStacks = (app: App, config: DeploymentConfig, account?: string): MarkloopStack => {
  const domainNames = listDomainNames(config.domainNames);
  const certificate =
    domainNames.length > 0
      ? new CertificateStack(app, CERTIFICATE_STACK_ID, {
          env: { account, region: CERTIFICATE_REGION },
          crossRegionReferences: true,
          domainNames,
        }).certificate
      : undefined;
  return new MarkloopStack(app, STACK_ID, {
    env: { account, region: REGION },
    crossRegionReferences: true,
    config,
    certificate,
  });
};

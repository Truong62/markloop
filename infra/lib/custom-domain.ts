import type { ICertificate } from 'aws-cdk-lib/aws-certificatemanager';
import { SecurityPolicyProtocol, type DistributionProps } from 'aws-cdk-lib/aws-cloudfront';

export interface CustomDomainProps {
  readonly domainNames: readonly string[];
  readonly certificate?: ICertificate;
}

type CustomDomainSettings = Pick<DistributionProps, 'domainNames' | 'certificate' | 'minimumProtocolVersion'>;

export const customDomainSettings = ({
  domainNames,
  certificate,
}: CustomDomainProps): CustomDomainSettings =>
  domainNames.length > 0
    ? {
        domainNames: [...domainNames],
        certificate,
        minimumProtocolVersion: SecurityPolicyProtocol.TLS_V1_2_2021,
      }
    : {};

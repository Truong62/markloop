import {
  Distribution,
  Function as EdgeFunction,
  FunctionCode,
  FunctionEventType,
  FunctionRuntime,
  ViewerProtocolPolicy,
  type ErrorResponse,
  type FunctionAssociation,
} from 'aws-cdk-lib/aws-cloudfront';
import { S3BucketOrigin } from 'aws-cdk-lib/aws-cloudfront-origins';
import { BlockPublicAccess, Bucket, BucketEncryption } from 'aws-cdk-lib/aws-s3';
import { Construct } from 'constructs';
import { join } from 'node:path';
import { customDomainSettings, type CustomDomainProps } from './custom-domain';

const INDEX_DOCUMENT = 'index.html';
const NOT_FOUND_DOCUMENT = '/404.html';
const MISSING_OBJECT_STATUSES = [403, 404];
const HTTP_OK = 200;
const HTTP_NOT_FOUND = 404;
const RESOLVE_HTML_PAGE_CODE = join(__dirname, 'resolve-html-page.js');

export type SiteRouting = 'single-page' | 'static-export';

interface RoutingRules {
  readonly errorResponses: ErrorResponse[];
  readonly functionAssociations?: FunctionAssociation[];
}

const answerMissingObjectsWith = (responsePagePath: string, responseHttpStatus: number): ErrorResponse[] =>
  MISSING_OBJECT_STATUSES.map((httpStatus) => ({ httpStatus, responseHttpStatus, responsePagePath }));

const ROUTING_RULES: Record<SiteRouting, (scope: Construct) => RoutingRules> = {
  'single-page': () => ({ errorResponses: answerMissingObjectsWith(`/${INDEX_DOCUMENT}`, HTTP_OK) }),
  'static-export': (scope) => ({
    errorResponses: answerMissingObjectsWith(NOT_FOUND_DOCUMENT, HTTP_NOT_FOUND),
    functionAssociations: [
      {
        eventType: FunctionEventType.VIEWER_REQUEST,
        function: new EdgeFunction(scope, 'ResolveHtmlPage', {
          code: FunctionCode.fromFile({ filePath: RESOLVE_HTML_PAGE_CODE }),
          runtime: FunctionRuntime.JS_2_0,
        }),
      },
    ],
  }),
};

export interface StaticSiteProps extends CustomDomainProps {
  readonly routing: SiteRouting;
}

export class StaticSite extends Construct {
  readonly bucket: Bucket;
  readonly distribution: Distribution;

  constructor(scope: Construct, id: string, props: StaticSiteProps) {
    super(scope, id);
    this.bucket = new Bucket(this, 'Bucket', {
      blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
      encryption: BucketEncryption.S3_MANAGED,
      enforceSSL: true,
    });
    const { errorResponses, functionAssociations } = ROUTING_RULES[props.routing](this);
    this.distribution = new Distribution(this, 'Distribution', {
      defaultBehavior: {
        origin: S3BucketOrigin.withOriginAccessControl(this.bucket),
        viewerProtocolPolicy: ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        functionAssociations,
      },
      defaultRootObject: INDEX_DOCUMENT,
      errorResponses,
      ...customDomainSettings(props),
    });
  }
}

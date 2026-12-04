import { Alarm, ComparisonOperator, TreatMissingData, type Metric } from 'aws-cdk-lib/aws-cloudwatch';
import { SnsAction } from 'aws-cdk-lib/aws-cloudwatch-actions';
import type { IFunction } from 'aws-cdk-lib/aws-lambda';
import { Topic } from 'aws-cdk-lib/aws-sns';
import { EmailSubscription } from 'aws-cdk-lib/aws-sns-subscriptions';
import { Construct } from 'constructs';

const ALARM_THRESHOLD = 1;
const EVALUATION_PERIODS = 1;

export interface ApiAlarmsProps {
  readonly target: IFunction;
  readonly email: string;
}

export class ApiAlarms extends Construct {
  constructor(scope: Construct, id: string, props: ApiAlarmsProps) {
    super(scope, id);
    const topic = new Topic(this, 'Topic');
    topic.addSubscription(new EmailSubscription(props.email));
    const metrics: Record<string, Metric> = {
      Errors: props.target.metricErrors(),
      Throttles: props.target.metricThrottles(),
    };
    for (const [name, metric] of Object.entries(metrics)) {
      new Alarm(this, name, {
        metric,
        threshold: ALARM_THRESHOLD,
        evaluationPeriods: EVALUATION_PERIODS,
        comparisonOperator: ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
        treatMissingData: TreatMissingData.NOT_BREACHING,
      }).addAlarmAction(new SnsAction(topic));
    }
  }
}

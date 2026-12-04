import { RemovalPolicy, Stack, TimeZone } from 'aws-cdk-lib';
import { PolicyStatement, Role, ServicePrincipal } from 'aws-cdk-lib/aws-iam';
import type { IFunction } from 'aws-cdk-lib/aws-lambda';
import { Schedule, ScheduleExpression, ScheduleGroup, ScheduleTargetInput } from 'aws-cdk-lib/aws-scheduler';
import { LambdaInvoke } from 'aws-cdk-lib/aws-scheduler-targets';
import { Construct } from 'constructs';

const AI_SWEEP_GROUP_NAME = 'markloop-ai-sweep';
const DAILY_MAINTENANCE_EXPRESSION = 'cron(0 4 * * ? *)';
const DAILY_MAINTENANCE_TIME_ZONE = 'Asia/Ho_Chi_Minh';

const DAILY_MAINTENANCE_JOB = 'daily-maintenance';
const DAILY_MAINTENANCE_RETRY_ATTEMPTS = 2;
const SCHEDULER_SERVICE = 'scheduler.amazonaws.com';
const CREATE_SCHEDULE_ACTION = 'scheduler:CreateSchedule';

export interface SchedulingProps {
  readonly target: IFunction;
  readonly cronSecret: string;
}

export class Scheduling extends Construct {
  readonly invokeRole: Role;

  constructor(scope: Construct, id: string, props: SchedulingProps) {
    super(scope, id);
    this.invokeRole = new Role(this, 'InvokeRole', {
      assumedBy: new ServicePrincipal(SCHEDULER_SERVICE, {
        conditions: { StringEquals: { 'aws:SourceAccount': Stack.of(this).account } },
      }),
    });
    this.allowSweepSchedules(props.target);
    this.scheduleDailyMaintenance(props);
  }

  private allowSweepSchedules(target: IFunction): void {
    const sweepGroup = new ScheduleGroup(this, 'AiSweepGroup', {
      scheduleGroupName: AI_SWEEP_GROUP_NAME,
      removalPolicy: RemovalPolicy.DESTROY,
    });
    const sweepSchedulesArn = Stack.of(this).formatArn({
      service: 'scheduler',
      resource: 'schedule',
      resourceName: `${sweepGroup.scheduleGroupName}/*`,
    });
    target.addToRolePolicy(
      new PolicyStatement({ actions: [CREATE_SCHEDULE_ACTION], resources: [sweepSchedulesArn] }),
    );
    this.invokeRole.grantPassRole(target.grantPrincipal);
  }

  private scheduleDailyMaintenance(props: SchedulingProps): void {
    new Schedule(this, 'DailyMaintenance', {
      schedule: ScheduleExpression.expression(
        DAILY_MAINTENANCE_EXPRESSION,
        TimeZone.of(DAILY_MAINTENANCE_TIME_ZONE),
      ),
      target: new LambdaInvoke(props.target, {
        role: this.invokeRole,
        input: ScheduleTargetInput.fromObject({ job: DAILY_MAINTENANCE_JOB, secret: props.cronSecret }),
        retryAttempts: DAILY_MAINTENANCE_RETRY_ATTEMPTS,
      }),
    });
  }
}

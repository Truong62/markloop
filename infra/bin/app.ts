import { App } from 'aws-cdk-lib';
import { join } from 'node:path';
import { buildConfig, readEnvFile } from '../lib/config';
import { createStacks } from '../lib/stacks';

const DEFAULT_ENV_FILE = join(__dirname, '..', '.env.production');

const config = buildConfig(readEnvFile(process.env.ENV_FILE ?? DEFAULT_ENV_FILE));

createStacks(new App(), config, process.env.CDK_DEFAULT_ACCOUNT);

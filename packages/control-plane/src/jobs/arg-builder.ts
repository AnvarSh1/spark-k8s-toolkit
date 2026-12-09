import { z } from 'zod';
import type { Config } from '../config.js';

const SAFE_NAME = /^[a-z0-9][a-z0-9._-]{0,252}$/;
const SAFE_NAMESPACE = /^[a-z0-9][a-z0-9-]{0,62}$/;
const SAFE_IMAGE = /^[a-z0-9][a-z0-9._/:@-]{0,511}$/;
const SAFE_CLASS = /^[a-zA-Z_$][a-zA-Z0-9_$.]{0,255}$/;
const SAFE_CONF_KEY = /^spark\.[a-zA-Z0-9._-]{1,255}$/;
const SAFE_CONF_VALUE = /^[^\x00-\x08\x0b\x0c\x0e-\x1f]{0,4096}$/;
const SAFE_APP_FILE = /^(local:\/\/\/|https?:\/\/|s3a?:\/\/|gs:\/\/|abfss?:\/\/)[^\s\x00-\x1f]{1,2048}$/;

const SAFE_ARG = /^[^\x00-\x1f\x7f]{0,4096}$/;
const MAX_ARGS = 64;

export const submitInputSchema = z.object({
  name: z.string().regex(SAFE_NAME, 'Invalid job name'),
  namespace: z.string().regex(SAFE_NAMESPACE, 'Invalid namespace'),
  image: z.string().regex(SAFE_IMAGE, 'Invalid image reference'),
  mainClass: z.string().regex(SAFE_CLASS, 'Invalid class name').optional(),
  mainApplicationFile: z.string().regex(SAFE_APP_FILE, 'Invalid application file URI'),
  serviceAccount: z.string().regex(SAFE_NAME, 'Invalid service account name'),
  config: z.record(
    z.string().regex(SAFE_CONF_KEY, 'Invalid config key'),
    z.string().regex(SAFE_CONF_VALUE, 'Invalid config value'),
  ).default({}),
  args: z.array(z.string().regex(SAFE_ARG, 'Argument contains control characters or is too long'))
    .max(MAX_ARGS, `Too many arguments (max ${MAX_ARGS})`)
    .default([]),
});

export type SubmitInput = z.infer<typeof submitInputSchema>;

export interface BuiltArgs {
  args: string[];
  apiServer: string;
}

export function buildSparkSubmitArgs(
  input: SubmitInput,
  apiServer: string,
  runId: string,
  jobId: string,
  appConfig: Config,
): BuiltArgs {
  const args: string[] = [
    '--master', `k8s://${apiServer}`,
    '--deploy-mode', 'cluster',
    '--name', input.name,
  ];

  if (input.mainClass) {
    args.push('--class', input.mainClass);
  }

  const confEntries: Record<string, string> = {
    'spark.kubernetes.namespace': input.namespace,
    'spark.kubernetes.container.image': input.image,
    'spark.kubernetes.authenticate.driver.serviceAccountName': input.serviceAccount,
    'spark.kubernetes.authenticate.submission.caCertFile': '/var/run/secrets/kubernetes.io/serviceaccount/ca.crt',
    'spark.kubernetes.authenticate.submission.oauthTokenFile': '/var/run/secrets/kubernetes.io/serviceaccount/token',
    'spark.kubernetes.trust.certificates': 'true',
    'spark.kubernetes.submission.waitAppCompletion': 'false',
    [`spark.kubernetes.driver.label.${appConfig.labelPrefix}/job-id`]: jobId,
    [`spark.kubernetes.driver.label.${appConfig.labelPrefix}/run-id`]: runId,
    [`spark.kubernetes.executor.label.${appConfig.labelPrefix}/job-id`]: jobId,
    [`spark.kubernetes.executor.label.${appConfig.labelPrefix}/run-id`]: runId,
    ...input.config,
  };

  for (const [key, value] of Object.entries(confEntries)) {
    args.push('--conf', `${key}=${value}`);
  }

  args.push(input.mainApplicationFile);

  for (const arg of input.args) {
    args.push(arg);
  }

  return { args, apiServer };
}

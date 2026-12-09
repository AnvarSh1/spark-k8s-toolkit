import { z } from 'zod';

export const BRAND = {
  name: 'Tuyere',
  tagline: 'Sizing and tuning for Apache Spark on Kubernetes.',
  description: 'Sizing and tuning for Apache Spark on Kubernetes. The calculator runs in your browser with no backend, no telemetry, no ads, no paid services.',
  siteUrl: 'https://toolkit.tuyerelab.dev',
  docsUrl: 'https://docs.tuyerelab.dev',
  changelogUrl: 'https://changelog.tuyerelab.dev',
  landingUrl: 'https://tuyerelab.dev',
  umbrellaDomain: 'tuyerelab.dev',
  repoUrl: 'https://github.com/AnvarSh1/tuyere',
} as const;

const configSchema = z.object({
  port: z.coerce.number().int().min(1).max(65535).default(8420),
  host: z.string().default('127.0.0.1'),
  dbPath: z.string().default('./tuyere.db'),
  kubeContext: z.string().optional(),
  namespace: z.string().default('default'),
  defaultImage: z.string().optional(),
  defaultServiceAccount: z.string().default('spark'),
  sparkSubmitPath: z.string().default('spark-submit'),
  logRetainLines: z.coerce.number().int().min(100).default(10000),
  labelPrefix: z.string().default('tuyerelab.dev'),
  authToken: z.string().min(24, 'TUYERE_AUTH_TOKEN must be at least 24 characters').optional(),
  allowedHosts: z.string().optional(),
});

export type Config = z.infer<typeof configSchema>;

export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  return configSchema.parse({
    port: env.TUYERE_PORT,
    host: env.TUYERE_HOST,
    dbPath: env.TUYERE_DB_PATH,
    kubeContext: env.TUYERE_KUBE_CONTEXT,
    namespace: env.TUYERE_NAMESPACE,
    defaultImage: env.TUYERE_DEFAULT_IMAGE,
    defaultServiceAccount: env.TUYERE_SERVICE_ACCOUNT,
    sparkSubmitPath: env.TUYERE_SPARK_SUBMIT_PATH,
    logRetainLines: env.TUYERE_LOG_RETAIN_LINES,
    labelPrefix: env.TUYERE_LABEL_PREFIX,
    authToken: env.TUYERE_AUTH_TOKEN,
    allowedHosts: env.TUYERE_ALLOWED_HOSTS,
  });
}

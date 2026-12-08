import type { FastifyInstance } from 'fastify';
import { lintConfig, applyFixes, type LintFinding } from '@tuyere/shared';

export function registerValidateRoute(app: FastifyInstance) {
  app.post<{
    Body: {
      config: Record<string, string>;
      sparkVersion?: string;
      jobType?: string;
      applyFixes?: boolean | string[];
    };
  }>('/api/validate', async (request) => {
    const { config, sparkVersion = '3.x', jobType = 'jvm' } = request.body;
    const shouldApply = request.body.applyFixes;

    const findings = lintConfig(config, sparkVersion, jobType);

    const errors = findings.filter((f) => f.severity === 'error');
    const warnings = findings.filter((f) => f.severity === 'warning');
    const infos = findings.filter((f) => f.severity === 'info');

    let fixedConfig: Record<string, string> | undefined;
    let appliedRules: string[] | undefined;

    if (shouldApply) {
      const rulesToApply = Array.isArray(shouldApply) ? shouldApply : undefined;
      const result = applyFixes(config, findings, rulesToApply);
      fixedConfig = result.config;
      appliedRules = result.applied;
    }

    return {
      findings,
      summary: {
        errors: errors.length,
        warnings: warnings.length,
        infos: infos.length,
        fixable: findings.filter((f) => f.fix).length,
      },
      sparkVersion,
      jobType,
      ...(fixedConfig && { fixedConfig, appliedRules }),
    };
  });
}

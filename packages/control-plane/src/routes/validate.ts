import type { FastifyInstance } from 'fastify';

export interface ValidateFinding {
  rule: string;
  severity: 'info' | 'warning' | 'error';
  message: string;
  propertyName: string;
  docsUrl: string;
  fix?: { property: string; value: string; reason: string; heuristic?: boolean };
}

export function registerValidateRoute(app: FastifyInstance) {
  app.post<{
    Body: {
      config: Record<string, string>;
      sparkVersion?: string;
      jobType?: string;
    };
  }>('/api/validate', async (request) => {
    const { config, sparkVersion = '3.x', jobType = 'jvm' } = request.body;

    // Import the linter dynamically to reuse the web/core linter
    // For now, inline a minimal version that matches the Python/TS linter
    const findings: ValidateFinding[] = [];

    // This will be wired to the actual linter in milestone 3
    // For now, return an empty validation to unblock the API shape
    return {
      findings,
      sparkVersion,
      jobType,
      configKeys: Object.keys(config).length,
    };
  });
}

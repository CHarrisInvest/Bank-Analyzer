import { z } from 'zod';

/** Every config file carries a schemaVersion (appendix A). */
export const versioned = <V extends number, S extends z.ZodRawShape>(version: V, shape: S) =>
  z.strictObject({ schemaVersion: z.literal(version), ...shape });

export class ConfigError extends Error {
  constructor(
    readonly file: string,
    readonly issues: readonly string[],
  ) {
    super(`Invalid config ${file}:\n${issues.map((i) => `  - ${i}`).join('\n')}`);
    this.name = 'ConfigError';
  }
}

/** Validate raw JSON against its schema; throws ConfigError naming the file and each bad field. */
export function parseConfig<S extends z.ZodType>(file: string, schema: S, raw: unknown): z.infer<S> {
  const result = schema.safeParse(raw);
  if (result.success) return result.data;
  throw new ConfigError(
    file,
    result.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`),
  );
}

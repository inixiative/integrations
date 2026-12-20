import { z } from 'zod';

export const integrationBaseUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .transform((raw, context) => {
    const parsed = URL.parse(raw);
    if (
      !parsed ||
      (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') ||
      parsed.username ||
      parsed.password ||
      /[?#]/.test(raw)
    ) {
      context.addIssue({
        code: 'custom',
        message: 'Enter a valid http or https URL with no credentials, query or fragment',
      });
      return z.NEVER;
    }
    // why: a relative path joined to a base with no trailing slash replaces the base's last segment.
    return `${parsed.origin}${parsed.pathname.replace(/\/*$/, '/')}`;
  });

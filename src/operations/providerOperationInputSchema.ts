import { z } from 'zod';
import type { Provider } from '../contracts';
import { integrationConfigurationSchemas } from '../resources/integrationConfigurationSchemas';
import { resourceExternalIdSchemas } from '../resources/resourceExternalIdSchemas';
import { resourceMetadataSchemas } from '../resources/resourceMetadataSchemas';

const noInput = z.strictObject({});

export const providerOperationInputSchema = <
  P extends Provider,
  Input extends z.ZodType = typeof noInput,
>(
  provider: P,
  kind: string,
  input?: Input,
) =>
  z.object({
    resource: z.object({
      kind: z.literal(kind),
      externalId: resourceExternalIdSchemas[provider],
      metadata: resourceMetadataSchemas[provider],
    }),
    configuration: integrationConfigurationSchemas[provider],
    limit: z.number().int().min(1).max(50),
    input: (input ?? noInput) as Input,
  });

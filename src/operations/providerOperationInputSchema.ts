import { z } from 'zod';
import type { Provider } from '../contracts';
import { integrationConfigurationSchemas } from '../resources/integrationConfigurationSchemas';
import { resourceExternalIdSchemas } from '../resources/resourceExternalIdSchemas';
import { resourceMetadataSchemas } from '../resources/resourceMetadataSchemas';

const noInput = z.object({});

export const providerOperationInputSchema = <
  P extends Provider,
  Input extends z.ZodObject = typeof noInput,
>(
  providers: readonly [P, ...P[]],
  kind: string,
  input?: Input,
) => {
  const [provider] = providers;
  // why: one operation serves several providers only when they read its resource the same way.
  const isShared = providers.every(
    (each) =>
      resourceExternalIdSchemas[each] === resourceExternalIdSchemas[provider] &&
      resourceMetadataSchemas[each] === resourceMetadataSchemas[provider] &&
      integrationConfigurationSchemas[each] === integrationConfigurationSchemas[provider],
  );
  if (!isShared) throw new Error(`${providers.join(', ')} read a ${kind} differently`);
  const inner = (input ?? noInput) as Input;
  return z.object({
    resource: z.object({
      kind: z.literal(kind),
      externalId: resourceExternalIdSchemas[provider],
      metadata: resourceMetadataSchemas[provider],
    }),
    configuration: integrationConfigurationSchemas[provider],
    subjectId: z.string().min(1).optional(),
    limit: z.number().int().min(1).max(50),
    input: inner,
  });
};

import { z } from 'zod';
import { integrationBaseUrlSchema } from '../../resources/integrationBaseUrlSchema';

export const archiveConfigurationSchema = z.strictObject({ url: integrationBaseUrlSchema });

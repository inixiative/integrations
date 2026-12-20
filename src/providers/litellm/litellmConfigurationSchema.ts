import { z } from 'zod';
import { integrationBaseUrlSchema } from '../../resources/integrationBaseUrlSchema';

export const litellmConfigurationSchema = z.strictObject({ url: integrationBaseUrlSchema });

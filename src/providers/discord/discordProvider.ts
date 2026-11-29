import { catalogOperations } from '../../catalog/catalogOperations';
import type { ProviderDefinition } from '../../contracts';
import { discordOperations } from './discordOperations';

export const discordProvider: ProviderDefinition = {
  key: 'discord',
  name: 'Discord',
  documentationUrl: 'https://discord.com/developers/docs/resources/message#get-channel-messages',
  authMethods: ['apiKey'],
  apiBaseUrl: 'https://discord.com/api/v10/',
  operations: catalogOperations(discordOperations),
};

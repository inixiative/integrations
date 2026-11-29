import { catalogOperations } from '../../catalog/catalogOperations';
import type { ProviderDefinition } from '../../contracts';
import { discordApiBaseUrl } from './discordApiBaseUrl';
import { discordOperations } from './discordOperations';

export const discordProvider: ProviderDefinition = {
  key: 'discord',
  name: 'Discord',
  documentationUrl: 'https://discord.com/developers/docs/resources/message#get-channel-messages',
  authMethods: ['apiKey'],
  apiBaseUrl: discordApiBaseUrl,
  operations: catalogOperations(discordOperations),
};

import { declaredOperations } from '../../catalog/declaredOperations';
import type { ProviderDefinition } from '../../contracts';
import {
  archiveLibraryResourceKind,
  archiveOperationNames,
  archiveOperationSchema,
} from './contracts';

export const archiveProvider: ProviderDefinition = {
  key: 'archive',
  name: 'Archive',
  documentationUrl: 'https://github.com/inixiative/archive',
  authMethods: ['bearer'],
  inbound: true,
  operations: declaredOperations(
    archiveOperationNames,
    archiveLibraryResourceKind,
    [],
    archiveOperationSchema.options,
  ),
};

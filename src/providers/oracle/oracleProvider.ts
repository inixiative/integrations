import { declaredOperations } from '../../catalog/declaredOperations';
import type { ProviderDefinition } from '../../contracts';
import { oracleOperationNames, oracleOperationSchema, oracleResourceKind } from './contracts';

export const oracleProvider: ProviderDefinition = {
  key: 'oracle',
  name: 'Oracle',
  documentationUrl: 'https://github.com/inixiative/oracle',
  authMethods: [],
  integrationFamily: 'inixiative',
  inbound: true,
  delivery: 'kingdom',
  holderHandleKinds: [oracleResourceKind],
  operations: declaredOperations(
    oracleOperationNames,
    oracleResourceKind,
    [],
    oracleOperationSchema.options,
  ),
};

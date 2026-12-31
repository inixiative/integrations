import { declaredOperations } from '../../catalog/declaredOperations';
import type { ProviderDefinition } from '../../contracts';
import { kcpDeviceResourceKind, kcpOperationNames, kcpOperationSchema } from './contracts';

export const kcpProvider: ProviderDefinition = {
  key: 'kcp',
  name: 'KCP',
  documentationUrl: 'https://github.com/inixiative/kcp',
  authMethods: [],
  inbound: true,
  delivery: 'installationSocket',
  holderHandleKinds: [kcpDeviceResourceKind],
  operations: declaredOperations(
    kcpOperationNames,
    kcpDeviceResourceKind,
    [],
    kcpOperationSchema.options,
  ),
};

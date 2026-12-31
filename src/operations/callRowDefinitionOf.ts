import { findProvider } from '../catalog/findProvider';
import { providerSchema } from '../contracts';
import { kcpCallRowDefinitions } from '../providers/kcp/contracts';
import { subscriptionCallRowDefinitions } from '../providers/models/contracts';
import { findProviderOperation } from './findProviderOperation';
import type { ProviderOperationMeta } from './providerOperationMeta';

export const callRowDefinitionOf = (
  provider: string | null | undefined,
  operation: string,
): ProviderOperationMeta['callRow'] | undefined => {
  const fromOperation = findProviderOperation(provider, operation)?.definition.meta?.callRow;
  if (fromOperation) return fromOperation;
  const parsed = providerSchema.safeParse(provider);
  if (
    parsed.success &&
    operation === 'subscription.use' &&
    findProvider(parsed.data)?.subscription
  ) {
    return subscriptionCallRowDefinitions['subscription.use'];
  }
  if (parsed.success && parsed.data === 'kcp' && Object.hasOwn(kcpCallRowDefinitions, operation)) {
    return kcpCallRowDefinitions[operation as keyof typeof kcpCallRowDefinitions];
  }
  return undefined;
};

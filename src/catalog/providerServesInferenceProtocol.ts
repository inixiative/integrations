import type { InferenceProtocol, Provider } from '../contracts';
import { findProvider } from './findProvider';

export const providerServesInferenceProtocol = (
  provider: Provider | null | undefined,
  inferenceProtocol: InferenceProtocol,
): boolean => Boolean(findProvider(provider)?.inferenceProtocols?.includes(inferenceProtocol));

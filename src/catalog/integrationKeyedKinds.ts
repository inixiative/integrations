import { accountResourceKind } from '@inixiative/signet/contracts';
import { archiveLibraryResourceKind } from '../providers/archive/contracts';

export const isIntegrationKeyedKind = (kind: string) =>
  kind === archiveLibraryResourceKind || kind === accountResourceKind;

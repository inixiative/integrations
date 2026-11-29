import type { listLinearWebhooks } from '../services/listLinearWebhooks';

export type LinearWebhook = Awaited<ReturnType<typeof listLinearWebhooks>>[number];

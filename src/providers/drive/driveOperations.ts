import { defineApiOperations } from '@inixiative/api-client/operation';
import { fetchDriveFile } from './models/file/fetchDriveFile';

export const driveOperations = defineApiOperations({ 'files.read': fetchDriveFile });

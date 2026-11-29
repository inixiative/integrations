import { defineApiOperations } from '@inixiative/api-client/operation';
import { fetchGithubBlob } from './fetchGithubBlob';
import { fetchGithubCommit } from './fetchGithubCommit';
import { fetchGithubTree } from './fetchGithubTree';

export const githubRepositoryOperations = defineApiOperations({
  'commits.read': fetchGithubCommit,
  'trees.read': fetchGithubTree,
  'blobs.read': fetchGithubBlob,
});

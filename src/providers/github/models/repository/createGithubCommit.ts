import { ApiError } from '@inixiative/api-client';
import { makeApiOperation } from '@inixiative/api-client/operation';
import {
  githubInputSchemas,
  githubOperationNames,
  githubOperationSchema,
  gitObjectIdSchema,
  repositoryResourceKind,
} from '@inixiative/signet/contracts';
import { z } from 'zod';
import { providerOperationInputSchema } from '../../../../operations/providerOperationInputSchema';
import { githubRequestHeaders } from '../../githubRequestHeaders';
import { githubGraphqlErrorCode } from './githubRepositoryRequest';

const key = githubOperationSchema.enum['commits.create'];

const splitCommitMessage = (message: string) => {
  const newline = message.indexOf('\n');
  const headline = (newline === -1 ? message : message.slice(0, newline)).trim();
  const body = newline === -1 ? '' : message.slice(newline + 1).trim();
  return body ? { headline, body } : { headline };
};

export const createGithubCommit = makeApiOperation({
  key,
  idempotent: false,
  response: 'graphql',
  errorCode: githubGraphqlErrorCode,
  meta: {
    name: githubOperationNames[key],
    resourceKind: repositoryResourceKind,
    requiredScopes: ['contents:write'],
  },
  input: providerOperationInputSchema(
    ['githubOrganization', 'githubUser'],
    repositoryResourceKind,
    githubInputSchemas[key],
  ),
  toRequest: ({ resource, input }) => {
    const additions = input.changes
      .filter((change): change is { path: string; content: string } => change.content !== null)
      .map((change) => ({
        path: change.path,
        contents: Buffer.from(change.content, 'utf8').toString('base64'),
      }));
    const deletions = input.changes
      .filter((change) => change.content === null)
      .map((change) => ({ path: change.path }));
    return {
      path: 'graphql',
      headers: githubRequestHeaders,
      query:
        'mutation CreateCommitOnBranch($input: CreateCommitOnBranchInput!) { createCommitOnBranch(input: $input) { commit { oid tree { oid } url } } }',
      variables: {
        input: {
          branch: {
            repositoryNameWithOwner: resource.metadata.fullName,
            branchName: input.branch,
          },
          expectedHeadOid: input.expectedHeadSha,
          message: splitCommitMessage(input.message),
          fileChanges: {
            ...(additions.length > 0 ? { additions } : {}),
            ...(deletions.length > 0 ? { deletions } : {}),
          },
        },
      },
    };
  },
  parse: ({ body }) => {
    const commit = z
      .object({
        createCommitOnBranch: z
          .object({
            commit: z
              .object({
                oid: gitObjectIdSchema,
                tree: z.object({ oid: gitObjectIdSchema }),
                url: z.string(),
              })
              .nullable(),
          })
          .nullable(),
      })
      .parse(body).createCommitOnBranch?.commit;
    if (!commit) throw new ApiError('provider_failed', 502);
    return {
      sha: commit.oid,
      treeSha: commit.tree.oid,
      url: commit.url,
    };
  },
});

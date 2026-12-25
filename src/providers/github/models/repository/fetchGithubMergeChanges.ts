import { ApiError } from '@inixiative/api-client';
import { makeApiOperation } from '@inixiative/api-client/operation';
import { z } from 'zod';
import { providerOperationInputSchema } from '../../../../operations/providerOperationInputSchema';
import {
  githubInputSchemas,
  githubOperationSchema,
  gitObjectIdSchema,
  repositoryResourceKind,
} from '../../contracts';
import { githubRequestHeaders } from '../../githubRequestHeaders';
import { githubRepositoryCoords } from './githubRepositoryCoords';

/** GitHub lists no more files than this in a comparison, and does not say when it left some out. */
const FILES_LISTED = 300;

const comparisonSchema = z.object({
  total_commits: z.number().int().nonnegative(),
  merge_base_commit: z.object({ sha: gitObjectIdSchema }),
  commits: z.array(
    z.object({
      sha: gitObjectIdSchema,
      parents: z.array(z.object({ sha: gitObjectIdSchema })),
    }),
  ),
  files: z.array(z.object({ filename: z.string(), previous_filename: z.string().optional() })),
});

type Comparison = z.infer<typeof comparisonSchema>;

/** The branch's last commit: the one no other commit in the comparison builds on. */
const headOf = ({ commits, merge_base_commit }: Comparison) => {
  const parents = new Set(commits.flatMap((commit) => commit.parents.map(({ sha }) => sha)));
  return commits.find(({ sha }) => !parents.has(sha))?.sha ?? merge_base_commit.sha;
};

/**
 * What a merge would bring in: one row per file, as if each were written to the branch, and the
 * merge's input naming the commit that was read in place of the branch, which may move.
 */
export const fetchGithubMergeChanges = makeApiOperation({
  key: 'branches.merge.changes',
  idempotent: true,
  response: 'json',
  input: providerOperationInputSchema(
    ['githubOrganization', 'githubUser'],
    repositoryResourceKind,
    githubInputSchemas[githubOperationSchema.enum['branches.merge']],
  ),
  toRequest: ({ resource, input }) => ({
    path: 'repos/:owner/:repository/compare/:range',
    params: {
      ...githubRepositoryCoords(resource.metadata.fullName),
      range: `${input.base}...${input.head}`,
    },
    headers: githubRequestHeaders,
  }),
  parse: ({ body }, { input }) => {
    const comparison = comparisonSchema.parse(body);
    const { commits, files, total_commits } = comparison;
    if (files.length >= FILES_LISTED || commits.length < total_commits)
      throw new ApiError('comparison_incomplete', 409);
    const paths = files.flatMap(({ filename, previous_filename }) =>
      previous_filename ? [filename, previous_filename] : [filename],
    );
    return {
      rows: paths.map((path) => ({ branch: input.head, path })),
      input: { ...input, head: headOf(comparison) },
    };
  },
});

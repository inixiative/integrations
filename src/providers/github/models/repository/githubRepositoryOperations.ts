import { defineApiOperations } from '@inixiative/api-client/operation';
import { createGithubCommit } from './createGithubCommit';
import { createGithubPull } from './createGithubPull';
import { createGithubRef } from './createGithubRef';
import { fetchGithubBlob } from './fetchGithubBlob';
import { fetchGithubChecks } from './fetchGithubChecks';
import { fetchGithubCommit } from './fetchGithubCommit';
import { fetchGithubIssue } from './fetchGithubIssue';
import { fetchGithubIssueComments } from './fetchGithubIssueComments';
import { fetchGithubPull } from './fetchGithubPull';
import { fetchGithubPullCommits } from './fetchGithubPullCommits';
import { fetchGithubPullReviews } from './fetchGithubPullReviews';
import { fetchGithubPullReviewThreads } from './fetchGithubPullReviewThreads';
import { fetchGithubTree } from './fetchGithubTree';
import { mergeGithubBranch } from './mergeGithubBranch';
import { updateGithubBranch } from './updateGithubBranch';

export const githubRepositoryOperations = defineApiOperations({
  'commits.read': fetchGithubCommit,
  'trees.read': fetchGithubTree,
  'blobs.read': fetchGithubBlob,
  'checks.read': fetchGithubChecks,
  'pulls.read': fetchGithubPull,
  'pulls.commits.read': fetchGithubPullCommits,
  'pulls.reviews.read': fetchGithubPullReviews,
  'pulls.reviewThreads.read': fetchGithubPullReviewThreads,
  'issues.read': fetchGithubIssue,
  'issues.comments.read': fetchGithubIssueComments,
  'refs.create': createGithubRef,
  'commits.create': createGithubCommit,
  'branches.update': updateGithubBranch,
  'branches.merge': mergeGithubBranch,
  'pulls.create': createGithubPull,
});

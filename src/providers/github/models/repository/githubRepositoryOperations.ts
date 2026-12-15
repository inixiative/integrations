import { defineApiOperations } from '@inixiative/api-client/operation';
import { createGithubCommit } from './createGithubCommit';
import { createGithubPull } from './createGithubPull';
import { createGithubRef } from './createGithubRef';
import { createGithubTree } from './createGithubTree';
import { fetchGithubBlob } from './fetchGithubBlob';
import { fetchGithubCommit } from './fetchGithubCommit';
import { fetchGithubIssue } from './fetchGithubIssue';
import { fetchGithubIssueComments } from './fetchGithubIssueComments';
import { fetchGithubPull } from './fetchGithubPull';
import { fetchGithubPullCommits } from './fetchGithubPullCommits';
import { fetchGithubPullReviews } from './fetchGithubPullReviews';
import { fetchGithubPullReviewThreads } from './fetchGithubPullReviewThreads';
import { fetchGithubTree } from './fetchGithubTree';

export const githubRepositoryOperations = defineApiOperations({
  'commits.read': fetchGithubCommit,
  'trees.read': fetchGithubTree,
  'blobs.read': fetchGithubBlob,
  'pulls.read': fetchGithubPull,
  'pulls.commits.read': fetchGithubPullCommits,
  'pulls.reviews.read': fetchGithubPullReviews,
  'pulls.reviewThreads.read': fetchGithubPullReviewThreads,
  'issues.read': fetchGithubIssue,
  'issues.comments.read': fetchGithubIssueComments,
  'trees.create': createGithubTree,
  'commits.create': createGithubCommit,
  'refs.create': createGithubRef,
  'pulls.create': createGithubPull,
});

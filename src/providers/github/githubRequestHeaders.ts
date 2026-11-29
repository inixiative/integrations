import { githubApiVersion } from './githubApiVersion';

export const githubRequestHeaders = {
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': githubApiVersion,
  'User-Agent': 'inixiative-integrations',
};

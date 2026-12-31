import type { Provider } from '../contracts';
import { confluenceOperations } from '../providers/confluence/confluenceOperations';
import { discordOperations } from '../providers/discord/discordOperations';
import { driveOperations } from '../providers/drive/driveOperations';
import { githubOrganizationOperations } from '../providers/github/githubOrganizationOperations';
import { githubRepositoryOperations } from '../providers/github/models/repository/githubRepositoryOperations';
import { gmailOperations } from '../providers/gmail/gmailOperations';
import { jiraOperations } from '../providers/jira/jiraOperations';
import { linearOperations } from '../providers/linear/linearOperations';
import { notionOperations } from '../providers/notion/notionOperations';
import { slackOperations } from '../providers/slack/slackOperations';
import { teamsOperations } from '../providers/teams/teamsOperations';
import type { ProviderOperationSet } from './providerOperationSet';

export const providerOperations: Record<Provider, ProviderOperationSet> = {
  slack: slackOperations,
  discord: discordOperations,
  teams: teamsOperations,
  linear: linearOperations,
  notion: notionOperations,
  jira: jiraOperations,
  gmail: gmailOperations,
  drive: driveOperations,
  confluence: confluenceOperations,
  githubOrganization: githubOrganizationOperations,
  githubUser: githubRepositoryOperations,
  anthropic: {},
  openai: {},
  geminiApi: {},
  xai: {},
  litellm: {},
  archive: {},
  foundry: {},
  kcp: {},
  oracle: {},
  chorus: {},
  railway: {},
  render: {},
  claude: {},
  codex: {},
  gemini: {},
  grok: {},
  muse: {},
};

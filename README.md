# Atlassian plugins for Switchboard

Jira, Confluence and Bitbucket integrations for [Switchboard](https://github.com/tader/switchboard). Node 24+ is required. There are no npm dependencies.

| Plugin | Services | Authentication |
|---|---|---|
| `atlassian` | Jira and Confluence | Cloud OAuth, Cloud email/API token, Data Center personal access token |
| `bitbucket` | Bitbucket repositories, pull requests and Cloud pipelines | Cloud OAuth, Cloud email/API token, Data Center personal access token |

Both plugins require Switchboard with isolated connection profiles. Switchboard handles the OAuth and API key exchange. Each folder is independently installable and contains its own code, icons, type declarations and setup guide. Switchboard supplies the HTTP proxy, credential encryption, token refresh, audit logging and API discovery.

## Install

Enter `tader/switchboard-plugin-atlassian` in **Plugins → Install from GitHub** to install both plugins. To install one, use its folder URL, for example `https://github.com/tader/switchboard-plugin-atlassian/tree/main/plugins/bitbucket`.

For local development, copy the complete `plugins/atlassian` and `plugins/bitbucket` directories into `<Switchboard data>/plugins/`, then reload or restart Switchboard. Use real directories; Switchboard copies each plugin into an isolated runtime directory. No repository-root files are required at runtime.

## Existing connections

Back up the instance with its encryption key. Review the installation permissions, then follow Switchboard’s offline host credential migration guide. Use the original service and method IDs with the same site, context path and cloud account. Enter the complete existing API base URL as the reviewed target. Keep the original encrypted credentials and named credential links. Profiles scope the new method IDs to the approved source and destination rules. A new sign-in may be necessary if the account cannot be migrated safely.

## Connect

See the [Jira and Confluence guide](plugins/atlassian/docs/setup.md) and [Bitbucket guide](plugins/bitbucket/docs/setup.md). Cloud API discovery uses Atlassian's published specifications. Data Center uses direct HTTP calls; Cloud specifications are disabled there because the APIs differ.

## Development

```sh
npm run check
npm test
SWITCHBOARD_ROOT=../switchboard npm run integration
SWITCHBOARD_ROOT=../switchboard node scripts/output-preview-integration.js
SWITCHBOARD_ROOT=../switchboard npm run integration:jira-search-output
SWITCHBOARD_CORE=../switchboard node scripts/upgrade.mjs
```

Tests use copied plugins, fixture HTTP responses and snapshots of the actual Switchboard authentication helpers. The optional integration check requires Switchboard's installed dependencies and uses its actual plugin manager and GitHub installer with a temporary database and local archive. It verifies installation, migration, restart and individual-folder installs without accessing a running instance or contacting Atlassian.

The upgrade script reads the previous releases from local Git history, signs in with synthetic credentials and checks retained encrypted values, shared credential links, authorization, refresh and new sign-ins. Output tests require the native preview store built in the core checkout.

## Releases

Release-please opens version and changelog pull requests from Conventional Commits. Merge the release PR to publish its tag and GitHub release. Plugin manifests are updated with their package versions. Family repositories maintain an independent version for each plugin.

## Reusable credentials

With Switchboard's reusable-credentials support and updated API-key helper, Jira and Confluence API-token/PAT connections can reference one named credential. Select **Manage credentials** on a connection to promote its stored secret, then select that credential for the other connection. The secret never needs to be retrieved or pasted again.

Rotation updates all linked connections together. Deleting one connection does not revoke the shared credential. Destination approval is explicit, and changes to configured destinations require relinking. API-token bundles retain both the email and token; PAT bundles retain the bearer token. OAuth sign-in stays independent until its provider-specific request policy supports safe reuse.

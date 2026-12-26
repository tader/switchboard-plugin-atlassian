---
title: Connecting Bitbucket
services: [bitbucket]
---

# Connecting Bitbucket

Choose **Bitbucket** in **Connections → Add connection**.

## Cloud API token

Choose **Cloud API token**, enter your Atlassian email and a scoped Bitbucket API token. Include `read:user:bitbucket` for account validation, plus the permissions needed by your calls. For read-only repository/PR access add `read:repository:bitbucket` and `read:pullrequest:bitbucket`; add `read:pipeline:bitbucket` to read pipelines. Write permissions must be selected separately. See [Atlassian's authentication reference](https://developer.atlassian.com/cloud/bitbucket/rest/intro/).

## Cloud OAuth

An administrator creates a Bitbucket workspace OAuth consumer and registers `{{callbackUrl}}`. Enter its key and secret in **Plugins → Bitbucket → Settings**. Select Account read for account validation and the repository, pull-request or pipeline permissions required by users. Bitbucket permissions are configured on the consumer. Choose **Sign in with Bitbucket** and complete consent. Switchboard refreshes tokens using the built-in OAuth helper.

Cloud requests use `https://api.bitbucket.org/2.0`. For example, request `/repositories/{workspace}/{repo_slug}/pullrequests` or `/repositories/{workspace}/{repo_slug}/pipelines/`. Follow the returned pagination links. Switchboard exposes the published Cloud API specification. API host permissions are restricted to `api.bitbucket.org`.

Cloud discovery supports optional `pagelen` (integer, 10–100) and `page`
(integer) query parameters on paginated GET operations, including recognized
collection routes where the published specification omits pagination. Inspect
`get_operation` before using `call_operation`, and follow returned pagination
links. Detail and action routes do not gain pagination parameters unless their
response schema describes pagination. Existing provider parameter definitions
are preserved.

With activity previews enabled on a compatible Switchboard host, an audited, query-free `GET https://api.bitbucket.org/2.0/user` with Cloud OAuth or an API token can retain only the response's top-level resource `type` string, up to 32 UTF-8 bytes. Account details, other Bitbucket routes, Data Center personal access tokens have no preview. Jira and Confluence use the instance’s normal redacted activity retention policy. See the [Bitbucket Cloud user schema](https://developer.atlassian.com/cloud/bitbucket/rest/api-group-users/#api-user-get).

## Data Center and Server

Choose **Data Center personal access token**, enter the server URL (including any context path), a personal HTTP token with repository read permission and an optional account label. Validation reads one page of the authenticated pull-request inbox. It does not infer your identity from public user records, so the account label is user-supplied rather than a verified user name. Repository/project automation tokens are not supported by this personal-token method.

Use paths such as `/rest/api/1.0/projects` and `/rest/api/1.0/projects/{projectKey}/repos/{repositorySlug}/pull-requests`. The Cloud API description is disabled for these connections. See the [Data Center REST reference](https://developer.atlassian.com/server/bitbucket/rest/).

## Approving access and upgrading

Use a Switchboard version with isolated connection profiles. For Cloud only, clear both optional network permissions. Switchboard handles credentials and API requests. The isolated plugin reads the account check results. Browser sign-in opens the provider’s consent screen.

To use Data Center, an administrator can enter up to 16 public HTTPS origins in **Approved HTTPS servers**. Leave out paths and trailing slashes. Choose the **approved servers** method when connecting and include your context path if needed. The separate **internet** and **local** grants allow a user to select another server in the chosen zone. Local HTTP sends credentials in plain text. Prefer HTTPS.

Before upgrading, back up your instance and encryption key. Keep existing connections and named credentials. The administrator must approve the new permissions and review each legacy connection for offline migration with the same destination. Preserve any named credential link by including its ID in the review. Unmigrated accounts require a new connection. Check the client settings before signing in again.

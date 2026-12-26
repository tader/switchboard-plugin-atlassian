---
title: Connecting Jira and Confluence
services: [jira, confluence]
---

# Connecting Jira and Confluence

Choose Jira or Confluence in **Connections → Add connection**.

See [Calling Jira and Confluence APIs](api-usage.md) for discovery, current-account
lookup and request routing.

## Cloud API token

Choose **Cloud API token**, enter your Atlassian email address, API token and site. The site accepts `yourteam`, `yourteam.atlassian.net` or a full site URL. Create the token at [Atlassian account security](https://id.atlassian.com/manage-profile/security/api-tokens). This retained method calls your site directly; tokens requiring a scoped API gateway URL are not supported by this method. Authentication checks your current account before storing the connection.

## Sign in with Atlassian

An administrator must create an [Atlassian OAuth 2.0 (3LO) app](https://developer.atlassian.com/console/myapps/), register `{{callbackUrl}}` as its callback URL, and configure its client ID and secret in **Plugins → Atlassian → Settings**. Configure Jira/Confluence permissions in the app to match the selected method's advanced **Scopes** field.

Choose **Sign in with Atlassian** and complete consent. If your account has several sites, supply the desired site; otherwise the first accessible site is selected. Switchboard stores and refreshes OAuth credentials using its built-in OAuth helper.

## Data Center and Server

Choose **Data Center personal access token**, enter the server URL (including a context path if used) and a token created in your profile. Switchboard validates it against the product's current-user endpoint. Use direct REST paths appropriate to your server version; the Cloud API description is not attached to these connections.

## Approving access and upgrading

Use a Switchboard version with isolated connection profiles. For Cloud only, clear both optional network permissions. Switchboard handles credentials and API requests. The isolated plugin reads the account check results. Browser sign-in opens the provider’s consent screen.

To use Data Center, an administrator can enter up to 16 public HTTPS origins in **Approved HTTPS servers**. Leave out paths and trailing slashes. Choose the **approved servers** method when connecting and include your context path if needed. The separate **internet** and **local** grants allow a user to select another server in the chosen zone. Local HTTP sends credentials in plain text. Prefer HTTPS.

Before upgrading, back up your instance and encryption key. Keep existing connections and named credentials. The administrator must approve the new permissions and review each legacy connection for offline migration with the same destination. Preserve any named credential link by including its ID in the review. Unmigrated accounts require a new connection. Check the client settings before signing in again.

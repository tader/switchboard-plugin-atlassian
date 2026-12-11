---
title: Calling Jira and Confluence APIs
services: [jira, confluence]
---

# Calling Jira and Confluence APIs

Select the connection with `list_connections`, find an operation with
`search_operations`, and inspect its parameters and request example with
`get_operation` before using `call_operation`.

Cloud discovery loads the published Jira REST v3 or Confluence REST v2
specification. These specifications are fetched at runtime, rather than bundled
with the plugin. An operation missing from discovery does not establish that the
service lacks that API. Use raw `call` for an API documented by the provider but
absent from discovery, with the method, path and body required by that API.

## Jira Cloud

To look up the current account, use raw `call` with
`GET /rest/api/3/myself`. The plugin also uses this endpoint to validate Cloud
API-token connections. Use the returned `accountId` when an operation asks for
the current account's ID.

For issue creation, editing and comments, inspect the discovered operation's
request example and description. After creating or editing an issue, read it
back when the task depends on the stored description or other field values.

Behaviour observed in practice:

- `assignee` takes `{"accountId": "<accountId>"}` with a literal account ID.
  `"me"` and bare strings are rejected; get your own ID from `/rest/api/3/myself`.
- Comments: the operation is `addComment`
  (`POST /rest/api/3/issue/{issueIdOrKey}/comment`, body `{"body": <ADF document>}`).
  Search for `comment`, not a task phrase.
- Some projects apply a description template when an issue is created. Read the
  issue back and update the description if it was replaced.
- Atlassian Document Format (ADF): keep documents flat. A blockquote inside a
  blockquote is rejected. Paragraphs separated by `hardBreak` nodes work reliably:

  ```json
  {"type": "doc", "version": 1, "content": [
    {"type": "paragraph", "content": [
      {"type": "text", "text": "First line"}, {"type": "hardBreak"},
      {"type": "text", "text": "Second line"}]}]}
  ```

- Sprints are not on the issue create screen. Create the issue, then use
  `agileMoveIssuesToSprint` with `sprintId` and body `{"issues": ["ISSUE-1"]}`.
  Cloud discovery includes the `agile` tag: search for `board`, `sprint` or
  `backlog` to list boards, list a board's sprints (optionally filtered by
  `state`), get a sprint, get its issues, or move issues to a sprint or backlog.
  List operations expose `startAt` and `maxResults`. Issue moves accept up to
  50 issue IDs or keys per call.

Jira Cloud connections have no plugin host restriction that distinguishes
`/rest/api/3` from `/rest/agile/1.0`: both use the same connection base URL and
allowed host. Agile operations and raw calls still need the endpoint's required
permissions and body.

## Confluence Cloud

Discovery uses the Confluence v2 specification. For page operations, inspect the
discovered request example before writing. Retain the current page response when
preparing an update so that you can supply the values the operation requires.
APIs outside the v2 specification require raw `call` if absent from discovery.

Behaviour observed in practice:

- Use v2 (`/wiki/api/v2/pages/{id}`) to read, create and update pages. CQL search
  is only in v1: raw `call` `GET /wiki/rest/api/search` with `cql` in `query`.
- A page update (`PUT /wiki/api/v2/pages/{id}`) needs the full page: `id`,
  `status`, `title`, `body` and `version.number` set to the current number plus 1.
- Folder IDs return 404 on `/wiki/api/v2/pages/{id}`. Use a page ID as `parentId`.
- If every call fails, including `GET /wiki/api/v2/spaces` (404) or v1 with
  403 "Current user not permitted to use Confluence", the connection or the
  account's product access is the problem, not the request. Stop after that one
  diagnostic call and tell the user.

## Routing and Data Center

Cloud OAuth calls use the connection's gateway base URL, which includes the
product and authorized site ID. Cloud API-token calls use the configured site
directly. Keep requests on that connection's allowed host.

Data Center and Server personal-access-token connections have no Cloud OpenAPI
discovery. Use raw `call` with the REST paths and payloads documented for the
installed server version. The configured server base URL retains its context
path.

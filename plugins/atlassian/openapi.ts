/** Objects bypass core's URL cache; keep a shared 24-hour document and coalesce loads.
 * Returning the URL on failure preserves core's disk-cache and error handling. */
export function specLoader(url: string, transform: (doc: any) => object) {
  let cached: { doc: object; at: number } | undefined;
  let pending: Promise<object | string> | undefined;
  return (): Promise<object | string> => {
    if (cached && Date.now() - cached.at < 24 * 3600_000) return Promise.resolve(cached.doc);
    if (!pending) pending = (async () => {
      try {
        const response = await fetch(url, {
          headers: { accept: 'application/json', 'user-agent': 'switchboard' },
          signal: AbortSignal.timeout(60_000),
        });
        if (!response.ok) return url;
        const source = await response.json();
        if (!source || typeof source.paths !== 'object' || !source.paths) return url;
        const doc = transform(source);
        cached = { doc, at: Date.now() };
        return doc;
      } catch { return url; }
    })().finally(() => { pending = undefined; });
    return pending;
  };
}

const query = (name: string, type = 'integer', description?: string) => ({
  name, in: 'query', required: false, description, schema: { type },
});
const paging = [query('startAt'), query('maxResults')];
const id = (name: string) => ({ name, in: 'path', required: true, schema: { type: 'integer' } });
const issues = {
  required: true,
  content: { 'application/json': { schema: {
    type: 'object', required: ['issues'],
    properties: { issues: { type: 'array', items: { type: 'string' }, maxItems: 50 } },
  }, example: { issues: ['ISSUE-1'] } } },
};

/** Full REST paths share the connection root, including the OAuth gateway prefix. */
export function withJiraAgile(source: any): object {
  const doc = structuredClone(source);
  // Core reads only the document server, not path/operation server overrides.
  doc.servers = [{ url: '/' }];
  const paths = doc.paths;
  const used = new Set(Object.values<any>(paths).flatMap(item =>
    Object.values<any>(item).map(op => op?.operationId).filter(Boolean)));
  const add = (path: string, method: string, operationId: string, summary: string,
    parameters: object[], requestBody?: object) => {
    const item = paths[path] ??= {};
    if (item[method]) return;
    let unique = operationId;
    for (let suffix = 2; used.has(unique); suffix++) unique = `${operationId}${suffix}`;
    used.add(unique);
    item[method] = structuredClone({
      operationId: unique, tags: ['agile'], summary, parameters,
      ...(requestBody ? { requestBody } : {}),
      responses: { [requestBody ? '204' : '200']: { description: requestBody ? 'Issues moved.' : summary } },
    });
  };
  add('/rest/agile/1.0/board', 'get', 'agileGetAllBoards', 'List agile boards',
    [...paging, query('type', 'string'), query('name', 'string'), query('projectKeyOrId', 'string')]);
  add('/rest/agile/1.0/board/{boardId}/sprint', 'get', 'agileGetAllSprints', 'List sprints for a board',
    [id('boardId'), ...paging, query('state', 'string', 'Comma-separated sprint states: future, active, closed.')]);
  add('/rest/agile/1.0/sprint/{sprintId}', 'get', 'agileGetSprint', 'Get a sprint', [id('sprintId')]);
  add('/rest/agile/1.0/sprint/{sprintId}/issue', 'post', 'agileMoveIssuesToSprint', 'Move issues to a sprint', [id('sprintId')], issues);
  add('/rest/agile/1.0/sprint/{sprintId}/issue', 'get', 'agileGetIssuesForSprint', 'Get issues in a sprint',
    [id('sprintId'), ...paging, query('jql', 'string'), query('validateQuery', 'boolean'), query('fields', 'string'), query('expand', 'string')]);
  add('/rest/agile/1.0/backlog/issue', 'post', 'agileMoveIssuesToBacklog', 'Move issues to the backlog', [], issues);
  if (!doc.tags?.some((tag: any) => tag.name === 'agile'))
    doc.tags = [...(doc.tags ?? []), { name: 'agile', description: 'Boards, sprints and backlog issues.' }];
  return doc;
}

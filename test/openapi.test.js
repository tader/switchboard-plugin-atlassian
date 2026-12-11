import assert from 'node:assert/strict';
import test from 'node:test';
import { specLoader as jiraLoader, withJiraAgile } from '../plugins/atlassian/openapi.ts';
import { specLoader as bitbucketLoader, withBitbucketPaging } from '../plugins/bitbucket/openapi.ts';

const spec = paths => ({ openapi: '3.0.0', info: { title: 'Synthetic API', version: '1' }, paths });

test('agile fragment exposes six operations, paging, filters and issue bodies', () => {
  const source = spec({ '/rest/api/3/issue': { get: { operationId: 'getIssue' } } });
  const original = structuredClone(source);
  const doc = withJiraAgile(source);
  assert.deepEqual(source, original);
  assert.deepEqual(doc.paths['/rest/api/3/issue'], source.paths['/rest/api/3/issue']);
  const operations = Object.entries(doc.paths).flatMap(([path, item]) =>
    Object.entries(item).map(([method, op]) => ({ path, method, ...op })));
  const agile = operations.filter(op => op.tags?.includes('agile'));
  assert.equal(agile.length, 6);
  assert.deepEqual(agile.map(op => op.operationId), [
    'agileGetAllBoards', 'agileGetAllSprints', 'agileGetSprint',
    'agileMoveIssuesToSprint', 'agileGetIssuesForSprint', 'agileMoveIssuesToBacklog',
  ]);
  for (const op of agile) {
    assert.match(op.summary, /board|sprint|backlog/);
    assert.match(op.path, /^\/rest\/agile\/1\.0\//);
    for (const name of op.path.matchAll(/\{(\w+)\}/g)) {
      assert.ok(op.parameters.some(p => p.name === name[1] && p.in === 'path' && p.required && p.schema.type === 'integer'));
    }
    if (/List|Get issues/.test(op.summary)) {
      for (const name of ['startAt', 'maxResults'])
        assert.ok(op.parameters.some(p => p.name === name && p.in === 'query' && p.schema.type === 'integer'));
    }
    if (op.method === 'post') {
      const body = op.requestBody.content['application/json'];
      assert.ok(op.requestBody.required);
      assert.deepEqual(body.schema.required, ['issues']);
      assert.deepEqual(body.schema.properties.issues, { type: 'array', items: { type: 'string' }, maxItems: 50 });
      assert.deepEqual(body.example, { issues: ['ISSUE-1'] });
    }
  }
  assert.ok(agile[1].parameters.some(p => p.name === 'state' && /active/.test(p.description)));
  assert.deepEqual(withJiraAgile(doc), doc);
});

test('agile preserves existing operations and avoids operationId collisions', () => {
  const existing = { operationId: 'publishedBoard', summary: 'Published operation' };
  const doc = withJiraAgile(spec({
    '/rest/agile/1.0/board': { get: existing, parameters: [] },
    '/rest/api/3/synthetic': { get: { operationId: 'agileGetSprint' } },
  }));
  assert.deepEqual(doc.paths['/rest/agile/1.0/board'].get, existing);
  assert.equal(doc.paths['/rest/agile/1.0/sprint/{sprintId}'].get.operationId, 'agileGetSprint2');
});

const pageResponse = schema => ({ responses: { 200: { content: { 'application/json': { schema } } } } });
const hasPaging = op => ['pagelen', 'page'].every(name => op.parameters?.some(p => p.name === name));

test('Bitbucket detects response refs, composed schemas and known collections conservatively', () => {
  const source = spec({
    '/synthetic': { get: pageResponse({ $ref: '#/components/schemas/Page' }), post: {} },
    '/next-only': { get: pageResponse({ properties: { next: { type: 'string' } } }) },
    '/repositories/{workspace}': { get: {} },
    '/repositories/{workspace}/{repo_slug}/pipelines/': { get: {} },
    '/repositories/{workspace}/{repo_slug}/refs/branches': { get: {} },
    '/repositories/{workspace}/{repo_slug}': { get: {} },
    '/repositories/{workspace}/{repo_slug}/pullrequests/{id}': { get: {} },
    '/repositories/{workspace}/{repo_slug}/src/{rev}/{path}': { get: {} },
    '/action': { post: pageResponse({ properties: { values: {} } }) },
    '/error-only': { get: { responses: { 400: { content: { 'application/json': { schema: { properties: { values: {} } } } } } } } },
    '/recursive': { get: pageResponse({ $ref: '#/components/schemas/Cycle' }) },
    '/external': { get: pageResponse({ $ref: 'https://api.bitbucket.org/schema' }) },
  });
  source.components = { schemas: {
    Page: { allOf: [{ type: 'object' }, { properties: { values: { type: 'array', items: {} } } }] },
    Cycle: { allOf: [{ $ref: '#/components/schemas/Cycle' }] },
  } };
  const original = structuredClone(source);
  const doc = withBitbucketPaging(source);
  assert.deepEqual(source, original);
  for (const path of ['/synthetic', '/next-only', '/repositories/{workspace}', '/repositories/{workspace}/{repo_slug}/pipelines/', '/repositories/{workspace}/{repo_slug}/refs/branches']) {
    assert.ok(hasPaging(doc.paths[path].get), path);
    assert.deepEqual(doc.paths[path].get.parameters[0].schema, { type: 'integer', minimum: 10, maximum: 100 });
    assert.equal(doc.paths[path].get.parameters[0].required, false);
  }
  for (const path of ['/repositories/{workspace}/{repo_slug}', '/repositories/{workspace}/{repo_slug}/pullrequests/{id}', '/repositories/{workspace}/{repo_slug}/src/{rev}/{path}', '/error-only', '/recursive', '/external'])
    assert.equal(doc.paths[path].get.parameters, undefined, path);
  assert.equal(doc.paths['/action'].post.parameters, undefined);
  assert.equal(doc.paths['/synthetic'].post.parameters, undefined);
  assert.deepEqual(withBitbucketPaging(doc), doc);
});

test('Bitbucket preserves shared/referenced and operation pagination definitions', () => {
  const source = spec({ '/repositories/{workspace}': {
    parameters: [{ $ref: '#/components/parameters/Length' }],
    get: { parameters: [{ name: 'page', in: 'query', required: true, schema: { type: 'string' } }] },
  } });
  source.components = { parameters: { Length: { name: 'pagelen', in: 'query', schema: { type: 'integer', maximum: 50 } } } };
  assert.deepEqual(withBitbucketPaging(source), source);
  const partial = spec({ '/repositories/{workspace}': {
    parameters: [{ name: 'pagelen', in: 'header' }],
    get: { parameters: [{ name: 'page', in: 'query', schema: { type: 'integer', minimum: 1 } }] },
  } });
  const parameters = withBitbucketPaging(partial).paths['/repositories/{workspace}'].get.parameters;
  assert.equal(parameters.length, 2);
  assert.deepEqual(parameters[0], partial.paths['/repositories/{workspace}'].get.parameters[0]);
  assert.equal(parameters[1].name, 'pagelen');
  assert.equal(parameters[1].in, 'query');
  const swagger = { swagger: '2.0', paths: { '/list': { get: { responses: { 200: { schema: { properties: { values: {} } } } } } } } };
  assert.deepEqual(withBitbucketPaging(swagger).paths['/list'].get.parameters[0], {
    name: 'pagelen', in: 'query', required: false, description: 'Number of results per page (10–100).', type: 'integer', minimum: 10, maximum: 100,
  });
});

for (const [name, loader, transform] of [['Jira', jiraLoader, withJiraAgile], ['Bitbucket', bitbucketLoader, withBitbucketPaging]]) {
  test(`${name} loader coalesces, caches for 24 hours, and retries failures via the original URL`, async t => {
    const url = 'https://api.bitbucket.org/synthetic-spec';
    let now = 0;
    let requests = 0;
    let failure;
    t.mock.method(Date, 'now', () => now);
    t.mock.method(globalThis, 'fetch', async (input, options) => {
      requests++;
      assert.equal(input, url);
      assert.ok(options.signal instanceof AbortSignal);
      assert.equal(options.headers.authorization, undefined);
      if (failure === 'network') throw new Error('Synthetic transport failure');
      if (failure === 'http') return new Response('', { status: 503 });
      if (failure === 'json') return new Response('invalid');
      return Response.json(failure === 'shape' ? {} : spec({}));
    });
    const load = loader(url, transform);
    const [first, second] = await Promise.all([load(), load()]);
    assert.strictEqual(first, second);
    assert.equal(requests, 1);
    now += 24 * 3600_000 - 1;
    assert.strictEqual(await load(), first);
    assert.equal(requests, 1);
    now++;
    assert.notStrictEqual(await load(), first);
    assert.equal(requests, 2);
    for (failure of ['network', 'http', 'json', 'shape']) {
      const retry = loader(url, transform);
      assert.equal(await retry(), url);
      failure = undefined;
      assert.equal(typeof await retry(), 'object');
    }
  });
}

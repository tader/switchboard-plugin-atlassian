import { registerProfiles } from './fixtures.js';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const source = path.resolve(process.env.SWITCHBOARD_ROOT ?? path.resolve(import.meta.dirname, '../../switchboard'));
const load = file => import(pathToFileURL(path.join(source, file)).href);
const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'atlassian-jira-search-output-'));
const dataDir = path.join(temporary, 'data');
const previewRoot = path.join(temporary, 'outputs');
const instance = 'jira-search-output-fixture';
const originalFetch = globalThis.fetch;
const secret = 'synthetic-jira-api-token-fixture';
const username = 'jira-fixture@example.invalid';
const authorization = `Basic ${Buffer.from(`${username}:${secret}`).toString('base64')}`;
const site = 'https://fixture.atlassian.net';
const searchPath = '/rest/api/3/search/jql';
const target = `${site}${searchPath}?maxResults=50&fields=summary&fields=labels&expand=names`;
const summary = '  Synthetic issue\twith whitespace\npreserved  ';
const requestBody = JSON.stringify({
  jql: 'project = SYNTHETIC ORDER BY created DESC',
  fields: ['summary', 'labels', 'components', 'customfield_12345'],
  maxResults: 50,
});
const upstream = {
  issues: [{
    id: '10001',
    key: 'SYNTHETIC-1',
    fields: {
      summary,
      labels: ['regression', 'nested value'],
      components: [{ name: 'Synthetic component', metadata: { sequence: [1, { enabled: true, tags: ['one', 'two words'] }] } }],
      customfield_12345: [{ label: 'outer', values: [['inner', 'deep'], { notes: ['synthetic'] }] }],
      description: 'Synthetic Jira description payload. '.repeat(2_000),
    },
  }],
  startAt: 0,
  maxResults: 50,
  credentialEcho: authorization,
  access_token: secret,
  account: {
    apiToken: secret,
    details: { clientSecret: secret, authorization: `Bearer ${secret}` },
  },
};
const responseBody = JSON.stringify(upstream, null, 2);
const caller = { source: 'proxy', tokenId: null, tokenName: null, ip: null, userAgent: null };
let plugins, database;

try {
  Object.assign(process.env, {
    SWITCHBOARD_DATA_DIR: dataDir,
    SWITCHBOARD_WATCH_PLUGINS: 'false',
    SWITCHBOARD_ACTIVITY_PREVIEW_ROOT: previewRoot,
    SWITCHBOARD_ACTIVITY_PREVIEW_RESTORE_SAFE: '1',
    SWITCHBOARD_ACTIVITY_PREVIEW_INSTANCE: instance,
    SWITCHBOARD_ACTIVITY_PREVIEW_EPOCH: 'jira-search-fixture-epoch',
  });
  await fs.cp(new URL('../plugins/', import.meta.url), path.join(dataDir, 'plugins'), { recursive: true });

  const db = await load('server/db.ts');
  db.initDb();
  database = db.db;
  const { initKey, encrypt } = await load('server/crypto.ts');
  initKey();
  const { config } = await load('server/config.ts');
  const { openPreviewStore } = await load('shared/activity-preview-store.ts');
  openPreviewStore(previewRoot, [dataDir], instance);
  config.previewStoreId = JSON.parse(await fs.readFile(path.join(previewRoot, 'store.json'), 'utf8')).storeId;
  const output = await load('server/activity-output.ts');
  output.initOutputStore();
  output.setOutputRetention(4);
  assert.ok(Buffer.byteLength(responseBody) > output.OUTPUT_LIMIT);
  assert.ok(Buffer.byteLength(responseBody) < output.OUTPUT_INPUT_LIMIT);
  plugins = (await load('server/plugins/manager.ts')).plugins;
  const bind = await registerProfiles(load, dataDir, plugins);

  const { createUser, createToken } = await load('server/users.ts');
  const { execute } = await load('server/proxy.ts');
  const owner = createUser('jira-search-output-owner', 'admin');
  const other = createUser('jira-search-output-other', 'admin');
  const connectionId = 'jira-search-output-api-token';
  const now = Date.now();
  db.run(
    'INSERT INTO connections(id,user_id,service_id,method_id,name,config_enc,credentials_enc,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)',
    connectionId,
    owner.id,
    'jira',
    bind('jira','api-token',{ site }).id,
    connectionId,
    encrypt(bind('jira','api-token',{ site }).values),
    encrypt({ username, password: secret }),
    now,
    now,
  );

  let requests = 0;
  globalThis.fetch = async (input, init) => {
    requests++;
    assert.equal(String(input), target);
    assert.equal(init.method, 'POST');
    assert.equal(new Headers(init.headers).get('authorization'), authorization);
    assert.equal(new Headers(init.headers).get('content-type'), 'application/json');
    assert.equal(String(init.body), requestBody);
    return new Response(responseBody, {
      status: 200,
      headers: { 'content-type': 'application/json; charset=utf-8', 'x-fixture': 'jira-search' },
    });
  };

  const { response, auditId } = await execute(owner, connectionId, {
    method: 'POST',
    url: `${searchPath}?maxResults=50`,
    query: [['fields', 'summary'], ['fields', 'labels'], ['expand', 'names']],
    headers: [['content-type', 'application/json']],
    body: requestBody,
  }, undefined, caller);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('x-fixture'), 'jira-search');
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), Buffer.from(responseBody));
  assert.equal(requests, 1);
  assert.ok(auditId);

  const captured = output.readOutput(owner.id, auditId, true);
  assert.equal(captured.state, 'retained');
  const preview = captured.preview;
  assert.ok(preview && typeof preview === 'object');
  assert.equal(preview.issues[0].fields.summary, summary);
  assert.deepEqual(preview.issues[0].fields.labels, upstream.issues[0].fields.labels);
  assert.deepEqual(preview.issues[0].fields.components, upstream.issues[0].fields.components);
  assert.deepEqual(preview.issues[0].fields.customfield_12345, upstream.issues[0].fields.customfield_12345);
  assert.ok(preview.issues[0].fields.description.startsWith('Synthetic Jira description payload.'));
  assert.ok(preview.issues[0].fields.description.endsWith('[Truncated]'));
  assert.equal(captured.truncated, true);
  const serializedPreview = JSON.stringify(preview);
  assert.ok(Buffer.byteLength(serializedPreview) <= output.OUTPUT_LIMIT);
  assert.ok(!serializedPreview.includes(secret), 'credential value leaked into the preview');
  assert.ok(!serializedPreview.includes(authorization), 'credential echo leaked into the preview');
  assert.throws(() => output.readOutput(other.id, auditId, true), { status: 404 });

  const { api } = await load('server/routes/connections.ts');
  api.onError((error, context) => context.json({ error: error.message }, error.status ?? 500));
  const ownerToken = createToken(owner.id, 'Jira output owner fixture token', null);
  const otherToken = createToken(other.id, 'Jira output other fixture token', null);
  const ownerResponse = await api.request(`/audit/${auditId}/output`, {
    headers: { authorization: `Bearer ${ownerToken.secret}` },
  });
  assert.equal(ownerResponse.status, 200);
  assert.deepEqual((await ownerResponse.json()).preview, preview);
  const otherResponse = await api.request(`/audit/${auditId}/output`, {
    headers: { authorization: `Bearer ${otherToken.secret}` },
  });
  assert.equal(otherResponse.status, 404);

  console.log('Jira POST search output integration passed.');
} finally {
  globalThis.fetch = originalFetch;
  await plugins?.stop();
  database?.close();
  await fs.rm(temporary, { recursive: true, force: true });
}

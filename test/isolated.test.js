import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import atlassian from '../plugins/atlassian/isolated.ts';
import bitbucket from '../plugins/bitbucket/isolated.ts';

for (const id of ['atlassian','bitbucket']) test(id+' uses reviewed host connections',()=>{
  const manifest=JSON.parse(readFileSync(new URL('../plugins/'+id+'/plugin.json',import.meta.url)));
  assert.equal(manifest.main,'isolated.ts');
  assert.equal(manifest.dependencies,undefined);
  assert.deepEqual(manifest.permissions.optional.map(o=>o.grants[0].type),['network.connect','network.local']);
  for (const {profile,origin} of manifest.permissions.required[0].rules) {
    assert.equal(origin==='https://tenant.invalid',profile.id==='pat');
    assert.ok(profile.checks.length);
  }
});
test('account selection uses the authorized cloud site and refuses unknown sites',()=>{
  const args={action:'account',method:'oauth',site:'two',profiles:[[
    {id:'a',url:'https://one.atlassian.net'},{id:'b',url:'https://two.atlassian.net'}],{account_id:'abc'}]};
  assert.equal(atlassian({},args).account.id,'abc@b');
  assert.throws(()=>atlassian({},{...args,site:'missing'}));
});
test('server account labels rely on an authenticated inbox',()=>{
  const args={action:'account',method:'pat',origin:'https://host.example.org',label:'Test',profiles:[{values:[]}]};
  assert.deepEqual(bitbucket({},args),{account:{label:'Test (host.example.org)'}});
  assert.throws(()=>bitbucket({},{...args,profiles:[{}]}));
});
test('reference overlays only add missing agile operations and paging fields',()=>{
  const jira=atlassian({},{action:'reference',service:'jira',doc:{paths:{'/rest/agile/1.0/board':{get:{}}}}});
  assert.equal(jira.add.paths['/rest/agile/1.0/board'],undefined);
  assert.ok(jira.add.paths['/rest/agile/1.0/backlog/issue'].post);
  const pages=bitbucket({},{action:'reference',doc:{paths:{'/workspaces':{get:{parameters:[{name:'page',in:'query'}]}}}}});
  assert.deepEqual(pages.append[0].parameters.map(p=>p.name),['pagelen']);
});

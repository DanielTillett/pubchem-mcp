import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const client = new Client({ name: 'test', version: '1' });
before(async () => {
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: ['--import', './fixtures/api.js', 'build/index.js'],
  }));
  const { tools } = await client.listTools();
  assert.ok(tools.some(tool => tool.name === 'pubchem'));
});
after(() => client.close());

async function call(method, params) {
  const result = await client.callTool({ name: 'pubchem', arguments: { method, ...params } });
  assert.ok(!result.isError, result.content[0].text);
  return JSON.parse(result.content[0].text);
}

test('returns assay metadata through both interfaces', async () => {
  const data = await call('get_assay_info', { aid: 1 });
  assert.equal(data.PC_AssayContainer[0].assay.aid, 1);
  const resource = await client.readResource({ uri: 'pubchem://bioassay/1' });
  assert.deepEqual(JSON.parse(resource.contents[0].text), data);
});

test('posts form-encoded SMILES with separate search options', async () => {
  const data = await call('search_similar_compounds', { smiles: 'CCO', threshold: 0, max_records: 2 });
  assert.deepEqual(data.params, { Threshold: 0, MaxRecords: 2 });
  const resource = await client.readResource({ uri: 'pubchem://similarity/CCO' });
  assert.deepEqual(JSON.parse(resource.contents[0].text).params, { Threshold: 90, MaxRecords: 100 });
});

test('distinguishes absent, pending and invalid search results', async () => {
  const empty = await call('search_compounds', { query: 'missing' });
  assert.equal(empty.message, 'No compounds found');
  await assert.rejects(call('search_compounds', { query: 'pending' }), /pending/);
  await assert.rejects(call('search_compounds', { query: 'invalid' }), /Invalid PubChem identifiers/);
});

test('reports an unsuccessful batch and why each request failed', async () => {
  const result = await client.callTool({
    name: 'pubchem', arguments: { method: 'batch_compound_lookup', cids: [123, 456] },
  });
  assert.equal(result.isError, true);
  const rows = JSON.parse(result.content[0].text).batch_results;
  assert.deepEqual(rows.map(row => row.reason), ['not_found', 'request_failed']);
});

test('rejects fractional result limits before making a request', async () => {
  await assert.rejects(call('search_compounds', {
    query: 'missing', max_records: 0.5,
  }), /Invalid compound search arguments/);
});

test('a single zero from SMILES resolution means no registered compound', async () => {
  const search = await call('search_by_smiles', { smiles: 'invalid' });
  assert.equal(search.message, 'No exact match found');
  const patents = await call('get_patent_ids', { smiles: 'invalid' });
  assert.match(patents.message, /No compound found/);
});

test('distinguishes patent references from an upstream timeout', async () => {
  const result = await call('get_patent_ids', { cid: 2244 });
  assert.deepEqual(result.patent_ids, ['TEST-1']);
  await assert.rejects(call('get_patent_ids', { cid: 456 }), /timed out.*504/);
  await assert.rejects(call('get_patent_ids', { cid: 999 }), /Invalid PubChem patent/);
});

test('retries a temporarily busy assay through the registered tool', async () => {
  const start = performance.now();
  const data = await call('get_assay_info', { aid: 2 });
  assert.equal(data.PC_AssayContainer[0].assay.aid, 2);
  assert.ok(performance.now() - start >= 990);
});

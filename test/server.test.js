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

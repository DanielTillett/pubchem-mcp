import assert from 'node:assert/strict';
import axios from 'axios';

axios.defaults.adapter = async (config) => {
  if (config.url === '/assay/aid/1/description/JSON') {
    assert.equal(config.method, 'get');
    return { data: { PC_AssayContainer: [{ assay: { aid: 1 } }] } };
  }
  assert.equal(config.method, 'post');
  assert.equal(config.url, '/compound/fastsimilarity_2d/smiles/cids/JSON');
  assert.equal(new URLSearchParams(config.data).get('smiles'), 'CCO');
  assert.match(config.headers.get('Content-Type'), /application\/x-www-form-urlencoded/);
  return { data: { IdentifierList: { CID: [702] }, params: config.params } };
};

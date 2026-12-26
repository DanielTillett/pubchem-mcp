import assert from 'node:assert/strict';
import axios from 'axios';

let busy = true;

axios.defaults.adapter = async (config) => {
  if (config.url === '/assay/aid/2/description/JSON') {
    if (busy) {
      busy = false;
      throw new axios.AxiosError('Busy', 'ERR_BAD_RESPONSE', config, null, {
        status: 503, headers: { 'retry-after': '1' },
      });
    }
    return { config, data: { PC_AssayContainer: [{ assay: { aid: 2 } }] } };
  }
  if (config.url.endsWith('/xrefs/PatentID/JSON')) {
    if (config.url.includes('/cid/456/')) {
      throw new axios.AxiosError('Request timed out', 'ERR_BAD_RESPONSE', config, null, {
        status: 504, data: { Fault: { Code: 'PUGREST.Timeout' } },
      });
    }
    return { config, data: { InformationList: { Information: [{ CID: 2244, PatentID: ['TEST-1'] }] } } };
  }
  if (config.url.includes('/missing/') || config.url.includes('/cid/123/')) {
    throw new axios.AxiosError('No match', 'ERR_BAD_REQUEST', config, null, {
      status: 404, data: { Fault: { Code: 'PUGREST.NotFound' } },
    });
  }
  if (config.url.includes('/cid/456/')) throw new Error('Provider offline');
  if (config.url.includes('/pending/')) return { config, data: { Waiting: { ListKey: '1' } } };
  if (config.url.includes('/invalid/')) return { config, data: { IdentifierList: { CID: [0] } } };
  if (config.url === '/assay/aid/1/description/JSON') {
    assert.equal(config.method, 'get');
    return { config, data: { PC_AssayContainer: [{ assay: { aid: 1 } }] } };
  }
  assert.equal(config.method, 'post');
  assert.equal(config.url, '/compound/fastsimilarity_2d/smiles/cids/JSON');
  assert.equal(new URLSearchParams(config.data).get('smiles'), 'CCO');
  assert.match(config.headers.get('Content-Type'), /application\/x-www-form-urlencoded/);
  return { config, data: { IdentifierList: { CID: [702] }, params: config.params } };
};

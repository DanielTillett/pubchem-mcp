# Unofficial PubChem MCP server

Find compounds by name or structure and look up properties, identifiers and assay descriptions.

A CID identifies a compound and an AID identifies an assay. Similarity searches return compound IDs. Request each compound record separately if you need its properties.

## Connect a client

Use Node.js 26 or later. Run these commands in the repository directory.

```sh
npm ci
npm test
```

Replace `/absolute/path/to` with the directory that contains your checkout. Add this entry to your client’s Model Context Protocol (MCP) configuration. The client starts the server over standard input and output.

```json
{
  "mcpServers": {
    "pubchem": {
      "command": "node",
      "args": [
        "/absolute/path/to/pubchem-mcp/build/index.js"
      ]
    }
  }
}
```

## Try a request

Select `pubchem` in your MCP client. Pass this JSON as the tool arguments.

```json
{
  "method": "search_compounds",
  "query": "aspirin",
  "max_records": 1
}
```

## Use with BioClaw

Set `PUBCHEM_MCP_SERVER_PATH` in BioClaw’s `.env` to the absolute path of this checkout. Run `npm run test:drug-regulatory` from BioClaw to check the [whole suite](https://github.com/DanielTillett/bioclaw/blob/main/docs/servers.md). Prepare the other servers in the suite first.

## Operation reference

The server exposes 1 tool and 12 operations.

### `pubchem`

Pass one of these values in `method`. Use `tools/list` to check the input schema. Each row shows the other fields in one example request. A dash means the example used only `method`.

| Method | Example fields |
| --- | --- |
| `search_compounds` | `query`, `max_records` |
| `get_compound_info` | `cid` |
| `search_by_smiles` | `smiles`, `max_records` |
| `get_compound_synonyms` | `cid` |
| `search_similar_compounds` | `smiles`, `max_records` |
| `get_3d_conformers` | `cid` |
| `analyze_stereochemistry` | `cid` |
| `get_compound_properties` | `cid`, `properties` |
| `get_assay_info` | `aid` |
| `get_safety_data` | `cid` |
| `batch_compound_lookup` | `cids`, `operation` |
| `get_patent_ids` | `cid` |

## Read a result

| Request | Where to look |
| --- | --- |
| `get_compound_info` | The `PC_Compounds` array contains compound records. |
| `search_similar_compounds` | Read `IdentifierList.CID`. Set `threshold` and `max_records` to control the search. |
| `get_assay_info` | Read the description in `PC_AssayContainer`. |
| `batch_compound_lookup` | Check `success` on each item in `batch_results`. An item can fail while other items return data. |

## Resource templates

Access PubChem data through URI patterns:

- `pubchem://compound/{cid}` - Complete compound data
- `pubchem://structure/{cid}` - 2D/3D structure information
- `pubchem://properties/{cid}` - Molecular properties
- `pubchem://bioassay/{aid}` - Bioassay data
- `pubchem://similarity/{smiles}` - Similarity search results
- `pubchem://safety/{cid}` - Safety and toxicity data

## Request limits

Public PubChem requests do not require an API key. Each server process sends one request at a time and spaces request starts at least 250 milliseconds apart. If several clients use the same connection, keep their combined traffic below five requests per second.

For HTTP 429 or 503, the server honours `Retry-After` and retries once if the wait is at most 30 seconds. Without a valid header, it waits one second. An explicit block or a longer wait stops automatic retries. Requests during the cooldown return the remaining wait without contacting PubChem. For a persistent block, stop requests and contact PubChem.

## Data sources

[PubChem](https://pubchem.ncbi.nlm.nih.gov/) provides compound records, computed properties, structures, assay results and links to other databases. Coverage varies by compound. A missing value means the record does not supply that field.

#!/usr/bin/env node
// REQ-050: a business site's agent tools as a local MCP server over stdio (one JSON-RPC message per line). The Agent SDK starts it for
// one item. The tools and every rule live in the site's database (kit sql/role-agents.sql.tmpl); this file only carries the calls.
//   env: AGENT_SITE, AGENT_KEY (this agent's key), AGENT_ITEM (the item's id)
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

/** One request, tried again twice after a dropped connection. A refusal by the site is an answer, not a dropped connection. */
export async function post(site, key, op, args, { f = fetch, waits = [3000, 10_000], agent = 'almash-agent' } = {}) {
  for (let i = 0; ; i++) {
    try {
      const r = await f(`${site}/api/agent`, { method: 'POST', signal: AbortSignal.timeout(60_000), headers: { 'content-type': 'application/json', authorization: `Bearer ${key}`, 'user-agent': agent }, body: JSON.stringify({ op, args }) });
      const j = await r.json().catch(() => ({ ok: false, error: `HTTP ${r.status}` }));
      if (j.ok || r.status < 500 || i >= waits.length) return j;
    } catch (e) { if (i >= waits.length) throw e; }
    await new Promise((ok) => setTimeout(ok, waits[i]));
  }
}

const CONFIRM = { type: 'boolean', description: 'Leave it out first: you get a preview and nothing changes. When the preview is right, send the same call again with confirm true.' };

/** The site's tool list in MCP form. A tool that changes something also takes "confirm". */
export function mcpTools(tools) {
  return tools.map((t) => ({
    name: t.name, description: t.write ? `${t.about} Changes something: preview first, then confirm.` : t.about, annotations: { readOnlyHint: !t.write },
    inputSchema: { type: 'object', properties: { ...t.params, ...(t.write ? { confirm: CONFIRM } : {}) }, required: t.required ?? [], additionalProperties: false }
  }));
}

/** The answer to one message from the model's side, or null for a notification. `op(name, args)` calls the site. */
export async function handle(msg, item, op) {
  if (msg.id === undefined || msg.id === null) return null;
  const ok = (result) => ({ jsonrpc: '2.0', id: msg.id, result });
  const say = (text, isError = false) => ok({ content: [{ type: 'text', text }], isError });
  if (msg.method === 'ping') return ok({});
  if (msg.method === 'initialize') return ok({ protocolVersion: msg.params?.protocolVersion ?? '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'site', version: '1' } });
  if (msg.method !== 'tools/list' && msg.method !== 'tools/call') return { jsonrpc: '2.0', id: msg.id, error: { code: -32601, message: 'Unknown method' } };
  try {
    if (msg.method === 'tools/list') {
      const r = await op('tools', { id: item });
      if (!r.ok) throw new Error(r.error);
      return ok({ tools: mcpTools(r.tools) });
    }
    const { confirm, ...args } = msg.params?.arguments ?? {};
    const { ok: fine, error, ...answer } = await op('call', { id: item, tool: msg.params?.name, args, confirm: confirm === true });
    return fine ? say(JSON.stringify(answer), answer.refused === true) : say(error ?? 'The site refused.', true);
  } catch (e) {
    return msg.method === 'tools/call' ? say(`The site did not answer (${e?.message ?? e}). Try again once, or hand back.`, true)
      : { jsonrpc: '2.0', id: msg.id, error: { code: -32000, message: `The site did not answer: ${e?.message ?? e}` } };
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { AGENT_SITE: site = '', AGENT_KEY: key = '', AGENT_ITEM: item = '' } = process.env;
  createInterface({ input: process.stdin }).on('line', (line) => {
    let msg;
    try { msg = JSON.parse(line); } catch { return; }
    void handle(msg, item, (op, args) => post(site, key, op, args)).then((out) => { if (out) process.stdout.write(JSON.stringify(out) + '\n'); });
  });
}

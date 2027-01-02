import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

// The part Expo's fetch reads: a string, a Blob, or an object with bytes(). Anything else ends in "No connection".
test('a file named the React Native way can be read by the phone\'s fetch; words and pictures of its own kind stay as they are', async () => {
  class Form { parts: unknown[][] = []; append(...a: unknown[]) { this.parts.push(a); } }
  const js = ts.transpileModule(readFileSync(new URL('./rn/form-files.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {} as { readableFormFiles(): void };
  new Function('exports', 'require', 'FormData', js)(exports, () => ({ File: class { uri: string; constructor(u: string) { this.uri = u; } async bytes() { return new TextEncoder().encode(this.uri); } } }), Form);
  exports.readableFormFiles(); exports.readableFormFiles();
  const f = new Form(), blob = new Blob(['x']);
  f.append('a', 'words'); f.append('b', blob); f.append('c', { uri: 'file:///clip.m4a', name: 'speech.m4a', type: 'audio/mp4' });
  assert.deepEqual(f.parts.slice(0, 2), [['a', 'words'], ['b', blob]]);
  const part = f.parts[2]![1] as { name: string; type: string; uri: string; bytes(): Promise<Uint8Array> };
  assert.deepEqual([part.name, part.type, part.uri], ['speech.m4a', 'audio/mp4', 'file:///clip.m4a']);
  assert.equal(new TextDecoder().decode(await part.bytes()), 'file:///clip.m4a');
});

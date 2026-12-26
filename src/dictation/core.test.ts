import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { audioKind, joinSpoken, maskNumbers, pickRecorderType, voiceSpot } from './core.ts';
import { appVoice, handleVoiceUpload } from './transcribe.ts';

describe('dictation core', () => {
  it('stands inside the foot of the box, never over the button under it (REQ-135)', () => {
    assert.deepEqual(voiceSpot({ top: 270, bottom: 364, left: 37, width: 300 }, 812), { foot: 358, left: 43, width: 288 });
    assert.deepEqual(voiceSpot({ top: 700, bottom: 900, left: 0, width: 300 }, 812), { foot: 804, left: 8, width: 288 });
    assert.equal(voiceSpot({ top: -120, bottom: 20, left: 37, width: 300 }, 812), null);
    assert.equal(voiceSpot({ top: 790, bottom: 900, left: 37, width: 300 }, 812), null);
  });
  it('joins spoken text with one space and caps it', () => {
    assert.equal(joinSpoken('Hello  ', ' there   friend'), 'Hello there friend');
    assert.equal(joinSpoken('', 'hi'), 'hi');
    assert.equal(joinSpoken('abc', 'defgh', 5), 'abc d');
    assert.equal(joinSpoken('keep', '   '), 'keep');
    assert.equal(joinSpoken('longer than the box', 'more', 5), 'longer than the box');
    assert.equal(joinSpoken('a'.repeat(9000), 'more').length, 9005);
  });
  it('picks the first supported recorder type', () => {
    assert.equal(pickRecorderType((t) => t === 'audio/mp4'), 'audio/mp4');
    assert.equal(pickRecorderType(() => false), '');
  });
  it('removes card like numbers', () => {
    assert.equal(maskNumbers('card 4242 4242 4242 4242 ok'), 'card [number removed] ok');
    assert.equal(maskNumbers('call 416 555 0100'), 'call 416 555 0100');
  });
  it('reads the audio kind from the bytes', () => {
    assert.equal(audioKind(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]))?.ext, 'webm');
    assert.equal(audioKind(new TextEncoder().encode('OggS....'))?.ext, 'ogg');
    assert.equal(audioKind(new TextEncoder().encode('not audio')), null);
  });
});

describe('handleVoiceUpload', () => {
  const clip = () => { const fd = new FormData(); fd.set('audio', new File([new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 1, 2])], 'v.webm')); fd.set('seconds', '4'); return fd; };
  it('refuses a missing or non audio file', async () => {
    assert.equal((await handleVoiceUpload(null, {})).status, 400);
    const fd = new FormData(); fd.set('audio', new File(['hello'], 'v.webm'));
    assert.equal((await handleVoiceUpload(fd, {})).status, 400);
  });
  it('says so when no key is set', async () => {
    const r = await handleVoiceUpload(clip(), {});
    assert.equal(r.status, 503);
  });
  it('returns masked words from Workers AI', async () => {
    const f = (async () => new Response(JSON.stringify({ result: { text: ' Pay 4242 4242 4242 4242 ' } }), { status: 200 })) as unknown as typeof fetch;
    const r = await handleVoiceUpload(clip(), { AI_API_KEY: 'k', CLOUDFLARE_ACCOUNT_ID: 'a' }, f);
    assert.deepEqual(r, { status: 200, body: { ok: true, text: 'Pay [number removed]' } });
  });
});

describe('appVoice', () => {
  const env = { AI_API_KEY: 'k', CLOUDFLARE_ACCOUNT_ID: 'a' }, url = 'https://brand.example.test/api/m/v1/voice';
  const post = () => { const fd = new FormData(); fd.set('audio', new File([new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 1, 2])], 'v.webm')); return new Request(url, { method: 'POST', body: fd }); };
  const f = (async () => new Response(JSON.stringify({ result: { text: 'Two bags' } }))) as unknown as typeof fetch;
  it('asks for a sign-in, says whether voice is on, keeps the daily limit and answers the words', async () => {
    const yes = async () => true;
    assert.equal((await appVoice(post(), { who: null, within: yes, env }, f)).status, 401);
    assert.deepEqual((await appVoice(new Request(url), { who: 'a', within: yes, env })).body, { ok: true, data: { on: true } });
    assert.deepEqual((await appVoice(new Request(url), { who: 'a', within: yes, env: {} })).body, { ok: true, data: { on: false } });
    assert.equal((await appVoice(post(), { who: 'a', within: async () => false, env }, f)).status, 429);
    assert.deepEqual(await appVoice(post(), { who: 'a', within: yes, env }, f), { status: 200, body: { ok: true, data: { text: 'Two bags' } } });
  });
});

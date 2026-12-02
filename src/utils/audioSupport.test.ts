import test from 'node:test';
import assert from 'node:assert/strict';
import { findUrduBrowserVoice, resolveAudioPlayerMode } from './audioSupport.ts';

test('findUrduBrowserVoice selects ur-PK or ur* voice and rejects non-Urdu voices', () => {
  assert.equal(findUrduBrowserVoice([]), null);
  assert.equal(
    findUrduBrowserVoice([
      { name: 'Google US English', lang: 'en-US' },
      { name: 'Google UK English', lang: 'en-GB' },
    ]),
    null
  );

  const voice = findUrduBrowserVoice([
    { name: 'English', lang: 'en-US' },
    { name: 'Urdu India', lang: 'ur-IN' },
    { name: 'Urdu Pakistan', lang: 'ur-PK' },
  ]);
  assert.equal(voice?.lang, 'ur-PK');
});

test('resolveAudioPlayerMode never renders a fake player when no server WAV and no Urdu voice exist', () => {
  assert.equal(
    resolveAudioPlayerMode({
      hasServerAudio: false,
      serverAudioFailed: false,
      demoMode: true,
      readOnlyPreview: false,
      hasSpeechSynthesis: true,
      hasUrduVoice: false,
    }),
    'unavailable'
  );

  assert.equal(
    resolveAudioPlayerMode({
      hasServerAudio: false,
      serverAudioFailed: true,
      demoMode: false,
      readOnlyPreview: false,
      hasSpeechSynthesis: true,
      hasUrduVoice: false,
    }),
    'unavailable'
  );

  assert.equal(
    resolveAudioPlayerMode({
      hasServerAudio: false,
      serverAudioFailed: false,
      demoMode: true,
      readOnlyPreview: false,
      hasSpeechSynthesis: true,
      hasUrduVoice: true,
    }),
    'browser_tts'
  );

  assert.equal(
    resolveAudioPlayerMode({
      hasServerAudio: true,
      serverAudioFailed: false,
      demoMode: false,
      readOnlyPreview: false,
      hasSpeechSynthesis: false,
      hasUrduVoice: false,
    }),
    'server_wav'
  );
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { tallyPanel } from '../epq-survey-studio/src/tally-panel.js';
test('the Tally panel renders every state and escapes content', () => {
  const evil = '<img src=x onerror=alert(1)>', tool = tallyPanel({ render() {}, getStudy: () => ({ title: 'T ' + evil, version: '1.0.0' }) }), { state } = tool.__test;
  assert.match(tool.markup(), /Loading/);
  state.loaded = true; assert.match(tool.markup(), /No Tally connections yet/);
  state.fresh = { webhookUrl: 'https://x/api/tally/webhook/abc', signingSecret: 's"><b>' };
  state.connections = [{ id: 'c1', name: evil, studyTitle: evil, studyVersion: '1', formId: 'f', formName: evil, received: 3, lastWarnings: 2, lastReceivedAt: '2026-11-24T10:00:00Z', lastError: evil }, { id: 'c2', name: 'B', studyTitle: 'S', studyVersion: '1', formId: null, received: 0, lastWarnings: 0, lastReceivedAt: null, lastError: null }];
  state.error = evil;
  const html = tool.markup();
  assert.doesNotMatch(html, /<img src=x|<b>/); assert.doesNotMatch(html, /undefined|\[object/);
  assert.match(html, /shown only once/); assert.match(html, /Waiting for first submission/); assert.match(html, /2 warnings/);
});

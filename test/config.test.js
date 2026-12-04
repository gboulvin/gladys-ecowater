import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig, DEFAULT_CONFIG } from '../src/config.js';

test('normalizeConfig returns the defaults and no credentials with no argument', () => {
  assert.deepEqual(normalizeConfig(), { ...DEFAULT_CONFIG, email: '', password: '' });
});

test('normalizeConfig keeps user values and trims the email', () => {
  const config = normalizeConfig({ email: ' me@example.com ', password: 'pw', region: 'us' });
  assert.equal(config.email, 'me@example.com');
  assert.equal(config.password, 'pw');
  assert.equal(config.region, 'us');
});

test('normalizeConfig falls back to Europe for an unknown region', () => {
  assert.equal(normalizeConfig({ region: 'mars' }).region, 'eu');
});

test('normalizeConfig coerces numeric strings coming from a form', () => {
  const config = normalizeConfig({ poll_frequency: '900', salt_alert_percent: '15' });
  assert.equal(config.poll_frequency, 900);
  assert.equal(config.salt_alert_percent, 15);
});

test('normalizeConfig falls back to the default for a missing or invalid number', () => {
  const config = normalizeConfig({ poll_frequency: 'abc', salt_alert_percent: '' });
  assert.equal(config.poll_frequency, DEFAULT_CONFIG.poll_frequency);
  assert.equal(config.salt_alert_percent, DEFAULT_CONFIG.salt_alert_percent);
});

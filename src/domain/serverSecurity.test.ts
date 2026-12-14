import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampArray,
  createSlidingWindowRateLimiter,
  isCorsOriginAllowed,
  parseAllowedOrigins,
  resolveSafeDigestAppUrl,
  sanitizeBoundedRecord,
} from './serverSecurity';

test('parseAllowedOrigins parses explicit origins and rejects wildcards', () => {
  const origins = parseAllowedOrigins(
    '*, https://app.empresa.com/path, http://localhost:3000, not-a-url',
    'https://mainproject.run.app/dashboard'
  );
  assert.equal(origins.has('*'), false);
  assert.equal(origins.has('https://app.empresa.com'), true);
  assert.equal(origins.has('http://localhost:3000'), true);
  assert.equal(origins.has('https://mainproject.run.app'), true);
});

test('isCorsOriginAllowed allows same-origin and allowlisted origins while blocking arbitrary cross-origins', () => {
  const allowed = parseAllowedOrigins('https://trusted.example.com');

  assert.equal(isCorsOriginAllowed(undefined, 'app.internal.run.app', allowed), true);
  assert.equal(
    isCorsOriginAllowed('https://app.internal.run.app', 'app.internal.run.app', allowed),
    true
  );
  assert.equal(
    isCorsOriginAllowed('https://trusted.example.com', 'app.internal.run.app', allowed),
    true
  );
  assert.equal(
    isCorsOriginAllowed('https://evil.attacker.com', 'app.internal.run.app', allowed),
    false
  );
  assert.equal(isCorsOriginAllowed('null', 'app.internal.run.app', allowed), false);
});

test('createSlidingWindowRateLimiter enforces sliding window quota and recovers after window expires', () => {
  const limiter = createSlidingWindowRateLimiter({
    windowMs: 60_000,
    maxRequests: 2,
  });

  const t0 = 1_700_000_000_000;
  assert.equal(limiter.consume('ip:1.2.3.4', t0).allowed, true);
  assert.equal(limiter.consume('ip:1.2.3.4', t0 + 1_000).allowed, true);
  const blocked = limiter.consume('ip:1.2.3.4', t0 + 2_000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 58);

  // Different key stays unaffected
  assert.equal(limiter.consume('ip:5.6.7.8', t0 + 2_000).allowed, true);

  // After window expires, requests are allowed again
  assert.equal(limiter.consume('ip:1.2.3.4', t0 + 61_000).allowed, true);
});

test('resolveSafeDigestAppUrl blocks SSRF/private URLs and enforces allowlist when configured', () => {
  const allowed = parseAllowedOrigins('https://app.empresa.com');

  // Configured APP_URL wins when valid public HTTPS
  assert.equal(
    resolveSafeDigestAppUrl('https://evil.com', 'https://official.empresa.com/home', allowed),
    'https://official.empresa.com'
  );

  // Without APP_URL, candidate must pass SSRF and allowlist checks
  assert.equal(
    resolveSafeDigestAppUrl('https://app.empresa.com/tasks', undefined, allowed),
    'https://app.empresa.com'
  );
  assert.equal(
    resolveSafeDigestAppUrl('https://evil.attacker.com', undefined, allowed),
    undefined
  );
  assert.equal(
    resolveSafeDigestAppUrl('http://169.254.169.254/latest/meta-data', undefined, new Set()),
    undefined
  );
  assert.equal(
    resolveSafeDigestAppUrl('https://127.0.0.1:3000', undefined, new Set()),
    undefined
  );
});

test('clampArray and sanitizeBoundedRecord bound payload sizes and strip dangerous keys', () => {
  assert.deepEqual(clampArray([1, 2, 3, 4], 2), [1, 2]);
  assert.deepEqual(clampArray('not-array', 5), []);

  const rec = sanitizeBoundedRecord<number>(
    JSON.parse('{"__proto__":{"x":1},"a":1,"b":2,"c":3}'),
    2
  );
  assert.deepEqual(Object.keys(rec), ['a', 'b']);
  assert.equal(Object.prototype.hasOwnProperty.call(rec, '__proto__'), false);
});

import assert from 'node:assert/strict';
import { randomUUID, webcrypto } from 'node:crypto';

import { handleRequest } from '../worker/dist/index.js';

/**
 * Uses the existing in-memory Sheets fixture, but sends every request through
 * the actual Worker and its actual signed envelope into Code.gs.doPost().
 * Only Turnstile's external verification and Google's transport are simulated.
 */
export async function runWorkerWriterIntegration({
  post, properties, rowsMatching, tickTestClock, now,
  resetUrlFetch, queueUrlFetchResponse,
}) {
  const householdId = 'perf_31';
  const guestId = 'perf_31_p1';
  const invitation = rowsMatching('Invitations', 'householdId', householdId)[0].values;
  assert.equal(invitation.tokenHash, '');
  assert.equal(invitation.accessCodeHash, '');
  assert.equal(invitation.currentRevision, 0);

  const previousMailFlag = properties.get('CONFIRMATION_EMAIL_ENABLED');
  const previousActivation = properties.get('CONFIRMATION_EMAIL_ACTIVATED_AT');
  properties.set('CONFIRMATION_EMAIL_ENABLED', 'true');
  properties.set('CONFIRMATION_EMAIL_ACTIVATED_AT', new Date(now() - 1000).toISOString());
  resetUrlFetch();
  queueUrlFetchResponse(200, { id: randomUUID() });
  queueUrlFetchResponse(200, { id: randomUUID() });

  const writerUrl = 'https://script.google.com/macros/s/integration-fixture/exec';
  const origin = 'https://lisetteenbjarty.nl';
  const limiter = { limit: async () => ({ success: true }) };
  const env = {
    ALLOWED_ORIGIN: origin,
    NAME_LOOKUP_ENABLED: 'true',
    HOUSEHOLD_CODES_ENABLED: 'false',
    ACCESS_CODE_HASH_SECRET: 'abcdefghijklmnopqrstuvwxyz0123456789_-ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    INVITATION_TOKEN_HASH_SECRET: 'integration-token-hash-secret-at-least-32-bytes',
    WRITER_HMAC_SECRET: properties.get('WRITER_HMAC_SECRET'),
    WRITER_URL: writerUrl,
    TURNSTILE_EXPECTED_HOSTNAME: 'lisetteenbjarty.nl',
    TURNSTILE_SECRET: 'integration-turnstile-secret',
    GLOBAL_RATE_LIMITER: limiter,
    CLIENT_RATE_LIMITER: limiter,
    RESOLVE_RATE_LIMITER: limiter,
    SUBMIT_RATE_LIMITER: limiter,
  };
  let writerCalls = 0;
  const dependencies = {
    crypto: webcrypto,
    now,
    randomUUID,
    fetch: async (input, init) => {
      if (String(input) === 'https://challenges.cloudflare.com/turnstile/v0/siteverify') {
        return Response.json({
          success: true,
          hostname: 'lisetteenbjarty.nl',
          action: new URLSearchParams(init.body).get('response'),
        });
      }
      assert.equal(String(input), writerUrl);
      writerCalls += 1;
      const envelope = JSON.parse(String(init.body));
      const data = JSON.parse(Buffer.from(envelope.payload, 'base64url').toString('utf8')).data;
      assert.equal(data.nameHouseholdId, householdId);
      for (const key of ['publicGroupId', 'inviteToken', 'accessCode', 'tokenHash', 'accessCodeHash']) {
        assert.equal(Object.hasOwn(data, key), false);
      }
      // The writer verifies the Worker's real HMAC, payload and timestamp and
      // performs the durable write; no successful writer result is fabricated.
      return Response.json(post(envelope));
    },
  };
  const request = async (operation, data = {}, overrides = {}) => {
    const path = operation === 'resolve' ? '/v1/households/resolve' : '/v1/rsvps/submit';
    const response = await handleRequest(new Request(`https://rsvp.example.test${path}`, {
      method: 'POST',
      headers: {
        Origin: origin,
        'Content-Type': 'application/json',
        'CF-Connecting-IP': '192.0.2.1',
      },
      body: JSON.stringify({ publicGroupId: householdId, turnstileToken: `rsvp_${operation}`, ...data }),
    }), { ...env, ...overrides }, dependencies);
    return { response, body: await response.json() };
  };
  const successfulRequest = async (operation, data) => {
    const { response, body } = await request(operation, data);
    assert.equal(response.status, 200, body.error?.code);
    return body.data;
  };

  try {
    assert.equal((await successfulRequest('resolve')).currentRsvp, null);
    tickTestClock(); // Exercise distinct invitation timestamps, as in production.
    const submission = {
      idempotencyKey: randomUUID(), revision: 0, attending: true,
      guests: [{ guestId, attending: true, mealChoice: 'fish' }],
      email: 'integration@example.test', message: 'Synthetische ketentest',
    };
    const saved = await successfulRequest('submit', submission);
    assert.equal(saved.revision, 1);
    assert.equal(rowsMatching('Responses', 'householdId', householdId).length, 1);
    const outbox = rowsMatching('EmailOutbox', 'idempotencyKey', submission.idempotencyKey);
    assert.equal(outbox.length, 1);
    assert.equal(outbox[0].values.templateVersion, 'rsvp_confirmation_names_v2');
    assert.deepEqual(await successfulRequest('submit', submission), saved);
    assert.equal(rowsMatching('EmailOutbox', 'idempotencyKey', submission.idempotencyKey).length, 1);
    assert.equal((await successfulRequest('resolve')).currentRsvp.guests[0].mealChoice, 'fish');

    tickTestClock();
    const edited = await successfulRequest('submit', {
      ...submission, idempotencyKey: randomUUID(), revision: 1,
      guests: [{ guestId, attending: true, mealChoice: 'vegan' }],
    });
    assert.equal(edited.revision, 2);
    assert.equal(edited.receiptNumber, saved.receiptNumber);
    assert.equal((await successfulRequest('resolve')).currentRsvp.guests[0].mealChoice, 'vegan');
    assert.equal(rowsMatching('Responses', 'householdId', householdId).length, 1);
    assert.equal(writerCalls, 6);

    // Prove the transport really enforces the writer's signature check.
    const rejected = await request('resolve', {}, {
      WRITER_HMAC_SECRET: 'different-integration-signing-secret-at-least-32-bytes',
    });
    assert.equal(rejected.response.status, 503);
    assert.equal(rejected.body.error.code, 'UPSTREAM_UNAVAILABLE');
    assert.equal(rowsMatching('Responses', 'householdId', householdId)[0].values.revision, 2);
  } finally {
    if (previousMailFlag === undefined) properties.delete('CONFIRMATION_EMAIL_ENABLED');
    else properties.set('CONFIRMATION_EMAIL_ENABLED', previousMailFlag);
    if (previousActivation === undefined) properties.delete('CONFIRMATION_EMAIL_ACTIVATED_AT');
    else properties.set('CONFIRMATION_EMAIL_ACTIVATED_AT', previousActivation);
  }
}

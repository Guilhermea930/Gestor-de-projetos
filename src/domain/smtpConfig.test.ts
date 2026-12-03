import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatGmailSmtpErrorMessage,
  resolveGmailSmtpConfiguration,
} from './smtpConfig';

test('resolveGmailSmtpConfiguration ignores unrelated env keys and requires Gmail SMTP vars', () => {
  const unconfigured = resolveGmailSmtpConfiguration({
    THIRD_PARTY_EMAIL_TOKEN: 'ignored_token',
  });
  assert.equal(unconfigured.configured, false);
  assert.equal(unconfigured.provider, 'none');
  assert.deepEqual(unconfigured.missingVars, ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS']);
});

test('resolveGmailSmtpConfiguration normalizes Gmail App Password spaces, quotes, port 587 STARTTLS and EMAIL_FROM fallback', () => {
  const cfg = resolveGmailSmtpConfiguration({
    SMTP_HOST: '"smtp.gmail.com"',
    SMTP_PORT: '"587"',
    SMTP_SECURE: '"true"', // mismatched flag on 587 must still use STARTTLS (secure=false)
    SMTP_USER: '"equipe@gmail.com"',
    SMTP_PASS: '"abcd efgh ijkl mnop"',
    EMAIL_FROM: '',
  });

  assert.equal(cfg.configured, true);
  assert.equal(cfg.provider, 'smtp');
  assert.equal(cfg.host, 'smtp.gmail.com');
  assert.equal(cfg.port, 587);
  assert.equal(cfg.secure, false);
  assert.equal(cfg.requireTLS, true);
  assert.equal(cfg.user, 'equipe@gmail.com');
  assert.equal(cfg.pass, 'abcdefghijklmnop');
  assert.equal(cfg.fromAddress, 'MainProject <equipe@gmail.com>');
});

test('resolveGmailSmtpConfiguration enforces secure=true for port 465 and preserves custom EMAIL_FROM', () => {
  const cfg = resolveGmailSmtpConfiguration({
    SMTP_HOST: 'smtp.gmail.com',
    SMTP_PORT: '465',
    SMTP_SECURE: 'false',
    SMTP_USER: 'equipe@gmail.com',
    SMTP_PASS: 'secretpass123456',
    EMAIL_FROM: 'MainProject Alertas <equipe@gmail.com>',
  });

  assert.equal(cfg.configured, true);
  assert.equal(cfg.port, 465);
  assert.equal(cfg.secure, true);
  assert.equal(cfg.requireTLS, false);
  assert.equal(cfg.fromAddress, 'MainProject Alertas <equipe@gmail.com>');
});

test('formatGmailSmtpErrorMessage produces actionable Portuguese guidance without leaking secrets', () => {
  const authErr = Object.assign(new Error('Invalid login: 535-5.7.8 Username and Password not accepted'), {
    code: 'EAUTH',
    responseCode: 535,
  });
  const msg = formatGmailSmtpErrorMessage(authErr);
  assert.ok(msg.includes('Senha de app'));
  assert.ok(msg.length <= 290);

  const tlsMsg = formatGmailSmtpErrorMessage(new Error('SSL routines:wrong version number'));
  assert.ok(tlsMsg.includes('SMTP_PORT=587'));
  assert.ok(tlsMsg.includes('SMTP_SECURE="false"'));
});

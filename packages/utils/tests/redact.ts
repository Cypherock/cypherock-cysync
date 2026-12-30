import { describe, expect, test } from '@jest/globals';

import { redactForLog } from '../src';

const JWT = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ3YWxsZXQifQ.c2lnbmF0dXJl';

describe('redactForLog', () => {
  test('removes credentials from a request error', () => {
    const error = {
      message: 'Request failed with status code 500',
      code: 'ERR_BAD_RESPONSE',
      config: {
        url: 'https://api.example.com/inheritance/billing/config',
        headers: { Accept: 'application/json', Authorization: `Bearer ${JWT}` },
        data: `{"refreshToken":"${JWT}","years":1}`,
      },
    };

    const result = redactForLog(error);
    const serialised = JSON.stringify(result);

    expect(serialised).not.toContain(JWT);
    expect(serialised).not.toContain('c2lnbmF0dXJl');
    expect(result.config.headers.Authorization).toEqual('[redacted]');
    expect(result.config.headers.Accept).toEqual('application/json');
    expect(result.config.url).toEqual(error.config.url);
    expect(result.message).toEqual(error.message);
    expect(result.config.data).toContain('"years":1');
  });

  test('removes tokens from strings and token fields at any depth', () => {
    expect(redactForLog(`failed with Bearer ${JWT}`)).toEqual(
      'failed with Bearer [redacted]',
    );
    expect(redactForLog(`token ${JWT} rejected`)).toEqual(
      'token [redacted] rejected',
    );
    expect(
      redactForLog({ a: [{ accessToken: 'abc', refreshToken: 'def', n: 1 }] }),
    ).toEqual({
      a: [{ accessToken: '[redacted]', refreshToken: '[redacted]', n: 1 }],
    });
  });

  test('leaves ordinary values and the input untouched', () => {
    const input = { walletId: 'abc', count: 2, nested: { tokens: ['USDC'] } };
    const copy = JSON.parse(JSON.stringify(input));

    expect(redactForLog(input)).toEqual(copy);
    expect(input).toEqual(copy);
    const date = new Date(0);
    expect(redactForLog({ date }).date).toBe(date);
    expect(redactForLog(undefined)).toBeUndefined();
    expect(redactForLog(5)).toEqual(5);
  });

  test('handles circular references', () => {
    const input: any = { name: 'x', headers: { cookie: 'a=b' } };
    input.self = input;

    expect(redactForLog(input).headers.cookie).toEqual('[redacted]');
  });
});

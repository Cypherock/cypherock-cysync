import { describe, expect, test } from '@jest/globals';

import { isAllowedExternalUrl } from '../src/main/utils/externalUrl';

describe('isAllowedExternalUrl', () => {
  test('allows https and mailto links', () => {
    expect(isAllowedExternalUrl('https://checkout.stripe.com/c/pay/x')).toBe(
      true,
    );
    expect(isAllowedExternalUrl('mailto:support@cypherock.com')).toBe(true);
  });

  test('blocks every other scheme', () => {
    const blocked = [
      'http://example.com',
      'file:///etc/passwd',
      'smb://host/share',
      'ms-msdt:/id',
      'data:text/html,hello',
      'wc:abc@2',
      'https://',
      'not a url',
      '',
      undefined,
    ];

    for (const url of blocked) {
      expect(isAllowedExternalUrl(url)).toBe(false);
    }
  });
});

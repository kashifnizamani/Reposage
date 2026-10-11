import { sourceUrl } from './source-url.util';

describe('commit evidence links', () => {
  it('links to the immutable commit and encodes paths', () => {
    expect(sourceUrl('owner/repo', 'a'.repeat(40), 'src/a b.ts', 12)).toBe(
      `https://github.com/owner/repo/blob/${'a'.repeat(40)}/src/a%20b.ts#L12`,
    );
  });
  it.each(['../secret', '/etc/passwd', 'src/../../secret'])(
    'rejects escaping paths %s',
    (file) => {
      expect(sourceUrl('owner/repo', 'a'.repeat(40), file, 1)).toBeNull();
    },
  );
});

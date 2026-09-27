import { parseGithubUrl } from './github-url-parser.util';

describe('parseGithubUrl', () => {
  it.each([
    ['https://github.com/nestjs/nest', 'nestjs', 'nest'],
    ['https://github.com/nestjs/nest/', 'nestjs', 'nest'],
    ['https://github.com/nestjs/nest.git', 'nestjs', 'nest'],
    ['https://github.com/nestjs/nest/tree/master/packages', 'nestjs', 'nest'],
    ['  https://github.com/a-b_c/repo.name  ', 'a-b_c', 'repo.name'],
  ])('parses %s', (url, owner, repo) => {
    expect(parseGithubUrl(url)).toEqual({ owner, repo });
  });

  it('rejects text that is not a URL', () => {
    expect(() => parseGithubUrl('not a url')).toThrow('Invalid URL format');
  });

  it('rejects non-GitHub hosts', () => {
    expect(() => parseGithubUrl('https://gitlab.com/a/b')).toThrow(
      'Only GitHub repositories are supported',
    );
  });

  it('rejects look-alike hosts', () => {
    expect(() => parseGithubUrl('https://github.com.evil.io/a/b')).toThrow();
  });

  it('rejects URLs without owner AND repo', () => {
    expect(() => parseGithubUrl('https://github.com/nestjs')).toThrow(
      /expected format/,
    );
  });

  it('rejects names with shell-dangerous characters', () => {
    expect(() =>
      parseGithubUrl('https://github.com/a/b;rm%20-rf'),
    ).toThrow('Invalid owner or repository name in URL');
  });
});

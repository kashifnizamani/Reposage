import * as path from 'path';
import {
  nodeCommand,
  quote,
  resolveLocalNodeBin,
  toRepoRelativePath,
} from './tool-paths.util';

describe('toRepoRelativePath', () => {
  const repo = path.join('/tmp', 'reposage-analysis', 'repo-123');

  it('turns absolute tool paths into repo-relative paths', () => {
    expect(toRepoRelativePath(repo, path.join(repo, 'src', 'app.ts'))).toBe(
      'src/app.ts',
    );
  });

  it('keeps already-relative paths relative', () => {
    expect(toRepoRelativePath(repo, 'src/app.ts')).toBe('src/app.ts');
    expect(toRepoRelativePath(repo, './src/app.ts')).toBe('src/app.ts');
  });

  it('returns empty input unchanged', () => {
    expect(toRepoRelativePath(repo, '')).toBe('');
  });
});

describe('quote / nodeCommand', () => {
  it('wraps paths with spaces in quotes', () => {
    expect(quote('/tmp/my repo')).toBe('"/tmp/my repo"');
  });

  it('escapes embedded quotes', () => {
    expect(quote('a"b')).toBe('"a\\"b"');
  });

  it('runs an entry file with the current Node executable', () => {
    expect(nodeCommand('/x/cli.js')).toBe(`"${process.execPath}" "/x/cli.js"`);
  });
});

describe('resolveLocalNodeBin', () => {
  it("finds a CLI in RepoSage's own node_modules", () => {
    const bin = resolveLocalNodeBin('jest');
    expect(bin).toContain(path.join('node_modules', 'jest'));
  });

  it('returns null for packages that are not installed', () => {
    expect(resolveLocalNodeBin('definitely-not-installed-pkg-xyz')).toBeNull();
  });
});

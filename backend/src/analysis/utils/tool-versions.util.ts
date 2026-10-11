import { toolEnvironment } from './tool-environment.util';
import * as fs from 'fs';
import * as path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';

let cached: Promise<Record<string, string>> | undefined;
export function toolVersions(): Promise<Record<string, string>> {
  return (cached ??= (async () => {
    const versions: Record<string, string> = { node: process.version };
    for (const name of ['eslint', 'jscpd']) {
      try {
        versions[name] = JSON.parse(
          fs.readFileSync(
            path.join(process.cwd(), 'node_modules', name, 'package.json'),
            'utf8',
          ),
        ).version;
      } catch {
        versions[name] = 'unknown';
      }
    }
    await Promise.all(
      [
        ['semgrep', ['--version', '--disable-version-check']],
        ['gitleaks', ['version']],
        ['ruff', ['--version']],
      ].map(async ([name, args]) => {
        try {
          const result = await promisify(execFile)(
            name as string,
            args as string[],
            {
              timeout: 15_000,
              env: toolEnvironment(),
            },
          );
          // Some tools print their own name first ("ruff 0.17.0")
          versions[name as string] = result.stdout
            .trim()
            .replace(new RegExp(`^${name}\\s+`, 'i'), '');
        } catch {
          versions[name as string] = 'unknown';
        }
      }),
    );
    return versions;
  })());
}

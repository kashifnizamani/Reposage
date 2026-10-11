import { toolEnvironment } from './tool-environment.util';
import { exec } from 'child_process';
import { Injectable, Logger } from '@nestjs/common';
import { promisify } from 'util';

const execAsync = promisify(exec);

/** Hard limit for any single tool run so one bad repo cannot hang a job forever. */
const DEFAULT_TIMEOUT_MS = 10 * 60 * 1000; // 10 minutes

@Injectable()
export class CliUtil {
  private readonly logger = new Logger(CliUtil.name);

  /**
   * Runs a shell command inside a specific directory.
   * Returns stdout/stderr. On failure, throws an error that still carries
   * stdout/stderr (many linters exit non-zero when they find issues).
   */
  async runCommand(
    command: string,
    workingDirectory: string,
    timeoutMs: number = DEFAULT_TIMEOUT_MS,
  ): Promise<{ stdout: string; stderr: string }> {
    this.logger.log(`Executing: ${command}`);
    this.logger.log(`In directory: ${workingDirectory}`);

    try {
      const { stdout, stderr } = await execAsync(command, {
        cwd: workingDirectory,
        maxBuffer: 1024 * 1024 * 20,
        timeout: timeoutMs,
        windowsHide: true,
        env: toolEnvironment(),
      });

      return { stdout, stderr };
    } catch (error: any) {
      const enhancedError: any = new Error(
        error?.killed
          ? `CLI command timed out after ${timeoutMs}ms: ${command}`
          : `CLI command failed: ${command}`,
      );
      enhancedError.stdout = error.stdout; // Capture the JSON results here!
      enhancedError.stderr = error.stderr;
      enhancedError.code = error.code;

      throw enhancedError;
    }
  }
}

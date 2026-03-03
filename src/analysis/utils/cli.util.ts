import { exec } from 'child_process';
import { Injectable, Logger } from '@nestjs/common';
import { promisify } from 'util';

const execAsync = promisify(exec);

@Injectable()
export class CliUtil {
  private readonly logger = new Logger(CliUtil.name);

  /**
   * Runs a shell command inside a specific directory.
   * Returns stdout as string.
   */
  async runCommand(
    command: string,
    workingDirectory: string,
  ): Promise<{ stdout: string; stderr: string }> {
    this.logger.log(`Executing: ${command}`);
    this.logger.log(`In directory: ${workingDirectory}`);

    try {
      const { stdout, stderr } = await execAsync(command, {
        cwd: workingDirectory,
        maxBuffer: 1024 * 1024 * 20, // 20MB buffer (important for large JSON outputs)
      });

      return { stdout, stderr };
    } catch (error: any) {
      this.logger.error(`Command failed: ${command}`);
      this.logger.error(error.stderr || error.message);

      throw new Error(`CLI command failed: ${error.stderr || error.message}`);
    }
  }
}

import { CanActivate, Injectable, NotFoundException } from '@nestjs/common';

/** True when the research tools (Labelling page + API) are switched on. */
export const isResearchMode = () =>
  (process.env.RESEARCH_MODE ?? '').toLowerCase() === 'true';

/**
 * The Labelling page is an internal research tool, not a product feature.
 * Unless RESEARCH_MODE=true is set in the backend .env, its endpoints behave
 * as if they do not exist (404). The research CLI scripts are unaffected.
 */
@Injectable()
export class ResearchModeGuard implements CanActivate {
  canActivate(): boolean {
    if (!isResearchMode()) throw new NotFoundException();
    return true;
  }
}

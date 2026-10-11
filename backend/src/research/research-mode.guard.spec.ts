import { NotFoundException } from '@nestjs/common';
import { isResearchMode, ResearchModeGuard } from './research-mode.guard';

describe('ResearchModeGuard', () => {
  const original = process.env.RESEARCH_MODE;
  afterEach(() => {
    if (original === undefined) delete process.env.RESEARCH_MODE;
    else process.env.RESEARCH_MODE = original;
  });

  it('hides the research endpoints (404) when RESEARCH_MODE is not set', () => {
    delete process.env.RESEARCH_MODE;
    expect(isResearchMode()).toBe(false);
    expect(() => new ResearchModeGuard().canActivate()).toThrow(
      NotFoundException,
    );
  });

  it('allows them when RESEARCH_MODE=true', () => {
    process.env.RESEARCH_MODE = 'true';
    expect(new ResearchModeGuard().canActivate()).toBe(true);
  });

  it('treats any other value as off', () => {
    process.env.RESEARCH_MODE = 'yes';
    expect(isResearchMode()).toBe(false);
  });
});

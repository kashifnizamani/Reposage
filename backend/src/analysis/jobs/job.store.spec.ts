import { JobStore } from './job.store';

describe('JobStore', () => {
  let store: JobStore;

  beforeEach(() => {
    jest.useFakeTimers();
    store = new JobStore();
  });

  afterEach(() => {
    store.onModuleDestroy();
    jest.useRealTimers();
  });

  it('creates, updates and reads jobs', async () => {
    await store.create('j1');
    await store.update('j1', { status: 'running', step: 'Scanning' });
    expect(await store.get('j1')).toMatchObject({
      status: 'running',
      step: 'Scanning',
    });
  });

  it('counts only unfinished jobs as active', async () => {
    await store.create('a');
    await store.create('b');
    await store.create('c');
    await store.update('c', { status: 'completed', completedAt: new Date() });
    expect(await store.countActive()).toBe(2);
  });

  it('purges finished jobs after 1 hour but keeps running ones', async () => {
    await store.create('done');
    await store.update('done', {
      status: 'completed',
      completedAt: new Date(),
    });
    await store.create('running');
    await store.update('running', { status: 'running' });

    jest.advanceTimersByTime(71 * 60 * 1000); // > 1h old, and the 10-min purge timer has fired since

    expect(await store.get('done')).toBeUndefined();
    expect(await store.get('running')).toBeDefined();
  });

  it('drops stuck (never-finished) jobs after 3 hours', async () => {
    await store.create('stuck');
    jest.advanceTimersByTime(3 * 60 * 60 * 1000 + 11 * 60 * 1000);
    expect(await store.get('stuck')).toBeUndefined();
  });
});

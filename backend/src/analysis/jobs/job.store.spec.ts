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

  it('creates, updates and reads jobs', () => {
    store.create('j1');
    store.update('j1', { status: 'running', step: 'Scanning' });
    expect(store.get('j1')).toMatchObject({ status: 'running', step: 'Scanning' });
  });

  it('counts only unfinished jobs as active', () => {
    store.create('a');
    store.create('b');
    store.create('c');
    store.update('c', { status: 'completed', completedAt: new Date() });
    expect(store.countActive()).toBe(2);
  });

  it('purges finished jobs after 1 hour but keeps running ones', () => {
    store.create('done');
    store.update('done', { status: 'completed', completedAt: new Date() });
    store.create('running');
    store.update('running', { status: 'running' });

    jest.advanceTimersByTime(71 * 60 * 1000); // > 1h old, and the 10-min purge timer has fired since

    expect(store.get('done')).toBeUndefined();
    expect(store.get('running')).toBeDefined();
  });

  it('drops stuck (never-finished) jobs after 3 hours', () => {
    store.create('stuck');
    jest.advanceTimersByTime(3 * 60 * 60 * 1000 + 11 * 60 * 1000);
    expect(store.get('stuck')).toBeUndefined();
  });
});

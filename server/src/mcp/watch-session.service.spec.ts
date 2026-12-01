import { WatchSessionService } from './watch-session.service';

describe('WatchSessionService', () => {
  let service: WatchSessionService;

  beforeEach(() => {
    service = new WatchSessionService();
  });

  it('acquires up to the limit and rejects beyond it', () => {
    expect(service.tryAcquire('entity-a', 2)).toBe(true);
    expect(service.tryAcquire('entity-a', 2)).toBe(true);
    expect(service.tryAcquire('entity-a', 2)).toBe(false);
    expect(service.activeCount('entity-a')).toBe(2);
  });

  it('release frees a slot for reacquisition', () => {
    expect(service.tryAcquire('entity-a', 1)).toBe(true);
    expect(service.tryAcquire('entity-a', 1)).toBe(false);
    service.release('entity-a');
    expect(service.tryAcquire('entity-a', 1)).toBe(true);
  });

  it('null limit means unlimited sessions', () => {
    for (let i = 0; i < 100; i++) {
      expect(service.tryAcquire('entity-a', null)).toBe(true);
    }
    expect(service.activeCount('entity-a')).toBe(100);
  });

  it('counts entities independently', () => {
    expect(service.tryAcquire('entity-a', 1)).toBe(true);
    expect(service.tryAcquire('entity-b', 1)).toBe(true);
    expect(service.tryAcquire('entity-a', 1)).toBe(false);
  });

  it('release without an active session is a no-op', () => {
    service.release('entity-a');
    expect(service.activeCount('entity-a')).toBe(0);
    expect(service.tryAcquire('entity-a', 1)).toBe(true);
  });
});

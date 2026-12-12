import { createEventBus } from './event-bus';

type Events = { ping: { n: number }; done: undefined };

describe('event bus', () => {
  it('delivers typed payloads to subscribers', () => {
    const bus = createEventBus<Events>();
    const got: number[] = [];
    bus.on('ping', (p) => got.push(p.n));
    bus.emit('ping', { n: 3 });
    expect(got).toEqual([3]);
  });

  it('unsubscribes via returned function', () => {
    const bus = createEventBus<Events>();
    let calls = 0;
    const off = bus.on('done', () => calls++);
    off();
    bus.emit('done', undefined);
    expect(calls).toBe(0);
  });
});

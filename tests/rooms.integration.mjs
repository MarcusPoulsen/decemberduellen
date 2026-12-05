import assert from 'node:assert/strict';
import test from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';

const origin = process.env.ROOM_TEST_ORIGIN ?? 'http://localhost:8787';

async function connect(room, hello, sockets) {
  const url = new URL(`/rooms/${room}`, origin);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  const socket = new WebSocket(url);
  const messages = [];
  sockets.push(socket);
  socket.addEventListener('message', event => messages.push(JSON.parse(event.data)));
  const send = message => socket.send(JSON.stringify(message));
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', () => reject(new Error(`Kunne ikke forbinde til ${url}`)), { once: true });
  });
  send(hello);
  return {
    send,
    messages,
    close: () => socket.close(),
    async take(type, matches = () => true) {
      const until = Date.now() + 5000;
      do {
        const index = messages.findIndex(message => message.type === type && matches(message));
        if (index >= 0) return messages.splice(index, 1)[0];
        await sleep(20);
      } while (Date.now() < until);
      assert.fail(`Modtog ikke ${type}`);
    }
  };
}

test('spillelokaler isolerer inputs og selfies og genåbner spillerens plads', { timeout: 20_000 }, async t => {
  const sockets = [];
  t.after(() => sockets.forEach(socket => socket.close()));
  const hostA = await connect('new', { type: 'create', capacity: 2 }, sockets);
  const hostB = await connect('new', { type: 'create', capacity: 2 }, sockets);
  const { room: roomA } = await hostA.take('ready');
  const { room: roomB } = await hostB.take('ready');
  assert.notEqual(roomA, roomB);
  const a = await connect(roomA, { type: 'join', name: 'Alma' }, sockets);
  const b = await connect(roomB, { type: 'join', name: 'Birk' }, sockets);
  const { secret, slot } = await a.take('joined');
  await b.take('joined');
  const image = 'data:image/jpeg;base64,AAAA';
  a.send({ type: 'photo', image });
  assert.equal((await hostA.take('photo')).image, image);
  a.send({ type: 'press', round: 'test', choice: 1 });
  const press = await hostA.take('press');
  assert.equal(press.slot, slot);
  assert.equal(press.choice, 1);
  assert.equal(hostB.messages.some(message => ['photo', 'press'].includes(message.type)), false);
  assert.equal(b.messages.some(message => message.type === 'photo'), false);

  hostA.send({ type: 'configure', locked: true });
  await hostA.take('roster', message => message.locked);
  a.close();
  const refused = await connect(roomA, { type: 'join', name: 'Clara' }, sockets);
  assert.match((await refused.take('error')).text, /låst/);
  const resumed = await connect(roomA, { type: 'join', secret }, sockets);
  assert.equal((await resumed.take('joined')).slot, slot);

  hostA.send({ type: 'close' });
  await resumed.take('closed');
  const ended = await connect(roomA, { type: 'join', secret }, sockets);
  await ended.take('error');
  hostB.send({ type: 'close' });
  await b.take('closed');
});

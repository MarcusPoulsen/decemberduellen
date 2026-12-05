import { DurableObject } from 'cloudflare:workers';

const roomCode = /^[A-Z0-9]{8}$/;
const roomLifetime = 12 * 60 * 60 * 1000;
const maxProfileLength = 1_000_000;
const profilesKey = slot => `photo:${slot}`;
const publicOrigin = 'https://marcuspoulsen.github.io';
const token = () => crypto.randomUUID();

export default {
  fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');
    if (origin && origin !== url.origin && origin !== publicOrigin) {
      return new Response('Ugyldig oprindelse', { status: 403 });
    }
    const match = /^\/rooms\/([^/]+)$/.exec(url.pathname);
    if (!match || request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Forventede en WebSocket-forbindelse.', { status: 400 });
    }
    const create = match[1] === 'new';
    const code = create ? token().slice(0, 8).toUpperCase() : match[1];
    if (!roomCode.test(code)) return new Response('Ugyldig rumkode', { status: 404 });
    url.pathname = `/${code}/${create ? 'create' : 'connect'}`;
    return env.ROOMS.getByName(code).fetch(new Request(url, request));
  }
};

function send(socket, message) {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
}

export class Room extends DurableObject {
  get room() { return this.ctx.storage.kv.get('room'); }

  fetch(request) {
    const [, code, operation] = new URL(request.url).pathname.split('/');
    const create = operation === 'create';
    const room = this.room;
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ code, create });
    if ((create && room) || (!create && !room) || this.ctx.getWebSockets().length > 20) {
      send(server, { type: 'error', text: create ? 'Prøv at oprette lokalet igen.' : 'Lokalet er lukket eller findes ikke.' });
      server.close(1008, 'Unavailable');
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  host() {
    return this.ctx.getWebSockets().find(ws => ws.deserializeAttachment()?.role === 'host' &&
      ws.readyState === WebSocket.OPEN);
  }

  publish(room, roster = true) {
    const sockets = this.ctx.getWebSockets().filter(ws => ws.readyState === WebSocket.OPEN);
    const hostOnline = sockets.some(ws => ws.deserializeAttachment()?.role === 'host');
    const slots = room.players.map(player => ({
      slot: player.slot, name: player.name,
      online: sockets.some(ws => ws.deserializeAttachment()?.slot === player.slot)
    }));
    for (const ws of sockets) {
      const session = ws.deserializeAttachment();
      if (session?.role === 'host' && roster) send(ws, { type: 'roster', slots, locked: room.locked });
      if (session?.role === 'player') {
        send(ws, { type: 'game', state: hostOnline ? room.game : null });
      }
    }
  }

  register(ws, session, message) {
    let room = this.room;
    if (session.create && message.type === 'create' && !room &&
        Number.isInteger(message.capacity) && message.capacity >= 1 && message.capacity <= 8) {
      room = { secret: token(), capacity: message.capacity, locked: false, players: [], game: null };
      this.ctx.storage.kv.put('room', room);
      this.ctx.storage.setAlarm(Date.now() + roomLifetime);
      this.authorize(ws, { role: 'host' });
      send(ws, { type: 'ready', room: session.code, secret: room.secret, capacity: room.capacity });
      this.publish(room);
      return;
    }
    if (!room || session.create) return this.reject(ws, 'Lokalet kunne ikke åbnes.');
    if (message.type === 'host' && message.secret === room.secret) {
      this.authorize(ws, { role: 'host' });
      send(ws, { type: 'ready', room: session.code, secret: room.secret, capacity: room.capacity });
      for (const player of room.players) {
        const image = this.ctx.storage.kv.get(profilesKey(player.slot));
        if (image) send(ws, { type: 'photo', slot: player.slot, image });
      }
      this.publish(room);
      return;
    }
    if (message.type !== 'join') return this.reject(ws, 'Ugyldig adgang.');
    let player = typeof message.secret === 'string' && room.players.find(item => item.secret === message.secret);
    if (!player) {
      if (message.secret) return this.reject(ws, 'Din spillerplads findes ikke længere.');
      if (room.locked) return this.reject(ws, 'Lokalet er låst. Bed værten åbne det.');
      const slot = Array.from({ length: room.capacity }, (_, index) => index + 1)
        .find(number => !room.players.some(item => item.slot === number));
      const name = typeof message.name === 'string' ? message.name.trim().slice(0, 40) : '';
      if (!slot || !name) return this.reject(ws, slot ? 'Indtast et spillernavn.' : 'Lokalet er fuldt.');
      player = { slot, name, secret: token() };
      room.players.push(player);
      this.ctx.storage.kv.put('room', room);
    }
    this.authorize(ws, { role: 'player', slot: player.slot });
    send(ws, { type: 'joined', ...player, hasPhoto: Boolean(this.ctx.storage.kv.get(profilesKey(player.slot))) });
    this.publish(room);
  }

  authorize(ws, session) {
    for (const other of this.ctx.getWebSockets()) {
      if (other === ws) continue;
      const previous = other.deserializeAttachment();
      if (previous?.role === session.role && previous?.slot === session.slot) {
        send(other, { type: 'replaced' });
        other.close(1008, 'Replaced');
      }
    }
    ws.serializeAttachment(session);
  }

  reject(ws, text) {
    send(ws, { type: 'error', text });
    ws.close(1008, 'Unavailable');
  }

  webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > maxProfileLength + 100) {
      return this.reject(ws, 'Billedet er for stort. Prøv at vælge det igen.');
    }
    let message;
    try { message = JSON.parse(raw); } catch { return; }
    if (!message || typeof message !== 'object') return;
    const session = ws.deserializeAttachment();
    if (!session.role) return this.register(ws, session, message);
    const room = this.room;
    if (!room) return this.reject(ws, 'Showet er slut.');
    if (session.role === 'host') {
      if (message.type === 'close') return this.alarm();
      if (message.type === 'configure') {
        room.locked = message.locked === true;
      } else if (message.type === 'game') {
        room.game = message.state;
      } else {
        return;
      }
      this.ctx.storage.kv.put('room', room);
      this.publish(room, message.type === 'configure');
      return;
    }
    const { slot } = session;
    if (!room.players.some(player => player.slot === slot)) return;
    const host = this.host();
    if (message.type === 'photo') {
      const { image } = message;
      if (image !== null && (typeof image !== 'string' || image.length > maxProfileLength ||
          !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(image))) return;
      if (image === null) this.ctx.storage.kv.delete(profilesKey(slot));
      else this.ctx.storage.kv.put(profilesKey(slot), image);
      if (host) send(host, { type: 'photo', slot, image });
      send(ws, { type: 'photo-saved', hasPhoto: image !== null });
    } else if (message.type === 'press' && host && typeof message.round === 'string' &&
        Date.now() >= (session.nextPress ?? 0)) {
      ws.serializeAttachment({ ...session, nextPress: Date.now() + 150 });
      send(host, { type: 'press', slot, round: message.round, choice: message.choice, at: Date.now() });
    }
  }

  webSocketClose(ws) {
    const room = this.room;
    if (room && ws.deserializeAttachment()?.role) this.publish(room);
  }

  async alarm() {
    await this.ctx.storage.deleteAll();
    for (const ws of this.ctx.getWebSockets()) {
      send(ws, { type: 'closed' });
      ws.close(1000, 'Show ended');
    }
  }
}

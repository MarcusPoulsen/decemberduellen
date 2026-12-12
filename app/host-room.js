import qrcode from './vendor/qrcode.mjs';
import { roomAvailable, roomConnection } from './room-connection.js';

export function createHostRoom({ ready, rosterChanged, photo, press, closed, inviteChanged }) {
  let connection;
  let active;
  let connecting = false;
  let roster = [];
  let locked = false;
  let pendingLock;
  let lastGame;
  let status = '';
  let qr = '';

  function connect(code, hello) {
    connecting = true;
    connection = roomConnection(code, hello, message => {
      if (message.type === 'ready') {
        active = { code: message.room, secret: message.secret, capacity: message.capacity };
        lastGame = undefined;
        status = '';
        const url = joinURL();
        const image = qrcode(0, 'M');
        image.addData(url.href);
        image.make();
        qr = image.createDataURL(12, 48);
        ready(active);
        if (pendingLock !== undefined && connection.send({ type: 'configure', locked: pendingLock })) pendingLock = undefined;
      } else if (message.type === 'roster') {
        connecting = false;
        roster = message.slots;
        locked = message.locked;
        rosterChanged(roster);
        inviteChanged();
      } else if (message.type === 'photo') {
        photo(message.slot, message.image);
      } else if (message.type === 'press') {
        press(message);
      } else if (['error', 'closed', 'replaced'].includes(message.type)) {
        const previous = active;
        active = undefined;
        pendingLock = undefined;
        connecting = false;
        roster = [];
        status = message.text ?? (message.type === 'replaced' ? 'Lokalet styres fra en anden fane.' : 'Lokalet er afsluttet.');
        inviteChanged();
        closed(previous ?? (code === 'new' ? null : { code }));
      }
      repaint();
    }, text => {
      connecting = true;
      status = text;
      inviteChanged();
      repaint();
    });
  }

  function joinURL() {
    const url = new URL('join.html', location.href);
    url.searchParams.set('room', active.code);
    return url;
  }

  function repaint() {
    const panel = document.querySelector('#mobile-room');
    if (!panel) return;
    if (!roomAvailable) {
      panel.hidden = true;
      return;
    }
    const title = '<h2>Mobilbuzzere</h2>';
    const lobby = Boolean(document.querySelector('[data-form="setup"]'));
    if (!active) {
      panel.innerHTML = title + (lobby
        ? '<p>Vælg antal spillere nedenfor, og opret et lokale. Åbn TV-vinduet for at vise QR-koden.</p>'
        : '<p>Opret et lokale, og del linket til spillersiden med spillerne.</p>') +
        '<button type="button" class="primary" data-action="room-create">Opret lokale</button><p data-room-status role="status"></p>';
      panel.querySelector('button').disabled = connecting;
    } else {
      panel.innerHTML = title + `<div class="room-invite">
        <div><p>Rumkode <strong class="room-code">${active.code}</strong></p>
        <p><a data-player-link target="_blank" rel="noopener noreferrer">Åbn spillersiden ↗</a></p>
        <p>${roster.filter(player => player.online).length} af ${active.capacity} online · ${locked ? 'Lukket for nye spillere' :
          roster.length === active.capacity ? 'Alle pladser er taget' : lobby ? 'Scan QR-koden på TV' : 'Åbent for nye spillere'}</p>
        <ul data-room-roster></ul>
        <div class="actions">
          <button type="button" data-action="room-lock" ${connecting ? 'disabled' : ''}>${locked ? 'Åbn for nye spillere' : 'Lås lokale'}</button>
          <button type="button" data-action="room-close" ${connecting ? 'disabled' : ''}>Afslut lokale</button>
        </div><p data-room-status role="status"></p></div></div>`;
      const url = joinURL().href;
      panel.querySelector('[data-player-link]').href = url;
      for (const player of roster) {
        const line = document.createElement('li');
        line.textContent = `${player.slot}. ${player.name}${player.online ? '' : ' (offline)'}`;
        panel.querySelector('[data-room-roster]').append(line);
      }
    }
    panel.querySelector('[data-room-status]').textContent = status;
  }

  return {
    get active() { return active; },
    get invite() {
      if (!active || connecting || locked) return null;
      return { code: active.code, capacity: active.capacity,
        online: roster.filter(player => player.online).length, qr: roster.length < active.capacity ? qr : null };
    },
    get roster() { return roster; },
    repaint,
    open(capacity) { connect('new', { type: 'create', capacity }); },
    resume(code, secret) { connect(code, { type: 'host', secret }); },
    game(state) {
      if (!active) return;
      const key = JSON.stringify(state);
      if (key !== lastGame && connection.send({ type: 'game', state })) lastGame = key;
    },
    lock(value = !locked) {
      if (!active && !connecting) return;
      if (!active || !connection.send({ type: 'configure', locked: value })) pendingLock = value;
    },
    close() {
      if (!active) return !connecting;
      return connection.send({ type: 'close' });
    }
  };
}

import { roomService } from './room-config.js';

export const roomCodePattern = /^[A-Z0-9]{8}$/;
const isGitHubPages = location.hostname.endsWith('.github.io');
export const roomAvailable = !isGitHubPages || Boolean(roomService);

export function roomConnection(code, hello, receive, status) {
  const url = new URL(`/rooms/${code}`, isGitHubPages ? roomService : location.origin);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  let socket;
  let retry;
  let stopped = false;
  let attempts = 0;
  let helloMessage = hello;
  function open() {
    if (stopped) return;
    socket = new WebSocket(url);
    status('Forbinder …');
    socket.addEventListener('open', () => {
      if (!stopped) socket.send(JSON.stringify(helloMessage));
    });
    socket.addEventListener('message', event => {
      if (stopped) return;
      const message = JSON.parse(event.data);
      if (message.type === 'ready') {
        attempts = 0;
        code = message.room;
        url.pathname = `/rooms/${code}`;
        helloMessage = { type: 'host', secret: message.secret };
      }
      if (message.type === 'joined') {
        attempts = 0;
        helloMessage = { type: 'join', secret: message.secret };
      }
      if (['error', 'closed', 'replaced'].includes(message.type)) stopped = true;
      receive(message);
    });
    socket.addEventListener('close', () => {
      if (stopped) return;
      if (code === 'new') {
        stopped = true;
        receive({ type: 'error', text: 'Kunne ikke oprette lokalet. Prøv igen.' });
        return;
      }
      status('Forbindelsen er væk. Prøver igen …');
      retry = setTimeout(open, Math.min(8000, 500 * 2 ** attempts++));
    });
  }
  open();
  return {
    send(message) {
      if (stopped || socket.readyState !== WebSocket.OPEN) return false;
      socket.send(JSON.stringify(message));
      return true;
    },
    close() {
      stopped = true;
      clearTimeout(retry);
      socket.close();
    }
  };
}

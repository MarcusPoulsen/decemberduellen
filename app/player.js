import { preparePhoto } from './photo.js';
import { roomAvailable, roomCodePattern, roomConnection } from './room-connection.js';

const form = document.querySelector('#player-join');
const controls = document.querySelector('#player-controls');
const buttons = document.querySelector('#player-buttons');
const status = document.querySelector('#player-status');
const preview = document.querySelector('#photo-preview');
const photoStatus = document.querySelector('#photo-status');
const removePhoto = document.querySelector('#remove-photo');
const codeInput = form.elements.code;
const colors = ['Blå', 'Orange', 'Grøn', 'Gul'];
const colorKeys = ['blue', 'orange', 'green', 'yellow'];
let connection;
let code = new URLSearchParams(location.search).get('room')?.toUpperCase() ?? '';
let slot;
let game;
let pendingPhoto;
let photoVersion = 0;
let sentRound;
let sentPressAt = 0;

function renderGame() {
  const choice = game?.mode === 'choice';
  const player = game?.players.find(item => item.slot === slot);
  let caption = 'Vent på værten.';
  let enabled = false;
  if (game && !player) caption = 'Værten gør spillerpladserne klar.';
  else if (choice && game.answered.includes(slot)) caption = 'Dit svar er registreret.';
  else if (choice) {
    enabled = game.deadline > Date.now();
    caption = enabled ? 'Vælg dit svar.' : 'Tiden er gået.';
  } else if (game?.mode === 'buzz' && game.winner) {
    caption = game.winner === slot ? 'Du buzzede først!' : 'En spiller har buzzet.';
  } else if (game?.mode === 'buzz') {
    enabled = (game.locks[player.team] ?? 0) <= Date.now();
    caption = enabled ? 'Klar til at buzze' : 'Dit hold har karantæne.';
  }
  if (player?.teamName) caption = `${player.teamName} · ${caption}`;
  if (sentRound === game?.round && performance.now() - sentPressAt < 500) enabled = false;
  if (status.textContent !== caption) status.textContent = caption;
  const mode = choice ? 'choice' : 'buzz';
  if (buttons.dataset.mode !== mode) {
    buttons.dataset.mode = mode;
    buttons.innerHTML = choice ? colors.map((label, index) =>
      `<button class="phone-choice" type="button" data-choice="${index}" data-buzzer-color="${colorKeys[index]}">${label}</button>`).join('') :
      '<button class="phone-buzz" type="button">BUZZ!</button>';
  }
  for (const button of buttons.querySelectorAll('button')) button.disabled = !enabled;
}

function connect(secret, name) {
  connection?.close();
  form.querySelector('button').disabled = true;
  connection = roomConnection(code, { type: 'join', secret, name }, message => {
    if (message.type === 'joined') {
      slot = message.slot;
      sessionStorage.setItem(`decemberduellen-player:${code}`, message.secret);
      const url = new URL(location.href);
      url.searchParams.set('room', code);
      history.replaceState(null, '', url);
      document.querySelector('#player-name').textContent = message.name;
      form.hidden = true;
      controls.hidden = false;
      removePhoto.hidden = !message.hasPhoto && !pendingPhoto;
      if (pendingPhoto !== undefined) connection.send({ type: 'photo', image: pendingPhoto });
    } else if (message.type === 'game') {
      game = message.state;
      renderGame();
    } else if (message.type === 'photo-saved') {
      pendingPhoto = undefined;
      removePhoto.hidden = !message.hasPhoto;
      photoStatus.textContent = message.hasPhoto ? 'Profilbilledet er sendt til værten.' : 'Standardavatar valgt.';
    } else if (['error', 'closed', 'replaced'].includes(message.type)) {
      if (message.type !== 'replaced') sessionStorage.removeItem(`decemberduellen-player:${code}`);
      photoVersion++;
      pendingPhoto = undefined;
      preview.removeAttribute('src');
      preview.hidden = true;
      photoStatus.textContent = '';
      controls.querySelector('details').open = false;
      game = null;
      controls.hidden = true;
      form.hidden = false;
      form.querySelector('button').disabled = false;
      status.textContent = message.text ?? (message.type === 'replaced' ? 'Din plads er åben i en anden fane.' : 'Showet er slut.');
    }
  }, text => {
    game = null;
    renderGame();
    status.textContent = text;
  });
}

form.addEventListener('submit', event => {
  event.preventDefault();
  code = codeInput.value.trim().toUpperCase();
  if (!roomCodePattern.test(code)) return;
  connect(sessionStorage.getItem(`decemberduellen-player:${code}`), form.elements.name.value);
});

buttons.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!game || !button || button.disabled) return;
  const choice = button.dataset.choice;
  if (connection.send({ type: 'press', round: game.round, choice: choice === undefined ? undefined : Number(choice) })) {
    sentRound = game.round;
    sentPressAt = performance.now();
    renderGame();
  }
});

for (const input of document.querySelectorAll('input[type="file"]')) {
  input.addEventListener('change', async () => {
    if (!input.files[0]) return;
    const version = ++photoVersion;
    photoStatus.textContent = 'Tilpasser billedet …';
    try {
      const image = await preparePhoto(input.files[0]);
      if (version !== photoVersion) return;
      pendingPhoto = image;
      preview.src = pendingPhoto;
      preview.hidden = false;
      removePhoto.hidden = false;
      photoStatus.textContent = connection.send({ type: 'photo', image: pendingPhoto }) ?
        'Sender til værten …' : 'Sender billedet, når du er online igen.';
    } catch {
      if (version !== photoVersion) return;
      photoStatus.textContent = 'Billedet kunne ikke åbnes. Prøv et andet billede eller tag en ny selfie.';
    }
    input.value = '';
  });
}

removePhoto.addEventListener('click', () => {
  photoVersion++;
  pendingPhoto = null;
  preview.removeAttribute('src');
  preview.hidden = true;
  removePhoto.hidden = true;
  connection.send({ type: 'photo', image: null });
});

if (!roomAvailable) {
  form.hidden = true;
  status.textContent = 'Mobilbuzzere er ikke tilgængelige på denne adresse.';
} else if (roomCodePattern.test(code)) {
  codeInput.value = code;
  const secret = sessionStorage.getItem(`decemberduellen-player:${code}`);
  if (secret) connect(secret);
}

setInterval(() => { if (!controls.hidden && game) renderGame(); }, 150);

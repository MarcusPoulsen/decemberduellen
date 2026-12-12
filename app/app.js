import { createWinter } from './winter.js';
import { musicReveal, trackId } from './music.js?v=programfil';
import { exportProgram, importProgram } from './program-file.js';
import { elements, supplies } from './content.js?v=mobilbuzzer';
import {
  award, canBuzz, choiceAwards, choiceResult, continueShow, finishChoiceQuiz, lockBets, lockTeam, moveTo, musicQuizPoints, newShow,
  questionAwards, racePosition, remaining, rememberChoiceResult, rouletteColor, rouletteColors, rouletteDelta, rouletteWheel,
  settleRoulette, spinDuration, standings, submitChoice
} from './show.js?v=mobilbuzzer';
import { createShowAudio } from './show-audio.js?v=otte-buzzere';
import { createHostRoom } from './host-room.js?v=tv-join';
import { preparePhoto } from './photo.js';

const app = document.querySelector('#app');
const params = new URLSearchParams(location.search);
let scope = params.get('show') ?? '';
const storageKey = id => id ? `decemberduellen-v1:${id}` : 'decemberduellen-v1';
let key = storageKey(scope);
const isTV = params.has('tv');
const tvChannel = new BroadcastChannel('decemberduellen-tv');
const mobilePhotos = new Map();
const winter = isTV ? createWinter() : null;
const showAudio = isTV ? createShowAudio() : null;
const maxPlayers = 8;
const maxTeams = 4;
const playerCounts = Array.from({ length: maxPlayers }, (_, index) => index + 1);
const teamCounts = playerCounts.slice(0, maxTeams);
const avatarNames = ['rensdyr', 'pingvin', 'snemand', 'nisse', 'juletrae', 'gave', 'honningkage', 'klokke'];
const defaultAvatars = avatarNames.map(name => `assets/${name}.svg`);
const finaleStepMs = 5000;
const initialData = () => ({ elements: structuredClone(elements), avatars: [...defaultAvatars], keyboardBuzz: true, show: newShow() });
function read() {
  const saved = JSON.parse(localStorage.getItem(key) || 'null');
  if (!saved) return initialData();
  saved.avatars = defaultAvatars.map((image, index) => {
    const savedImage = saved.avatars?.[index];
    const duplicateDefault = index >= 4 && savedImage === defaultAvatars[index - 4];
    return duplicateDefault ? image : savedImage ?? image;
  });
  saved.keyboardBuzz ??= true;
  if (!saved.importedProgram) {
    for (const element of elements) {
      const existing = saved.elements.find(item => item.id === element.id);
      if (!existing) saved.elements.push(structuredClone(element));
      else for (const task of element.tasks.filter(item => item.id)) {
        if (existing.tasks.some(item => item.id === task.id)) continue;
        existing.tasks.push(structuredClone(task));
      }
    }
  }
  if (saved.show.roulette && saved.show.roulette.kind !== 'player' && saved.show.roulette.number == null) {
    delete saved.show.roulette;
  }
  const position = saved.show.current;
  const task = saved.elements.find(element => element.id === position?.element)?.tasks[position.index];
  if (task?.choices) rememberChoiceResult(saved.show, task.correctChoice);
  return saved;
}
let data = read();
let tab = data.show.phase === 'lobby' ? 'setup' : 'control';
let editor = data.elements[0].id;
let editedIndex = 0;
let notice = '';

const html = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const findElement = id => data.elements.find(element => element.id === id);
const rouletteTask = { topic: 'Roulette', roulette: true };
const speedRoundIntro = { topic: 'Lynrunde · Regler', speedRoundIntro: true };
const speedRoundIntroIndex = -2;
const taskAt = position => {
  if (position?.index === -1) return rouletteTask;
  if (position?.index === speedRoundIntroIndex) return speedRoundIntro;
  return findElement(position?.element)?.tasks[position?.index];
};
const secondsFor = position => taskAt(position)?.seconds;
const answerColors = { blue: 'Blå', orange: 'Orange', green: 'Grøn', yellow: 'Gul' };
const answerColorKeys = Object.keys(answerColors);
const isBuzzerTask = (element, task) => Boolean(task && !task.karaoke && !task.roulette && !task.choices && !task.speedRoundIntro &&
  (element.type === 'quiz' || element.type === 'music'));
function buzzStatus(show) {
  const team = show.teams.find(team => team.id === show.buzzedTeamId);
  const player = show.players.find(player => player.id === show.buzzedPlayerId && player.team === team?.id);
  return team ? `<p class="buzz-status" role="status">
    ${player ? avatar(player.avatar, player.name) : ''}<span>${player ? `${html(player.name)} · ` : ''}${html(team.name)} har buzzet!</span></p>` : '';
}
const clock = seconds => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
const shortcuts = { timer: 'a', 'stop-timer': 's', 'clear-timer': 'd', reveal: 'c',
  previous: 'q', next: 'w', continue: 'e' };
const button = (action, label, attrs = '', shortcut = shortcuts[action]) =>
  `<button type="button" data-action="${action}" ${attrs}
    ${shortcut ? `data-shortcut="${shortcut}" aria-keyshortcuts="${shortcut.toUpperCase()}"` : ''}>
    ${label}${shortcut ? `<kbd aria-hidden="true">${shortcut.toUpperCase()}</kbd>` : ''}</button>`;
const option = (value, label, selected) => `<option value="${html(value)}" ${value === selected ? 'selected' : ''}>${html(label)}</option>`;
const avatarSource = index => mobilePhotos.get(index) ?? data.avatars[index];
const avatar = (index, name = '') => `<img class="avatar" data-avatar-slot="${index}" src="${html(avatarSource(index))}" alt="${html(name)}">`;
const timerAttrs = (show, task) => `data-deadline="${show.deadline ?? 0}" data-fallback="${show.pausedMs == null ? task.seconds : Math.ceil(show.pausedMs / 1000)}"`;
// Leave current or queued pages reachable for shows already in progress.
const inProgress = (element, index) =>
  [data.show.current, data.show.pending].some(position => position?.element === element && position.index === index);

const positions = () => data.elements.flatMap(element => {
  const tasks = element.tasks.map((task, index) => ({ element: element.id, index, task }));
  if (element.id === 'julequiz') {
    const choices = tasks.filter(({ task }) => task.choices);
    if (choices.length) return [...tasks.filter(({ task }) => !task.choices),
      { element: element.id, index: speedRoundIntroIndex, task: speedRoundIntro }, ...choices];
  }
  if (element.id === 'musikquiz') {
    return [...tasks.filter(({ task }) => !task.karaoke),
      { element: element.id, index: -1, task: rouletteTask },
      ...tasks.filter(({ task }) => task.karaoke)];
  }
  return tasks;
}).filter(({ element, index, task }) =>
  data.show.mobileRounds || hostRoom?.active || !data.keyboardBuzz || (!task.choices && !task.speedRoundIntro) || inProgress(element, index));
const positionIndex = position => positions().findIndex(item => item.element === position?.element && item.index === position?.index);
const positionAt = index => {
  const item = positions()[index];
  return item ? { element: item.element, index: item.index } : null;
};
const challengePoints = value => /^\d+$/.test(value.trim()) && Number.isSafeInteger(Number(value)) ? Number(value) : null;
const deadlineText = (deadline, fallback = 0) => clock(deadline ? remaining(deadline) : fallback);

function persist() {
  localStorage.setItem(key, JSON.stringify(data));
}

function update(mutator, { redraw = true } = {}) {
  let saved = true;
  const previous = structuredClone(data);
  try {
    mutator();
    persist();
  } catch (error) {
    data = previous;
    saved = false;
    notice = error.name === 'QuotaExceededError' ? 'Der er ikke mere plads til lokal lagring.' : 'Ændringen kunne ikke gemmes.';
  }
  if (redraw) render();
  else if (notice) app.querySelector('.notice').textContent = notice;
  return saved;
}

function rankingRows(entries, kind, compact = false) {
  return entries.map(entry => `<li class="${entry.rank === 1 ? 'leader' : ''}">
    ${compact ? '' : `<span class="rank">${entry.rank}.</span>`}
    ${kind === 'players' ? avatar(entry.avatar) : `<span class="members">${entry.members.map(player => avatar(player.avatar, player.name)).join('')}</span>`}
    <span class="entry-name">${html(entry.name)}${kind === 'teams' && !compact ?
      `<small>${entry.members.map(player => html(player.name)).join(' · ')}</small>` : ''}</span>
    <strong>${entry.score}${compact ? '' : ' point'}</strong></li>`).join('');
}

function scoreboard(kind, entries, compact = false) {
  return `<section class="${compact ? 'mini-score' : 'board'}"><h2>${kind === 'teams' ? 'Holdstilling' : 'Spillerstilling'}</h2>
    <ol>${rankingRows(entries, kind, compact)}</ol></section>`;
}

function setupView(show) {
  if (show.phase !== 'lobby') return `<section class="panel"><h2>Holdene er klar</h2><p>Holdfordelingen er fast under showet. Brug Nulstil show for at oprette nye hold.</p></section>`;
  const playerCount = hostRoom.active?.capacity ?? (show.players.length || 4);
  const count = Math.min(show.teams.length || 2, playerCount);
  return `<section class="panel"><h2>Gør holdene klar</h2>
    <form data-form="setup">
      <div class="form-grid">
        <label>Antal hold <select name="count">${teamCounts.map(n => option(n, n, count)).join('')}</select></label>
        <label>Antal spillere <select name="players">${playerCounts.map(n => option(n, n, playerCount)).join('')}</select></label>
      </div>
      <div id="team-fields" class="form-grid"></div>
      <div class="form-grid player-fields">${playerCounts.map((number, index) => `<fieldset class="player-setup" data-player-card ${number > playerCount ? 'hidden disabled' : ''}>
        <legend>Spiller ${number}</legend>
        <label class="avatar-upload" title="Udskift avatar">${avatar(index)}<span>Skift billede</span><input type="file" accept="image/*" data-avatar="${index}"></label>
        <label>Spillernavn<input name="player-${index}" value="${html(show.players[index]?.name ?? hostRoom.roster.find(player => player.slot === number)?.name ?? `Spiller ${number}`)}" required maxlength="40"></label>
        <label>Hold<select name="assignment-${index}" data-assignment="${index}"></select></label>
      </fieldset>`).join('')}</div>
      <div class="keyboard-setup">
        <label class="check"><input name="manual-choice" type="checkbox"> Spil lynrunden med farvesvar</label>
        <p class="muted">Lynrunden er altid med, når du bruger mobilbuzzere. Værten kan også registrere farvesvar manuelt.</p>
      </div>
      <button class="primary" type="submit">Gem hold</button>
    </form></section>`;
}

function restrictRoomCapacity(form) {
  const capacity = hostRoom.active?.capacity;
  form.elements.players.disabled = Boolean(capacity);
  form.elements['manual-choice'].disabled = Boolean(capacity);
  form.elements['manual-choice'].checked = Boolean(capacity) || !data.keyboardBuzz;
  for (const option of form.elements.count.options) option.disabled = Boolean(capacity && Number(option.value) > capacity);
}

function setupFields(form, reset = false) {
  const count = Number(form.elements.count.value);
  const show = data.show;
  const names = Array.from({ length: count }, (_, index) =>
    form.elements[`team-${index}`]?.value ?? show.teams[index]?.name ?? '');
  const selects = [...form.querySelectorAll('[data-assignment]')];
  const oldCount = selects[0].options.length;
  const useDefault = oldCount && oldCount !== count && selects.every((select, index) =>
    Number(select.value) === index % oldCount + 1);
  if (reset) {
    form.querySelector('#team-fields').innerHTML = names.map((name, index) =>
      `<label>Hold ${index + 1}<input name="team-${index}" value="${html(name)}" placeholder="Holdnavn" required maxlength="40"></label>`).join('');
  }
  form.querySelectorAll('[data-player-card]').forEach((card, index) => {
    card.hidden = card.disabled = index >= Number(form.elements.players.value);
  });
  selects.forEach((select, index) => {
    const assignment = useDefault ? null : select.value || show.players[index]?.team;
    const selected = String(Math.min(assignment || (index % count + 1), count));
    select.innerHTML = names.map((name, team) => option(String(team + 1), name || `Hold ${team + 1}`, selected)).join('');
  });
}

function editorView() {
  const element = findElement(editor);
  const task = element.tasks[editedIndex] ?? { topic: '', prompt: '', points: 1, seconds: 0 };
  return `<section class="panel"><h2>Rediger program</h2>
    <div class="actions">
      ${button('download-program', 'Download program')}
      ${button('import-program', 'Importér program', data.show.phase === 'lobby' ? '' : 'disabled')}
      <input type="file" accept=".json,application/json" data-program-file hidden>
    </div>
    <p class="muted">${data.show.phase === 'lobby' ?
      'Gem dine opgaver, før du downloader programmet. Du kan importere filen på en anden PC.' :
      'Du kan importere et program, før showet er startet.'}</p>
    <div class="program">${data.elements.map((item, index) => `<div><strong>${html(item.name)}</strong>
      ${button('reorder', '↑', `data-index="${index}" data-step="-1" aria-label="Flyt ${html(item.name)} op" ${index === 0 || data.show.phase !== 'lobby' ? 'disabled' : ''}`)}
      ${button('reorder', '↓', `data-index="${index}" data-step="1" aria-label="Flyt ${html(item.name)} ned" ${index === data.elements.length - 1 || data.show.phase !== 'lobby' ? 'disabled' : ''}`)}</div>`).join('')}</div>
    <div class="form-grid">
      <label>Element<select data-select="editor">${data.elements.map(item => option(item.id, item.name, editor)).join('')}</select></label>
      <label>Opgave<select data-select="task">${element.tasks.map((item, index) => option(index, item.topic, editedIndex)).join('')}${editedIndex === element.tasks.length ? option(editedIndex, 'Ny opgave', editedIndex) : ''}</select></label>
    </div>
    <form data-form="editor">
      <label>Emne<input name="topic" value="${html(task.topic)}" required maxlength="100"></label>
      <label>${element.type === 'challenge' ? 'Regler' : 'Spørgsmål'}<textarea name="prompt" required maxlength="1000">${html(task.prompt)}</textarea></label>
      ${element.type === 'quiz' ? `<label>Emojis på TV<input name="emojis" value="${html(task.emojis)}" maxlength="200"></label>` : ''}
      ${task.choices ? `<fieldset><legend>Svarmuligheder</legend>
        ${answerColorKeys.map((color, index) => `<label>${answerColors[color]}<input name="choice-${index}" value="${html(task.choices[index])}" required maxlength="200"></label>`).join('')}
        <label>Korrekt svar<select name="correctChoice">${answerColorKeys.map((color, index) => option(index, answerColors[color], task.correctChoice)).join('')}</select></label>
        </fieldset>` : element.type !== 'challenge' && !task.karaoke ? `<label>Facit<input name="answer" value="${html(task.answer)}" required maxlength="200"></label>` : ''}
      ${element.type === 'music' ? `<label>Spotify-link<input name="link" value="${html(task.link)}"></label>` : ''}
      ${element.type !== 'quiz' ? `<label>Værtsnote<textarea name="note" maxlength="500">${html(task.note)}</textarea></label>` : ''}
      ${task.choices ? '' : `<div class="form-grid">
        ${element.type !== 'challenge' ? `<label>Faste point<input type="number" name="points" min="0" max="999" value="${task.points}" required></label>` : ''}
        <label>Nedtælling (sekunder, 0 = fra)<input type="number" name="seconds" min="0" max="3600" value="${task.seconds}" required></label>
      </div>`}
      <div class="actions"><button class="primary" type="submit">Gem opgave</button>${button('add-task', 'Tilføj opgave')}</div>
    </form>
    ${element.type === 'challenge' ? `<p class="muted">${html(supplies)}</p>` : ''}
  </section>`;
}

function karaokeTurns(show, task) {
  const firstVerse = task.id === 'karaoke-nisse' ? 2 : 1;
  return `<ol class="karaoke-turns" aria-label="Versfordeling">${show.teams.map((team, index) =>
    `<li><strong>${html(team.name)}</strong><span>Vers ${(firstVerse - 1 + index) % 2 + 1}</span></li>`).join('')}</ol>`;
}

const placementPoints = ['4', '3', '2', '1'];

function pointControls(show, scores, task, element) {
  const placement = task.scoring === 'placement';
  const dynamic = element.type === 'challenge' && !task.scoring;
  const recipient = task.karaoke ? 'team' : placement ? 'player' : task.scoring;
  const answered = isBuzzerTask(element, task) && questionAwards(show).length > 0;
  const result = show.results[`${show.current.element}:${show.current.index}`] ?? {};
  return `<section class="panel"><h2>Giv point</h2>
    ${dynamic ? '<p class="muted">Skriv point ud for spilleren eller holdet, og tryk på plus.</p>' : ''}
    ${[['team', 'Hold', scores.teams], ['player', 'Spillere', scores.players]].filter(([kind]) => !recipient || kind === recipient).map(([kind, title, rows]) =>
      `<h3>${title}</h3><ul class="points-list">${rows.map(entry => `<li>
        ${kind === 'player' ? avatar(entry.avatar) : ''}<span>${html(entry.name)}</span><strong>${entry.score}</strong>
        ${placement ? `<select class="result" data-result="${kind}:${entry.id}" aria-label="Placering for ${html(entry.name)}">
          <option value="">Vælg placering</option>${placementPoints.map((points, index) =>
            option(points, `${index + 1}. plads · ${points} point`, result[`${kind}:${entry.id}`])).join('')}</select>` : ''}
        ${dynamic ? `<input class="result" data-result="${kind}:${entry.id}" aria-label="Resultat for ${html(entry.name)}" inputmode="numeric" placeholder="Fx 7" maxlength="80" value="${html(result[`${kind}:${entry.id}`])}">` : ''}
        ${button('award', dynamic || placement ? '+' : `+${task.points}`, `data-kind="${kind}" data-id="${entry.id}" aria-label="Giv point til ${html(entry.name)}" ${answered ? 'disabled' : ''}`)}
      </li>`).join('')}</ul>`).join('')}
    ${button('undo', 'Fortryd sidste point', show.awards.length &&
      !(show.roulette && show.awards.at(-1).musicQuiz) ? '' : 'disabled')}</section>`;
}

function rouletteBets(show, finished = false) {
  const round = show.roulette;
  const participants = round.kind === 'player' ? show.players : show.teams;
  return `<ul class="roulette-bets">${round.bets.map(bet => {
    const participant = participants.find(entry => entry.id === bet.id);
    const delta = finished ? rouletteDelta(bet, round.number) : 0;
    return `<li><strong>${html(participant?.name)}</strong><span>${bet.stake ?
      `${bet.stake} point · ${rouletteColors[bet.color]}` : 'Står over'}</span>
      ${finished && bet.stake ? `<strong>${delta > 0 ? '+' : ''}${delta} point</strong>` : ''}</li>`;
  }).join('')}</ul>`;
}

function rouletteControls(show, currentIndex, next, jump) {
  const round = show.roulette;
  return `<section class="panel task">
    <h2>Roulette</h2>
    ${round ? '<div data-roulette-bets></div>' :
      `<p>Hver spiller vælger en farve og satser op til sine egne musikquizpoint. En indsats på 0 point betyder, at spilleren står over.</p>
      <form data-form="roulette">${show.players.map(player => {
        const max = musicQuizPoints(show, player.id);
        return `<fieldset class="form-grid"><legend>${html(player.name)} · ${max} musikquizpoint</legend>
          <label>Indsats<input type="number" name="stake-${player.id}" min="0" max="${max}" value="0" required></label>
          <label>Farve<select name="color-${player.id}">${Object.entries(rouletteColors).map(([key, label]) =>
            option(key, label)).join('')}</select></label></fieldset>`;
      }).join('')}<button class="primary" type="submit">Lås indsatser</button></form>`}
    ${round?.number != null ? '<p data-roulette-status></p>' : ''}
    <div class="actions bottom-actions">
      ${currentIndex > 0 ? button('previous', '← Forrige opgave', 'data-after-spin') : ''}
      ${round && round.number == null ? button('spin', 'Spin hjulet', 'class="primary"') : ''}
      ${next && round?.number != null ? button('next', 'Videre til næste opgave →', 'class="primary" data-after-spin') : ''}
      ${!round || round.number == null ? jump : `<div data-after-spin>${jump}</div>`}
    </div></section>`;
}

function choiceQuizView(show, task) {
  const responses = show.choiceResponses ?? [];
  const correctChoice = choiceResult(show)?.correctChoice ?? task.correctChoice;
  const answeredPlayers = show.players.filter(player => responses.some(response => response.playerId === player.id));
  const winners = show.revealed ? choiceAwards(show, correctChoice) : [];
  return `<ol class="quiz-choices" aria-label="Svarmuligheder">${task.choices.map((choice, index) => {
    const color = answerColorKeys[index];
    const correct = show.revealed && index === correctChoice;
    return `<li data-buzzer-color="${color}"${correct ? ' class="is-correct"' : ''}>
      <span class="buzzer-color">${answerColors[color]}</span><strong>${html(choice)}</strong>
      ${correct ? '<span class="quiz-correct-label">✓ Korrekt</span>' : ''}</li>`;
  }).join('')}</ol>
  <p class="quiz-responses" role="status">${responses.length} af ${show.players.length} har svaret</p>
  <ul class="quiz-responders" aria-label="Spillere, der har svaret">${answeredPlayers.map(player =>
    `<li>${avatar(player.avatar, player.name)}</li>`).join('')}</ul>
  ${winners.length ? `<ol class="quiz-winners" aria-label="Point for spørgsmålet">${winners.map(({ playerId, points }) => {
    const player = show.players.find(player => player.id === playerId);
    return `<li>${html(player?.name)} <strong>+${points}</strong></li>`;
  }).join('')}</ol>` : ''}`;
}

function speedRoundRules() {
  return `<ul class="speed-round-rules">
    <li>Alle spillere har <strong>30 sekunder</strong> til hvert spørgsmål.</li>
    <li>Vælg <strong>én farve</strong>, der matcher dit svar på skærmen. Brug den farvede knap på din mobil, eller få værten til at registrere dit første svar.</li>
    <li>Første rigtige svar giver <strong>2 point</strong>. Næste rigtige svar giver <strong>1 point</strong>. Øvrige svar giver 0.</li>
  </ul>`;
}

function choiceControls(show) {
  if (show.revealed) return '';
  return `<div class="browser-choices"><p>Registrér spillernes svar i den rækkefølge, de svarer.</p>
    ${show.players.map(player => {
      const answered = show.choiceResponses.some(response => response.playerId === player.id);
      return `<div class="actions"><strong>${html(player.name)}</strong>${answerColorKeys.map((color, choice) =>
        button('choice', answerColors[color], `data-slot="${player.avatar + 1}" data-choice="${choice}" ${answered ? 'disabled' : ''}`)).join('')}</div>`;
    }).join('')}</div>`;
}

function controlView(show, scores) {
  const position = show.current;
  const element = findElement(position?.element);
  const task = taskAt(position);
  const currentIndex = positionIndex(position);
  const next = positionAt(currentIndex + 1);
  const jump = `<label>Spring til opgave<select data-select="jump"><option value="">Vælg side</option>${positions().map((item, index) =>
    option(String(index), `${index + 1}. ${findElement(item.element).name} · ${item.task.topic}`)).join('')}</select></label>`;
  if (show.phase === 'lobby') {
    return `<section class="panel"><h2>Klar til show?</h2><p>${show.players.length ? 'Holdene er gemt.' : 'Gem holdene i Opsætning først.'}</p>
      <div class="actions">${button('intro', 'Afspil intro')}${button('start', 'Start show', 'class="primary"' + (show.players.length ? '' : ' disabled'))}</div></section>`;
  }
  if (show.phase === 'scores') {
    return `<section class="panel"><h2>Stillingen vises på TV</h2><p>Næste opgave er ${html(taskAt(show.pending)?.topic)}.</p>
      <div class="actions">${button('continue', 'Fortsæt', 'class="primary"')}${jump}</div></section>`;
  }
  if (show.phase === 'finale') {
    return `<section class="panel"><h2>Finalen vises på TV</h2><div class="actions">
      ${button('finale', 'Afspil finale igen')}${button('back', 'Tilbage til opgaven')}${hostRoom.active ? button('room-close', 'Afslut lokale') : ''}${jump}</div></section>`;
  }
  if (task.roulette) return rouletteControls(show, currentIndex, next, jump);
  if (task.speedRoundIntro) {
    return `<section class="panel"><h2>Lynrunde</h2>${speedRoundRules()}
      <div class="actions">${currentIndex > 0 ? button('previous', '← Forrige opgave') : ''}
        ${button('next', 'Start lynrunden', 'class="primary"')}${jump}</div></section>`;
  }
  const track = trackId(task.link);
  const buzzedTeam = show.teams.find(team => team.id === show.buzzedTeamId);
  const musicQuizPlayer = element.id === 'musikquiz' && show.players.find(player =>
    player.id === show.buzzedPlayerId && player.team === buzzedTeam?.id);
  return `<div class="control-grid${task.choices ? ' choice-control-grid' : ''}"><section class="panel task">
    <p class="eyebrow">${html(element.name)} · ${position.index + 1} / ${element.tasks.length}</p>
    <h2>${html(task.topic)}</h2><p class="prompt">${html(task.prompt)}</p>
    ${task.emojis ? `<p class="emoji-clue">${html(task.emojis)}</p>` : ''}
    ${task.explanation ? `<p class="muted">${html(task.explanation)}</p>` : ''}
    ${task.choices ? choiceQuizView(show, task) + choiceControls(show) : ''}
    ${task.karaoke ? karaokeTurns(show, task) : ''}
    ${task.answer ? `<p class="answer"><span>Facit</span><strong>${html(task.answer)}</strong></p>` : ''}
    ${task.note ? `<p class="muted">${html(task.note)}</p>` : ''}
    ${track ? `<div class="actions"><a class="button" href="spotify:track:${track}">Åbn Spotify-appen ↗</a><a href="https://open.spotify.com/track/${track}" target="_blank" rel="noopener noreferrer">Åbn i browser ↗</a></div>` : ''}
    ${task.source ? `<a href="${html(task.source)}" target="_blank" rel="noopener noreferrer">${task.karaoke ? 'Åbn sangtekst' : 'Kilde'} ↗</a>` : ''}
    <div class="actions">
      ${task.seconds && !(task.choices && show.revealed) ? `<span class="timer" ${timerAttrs(show, task)}>${deadlineText(show.deadline, task.seconds)}</span>
        ${task.choices ? '' : `${button('timer', show.pausedMs > 0 ? 'Fortsæt tid' : 'Start tid')}${button('stop-timer', 'Stop tiden')}${button('clear-timer', 'Nulstil tid')}`}` : ''}
      ${task.answer ? button('reveal', show.revealed ? 'Skjul facit' : 'Afslør facit', 'class="primary"') : ''}
    </div>
    ${isBuzzerTask(element, task) ? `<div class="buzzer"><h3>Buzzer</h3>
      <p class="muted buzzer-help">Klik på spilleren, eller tryk på tallet ved navnet.</p>
      ${buzzStatus(show)}
      ${buzzedTeam && !show.revealed ? `<div class="actions">${button('award',
        `Korrekt · ${html(musicQuizPlayer?.name ?? buzzedTeam.name)} (+${task.points})`,
        `class="primary" data-kind="team" data-id="${buzzedTeam.id}" data-buzz-award`, 'k')}</div>` : ''}
      <div class="actions">${show.players.map(player =>
        button('buzz', html(player.name),
          `data-buzz="${player.id}" data-team="${player.team}"`, String(player.avatar + 1))).join('')}</div>
      <div class="actions">${show.teams.map(team =>
        button('lock', `<span data-lock-label>Forkert: ${html(team.name)}</span>`,
          `data-id="${team.id}" data-name="${html(team.name)}" data-lock="${show.locks[team.id] ?? 0}"`,
          { 1: 'z', 2: 'x' }[team.id])).join('')}</div></div>` : ''}
    <div class="actions bottom-actions">
      <span>Side ${currentIndex + 1} af ${positions().length}</span>
      ${currentIndex > 0 ? button('previous', '← Forrige opgave') : ''}
      ${next ? button('next', 'Næste opgave →', 'class="primary"') : ''}
      ${button('finale', 'Vis finale')}${jump}
    </div>
  </section>${task.choices ? '' : pointControls(show, scores, task, element)}</div>`;
}

function guideView(tvLink) {
  return `<section class="panel show-guide" aria-labelledby="guide-heading">
    <h2 id="guide-heading">Lav dit eget juleshow</h2>
    <ol class="guide-steps">
      <li><div class="guide-preview guide-question" aria-hidden="true">
        <small>Julequiz</small><span>Hvad er der i risalamanden?</span><b>Gem opgave</b>
      </div><h3>Lav dit program</h3><p>Vælg en runde under <strong>Rediger program</strong>. Ret en opgave, eller vælg <strong>Tilføj opgave</strong>. Udfyld felterne, og klik <strong>Gem opgave</strong> for hver ændring. Brug <strong>Download program</strong> og <strong>Importér program</strong> til at dele programmet eller flytte det til en anden PC.</p>
      ${button('tab', 'Åbn Rediger program', 'data-tab="editor"')}</li>
      <li><div class="guide-preview guide-teams" aria-hidden="true">
        <span><img src="assets/nisse.svg" alt="">Nisserne</span><span><img src="assets/rensdyr.svg" alt="">Rensdyrene</span>
      </div><h3>Gør holdene klar</h3><p>Vælg op til 4 hold og 8 spillere i alt. Hvis I bruger mobilbuzzere, så åbn TV-vinduet, og vælg <strong>Opret lokale</strong>. Spillerne scanner QR-koden på TV og skriver deres navn på mobilen. Fordel spillerne, og klik <strong>Gem hold</strong>.</p>
      ${button('tab', 'Åbn Opsætning', 'data-tab="setup"')}</li>
      <li><div class="guide-preview guide-storage" role="img" aria-label="Spilprogrammet gemmes i browserens lokale lager">
        <strong>Dit program</strong><span aria-hidden="true">↓</span><span>✓ Gemt i browseren</span>
      </div><h3>Fortsæt en anden dag</h3><p>Showet gemmes i browserens lokale lager (<code>localStorage</code>). Åbn samme link på samme enhed og i samme browserprofil. Andre enheder har deres eget lager. Hvis du rydder webstedsdata, slettes dit gemte show.</p></li>
      <li><div class="guide-preview guide-tv" aria-hidden="true">
        <span>❄</span><strong>Det Store Juleshow 2026</strong><span>❄</span>
      </div><h3>Start showet</h3><p>Åbn TV-vinduet, flyt det til storskærmen, og vælg <strong>Fuldskærm</strong>. Start fra <strong>Afvikling</strong>. Brug spillernes taltaster i buzzerrunderne.</p>
      <a class="button" data-tv-link href="${tvLink}" target="decemberduellen-tv${scope ? `-${html(scope)}` : ''}">Åbn TV-vindue ↗</a></li>
    </ol>
    <p><strong>Nulstil show</strong> rydder hold, point og fremdrift og beholder dine opgaver og avatarbilleder.</p>
  </section>`;
}

function hostView() {
  const show = data.show;
  const scores = standings(show);
  const tvLink = scope ? `?tv&show=${encodeURIComponent(scope)}` : '?tv';
  app.innerHTML = `<header class="host-header"><div><p class="eyebrow">Værtens kontrolpult</p><h1>Det Store Juleshow 2026</h1></div>
    <div class="actions"><a class="button" data-tv-link href="${tvLink}" target="decemberduellen-tv${scope ? `-${html(scope)}` : ''}">Åbn TV-vindue ↗</a>
    ${button('background', show.muteBackground ? 'Start baggrundsmusik' : 'Stop baggrundsmusik')}
    ${button('reset', 'Nulstil show')}</div></header>
    <main class="host"><nav class="tabs" aria-label="Værtsvisninger">${[
      ['setup', 'Opsætning'], ['editor', 'Rediger program'], ['control', 'Afvikling'], ['guide', 'Guide']
    ].map(([id, label]) => button('tab', label, `data-tab="${id}" aria-pressed="${id === tab}"`)).join('')}</nav>
    <p class="notice" role="status">${html(notice)}</p>
    ${tab === 'setup' ? '<section id="mobile-room" class="panel"></section>' : ''}
    ${tab === 'setup' ? setupView(show) : tab === 'editor' ? editorView() : tab === 'guide' ? guideView(tvLink) :
      `${controlView(show, scores)}`}
    ${show.players.length ? `<div class="host-scores">${scoreboard('teams', scores.teams, true)}${scoreboard('players', scores.players, true)}</div>` : ''}
    </main>`;
  const form = app.querySelector('[data-form="setup"]');
  if (form) {
    setupFields(form, true);
    restrictRoomCapacity(form);
  }
  hostRoom.repaint();
}

function podiumMarkup(players) {
  const places = [...new Set(players.map(player => player.rank))];
  return `<section class="final-card final-podium">
    <h1>Tak for spillet!</h1>
    <ol class="podium-places" aria-label="Spillerpodie">${places.filter(rank => rank <= 3).map(rank => {
      const placed = players.filter(player => player.rank === rank);
      return `<li class="podium-place" data-rank="${rank}">
        <ul class="podium-players" aria-label="${rank}. plads">${placed.map(player => `<li>
          ${avatar(player.avatar)}<strong>${html(player.name)}</strong><span>${player.score} point</span>
        </li>`).join('')}</ul>
        <div class="podium-step"><strong>${rank}</strong><span>${placed.length > 1 ? 'Delt plads' : 'Plads'}</span></div>
      </li>`;
    }).join('')}</ol>
    ${places.some(rank => rank > 3) ? `<ol class="final-other-players">${players.filter(player => player.rank > 3)
      .map(player => `<li>${avatar(player.avatar)} ${player.rank}. ${html(player.name)} · ${player.score} point</li>`).join('')}</ol>` : ''}
  </section>`;
}

function finaleMarkup(show, scores) {
  const places = [...new Set(scores.players.map(player => player.rank))].reverse();
  const elapsed = Date.now() - show.finaleStart;
  const stage = Math.min(places.length, Math.floor(elapsed / finaleStepMs));
  if (elapsed >= (places.length + 1) * finaleStepMs) {
    return podiumMarkup(scores.players);
  }
  if (stage === places.length) {
    const winners = scores.teams.filter(team => team.rank === 1);
    return `<div class="final-card"><p class="eyebrow">${winners.length === 1 ? 'Vinderholdet' : 'Delt holdsejr'}</p>
      <h1>${winners.map(team => html(team.name)).join(' &amp; ')}</h1>
      <div class="final-avatars">${winners.flatMap(team => team.members).map(player => avatar(player.avatar, player.name)).join('')}</div>
      <p class="final-points">${winners[0]?.score ?? 0} point</p></div>`;
  }
  const rank = places[stage];
  const players = scores.players.filter(player => player.rank === rank);
  return `<div class="final-card"><p class="eyebrow">${players.length > 1 ? 'Delt ' : ''}${rank}. plads</p>
    <div class="final-avatars">${players.map(player => avatar(player.avatar, player.name)).join('')}</div>
    <h1>${players.map(player => html(player.name)).join(' &amp; ')}</h1><p class="final-points">${players[0].score} point</p></div>`;
}

function raceMarkup(scores, show) {
  const markers = [1, 6, 12, 18, 24];
  const labels = markers.map(day => `<span style="--fraction:${day / 24}">${day}. dec.</span>`).join('');
  const lanes = (entries, previousScores, team = false) => entries.map(entry => {
      const { day, lap } = racePosition(entry.score);
      const previous = racePosition(previousScores?.[entry.id] ?? 0);
      const start = previous.lap === lap ? previous.day : 0;
      const marker = team ? `<span class="team-runner">${entry.members.map(member => avatar(member.avatar)).join('')}</span>` : avatar(entry.avatar);
      return `<li class="race-lane ${entry.rank === 1 ? 'leader' : ''}">
        <div class="race-label"><strong>${html(entry.name)}</strong>
          <span>${entry.rank}. plads · ${entry.score} point · Omgang ${lap}</span></div>
        <div class="race-track"><div class="race-distance">
          <div class="race-runner" style="--start:${start / 24 * 100}%;--position:${day / 24 * 100}%">
            ${marker}<span class="sr-only">${day ? day + '. december' : 'Start'}</span>
          </div>
        </div></div>
      </li>`;
    }).join('');
  return `<div class="race${scores.players.length + scores.teams.length > 7 ? ' race-dense' : ''}">
    <div class="race-axis" aria-hidden="true"><span style="--fraction:0">Start</span>${labels}</div>
    <ol class="race-lanes" aria-label="Spillerræs">${lanes([...scores.players].sort((a, b) => a.avatar - b.avatar), show.raceScores)}</ol>
    <h2 class="race-team-title">Holdræs</h2>
    <ol class="race-lanes race-teams" aria-label="Holdræs">${lanes([...scores.teams].sort((a, b) => Number(a.id) - Number(b.id)), show.teamRaceScores, true)}</ol>
  </div>`;
}

function rouletteTV(show) {
  const round = show.roulette;
  const step = 360 / rouletteWheel.length;
  const angle = round?.number == null ? 0 : 360 * 6 - rouletteWheel.indexOf(round.number) * step;
  const elapsed = round?.endsAt ? Math.min(spinDuration, Math.max(0, Date.now() - round.endsAt + spinDuration)) : 0;
  const colors = rouletteWheel.map((number, index) =>
    `var(--roulette-${rouletteColor(number)}) ${step * index}deg ${step * (index + 1)}deg`).join(', ');
  return `<div class="tv-center roulette-tv"><h1>Roulette</h1>
    <div class="roulette-dial" aria-hidden="true">
      <div class="roulette-wheel" style="--step:${step}deg; --angle:${angle}deg; --elapsed:-${elapsed}ms; --wheel-colors:${colors}" ${angle ? 'data-spinning' : ''}>
        ${rouletteWheel.map((number, index) => `<span style="--pocket:${step * index}deg">${number}</span>`).join('')}
      </div>
    </div><p data-roulette-status></p><div data-roulette-bets></div></div>`;
}

let tvInvite = '';
function inviteMarkup(invite) {
  if (!invite) return '';
  const { code, capacity, online, qr } = invite;
  return `<section class="tv-invite">
    <div><p class="eyebrow">Det Store Juleshow 2026</p>
      <h1>${qr ? 'Spil med' : 'Alle pladser er taget'}</h1>
      ${qr ? `<p>Scan QR-koden med din mobil,<br>og skriv dit navn.</p>
        <p class="invite-code">Rumkode <strong>${html(code)}</strong></p>` : ''}
      <p class="invite-count">${online} af ${capacity} spillere online</p>
    </div>
    ${qr ? `<img data-room-qr src="${html(qr)}" alt="Scan for at deltage i rum ${html(code)}">` : ''}
  </section>`;
}

let tvFinalStage = '';
const introDuration = 15_000;
function introMarkup(show) {
  const elapsed = Date.now() - show.introStart;
  if (!(elapsed >= 0 && elapsed < introDuration)) return '';
  if (elapsed < 4500) return '<img src="assets/gave.svg" alt="" class="intro-icon"><h1>Hvad mon der er i pakken?</h1>';
  if (elapsed < 9500 || !show.players.length) return '<img src="assets/nisse.svg" alt="" class="intro-icon"><h1>Decemberduellen</h1><p>Glædelig jul!</p>';
  return `<h1>Aftenens spillere</h1><ul class="intro-players">${show.players.map(player =>
    `<li>${avatar(player.avatar)}<strong>${html(player.name)}</strong></li>`).join('')}</ul>`;
}
function tvView() {
  const show = data.show;
  const scores = standings(show);
  const element = findElement(show.current?.element);
  const task = taskAt(show.current);
  const smallScores = show.players.length ? `<footer class="tv-scores">${scoreboard('teams', scores.teams, true)}${scoreboard('players', scores.players, true)}</footer>` : '';
  const tvControl = `<div class="tv-controls">${button('audio', showAudio.enabled ? 'Slå lyd fra' : 'Aktivér lyd')}
    ${document.fullscreenEnabled ? button('fullscreen', 'Fuldskærm') : ''}</div>`;
  tvFinalStage = '';
  const music = show.revealed && element?.type === 'music' ? musicReveal(trackId(task.link)) : null;
  let main;
  if (show.phase === 'lobby') {
    main = '<div class="tv-center lobby" id="tv-lobby"></div>';
  } else if (show.phase === 'scores') {
    main = `<div class="tv-board"><h1 aria-label="Stillingen"><span aria-hidden="true">🎄</span> Stillingen <span aria-hidden="true">🎄</span></h1>
      ${raceMarkup(scores, show)}</div>`;
  } else if (show.phase === 'finale') {
    main = '<div class="tv-center final"><div class="fireworks" aria-hidden="true"></div><div id="final-stage"></div></div>';
  } else if (task.roulette) {
    main = rouletteTV(show);
  } else if (task.speedRoundIntro) {
    main = `<section class="tv-center tv-speed-round"><h1>Lynrunde</h1>${speedRoundRules()}</section>`;
  } else {
    main = `<div class="tv-center"><p class="eyebrow">${html(element.name)} · ${html(task.topic)}</p>
      <h1 class="${element.type === 'challenge' ? 'challenge-prompt' : ''}">${html(task.karaoke ? task.topic : task.prompt)}</h1>
      ${task.emojis ? `<p class="emoji-clue">${html(task.emojis)}</p>` : ''}
      ${task.karaoke ? `<p>${html(task.prompt)}</p>${karaokeTurns(show, task)}` : ''}
      ${task.choices ? choiceQuizView(show, task) : ''}
      ${task.seconds && !(task.choices && show.revealed) ? `<p class="tv-timer timer" ${timerAttrs(show, task)}>${deadlineText(show.deadline, task.seconds)}</p>` : ''}
      ${music ? `<figure class="music-reveal"><a href="https://open.spotify.com/track/${trackId(task.link)}" target="_blank" rel="noopener noreferrer"><img src="${music.cover}" alt="Albumcover" onerror="this.hidden=true"></a><figcaption>${html(music.title)} · Spotify</figcaption></figure>` : ''}
      ${show.revealed && task.answer ? `<p class="tv-answer">${html(task.answer)}</p>` : ''}
      ${show.revealed && task.explanation ? `<p>${html(task.explanation)}</p>` : ''}
      ${isBuzzerTask(element, task) ? `${buzzStatus(show)}<p class="lock-info" id="tv-locks"></p>` : ''}</div>`;
  }
  app.innerHTML = `<main class="tv-shell phase-${show.phase}">
    ${tvControl}${main}${show.phase === 'scores' || (show.phase === 'task' && (task.roulette || task.speedRoundIntro || task.choices)) ? '' : smallScores}
    ${show.phase === 'task' ? pointPopupMarkup(show) : ''}</main>`;
  app.querySelector('.tv-shell').prepend(winter);
  if (show.phase === 'finale') {
    app.querySelector('.fireworks').innerHTML = Array.from({ length: 36 }, (_, i) =>
      `<i style="--x:${(i * 37) % 101}%;--delay:${(i % 13) * -0.33}s;--h:${[44, 355, 145, 52][i % 4]}"></i>`).join('');
  }
}

function render() {
  if (isTV) tvView();
  else {
    hostView();
    syncMobileGame();
  }
  tick();
}

function pointPopupMarkup(show) {
  const popup = show.pointPopup;
  if (!popup || popup.until <= Date.now()) return '';
  const isPlayer = popup.kind === 'player';
  const recipient = (isPlayer ? show.players : show.teams).find(entry => entry.id === popup.id);
  if (!recipient) return '';
  const players = isPlayer ? [recipient] : show.players.filter(player => player.team === recipient.id);
  return `<div class="point-popup" data-point-popup-until="${popup.until}" role="status">
    <span class="point-popup-avatars">${players.map(player => avatar(player.avatar, player.name)).join('')}</span>
    <strong>+${popup.points} point</strong><span>${html(recipient.name)}</span></div>`;
}

function tick() {
  const show = data.show;
  const pointPopup = app.querySelector('[data-point-popup-until]');
  if (pointPopup && Number(pointPopup.dataset.pointPopupUntil) <= Date.now()) pointPopup.remove();
  if (!isTV && show.phase === 'task' && !show.revealed && show.deadline <= Date.now()) {
    const task = taskAt(show.current);
    if (task?.choices) {
      const current = read();
      if (current.show.current?.element === show.current.element &&
          current.show.current.index === show.current.index &&
          finishChoiceQuiz(current.show, task.correctChoice)) {
        update(() => { data = current; });
        effect(current.show.choiceResponses.some(response => response.choice === task.correctChoice) ? 'rigtigt' : 'forkert');
        return;
      }
    }
  }
  if (showAudio) {
    const winnerDelay = show.phase === 'finale' ? new Set(standings(show).players.map(player => player.rank)).size * finaleStepMs : 0;
    const isMusic = position => findElement(position?.element)?.type === 'music';
    const musicRound = (show.phase === 'task' && isMusic(show.current)) ||
      (show.phase === 'scores' && (isMusic(show.current) || isMusic(show.pending)));
    showAudio.sync(show, winnerDelay, musicRound);
  }
  const rouletteStatus = app.querySelector('[data-roulette-status]');
  if (rouletteStatus) {
    const round = show.roulette;
    const finished = round?.endsAt <= Date.now();
    const status = finished ? `${round.number} · ${rouletteColors[rouletteColor(round.number)]}` :
      round?.endsAt ? 'Hjulet spinner …' : round ? 'Indsatserne er låst' : 'Holdene vælger deres indsatser';
    if (rouletteStatus.textContent !== status) rouletteStatus.textContent = status;
  }
  const bets = app.querySelector('[data-roulette-bets]');
  if (bets && show.roulette) {
    const state = show.roulette.endsAt <= Date.now() ? 'finished' : 'locked';
    if (bets.dataset.state !== state) {
      bets.innerHTML = rouletteBets(show, state === 'finished');
      bets.dataset.state = state;
    }
  }
  const spinning = show.roulette?.endsAt > Date.now();
  for (const control of app.querySelectorAll('[data-after-spin]')) control.hidden = spinning;
  const hostScores = app.querySelector('.host-scores');
  if (hostScores) hostScores.hidden = spinning;
  const tvScores = app.querySelector('.tv-scores');
  if (tvScores) tvScores.hidden = spinning;
  for (const timer of app.querySelectorAll('[data-deadline]')) {
    timer.textContent = deadlineText(Number(timer.dataset.deadline), Number(timer.dataset.fallback));
  }
  const stop = app.querySelector('[data-action="stop-timer"]');
  if (stop) {
    stop.disabled = !remaining(data.show.deadline);
    app.querySelector('[data-action="timer"]').disabled = !stop.disabled;
  }
  for (const buzzButton of app.querySelectorAll('[data-buzz]')) {
    buzzButton.disabled = Boolean(questionAwards(show).length) || !canBuzz(data.show, buzzButton.dataset.team);
  }
  for (const lock of app.querySelectorAll('[data-lock]')) {
    const seconds = remaining(Number(lock.dataset.lock));
    lock.disabled = seconds > 0;
    lock.querySelector('[data-lock-label]').textContent = seconds ?
      `${lock.dataset.name} · ${seconds} s` : `Forkert: ${lock.dataset.name}`;
  }
  const locks = app.querySelector('#tv-locks');
  if (locks) {
    locks.textContent = data.show.teams.map(team => {
      const seconds = remaining(data.show.locks[team.id]);
      return seconds ? `${team.name} kan svare om ${seconds} s` : '';
    }).filter(Boolean).join(' · ');
  }
  const lobby = app.querySelector('#tv-lobby');
  if (lobby) {
    const markup = introMarkup(show) || tvInvite || '<p class="eyebrow">✦ Glædelig jul ✦</p><h1>Det Store Juleshow 2026</h1><p>Showet starter snart</p>';
    if (markup !== tvFinalStage) {
      lobby.innerHTML = markup;
      tvFinalStage = markup;
    }
  }
  const stage = app.querySelector('#final-stage');
  if (stage) {
    const markup = finaleMarkup(data.show, standings(data.show));
    if (markup !== tvFinalStage) {
      stage.innerHTML = markup;
      tvFinalStage = markup;
    }
  }
}

function startShow() {
  if (!data.show.players.length) return;
  tab = 'control';
  const started = update(() => {
    data.show.mobileRounds = Boolean(hostRoom.active);
    moveTo(data.show, positionAt(0), { secondsFor });
  });
  if (started) hostRoom.lock(true);
}

function pauseTimer(show) {
  if (!show.deadline) return;
  show.pausedMs = Math.max(0, show.deadline - Date.now());
  show.deadline = null;
}

function buzz(playerFor, now = Date.now()) {
  // The other window may have persisted a change before its storage event arrives.
  data = read();
  const show = data.show;
  const player = show.players.find(playerFor);
  if (!player || questionAwards(show).length || !canBuzz(show, player.team, now) ||
      !isBuzzerTask(findElement(show.current?.element), taskAt(show.current))) return;
  if (update(() => {
    show.buzzedTeamId = player.team;
    show.buzzedPlayerId = player.id;
  })) effect(`buzz-${player.avatar + 1}`);
}

function registerChoice(slot, choice, now = Date.now()) {
  data = read();
  const show = structuredClone(data.show);
  const task = taskAt(show.current);
  if (!task?.choices || !submitChoice(show, slot, choice, now)) return;
  const finished = finishChoiceQuiz(show, task.correctChoice, now);
  if (!update(() => { data.show = show; })) return;
  effect(`buzz-${slot}`);
  if (finished) effect(show.choiceResponses.some(response => response.choice === task.correctChoice) ? 'rigtigt' : 'forkert');
}

const actions = {
  tab: button => {
    tab = button.dataset.tab;
    render();
  },
  reset: () => {
    if (!confirm('Nulstil showet? Hold, spillere, point, resultater og fremdrift ryddes. Opgaver og avatarbilleder gemmes.')) return;
    if (!hostRoom.close()) {
      notice = 'Vent på forbindelsen, så lokalet kan lukkes.';
      render();
      return;
    }
    tab = 'setup';
    update(() => { data.show = newShow(); });
  },
  start: startShow,
  intro: () => update(() => { data.show.introStart = Date.now(); }),
  choice: button => registerChoice(Number(button.dataset.slot), Number(button.dataset.choice)),
  'room-create': () => {
    const form = app.querySelector('[data-form="setup"]');
    hostRoom.open(Number(form?.elements.players.value ?? data.show.players.length) || 4);
  },
  'download-program': () => {
    const file = new Blob([exportProgram(data.elements)], { type: 'application/json' });
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'decemberduellen-program.json';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
  'import-program': () => app.querySelector('[data-program-file]').click(),
  'room-lock': () => hostRoom.lock(),
  'room-close': () => {
    if (!confirm('Afslut mobil-lokalet og slet spillernes selfies?')) return;
    if (!hostRoom.close()) {
      notice = 'Vent på forbindelsen, så lokalet kan lukkes.';
      render();
    }
  },
  spin: () => {
    data = read();
    if (data.show.phase === 'task' && taskAt(data.show.current)?.roulette) {
      update(() => settleRoulette(data.show, rouletteWheel[Math.floor(Math.random() * rouletteWheel.length)]));
    }
  },
  next: () => update(() => {
    const position = data.show.current;
    moveTo(data.show, positionAt(positionIndex(position) + 1),
      { secondsFor, direct: taskAt(position)?.speedRoundIntro });
  }),
  previous: () => update(() => moveTo(data.show, positionAt(positionIndex(data.show.current) - 1), { secondsFor })),
  continue: () => update(() => continueShow(data.show, { secondsFor })),
  reveal: () => update(() => {
    data.show.revealed = !data.show.revealed;
    data.show.buzzedTeamId = null;
    data.show.buzzedPlayerId = null;
  }),
  timer: () => update(() => {
    const show = data.show;
    if (remaining(show.deadline)) return;
    show.deadline = Date.now() + (show.pausedMs ?? taskAt(show.current).seconds * 1000);
    show.pausedMs = null;
  }),
  'stop-timer': () => update(() => pauseTimer(data.show)),
  'clear-timer': () => update(() => { data.show.deadline = null; data.show.pausedMs = null; }),
  buzz: button => buzz(player => player.id === button.dataset.buzz),
  lock: button => {
    data = read();
    update(() => {
      const show = data.show;
      const teamId = button.dataset.id;
      lockTeam(show, teamId);
    });
    effect('forkert');
  },
  award: button => {
    const field = button.closest('li')?.querySelector('[data-result]');
    const currentTask = taskAt(data.show.current);
    const points = field ? challengePoints(field.value) : currentTask.points;
    const placement = currentTask.scoring === 'placement';
    if (points === null || (placement && !placementPoints.includes(field.value))) {
      app.querySelector('.notice').textContent = placement ? 'Vælg en placering.' : 'Indtast et helt antal point på 0 eller derover.';
      field.focus();
      return;
    }
    const game = currentTask.scoring && currentTask.id;
    if (game && data.show.awards.some(entry =>
      entry.game === game && (!placement || entry.id === button.dataset.id || entry.points === points))) {
      app.querySelector('.notice').textContent = placement ? 'Spilleren eller placeringen har allerede fået point.' : 'Vinderen har allerede fået point.';
      return;
    }
    const awardsBefore = data.show.awards.length;
    update(() => {
      const show = data.show;
      const position = show.current;
      const task = taskAt(position);
      const quiz = isBuzzerTask(findElement(position.element), task);
      if (quiz && questionAwards(show).length) return;
      const musicQuiz = position.element === 'musikquiz' && quiz;
      const player = musicQuiz && button.hasAttribute('data-buzz-award') &&
        show.players.find(player => player.id === show.buzzedPlayerId && player.team === button.dataset.id);
      const kind = player ? 'player' : button.dataset.kind;
      const id = player ? player.id : button.dataset.id;
      award(show, kind, id, points, { musicQuiz, announce: true, question: quiz, game });
      if (quiz) {
        pauseTimer(show);
        show.revealed = true;
        show.buzzedTeamId = null;
        show.buzzedPlayerId = null;
      }
    });
    if (points > 0 && data.show.awards.length > awardsBefore) effect('rigtigt');
  },
  undo: () => update(() => {
    if (data.show.roulette && data.show.awards.at(-1)?.musicQuiz) return;
    data.show.awards.pop();
    data.show.pointPopup = null;
  }),
  finale: () => update(() => { data.show.phase = 'finale'; data.show.finaleStart = Date.now(); }),
  back: () => update(() => { data.show.phase = 'task'; data.show.finaleStart = null; }),
  reorder: button => update(() => {
    const index = Number(button.dataset.index);
    const [element] = data.elements.splice(index, 1);
    data.elements.splice(index + Number(button.dataset.step), 0, element);
  }),
  'add-task': () => { editedIndex = findElement(editor).tasks.length; render(); },
  background: () => update(() => { data.show.muteBackground = !data.show.muteBackground; }),
  audio: async () => {
    try {
      await showAudio.toggle();
      render();
    } catch {
      app.querySelector('[data-action="audio"]').textContent = 'Prøv at aktivere lyd igen';
    }
  },
  fullscreen: () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(() => {
      app.querySelector('[data-action="fullscreen"]').textContent = 'Prøv fuldskærm igen';
    });
  }
};

app.addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  notice = '';
  actions[button.dataset.action](button);
});

window.addEventListener('keydown', event => {
  if (event.defaultPrevented || event.repeat || event.isComposing || event.ctrlKey ||
      event.metaKey || event.altKey || event.shiftKey ||
      event.target.closest?.('input, textarea, select, [contenteditable]')) return;
  if ((!scope || !isTV) && /^[1-8]$/.test(event.key)) {
    buzz(player => player.avatar + 1 === Number(event.key));
    return;
  }
  if (isTV || tab !== 'control' || !/^[asdcxzqwek]$/.test(event.key.toLowerCase())) return;
  const control = app.querySelector(`[data-shortcut="${event.key.toLowerCase()}"]`);
  if (!control || control.disabled || control.closest('[hidden]')) return;
  event.preventDefault();
  control.click();
});

app.addEventListener('input', event => {
  const input = event.target;
  if (input.name?.startsWith('team-')) setupFields(input.form);
});

app.addEventListener('change', async event => {
  const input = event.target;
  notice = '';
  if (input.hasAttribute('data-program-file')) {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    let program;
    try {
      program = importProgram(await file.text());
    } catch {
      app.querySelector('.notice').textContent = 'Vælg en gyldig programfil fra Decemberduellen.';
      return;
    }
    data = read();
    if (data.show.phase !== 'lobby') {
      app.querySelector('.notice').textContent = 'Du kan kun importere før showstart.';
      return;
    }
    if (!confirm('Erstat det gemte program med programmet fra filen?')) return;
    notice = 'Programmet er importeret og gemt.';
    const saved = update(() => {
      data.elements = program;
      data.importedProgram = true;
    }, { redraw: false });
    if (saved) {
      editor = program[0].id;
      editedIndex = 0;
    }
    render();
    return;
  }
  if (input.name === 'count' || input.name === 'players') {
    const { count, players } = input.form.elements;
    if (Number(count.value) > Number(players.value)) {
      if (input === count) players.value = count.value;
      else count.value = players.value;
    }
    setupFields(input.form, true);
  }
  if (input.dataset.select === 'editor') { editor = input.value; editedIndex = 0; render(); }
  if (input.dataset.select === 'task') { editedIndex = Number(input.value); render(); }
  if (input.dataset.select === 'jump' && input.value) {
    const target = positionAt(Number(input.value));
    if (target && (data.show.phase !== 'task' || Number(input.value) !== positionIndex(data.show.current))) update(() => moveTo(data.show, target, { direct: true, secondsFor }));
    else input.value = '';
  }
  if (input.dataset.result) {
    const { element, index } = data.show.current;
    const results = data.show.results;
    const taskKey = `${element}:${index}`;
    const previous = results[taskKey];
    results[taskKey] = { ...previous, [input.dataset.result]: input.value.trim() };
    try {
      persist();
    } catch {
      if (previous) results[taskKey] = previous;
      else delete results[taskKey];
      input.value = previous?.[input.dataset.result] ?? '';
      app.querySelector('.notice').textContent = 'Resultatet kunne ikke gemmes.';
    }
  }
  if (input.dataset.avatar !== undefined && input.files[0]) {
    const index = Number(input.dataset.avatar);
    const previous = data.avatars[index];
    try {
      const photo = await preparePhoto(input.files[0], { size: 720, maxLength: 300_000 });
      data.avatars[index] = photo;
      persist();
      refreshPhotos();
    } catch {
      data.avatars[index] = previous;
      alert('Billedet kunne ikke åbnes eller gemmes. Prøv et andet billede.');
    }
    input.value = '';
  }
});

app.addEventListener('submit', event => {
  const form = event.target;
  const formData = new FormData(form);
  const get = name => String(formData.get(name) ?? '').trim();
  event.preventDefault();
  if (form.dataset.form === 'roulette') {
    data = read();
    const bets = data.show.players.map(player => ({
      id: player.id, color: get(`color-${player.id}`), stake: challengePoints(get(`stake-${player.id}`))
    }));
    if (data.show.phase !== 'task' || !taskAt(data.show.current)?.roulette) return;
    let locked;
    update(() => { locked = lockBets(data.show, bets); });
    if (!locked) {
      app.querySelector('.notice').textContent = 'Kontrollér farverne og indsatsen for hver spiller.';
    }
  }
  if (form.dataset.form === 'setup') {
    const teams = Array.from({ length: Number(get('count')) }, (_, index) =>
      ({ id: String(index + 1), name: get(`team-${index}`) }));
    const players = Array.from({ length: hostRoom.active?.capacity ?? Number(get('players')) }, (_, index) => ({
      id: String(index + 1), avatar: index, name: get(`player-${index}`).trim(), team: get(`assignment-${index}`),
      mobileName: hostRoom.roster.find(player => player.slot === index + 1)?.name
    }));
    if ([...teams, ...players].some(entry => !entry.name) || teams.some(team => !players.some(player => player.team === team.id))) {
      app.querySelector('.notice').textContent = 'Udfyld alle navne, og sæt mindst én spiller på hvert hold.';
      return;
    }
    tab = 'control';
    notice = 'Holdene er gemt.';
    update(() => {
      if (!hostRoom.active) data.keyboardBuzz = !formData.has('manual-choice');
      Object.assign(data.show, { teams, players });
    });
  }
  if (form.dataset.form === 'editor') {
    const element = findElement(editor);
    const task = element.tasks[editedIndex] ?? {};
    const link = get('link');
    if (link && !trackId(link)) {
      app.querySelector('.notice').textContent = 'Brug et link til et nummer på open.spotify.com.';
      return;
    }
    notice = 'Opgaven er gemt.';
    const choices = task.choices && answerColorKeys.map((_, index) => get(`choice-${index}`));
    if (!get('topic') || !get('prompt') || (choices ? choices.some(choice => !choice) :
      element.type !== 'challenge' && !task.karaoke && !get('answer'))) {
      app.querySelector('.notice').textContent = 'Udfyld emne, opgave og eventuelt facit.';
      return;
    }
    update(() => {
      element.tasks[editedIndex] = {
        ...task, topic: get('topic'), prompt: get('prompt'), answer: get('answer'), note: get('note'),
        link, points: Number(get('points')), seconds: choices ? task.seconds : Number(get('seconds')),
        ...(element.type === 'quiz' ? { emojis: get('emojis') } : {}),
        ...(choices ? { choices, correctChoice: Number(get('correctChoice')) } : {})
      };
    });
  }
});

window.addEventListener('storage', event => {
  if (event.key !== key) return;
  data = read();
  render();
});


function refreshPhotos() {
  for (const image of app.querySelectorAll('[data-avatar-slot]')) {
    const source = avatarSource(Number(image.dataset.avatarSlot));
    if (image.getAttribute('src') !== source) image.src = source;
  }
}

function updatePhoto(slot, image) {
  if (image) mobilePhotos.set(slot - 1, image);
  else mobilePhotos.delete(slot - 1);
  refreshPhotos();
}

function switchScope(next) {
  scope = next;
  key = storageKey(scope);
  const url = new URL(location.href);
  if (scope) url.searchParams.set('show', scope);
  else url.searchParams.delete('show');
  history.replaceState(null, '', url);
}

function mobileGame(show) {
  const task = taskAt(show.current);
  const element = findElement(show.current?.element);
  const active = show.phase === 'task' && !show.revealed && !questionAwards(show).length;
  const mode = active && task?.choices ? 'choice' : active && isBuzzerTask(element, task) ? 'buzz' : null;
  const winner = show.players.find(player => player.id === show.buzzedPlayerId);
  return {
    mode,
    round: JSON.stringify([show.roomRound ?? 0, mode, show.deadline, show.locks, winner?.id]),
    deadline: show.deadline,
    locks: show.locks,
    winner: winner ? winner.avatar + 1 : null,
    answered: show.players.filter(player => show.choiceResponses.some(response => response.playerId === player.id))
      .map(player => player.avatar + 1),
    players: show.players.map(player => ({
      slot: player.avatar + 1, team: player.team, teamName: show.teams.find(team => team.id === player.team)?.name
    }))
  };
}

function syncMobileGame() {
  if (hostRoom.active) hostRoom.game(mobileGame(data.show));
}

const knownNames = new Map();
function publishInvite() {
  if (hostRoom.active && hostRoom.active.code !== scope) return;
  tvChannel.postMessage({ type: 'invite', scope, invite: hostRoom.invite });
}

const hostRoom = isTV ? null : createHostRoom({
  inviteChanged: publishInvite,
  ready(room) {
    if (scope !== room.code) {
      const previous = scope;
      try {
        localStorage.setItem(storageKey(room.code), JSON.stringify(data));
      } catch {
        hostRoom.close();
        notice = 'Lokalet kunne ikke gemmes. Frigør plads i browseren, og prøv igen.';
        app.querySelector('.notice').textContent = notice;
        return;
      }
      switchScope(room.code);
      tvChannel.postMessage({ type: 'switch', scope: previous, next: scope });
      for (const link of app.querySelectorAll('[data-tv-link]')) {
        link.href = `?tv&show=${encodeURIComponent(scope)}`;
        link.target = `decemberduellen-tv-${scope}`;
      }
    }
    const setup = app.querySelector('[data-form="setup"]');
    if (setup) {
      setup.elements.players.value = room.capacity;
      if (Number(setup.elements.count.value) > room.capacity) setup.elements.count.value = room.capacity;
      setupFields(setup, true);
      restrictRoomCapacity(setup);
    }
    mobilePhotos.clear();
    refreshPhotos();
    tvChannel.postMessage({ type: 'clear-photos', scope });
    sessionStorage.setItem(`decemberduellen-host:${scope}`, room.secret);
    if (tab === 'control') render();
    else syncMobileGame();
  },
  rosterChanged(players) {
    const form = app.querySelector('[data-form="setup"]');
    let changed = false;
    for (const { slot, name } of players) {
      if (knownNames.get(slot) === name) continue;
      knownNames.set(slot, name);
      const player = data.show.players.find(item => item.avatar === slot - 1);
      const field = form?.elements[`player-${slot - 1}`];
      if (field && (!player || player.mobileName !== name)) field.value = name;
      if (player && player.mobileName !== name) {
        player.name = name;
        player.mobileName = name;
        changed = true;
      }
    }
    if (changed) {
      persist();
      if (!form) render();
    }
  },
  photo(slot, image) {
    updatePhoto(slot, image);
    tvChannel.postMessage({ type: 'photo', scope, slot, image });
  },
  press({ slot, round, choice, at }) {
    const game = mobileGame(data.show);
    if (game.round !== round) return;
    if (game.mode === 'choice') registerChoice(slot, choice, at);
    else if (game.mode === 'buzz' && choice === undefined) buzz(player => player.avatar + 1 === slot, at);
  },
  closed(room) {
    if (room) sessionStorage.removeItem(`decemberduellen-host:${room.code}`);
    knownNames.clear();
    mobilePhotos.clear();
    refreshPhotos();
    tvChannel.postMessage({ type: 'clear-photos', scope });
    const setup = app.querySelector('[data-form="setup"]');
    if (setup) restrictRoomCapacity(setup);
    if (tab !== 'setup') render();
  }
});

function effect(name) {
  if (isTV) showAudio.effect(name);
  else tvChannel.postMessage({ type: 'sound', scope, name });
}

tvChannel.addEventListener('message', ({ data: message }) => {
  if (message.scope !== scope) return;
  if (isTV && message.type === 'switch') {
    tvInvite = '';
    mobilePhotos.clear();
    switchScope(message.next);
    window.name = `decemberduellen-tv-${scope}`;
    data = read();
    render();
  } else if (isTV && message.type === 'invite') {
    tvInvite = inviteMarkup(message.invite);
    tick();
  } else if (isTV && message.type === 'photo') {
    updatePhoto(message.slot, message.image);
  } else if (isTV && message.type === 'clear-photos') {
    mobilePhotos.clear();
    refreshPhotos();
  } else if (isTV && message.type === 'sound') {
    showAudio.effect(message.name);
  } else if (hostRoom?.active && message.type === 'request-photos') {
    publishInvite();
    for (const [index, image] of mobilePhotos) {
      tvChannel.postMessage({ type: 'photo', scope, slot: index + 1, image });
    }
  }
});

if (!isTV) {
  window.addEventListener('pagehide', () => {
    if (hostRoom.active) tvChannel.postMessage({ type: 'invite', scope, invite: null });
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted && hostRoom.active) publishInvite();
  });
}

document.body.classList.toggle('audience', isTV);
render();
if (isTV) tvChannel.postMessage({ type: 'request-photos', scope });
else if (scope) {
  const secret = sessionStorage.getItem(`decemberduellen-host:${scope}`);
  if (secret) hostRoom.resume(scope, secret);
}
setInterval(tick, 150);

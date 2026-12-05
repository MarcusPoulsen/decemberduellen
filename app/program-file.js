import { elements } from './content.js?v=mobilbuzzer';
import { trackId } from './music.js';

const format = 'decemberduellen-program';
const version = 1;
const textFields = ['id', 'answer', 'note', 'emojis', 'explanation'];
const roundTypes = new Map(elements.map(({ id, type }) => [id, type]));
const nonempty = value => typeof value === 'string' && value.trim().length > 0;
const integer = (value, max) => Number.isInteger(value) && value >= 0 && value <= max;

function invalid() {
  throw new Error('Ugyldig programfil');
}

function validSource(value) {
  if (typeof value !== 'string') return false;
  try {
    return ['https:', 'http:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

function readTask(task, type) {
  if (!task || !nonempty(task.topic) || !nonempty(task.prompt) ||
      !integer(task.points, 999) || !integer(task.seconds, 3600)) invalid();
  const result = { topic: task.topic, prompt: task.prompt, points: task.points, seconds: task.seconds };
  for (const field of textFields) {
    if (task[field] === undefined) continue;
    if (typeof task[field] !== 'string') invalid();
    result[field] = task[field];
  }
  for (const field of ['buzzer', 'karaoke']) {
    if (task[field] === undefined) continue;
    if (typeof task[field] !== 'boolean') invalid();
    result[field] = task[field];
  }
  if (task.source !== undefined) {
    if (!validSource(task.source)) invalid();
    result.source = task.source;
  }
  if (task.link !== undefined) {
    if (typeof task.link !== 'string' || (task.link && !trackId(task.link))) invalid();
    result.link = task.link;
  }
  if (task.scoring !== undefined) {
    if (type !== 'challenge' || !nonempty(task.id) || !['team', 'player', 'placement'].includes(task.scoring)) invalid();
    result.scoring = task.scoring;
  }
  if (task.choices !== undefined) {
    if (type !== 'quiz' || !Array.isArray(task.choices) || task.choices.length !== 4 ||
        !task.choices.every(nonempty) || !integer(task.correctChoice, 3) || task.seconds === 0) invalid();
    result.choices = task.choices;
    result.correctChoice = task.correctChoice;
  } else if (type !== 'challenge' && !task.karaoke && !nonempty(task.answer)) {
    invalid();
  }
  if (task.karaoke && type !== 'music') invalid();
  return result;
}

export function exportProgram(program) {
  return JSON.stringify({ format, version, elements: program }, null, 2);
}

export function importProgram(text) {
  const file = JSON.parse(text);
  if (file?.format !== format || file.version !== version ||
      !Array.isArray(file.elements) || file.elements.length !== roundTypes.size) invalid();
  const seen = new Set();
  return file.elements.map(element => {
    if (!element || roundTypes.get(element.id) !== element.type || !roundTypes.has(element.id) ||
        seen.has(element.id) || !nonempty(element.name) ||
        !Array.isArray(element.tasks) || !element.tasks.length) invalid();
    seen.add(element.id);
    return { id: element.id, type: element.type, name: element.name,
      tasks: element.tasks.map(task => readTask(task, element.type)) };
  });
}

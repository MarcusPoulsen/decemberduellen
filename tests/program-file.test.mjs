import assert from 'node:assert/strict';
import test from 'node:test';
import { elements } from '../app/content.js';
import { exportProgram, importProgram } from '../app/program-file.js';

test('et tilpasset program bevarer opgaver, facit, point og rækkefølge ved eksport og import', () => {
  const program = structuredClone(elements).reverse();
  const quiz = program.find(round => round.type === 'quiz');
  quiz.tasks.reverse();
  quiz.tasks.push({ topic: 'Æbleskiver', prompt: 'Hvad spiser vi?', answer: 'Æbleskiver', seconds: 45, points: 2 });
  const result = importProgram(exportProgram(program));
  assert.deepEqual(result, program);
});

test('en programfil med ukendt version, defekt lynrunde eller usikkert kildelink afvises', () => {
  const file = JSON.parse(exportProgram(elements));
  assert.throws(() => importProgram(JSON.stringify({ ...file, version: 99 })));
  const choice = file.elements[0].tasks.find(task => task.choices);
  const answer = choice.correctChoice;
  choice.correctChoice = 4;
  assert.throws(() => importProgram(JSON.stringify(file)));
  choice.correctChoice = answer;
  file.elements[0].tasks[0].source = 'javascript:void(0)';
  assert.throws(() => importProgram(JSON.stringify(file)));
});

import assert from 'node:assert/strict';

// Uses the local PGlite fixtures from check-weekly-quiz.mjs. Leaves a complete
// draft ready for the publication and player checks.
export async function checkQuizAuthor(db, currentQuestion, weekStart) {
  const bonus = { ...currentQuestion, question: 'What would change this finding?' };
  const questions = Array.from({ length: 36 }, (_, i) => ({ ...currentQuestion, question: 'Event ' + (i + 1) }));
  const id = 'c0000000-0000-4000-8000-000000000123';
  const edit = (member, action, question = bonus, questionId = id, week = weekStart) =>
    db.query('select edit_owned_weekly_quiz_draft($1,$2,$3,$4,$5) as result',
      [member, action, questionId, question && JSON.stringify(question), week]).then(r => r.rows[0].result);
  const batch = (items = questions, extra = bonus) =>
    db.query('select import_weekly_quiz_with_bonus($1,$2,$3,$4) as result',
      [91001, JSON.stringify(items), JSON.stringify(extra), weekStart]).then(r => r.rows[0].result);
  await db.exec('set role authenticated');
  await assert.rejects(batch(), /permission denied/i);
  await db.exec('reset role');
  await assert.rejects(edit(91002, 'append-bonus'), /locked/i);
  await assert.rejects(edit(91001, 'append-bonus', bonus, id, '2000-01-03'), /week changed/i);
  await assert.rejects(edit(91001, 'append-bonus', { ...bonus, explanation: '  ' }), /explain/i);
  await assert.rejects(edit(91001, 'append-bonus', { ...bonus, correctIndex: 4 }), /correct answer/i);
  await assert.rejects(edit(91001, 'append-bonus', { ...bonus, postId: id }), /public Current Events/i);
  await assert.rejects(batch(questions.slice(1)), /36 regular/);
  const first = await edit(91001, 'append-bonus', { ...bonus, authorMember: 91005 });
  assert.equal(first.bonusQuestion.authorMember, 91001);
  assert.equal(first.bonusQuestion.id, id);
  assert.equal(first.questions.length, 0);
  assert.deepEqual(await edit(91001, 'append-bonus'), first);
  await assert.rejects(edit(91005, 'append-bonus', bonus, null), /already filled/i);
  await assert.rejects(edit(91005, 'save-bonus'), /only the question author/i);
  await assert.rejects(edit(91005, 'delete-bonus', null), /only the question author/i);
  await assert.rejects(edit(91001, 'append'), /already in use/i);
  await assert.rejects(batch(), /already filled/i);
  const edited = await edit(91001, 'save-bonus', { ...bonus, question: 'A clearer question?' });
  assert.equal(edited.bonusQuestion.question, 'A clearer question?');
  assert.equal(edited.questions.length, 0, 'Rejected bonus must roll back the 36 regular additions');
  const regular = await edit(91005, 'append', currentQuestion, null);
  assert.equal(regular.position, 1);
  assert.deepEqual(regular.bonusQuestion, edited.bonusQuestion);
  const removed = await edit(91005, 'delete', null, regular.questions[0].id);
  assert.deepEqual(removed.bonusQuestion, edited.bonusQuestion);
  assert.equal((await edit(91001, 'delete-bonus', null)).bonusQuestion, null);
  await assert.rejects(batch(questions, { ...bonus, postId: id }), /public Current Events/i);
  const complete = await batch();
  assert.equal(complete.questions.length, 36);
  assert.equal(complete.questions[35].question, 'Event 36');
  assert.equal(complete.bonusQuestion.question, bonus.question);
  assert.equal(complete.bonusQuestion.authorMember, 91001);
  assert.equal(complete.bonusQuestion.explanation, bonus.explanation);
  await assert.rejects(edit(91001, 'append', currentQuestion, null), /36 question slots/);
  console.log('PASS: separate optional bonus, owner edits, explanations, source validation, atomic full import and permissions.');
  return complete;
}

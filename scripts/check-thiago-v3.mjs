import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const ts = require('typescript');
function load(path, mocks = {}) {
  const exports = {};
  const source = fs.readFileSync(new URL(path, import.meta.url), 'utf8');
  const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2017 } }).outputText;
  vm.runInNewContext(output, { exports, require: name => mocks[name] ?? require(name), Date, Intl, URL });
  return exports;
}
const theory = load('../lib/theory-categories.ts');
const daily = load('../lib/daily-food-categories.ts');
const format = load('../lib/bay-space-quiz-format.ts');
const { parseThiagoV3: parse } = load('../lib/thiago-v3-intake.ts', {
  './theory-categories': theory, './daily-food-categories': daily, './bay-space-quiz-format': format,
});
const sameUrl = 'https://example.org/report';
const { formatThiagoDraft } = load('../lib/thiago-format.ts', {
  './thiago-v3-intake': { parseThiagoV3: parse },
});
const rawNotes = ['# Headline', 'Claim one', sameUrl, 'Claim two', sameUrl, 'Claim three', sameUrl].join('\r\n');
assert.deepEqual([...parse(formatThiagoDraft(rawNotes, 'daily-food')).tagSources], [sameUrl, sameUrl, sameUrl]);
assert.equal(parse(formatThiagoDraft('Title: Report\nFirst paragraph\n\nSecond paragraph', 'theory')).body, 'First paragraph\n\nSecond paragraph');
assert.equal(parse(formatThiagoDraft('Route: Conspiracy\nTitle: Report\nBody: Original notes', 'theory')).body, 'Original notes');
assert.throws(() => formatThiagoDraft('Headline\nUnsourced claim', 'daily-food'), /source URL/);
const events = `Route: Current Events\nCategory: AI Emergence\nHeadline: A theory about facts moves forward\nTag 1: First fact\nSource link: ${sameUrl}\nTag 2: Second fact\nSource link: ${sameUrl}\nTag 3: Third fact\nSource link: ${sameUrl}`;
const event = parse(events);
assert.equal(event.category,'daily-food');
assert.equal(event.section,'AI Emergence');
assert.equal(event.tagSources.length,3);
assert.deepEqual([...event.tagSources],[sameUrl,sameUrl,sameUrl]);
assert.equal(event.sources.length,1);
const expandedEvents = [
  'Route: Current Events',
  'Category: AI Emergence',
  'Headline: Evidence and its limits',
  `Supporting Detail 1: ${'a'.repeat(250)}`,
  `Source link: ${sameUrl}`,
  `Supporting Detail 2: ${'b'.repeat(250)}`,
  'Source link: https://example.org/second',
  'Antithesis: The report does not establish causation.',
  `Source link: ${sameUrl}`,
  `THE BLACK LIGHT: ${'c'.repeat(400 - 'THE BLACK LIGHT: '.length)}`,
  'Topic Tags: research, evidence',
].join('\n');
const expandedEvent = parse(formatThiagoDraft(expandedEvents, 'daily-food'));
assert.equal(expandedEvent.body.split('\n\n').length, 4);
assert.equal(expandedEvent.tags[3].length, 400);
assert.match(expandedEvent.tags[2], /^Antithesis: /);
assert.deepEqual([...expandedEvent.tagSources], [sameUrl, 'https://example.org/second', sameUrl, '']);
assert.throws(() => parse(expandedEvents.replace('a'.repeat(250), 'a'.repeat(251))), /250 characters/);
assert.throws(() => parse(expandedEvents.replace(/(THE BLACK LIGHT: .+)/, '$1c')), /400 characters/);
assert.throws(() => parse(expandedEvents.replace(/^THE BLACK LIGHT: .*\n/m, '')), /paragraph is missing/);
const longBody = `A dream about facts and current events.\n\n${'Original detail. '.repeat(900)}`;
const conspiracy = parse(`Route: Conspiracy\nCategory: Rare Signals\nHeadline: Original account\nBody:\n${longBody}\nTopic Tags: dreams\nSources:\n${sameUrl}`);
assert.equal(conspiracy.category,'theory');
assert.equal(conspiracy.body,longBody.trim());
assert.equal(conspiracy.sources[0],sameUrl);
assert.throws(() => parse(`Route: Conspiracy\nCategory: Fake\nHeadline: No\nBody:\nOriginal`),/Unknown/);
assert.throws(() => parse(`Route: Conspiracy\nCategory: Rare Signals\nHeadline: No\nBody:\n${'x'.repeat(50001)}`),/50,000/);
assert.throws(() => parse(events.replace('Source link: https://example.org/report','Source link: invented')),/Tag 1/);
assert.equal(parse('Headline: Existing legacy article'),null);
assert.equal(parse(JSON.stringify({type:'poll',version:3,question:'Is this possible?',options:['Yes','No']})).kind,'poll');
assert.throws(() => parse(JSON.stringify({type:'poll',version:3,question:'Is this possible?',options:['Yes','yes']})),/differ/);
const question = {question:'What happened?',options:['A','B'],correctIndex:1,explanation:'B was reported.',postId:'00000000-0000-0000-0000-000000000001'};
const quiz = {title:'Weekly current events',weekStart:'2026-11-02',questions:Array.from({length:36},(_,i)=>({...question,question:`What happened ${i}?`}))};
assert.equal(parse(JSON.stringify(quiz)).draft.questions.length,36);
assert.equal(parse(JSON.stringify({...question,type:'quiz-question'})).kind,'quiz-question');
assert.equal(parse(JSON.stringify(question)).question.correctIndex,1);
assert.throws(() => parse(JSON.stringify({...quiz,questions:quiz.questions.slice(1)})),/36/);
console.log('PASS: explicit article routes, source pairing, long body preservation, legacy fallback, Poll and Quiz validation.');

const one = { type: "quiz-question", question: "Source theme?", options: ["A", "B"], correctIndex: 1, explanation: "Source supports B.", postId: "12345678-1234-1234-1234-123456789abc" };
assert.equal(parse(formatThiagoDraft(JSON.stringify(one), "quiz-question")).kind, "quiz-question");
assert.throws(() => formatThiagoDraft(JSON.stringify(one), "quiz"), /36 questions/);
assert.throws(() => formatThiagoDraft(JSON.stringify({ ...one, correctIndex: 2 }), "quiz-question"), /correct answer/);
console.log("PASS: explicit weekly format modes, answer-index validation, no invented source IDs.");
const extra = { ...one, bonus: true };
assert.equal(parse(formatThiagoDraft(JSON.stringify(extra), 'quiz-question')).bonus, true);
assert.equal(parse(formatThiagoDraft(JSON.stringify(one), 'quiz-question')).bonus, false);
assert.throws(() => parse(JSON.stringify({ ...one, bonus: 'true' })), /true or false/);
assert.throws(() => parse(JSON.stringify({ ...one, explanation: '   ' })), /explain/);
const withBonus = { ...quiz, bonusQuestion: question };
const formatted = parse(formatThiagoDraft(JSON.stringify(withBonus), 'quiz')).draft;
assert.equal(formatted.questions.length, 36);
assert.equal(formatted.bonusQuestion.explanation, question.explanation);
assert.equal(formatted.bonusQuestion.postId, question.postId);
assert.throws(() => parse(JSON.stringify({ ...quiz, bonusQuestion: [question, question] })), /Bonus question/);
assert.throws(() => parse(JSON.stringify({ ...quiz, bonusQuestion: { ...one, postId: 'missing' } })), /Current Events article/);
assert.throws(() => parse(JSON.stringify({ ...quiz, questions: [...quiz.questions, extra] })), /36 questions/);
console.log('PASS: optional bonus in single and batch formats, explanation and bonus source validation.');

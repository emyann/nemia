/**
 * A question as data (`question.ts`), one table per function: the strict decoder (`questionsOf`), the `x-shape` marker the output-schema
 * loader expands, a question field known by its schema and never its name, the questions a closeout asks, the answers a person gives
 * refused when they do not fit (`answerRefusal`), and the words the next try reads. Each refusal row breaks one rule and is asserted
 * by its kind and the facts it names. The terminal's numbering is in `numbered.test.ts`; a run's questions asked and answered at the
 * terminal are told in `test/retry.test.ts` and `test/closeouts.test.ts`.
 */
import { beforeAll, describe, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { closeoutSchemaOf, looseAt, parseCloseout } from '../closeout/closeout.ts';
import {
  answerRefusal,
  answersInOrder,
  answerText,
  approvedAnswerText,
  askedQuestions,
  closeoutRefusals,
  expandShapes,
  QUESTIONS_SCHEMA,
  questionFields,
  questionRefusals,
  questionsOf,
  recommendedOf,
  type Answer,
  type Question,
} from './question.ts';
import { parseWorkflow } from '../workflow.ts';
import { names, namesFor, refusedFor } from '../../test/assessed.ts';
import { actorWords, type Actor } from 'objects';

const cut: Question = {
  title: 'How is the card cut?',
  body: 'It is big.',
  options: [
    { label: 'a', meaning: 'The shape and the board first.' },
    { label: 'b', meaning: 'All of it at once.' },
  ],
  recommended: 'a',
  multiple: false,
};

const where: Question = {
  title: 'Where do the answers go?',
  body: 'Either or both.',
  options: [
    { label: 'retry', meaning: 'Into the next try.' },
    { label: 'gate', meaning: 'With the approval.' },
  ],
  recommended: null,
  multiple: true,
};

/** What `questionsOf` gives `value` when it refuses it, or a failure when it decodes. */
const decodeFails = (value: unknown) => {
  const read = questionsOf(value);
  assert.ok(!Array.isArray(read), `${JSON.stringify(value)} decoded`);
  return read.error;
};

describe('questionsOf', () => {
  test('reads a list of questions as it is, an empty one too', () => {
    assert.deepEqual(questionsOf([cut, where]), [cut, where]);
    assert.deepEqual(questionsOf([]), []);
  });
  test('reads a question that takes several answers recommending a list of its labels, one label, or none', () => {
    const many = { ...where, recommended: ['retry', 'gate'] };
    assert.deepEqual(questionsOf([many]), [many]);
    assert.deepEqual(questionsOf([{ ...where, recommended: 'gate' }]), [{ ...where, recommended: 'gate' }]);
    assert.deepEqual(recommendedOf(many), ['retry', 'gate']);
    assert.deepEqual(recommendedOf(cut), ['a']);
    assert.deepEqual(recommendedOf(where), []);
  });
  const { multiple: _, ...without } = cut;
  const rows: Array<[string, unknown, string[]]> = [
    ['REFUSED: a recommended option that is none of the options', [{ ...cut, recommended: 'c' }], ['question 1', '"c"', '("a", "b")']],
    [
      'REFUSED: several labels joined in one string, on a question that takes several',
      [{ ...where, recommended: 'retry, gate' }],
      ['question 1', '"retry, gate"', 'list'],
    ],
    ['REFUSED: a list recommended on a question that takes one', [{ ...cut, recommended: ['a'] }], ['question 1', 'list', '`multiple`']],
    ['REFUSED: a list naming a label that is none of the options', [{ ...where, recommended: ['retry', 'x'] }], ['question 1', '"x"']],
    ['REFUSED: a list naming a label twice', [{ ...where, recommended: ['gate', 'gate'] }], ['question 1', '"gate"', 'twice']],
    ['REFUSED: an option offered twice', [{ ...cut, options: [cut.options[0], cut.options[0]] }], ['question 1', '"a"', 'twice']],
    ['REFUSED: two questions with one title', [cut, { ...where, title: cut.title }], ['"How is the card cut?"', 'two questions']],
    ['REFUSED: a question with no options', [{ ...cut, options: [], recommended: null }], ['question 1', 'no options']],
    [
      'REFUSED: a question missing a key, naming the keys it has and those a question has',
      [without],
      ['question 1', 'body, options, recommended, title', 'body, multiple'],
    ],
    [
      'REFUSED: a question with a key more',
      [cut, { ...where, why: 'x' }],
      ['question 2', 'body, multiple, options,', ' recommended, title, why,'],
    ],
    ['REFUSED: an option missing a key', [{ ...cut, options: [{ label: 'a' }] }], ["question 1's option 1", 'label']],
    ['REFUSED: what is not a list', 'Should we? a) yes b) no', ['not a list']],
    ['REFUSED: a key of the wrong type', [{ ...cut, multiple: 'no' }], ["question 1's `multiple`", 'true or false']],
  ];
  for (const [name, value, facts] of rows) test(name, () => namesFor(name, decodeFails(value), ...facts));
});

/** A step whose `output:` schema holds `properties`, read as the loader reads it. */
const stepWith = (properties: Record<string, unknown>) =>
  parseWorkflow('design', '---\nkind: step\nplace: git\noutput: design.schema.json\n---\nDesign it.\n', () =>
    JSON.stringify({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false }),
  );

/** That `load` throws an `Invalid` with exit 2, whose first cause is `reason` on `field`. */
const loaderRefuses = (load: () => unknown, reason: string, field: string) => assert.throws(load, refusedFor('Invalid', reason, { field }));

describe('expandShapes and questionFields: the `x-shape` marker of a step’s `output:`', () => {
  test('QUESTIONS_SCHEMA is strict, as every schema handed to a harness is', () => {
    assert.equal(looseAt(QUESTIONS_SCHEMA, ''), undefined);
  });
  test('the loader expands a marked field to the strict schema, its title and description kept; nothing of the marker reaches the harness', () => {
    const step = stepWith({ open: { 'x-shape': 'questions', title: 'Scope', description: 'd' }, goal: { type: 'string' } });
    assert.deepEqual(step.output!.schema.properties.open, { ...QUESTIONS_SCHEMA, title: 'Scope', description: 'd' });
    assert.deepEqual(questionFields(step), ['open']);
    const filed = closeoutSchemaOf(step, [step]);
    assert.equal(looseAt(filed, ''), undefined);
    assert.ok(!JSON.stringify(filed).includes('x-shape'), 'the marker never reaches the harness');
  });
  test('REFUSED: a shape it does not know, naming the one there is', () =>
    loaderRefuses(() => stepWith({ open: { 'x-shape': 'poll' } }), 'FieldValueInvalid', 'output'));
  test('REFUSED: a marker beside a schema key', () =>
    loaderRefuses(() => stepWith({ open: { 'x-shape': 'questions', items: { type: 'string' } } }), 'FieldValueInvalid', 'output'));
  test('REFUSED: a marker deeper than a field', () =>
    loaderRefuses(() => stepWith({ open: { type: 'array', items: { 'x-shape': 'questions' } } }), 'FieldValueInvalid', 'output'));
  test('expandShapes leaves a field without the marker as it is, and reports no shape for it', () => {
    const field = { type: 'array', items: { type: 'string' } };
    assert.deepEqual(expandShapes({ open: field }), { properties: { open: field }, shapes: {} });
  });
  test('a `link` and a `commit` expand to a nullable string, each reported with its shape', () => {
    assert.deepEqual(expandShapes({ u: { 'x-shape': 'link' }, c: { 'x-shape': 'commit', description: 'd' }, n: { type: 'number' } }), {
      properties: { u: { type: ['string', 'null'] }, c: { type: ['string', 'null'], description: 'd' }, n: { type: 'number' } },
      shapes: { u: 'link', c: 'commit' },
    });
    const step = stepWith({ u: { 'x-shape': 'link' }, open: { 'x-shape': 'questions' } });
    assert.deepEqual(step.output!.shapes, { u: 'link', open: 'questions' });
  });
  test('REFUSED: a `link` with a key beside the marker', () =>
    loaderRefuses(() => stepWith({ u: { 'x-shape': 'link', format: 'uri' } }), 'FieldValueInvalid', 'output'));
  test('a field frozen with the schema as it was before a list could be recommended still reads as questions', () => {
    const items = QUESTIONS_SCHEMA.items;
    const recommended = { type: ['string', 'null'], description: 'The label of the option you recommend, or null for none.' };
    const former = { ...QUESTIONS_SCHEMA, items: { ...items, properties: { ...items.properties, recommended } } };
    const step = stepWith({ open: { 'x-shape': 'questions' } });
    const frozen = { ...step, output: { ...step.output!, schema: { ...step.output!.schema, properties: { open: former } } } };
    assert.deepEqual(questionFields(frozen), ['open']);
    const said = parseCloseout({ outcome: 'blocked', summary: 's', artifacts: [], needs: 'One.', open: [cut] });
    assert.deepEqual(askedQuestions(frozen, said), [{ field: 'open', questions: [cut] }]);
  });
  test('a question field is known by its schema, never its name', () => {
    const step = stepWith({ open: { type: 'array', items: { type: 'string' } }, asks: { 'x-shape': 'questions' } });
    assert.deepEqual(questionFields(step), ['asks']);
    assert.deepEqual(questionFields(undefined), []);
  });
});

describe('closeoutRefusals: the fields it reads as shapes', () => {
  test('a second standing over the same step writes out no schema', () => {
    const step = stepWith({
      open: { 'x-shape': 'questions' },
      budgets: { 'x-shape': 'budgets' },
      parts: { 'x-shape': 'parts' },
      changes: { 'x-shape': 'changes' },
      goal: { type: 'string' },
    });
    const said = parseCloseout({
      outcome: 'done',
      summary: 's',
      artifacts: [],
      needs: null,
      open: [],
      budgets: [],
      parts: [],
      changes: [],
      goal: 'g',
    });
    assert.ok(!('error' in said), 'the closeout is read');
    const stringify = vi.spyOn(JSON, 'stringify');
    const written = () => stringify.mock.calls.filter(([, replacer]) => typeof replacer === 'function').length;
    try {
      closeoutRefusals(step, said, [step]);
      assert.ok(written() >= 4, 'the first standing writes out each shaped field’s schema');
      stringify.mockClear();
      closeoutRefusals(step, said, [step]);
      assert.equal(written(), 0);
    } finally {
      stringify.mockRestore();
    }
  });
});

describe('askedQuestions', () => {
  test('each question field that decodes and holds a question, in the schema order; none of a field that does not decode', () => {
    const step = stepWith({ later: { 'x-shape': 'questions' }, open: { 'x-shape': 'questions' }, broken: { 'x-shape': 'questions' } });
    const said = parseCloseout({
      outcome: 'blocked',
      summary: 's',
      artifacts: [],
      needs: 'Two questions.',
      open: [cut],
      later: [where],
      broken: [{ ...cut, recommended: 'z' }],
    });
    assert.deepEqual(askedQuestions(step, said), [
      { field: 'later', questions: [where] },
      { field: 'open', questions: [cut] },
    ]);
    assert.deepEqual(askedQuestions(step, parseCloseout({ outcome: 'done', summary: '', artifacts: [], open: [] })), []);
    assert.deepEqual(askedQuestions(step, { error: 'not an object' }), []);
  });
  test('none of a closeout whose fields ask one title twice: an answer names its question by title alone', () => {
    const step = stepWith({ open: { 'x-shape': 'questions' }, later: { 'x-shape': 'questions' } });
    const said = (later: unknown[]) =>
      parseCloseout({ outcome: 'blocked', summary: 's', artifacts: [], needs: 'Two questions.', open: [cut], later });
    assert.deepEqual(askedQuestions(step, said([{ ...where, title: cut.title }])), []);
    assert.deepEqual(askedQuestions(step, said([where])), [
      { field: 'open', questions: [cut] },
      { field: 'later', questions: [where] },
    ]);
  });
});

describe('questionRefusals', () => {
  let step!: import('../workflow.ts').StepSpec;
  beforeAll(() => {
    step = stepWith({ open: { 'x-shape': 'questions' }, later: { 'x-shape': 'questions' }, goal: { type: 'string' } });
  });
  const said = (fields: Record<string, unknown>) =>
    parseCloseout({ outcome: 'blocked', summary: 's', artifacts: [], needs: 'Questions.', goal: 'g', ...fields });
  test('none of questions that read, of a field not given, and of a closeout not there or unreadable', () => {
    assert.deepEqual(questionRefusals(step, said({ open: [cut], later: [{ ...where, recommended: ['retry', 'gate'] }] })), []);
    assert.deepEqual(questionRefusals(step, said({ open: [] })), []);
    assert.deepEqual(questionRefusals(step, undefined), []);
    assert.deepEqual(questionRefusals(step, { error: 'not an object' }), []);
    assert.deepEqual(questionRefusals(undefined, said({ open: 'words' })), []);
  });
  test('REFUSED: a field that does not read as questions, naming the field and why', () => {
    const refused = questionRefusals(step, said({ open: [cut], later: [{ ...where, recommended: 'retry, gate' }] }));
    assert.equal(refused.length, 1);
    names(refused[0], '`later`', 'question 1', '"retry, gate"');
  });
  test('REFUSED: two fields that ask one title', () => {
    const refused = questionRefusals(step, said({ open: [cut], later: [{ ...where, title: cut.title }] }));
    assert.equal(refused.length, 1);
    names(refused[0], JSON.stringify(cut.title));
  });
});

describe('answerRefusal', () => {
  const rows: Array<[string, Question[], Answer[], string[], string?]> = [
    [
      'REFUSED: a label the question does not offer, naming it and the options',
      [cut, where],
      [
        { question: cut.title, chose: ['c'] },
        { question: where.title, chose: ['gate'] },
      ],
      ['"How is the card cut?"', '"c"', '"a", "b"'],
    ],
    [
      'REFUSED: two labels on a question that takes one',
      [cut, where],
      [
        { question: cut.title, chose: ['a', 'b'] },
        { question: where.title, chose: ['gate'] },
      ],
      ['"How is the card cut?"', 'one option', '"a" and "b"'],
    ],
    [
      'REFUSED: an answer to a question not asked',
      [cut, where],
      [
        { question: 'Something else?', chose: [] },
        { question: cut.title, chose: ['a'] },
      ],
      ['"Something else?"', 'does not ask'],
    ],
    [
      'REFUSED: a question left with neither a choice nor words',
      [cut, where],
      [
        { question: cut.title, chose: [], own: '  ' },
        { question: where.title, chose: ['gate'] },
      ],
      ['"How is the card cut?"', 'not answered'],
    ],
    ['REFUSED: a question left out', [cut, where], [{ question: cut.title, chose: ['a'] }], ['"Where do the answers go?"', 'not answered']],
    [
      'REFUSED: a question answered twice',
      [cut, where],
      [
        { question: cut.title, chose: ['a'] },
        { question: cut.title, chose: ['b'] },
      ],
      ['"How is the card cut?"', 'twice'],
    ],
    ['REFUSED: an empty list to a step that asks no questions now, naming `answers`', [], [], ['asks no questions', 'without `answers`']],
    ['REFUSED: any answer to a step that asks none', [], [{ question: cut.title, chose: ['a'] }], ['asks no questions']],
    [
      'REFUSED: to a step that asks none, naming the terminal’s flags when given them',
      [],
      [],
      ['asks no questions', 'with --message "<words>", without --answer.'],
      'with --message "<words>", without --answer',
    ],
  ];
  for (const [name, questions, answers, facts, instead] of rows)
    test(name, () => namesFor(name, answerRefusal(questions, answers, instead), ...facts));
});

test('answersInOrder: one a question in the order asked, own words trimmed and left out where blank, `none` only where true', () => {
  const answers: Answer[] = [
    { question: where.title, chose: [], own: '  Neither, yet. ', none: true },
    { question: cut.title, chose: ['a'], own: '  ', none: false },
  ];
  assert.deepEqual(answersInOrder([cut, where], answers), [
    { question: cut.title, chose: ['a'] },
    { question: where.title, chose: [], own: 'Neither, yet.', none: true },
  ]);
});

describe('answerText and approvedAnswerText', () => {
  test('answerText says each answer in the order asked, the note, and who answered', () => {
    const text = answerText(
      [cut, where],
      [
        { question: where.title, chose: ['retry', 'gate'], own: 'Both, the gate later.' },
        { question: cut.title, chose: ['a'] },
      ],
      ' Thanks. ',
    );
    assert.equal(
      text,
      [
        'Answers to your questions:',
        '',
        '1. How is the card cut?',
        '   Chose: a — The shape and the board first.',
        '',
        '2. Where do the answers go?',
        '   Chose: retry — Into the next try.',
        '   Chose: gate — With the approval.',
        '   In my own words: Both, the gate later.',
        '',
        'Note: Thanks.',
        '',
        'Answered by: the person, on the board',
      ].join('\n'),
    );
    assert.equal(
      answerText([cut], [{ question: cut.title, chose: [], own: 'Neither.' }]),
      'Answers to your questions:\n\n1. How is the card cut?\n   In my own words: Neither.\n\nAnswered by: the person, on the board',
    );
    assert.equal(
      answerText([cut], [{ question: cut.title, chose: [], none: true }]),
      'Answers to your questions:\n\n1. How is the card cut?\n   None of these: none of the options fits.\n\nAnswered by: the person, on the board',
    );
    assert.equal(
      answerText([cut], [{ question: cut.title, chose: [], none: true, own: 'Cut it three ways.' }]),
      'Answers to your questions:\n\n1. How is the card cut?\n   None of these: none of the options fits.\n   In my own words: Cut it three ways.\n\nAnswered by: the person, on the board',
    );
  });
  test('approvedAnswerText says whose questions they answer, each in the order asked, the note, and who answered', () => {
    const text = approvedAnswerText(
      'design',
      [cut, where],
      [
        { question: where.title, chose: ['gate'] },
        { question: cut.title, chose: ['b'], own: 'Fine.' },
      ],
      ' Go. ',
    );
    assert.equal(
      text,
      [
        "The person's answers to design's questions:",
        '',
        '1. How is the card cut?',
        '   Chose: b — All of it at once.',
        '   In my own words: Fine.',
        '',
        '2. Where do the answers go?',
        '   Chose: gate — With the approval.',
        '',
        'Note: Go.',
        '',
        'Answered by: the person, on the board',
      ].join('\n'),
    );
    assert.ok(!approvedAnswerText('design', [cut], [{ question: cut.title, chose: ['a'] }]).includes('Answers to your questions'));
  });
  test('each says where the person answered: at the terminal when it says so, on the board by default', () => {
    const answers = [{ question: cut.title, chose: ['a'] }];
    assert.ok(
      answerText([cut], answers, undefined, 'the person, at the terminal').endsWith('\n\nAnswered by: the person, at the terminal'),
    );
    assert.ok(
      approvedAnswerText('design', [cut], answers, 'n', 'the person, at the terminal').endsWith(
        'Note: n\n\nAnswered by: the person, at the terminal',
      ),
    );
    assert.ok(answerText([cut], answers).endsWith('\n\nAnswered by: the person, on the board'));
    assert.ok(approvedAnswerText('design', [cut], answers).endsWith('\n\nAnswered by: the person, on the board'));
  });
  test("each says who answered in the actor's words, where they are handed", () => {
    const answers = [{ question: cut.title, chose: ['a'] }];
    const actors: Array<[Actor, readonly string[]]> = [
      [{ kind: 'user', user: 'owner', token: 'laptop' }, ['laptop']],
      [{ kind: 'user', user: 'operator', token: 'ops' }, ['operator', 'ops']],
      [{ kind: 'agent', agent: 'review', run: 'r-1', step: 'review' }, ['review', 'r-1/review']],
    ];
    for (const [actor, named] of actors) {
      for (const text of [
        answerText([cut], answers, undefined, actorWords(actor)),
        approvedAnswerText('design', [cut], answers, 'n', actorWords(actor)),
      ]) {
        const last = text.split('\n\n').at(-1) ?? '';
        assert.equal(last, `Answered by: ${actorWords(actor)}`, `the last block is who answered, ${JSON.stringify(actor)}`);
        for (const name of named) assert.ok(last.includes(name), `${last} names ${name}`);
      }
    }
  });
});

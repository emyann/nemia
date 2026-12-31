/**
 * The mask over a secret's value (`secret-mask.ts`): the forms it looks for, and that a text that comes in pieces is masked as the same
 * text whole, wherever it is cut. What one step passes, holds back and masks is `maskCut`'s contract, proved, and has no row here.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'vitest';
import { byteMask, maskedJson, maskedText, masksOf } from './secret-mask.ts';

describe('masksOf: what is looked for of the values given', () => {
  const ROWS: readonly { name: string; values: string[]; masks: string[] }[] = [
    { name: 'a value of 7 characters is not looked for', values: ['1234567'], masks: [] },
    { name: 'a value of 8 is', values: ['12345678'], masks: ['12345678'] },
    {
      name: 'a quote and a line break are looked for as given and as JSON writes them',
      values: ['a"b\nc-end'],
      masks: ['a\\"b\\nc-end', 'a"b\nc-end'],
    },
    { name: 'one value given twice is looked for once', values: ['12345678', '12345678'], masks: ['12345678'] },
    { name: 'the longest comes first', values: ['12345678', '123456789'], masks: ['123456789', '12345678'] },
  ];
  for (const { name, values, masks } of ROWS) test(name, () => assert.deepEqual(masksOf(values), masks));
});

describe('byteMask: a text cut anywhere is masked as it is whole', () => {
  const masks = masksOf(['token-é-12', 'token-é-1234', 'say "so"\n']);
  const text = Buffer.from('é token-é-1234é|token-é-12|token-é-123|to|say "so"\n|{"a":"say \\"so\\"\\n"} token-é-1');
  const whole = 'é ***é|***|***3|to|***|{"a":"***"} token-é-1';
  test('at every byte, in two pieces', () => {
    for (let cut = 0; cut <= text.length; cut++) {
      const mask = byteMask(masks);
      const written = Buffer.concat([mask.write(text.subarray(0, cut)), mask.write(text.subarray(cut)), mask.end()]);
      assert.equal(written.toString('utf8'), whole, `cut at ${cut}`);
    }
  });
  test('a byte at a time', () => {
    const mask = byteMask(masks);
    const written = [...text].map((byte) => mask.write(Buffer.from([byte])));
    assert.equal(Buffer.concat([...written, mask.end()]).toString('utf8'), whole);
  });
  test('a chunk that holds nothing to mask is handed on as it is', () => {
    const chunk = Buffer.from([0xff, 0x00, 0xc3]);
    assert.equal(byteMask(masks).write(chunk), chunk);
  });
});

test('maskedText: a text cut short loses an end that may begin a value, and a whole one keeps it', () => {
  const masks = masksOf(['12345678']);
  assert.equal(maskedText(masks, 'a 12345678 b 1234', true), 'a *** b ');
  assert.equal(maskedText(masks, 'a 12345678 b 1234'), 'a *** b 1234');
});

test('maskedJson: every text of a value is masked, a key and one deep inside among them, and nothing else changes', () => {
  const given = { command: 'curl 12345678', '12345678': [{ deep: '12345678' }, 12345678, null, true] };
  assert.deepEqual(maskedJson(masksOf(['12345678']), given), { command: 'curl ***', '***': [{ deep: '***' }, 12345678, null, true] });
});

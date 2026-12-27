import assert from 'node:assert/strict';
import test from 'node:test';
import { calculate } from '../src/utils/calculator.ts';

test('四则运算遵循优先级，支持括号、负数和十进制小数', () => {
  for (const [text, expected] of [
    ['2 + 3 × 4', '14'],
    ['(2 + 3) * 4', '20'],
    ['-(2 + 3) ÷ -2', '2.5'],
    ['8/4/2', '1'],
    ['.1 + 0.2', '0.3'],
    ['9007199254740993 − 9007199254740992', '1'],
    ['1e-6 / 10', '1e-7'],
    ['9999999999999999 + 1', '1e+16'],
  ]) {
    assert.equal(calculate(text).display, expected, text);
  }
});

test('加减单独的百分比时使用当前结果为基数', () => {
  for (const [text, expected] of [
    ['10%', '0.1'],
    ['200 + 10%', '220'],
    ['100 + 10% + 10%', '121'],
    ['100 - 20%', '80'],
    ['200 × 10%', '20'],
    ['200 ÷ 10%', '2000'],
    ['(20+30) + (5+5)%', '55'],
    ['200 + 10% × 20', '202'],
  ]) {
    assert.equal(calculate(text).display, expected, text);
  }
});

test('连续计算保留未舍入的值，手动修改数字后以新输入为准', () => {
  const third = calculate('1/3');
  assert.equal(third.display, '0.3333333333333333');
  assert.equal(calculate(third.display + '×3', third).display, '1');
  assert.equal(calculate(third.display + '9 - ' + third.display, third).display, '9e-17');
  assert.equal(calculate('0.33×3', third).display, '0.99');
});

test('区分尚未完成的算式、非法输入和运算错误', () => {
  assert.deepEqual(calculate('(2+3'), { error: '括号未闭合', incomplete: true });
  assert.deepEqual(calculate('1/(3-3)'), { error: '不能除以零', incomplete: false });
  for (const text of ['', '1+', '-', '3×(', '.']) {
    assert.equal(calculate(text).incomplete, true, text);
  }
  for (const text of [
    '1..2',
    '1 2',
    '()',
    '2)',
    '2(3)',
    '1%%',
    '2**4',
    'alert(1)',
    '1e99999999',
    '('.repeat(65),
    '2'.repeat(2049),
  ]) {
    assert.equal(calculate(text).incomplete, false, text);
  }
});

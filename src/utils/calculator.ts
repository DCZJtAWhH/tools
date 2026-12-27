import Decimal from 'decimal.js';

const Calculation = Decimal.clone({ precision: 40, toExpNeg: -7, toExpPos: 16 });
export const maxExpressionLength = 2048;

export interface Result {
  display: string;
  exact: string;
}

export function normalizeOperators(text: string) {
  return text.replaceAll('*', '×').replaceAll('/', '÷').replaceAll('−', '-');
}

class CalculationError extends Error {
  incomplete: boolean;

  constructor(message: string, incomplete = false) {
    super(message);
    this.incomplete = incomplete;
  }
}

// Only replace a complete, unedited leading result when continuing a calculation.
export function continuesResult(text: string, result: Result) {
  return text.startsWith(result.display) && !/^[.\deE]/.test(text.slice(result.display.length));
}

function checkExponent(number: string) {
  const exponent = number.split(/[eE]/)[1];
  if (exponent && Math.abs(Number(exponent)) > 1_000_000) throw new CalculationError('指数超出范围');
}

export function calculate(expression: string, previous?: Result): Result | { error: string; incomplete: boolean } {
  try {
    if (expression.length > maxExpressionLength) throw new CalculationError('算式过长，请分步计算');
    const source =
      previous && continuesResult(expression, previous)
        ? previous.exact + expression.slice(previous.display.length)
        : expression;
    const tokens = normalizeOperators(source).match(/(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|\S/g) ?? [];
    let index = 0;

    function factor(depth: number) {
      const sign = tokens[index];
      if (sign === '-' || sign === '+') index++;
      const token = tokens[index++];
      let value: Decimal;
      if (token === '(') {
        if (depth >= 64) throw new CalculationError('括号嵌套过多');
        value = sum(depth + 1);
        if (tokens[index] !== ')') throw new CalculationError('括号未闭合', !tokens[index]);
        index++;
      } else if (!token || token === '.') {
        throw new CalculationError(depth ? '括号未闭合' : '算式未完成', true);
      } else if (/^[.\d]/.test(token)) {
        checkExponent(token);
        value = new Calculation(token);
      } else {
        throw new CalculationError(token === ')' ? '括号未匹配' : '请检查算式');
      }

      if (sign === '-') value = value.negated();
      const percent = tokens[index] === '%';
      if (percent) {
        index++;
        value = value.div(100);
      }
      return { value, percent };
    }

    function product(depth: number) {
      let { value, percent } = factor(depth);
      while (tokens[index] === '×' || tokens[index] === '÷') {
        const op = tokens[index++];
        const right = factor(depth).value;
        if (op === '÷' && right.isZero()) throw new CalculationError('不能除以零');
        value = op === '×' ? value.times(right) : value.div(right);
        percent = false;
      }
      return { value, percent };
    }

    function sum(depth: number): Decimal {
      let total = product(depth).value;
      while (tokens[index] === '+' || tokens[index] === '-') {
        const op = tokens[index++];
        const { value, percent } = product(depth);
        // Only a standalone percentage on the right means a relative change.
        const amount = percent ? total.times(value) : value;
        total = op === '+' ? total.plus(amount) : total.minus(amount);
      }
      return total;
    }

    const value = sum(0);
    if (index !== tokens.length) throw new CalculationError(tokens[index] === ')' ? '括号未匹配' : '请检查算式');
    const display = value.toSignificantDigits(16).toString();
    const exact = value.toString();
    checkExponent(display);
    checkExponent(exact);
    return { display, exact };
  } catch (error) {
    if (!(error instanceof CalculationError)) throw error;
    return { error: error.message, incomplete: error.incomplete };
  }
}

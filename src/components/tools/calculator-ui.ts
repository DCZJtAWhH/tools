import { calculate, continuesResult, maxExpressionLength, normalizeOperators, type Result } from '~/utils/calculator';

export function setupCalculator(root: HTMLElement, signal: AbortSignal) {
  const panel = root.querySelector('fieldset')!;
  const input = root.querySelector('input')!;
  const output = root.querySelector('output')!;
  const feedback = root.querySelector<HTMLElement>('#feedback')!;
  const status = root.querySelector<HTMLElement>('[data-status]')!;
  const copyButton = root.querySelector<HTMLButtonElement>('[data-copy]')!;
  const list = root.querySelector('ol')!;
  const template = root.querySelector('template')!;
  const empty = root.querySelector<HTMLElement>('[data-empty]')!;
  const clear = root.querySelector<HTMLButtonElement>('[data-clear]')!;
  const toggle = root.querySelector<HTMLButtonElement>('[data-toggle]')!;
  const history = root.querySelector<HTMLElement>('#history')!;

  let confirmed: Result | undefined;
  let previous: Result | undefined;

  let noticeTimer: number | undefined;
  function notify(text: string) {
    window.clearTimeout(noticeTimer);
    status.textContent = text;
    noticeTimer = window.setTimeout(() => (status.textContent = ''), 2200);
  }

  // Browsers reset a text field's scroll position after blur.
  function revealEnd() {
    if (document.activeElement !== input && input.selectionEnd === input.value.length) {
      input.scrollLeft = input.scrollWidth;
    }
  }

  function render(confirm = false) {
    const text = input.value;
    if (previous && !continuesResult(text, previous)) previous = undefined;
    const result = calculate(text, previous);
    const valid = 'display' in result;
    const error = !valid && (confirm || !result.incomplete) && text.trim() ? result.error : '';
    feedback.textContent = error;
    input.setAttribute('aria-invalid', String(Boolean(error)));
    copyButton.disabled = !valid;
    const display = valid ? result.display : text ? '' : '0';
    output.value = display;
    output.style.setProperty('--digits', String(Math.max(1, display.length)));
    revealEnd();
    if (confirm && valid) {
      confirmed = result;
      record(text, result, previous);
    }
  }

  function replace(text: string, start = 0, end = input.value.length) {
    input.setRangeText(text, start, end, 'end');
    confirmed = undefined;
    render();
  }

  function resume(result: Result) {
    previous = result;
    replace(result.display);
    confirmed = result;
  }

  async function copy(node: HTMLElement) {
    const value = node.textContent;
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      if (!signal.aborted) notify('已复制结果');
    } catch {
      if (signal.aborted || !node.isConnected) return;
      const range = document.createRange();
      range.selectNodeContents(node);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      notify('结果已选中，请手动复制');
    }
  }

  function updateHistory() {
    empty.hidden = Boolean(list.childElementCount);
    clear.disabled = !list.childElementCount;
  }

  function focusCalculator() {
    panel.focus({ preventScroll: true });
    panel.scrollIntoView({ block: 'nearest' });
  }

  function record(text: string, result: Result, seed?: Result) {
    const item = template.content.querySelector('li')!.cloneNode(true) as HTMLLIElement;
    const expression = item.querySelector<HTMLButtonElement>('[data-expression]')!;
    const answer = item.querySelector<HTMLButtonElement>('[data-result]')!;
    expression.textContent = text;
    answer.textContent = result.display;
    expression.onclick = () => {
      previous = seed;
      replace(text);
      focusCalculator();
    };
    answer.onclick = () => {
      resume(result);
      focusCalculator();
    };
    item.querySelector<HTMLButtonElement>('[data-copy]')!.onclick = () => copy(answer);
    item.querySelector<HTMLButtonElement>('[data-delete]')!.onclick = () => {
      item.remove();
      updateHistory();
    };
    list.prepend(item);
    list.scrollTop = 0;
    updateHistory();
  }

  function toggleSign() {
    if (input.value.length > maxExpressionLength) return;
    if (confirmed) resume(confirmed);
    const end = input.selectionEnd ?? input.value.length;
    const left = input.value.slice(0, end).trimEnd().replace(/%$/, '');
    let start = left.length;
    if (left.endsWith(')')) {
      let depth = 0;
      do {
        start--;
        if (left[start] === ')') depth++;
        if (left[start] === '(') depth--;
      } while (start && depth);
    } else {
      start -= left.match(/[\d.]+(?:[eE][+-]?\d+)?$/)?.[0].length ?? 0;
    }
    const prefix = left.slice(0, start);
    const negative = /(?:^|[+\-×÷(])\s*-$/.test(prefix);
    if (previous && start <= 1) {
      previous = { display: flip(previous.display), exact: flip(previous.exact) };
    }
    replace(negative ? '' : '-', negative ? start - 1 : start, start);
    const cursor = end + (negative ? -1 : 1);
    input.setSelectionRange(cursor, cursor);
  }

  function flip(value: string) {
    return value.startsWith('-') ? value.slice(1) : '-' + value;
  }

  function press(key: string) {
    const start = input.selectionStart ?? 0;
    const end = input.selectionEnd ?? start;
    if (key === '=') {
      if (!confirmed) render(true);
    } else if (key === 'AC') {
      replace('');
    } else if (key === 'Backspace') {
      replace('', start === end ? Math.max(0, start - 1) : start, end);
    } else if (key === '±') {
      toggleSign();
    } else if (confirmed) {
      previous = /^[+\-×÷%]$/.test(key) ? confirmed : undefined;
      replace(previous ? previous.display + key : key);
    } else {
      replace(key, start, end);
    }
    if (document.activeElement === input && (confirmed || key === 'AC')) panel.focus({ preventScroll: true });
  }

  const keypad = root.querySelector<HTMLElement>('[data-keypad]')!;
  keypad.addEventListener(
    'click',
    (event) => {
      const key = (event.target as HTMLElement).closest<HTMLElement>('[data-key]')?.dataset.key;
      if (!key) return;
      // Keep Enter available for calculation after a pointer click, and for
      // activating the selected button when navigating the keypad with Tab.
      if (event.detail > 0) panel.focus({ preventScroll: true });
      press(key);
    },
    { signal }
  );

  function acceptsInput(target: EventTarget | null) {
    return (
      target === document.body ||
      target === document.querySelector('main') ||
      (target instanceof Node && root.contains(target))
    );
  }

  document.addEventListener(
    'keydown',
    (event) => {
      if (event.isComposing || event.defaultPrevented || !acceptsInput(event.target)) return;
      const selectAll = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a';
      const moveCaret = ['Home', 'End', 'ArrowLeft', 'ArrowRight'].includes(event.key);
      if (event.target === input || event.target === panel) {
        if (selectAll || (moveCaret && !event.altKey)) {
          confirmed = undefined;
          input.focus({ preventScroll: true });
          return;
        }
      }
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === 'Enter' && event.target instanceof HTMLButtonElement) return;
      let key = normalizeOperators(event.key);
      if (key === 'Escape') key = 'AC';
      if (key === 'Enter') key = '=';
      if (!['AC', 'Backspace'].includes(key) && !/^[\d.+\-×÷%()=]$/.test(key)) return;
      event.preventDefault();
      if (event.target !== input && event.target !== panel) panel.focus({ preventScroll: true });
      press(key);
    },
    { signal }
  );

  input.addEventListener('blur', () => requestAnimationFrame(revealEnd), { signal });
  input.addEventListener(
    'input',
    () => {
      confirmed = undefined;
      const start = input.selectionStart;
      const end = input.selectionEnd;
      input.value = normalizeOperators(input.value);
      input.setSelectionRange(start, end);
      render();
    },
    { signal }
  );
  input.addEventListener(
    'pointerdown',
    () => {
      confirmed = undefined;
    },
    { signal }
  );
  document.addEventListener(
    'paste',
    (event) => {
      if (!event.clipboardData || !acceptsInput(event.target)) return;
      event.preventDefault();
      const text = normalizeOperators(event.clipboardData.getData('text').replace(/\s+/g, ' ').trim());
      if (!text) return;
      if (confirmed) {
        previous = undefined;
        replace(text);
      } else {
        replace(text, input.selectionStart ?? 0, input.selectionEnd ?? 0);
      }
      if (event.target !== input) focusCalculator();
    },
    { signal }
  );

  toggle.addEventListener(
    'click',
    () => {
      const expanded = toggle.getAttribute('aria-expanded') === 'false';
      toggle.setAttribute('aria-expanded', String(expanded));
      toggle.querySelector('span')!.textContent = expanded ? '收起' : '展开';
      history.classList.toggle('hidden', !expanded);
      history.classList.toggle('flex', expanded);
      if (expanded) history.scrollIntoView({ block: 'nearest' });
    },
    { signal }
  );
  copyButton.addEventListener('click', () => copy(output), { signal });
  clear.addEventListener(
    'click',
    () => {
      list.replaceChildren();
      updateHistory();
    },
    { signal }
  );

  function reset() {
    confirmed = previous = undefined;
    list.replaceChildren();
    updateHistory();
    replace('');
  }

  window.addEventListener('pagehide', reset, { signal });
  reset();
  panel.disabled = false;
}

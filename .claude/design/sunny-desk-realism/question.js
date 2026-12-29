function createDeskQuestion(root) {
  const style = document.createElement('style')
  style.textContent = `
    .desk-question {
      position: absolute;
      left: 7%;
      right: 7%;
      top: 54%;
      transform: translateY(-50%);
      padding: 5.5cqi;
      border: .35cqi solid #fff;
      border-radius: 6cqi;
      background: rgb(255 254 250 / .94);
      box-shadow: 0 3cqi 8cqi rgb(51 37 33 / .17);
      text-align: center;
      font: 500 4cqi/1.35 Onest, system-ui, sans-serif;
      color: #242a40;
    }
    .desk-question__title {
      margin: 0;
      font: 700 9cqi/1.2 Onest, system-ui, sans-serif;
    }
    .desk-question__hint {
      color: #3b4263;
      margin: 1.6cqi 0 4.4cqi;
    }
    .desk-question__options {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 3cqi;
    }
    .desk-question__option {
      position: relative;
      inset: auto;
      display: grid;
      place-items: center;
      min-height: max(44px, 19cqi);
      padding: 0;
      border-radius: 3.5cqi;
      border: .45cqi solid #9db5e9;
      background: #f0f5ff;
      color: #2549c5;
      font: 700 6.5cqi/1 Onest, system-ui, sans-serif;
      cursor: pointer;
    }
    .desk-question__option:hover:not([aria-disabled]) {
      border-color: #4573f4;
      background: #e4edff;
    }
    .desk-question__option:focus-visible {
      outline: .7cqi solid #2549c5;
      outline-offset: .6cqi;
    }
    .desk-question__option:active:not([aria-disabled]) {
      box-shadow: inset 0 1cqi 1.5cqi rgb(37 73 197 / .15);
    }
    .desk-question__option[aria-disabled] {
      cursor: default;
    }
    .desk-question__option[data-mark="✓"] {
      color: #246412;
      border-color: #46872b;
      background: #e0f6d5;
    }
    .desk-question__option[data-mark="×"] {
      color: #a22323;
      border-color: #c73a3a;
      background: #ffe4e4;
    }
    .desk-question__option::after {
      content: attr(data-mark);
      position: absolute;
      right: 2.5cqi;
      font-size: 4.8cqi;
    }
  `
  const card = document.createElement('div')
  card.className = 'desk-question'
  function element(tag, name, text, parent = card) {
    const node = document.createElement(tag)
    node.className = 'desk-question__' + name
    node.textContent = text
    parent.append(node)
    return node
  }
  const title = element('h1', 'title', '7 × 8 = ?')
  title.tabIndex = -1
  title.setAttribute('aria-label', 'Сколько будет семь умножить на восемь?')
  const hint = element('p', 'hint', 'Выберите один ответ')
  hint.setAttribute('role', 'status')
  const options = element('div', 'options', '')
  const answers = [48, 54, 56, 64].map(value => {
    const button = element('button', 'option', String(value), options)
    button.type = 'button'
    button.addEventListener('click', () => {
      if (button.hasAttribute('aria-disabled')) return
      const correct = value === 7 * 8
      button.dataset.mark = correct ? '✓' : '×'
      hint.textContent = correct ? 'Верно!' : 'Неверно. Попробуйте ещё раз'
      for (const option of answers) {
        if (correct || option === button) option.setAttribute('aria-disabled', 'true')
      }
    })
    return button
  })
  root.append(style, card)
  return function reset() {
    hint.textContent = 'Выберите один ответ'
    for (const button of answers) {
      delete button.dataset.mark
      button.removeAttribute('aria-disabled')
    }
  }
}

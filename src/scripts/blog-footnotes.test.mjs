import assert from 'node:assert/strict';
import test from 'node:test';
import { footnoteScrollTop, initialiseBlogFootnotes } from './blog-footnotes.ts';

const linkSelector = 'a[data-footnote-ref], a[data-footnote-backref]';

function preview({ mobile = false, hash = '', reduced = true } = {}) {
  const saved = new Map();
  const install = (key, value) => {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  };
  const state = { top: 500, note: 48000, paragraph: 1000, edge: mobile ? 84 : 12, now: 0 };
  const frames = new Map();
  const timers = new Map();
  const observers = [];
  let sequence = 0;
  class ElementStub extends EventTarget {
    attrs = new Map();
    dataset = {};
    scrollTop = mobile ? state.top : 0;
    scrollHeight = 55000;
    clientHeight = 850;
    getBoundingClientRect() {
      return { top: this.position?.() ?? 0 };
    }
    setAttribute(key, value) {
      this.attrs.set(key, value);
    }
    getAttribute(key) {
      return this.attrs.get(key) ?? null;
    }
    hasAttribute(key) {
      return this.attrs.has(key);
    }
    removeAttribute(key) {
      this.attrs.delete(key);
    }
    matches(selector) {
      return (
        (selector === '[data-footnote-ref]' && this === ref) ||
        (selector === '[data-footnotes] li[id]' && this === note)
      );
    }
    closest(selector) {
      return selector === linkSelector ? this : this === ref ? paragraph : null;
    }
    focus(options) {
      assert.equal(options.preventScroll, true);
    }
    scrollTo({ top, behavior }) {
      assert.equal(behavior, 'instant');
      this.scrollTop = state.top = top;
    }
  }
  const page = new ElementStub();
  const article = new ElementStub();
  const paper = new ElementStub();
  const paragraph = new ElementStub();
  const ref = new ElementStub();
  const backref = new ElementStub();
  const note = new ElementStub();
  const nodes = { ref, note };
  page.querySelector = () => article;
  article.querySelector = () => ref;
  article.contains = (element) => Object.values(nodes).includes(element);
  paper.position = () => state.edge;
  paragraph.position = () => state.paragraph - state.top;
  ref.position = () => state.paragraph + 300 - state.top;
  note.position = () => state.note - state.top;
  ref.setAttribute('href', '#note');
  backref.setAttribute('href', '#ref');
  const windowStub = new EventTarget();
  Object.assign(windowStub, {
    scrollY: mobile ? 0 : state.top,
    innerHeight: 850,
    matchMedia: () => ({ matches: reduced }),
    setTimeout: (callback) => {
      const id = ++sequence;
      timers.set(id, callback);
      return id;
    },
    scrollTo: ({ top, behavior }) => {
      assert.equal(behavior, 'instant');
      state.top = windowStub.scrollY = top;
    },
  });
  const documentStub = new EventTarget();
  Object.assign(documentStub, {
    querySelector: (selector) => (selector === '.blog-post-page' ? page : paper),
    getElementById: (id) => nodes[id],
    scrollingElement: { scrollHeight: 55000 },
  });
  const location = { hash };
  const history = {
    state: null,
    pushState: (_, __, hash) => {
      location.hash = hash;
    },
  };
  install('Element', ElementStub);
  install('document', documentStub);
  install('window', windowStub);
  install('location', location);
  install('history', history);
  install('performance', { now: () => state.now });
  install('getComputedStyle', () => ({ overflowY: mobile ? 'auto' : 'visible' }));
  install(
    'ResizeObserver',
    class {
      constructor(callback) {
        observers.push(callback);
      }
      observe() {}
      disconnect() {}
    },
  );
  install('requestAnimationFrame', (callback) => {
    const id = ++sequence;
    frames.set(id, callback);
    return id;
  });
  install('cancelAnimationFrame', (id) => frames.delete(id));
  install('clearTimeout', (id) => timers.delete(id));
  initialiseBlogFootnotes();
  return {
    state,
    page,
    window: windowStub,
    location,
    frame(now = state.now) {
      state.now = now;
      const callbacks = [...frames.values()];
      frames.clear();
      callbacks.forEach((callback) => callback(now));
    },
    resize() {
      observers.forEach((callback) => callback());
    },
    click(back = false, modifiers = {}) {
      const event = new Event('click', { cancelable: true });
      Object.defineProperty(event, 'target', { value: back ? backref : ref });
      Object.assign(event, { button: 0, ...modifiers });
      article.dispatchEvent(event);
      return event.defaultPrevented;
    },
    restore() {
      for (const [key, descriptor] of saved) {
        if (descriptor) Object.defineProperty(globalThis, key, descriptor);
        else delete globalThis[key];
      }
    },
  };
}

test('destinations are clamped at both ends of the reading container', () => {
  assert.equal(footnoteScrollTop(10, -50, 100, 500), 0);
  assert.equal(footnoteScrollTop(10, 900, 100, 500), 500);
});

test('desktop footnotes align inside the visible paper, not at the window top', () => {
  const view = preview();
  try {
    assert(view.click());
    view.frame();
    assert.equal(view.state.top, 47972);
    assert.equal(view.page.scrollTop, 0);
    assert.equal(view.location.hash, '#note');
  } finally {
    view.restore();
  }
});

test('mobile backrefs scroll only the article and return to the paragraph', () => {
  const view = preview({ mobile: true });
  try {
    view.click(true);
    view.frame();
    assert.equal(view.page.scrollTop, 900);
    assert.equal(view.window.scrollY, 0);
  } finally {
    view.restore();
  }
});

test('late media and the moving mobile header are corrected until user input', () => {
  const view = preview({ mobile: true });
  try {
    view.click();
    view.frame();
    view.state.note += 400;
    view.state.edge = 12;
    view.resize();
    view.frame(700);
    assert.equal(view.state.top, 48372);
    view.window.dispatchEvent(new Event('wheel'));
    view.state.note += 200;
    view.resize();
    view.frame(1000);
    assert.equal(view.state.top, 48372);
  } finally {
    view.restore();
  }
});

test('a new article navigation cancels the previous footnote animation', () => {
  const view = preview({ reduced: false });
  try {
    view.click();
    view.frame(100);
    const current = view.state.top;
    view.window.dispatchEvent(new Event('blog:anchor-navigate'));
    view.frame(500);
    assert.equal(view.state.top, current);
  } finally {
    view.restore();
  }
});

test('direct footnote links align on initialization, modified clicks stay native', () => {
  const view = preview({ mobile: true, hash: '#note' });
  try {
    view.frame();
    assert.equal(view.state.top, 47900);
    assert.equal(view.click(false, { ctrlKey: true }), false);
  } finally {
    view.restore();
  }
});

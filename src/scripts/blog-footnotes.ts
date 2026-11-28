const footnoteLinkSelector = 'a[data-footnote-ref], a[data-footnote-backref]';
const navigationEvent = 'blog:anchor-navigate';

export const footnoteScrollTop = (
  current: number,
  targetTop: number,
  readingTop: number,
  maximum: number,
) => Math.min(Math.max(0, maximum), Math.max(0, current + targetTop - readingTop));

export const initialiseBlogFootnotes = () => {
  const page = document.querySelector<HTMLElement>('.blog-post-page');
  const article = page?.querySelector<HTMLElement>('.prose');
  if (!page || !article || page.dataset.footnotesReady === 'true') return;
  if (!article.querySelector(footnoteLinkSelector)) return;
  page.dataset.footnotesReady = 'true';

  const paper = document.querySelector<HTMLElement>('.blog-paper-viewport-bottom');
  let stopNavigation = () => {};
  const container = () => (/(auto|scroll)/.test(getComputedStyle(page).overflowY) ? page : null);
  const currentTop = () => container()?.scrollTop ?? window.scrollY;
  const readingTop = () => Math.max(0, paper?.getBoundingClientRect().top ?? 0) + 16;
  const destination = (target: HTMLElement) => {
    const scroller = container();
    const maximum = scroller
      ? scroller.scrollHeight - scroller.clientHeight
      : (document.scrollingElement?.scrollHeight ?? 0) - window.innerHeight;
    return footnoteScrollTop(
      currentTop(),
      target.getBoundingClientRect().top,
      readingTop(),
      maximum,
    );
  };
  const scrollTo = (top: number) => {
    // "auto" would inherit the site's CSS smooth scrolling and start another
    // animation on every correction. Only move the actual reading container.
    const options: ScrollToOptions = { top, behavior: 'instant' };
    const scroller = container();
    if (scroller) scroller.scrollTo(options);
    else window.scrollTo(options);
  };
  const findTarget = (hash: string) => {
    let id: string;
    try {
      id = decodeURIComponent(hash.slice(1));
    } catch {
      return null;
    }
    const anchor = document.getElementById(id);
    if (!anchor || !article.contains(anchor)) return null;
    if (anchor.matches('[data-footnote-ref]')) {
      // Return to readable context, not a superscript clipped at the paper edge.
      return { anchor, target: anchor.closest<HTMLElement>('p, li, figcaption') ?? anchor };
    }
    if (anchor.matches('[data-footnotes] li[id]')) return { anchor, target: anchor };
    return null;
  };

  const navigate = (hash: string, pushHistory: boolean, animate: boolean) => {
    const resolved = findTarget(hash);
    if (!resolved) return false;
    window.dispatchEvent(new Event(navigationEvent));
    const { anchor, target } = resolved;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const duration = animate && !reducedMotion ? 380 : 0;
    const started = performance.now();
    const from = currentTop();
    let active = true;
    let frame = 0;
    let correctionFrame = 0;
    const timers: number[] = [];
    const correct = () => {
      correctionFrame = 0;
      if (!active || performance.now() < started + duration) return;
      const top = destination(target);
      if (Math.abs(top - currentTop()) > 1) scrollTo(top);
    };
    const scheduleCorrection = () => {
      if (active && !correctionFrame) correctionFrame = requestAnimationFrame(correct);
    };
    const observer = new ResizeObserver(scheduleCorrection);
    const stop = () => {
      if (!active) return;
      active = false;
      cancelAnimationFrame(frame);
      cancelAnimationFrame(correctionFrame);
      timers.forEach(clearTimeout);
      observer.disconnect();
      article.removeEventListener('load', scheduleCorrection, true);
      paper?.removeEventListener('transitionend', scheduleCorrection);
    };
    stopNavigation = stop;
    observer.observe(article);
    if (paper) observer.observe(paper);
    article.addEventListener('load', scheduleCorrection, true);
    paper?.addEventListener('transitionend', scheduleCorrection);
    document.fonts?.ready.then(scheduleCorrection);

    const needsTabIndex = !anchor.hasAttribute('tabindex');
    if (needsTabIndex) {
      anchor.setAttribute('tabindex', '-1');
      anchor.addEventListener('blur', () => anchor.removeAttribute('tabindex'), { once: true });
    }
    anchor.focus({ preventScroll: true });
    if (pushHistory && location.hash !== hash) history.pushState(history.state, '', hash);

    const step = (now: number) => {
      if (!active) return;
      const progress = duration ? Math.min(1, (now - started) / duration) : 1;
      const eased = 1 - Math.pow(1 - progress, 3);
      scrollTo(from + (destination(target) - from) * eased);
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    // Account for the auto-hiding header and lazy media changing the reading
    // edge/layout after the jump. User input always ends this short-lived lock.
    [450, 700, 1100, 1800, 3000, 6000].forEach((delay) => {
      timers.push(window.setTimeout(correct, delay));
    });
    timers.push(window.setTimeout(stop, 8000));
    return true;
  };

  window.addEventListener(navigationEvent, () => stopNavigation());
  for (const name of ['wheel', 'touchstart', 'pointerdown', 'keydown']) {
    window.addEventListener(name, () => stopNavigation(), { passive: true });
  }
  article.addEventListener('click', (event) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      !(event.target instanceof Element)
    )
      return;
    const link = event.target.closest<HTMLAnchorElement>(footnoteLinkSelector);
    const hash = link?.getAttribute('href');
    if (hash?.startsWith('#') && navigate(hash, true, true)) event.preventDefault();
  });
  window.addEventListener('hashchange', () => navigate(location.hash, false, false));
  navigate(location.hash, false, false);
};

if (typeof document !== 'undefined') {
  initialiseBlogFootnotes();
  document.addEventListener('astro:page-load', initialiseBlogFootnotes);
}

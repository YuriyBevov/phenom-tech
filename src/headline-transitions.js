import { gsap } from 'gsap';
import { SplitText } from 'gsap/SplitText';

gsap.registerPlugin(SplitText);

export function createHeadlineTransitions(headlines) {
  let splits;
  let current = 0;
  let leaving = -1;
  let transition;

  function clearLeaving() {
    if (leaving === -1) return;
    headlines[leaving].classList.remove('is-leaving');
    gsap.set(splits[leaving].lines, { clearProps: 'transform,opacity' });
    leaving = -1;
  }

  function settle() {
    transition?.kill();
    transition = undefined;
    clearLeaving();
    if (splits) gsap.set(splits[current].lines, { clearProps: 'transform,opacity' });
  }

  document.fonts.ready.then(() => {
    splits = headlines.map((headline) => SplitText.create(headline, {
      type: 'lines',
      linesClass: 'headline__line',
      mask: 'lines',
      aria: 'none',
      autoSplit: true,
      onSplit() {
        // A resize replaces the line elements targeted by an in-flight transition.
        if (transition) settle();
      },
    }));
  });

  return function show(next, animate) {
    if (next === current) {
      if (!animate && transition) settle();
      return;
    }

    const previous = current;
    const returning = next === leaving;
    current = next;
    transition?.kill();
    if (!returning) clearLeaving();
    headlines[previous].classList.remove('is-current');
    headlines[next].classList.add('is-current');

    if (!splits || !animate) {
      settle();
      return;
    }

    const direction = next > previous ? 1 : -1;
    const staggerFrom = direction > 0 ? 'start' : 'end';
    const incoming = splits[next].lines;
    const outgoing = splits[previous].lines;

    headlines[next].classList.remove('is-leaving');
    headlines[previous].classList.add('is-leaving');
    leaving = previous;
    if (!returning) gsap.set(incoming, { yPercent: 105 * direction, opacity: 0 });

    transition = gsap.timeline({ onComplete: settle })
      .to(outgoing, {
        yPercent: -105 * direction,
        opacity: 0,
        duration: 0.26,
        ease: 'power2.in',
        stagger: { each: 0.05, from: staggerFrom },
      }, 0)
      .to(incoming, {
        yPercent: 0,
        opacity: 1,
        duration: 0.46,
        ease: 'power3.out',
        stagger: { each: 0.075, from: staggerFrom },
      }, 0.14);
  };
}

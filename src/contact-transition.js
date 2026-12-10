import { gsap } from 'gsap';

export function createContactTransition({ hero, scene, curtain, light, content }) {
  let pointX = 0;
  let pointY = 0;
  let timeline;
  const zoomDuration = 0.86;

  function reset() {
    timeline = undefined;
    hero.classList.remove('is-entering');
    curtain.hidden = true;
    gsap.set(scene, { clearProps: 'transform' });
    gsap.set(curtain, { clearProps: 'opacity,backgroundColor' });
  }

  return {
    position(x, y) {
      pointX = x;
      pointY = y;
      light.style.left = `${x}px`;
      light.style.top = `${y}px`;
    },

    enter() {
      if (timeline || content.getBoundingClientRect().top <= 0) return false;

      hero.classList.add('is-entering');
      curtain.hidden = false;
      const farthestX = Math.max(pointX, hero.clientWidth - pointX);
      const farthestY = Math.max(pointY, hero.clientHeight - pointY);
      const spread = Math.hypot(farthestX, farthestY) / (light.offsetWidth * 0.16) + 1;
      const insideColor = getComputedStyle(curtain).getPropertyValue('--inside-paper').trim();

      gsap.set(light, { xPercent: -50, yPercent: -50, scale: 0.78, opacity: 0 });

      timeline = gsap.timeline({ onComplete: reset });
      timeline
        .to(scene, { scale: 2.5, duration: zoomDuration, ease: 'power2.in' }, 0)
        .to(light, { opacity: 1, duration: 0.18, ease: 'power1.in' }, 0)
        .to(light, { scale: spread, duration: zoomDuration, ease: 'power2.in' }, 0)
        .to(curtain, { backgroundColor: insideColor, duration: 0.2 }, zoomDuration - 0.2)
        .call(() => {
          hero.classList.remove('is-entering');
          gsap.set(scene, { clearProps: 'transform' });
          // Move into the content under the opaque light so its scroll is native.
          const remaining = content.getBoundingClientRect().top;
          if (remaining > 0) window.scrollBy({ top: remaining, behavior: 'instant' });
        }, [], zoomDuration)
        .to(curtain, { opacity: 0, duration: 0.44, ease: 'power2.out' }, zoomDuration);
      return true;
    },

    cancel() {
      if (!timeline) return;
      timeline.kill();
      reset();
    },
  };
}

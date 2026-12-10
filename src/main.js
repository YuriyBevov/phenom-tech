import '@fontsource-variable/inter';
import '@fontsource-variable/oswald';
import './style.css';

import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { createContactTransition } from './contact-transition.js';

gsap.registerPlugin(ScrollTrigger);

const hero = document.querySelector('[data-hero]');
const sequence = document.querySelector('.sequence');
const masthead = hero.querySelector('.masthead');
const brand = hero.querySelector('.brand');
const canvas = hero.querySelector('[data-particles]');
const headlines = [...hero.querySelectorAll('[data-copy]')];
const counter = hero.querySelector('[data-counter]');
const numberGrid = hero.querySelector('[data-number-grid]');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const contactTransition = createContactTransition({
  hero,
  scene: hero.querySelector('[data-hero-scene]'),
  curtain: document.querySelector('[data-contact-transition]'),
  light: document.querySelector('[data-transition-light]'),
  content: document.querySelector('[data-inside]'),
});
const GRID_COLUMNS = 18;
const GRID_SIZE = GRID_COLUMNS * 26;
const INITIAL_BITS = 2 * GRID_COLUMNS - 2;
const BIT_INTERVAL_MS = 135;
const CONTACT_X = 0.52;
const CONTACT_PROGRESS = 0.91;
const HAND_LIFT = 0.009;
const handSpecs = [
  { image: hero.querySelector('[data-hand="robot"]'), width: 1002, height: 536, tipX: 996, tipY: 380, side: -1 },
  { image: hero.querySelector('[data-hand="human"]'), width: 902, height: 443, tipX: 5, tipY: 23, side: 1 },
];

const pointer = { active: false, x: -1000, y: -1000, since: 0 };
let progress = 0;
let messageIndex = 0;
let width = 0;
let height = 0;
let contactY = 0;
let scaleX = 0;
let scaleY = 0;
let boxes = [];
let particles = null;
let contextLost = false;
let heroVisible = true;
let frame = 0;
let scrollTrigger;
let bitTimer;
const bitStream = { progress: 0, tick: 0 };
const revealBits = gsap.quickTo(bitStream, 'progress', {
  duration: 0.28,
  ease: 'power2.out',
  onUpdate: drawBitStream,
});

function renderBits(start, length, speed) {
  let text = '';
  for (let index = start; index < start + length; index++) {
    const offset = (index * 7) % speed;
    const phase = Math.floor((bitStream.tick + offset) / speed);
    const seed = Math.imul(index + 1, 0x9e3779b1) ^ Math.imul(phase + 1, 0x85ebca6b);
    const value = Math.imul(seed ^ (seed >>> 16), 0x7feb352d);
    text += (value >>> 27) & 1;
  }
  return text;
}

function drawBitStream() {
  const length = Math.round(INITIAL_BITS + (GRID_SIZE - INITIAL_BITS) * bitStream.progress);
  const lines = [];
  for (let start = 0; start < length; start += GRID_COLUMNS) {
    const visible = Math.min(GRID_COLUMNS, length - start);
    const speed = start + GRID_COLUMNS >= length ? 3 : 11;
    lines.push(renderBits(start, visible, speed));
  }

  const gridText = lines.join('\n');
  if (numberGrid.textContent !== gridText) numberGrid.textContent = gridText;
  const counterText = renderBits(GRID_SIZE, 8, 4);
  if (counter.textContent !== counterText) counter.textContent = counterText;
}

function scheduleRender() {
  if (!frame && heroVisible) frame = requestAnimationFrame(render);
}

function render(now) {
  frame = 0;
  if (!heroVisible || !particles || contextLost || reducedMotion.matches || width === 0 || height === 0) return;

  const bounds = hero.getBoundingClientRect();
  const localPointer = {
    ...pointer,
    x: pointer.x - bounds.left,
    y: pointer.y - bounds.top,
  };
  if (particles.render(boxes, localPointer, now)) scheduleRender();
  canvas.hidden = false;
  hero.classList.add('has-particles');
}

function positionHands() {
  const contactX = width * CONTACT_X;
  const approach = Math.min(1, progress / CONTACT_PROGRESS);
  const gap = (1 - approach) * Math.min(width * 0.135, 320);
  const lift = (1 - approach) * height * HAND_LIFT;

  boxes = handSpecs.map(({ image, width, height, tipX, tipY, side }) => {
    const box = {
      x: contactX - tipX * scaleX + side * gap,
      y: contactY - tipY * scaleY + side * lift,
      width: width * scaleX,
      height: height * scaleY,
    };
    image.style.width = `${box.width}px`;
    image.style.height = `${box.height}px`;
    image.style.transform = `translate(${box.x}px, ${box.y}px)`;
    image.style.top = '0';
    image.style.left = '0';
    return box;
  });

  const light = gsap.utils.clamp(0, 1, (progress - (CONTACT_PROGRESS - 0.035)) / 0.035);
  hero.style.setProperty('--contact-light', light.toFixed(3));
  scheduleRender();
}

function updateScroll(value, allowTransition = true) {
  const wasTouching = progress >= CONTACT_PROGRESS;
  progress = value;
  const next = progress < 0.22 ? 0 : progress < 0.48 ? 1 : progress < 0.83 ? 2 : 3;
  if (messageIndex !== next) {
    headlines[messageIndex].classList.remove('is-current');
    headlines[next].classList.add('is-current');
    messageIndex = next;
  }
  if (reducedMotion.matches) {
    revealBits.tween.pause();
    bitStream.progress = progress;
    drawBitStream();
  } else {
    revealBits(progress);
  }
  positionHands();

  if (progress < CONTACT_PROGRESS) contactTransition.cancel();
  else if (allowTransition && !wasTouching && !reducedMotion.matches && contactTransition.enter()) releasePointer();
}

function resize() {
  const bounds = hero.getBoundingClientRect();
  if (width === bounds.width && height === bounds.height) return;
  width = bounds.width;
  height = bounds.height;
  contactY = gsap.utils.clamp(height * 0.385, height * 0.46, height * 0.133 + width * 0.2);
  hero.style.setProperty('--contact-y', `${contactY}px`);
  contactTransition.position(width * CONTACT_X, contactY);
  const headerBottom = masthead.offsetTop + brand.offsetTop + brand.offsetHeight;
  const handClearance = contactY - height * HAND_LIFT - headerBottom - 14;
  scaleX = width * 0.00055;
  scaleY = Math.min(scaleX, Math.max(height * 0.00048, handClearance / handSpecs[0].tipY));
  positionHands();
  particles?.resize(width, height, boxes);
}

function configureMotion() {
  scrollTrigger?.kill();
  clearInterval(bitTimer);
  contactTransition.cancel();

  if (reducedMotion.matches) {
    pointer.active = false;
    canvas.hidden = true;
    hero.classList.remove('has-particles');
    updateScroll(1, false);
    return;
  }

  let ready = false;
  scrollTrigger = ScrollTrigger.create({
    trigger: sequence,
    start: 'top top',
    end: 'bottom bottom',
    onUpdate: ({ progress }) => updateScroll(progress, ready),
  });
  updateScroll(scrollTrigger.progress, false);
  ready = true;
  bitTimer = setInterval(() => {
    if (document.hidden || !heroVisible) return;
    bitStream.tick++;
    drawBitStream();
  }, BIT_INTERVAL_MS);
}

function movePointer(event) {
  if ((event.pointerType !== 'mouse' && event.pointerType !== 'pen') || reducedMotion.matches) return;
  if (hero.classList.contains('is-entering') || event.target.closest('.brand, .masthead__menu')) {
    releasePointer();
    return;
  }
  if (!pointer.active) pointer.since = performance.now();
  pointer.active = true;
  pointer.x = event.clientX;
  pointer.y = event.clientY;
  scheduleRender();
}

function releasePointer() {
  pointer.active = false;
  scheduleRender();
}

hero.addEventListener('pointermove', movePointer);
hero.addEventListener('pointerleave', releasePointer);
hero.addEventListener('pointercancel', releasePointer);
window.addEventListener('blur', releasePointer);
reducedMotion.addEventListener('change', configureMotion);
new ResizeObserver(resize).observe(hero);
new IntersectionObserver(([entry]) => {
  heroVisible = entry.intersectionRatio > 0;
  if (heroVisible) scheduleRender();
  else pointer.active = false;
}).observe(hero);

canvas.addEventListener('webglcontextlost', (event) => {
  event.preventDefault();
  contextLost = true;
  canvas.hidden = true;
  hero.classList.remove('has-particles');
});
canvas.addEventListener('webglcontextrestored', () => {
  contextLost = false;
  scheduleRender();
});

resize();
configureMotion();

const handImages = handSpecs.map(({ image }) => image);
Promise.all([import('./hand-particles.js'), ...handImages.map((image) => image.decode())]).then(([module]) => {
  try {
    particles = module.createHandParticles(canvas, handImages);
    particles?.resize(width, height, boxes);
    scheduleRender();
  } catch (error) {
    console.warn('Не удалось запустить анимацию фрагментов.', error);
  }
}).catch((error) => console.warn('Не удалось загрузить изображения рук.', error));

import '@fontsource-variable/inter';
import '@fontsource-variable/oswald';
import './style.css';

import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

const hero = document.querySelector('[data-hero]');
const sequence = document.querySelector('.sequence');
const brand = hero.querySelector('.brand');
const canvas = hero.querySelector('[data-particles]');
const headlines = [...hero.querySelectorAll('[data-copy]')];
const counter = hero.querySelector('[data-counter]');
const numberGrid = hero.querySelector('[data-number-grid]');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const GRID_COLUMNS = 9;
const GRID_SIZE = GRID_COLUMNS * 26;
const HAND_LIFT = 0.009;
const initialNumbers = numberGrid.textContent.trim().split(/\s+/);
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
let frame = 0;
let scrollTrigger;
const numberState = { progress: 0 };
const animateNumbers = gsap.quickTo(numberState, 'progress', {
  duration: 0.28,
  ease: 'power2.out',
  onUpdate: () => updateNumbers(numberState.progress, true),
  onComplete: () => updateNumbers(numberState.progress),
});

function gridNumber(seed) {
  const value = Math.imul(seed + 1, 0x9e3779b1);
  return String(((value ^ (value >>> 16)) >>> 0) % 100).padStart(2, '0');
}

function updateNumbers(progress, scramble = false) {
  const count = Math.round(42 + 136 * (1 - (1 - progress) ** 1.65));
  const counterText = String(count).padStart(3, '0');
  if (counter.textContent !== counterText) counter.textContent = counterText;

  const length = Math.round(initialNumbers.length + (GRID_SIZE - initialNumbers.length) * progress);
  const rollingSeed = Math.floor(performance.now() / 75) * GRID_COLUMNS;
  const lines = [];

  for (let start = 0; start < length; start += GRID_COLUMNS) {
    const row = start / GRID_COLUMNS;
    const line = [];
    for (let index = start; index < Math.min(start + GRID_COLUMNS, length); index++) {
      const column = index - start;
      if (index < initialNumbers.length) line.push(initialNumbers[index]);
      else if ((column === 3 && row % 3 !== 1) || (column === 0 && row >= 10 && row % 2 === 1)) line.push('//');
      else line.push(gridNumber(scramble && progress < 1 && index >= length - GRID_COLUMNS ? index + rollingSeed : index));
    }
    lines.push(line.join(' '));
  }

  const gridText = lines.join('\n');
  if (numberGrid.textContent !== gridText) numberGrid.textContent = gridText;
}

function scheduleRender() {
  if (!frame) frame = requestAnimationFrame(render);
}

function render(now) {
  frame = 0;
  if (!particles || contextLost || reducedMotion.matches || width === 0 || height === 0) return;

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
  const contactX = width * 0.52;
  const approach = Math.min(1, progress / 0.91);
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

  const light = gsap.utils.clamp(0, 1, (progress - 0.87) / 0.09);
  hero.style.setProperty('--contact-light', light.toFixed(3));
  scheduleRender();
}

function updateScroll(value) {
  progress = value;
  const next = progress < 0.22 ? 0 : progress < 0.48 ? 1 : progress < 0.83 ? 2 : 3;
  if (messageIndex !== next) {
    headlines[messageIndex].classList.remove('is-current');
    headlines[next].classList.add('is-current');
    messageIndex = next;
  }
  if (reducedMotion.matches) {
    animateNumbers.tween.pause();
    numberState.progress = progress;
    updateNumbers(progress);
  } else {
    animateNumbers(progress);
  }
  positionHands();
}

function resize() {
  const bounds = hero.getBoundingClientRect();
  if (width === bounds.width && height === bounds.height) return;
  width = bounds.width;
  height = bounds.height;
  contactY = gsap.utils.clamp(height * 0.385, height * 0.46, height * 0.133 + width * 0.2);
  hero.style.setProperty('--contact-y', `${contactY}px`);
  const headerBottom = brand.getBoundingClientRect().bottom - bounds.top;
  const handClearance = contactY - height * HAND_LIFT - headerBottom - 14;
  scaleX = width * 0.00055;
  scaleY = Math.min(scaleX, Math.max(height * 0.00048, handClearance / handSpecs[0].tipY));
  positionHands();
  particles?.resize(width, height, boxes);
}

function configureMotion() {
  scrollTrigger?.kill();

  if (reducedMotion.matches) {
    pointer.active = false;
    canvas.hidden = true;
    hero.classList.remove('has-particles');
    updateScroll(1);
    return;
  }

  scrollTrigger = ScrollTrigger.create({
    trigger: sequence,
    start: 'top top',
    end: 'bottom bottom',
    onUpdate: ({ progress }) => updateScroll(progress),
  });
  updateScroll(scrollTrigger.progress);
}

function movePointer(event) {
  if ((event.pointerType !== 'mouse' && event.pointerType !== 'pen') || reducedMotion.matches) return;
  if (event.target.closest('.brand, .masthead__menu')) {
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

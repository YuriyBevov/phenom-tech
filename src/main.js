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
const progressText = hero.querySelector('[data-progress]');
const scrollGuide = hero.querySelector('[data-scroll-guide]');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const handSpecs = [
  { image: hero.querySelector('[data-hand="robot"]'), width: 1002, height: 536, tipX: 996, tipY: 380, side: -1 },
  { image: hero.querySelector('[data-hand="human"]'), width: 902, height: 443, tipX: 5, tipY: 23, side: 1 },
];

const pointer = { active: false, x: -1000, y: -1000, since: 0 };
let progress = 0;
let messageIndex = 0;
let shownPercent = 0;
let width = 0;
let height = 0;
let scaleX = 0;
let scaleY = 0;
let boxes = [];
let particles = null;
let contextLost = false;
let frame = 0;
let scrollTrigger;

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
  const contactY = height * 0.46;
  const approach = Math.min(1, progress / 0.91);
  const gap = (1 - approach) * Math.min(width * 0.155, 310);
  const lift = (1 - approach) * height * 0.016;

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
  const percent = Math.round(progress * 100);
  if (shownPercent !== percent) {
    progressText.textContent = `${String(percent).padStart(2, '0')}%`;
    if (percent === 100 || shownPercent === 100) {
      scrollGuide.hash = percent === 100 ? '#start' : '#contact';
      scrollGuide.firstElementChild.textContent = percent === 100 ? '↑' : '↓';
      scrollGuide.lastElementChild.textContent = percent === 100
        ? 'Повторить анимацию'
        : 'Прокрутите для сближения';
    }
    shownPercent = percent;
  }
  hero.style.setProperty('--progress', progress);
  positionHands();
}

function resize() {
  const bounds = hero.getBoundingClientRect();
  if (width === bounds.width && height === bounds.height) return;
  width = bounds.width;
  height = bounds.height;
  const headerBottom = brand.getBoundingClientRect().bottom - bounds.top;
  const handClearance = height * (0.46 - 0.016) - headerBottom - 14;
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

for (const link of hero.querySelectorAll('a[href^="#"]')) {
  link.addEventListener('click', (event) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    document.querySelector(link.hash)?.scrollIntoView({
      behavior: reducedMotion.matches ? 'instant' : 'smooth',
      block: link.hash === '#contact' ? 'end' : 'start',
    });
  });
}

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

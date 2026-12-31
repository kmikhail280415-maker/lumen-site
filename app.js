const $ = selector => document.querySelector(selector);
const timer = $('#timer');
const parts = [...timer.querySelectorAll('b')];
const labels = [...timer.querySelectorAll('small')];
const player = $('#player');
const video = $('video');
const listen = $('#listen');
const sound = $('#sound');
const pad = n => String(n).padStart(2, '0');
const offset = 5 * 3600_000; // Kazakhstan, UTC+5 since March 2024
let armed = false;
let live = false;
let target = 0;
let openedFor = 0;
let lastSecond;
let task;
let attempt = 0;

function icon(button, name) {
  button.querySelector('use').setAttribute('href', '#' + name);
}
function setSound(on) {
  armed = on;
  sound.querySelector('span').textContent = on ? 'Выключить звук' : 'Включить звук';
  sound.setAttribute('aria-pressed', String(on));
  icon(sound, on ? 'volume' : 'mute');
}
function playerButton() {
  listen.hidden = !video.paused && !video.muted;
  listen.querySelector('span').textContent = video.paused ? 'Запустить видео' : 'Включить звук';
  icon(listen, video.paused ? 'play' : 'mute');
}
function seek() {
  if (!live || !video.readyState || video.seeking) return;
  const position = 60 + (Date.now() - target) / 1000;
  if (Math.abs(position - video.currentTime) > 0.24 && position >= 0 && position < 65) {
    video.currentTime = position;
  }
}
function hideMovie() {
  ++attempt;
  live = false;
  video.pause();
  player.close();
}
async function showMovie(automatic) {
  const id = ++attempt;
  live = automatic;
  video.controls = !live;
  video.muted = live && !armed;
  video.currentTime = live ? Math.max(0, 60 + (Date.now() - target) / 1000) : 0;
  $('#fallback').hidden = !video.error;
  listen.hidden = true;
  if (!player.open) player.showModal();
  try {
    await video.play();
  } catch {
    if (id !== attempt) return;
    // Some mobile browsers only allow muted playback without a fresh gesture.
    video.muted = true;
    try { await video.play(); } catch { /* Offer an explicit play button. */ }
  }
  if (id === attempt) {
    seek();
    playerButton();
  }
}
video.addEventListener('playing', () => { seek(); playerButton(); });
video.addEventListener('pause', playerButton);
video.addEventListener('volumechange', playerButton);
video.addEventListener('ended', hideMovie);
video.addEventListener('error', () => { $('#fallback').hidden = false; });
$('#exit').onclick = hideMovie;
player.oncancel = event => { event.preventDefault(); hideMovie(); };
listen.onclick = () => {
  video.muted = false;
  setSound(true);
  seek();
  video.play().catch(playerButton);
};
sound.onclick = () => {
  setSound(!armed);
  if (armed) {
    // Unlock this same media element while the user gesture is active on iOS.
    video.muted = false;
    video.play().then(() => {
      if (!player.open) {
        video.pause();
        video.currentTime = 0;
      }
    }).catch(() => {});
  }
};
$('#preview').onclick = () => {
  const delta = target - Date.now();
  showMovie(delta > -5000 && delta <= 60000);
};

const nouns = [['день','дня','дней'],['час','часа','часов'],['минута','минуты','минут'],['секунда','секунды','секунд']];
function ending(n) {
  if (n%100 >= 11 && n%100 <= 14) return 2;
  return n%10 === 1 ? 0 : n%10 >= 2 && n%10 <= 4 ? 1 : 2;
}
function tick() {
  clearTimeout(task);
  const now = Date.now();
  const local = new Date(now + offset);
  const january = Date.UTC(local.getUTCFullYear(), 0, 1) - offset;
  const celebrating = now - january < 3600_000;
  target = celebrating ? january : Date.UTC(local.getUTCFullYear()+1, 0, 1) - offset;
  const left = target - now;
  if (left < 180000 && left > 0 && video.preload !== 'auto') video.preload = 'auto';
  if (left <= 60000 && left > -5000 && openedFor !== target) {
    openedFor = target;
    showMovie(true);
  }
  if (live) {
    if (left <= -5000 || left > 60000) hideMovie();
    else seek();
  }
  const second = Math.floor(now/1000);
  if (second !== lastSecond) {
    lastSecond = second;
    $('#clock').textContent = local.toISOString().slice(11,19);
    timer.hidden = celebrating;
    $('#greeting').hidden = !celebrating;
    if (celebrating) $('#greeting').textContent = local.getUTCFullYear();
    $('#title').textContent = celebrating ? 'С Новым годом!' : 'До Нового года';
    $('.hint').hidden = celebrating;
    $('.hint span').textContent = left <= 60000 ? 'Куранты уже идут' : 'Видео начнётся автоматически в 23:59';
    if (!celebrating) {
      const t = Math.ceil(left/1000);
      [Math.floor(t/86400),Math.floor(t/3600)%24,Math.floor(t/60)%60,t%60].forEach((n,i) => {
        parts[i].textContent = pad(n);
        parts[i].classList.toggle('long', n>99);
        labels[i].textContent = nouns[i][ending(n)];
      });
    }
  }
  task = setTimeout(tick, Math.min(live ? 250 : 1000, 1000 - now%1000));
}
document.addEventListener('visibilitychange', () => {
  tick();
  if (!document.hidden && live && video.paused) video.play().catch(playerButton);
});
window.addEventListener('pageshow', tick);
tick();

const full = $('#fullscreen');
full.hidden = !document.fullscreenEnabled;
full.onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch { full.hidden = true; }
};
document.onfullscreenchange = () => {
  const active = !!document.fullscreenElement;
  icon(full, active ? 'shrink' : 'expand');
  full.title = active ? 'Выйти из полноэкранного режима' : 'На весь экран';
  full.setAttribute('aria-label', full.title);
};

const weather = $('#weather');
const canvas = $('#snow');
const ctx = canvas.getContext('2d');
let snowing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
let frame, previous, flakes;
function resize() {
  const scale = Math.min(2, devicePixelRatio);
  canvas.width = canvas.clientWidth * scale;
  canvas.height = canvas.clientHeight * scale;
  ctx.setTransform(scale,0,0,scale,0,0);
  flakes = Array.from({length: Math.min(230, Math.round(canvas.clientWidth / 6))}, () => ({
    x: Math.random()*canvas.clientWidth, y: Math.random()*canvas.clientHeight,
    r: .5 + 1.8*Math.random()**2, phase: Math.random()*7
  }));
}
// Continue the fireworks for ten seconds after the film, behind the greeting.
function fireworks(seconds) {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const radius = Math.min(w * .23, h * .19);
  const colors = ['#ffce72','#83ceff','#ff7990','#ffe5a9'];
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  for (let j = 0; j < 15; j++) {
    const age = seconds - j * .57;
    if (age < 0 || age > 2) continue;
    const x = w * (j % 2 ? .82 : .18) + radius * .35 * Math.sin(j * 5);
    const y = h * (.28 + .14 * Math.cos(j * 2));
    ctx.strokeStyle = colors[j % colors.length];
    for (let k = 0; k < 88; k++) {
      const angle = k * 2.4 + j;
      const size = radius * Math.sqrt(1 - (k / 88) ** 2);
      const dx = size * Math.cos(angle), dy = size * Math.sin(angle);
      const start = Math.max(0, age - .12);
      const a = 1 - Math.exp(-2.8 * start), b = 1 - Math.exp(-2.8 * age);
      ctx.globalAlpha = (1 - age / 2) * (.66 + .3 * Math.cos(age * 20 + k));
      ctx.lineWidth = k % 3 ? 1.5 : 2.6;
      ctx.beginPath();
      ctx.moveTo(x + a * dx, y + a * dy + radius * .19 * start ** 2);
      ctx.lineTo(x + b * dx, y + b * dy + radius * .19 * age ** 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}
function draw(t) {
  const dt = Math.min((t-previous)/1000 || 0, .06);
  previous = t;
  ctx.clearRect(0,0,canvas.width,canvas.height);
  if (!player.open) {
    const sinceEnd = (Date.now() - target) / 1000 - 5;
    if (sinceEnd >= 0 && sinceEnd < 10) fireworks(sinceEnd);
    ctx.fillStyle = '#fff';
    for (const f of flakes) {
      f.y += dt*(8 + 14*f.r);
      if (f.y>canvas.clientHeight+3) f.y = -3;
      ctx.globalAlpha = .48 + .29*Math.sin(t/1500+f.phase);
      ctx.beginPath();
      ctx.arc(f.x+20*Math.sin(t/3200+f.phase),f.y,f.r,0,Math.PI*2);
      ctx.fill();
    }
  }
  frame = requestAnimationFrame(draw);
}
function weatherState() {
  cancelAnimationFrame(frame);
  weather.title = snowing ? 'Выключить снег' : 'Включить снег';
  weather.setAttribute('aria-label', weather.title);
  weather.setAttribute('aria-pressed', String(snowing));
  canvas.hidden = !snowing;
  if (snowing) { resize(); frame = requestAnimationFrame(draw); }
}
weather.onclick = () => { snowing = !snowing; weatherState(); };
window.addEventListener('resize', resize);
weatherState();

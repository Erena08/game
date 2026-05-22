const canvas = document.querySelector("#game");
const ctx = canvas.getContext("2d");

const levelText = document.querySelector("#levelText");
const livesText = document.querySelector("#livesText");
const scoreText = document.querySelector("#scoreText");
const startOverlay = document.querySelector("#startOverlay");
const startButton = document.querySelector("#startButton");
const pauseButton = document.querySelector("#pauseButton");
const resetButton = document.querySelector("#resetButton");
const faceSpeed = document.querySelector("#faceSpeed");
const faceSpeedText = document.querySelector("#faceSpeedText");
const facePhoto = document.querySelector("#facePhoto");
const clearFaceButton = document.querySelector("#clearFaceButton");

const faceImage = new Image();
let faceImageReady = false;
const settings = {
  faceSpeed: 1,
};

faceImage.addEventListener("load", () => {
  faceImageReady = true;
  draw();
});
faceImage.addEventListener("error", () => {
  faceImageReady = false;
});

function setFaceImageSource(src, shouldSave = false) {
  faceImageReady = false;
  faceImage.src = src;
  if (shouldSave) localStorage.setItem("blockGameFacePhoto", src);
}

const savedFacePhoto = localStorage.getItem("blockGameFacePhoto");
setFaceImageSource(savedFacePhoto || "./face.png");

const state = {
  running: false,
  paused: false,
  level: 1,
  lives: 3,
  score: 0,
  keys: new Set(),
  bricks: [],
  particles: [],
  lastTime: 0,
};

const world = {
  width: 960,
  height: 640,
  paddle: { x: 430, y: 545, width: 132, height: 12, speed: 650 },
  avatar: { x: 305, y: 385, radius: 52, baseY: 385, side: 1, safeTimer: 0, phase: 0 },
  ball: { x: 640, y: 372, radius: 10, vx: 250, vy: -300 },
};

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  const scale = window.devicePixelRatio || 1;
  canvas.width = Math.max(1, Math.floor(rect.width * scale));
  canvas.height = Math.max(1, Math.floor(rect.height * scale));
  ctx.setTransform(canvas.width / world.width, 0, 0, canvas.height / world.height, 0, 0);
}

function makeBricks() {
  state.bricks = [];
  const rows = Math.min(4 + state.level, 8);
  const cols = 10;
  const gap = 7;
  const brickWidth = 79;
  const brickHeight = 29;
  const startX = 58;
  const startY = 43;

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      if ((state.level + row + col) % 9 === 0) continue;
      if (state.level === 1 && row > 2 && col < 3) continue;

      state.bricks.push({
        x: startX + col * (brickWidth + gap),
        y: startY + row * (brickHeight + gap),
        width: brickWidth,
        height: brickHeight,
        hp: row < Math.floor(state.level / 2) ? 2 : 1,
      });
    }
  }
}

function resetBall(direction = -1) {
  world.ball.x = world.paddle.x + world.paddle.width / 2;
  world.ball.y = world.paddle.y - 26;
  const speed = 355 + state.level * 28;
  world.ball.vx = (Math.random() > 0.5 ? 1 : -1) * (speed * 0.55);
  world.ball.vy = direction * speed;
}

function prepareAvatarForRound() {
  const avatar = world.avatar;
  const startsLeft = Math.random() > 0.5;
  avatar.x = startsLeft ? avatar.radius + 58 : world.width - avatar.radius - 58;
  avatar.y = avatar.baseY;
  avatar.side = startsLeft ? 1 : -1;
  avatar.safeTimer = 2.05;
}

function resetGame() {
  state.running = false;
  state.paused = false;
  state.level = 1;
  state.lives = 3;
  state.score = 0;
  state.particles = [];
  world.paddle.x = 430;
  world.avatar.phase = 0;
  makeBricks();
  resetBall();
  prepareAvatarForRound();
  updateHud();
  startOverlay.classList.remove("is-hidden");
  startButton.textContent = "スタート";
  pauseButton.textContent = "一時停止";
  draw();
}

function startGame() {
  if (state.lives <= 0) resetGame();
  if (!state.running) world.avatar.safeTimer = Math.max(world.avatar.safeTimer, 1.8);
  state.running = true;
  state.paused = false;
  state.lastTime = performance.now();
  startOverlay.classList.add("is-hidden");
  pauseButton.textContent = "一時停止";
  requestAnimationFrame(tick);
}

function updateHud() {
  levelText.textContent = state.level;
  livesText.textContent = state.lives;
  scoreText.textContent = state.score;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function movePaddle(dt) {
  let direction = 0;
  if (state.keys.has("ArrowLeft") || state.keys.has("a")) direction -= 1;
  if (state.keys.has("ArrowRight") || state.keys.has("d")) direction += 1;
  world.paddle.x = clamp(world.paddle.x + direction * world.paddle.speed * dt, 36, world.width - world.paddle.width - 36);
}

function updateAvatar(dt) {
  const avatar = world.avatar;
  const left = avatar.radius + 42;
  const right = world.width - avatar.radius - 42;

  avatar.phase += dt * (6.8 + state.level * 0.45);
  avatar.safeTimer = Math.max(0, avatar.safeTimer - dt);
  avatar.y = clamp(avatar.baseY + Math.sin(avatar.phase * 0.45) * 24, 330, 430);

  const speedPulse = 1 + Math.abs(Math.sin(avatar.phase * 0.5)) * 0.12;
  const maxSpeed = (520 + state.level * 42) * speedPulse * settings.faceSpeed;
  avatar.x += avatar.side * maxSpeed * dt;

  if (avatar.x <= left || avatar.x >= right) {
    avatar.x = clamp(avatar.x, left, right);
    avatar.side *= -1;
  }
}

function collideBallWithPaddle() {
  const b = world.ball;
  const p = world.paddle;
  if (b.x + b.radius < p.x || b.x - b.radius > p.x + p.width) return;
  if (b.y + b.radius < p.y || b.y - b.radius > p.y + p.height) return;

  const hit = (b.x - (p.x + p.width / 2)) / (p.width / 2);
  const speed = Math.hypot(b.vx, b.vy) + 4;
  b.vx = hit * speed * 0.78;
  b.vy = -Math.max(260, Math.sqrt(Math.max(0, speed * speed - b.vx * b.vx)));
  b.y = p.y - b.radius - 1;
}

function collideBallWithBricks() {
  const b = world.ball;
  for (const brick of state.bricks) {
    if (brick.hp <= 0) continue;
    const nearX = clamp(b.x, brick.x, brick.x + brick.width);
    const nearY = clamp(b.y, brick.y, brick.y + brick.height);
    const dx = b.x - nearX;
    const dy = b.y - nearY;
    if (dx * dx + dy * dy > b.radius * b.radius) continue;

    brick.hp -= 1;
    state.score += 100 * state.level;
    makeBurst(b.x, b.y, brick.hp > 0 ? "#d8a076" : "#a97958");

    const overlapX = Math.min(Math.abs(b.x - brick.x), Math.abs(b.x - (brick.x + brick.width)));
    const overlapY = Math.min(Math.abs(b.y - brick.y), Math.abs(b.y - (brick.y + brick.height)));
    if (overlapX < overlapY) b.vx *= -1;
    else b.vy *= -1;
    updateHud();
    return;
  }
}

function collideBallWithAvatar() {
  const b = world.ball;
  const avatar = world.avatar;
  if (avatar.safeTimer > 0) return false;

  const dx = b.x - avatar.x;
  const dy = b.y - avatar.y;
  const hitDistance = b.radius + avatar.radius * 0.36;
  if (dx * dx + dy * dy > hitDistance * hitDistance) return false;

  makeBurst(b.x, b.y, "#e6443d");
  loseLife();
  return true;
}

function makeBurst(x, y, color) {
  for (let i = 0; i < 10; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 90 + Math.random() * 190;
    state.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.45,
      color,
    });
  }
}

function loseLife() {
  state.lives -= 1;
  updateHud();
  if (state.lives <= 0) {
    gameOver();
    return;
  }

  resetBall();
  prepareAvatarForRound();
  state.running = false;
  startOverlay.classList.remove("is-hidden");
  startButton.textContent = "もう一回";
}

function updateParticles(dt) {
  for (const particle of state.particles) {
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += 420 * dt;
    particle.life -= dt;
  }
  state.particles = state.particles.filter((particle) => particle.life > 0);
}

function updateBall(dt) {
  const b = world.ball;
  b.x += b.vx * dt;
  b.y += b.vy * dt;

  if (b.x - b.radius <= 0 || b.x + b.radius >= world.width) {
    b.vx *= -1;
    b.x = clamp(b.x, b.radius, world.width - b.radius);
  }
  if (b.y - b.radius <= 0) {
    b.vy *= -1;
    b.y = b.radius;
  }

  collideBallWithPaddle();
  if (collideBallWithAvatar()) return;
  collideBallWithBricks();

  if (b.y - b.radius > world.height) {
    loseLife();
  }

  if (state.bricks.every((brick) => brick.hp <= 0)) {
    state.level += 1;
    makeBricks();
    resetBall();
    prepareAvatarForRound();
    updateHud();
  }
}

function gameOver() {
  state.running = false;
  startOverlay.classList.remove("is-hidden");
  startButton.textContent = "リトライ";
}

function tick(time) {
  if (!state.running || state.paused) return;
  const dt = Math.min(0.032, (time - state.lastTime) / 1000);
  state.lastTime = time;
  movePaddle(dt);
  updateAvatar(dt);
  updateBall(dt);
  updateParticles(dt);
  draw();
  requestAnimationFrame(tick);
}

function drawBricks() {
  for (const brick of state.bricks) {
    if (brick.hp <= 0) continue;
    ctx.fillStyle = brick.hp > 1 ? "#d09a73" : "#a97958";
    ctx.fillRect(brick.x, brick.y, brick.width, brick.height);
    ctx.strokeStyle = "#050505";
    ctx.lineWidth = 5;
    ctx.strokeRect(brick.x, brick.y, brick.width, brick.height);
  }
}

function drawAvatar() {
  const { x, y, radius } = world.avatar;
  ctx.save();
  ctx.translate(x, y);

  if (faceImageReady) {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(faceImage, -radius, -radius, radius * 2, radius * 2);
    ctx.restore();

    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = "rgba(0, 0, 0, 0.28)";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(0, 0, radius - 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    return;
  }

  ctx.fillStyle = "#f0c5a4";
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#b94e39";
  ctx.beginPath();
  ctx.ellipse(0, -35, 48, 23, 0, Math.PI, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#171717";
  ctx.beginPath();
  ctx.arc(-18, -4, 5, 0, Math.PI * 2);
  ctx.arc(18, -4, 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#6d3729";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 12, 23, 0.12 * Math.PI, 0.88 * Math.PI);
  ctx.stroke();

  ctx.strokeStyle = "rgba(0, 0, 0, 0.16)";
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(0, 0, radius - 2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawPaddle() {
  const p = world.paddle;
  ctx.fillStyle = "#fff34b";
  ctx.fillRect(p.x, p.y, p.width, p.height);
  ctx.shadowColor = "#fff34b";
  ctx.shadowBlur = 14;
  ctx.fillRect(p.x, p.y, p.width, p.height);
  ctx.shadowBlur = 0;
}

function drawBall() {
  const b = world.ball;
  ctx.fillStyle = "#e6443d";
  ctx.beginPath();
  ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
  ctx.fill();
}

function drawParticles() {
  for (const particle of state.particles) {
    ctx.globalAlpha = clamp(particle.life / 0.45, 0, 1);
    ctx.fillStyle = particle.color;
    ctx.fillRect(particle.x - 3, particle.y - 3, 6, 6);
  }
  ctx.globalAlpha = 1;
}

function drawCenterText() {
  if (state.running && !state.paused) return;
  ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
  ctx.font = "700 28px system-ui, sans-serif";
  ctx.textAlign = "center";
  if (state.paused) ctx.fillText("一時停止", world.width / 2, world.height / 2);
  if (state.lives <= 0) ctx.fillText("ゲームオーバー", world.width / 2, world.height / 2 + 88);
}

function draw() {
  ctx.clearRect(0, 0, world.width, world.height);
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, world.width, world.height);
  drawBricks();
  drawAvatar();
  drawPaddle();
  drawBall();
  drawParticles();
  drawCenterText();
}

function setPaddleFromClientX(clientX) {
  const rect = canvas.getBoundingClientRect();
  const x = ((clientX - rect.left) / rect.width) * world.width;
  world.paddle.x = clamp(x - world.paddle.width / 2, 36, world.width - world.paddle.width - 36);
}

window.addEventListener("resize", () => {
  resizeCanvas();
  draw();
});

window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if (["arrowleft", "arrowright", "a", "d", " "].includes(key)) event.preventDefault();
  if (key === " ") {
    if (!state.running) startGame();
    else pauseButton.click();
    return;
  }
  state.keys.add(key === "arrowleft" ? "ArrowLeft" : key === "arrowright" ? "ArrowRight" : key);
});

window.addEventListener("keyup", (event) => {
  const key = event.key.toLowerCase();
  state.keys.delete(key === "arrowleft" ? "ArrowLeft" : key === "arrowright" ? "ArrowRight" : key);
});

canvas.addEventListener("pointermove", (event) => {
  setPaddleFromClientX(event.clientX);
  if (!state.running) {
    resetBall();
    draw();
  }
});

canvas.addEventListener("pointerdown", (event) => {
  setPaddleFromClientX(event.clientX);
  if (!state.running) startGame();
});

startButton.addEventListener("click", startGame);

pauseButton.addEventListener("click", () => {
  if (!state.running) return;
  state.paused = !state.paused;
  pauseButton.textContent = state.paused ? "再開" : "一時停止";
  state.lastTime = performance.now();
  draw();
  if (!state.paused) requestAnimationFrame(tick);
});

resetButton.addEventListener("click", resetGame);

resizeCanvas();
resetGame();

function updateFaceSpeedLabel() {
  const value = Number(faceSpeed.value);
  settings.faceSpeed = value;
  if (value < 0.8) faceSpeedText.textContent = "おそめ";
  else if (value > 1.2) faceSpeedText.textContent = "はやめ";
  else faceSpeedText.textContent = "ふつう";
  localStorage.setItem("blockGameFaceSpeed", String(value));
}

faceSpeed.addEventListener("input", updateFaceSpeedLabel);

facePhoto.addEventListener("change", () => {
  const file = facePhoto.files && facePhoto.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.addEventListener("load", () => {
    if (typeof reader.result === "string") setFaceImageSource(reader.result, true);
  });
  reader.readAsDataURL(file);
});

clearFaceButton.addEventListener("click", () => {
  localStorage.removeItem("blockGameFacePhoto");
  facePhoto.value = "";
  setFaceImageSource("./face.png");
});

const savedFaceSpeed = Number(localStorage.getItem("blockGameFaceSpeed"));
if (Number.isFinite(savedFaceSpeed) && savedFaceSpeed >= 0.5 && savedFaceSpeed <= 1.8) {
  faceSpeed.value = String(savedFaceSpeed);
}
updateFaceSpeedLabel();

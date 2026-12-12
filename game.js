// Retro City Driver — Asosiy o'yin logikasi

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const minimapCanvas = document.getElementById("minimapCanvas");
const mmCtx = minimapCanvas.getContext("2d");

// HUD elementlari
const cashDisplay = document.getElementById("cash-display");
const missionTextEl = document.getElementById("mission-text");
const missionTimerEl = document.getElementById("mission-timer");
const playerStateEl = document.getElementById("player-state");
const soundToggleBtn = document.getElementById("sound-toggle");
const overlayEl = document.getElementById("overlay");
const startBtn = document.getElementById("start-btn");

// Dunyo o'lchamlari
const WORLD_WIDTH = 2800;
const WORLD_HEIGHT = 2200;
const ROAD_WIDTH = 190;
const BLOCK_COLS = 4;
const BLOCK_ROWS = 3;

// Kiritish holati
const keys = {};
let gameStarted = false;
let soundEnabled = true;
let audioCtx = null;

// Shahar bloklari (binolar)
const buildings = [];
const roadCentersX = [];
const roadCentersY = [];

function buildCity() {
  buildings.length = 0;
  roadCentersX.length = 0;
  roadCentersY.length = 0;

  const usableW = WORLD_WIDTH - ROAD_WIDTH * (BLOCK_COLS + 1);
  const usableH = WORLD_HEIGHT - ROAD_WIDTH * (BLOCK_ROWS + 1);
  const blockW = usableW / BLOCK_COLS;
  const blockH = usableH / BLOCK_ROWS;

  for (let c = 0; c <= BLOCK_COLS; c++) {
    roadCentersX.push(c * (blockW + ROAD_WIDTH) + ROAD_WIDTH / 2);
  }
  for (let r = 0; r <= BLOCK_ROWS; r++) {
    roadCentersY.push(r * (blockH + ROAD_WIDTH) + ROAD_WIDTH / 2);
  }

  const palette = ["#1e293b", "#243044", "#1b2638", "#2b364a", "#1f2d3d"];

  for (let r = 0; r < BLOCK_ROWS; r++) {
    for (let c = 0; c < BLOCK_COLS; c++) {
      const bx = ROAD_WIDTH + c * (blockW + ROAD_WIDTH);
      const by = ROAD_WIDTH + r * (blockH + ROAD_WIDTH);

      // Har bir blok ichida 2x2 kichik bino yoki park
      const subCols = 2;
      const subRows = 2;
      const pad = 16;
      const gap = 18;
      const w = (blockW - pad * 2 - gap * (subCols - 1)) / subCols;
      const h = (blockH - pad * 2 - gap * (subRows - 1)) / subRows;

      for (let sr = 0; sr < subRows; sr++) {
        for (let sc = 0; sc < subCols; sc++) {
          const x = bx + pad + sc * (w + gap);
          const y = by + pad + sr * (h + gap);
          const isPark = (r + c + sr + sc) % 7 === 0;
          buildings.push({
            x,
            y,
            w,
            h,
            isPark,
            color: isPark ? "#14532d" : palette[(r * 3 + c + sr + sc) % palette.length],
            roofTrim: isPark ? "#166534" : "#334155"
          });
        }
      }
    }
  }
}

// Web Audio API — Retro ovozlar
function ensureAudio() {
  if (!soundEnabled) return null;
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq, duration, type = "square", volume = 0.06, slideTo = null) {
  const ctxAudio = ensureAudio();
  if (!ctxAudio) return;

  const now = ctxAudio.currentTime;
  const osc = ctxAudio.createOscillator();
  const gain = ctxAudio.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slideTo) {
    osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
  }

  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc.connect(gain);
  gain.connect(ctxAudio.destination);

  osc.start(now);
  osc.stop(now + duration);
}

function playEnterCarSound() {
  playTone(180, 0.12, "triangle", 0.08, 340);
}

function playExitCarSound() {
  playTone(320, 0.11, "triangle", 0.07, 170);
}

function playMissionCompleteSound() {
  playTone(523.25, 0.12, "square", 0.06);
  setTimeout(() => playTone(659.25, 0.12, "square", 0.06), 110);
  setTimeout(() => playTone(783.99, 0.24, "square", 0.07), 220);
}

function playCrashSound() {
  playTone(110, 0.14, "sawtooth", 0.08, 45);
}

// O'yinchi (piyoda yoki rulda)
const player = {
  x: 420,
  y: 340,
  radius: 13,
  angle: 0,
  speed: 0,
  inCarId: null,
  cash: 0
};

// Mashinalar parki
const cars = [
  { id: 1, name: "Sport Coupe", x: 520, y: 265, w: 48, h: 26, angle: 0, speed: 0, maxSpeed: 540, accel: 460, color: "#ef4444", stripe: "#fef08a", ai: false },
  { id: 2, name: "Taxi Cab", x: 890, y: 265, w: 50, h: 26, angle: 0, speed: 0, maxSpeed: 460, accel: 390, color: "#facc15", stripe: "#111827", ai: false },
  { id: 3, name: "Midnight Sedan", x: 1340, y: 785, w: 50, h: 26, angle: Math.PI / 2, speed: 0, maxSpeed: 450, accel: 380, color: "#38bdf8", stripe: "#e0f2fe", ai: false },
  { id: 4, name: "Muscle GT", x: 1820, y: 1305, w: 52, h: 28, angle: Math.PI, speed: 0, maxSpeed: 560, accel: 490, color: "#a855f7", stripe: "#f3e8ff", ai: false },
  { id: 5, name: "Street Cruiser", x: 760, y: 1305, w: 48, h: 26, angle: 0, speed: 0, maxSpeed: 440, accel: 370, color: "#22c55e", stripe: "#dcfce7", ai: true, aiDir: 1, aiAxis: "x" },
  { id: 6, name: "City Runner", x: 1340, y: 480, w: 48, h: 26, angle: Math.PI / 2, speed: 0, maxSpeed: 420, accel: 350, color: "#f97316", stripe: "#ffedd5", ai: true, aiDir: 1, aiAxis: "y" }
];

// Topshiriq tizimi
let currentMission = null;
let missionCooldown = 0;

function randomRoadPoint() {
  const horizontal = Math.random() < 0.5;
  if (horizontal) {
    const ry = roadCentersY[Math.floor(Math.random() * roadCentersY.length)];
    const rx = 140 + Math.random() * (WORLD_WIDTH - 280);
    return { x: rx, y: ry };
  } else {
    const rx = roadCentersX[Math.floor(Math.random() * roadCentersX.length)];
    const ry = 140 + Math.random() * (WORLD_HEIGHT - 280);
    return { x: rx, y: ry };
  }
}

function startNewMission() {
  const types = ["courier", "checkpoints", "taxi"];
  const type = types[Math.floor(Math.random() * types.length)];

  if (type === "courier") {
    const pickup = randomRoadPoint();
    let dropoff = randomRoadPoint();
    while (Math.hypot(dropoff.x - pickup.x, dropoff.y - pickup.y) < 600) {
      dropoff = randomRoadPoint();
    }
    currentMission = {
      type: "courier",
      title: "Kuryer: Posilkani oling va manzilga eltiring",
      reward: 250,
      timeLeft: 75,
      stage: "pickup",
      target: pickup,
      dropoff
    };
  } else if (type === "checkpoints") {
    const points = [randomRoadPoint(), randomRoadPoint(), randomRoadPoint()];
    currentMission = {
      type: "checkpoints",
      title: "Nazorat nuqtalari: Barcha 3 nuqtadan o'ting",
      reward: 350,
      timeLeft: 65,
      points,
      index: 0,
      target: points[0]
    };
  } else {
    const passenger = randomRoadPoint();
    let dest = randomRoadPoint();
    while (Math.hypot(dest.x - passenger.x, dest.y - passenger.y) < 650) {
      dest = randomRoadPoint();
    }
    currentMission = {
      type: "taxi",
      title: "Taksi: Yo'lovchini olib, belgilangan joyga tushiring",
      reward: 300,
      timeLeft: 80,
      stage: "pickup",
      target: passenger,
      dropoff: dest
    };
  }

  updateMissionHUD();
}

function updateMissionHUD() {
  if (!currentMission) {
    missionTextEl.textContent = "Yangi topshiriq tayyorlanmoqda...";
    missionTimerEl.textContent = "";
    return;
  }

  if (currentMission.type === "courier") {
    missionTextEl.textContent =
      currentMission.stage === "pickup"
        ? "Kuryer: Sariq posilkani oling (+$250)"
        : "Kuryer: Posilkani yashil manzilga eltiring (+$250)";
  } else if (currentMission.type === "checkpoints") {
    missionTextEl.textContent = `Nazorat nuqtasi ${currentMission.index + 1}/3 (+$350)`;
  } else if (currentMission.type === "taxi") {
    missionTextEl.textContent =
      currentMission.stage === "pickup"
        ? "Taksi: Yo'lovchini olib keting (+$300)"
        : "Taksi: Yo'lovchini manzilga tushiring (+$300)";
  }

  missionTimerEl.textContent = `Vaqt: ${Math.max(0, Math.ceil(currentMission.timeLeft))}s`;
}

function completeCurrentMission() {
  if (!currentMission) return;
  player.cash += currentMission.reward;
  cashDisplay.textContent = `$${player.cash}`;
  playMissionCompleteSound();
  currentMission = null;
  missionCooldown = 2.0;
  missionTextEl.textContent = "Topshiriq bajarildi! Mukofot hisobga o'tdi.";
  missionTimerEl.textContent = "";
}

// To'qnashuv tekshiruvi
function circleRectCollision(cx, cy, cr, rx, ry, rw, rh) {
  const closestX = Math.max(rx, Math.min(cx, rx + rw));
  const closestY = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy < cr * cr;
}

function getCarCorners(car) {
  const cos = Math.cos(car.angle);
  const sin = Math.sin(car.angle);
  const hw = car.w / 2;
  const hh = car.h / 2;
  const local = [
    { x: -hw, y: -hh },
    { x: hw, y: -hh },
    { x: hw, y: hh },
    { x: -hw, y: hh }
  ];
  return local.map((p) => ({
    x: car.x + p.x * cos - p.y * sin,
    y: car.y + p.x * sin + p.y * cos
  }));
}

function carHitsBuilding(car) {
  const corners = getCarCorners(car);
  for (const b of buildings) {
    if (b.isPark) continue;
    // Bino burchaklari yoki mashina markazi tekshiruvi
    for (const pt of corners) {
      if (pt.x >= b.x && pt.x <= b.x + b.w && pt.y >= b.y && pt.y <= b.y + b.h) {
        return true;
      }
    }
    if (circleRectCollision(car.x, car.y, Math.min(car.w, car.h) * 0.42, b.x, b.y, b.w, b.h)) {
      return true;
    }
  }
  return false;
}

// Mashinaga kirish / chiqish
function toggleEnterExitCar() {
  if (!gameStarted) return;

  if (player.inCarId !== null) {
    const car = cars.find((c) => c.id === player.inCarId);
    if (car) {
      const sideAngle = car.angle - Math.PI / 2;
      const exitX = car.x + Math.cos(sideAngle) * (car.h / 2 + 16);
      const exitY = car.y + Math.sin(sideAngle) * (car.h / 2 + 16);
      player.x = Math.max(20, Math.min(WORLD_WIDTH - 20, exitX));
      player.y = Math.max(20, Math.min(WORLD_HEIGHT - 20, exitY));
      player.angle = car.angle;
      car.speed *= 0.35;
    }
    player.inCarId = null;
    playerStateEl.textContent = "PIYODA";
    playExitCarSound();
    return;
  }

  // Eng yaqin mashinani topish
  let nearest = null;
  let bestDist = 62;
  for (const car of cars) {
    const d = Math.hypot(car.x - player.x, car.y - player.y);
    if (d < bestDist) {
      bestDist = d;
      nearest = car;
    }
  }

  if (nearest) {
    nearest.ai = false;
    player.inCarId = nearest.id;
    playerStateEl.textContent = `RULDA: ${nearest.name.toUpperCase()}`;
    playEnterCarSound();
  }
}

// Yangilanish sikli
function update(dt) {
  if (!gameStarted) return;

  // Topshiriq taymeri
  if (currentMission) {
    currentMission.timeLeft -= dt;
    if (currentMission.timeLeft <= 0) {
      missionTextEl.textContent = "Vaqt tugadi! Yangi topshiriq boshlanmoqda...";
      currentMission = null;
      missionCooldown = 2.0;
    } else {
      updateMissionHUD();
    }
  } else {
    missionCooldown -= dt;
    if (missionCooldown <= 0) {
      startNewMission();
    }
  }

  const up = keys["KeyW"] || keys["ArrowUp"];
  const down = keys["KeyS"] || keys["ArrowDown"];
  const left = keys["KeyA"] || keys["ArrowLeft"];
  const right = keys["KeyD"] || keys["ArrowRight"];
  const turbo = keys["ShiftLeft"] || keys["ShiftRight"];
  const brake = keys["Space"];

  if (player.inCarId !== null) {
    const car = cars.find((c) => c.id === player.inCarId);
    if (car) {
      const maxSpd = turbo ? car.maxSpeed * 1.32 : car.maxSpeed;
      const accelRate = turbo ? car.accel * 1.35 : car.accel;

      if (up) {
        car.speed += accelRate * dt;
      } else if (down) {
        car.speed -= accelRate * 0.85 * dt;
      } else {
        // Tabiiy ishqalanish
        car.speed *= Math.pow(0.22, dt);
        if (Math.abs(car.speed) < 4) car.speed = 0;
      }

      if (brake) {
        car.speed *= Math.pow(0.015, dt);
        if (Math.abs(car.speed) < 6) car.speed = 0;
      }

      car.speed = Math.max(-maxSpd * 0.45, Math.min(maxSpd, car.speed));

      // Burilish faqat harakatlanganda
      if (Math.abs(car.speed) > 12) {
        const steerDir = car.speed >= 0 ? 1 : -1;
        const steerSpeed = 2.85 * Math.min(1, Math.abs(car.speed) / 140);
        if (left) car.angle -= steerSpeed * steerDir * dt;
        if (right) car.angle += steerSpeed * steerDir * dt;
      }

      const prevX = car.x;
      const prevY = car.y;
      car.x += Math.cos(car.angle) * car.speed * dt;
      car.y += Math.sin(car.angle) * car.speed * dt;

      // Chegaralar
      car.x = Math.max(36, Math.min(WORLD_WIDTH - 36, car.x));
      car.y = Math.max(36, Math.min(WORLD_HEIGHT - 36, car.y));

      // Binolar bilan to'qnashuv
      if (carHitsBuilding(car)) {
        car.x = prevX;
        car.y = prevY;
        if (Math.abs(car.speed) > 140) {
          playCrashSound();
        }
        car.speed = -car.speed * 0.35;
      }

      player.x = car.x;
      player.y = car.y;
      player.angle = car.angle;
    }
  } else {
    // Piyoda harakati
    let mx = 0;
    let my = 0;
    if (up) my -= 1;
    if (down) my += 1;
    if (left) mx -= 1;
    if (right) mx += 1;

    if (mx !== 0 || my !== 0) {
      const len = Math.hypot(mx, my);
      mx /= len;
      my /= len;
      const walkSpeed = turbo ? 245 : 155;
      const prevX = player.x;
      const prevY = player.y;

      player.x += mx * walkSpeed * dt;
      player.y += my * walkSpeed * dt;
      player.angle = Math.atan2(my, mx);

      player.x = Math.max(20, Math.min(WORLD_WIDTH - 20, player.x));
      player.y = Math.max(20, Math.min(WORLD_HEIGHT - 20, player.y));

      for (const b of buildings) {
        if (b.isPark) continue;
        if (circleRectCollision(player.x, player.y, player.radius, b.x, b.y, b.w, b.h)) {
          player.x = prevX;
          player.y = prevY;
          break;
        }
      }
    }
  }

  // AI mashinalarni harakatlantirish
  for (const car of cars) {
    if (!car.ai || car.id === player.inCarId) continue;
    const aiSpeed = 135 * car.aiDir;
    const prevX = car.x;
    const prevY = car.y;

    if (car.aiAxis === "x") {
      car.angle = car.aiDir > 0 ? 0 : Math.PI;
      car.x += aiSpeed * dt;
    } else {
      car.angle = car.aiDir > 0 ? Math.PI / 2 : -Math.PI / 2;
      car.y += aiSpeed * dt;
    }

    if (
      car.x < 80 ||
      car.x > WORLD_WIDTH - 80 ||
      car.y < 80 ||
      car.y > WORLD_HEIGHT - 80 ||
      carHitsBuilding(car)
    ) {
      car.x = prevX;
      car.y = prevY;
      car.aiDir *= -1;
    }
  }

  // Topshiriq nuqtalariga yetishni tekshirish
  if (currentMission && currentMission.target) {
    const dist = Math.hypot(player.x - currentMission.target.x, player.y - currentMission.target.y);
    const triggerRadius = player.inCarId !== null ? 54 : 38;

    if (dist <= triggerRadius) {
      if (currentMission.type === "courier" || currentMission.type === "taxi") {
        if (currentMission.stage === "pickup") {
          currentMission.stage = "dropoff";
          currentMission.target = currentMission.dropoff;
          playTone(587.33, 0.14, "triangle", 0.07);
          updateMissionHUD();
        } else {
          completeCurrentMission();
        }
      } else if (currentMission.type === "checkpoints") {
        currentMission.index += 1;
        playTone(620, 0.12, "square", 0.06);
        if (currentMission.index >= currentMission.points.length) {
          completeCurrentMission();
        } else {
          currentMission.target = currentMission.points[currentMission.index];
          updateMissionHUD();
        }
      }
    }
  }
}

// Chizish funksiyalari
function drawCity(camX, camY) {
  // Asfalt fon
  ctx.fillStyle = "#1b212c";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Yo'l chiziqlari
  ctx.save();
  ctx.translate(-camX, -camY);

  ctx.strokeStyle = "rgba(250, 204, 21, 0.35)";
  ctx.lineWidth = 3;
  ctx.setLineDash([22, 22]);

  for (const rx of roadCentersX) {
    ctx.beginPath();
    ctx.moveTo(rx, 0);
    ctx.lineTo(rx, WORLD_HEIGHT);
    ctx.stroke();
  }

  for (const ry of roadCentersY) {
    ctx.beginPath();
    ctx.moveTo(0, ry);
    ctx.lineTo(WORLD_WIDTH, ry);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Binolar va parklar
  for (const b of buildings) {
    if (
      b.x + b.w < camX - 40 ||
      b.x > camX + canvas.width + 40 ||
      b.y + b.h < camY - 40 ||
      b.y > camY + canvas.height + 40
    ) {
      continue;
    }

    ctx.fillStyle = b.color;
    ctx.fillRect(b.x, b.y, b.w, b.h);

    ctx.strokeStyle = b.roofTrim;
    ctx.lineWidth = 3;
    ctx.strokeRect(b.x + 1.5, b.y + 1.5, b.w - 3, b.h - 3);

    if (!b.isPark && b.w > 70 && b.h > 70) {
      ctx.fillStyle = "rgba(148, 163, 184, 0.12)";
      ctx.fillRect(b.x + 14, b.y + 14, b.w - 28, b.h - 28);
    }
  }

  // Topshiriq markeri
  if (currentMission && currentMission.target) {
    const pulse = 1 + Math.sin(performance.now() * 0.008) * 0.14;
    const tx = currentMission.target.x;
    const ty = currentMission.target.y;
    const isDropoff =
      (currentMission.type === "courier" || currentMission.type === "taxi") &&
      currentMission.stage === "dropoff";

    ctx.save();
    ctx.beginPath();
    ctx.arc(tx, ty, 34 * pulse, 0, Math.PI * 2);
    ctx.fillStyle = isDropoff ? "rgba(74, 222, 128, 0.22)" : "rgba(250, 204, 21, 0.24)";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(tx, ty, 24, 0, Math.PI * 2);
    ctx.strokeStyle = isDropoff ? "#4ade80" : "#facc15";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }

  // Mashinalar
  for (const car of cars) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);

    // Soya
    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.fillRect(-car.w / 2 + 3, -car.h / 2 + 4, car.w, car.h);

    // Kuzov
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.roundRect(-car.w / 2, -car.h / 2, car.w, car.h, 6);
    ctx.fill();

    // Chiziq
    ctx.fillStyle = car.stripe;
    ctx.fillRect(-car.w / 2 + 4, -3, car.w - 8, 6);

    // Oyna
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(-4, -car.h / 2 + 4, 14, car.h - 8);

    // Faralar
    ctx.fillStyle = "#fef9c3";
    ctx.fillRect(car.w / 2 - 3, -car.h / 2 + 3, 3, 5);
    ctx.fillRect(car.w / 2 - 3, car.h / 2 - 8, 3, 5);

    ctx.restore();

    // Agar o'yinchi piyoda bo'lsa va yaqin bo'lsa, [E] ishorasi
    if (player.inCarId === null) {
      const d = Math.hypot(car.x - player.x, car.y - player.y);
      if (d < 62) {
        ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
        ctx.fillRect(car.x - 14, car.y - 34, 28, 20);
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(car.x - 14, car.y - 34, 28, 20);
        ctx.fillStyle = "#f8fafc";
        ctx.font = "bold 12px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("E", car.x, car.y - 20);
      }
    }
  }

  // Piyoda o'yinchi
  if (player.inCarId === null) {
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(player.angle);

    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.arc(0, 0, player.radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#f8fafc";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Old tomon ko'rsatkichi
    ctx.fillStyle = "#fbbf24";
    ctx.fillRect(6, -3, 9, 6);

    ctx.restore();
  }

  ctx.restore();
}

function drawMinimap() {
  mmCtx.clearRect(0, 0, minimapCanvas.width, minimapCanvas.height);
  mmCtx.fillStyle = "#111620";
  mmCtx.fillRect(0, 0, minimapCanvas.width, minimapCanvas.height);

  const sx = minimapCanvas.width / WORLD_WIDTH;
  const sy = minimapCanvas.height / WORLD_HEIGHT;

  // Binolar
  for (const b of buildings) {
    mmCtx.fillStyle = b.isPark ? "#166534" : "#334155";
    mmCtx.fillRect(b.x * sx, b.y * sy, Math.max(1, b.w * sx), Math.max(1, b.h * sy));
  }

  // Mashinalar
  for (const car of cars) {
    mmCtx.fillStyle = car.color;
    mmCtx.fillRect(car.x * sx - 2, car.y * sy - 2, 4, 4);
  }

  // Topshiriq nuqtasi
  if (currentMission && currentMission.target) {
    mmCtx.fillStyle = "#facc15";
    mmCtx.beginPath();
    mmCtx.arc(currentMission.target.x * sx, currentMission.target.y * sy, 4.5, 0, Math.PI * 2);
    mmCtx.fill();
  }

  // O'yinchi
  mmCtx.fillStyle = "#ffffff";
  mmCtx.beginPath();
  mmCtx.arc(player.x * sx, player.y * sy, 3.8, 0, Math.PI * 2);
  mmCtx.fill();
}

function render() {
  const camX = Math.max(0, Math.min(WORLD_WIDTH - canvas.width, player.x - canvas.width / 2));
  const camY = Math.max(0, Math.min(WORLD_HEIGHT - canvas.height, player.y - canvas.height / 2));

  drawCity(camX, camY);
  drawMinimap();
}

// Klaviatura va tugmalar hodisalari
window.addEventListener("keydown", (e) => {
  keys[e.code] = true;
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
    e.preventDefault();
  }
  if (e.code === "KeyE" || e.code === "KeyF") {
    toggleEnterExitCar();
  }
  if (e.code === "KeyM" && gameStarted) {
    startNewMission();
  }
});

window.addEventListener("keyup", (e) => {
  keys[e.code] = false;
});

document.querySelectorAll(".touch-btn").forEach((btn) => {
  const code = btn.getAttribute("data-key");
  btn.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    keys[code] = true;
    if (code === "KeyE") toggleEnterExitCar();
  });
  const release = () => {
    keys[code] = false;
  };
  btn.addEventListener("pointerup", release);
  btn.addEventListener("pointerleave", release);
  btn.addEventListener("pointercancel", release);
});

soundToggleBtn.addEventListener("click", () => {
  soundEnabled = !soundEnabled;
  soundToggleBtn.textContent = soundEnabled ? "🔊 Ovoz: ON" : "🔇 Ovoz: OFF";
  if (soundEnabled) ensureAudio();
});

startBtn.addEventListener("click", () => {
  overlayEl.classList.remove("visible");
  gameStarted = true;
  ensureAudio();
  if (!currentMission) {
    startNewMission();
  }
});

// Boshlang'ich sozlash va loop
buildCity();
let lastTime = performance.now();

function gameLoop(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  update(dt);
  render();

  requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);

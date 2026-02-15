const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const statusEl = document.getElementById("status");
const backgroundImage = new Image();
const skaterImage = new Image();
const bananaImage = new Image();
const explosionImage = new Image();
let backgroundReady = false;
let skaterReady = false;
let bananaReady = false;
let explosionReady = false;
backgroundImage.src = "assets/disco-background-colorful.jpg";
backgroundImage.onload = () => {
  backgroundReady = true;
};
skaterImage.src = "assets/skater-look-right.png";
skaterImage.onload = () => {
  skaterReady = true;
};
bananaImage.src = "assets/crisps.png";
bananaImage.onload = () => {
  bananaReady = true;
};
explosionImage.src = "assets/explosion.jpg";
explosionImage.onload = () => {
  explosionReady = true;
};

const world = {
  width: canvas.width,
  height: canvas.height,
  groundY: 470,
  gravity: 260,
  blastRadius: 58,
  winningScore: 3,
};

const throwSettings = {
  angle: 45,
  velocity: 80,
  minAngle: 0,
  maxAngle: 360,
  minVelocity: 20,
  maxVelocity: 140,
};

const inputState = {
  phase: "idle", // idle | name1 | name2 | angle | velocity
  buffer: "",
};

const STANCE = {
  NORMAL: "normal",
  DUCK: "duck",
  JUMP: "jump",
};

const players = [
  { id: 1, name: "Player 1", x: 120, color: "#005f99", stance: STANCE.NORMAL, alive: true, score: 0, hitFlash: 0 },
  { id: 2, name: "Player 2", x: 840, color: "#b00020", stance: STANCE.NORMAL, alive: true, score: 0, hitFlash: 0 },
];

const ui = {
  entryPanel: { y: 14, w: 360, h: 130, margin: 16 },
};

let turn = 0;
let projectile = null;
let explosion = null;
let winner = null;
let lastTimestamp = 0;
let roundResetAt = null;
let cursorBlinkTimer = 0;
let cursorVisible = true;

function clamp(value, min, max) {
  return Math.max(min, Math.min(value, max));
}

function normalizeAngle(value) {
  return ((value % 360) + 360) % 360;
}

function updateHud(text) {
  statusEl.textContent = text;
}

function isNamePhase() {
  return inputState.phase === "name1" || inputState.phase === "name2";
}

function currentThrowerName() {
  return players[turn].name;
}

function beginNameEntry() {
  inputState.phase = "name1";
  inputState.buffer = "";
  updateHud("Player 1, enter your name and press Enter.");
}

function beginTurnInput() {
  if (winner || projectile || explosion || isNamePhase()) {
    return;
  }
  inputState.phase = "angle";
  inputState.buffer = "";
  updateHud(`${currentThrowerName()} angle? Type number, Enter to confirm.`);
}

function resetRound() {
  players.forEach((p) => {
    p.alive = true;
    p.stance = STANCE.NORMAL;
    p.hitFlash = 0;
  });
  projectile = null;
  explosion = null;
  roundResetAt = null;

  if (!winner && !isNamePhase()) {
    beginTurnInput();
  }
}

function resetMatch() {
  players.forEach((p) => {
    p.score = 0;
  });
  winner = null;
  turn = 0;
  throwSettings.angle = 45;
  throwSettings.velocity = 80;
  beginNameEntry();
  resetRound();
}

function getBaseRect(player) {
  return { x: player.x - 18, y: world.groundY - 70, w: 36, h: 70 };
}

function getHitbox(player) {
  const base = getBaseRect(player);
  if (player.stance === STANCE.DUCK) {
    return { x: base.x, y: base.y + 30, w: base.w, h: 40 };
  }
  if (player.stance === STANCE.JUMP) {
    return { x: base.x, y: base.y - 45, w: base.w, h: base.h };
  }
  return base;
}

function circleIntersectsRect(cx, cy, cr, rect) {
  const nearestX = clamp(cx, rect.x, rect.x + rect.w);
  const nearestY = clamp(cy, rect.y, rect.y + rect.h);
  const dx = cx - nearestX;
  const dy = cy - nearestY;
  return dx * dx + dy * dy <= cr * cr;
}

function startProjectile() {
  if (projectile || explosion || winner) {
    return;
  }

  throwSettings.angle = normalizeAngle(throwSettings.angle);
  throwSettings.velocity = clamp(throwSettings.velocity, throwSettings.minVelocity, throwSettings.maxVelocity);

  const thrower = players[turn];
  const throwerRect = getHitbox(thrower);
  const radians = (throwSettings.angle * Math.PI) / 180;
  const speed = throwSettings.velocity * 4;
  const facing = turn === 0 ? 1 : -1;

  projectile = {
    x: thrower.x + facing * 26,
    y: throwerRect.y + 12,
    vx: Math.cos(radians) * speed * facing,
    vy: -Math.sin(radians) * speed,
    r: 6,
    ownerId: thrower.id,
    ownerImmunity: 0.22,
  };

  inputState.phase = "idle";
  inputState.buffer = "";
  updateHud(`${thrower.name} launched. Defender can jump/duck now.`);
}

function explode(x, y) {
  projectile = null;
  explosion = { x, y, t: 0, maxT: 0.65 };

  const hit = players.filter((p) => circleIntersectsRect(x, y, world.blastRadius, getHitbox(p)));
  if (hit.length > 0) {
    hit.forEach((p) => {
      p.alive = false;
      p.hitFlash = 0.45;
    });
  }
}

function handleRoundEnd() {
  const dead = players.filter((p) => !p.alive);
  if (dead.length === 0) {
    turn = turn === 0 ? 1 : 0;
    updateHud(`No KO. Next: ${players[turn].name}.`);
    return;
  }

  if (dead.length === 2) {
    turn = turn === 0 ? 1 : 0;
    updateHud(`Double KO. No points. Next: ${players[turn].name}.`);
    return;
  }

  const survivor = players.find((p) => p.alive);
  survivor.score += 1;

  if (survivor.score >= world.winningScore) {
    winner = survivor.id;
    inputState.phase = "idle";
    inputState.buffer = "";
    updateHud(`${survivor.name} wins the match! Press R to restart.`);
    return;
  }

  turn = turn === 0 ? 1 : 0;
  updateHud(`${survivor.name} scores. Next round starts with ${players[turn].name}.`);
}

function update(dt, now) {
  players.forEach((p) => {
    p.hitFlash = Math.max(0, p.hitFlash - dt);
  });

  cursorBlinkTimer += dt;
  if (cursorBlinkTimer >= 0.45) {
    cursorBlinkTimer = 0;
    cursorVisible = !cursorVisible;
  }

  if (projectile) {
    projectile.ownerImmunity = Math.max(0, projectile.ownerImmunity - dt);
    projectile.vy += world.gravity * dt;
    projectile.x += projectile.vx * dt;
    projectile.y += projectile.vy * dt;

    const out = projectile.x < -30 || projectile.x > world.width + 30 || projectile.y > world.height + 50;
    if (out) {
      explode(projectile.x, Math.min(projectile.y, world.groundY));
    } else if (projectile.y + projectile.r >= world.groundY) {
      explode(projectile.x, world.groundY);
    } else {
      const touchPlayer = players.find((p) => {
        if (p.id === projectile.ownerId && projectile.ownerImmunity > 0) {
          return false;
        }
        return circleIntersectsRect(projectile.x, projectile.y, projectile.r, getHitbox(p));
      });
      if (touchPlayer) {
        explode(projectile.x, projectile.y);
      }
    }
  }

  if (explosion) {
    explosion.t += dt;
    if (explosion.t >= explosion.maxT) {
      explosion = null;
      handleRoundEnd();
      if (!winner) {
        roundResetAt = now + 500;
      }
    }
  }

  if (roundResetAt && now >= roundResetAt) {
    resetRound();
    roundResetAt = null;
  }
}

function drawBackground() {
  if (backgroundReady) {
    ctx.drawImage(backgroundImage, 0, 0, world.width, world.height);
    return;
  }

  ctx.fillStyle = "#d7ecff";
  ctx.fillRect(0, 0, world.width, world.height);
}

function drawGround() {
  // Keep ground physics active, but no visible ground layer.
}

function drawSkater(player) {
  const hitbox = getHitbox(player);
  const spriteW = 78;
  const spriteH = player.stance === STANCE.DUCK ? 62 : 96;
  const spriteX = player.x - spriteW / 2;
  const spriteY = hitbox.y + hitbox.h - spriteH;
  const shouldFlip = player.id === 2;

  ctx.save();
  if (!player.alive) {
    ctx.globalAlpha = 0.55;
  }

  if (skaterReady) {
    if (shouldFlip) {
      ctx.translate(spriteX + spriteW / 2, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(skaterImage, -spriteW / 2, spriteY, spriteW, spriteH);
    } else {
      ctx.drawImage(skaterImage, spriteX, spriteY, spriteW, spriteH);
    }
  } else {
    // Fallback placeholder while sprite is loading.
    ctx.fillStyle = player.alive ? player.color : "#4b4b4b";
    ctx.fillRect(hitbox.x, hitbox.y + 16, hitbox.w, hitbox.h - 16);
    ctx.beginPath();
    ctx.arc(hitbox.x + hitbox.w / 2, hitbox.y + 8, 8, 0, Math.PI * 2);
    ctx.fill();
  }

  if (player.hitFlash > 0 && Math.floor(player.hitFlash * 24) % 2 === 0) {
    ctx.fillStyle = "rgba(255, 110, 110, 0.5)";
    ctx.fillRect(spriteX, spriteY, spriteW, spriteH);
  }

  ctx.restore();
}

function drawPlayerNames() {
  function drawOutlinedText(text, x, y) {
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#000";
    ctx.strokeText(text, x, y);
    ctx.fillStyle = "#fff";
    ctx.fillText(text, x, y);
  }

  ctx.save();
  ctx.font = "bold 22px Trebuchet MS";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";

  players.forEach((player) => {
    drawOutlinedText(player.name, player.x, world.groundY + 10);
  });
  ctx.restore();
}

function drawProjectile() {
  if (!projectile) {
    return;
  }
  if (bananaReady) {
    const size = 22;
    const rotation = Math.atan2(projectile.vy, projectile.vx);
    ctx.save();
    ctx.translate(projectile.x, projectile.y);
    ctx.rotate(rotation);
    ctx.drawImage(bananaImage, -size / 2, -size / 2, size, size);
    ctx.restore();
    return;
  }

  ctx.fillStyle = "#f9de45";
  ctx.beginPath();
  ctx.arc(projectile.x, projectile.y, projectile.r, 0, Math.PI * 2);
  ctx.fill();
}

function drawExplosion() {
  if (!explosion) {
    return;
  }

  const life = explosion.t / explosion.maxT;
  const radius = world.blastRadius * (0.55 + life * 0.45);

  if (explosionReady) {
    const size = world.blastRadius * (1.2 + life * 1.1);
    ctx.save();
    ctx.globalAlpha = 0.95 - life * 0.35;
    ctx.drawImage(explosionImage, explosion.x - size, explosion.y - size, size * 2, size * 2);
    ctx.restore();
    return;
  }

  ctx.globalAlpha = 0.28;
  ctx.fillStyle = "#ff4d00";
  ctx.beginPath();
  ctx.arc(explosion.x, explosion.y, world.blastRadius, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = 0.85;
  ctx.fillStyle = "#ffb703";
  ctx.beginPath();
  ctx.arc(explosion.x, explosion.y, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = 1;
}

function drawCanvasHud() {
  const activeSide =
    inputState.phase === "name2"
      ? 1
      : inputState.phase === "name1"
        ? 0
        : winner
          ? winner - 1
          : turn;
  const entryX =
    activeSide === 0
      ? ui.entryPanel.margin
      : world.width - ui.entryPanel.w - ui.entryPanel.margin;
  const entry = { x: entryX, y: ui.entryPanel.y, w: ui.entryPanel.w, h: ui.entryPanel.h };
  const winnerPlayer = players.find((player) => player.id === winner);
  const label =
    winnerPlayer
      ? "MATCH WINNER"
      : inputState.phase === "name1"
        ? "PLAYER 1 NAME"
        : inputState.phase === "name2"
          ? "PLAYER 2 NAME"
          : inputState.phase === "angle"
            ? "ANGLE"
            : inputState.phase === "velocity"
              ? "VELOCITY"
              : "WAIT";
  const inputActive = isNamePhase() || inputState.phase === "angle" || inputState.phase === "velocity";
  const cursorChar = cursorVisible ? "_" : " ";
  const displayValue = inputState.buffer || (inputActive ? cursorChar : "");

  function drawOutlinedText(text, x, y) {
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#000";
    ctx.strokeText(text, x, y);
    ctx.fillStyle = "#fff";
    ctx.fillText(text, x, y);
  }

  ctx.font = "bold 28px Trebuchet MS";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  if (winnerPlayer) {
    drawOutlinedText("MATCH WINNER", entry.x + 12, entry.y + 24);
    drawOutlinedText(winnerPlayer.name, entry.x + 12, entry.y + 54);
    ctx.font = "bold 24px Trebuchet MS";
    drawOutlinedText("PRESS R TO RESTART", entry.x + 12, entry.y + 84);
    return;
  }

  drawOutlinedText(`${label}`, entry.x + 12, entry.y + 24);
  drawOutlinedText(`${displayValue}`, entry.x + 12, entry.y + 54);

}

function render() {
  ctx.clearRect(0, 0, world.width, world.height);
  drawBackground();
  drawGround();
  drawSkater(players[0]);
  drawSkater(players[1]);
  drawPlayerNames();
  drawProjectile();
  drawExplosion();
  drawCanvasHud();
}

function tick(timestamp) {
  if (!lastTimestamp) {
    lastTimestamp = timestamp;
  }
  const dt = Math.min((timestamp - lastTimestamp) / 1000, 0.033);
  lastTimestamp = timestamp;

  update(dt, timestamp);
  render();

  requestAnimationFrame(tick);
}

function setDefenderStance(stance) {
  if (!projectile || winner) {
    return;
  }
  const defender = players[turn === 0 ? 1 : 0];
  defender.stance = stance;
}

function commitInputValue() {
  if (inputState.phase === "name1" || inputState.phase === "name2") {
    const cleaned = inputState.buffer.trim();
    const fallback = inputState.phase === "name1" ? "Player 1" : "Player 2";
    const name = cleaned || fallback;

    if (inputState.phase === "name1") {
      players[0].name = name;
      inputState.phase = "name2";
      inputState.buffer = "";
      updateHud("Player 2, enter your name and press Enter.");
      return;
    }

    players[1].name = name;
    inputState.phase = "idle";
    inputState.buffer = "";
    beginTurnInput();
    return;
  }

  const value = Number(inputState.buffer);
  if (!Number.isFinite(value)) {
    updateHud(`Invalid ${inputState.phase}. Type a number and press Enter.`);
    return;
  }

  if (inputState.phase === "angle") {
    throwSettings.angle = normalizeAngle(Math.round(value));
    inputState.phase = "velocity";
    inputState.buffer = "";
    updateHud(`${currentThrowerName()} velocity? Type number, Enter to launch.`);
    return;
  }

  if (inputState.phase === "velocity") {
    throwSettings.velocity = clamp(Math.round(value), throwSettings.minVelocity, throwSettings.maxVelocity);
    startProjectile();
  }
}

window.addEventListener("keydown", (event) => {
  if (event.key === "ArrowDown") {
    event.preventDefault();
    setDefenderStance(STANCE.DUCK);
    return;
  }

  if (event.key === "ArrowUp") {
    event.preventDefault();
    setDefenderStance(STANCE.JUMP);
    return;
  }

  if (isNamePhase()) {
    if (/^[a-zA-Z0-9 ]$/.test(event.key) && inputState.buffer.length < 16) {
      inputState.buffer += event.key;
      return;
    }

    if (event.key === "Backspace") {
      inputState.buffer = inputState.buffer.slice(0, -1);
      event.preventDefault();
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();
      commitInputValue();
    }
    return;
  }

  if (event.key === "r" || event.key === "R") {
    resetMatch();
    return;
  }

  if (inputState.phase === "angle" || inputState.phase === "velocity") {
    if (/^[0-9]$/.test(event.key)) {
      inputState.buffer += event.key;
      return;
    }

    if (event.key === "Backspace") {
      inputState.buffer = inputState.buffer.slice(0, -1);
      event.preventDefault();
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();
      commitInputValue();
    }
  }
});

window.addEventListener("keyup", (event) => {
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    const defender = players[turn === 0 ? 1 : 0];
    defender.stance = STANCE.NORMAL;
  }
});

resetMatch();
requestAnimationFrame(tick);

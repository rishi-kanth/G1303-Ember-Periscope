
const canvas = document.getElementById("gameCanvas") || document.querySelector("canvas");

if (!canvas) {
    throw new Error("Canvas not found. Add a canvas with id='gameCanvas' to index.html.");
}

const ctx = canvas.getContext("2d");

const TILE = 76;
const COLS = 8;
const ROWS = 7;

canvas.width = COLS * TILE;
canvas.height = ROWS * TILE;

let gameState = "menu";
let level = 1;
let selectedMirror = 0;
let actions = 0;
let heat = 0;
let gravity = 1;
let beamPath = [];
let beamReachedExit = false;
let beamBlocked = false;
let lastTime = 0;

let mirrors = [];
let sentries = [];
let drafts = [];

const levels = {
    1: {
        source: { x: 0, y: 3, dir: 0 },
        exit: { x: 7, y: 1 },
        mirrors: [
            { x: 2, y: 3, type: "\\", correct: "/" },
            { x: 2, y: 1, type: "\\", correct: "/" }
        ],
        sentries: [
            { x: 5, y: 4, min: 4, max: 7, dir: 1, speed: 1 }
        ],
        drafts: []
    },
    2: {
        source: { x: 0, y: 4, dir: 0 },
        exit: { x: 5, y: 5 },
        mirrors: [
            { x: 2, y: 4, type: "\\", correct: "/" },
            { x: 2, y: 1, type: "\\", correct: "/" },
            { x: 5, y: 1, type: "/", correct: "\\" },
            { x: 4, y: 4, type: "/", correct: "/" }
        ],
        sentries: [
            { x: 4, y: 3, min: 3, max: 6, dir: 1, speed: 1 },
            { x: 6, y: 5, min: 5, max: 7, dir: -1, speed: 1 }
        ],
        drafts: [
            { x: 3, y: 3, dir: 1 },
            { x: 6, y: 2, dir: -1 }
        ]
    }
};

function loadLevel() {
    const data = levels[level];

    mirrors = data.mirrors.map(m => ({
        ...m,
        rotation: 0
    }));

    sentries = data.sentries.map(s => ({
        ...s,
        position: s.x,
        timer: 0
    }));

    drafts = data.drafts.map(d => ({ ...d }));

    selectedMirror = 0;
    actions = 0;
    heat = 0;
    gravity = 1;

    calculateBeam();
}

function startGame() {
    level = 1;
    gameState = "playing";
    loadLevel();
}

function resetLevel() {
    gameState = "playing";
    loadLevel();
}

function restart() {
    startGame();
}

function nextLevel() {
    if (level === 1) {
        level = 2;
        gameState = "playing";
        loadLevel();
    } else {
        gameState = "won";
    }
}

// Direction: 0 = right, 1 = down, 2 = left, 3 = up.
function reflect(direction, mirror) {
    if (mirror === "/") {
        return [3, 2, 1, 0][direction];
    }

    return [1, 0, 3, 2][direction];
}

function calculateBeam() {
    const source = levels[level].source;
    const exit = levels[level].exit;

    let x = source.x;
    let y = source.y;
    let direction = source.dir;

    beamPath = [];
    beamReachedExit = false;
    beamBlocked = false;

    const visited = new Set();

    for (let step = 0; step < 100; step++) {
        const key = `${x},${y},${direction}`;

        if (visited.has(key)) break;
        visited.add(key);

        beamPath.push({ x, y });

        if (x === exit.x && y === exit.y) {
            beamReachedExit = true;
            break;
        }

        const sentryHere = sentries.some(s =>
            Math.round(s.position) === x && s.y === y
        );

        if (sentryHere) {
            beamBlocked = true;
            break;
        }

        const mirror = mirrors.find(m => m.x === x && m.y === y);

        if (mirror) {
            direction = reflect(direction, mirror.type);
        }

        if (direction === 0) x++;
        else if (direction === 1) y++;
        else if (direction === 2) x--;
        else if (direction === 3) y--;

        if (x < 0 || x >= COLS || y < 0 || y >= ROWS) {
            break;
        }
    }

    // Check whether a charcoal draft crosses the beam.
    if (level === 2 && drafts.length) {
        const draftHit = drafts.some(d =>
            beamPath.some(p =>
                p.x === Math.round(d.x) && p.y === d.y
            )
        );

        if (draftHit) {
            heat = Math.min(100, heat + 0.5);
        }
    }
}

function rotateMirror(index = selectedMirror) {
    if (gameState !== "playing") return;
    if (!mirrors[index]) return;

    mirrors[index].type =
        mirrors[index].type === "/" ? "\\" : "/";

    actions++;

    // Gravity changes every fifth rotation in Level 2.
    if (level === 2 && actions % 5 === 0) {
        gravity *= -1;

        drafts.forEach(d => {
            d.dir *= -1;
        });

        sentries.forEach(s => {
            s.dir *= -1;
        });
    }

    calculateBeam();

    const requiredActions = level === 1 ? 2 : 5;

    if (
        beamReachedExit &&
        !beamBlocked &&
        actions >= requiredActions
    ) {
        gameState = "won";
    }
}

function selectMirror(index) {
    if (index >= 0 && index < mirrors.length) {
        selectedMirror = index;
    }
}

function update(delta) {
    if (gameState !== "playing") return;

    sentries.forEach(s => {
        s.timer += delta;

        if (s.timer > 0.65) {
            s.position += s.dir * s.speed;
            s.timer = 0;

            if (s.position >= s.max || s.position <= s.min) {
                s.dir *= -1;
            }
        }
    });

    drafts.forEach(d => {
        d.x += d.dir * delta * 0.35;

        if (d.x > COLS) d.x = -1;
        if (d.x < -1) d.x = COLS;
    });

    calculateBeam();

    if (heat >= 100) {
        gameState = "lost";
    }
}

function drawGrid() {
    ctx.fillStyle = "#171513";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = "#39312b";
    ctx.lineWidth = 1;

    for (let x = 0; x <= COLS; x++) {
        ctx.beginPath();
        ctx.moveTo(x * TILE, 0);
        ctx.lineTo(x * TILE, canvas.height);
        ctx.stroke();
    }

    for (let y = 0; y <= ROWS; y++) {
        ctx.beginPath();
        ctx.moveTo(0, y * TILE);
        ctx.lineTo(canvas.width, y * TILE);
        ctx.stroke();
    }
}

function drawSource() {
    const s = levels[level].source;

    ctx.fillStyle = "#ff9b35";
    ctx.beginPath();
    ctx.arc(
        s.x * TILE + TILE / 2,
        s.y * TILE + TILE / 2,
        17,
        0,
        Math.PI * 2
    );
    ctx.fill();

    ctx.fillStyle = "#fff1c2";
    ctx.font = "bold 13px Arial";
    ctx.textAlign = "center";
    ctx.fillText("SOURCE", s.x * TILE + TILE / 2, s.y * TILE + 65);
}

function drawExit() {
    const e = levels[level].exit;

    ctx.fillStyle = "#32e89a";
    ctx.fillRect(
        e.x * TILE + 13,
        e.y * TILE + 13,
        TILE - 26,
        TILE - 26
    );

    ctx.fillStyle = "#10251b";
    ctx.font = "bold 12px Arial";
    ctx.textAlign = "center";
    ctx.fillText(
        "EXIT",
        e.x * TILE + TILE / 2,
        e.y * TILE + TILE / 2 + 4
    );
}

function drawMirrors() {
    mirrors.forEach((m, i) => {
        const cx = m.x * TILE + TILE / 2;
        const cy = m.y * TILE + TILE / 2;

        ctx.fillStyle = i === selectedMirror ? "#76512c" : "#44372b";
        ctx.fillRect(m.x * TILE + 8, m.y * TILE + 8, TILE - 16, TILE - 16);

        ctx.strokeStyle = i === selectedMirror ? "#ffd36b" : "#c8a36b";
        ctx.lineWidth = i === selectedMirror ? 6 : 4;

        ctx.beginPath();

        if (m.type === "/") {
            ctx.moveTo(cx - 19, cy + 19);
            ctx.lineTo(cx + 19, cy - 19);
        } else {
            ctx.moveTo(cx - 19, cy - 19);
            ctx.lineTo(cx + 19, cy + 19);
        }

        ctx.stroke();

        ctx.fillStyle = "#fff";
        ctx.font = "12px Arial";
        ctx.textAlign = "center";
        ctx.fillText(`M${i + 1}`, cx, cy + 31);
    });
}

function drawBeam() {
    if (beamPath.length < 2) return;

    ctx.save();
    ctx.strokeStyle = "#ff9c35";
    ctx.lineWidth = 7;
    ctx.shadowColor = "#ff6a00";
    ctx.shadowBlur = 18;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    ctx.beginPath();

    beamPath.forEach((p, i) => {
        const x = p.x * TILE + TILE / 2;
        const y = p.y * TILE + TILE / 2;

        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    });

    ctx.stroke();
    ctx.restore();
}

function drawSentries() {
    sentries.forEach(s => {
        ctx.fillStyle = "#e04b42";
        ctx.beginPath();
        ctx.arc(
            s.position * TILE + TILE / 2,
            s.y * TILE + TILE / 2,
            15,
            0,
            Math.PI * 2
        );
        ctx.fill();

        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.arc(
            s.position * TILE + TILE / 2 - 5,
            s.y * TILE + TILE / 2 - 3,
            3,
            0,
            Math.PI * 2
        );
        ctx.arc(
            s.position * TILE + TILE / 2 + 5,
            s.y * TILE + TILE / 2 - 3,
            3,
            0,
            Math.PI * 2
        );
        ctx.fill();
    });
}

function drawDrafts() {
    drafts.forEach(d => {
        ctx.fillStyle = "rgba(190, 190, 190, 0.35)";
        ctx.beginPath();
        ctx.arc(
            d.x * TILE + TILE / 2,
            d.y * TILE + TILE / 2,
            17,
            0,
            Math.PI * 2
        );
        ctx.fill();
    });
}

function drawHUD() {
    ctx.fillStyle = "#f4e4c5";
    ctx.textAlign = "left";
    ctx.font = "bold 17px Arial";

    ctx.fillText(`LEVEL ${level}`, 14, 25);
    ctx.fillText(`ROTATIONS: ${actions}`, 130, 25);
    ctx.fillText(`GRAVITY: ${gravity === 1 ? "DOWN" : "UP"}`, 300, 25);

    ctx.fillStyle = "#6a2921";
    ctx.fillRect(500, 12, 150, 13);

    ctx.fillStyle = "#ff6d32";
    ctx.fillRect(500, 12, 150 * (heat / 100), 13);

    ctx.fillStyle = "#fff";
    ctx.font = "12px Arial";
    ctx.fillText("HEAT", 655, 23);
}

function drawInstructions() {
    ctx.fillStyle = "#e8d5b7";
    ctx.font = "14px Arial";
    ctx.textAlign = "left";

    ctx.fillText(
        "Click a mirror to select | Q / E / SPACE: Rotate",
        12,
        canvas.height - 14
    );
}

function drawOverlay(title, subtitle) {
    ctx.fillStyle = "rgba(0,0,0,0.82)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.textAlign = "center";

    ctx.fillStyle = "#ffae4d";
    ctx.font = "bold 42px Arial";
    ctx.fillText(title, canvas.width / 2, canvas.height / 2 - 35);

    ctx.fillStyle = "#ffffff";
    ctx.font = "18px Arial";
    ctx.fillText(subtitle, canvas.width / 2, canvas.height / 2 + 15);
}

function draw() {
    drawGrid();

    if (gameState === "menu") {
        drawOverlay("EMBER PERISCOPE", "Press ENTER to start");
        return;
    }

    drawBeam();
    drawSource();
    drawExit();
    drawMirrors();
    drawSentries();
    drawDrafts();
    drawHUD();
    drawInstructions();

    if (gameState === "won") {
        if (level === 1) {
            drawOverlay("LEVEL 1 COMPLETE", "Press ENTER to continue to Level 2");
        } else {
            drawOverlay("YOU WIN!", "Press ENTER to play again");
        }
    }

    if (gameState === "lost") {
        drawOverlay("FORGE OVERHEATED!", "Press ENTER to retry");
    }
}

function gameLoop(timestamp) {
    const delta = Math.min((timestamp - lastTime) / 1000 || 0, 0.05);
    lastTime = timestamp;

    update(delta);
    draw();

    requestAnimationFrame(gameLoop);
}

// Keyboard controls.
document.addEventListener("keydown", e => {
    const key = e.key.toLowerCase();

    if (key === "enter") {
        e.preventDefault();

        if (gameState === "menu") {
            startGame();
        } else if (gameState === "won") {
            if (level === 1) {
                nextLevel();
            } else {
                startGame();
            }
        } else if (gameState === "lost") {
            restart();
        }

        return;
    }

    if (key === "r") {
        restart();
        return;
    }

    if (gameState !== "playing") return;

    if (key === "q" || key === "e" || key === " ") {
        e.preventDefault();
        rotateMirror();
    }

    if (key === "arrowright") {
        selectMirror((selectedMirror + 1) % mirrors.length);
    }

    if (key === "arrowleft") {
        selectMirror(
            (selectedMirror - 1 + mirrors.length) % mirrors.length
        );
    }
});

// Click to select a mirror.
canvas.addEventListener("click", e => {
    if (gameState !== "playing") return;

    const rect = canvas.getBoundingClientRect();

    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    const x = Math.floor((e.clientX - rect.left) * scaleX / TILE);
    const y = Math.floor((e.clientY - rect.top) * scaleY / TILE);

    const index = mirrors.findIndex(m => m.x === x && m.y === y);

    if (index !== -1) {
        selectMirror(index);
    }
});

// Initialize.
loadLevel();
gameState = "menu";
requestAnimationFrame(gameLoop);

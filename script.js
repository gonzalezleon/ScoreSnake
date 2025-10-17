const BOARD_SIZE = 20;
const INITIAL_SPEED = 250;
const SPEED_STEP_PER_FOOD = 14;
const MIN_SPEED = 90;
const FOOD_SPAWN_INTERVAL = 4000;
const MAX_FOOD_ITEMS = 3;
const HIGH_SCORE_STORAGE_KEY = "scoreSnakeHighScore";

const boardElement = document.getElementById("game-board");
const boardLayerElement = document.querySelector(".board-layer");
const pausedOverlay = document.getElementById("paused");
const scoreElement = document.getElementById("score");
const highScoreElement = document.getElementById("high-score");
const finalScoreElement = document.getElementById("final-score");
const finalBestScoreElement = document.getElementById("final-best-score");
const newRecordElement = document.getElementById("new-record");
const gameOverElement = document.getElementById("game-over");
const restartButton = document.getElementById("restart");
const playAgainButton = document.getElementById("play-again");

const cells = [];
let snake = [];
let direction = { x: -1, y: 0 };
let nextDirection = { x: -1, y: 0 };
let foods = [];
let score = 0;
let foodsConsumed = 0;
// Tracks delayed growth when the score gains extra digits.
let pendingGrowth = 0;
let currentSpeed = INITIAL_SPEED;
let tickTimeoutId = null;
let foodSpawnIntervalId = null;
let isGameOver = false;
let isPaused = false;
let highScore = 0;
let hasBeatenRecordThisGame = false;

let audioCtx = null;
let audioUnlockPending = true;

function setupBoard() {
    const totalCells = BOARD_SIZE * BOARD_SIZE;
    for (let i = 0; i < totalCells; i += 1) {
        const cell = document.createElement("div");
        cell.classList.add("cell");
        cells.push(cell);
        boardElement.appendChild(cell);
    }
}

function indexFromCoords({ x, y }) {
    return y * BOARD_SIZE + x;
}

function coordKey({ x, y }) {
    return `${x},${y}`;
}

function resetGame() {
    clearTimeout(tickTimeoutId);
    clearInterval(foodSpawnIntervalId);

    score = 0;
    foodsConsumed = 0;
    pendingGrowth = 0;
    currentSpeed = INITIAL_SPEED;
    isGameOver = false;
    isPaused = false;
    hasBeatenRecordThisGame = false;
    direction = { x: -1, y: 0 };
    nextDirection = { x: -1, y: 0 };
    foods = [];

    const center = Math.floor(BOARD_SIZE / 2);
    snake = [
        { x: center, y: center },
        { x: center + 1, y: center },
    ];

    gameOverElement.hidden = true;
    newRecordElement.hidden = true;
    pausedOverlay.hidden = true;
    boardLayerElement.classList.remove("shake");
    boardElement.classList.remove("eat-flash");

    spawnFood(true);
    updateScore();
    render();

    scheduleFoodSpawn();
    gameLoop();
}

function scheduleFoodSpawn() {
    clearInterval(foodSpawnIntervalId);
    if (isPaused || isGameOver) {
        return;
    }
    foodSpawnIntervalId = setInterval(() => {
        if (!isGameOver && !isPaused) {
            spawnFood(true);
        }
    }, FOOD_SPAWN_INTERVAL);
}

function spawnFood(forceRender = false) {
    if (isGameOver || isPaused) {
        return;
    }

    if (foods.length >= MAX_FOOD_ITEMS) {
        return;
    }

    const availablePositions = [];
    for (let y = 0; y < BOARD_SIZE; y += 1) {
        for (let x = 0; x < BOARD_SIZE; x += 1) {
            const occupiedBySnake = snake.some(segment => segment.x === x && segment.y === y);
            const occupiedByFood = foods.some(food => food.x === x && food.y === y);
            if (!occupiedBySnake && !occupiedByFood) {
                availablePositions.push({ x, y });
            }
        }
    }

    if (availablePositions.length === 0) {
        endGame();
        return;
    }

    const position = availablePositions[Math.floor(Math.random() * availablePositions.length)];
    const value = Math.floor(Math.random() * 9) + 1;
    foods.push({ ...position, value });

    if (forceRender && !isGameOver) {
        render();
    }
}

function gameLoop() {
    if (isGameOver || isPaused) {
        return;
    }
    tickTimeoutId = setTimeout(() => {
        if (!isGameOver && !isPaused) {
            step();
            gameLoop();
        }
    }, currentSpeed);
}

function step() {
    direction = nextDirection;
    const newHead = {
        x: snake[0].x + direction.x,
        y: snake[0].y + direction.y,
    };

    const foodIndex = foods.findIndex(food => food.x === newHead.x && food.y === newHead.y);
    const foodValue = foodIndex !== -1 ? foods[foodIndex].value : 0;

    if (isOutOfBounds(newHead) || isBodyCollision(newHead, foodValue)) {
        endGame();
        return;
    }

    snake.unshift(newHead);

    if (foodValue > 0) {
        foodsConsumed += 1;
        const previousLength = bodyLength(score);
        score += foodValue;
        const newLength = bodyLength(score);
        const extraSegments = newLength - previousLength;
        if (extraSegments > 0) {
            pendingGrowth += extraSegments;
        }
        foods.splice(foodIndex, 1);
        triggerEatFeedback();
        updateScore();
        updateSpeed();
        spawnFood();
    }

    if (pendingGrowth > 0) {
        pendingGrowth -= 1;
    } else {
        snake.pop();
    }

    render();
}

function isOutOfBounds(position) {
    return (
        position.x < 0 ||
        position.x >= BOARD_SIZE ||
        position.y < 0 ||
        position.y >= BOARD_SIZE
    );
}

function isBodyCollision(position, foodValue) {
    const willGrow = pendingGrowth > 0 || bodyLength(score + foodValue) > bodyLength(score);

    return snake.some((segment, index) => {
        if (!willGrow && index === snake.length - 1) {
            return false;
        }
        return segment.x === position.x && segment.y === position.y;
    });
}

function bodyLength(value = score) {
    return `<${value}`.length;
}

function getHeadSymbol() {
    if (direction.x === -1) {
        return "<";
    }
    if (direction.x === 1) {
        return ">";
    }
    if (direction.y === -1) {
        return "^";
    }
    if (direction.y === 1) {
        return "v";
    }
    return "<";
}

function applyOrientationClass(cell, index) {
    cell.classList.remove("snake-head", "snake-body", "face-left", "face-right", "face-up", "face-down");

    if (index === 0) {
        cell.classList.add("snake-head");
        const headOrientation = getHeadOrientationClass();
        if (headOrientation) {
            cell.classList.add(headOrientation);
        }
    } else {
        cell.classList.add("snake-body");
    }
}

function getHeadOrientationClass() {
    if (direction.x === 1) {
        return "face-right";
    }
    if (direction.x === -1) {
        return "face-left";
    }
    if (direction.y === 1) {
        return "face-down";
    }
    if (direction.y === -1) {
        return "face-up";
    }
    return null;
}

function render() {
    for (let i = 0; i < cells.length; i += 1) {
        const cell = cells[i];
        cell.classList.remove("snake", "snake-head", "snake-body", "face-left", "face-right", "face-up", "face-down", "vertical", "food");
        cell.textContent = "";
    }

    const digits = score > 0 ? String(score).split("") : ["0"];
    const charAssignments = new Map();

    snake.forEach((segment, index) => {
        let charToDisplay = " ";
        if (index === 0) {
            charToDisplay = getHeadSymbol();
        } else {
            const relativeIndex = index - 1;
            const isReverse = direction.x === 1 || direction.y === 1;
            const targetIndex = isReverse ? digits.length - 1 - relativeIndex : relativeIndex;
            charToDisplay = digits[targetIndex] ?? " ";
        }
        charAssignments.set(coordKey(segment), charToDisplay);
    });

    snake.forEach((segment, index) => {
        const cell = cells[indexFromCoords(segment)];
        if (!cell) {
            return;
        }
        cell.classList.add("snake");
        applyOrientationClass(cell, index);
        const charToDisplay = charAssignments.get(coordKey(segment)) ?? " ";
        cell.textContent = charToDisplay;
    });

    foods.forEach(food => {
        const cell = cells[indexFromCoords(food)];
        if (!cell || cell.classList.contains("snake")) {
            return;
        }
        cell.classList.add("food");
        cell.textContent = String(food.value);
    });
}

function updateScore() {
    scoreElement.textContent = String(score);
    if (score > highScore) {
        highScore = score;
        hasBeatenRecordThisGame = true;
        saveHighScore(highScore);
        newRecordElement.hidden = false;
    }
    updateHighScoreDisplay();
}

function updateHighScoreDisplay() {
    highScoreElement.textContent = String(highScore);
    finalBestScoreElement.textContent = String(highScore);
}

function saveHighScore(value) {
    try {
        localStorage.setItem(HIGH_SCORE_STORAGE_KEY, String(value));
    } catch {
        // ignore storage failures (private browsing, etc.)
    }
}

function loadHighScore() {
    try {
        const stored = localStorage.getItem(HIGH_SCORE_STORAGE_KEY);
        if (stored !== null) {
            const parsed = Number.parseInt(stored, 10);
            if (!Number.isNaN(parsed) && parsed >= 0) {
                highScore = parsed;
            }
        }
    } catch {
        highScore = 0;
    }
}

function updateSpeed() {
    currentSpeed = Math.max(MIN_SPEED, INITIAL_SPEED - foodsConsumed * SPEED_STEP_PER_FOOD);
}

function endGame() {
    isGameOver = true;
    isPaused = false;
    clearTimeout(tickTimeoutId);
    clearInterval(foodSpawnIntervalId);
    finalScoreElement.textContent = String(score);
    finalBestScoreElement.textContent = String(highScore);
    newRecordElement.hidden = !hasBeatenRecordThisGame;
    gameOverElement.hidden = false;
    pausedOverlay.hidden = true;
    boardLayerElement.classList.add("shake");
    playGameOverSound();
}

function handleKeydown(event) {
    if (audioUnlockPending) {
        ensureAudioContext();
    }

    if (event.code === "Space") {
        event.preventDefault();
        togglePause();
        return;
    }

    const { key } = event;
    const directionMap = {
        ArrowUp: { x: 0, y: -1 },
        ArrowDown: { x: 0, y: 1 },
        ArrowLeft: { x: -1, y: 0 },
        ArrowRight: { x: 1, y: 0 },
    };

    const newDirection = directionMap[key];
    if (!newDirection) {
        return;
    }

    event.preventDefault();

    if ((newDirection.x === -direction.x && newDirection.y === -direction.y) || isGameOver) {
        return;
    }

    nextDirection = newDirection;
}

function togglePause() {
    if (isGameOver) {
        return;
    }

    if (isPaused) {
        resumeGame();
    } else {
        pauseGame();
    }
}

function pauseGame() {
    if (isPaused) {
        return;
    }
    isPaused = true;
    clearTimeout(tickTimeoutId);
    clearInterval(foodSpawnIntervalId);
    pausedOverlay.hidden = false;
    playPauseSound();
}

function resumeGame() {
    if (!isPaused) {
        return;
    }
    isPaused = false;
    pausedOverlay.hidden = true;
    playPauseSound();
    scheduleFoodSpawn();
    gameLoop();
}

function ensureAudioContext() {
    if (!audioCtx) {
        try {
            audioCtx = new AudioContext();
        } catch {
            audioCtx = null;
        }
    }
    if (audioCtx && audioCtx.state === "suspended") {
        audioCtx.resume().catch(() => {});
    }
    audioUnlockPending = false;
}

function playTone(frequency, duration, type = "square", volume = 0.08) {
    if (!audioCtx) {
        return;
    }

    const oscillator = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    oscillator.type = type;
    oscillator.frequency.value = frequency;

    gain.gain.setValueAtTime(volume, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + duration / 1000);

    oscillator.connect(gain);
    gain.connect(audioCtx.destination);

    oscillator.start();
    oscillator.stop(audioCtx.currentTime + duration / 1000);
}

function triggerEatFeedback() {
    playTone(900, 120, "square");
    boardElement.classList.remove("eat-flash");
    void boardElement.offsetWidth;
    boardElement.classList.add("eat-flash");
}

function playPauseSound() {
    playTone(480, 100, "triangle", 0.05);
}

function playGameOverSound() {
    playTone(180, 320, "sawtooth", 0.09);
}

function init() {
    setupBoard();
    loadHighScore();
    updateHighScoreDisplay();

    document.addEventListener("keydown", handleKeydown);
    restartButton.addEventListener("click", () => {
        ensureAudioContext();
        resetGame();
    });
    playAgainButton.addEventListener("click", () => {
        ensureAudioContext();
        resetGame();
    });

    boardElement.addEventListener("animationend", event => {
        if (event.animationName === "eatFlash") {
            boardElement.classList.remove("eat-flash");
        }
    });

    boardLayerElement.addEventListener("animationend", event => {
        if (event.animationName === "boardShake") {
            boardLayerElement.classList.remove("shake");
        }
    });

    resetGame();
}

window.addEventListener("DOMContentLoaded", init);

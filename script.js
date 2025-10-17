const BOARD_SIZE = 20;
const INITIAL_SPEED = 250;
const SPEED_STEP_PER_FOOD = 14;
const MIN_SPEED = 90;
const FOOD_SPAWN_INTERVAL = 4000;
const MAX_FOOD_ITEMS = 3;
const HIGH_SCORE_STORAGE_KEY = "scoreSnakeHighScore";
const GAME_MODE_STORAGE_KEY = "scoreSnakeGameMode";
const THEME_STORAGE_KEY = "scoreSnakeTheme";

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
const gameModeSelect = document.getElementById("game-mode-select");
const themeSelect = document.getElementById("theme-select");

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
let gameMode = "classic"; // 'classic' or 'zen'
let currentTheme = "default";

// Touch support variables
let touchStartX = 0,
  touchStartY = 0;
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

const Coords = {
  key: ({ x, y }) => `${x},${y}`,
  index: ({ x, y }) => y * BOARD_SIZE + x,
  equals: (a, b) => a.x === b.x && a.y === b.y,
};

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
  gameMode = loadGameMode();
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
  gameModeSelect.value = gameMode;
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
      const occupiedBySnake = snake.some(
        (segment) => segment.x === x && segment.y === y
      );
      const occupiedByFood = foods.some((food) => food.x === x && food.y === y);
      if (!occupiedBySnake && !occupiedByFood) {
        availablePositions.push({ x, y });
      }
    }
  }

  if (availablePositions.length === 0) {
    endGame();
    return;
  }

  const position =
    availablePositions[Math.floor(Math.random() * availablePositions.length)];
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

  const foodIndex = foods.findIndex(
    (food) => food.x === newHead.x && food.y === newHead.y
  );
  const foodValue = foodIndex !== -1 ? foods[foodIndex].value : 0; // Value of food at newHead

  // Check for game over conditions
  if (
    gameMode === "classic" &&
    (isOutOfBounds(newHead) || isBodyCollision(newHead, foodValue))
  ) {
    endGame();
    return;
  }

  // Handle wrap-around in Zen mode
  if (gameMode === "zen") {
    newHead.x = (newHead.x + BOARD_SIZE) % BOARD_SIZE;
    newHead.y = (newHead.y + BOARD_SIZE) % BOARD_SIZE;
    // In Zen mode, body collision is ignored, so no need to check here.
  }

  snake.unshift(newHead);

  if (foodValue > 0) {
    const oldScore = score;
    foodsConsumed += 1;
    score += foodValue;

    const extraSegments = getScoreDigitIncrease(oldScore, score);
    if (extraSegments > 0) {
      // Grow if score adds digits (e.g., 9 -> 10)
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
  if (gameMode === "zen") {
    return false; // No out of bounds in Zen mode
  } else {
    return (
      position.x < 0 ||
      position.x >= BOARD_SIZE ||
      position.y < 0 ||
      position.y >= BOARD_SIZE
    );
  }
}

function isBodyCollision(position, foodValue) {
  if (gameMode === "zen") return false; // No body collision in Zen mode
  // The snake grows if it eats, or if there's pending growth.
  const willGrow = foodValue > 0 || pendingGrowth > 0; // foodValue is the value of the food at the *newHead*

  // Check against all segments. If the snake isn't growing, the tail will move,
  // so we can ignore it for collision purposes.
  return snake.some((segment, index) => {
    if (!willGrow && index === snake.length - 1) {
      return false;
    }
    return Coords.equals(segment, position);
  });
}

// Calculates if the number of digits increases between two scores.
function getScoreDigitIncrease(oldScore, newScore) {
  const oldDigits = String(oldScore).length;
  const newDigits = String(newScore).length;
  return Math.max(0, newDigits - oldDigits);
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
  cell.classList.remove(
    "snake-head",
    "snake-body",
    "face-left",
    "face-right",
    "face-up",
    "face-down"
  );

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
    cell.classList.remove(
      "snake",
      "snake-head",
      "snake-body",
      "face-left",
      "face-right",
      "face-up",
      "face-down",
      "vertical",
      "food"
    );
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
      const targetIndex = isReverse
        ? digits.length - 1 - relativeIndex
        : relativeIndex;
      charToDisplay = digits[targetIndex] ?? " ";
    }
    charAssignments.set(Coords.key(segment), charToDisplay);
  });

  snake.forEach((segment, index) => {
    const cell = cells[Coords.index(segment)];
    if (!cell) {
      return;
    }
    cell.classList.add("snake");
    applyOrientationClass(cell, index);
    const charToDisplay = charAssignments.get(Coords.key(segment)) ?? " ";
    cell.textContent = charToDisplay;
  });

  foods.forEach((food) => {
    const cell = cells[Coords.index(food)];
    if (!cell || cell.classList.contains("snake")) {
      return;
    }
    cell.classList.add("food");
    cell.textContent = String(food.value);
  });
}

function updateScore() {
  scoreElement.textContent = String(score);

  // Only update high score in classic mode
  if (gameMode === "classic") {
    if (score > highScore) {
      highScore = score;
      hasBeatenRecordThisGame = true;
      saveHighScore(highScore);
      newRecordElement.hidden = false;
    }
  } else {
    newRecordElement.hidden = true; // No new record in Zen mode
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

function loadGameMode() {
  try {
    const stored = localStorage.getItem(GAME_MODE_STORAGE_KEY);
    if (stored === "classic" || stored === "zen") {
      return stored;
    }
  } catch {
    // ignore storage failures
  }
  return "classic"; // Default mode
}

function saveGameMode(mode) {
  try {
    localStorage.setItem(GAME_MODE_STORAGE_KEY, mode);
  } catch {
    // ignore storage failures
  }
}

function handleGameModeChange(event) {
  gameMode = event.target.value;
  saveGameMode(gameMode);
}

function updateSpeed() {
  currentSpeed = Math.max(
    MIN_SPEED,
    INITIAL_SPEED - foodsConsumed * SPEED_STEP_PER_FOOD
  );
}

function endGame() {
  if (gameMode === "classic") {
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
  } else {
    resetGame(); // In Zen mode, just reset and continue
  }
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

  if (
    (newDirection.x === -direction.x && newDirection.y === -direction.y) ||
    isGameOver
  ) {
    return;
  }

  nextDirection = newDirection;
  playDirectionChangeSound();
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
  gain.gain.exponentialRampToValueAtTime(
    0.0001,
    audioCtx.currentTime + duration / 1000
  );

  oscillator.connect(gain);
  gain.connect(audioCtx.destination);

  oscillator.start();
  oscillator.stop(audioCtx.currentTime + duration / 1000);
}

function triggerEatFeedback() {
  playEatSound();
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

function playEatSound() {
  playTone(900, 120, "square", 0.08);
}

function playGameStartSound() {
  playTone(600, 80, "sine", 0.07);
  setTimeout(() => playTone(800, 100, "sine", 0.07), 100);
}

function playDirectionChangeSound() {
  playTone(300, 50, "square", 0.03);
}

function playScoreIncreaseSound() {
  playTone(1200, 70, "triangle", 0.06);
}

// --- Theme Management ---
function applyTheme(themeName) {
  document.body.setAttribute("data-theme", themeName);
  currentTheme = themeName;
  saveTheme(themeName);
}

function loadTheme() {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    if (stored) {
      return stored;
    }
  } catch {
    // ignore storage failures
  }
  return "default"; // Default theme
}

function saveTheme(theme) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // ignore storage failures
  }
}

function handleThemeChange(event) {
  applyTheme(event.target.value);
}

// --- Mobile/Touch Support ---
const TOUCH_THRESHOLD = 30; // Minimum distance for a swipe to be registered

function handleTouchStart(event) {
  if (audioUnlockPending) {
    ensureAudioContext();
  }
  event.preventDefault(); // Prevent scrolling
  const touch = event.touches[0];
  touchStartX = touch.clientX;
  touchStartY = touch.clientY;
}

function handleTouchMove(event) {
  event.preventDefault(); // Prevent scrolling
}

function handleTouchEnd(event) {
  if (isGameOver || isPaused) {
    return;
  }

  const touch = event.changedTouches[0];
  const touchEndX = touch.clientX;
  const touchEndY = touch.clientY;

  const deltaX = touchEndX - touchStartX;
  const deltaY = touchEndY - touchStartY;

  if (
    Math.abs(deltaX) < TOUCH_THRESHOLD &&
    Math.abs(deltaY) < TOUCH_THRESHOLD
  ) {
    return; // Not a significant swipe
  }

  let newDirection = null;
  if (Math.abs(deltaX) > Math.abs(deltaY)) {
    // Horizontal swipe
    newDirection = deltaX > 0 ? { x: 1, y: 0 } : { x: -1, y: 0 };
  } else {
    // Vertical swipe
    newDirection = deltaY > 0 ? { x: 0, y: 1 } : { x: 0, y: -1 };
  }

  if (
    newDirection &&
    (newDirection.x !== -direction.x || newDirection.y !== -direction.y)
  ) {
    nextDirection = newDirection;
    playDirectionChangeSound();
  }
}

function init() {
  setupBoard();
  loadHighScore();
  applyTheme(loadTheme());
  gameMode = loadGameMode();
  updateHighScoreDisplay();
  themeSelect.value = currentTheme;

  document.addEventListener("keydown", handleKeydown);
  restartButton.addEventListener("click", () => {
    ensureAudioContext();
    resetGame();
  });
  playAgainButton.addEventListener("click", () => {
    ensureAudioContext();
    resetGame();
  });
  gameModeSelect.addEventListener("change", handleGameModeChange);
  themeSelect.addEventListener("change", handleThemeChange);

  boardElement.addEventListener("touchstart", handleTouchStart, {
    passive: false,
  });
  boardElement.addEventListener("touchmove", handleTouchMove, {
    passive: false,
  });
  boardElement.addEventListener("touchend", handleTouchEnd, { passive: false });

  boardElement.addEventListener("animationend", (event) => {
    if (event.animationName === "eatFlash") {
      boardElement.classList.remove("eat-flash");
    }
  });

  boardLayerElement.addEventListener("animationend", (event) => {
    if (event.animationName === "boardShake") {
      boardLayerElement.classList.remove("shake");
    }
  });
  playGameStartSound();

  resetGame();
}

window.addEventListener("DOMContentLoaded", init);

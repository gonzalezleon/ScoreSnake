const BOARD_SIZE = 20;
const INITIAL_SPEED = 250;
const SPEED_STEP_PER_FOOD = 14;
const MIN_SPEED = 90;
const FOOD_SPAWN_INTERVAL = 4000;
const MAX_FOOD_ITEMS = 4;
const HIGH_SCORES_STORAGE_KEY = "scoreSnakeHighScores";
const LEGACY_HIGH_SCORE_KEY = "scoreSnakeHighScore";
const GAME_MODE_STORAGE_KEY = "scoreSnakeGameMode";
const THEME_STORAGE_KEY = "scoreSnakeTheme";
const COLOR_MODE_STORAGE_KEY = "scoreSnakeColorMode";
const DEFAULT_THEME = "classic-green";
const DEFAULT_COLOR_MODE = "dark";
const MODE_LABELS = {
  classic: "Clasico",
  zen: "Zen",
  survival: "Survival",
};
const AVAILABLE_GAME_MODES = Object.keys(MODE_LABELS);
const LEGACY_THEME_MAP = {
  default: "classic-green",
  blue: "classic-blue",
  red: "classic-red",
};
const AVAILABLE_THEMES = new Set([
  "classic-green",
  "classic-blue",
  "classic-red",
  "modern",
]);
const FoodType = {
  NORMAL: "normal",
  NEGATIVE: "negative",
  DIVIDER: "divider",
  MULTIPLIER: "multiplier",
};
const HEAD_SYMBOLS = {
  left: "<",
  right: ">",
  up: "^",
  down: "v",
};
const SURVIVAL_NEGATIVE_MAX = 2;
const SURVIVAL_NEGATIVE_LIFETIME = 6000;
const SURVIVAL_DIVIDER_LIFETIME = 9000;
const SURVIVAL_MULTIPLIER_LIFETIME = 5000;
const SURVIVAL_OBSTACLE_LIFETIME = 7000;
const SURVIVAL_OBSTACLE_MIN_LENGTH = 3;
const SURVIVAL_OBSTACLE_MAX_LENGTH = 5;
const SURVIVAL_COMBO_WINDOW_MS = 2000;
const SURVIVAL_COMBO_INCREMENT = 0.5;
const SURVIVAL_MAX_COMBO_MULTIPLIER = 4;
const SURVIVAL_NEGATIVE_SPAWN_MIN = 5000;
const SURVIVAL_NEGATIVE_SPAWN_MAX = 9000;
const SURVIVAL_SPECIAL_SPAWN_MIN = 8000;
const SURVIVAL_SPECIAL_SPAWN_MAX = 13000;
const SURVIVAL_OBSTACLE_SPAWN_MIN = 6000;
const SURVIVAL_OBSTACLE_SPAWN_MAX = 11000;

const boardElement = document.getElementById("game-board");
const boardLayerElement = document.querySelector(".board-layer");
const pausedOverlay = document.getElementById("paused");
const scoreElement = document.getElementById("score");
const scoreModeNameElement = document.getElementById("score-mode-name");
const highScoreElement = document.getElementById("high-score");
const finalScoreElement = document.getElementById("final-score");
const finalBestScoreElement = document.getElementById("final-best-score");
const finalModeNameElement = document.getElementById("final-mode-name");
const newRecordElement = document.getElementById("new-record");
const gameOverElement = document.getElementById("game-over");
const restartButton = document.getElementById("restart");
const pauseButton = document.getElementById("pause");
const pauseIconElement = pauseButton ? pauseButton.querySelector("span") : null;
const muteButton = document.getElementById("mute");
const soundIconElement = document.querySelector("[data-sound-icon]");
const playAgainButton = document.getElementById("play-again");
const gameModeSelect = document.getElementById("game-mode-select");
const themeSelect = document.getElementById("theme-select");
const colorModeSelect = document.getElementById("color-mode-select");
const survivalStatsElement = document.getElementById("survival-stats");
const comboMultiplierElement = document.getElementById("combo-multiplier");
const comboCountElement = document.getElementById("combo-count");

const cells = [];
let snake = [];
let direction = { x: -1, y: 0 };
let nextDirection = { x: -1, y: 0 };
let foods = [];
let obstacles = [];
let score = 0;
let foodsConsumed = 0;
// Tracks delayed growth when the score gains extra digits.
let pendingGrowth = 0;
let currentSpeed = INITIAL_SPEED;
let tickTimeoutId = null;
let foodSpawnIntervalId = null;
let survivalNegativeTimeoutId = null;
let survivalSpecialTimeoutId = null;
let survivalObstacleTimeoutId = null;
let isGameOver = false;
let isPaused = false;
let isAwaitingStart = true;
let hasBeatenRecordThisGame = false;
let gameMode = "classic";
let currentTheme = DEFAULT_THEME;
let colorMode = DEFAULT_COLOR_MODE;
let highScores = {
  classic: 0,
  zen: 0,
  survival: 0,
};
let comboCount = 0;
let comboMultiplier = 1;
let lastFoodTimestamp = 0;
let isMuted = false;

// Touch support variables
let touchStartX = 0,
  touchStartY = 0;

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

function normalizeGameMode(mode) {
  return AVAILABLE_GAME_MODES.includes(mode) ? mode : "classic";
}

function getModeLabel(mode) {
  return MODE_LABELS[mode] ?? MODE_LABELS.classic;
}

function formatMultiplier(value) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function updateSurvivalStats() {
  if (survivalStatsElement) {
    survivalStatsElement.hidden = gameMode !== "survival";
  }
  if (comboMultiplierElement) {
    comboMultiplierElement.textContent = formatMultiplier(comboMultiplier);
  }
  if (comboCountElement) {
    comboCountElement.textContent = String(comboCount);
  }
}

function updateModeUI() {
  const label = getModeLabel(gameMode);
  if (scoreModeNameElement) {
    scoreModeNameElement.textContent = label;
  }
  if (finalModeNameElement) {
    finalModeNameElement.textContent = label;
  }
  if (gameModeSelect) {
    gameModeSelect.value = gameMode;
  }
  updateSurvivalStats();
  updateHighScoreDisplay();
}

function updateMuteButton() {
  if (!muteButton) {
    return;
  }
  const iconTarget = soundIconElement || muteButton;
  if (iconTarget) {
    iconTarget.textContent = isMuted ? "\uD83D\uDD07" : "\uD83D\uDD0A";
  }
  muteButton.setAttribute("aria-pressed", String(isMuted));
}

function toggleMute() {
  isMuted = !isMuted;
  if (!isMuted) {
    ensureAudioContext();
  }
  updateMuteButton();
}

function updatePauseButton() {
  if (!pauseButton) {
    return;
  }
  const iconTarget = pauseIconElement || pauseButton;
  if (iconTarget) {
    iconTarget.textContent = isPaused ? "\u25B6" : "\u23F8";
  }
  pauseButton.setAttribute("aria-pressed", String(isPaused));
}

function getInitialSpeedForMode(mode) {
  switch (mode) {
    case "zen":
      return INITIAL_SPEED;
    case "survival":
      return INITIAL_SPEED;
    default:
      return INITIAL_SPEED;
  }
}

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function getTimestamp() {
  if (typeof performance !== "undefined" && typeof performance.now === "function") {
    return performance.now();
  }
  return Date.now();
}

function resetGame({ autoStart = false } = {}) {
  clearTimeout(tickTimeoutId);
  clearInterval(foodSpawnIntervalId);
  clearSurvivalTimers();

  score = 0;
  foodsConsumed = 0;
  pendingGrowth = 0;
  currentSpeed = getInitialSpeedForMode(gameMode);
  isGameOver = false;
  isPaused = false;
  isAwaitingStart = true;
  hasBeatenRecordThisGame = false;
  comboCount = 0;
  comboMultiplier = 1;
  lastFoodTimestamp = 0;
  foods = [];
  obstacles = [];

  direction = { x: -1, y: 0 };
  nextDirection = { x: -1, y: 0 };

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
  updatePauseButton();

  spawnFood({ forceRender: true });
  updateScore();
  updateModeUI();
  render();

  if (autoStart) {
    startGame();
  }
}

function scheduleFoodSpawn() {
  clearInterval(foodSpawnIntervalId);
  if (isPaused || isGameOver || isAwaitingStart) {
    return;
  }
  foodSpawnIntervalId = setInterval(() => {
    if (!isGameOver && !isPaused && !isAwaitingStart) {
      spawnFood({ forceRender: true });
    }
  }, FOOD_SPAWN_INTERVAL);
}

function countFoodsByType(type) {
  return foods.reduce(
    (total, food) => (food.type === type ? total + 1 : total),
    0
  );
}

function createFood(position, type = FoodType.NORMAL) {
  const timestamp = getTimestamp();
  if (type === FoodType.NEGATIVE) {
    return {
      ...position,
      type,
      value: -randomInt(1, 5),
      expiresAt: timestamp + SURVIVAL_NEGATIVE_LIFETIME,
    };
  }
  if (type === FoodType.DIVIDER) {
    return {
      ...position,
      type,
      value: 0,
      expiresAt: timestamp + SURVIVAL_DIVIDER_LIFETIME,
    };
  }
  if (type === FoodType.MULTIPLIER) {
    return {
      ...position,
      type,
      value: 0,
      expiresAt: timestamp + SURVIVAL_MULTIPLIER_LIFETIME,
    };
  }
  return {
    ...position,
    type: FoodType.NORMAL,
    value: randomInt(1, 9),
    expiresAt: null,
  };
}

function spawnFood(options = {}) {
  const normalizedOptions =
    typeof options === "boolean" ? { forceRender: options } : options;
  const {
    type = FoodType.NORMAL,
    forceRender = false,
  } = normalizedOptions;

  if (
    isGameOver ||
    isPaused ||
    (isAwaitingStart && !forceRender) ||
    (type !== FoodType.NORMAL && gameMode !== "survival")
  ) {
    return false;
  }

  pruneExpiredEntities();

  if (type === FoodType.NORMAL && countFoodsByType(FoodType.NORMAL) >= MAX_FOOD_ITEMS) {
    return false;
  }
  if (type === FoodType.NEGATIVE && countFoodsByType(FoodType.NEGATIVE) >= SURVIVAL_NEGATIVE_MAX) {
    return false;
  }
  if (
    type === FoodType.DIVIDER &&
    foods.some((food) => food.type === FoodType.DIVIDER)
  ) {
    return false;
  }
  if (
    type === FoodType.MULTIPLIER &&
    foods.some((food) => food.type === FoodType.MULTIPLIER)
  ) {
    return false;
  }

  const availablePositions = [];
  for (let y = 0; y < BOARD_SIZE; y += 1) {
    for (let x = 0; x < BOARD_SIZE; x += 1) {
      const occupiedBySnake = snake.some(
        (segment) => segment.x === x && segment.y === y
      );
      const occupiedByFood = foods.some(
        (food) => food.x === x && food.y === y
      );
      const occupiedByObstacle = obstacles.some(
        (obstacle) => obstacle.x === x && obstacle.y === y
      );
      if (!occupiedBySnake && !occupiedByFood && !occupiedByObstacle) {
        availablePositions.push({ x, y });
      }
    }
  }

  if (availablePositions.length === 0) {
    endGame();
    return false;
  }

  const position =
    availablePositions[randomInt(0, availablePositions.length - 1)];
  const food = createFood(position, type);
  foods.push(food);

  if ((forceRender || type !== FoodType.NORMAL) && !isGameOver) {
    render();
  }
  return true;
}

function pruneExpiredEntities() {
  const now = getTimestamp();
  const initialFoodCount = foods.length;
  foods = foods.filter(
    (food) => food.expiresAt === null || food.expiresAt > now
  );
  const initialObstacleCount = obstacles.length;
  obstacles = obstacles.filter((obstacle) => obstacle.expiresAt > now);
  return (
    initialFoodCount !== foods.length ||
    initialObstacleCount !== obstacles.length
  );
}

function isObstacleCollision(position) {
  return obstacles.some(
    (obstacle) => obstacle.x === position.x && obstacle.y === position.y
  );
}

function shouldBlockSpawns() {
  return isGameOver || isPaused || isAwaitingStart;
}

function clearSurvivalTimers() {
  clearTimeout(survivalNegativeTimeoutId);
  clearTimeout(survivalSpecialTimeoutId);
  clearTimeout(survivalObstacleTimeoutId);
  survivalNegativeTimeoutId = null;
  survivalSpecialTimeoutId = null;
  survivalObstacleTimeoutId = null;
}

function scheduleSurvivalEvents() {
  if (gameMode !== "survival") {
    return;
  }
  scheduleNextNegativeFood();
  scheduleNextSpecialFood();
  scheduleNextObstacle();
}

function scheduleNextNegativeFood(
  delay = randomInt(SURVIVAL_NEGATIVE_SPAWN_MIN, SURVIVAL_NEGATIVE_SPAWN_MAX)
) {
  clearTimeout(survivalNegativeTimeoutId);
  survivalNegativeTimeoutId = setTimeout(() => {
    if (shouldBlockSpawns()) {
      scheduleNextNegativeFood(600);
      return;
    }
    const spawned = spawnFood({ type: FoodType.NEGATIVE, forceRender: true });
    scheduleNextNegativeFood(spawned ? undefined : 1600);
  }, delay);
}

function scheduleNextSpecialFood(
  delay = randomInt(SURVIVAL_SPECIAL_SPAWN_MIN, SURVIVAL_SPECIAL_SPAWN_MAX)
) {
  clearTimeout(survivalSpecialTimeoutId);
  survivalSpecialTimeoutId = setTimeout(() => {
    if (shouldBlockSpawns()) {
      scheduleNextSpecialFood(600);
      return;
    }
    const specialTypes = [FoodType.DIVIDER, FoodType.MULTIPLIER];
    const selected =
      specialTypes[randomInt(0, specialTypes.length - 1)];
    const spawned = spawnFood({ type: selected, forceRender: true });
    scheduleNextSpecialFood(spawned ? undefined : 2000);
  }, delay);
}

function scheduleNextObstacle(
  delay = randomInt(SURVIVAL_OBSTACLE_SPAWN_MIN, SURVIVAL_OBSTACLE_SPAWN_MAX)
) {
  clearTimeout(survivalObstacleTimeoutId);
  survivalObstacleTimeoutId = setTimeout(() => {
    if (shouldBlockSpawns()) {
      scheduleNextObstacle(700);
      return;
    }
    const spawned = spawnObstacleCluster();
    scheduleNextObstacle(spawned ? undefined : 2500);
  }, delay);
}

function spawnObstacleCluster() {
  if (gameMode !== "survival") {
    return false;
  }
  pruneExpiredEntities();
  if (obstacles.length > 0) {
    return false;
  }

  const candidates = [];
  for (let y = 0; y < BOARD_SIZE; y += 1) {
    for (let x = 0; x < BOARD_SIZE; x += 1) {
      ["horizontal", "vertical"].forEach((orientation) => {
        const length = randomInt(
          SURVIVAL_OBSTACLE_MIN_LENGTH,
          SURVIVAL_OBSTACLE_MAX_LENGTH
        );
        const cellsToOccupy = [];
        for (let i = 0; i < length; i += 1) {
          const cellX = x + (orientation === "horizontal" ? i : 0);
          const cellY = y + (orientation === "vertical" ? i : 0);
          if (
            cellX < 0 ||
            cellX >= BOARD_SIZE ||
            cellY < 0 ||
            cellY >= BOARD_SIZE
          ) {
            cellsToOccupy.length = 0;
            break;
          }
          cellsToOccupy.push({ x: cellX, y: cellY });
        }

        if (cellsToOccupy.length === 0) {
          return;
        }

        const overlaps = cellsToOccupy.some((position) => {
          const occupiedBySnake = snake.some((segment) =>
            Coords.equals(segment, position)
          );
          if (occupiedBySnake) {
            return true;
          }
          const occupiedByFood = foods.some((food) =>
            Coords.equals(food, position)
          );
          if (occupiedByFood) {
            return true;
          }
          const occupiedByObstacle = obstacles.some((obstacle) =>
            Coords.equals(obstacle, position)
          );
          return occupiedByObstacle;
        });

        if (!overlaps) {
          candidates.push(cellsToOccupy);
        }
      });
    }
  }

  if (candidates.length === 0) {
    return false;
  }

  const cluster =
    candidates[randomInt(0, candidates.length - 1)];
  const expiresAt = getTimestamp() + SURVIVAL_OBSTACLE_LIFETIME;
  cluster.forEach((position) => {
    obstacles.push({ ...position, expiresAt });
  });
  playObstacleSpawnSound();
  render();
  return true;
}

function gameLoop() {
  if (isGameOver || isPaused || isAwaitingStart) {
    return;
  }
  tickTimeoutId = setTimeout(() => {
    if (!isGameOver && !isPaused && !isAwaitingStart) {
      step();
      gameLoop();
    }
  }, currentSpeed);
}

function step() {
  pruneExpiredEntities();

  direction = nextDirection;
  let newHead = {
    x: snake[0].x + direction.x,
    y: snake[0].y + direction.y,
  };

  let foodIndex = foods.findIndex(
    (food) => food.x === newHead.x && food.y === newHead.y
  );
  let consumedFood = foodIndex !== -1 ? foods[foodIndex] : null;

  if (gameMode !== "zen" && isOutOfBounds(newHead)) {
    endGame();
    return;
  }

  if (gameMode === "zen") {
    newHead.x = (newHead.x + BOARD_SIZE) % BOARD_SIZE;
    newHead.y = (newHead.y + BOARD_SIZE) % BOARD_SIZE;
    foodIndex = foods.findIndex(
      (food) => food.x === newHead.x && food.y === newHead.y
    );
    consumedFood = foodIndex !== -1 ? foods[foodIndex] : null;
  }

  if (gameMode !== "zen" && isObstacleCollision(newHead)) {
    endGame();
    return;
  }

  const willGrowThisStep =
    (consumedFood && consumedFood.type === FoodType.NORMAL) ||
    pendingGrowth > 0;

  if (gameMode !== "zen" && isBodyCollision(newHead, willGrowThisStep)) {
    endGame();
    return;
  }

  snake.unshift(newHead);

  if (consumedFood) {
    foods.splice(foodIndex, 1);
    handleFoodConsumption(consumedFood);
  } else if (gameMode === "survival" && comboCount > 0) {
    const now = getTimestamp();
    if (
      lastFoodTimestamp &&
      now - lastFoodTimestamp > SURVIVAL_COMBO_WINDOW_MS * 1.5
    ) {
      resetSurvivalCombo();
    }
  }

  if (pendingGrowth > 0) {
    pendingGrowth -= 1;
  } else {
    snake.pop();
  }

  pruneExpiredEntities();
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

function isBodyCollision(position, willGrow) {
  if (gameMode === "zen") return false; // No body collision in Zen mode
  // Check against all segments. If the snake isn't growing, the tail will move,
  // so we can ignore it for collision purposes.
  return snake.some((segment, index) => {
    if (!willGrow && index === snake.length - 1) {
      return false;
    }
    return Coords.equals(segment, position);
  });
}

function resetSurvivalCombo() {
  comboCount = 0;
  comboMultiplier = 1;
  lastFoodTimestamp = 0;
  updateSurvivalStats();
}

function applySurvivalCombo(baseValue) {
  if (gameMode !== "survival") {
    resetSurvivalCombo();
    return baseValue;
  }
  const now = getTimestamp();
  if (
    lastFoodTimestamp &&
    now - lastFoodTimestamp <= SURVIVAL_COMBO_WINDOW_MS
  ) {
    comboCount += 1;
    const nextMultiplier = Math.min(
      SURVIVAL_MAX_COMBO_MULTIPLIER,
      comboMultiplier + SURVIVAL_COMBO_INCREMENT
    );
    const increased = nextMultiplier > comboMultiplier && nextMultiplier > 1;
    comboMultiplier = nextMultiplier;
    if (increased) {
      playComboSound(comboMultiplier);
    }
  } else {
    comboCount = 1;
    comboMultiplier = 1;
  }
  lastFoodTimestamp = now;
  const gained = Math.max(1, Math.round(baseValue * comboMultiplier));
  updateSurvivalStats();
  return gained;
}

function handleFoodConsumption(food) {
  const previousScore = score;
  let spawnNormalReplacement = false;

  if (food.type === FoodType.NEGATIVE) {
    score = Math.max(0, score + food.value);
    if (gameMode === "survival") {
      resetSurvivalCombo();
    }
    playNegativeFoodSound();
  } else if (food.type === FoodType.DIVIDER) {
    score = Math.floor(score / 2);
    if (gameMode === "survival") {
      resetSurvivalCombo();
    }
    playDividerFoodSound();
  } else if (food.type === FoodType.MULTIPLIER) {
    score = Math.max(0, score * 2);
    if (gameMode === "survival" && comboCount > 0) {
      lastFoodTimestamp = getTimestamp();
      updateSurvivalStats();
    }
    playMultiplierFoodSound();
  } else {
    foodsConsumed += 1;
    if (gameMode === "survival") {
      score += applySurvivalCombo(food.value);
    } else {
      resetSurvivalCombo();
      score += food.value;
    }
    triggerEatFeedback();
    updateSpeed();
    spawnNormalReplacement = true;
  }

  const extraSegments = getScoreDigitIncrease(previousScore, score);
  if (extraSegments > 0) {
    pendingGrowth += extraSegments;
  }

  updateScore();

  if (spawnNormalReplacement) {
    spawnFood();
  }
}

// Calculates if the number of digits increases between two scores.
function getScoreDigitIncrease(oldScore, newScore) {
  const oldDigits = String(oldScore).length;
  const newDigits = String(newScore).length;
  return Math.max(0, newDigits - oldDigits);
}
function getHeadSymbol() {
  if (direction.x === -1) {
    return HEAD_SYMBOLS.left;
  }
  if (direction.x === 1) {
    return HEAD_SYMBOLS.right;
  }
  if (direction.y === -1) {
    return HEAD_SYMBOLS.up;
  }
  if (direction.y === 1) {
    return HEAD_SYMBOLS.down;
  }
  return HEAD_SYMBOLS.left;
}

function applyOrientationClass(cell, index) {
  cell.classList.remove("snake-head", "snake-body");

  if (index === 0) {
    cell.classList.add("snake-head");
  } else {
    cell.classList.add("snake-body");
  }
}

function render() {
  for (let i = 0; i < cells.length; i += 1) {
    const cell = cells[i];
    cell.classList.remove(
      "snake",
      "snake-head",
      "snake-body",
      "food",
      "food-negative",
      "food-multiplier",
      "food-divider",
      "obstacle"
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
    if (food.type === FoodType.NEGATIVE) {
      cell.classList.add("food-negative");
      cell.textContent = String(food.value);
    } else if (food.type === FoodType.MULTIPLIER) {
      cell.classList.add("food-multiplier");
      cell.textContent = "x2";
    } else if (food.type === FoodType.DIVIDER) {
      cell.classList.add("food-divider");
      cell.textContent = "/2";
    } else {
      cell.textContent = String(food.value);
    }
  });

  obstacles.forEach((obstacle) => {
    const cell = cells[Coords.index(obstacle)];
    if (!cell) {
      return;
    }
    cell.classList.add("obstacle");
  });
}

function updateScore() {
  if (scoreElement) {
    scoreElement.textContent = String(score);
  }

  const currentHighScore = highScores[gameMode] ?? 0;
  if (score > currentHighScore) {
    highScores[gameMode] = score;
    hasBeatenRecordThisGame = true;
    saveHighScores();
    newRecordElement.hidden = false;
  } else if (!hasBeatenRecordThisGame) {
    newRecordElement.hidden = true;
  }
  updateHighScoreDisplay();
  updateSurvivalStats();
}

function updateHighScoreDisplay() {
  const value = highScores[gameMode] ?? 0;
  if (highScoreElement) {
    highScoreElement.textContent = String(value);
  }
  if (finalBestScoreElement) {
    finalBestScoreElement.textContent = String(value);
  }
}

function sanitizeScore(value) {
  const numeric = Number.parseInt(value, 10);
  if (!Number.isNaN(numeric) && Number.isFinite(numeric) && numeric >= 0) {
    return numeric;
  }
  return 0;
}

function saveHighScores() {
  try {
    localStorage.setItem(
      HIGH_SCORES_STORAGE_KEY,
      JSON.stringify(highScores)
    );
  } catch {
    // ignore storage failures
  }
}

function loadHighScores() {
  const defaults = { classic: 0, zen: 0, survival: 0 };
  try {
    const stored = localStorage.getItem(HIGH_SCORES_STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      if (typeof parsed === "object" && parsed !== null) {
        highScores = {
          classic: sanitizeScore(parsed.classic ?? defaults.classic),
          zen: sanitizeScore(parsed.zen ?? defaults.zen),
          survival: sanitizeScore(parsed.survival ?? defaults.survival),
        };
        return;
      }
    }
    const legacy = localStorage.getItem(LEGACY_HIGH_SCORE_KEY);
    if (legacy !== null) {
      defaults.classic = sanitizeScore(legacy);
    }
  } catch {
    // ignore parsing/storage failures
  }
  highScores = { ...defaults };
}

function loadGameMode() {
  try {
    const stored = localStorage.getItem(GAME_MODE_STORAGE_KEY);
    if (stored) {
      return normalizeGameMode(stored);
    }
  } catch {
    // ignore storage failures
  }
  return "classic"; // Default mode
}

function saveGameMode(mode) {
  try {
    localStorage.setItem(GAME_MODE_STORAGE_KEY, normalizeGameMode(mode));
  } catch {
    // ignore storage failures
  }
}

function handleGameModeChange(event) {
  const selected = normalizeGameMode(event.target.value);
  if (selected !== gameMode) {
    gameMode = selected;
    saveGameMode(gameMode);
    resetGame();
  } else if (event.target && event.target.value !== gameMode) {
    event.target.value = gameMode;
  }
  updateModeUI();
}

function updateSpeed() {
  let speedStep = SPEED_STEP_PER_FOOD;
  if (gameMode === "zen") {
    speedStep = SPEED_STEP_PER_FOOD / 2;
  } else if (gameMode === "survival") {
    speedStep = SPEED_STEP_PER_FOOD * 1.1;
  }
  currentSpeed = Math.max(
    MIN_SPEED,
    INITIAL_SPEED - foodsConsumed * speedStep
  );
}

function endGame() {
  if (gameMode === "zen") {
    resetGame();
    return;
  }

  isGameOver = true;
  isPaused = false;
  isAwaitingStart = true;
  clearTimeout(tickTimeoutId);
  clearInterval(foodSpawnIntervalId);
  clearSurvivalTimers();
  finalScoreElement.textContent = String(score);
  finalBestScoreElement.textContent = String(highScores[gameMode] ?? 0);
  newRecordElement.hidden = !hasBeatenRecordThisGame;
  gameOverElement.hidden = false;
  pausedOverlay.hidden = true;
  boardLayerElement.classList.add("shake");
  updatePauseButton();
  playGameOverSound(hasBeatenRecordThisGame);
}

function handleKeydown(event) {
  if (audioUnlockPending) {
    ensureAudioContext();
  }

  if (event.code === "KeyR") {
    event.preventDefault();
    resetGame({ autoStart: true });
    return;
  }

  if (event.code === "KeyM") {
    event.preventDefault();
    toggleMute();
    return;
  }

  if (event.code === "Space") {
    event.preventDefault();
    if (isAwaitingStart && !isGameOver) {
      startGame();
    } else {
      togglePause();
    }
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

  if (isGameOver) {
    resetGame();
    nextDirection = newDirection;
    playDirectionChangeSound();
    startGame();
    return;
  }

  if (
    (newDirection.x === -direction.x && newDirection.y === -direction.y) ||
    isGameOver
  ) {
    return;
  }

  nextDirection = newDirection;
  playDirectionChangeSound();
  if (isAwaitingStart) {
    startGame();
  }
}

function togglePause() {
  if (isGameOver || isAwaitingStart) {
    return;
  }

  if (isPaused) {
    resumeGame();
  } else {
    pauseGame();
  }
}

function pauseGame() {
  if (isPaused || isAwaitingStart) {
    return;
  }
  isPaused = true;
  clearTimeout(tickTimeoutId);
  clearInterval(foodSpawnIntervalId);
  clearSurvivalTimers();
  pausedOverlay.hidden = false;
  playPauseSound();
  updatePauseButton();
}

function resumeGame() {
  if (!isPaused || isAwaitingStart) {
    return;
  }
  isPaused = false;
  pausedOverlay.hidden = true;
  playPauseSound();
  scheduleFoodSpawn();
  if (gameMode === "survival") {
    scheduleSurvivalEvents();
  }
  gameLoop();
  updatePauseButton();
}

function startGame() {
  if (isGameOver || !isAwaitingStart) {
    return;
  }
  isAwaitingStart = false;
  pausedOverlay.hidden = true;
  isPaused = false;
  updatePauseButton();
  clearTimeout(tickTimeoutId);
  clearInterval(foodSpawnIntervalId);
  playGameStartSound();
  lastFoodTimestamp = 0;
  scheduleFoodSpawn();
  if (gameMode === "survival") {
    scheduleSurvivalEvents();
  }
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
  if (!audioCtx || isMuted) {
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

function playGameOverSound(isNewRecord = false) {
  if (isNewRecord) {
    playTone(360, 200, "triangle", 0.12);
    setTimeout(() => playTone(560, 220, "sawtooth", 0.12), 120);
  } else {
    playTone(180, 320, "sawtooth", 0.09);
  }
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

function playNegativeFoodSound() {
  playTone(140, 220, "sawtooth", 0.08);
}

function playDividerFoodSound() {
  playTone(260, 160, "triangle", 0.07);
}

function playMultiplierFoodSound() {
  playTone(680, 140, "square", 0.08);
}

function playComboSound(multiplier) {
  const capped = Math.min(multiplier, SURVIVAL_MAX_COMBO_MULTIPLIER);
  playTone(380 + capped * 90, 100, "triangle", 0.06);
}

function playObstacleSpawnSound() {
  playTone(340, 110, "square", 0.06);
  setTimeout(() => playTone(200, 140, "sawtooth", 0.06), 90);
}

// --- Theme Management ---
function normalizeTheme(themeName) {
  if (!themeName) {
    return DEFAULT_THEME;
  }
  const mapped = LEGACY_THEME_MAP[themeName] ?? themeName;
  return AVAILABLE_THEMES.has(mapped) ? mapped : DEFAULT_THEME;
}

function applyTheme(themeName, persist = true) {
  const normalized = normalizeTheme(themeName);
  document.body.setAttribute("data-theme", normalized);
  currentTheme = normalized;
  if (themeSelect) {
    themeSelect.value = normalized;
  }
  if (persist) {
    saveTheme(normalized);
  }
}

function loadTheme() {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    if (stored) {
      return normalizeTheme(stored);
    }
  } catch {
    // ignore storage failures
  }
  return DEFAULT_THEME;
}

function saveTheme(theme) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, normalizeTheme(theme));
  } catch {
    // ignore storage failures
  }
}

function handleThemeChange(event) {
  applyTheme(event.target.value, true);
}

function normalizeColorMode(mode) {
  return mode === "light" ? "light" : DEFAULT_COLOR_MODE;
}

function applyColorMode(mode, persist = true) {
  const normalized = normalizeColorMode(mode);
  document.body.setAttribute("data-color-mode", normalized);
  colorMode = normalized;
  if (colorModeSelect) {
    colorModeSelect.value = normalized;
  }
  if (persist) {
    saveColorMode(normalized);
  }
}

function loadColorMode() {
  try {
    const stored = localStorage.getItem(COLOR_MODE_STORAGE_KEY);
    if (stored) {
      return normalizeColorMode(stored);
    }
  } catch {
    // ignore storage failures
  }
  return DEFAULT_COLOR_MODE;
}

function saveColorMode(mode) {
  try {
    localStorage.setItem(COLOR_MODE_STORAGE_KEY, normalizeColorMode(mode));
  } catch {
    // ignore storage failures
  }
}

function handleColorModeChange(event) {
  applyColorMode(event.target.value, true);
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
    if (isAwaitingStart) {
      startGame();
    }
  }
}

function init() {
  setupBoard();
  loadHighScores();
  gameMode = loadGameMode();
  applyTheme(loadTheme(), false);
  applyColorMode(loadColorMode(), false);
  updateModeUI();
  updateHighScoreDisplay();
  updatePauseButton();
  updateMuteButton();

  document.addEventListener("keydown", handleKeydown);

  if (restartButton) {
    restartButton.addEventListener("click", () => {
      resetGame();
    });
  }

  if (pauseButton) {
    pauseButton.addEventListener("click", () => {
      if (isAwaitingStart || isGameOver) {
        return;
      }
      ensureAudioContext();
      togglePause();
    });
  }

  if (muteButton) {
    muteButton.addEventListener("click", () => {
      toggleMute();
    });
  }

  if (playAgainButton) {
    playAgainButton.addEventListener("click", () => {
      ensureAudioContext();
      resetGame({ autoStart: true });
    });
  }

  if (gameModeSelect) {
    gameModeSelect.addEventListener("change", handleGameModeChange);
  }
  if (themeSelect) {
    themeSelect.addEventListener("change", handleThemeChange);
  }
  if (colorModeSelect) {
    colorModeSelect.addEventListener("change", handleColorModeChange);
  }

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

  resetGame();
}

window.addEventListener("DOMContentLoaded", init);

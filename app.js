"use strict";

const GAME_TIME = 120;
const MAX_FOCUS = 100;
const DAMAGE_AMOUNT = 10;

const state = {
  questions: [],
  currentIndex: 0,
  score: 0,
  combo: 0,
  bestCombo: 0,
  correct: 0,
  focus: MAX_FOCUS,
  timeLeft: GAME_TIME,
  timerId: null,
  answered: false,
  started: false
};

const screens = {
  loading: document.querySelector("#loadingScreen"),
  start: document.querySelector("#startScreen"),
  game: document.querySelector("#gameScreen"),
  result: document.querySelector("#resultScreen"),
  error: document.querySelector("#errorScreen")
};

const ui = {
  startButton: document.querySelector("#startButton"),
  retryButton: document.querySelector("#retryButton"),
  restartButton: document.querySelector("#restartButton"),
  nextButton: document.querySelector("#nextButton"),
  currentNumber: document.querySelector("#currentNumber"),
  totalNumber: document.querySelector("#totalNumber"),
  timer: document.querySelector("#timer"),
  timerBox: document.querySelector("#timerBox"),
  progressBar: document.querySelector("#progressBar"),
  score: document.querySelector("#score"),
  combo: document.querySelector("#combo"),
  focusBar: document.querySelector("#focusBar"),
  sourceBadge: document.querySelector("#sourceBadge"),
  passage: document.querySelector("#passage"),
  choices: document.querySelector("#choices"),
  feedbackPanel: document.querySelector("#feedbackPanel"),
  feedbackIcon: document.querySelector("#feedbackIcon"),
  feedbackLabel: document.querySelector("#feedbackLabel"),
  feedbackTitle: document.querySelector("#feedbackTitle"),
  explanation: document.querySelector("#explanation"),
  rankBadge: document.querySelector("#rankBadge"),
  rankTitle: document.querySelector("#rankTitle"),
  resultMessage: document.querySelector("#resultMessage"),
  finalScore: document.querySelector("#finalScore"),
  correctCount: document.querySelector("#correctCount"),
  accuracy: document.querySelector("#accuracy"),
  bestCombo: document.querySelector("#bestCombo"),
  impactText: document.querySelector("#impactText"),
  flashLayer: document.querySelector("#flashLayer"),
  appShell: document.querySelector(".app-shell")
};

function showScreen(name) {
  Object.entries(screens).forEach(([key, screen]) => {
    screen.classList.toggle("hidden", key !== name);
  });
  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function loadQuestions() {
  showScreen("loading");
  try {
    const response = await fetch("topic_questions.json", { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const data = await response.json();
    validateQuestions(data);
    state.questions = data;
    ui.totalNumber.textContent = String(data.length);
    showScreen("start");
  } catch (error) {
    console.error("Question data load failed:", error);
    showScreen("error");
  }
}

function validateQuestions(data) {
  if (!Array.isArray(data) || data.length !== 22) {
    throw new Error("Expected exactly 22 questions.");
  }

  const excluded = new Set(["25", "27", "28"]);
  const invalid = data.some((question) => {
    const labels = Object.keys(question.choices || {});
    return excluded.has(String(question.source_number))
      || labels.join("") !== "ABCDE"
      || !labels.includes(question.answer)
      || question.choices[question.answer] !== question.correct_topic
      || !question.passage
      || !question.explanation_ko;
  });

  if (invalid) throw new Error("Question data validation failed.");
}

function resetState() {
  clearInterval(state.timerId);
  Object.assign(state, {
    currentIndex: 0,
    score: 0,
    combo: 0,
    bestCombo: 0,
    correct: 0,
    focus: MAX_FOCUS,
    timeLeft: GAME_TIME,
    timerId: null,
    answered: false,
    started: true
  });
}

function startGame() {
  resetState();
  showScreen("game");
  updateStats();
  renderQuestion();
  startTimer();
}

function startTimer() {
  renderTimer();
  state.timerId = window.setInterval(() => {
    state.timeLeft -= 1;
    renderTimer();
    if (state.timeLeft <= 0) {
      finishGame(true);
    }
  }, 1000);
}

function renderTimer() {
  const minutes = Math.floor(Math.max(0, state.timeLeft) / 60);
  const seconds = Math.max(0, state.timeLeft) % 60;
  ui.timer.textContent = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  ui.timerBox.classList.toggle("danger", state.timeLeft <= 20);
}

function renderQuestion() {
  const question = state.questions[state.currentIndex];
  state.answered = false;

  ui.currentNumber.textContent = String(state.currentIndex + 1).padStart(2, "0");
  ui.sourceBadge.textContent = `NO. ${question.source_number}`;
  ui.passage.textContent = question.passage;
  ui.passage.scrollTop = 0;
  ui.progressBar.style.width = `${(state.currentIndex / state.questions.length) * 100}%`;
  ui.feedbackPanel.className = "feedback-panel hidden";
  ui.choices.replaceChildren();

  Object.entries(question.choices).forEach(([label, text]) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "choice-button";
    button.dataset.label = label;
    button.innerHTML = `
      <span class="choice-label">${label}</span>
      <span class="choice-text"></span>
    `;
    button.querySelector(".choice-text").textContent = text;
    button.addEventListener("click", () => selectAnswer(label));
    ui.choices.append(button);
  });
}

function selectAnswer(selectedLabel) {
  if (state.answered || state.timeLeft <= 0) return;
  state.answered = true;

  const question = state.questions[state.currentIndex];
  const isCorrect = selectedLabel === question.answer;
  const buttons = [...ui.choices.querySelectorAll(".choice-button")];

  buttons.forEach((button) => {
    const label = button.dataset.label;
    button.disabled = true;
    if (label === question.answer) button.classList.add("correct");
    if (label === selectedLabel && !isCorrect) button.classList.add("wrong");
    if (label !== question.answer && label !== selectedLabel) button.classList.add("dimmed");
  });

  if (isCorrect) {
    handleCriticalHit();
  } else {
    handleDamage();
  }

  showFeedback(isCorrect, question);
  updateStats();
}

function handleCriticalHit() {
  state.combo += 1;
  state.bestCombo = Math.max(state.bestCombo, state.combo);
  state.correct += 1;
  state.score += 100 + Math.min((state.combo - 1) * 20, 100);
  showImpact("CRITICAL HIT", "critical");
}

function handleDamage() {
  state.combo = 0;
  state.focus = Math.max(0, state.focus - DAMAGE_AMOUNT);
  showImpact(`DAMAGE -${DAMAGE_AMOUNT}`, "damage");
  ui.appShell.classList.remove("shake");
  void ui.appShell.offsetWidth;
  ui.appShell.classList.add("shake");
}

function showImpact(text, type) {
  ui.impactText.textContent = text;
  ui.impactText.className = `impact-text ${type}`;
  ui.flashLayer.className = `flash-layer ${type}`;
  void ui.impactText.offsetWidth;
  ui.impactText.classList.add("show");
  window.setTimeout(() => {
    ui.impactText.className = "impact-text";
    ui.flashLayer.className = "flash-layer";
  }, 800);
}

function showFeedback(isCorrect, question) {
  ui.feedbackPanel.className = `feedback-panel ${isCorrect ? "correct-feedback" : "wrong-feedback"}`;
  ui.feedbackIcon.textContent = isCorrect ? "✓" : "!";
  ui.feedbackLabel.textContent = isCorrect ? "CRITICAL HIT" : "DAMAGE";
  ui.feedbackTitle.textContent = isCorrect ? "정답입니다!" : `정답은 ${question.answer}입니다.`;
  ui.explanation.textContent = question.explanation_ko;
  ui.nextButton.querySelector("span").textContent =
    state.currentIndex === state.questions.length - 1 ? "VIEW RESULT" : "NEXT QUESTION";

  window.setTimeout(() => {
    ui.feedbackPanel.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, 180);
}

function updateStats() {
  ui.score.textContent = String(state.score).padStart(4, "0");
  ui.combo.textContent = `×${state.combo}`;
  ui.focusBar.style.width = `${state.focus}%`;
  ui.focusBar.style.background =
    state.focus <= 30
      ? "linear-gradient(90deg, #ff5576, #ff9b63)"
      : "linear-gradient(90deg, #ffd75f, #62f5aa)";
}

function nextQuestion() {
  if (!state.answered) return;
  if (state.currentIndex >= state.questions.length - 1) {
    finishGame(false);
    return;
  }

  state.currentIndex += 1;
  renderQuestion();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function finishGame(timedOut) {
  if (!state.started) return;
  state.started = false;
  clearInterval(state.timerId);
  ui.progressBar.style.width = "100%";

  const total = state.questions.length;
  const accuracy = Math.round((state.correct / total) * 100);
  const rank = getRank(accuracy);

  ui.rankBadge.textContent = rank.letter;
  ui.rankTitle.textContent = rank.title;
  ui.resultMessage.textContent = timedOut
    ? "시간이 종료되었습니다. 현재까지의 기록으로 결과를 계산했습니다."
    : "모든 지문 분석을 완료했습니다.";
  ui.finalScore.textContent = String(state.score).padStart(4, "0");
  ui.correctCount.textContent = `${state.correct} / ${total}`;
  ui.accuracy.textContent = `${accuracy}%`;
  ui.bestCombo.textContent = `×${state.bestCombo}`;
  showScreen("result");
}

function getRank(accuracy) {
  if (accuracy >= 90) return { letter: "S", title: "Topic Master" };
  if (accuracy >= 80) return { letter: "A", title: "Sharp Reader" };
  if (accuracy >= 70) return { letter: "B", title: "Solid Analyzer" };
  if (accuracy >= 60) return { letter: "C", title: "Growing Thinker" };
  return { letter: "D", title: "Keep Training" };
}

ui.startButton.addEventListener("click", startGame);
ui.nextButton.addEventListener("click", nextQuestion);
ui.restartButton.addEventListener("click", startGame);
ui.retryButton.addEventListener("click", loadQuestions);

document.addEventListener("keydown", (event) => {
  if (screens.game.classList.contains("hidden") || state.answered) return;
  const key = event.key.toUpperCase();
  if (["A", "B", "C", "D", "E"].includes(key)) {
    selectAnswer(key);
  }
});

loadQuestions();

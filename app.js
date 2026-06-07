// 変更点メモ:
// - スマホでも使いやすいように、大きな操作ボタンとレスポンシブ表示を追加しました。
// - PWA として使えるように、service worker 登録処理を追加しました。
// - 既存の九九練習モードとストップウォッチモードの動きはなるべく維持しています。

const STORAGE_KEY = "kuku-practice-history-v1";

const LABELS = {
  appMode: {
    kuku: "九九練習モード",
    stopwatch: "ストップウォッチモード"
  },
  order: {
    asc: "上がり",
    desc: "下がり",
    random: "ランダム"
  },
  answerMode: {
    oral: "口頭",
    input: "キーボード入力"
  }
};

const defaultSettings = {
  appMode: "kuku",
  dan: "2",
  order: "asc",
  answerMode: "oral"
};

const state = {
  settings: { ...defaultSettings },
  screen: "settings",
  questions: [],
  currentIndex: 0,
  answers: [],
  practiceFinishedAt: 0,
  // 「次へ」の二重実行を防ぐためのガードです。
  // space 長押しや、同じ操作から click / keydown が重なったときに使います。
  isAdvancingQuestion: false,
  timer: {
    running: false,
    elapsedMs: 0,
    startedAt: 0,
    intervalId: null
  },
  history: loadHistory()
};

const elements = {
  screens: {
    settings: document.getElementById("settings-screen"),
    practice: document.getElementById("practice-screen"),
    result: document.getElementById("result-screen")
  },
  appModeOptions: document.getElementById("app-mode-options"),
  danOptions: document.getElementById("dan-options"),
  orderOptions: document.getElementById("order-options"),
  answerModeOptions: document.getElementById("answer-mode-options"),
  practiceSettingsGroup: document.getElementById("practice-settings-group"),
  stopwatchSettingsGroup: document.getElementById("stopwatch-settings-group"),
  startPracticeButton: document.getElementById("start-practice-button"),
  clearHistoryButton: document.getElementById("clear-history-button"),
  historyList: document.getElementById("history-list"),
  resultHistoryList: document.getElementById("result-history-list"),
  statusSummary: document.getElementById("status-summary"),
  progressText: document.getElementById("progress-text"),
  selectedDanLabel: document.getElementById("selected-dan-label"),
  selectedOrderLabel: document.getElementById("selected-order-label"),
  selectedAnswerModeLabel: document.getElementById("selected-answer-mode-label"),
  kukuPracticeContent: document.getElementById("kuku-practice-content"),
  stopwatchOnlyContent: document.getElementById("stopwatch-only-content"),
  questionText: document.getElementById("question-text"),
  oralModeBox: document.getElementById("oral-mode-box"),
  keyboardModeBox: document.getElementById("keyboard-mode-box"),
  answerInput: document.getElementById("answer-input"),
  nextQuestionButton: document.getElementById("next-question-button"),
  timerDisplay: document.getElementById("timer-display"),
  stopwatchOnlyDisplay: document.getElementById("stopwatch-only-display"),
  timerStartButton: document.getElementById("timer-start-button"),
  timerStopButton: document.getElementById("timer-stop-button"),
  timerResetButton: document.getElementById("timer-reset-button"),
  backToSettingsButton: document.getElementById("back-to-settings-button"),
  resultMessage: document.getElementById("result-message"),
  resultMode: document.getElementById("result-mode"),
  resultTime: document.getElementById("result-time"),
  resultTotal: document.getElementById("result-total"),
  resultCorrect: document.getElementById("result-correct"),
  resultScoreBlock: document.getElementById("result-score-block"),
  markingSection: document.getElementById("marking-section"),
  markingList: document.getElementById("marking-list"),
  retryButton: document.getElementById("retry-button"),
  resultSettingsButton: document.getElementById("result-settings-button")
};

const appModeOptions = [
  { value: "kuku", label: "九九練習モード" },
  { value: "stopwatch", label: "ストップウォッチモード" }
];

const danOptions = [
  { value: "1", label: "1の段" },
  { value: "2", label: "2の段" },
  { value: "3", label: "3の段" },
  { value: "4", label: "4の段" },
  { value: "5", label: "5の段" },
  { value: "6", label: "6の段" },
  { value: "7", label: "7の段" },
  { value: "8", label: "8の段" },
  { value: "9", label: "9の段" },
  { value: "all", label: "全ての段" }
];

const orderOptions = [
  { value: "asc", label: "上がりモード" },
  { value: "desc", label: "下がりモード" },
  { value: "random", label: "ランダムモード" }
];

const answerModeOptions = [
  { value: "oral", label: "口頭でこたえる" },
  { value: "input", label: "キーボード入力" }
];

initializeApp();

function initializeApp() {
  applyStandaloneClass();
  renderOptionButtons();
  bindEvents();
  updateSelectedButtons();
  updateSettingsVisibility();
  renderHistory();
  updateTimerDisplay();
  registerServiceWorker();
  showScreen("settings");
}

function applyStandaloneClass() {
  const isStandalone = window.matchMedia("(display-mode: standalone)").matches
    || window.navigator.standalone === true;

  document.body.classList.toggle("standalone", isStandalone);
}

function bindEvents() {
  elements.startPracticeButton.addEventListener("click", startSession);
  elements.clearHistoryButton.addEventListener("click", clearHistory);
  elements.nextQuestionButton.addEventListener("click", () => handleNextAction("button"));
  elements.timerStartButton.addEventListener("click", startTimer);
  elements.timerStopButton.addEventListener("click", handleTimerStop);
  elements.timerResetButton.addEventListener("click", handleTimerReset);
  elements.backToSettingsButton.addEventListener("click", handleBackToSettings);
  elements.retryButton.addEventListener("click", startSession);
  elements.resultSettingsButton.addEventListener("click", () => showScreen("settings"));

  // スマホの数字キーボードでも扱いやすいように、数字だけ残します。
  elements.answerInput.addEventListener("input", () => {
    elements.answerInput.value = elements.answerInput.value.replace(/[^\d]/g, "");
  });

  // Enter を押したときも、スマホの「次へ」感覚に近い動きになるようにしています。
  elements.answerInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && state.screen === "practice" && state.settings.appMode === "kuku") {
      event.preventDefault();
      handleNextAction("input-enter");
    }
  });

  document.addEventListener("keydown", handleGlobalKeydown);
}

function renderOptionButtons() {
  createOptionButtons(elements.appModeOptions, appModeOptions, "appMode");
  createOptionButtons(elements.danOptions, danOptions, "dan");
  createOptionButtons(elements.orderOptions, orderOptions, "order");
  createOptionButtons(elements.answerModeOptions, answerModeOptions, "answerMode");
}

function createOptionButtons(container, options, settingKey) {
  container.innerHTML = "";

  options.forEach((option) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "option-button";
    button.dataset.settingKey = settingKey;
    button.dataset.value = option.value;
    button.textContent = option.label;

    button.addEventListener("click", () => {
      state.settings[settingKey] = option.value;
      updateSelectedButtons();

      if (settingKey === "appMode") {
        updateSettingsVisibility();
      }
    });

    container.appendChild(button);
  });
}

function updateSelectedButtons() {
  document.querySelectorAll(".option-button").forEach((button) => {
    const { settingKey, value } = button.dataset;
    const isSelected = state.settings[settingKey] === value;
    button.classList.toggle("selected", isSelected);
    button.setAttribute("aria-pressed", String(isSelected));
  });
}

function updateSettingsVisibility() {
  const isStopwatchMode = state.settings.appMode === "stopwatch";
  elements.practiceSettingsGroup.classList.toggle("hidden", isStopwatchMode);
  elements.stopwatchSettingsGroup.classList.toggle("hidden", !isStopwatchMode);
}

function handleGlobalKeydown(event) {
  if (state.screen !== "practice") {
    return;
  }

  const isSpace = event.code === "Space";
  const isEnter = event.key === "Enter";
  const isRestartKey = event.key.toLowerCase() === "r";

  if (!isSpace && !isEnter && !isRestartKey) {
    return;
  }

  // キー長押しで次の問題が連続して進まないようにします。
  if (event.repeat) {
    event.preventDefault();
    return;
  }

  if (isRestartKey) {
    event.preventDefault();
    handleTimerReset();
    return;
  }

  event.preventDefault();

  if (state.settings.appMode === "stopwatch") {
    toggleStopwatchByKeyboard();
    return;
  }

  handleNextAction("document-keydown");
}

function handleNextAction(source = "unknown") {
  if (state.screen !== "practice" || state.settings.appMode !== "kuku" || !state.questions.length) {
    return;
  }

  // 入力モードで問題が1問飛びになる不具合を防ぐため、
  // 「次へ」処理は必ずこの関数を1回だけ通すようにしています。
  if (state.isAdvancingQuestion) {
    return;
  }

  state.isAdvancingQuestion = true;
  moveToNextQuestion();

  // 同じキー操作から続けて別イベントが来ても、1回だけで止めます。
  // 次の操作では通常どおり進めるように、直後にロックを解除します。
  window.setTimeout(() => {
    state.isAdvancingQuestion = false;
  }, 0);
}

function startSession() {
  state.practiceFinishedAt = 0;
  state.isAdvancingQuestion = false;
  resetTimer();

  if (state.settings.appMode === "stopwatch") {
    state.questions = [];
    state.currentIndex = 0;
    state.answers = [];
    showScreen("practice");
    renderStopwatchMode();
    return;
  }

  state.questions = buildQuestions(state.settings);
  state.currentIndex = 0;
  state.answers = [];
  startTimer();
  showScreen("practice");
  renderPractice();
}

function renderPractice() {
  const currentQuestion = state.questions[state.currentIndex];
  const total = state.questions.length;

  elements.kukuPracticeContent.classList.remove("hidden");
  elements.stopwatchOnlyContent.classList.add("hidden");
  elements.progressText.classList.remove("hidden");
  elements.progressText.textContent = `${state.currentIndex + 1} / ${total}問目`;
  elements.statusSummary.textContent = `${getDanLabel(state.settings.dan)} / ${LABELS.order[state.settings.order]} / ${LABELS.answerMode[state.settings.answerMode]}`;
  elements.selectedDanLabel.textContent = getDanLabel(state.settings.dan);
  elements.selectedOrderLabel.textContent = LABELS.order[state.settings.order];
  elements.selectedAnswerModeLabel.textContent = LABELS.answerMode[state.settings.answerMode];
  elements.questionText.textContent = `${currentQuestion.left} × ${currentQuestion.right} = ?`;

  const isInputMode = state.settings.answerMode === "input";
  elements.oralModeBox.classList.toggle("hidden", isInputMode);
  elements.keyboardModeBox.classList.toggle("hidden", !isInputMode);
  elements.nextQuestionButton.textContent = isInputMode ? "答えて次へ" : "次へ";

  if (isInputMode) {
    const existingAnswer = state.answers[state.currentIndex]?.answer ?? "";
    elements.answerInput.value = existingAnswer;
    focusAnswerInput();
  }
}

function renderStopwatchMode() {
  elements.kukuPracticeContent.classList.add("hidden");
  elements.stopwatchOnlyContent.classList.remove("hidden");
  elements.progressText.classList.add("hidden");
  elements.statusSummary.textContent = "ストップウォッチモード / 紙のカード練習用";
  updateTimerDisplay();
  elements.timerStartButton.focus();
}

function focusAnswerInput() {
  window.setTimeout(() => {
    elements.answerInput.focus();
    elements.answerInput.select();
  }, 20);
}

function moveToNextQuestion() {
  const currentQuestion = state.questions[state.currentIndex];
  saveCurrentAnswer(currentQuestion);

  const isLastQuestion = state.currentIndex >= state.questions.length - 1;
  if (isLastQuestion) {
    finishKukuPractice();
    return;
  }

  state.currentIndex += 1;
  renderPractice();
}

function saveCurrentAnswer(question) {
  const answerText = state.settings.answerMode === "input"
    ? elements.answerInput.value.trim()
    : "";

  state.answers[state.currentIndex] = {
    questionId: question.id,
    answer: answerText
  };
}

function finishKukuPractice() {
  stopTimer();
  state.practiceFinishedAt = state.timer.elapsedMs;

  const result = buildKukuResultData();
  saveHistoryItem(result.historyItem);
  renderResult(result);
  renderHistory();
  showScreen("result");
}

function buildKukuResultData() {
  const total = state.questions.length;
  const isInputMode = state.settings.answerMode === "input";
  const markingRows = state.questions.map((question, index) => {
    const userAnswer = state.answers[index]?.answer ?? "";
    const isCorrect = isInputMode && Number(userAnswer) === question.answer;

    return {
      ...question,
      userAnswer,
      isCorrect
    };
  });

  const correctCount = isInputMode
    ? markingRows.filter((row) => row.isCorrect).length
    : null;

  return {
    modeLabel: LABELS.appMode.kuku,
    total,
    correctCount,
    message: buildKukuEncouragementMessage(correctCount, total, isInputMode),
    markingRows,
    historyItem: {
      practicedAt: new Date().toLocaleString("ja-JP"),
      appMode: "kuku",
      modeLabel: LABELS.appMode.kuku,
      dan: getDanLabel(state.settings.dan),
      order: LABELS.order[state.settings.order],
      answerMode: LABELS.answerMode[state.settings.answerMode],
      elapsedText: formatTime(state.practiceFinishedAt),
      elapsedMs: state.practiceFinishedAt,
      correctCount,
      total
    }
  };
}

function renderResult(result) {
  const isKukuMode = result.modeLabel === LABELS.appMode.kuku;

  elements.resultMessage.textContent = result.message;
  elements.resultMode.textContent = result.modeLabel;
  elements.resultTime.textContent = formatTime(state.practiceFinishedAt);
  elements.resultTotal.textContent = isKukuMode ? `${result.total}問` : "カード練習";
  elements.resultScoreBlock.classList.toggle("hidden", !isKukuMode || result.correctCount === null);
  elements.markingSection.classList.toggle("hidden", !isKukuMode || !Array.isArray(result.markingRows));

  if (isKukuMode && result.correctCount !== null) {
    elements.resultCorrect.textContent = `${result.correctCount} / ${result.total}`;
  }

  if (isKukuMode && Array.isArray(result.markingRows)) {
    renderMarkingList(result.markingRows);
  } else {
    elements.markingList.innerHTML = "";
  }

  renderResultHistory();
}

function renderMarkingList(rows) {
  elements.markingList.innerHTML = "";

  rows.forEach((row) => {
    const card = document.createElement("article");
    card.className = `marking-card ${row.isCorrect ? "is-correct" : "is-incorrect"}`;

    const mark = document.createElement("div");
    mark.className = `teacher-mark ${row.isCorrect ? "circle" : "cross"}`;
    mark.setAttribute("aria-hidden", "true");

    const question = document.createElement("p");
    question.className = "marking-question";
    question.textContent = `${row.left} × ${row.right} = ?`;

    const yourAnswer = document.createElement("p");
    yourAnswer.className = "marking-answer-line";
    yourAnswer.innerHTML = `<span>あなたの答え</span><strong>${row.userAnswer || "（空らん）"}</strong>`;

    const correctAnswer = document.createElement("p");
    correctAnswer.className = "marking-answer-line";
    correctAnswer.innerHTML = `<span>正しい答え</span><strong>${row.answer}</strong>`;

    const judgement = document.createElement("p");
    judgement.className = "judgement-text";
    judgement.textContent = row.isCorrect ? "→ ○ せいかい！" : "→ × つぎもやってみよう！";

    card.append(mark, question, yourAnswer, correctAnswer, judgement);
    elements.markingList.appendChild(card);
  });
}

function buildKukuEncouragementMessage(correctCount, total, isInputMode) {
  if (!isInputMode) {
    return "よくできました！ こえに出してたくさん練習できたね。";
  }

  const ratio = total === 0 ? 0 : correctCount / total;

  if (ratio === 1) {
    return "すごい！ ぜんぶできたね！";
  }

  if (ratio >= 0.8) {
    return "とてもよくできました！";
  }

  if (ratio >= 0.5) {
    return "がんばったね！ このちょうしでつぎもやってみよう！";
  }

  return "がんばったね！ 練習するともっとじょうずになるよ。";
}

function buildQuestions(settings) {
  const baseQuestions = settings.dan === "all"
    ? createAllMultiplicationQuestions()
    : createDanQuestions(Number(settings.dan));

  if (settings.order === "random") {
    return shuffleQuestions(baseQuestions);
  }

  const sortedQuestions = [...baseQuestions].sort(compareByAnswerThenShape);
  if (settings.order === "desc") {
    sortedQuestions.reverse();
  }

  return sortedQuestions;
}

function createDanQuestions(dan) {
  const questions = [];

  for (let right = 1; right <= 9; right += 1) {
    questions.push(makeQuestion(dan, right));
  }

  return questions;
}

function createAllMultiplicationQuestions() {
  const questions = [];

  for (let left = 1; left <= 9; left += 1) {
    for (let right = 1; right <= 9; right += 1) {
      questions.push(makeQuestion(left, right));
    }
  }

  return questions;
}

function makeQuestion(left, right) {
  return {
    id: `${left}-${right}`,
    left,
    right,
    answer: left * right
  };
}

function compareByAnswerThenShape(a, b) {
  if (a.answer !== b.answer) {
    return a.answer - b.answer;
  }

  if (a.left !== b.left) {
    return a.left - b.left;
  }

  return a.right - b.right;
}

function shuffleQuestions(questions) {
  const shuffled = [...questions];

  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[randomIndex]] = [shuffled[randomIndex], shuffled[index]];
  }

  return shuffled;
}

function getDanLabel(danValue) {
  return danValue === "all" ? "全ての段" : `${danValue}の段`;
}

function showScreen(screenName) {
  state.screen = screenName;

  Object.entries(elements.screens).forEach(([key, screen]) => {
    screen.classList.toggle("active", key === screenName);
  });

  if (screenName === "settings") {
    elements.startPracticeButton.focus();
  }
}

function handleBackToSettings() {
  state.isAdvancingQuestion = false;
  stopTimer();
  resetTimer();
  showScreen("settings");
}

function startTimer() {
  if (state.timer.running) {
    return;
  }

  state.timer.running = true;
  state.timer.startedAt = Date.now() - state.timer.elapsedMs;
  state.timer.intervalId = window.setInterval(updateTimerDisplay, 100);
  updateTimerDisplay();
}

function handleTimerStop() {
  stopTimer();

  if (state.screen === "practice" && state.settings.appMode === "stopwatch" && state.timer.elapsedMs > 0) {
    finishStopwatchMode();
  }
}

function handleTimerReset() {
  resetTimer();

  if (state.screen === "practice" && state.settings.appMode === "stopwatch") {
    renderStopwatchMode();
  }
}

function stopTimer() {
  if (!state.timer.running) {
    return;
  }

  state.timer.elapsedMs = Date.now() - state.timer.startedAt;
  state.timer.running = false;

  if (state.timer.intervalId) {
    window.clearInterval(state.timer.intervalId);
    state.timer.intervalId = null;
  }

  updateTimerDisplay();
}

function resetTimer() {
  if (state.timer.intervalId) {
    window.clearInterval(state.timer.intervalId);
    state.timer.intervalId = null;
  }

  state.timer.running = false;
  state.timer.elapsedMs = 0;
  state.timer.startedAt = 0;
  updateTimerDisplay();
}

function updateTimerDisplay() {
  if (state.timer.running) {
    state.timer.elapsedMs = Date.now() - state.timer.startedAt;
  }

  const formatted = formatTime(state.timer.elapsedMs);
  elements.timerDisplay.textContent = formatted;
  elements.stopwatchOnlyDisplay.textContent = formatted;
}

function toggleStopwatchByKeyboard() {
  if (state.timer.running) {
    handleTimerStop();
  } else {
    startTimer();
  }
}

function finishStopwatchMode() {
  state.practiceFinishedAt = state.timer.elapsedMs;

  const result = buildStopwatchResultData();
  saveHistoryItem(result.historyItem);
  renderResult(result);
  renderHistory();
  showScreen("result");
}

function buildStopwatchResultData() {
  const previousStopwatchRecord = state.history.find((item) => item.appMode === "stopwatch");
  const previousMs = previousStopwatchRecord?.elapsedMs ?? null;
  const improved = previousMs !== null && state.practiceFinishedAt < previousMs;

  return {
    modeLabel: LABELS.appMode.stopwatch,
    total: null,
    correctCount: null,
    markingRows: null,
    message: buildStopwatchMessage(improved, previousMs),
    historyItem: {
      practicedAt: new Date().toLocaleString("ja-JP"),
      appMode: "stopwatch",
      modeLabel: LABELS.appMode.stopwatch,
      elapsedText: formatTime(state.practiceFinishedAt),
      elapsedMs: state.practiceFinishedAt,
      total: null,
      correctCount: null
    }
  };
}

function buildStopwatchMessage(improved, previousMs) {
  if (improved) {
    return `きろく更新！ 前よりはやかったね。今回は ${formatTime(state.practiceFinishedAt)} でした。`;
  }

  if (previousMs === null) {
    return "おつかれさま！ はじめての記録ができたね。";
  }

  if (state.practiceFinishedAt <= 30000) {
    return "はやかったね！ おつかれさま！";
  }

  if (state.practiceFinishedAt <= 60000) {
    return "おつかれさま！ とてもよくがんばったね。";
  }

  return "おつかれさま！ さいごまでよくがんばったね。";
}

function formatTime(milliseconds) {
  const totalTenths = Math.floor(milliseconds / 100);
  const minutes = Math.floor(totalTenths / 600);
  const seconds = Math.floor((totalTenths % 600) / 10);
  const tenths = totalTenths % 10;

  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${tenths}`;
}

function loadHistory() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) {
      return [];
    }

    const parsed = JSON.parse(saved);
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    console.error("履歴の読み込みに失敗しました。", error);
    return [];
  }
}

function saveHistoryItem(item) {
  state.history.unshift(item);
  state.history = state.history.slice(0, 5);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.history));
}

function clearHistory() {
  state.history = [];
  localStorage.removeItem(STORAGE_KEY);
  renderHistory();
  renderResultHistory();
}

function renderHistory() {
  renderHistoryInto(elements.historyList);
}

function renderResultHistory() {
  renderHistoryInto(elements.resultHistoryList);
}

function renderHistoryInto(container) {
  container.innerHTML = "";

  if (state.history.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-message";
    empty.textContent = "まだ履歴はありません。練習するとここに保存されます。";
    container.appendChild(empty);
    return;
  }

  state.history.forEach((item, index) => {
    const card = document.createElement("article");
    card.className = "history-item";

    const main = document.createElement("div");
    main.className = "history-main";
    main.innerHTML = `<span>${index + 1}回目の記録</span><span>${item.practicedAt}</span>`;

    const sub = document.createElement("div");
    sub.className = "history-sub";

    if (item.appMode === "stopwatch") {
      sub.innerHTML = `
        モード: ${item.modeLabel}<br>
        時間: ${item.elapsedText}
      `;
    } else {
      const scoreText = item.correctCount === null
        ? "正答数: 口頭モードのため記録なし"
        : `正答数: ${item.correctCount} / ${item.total}`;

      sub.innerHTML = `
        モード: ${item.modeLabel}<br>
        段: ${item.dan} / 出題: ${item.order} / 解答: ${item.answerMode}<br>
        時間: ${item.elapsedText} / 問題数: ${item.total}<br>
        ${scoreText}
      `;
    }

    card.append(main, sub);
    container.appendChild(card);
  });
}

function registerServiceWorker() {
  // service worker は https または localhost 相当で動きます。
  // 家族用の簡単な配布でも使いやすいように、失敗しても本体はそのまま動く形にしています。
  if (!("serviceWorker" in navigator)) {
    return;
  }

  window.addEventListener("load", async () => {
    try {
      await navigator.serviceWorker.register("./sw.js");
    } catch (error) {
      console.error("service worker の登録に失敗しました。", error);
    }
  });
}

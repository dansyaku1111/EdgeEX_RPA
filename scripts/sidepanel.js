// Side Panel Main Script

// グローバル状態
let currentScreen = 'urlSetup';
let generatedUrls = [];
let selectedSteps = [];
let currentTab = null;
let currentPreset = null;
let executionLog = null;
let elapsedTimer = null;

// 初期化
document.addEventListener('DOMContentLoaded', async () => {
  await initializeApp();
});

// アプリケーションの初期化
async function initializeApp() {
  // 初回起動チェック
  const isFirstRun = await storageManager.isFirstRun();
  
  if (isFirstRun) {
    showSecurityWarning();
  } else {
    showMainContent();
    showScreen('urlSetup');
  }

  // イベントリスナーの設定
  setupEventListeners();

  // セッション復旧のチェック
  await checkSessionRecovery();
}

// セキュリティ警告の表示
function showSecurityWarning() {
  document.getElementById('securityWarningDialog').style.display = 'flex';
  document.getElementById('mainContent').style.display = 'none';
}

// メインコンテンツの表示
function showMainContent() {
  document.getElementById('securityWarningDialog').style.display = 'none';
  document.getElementById('mainContent').style.display = 'block';
}

// セッション復旧のチェック
async function checkSessionRecovery() {
  const session = await storageManager.getSession();
  
  if (session && session.inProgress) {
    const shouldRecover = await showConfirm(
      '前回のセッションが中断されています。復旧しますか？'
    );

    if (shouldRecover) {
      await recoverSession(session);
    } else {
      await storageManager.clearSession();
    }
  }
}

// セッションの復旧
async function recoverSession(session) {
  generatedUrls = session.urls || [];
  selectedSteps = session.steps || [];
  
  // 状態を復元
  if (session.screen) {
    showScreen(session.screen);
  }

  // UIを更新
  updateStepsList();
}

// 画面切り替え
function showScreen(screenName) {
  const screens = document.querySelectorAll('.screen');
  screens.forEach(screen => {
    screen.style.display = 'none';
  });

  const targetScreen = document.getElementById(`${screenName}Screen`);
  if (targetScreen) {
    targetScreen.style.display = 'block';
    currentScreen = screenName;
  }
}

// イベントリスナーの設定
function setupEventListeners() {
  // セキュリティ警告
  document.getElementById('acceptSecurityBtn').addEventListener('click', async () => {
    await storageManager.setFirstRunComplete();
    showMainContent();
    showScreen('urlSetup');
  });

  // URL設定画面
  document.getElementById('baseUrlPrefix').addEventListener('input', updateUrlPreview);
  document.getElementById('urlVariableParts').addEventListener('input', updateUrlPreview);
  document.getElementById('baseUrlSuffix').addEventListener('input', updateUrlPreview);
  document.getElementById('urlSetupOkBtn').addEventListener('click', handleUrlSetupOk);
  document.getElementById('urlSetupCancelBtn').addEventListener('click', handleUrlSetupCancel);

  // 要素選択画面
  document.getElementById('executeTestBtn').addEventListener('click', handleExecuteTest);
  document.getElementById('cancelSelectionBtn').addEventListener('click', handleCancelSelection);

  // テスト確認画面
  document.getElementById('startLoopBtn').addEventListener('click', handleStartLoop);
  document.getElementById('retrySelectionBtn').addEventListener('click', handleRetrySelection);
  document.getElementById('cancelTestBtn').addEventListener('click', handleCancelTest);
  document.getElementById('savePresetBtn').addEventListener('click', handleSavePreset);

  // ループ実行画面
  document.getElementById('pauseBtn').addEventListener('click', handlePause);
  document.getElementById('resumeBtn').addEventListener('click', handleResume);
  document.getElementById('stopBtn').addEventListener('click', handleStop);

  // 完了画面
  document.getElementById('viewLogBtn').addEventListener('click', handleViewLog);
  document.getElementById('backToHomeBtn').addEventListener('click', handleBackToHome);

  // プリセット一覧
  document.getElementById('presetListBtn').addEventListener('click', handleShowPresetList);
  document.getElementById('closePresetListBtn').addEventListener('click', () => showScreen('urlSetup'));
  document.getElementById('importPresetBtn').addEventListener('click', handleImportPreset);
  document.getElementById('importFileInput').addEventListener('change', handleImportFileSelected);

  // ログ画面
  document.getElementById('exportLogBtn').addEventListener('click', handleExportLog);
  document.getElementById('closeLogBtn').addEventListener('click', () => showScreen('completion'));

  // プリセット保存ダイアログ
  document.getElementById('confirmSavePresetBtn').addEventListener('click', handleConfirmSavePreset);
  document.getElementById('cancelSavePresetBtn').addEventListener('click', () => {
    document.getElementById('savePresetDialog').style.display = 'none';
  });

  // 上書き確認ダイアログ
  document.getElementById('confirmOverwriteBtn').addEventListener('click', handleConfirmOverwrite);
  document.getElementById('cancelOverwriteBtn').addEventListener('click', () => {
    document.getElementById('overwriteConfirmDialog').style.display = 'none';
  });

  // エラーダイアログ
  document.getElementById('closeErrorBtn').addEventListener('click', hideError);

  // メッセージリスナー (content scriptからの通知)
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'STEP_ADDED') {
      selectedSteps = message.allSteps;
      updateStepsList();
    }
    sendResponse({ success: true });
  });
}

// URLプレビューの更新
const updateUrlPreview = debounce(() => {
  const prefix = document.getElementById('baseUrlPrefix').value;
  const variables = document.getElementById('urlVariableParts').value;
  const suffix = document.getElementById('baseUrlSuffix').value;

  if (!variables.trim()) {
    document.getElementById('urlPreview').textContent = '';
    return;
  }

  const urls = generateUrls(prefix, variables, suffix);
  
  // 最初のURLのみ表示
  if (urls.length > 0) {
    document.getElementById('urlPreview').textContent = urls[0];
  } else {
    document.getElementById('urlPreview').textContent = '';
  }
  
  generatedUrls = urls;
}, 300);

// URL設定OKボタン
async function handleUrlSetupOk() {
  const variables = document.getElementById('urlVariableParts').value;

  if (!variables.trim()) {
    showError('URL可変部分を入力してください');
    return;
  }

  if (generatedUrls.length === 0) {
    showError('URLが生成されていません');
    return;
  }

  // 最初のURLを開いて要素選択モードを開始
  try {
    const firstUrl = generatedUrls[0];
    const tab = await chrome.tabs.create({ url: firstUrl, active: true });
    currentTab = tab;

    // ページ読み込み完了を待つ
    await waitForTabLoad(tab.id);

    // コンテンツスクリプトを注入
    await chrome.scripting.insertCSS({
      target: { tabId: tab.id },
      files: ['content.css']
    });

    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['content.js']
    });

    await sleep(500);

    // 要素選択モードを開始
    await chrome.tabs.sendMessage(tab.id, { type: 'START_SELECTION' });

    // 要素選択画面に切り替え
    showScreen('elementSelection');
    
    // セッション保存
    await saveCurrentSession();

  } catch (error) {
    console.error('Tab open error:', error);
    showError('タブを開くことができませんでした: ' + error.message);
  }
}

// URL設定キャンセル
function handleUrlSetupCancel() {
  document.getElementById('baseUrlPrefix').value = '';
  document.getElementById('urlVariableParts').value = '';
  document.getElementById('baseUrlSuffix').value = '';
  document.getElementById('urlPreview').textContent = '';
  generatedUrls = [];
}

// ステップリストの更新
function updateStepsList() {
  const stepsList = document.getElementById('stepsList');
  const stepCount = document.getElementById('stepCount');

  stepCount.textContent = `(${selectedSteps.length}ステップ)`;

  if (selectedSteps.length === 0) {
    stepsList.innerHTML = '<div class="empty-state"><p>まだステップが追加されていません</p></div>';
    return;
  }

  stepsList.innerHTML = '';

  selectedSteps.forEach((step, index) => {
    const stepItem = createStepItem(step, index);
    stepsList.appendChild(stepItem);
  });
}

// ステップアイテムの作成
function createStepItem(step, index) {
  const div = document.createElement('div');
  div.className = 'step-item';
  div.dataset.index = index;

  let actionLabel = 'クリック';
  let actionDisplay = '';
  
  if (step.actionType === 'input') {
    actionLabel = '入力';
    actionDisplay = `<div class="step-details">入力値: "${escapeHtml(step.inputValue)}" <button class="edit-input-btn" data-index="${index}">編集</button></div>`;
  } else if (step.actionType === 'select') {
    actionLabel = '選択';
    actionDisplay = `<div class="step-details">選択値: "${escapeHtml(step.selectValue)}" <button class="edit-select-btn" data-index="${index}">編集</button></div>`;
  } else if (step.actionType === 'checkbox') {
    actionLabel = 'チェックボックス';
    actionDisplay = `<div class="step-details">状態: ${step.checkboxValue ? 'チェック' : 'チェック解除'}</div>`;
  } else if (step.actionType === 'radio') {
    actionLabel = 'ラジオボタン';
    actionDisplay = `<div class="step-details">選択: ${step.checkboxValue ? 'ON' : 'OFF'}</div>`;
  }

  div.innerHTML = `
    <div class="step-header">
      <div class="step-title">${index + 1}. [${actionLabel}] ${escapeHtml(step.selector)}</div>
      <div class="step-actions">
        <button class="step-btn" data-action="up" data-index="${index}" ${index === 0 ? 'disabled' : ''}>↑</button>
        <button class="step-btn" data-action="down" data-index="${index}" ${index === selectedSteps.length - 1 ? 'disabled' : ''}>↓</button>
        <button class="step-btn" data-action="delete" data-index="${index}">×</button>
      </div>
    </div>
    <div class="step-details">セレクタ: ${escapeHtml(step.selector)}</div>
    ${actionDisplay}
    <div class="step-wait-time">
      <span>待機時間:</span>
      <div class="wait-time-input">
        <span>最低</span>
        <input type="number" class="wait-min" data-index="${index}" value="${step.minWaitTime}" min="200" step="200">
        <span>ms</span>
      </div>
      <div class="wait-time-input">
        <span>最大</span>
        <input type="number" class="wait-max" data-index="${index}" value="${step.maxWaitTime}" min="200" step="200">
        <span>ms</span>
      </div>
    </div>
  `;

  // イベントリスナー
  div.querySelectorAll('.step-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const action = e.target.dataset.action;
      const idx = parseInt(e.target.dataset.index);
      handleStepAction(action, idx);
    });
  });

  div.querySelectorAll('.wait-min').forEach(input => {
    input.addEventListener('change', (e) => {
      const idx = parseInt(e.target.dataset.index);
      selectedSteps[idx].minWaitTime = parseInt(e.target.value);
      saveCurrentSession();
    });
  });

  div.querySelectorAll('.wait-max').forEach(input => {
    input.addEventListener('change', (e) => {
      const idx = parseInt(e.target.dataset.index);
      selectedSteps[idx].maxWaitTime = parseInt(e.target.value);
      saveCurrentSession();
    });
  });

  div.querySelectorAll('.edit-input-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const idx = parseInt(e.target.dataset.index);
      handleEditInput(idx);
    });
  });

  div.querySelectorAll('.edit-select-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const idx = parseInt(e.target.dataset.index);
      handleEditSelect(idx);
    });
  });

  return div;
}

// ステップアクション処理
function handleStepAction(action, index) {
  switch (action) {
    case 'up':
      if (index > 0) {
        [selectedSteps[index - 1], selectedSteps[index]] = [selectedSteps[index], selectedSteps[index - 1]];
        updateStepsList();
        saveCurrentSession();
      }
      break;
    case 'down':
      if (index < selectedSteps.length - 1) {
        [selectedSteps[index], selectedSteps[index + 1]] = [selectedSteps[index + 1], selectedSteps[index]];
        updateStepsList();
        saveCurrentSession();
      }
      break;
    case 'delete':
      selectedSteps.splice(index, 1);
      updateStepsList();
      saveCurrentSession();
      break;
  }
}

// 入力値の編集
async function handleEditInput(index) {
  const step = selectedSteps[index];
  const newValue = prompt('新しい入力値を入力してください:', step.inputValue);
  
  if (newValue !== null) {
    step.inputValue = newValue;
    updateStepsList();
    saveCurrentSession();
  }
}

// 選択値の編集
async function handleEditSelect(index) {
  const step = selectedSteps[index];
  const newValue = prompt('新しい選択値を入力してください:', step.selectValue);
  
  if (newValue !== null) {
    step.selectValue = newValue;
    updateStepsList();
    saveCurrentSession();
  }
}

// セッション保存
async function saveCurrentSession() {
  await storageManager.saveSession({
    urls: generatedUrls,
    steps: selectedSteps,
    screen: currentScreen,
    inProgress: true,
    timestamp: new Date().toISOString()
  });
}

// タブ読み込み完了待機
async function waitForTabLoad(tabId, timeout = 30000) {
  const startTime = Date.now();
  
  while (Date.now() - startTime < timeout) {
    try {
      const tab = await chrome.tabs.get(tabId);
      if (tab.status === 'complete') {
        return true;
      }
    } catch (error) {
      throw new Error('タブが閉じられました');
    }
    await sleep(200);
  }
  
  throw new Error('ページの読み込みがタイムアウトしました');
}

// テスト実行
async function handleExecuteTest() {
  if (selectedSteps.length === 0) {
    showError('実行するステップがありません');
    return;
  }

  if (generatedUrls.length < 2) {
    showError('テスト実行には2つ以上のURLが必要です');
    return;
  }

  try {
    // 要素選択モードを停止してタブを保存
    const tabToClose = currentTab;
    
    if (tabToClose) {
      try {
        // メッセージ送信を試みる（タブがまだ存在する場合）
        await chrome.tabs.sendMessage(tabToClose.id, { type: 'STOP_SELECTION' });
      } catch (error) {
        // タブが既に閉じられている場合はエラーを無視
        console.log('Tab already closed or message failed:', error);
      }
      
      // タブを閉じる
      try {
        await chrome.tabs.remove(tabToClose.id);
      } catch (error) {
        console.log('Tab remove failed:', error);
      }
      
      currentTab = null;
    }
    
    // 少し待機
    await sleep(500);

    // 実行エンジンを初期化
    await executionEngine.init(generatedUrls, selectedSteps);

    // テスト実行
    const result = await executionEngine.executeTest();

    if (result.success) {
      // テスト確認画面へ
      showScreen('testConfirm');
      
      // 新しく開かれたタブを取得
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tabs.length > 0) {
        currentTab = tabs[0];
      }
    } else {
      showError('テスト実行に失敗しました: ' + result.error);
    }

  } catch (error) {
    console.error('Test execution error:', error);
    showError('テスト実行中にエラーが発生しました: ' + error.message);
  }
}

// 選択キャンセル
async function handleCancelSelection() {
  const tabToClose = currentTab;
  
  if (tabToClose) {
    try {
      // メッセージ送信を試みる
      await chrome.tabs.sendMessage(tabToClose.id, { type: 'STOP_SELECTION' });
    } catch (error) {
      // エラーを無視
      console.log('Stop selection message failed:', error);
    }
    
    try {
      await chrome.tabs.remove(tabToClose.id);
    } catch (error) {
      console.log('Tab remove failed:', error);
    }
    
    currentTab = null;
  }

  selectedSteps = [];
  showScreen('urlSetup');
  await storageManager.clearSession();
}

// ループ処理開始
async function handleStartLoop() {
  try {
    // テストタブを閉じる
    if (currentTab) {
      try {
        await chrome.tabs.remove(currentTab.id);
      } catch (error) {
        console.log('Tab remove failed:', error);
      }
      currentTab = null;
    }

    // ループ実行画面に切り替え
    showScreen('loopExecution');

    // プログレスの初期化
    updateProgress(0, generatedUrls.length - 2);

    // 実行エンジンのコールバック設定
    executionEngine.setOnProgress(handleExecutionProgress);
    executionEngine.setOnComplete(handleExecutionComplete);
    executionEngine.setOnError(handleExecutionError);

    // 経過時間タイマー開始
    startElapsedTimer();

    // ループ実行開始
    await executionEngine.executeLoop();

  } catch (error) {
    console.error('Loop execution error:', error);
    showError('ループ実行中にエラーが発生しました: ' + error.message);
  }
}

// 選択やり直し
async function handleRetrySelection() {
  if (currentTab) {
    try {
      await chrome.tabs.remove(currentTab.id);
    } catch (error) {
      console.log('Tab remove failed:', error);
    }
    currentTab = null;
  }

  selectedSteps = [];
  showScreen('urlSetup');
}

// テストキャンセル
async function handleCancelTest() {
  if (currentTab) {
    try {
      await chrome.tabs.remove(currentTab.id);
    } catch (error) {
      console.log('Tab remove failed:', error);
    }
    currentTab = null;
  }

  selectedSteps = [];
  showScreen('urlSetup');
  await storageManager.clearSession();
}

// プリセット保存
function handleSavePreset() {
  document.getElementById('savePresetDialog').style.display = 'flex';
  document.getElementById('presetName').value = '';
  document.getElementById('presetDescription').value = '';
}

// プリセット保存確定
async function handleConfirmSavePreset() {
  const name = document.getElementById('presetName').value.trim();
  const description = document.getElementById('presetDescription').value.trim();

  if (!name) {
    showError('プリセット名を入力してください');
    return;
  }

  const preset = {
    name,
    description,
    urlPrefix: document.getElementById('baseUrlPrefix').value,
    urlSuffix: document.getElementById('baseUrlSuffix').value,
    steps: deepCopy(selectedSteps)
  };

  currentPreset = preset;

  const result = await storageManager.savePreset(preset);

  if (result.needsConfirmation) {
    // 上書き確認
    document.getElementById('savePresetDialog').style.display = 'none';
    document.getElementById('overwriteConfirmDialog').style.display = 'flex';
  } else if (result.success) {
    document.getElementById('savePresetDialog').style.display = 'none';
    alert('プリセットを保存しました');
  } else {
    showError('プリセットの保存に失敗しました: ' + result.error);
  }
}

// プリセット上書き確定
async function handleConfirmOverwrite() {
  const result = await storageManager.overwritePreset(currentPreset);

  if (result.success) {
    document.getElementById('overwriteConfirmDialog').style.display = 'none';
    alert('プリセットを上書き保存しました');
  } else {
    showError('プリセットの保存に失敗しました: ' + result.error);
  }
}

// 実行進捗の更新
function handleExecutionProgress(progress) {
  const total = generatedUrls.length - 2; // 0番目と1番目を除く
  const current = progress.currentIndex - 1; // 2から始まるので-1

  updateProgress(current, total);
  
  document.getElementById('currentUrl').textContent = truncateText(progress.url, 60);
  document.getElementById('successCount').textContent = progress.successCount;
  document.getElementById('failureCount').textContent = progress.failureCount;
}

// 実行完了
async function handleExecutionComplete(result) {
  stopElapsedTimer();

  // ログを保存
  executionLog = {
    presetName: currentPreset?.name || '(プリセットなし)',
    startTime: new Date(Date.now() - result.duration).toISOString(),
    endTime: new Date().toISOString(),
    duration: result.duration,
    totalUrls: generatedUrls.length - 2,
    successCount: result.results.filter(r => r.success).length,
    failureCount: result.results.filter(r => !r.success).length,
    errors: result.errors,
    anomalies: result.anomalies,
    results: result.results
  };

  await storageManager.saveLog(executionLog);
  await storageManager.clearSession();

  // 完了画面へ
  showScreen('completion');
  displayExecutionSummary(executionLog);
}

// 実行エラー
function handleExecutionError(error) {
  console.error('Execution error:', error);
}

// 進捗表示の更新
function updateProgress(current, total) {
  const percentage = calculatePercentage(current, total);
  document.getElementById('progressBar').style.width = `${percentage}%`;
  document.getElementById('progressText').textContent = `${current} / ${total} (${percentage}%)`;
}

// 経過時間タイマー開始
function startElapsedTimer() {
  const startTime = Date.now();
  
  elapsedTimer = setInterval(() => {
    const elapsed = Math.floor((Date.now() - startTime) / 1000);
    document.getElementById('elapsedTime').textContent = formatTime(elapsed);
  }, 1000);
}

// 経過時間タイマー停止
function stopElapsedTimer() {
  if (elapsedTimer) {
    clearInterval(elapsedTimer);
    elapsedTimer = null;
  }
}

// 一時停止
function handlePause() {
  executionEngine.pause();
  document.getElementById('pauseBtn').style.display = 'none';
  document.getElementById('resumeBtn').style.display = 'inline-block';
}

// 再開
function handleResume() {
  executionEngine.resume();
  document.getElementById('pauseBtn').style.display = 'inline-block';
  document.getElementById('resumeBtn').style.display = 'none';
}

// 停止
async function handleStop() {
  const confirmed = await showConfirm('処理を停止しますか？');
  
  if (confirmed) {
    executionEngine.stop();
    stopElapsedTimer();
    await storageManager.clearSession();
    showScreen('urlSetup');
  }
}

// 実行サマリーの表示
function displayExecutionSummary(log) {
  const summaryDiv = document.getElementById('executionSummary');
  
  const duration = Math.floor(log.duration / 1000);
  const successRate = calculatePercentage(log.successCount, log.totalUrls);

  summaryDiv.innerHTML = `
    <p><strong>プリセット:</strong> ${escapeHtml(log.presetName)}</p>
    <p><strong>実行時間:</strong> ${formatTime(duration)}</p>
    <p><strong>処理URL数:</strong> ${log.totalUrls}</p>
    <p><strong>成功:</strong> ${log.successCount} (${successRate}%)</p>
    <p><strong>失敗:</strong> ${log.failureCount} (${100 - successRate}%)</p>
  `;

  // タイトルの更新
  if (log.failureCount > 0) {
    document.getElementById('completionTitle').innerHTML = '⚠️ 処理が完了しました（エラーあり）';
  } else {
    document.getElementById('completionTitle').innerHTML = '✓ 処理が完了しました';
  }
}

// ログ表示
function handleViewLog() {
  if (!executionLog) {
    showError('表示するログがありません');
    return;
  }

  showScreen('logView');
  displayLog(executionLog);
}

// ログの表示
function displayLog(log) {
  const logContent = document.getElementById('logContent');
  
  const duration = Math.floor(log.duration / 1000);
  const successRate = calculatePercentage(log.successCount, log.totalUrls);

  let html = `
    <div class="log-section">
      <h3>📊 サマリー</h3>
      <div class="log-summary">
        <p><strong>プリセット:</strong> ${escapeHtml(log.presetName)}</p>
        <p><strong>実行時間:</strong> ${formatTime(duration)}</p>
        <p><strong>処理URL数:</strong> ${log.totalUrls}</p>
        <p><strong>成功:</strong> ${log.successCount} (${successRate}%) / <strong>失敗:</strong> ${log.failureCount} (${100 - successRate}%)</p>
      </div>
    </div>
  `;

  // エラー詳細
  if (log.errors && log.errors.length > 0) {
    html += `
      <div class="log-section">
        <h3>❌ エラー詳細 (${log.errors.length}件)</h3>
        <div class="log-errors">
    `;

    log.errors.forEach(error => {
      html += `
        <div class="log-error-item">
          <p><strong>URL:</strong> ${escapeHtml(error.url)}</p>
          <p><strong>エラー:</strong> ${escapeHtml(error.error)}</p>
          <p><strong>時刻:</strong> ${formatDate(new Date(error.timestamp))}</p>
        </div>
      `;
    });

    html += `</div></div>`;
  }

  // 特異点
  if (log.anomalies && log.anomalies.length > 0) {
    html += `
      <div class="log-section">
        <h3>⚠️ 特異点 (${log.anomalies.length}件)</h3>
        <div class="log-anomalies">
    `;

    log.anomalies.forEach(anomaly => {
      html += `
        <div class="log-anomaly-item">
          <p>${escapeHtml(anomaly.message)}</p>
          <p><strong>時刻:</strong> ${formatDate(new Date(anomaly.timestamp))}</p>
        </div>
      `;
    });

    html += `</div></div>`;
  }

  logContent.innerHTML = html;
}

// ログのエクスポート
async function handleExportLog() {
  if (!executionLog) {
    showError('エクスポートするログがありません');
    return;
  }

  const result = await storageManager.exportLog(executionLog.id);
  
  if (!result.success) {
    showError('ログのエクスポートに失敗しました: ' + result.error);
  }
}

// ホームに戻る
async function handleBackToHome() {
  selectedSteps = [];
  generatedUrls = [];
  executionLog = null;
  currentPreset = null;
  
  document.getElementById('baseUrlPrefix').value = '';
  document.getElementById('urlVariableParts').value = '';
  document.getElementById('baseUrlSuffix').value = '';
  document.getElementById('urlPreview').textContent = '';
  
  await storageManager.clearSession();
  showScreen('urlSetup');
}

// プリセット一覧表示
async function handleShowPresetList() {
  showScreen('presetList');
  await loadPresetList();
}

// プリセット一覧の読み込み
async function loadPresetList() {
  const presets = await storageManager.getPresets();
  const presetList = document.getElementById('presetList');

  if (presets.length === 0) {
    presetList.innerHTML = '<div class="empty-state"><p>保存されたプリセットがありません</p></div>';
    return;
  }

  presetList.innerHTML = '';

  presets.forEach(preset => {
    const item = createPresetItem(preset);
    presetList.appendChild(item);
  });
}

// プリセットアイテムの作成
function createPresetItem(preset) {
  const div = document.createElement('div');
  div.className = 'preset-item';

  const createdDate = formatDate(new Date(preset.createdAt));

  div.innerHTML = `
    <div class="preset-header">
      <div>
        <div class="preset-name">${escapeHtml(preset.name)}</div>
        <div class="preset-description">${escapeHtml(preset.description || '')}</div>
        <div class="preset-meta">作成日時: ${createdDate} | ステップ数: ${preset.steps.length}</div>
      </div>
      <div class="preset-actions-btns">
        <button class="preset-btn preset-btn-primary" data-action="load" data-id="${preset.id}">読込</button>
        <button class="preset-btn" data-action="export" data-id="${preset.id}">📤 エクスポート</button>
        <button class="preset-btn" data-action="delete" data-id="${preset.id}">削除</button>
      </div>
    </div>
  `;

  // イベントリスナー
  div.querySelectorAll('.preset-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const action = e.target.dataset.action;
      const id = e.target.dataset.id;
      handlePresetAction(action, id, preset);
    });
  });

  return div;
}

// プリセットアクション
async function handlePresetAction(action, id, preset) {
  switch (action) {
    case 'load':
      await loadPreset(preset);
      break;
    case 'export':
      await exportPreset(id);
      break;
    case 'delete':
      await deletePreset(id);
      break;
  }
}

// プリセット読み込み
async function loadPreset(preset) {
  document.getElementById('baseUrlPrefix').value = preset.urlPrefix || '';
  document.getElementById('baseUrlSuffix').value = preset.urlSuffix || '';
  selectedSteps = deepCopy(preset.steps);
  currentPreset = preset;

  showScreen('urlSetup');
  alert('プリセットを読み込みました');
}

// プリセットエクスポート
async function exportPreset(id) {
  const result = await storageManager.exportPreset(id);
  
  if (!result.success) {
    showError('エクスポートに失敗しました: ' + result.error);
  }
}

// プリセット削除
async function deletePreset(id) {
  const confirmed = await showConfirm('このプリセットを削除しますか？');
  
  if (confirmed) {
    const result = await storageManager.deletePreset(id);
    
    if (result.success) {
      await loadPresetList();
    } else {
      showError('削除に失敗しました: ' + result.error);
    }
  }
}

// プリセットインポート
function handleImportPreset() {
  document.getElementById('importFileInput').click();
}

// インポートファイル選択
async function handleImportFileSelected(event) {
  const file = event.target.files[0];
  
  if (!file) return;

  try {
    const content = await readFile(file);
    const result = await storageManager.importPreset(content);

    if (result.success) {
      alert('プリセットをインポートしました');
      await loadPresetList();
    } else {
      showError('インポートに失敗しました: ' + result.error);
    }
  } catch (error) {
    console.error('Import error:', error);
    showError('ファイルの読み込みに失敗しました');
  }

  // ファイル入力をリセット
  event.target.value = '';
}

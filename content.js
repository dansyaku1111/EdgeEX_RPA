// Content Script - ページに注入されるスクリプト

let isSelectionMode = false;
let selectedSteps = [];
let highlightedElement = null;
let overlayElement = null;
let networkIdleTimer = null;
let pendingRequests = 0;

// ネットワーク監視の初期化
function initNetworkMonitoring() {
  // XMLHttpRequestの監視
  const originalXHROpen = XMLHttpRequest.prototype.open;
  const originalXHRSend = XMLHttpRequest.prototype.send;
  
  XMLHttpRequest.prototype.open = function(...args) {
    this._url = args[1];
    return originalXHROpen.apply(this, args);
  };
  
  XMLHttpRequest.prototype.send = function(...args) {
    pendingRequests++;
    this.addEventListener('loadend', () => {
      pendingRequests--;
    });
    return originalXHRSend.apply(this, args);
  };

  // Fetch APIの監視
  const originalFetch = window.fetch;
  window.fetch = function(...args) {
    pendingRequests++;
    return originalFetch.apply(this, args).finally(() => {
      pendingRequests--;
    });
  };
}

// ネットワークアイドル状態の確認
function isNetworkIdle() {
  return pendingRequests === 0;
}

// 要素選択モードの開始
function startSelectionMode() {
  isSelectionMode = true;
  selectedSteps = [];
  document.body.style.cursor = 'crosshair';
  document.addEventListener('click', handleElementClick, true);
  document.addEventListener('mouseover', handleElementHover, true);
  document.addEventListener('mouseout', handleElementMouseOut, true);
  
  showOverlay();
}

// 要素選択モードの終了
function stopSelectionMode() {
  isSelectionMode = false;
  document.body.style.cursor = '';
  document.removeEventListener('click', handleElementClick, true);
  document.removeEventListener('mouseover', handleElementHover, true);
  document.removeEventListener('mouseout', handleElementMouseOut, true);
  
  removeHighlight();
  hideOverlay();
}

// オーバーレイ表示
function showOverlay() {
  if (overlayElement) return;
  
  overlayElement = document.createElement('div');
  overlayElement.id = 'rpa-overlay';
  overlayElement.innerHTML = `
    <div class="rpa-overlay-content">
      <p class="rpa-info">ℹ️ 対象要素を選択して処理実行ボタンを押してください</p>
    </div>
  `;
  document.body.appendChild(overlayElement);
}

// オーバーレイ非表示
function hideOverlay() {
  if (overlayElement) {
    overlayElement.remove();
    overlayElement = null;
  }
}

// 要素ホバー時のハイライト
function handleElementHover(event) {
  if (!isSelectionMode) return;
  
  const element = event.target;
  if (isSelectableElement(element)) {
    highlightElement(element);
  }
}

// 要素のハイライト解除
function handleElementMouseOut(event) {
  if (!isSelectionMode) return;
  removeHighlight();
}

// 要素のハイライト表示
function highlightElement(element) {
  removeHighlight();
  
  highlightedElement = document.createElement('div');
  highlightedElement.id = 'rpa-highlight';
  
  const rect = element.getBoundingClientRect();
  highlightedElement.style.cssText = `
    position: fixed;
    top: ${rect.top}px;
    left: ${rect.left}px;
    width: ${rect.width}px;
    height: ${rect.height}px;
    border: 3px solid #ff6b6b;
    background: rgba(255, 107, 107, 0.1);
    pointer-events: none;
    z-index: 999999;
    box-sizing: border-box;
  `;
  
  document.body.appendChild(highlightedElement);
}

// ハイライトの削除
function removeHighlight() {
  if (highlightedElement) {
    highlightedElement.remove();
    highlightedElement = null;
  }
}

// 要素クリック時の処理
async function handleElementClick(event) {
  if (!isSelectionMode) return;
  
  const element = event.target;
  
  if (!isSelectableElement(element)) {
    return;
  }

  // イベントをキャプチャするが、デフォルト動作は許可
  event.stopPropagation();

  // 要素情報を取得
  const selector = generateSelector(element);
  const tagName = element.tagName.toLowerCase();
  
  // 入力要素のタイプを判定
  const elementType = element.type ? element.type.toLowerCase() : '';
  const isTextInputElement = ['input', 'textarea'].includes(tagName) && 
                             !['submit', 'button', 'reset', 'checkbox', 'radio', 'file', 'image'].includes(elementType);
  const isCheckboxOrRadio = tagName === 'input' && ['checkbox', 'radio'].includes(elementType);
  const isSelectElement = tagName === 'select';
  const isOptionElement = tagName === 'option';

  let actionType = 'click';
  let inputValue = '';
  let selectValue = '';
  let checkboxValue = false;

  // テキスト入力要素の場合
  if (isTextInputElement) {
    // input要素の場合はデフォルト動作を止める
    event.preventDefault();
    
    inputValue = await promptForInput(element);
    if (inputValue === null) {
      // キャンセルされた場合
      return;
    }
    actionType = 'input';
    
    // 実際にテキストを入力
    element.value = inputValue;
    element.dispatchEvent(new Event('input', { bubbles: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));
  }
  // チェックボックス・ラジオボタンの場合
  else if (isCheckboxOrRadio) {
    // デフォルト動作を許可（クリックでチェック状態が変わる）
    // event.preventDefault()は呼ばない
    
    actionType = elementType; // 'checkbox' or 'radio'
    checkboxValue = !element.checked; // クリック後の状態を記録
    
    // デフォルトのクリック動作が実行される
  }
  // select要素の場合
  else if (isSelectElement) {
    event.preventDefault();
    
    const options = Array.from(element.options).map(opt => ({
      value: opt.value,
      text: opt.text
    }));
    
    const selected = await promptForSelect(element, options);
    if (selected === null) {
      return;
    }
    
    actionType = 'select';
    selectValue = selected.value;
    
    // 実際に選択を変更
    element.value = selected.value;
    element.dispatchEvent(new Event('change', { bubbles: true }));
  }
  // option要素の場合（select要素として処理）
  else if (isOptionElement) {
    event.preventDefault();
    
    const selectElement = element.closest('select');
    if (!selectElement) return;
    
    actionType = 'select';
    selectValue = element.value;
    
    // 実際に選択を変更
    selectElement.value = element.value;
    selectElement.dispatchEvent(new Event('change', { bubbles: true }));
    
    // セレクタはselectを使用
    const selectSelector = generateSelector(selectElement);
    const step = {
      id: Date.now() + Math.random(),
      actionType,
      selector: selectSelector,
      inputValue: '',
      selectValue: selectValue,
      minWaitTime: 500,
      maxWaitTime: 3000,
      tagName: 'select',
      elementText: `${selectElement.name || 'select'}: ${element.text}`
    };
    
    selectedSteps.push(step);
    
    chrome.runtime.sendMessage({
      type: 'STEP_ADDED',
      step,
      allSteps: selectedSteps
    });
    
    return;
  }

  // ステップを追加
  const step = {
    id: Date.now() + Math.random(),
    actionType,
    selector,
    inputValue,
    selectValue,
    checkboxValue,
    minWaitTime: 500,
    maxWaitTime: 3000,
    tagName,
    elementText: element.textContent?.substring(0, 50) || element.value || ''
  };

  selectedSteps.push(step);

  // サイドパネルに通知
  chrome.runtime.sendMessage({
    type: 'STEP_ADDED',
    step,
    allSteps: selectedSteps
  });

  // クリック要素の場合、デフォルト動作が自動実行されるので追加処理不要
  // input要素の場合は記録のみで実際の入力は行わない
}

// テキスト入力のプロンプト
function promptForInput(element) {
  return new Promise((resolve) => {
    const dialog = document.createElement('div');
    dialog.className = 'rpa-input-dialog';
    dialog.innerHTML = `
      <div class="rpa-input-dialog-content">
        <h3>テキストを入力してください</h3>
        <input type="text" id="rpaInputValue" class="rpa-input" placeholder="入力値を指定">
        <div class="rpa-input-actions">
          <button id="rpaInputOk" class="rpa-btn rpa-btn-primary">OK</button>
          <button id="rpaInputCancel" class="rpa-btn rpa-btn-secondary">キャンセル</button>
        </div>
      </div>
    `;
    
    document.body.appendChild(dialog);
    
    const inputField = dialog.querySelector('#rpaInputValue');
    const dialogContent = dialog.querySelector('.rpa-input-dialog-content');
    inputField.focus();
    
    // OKボタンのクリックハンドラー
    const handleOk = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const value = inputField.value;
      dialog.remove();
      resolve(value);
    };
    
    // キャンセルボタンのクリックハンドラー
    const handleCancel = (e) => {
      e.preventDefault();
      e.stopPropagation();
      dialog.remove();
      resolve(null);
    };
    
    // 背景クリックでキャンセル
    const handleBackgroundClick = (e) => {
      if (e.target === dialog) {
        e.preventDefault();
        e.stopPropagation();
        dialog.remove();
        resolve(null);
      }
    };
    
    dialog.querySelector('#rpaInputOk').addEventListener('click', handleOk, true);
    dialog.querySelector('#rpaInputCancel').addEventListener('click', handleCancel, true);
    dialog.addEventListener('click', handleBackgroundClick, true);
    
    // Enterキーで確定
    inputField.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        const value = inputField.value;
        dialog.remove();
        resolve(value);
      }
    });
    
    // Escapeキーでキャンセル
    inputField.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        dialog.remove();
        resolve(null);
      }
    });
  });
}

// セレクト要素用のプロンプト
function promptForSelect(element, options) {
  return new Promise((resolve) => {
    const dialog = document.createElement('div');
    dialog.className = 'rpa-input-dialog';
    
    // オプションリストを生成
    const optionsHtml = options.map((opt, idx) => 
      `<div class="rpa-select-option" data-value="${escapeHtml(opt.value)}" data-index="${idx}">
        ${escapeHtml(opt.text)} ${opt.value ? `(value: ${escapeHtml(opt.value)})` : ''}
      </div>`
    ).join('');
    
    dialog.innerHTML = `
      <div class="rpa-input-dialog-content">
        <h3>選択してください</h3>
        <div class="rpa-select-options-container">
          ${optionsHtml}
        </div>
        <div class="rpa-input-actions">
          <button id="rpaSelectCancel" class="rpa-btn rpa-btn-secondary">キャンセル</button>
        </div>
      </div>
    `;
    
    document.body.appendChild(dialog);
    
    // オプションのクリックハンドラー
    dialog.querySelectorAll('.rpa-select-option').forEach(optionDiv => {
      optionDiv.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const index = parseInt(optionDiv.dataset.index);
        dialog.remove();
        resolve(options[index]);
      }, true);
    });
    
    // キャンセルボタン
    const handleCancel = (e) => {
      e.preventDefault();
      e.stopPropagation();
      dialog.remove();
      resolve(null);
    };
    
    dialog.querySelector('#rpaSelectCancel').addEventListener('click', handleCancel, true);
    
    // 背景クリックでキャンセル
    const handleBackgroundClick = (e) => {
      if (e.target === dialog) {
        e.preventDefault();
        e.stopPropagation();
        dialog.remove();
        resolve(null);
      }
    };
    
    dialog.addEventListener('click', handleBackgroundClick, true);
    
    // Escapeキーでキャンセル
    const handleEscape = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        dialog.remove();
        resolve(null);
        document.removeEventListener('keydown', handleEscape);
      }
    };
    
    document.addEventListener('keydown', handleEscape);
  });
}

// HTMLエスケープ関数（ローカル版）
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// 選択可能な要素かどうかの判定
function isSelectableElement(element) {
  const tagName = element.tagName.toLowerCase();
  const excludedTags = ['html', 'body', 'head', 'script', 'style', 'meta', 'link'];
  
  if (excludedTags.includes(tagName)) {
    return false;
  }
  
  // RPA用のUI要素は除外
  if (element.id && element.id.startsWith('rpa-')) {
    return false;
  }
  
  // RPA関連のクラスやダイアログは除外
  if (element.classList && (element.classList.contains('rpa-input-dialog') || 
      element.classList.contains('rpa-input-dialog-content') ||
      element.classList.contains('rpa-btn') ||
      element.classList.contains('rpa-input'))) {
    return false;
  }
  
  if (element.closest('#rpa-overlay, #rpa-highlight, .rpa-input-dialog')) {
    return false;
  }
  
  return true;
}

// セレクタの生成
function generateSelector(element) {
  // IDがある場合
  if (element.id) {
    return `#${element.id}`;
  }
  
  // クラスがある場合
  if (element.className && typeof element.className === 'string') {
    const classes = element.className.trim().split(/\s+/).filter(c => !c.startsWith('rpa-'));
    if (classes.length > 0) {
      return `${element.tagName.toLowerCase()}.${classes.join('.')}`;
    }
  }
  
  // 属性ベースのセレクタ
  const attributes = ['name', 'type', 'href', 'data-test', 'data-testid'];
  for (const attr of attributes) {
    if (element.hasAttribute(attr)) {
      return `${element.tagName.toLowerCase()}[${attr}="${element.getAttribute(attr)}"]`;
    }
  }
  
  // nth-childを使用
  const parent = element.parentElement;
  if (parent) {
    const siblings = Array.from(parent.children);
    const index = siblings.indexOf(element) + 1;
    const parentSelector = generateSelector(parent);
    return `${parentSelector} > ${element.tagName.toLowerCase()}:nth-child(${index})`;
  }
  
  return element.tagName.toLowerCase();
}

// ステップの実行
async function executeStep(step) {
  const element = document.querySelector(step.selector);
  
  if (!element) {
    throw new Error(`E001: ELEMENT_NOT_FOUND - セレクタ: ${step.selector}`);
  }
  
  // 要素をスクロール表示
  element.scrollIntoView({ behavior: 'smooth', block: 'center' });
  await sleep(300);
  
  // アクション実行
  if (step.actionType === 'click') {
    element.click();
  } else if (step.actionType === 'input') {
    element.value = step.inputValue;
    element.dispatchEvent(new Event('input', { bubbles: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));
  } else if (step.actionType === 'select') {
    // select要素の場合
    if (element.tagName.toLowerCase() === 'select') {
      element.value = step.selectValue;
      element.dispatchEvent(new Event('change', { bubbles: true }));
      
      // フォーカスイベントも発火
      element.dispatchEvent(new Event('focus', { bubbles: true }));
      element.dispatchEvent(new Event('blur', { bubbles: true }));
    }
  } else if (step.actionType === 'checkbox' || step.actionType === 'radio') {
    // チェックボックス・ラジオボタンの場合
    if (element.tagName.toLowerCase() === 'input') {
      // 現在の状態と記録された状態が異なる場合のみクリック
      if (element.checked !== step.checkboxValue) {
        element.click();
      }
      // changeイベントを発火
      element.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }
  
  // 待機処理
  await waitForCondition(step.minWaitTime, step.maxWaitTime);
}

// 待機条件の確認
async function waitForCondition(minWaitTime, maxWaitTime) {
  // 最低待機時間
  await sleep(minWaitTime);
  
  const startTime = Date.now();
  const timeout = maxWaitTime - minWaitTime;
  
  // ネットワークアイドル状態になるまで待機
  while (!isNetworkIdle()) {
    if (Date.now() - startTime > timeout) {
      // 最大待機時間を超えた場合は次へ進む
      break;
    }
    await sleep(100);
  }
}

// スリープ関数
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// メッセージリスナー
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // 非同期処理の場合は、Promiseを使って処理する
  if (message.type === 'EXECUTE_STEP') {
    executeStep(message.step)
      .then(() => {
        sendResponse({ success: true });
      })
      .catch((error) => {
        sendResponse({ success: false, error: error.message });
      });
    return true; // 非同期レスポンスを示す
  }
  
  // その他のメッセージは同期的に処理
  handleContentMessage(message, sender, sendResponse);
  return false;
});

function handleContentMessage(message, sender, sendResponse) {
  try {
    switch (message.type) {
      case 'START_SELECTION':
        startSelectionMode();
        sendResponse({ success: true });
        break;

      case 'STOP_SELECTION':
        stopSelectionMode();
        sendResponse({ success: true, steps: selectedSteps });
        break;

      case 'CHECK_NETWORK_STATE':
        sendResponse({ success: true, isIdle: isNetworkIdle() });
        break;

      case 'GET_PAGE_INFO':
        sendResponse({
          success: true,
          url: window.location.href,
          title: document.title
        });
        break;

      case 'CLEAR_STEPS':
        selectedSteps = [];
        sendResponse({ success: true });
        break;

      default:
        sendResponse({ success: false, error: 'Unknown message type' });
    }
  } catch (error) {
    console.error('Content script error:', error);
    sendResponse({ success: false, error: error.message });
  }
}

// 初期化
initNetworkMonitoring();

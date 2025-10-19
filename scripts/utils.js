// Utility Functions

// エラーコード定義
const ERROR_CODES = {
  E001: { name: 'ELEMENT_NOT_FOUND', message: '要素が見つかりません', retryCount: 3 },
  E002: { name: 'TIMEOUT', message: 'タイムアウトが発生しました', retryCount: 3 },
  E003: { name: 'TAB_CLOSED', message: 'タブが閉じられました', retryCount: 0 },
  E004: { name: 'NETWORK_ERROR', message: 'ネットワークエラーが発生しました', retryCount: 3 },
  E005: { name: 'PAGE_ERROR', message: 'ページエラーが発生しました', retryCount: 0 },
  E006: { name: 'SELECTOR_INVALID', message: 'セレクタが不正です', retryCount: 0 },
  E007: { name: 'STORAGE_FULL', message: 'ストレージ容量が不足しています', retryCount: 0 },
  E008: { name: 'PERMISSION_DENIED', message: '権限エラーが発生しました', retryCount: 0 },
  E009: { name: 'CAPTCHA_DETECTED', message: 'Bot対策が検出されました', retryCount: 0 },
  E010: { name: 'SESSION_CORRUPTED', message: 'セッションデータが破損しています', retryCount: 0 }
};

// エラーオブジェクトの生成
function createError(code, details = {}) {
  const errorDef = ERROR_CODES[code];
  return {
    code,
    name: errorDef.name,
    message: errorDef.message,
    retryCount: errorDef.retryCount,
    ...details
  };
}

// 日付フォーマット
function formatDate(date) {
  const d = date || new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const seconds = String(d.getSeconds()).padStart(2, '0');
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
}

// 時間フォーマット (HH:MM:SS)
function formatTime(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// 待機関数
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// URL生成
function generateUrls(prefix, variables, suffix) {
  const urls = [];
  const lines = variables.split('\n').filter(line => line.trim());
  
  for (const line of lines) {
    const url = `${prefix}${line.trim()}${suffix}`;
    urls.push(url);
  }
  
  return urls;
}

// セレクタのバリデーション
function isValidSelector(selector) {
  try {
    document.querySelector(selector);
    return true;
  } catch (e) {
    return false;
  }
}

// HTMLエスケープ
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// ファイルダウンロード
function downloadFile(content, filename, contentType = 'application/json') {
  const blob = new Blob([content], { type: contentType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ファイル読み込み
function readFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve(e.target.result);
    reader.onerror = (e) => reject(e);
    reader.readAsText(file);
  });
}

// UUID生成
function generateUUID() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

// パーセンテージ計算
function calculatePercentage(current, total) {
  if (total === 0) return 0;
  return Math.round((current / total) * 100);
}

// エラー表示ダイアログ
function showError(message) {
  const errorDialog = document.getElementById('errorDialog');
  const errorMessage = document.getElementById('errorMessage');
  errorMessage.textContent = message;
  errorDialog.style.display = 'flex';
}

// エラーダイアログを閉じる
function hideError() {
  const errorDialog = document.getElementById('errorDialog');
  errorDialog.style.display = 'none';
}

// 確認ダイアログ
function showConfirm(message) {
  return new Promise((resolve) => {
    const result = confirm(message);
    resolve(result);
  });
}

// テキストの省略表示
function truncateText(text, maxLength = 50) {
  if (text.length <= maxLength) return text;
  return text.substring(0, maxLength) + '...';
}

// ディープコピー
function deepCopy(obj) {
  return JSON.parse(JSON.stringify(obj));
}

// オブジェクトが空かチェック
function isEmpty(obj) {
  if (!obj) return true;
  if (Array.isArray(obj)) return obj.length === 0;
  return Object.keys(obj).length === 0;
}

// 配列のシャッフル
function shuffleArray(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// デバウンス関数
function debounce(func, wait) {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}

// スロットル関数
function throttle(func, limit) {
  let inThrottle;
  return function(...args) {
    if (!inThrottle) {
      func.apply(this, args);
      inThrottle = true;
      setTimeout(() => inThrottle = false, limit);
    }
  };
}

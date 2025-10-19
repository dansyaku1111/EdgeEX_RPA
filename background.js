// Background Service Worker

// 拡張機能アイコンクリック時にサイドパネルを開く
chrome.action.onClicked.addListener((tab) => {
  chrome.sidePanel.open({ windowId: tab.windowId });
});

// メッセージハンドラー
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  handleMessage(message, sender, sendResponse);
  return true; // 非同期レスポンス用
});

async function handleMessage(message, sender, sendResponse) {
  try {
    switch (message.type) {
      case 'OPEN_TAB':
        const tab = await chrome.tabs.create({ url: message.url, active: true });
        sendResponse({ success: true, tabId: tab.id });
        break;

      case 'EXECUTE_SCRIPT':
        await chrome.scripting.executeScript({
          target: { tabId: message.tabId },
          files: [message.file]
        });
        sendResponse({ success: true });
        break;

      case 'INJECT_CSS':
        await chrome.scripting.insertCSS({
          target: { tabId: message.tabId },
          files: [message.file]
        });
        sendResponse({ success: true });
        break;

      case 'CAPTURE_SCREENSHOT':
        const dataUrl = await chrome.tabs.captureVisibleTab(null, { format: 'png' });
        sendResponse({ success: true, dataUrl });
        break;

      case 'DOWNLOAD_SCREENSHOT':
        await chrome.downloads.download({
          url: message.dataUrl,
          filename: message.filename,
          saveAs: false
        });
        sendResponse({ success: true });
        break;

      case 'CLOSE_TAB':
        await chrome.tabs.remove(message.tabId);
        sendResponse({ success: true });
        break;

      case 'CHECK_NETWORK_IDLE':
        // コンテンツスクリプトでネットワーク監視を行う
        const result = await chrome.tabs.sendMessage(message.tabId, {
          type: 'CHECK_NETWORK_STATE'
        });
        sendResponse(result);
        break;

      default:
        sendResponse({ success: false, error: 'Unknown message type' });
    }
  } catch (error) {
    console.error('Background error:', error);
    sendResponse({ success: false, error: error.message });
  }
}

// 初回起動チェック
chrome.runtime.onInstalled.addListener(async (details) => {
  if (details.reason === 'install') {
    // 初回インストール時のフラグを設定
    await chrome.storage.local.set({ isFirstRun: true });
  }
});

// Execution Engine

class ExecutionEngine {
  constructor() {
    this.isRunning = false;
    this.isPaused = false;
    this.currentTab = null;
    this.urls = [];
    this.steps = [];
    this.currentUrlIndex = 0;
    this.results = [];
    this.startTime = null;
    this.errors = [];
    this.anomalies = [];
    this.onProgress = null;
    this.onComplete = null;
    this.onError = null;
  }

  // 初期化
  async init(urls, steps) {
    this.urls = urls;
    this.steps = steps;
    this.currentUrlIndex = 0;
    this.results = [];
    this.errors = [];
    this.anomalies = [];
    this.isRunning = false;
    this.isPaused = false;
  }

  // テスト実行 (2番目のURLで実行)
  async executeTest() {
    if (this.urls.length < 2) {
      throw new Error('テスト実行には2つ以上のURLが必要です');
    }

    const testUrl = this.urls[1];
    return await this.executeUrl(testUrl, 0, true);
  }

  // ループ実行
  async executeLoop() {
    this.isRunning = true;
    this.startTime = Date.now();
    
    // 2番目のURLから実行(0番目は未使用、1番目はテスト済み)
    for (let i = 2; i < this.urls.length; i++) {
      if (!this.isRunning) {
        break;
      }

      // 一時停止チェック
      while (this.isPaused && this.isRunning) {
        await sleep(100);
      }

      this.currentUrlIndex = i;
      const url = this.urls[i];

      try {
        const result = await this.executeUrl(url, i);
        this.results.push(result);

        if (this.onProgress) {
          this.onProgress({
            currentIndex: i,
            total: this.urls.length,
            url,
            success: result.success,
            successCount: this.results.filter(r => r.success).length,
            failureCount: this.results.filter(r => !r.success).length
          });
        }
      } catch (error) {
        console.error('Execution error:', error);
        this.errors.push({
          url,
          urlIndex: i,
          error: error.message,
          timestamp: new Date().toISOString()
        });

        if (this.onError) {
          this.onError(error);
        }
      }
    }

    this.isRunning = false;

    if (this.onComplete) {
      this.onComplete({
        results: this.results,
        errors: this.errors,
        anomalies: this.anomalies,
        duration: Date.now() - this.startTime
      });
    }

    return {
      success: true,
      results: this.results,
      errors: this.errors,
      anomalies: this.anomalies
    };
  }

  // URL単位の実行
  async executeUrl(url, urlIndex, isTest = false) {
    let tab = null;
    
    try {
      // タブを開く
      tab = await chrome.tabs.create({ url, active: true });
      this.currentTab = tab;

      // ページ読み込み完了を待つ
      await this.waitForPageLoad(tab.id);

      // コンテンツスクリプトを注入
      await this.injectContentScript(tab.id);

      // 少し待機
      await sleep(1000);

      // ステップを実行
      for (let stepIndex = 0; stepIndex < this.steps.length; stepIndex++) {
        if (!this.isRunning && !isTest) {
          break;
        }

        const step = this.steps[stepIndex];
        
        try {
          await this.executeStepInTab(tab.id, step, stepIndex);
        } catch (error) {
          // リトライ処理
          const errorObj = this.parseError(error);
          let retrySuccess = false;

          if (errorObj.retryCount > 0) {
            for (let retry = 1; retry <= errorObj.retryCount; retry++) {
              console.log(`Retry ${retry}/${errorObj.retryCount} for step ${stepIndex + 1}`);
              await sleep(1000);
              
              try {
                await this.executeStepInTab(tab.id, step, stepIndex);
                retrySuccess = true;
                break;
              } catch (retryError) {
                if (retry === errorObj.retryCount) {
                  throw retryError;
                }
              }
            }
          }

          if (!retrySuccess && errorObj.retryCount > 0) {
            throw error;
          } else if (!retrySuccess) {
            throw error;
          }
        }
      }

      // スクリーンショットを撮影 (エラー時用に準備)
      let screenshot = null;
      try {
        screenshot = await this.captureScreenshot(tab.id);
      } catch (e) {
        console.error('Screenshot failed:', e);
      }

      // タブを閉じる
      if (!isTest) {
        await chrome.tabs.remove(tab.id);
      }

      return {
        success: true,
        url,
        urlIndex,
        screenshot,
        timestamp: new Date().toISOString()
      };

    } catch (error) {
      console.error('URL execution error:', error);

      // エラー時のスクリーンショット
      let errorScreenshot = null;
      if (tab) {
        try {
          errorScreenshot = await this.captureScreenshot(tab.id);
          await this.saveErrorScreenshot(errorScreenshot, url, urlIndex);
        } catch (e) {
          console.error('Error screenshot failed:', e);
        }

        // タブを閉じる
        try {
          if (!isTest) {
            await chrome.tabs.remove(tab.id);
          }
        } catch (e) {
          console.error('Tab close failed:', e);
        }
      }

      this.errors.push({
        url,
        urlIndex,
        error: error.message,
        screenshot: errorScreenshot,
        timestamp: new Date().toISOString()
      });

      return {
        success: false,
        url,
        urlIndex,
        error: error.message,
        screenshot: errorScreenshot,
        timestamp: new Date().toISOString()
      };
    }
  }

  // ステップの実行
  async executeStepInTab(tabId, step, stepIndex) {
    const maxRetries = 2;
    let lastError = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        // タブが存在するか確認
        const tab = await chrome.tabs.get(tabId).catch(() => null);
        if (!tab) {
          throw new Error('E003: TAB_CLOSED - タブが閉じられました');
        }

        // ページが読み込まれているか確認
        if (tab.status !== 'complete') {
          console.log('Page not loaded, waiting...');
          await this.waitForPageLoad(tabId, 10000);
        }

        // ステップを実行（タイムアウト付き）
        const response = await Promise.race([
          new Promise((resolve, reject) => {
            chrome.tabs.sendMessage(tabId, {
              type: 'EXECUTE_STEP',
              step
            }, (response) => {
              if (chrome.runtime.lastError) {
                reject(new Error(chrome.runtime.lastError.message));
              } else if (!response) {
                reject(new Error('No response received'));
              } else {
                resolve(response);
              }
            });
          }),
          new Promise((_, reject) => 
            setTimeout(() => reject(new Error('Message timeout')), 30000)
          )
        ]);

        if (!response.success) {
          throw new Error(response.error || 'Step execution failed');
        }

        return response;

      } catch (error) {
        lastError = error;
        console.error(`Step execution error (attempt ${attempt + 1}/${maxRetries + 1}):`, error);
        
        // コンテンツスクリプトが失われた場合、または初回エラーの場合は再注入を試みる
        if (attempt < maxRetries && (
            error.message.includes('Receiving end does not exist') || 
            error.message.includes('Could not establish connection') ||
            error.message.includes('No response received') ||
            error.message.includes('Message timeout'))) {
          
          console.log('Re-injecting content script...');
          
          try {
            // コンテンツスクリプトを再注入
            await this.injectContentScript(tabId);
            await sleep(1000);
            
            // 次のループで再試行
            continue;
          } catch (retryError) {
            console.error('Re-injection failed:', retryError);
            // 再注入に失敗しても、次のループで再度試みる
          }
        } else {
          // リトライ不可能なエラー、または最大試行回数到達
          break;
        }
      }
    }
    
    // すべての試行が失敗した場合
    throw lastError || new Error('Step execution failed after all retries');
  }

  // コンテンツスクリプトの注入
  async injectContentScript(tabId) {
    try {
      // ページの読み込みを待つ
      await this.waitForPageLoad(tabId, 10000);
      
      // 少し待機
      await sleep(500);
      
      // CSSを注入
      await chrome.scripting.insertCSS({
        target: { tabId },
        files: ['content.css']
      });

      // JavaScriptを注入
      await chrome.scripting.executeScript({
        target: { tabId },
        files: ['content.js']
      });

      // スクリプト初期化を待つ
      await sleep(1000);
      
      console.log('Content script injected successfully');
    } catch (error) {
      console.error('Content script injection error:', error);
      throw error;
    }
  }

  // ページ読み込み完了を待つ
  async waitForPageLoad(tabId, timeout = 30000) {
    const startTime = Date.now();
    
    while (Date.now() - startTime < timeout) {
      try {
        const tab = await chrome.tabs.get(tabId);
        
        if (tab.status === 'complete') {
          return true;
        }
      } catch (error) {
        throw new Error('E003: TAB_CLOSED');
      }
      
      await sleep(200);
    }
    
    throw new Error('E002: TIMEOUT - Page load timeout');
  }

  // スクリーンショットの撮影
  async captureScreenshot(tabId) {
    try {
      // タブをアクティブにする
      await chrome.tabs.update(tabId, { active: true });
      await sleep(500);

      const dataUrl = await chrome.tabs.captureVisibleTab(null, { format: 'png' });
      return dataUrl;
    } catch (error) {
      console.error('Screenshot error:', error);
      return null;
    }
  }

  // エラースクリーンショットの保存
  async saveErrorScreenshot(dataUrl, url, urlIndex) {
    if (!dataUrl) return;

    try {
      const timestamp = formatDate(new Date()).replace(/[\s:]/g, '_');
      const urlPart = url.substring(0, 50).replace(/[^a-zA-Z0-9]/g, '_');
      const filename = `error_${urlIndex}_${urlPart}_${timestamp}.png`;

      await chrome.downloads.download({
        url: dataUrl,
        filename: `RPA_Screenshots/${filename}`,
        saveAs: false
      });
    } catch (error) {
      console.error('Save screenshot error:', error);
    }
  }

  // エラーの解析
  parseError(error) {
    const message = error.message || error.toString();
    
    // エラーコードを抽出
    const match = message.match(/^E(\d{3}):/);
    if (match) {
      const code = `E${match[1]}`;
      const errorDef = ERROR_CODES[code];
      if (errorDef) {
        return createError(code, { originalMessage: message });
      }
    }

    // デフォルトエラー
    return createError('E005', { originalMessage: message });
  }

  // 一時停止
  pause() {
    this.isPaused = true;
  }

  // 再開
  resume() {
    this.isPaused = false;
  }

  // 停止
  stop() {
    this.isRunning = false;
    this.isPaused = false;

    // 現在のタブを閉じる
    if (this.currentTab) {
      chrome.tabs.remove(this.currentTab.id).catch(e => {
        console.error('Failed to close tab:', e);
      });
    }
  }

  // プログレスコールバックの設定
  setOnProgress(callback) {
    this.onProgress = callback;
  }

  // 完了コールバックの設定
  setOnComplete(callback) {
    this.onComplete = callback;
  }

  // エラーコールバックの設定
  setOnError(callback) {
    this.onError = callback;
  }
}

// シングルトンインスタンス
const executionEngine = new ExecutionEngine();

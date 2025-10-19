// Storage Management

class StorageManager {
  constructor() {
    this.storageKey = 'rpa_data';
  }

  // 全データの取得
  async getAllData() {
    try {
      const result = await chrome.storage.local.get(this.storageKey);
      return result[this.storageKey] || this.getDefaultData();
    } catch (error) {
      console.error('Storage get error:', error);
      return this.getDefaultData();
    }
  }

  // デフォルトデータ
  getDefaultData() {
    return {
      presets: [],
      logs: [],
      settings: {
        isFirstRun: true,
        autoSave: true,
        maxLogCount: 100
      },
      currentSession: null
    };
  }

  // データの保存
  async saveData(data) {
    try {
      await chrome.storage.local.set({
        [this.storageKey]: data
      });
      return { success: true };
    } catch (error) {
      console.error('Storage save error:', error);
      if (error.message.includes('QUOTA_BYTES')) {
        return { success: false, error: createError('E007') };
      }
      return { success: false, error: error.message };
    }
  }

  // プリセットの保存
  async savePreset(preset) {
    const data = await this.getAllData();
    
    // 既存のプリセットを確認
    const existingIndex = data.presets.findIndex(p => p.name === preset.name);
    
    if (existingIndex >= 0) {
      // 既存のプリセットがある場合は上書き確認が必要
      return { success: false, needsConfirmation: true };
    }

    // 新規追加
    preset.id = generateUUID();
    preset.createdAt = new Date().toISOString();
    preset.updatedAt = preset.createdAt;
    
    data.presets.push(preset);
    
    const result = await this.saveData(data);
    return result;
  }

  // プリセットの上書き保存
  async overwritePreset(preset) {
    const data = await this.getAllData();
    const existingIndex = data.presets.findIndex(p => p.name === preset.name);
    
    if (existingIndex >= 0) {
      // 既存のIDを保持
      preset.id = data.presets[existingIndex].id;
      preset.createdAt = data.presets[existingIndex].createdAt;
      preset.updatedAt = new Date().toISOString();
      
      data.presets[existingIndex] = preset;
    } else {
      // 新規として追加
      preset.id = generateUUID();
      preset.createdAt = new Date().toISOString();
      preset.updatedAt = preset.createdAt;
      data.presets.push(preset);
    }
    
    const result = await this.saveData(data);
    return result;
  }

  // プリセットの取得
  async getPresets() {
    const data = await this.getAllData();
    return data.presets || [];
  }

  // プリセットの削除
  async deletePreset(presetId) {
    const data = await this.getAllData();
    data.presets = data.presets.filter(p => p.id !== presetId);
    return await this.saveData(data);
  }

  // プリセットのエクスポート
  async exportPreset(presetId) {
    const data = await this.getAllData();
    const preset = data.presets.find(p => p.id === presetId);
    
    if (!preset) {
      return { success: false, error: 'プリセットが見つかりません' };
    }

    const exportData = {
      version: '1.0',
      exportDate: new Date().toISOString(),
      preset: preset
    };

    const jsonStr = JSON.stringify(exportData, null, 2);
    const filename = `preset_${preset.name}_${formatDate(new Date()).replace(/[\s:]/g, '_')}.json`;
    
    downloadFile(jsonStr, filename);
    
    return { success: true };
  }

  // プリセットのインポート
  async importPreset(fileContent) {
    try {
      const importData = JSON.parse(fileContent);
      
      if (!importData.preset || !importData.preset.name) {
        return { success: false, error: 'プリセットデータが不正です' };
      }

      const preset = importData.preset;
      
      // IDと日時を新規生成
      delete preset.id;
      preset.createdAt = new Date().toISOString();
      preset.updatedAt = preset.createdAt;

      // 同名チェック
      const data = await this.getAllData();
      let finalName = preset.name;
      let counter = 1;
      
      while (data.presets.some(p => p.name === finalName)) {
        finalName = `${preset.name} (${counter})`;
        counter++;
      }
      
      preset.name = finalName;
      preset.id = generateUUID();
      
      data.presets.push(preset);
      
      const result = await this.saveData(data);
      return result;
    } catch (error) {
      console.error('Import error:', error);
      return { success: false, error: 'ファイルの読み込みに失敗しました' };
    }
  }

  // ログの保存
  async saveLog(log) {
    const data = await this.getAllData();
    
    log.id = generateUUID();
    log.timestamp = new Date().toISOString();
    
    data.logs.unshift(log); // 新しいログを先頭に追加
    
    // 最大ログ数の制限
    const maxLogs = data.settings.maxLogCount || 100;
    if (data.logs.length > maxLogs) {
      data.logs = data.logs.slice(0, maxLogs);
    }
    
    return await this.saveData(data);
  }

  // ログの取得
  async getLogs(limit = 10) {
    const data = await this.getAllData();
    return (data.logs || []).slice(0, limit);
  }

  // ログの削除
  async deleteLog(logId) {
    const data = await this.getAllData();
    data.logs = data.logs.filter(l => l.id !== logId);
    return await this.saveData(data);
  }

  // ログのエクスポート
  async exportLog(logId) {
    const data = await this.getAllData();
    const log = data.logs.find(l => l.id === logId);
    
    if (!log) {
      return { success: false, error: 'ログが見つかりません' };
    }

    const jsonStr = JSON.stringify(log, null, 2);
    const filename = `log_${formatDate(new Date(log.timestamp)).replace(/[\s:]/g, '_')}.json`;
    
    downloadFile(jsonStr, filename);
    
    return { success: true };
  }

  // セッションの保存
  async saveSession(session) {
    const data = await this.getAllData();
    data.currentSession = session;
    return await this.saveData(data);
  }

  // セッションの取得
  async getSession() {
    const data = await this.getAllData();
    return data.currentSession;
  }

  // セッションのクリア
  async clearSession() {
    const data = await this.getAllData();
    data.currentSession = null;
    return await this.saveData(data);
  }

  // 初回起動フラグの確認
  async isFirstRun() {
    const data = await this.getAllData();
    return data.settings.isFirstRun !== false;
  }

  // 初回起動フラグの設定
  async setFirstRunComplete() {
    const data = await this.getAllData();
    data.settings.isFirstRun = false;
    return await this.saveData(data);
  }

  // 設定の取得
  async getSettings() {
    const data = await this.getAllData();
    return data.settings;
  }

  // 設定の保存
  async saveSettings(settings) {
    const data = await this.getAllData();
    data.settings = { ...data.settings, ...settings };
    return await this.saveData(data);
  }

  // 全データのクリア
  async clearAllData() {
    return await this.saveData(this.getDefaultData());
  }

  // ストレージ使用量の取得
  async getStorageUsage() {
    try {
      const bytes = await chrome.storage.local.getBytesInUse();
      const quota = chrome.storage.local.QUOTA_BYTES || 5242880; // 5MB
      return {
        used: bytes,
        quota: quota,
        percentage: calculatePercentage(bytes, quota)
      };
    } catch (error) {
      console.error('Storage usage error:', error);
      return { used: 0, quota: 0, percentage: 0 };
    }
  }
}

// シングルトンインスタンス
const storageManager = new StorageManager();

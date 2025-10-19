# チェックボックス・ラジオボタン対応 - 修正レポート

## 修正日: 2025-10-19

## 問題

### 症状
1. チェックボックス（`<input type="checkbox">`）をクリックすると、テキスト入力ダイアログが表示される
2. テキストを空のまま設定しても、実行時にチェックボックスがクリックされない
3. ラジオボタン（`<input type="radio">`）も同様の問題

### 原因
1. `isInputElement`の判定が不十分で、`checkbox`と`radio`がテキスト入力要素として扱われていた
2. 除外リストに`'submit', 'button', 'reset'`しか含まれておらず、`'checkbox', 'radio'`が含まれていなかった
3. 実行時のアクション処理に`checkbox`/`radio`の処理が実装されていなかった

## 修正内容

### 1. content.js - 要素タイプの判定を改善

```javascript
// 修正前
const isInputElement = ['input', 'textarea'].includes(tagName) && 
                       !['submit', 'button', 'reset'].includes(element.type);

// 修正後
const elementType = element.type ? element.type.toLowerCase() : '';
const isTextInputElement = ['input', 'textarea'].includes(tagName) && 
                           !['submit', 'button', 'reset', 'checkbox', 'radio', 'file', 'image'].includes(elementType);
const isCheckboxOrRadio = tagName === 'input' && ['checkbox', 'radio'].includes(elementType);
```

**改善点:**
- `elementType`を明示的に取得
- テキスト入力要素とチェックボックス/ラジオボタンを明確に分離
- `file`, `image`タイプも除外リストに追加

### 2. チェックボックス/ラジオボタンの処理

```javascript
// チェックボックス・ラジオボタンの場合
else if (isCheckboxOrRadio) {
  // デフォルト動作を許可（クリックでチェック状態が変わる）
  // event.preventDefault()は呼ばない
  
  actionType = elementType; // 'checkbox' or 'radio'
  checkboxValue = !element.checked; // クリック後の状態を記録
  
  // デフォルトのクリック動作が実行される
}
```

**重要なポイント:**
- `event.preventDefault()`を**呼ばない**
- これにより、ブラウザのデフォルト動作（チェック状態の切り替え）が実行される
- `checkboxValue`にクリック後の状態を記録（`!element.checked`）
- `actionType`に`'checkbox'`または`'radio'`を設定

### 3. ステップデータに`checkboxValue`を追加

```javascript
const step = {
  id: Date.now() + Math.random(),
  actionType,
  selector,
  inputValue,
  selectValue,
  checkboxValue,  // 追加
  minWaitTime: 500,
  maxWaitTime: 3000,
  tagName,
  elementText: element.textContent?.substring(0, 50) || element.value || ''
};
```

### 4. executeStep関数にチェックボックス/ラジオボタン処理を追加

```javascript
else if (step.actionType === 'checkbox' || step.actionType === 'radio') {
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
```

**ロジック:**
- 現在のチェック状態（`element.checked`）と記録された状態（`step.checkboxValue`）を比較
- 異なる場合のみ`element.click()`を実行
- これにより、既にチェックされている場合は再度クリックしない（冪等性）
- 最後に`change`イベントを発火してJavaScriptのイベントリスナーを動作させる

### 5. サイドパネルでの表示

```javascript
else if (step.actionType === 'checkbox') {
  actionLabel = 'チェックボックス';
  actionDisplay = `<div class="step-details">状態: ${step.checkboxValue ? 'チェック' : 'チェック解除'}</div>`;
} else if (step.actionType === 'radio') {
  actionLabel = 'ラジオボタン';
  actionDisplay = `<div class="step-details">選択: ${step.checkboxValue ? 'ON' : 'OFF'}</div>`;
}
```

## 動作フロー

### 選択時（記録時）
1. ユーザーがチェックボックスをクリック
2. `isCheckboxOrRadio`が`true`になる
3. `event.preventDefault()`を呼ばない → ブラウザのデフォルト動作が実行される
4. チェック状態が切り替わる
5. クリック後の状態（`!element.checked`）を`checkboxValue`に記録
6. ステップリストに追加

### 実行時（再生時）
1. セレクタでチェックボックス要素を検索
2. 現在の`element.checked`と記録された`step.checkboxValue`を比較
3. 状態が異なる場合のみ`element.click()`を実行
4. `change`イベントを発火

## 例

### チェックボックスの場合

```html
<label>
  <input type="checkbox" name="interest" value="web"> Web開発
</label>
```

**記録時:**
- 初期状態: `checked = false`
- ユーザーがクリック
- クリック後の状態: `checked = true`
- `checkboxValue = true`として記録

**実行時:**
- 要素を検索
- `element.checked = false`（初期状態）
- `step.checkboxValue = true`（記録された状態）
- 異なるので`element.click()`を実行
- チェック状態になる

### ラジオボタンの場合

```html
<label>
  <input type="radio" name="gender" value="male"> 男性
</label>
```

同様の動作で、選択状態を記録・再生します。

## 修正ファイル

1. `content.js`
   - 要素タイプの判定ロジック改善
   - チェックボックス/ラジオボタンの処理追加
   - `executeStep`関数にチェックボックス/ラジオボタン処理を追加

2. `scripts/sidepanel.js`
   - `createStepItem`関数でチェックボックス/ラジオボタン表示対応

## テスト手順

### チェックボックスのテスト
1. チェックボックスがあるページを開く
2. 要素選択モードでチェックボックスをクリック
3. テキスト入力ダイアログが表示されない（デフォルト動作が実行される）
4. チェックボックスがチェックされる
5. ステップリストに「[チェックボックス] 状態: チェック」と表示される
6. テスト実行でチェックボックスが正しくチェックされる

### ラジオボタンのテスト
1. ラジオボタングループがあるページを開く
2. 要素選択モードでラジオボタンをクリック
3. ラジオボタンが選択される
4. ステップリストに「[ラジオボタン] 選択: ON」と表示される
5. テスト実行でラジオボタンが正しく選択される

## 効果

- チェックボックスとラジオボタンが正しく動作する
- テキスト入力ダイアログが誤って表示されなくなる
- 選択時にチェック状態が即座に反映される
- 実行時に正しくチェック状態が再現される
- changeイベントが発火するため、JavaScriptのイベントリスナーも動作する

## その他の対応済み入力タイプ

除外リストに以下も追加：
- `file`: ファイル選択
- `image`: 画像ボタン

これらはクリック動作として扱われます。

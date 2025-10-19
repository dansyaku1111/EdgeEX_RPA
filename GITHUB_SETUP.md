# GitHubへのプッシュ手順

## ステップ1: GitHubでリポジトリを作成

1. https://github.com にアクセスしてログイン
2. 右上の「+」アイコンをクリック → 「New repository」を選択
3. 以下の情報を入力：
   - **Repository name**: `EdgeSimpleRPA` (または任意の名前)
   - **Description**: `Edge/Chrome対応のシンプルRPA自動化ツール - Web操作の記録と再生`
   - **Public/Private**: お好みで選択
   - **Initialize this repository with**: ☐ 何もチェックしない（すでにローカルにリポジトリがあるため）
4. 「Create repository」ボタンをクリック

## ステップ2: ローカルリポジトリをGitHubにプッシュ

作成されたリポジトリのページに表示される以下のコマンドを実行してください：

```powershell
cd C:\EdgeSimpleRPA

# リモートリポジトリを追加（URLは実際のものに置き換えてください）
git remote add origin https://github.com/YOUR_USERNAME/EdgeSimpleRPA.git

# デフォルトブランチ名をmainに変更（オプション、最近のGitHubの標準はmain）
git branch -M main

# プッシュ
git push -u origin main
```

**注意**: `YOUR_USERNAME` を実際のGitHubユーザー名に置き換えてください。

## ステップ3: 認証

初回プッシュ時に認証が求められます：

### 方法1: Personal Access Token（推奨）
1. GitHub > Settings > Developer settings > Personal access tokens > Tokens (classic)
2. 「Generate new token」をクリック
3. 「repo」にチェックを入れる
4. トークンを生成してコピー
5. プッシュ時にパスワードの代わりにこのトークンを使用

### 方法2: GitHub Desktop（簡単）
1. https://desktop.github.com/ からGitHub Desktopをダウンロード
2. インストールしてGitHubアカウントでログイン
3. 「Add Local Repository」から `C:\EdgeSimpleRPA` を選択
4. 「Publish repository」をクリック

## 実行するコマンド（まとめ）

以下のコマンドを順番に実行してください（YOUR_USERNAMEは置き換え）：

```powershell
cd C:\EdgeSimpleRPA
git remote add origin https://github.com/YOUR_USERNAME/EdgeSimpleRPA.git
git branch -M main
git push -u origin main
```

## トラブルシューティング

### エラー: "remote origin already exists"
```powershell
git remote remove origin
git remote add origin https://github.com/YOUR_USERNAME/EdgeSimpleRPA.git
```

### エラー: 認証エラー
Personal Access Tokenを使用してください（上記の方法1参照）

### エラー: "refusing to merge unrelated histories"
```powershell
git pull origin main --allow-unrelated-histories
git push -u origin main
```

## 完了後の確認

GitHubのリポジトリページを開いて、以下のファイルが表示されていることを確認してください：
- README.md
- manifest.json
- background.js
- content.js
- sidepanel.html
- scripts/
- styles/
- icons/

## 今後の更新方法

ファイルを変更した後：

```powershell
cd C:\EdgeSimpleRPA
git add .
git commit -m "変更内容の説明"
git push
```

---

**現在の状態**: ローカルリポジトリは作成済み、初回コミット完了
**次のステップ**: 上記の手順でGitHubリポジトリを作成してプッシュしてください

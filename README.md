# Claude Code Input Popup (macOS)

Claude Code のターミナル入力は、ターミナルによってカット＆ペーストやテキスト選択が不便なことがあります。このツールは Claude が応答を終えるたびに **独立したテキスト入力ウィンドウ** をポップアップ表示し、そこで編集したメッセージをターミナルに自動入力します。

- ✅ 複数行入力（リサイズ可）
- ✅ Cmd+C / Cmd+V / Cmd+X / Cmd+A / Cmd+Z がちゃんと効く
- ✅ ⌘+Enter で送信、Enter で改行、Esc でキャンセル
- ✅ 日本語・絵文字 OK
- ✅ Raycast 等のクリップボード履歴マネージャを汚染しない（`org.nspasteboard.TransientType` マーカー使用）
- ✅ 追加インストール不要（macOS 標準の `osascript` / JXA のみ）
- ✅ ポップアップがフォーカスを失ったら、入力途中の下書きをターミナルへ自動的にペースト（送信はしないので、そのまま編集続行できる）

## 仕組み

Claude Code の `Stop` / `SessionStart` フックで osascript (JXA) を起動 → カスタム NSPanel を表示 → 送信時は NSPasteboard に transient マーカー付きで書き込み → ターミナルをアクティベートして Cmd+V + Return を送る。ペースト完了後にクリップボードを元に戻す。

`SessionStart` フックも登録しておくと、セッション開始直後（`claude` 起動時・`--resume`・`/clear` 後）にもポップアップが出るので、最初のメッセージもポップアップ経由で入力できます。

## 前提

- macOS
- Claude Code CLI
- ターミナルアプリ（デフォルトは Warp、他のターミナルでも可）

## インストール

### 1. スクリプトを配置

```bash
cp claude-input-dialog.js ~/.claude/
```

### 2. ターミナルアプリを設定（Warp 以外を使う場合）

`~/.claude/claude-input-dialog.js` の先頭を編集:

```javascript
const TERMINAL_APP = "Warp";       // そのまま
// const TERMINAL_APP = "Terminal"; // macOS 標準 Terminal
// const TERMINAL_APP = "iTerm";    // iTerm2
// const TERMINAL_APP = "Ghostty";  // Ghostty
```

### 3. Claude Code のフックを設定

`~/.claude/settings.json` の `hooks.Stop` / `hooks.SessionStart` に以下を追加（既存のフックがあれば各 `hooks` 配列に追記）:

```json
{
  "hooks": {
    "Stop": [
      {
        "matcher": "",
        "hooks": [
          {
            "type": "command",
            "command": "osascript -l JavaScript ~/.claude/claude-input-dialog.js"
          }
        ]
      }
    ],
    "SessionStart": [
      {
        "matcher": "startup|resume|clear",
        "hooks": [
          {
            "type": "command",
            "command": "osascript -l JavaScript ~/.claude/claude-input-dialog.js"
          }
        ]
      }
    ]
  }
}
```

`SessionStart` は任意です。不要なら省略しても `Stop` だけで動作します。

参考: `settings-snippet.json` を参照。

### 4. アクセシビリティ許可を付与

初回実行時、macOS が「System Events を介したキーストローク送信」の許可を求めるはず。**システム設定 → プライバシーとセキュリティ → アクセシビリティ** で以下を許可:

- ターミナルアプリ（例: Warp）
- 必要に応じて `osascript`

## 使い方

Claude が応答を終えるたびにポップアップが出ます。メッセージを入力して ⌘+Enter で送信。

| キー | 動作 |
|---|---|
| Enter | 改行 |
| ⌘ + Enter | 送信 |
| Esc / キャンセルボタン | 閉じる（何もしない）|
| ⌘ + C / V / X / A / Z | コピー/ペースト/カット/全選択/アンドゥ |

## 既知の制約

- **Shift+Enter で送信**はできません。JXA の `NSEvent` ブロック返り値で `-[JSValue type]` エラーが起きるため、ローカルイベントモニター経由の実装が困難です。代わりに ⌘+Enter を採用しています（Slack/Messages/Mail Compose と同じ Mac 標準パターン）。
- **画像・ファイル添付**はこのポップアップからは送れません。ポップアップをキャンセル（別ウィンドウをクリックするか Esc）してから、ターミナルに直接ペーストしてください。
- **クリップボードの非テキスト内容**（画像・ファイルなど）は送信後に復元できません（テキストのみ復元）。
- Electron ベースのターミナル（Warp 等）で CGEvent 直接注入を試すと失敗するため、確実な System Events + クリップボード経由にしています。

## カスタマイズ

- ウィンドウサイズ: `W`, `H` 定数
- 送信キー: `submit.keyEquivalent` / `keyEquivalentModifierMask`
- フォントサイズ: `tv.font`
- ウィンドウタイトル: `win.title`

## ファイル

- `claude-input-dialog.js` — 入力ウィンドウの JXA スクリプト
- `settings-snippet.json` — `~/.claude/settings.json` に追加するフック設定のサンプル

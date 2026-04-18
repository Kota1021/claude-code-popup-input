# Claude Code Input Popup (macOS)

Claude Code のターミナル入力は、ターミナルによってカット＆ペーストやテキスト選択が不便なことがあります。このツールは Claude が応答を終えるたびに **独立したテキスト入力ウィンドウ** をポップアップ表示し、そこで編集したメッセージをターミナルに自動入力します。

- ✅ 複数行入力（リサイズ可）
- ✅ Cmd+C / Cmd+V / Cmd+X / Cmd+A / Cmd+Z がちゃんと効く
- ✅ ⌘+Enter で送信、Enter で改行、Esc でキャンセル
- ✅ 日本語・絵文字 OK
- ✅ Raycast 等のクリップボード履歴マネージャを汚染しない（`org.nspasteboard.TransientType` マーカー使用）
- ✅ 追加インストール不要（macOS 標準の `osascript` / JXA のみ）
- ✅ **floating panel として常に最前面表示**（Safari・Warp など他アプリの上に浮き、アプリを切り替えても消えない）
- ✅ **ポップアップ → ターミナルへ直接フォーカスを移すと下書きをそのまま転送**（Return は送らないのでターミナルで続けて編集できる）

## 仕組み

Claude Code の `Stop` / `SessionStart` フックで osascript (JXA) を起動 → カスタム NSPanel を表示 → 送信時は NSPasteboard に transient マーカー付きで書き込み → ターミナルをアクティベートして Cmd+V + Return を送る。ペースト完了後にクリップボードを元に戻す。

`SessionStart` フックも登録しておくと、セッション開始直後（`claude` 起動時・`--resume`・`/clear` 後）にもポップアップが出るので、最初のメッセージもポップアップ経由で入力できます。

ポップアップは `NSWindowStyleMaskNonactivatingPanel` + `NSStatusWindowLevel` + `hidesOnDeactivate=false` + `collectionBehavior=canJoinAllSpaces|fullScreenAuxiliary` の組み合わせで実装されています。これによりアプリを切り替えてもパネル自体が隠されず、他アプリの上に浮き続けます。ポップアップ → ターミナルの直接遷移は `windowDidResignKey:` で検出しており、間接遷移（Safari→ターミナル）は既に非キー状態なので発火しません。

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
| ⌘ + Enter | 送信（ターミナルにペースト + Return）|
| Esc / キャンセルボタン | 閉じる（何もしない、下書きは破棄）|
| ⌘ + C / V / X / A / Z | コピー/ペースト/カット/全選択/アンドゥ |

### フォーカス遷移時のふるまい

ポップアップは floating panel として常に最前面に表示されます。フォーカスの動きに応じて以下のように挙動します。

| 遷移 | 挙動 |
|---|---|
| ポップアップ → ターミナル（直接クリック）| 下書きをターミナルへペースト（**Return は送らない**）、ポップアップは閉じる |
| ポップアップ → Safari 等、ターミナル以外 | ポップアップは最前面に浮いたまま残る（Safari 等の上に常時可視）|
| Safari 等 → ターミナル（ポップアップは既に非フォーカス）| 何もしない。**ペーストされない**（直接遷移ではないため）|
| Safari 等 → ポップアップに戻る | 普通にそのまま編集続行 |

要点：**「ポップアップから直接ターミナルへ」の 1 ステップ遷移でのみ下書き転送が発動**します。他アプリを経由した場合はノーカウントで、ポップアップは生きたまま最前面に残ります。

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

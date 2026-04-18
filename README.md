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

---

## ⚡ このREADMEをまるっとClaudeに投げるだけでセットアップ

このREADMEを丸ごとコピーして Claude Code に貼り付け、次のように頼んでください：

> このREADMEの内容どおりにセットアップして。使うターミナルは Warp（または Terminal / iTerm / Ghostty）。

Claude は以下を自動で行います：

1. `~/.claude/claude-input-dialog.js` を下の **「claude-input-dialog.js の全文」** からそのまま書き込む（`TERMINAL_APP` をユーザー指定のターミナルに置換）
2. `~/.claude/settings.json` の `hooks.Stop` / `hooks.SessionStart` に下の **「settings.json に追加するフック」** をマージする（**既存フックは壊さない**。既に同じ command があればスキップ）
3. アクセシビリティ許可が必要な旨を案内する

ファイルが既に存在する場合は、差分を示してから上書き確認してください。

---

## 仕組み

Claude Code の `Stop` / `SessionStart` フックで osascript (JXA) を起動 → カスタム NSPanel を表示 → 送信時は NSPasteboard に transient マーカー付きで書き込み → ターミナルをアクティベートして Cmd+V + Return を送る。ペースト完了後にクリップボードを元に戻す。

`SessionStart` フックも登録しておくと、セッション開始直後（`claude` 起動時・`--resume`・`/clear` 後）にもポップアップが出るので、最初のメッセージもポップアップ経由で入力できます。

ポップアップは `NSWindowStyleMaskNonactivatingPanel` + `NSStatusWindowLevel` + `hidesOnDeactivate=false` + `collectionBehavior=canJoinAllSpaces|fullScreenAuxiliary` の組み合わせで実装されています。これによりアプリを切り替えてもパネル自体が隠されず、他アプリの上に浮き続けます。ポップアップ → ターミナルの直接遷移は `windowDidResignKey:` で検出しており、間接遷移（Safari→ターミナル）は既に非キー状態なので発火しません。

## 前提

- macOS
- Claude Code CLI
- ターミナルアプリ（デフォルトは Warp、他のターミナルでも可）

## 手動インストール

自分で設定したい場合の手順です（Claude に丸投げする場合は上の ⚡ セクションを参照）。

### 1. スクリプトを配置

下の **「claude-input-dialog.js の全文」** をコピーして `~/.claude/claude-input-dialog.js` として保存。

もしくはリポジトリから：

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

`~/.claude/settings.json` の `hooks.Stop` / `hooks.SessionStart` に下の **「settings.json に追加するフック」** の内容をマージ。`SessionStart` は任意です（不要なら `Stop` だけで動作）。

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

---

## 📄 claude-input-dialog.js の全文

`~/.claude/claude-input-dialog.js` として保存する内容。必要に応じて先頭の `TERMINAL_APP` を変更してください。

```javascript
// Claude Code input popup dialog (run via osascript -l JavaScript on a Stop hook).
//
// - Enter: newline
// - Cmd+Enter: submit
// - Esc: cancel
// - Cmd+C/V/X/A/Z: via Edit menu
// Injects text into the target terminal via pasteboard with a transient marker
// so well-behaved clipboard managers (Raycast, etc.) do not record it.
//
// Customize TERMINAL_APP for your terminal: "Warp", "Terminal", "iTerm", ...
const TERMINAL_APP = "Warp";

ObjC.import('Cocoa');

const app = Application.currentApplication();
app.includeStandardAdditions = true;

const TRANSIENT = "org.nspasteboard.TransientType";
const RETURN_KEY = 36;
const CODE_SUBMIT = 1000;
const CODE_CANCEL = 0;
const CODE_PASTE_ONLY = 2000;

const nsApp = $.NSApplication.sharedApplication;

let modalEnded = false;
function endModal(code) {
    if (modalEnded) return;
    modalEnded = true;
    nsApp.stopModalWithCode(code);
}

if (!$.ClaudeCtrl) {
    ObjC.registerSubclass({
        name: "ClaudeCtrl",
        methods: {
            "submit:": {
                types: ["void", ["id"]],
                implementation: function () { endModal(CODE_SUBMIT); }
            },
            "cancel:": {
                types: ["void", ["id"]],
                implementation: function () { endModal(CODE_CANCEL); }
            },
            "textView:doCommandBySelector:": {
                types: ["bool", ["id", "SEL"]],
                implementation: function (tv, sel) {
                    const name = ObjC.unwrap($.NSStringFromSelector(sel));
                    if (name === "cancelOperation:") {
                        endModal(CODE_CANCEL);
                        return true;
                    }
                    return false;
                }
            },
            "windowDidResignKey:": {
                // Only triggers on the DIRECT popup→other transition (since
                // an already-non-key window doesn't fire this again). After a
                // short delay to let the app-switch settle, check frontmost:
                // if the user went to the terminal, transfer the draft; any
                // other destination leaves the popup alive.
                types: ["void", ["id"]],
                implementation: function () {
                    delay(0.15);
                    let name = null;
                    try {
                        name = ObjC.unwrap($.NSWorkspace.sharedWorkspace.frontmostApplication.localizedName);
                    } catch (e) { /* nil frontmost */ }
                    if (name === TERMINAL_APP) endModal(CODE_PASTE_ONLY);
                }
            }
        }
    });
}

function setupEditMenu() {
    const mainMenu = $.NSMenu.alloc.init;
    const editItem = $.NSMenuItem.alloc.init;
    const editMenu = $.NSMenu.alloc.initWithTitle("Edit");

    editMenu.addItemWithTitleActionKeyEquivalent("Undo", "undo:", "z");
    editMenu.addItem($.NSMenuItem.separatorItem);
    editMenu.addItemWithTitleActionKeyEquivalent("Cut", "cut:", "x");
    editMenu.addItemWithTitleActionKeyEquivalent("Copy", "copy:", "c");
    editMenu.addItemWithTitleActionKeyEquivalent("Paste", "paste:", "v");
    editMenu.addItemWithTitleActionKeyEquivalent("Select All", "selectAll:", "a");

    editItem.submenu = editMenu;
    mainMenu.addItem(editItem);
    nsApp.mainMenu = mainMenu;
}

function promptForInput() {
    setupEditMenu();
    modalEnded = false;
    const ctrl = $.ClaudeCtrl.alloc.init;

    const W = 520, H = 240;
    // titled | closable | resizable | nonactivatingPanel (so the panel
    // behaves like a floating tool palette and stays visible across
    // app activations, instead of disappearing when another app is
    // clicked).
    const style = 1 | 2 | 8 | (1 << 7);
    const win = $.NSPanel.alloc.initWithContentRectStyleMaskBackingDefer(
        $.NSMakeRect(0, 0, W, H), style, 2, false
    );
    win.title = "Claude へのメッセージ";
    win.releasedWhenClosed = false;
    win.center;
    // NSPanel.hidesOnDeactivate defaults to true — that's why the popup
    // was disappearing (not just layering behind) when the user clicked
    // another app. Keep it visible instead.
    win.setHidesOnDeactivate(false);
    // Float above other apps' normal windows so the popup stays visible
    // while the user references the terminal or another app behind it.
    win.setLevel(25); // NSStatusWindowLevel
    win.setCollectionBehavior(1 | 256); // canJoinAllSpaces | fullScreenAuxiliary

    const content = win.contentView;

    const scroll = $.NSScrollView.alloc.initWithFrame($.NSMakeRect(16, 60, W - 32, H - 76));
    scroll.hasVerticalScroller = true;
    scroll.borderType = 2;
    scroll.autoresizingMask = 2 | 16;

    const tv = $.NSTextView.alloc.initWithFrame($.NSMakeRect(0, 0, W - 32, H - 76));
    tv.richText = false;
    tv.font = $.NSFont.systemFontOfSize(13);
    tv.automaticQuoteSubstitutionEnabled = false;
    tv.automaticDashSubstitutionEnabled = false;
    tv.automaticTextReplacementEnabled = false;
    tv.automaticSpellingCorrectionEnabled = false;
    tv.allowsUndo = true;
    tv.delegate = ctrl;
    scroll.documentView = tv;
    content.addSubview(scroll);

    const submit = $.NSButton.buttonWithTitleTargetAction("送信", ctrl, "submit:");
    submit.bezelStyle = 1;
    submit.keyEquivalent = "\r";
    submit.keyEquivalentModifierMask = 1 << 20; // Command
    submit.sizeToFit;
    const sw = submit.frame.size.width;
    submit.setFrameOrigin($.NSMakePoint(W - 16 - sw, 14));
    submit.autoresizingMask = 1 | 32;
    content.addSubview(submit);

    const cancel = $.NSButton.buttonWithTitleTargetAction("キャンセル", ctrl, "cancel:");
    cancel.bezelStyle = 1;
    cancel.keyEquivalent = String.fromCharCode(27);
    cancel.sizeToFit;
    const cw = cancel.frame.size.width;
    cancel.setFrameOrigin($.NSMakePoint(W - 24 - sw - cw, 14));
    cancel.autoresizingMask = 1 | 32;
    content.addSubview(cancel);

    const hint = $.NSTextField.labelWithString("⌘ + Enter で送信 / Enter で改行 / Esc でキャンセル");
    hint.font = $.NSFont.systemFontOfSize(11);
    hint.textColor = $.NSColor.secondaryLabelColor;
    hint.frame = $.NSMakeRect(16, 20, 320, 18);
    hint.autoresizingMask = 32;
    content.addSubview(hint);

    const imgHint = $.NSTextField.labelWithString("画像・ファイル添付はターミナルへ直接ペーストしてください");
    imgHint.font = $.NSFont.systemFontOfSize(11);
    imgHint.textColor = $.NSColor.secondaryLabelColor;
    imgHint.frame = $.NSMakeRect(16, 40, 340, 18);
    imgHint.autoresizingMask = 32;
    content.addSubview(imgHint);

    win.initialFirstResponder = tv;

    nsApp.setActivationPolicy(0);
    nsApp.activateIgnoringOtherApps(true);
    win.makeKeyAndOrderFront(null);
    win.delegate = ctrl;

    const code = Number(nsApp.runModalForWindow(win));
    win.orderOut(null);

    const text = ObjC.unwrap(tv.string) || "";
    if (code === CODE_SUBMIT) return { text, submit: true };
    if (code === CODE_PASTE_ONLY && text.length > 0) return { text, submit: false };
    return null;
}

function pasteIntoTerminal(text, submit) {
    const pb = $.NSPasteboard.generalPasteboard;

    const saved = ObjC.unwrap(pb.stringForType($.NSPasteboardTypeString));
    const hadText = saved !== null && saved !== undefined;

    pb.clearContents;
    pb.setStringForType(text, $.NSPasteboardTypeString);
    pb.setStringForType("", TRANSIENT);

    nsApp.hide(nsApp);
    Application(TERMINAL_APP).activate();
    delay(0.5);

    const se = Application("System Events");
    se.keystroke("v", { using: "command down" });
    if (submit) se.keyCode(RETURN_KEY);

    delay(0.2);

    pb.clearContents;
    if (hadText) pb.setStringForType(saved, $.NSPasteboardTypeString);
    pb.setStringForType("", TRANSIENT);
}

function run() {
    const result = promptForInput();
    if (result) pasteIntoTerminal(result.text, result.submit);
}
```

---

## 📄 settings.json に追加するフック

`~/.claude/settings.json` の `hooks` にマージする内容。既に `hooks.Stop` / `hooks.SessionStart` があれば、それぞれの配列に項目を追加してください（上書きしない）。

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

---

## ファイル

- `claude-input-dialog.js` — 入力ウィンドウの JXA スクリプト（上記「全文」と同じ）
- `settings-snippet.json` — `~/.claude/settings.json` に追加するフック設定のサンプル（上記 JSON と同じ）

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

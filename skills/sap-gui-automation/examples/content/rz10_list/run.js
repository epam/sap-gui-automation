// rz10_list\run.js - transaction RZ10. Parameters: config.js in this folder.
var fso = new ActiveXObject("Scripting.FileSystemObject");
var ARG = WScript.Arguments.Named;   // /config:<file> /lib:<dir> /capture:<dir>, given by the runner
var CONFIG;
var cfgPath = ARG.Exists("config") ? ARG.Item("config") : fso.GetParentFolderName(WScript.ScriptFullName) + "\\config.js";
var cfgFile = fso.OpenTextFile(cfgPath, 1);
eval(cfgFile.ReadAll());
cfgFile.Close();

var application = GetObject("SAPGUI").GetScriptingEngine;
var connection = application.Children(CONFIG.CONNECTION_INDEX);
var session = connection.Children(CONFIG.SESSION_INDEX);

// ==== SCREEN-CAPTURE BEGIN (optional: delete this block and every line ending with // [CAPTURE]) ====
// captureScreen(label) saves a screenshot + screen dump; the work is done by lib\screen_capture.js.
// A failing capture never stops the script and never opens a pop-up (the message is printed only under cscript).
var SC = null;
var CAPTURE_STEP = 0;
function captureScreen(label) {
    try {
        if (SC === null) {
            if (!ARG.Exists("lib")) { throw new Error("no /lib:<engine lib folder> given"); }
            var libFile = fso.OpenTextFile(ARG.Item("lib") + "\\screen_capture.js", 1);
            eval(libFile.ReadAll());
            libFile.Close();
        }
        CAPTURE_STEP++;
        SC.captureStep(session, WScript.ScriptFullName, CAPTURE_STEP, label, ARG.Exists("capture") ? ARG.Item("capture") : "");
    } catch (e) {
        if (/cscript\.exe$/i.test(WScript.FullName)) { WScript.Echo("captureScreen failed: " + e.message); }
    }
}
// ==== SCREEN-CAPTURE END ====

// ==== EXPORT BEGIN (optional: delete this block when the step passes no values to a later step) ====
// exportValues("NAME", [values]) writes export_NAME.txt (one value per line, ASCII) into this step's output folder. A later step takes it
// with { step: "<later>", input: { KEY: "<this step>.NAME" } } in scenario.js. Write only what the later step needs, already filtered.
function exportValues(name, values) {
    if (!ARG.Exists("capture")) { throw new Error("no /capture:<folder> given"); }
    var out = fso.CreateTextFile(ARG.Item("capture") + "\\export_" + name + ".txt", true, false);
    for (var n = 0; n < values.length; n++) { out.WriteLine(values[n]); }
    out.Close();
}
// ==== EXPORT END ====


session.findById("wnd[0]").maximize();
// An empty TRANSACTION marks a continuation step: it starts on the screen the previous step left and does not open a transaction.
if (CONFIG.TRANSACTION !== "") {
    session.findById("wnd[0]/tbar[0]/okcd").text = CONFIG.TRANSACTION;
    session.findById("wnd[0]").sendVKey(0);
}
session.findById("wnd[0]").sendVKey(4);

// The F4 hit list is a classic list: profile name in column 1, profile type in column 26, data from row 3. Its title says how many entries
// it has; a label that is not there (a longer list than the window) stops the script with an error instead of exporting a part of the list.
var hits = /(\d+)\s+Entries/.exec(session.findById("wnd[1]").text);
if (!hits) { throw new Error("the hit list title has no entry count: " + session.findById("wnd[1]").text); }
var keep = [];
for (var row = 3; row < 3 + parseInt(hits[1], 10); row++) {
    var profile = session.findById("wnd[1]/usr/lbl[1," + row + "]").text.replace(/\s+$/, "");
    var type = session.findById("wnd[1]/usr/lbl[26," + row + "]").text.replace(/\s+$/, "");
    var typeOk = false;
    for (var t = 0; t < CONFIG.PROFILE_TYPES.length; t++) { if (CONFIG.PROFILE_TYPES[t] === type) { typeOk = true; } }
    var skipped = CONFIG.PROFILE_SKIP !== "" && new RegExp(CONFIG.PROFILE_SKIP).test(profile);
    if (typeOk && !skipped) { keep.push(profile); }
}
exportValues("PROFILES", keep);
captureScreen("before sendVKey 12 hit list"); // [CAPTURE]
session.findById("wnd[1]").sendVKey(12);

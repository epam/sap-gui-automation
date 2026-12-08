// {{NAME}}\run.js - transaction {{TCODE}}. Parameters: config.js in this folder.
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
{{RECORDED_STEPS}}

// Optional - do the recorded actions once per value of an input list: scenario.js gives { step: "<this step>", input: { PROFILES: "<earlier step>.NAME" } },
// config.js declares PROFILES: [], and the script gets it as the array CONFIG.PROFILES. Only a bounded loop over that finite list;
// no while loop, no list that grows inside the loop. What a failing value does to the rest of the list (stop, or record it and go on) is decided with the user: reference\scenarios-and-checks.md, "Failure policy".
//   for (var item = 0; item < CONFIG.PROFILES.length; item++) {
//       var profile = CONFIG.PROFILES[item];
//       ... the recorded actions, with profile where the recording had the typed value ...
//       captureScreen("done " + profile);   // [CAPTURE]
//   }

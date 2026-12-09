// se80\run.js - transaction se80 (Object Navigator), worklist of inactive objects (read-only). Parameters: config.js in this folder.
// Prerequisite: SE80 Utilities > Settings > "Browser-Based Input Fields" is on for the user who runs this script. This step never changes it: when the setting is off the
// worklist control does not exist, the step stops after opening SE80 and the post-check (check.js) fails with the explanation.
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

session.findById("wnd[0]").maximize();
session.findById("wnd[0]/tbar[0]/okcd").text = CONFIG.TRANSACTION;
session.findById("wnd[0]").sendVKey(0);
var browserInput = null;
try { browserInput = session.findById("wnd[0]/shellcont/shell/shellcont[1]/shell/shellcont[0]/shell/shellcont[1]/shell"); } catch (e) { browserInput = null; }
if (browserInput !== null) {
    browserInput.sapEvent("", "sapbu_cl=&sapse_cl=&sapin_cl=A1F1I2NAME:TYPE_NAME sapENTER&A1F1S1=" + CONFIG.WORKLIST_TYPE + "&A1F1I2=" + CONFIG.OBJECT_FILTER + "&A1F1S4=WA", "SAPEVENT:A1F1");
    captureScreen("before pressButton EXPAND_ALL"); // [CAPTURE]
    session.findById("wnd[0]/shellcont/shell/shellcont[1]/shell/shellcont[1]/shell").pressButton("EXPAND_ALL");
}

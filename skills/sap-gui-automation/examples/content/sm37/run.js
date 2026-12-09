// sm37\run.js - transaction sm37. Parameters: config.js in this folder.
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
session.findById("wnd[0]/usr/txtBTCH2170-JOBNAME").text = CONFIG.JOB_NAME;
session.findById("wnd[0]/usr/txtBTCH2170-USERNAME").text = CONFIG.USER_NAME;
session.findById("wnd[0]/usr/chkBTCH2170-PRELIM").selected = true;
session.findById("wnd[0]/usr/chkBTCH2170-SCHEDUL").selected = true;
session.findById("wnd[0]/usr/chkBTCH2170-READY").selected = true;
session.findById("wnd[0]/usr/chkBTCH2170-RUNNING").selected = true;
session.findById("wnd[0]/usr/chkBTCH2170-FINISHED").selected = true;
session.findById("wnd[0]/usr/chkBTCH2170-ABORTED").selected = true;
session.findById("wnd[0]/usr/ctxtBTCH2170-FROM_DATE").text = CONFIG.JOB_DATE_FROM;
session.findById("wnd[0]/usr/ctxtBTCH2170-TO_DATE").text = CONFIG.JOB_DATE_TO;
captureScreen("before sendVKey 8"); // [CAPTURE]
session.findById("wnd[0]").sendVKey(8);

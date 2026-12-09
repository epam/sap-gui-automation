// dbacockpit\run.js - transaction dbacockpit (read-only): DBA Cockpit navigation tree, task 9003, then the object categories of the result tree are expanded. Parameters: config.js in this folder.
// Built from recordings\system_info_and_dba_cockpit.js (the tree keys are the recorded, space-padded node keys).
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
captureScreen("DBA Cockpit start screen"); // [CAPTURE]
session.findById("wnd[0]/shellcont[1]/shell/shellcont[1]/shell").expandNode(CONFIG.NAV_PARENT_KEY);
session.findById("wnd[0]/shellcont[1]/shell/shellcont[1]/shell").selectItem(CONFIG.NAV_TASK_KEY, "Task");
session.findById("wnd[0]/shellcont[1]/shell/shellcont[1]/shell").doubleClickItem(CONFIG.NAV_TASK_KEY, "Task");
captureScreen("task opened"); // [CAPTURE]
var resultTree = session.findById("wnd[0]/usr/cntlDMTICTRL/shellcont/shell");
var roots = ["DD_OBJECTS", "DC_OBJECTS", "DF_OBJECTS", "DO_OBJECTS"];
var n, keys;
for (n = 0; n < roots.length; n++) {
    try { resultTree.expandNode(roots[n]); } catch (e) { }
}
// every category below the four result groups (views, tables, indexes ...): expand it so the objects are in the dump; a node without children is skipped
keys = resultTree.GetAllNodeKeys();
for (n = 0; n < keys.Count; n++) {
    try { resultTree.expandNode(keys.Item(n)); } catch (e) { }
}

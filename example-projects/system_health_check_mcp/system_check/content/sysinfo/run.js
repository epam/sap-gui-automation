// sysinfo\run.js - System > Status (read-only): captures system and component version, kernel and database library details as evidence. Parameters: config.js in this folder.
// Built from recordings\system_info_and_dba_cockpit.js; the System > Status menu entry is found by its text because its position differs per screen.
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
function findMenu(parent, pattern) {
    var i, item;
    for (i = 0; i < parent.Children.Count; i++) {
        item = parent.Children.Item(i);
        if (pattern.test(item.Text)) { return item; }
    }
    return null;
}
session.findById("wnd[0]").maximize();
session.findById("wnd[0]/tbar[0]/okcd").text = CONFIG.TRANSACTION;
session.findById("wnd[0]").sendVKey(0);
var systemMenu = findMenu(session.findById("wnd[0]/mbar"), new RegExp("^" + CONFIG.SYSTEM_MENU_TEXT, "i"));
if (systemMenu === null) { throw new Error("menu '" + CONFIG.SYSTEM_MENU_TEXT + "' not found in the menu bar"); }
var statusItem = findMenu(systemMenu, new RegExp("^" + CONFIG.STATUS_ITEM_TEXT, "i"));
if (statusItem === null) { throw new Error("menu entry '" + CONFIG.STATUS_ITEM_TEXT + "' not found under the menu '" + CONFIG.SYSTEM_MENU_TEXT + "'"); }
statusItem.select();
captureScreen("system status"); // [CAPTURE]
session.findById("wnd[1]/usr/btnPRELINFO").press();
// The component grid is longer than the window: scroll it page by page and capture every page, so the screenshots show all components (the dump reads the whole grid anyway).
var compGrid = session.findById("wnd[2]/usr/tabsVERSDETAILS/tabpCOMP_VERS/ssubDETAIL_SUBSCREEN:SAPLOCS_UI_CONTROLS:0301/cntlSCV_CU_CONTROL/shellcont/shell");
var pageRows = Math.max(1, compGrid.VisibleRowCount);
var firstRow, pageNo = 0;
for (firstRow = 0; firstRow < compGrid.RowCount; firstRow += pageRows) {
    pageNo++;
    compGrid.firstVisibleRow = firstRow;
    captureScreen("software component versions page " + pageNo + " (rows " + (firstRow + 1) + " to " + Math.min(firstRow + pageRows, compGrid.RowCount) + " of " + compGrid.RowCount + ")"); // [CAPTURE]
}
session.findById("wnd[2]/usr/tabsVERSDETAILS/tabpPROD_VERS").select();
captureScreen("product versions"); // [CAPTURE]
session.findById("wnd[2]/tbar[0]/btn[0]").press();
session.findById("wnd[1]/tbar[0]/btn[17]").press();
captureScreen("kernel information"); // [CAPTURE]
session.findById("wnd[2]/tbar[0]/btn[0]").press();
session.findById("wnd[1]").close();

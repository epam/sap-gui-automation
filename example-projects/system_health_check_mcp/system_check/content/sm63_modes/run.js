// sm63_modes\run.js - transaction sm63 (operation mode timetable, display; read-only). Reads the operation mode name of every time slot and reports a FINDING (message
// "FINDING: ...", exit code 1) when the mode changes during the day or the slots cannot be read completely; the report shows that as a failed check. Parameters: config.js in this folder.
// Built from recordings\sm63.js. Why the comparison is here and not in a check.js: a check can only use a value that an EARLIER step exported, and the reference (the first slot)
// is read on this very screen.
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
// ==== EXPORT BEGIN (optional: delete this block when the step passes no values to a later step) ====
// exportValues("NAME", [values]) writes export_NAME.txt (one value per line, ASCII) into this step's output folder; the report reads ACTIVE_MODE from it.
function exportValues(name, values) {
    if (!ARG.Exists("capture")) { throw new Error("no /capture:<folder> given"); }
    var out = fso.CreateTextFile(ARG.Item("capture") + "\\export_" + name + ".txt", true, false);
    for (var n = 0; n < values.length; n++) { out.WriteLine(values[n]); }
    out.Close();
}
// ==== EXPORT END ====
function finding(message) {
    WScript.Echo("FINDING: " + message);
    WScript.Quit(1);
}
session.findById("wnd[0]").maximize();
session.findById("wnd[0]/tbar[0]/okcd").text = CONFIG.TRANSACTION;
session.findById("wnd[0]").sendVKey(0);
session.findById("wnd[0]/usr/btnANZEIGEN").press();
// The mode names are the labels of column 25 (lbl[25,<row>]); the title above them is in row 1, the first slot in row 3.
// The labels are addressed directly by id, one lookup per row: walking all children of the screen (several hundred labels) costs one slow scripting call each (95 s measured).
var modes = [], i, row, lbl;
for (row = 3; row < 3 + CONFIG.SLOT_COUNT + 5; row++) {
    lbl = null;
    try { lbl = session.findById("wnd[0]/usr/lbl[25," + row + "]"); } catch (e) { lbl = null; }
    if (lbl === null) { break; }
    modes.push(String(lbl.Text).replace(/^\s+|\s+$/g, ""));
}
if (modes.length !== CONFIG.SLOT_COUNT) {
    finding("the timetable shows " + modes.length + " time slots, expected " + CONFIG.SLOT_COUNT + ": cannot judge the day, check the screen manually");
}
var different = [];
for (i = 1; i < modes.length; i++) {
    if (modes[i] !== modes[0]) { different.push("slot " + (i + 1) + " = '" + modes[i] + "'"); }
}
exportValues("ACTIVE_MODE", [modes[0]]);
if (modes[0] === "") { finding("the operation mode name of the first slot is empty: cannot judge the day, check the screen manually"); }
if (different.length > 0) {
    finding("the operation mode changes during the day: the first slot is '" + modes[0] + "', but " + different.slice(0, 6).join(", ") + (different.length > 6 ? " and " + (different.length - 6) + " more" : ""));
}

// sm51\run.js - transaction sm51. Reads the names of the application server instances of this system (grid column NAME) and exports them as INSTANCES. Parameters: config.js in this folder.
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
session.findById("wnd[0]/tbar[0]/okcd").text = CONFIG.TRANSACTION;
session.findById("wnd[0]").sendVKey(0);

// The list of active instances is a grid; a missing grid stops the script with an error instead of exporting an empty list.
var grid = session.findById("wnd[0]/usr/cntlGRID1/shellcont/shell/shellcont[1]/shell/shellcont[1]/shell");
var instances = [];
for (var row = 0; row < grid.RowCount; row++) {
    instances.push(String(grid.GetCellValue(row, "NAME")).replace(/\s+$/, ""));
}
exportValues("INSTANCES", instances);

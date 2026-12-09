// strust\run.js - transaction strust. Parameters: config.js in this folder.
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

session.findById("wnd[0]").maximize();
session.findById("wnd[0]/tbar[0]/okcd").text = CONFIG.TRANSACTION;
session.findById("wnd[0]").sendVKey(0);
session.findById("wnd[0]/shellcont").dockerPixelSize = CONFIG.TREE_WIDTH;

// Expand every folder of the PSE tree once, so the screenshot and the dump show all entries (the instance entries sit below their PSE node and
// are not loaded until the folder is open). The list of nodes is read once before expanding; nothing is selected or changed.
var tree = session.findById("wnd[0]/shellcont/shell");
var nodes = tree.GetAllNodeKeys();
var keys = [];
for (var n = 0; n < nodes.Count; n++) { keys.push(String(nodes.Item(n))); }
for (var k = 0; k < keys.length; k++) {
    if (tree.IsFolder(keys[k])) { tree.expandNode(keys[k]); }
}

// Helper of run_tests.ps1 for the system pin of lib\tool.js. Arguments: <tool.js> <confirm> <live system SID/CLIENT/USER>
// Prints  pin: [<problem or empty>]
var fso = new ActiveXObject("Scripting.FileSystemObject");
var f = fso.OpenTextFile(WScript.Arguments(0), 1);
eval(f.ReadAll());
f.Close();
var live = WScript.Arguments(2).split("/");
var confirm = WScript.Arguments(1) === "-" ? "" : WScript.Arguments(1);
WScript.Echo("pin: [" + TM.pinProblem({ confirm: confirm }, { sid: live[0], client: live[1], user: live[2], host: "" }) + "]");

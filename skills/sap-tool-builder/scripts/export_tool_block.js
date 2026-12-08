// export_tool_block.js - writes the TOOL block of a project (content\scenario.js) as JSON, for publish_tool.ps1 (PowerShell cannot read the JScript file).
// cscript //nologo export_tool_block.js <project folder> <output file>      Needs engine\lib\tool.js of the project (for its JSON writer). ASCII output.
var fso = new ActiveXObject("Scripting.FileSystemObject");
function readText(path) {
    var f = fso.OpenTextFile(path, 1, false, 0), t = f.AtEndOfStream ? "" : f.ReadAll();
    f.Close();
    return t;
}
var project = WScript.Arguments(0), target = WScript.Arguments(1), out;
eval(readText(project + "\\engine\\lib\\tool.js"));
eval(readText(project + "\\content\\scenario.js"));
if (typeof SCENARIO === "undefined" || !SCENARIO.TOOL) { WScript.StdErr.WriteLine("content\\scenario.js has no TOOL block"); WScript.Quit(1); }
out = fso.CreateTextFile(target, true, false);
out.Write(TM.json(SCENARIO.TOOL, true));
out.Close();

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
// Whether a run of this project writes report.html (the engines' own rule): RFC when content\report.js exists and the scenario does not say REPORT: false,
// GUI when it exists and the scenario says REPORT: true. Exported as REPORT_BUILT next to the TOOL block (the publisher tells the AI).
var built = fso.FileExists(project + "\\content\\report.js") && (fso.FileExists(project + "\\engine\\lib\\rfc.js") ? SCENARIO.REPORT !== false : SCENARIO.REPORT === true), block = {}, key;
for (key in SCENARIO.TOOL) { if (Object.prototype.hasOwnProperty.call(SCENARIO.TOOL, key)) { block[key] = SCENARIO.TOOL[key]; } }
block.REPORT_BUILT = built;
out = fso.CreateTextFile(target, true, false);
out.Write(TM.json(block, true));
out.Close();

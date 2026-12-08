// Helper of run_tests.ps1 for the lock of lib\tool.js. Arguments: <tool.js> <out folder> <seconds to hold the lock>
var fso = new ActiveXObject("Scripting.FileSystemObject");
var f = fso.OpenTextFile(WScript.Arguments(0), 1);
eval(f.ReadAll());
f.Close();
var out = WScript.Arguments(1);
TM.begin({ kind: "rfc", version: "probe", outDir: out, runDir: out, block: null, callId: "probe", inputPath: "", requested: {} });
var r = TM.lock(out);
WScript.Echo("lock: ok=" + r.ok + " warning=[" + r.warning + "]");
if (r.ok) {
    WScript.Sleep(parseInt(WScript.Arguments(2), 10) * 1000);
    TM.finish("OK", { summary: "probe" });
}

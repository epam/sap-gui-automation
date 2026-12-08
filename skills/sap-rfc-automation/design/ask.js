// ask.js - sends ONE request to the running design session (session.js) and prints the answer.
//   cscript //nologo ask.js status
//   cscript //nologo ask.js search *ST22*  [opt.max=50]
//   cscript //nologo ask.js describe RFC_SYSTEM_INFO
//   cscript //nologo ask.js call FM_NAME in.NAME=value in.STRUCT.FIELD=value "table.NAME=F1=v1;F2=v2" opt.max=20
//   cscript //nologo ask.js quit
// Exit code: 0 = STATUS OK, 1 = other status, 2 = usage, 3 = no session running, 4 = no answer in time.

var fso = new ActiveXObject("Scripting.FileSystemObject");
var ROOT = fso.GetParentFolderName(WScript.ScriptFullName);
var IN_DIR = ROOT + "\\exchange\\requests";
var OUT_DIR = ROOT + "\\exchange\\responses";
var ALIVE_FILE = ROOT + "\\exchange\\alive.txt";
var WAIT_MS = 180000;

if (WScript.Arguments.length === 0) { WScript.Echo("usage: cscript //nologo ask.js <command> [arguments]"); WScript.Quit(2); }

function alive() {
    if (!fso.FileExists(ALIVE_FILE)) { return false; }
    try {
        var f = fso.OpenTextFile(ALIVE_FILE, 1), t = f.AtEndOfStream ? "" : f.ReadLine();
        f.Close();
        return (new Date().getTime() - parseInt(t, 10)) < 15000;
    } catch (e) { return false; }
}

if (!alive()) { WScript.Echo("NO SESSION: start it first with  cscript //nologo design\\session.js  (log on in the SAP dialog, confirm the popup)"); WScript.Quit(3); }

var id = "r" + new Date().getTime() + "_" + Math.floor(Math.random() * 1000);
var lines = ["id=" + id, "cmd=" + WScript.Arguments.Item(0)];
var i, a;
for (i = 1; i < WScript.Arguments.length; i++) {
    a = WScript.Arguments.Item(i);
    if (/^(in\.|table\.|opt\.)/.test(a)) { lines.push(a); } else { lines.push("arg=" + a); }
}

var tmp = IN_DIR + "\\" + id + ".tmp";
var f = fso.CreateTextFile(tmp, true, false);
f.Write(lines.join("\r\n") + "\r\n");
f.Close();
fso.MoveFile(tmp, IN_DIR + "\\" + id + ".req");

var resFile = OUT_DIR + "\\" + id + ".res";
var waited = 0, text;
while (!fso.FileExists(resFile)) {
    WScript.Sleep(200);
    waited += 200;
    if (waited > WAIT_MS) { WScript.Echo("NO ANSWER within " + (WAIT_MS / 1000) + " s (is a popup waiting for you on the SAP machine?)"); WScript.Quit(4); }
}
WScript.Sleep(50);
f = fso.OpenTextFile(resFile, 1);
text = f.AtEndOfStream ? "" : f.ReadAll();
f.Close();
fso.DeleteFile(resFile);
WScript.Echo(text);
WScript.Quit(/^STATUS: OK/.test(text) ? 0 : 1);

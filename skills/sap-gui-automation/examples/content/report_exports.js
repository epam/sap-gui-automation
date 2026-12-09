// report.js - report of the RZ10 scenario: writes out\output\<run id>\report.html from the log and the evidence of the run.
// Started by the runner after the run (REPORT: true in scenario.js). By hand: cscript //nologo content\report.js /out:<out folder> [/run:<run id>]
// Reads only <out>\log\<run id>.log and the files it names. Writes only report.html. No system-specific values: system, client and user come from the dumps.
// Shows per profile: what happened (changed / already set / not opened), the parameter with its value read back from the profile (the visible
// final state, with the screenshot of that screen) and, for a profile changed in this run, the confirmation text SAP gave (saved and activated).
var fso = new ActiveXObject("Scripting.FileSystemObject");
var ARG = WScript.Arguments.Named;
if (!ARG.Exists("out")) { WScript.Echo("usage: cscript //nologo report.js /out:<out folder> [/run:<run id>]"); WScript.Quit(2); }
var OUT = fso.GetAbsolutePathName(ARG.Item("out"));

function readText(p) {
    var s = new ActiveXObject("ADODB.Stream");
    s.Type = 2; s.Charset = "utf-8"; s.Open(); s.LoadFromFile(p);
    var t = s.ReadText(); s.Close();
    return t;
}
function writeText(p, t) {
    var s = new ActiveXObject("ADODB.Stream");
    s.Type = 2; s.Charset = "utf-8"; s.Open(); s.WriteText(t); s.SaveToFile(p, 2); s.Close();
}
function esc(t) {
    return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function readLines(p) {
    var list = [], all = readText(p).split(/\r?\n/), i, v;
    for (i = 0; i < all.length; i++) { v = all[i].replace(/^\s+|\s+$/g, ""); if (v !== "") { list.push(all[i].replace(/\s+$/, "")); } }
    return list;
}

// ---- find the log of the run (the newest scenario log unless /run is given)
var LOGDIR = OUT + "\\log";
var runId = ARG.Exists("run") ? ARG.Item("run") : "";
if (runId === "") {
    var fe = new Enumerator(fso.GetFolder(LOGDIR).Files);
    for (; !fe.atEnd(); fe.moveNext()) {
        var nm = fe.item().Name;
        if (!/^run.*\.log$/i.test(nm)) { continue; }
        var first = fso.OpenTextFile(fe.item().Path, 1).ReadLine();
        if (first.indexOf("scenario:") < 0) { continue; }
        var id = nm.replace(/\.log$/i, "");
        if (id > runId) { runId = id; }
    }
}
if (runId === "") { WScript.Echo("no scenario log found in " + LOGDIR); WScript.Quit(1); }
var RUNDIR = OUT + "\\output\\" + runId;
var lines = readText(LOGDIR + "\\" + runId + ".log").split(/\r?\n/);

function rel(p) {
    var a = String(p).replace(/\//g, "\\");
    var pre = (RUNDIR + "\\").toLowerCase();
    if (a.toLowerCase().indexOf(pre) === 0) { a = a.substring(pre.length); }
    return encodeURI(a.replace(/\\/g, "/"));
}

// ---- parse the log: header, per step the folder and the final dump, the checks, the result
var info = { start: "", end: "", engine: "", scenario: "", description: "", result: "", exitCode: "" };
var STEPS = {};
var ORDER = [];
var CHECKS = [];
function stepOf(num, script) {
    if (!STEPS[script]) { STEPS[script] = { num: num, script: script, dir: "", dump: "", failed: false, error: "", summary: "" }; ORDER.push(script); }
    return STEPS[script];
}
var n, m, when, msg, m2, st, rest, m3;
for (n = 0; n < lines.length; n++) {
    m = /^(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d)  (.*)$/.exec(lines[n]);
    if (!m) { continue; }
    when = m[1] + " " + m[2]; msg = m[3];
    if (info.start === "") { info.start = when; }
    info.end = when;
    if ((m2 = /^Run (\S+) started; engine (\S+); scenario: (\S+)/.exec(msg))) { info.engine = m2[2]; info.scenario = m2[3]; continue; }
    if ((m2 = /^Run \S+ finished, exit code (\d+)/.exec(msg))) { info.exitCode = m2[1]; continue; }
    if ((m2 = /^\[(\S+)\] scenario started: (.*) \(\d+ steps\)$/.exec(msg))) { info.description = m2[2]; continue; }
    if ((m2 = /^\[(\S+)\] scenario (OK|FAILED)$/.exec(msg))) { info.result = m2[2]; continue; }
    m2 = /^\[(\S+) #(\d+) (\S+)\] (.*)$/.exec(msg);
    if (!m2) { continue; }
    st = stepOf(m2[2], m2[3]); rest = m2[4];
    if (rest.indexOf("run.js FAILED") === 0) { st.failed = true; continue; }
    if ((m3 = /^run\.js output: (.*)$/.exec(rest))) { st.error = m3[1]; continue; }
    if ((m3 = /^final screen dump saved: (.*) \(\d+ lines\)$/.exec(rest))) { st.dump = m3[1]; st.dir = fso.GetParentFolderName(fso.GetParentFolderName(m3[1])); continue; }
    if ((m3 = /^(PRE|POST) "([^"]*)" (PASS|FAIL)(?: \((.*)\))?$/.exec(rest))) { CHECKS.push({ step: m2[3], kind: m3[1], label: m3[2], result: m3[3] }); continue; }
}

function dumpFact(path, key) {
    try {
        var t = readText(path).split(/\r?\n/), k;
        for (k = 0; k < t.length; k++) { if (t[k].indexOf(key + "\t") === 0) { return t[k].substring(key.length + 1); } }
    } catch (e) { }
    return "";
}
var sys = { sid: "", client: "", user: "" };
for (n = 0; n < ORDER.length; n++) {
    if (STEPS[ORDER[n]].dump !== "") {
        sys.sid = dumpFact(STEPS[ORDER[n]].dump, "SystemName"); sys.client = dumpFact(STEPS[ORDER[n]].dump, "Client"); sys.user = dumpFact(STEPS[ORDER[n]].dump, "User");
        break;
    }
}

// ---- the profiles: RESULT and NOT_OPENED of step rz10, and the final-state capture of each profile
var change = STEPS["rz10"];
var PROFILES = [];
var NOT_OPENED = [];
var FAILED = [];
// capture file of a profile: kind = "final_state" (the profile after the step) or "failure" (the screen where it failed)
function findCapture(dir, folder, kind, profile, ext) {
    var f = dir + "\\" + folder, e2, name, tail = "_" + kind + "_" + profile + ext;
    if (!fso.FolderExists(f)) { return ""; }
    for (e2 = new Enumerator(fso.GetFolder(f).Files); !e2.atEnd(); e2.moveNext()) {
        name = e2.item().Name;
        if (name.length >= tail.length && name.indexOf(tail) === name.length - tail.length) { return e2.item().Path; }
    }
    return "";
}
// screenshot of a capture: .png, or .bmp when the engine could not convert it
function findShot(dir, kind, profile) {
    var p = findCapture(dir, "screens", kind, profile, ".png");
    return p !== "" ? p : findCapture(dir, "screens", kind, profile, ".bmp");
}
if (change && change.dir !== "") {
    var rf = change.dir + "\\export_RESULT.txt", nf = change.dir + "\\export_NOT_OPENED.txt", k, parts, cap, version, rowText, dl, d;
    if (fso.FileExists(rf)) {
        var rl = readLines(rf);
        for (k = 0; k < rl.length; k++) {
            parts = rl[k].split("\t");
            cap = { dump: findCapture(change.dir, "screen_dumps", "final_state", parts[0], ".txt"), shot: findShot(change.dir, "final_state", parts[0]) };
            version = ""; rowText = "";
            if (cap.dump !== "") {
                dl = readText(cap.dump).split(/\r?\n/);
                for (d = 0; d < dl.length; d++) {
                    if (version === "" && dl[d].indexOf("WINDOW\t") === 0 && dl[d].indexOf("wnd[0]") > 0) { m = /'(\d{6})'/.exec(dl[d]); if (m) { version = m[1]; } }
                    if (rowText === "" && /^\d+\t /.test(dl[d]) && dl[d].indexOf(parts[2]) > 0) { rowText = dl[d].replace(/^\d+\t /, ""); }
                }
            }
            PROFILES.push({ name: parts[0], status: parts[1], value: parts[2], confirmation: parts.length > 3 ? parts[3] : "", version: version, row: rowText, dump: cap.dump, shot: cap.shot });
        }
    }
    if (fso.FileExists(nf)) { NOT_OPENED = readLines(nf); }
    var ff = change.dir + "\\export_FAILED.txt", fl, fp;
    if (fso.FileExists(ff)) {
        fl = readLines(ff);
        for (k = 0; k < fl.length; k++) {
            fp = fl[k].split("\t");
            FAILED.push({ name: fp[0], phase: fp.length > 1 ? fp[1] : "", error: fp.length > 2 ? fp.slice(2).join(" ") : "",
                dump: findCapture(change.dir, "screen_dumps", "failure", fp[0], ".txt"), shot: findShot(change.dir, "failure", fp[0]) });
        }
    }
}
// what a failure means for the profile, by how far the script got with it
function phaseText(phase) {
    if (phase === "read") { return "Not changed (failed while reading it)."; }
    if (phase === "change") { return "Not saved: the edit was discarded."; }
    if (phase === "saved") { return "CHECK MANUALLY: the Save button was pressed, so the profile may be saved, may not be activated, and the value was not verified."; }
    return "Unknown how far it got.";
}
var CNT = { changed: 0, already: 0 }, p0;
for (p0 = 0; p0 < PROFILES.length; p0++) { if (PROFILES[p0].status === "CHANGED") { CNT.changed++; } else { CNT.already++; } }
var checksPass = 0, checksFail = 0, c0;
for (c0 = 0; c0 < CHECKS.length; c0++) { if (CHECKS[c0].result === "PASS") { checksPass++; } else { checksFail++; } }

// ---- html
var h = [];
function p(s) { h.push(s); }
p("<!DOCTYPE html>\n<html lang=\"en\"><head><meta charset=\"UTF-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">");
p("<title>RZ10 report</title><style>");
p(":root{--bg:#f6f7f9;--fg:#1c2330;--mut:#5b6677;--card:#fff;--line:#d9dee6;--pass:#1a7f37;--fail:#c62828;--ev:#37506e;--warn:#9a5b00}");
p("@media (prefers-color-scheme:dark){:root{--bg:#12161d;--fg:#e6e9ef;--mut:#9aa6b8;--card:#1a202a;--line:#2b3442;--pass:#4cc26d;--fail:#ff6b6b;--ev:#8fb0d6;--warn:#e5a24a}}");
p("*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.45 system-ui,Segoe UI,Arial,sans-serif}");
p("main{max-width:1100px;margin:0 auto;padding:20px 16px 48px}h1{font-size:22px;margin:0 0 4px}h2{font-size:16px;margin:26px 0 8px}.mut{color:var(--mut)}.small{font-size:12px}");
p(".tiles{display:flex;flex-wrap:wrap;gap:10px;margin:14px 0}.tile{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:10px 14px;min-width:120px}.tile b{display:block;font-size:24px}");
p("table{border-collapse:collapse;width:100%;background:var(--card);border:1px solid var(--line)}th,td{border-bottom:1px solid var(--line);padding:7px 9px;text-align:left;vertical-align:top}th{font-size:12px;text-transform:uppercase;color:var(--mut)}");
p(".chip{display:inline-block;border:1px solid currentColor;border-radius:99px;padding:1px 9px;font-size:12px;font-weight:600;white-space:nowrap}.c-changed{color:var(--pass)}.c-already{color:var(--ev)}.c-no{color:var(--warn)}.ok{color:var(--pass)}.bad{color:var(--fail)}");
p("code,pre{font:12px/1.4 Consolas,monospace}pre{white-space:pre-wrap;margin:4px 0;background:var(--bg);padding:6px;border-radius:4px}details{margin:6px 0}summary{cursor:pointer;color:var(--mut)}img{max-width:100%;border:1px solid var(--line);margin-top:4px}a{color:inherit}");
p("</style></head><body><main>");
p("<h1>RZ10: parameter added to the profiles</h1>");
p("<div class=\"mut\">System <b>" + esc(sys.sid) + "</b> client " + esc(sys.client) + " &middot; user " + esc(sys.user) + " &middot; " + esc(info.start) + " to " + esc(info.end) + " &middot; run " + esc(runId) + " &middot; engine " + esc(info.engine) + "</div>");
p("<div class=\"mut small\">Scenario " + esc(info.scenario) + ": " + esc(info.description) + "</div>");
p("<div class=\"tiles\"><div class=\"tile\"><b>" + PROFILES.length + "</b>profiles processed</div>");
p("<div class=\"tile\"><b class=\"ok\">" + CNT.changed + "</b>changed in this run</div>");
p("<div class=\"tile\"><b>" + CNT.already + "</b>already set (not changed)</div>");
p("<div class=\"tile\"><b>" + NOT_OPENED.length + "</b>not opened (ignored)</div>");
p("<div class=\"tile\"><b class=\"" + (FAILED.length === 0 ? "ok" : "bad") + "\">" + FAILED.length + "</b>failed</div>");
p("<div class=\"tile\"><b class=\"" + (checksFail === 0 ? "ok" : "bad") + "\">" + checksPass + "/" + CHECKS.length + "</b>checks passed</div></div>");
p("<p class=\"mut small\">Scenario result: <b class=\"" + (info.result === "OK" ? "ok" : "bad") + "\">" + esc(info.result) + "</b> (exit code " + esc(info.exitCode) + ").</p>");

p("<h2>Profiles and parameter (final state)</h2>");
if (PROFILES.length === 0) {
    p("<p class=\"bad\">No profile result was found" + (change && change.failed ? ": step rz10 failed: " + esc(change.error) : "") + ".</p>");
} else {
    p("<table><thead><tr><th>Profile</th><th>In this run</th><th>Parameter = value read back</th><th>Version</th><th>Confirmation</th></tr></thead><tbody>");
    for (p0 = 0; p0 < PROFILES.length; p0++) {
        var P = PROFILES[p0];
        var conf = P.status === "CHANGED" ? "<span class=\"ok\">" + esc(P.confirmation) + "</span>" : "<span class=\"mut\">no change made in this run: the parameter was already present</span>";
        p("<tr><td><code>" + esc(P.name) + "</code></td><td><span class=\"chip " + (P.status === "CHANGED" ? "c-changed" : "c-already") + "\">" + (P.status === "CHANGED" ? "Changed" : "Already set") + "</span></td>");
        p("<td><code>" + esc(P.row !== "" ? P.row.replace(/\s{2,}/g, " = ") : P.value) + "</code></td><td>" + esc(P.version) + "</td><td>" + conf + "</td></tr>");
    }
    p("</tbody></table>");
    p("<p class=\"mut small\">The value is read back from the profile after the step (display of the extended profile). For a profile changed in this run the confirmation is the SAP message after saving and activating it.</p>");
}
if (NOT_OPENED.length > 0) {
    p("<h2>Ignored: profiles RZ10 could not open</h2><p class=\"small mut\">Usually leftovers of a system copy (the host of the profile does not exist any more). Nothing was changed in them.</p><ul>");
    for (p0 = 0; p0 < NOT_OPENED.length; p0++) { p("<li><code>" + esc(NOT_OPENED[p0]) + "</code></li>"); }
    p("</ul>");
}

if (FAILED.length > 0) {
    p("<h2>Failed profiles</h2><p class=\"small mut\">A failure does not stop the step: the profiles listed in the tables above were processed anyway. The run is reported as failed because of these.</p>");
    p("<table><thead><tr><th>Profile</th><th>What it means</th><th>Error</th><th>Screen</th></tr></thead><tbody>");
    for (p0 = 0; p0 < FAILED.length; p0++) {
        var X = FAILED[p0];
        p("<tr><td><code>" + esc(X.name) + "</code></td><td class=\"" + (X.phase === "saved" ? "bad" : "") + "\">" + esc(phaseText(X.phase)) + "</td><td>" + esc(X.error) + "</td><td>");
        if (X.dump !== "") { p("<a href=\"" + rel(X.dump) + "\">dump</a> "); }
        if (X.shot !== "") { p("<a href=\"" + rel(X.shot) + "\">screenshot</a>"); }
        p("</td></tr>");
    }
    p("</tbody></table>");
}

p("<h2>Checks</h2><table><thead><tr><th>Step</th><th>When</th><th>Check</th><th>Result</th></tr></thead><tbody>");
for (c0 = 0; c0 < CHECKS.length; c0++) {
    p("<tr><td>" + esc(CHECKS[c0].step) + "</td><td>" + (CHECKS[c0].kind === "PRE" ? "before the step" : "after the step") + "</td><td>" + esc(CHECKS[c0].label.replace(/^#\w+ /, "")) + "</td><td><b class=\"" + (CHECKS[c0].result === "PASS" ? "ok" : "bad") + "\">" + CHECKS[c0].result + "</b></td></tr>");
}
p("</tbody></table>");

p("<h2>Evidence</h2>");
for (p0 = 0; p0 < PROFILES.length; p0++) {
    var Q = PROFILES[p0];
    p("<details><summary><code>" + esc(Q.name) + "</code> &mdash; screen with the parameter</summary>");
    if (Q.dump !== "") { p("<div class=\"small\"><a href=\"" + rel(Q.dump) + "\">screen dump</a></div>"); }
    if (Q.shot !== "") { p("<img loading=\"lazy\" alt=\"final state of " + esc(Q.name) + "\" src=\"" + rel(Q.shot) + "\">"); }
    p("</details>");
}
for (n = 0; n < ORDER.length; n++) {
    st = STEPS[ORDER[n]];
    if (st.dir !== "") { p("<div class=\"small\">Step " + esc(st.script) + ": <a href=\"" + rel(st.dir + "\\effective_config.js") + "\">parameters used</a></div>"); }
}
p("<p class=\"mut small\">Log: out\\log\\" + esc(runId) + ".log. The evidence contains system data: do not share it outside the project.</p>");
p("</main></body></html>");

writeText(RUNDIR + "\\report.html", h.join("\n"));
WScript.Echo("report written: " + RUNDIR + "\\report.html (profiles " + PROFILES.length + ", changed " + CNT.changed + ", already set " + CNT.already + ", not opened " + NOT_OPENED.length + ", checks " + checksPass + "/" + CHECKS.length + ")");

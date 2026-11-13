// report.js - EXAMPLE report builder: writes out\output\<run id>\report.html from the log of a scenario run.
// Use: copy to content\report.js and set REPORT: true in scenario.js; the runner starts it after the run. By hand:
//   cscript //nologo content\report.js /out:<out folder> [/run:<run id>]
// Reads only <out>\log\<run id>.log and the files that log names. Writes only report.html. No system-specific values in it: system, client,
// user come from the dumps. One row per step of the scenario (PASS/FAIL of its post-checks, or evidence only).
// This is one possible format. Rewrite it if the user wants another one (Word, Excel/CSV, a mail text, a PDF ...): keep the part that
// parses the log and the dumps, replace the "html" part at the end (see reference\evidence-report.md). Pre-checks are not shown.
var fso = new ActiveXObject("Scripting.FileSystemObject");
var ARG = WScript.Arguments.Named;
if (!ARG.Exists("out")) { WScript.Echo("usage: cscript //nologo report.js /out:<out folder> [/run:<run id>]"); WScript.Quit(2); }
var OUT = fso.GetAbsolutePathName(ARG.Item("out"));

// Lines of a client checklist that no script covers (optional); they are listed at the end as manual items. Example entry:
//   { item: "<checklist line>", expected: "<expected result>", reason: "<why it is not scripted>" }
var MANUAL = [];
var ROWS = [];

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
function cut(t, n) { t = String(t); return t.length > n ? t.substring(0, n) + "..." : t; }

// ---- find the log of the run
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

// ---- parse the log
var info = { runId: runId, engine: "", scenario: "", env: "", noSystem: "", description: "", exitCode: "", start: "", end: "", result: "" };
var STEPS = {};      // script name -> step
var ORDER = [];
function stepOf(num, script) {
    if (!STEPS[script]) { STEPS[script] = { num: num, script: script, state: "", seconds: "", failed: false, error: "", shot: "", dump: "", capDir: "", checks: [], t0: "" }; ORDER.push(script); }
    return STEPS[script];
}
function checkOf(st, kind, label) {
    var i;
    for (i = 0; i < st.checks.length; i++) { if (st.checks[i].kind === kind && st.checks[i].label === label) { return st.checks[i]; } }
    var c = { kind: kind, label: label, result: "", values: "", asserts: [], evidence: "" };
    st.checks.push(c);
    return c;
}
var i2, m;
for (i2 = 0; i2 < lines.length; i2++) {
    m = /^(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d)  (.*)$/.exec(lines[i2]);
    if (!m) { continue; }
    var when = m[1] + " " + m[2], msg = m[3], m2;
    if (info.start === "") { info.start = when; }
    info.end = when;
    if ((m2 = /^Run (\S+) started; engine (\S+); scenario: (\S+)/.exec(msg))) { info.engine = m2[2]; info.scenario = m2[3]; continue; }
    if ((m2 = /^System parameters: (.*)$/.exec(msg))) { info.env = m2[1]; continue; }
    if ((m2 = /^WARN: ((there is no folder system_parameters|several system_parameters folders).*)$/.exec(msg))) { info.noSystem = m2[1]; continue; }
    if ((m2 = /^Run \S+ finished, exit code (\d+)/.exec(msg))) { info.exitCode = m2[1]; continue; }
    if ((m2 = /^\[(\S+)\] scenario started: (.*) \(\d+ steps\)$/.exec(msg))) { info.description = m2[2]; continue; }
    if ((m2 = /^\[(\S+)\] scenario (OK|FAILED)$/.exec(msg))) { info.result = m2[2]; continue; }
    m2 = /^\[(\S+) #(\d+) (\S+)\] (.*)$/.exec(msg);
    if (!m2) { continue; }
    var st = stepOf(m2[2], m2[3]), rest = m2[4], m3;
    if (rest.indexOf("executing ") === 0) { st.t0 = when; continue; }
    if ((m3 = /^run\.js finished in (\S+)s, exit code (\d+)/.exec(rest))) { st.seconds = m3[1]; continue; }
    if (rest.indexOf("run.js FAILED") === 0) { st.failed = true; continue; }
    if ((m3 = /^run\.js output: (.*)$/.exec(rest))) { st.error = m3[1]; continue; }
    if ((m3 = /^final screenshot saved: (.*)$/.exec(rest))) { st.shot = m3[1]; continue; }
    if ((m3 = /^final screen dump saved: (.*) \(\d+ lines\)$/.exec(rest))) { st.dump = m3[1]; continue; }
    if ((m3 = /^step captures saved in (.*) \((\d+)\)$/.exec(rest))) { st.capDir = m3[1]; continue; }
    if ((m3 = /^(PRE|POST) "([^"]*)"\s{7}(PASS|FAIL)\s+(.*)$/.exec(rest))) { checkOf(st, m3[1], m3[2]).asserts.push({ ok: m3[3] === "PASS", text: m3[4] }); continue; }
    if ((m3 = /^(PRE|POST) "([^"]*)"\s{7}evidence: (.*)$/.exec(rest))) { checkOf(st, m3[1], m3[2]).evidence = m3[3]; continue; }
    if ((m3 = /^(PRE|POST) "([^"]*)" (PASS|FAIL)(?: \((.*)\))?$/.exec(rest))) { var c2 = checkOf(st, m3[1], m3[2]); c2.result = m3[3]; c2.values = m3[4] ? m3[4] : ""; continue; }
}

// ---- header facts (system, client, user, server) from the first dump read
function dumpFact(path, key) {
    try {
        var t = readText(path).split(/\r?\n/), k;
        for (k = 0; k < t.length; k++) { if (t[k].indexOf(key + "\t") === 0) { return t[k].substring(key.length + 1); } }
    } catch (e) { }
    return "";
}
var sys = { sid: "", client: "", user: "", server: "", lang: "" };
for (var q = 0; q < ORDER.length; q++) {
    if (STEPS[ORDER[q]].dump !== "") {
        sys.sid = dumpFact(STEPS[ORDER[q]].dump, "SystemName"); sys.client = dumpFact(STEPS[ORDER[q]].dump, "Client");
        sys.user = dumpFact(STEPS[ORDER[q]].dump, "User"); sys.server = dumpFact(STEPS[ORDER[q]].dump, "ApplicationServer");
        sys.lang = dumpFact(STEPS[ORDER[q]].dump, "Language");
        break;
    }
}

// ---- one row per step of the log, then the manual lines
var gi, gj, gs, gp;
for (gi = 0; gi < ORDER.length; gi++) {
    gs = STEPS[ORDER[gi]];
    gp = [];
    for (gj = 0; gj < gs.checks.length; gj++) { if (gs.checks[gj].kind === "POST") { gp.push(gs.checks[gj].label); } }
    ROWS.push({ n: gs.num, item: gs.script, expected: "", kind: gp.length > 0 ? "check" : "evidence", script: gs.script, prefixes: gp });
}
for (gi = 0; gi < MANUAL.length; gi++) {
    ROWS.push({ n: "-", item: MANUAL[gi].item, expected: MANUAL[gi].expected, kind: "manual", reason: MANUAL[gi].reason });
}

// ---- evaluate the rows
function evalPart(script, prefixes) {
    var st = STEPS[script];
    if (!st) { return { key: "notrun", checks: [], step: null }; }
    if (st.failed) { return { key: "error", checks: [], step: st }; }
    if (!prefixes || prefixes.length === 0) { return { key: "evidence", checks: [], step: st }; }
    var found = [], a, b;
    for (a = 0; a < prefixes.length; a++) {
        for (b = 0; b < st.checks.length; b++) {
            if (st.checks[b].kind === "POST" && st.checks[b].label.indexOf(prefixes[a]) === 0 && st.checks[b].result !== "") { found.push(st.checks[b]); }
        }
    }
    if (found.length === 0) { return { key: "notrun", checks: [], step: st }; }
    var key = "pass", z;
    for (z = 0; z < found.length; z++) { if (found[z].result === "FAIL") { key = "fail"; } }
    return { key: key, checks: found, step: st };
}
var CNT = { pass: 0, fail: 0, evidence: 0, error: 0, manual: 0, notrun: 0 };
var rr, parts;
for (rr = 0; rr < ROWS.length; rr++) {
    var row = ROWS[rr];
    row.parts = [];
    if (row.kind === "manual") { row.key = "manual"; }
    else {
        row.parts.push(evalPart(row.script, row.kind === "check" ? row.prefixes : null));
        if (row.script2) { row.parts.push(evalPart(row.script2, row.prefixes2)); }
        row.key = "pass";
        var pp, haveFail = false, haveErr = false, haveNot = false;
        for (pp = 0; pp < row.parts.length; pp++) {
            if (row.parts[pp].key === "fail") { haveFail = true; }
            if (row.parts[pp].key === "error") { haveErr = true; }
            if (row.parts[pp].key === "notrun") { haveNot = true; }
        }
        if (row.kind === "evidence") { row.key = row.parts[0].key; }
        else if (haveErr) { row.key = "error"; }
        else if (haveFail) { row.key = "fail"; }
        else if (haveNot) { row.key = "notrun"; }
    }
    CNT[row.key]++;
}

// ---- effective parameters of a step
function paramsOf(st) {
    var out = [];
    if (st.dump === "") { return out; }
    var stepDir = fso.GetParentFolderName(fso.GetParentFolderName(st.dump));
    var f = stepDir + "\\effective_config.js";
    if (!fso.FileExists(f)) { return out; }
    var t = readText(f).split(/\r?\n/), k, mm;
    for (k = 0; k < t.length; k++) {
        mm = /^\s+(\w+):\s*(.*?),?\s*\/\/\s*(.*)$/.exec(t[k]);
        if (mm && !/^(CONNECTION_INDEX|SESSION_INDEX|TRANSACTION)$/.test(mm[1])) { out.push({ name: mm[1], value: mm[2], source: mm[3] }); }
    }
    return out;
}
function capFiles(st) {
    var res = [];
    if (st.dump === "") { return res; }
    var stepDir = fso.GetParentFolderName(fso.GetParentFolderName(st.dump));
    var folders = ["screens", "screen_dumps"], f, e2;
    for (f = 0; f < folders.length; f++) {
        if (!fso.FolderExists(stepDir + "\\" + folders[f])) { continue; }
        for (e2 = new Enumerator(fso.GetFolder(stepDir + "\\" + folders[f]).Files); !e2.atEnd(); e2.moveNext()) {
            if (!/_final\./.test(e2.item().Name)) { res.push({ name: e2.item().Name, path: e2.item().Path }); }
        }
    }
    return res;
}

// ---- html
var LABEL = { pass: "PASS", fail: "FAIL", evidence: "Evidence only", error: "Script error", manual: "Manual", notrun: "Not run" };
var h = [];
function p(s) { h.push(s); }
p("<!DOCTYPE html>\n<html lang=\"en\"><head><meta charset=\"UTF-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">");
p("<title>Check report</title><style>");
p(":root{--bg:#f6f7f9;--fg:#1c2330;--mut:#5b6677;--card:#fff;--line:#d9dee6;--pass:#1a7f37;--fail:#c62828;--ev:#37506e;--err:#9a5b00;--man:#6b3fa0;--non:#6b7280}");
p("@media (prefers-color-scheme:dark){:root{--bg:#12161d;--fg:#e6e9ef;--mut:#9aa6b8;--card:#1a202a;--line:#2b3442;--pass:#4cc26d;--fail:#ff6b6b;--ev:#8fb0d6;--err:#e5a24a;--man:#b794e6;--non:#9aa6b8}}");
p("*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.45 system-ui,Segoe UI,Arial,sans-serif}");
p("main{max-width:1180px;margin:0 auto;padding:20px 16px 48px}h1{font-size:22px;margin:0 0 4px}h2{font-size:16px;margin:26px 0 8px}.mut{color:var(--mut)}");
p(".tiles{display:flex;flex-wrap:wrap;gap:10px;margin:14px 0}.tile{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:10px 14px;min-width:120px}.tile b{display:block;font-size:24px}");
p(".t-pass b{color:var(--pass)}.t-fail b{color:var(--fail)}.t-evidence b{color:var(--ev)}.t-error b{color:var(--err)}.t-manual b{color:var(--man)}.t-notrun b{color:var(--non)}");
p("table{border-collapse:collapse;width:100%;background:var(--card);border:1px solid var(--line)}th,td{border-bottom:1px solid var(--line);padding:7px 9px;text-align:left;vertical-align:top}th{font-size:12px;text-transform:uppercase;color:var(--mut)}");
p(".chip{display:inline-block;border:1px solid currentColor;border-radius:99px;padding:1px 9px;font-size:12px;font-weight:600;white-space:nowrap}.c-pass{color:var(--pass)}.c-fail{color:var(--fail)}.c-evidence{color:var(--ev)}.c-error{color:var(--err)}.c-manual{color:var(--man)}.c-notrun{color:var(--non)}");
p("details{margin:4px 0}summary{cursor:pointer;color:var(--mut)}code,pre{font:12px/1.4 Consolas,monospace}pre{white-space:pre-wrap;word-break:break-word;margin:4px 0;background:var(--bg);padding:6px;border-radius:4px}");
p(".note{border:1px solid var(--err);border-left-width:5px;background:var(--card);border-radius:6px;padding:8px 12px;margin:12px 0}");
p("a{color:inherit}.small{font-size:12px}.ok{color:var(--pass)}.bad{color:var(--fail)}img{max-width:100%;border:1px solid var(--line);margin-top:4px}td.n{width:34px}");
p("@media (max-width:700px){th:nth-child(3),td:nth-child(3){display:none}}");
p("</style></head><body><main>");
p("<h1>Check report</h1>");
p("<div class=\"mut\">System <b>" + esc(sys.sid) + "</b> client " + esc(sys.client) + " &middot; user " + esc(sys.user) + " &middot; server " + esc(sys.server) + " &middot; " + esc(info.start) + " to " + esc(info.end) + " &middot; run " + esc(info.runId) + " &middot; engine " + esc(info.engine) + "</div>");
p("<div class=\"mut small\">Scenario " + esc(info.scenario) + ": " + esc(info.description) + "</div>");
if (info.noSystem !== "") {
    p("<div class=\"note\"><b>This run had no system parameters.</b> " + esc(info.noSystem) + " The results below use only the defaults recorded in the steps (for example absolute dates), and a check that needs a system value fails for that reason: read those lines as not set up for this system, not as findings.</div>");
}
p("<div class=\"tiles\">");
var order = ["pass", "fail", "evidence", "error", "manual", "notrun"], o;
for (o = 0; o < order.length; o++) {
    if (order[o] === "notrun" && CNT.notrun === 0) { continue; }
    p("<div class=\"tile t-" + order[o] + "\"><b>" + CNT[order[o]] + "</b>" + LABEL[order[o]] + "</div>");
}
p("<div class=\"tile\"><b>" + ROWS.length + "</b>lines</div></div>");
p("<p class=\"mut small\">A FAIL is a finding for a person to look at, not a defect of the automation. <b>Evidence only</b> lines have no PASS/FAIL rule: open the screenshot or the dump and judge it. <b>Manual</b> lines are not scripted (reason in the row).</p>");
p("<h2>Results</h2><table><thead><tr><th>#</th><th>Step</th><th>Expected</th><th>Result</th><th>Found</th></tr></thead><tbody>");
var r, part, s2, ck, t3, links;
for (r = 0; r < ROWS.length; r++) {
    var R = ROWS[r];
    var found = [];
    for (part = 0; part < R.parts.length; part++) {
        for (ck = 0; ck < R.parts[part].checks.length; ck++) {
            var C = R.parts[part].checks[ck];
            found.push("<div>" + esc(C.label.replace(/^#\w+ /, "")) + ": <b class=\"" + (C.result === "PASS" ? "ok" : "bad") + "\">" + C.result + "</b>" + (C.values !== "" ? " (" + esc(C.values) + ")" : "") + "</div>");
        }
        if (R.parts[part].key === "error") { found.push("<div class=\"bad\">script " + esc(part === 0 ? R.script : R.script2) + " failed</div>"); }
    }
    if (R.kind === "manual") { found.push("<div class=\"mut small\">" + esc(R.reason) + "</div>"); }
    p("<tr><td class=\"n\">" + R.n + "</td><td>" + esc(R.item) + "</td><td>" + esc(R.expected) + "</td><td><span class=\"chip c-" + R.key + "\">" + LABEL[R.key] + "</span></td><td>" + found.join("") + "</td></tr>");
}
p("</tbody></table>");

p("<h2>Details and evidence</h2>");
for (r = 0; r < ROWS.length; r++) {
    var Q = ROWS[r];
    if (Q.kind === "manual") { continue; }
    p("<details><summary><b>#" + Q.n + "</b> " + esc(Q.item) + " &mdash; <span class=\"chip c-" + Q.key + "\">" + LABEL[Q.key] + "</span></summary>");
    if (Q.note) { p("<p class=\"small mut\">" + esc(Q.note) + "</p>"); }
    for (part = 0; part < Q.parts.length; part++) {
        var stp = Q.parts[part].step;
        if (!stp) { p("<p class=\"small mut\">Step was not run.</p>"); continue; }
        p("<p class=\"small\"><b>" + esc(stp.script) + "</b> (step " + esc(stp.num) + (stp.seconds !== "" ? ", " + esc(stp.seconds) + " s" : "") + ")</p>");
        if (stp.failed) { p("<pre class=\"bad\">" + esc(cut(stp.error, 600)) + "</pre>"); }
        for (ck = 0; ck < Q.parts[part].checks.length; ck++) {
            var C2 = Q.parts[part].checks[ck];
            p("<div class=\"small\"><b>" + esc(C2.label) + "</b></div><pre>");
            for (t3 = 0; t3 < C2.asserts.length; t3++) { p("<span class=\"" + (C2.asserts[t3].ok ? "ok" : "bad") + "\">" + (C2.asserts[t3].ok ? "PASS" : "FAIL") + "</span> " + esc(cut(C2.asserts[t3].text, 400))); }
            p("</pre>");
        }
        links = [];
        if (stp.shot !== "") { links.push("<a href=\"" + rel(stp.shot) + "\">final screenshot</a>"); }
        if (stp.dump !== "") { links.push("<a href=\"" + rel(stp.dump) + "\">final screen dump</a>"); }
        if (stp.dump !== "") { links.push("<a href=\"" + rel(fso.GetParentFolderName(fso.GetParentFolderName(stp.dump)) + "\\effective_config.js") + "\">parameters used</a>"); }
        p("<div class=\"small\">" + links.join(" &middot; ") + "</div>");
        var caps = capFiles(stp), cc;
        if (caps.length > 0) {
            p("<div class=\"small\">Captures before each action: ");
            for (cc = 0; cc < caps.length; cc++) { p("<a href=\"" + rel(caps[cc].path) + "\">" + esc(caps[cc].name) + "</a> "); }
            p("</div>");
        }
        var prm = paramsOf(stp), pi;
        if (prm.length > 0) {
            p("<details><summary>Parameters used</summary><table><thead><tr><th>Name</th><th>Value</th><th>Source</th></tr></thead><tbody>");
            for (pi = 0; pi < prm.length; pi++) {
                p("<tr><td><code>" + esc(prm[pi].name) + "</code></td><td><code>" + esc(prm[pi].value) + "</code></td><td" + (prm[pi].source !== "config.js" ? " class=\"ok\"" : "") + ">" + esc(prm[pi].source) + "</td></tr>");
            }
            p("</tbody></table></details>");
        }
        if (stp.shot !== "") { p("<details><summary>Show final screenshot</summary><img loading=\"lazy\" alt=\"final screen of " + esc(stp.script) + "\" src=\"" + rel(stp.shot) + "\"></details>"); }
    }
    p("</details>");
}
p("<h2>Manual lines (not scripted)</h2><ul>");
for (r = 0; r < ROWS.length; r++) {
    if (ROWS[r].kind === "manual") { p("<li><b>#" + ROWS[r].n + "</b> " + esc(ROWS[r].item) + " &mdash; expected: " + esc(ROWS[r].expected) + ". <span class=\"mut\">" + esc(ROWS[r].reason) + "</span></li>"); }
}
p("</ul>");
p("<p class=\"mut small\">Log: out\\log\\" + esc(info.runId) + ".log &middot; scenario result " + esc(info.result) + " &middot; exit code " + esc(info.exitCode) + ". The evidence contains system data: do not share it outside the project.</p>");
p("</main></body></html>");

writeText(RUNDIR + "\\report.html", h.join("\n"));
WScript.Echo("report written: " + RUNDIR + "\\report.html (pass " + CNT.pass + ", fail " + CNT.fail + ", evidence " + CNT.evidence + ", error " + CNT.error + ", manual " + CNT.manual + ", not run " + CNT.notrun + ")");

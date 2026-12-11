// report.js - EXAMPLE report builder: writes out\output\<run id>\report.html from the log of a scenario run.
// Use: copy to content\report.js and set REPORT: true in scenario.js; the runner starts it after the run. By hand:
//   cscript //nologo content\report.js /out:<out folder> [/run:<run id>]
// Reads only <out>\log\<run id>.log and the files that log names. Writes only report.html. No system-specific values in it: system, client,
// user come from the dumps. A summary table at the top (one line per step: result and what was found, linked to its card), then ONE list, one card per
// step of the scenario: result (PASS/FAIL, Warning, or evidence only), what was checked and found, and the final screenshot visible in the same card.
// Optional, all off until filled in (the maps below): WARN_RULES (a Warning instead of a check for an evidence-only list, the run result is not affected),
// RUN_JUDGED (a step whose run.js judges the screen itself and prints "FINDING: ...", shown as FAIL), STEP_DETAILS (tables read from a step's captured
// dumps and all its captured screens in one collapsed block), FAIL_TEXT and EVIDENCE_LABEL (plain wording for the summary table).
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
    if ((m3 = /^run\.js finished in (\S+)s, exit code (\d+)/.exec(rest))) { st.seconds = m3[1]; if (m3[2] !== "0") { st.failed = true; } continue; }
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
// A warning rule turns an evidence-only step into a result without a check in the engine: PASS when the list on its final screen is empty, WARNING when it is not
// (a person judges); the run result and the exit code are not affected. column = a column title of the grid that holds the list; what = what the rows are.
// Example: { sm12: { column: "USERNAME", what: "lock entries (all clients, all users)" } }   (step folder name -> a column title of the grid and what its rows are)
var WARN_RULES = {};
// A step whose run.js judges the screen itself (no check.js: the comparison needs a value read on the same screen): it prints "FINDING: <message>" and exits with 1
// when the result is bad. The report shows that as FAIL with the message (not as a script error) and a normal run as PASS.
// Example: { <step>: { passText: "the same mode in every slot", exportName: "NAME" } }   (exportName = a value the step exported with exportValues, shown after the pass text; may be "")
var RUN_JUDGED = {};
function stepFolder(st) {
    if (st.dump !== "") { return fso.GetParentFolderName(fso.GetParentFolderName(st.dump)); }
    return st.capDir;
}
function exportedValue(capDir, name) {
    try { return readText(capDir + "\\export_" + name + ".txt").replace(/\s+$/, ""); } catch (e) { return ""; }
}
function gridRowCount(dumpPath, column) {
    var t = readText(dumpPath).split(/\r?\n/), k, m, total = -1;
    for (k = 0; k < t.length - 1; k++) {
        if (t[k].indexOf("[GRID]") === 0 && ("\t" + t[k + 1] + "\t").indexOf("\t" + column + "\t") >= 0) {
            m = /\srows=(\d+)\s/.exec(t[k]);
            if (m) { total = (total < 0 ? 0 : total) + Number(m[1]); }
        }
    }
    return total;
}
var CNT = { pass: 0, fail: 0, evidence: 0, error: 0, manual: 0, notrun: 0, warn: 0 };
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
        if (row.kind === "evidence" && RUN_JUDGED[row.script] && row.parts[0].step) {
            var rj = row.parts[0].step;
            if (rj.failed && /FINDING:/.test(rj.error)) { row.key = "fail"; row.note = rj.error.replace(/^.*?FINDING:\s*/, ""); }
            else if (!rj.failed) { row.key = "pass"; row.note = RUN_JUDGED[row.script].passText + (exportedValue(stepFolder(rj), RUN_JUDGED[row.script].exportName) !== "" ? " ('" + exportedValue(stepFolder(rj), RUN_JUDGED[row.script].exportName) + "')" : "") + "."; }
            else { row.key = "error"; }
        } else if (row.kind === "evidence") {
            row.key = row.parts[0].key;
            if (WARN_RULES[row.script] && row.key === "evidence" && row.parts[0].step.dump !== "") {
                var wn = gridRowCount(row.parts[0].step.dump, WARN_RULES[row.script].column);
                if (wn < 0) { row.key = "warn"; row.note = "The list was not found on the final screen: look at the screenshot."; }
                else if (wn === 0) { row.key = "pass"; row.note = "No " + WARN_RULES[row.script].what + "."; }
                else { row.key = "warn"; row.note = wn + " " + WARN_RULES[row.script].what + ": a person judges (warning, not a failure)."; }
            }
        }
        else if (haveErr) { row.key = "error"; }
        else if (haveFail) { row.key = "fail"; }
        else if (haveNot) { row.key = "notrun"; }
    }
    CNT[row.key]++;
}


// ---- helpers: the screens captured by a step, input-field values and grids read from their dumps
function listCaptures(capDir) {
    var res = [], dd = capDir + "\\screen_dumps", fe, mm, shot;
    if (!fso.FolderExists(dd)) { return res; }
    for (fe = new Enumerator(fso.GetFolder(dd).Files); !fe.atEnd(); fe.moveNext()) {
        mm = /_(\d\d)_(.+)\.txt$/.exec(fe.item().Name);
        if (mm) {
            shot = capDir + "\\screens\\" + fe.item().Name.replace(/\.txt$/, ".png");   // a run without screenshots (tool mode) has none: then only the dump is linked
            res.push({ n: mm[1], label: mm[2].replace(/_/g, " "), dump: fe.item().Path, shot: fso.FileExists(shot) ? shot : "" });
        }
    }
    res.sort(function (a, b) { return a.n < b.n ? -1 : (a.n > b.n ? 1 : 0); });
    return res;
}
function fieldsOf(dumpPath) {
    var t = readText(dumpPath).split(/\r?\n/), f = {}, k, c, inContent = false;
    for (k = 0; k < t.length; k++) {
        if (t[k].indexOf("=== ") === 0) { inContent = (t[k].indexOf("=== CONTENT") === 0); continue; }
        if (!inContent) { continue; }
        c = t[k].split("\t");
        if (c.length >= 4 && c[1] === "GuiTextField" && !f.hasOwnProperty(c[2])) { f[c[2]] = c[3]; }
    }
    return f;
}
function gridOf(dumpPath, idPart) {
    var t = readText(dumpPath).split(/\r?\n/), k, j, c, g = { head: [], rows: [] };
    for (k = 0; k < t.length; k++) {
        if (t[k].indexOf("[GRID]") === 0 && t[k].indexOf(idPart) > 0) {
            for (j = k + 1; j < t.length && t[j] !== "" && t[j].charAt(0) !== "[" && t[j].indexOf("=== ") !== 0; j++) {
                c = t[j].split("\t");
                if (c[0] === "title") { g.head = c.slice(1); }
                else if (/^\d+$/.test(c[0])) { g.rows.push(c.slice(1)); }
            }
            return g;
        }
    }
    return g;
}
function gridHtml(g) {
    var o = ["<table class=\"sm\"><tr>"], a, b;
    for (a = 0; a < g.head.length; a++) { o.push("<th>" + esc(g.head[a]) + "</th>"); }
    o.push("</tr>");
    for (a = 0; a < g.rows.length; a++) {
        o.push("<tr>");
        for (b = 0; b < g.rows[a].length; b++) { o.push("<td>" + esc(g.rows[a][b]) + "</td>"); }
        o.push("</tr>");
    }
    o.push("</table>");
    return o.join("");
}

// ---- optional extra content of a step card, driven by STEP_DETAILS (step folder name -> what to show). Everything is read from the dumps and screens the step captured with
// captureScreen (the label of a capture is part of the file name: "<step>_<time>_<NN>_<label>"):
//   facts:   { from: /regex of a capture label/, fields: [["Label", "FIELD_NAME"], ...] }   a small table of input-field values (by technical field name) from the last matching capture
//   summary: [["text", "FIELD_NAME"], ...]   the same fields as one line in the summary table at the top
//   tables:  [{ title: "...", from: /regex of a capture label/, grid: "<part of the grid id>", collapsed: true|false }]   a table from a grid of the first matching capture
//   gallery: true   all captured screens of the step in one collapsed block (for example a long list captured page by page)
// Example: { sysinfo: { facts: { from: /kernel/i, fields: [["Kernel release", "KINFOSTRUC-KERNEL_RELEASE"]] }, summary: [["kernel", "KINFOSTRUC-KERNEL_RELEASE"]],
//            tables: [{ title: "Components", from: /component/i, grid: "tabpCOMP_VERS", collapsed: true }], gallery: true } }
var STEP_DETAILS = {};
function findCapture(caps, re, last) {
    var k, hit = null;
    for (k = 0; k < caps.length; k++) { if (re.test(caps[k].label)) { hit = caps[k]; if (!last) { break; } } }
    return hit;
}
function detailsHtml(stp, cfg) {
    var caps = listCaptures(stp.capDir), o = [], a, b, hit, f, g;
    if (caps.length === 0) { return "<p class=\"small mut\">No captured screens found.</p>"; }
    if (cfg.facts) {
        hit = findCapture(caps, cfg.facts.from, true);
        if (hit !== null) {
            f = fieldsOf(hit.dump);
            o.push("<table class=\"sm kv\">");
            for (a = 0; a < cfg.facts.fields.length; a++) { o.push("<tr><td>" + esc(cfg.facts.fields[a][0]) + "</td><td><b>" + esc(f.hasOwnProperty(cfg.facts.fields[a][1]) ? f[cfg.facts.fields[a][1]] : "(not found on the screen)") + "</b></td></tr>"); }
            o.push("</table>");
        } else {
            o.push("<p class=\"bad\">The screen with these values was not captured.</p>");
        }
    }
    if (cfg.tables) {
        for (b = 0; b < cfg.tables.length; b++) {
            hit = findCapture(caps, cfg.tables[b].from, false);
            if (hit === null) { o.push("<p class=\"bad\">" + esc(cfg.tables[b].title) + ": the screen was not captured.</p>"); continue; }
            g = gridOf(hit.dump, cfg.tables[b].grid);
            if (cfg.tables[b].collapsed) { o.push("<details><summary>" + esc(cfg.tables[b].title) + " (" + g.rows.length + " rows) - click to show</summary>" + gridHtml(g) + "</details>"); }
            else { o.push("<h3>" + esc(cfg.tables[b].title) + " (" + g.rows.length + ")</h3>" + gridHtml(g)); }
        }
    }
    if (cfg.gallery) {
        o.push("<details><summary>Screens (" + caps.length + ") - click to show</summary>");
        for (a = 0; a < caps.length; a++) {
            o.push("<div class=\"small mut\">" + esc(caps[a].label) + " &middot; <a href=\"" + rel(caps[a].dump) + "\">screen dump</a></div>" + (caps[a].shot === "" ? "" : "<a href=\"" + rel(caps[a].shot) + "\"><img loading=\"lazy\" alt=\"" + esc(caps[a].label) + "\" src=\"" + rel(caps[a].shot) + "\"></a>"));
        }
        o.push("</details>");
    }
    return o.join("");
}
function detailsSummary(stp, cfg) {
    var caps, hit, f, a, parts = [];
    if (!cfg.summary || !cfg.facts) { return ""; }
    caps = listCaptures(stp.capDir);
    hit = findCapture(caps, cfg.facts.from, true);
    if (hit === null) { return ""; }
    f = fieldsOf(hit.dump);
    for (a = 0; a < cfg.summary.length; a++) { parts.push(cfg.summary[a][0] + " " + (f[cfg.summary[a][1]] || "?")); }
    return parts.join("; ");
}

// ---- html
var LABEL = { pass: "PASS", fail: "FAIL", warn: "Warning", evidence: "Evidence only", error: "Script error", manual: "Manual", notrun: "Not run" };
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
p(".card{background:var(--card);border:1px solid var(--line);border-left-width:5px;border-radius:8px;padding:10px 14px;margin:10px 0}.k-pass{border-left-color:var(--pass)}.k-fail{border-left-color:var(--fail)}.k-evidence{border-left-color:var(--ev)}.k-error{border-left-color:var(--err)}.k-notrun{border-left-color:var(--non)}");
p(".head{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.head b{font-size:15px}.head .chip{margin-left:auto}.num{color:var(--mut)}.what{margin:6px 0 2px}.as{font:12px/1.4 Consolas,monospace;word-break:break-word;color:var(--mut)}.card img{display:block;width:100%;max-width:1100px;margin:8px 0 4px}");
p(".t-warn b,.c-warn{color:var(--wrn)}.k-warn{border-left-color:var(--wrn)}:root{--wrn:#b26a00}@media (prefers-color-scheme:dark){:root{--wrn:#f0b04a}}");
p("h3{font-size:13px;margin:12px 0 4px}table.sm{width:auto;max-width:100%}table.sm th,table.sm td{padding:3px 9px;font-size:12px}table.kv td:first-child{color:var(--mut);width:190px}details>table{margin-top:6px}");
p("</style></head><body><main>");
p("<h1>Check report</h1>");
p("<div class=\"mut\">System <b>" + esc(sys.sid) + "</b> client " + esc(sys.client) + " &middot; user " + esc(sys.user) + " &middot; server " + esc(sys.server) + " &middot; " + esc(info.start) + " to " + esc(info.end) + " &middot; run " + esc(info.runId) + " &middot; engine " + esc(info.engine) + "</div>");
p("<div class=\"mut small\">Scenario " + esc(info.scenario) + ": " + esc(info.description) + "</div>");
if (info.noSystem !== "") {
    p("<div class=\"note\"><b>This run had no system parameters.</b> " + esc(info.noSystem) + " The results below use only the defaults recorded in the steps (for example absolute dates), and a check that needs a system value fails for that reason: read those lines as not set up for this system, not as findings.</div>");
}
p("<div class=\"tiles\">");
var order = ["pass", "fail", "warn", "evidence", "error", "manual", "notrun"], o;
for (o = 0; o < order.length; o++) {
    if ((order[o] === "notrun" || order[o] === "manual") && CNT[order[o]] === 0) { continue; }
    p("<div class=\"tile t-" + order[o] + "\"><b>" + CNT[order[o]] + "</b>" + LABEL[order[o]] + "</div>");
}
p("<div class=\"tile\"><b>" + ROWS.length + "</b>steps</div></div>");
p("<div class=\"small\">Scenario result: <b class=\"" + (info.result === "OK" ? "ok" : "bad") + "\">" + esc(info.result) + "</b> (exit code " + esc(info.exitCode) + ")</div>");
p("<p class=\"mut small\">A FAIL is a finding for a person to look at, not a defect of the automation. A <b>Warning</b> is a result that needs a person's judgement and does not fail the run. <b>Evidence only</b> lines have no PASS/FAIL rule: read the screenshot and judge it." + (CNT.manual > 0 ? " <b>Manual</b> lines are not scripted (listed at the end)." : "") + "</p>");
// ---- summary of all checks (one line per step, linked to its card)
// Plain wording of what a failed check of a step means (the summary table); the count and the first thing found are added from the failed assertions.
// Example: { <step>: "short dumps found" }   (step folder name -> plain wording of what a failed check of that step means)
var FAIL_TEXT = {};
function findingDetail(asserts, script) {
    var t, s, m, c, count = "", detail = "";
    for (t = 0; t < asserts.length; t++) {
        if (asserts[t].ok) { continue; }
        s = String(asserts[t].text);
        m = /(\d+) rows$/.exec(s);
        if (m && count === "") { count = m[1]; }
        m = /found: (.*)$/.exec(s);
        if (m && detail === "" && m[1].indexOf(" | ") > 0) {
            c = m[1].split(" | ");
            detail = (c.length >= 4 && c[1].indexOf("Gui") === 0) ? c[3].replace(/^\s+|\s+$/g, "") : (c[2] + (/^\d+$/.test(c[4] || "") ? " (" + c[4] + ")" : "")).replace(/^\s+|\s+$/g, "");
        }
    }
    return (FAIL_TEXT[script] || "see details") + (count !== "" ? ": " + count : "") + (detail !== "" ? " - first: " + cut(detail, 90) : "");
}
function summaryInfo(R) {
    var pt = R.parts[0], stp = pt ? pt.step : null, ck, t, bad = [], first = "";
    if (R.kind === "manual") { return R.reason; }
    if (!stp) { return "step was not run"; }
    if (R.note) { return cut(R.note, 170); }
    if (stp.failed) { return "script error: " + cut(stp.error, 110); }
    if (STEP_DETAILS[R.script] && stp.capDir !== "") {
        var ds = detailsSummary(stp, STEP_DETAILS[R.script]);
        if (ds !== "") { return ds + "; evidence only, details below"; }
    }
    if (R.key === "evidence") { return "evidence only, read the screens"; }
    for (ck = 0; ck < pt.checks.length; ck++) {
        if (pt.checks[ck].values !== "" && first === "") { first = pt.checks[ck].values; }
        for (t = 0; t < pt.checks[ck].asserts.length; t++) { bad.push(pt.checks[ck].asserts[t]); }
    }
    if (R.key === "pass") { return first !== "" ? first : "all assertions passed"; }
    return findingDetail(bad, R.script);
}
// Example: { <step>: "lock entries, all clients and users" }   (step folder name -> what an evidence-only or run-judged step shows, for the "Check" column)
var EVIDENCE_LABEL = {};
function summaryLabel(R) {
    var pt = R.parts[0], lab = (pt && pt.checks.length > 0) ? pt.checks[0].label : "";
    if (lab === "") { return EVIDENCE_LABEL[R.script] || ""; }
    lab = lab.replace(/^[^:]*:\s*/, "");
    return lab.replace(/\.\s.*$/, "");
}
p("<h2>Summary</h2><table><tr><th>#</th><th>Step</th><th>Check</th><th>Result</th><th>Found</th></tr>");
for (r = 0; r < ROWS.length; r++) {
    var S = ROWS[r];
    p("<tr><td class=\"n\">" + esc(S.n) + "</td><td><a href=\"#step-" + esc(S.n) + "\"><b>" + esc(S.item) + "</b></a></td><td>" + esc(S.kind === "manual" ? "manual" : summaryLabel(S)) + "</td><td><span class=\"chip c-" + S.key + "\">" + LABEL[S.key] + "</span></td><td class=\"small\">" + esc(summaryInfo(S)) + "</td></tr>");
}
p("</table>");
p("<h2>Details: checks and evidence</h2>");
var r, part, ck, t3, links;
for (r = 0; r < ROWS.length; r++) {
    var R = ROWS[r];
    if (R.kind === "manual") { continue; }
    var pt = R.parts[0], stp = pt.step;
    p("<section class=\"card k-" + R.key + "\" id=\"step-" + esc(R.n) + "\"><div class=\"head\"><span class=\"num\">#" + R.n + "</span><b>" + esc(R.item) + "</b><span class=\"chip c-" + R.key + "\">" + LABEL[R.key] + "</span></div>");
    if (!stp) {
        p("<p class=\"small mut\">Step was not run.</p>");
    } else {
        if (R.kind === "evidence") { p("<div class=\"what\">" + (R.note ? esc(R.note) : "No automatic check: a person judges the screen below.") + "</div>"); }
        for (ck = 0; ck < pt.checks.length; ck++) {
            var C = pt.checks[ck];
            p("<div class=\"what\">" + esc(C.label) + (C.values !== "" ? " &mdash; found: <b>" + esc(C.values) + "</b>" : "") + "</div>");
            for (t3 = 0; t3 < C.asserts.length; t3++) { p("<div class=\"as\"><span class=\"" + (C.asserts[t3].ok ? "ok" : "bad") + "\">" + (C.asserts[t3].ok ? "PASS" : "FAIL") + "</span> " + esc(cut(C.asserts[t3].text, 300)) + "</div>"); }
        }
        if (stp.failed) { p("<pre class=\"bad\">" + esc(cut(stp.error, 600)) + "</pre>"); }
        if (STEP_DETAILS[stp.script] && stp.capDir !== "") { p(detailsHtml(stp, STEP_DETAILS[stp.script])); }
        else if (stp.shot !== "") { p("<a href=\"" + rel(stp.shot) + "\"><img loading=\"lazy\" alt=\"final screen of " + esc(stp.script) + "\" src=\"" + rel(stp.shot) + "\"></a>"); }
        links = [];
        if (stp.dump !== "") { links.push("<a href=\"" + rel(stp.dump) + "\">screen dump</a>"); }
        if (stp.dump !== "") { links.push("<a href=\"" + rel(fso.GetParentFolderName(fso.GetParentFolderName(stp.dump)) + "\\effective_config.js") + "\">parameters used</a>"); }
        if (stp.shot !== "") { links.push("<a href=\"" + rel(stp.shot) + "\">full-size screenshot</a>"); }
        p("<div class=\"small mut\">" + links.join(" &middot; ") + (stp.seconds !== "" ? " &middot; " + esc(stp.seconds) + " s" : "") + "</div>");
    }
    p("</section>");
}
if (CNT.manual > 0) {
    p("<h2>Manual lines (not scripted)</h2><ul>");
    for (r = 0; r < ROWS.length; r++) {
        if (ROWS[r].kind === "manual") { p("<li><b>#" + ROWS[r].n + "</b> " + esc(ROWS[r].item) + " &mdash; expected: " + esc(ROWS[r].expected) + ". <span class=\"mut\">" + esc(ROWS[r].reason) + "</span></li>"); }
    }
    p("</ul>");
}
p("<p class=\"mut small\">Log: out\\log\\" + esc(info.runId) + ".log &middot; the evidence contains system data: do not share it outside the project.</p>");
p("</main></body></html>");

writeText(RUNDIR + "\\report.html", h.join("\n"));
WScript.Echo("report written: " + RUNDIR + "\\report.html (pass " + CNT.pass + ", fail " + CNT.fail + ", warning " + CNT.warn + ", evidence " + CNT.evidence + ", error " + CNT.error + ", manual " + CNT.manual + ", not run " + CNT.notrun + ")");

// content\report.js - OPTIONAL report builder (built after the run when this file exists; REPORT: false in scenario.js switches it off).
// It is content, not engine: change it to the layout you want. It gets the run record as plain data and returns the HTML text; it does not touch SAP.
// Run record: engine, started, system {sid, client, user, host, release, db, os}, scenario {name, description} or null, counts, warnings[],
//   tasks[] {id, title, description, status, found, notes[], verify[], assumptions[], verdict, fms[{name, access}], params[{name, value, origin, meaning}],
//            datasets[{id, title, primary, columns [{NAME, TITLE, TYPE, MEANING}], titles {NAME: title given by the task}, rows [objects], count, file, fileNote}], callsFrom, callsTo, ms},
//   calls[] {no, task, label, fm, inputs, result, exception, error, ms, tables, warns[]}.
// JScript ES3, ASCII only. Self-contained (its own helpers).

function buildReport(RUN) {
    var MAX_ROWS_SHOWN = 100;   // rows of a dataset listed in the report (the dataset file has all)

    function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
    function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }

    function chip(status) {
        var cls = status === "OK" ? "ok" : (status === "FINDINGS" ? "warn" : (status === "ERROR" ? "err" : "na"));
        return '<span class="chip ' + cls + '">' + esc(status) + "</span>";
    }

    // columns of a dataset that are present in its rows, with the title (a title given by the task wins over the descriptor's)
    function shownColumns(ds) {
        var out = [], first = ds.rows.length > 0 ? ds.rows[0] : null, i, k;
        if (ds.columns && ds.columns.length > 0 && first !== null) {
            for (i = 0; i < ds.columns.length; i++) { if (has(first, ds.columns[i].NAME)) { out.push([ds.columns[i].NAME, ds.titles[ds.columns[i].NAME] || ds.columns[i].TITLE]); } }
        }
        if (out.length === 0 && first !== null) { i = 0; for (k in first) { if (has(first, k) && i < 10) { out.push([k, k]); i++; } } }
        return out;
    }

    var h = [], i, j, k, r, T, ds, cols, shown, c, writes = false, overall;
    overall = RUN.counts.ERROR > 0 ? "errors" : (RUN.counts.FINDINGS > 0 ? "findings" : "nothing found");
    h.push('<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>RFC automation report</title><style>');
    h.push(':root{--bg:#f6f7f9;--fg:#1d2330;--mut:#667085;--card:#fff;--line:#e2e5ea;--ok:#1a7f4b;--okb:#e5f5ec;--warn:#9a6700;--warnb:#fff4d6;--err:#b42318;--errb:#fde7e5;--na:#475467;--nab:#eceff3}');
    h.push('@media(prefers-color-scheme:dark){:root{--bg:#14171c;--fg:#e6e9ef;--mut:#9aa3b2;--card:#1d222b;--line:#2b323d;--ok:#5fd39a;--okb:#16352a;--warn:#f2c14e;--warnb:#3a2f12;--err:#ff8a80;--errb:#3d1a18;--na:#b4bccb;--nab:#2a303a}}');
    h.push('body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.45 system-ui,Segoe UI,sans-serif}main{max-width:1100px;margin:0 auto;padding:24px 16px 48px}');
    h.push('h1{margin:0 0 4px;font-size:22px}h2{margin:0;font-size:16px}.mut{color:var(--mut)}.card{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:14px 16px;margin:14px 0}');
    h.push('.chip{display:inline-block;padding:1px 9px;border-radius:10px;font-size:12px;font-weight:600}.ok{color:var(--ok);background:var(--okb)}.warn{color:var(--warn);background:var(--warnb)}.err{color:var(--err);background:var(--errb)}.na{color:var(--na);background:var(--nab)}');
    h.push('table{border-collapse:collapse;width:100%;margin:8px 0}th,td{text-align:left;padding:5px 8px;border-bottom:1px solid var(--line);vertical-align:top;font-size:13px}th{color:var(--mut);font-weight:600}');
    h.push('.scroll{overflow-x:auto}ul{margin:6px 0 0;padding-left:20px}code{font:12px Consolas,monospace}a{color:inherit}.head{display:flex;gap:10px;align-items:center;flex-wrap:wrap}details{margin:6px 0}summary{cursor:pointer;color:var(--mut)}');
    h.push('</style></head><body><main>');

    for (i = 0; i < RUN.tasks.length; i++) { for (j = 0; j < RUN.tasks[i].fms.length; j++) { if (RUN.tasks[i].fms[j].access !== "read") { writes = true; } } }
    h.push("<h1>RFC automation report" + (RUN.scenario ? " - " + esc(RUN.scenario.name) : "") + "</h1>");
    h.push('<div class="mut">System ' + esc(RUN.system.sid) + ", client " + esc(RUN.system.client) + ", user " + esc(RUN.system.user) + ", host " + esc(RUN.system.host) + ", language " + esc(RUN.system.language || "not reported") + " | release " + esc(RUN.system.release) + ", " + esc(RUN.system.db) + ", " + esc(RUN.system.os) + " | run " + esc(RUN.started) + " | " + (writes ? "contains tasks that declare write access" : "all declared function modules are marked read") + ", " + RUN.calls.length + " RFC calls | engine " + esc(RUN.engine) + "</div>");
    if (RUN.scenario && RUN.scenario.description) { h.push('<div class="mut">' + esc(RUN.scenario.description) + "</div>"); }
    h.push("<p>Result: <b>" + overall + "</b> - " + RUN.counts.OK + " OK, " + RUN.counts.FINDINGS + " with findings, " + RUN.counts["NOT CHECKED"] + " not checked, " + RUN.counts.ERROR + " errors. A finding is something for a person to look at, not a defect of the check.</p>");
    for (i = 0; i < RUN.warnings.length; i++) { h.push('<p class="mut">Warning: ' + esc(RUN.warnings[i]) + "</p>"); }

    h.push('<div class="card"><table><tr><th>#</th><th>Task</th><th>Function modules</th><th>Result</th><th>Found</th></tr>');
    for (i = 0; i < RUN.tasks.length; i++) {
        T = RUN.tasks[i];
        c = [];
        for (j = 0; j < T.fms.length; j++) { c.push(T.fms[j].name); }
        h.push('<tr><td>' + (i + 1) + '</td><td><a href="#' + esc(T.id) + '">' + esc(T.title) + "</a></td><td><code>" + esc(c.join(", ")) + "</code></td><td>" + chip(T.status) + "</td><td>" + esc(T.found) + "</td></tr>");
    }
    h.push("</table></div>");

    for (i = 0; i < RUN.tasks.length; i++) {
        T = RUN.tasks[i];
        h.push('<div class="card" id="' + esc(T.id) + '"><div class="head"><h2>' + esc(T.title) + "</h2>" + chip(T.status) + "</div>");
        h.push("<p>" + esc(T.description) + "</p>");
        h.push("<p><b>Found:</b> " + esc(T.found) + "</p>");
        if (T.callsFrom <= T.callsTo) { h.push('<p class="mut">Calls ' + T.callsFrom + (T.callsTo > T.callsFrom ? " to " + T.callsTo : "") + " (" + (T.callsTo - T.callsFrom + 1) + " call(s)), task time " + T.ms + " ms.</p>"); }
        else { h.push('<p class="mut">The task made no RFC call.</p>'); }
        for (j = 0; j < T.notes.length; j++) { h.push('<p class="mut">' + esc(T.notes[j]) + "</p>"); }
        for (j = 0; j < T.datasets.length; j++) {
            ds = T.datasets[j];
            if (ds.primary && ds.rows.length > 0) {
                cols = shownColumns(ds);
                shown = Math.min(ds.rows.length, MAX_ROWS_SHOWN);
                h.push('<div class="scroll"><table><tr>');
                for (k = 0; k < cols.length; k++) { h.push("<th>" + esc(cols[k][1]) + "</th>"); }
                h.push("</tr>");
                for (r = 0; r < shown; r++) {
                    h.push("<tr>");
                    for (k = 0; k < cols.length; k++) { h.push("<td>" + esc(ds.rows[r][cols[k][0]]) + "</td>"); }
                    h.push("</tr>");
                }
                h.push("</table></div>");
                if (ds.rows.length > shown) { h.push('<p class="mut">Showing ' + shown + " of " + ds.rows.length + " rows.</p>"); }
            }
            if (ds.file !== "") { h.push('<p class="mut">' + esc(ds.title) + ": " + ds.count + ' row(s), file <a href="datasets/' + esc(ds.file) + '">datasets/' + esc(ds.file) + "</a>" + (ds.fileNote ? " (" + esc(ds.fileNote) + ")" : "") + "</p>"); }
            if (ds.columns && ds.columns.length > 0) {
                h.push("<details><summary>Columns of " + esc(ds.title) + "</summary><table><tr><th>Column</th><th>Title</th><th>Type</th><th>Meaning</th></tr>");
                for (k = 0; k < ds.columns.length; k++) { h.push("<tr><td><code>" + esc(ds.columns[k].NAME) + "</code></td><td>" + esc(ds.titles[ds.columns[k].NAME] || ds.columns[k].TITLE) + "</td><td>" + esc(ds.columns[k].TYPE || "") + "</td><td>" + esc(ds.columns[k].MEANING || "") + "</td></tr>"); }
                h.push("</table></details>");
            }
        }
        if (T.verify.length > 0) { h.push('<p class="mut">Verification: ' + esc(T.verify.join("; ")) + "</p>"); }
        if (T.assumptions.length > 0) {
            h.push('<div class="mut">Assumptions and limits:<ul>');
            for (j = 0; j < T.assumptions.length; j++) { h.push("<li>" + esc(T.assumptions[j]) + "</li>"); }
            h.push("</ul></div>");
        }
        if (T.verdict !== "") { h.push('<p class="mut">Result rule: ' + esc(T.verdict) + "</p>"); }
        if (T.params.length > 0) {
            h.push("<details><summary>Parameters used</summary><table><tr><th>Name</th><th>Value</th><th>Origin</th><th>Meaning</th></tr>");
            for (j = 0; j < T.params.length; j++) { h.push("<tr><td><code>" + esc(T.params[j].name) + "</code></td><td>" + esc(T.params[j].value) + "</td><td>" + esc(T.params[j].origin) + "</td><td>" + esc(T.params[j].meaning) + "</td></tr>"); }
            h.push("</table></details>");
        }
        h.push("</div>");
    }

    h.push('<div class="card"><h2>Calls made</h2><div class="scroll"><table><tr><th>#</th><th>Task</th><th>Function module</th><th>Inputs</th><th>Result</th><th>ms</th><th>Tables (rows)</th></tr>');
    for (i = 0; i < RUN.calls.length; i++) {
        c = RUN.calls[i];
        h.push("<tr><td>" + c.no + "</td><td>" + esc(c.task === "" ? "engine" : c.task) + "</td><td><code>" + esc(c.fm) + "</code></td><td>" + esc(c.inputs) + "</td><td>" + esc(c.result + (c.exception ? " " + c.exception : "") + (c.error ? " " + c.error : "")) + "</td><td>" + c.ms + "</td><td>" + esc(c.tables) + "</td></tr>");
    }
    h.push('</table></div><p class="mut">Full trace: <a href="trace.log">trace.log</a>, console output: <a href="console.log">console.log</a>, machine-readable record of this run: <a href="run.json">run.json</a>. The trace is written by the engine around every call, independent of the tasks.</p></div>');
    h.push("</main></body></html>");
    return h.join("\r\n");
}

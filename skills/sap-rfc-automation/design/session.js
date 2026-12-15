// session.js - DESIGN-TIME RFC session (sandbox use). Logs on ONCE through the SAP dialog, then serves requests that arrive as files in the exchange folder
// until it is told to quit, so Claude can explore the system without a new logon per question.
//
//   Start: double-click start_session.cmd (own window, taskbar entry; closing the window ends the session)
//          or: cscript //nologo session.js   (64-bit cscript)
//   Talk to it: cscript //nologo ask.js <command> [arguments]        (see ask.js)
//
// Commands: status | search <pattern> | describe <FM> | call <FM> [in.NAME=v] [in.STRUCT.FIELD=v] [table.NAME=F=v;F=v] [opt.max=N] | quit
// Allowed FMs: built-in metadata FMs, the entries of allowlist.txt, and FMs you approve in a popup on this machine.
// Everything done is traced to trace\session_<time>.log. Describe results are saved to catalogue\.
// Files: exchange\requests\<id>.req (request), exchange\responses\<id>.res (response), exchange\alive.txt (heartbeat).

var fso = new ActiveXObject("Scripting.FileSystemObject");
var shell = new ActiveXObject("WScript.Shell");

var ROOT = fso.GetParentFolderName(WScript.ScriptFullName);
var IN_DIR = ROOT + "\\exchange\\requests";
var OUT_DIR = ROOT + "\\exchange\\responses";
var ALIVE_FILE = ROOT + "\\exchange\\alive.txt";
var CAT_DIR = ROOT + "\\catalogue";
var TRACE_DIR = ROOT + "\\trace";
var ALLOW_FILE = ROOT + "\\allowlist.txt";
var TITLE = "RFC design session";
var BUILTIN = { RFC_FUNCTION_SEARCH: 1, RFC_GET_FUNCTION_INTERFACE: 1, RFC_SYSTEM_INFO: 1 };
var IDLE_LIMIT_MS = 6 * 3600 * 1000;

// ---------- helpers ----------
function two(n) { return ("0" + n).slice(-2); }
function stamp(d) { return d.getFullYear() + two(d.getMonth() + 1) + two(d.getDate()) + "_" + two(d.getHours()) + two(d.getMinutes()) + two(d.getSeconds()); }
function msg(e) { return (e.message || e.description || String(e)) + " [0x" + ((e.number >>> 0).toString(16)) + "]"; }
function quiet(f) { try { return { ok: true, v: f() }; } catch (e) { return { ok: false, err: msg(e) }; } }
function show(v) {
    if (v === null || typeof v === "undefined") { return "(null)"; }
    if (typeof v === "object") { return "[object]"; }
    return String(v).replace(/\s+$/, "");
}
function prop(o, name) { var r = quiet(function () { return o[name]; }); return r.ok ? show(r.v) : "n/a"; }
function ascii(s) { return String(s).replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?"); }

function ensureFolder(path) {
    if (fso.FolderExists(path)) { return; }
    var parent = fso.GetParentFolderName(path);
    if (parent !== "") { ensureFolder(parent); }
    fso.CreateFolder(path);
}

function readText(path) {
    var f = fso.OpenTextFile(path, 1), t;
    t = f.AtEndOfStream ? "" : f.ReadAll();
    f.Close();
    return t;
}

function writeText(path, text) {
    var f = fso.CreateTextFile(path, true, false);
    f.Write(ascii(text));
    f.Close();
}

function safeName(fm) { return fm.replace(/[\/\\:*?"<>|]/g, "_"); }

var TRACE_FILE = "";
function trace(cmd, fm, result, ms, note) {
    try {
        var f = fso.OpenTextFile(TRACE_FILE, 8, true);
        f.WriteLine(ascii(stamp(new Date()) + " | " + cmd + " | " + fm + " | " + result + " | " + ms + " ms | " + note));
        f.Close();
    } catch (e) { }
}

// ---------- COM table helpers (access forms proven by the probes) ----------
function items(coll) {
    var n = quiet(function () { return coll.Count; });
    var list = [], i, it;
    if (!n.ok || typeof n.v !== "number") { return list; }
    for (i = 1; i <= n.v; i++) {
        it = quiet(function () { return coll.Item(i); });
        list.push(it.ok ? it.v : null);
    }
    return list;
}

function columnNames(t) {
    var n = quiet(function () { return t.ColumnCount; });
    var names = [], i, r;
    if (!n.ok || typeof n.v !== "number") { return names; }
    for (i = 1; i <= n.v; i++) {
        r = quiet(function () { return show(t.Columns.Item(i).Name); });
        names.push(r.ok ? r.v : "?col" + i);
    }
    return names;
}

// false when the COM object could not give the field names (structures)
function namesReadable(names) {
    var i;
    for (i = 0; i < names.length; i++) { if (names[i].substring(0, 4) === "?col") { return false; } }
    return names.length > 0;
}

// { total, names, rows: first `limit` rows as objects } or null when the object is not a table
function tableRows(t, limit) {
    var names = columnNames(t), count = quiet(function () { return t.RowCount; }), rows = [], r, c, o, v;
    if (!count.ok || typeof count.v !== "number") { return null; }
    for (r = 1; r <= count.v && r <= limit; r++) {
        o = {};
        for (c = 0; c < names.length; c++) {
            v = quiet(function () { return show(t.Value(r, names[c])); });
            o[names[c]] = v.ok ? v.v : "(unreadable)";
        }
        rows.push(o);
    }
    return { total: count.v, names: names, rows: rows };
}

function rowText(o) {
    var f, parts = [];
    for (f in o) { if (o.hasOwnProperty(f) && o[f] !== "") { parts.push(f + "=" + o[f]); } }
    return parts.join("; ");
}

function tableOf(fn, name) {
    var r = quiet(function () { return fn.Tables(name); });
    return r.ok ? r.v : null;
}

// ---------- allowlist ----------
function loadAllow() {
    var map = {}, k, ls, i, m;
    for (k in BUILTIN) { if (BUILTIN.hasOwnProperty(k)) { map[k] = "read"; } }
    if (fso.FileExists(ALLOW_FILE)) {
        ls = readText(ALLOW_FILE).split(/\r?\n/);
        for (i = 0; i < ls.length; i++) {
            m = /^\s*([^\s#]+)\s+(read|write)\b/i.exec(ls[i]);
            if (m) { map[m[1].toUpperCase()] = m[2].toLowerCase(); }
        }
    }
    return map;
}

function addToAllowlist(fm) {
    var f = fso.OpenTextFile(ALLOW_FILE, 8, true);
    f.WriteLine(fm + " read   # approved in popup " + stamp(new Date()));
    f.Close();
}

// Add returns the same call object for the same function module, with the tables of the previous call: always start from a new one.
function newFunction(name) {
    quiet(function () { funcs.Remove(name); return true; });
    return funcs.Add(name);
}

// ---------- logon ----------
var SYS ={ sid: "?", host: "?", client: "?", user: "?" };
var logonCtrl, conn, funcs;

function logonNow() {
    try { logonCtrl = new ActiveXObject("SAP.LogonControl.1"); } catch (e) { WScript.Echo("ERROR: SAP.LogonControl.1: " + msg(e)); WScript.Quit(1); }
    conn = logonCtrl.NewConnection();
    WScript.Echo("Opening SAP logon dialog...");
    if (!conn.Logon(0, false)) { WScript.Echo("Logon cancelled or failed"); WScript.Quit(1); }
    funcs = new ActiveXObject("SAP.Functions");
    funcs.Connection = conn;
    var fn = newFunction("RFC_SYSTEM_INFO");
    if (fn.Call()) {
        var si = fn.Imports("RFCSI_EXPORT");
        SYS.sid = show(si.Value("RFCSYSID"));
        try { SYS.host = show(si.Value("RFCHOST2")); } catch (e) { SYS.host = ""; }   // RFCHOST is cut at 8 characters, RFCHOST2 holds 32
        if (SYS.host === "" || SYS.host === "(null)") { SYS.host = show(si.Value("RFCHOST")); }
    }
    SYS.client = prop(conn, "Client");
    SYS.user = prop(conn, "User");
}

// ---------- requests ----------
function parseReq(text) {
    var req = { id: "", cmd: "", args: [], ins: {}, tables: {}, opts: {} };
    var ls = text.split(/\r?\n/), i, line, p, k, v, name;
    for (i = 0; i < ls.length; i++) {
        line = ls[i];
        p = line.indexOf("=");
        if (p < 0) { continue; }
        k = line.substring(0, p);
        v = line.substring(p + 1);
        if (k === "id") { req.id = v; }
        else if (k === "cmd") { req.cmd = v; }
        else if (k === "arg") { req.args.push(v); }
        else if (k.substring(0, 3) === "in.") { req.ins[k.substring(3)] = v; }
        else if (k.substring(0, 6) === "table.") {
            name = k.substring(6);
            if (!req.tables.hasOwnProperty(name)) { req.tables[name] = []; }
            req.tables[name].push(v);
        }
        else if (k.substring(0, 4) === "opt.") { req.opts[k.substring(4)] = v; }
    }
    return req;
}

function optNum(req, name, dflt) {
    var n = req.opts.hasOwnProperty(name) ? parseInt(req.opts[name], 10) : dflt;
    return isNaN(n) ? dflt : n;
}

// ---------- commands ----------
function cmdStatus() {
    var allow = loadAllow(), n = 0, k;
    for (k in allow) { if (allow.hasOwnProperty(k)) { n++; } }
    return { status: "OK", lines: [
        "system=" + SYS.sid + " host=" + SYS.host + " client=" + SYS.client + " user=" + SYS.user,
        "allowlist entries (incl. built-in): " + n,
        "trace: " + TRACE_FILE
    ] };
}

function cmdSearch(req) {
    var pattern = req.args[0], fn, cr, tr, i, lines = [], max = optNum(req, "max", 100);
    if (!pattern) { return { status: "ERROR", lines: ["usage: search <pattern>   e.g. search *ST22*"] }; }
    fn = newFunction("RFC_FUNCTION_SEARCH");
    fn.Exports("FUNCNAME").Value = pattern;
    cr = quiet(function () { return fn.Call(); });
    if (!cr.ok) { return { status: "ERROR", lines: [cr.err] }; }
    if (!cr.v) { return { status: "OK", lines: ["no RFC-enabled function matches " + pattern + " (" + prop(fn, "Exception") + ")"] }; }
    tr = tableRows(fn.Tables("FUNCTIONS"), max);
    lines.push(tr.total + " RFC-enabled function(s) match " + pattern + (tr.total > max ? " (showing " + max + ")" : ""));
    for (i = 0; i < tr.rows.length; i++) { lines.push("  " + tr.rows[i].FUNCNAME + " | " + tr.rows[i].GROUPNAME + " | " + tr.rows[i].STEXT); }
    return { status: "OK", lines: lines };
}

function cmdDescribe(req) {
    var name = (req.args[0] || "").toUpperCase(), fn, cr, rows, i, p, remote, target, kinds, k, list, j, it, names, line, hint, lines = [];
    if (!name) { return { status: "ERROR", lines: ["usage: describe <FM>"] }; }
    fn = newFunction("RFC_GET_FUNCTION_INTERFACE");
    fn.Exports("FUNCNAME").Value = name;
    cr = quiet(function () { return fn.Call(); });
    if (!cr.ok) { return { status: "ERROR", lines: [cr.err] }; }
    if (!cr.v) { return { status: "ERROR", lines: [name + ": " + prop(fn, "Exception")] }; }
    remote = prop(fn.Imports("REMOTE_CALL"), "Value");
    lines.push(name + "   RFC-enabled=" + (remote === "R" ? "yes" : "NO (REMOTE_CALL=[" + remote + "])") + "   update_task=[" + prop(fn.Imports("UPDATE_TASK"), "Value") + "]");
    lines.push("class: I import, E export, C changing, T table, X exception.  exid: C char, N numc, D date, T time, P packed, I int, u flat structure, v deep structure, h table type");
    rows = tableRows(fn.Tables("PARAMS"), 1000).rows;
    for (i = 0; i < rows.length; i++) {
        p = rows[i];
        hint = "";
        if (p.EXID === "h" && p.PARAMCLASS !== "T") { hint = "   <-- table type as import/export: NOT readable through SAP.Functions (observed); as TABLES parameter it is readable"; }
        else if (p.EXID === "v") { hint = "   <-- deep structure: unverified"; }
        lines.push("  " + p.PARAMCLASS + "  " + p.PARAMETER + "  type=" + p.TABNAME + (p.FIELDNAME !== "" && p.FIELDNAME !== "(null)" ? "-" + p.FIELDNAME : "") + "  exid=" + p.EXID + "  len=" + p.INTLENGTH + (p.OPTIONAL === "X" ? "  optional" : "") + (p.DEFAULT !== "" ? "  default=" + p.DEFAULT : "") + (p.PARAMTEXT !== "" ? "  | " + p.PARAMTEXT : "") + hint);
    }
    if (remote === "R") {
        target = newFunction(name);
        kinds = ["Exports", "Imports", "Tables"];
        for (k = 0; k < kinds.length; k++) {
            list = items(target[kinds[k]]);
            for (j = 0; j < list.length; j++) {
                it = list[j];
                if (it === null) { continue; }
                names = columnNames(it);
                if (names.length === 0) { continue; }
                line = namesReadable(names) ? names.join(", ") : "(" + names.length + " fields, names not readable through COM)";
                lines.push("  COM fields " + kinds[k] + " " + prop(it, "Name") + ": " + line);
            }
        }
    }
    try { writeText(CAT_DIR + "\\" + safeName(name) + ".txt", "system=" + SYS.sid + " time=" + stamp(new Date()) + "\r\n" + lines.join("\r\n")); } catch (e) { lines.push("(catalogue file not written: " + msg(e) + ")"); }
    return { status: "OK", lines: lines };
}

function approve(fm, cls, req) {
    var names = [], k, text, answer;
    for (k in req.ins) { if (req.ins.hasOwnProperty(k)) { names.push(k); } }
    for (k in req.tables) { if (req.tables.hasOwnProperty(k)) { names.push("table " + k); } }
    text = "Claude asks to CALL " + fm + "\non " + SYS.sid + " (client " + SYS.client + ", user " + SYS.user + ")\ninputs: " + (names.length ? names.join(", ") : "none") + "\n\n" +
        (cls === "write" ? "This FM is marked WRITE on the allowlist. Allow this call?" : "It is not on the allowlist. SAP does not say whether an FM changes data. Allow it and remember it as READ?");
    answer = shell.Popup(text, 120, TITLE, 4 + 32);   // Yes/No + question; 120 s timeout counts as No
    return answer === 6;
}

function dumpResult(fn, lines, max) {
    var list = items(fn.Imports), j, it, names, tr, k, parts, i, v;
    for (j = 0; j < list.length; j++) {
        it = list[j];
        if (it === null) { continue; }
        names = columnNames(it);
        if (names.length === 0) {
            v = prop(it, "Value");
            lines.push("  import " + prop(it, "Name") + " = " + v + (v === "(null)" ? "   (empty, or a type SAP.Functions cannot read)" : ""));
        } else if (!namesReadable(names)) {
            lines.push("  import(structure) " + prop(it, "Name") + ": " + names.length + " fields, names not readable through COM (needs a second metadata call)");
        } else {
            tr = tableRows(it, max);
            if (tr !== null) {
                lines.push("  import(table) " + prop(it, "Name") + ": " + tr.total + " row(s)");
                for (i = 0; i < tr.rows.length; i++) { lines.push("    " + (i + 1) + ": " + rowText(tr.rows[i])); }
            } else {
                parts = [];
                for (k = 0; k < names.length; k++) {
                    v = quiet(function () { return show(it.Value(names[k])); });
                    parts.push(names[k] + "=" + (v.ok ? v.v : "(unreadable)"));
                }
                lines.push("  import(structure) " + prop(it, "Name") + ": " + parts.join("; "));
            }
        }
    }
    list = items(fn.Tables);
    for (j = 0; j < list.length; j++) {
        it = list[j];
        if (it === null) { continue; }
        tr = tableRows(it, max);
        if (tr === null) { lines.push("  table " + prop(it, "Name") + ": rows not readable"); continue; }
        lines.push("  table " + prop(it, "Name") + ": " + tr.total + " row(s)" + (tr.total > max ? " (showing " + max + ")" : "") + "; columns: " + tr.names.join(", "));
        for (i = 0; i < tr.rows.length; i++) { lines.push("    " + (i + 1) + ": " + rowText(tr.rows[i])); }
    }
}

// opt.group=COL [opt.table=NAME] [opt.show=COL2]: counts of the distinct values of a column over ALL rows of a result table, with one example of COL2 per value
function groupTable(fn, tname, col, showCol, lines) {
    var t = tname ? tableOf(fn, tname) : items(fn.Tables)[0], n, r, v, counts = {}, order = [], first = {}, i;
    if (!t) { lines.push("  group: table not found"); return; }
    n = t.RowCount;
    for (r = 1; r <= n; r++) {
        v = show(t.Value(r, col));
        if (!counts.hasOwnProperty(v)) { counts[v] = 0; order.push(v); if (showCol) { first[v] = show(t.Value(r, showCol)); } }
        counts[v]++;
    }
    order.sort(function (a, b) { return counts[b] - counts[a]; });
    lines.push("  group by " + col + ": " + order.length + " distinct value(s) in " + n + " row(s)");
    for (i = 0; i < order.length && i < 40; i++) { lines.push("    [" + order[i] + "] x" + counts[order[i]] + (showCol ? "   e.g. " + showCol + "=" + first[order[i]] : "")); }
}

function cmdCall(req) {
    var name = (req.args[0] || "").toUpperCase(), allow = loadAllow(), cls, fn, key, dot, st, field, val, rows, tname, tbl, r, i, pairs, q, kv, p, cr, t0, ms, lines = [], max = optNum(req, "max", 20);
    if (!name) { return { status: "ERROR", lines: ["usage: call <FM> [in.NAME=v] [in.STRUCT.FIELD=v] [table.NAME=F=v;F=v] [opt.max=N]"] }; }
    cls = allow[name];
    if (!cls || cls === "write") {
        if (!approve(name, cls || "unknown", req)) { trace("call", name, "DENIED", 0, ""); return { status: "DENIED", lines: [name + ": not approved (not on the allowlist, or the popup was declined or timed out)"] }; }
        if (!cls) { addToAllowlist(name); }
    }
    fn = newFunction(name);
    for (key in req.ins) {
        if (!req.ins.hasOwnProperty(key)) { continue; }
        val = req.ins[key];
        dot = key.indexOf(".");
        if (dot < 0) {
            fn.Exports(key).Value = val;
            lines.push("  input " + key + " set; reads back as [" + show(fn.Exports(key).Value) + "]");
        } else {
            st = fn.Exports(key.substring(0, dot));
            field = key.substring(dot + 1);
            st.Value(field) = val;
            lines.push("  input " + key + " set; reads back as [" + show(st.Value(field)) + "]");
        }
    }
    for (tname in req.tables) {
        if (!req.tables.hasOwnProperty(tname)) { continue; }
        tbl = tableOf(fn, tname);
        if (tbl === null) { return { status: "ERROR", lines: ["table " + tname + " does not exist in " + name] }; }
        rows = req.tables[tname];
        for (i = 0; i < rows.length; i++) {
            tbl.AppendRow();
            r = tbl.RowCount;
            pairs = rows[i].split(";");
            for (q = 0; q < pairs.length; q++) {
                p = pairs[q].indexOf("=");
                if (p < 0) { continue; }
                kv = [pairs[q].substring(0, p), pairs[q].substring(p + 1)];
                tbl.Value(r, kv[0]) = kv[1];
                if (show(tbl.Value(r, kv[0])) !== kv[1]) { lines.push("  WARN table " + tname + " row " + r + " " + kv[0] + " reads back as [" + show(tbl.Value(r, kv[0])) + "]"); }
            }
        }
    }
    t0 = new Date().getTime();
    cr = quiet(function () { return fn.Call(); });
    ms = new Date().getTime() - t0;
    if (!cr.ok) { trace("call", name, "ERROR", ms, cr.err); return { status: "ERROR", lines: lines.concat([cr.err]) }; }
    if (!cr.v) { trace("call", name, "EXCEPTION", ms, prop(fn, "Exception")); return { status: "EXCEPTION", lines: lines.concat([name + " raised exception " + prop(fn, "Exception")]) }; }
    lines.push(name + " OK in " + ms + " ms");
    dumpResult(fn, lines, max);
    if (req.opts.group) { groupTable(fn, req.opts.table, req.opts.group, req.opts.show, lines); }
    trace("call", name, "OK", ms, "");
    return { status: "OK", lines: lines };
}

function handle(req) {
    var t0 = new Date().getTime(), res;
    try {
        if (req.cmd === "status") { res = cmdStatus(); }
        else if (req.cmd === "search") { res = cmdSearch(req); }
        else if (req.cmd === "describe") { res = cmdDescribe(req); }
        else if (req.cmd === "call") { res = cmdCall(req); }
        else if (req.cmd === "quit") { res = { status: "OK", lines: ["session ends"] }; }
        else { res = { status: "ERROR", lines: ["unknown command: " + req.cmd + " (status, search, describe, call, quit)"] }; }
    } catch (e) {
        res = { status: "ERROR", lines: ["unexpected error: " + msg(e)] };
    }
    if (req.cmd !== "call") { trace(req.cmd, req.args.join(" "), res.status, new Date().getTime() - t0, ""); }
    return res;
}

function respond(id, res) {
    var tmp = OUT_DIR + "\\" + id + ".tmp", fin = OUT_DIR + "\\" + id + ".res";
    writeText(tmp, "STATUS: " + res.status + "\r\n" + res.lines.join("\r\n") + "\r\n");
    if (fso.FileExists(fin)) { fso.DeleteFile(fin); }
    fso.MoveFile(tmp, fin);
}

// ---------- main ----------
ensureFolder(IN_DIR);
ensureFolder(OUT_DIR);
ensureFolder(CAT_DIR);
ensureFolder(TRACE_DIR);
if (!fso.FileExists(ALLOW_FILE)) { writeText(ALLOW_FILE, "# FM_NAME  read|write   # note.  Built-in (always allowed): RFC_FUNCTION_SEARCH, RFC_GET_FUNCTION_INTERFACE, RFC_SYSTEM_INFO\r\n"); }

logonNow();
TRACE_FILE = TRACE_DIR + "\\session_" + stamp(new Date()) + ".log";
WScript.Echo("Logged on: system=" + SYS.sid + " host=" + SYS.host + " client=" + SYS.client + " user=" + SYS.user);

if (shell.Popup("Design session on " + SYS.sid + " (host " + SYS.host + ", client " + SYS.client + ", user " + SYS.user + ").\n\nSandbox only. Claude may search and describe function modules, and call allowed ones. Continue?", 300, TITLE, 4 + 32) !== 6) {
    try { conn.Logoff(); } catch (e0) { }
    WScript.Echo("Not confirmed, session closed.");
    WScript.Quit(0);
}
trace("start", "", "OK", 0, "system=" + SYS.sid + " client=" + SYS.client + " user=" + SYS.user);

(function () {
    var e;
    for (e = new Enumerator(fso.GetFolder(IN_DIR).Files); !e.atEnd(); e.moveNext()) { try { fso.DeleteFile(e.item().Path); } catch (x) { } }
    for (e = new Enumerator(fso.GetFolder(OUT_DIR).Files); !e.atEnd(); e.moveNext()) { try { fso.DeleteFile(e.item().Path); } catch (y) { } }
})();

var lastWork = new Date().getTime(), lastBeat = 0, quit = false;
WScript.Echo("Session is open. Waiting for requests in " + IN_DIR);
while (!quit) {
    var now = new Date().getTime(), files = [], en, name, k, req, res, text;
    if (now - lastBeat > 1000) {
        try { writeText(ALIVE_FILE, String(now) + "\r\n" + SYS.sid + "\r\n"); } catch (eb) { }
        lastBeat = now;
    }
    for (en = new Enumerator(fso.GetFolder(IN_DIR).Files); !en.atEnd(); en.moveNext()) {
        name = en.item().Name;
        if (/\.req$/.test(name)) { files.push(name); }
    }
    files.sort();
    for (k = 0; k < files.length && !quit; k++) {
        text = readText(IN_DIR + "\\" + files[k]);
        fso.DeleteFile(IN_DIR + "\\" + files[k]);
        req = parseReq(text);
        if (req.id === "") { req.id = files[k].replace(/\.req$/, ""); }
        WScript.Echo(stamp(new Date()) + " " + req.cmd + " " + req.args.join(" "));
        res = handle(req);
        respond(req.id, res);
        lastWork = new Date().getTime();
        if (req.cmd === "quit") { quit = true; }
    }
    if (new Date().getTime() - lastWork > IDLE_LIMIT_MS) { WScript.Echo("Idle for 6 hours, closing."); quit = true; }
    WScript.Sleep(300);
}
try { conn.Logoff(); } catch (e1) { }
try { fso.DeleteFile(ALIVE_FILE); } catch (e2) { }
trace("end", "", "OK", 0, "");
WScript.Echo("Logged off. Session closed.");
